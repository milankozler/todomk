// =====================================================================
//  Supabase Edge Function: notify-task
//  Pošle e-mail účastníkům úkolu (vlastník + řešitelé) při:
//    - založení / podstatné změně úkolu   (trigger notify_task_hook na `tasks`)
//    - novém komentáři                    (trigger notify_comment_hook na `task_comments`)
//  Autor změny/komentáře e-mail nedostane. Kdo má profiles.notify = false, nedostane nic.
//  Volání musí nést hlavičku x-hook-secret (private.settings.hook_secret) – jinak 401.
//  Secrets: RESEND_API_KEY, NOTIFY_FROM (volitelně), APP_URL (volitelně)
//  Odkaz v e-mailu vede na APP_URL#ukol/<id> – aplikace po načtení otevře detail úkolu.
// =====================================================================
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const RESEND = Deno.env.get("RESEND_API_KEY")!;
const FROM   = Deno.env.get("NOTIFY_FROM") ?? "Úkoly <onboarding@resend.dev>";
const APP    = Deno.env.get("APP_URL") ?? "https://todomk.netlify.app/";
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SVC    = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: SVC, Authorization: `Bearer ${SVC}` };

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmtDue = (d: string | null) => d ? d.split("-").reverse().map((x, i) => i < 2 ? String(+x) : x).join(".") : "—";
const taskLink = (id: unknown) => id ? `${APP.replace(/#.*$/, "")}#ukol/${encodeURIComponent(String(id))}` : APP;

async function rest(path: string) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: H });
  return r.ok ? await r.json() : [];
}

async function secretOk(s: string | null) {
  if (!s) return false;
  const r = await fetch(`${SB_URL}/rest/v1/rpc/check_hook_secret`, {
    method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ s }),
  });
  return r.ok && (await r.json()) === true;
}

// vlastník + řešitelé, bez autora změny
async function recipients(task: any, actorName: string | null) {
  const names: string[] = [...new Set([...(task.assignees ?? [])])];
  const byName = names.length
    ? await rest(`profiles?select=id,name,email,notify&name=in.(${names.map((a) => `"${a.replace(/"/g, "")}"`).join(",")})`)
    : [];
  const owner = task.owner ? await rest(`profiles?select=id,name,email,notify&id=eq.${task.owner}`) : [];
  const all = new Map<string, any>();
  for (const p of [...owner, ...byName]) all.set(p.id, p);
  return [...all.values()].filter((p) => p.email && p.notify !== false && p.name !== actorName);
}

function changes(o: any, n: any): string[] {
  const c: string[] = [];
  if (o.title !== n.title) c.push(`Název: <s>${esc(o.title)}</s> → <b>${esc(n.title)}</b>`);
  if (o.due !== n.due) c.push(`Termín: ${fmtDue(o.due)} → <b>${fmtDue(n.due)}</b>`);
  if (o.priority !== n.priority) c.push(`Priorita: ${"!".repeat(o.priority || 0) || "žádná"} → <b>${"!".repeat(n.priority || 0) || "žádná"}</b>`);
  if (o.done !== n.done) c.push(n.done ? "<b>✅ Označeno jako hotové</b>" : "<b>↩ Znovu otevřeno</b>");
  if (o.note !== n.note) c.push("Upravena poznámka");
  if (JSON.stringify(o.assignees) !== JSON.stringify(n.assignees)) c.push(`Řešitelé: <b>${esc((n.assignees ?? []).join(", ") || "nikdo")}</b>`);
  return c;
}

function mail(task: any, headline: string, bodyHtml: string) {
  return `
  <div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2328;max-width:560px">
    <p style="color:#6b7280;margin:0 0 4px">${headline}</p>
    <h2 style="margin:0 0 10px">${esc(task.title)}</h2>
    ${bodyHtml}
    <p style="color:#6b7280;font-size:12px;margin-top:14px">Vlastník: ${esc(task.owner_name ?? "?")} · Řešitelé: ${esc((task.assignees ?? []).join(", ") || "—")} · Termín: ${fmtDue(task.due)}${task.done ? " · ✅ hotovo" : ""}</p>
    <p><a href="${taskLink(task.id)}" style="color:#2563eb">Otevřít úkol →</a></p>
  </div>`;
}

async function send(to: any[], subject: string, html: string) {
  const out: string[] = [];
  for (const p of to) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: p.email, subject, html }),
    });
    out.push(`${p.name}:${r.status}`);
    if (!r.ok) console.error("resend", p.email, r.status, await r.text());
  }
  return out.join(" ") || "nobody";
}

serve(async (req) => {
  try {
    if (!(await secretOk(req.headers.get("x-hook-secret")))) return new Response("unauthorized", { status: 401 });
    const body = await req.json();
    const rec = body.record ?? {};

    // ---- nový komentář ----
    if (body.table === "task_comments") {
      const [task] = await rest(`tasks?select=*&id=eq.${encodeURIComponent(rec.task_id)}`);
      if (!task) return new Response("task not found", { status: 200 });
      const to = await recipients(task, rec.author_name);
      const html = mail(task, `💬 Nový komentář od <b>${esc(rec.author_name)}</b>`,
        `<div style="background:#f4f5f7;border-left:3px solid #2563eb;padding:8px 12px;white-space:pre-wrap">${esc(rec.body)}</div>`);
      return new Response(await send(to, `💬 ${rec.author_name}: ${task.title}`, html), { status: 200 });
    }

    // ---- úkol založen / upraven ----
    const oldRec = body.old_record ?? null;
    const isNew = body.type === "INSERT";
    if (isNew && !(rec.assignees ?? []).length) return new Response("no assignees", { status: 200 });
    if (!isNew && !(rec.assignees ?? []).length && !(oldRec?.assignees ?? []).length) return new Response("no assignees", { status: 200 });
    const ch = !isNew && oldRec ? changes(oldRec, rec) : [];
    if (!isNew && !ch.length) return new Response("no meaningful change", { status: 200 });

    const actor = rec.updated_by ?? rec.owner_name ?? null;
    const to = await recipients(rec, actor);
    let html: string, subject: string;
    if (isNew) {
      subject = `Nový úkol: ${rec.title}`;
      html = mail(rec, `📋 <b>${esc(rec.owner_name)}</b> ti přiřadil úkol`, rec.note ? `<p style="white-space:pre-wrap">${esc(rec.note)}</p>` : "");
    } else {
      subject = (rec.done && !oldRec.done ? "✅ Hotovo: " : "✏️ Úkol upraven: ") + rec.title;
      html = mail(rec, `✏️ <b>${esc(actor)}</b> upravil úkol`, `<ul style="padding-left:18px;margin:0">${ch.map((c) => `<li>${c}</li>`).join("")}</ul>`);
    }
    return new Response(await send(to, subject, html), { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response("err: " + (e as Error).message, { status: 200 });
  }
});
