// Jednorázový převod příloh uložených v úkolech jako base64 (meta.attachments[].data)
// do Supabase Storage (bucket prilohy, cesta <owner>/<task id>/<soubor>).
// Ověření: hlavička x-mail-secret. Po převodu nasazeno jako vypnutá funkce.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: SVC, Authorization: `Bearer ${SVC}` };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const uid = () => Math.random().toString(36).slice(2, 10);
const safe = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);

Deno.serve(async (req) => {
  const ok = await fetch(`${SB_URL}/rest/v1/rpc/check_mail_secret`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ s: req.headers.get("x-mail-secret") }) }).then((r) => r.json());
  if (ok !== true) return json({ error: "unauthorized" }, 401);
  const rows = await fetch(`${SB_URL}/rest/v1/tasks?select=id,owner,meta&meta->attachments=not.eq.[]`, { headers: H }).then((r) => r.json());
  const report: unknown[] = [];
  for (const t of rows) {
    const atts = Array.isArray(t.meta?.attachments) ? t.meta.attachments : [];
    if (!atts.some((a: any) => typeof a.data === "string" && a.data.startsWith("data:"))) continue;
    const out = [];
    for (const a of atts) {
      if (typeof a.data !== "string" || !a.data.startsWith("data:")) { out.push(a); continue; }
      const m = a.data.match(/^data:([^;,]*)(;base64)?,(.*)$/s);
      if (!m) { out.push(a); continue; }
      const bytes = m[2] ? Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(m[3]));
      const type = a.type || m[1] || "application/octet-stream";
      const path = `${t.owner}/${t.id}/${uid()}-${safe(a.name || "soubor")}`;
      const up = await fetch(`${SB_URL}/storage/v1/object/prilohy/${path}`, { method: "POST", headers: { ...H, "Content-Type": type, "x-upsert": "false" }, body: bytes });
      if (!up.ok) return json({ error: `upload ${t.id} ${a.name}: ${up.status} ${await up.text()}`, report }, 500);
      out.push({ name: a.name, type, size: bytes.length, path });
    }
    const meta = { ...t.meta, attachments: out };
    const pr = await fetch(`${SB_URL}/rest/v1/tasks?id=eq.${encodeURIComponent(t.id)}`, { method: "PATCH", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ meta }) });
    if (!pr.ok) return json({ error: `patch ${t.id}: ${pr.status} ${await pr.text()}`, report }, 500);
    report.push({ id: t.id, files: out.length });
  }
  return json({ ok: true, report });
});
