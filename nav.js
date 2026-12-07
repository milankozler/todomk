/* =====================================================================
   todomk · sdílené levé menu pro samostatné stránky
   (claude.html, revize.html, den.html). Na nástěnce (index.html) je menu
   vlastní. Od 901 px šířky je menu vždy vidět; na mobilu zůstává skryté
   a stránky mají svůj odkaz „← Úkoly“.
   Vložení: <script src="nav.js" defer></script> kamkoli do stránky.
   ===================================================================== */
(function(){
  const ICO = {
    board:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    chart:'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>',
    msg:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    power:'<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
    check:'<path d="M20 6 9 17l-5-5"/>'
  };
  const ITEMS = [
    ['./', 'board', 'Nástěnka'],
    ['./#fokus', 'sun', 'Dnes – fokus'],
    ['./#prehled', 'chart', 'Přehled'],
    ['./#kb', 'book', 'Znalosti'],
    ['./#manual', 'book', 'Manuál na Milana'],
    ['claude.html', 'msg', 'Rozpracované v Claudu'],
    ['revize.html', 'chart', 'Revize projektů'],
    ['den.html', 'power', 'Den ON/OFF']
  ];
  const svg = k => '<svg viewBox="0 0 24 24" aria-hidden="true">'+ICO[k]+'</svg>';
  const here = (location.pathname.split('/').pop() || '').toLowerCase();

  const css = `
  #tmNav{display:none;}
  @media (min-width:901px){
    body.tm-nav{padding-left:248px;}
    #tmNav{display:flex; flex-direction:column; gap:2px; position:fixed; top:0; bottom:0; left:0; width:248px; z-index:40;
      padding:16px 12px; overflow-y:auto; background:var(--side, var(--card2, #ECECE9)); border-right:1px solid var(--line, #DEDED9);
      font-family:var(--font, system-ui, sans-serif);}
  }
  #tmNav .tm-brand{display:flex; align-items:center; gap:10px; padding:2px 10px 14px; text-decoration:none; color:var(--text, #18191B);}
  #tmNav .tm-logo{width:26px; height:26px; border-radius:7px; background:var(--accent, #F2B544); color:var(--accent-ink, #141518); display:inline-flex; align-items:center; justify-content:center;}
  #tmNav .tm-brand b{font-weight:600; font-size:15px; letter-spacing:-.01em;}
  #tmNav a.tm-i{display:flex; align-items:center; gap:10px; min-height:36px; padding:0 10px; border-radius:8px; color:var(--tx2, #545860); text-decoration:none; font-size:13.5px;}
  #tmNav a.tm-i:hover{background:var(--hover, #E4E4E0); color:var(--text, #18191B);}
  #tmNav a.tm-i.on{background:var(--hover, #E4E4E0); color:var(--text, #18191B); font-weight:500;}
  #tmNav svg{width:16px; height:16px; flex:none; fill:none; stroke:currentColor; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round;}
  #tmNav .tm-logo svg{width:15px; height:15px; stroke-width:2.6;}
  #tmNav a:focus-visible{outline:2px solid var(--accent, #F2B544); outline-offset:2px;}`;

  function mount(){
    if(document.getElementById('tmNav')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const nav = document.createElement('nav'); nav.id = 'tmNav'; nav.setAttribute('aria-label', 'Hlavní menu');
    nav.innerHTML = '<a class="tm-brand" href="./"><span class="tm-logo">'+svg('check')+'</span><b>todomk</b></a>' +
      ITEMS.map(([href, ic, label]) => {
        const on = href.toLowerCase() === here;
        return '<a class="tm-i'+(on?' on':'')+'" href="'+href+'"'+(on?' aria-current="page"':'')+'>'+svg(ic)+label+'</a>';
      }).join('');
    document.body.prepend(nav);
    document.body.classList.add('tm-nav');
  }
  if(document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
