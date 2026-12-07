// =====================================================================
//  Supabase Edge Function: mail-to-task
//  Z mailu označeného v Gmailu štítkem udělá úkol v todomk.
//    kind "cekam" → sloupec Čekám, waitOn = protistrana, připomenutí za 3 pracovní dny
//    kind "ukol"  → sloupec Dnes
//  Volá ho Google Apps Script (gmail/mail-to-task.gs) v Milanově Gmailu.
//  Ověření: hlavička x-mail-secret (private.settings.mail_secret) – jinak 401.
//  Duplicity: když už existuje otevřený úkol ze stejné konverzace a stejného druhu, nic nezakládá.
// =====================================================================
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OWNER_EMAIL = Deno.env.get("MAIL_OWNER_EMAIL") ?? "milan@westprint.cz";
const H = { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json" };

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
}

async function secretOk(s: string | null) {
  if (!s) return false;
  const r = await rest("rpc/check_mail_secret", { method: "POST", body: JSON.stringify({ s }) });
  return r === true;
}

// dnešek v Praze + n pracovních dní
function pragueToday() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(p + "T12:00:00Z");
}
function addWorkdays(d: Date, n: number) {
  const x = new Date(d);
  while (n > 0) { x.setUTCDate(x.getUTCDate() + 1); const w = x.getUTCDay(); if (w !== 0 && w !== 6) n--; }
  return x.toISOString().slice(0, 10);
}
const cleanSubject = (s: string) =>
  (s || "").replace(/^\s*((re|fw|fwd|odp|vs|aw|tr)\s*:\s*)+/i, "").trim() || "(bez předmětu)";
const uid = () => Math.random().toString(36).slice(2, 10);

function pickCol(cols: any[], re: RegExp, role: string) {
  return cols.find((c) => c.role === role) ?? cols.find((c) => typeof c.role !== "string" && re.test(String(c.name || "").toLowerCase()));
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    if (!(await secretOk(req.headers.get("x-mail-secret")))) return json({ error: "unauthorized" }, 401);
    const b = await req.json();
    const kind = b.kind === "cekam" ? "cekam" : b.kind === "ukol" ? "ukol" : null;
    if (!kind || !b.threadId) return json({ error: "kind a threadId jsou povinné" }, 400);

    const prof = (await rest(`profiles?select=id,name&email=eq.${encodeURIComponent(OWNER_EMAIL)}`))?.[0];
    if (!prof) return json({ error: "profil nenalezen" }, 500);

    // duplicita: otevřený úkol ze stejné konverzace a druhu
    const dup = await rest(`tasks?select=id&owner=eq.${prof.id}&done=eq.false&meta->>gmail=eq.${encodeURIComponent(b.threadId)}&meta->>gmailKind=eq.${kind}`);
    if (dup?.length) return json({ ok: true, skipped: "už existuje", id: dup[0].id });

    const st = (await rest(`app_state?select=data&id=eq.${prof.id}`))?.[0]?.data ?? {};
    const cols: any[] = Array.isArray(st.columns) ? st.columns : [];
    const col = kind === "cekam"
      ? pickCol(cols, /čekám|cekam|čeká/, "waiting")
      : pickCol(cols, /dnes|today/, "today") ?? pickCol(cols, /zpracovat|inbox|roztřídit/, "inbox");
    if (!col) return json({ error: "sloupec nenalezen" }, 500);

    const title = cleanSubject(String(b.subject || "")).slice(0, 200);
    const who = String(b.counterpart || "").slice(0, 120);
    const lines = [
      b.link ? `Mail: ${b.link}` : "",
      kind === "cekam" ? (who ? `Čekám na: ${who}` : "") : (b.from ? `Od: ${b.from}` : ""),
      b.date ? `Datum: ${b.date}` : "",
      b.snippet ? `\n${String(b.snippet).slice(0, 600)}` : "",
    ].filter(Boolean);
    const remind = kind === "cekam" ? addWorkdays(pragueToday(), Math.max(1, Math.min(30, Number(b.days) || 3))) : "";

    const row = {
      id: uid(),
      owner: prof.id,
      owner_name: prof.name,
      title,
      note: lines.join("\n"),
      col: col.id,
      priority: 0,
      done: false,
      assignees: [],
      subs: [],
      meta: {
        tags: [], attachments: [], subsOpen: false, hard: false,
        waitOn: kind === "cekam" ? who : "", remind, returned: false,
        cols: {}, st: {}, rv: 0, back: 0, pc: "",
        gmail: String(b.threadId), gmailKind: kind, source: "gmail",
      },
      updated_by: prof.name,
    };
    await rest("tasks", { method: "POST", body: JSON.stringify(row), headers: { Prefer: "return=minimal" } });
    return json({ ok: true, id: row.id, col: col.name, remind });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
