'use strict';

/* Connecties: pas na een ja van de ander kun je iemand iets sturen of samen plannen. Hier: verzoeken ophalen en beantwoorden,
   het tabblad Brigade (iedereen zien en beheren, met hun kookboeken), het bolletje en het kaartje op het beginscherm. Uitnodigen met een link of code zit in app.js.
   Een oudere api.php kent geen verzoeken: dan blijven die delen weg en werken alleen de link, de code en de lijst. */
const Connecties = (() => {
  const PAGE = '#/kookboeken';
  let data = null, known = null, last = 0, uid = null, busy = null, refresh = null, reload = null;   // refresh: de open pagina bijwerken; reload: helemaal opnieuw laden, ook als hij nog bezig is; known: kent de server verzoeken? null = nog niet gevraagd
  const empty = { in: [], out: [], links: 0, email: true };
  const on = () => loggedIn() && !Sync.status().user?.mustChange;
  const get = () => data || empty;
  const count = () => on() ? get().in.length : 0;
  const oops = e => navigator.onLine === false ? tt('Geen internet. Probeer het straks opnieuw.') : shareErr(e);   // dit gebeurt niet vanzelf later

  function show() {
    document.body.classList.toggle('has-connects', count() > 0);
    document.querySelectorAll('[data-connects]').forEach(el => { el.hidden = !count(); el.textContent = count() || ''; });
    Importer.renderBanner();
    refresh?.();
  }
  // Ophalen; maxAge: niet opnieuw als dat net nog is gebeurd
  async function check(maxAge = 0) {
    const me = on() ? Sync.status().user?.id ?? 0 : null;
    if (me !== uid) { uid = me; data = null; known = null; last = 0; show(); }
    if (me === null || (maxAge && Date.now() - last < maxAge)) return data;
    if (busy && busy.me === me && maxAge) return busy.p;
    last = Date.now();
    const p = (async () => {
      try {
        const d = await Sync.call('connect_list', { brigade: true });
        if (me !== uid || busy?.p !== p) return data;   // intussen uitgelogd, of er is al nieuwer gevraagd
        known = Array.isArray(d?.in) && Array.isArray(d?.out); data = known ? d : null;
        if (known && d.vis) setShareCache({ visibility: d.vis });   // wie je recepten ziet, ook als dat op een ander toestel is veranderd
      } catch (e) { if (me === uid && /Onbekende actie/.test(e.message)) { known = false; data = null; } else if (!maxAge) throw e; }
      show();
      return data;
    })();
    busy = { me, p };
    try { return await p; } finally { if (busy?.p === p) busy = null; }
  }
  const changed = () => check().catch(() => {});   // na een verandering: de stand op dit toestel bijwerken

  // Kaartje op het beginscherm, op de plek van een ontvangen recept
  function bannerHtml() {
    const x = on() && get().in[0];
    if (!x) return on() && get().tellShare ? `<div class="acc-avatar inbox-av" aria-hidden="true">${ICONS.shared}</div><div class="inbox-text"><strong>${tt('Je brigade ziet nu je recepten')}</strong>
      <small>${tt('Ook je notities. Tik bij een recept op Brigade om het op privé te zetten.')}</small><span class="tell-act"><button type="button" class="btn small" data-told>${tt('Oké')}</button></span></div>` : '';
    return `<div class="acc-avatar inbox-av" aria-hidden="true">${esc((x.name || '?').charAt(0).toUpperCase())}</div><div class="inbox-text"><strong>${tt('{n} wil bij je brigade', { n: esc(x.name) })}${count() > 1 ? ` <span class="req-count">+${count() - 1}</span>` : ''}</strong>
      <small>${tt('Accepteren of weigeren')}</small></div><a class="btn small" href="${PAGE}">${tt('Bekijken')}</a>`;
  }

  // Het kaartje over standaard delen hoeft maar één keer. Lukt het doorgeven niet, dan staat het er de volgende keer nog.
  function bindBanner(el) {
    el.querySelectorAll('[data-told]').forEach(b => b.onclick = () => {
      if (data) data.tellShare = false;
      Sync.call('share_set', { told: true }).catch(() => {});
      setTimeout(show);   // na de tik, anders is de link al weg
    });
  }

  /* ---------- Verwijderen ---------- */
  // Gebruiken jullie nog iets samen, dan kiezen: alleen de connectie, of ook daarmee stoppen. Geeft true als de connectie weg is.
  async function remove(p, btn) {
    const from = location.hash;
    btn.classList.add('busy');   // eerst kijken wat jullie nog samen gebruiken; dat kan even duren
    let what; try { what = await Shopping.together(p.id); } finally { btn.classList.remove('busy'); }
    const vars = { name: p.name };
    if (location.hash !== from) return false;   // intussen weggegaan: dan niets meer vragen
    const text = tt('Jullie kunnen elkaar dan geen recepten meer sturen en niet meer in elkaars kookboek kijken, behalve als dat met iedereen is gedeeld. Links en codes die je eerder stuurde, vervallen.');
    if (!what.plan && !what.lists.length) {
      if (!confirm(`${tt('{name} uit je brigade halen?', vars)} ${text}`)) return false;
      await Sync.call('contact_remove', { id: p.id }); toast(tt('{name} hoort niet meer bij je brigade', vars)); return true;
    }
    const v = { name: esc(p.name) }, canStop = !what.plan?.off;
    const line = (title, mine) => `<li><b>${esc(title)}</b><small>${!canStop ? tt('Dit blijft zo.') : mine ? tt('Stop je ook hiermee, dan gaat {name} eruit.', v) : tt('Stop je ook hiermee, dan ga jij eruit en gaan de anderen verder.')}</small></li>`;
    return new Promise(done => {
      let ok = false, busy = false;
      const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Uit je brigade halen')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
        <p class="acc-sheet-text">${tt('{name} uit je brigade halen?', { name: `<b>${v.name}</b>` })} ${text}</p>
        <p class="people-head">${tt('Dit gebruiken jullie nog samen')}</p>
        <ul class="con-both">${what.plan ? line(what.plan.name === tt('Samen plannen') ? what.plan.name : `${tt('Samen plannen')}: ${what.plan.name}`, what.plan.mine) : ''}${what.lists.map(l => line(`${tt('Boodschappenlijst')}: ${l.name}`, l.mine)).join('')}</ul>
        <p class="acc-sheet-text">${canStop ? tt('Als je stopt, houdt ieder een eigen kopie.') : tt('Samen plannen staat even uit. Daarmee stoppen kan nu niet.')}</p>
        <p class="sync-msg" data-err role="alert" hidden></p>
        <button type="button" class="btn" data-only>${tt('Alleen uit je brigade halen')}</button>
        ${canStop ? `<button type="button" class="btn ghost" data-all>${tt('Ook stoppen met samen plannen en lijsten')}</button>` : ''}
        <button type="button" class="btn ghost" data-cancel>${tt('Annuleren')}</button>`, tt('Uit je brigade halen'));
      const go = all => async () => {
        const err = s.$('[data-err]'), btns = [...s.el.querySelectorAll('.sheet .btn')];
        if (busy) return; busy = true; err.hidden = true; btns.forEach(b => { b.disabled = true; });
        try { if (all) await Shopping.stopWith(p.id); await Sync.call('contact_remove', { id: p.id }); ok = true; }
        catch (e) { err.hidden = false; err.textContent = oops(e); err.scrollIntoView({ block: 'nearest' }); if (!s.el.isConnected) toast(oops(e)); }
        busy = false; btns.forEach(b => { b.disabled = false; });
        if (!ok) return;
        toast(tt('{name} hoort niet meer bij je brigade', vars)); s.close();
      };
      s.$('[data-only]').onclick = go(false); if (canStop) s.$('[data-all]').onclick = go(true);
      s.$('[data-cancel]').onclick = s.close;
      addEventListener('hashchange', s.close, { once: true });
      // Hoe het venster ook dichtgaat (knop, ernaast tikken, terug): de pagina gaat verder
      const wait = setInterval(() => { if (!s.el.isConnected && !busy) { clearInterval(wait); done(ok); } }, 100);
    });
  }

  // Op de pagina van een brigadelid (showBook in app.js): de verbroken schakel en de agenda, naast 'Le ricette di'. Niet bij wie alleen met iedereen deelt, en niet bij testaccounts.
  const member = id => (shareStore.get('people')?.people || []).find(p => p.id === id && !p.test);
  let removing = false, removed = false;   // removed: de lijst daarna echt opnieuw ophalen
  async function bindUnlink(btn, id) {
    if (!btn || !on()) return;
    if (!shareStore.get('people')) {   // rechtstreeks geopend: nog niet bekend wie bij je brigade hoort
      const key = shareStore.key('people');
      try { const d = await loadPeople(); if (shareStore.key('people') === key) shareStore.set('people', d); } catch { return; }
    }
    const p = member(id); if (!p) return;
    btn.hidden = false; Plannen.bindHouse(btn.parentElement.querySelector('[data-sphouse]'), p);
    btn.onclick = async () => {
      if (removing) return;
      removing = true; btn.disabled = true;
      const from = location.hash;
      try {
        if (!await remove(p, btn)) return;
        // Meteen uit de bewaarde lijsten; deelt diegene met iedereen, dan komt het kookboek bij het ophalen terug
        const people = shareStore.get('people'), books = shareStore.get('books');
        if (people) shareStore.set('people', { ...people, people: people.people.filter(x => x.id !== id) });
        if (books) shareStore.set('books', books.filter(x => x.id !== id));
        shareStore.del(`book-${id}`); removed = true;
        if (location.hash === from) location.replace(PAGE); else reload?.();   // intussen al naar de lijst: die bijwerken
      } catch (e) { toast(oops(e)); } finally { removing = false; btn.disabled = false; }
    };
  }

  /* ---------- Het tabblad Brigade (renderBooksSplit in app.js) ---------- */
  function pageHtml() {
    return `${Plannen.teamHtml()}<div id="conBox">${loaderHtml(tt('Laden…'))}</div>`;
  }
  // onBooks: de strook met kookboeken ernaast (iPad liggend en laptop) bijwerken
  function bindPage(onBooks = () => {}) {
    const box = $('#conBox'); if (!box) return;
    Plannen.bind(box.parentElement);
    let people = shareStore.get('people'), books = shareStore.get('books'), loading = 0, round = 0;   // round: alleen het antwoord op de laatste vraag telt
    const row = (cls, name, sub, act) => `<li class="${cls}">${avatarHtml(name)}<b>${esc(name)}${sub ? `<small>${sub}</small>` : ''}</b>${act}</li>`;
    const draw = () => {
      if (!box.isConnected) return;
      $('#addBtn').hidden = !people.invites;   // een oudere server kent geen uitnodigingen
      const d = get(), all = people.people, mine = new Set(all.map(p => p.id));
      const book = id => (books || []).find(b => b.id === id);
      // De naam opent de pagina van diegene: de recepten, en daar kun je ook de connectie verbreken. Testaccounts zonder recepten hebben geen pagina.
      const person = (p, b) => `<li${b ? ' class="has-book"' : ''}>${avatarHtml(p.name)}<b>${b || !p.test ? `<a href="#/kookboek/${+p.id}">${esc(p.name)}</a>` : esc(p.name)}<small>${b ? bookCountHtml(b) : books ? tt('Deelt nog geen recepten met jou') : ''}</small></b>${b ? bookStripHtml(b) : ''}</li>`;
      const open = (books || []).filter(b => !mine.has(b.id));   // niet in je brigade, maar deelt met iedereen
      box.innerHTML = `${d.in.length ? `<p class="opt-head">${tt('Willen bij je brigade')}</p><ul class="people con-in">${d.in.map(r => row('con-ask', r.name, tt('wil samen met jou koken'),
          `<span class="con-act"><button type="button" class="btn small" data-yes="${r.id}">${tt('Accepteren')}</button><button type="button" class="btn small ghost" data-no="${r.id}">${tt('Weigeren')}</button></span>`)).join('')}</ul>
          <p class="small-note">${shareLine()} ${tt('Ken je deze persoon niet? Kies dan Weigeren.')}</p>` : ''}
        <p class="opt-head" data-sprest>${Plannen.restHead()}</p>
        ${all.length ? `<ul class="people my-people">${all.map(p => person(p, book(p.id))).join('')}</ul>`
          : `<p class="people-none">${tt('Je brigade is nog leeg. Met wie kook jij?')} ${tt('Je keukenbrigade is het team met wie jij kookt: jullie sturen elkaar recepten en plannen samen. Je hoort pas bij elkaar als jullie allebei ja zeggen.')}</p>`}
        ${d.out.length || d.links ? `<p class="opt-head">${tt('Wacht op antwoord')}</p><ul class="people con-out">
          ${d.out.map(r => `<li><b>${esc(r.email)}<small>${tt('Gevraagd op {d}', { d: I18N.date(new Date(r.at).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })) })}</small></b><button type="button" class="link" data-cancel="${r.id}">${tt('Intrekken')}</button></li>`).join('')}
          ${d.links ? `<li><b>${tn(d.links, '{n} link of code die nog werkt', '{n} links of codes die nog werken')}<small>${tt('Een week geldig')}</small></b><button type="button" class="link" data-cancel="links">${tt('Intrekken')}</button></li>` : ''}</ul>
          ${d.out.length ? `<p class="small-note">${tt('Een uitnodiging blijft 30 dagen staan. Geen antwoord? Stuur dan een link, bijvoorbeeld via WhatsApp.')}</p>` : ''}` : ''}
        ${known && !d.email ? `<p class="small-note">${tt('Je hebt nog geen bevestigd e-mailadres. Anderen kunnen je nu alleen met een link of code uitnodigen.')}</p>` : ''}
        ${open.length ? `<p class="opt-head">${tt('Deelt met iedereen in Ricetta')}</p><p class="small-note">${tt('Zij horen niet bij je brigade, maar hun recepten mag iedereen bekijken.')}</p>
          <ul class="people my-people con-open">${open.map(b => person(b, b)).join('')}</ul>` : ''}`;
      const tap = (sel, fn) => box.querySelectorAll(sel).forEach(b => b.onclick = async () => {
        const all = [...box.querySelectorAll('button')]; all.forEach(x => { x.disabled = true; });
        try { await fn(b); } catch (e) { toast(oops(e)); }
        all.forEach(x => { x.disabled = false; });
      });
      const answer = async (b, yes) => {
        const r = d.in.find(x => x.id === +(b.dataset.yes || b.dataset.no));
        let gone = null;
        try { await Sync.call('connect_answer', { id: r.id, yes }); } catch (e) { if (e.status !== 410) throw e; gone = e; }
        await load();
        // Op een ander toestel al beantwoord? Dan klopt de lijst nu, en is er niets misgegaan
        if (gone && !(yes && people.people.some(p => p.name === r.name))) { toast(oops(gone)); return; }
        toast(yes ? tt('{name} hoort nu bij je brigade', { name: r.name }) : tt('Uitnodiging geweigerd'));
      };
      tap('[data-yes]', b => answer(b, true));
      tap('[data-no]', b => answer(b, false));
      tap('[data-cancel]', async b => { await Sync.call('connect_cancel', b.dataset.cancel === 'links' ? { links: true } : { id: +b.dataset.cancel }); await load(); });
    };
    // Lukt een deel niet (geen internet), dan blijft staan wat op dit toestel bewaard is
    const fetchAll = async fresh => {
      const key = shareStore.key('people');
      const [p, b] = await Promise.all([loadPeople(), loadBooks(fresh).catch(() => null)]);
      return () => { people = p; if (shareStore.key('people') === key) shareStore.set('people', p);   // alleen het nieuwste antwoord, en niet na uitloggen
        if (b) { books = b; onBooks(b); } };
    };
    async function load(fresh = true) {
      const n = ++round; loading++;
      try { const [set] = await Promise.all([fetchAll(fresh), check()]); if (n === round && box.isConnected) set(); } finally { loading--; }
      if (people) draw();
    }
    reload = () => { if (box.isConnected) load().catch(() => {}); };
    // Elders iets veranderd (nieuw verzoek, link gemaakt, intussen geaccepteerd): de lijst meteen bijwerken
    refresh = async () => {
      if (!box.isConnected) { refresh = null; return; }
      if (loading || !people || !on()) return;
      const n = ++round;
      let set; try { set = await fetchAll(true); } catch { return; }
      if (n === round && box.isConnected) { set(); draw(); }
    };
    const again = () => load(removed).catch(e => {
      if (!box.isConnected || people) return;   // het bewaarde staat er al
      box.innerHTML = `<p class="people-none">${esc(oops(e))}</p><button type="button" class="btn ghost" data-again>${tt('Opnieuw proberen')}</button>`;
      box.querySelector('[data-again]').onclick = () => { box.innerHTML = loaderHtml(tt('Laden…')); again(); };
    });
    if (people) draw();
    again(); removed = false;
  }

  /* ---------- Mail bij een uitnodiging (Instellingen → Meldingen) ---------- */
  // Een keuze van je account, dus op al je toestellen gelijk. Hij is te bedienen zodra bekend is hoe het staat.
  const mailRow = () => stRow({ icon: ST_ICONS.mail, t: tt('Mail bij een nieuwe uitnodiging'), sub: tt('Hooguit één mail per dag'), tag: 'label', right: '<span class="switch"><input type="checkbox" role="switch" id="conMail" disabled></span>' });
  function bindMail() {
    const mail = $('#conMail'); if (!mail) return;
    Sync.call('share_get', { brigade: true }).then(s => {
      if (!mail.isConnected || typeof s?.connectMail !== 'boolean') return;
      mail.checked = s.connectMail; mail.disabled = false;
    }).catch(() => {});
    mail.onchange = async () => {
      const v = mail.checked; mail.disabled = true;
      try { await Sync.call('share_set', { connectMail: v }); toast(v ? tt('Je krijgt een mail bij een nieuwe uitnodiging') : tt('Je krijgt geen mail meer bij een nieuwe uitnodiging')); }
      catch (e) { mail.checked = !v; toast(oops(e)); }
      mail.disabled = false;
    };
  }

  // Iemand vragen met een e-mailadres. De server zegt altijd hetzelfde, dus wij ook: zo is niet te zien wie er een account heeft.
  async function ask(email) { await Sync.call('connect_ask', { email }); changed(); }

  function start() {
    Sync.onChange(() => { check(60000); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check($('#conBox') ? 3000 : 60000); });   // op de pagina zelf meteen: je komt misschien net van de melding
    check(60000);
  }
  return { PAGE, count, check, changed, bannerHtml, bindBanner, mailRow, bindMail, member, bindUnlink, pageHtml, bindPage, ask, reload: () => reload?.(), canAsk: () => known !== false, oops, start };
})();
Connecties.start();
