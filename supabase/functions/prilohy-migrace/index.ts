// Jednorázový převod příloh byl proveden 7. 12. 2026 (12 souborů, 3 úkoly). Funkce je vypnutá.
// Původní verze (base64 v meta.attachments → bucket prilohy) je v historii gitu.
Deno.serve(() => new Response(JSON.stringify({ error: "vypnuto – převod už proběhl" }), { status: 410, headers: { "Content-Type": "application/json" } }));
