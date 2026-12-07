/* =====================================================================
   Gmail → todomk  (Google Apps Script, běží v Milanově Gmailu)
   Štítek „→ čekám“ → úkol ve sloupci Čekám (na koho čekáš, připomenutí za 3 pracovní dny)
   Štítek „→ úkol“  → úkol ve sloupci Dnes
   Po založení úkolu štítek z mailu zmizí. Kontrola každých 5 minut.

   Instalace (jednou):
   1. script.google.com → Nový projekt → celý obsah nahradit tímto souborem → Uložit
   2. Nahoře vybrat funkci „instalovat“ → Spustit → povolit přístup ke Gmailu
   Hotovo. Ruční spuštění kdykoli: funkce „zpracovat“.
   ===================================================================== */
const CFG = {
  URL: 'https://ymjedsrhsbkiipnpfwlm.supabase.co/functions/v1/mail-to-task',
  SECRET: 'SEM_VLOZ_TAJNY_KLIC',               // private.settings.mail_secret v Supabase
  STITKY: { '→ čekám': 'cekam', '→ úkol': 'ukol' },
  DNI_CEKANI: 3,                                // za kolik pracovních dní připomenout
  MOJE: ['milan@westprint.cz', 'kozlermilan@gmail.com', 'info@westwork.cz']
};

function zpracovat() {
  const moje = mojeAdresy_();
  for (const [nazev, kind] of Object.entries(CFG.STITKY)) {
    const label = GmailApp.getUserLabelByName(nazev);
    if (!label) { console.warn('Chybí štítek ' + nazev); continue; }
    for (const th of label.getThreads(0, 20)) {
      try {
        const r = UrlFetchApp.fetch(CFG.URL, {
          method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          headers: { 'x-mail-secret': CFG.SECRET },
          payload: JSON.stringify(data_(th, kind, moje))
        });
        if (r.getResponseCode() === 200) { th.removeLabel(label); console.log('OK ' + th.getFirstMessageSubject() + ' → ' + r.getContentText()); }
        else console.error(r.getResponseCode() + ' ' + r.getContentText() + ' | ' + th.getFirstMessageSubject());
      } catch (e) { console.error(e + ' | ' + th.getFirstMessageSubject()); }
    }
  }
}

function data_(th, kind, moje) {
  const msgs = th.getMessages(), last = msgs[msgs.length - 1];
  const jeMoje = m => moje.some(a => m.getFrom().toLowerCase().indexOf(a) >= 0);
  let protistrana = '';
  if (kind === 'cekam') {
    const odeslane = msgs.filter(jeMoje);
    protistrana = odeslane.length ? prvni_(odeslane[odeslane.length - 1].getTo()) : jmeno_(last.getFrom());
  }
  const prijate = msgs.filter(m => !jeMoje(m));
  const od = prijate.length ? prijate[prijate.length - 1].getFrom() : last.getFrom();
  const text = (last.getPlainBody() || '')
    .split('\n').filter(l => !/^\s*>/.test(l)).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, 500);
  return {
    kind, threadId: th.getId(), subject: th.getFirstMessageSubject(),
    counterpart: protistrana, from: jmeno_(od), link: th.getPermalink(),
    date: Utilities.formatDate(last.getDate(), 'Europe/Prague', 'd. M. yyyy H:mm'),
    snippet: text, days: CFG.DNI_CEKANI
  };
}

function mojeAdresy_() {
  const a = [Session.getActiveUser().getEmail()].concat(GmailApp.getAliases(), CFG.MOJE);
  return a.filter(Boolean).map(x => x.toLowerCase());
}
function jmeno_(adr) {
  const m = String(adr || '').match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  return m ? (m[1].trim() || m[2].trim()) : String(adr || '').trim();
}
function prvni_(seznam) {
  const casti = String(seznam || '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(s => s.trim()).filter(Boolean);
  return casti.length ? jmeno_(casti[0]) + (casti.length > 1 ? ' +' + (casti.length - 1) : '') : '';
}

function instalovat() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'zpracovat').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('zpracovat').timeBased().everyMinutes(5).create();
  zpracovat();
  console.log('Nainstalováno: kontrola štítků každých 5 minut.');
}
