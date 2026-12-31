'use strict';

/* Samen plannen: de schermen. Het halen, brengen en samenvoegen zelf zit in omgeving.js.
   Hier: de regel bovenaan Menu's, beginnen, ja of nee zeggen op een vraag, de naam, wie er meedoen en stoppen. */
const Plannen = (() => {
  const EXAMPLE = 'La Famiglia Rossi';
  const me = () => (Sync.status().user || {}).id;
  const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + tt(' en ') + names[names.length - 1];
  const joined = env => (env.members || []).filter(m => !m.asked), asked = env => (env.members || []).filter(m => m.asked);
  const others = env => joined(env).filter(m => m.id !== me());
  // Zonder eigen naam heet het gewoon naar wie er meedoen
  const nameOf = env => String(env?.name || '').trim() || (env && others(env).length ? tt('Samen met {n}', { n: list(others(env).map(m => m.name)) }) : tt('Samen plannen'));
  const inviteName = x => String(x.name || '').trim() || tt('Samen met {n}', { n: x.by || tt('Iemand') });
  const nameById = id => (Omgeving.env?.members || []).find(m => m.id === id)?.name || '';
  const isShared = w => !!w && Omgeving.isDoc(w.id);
  const isMenu = id => String(id).startsWith(Omgeving.M);
  // De omgeving om iets nieuws in te zetten; niet als het samen plannen even uitstaat
  const plan = () => Omgeving.off ? null : Omgeving.env;
  // Alleen wie een week of menu maakte, kan het weer voor zichzelf houden
  const mayMove = x => !isShared(x) || !x.om?.rev || x.om.made === me();
  // Klein merkje bij een week of menu van iedereen
  const tag = w => isShared(w) && Omgeving.env ? `<span class="sp-tag">${ICONS.people}<span>${esc(nameOf(Omgeving.env))}</span></span>` : '';

  /* ---------- Bovenaan Menu's ---------- */
  const row = (attr, title, sub, cls = '') => `<button type="button" class="sp-row${cls}" ${attr}><span class="sp-ic" aria-hidden="true">${ICONS.people}</span><span class="sp-t"><b>${title}</b><small>${sub}</small></span><span class="mm-go" aria-hidden="true">›</span></button>`;
  function slotInner() {
    const env = Omgeving.env, asks = Omgeving.invited.map(x => row(`data-spask="${esc(x.id)}"`, tt('{n} vraagt je om samen te plannen', { n: esc(x.by || tt('Iemand')) }), esc(inviteName(x)), ' ask')).join('');
    if (env) {
      const o = others(env), a = asked(env), sub = o.length ? tt('Samen met {n}', { n: esc(list(o.map(m => m.name))) }) : a.length ? tt('Wacht op {n}', { n: esc(list(a.map(m => m.name))) }) : tt('Je bent nog alleen');
      return asks + row('data-spenv', esc(String(env.name || '').trim() || tt('Samen plannen')), Omgeving.off ? tt('Staat even uit') : Omgeving.error && o.length ? tt('Nog niet alles is verstuurd') : sub);
    }
    if (asks) return asks;
    return Omgeving.can ? row('data-spstart', tt('Samen plannen'), tt('Maak je weken en diners samen met een huisgenoot')) : '';
  }
  const slotHtml = () => `<div class="sp-slot">${slotInner()}</div>`;
  function bind(root = document) {
    root.querySelectorAll('[data-spstart]').forEach(b => b.onclick = openStart);
    root.querySelectorAll('[data-spenv]').forEach(b => b.onclick = openEnv);
    root.querySelectorAll('[data-spask]').forEach(b => b.onclick = () => openAnswer(b.dataset.spask));
  }
  let drawn = '';
  function refresh() {
    const now = slotInner();
    document.querySelectorAll('.sp-slot').forEach(el => { if (el.innerHTML && now === drawn && el.dataset.s === '1') return; el.innerHTML = now; el.dataset.s = '1'; bind(el); });
    drawn = now;
    Importer.renderBanner();
  }
  // Melding op het beginscherm, op de plek van een ontvangen recept
  function bannerHtml() {
    const x = Omgeving.invited[0]; if (!x || Omgeving.env) return '';
    return `<div class="acc-avatar inbox-av" aria-hidden="true">${esc((x.by || '?').charAt(0).toUpperCase())}</div><div class="inbox-text"><strong>${tt('{n} vraagt je om samen te plannen', { n: esc(x.by || tt('Iemand')) })}</strong><small>${esc(inviteName(x))}</small></div>
      <button class="btn small" data-spask="${esc(x.id)}">${tt('Bekijken')}</button>`;
  }

  /* ---------- Vensters ---------- */
  function sheet(title, html) {
    const s = openAccSheet(`<div class="sheet-head"><h3>${title}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>${html}<p class="sync-msg" data-err role="alert" hidden></p>`, title);
    sheetDrag(s); Weeks.closeOnLeave(s); return s;
  }
  // Knop met wachten en een foutmelding in het venster zelf
  const act = (s, b, fn) => { if (b) b.onclick = async () => {
    const err = s.$('[data-err]'), all = [...s.el.querySelectorAll('.sheet button:not([data-close])')].filter(x => !x.disabled); all.forEach(x => { x.disabled = true; }); err.hidden = true;
    try { await fn(); } catch (e) { err.hidden = false; err.textContent = shareErr(e); err.scrollIntoView({ block: 'nearest' }); }
    all.forEach(x => { x.disabled = false; });
  }; };
  const nameField = value => `<label class="sp-l" for="spName">${tt('Naam')}</label><input class="msg-in sp-name" id="spName" maxlength="40" placeholder="${EXAMPLE}" value="${esc(value)}" autocomplete="off" enterkeyhint="done">`;
  async function picker(s, onChange) {
    const box = s.$('#spWho'), sel = new Set();
    try {
      const d = await loadPeople(); if (!box.isConnected) return sel;
      peopleRow(box, { people: d.people, top: d.top, selected: sel, single: true, title: tt('Wie vraag je?'), disabled: p => p.accept ? '' : tt('ontvangt geen recepten'), onChange, invites: d.invites });
    } catch (e) { box.innerHTML = `<p class="people-none">${esc(shareErr(e))}</p>`; }
    return sel;
  }
  const HOW = () => `<ul class="sp-how"><li>${tt('Nieuwe weken en diners zijn vanzelf van jullie samen. Allebei kun je alles veranderen.')}</li><li>${tt('Jullie krijgen een gezamenlijke boodschappenlijst.')}</li><li>${tt('Weken en diners die je al had, blijven van jou alleen.')}</li><li>${tt('De ander kan de recepten daarin openen, zonder jouw notities. Wat je bij de kookplanning van een diner invult, ziet de ander wel.')}</li></ul>`;

  async function openStart() {
    const s = sheet(tt('Samen plannen'), `<p class="acc-sheet-text">${tt('Maak je weekplanning en je diners samen met een huisgenoot.')}</p>${HOW()}
      ${nameField('')}<p class="small-note">${tt('Mag leeg blijven. Jullie kunnen de naam later allebei veranderen.')}</p>
      <div id="spWho"><p class="people-none">${tt('Laden…')}</p></div>
      <button type="button" class="btn" id="spGo" disabled>${tt('Vraag om mee te doen')}</button><p class="small-note">${tt('Dit is een proef. Gaat er iets mis, laat het dan weten.')}</p>`);
    const go = s.$('#spGo'); let sel = new Set();
    act(s, go, async () => {
      if (!sel.size) return;
      if (!Omgeving.env) await Omgeving.create(s.$('#spName').value.trim());
      if (!Omgeving.env) throw new Error(Omgeving.error || tt('Geen verbinding met de server.'));
      await ask(sel); s.close();
    });
    sel = await picker(s, () => { go.disabled = !sel.size; });
  }
  async function ask(sel) {
    const r = await Omgeving.invite([...sel]);
    if (!r.asked?.length) throw new Error(tt('Vragen lukte niet. Misschien ontvangt deze persoon geen recepten.'));
    refresh(); toast(tt('{n} krijgt je vraag in Ricetta', { n: list(r.asked) }));
  }

  function openAnswer(id) {
    const x = Omgeving.invited.find(y => y.id === id); if (!x) return;
    const by = x.by || tt('Iemand'), busy = !!Omgeving.env, more = (x.members || []).filter(n => n !== x.by);
    const s = sheet(tt('Samen plannen'), `<p class="sp-ask">${tt('{n} vraagt je om samen te plannen', { n: `<b>${esc(by)}</b>` })}</p>${String(x.name || '').trim() ? `<p class="sp-big">${esc(x.name)}</p>` : ''}${more.length ? `<p class="acc-sheet-text">${tt('Ook {n} doet mee.', { n: esc(list(more)) })}</p>` : ''}${HOW()}
      ${busy ? `<p class="acc-sheet-text warn">${tt('Je plant al samen met iemand. Stop daar eerst mee.')}</p>` : `<button type="button" class="btn" id="spYes">${tt('Ja, ik doe mee')}</button>`}<button type="button" class="btn ghost" id="spNo">${tt('Nee, liever niet')}</button>`);
    act(s, s.$('#spYes'), async () => {
      await Omgeving.answer(id, true);
      if (!Omgeving.env) throw new Error(Omgeving.error || tt('Geen verbinding met de server.'));
      Samen.soon(100); refresh(); s.close(); toast(tt('Je doet mee met {t}', { t: nameOf(Omgeving.env) }));
      if (!location.hash.startsWith('#/menus')) location.hash = '#/menus';
    });
    act(s, s.$('#spNo'), async () => { await Omgeving.answer(id, false); refresh(); s.close(); });
  }

  function openEnv() {
    if (!Omgeving.env) return;
    const s = sheet(tt('Samen plannen'), '<div id="spBox"></div>'), box = s.$('#spBox');
    let sel = new Set(), before = '';
    const draw = () => {
      const env = Omgeving.env; if (!env || !s.el.isConnected) return;
      const key = JSON.stringify([env.name, env.members, env.owner, Omgeving.error]); if (key === before) return;
      if (before && box.contains(document.activeElement) && document.activeElement.id === 'spName') return;   // niet onder je vingers opnieuw tekenen
      before = key;
      const owner = env.owner === me(), alone = !others(env).length && !asked(env).length;
      box.innerHTML = `${nameField(env.name || '')}<button type="button" class="btn small" id="spSave" hidden>${tt('Bewaar naam')}</button>
        <p class="people-head">${tt('Wie doen er mee')}</p><ul class="people my-people">${env.members.map(m => `<li>${avatarHtml(m.name)}<b>${esc(m.name)}<small>${[m.id === me() ? tt('jij') : '', m.asked ? tt('nog geen antwoord') : ''].filter(Boolean).join(' · ')}</small></b>${owner && m.asked ? `<button type="button" class="link danger" data-spback="${m.id}">${tt('Intrekken')}</button>` : ''}</li>`).join('')}</ul>
        ${owner && alone ? `<div id="spWho"><p class="people-none">${tt('Laden…')}</p></div><button type="button" class="btn" id="spGo" disabled>${tt('Vraag om mee te doen')}</button>` : ''}
        ${Omgeving.error ? `<p class="acc-sheet-text warn">${tt('Nog niet alles is verstuurd')}: ${esc(Omgeving.error)}</p>` : ''}${HOW()}
        <button type="button" class="btn ghost" id="spStop">${tt('Stoppen met samen plannen')}</button>`;
      const name = s.$('#spName'), save = s.$('#spSave');
      name.oninput = () => { save.hidden = name.value.trim() === String(env.name || ''); };
      name.onkeydown = e => { if (e.key === 'Enter' && !save.hidden) save.click(); };
      act(s, save, async () => { await Omgeving.rename(name.value.trim()); name.blur(); save.hidden = true; refresh(); draw(); toast(tt('Naam bewaard')); });
      box.querySelectorAll('[data-spback]').forEach(b => act(s, b, async () => { await Omgeving.kick(+b.dataset.spback); refresh(); draw(); }));
      if (s.$('#spGo')) { act(s, s.$('#spGo'), async () => { if (sel.size) { await ask(sel); draw(); } }); picker(s, () => { s.$('#spGo').disabled = !sel.size; }).then(x => { sel = x; }); }
      act(s, s.$('#spStop'), async () => {
        if (!confirm(others(env).length ? tt('Stoppen met samen plannen? Je houdt een eigen kopie van alle weken en diners. De ander gaat gewoon verder.') : tt('Stoppen met samen plannen? Je houdt een eigen kopie van alle weken en diners.'))) return;
        await Omgeving.leave(); s.close();
      });
    };
    draw();
    const off = Omgeving.listen(() => { if (!s.el.isConnected) return off(); draw(); });
  }

  /* ---------- Er kwam iets binnen ---------- */
  let listId = null;
  Omgeving.listen(() => {
    const l = Omgeving.env?.list || null; if (l !== listId) { listId = l; if (l) Samen.soon(100); }   // de gezamenlijke boodschappenlijst erbij
    refresh();
  });
  Omgeving.onChange = async () => { await loadRecipes(); await Weeks.remote(); await Menus.remote(); };
  const gone = new Map();   // week of menu → wie het weghaalde
  Omgeving.onGone = (id, om, lost) => {
    gone.set(id, { n: om.by === me() ? '' : nameById(om.by), priv: !om.base, old: om.at < Date.now() - 29 * 864e5 });   // zonder inhoud: de maker houdt hem voortaan voor zichzelf
    if (lost && !Weeks.isOpen(id) && !Menus.isOpen(id)) goneToast(id);
  };
  function goneToast(id) {
    const { n = '', priv = false, old = false } = gone.get(id) || {}, undo = { label: tt('Terughalen'), fn: () => bringBack(id) };
    if (isMenu(id)) {
      if (priv && old) return toast(tt('Dit menu is er niet meer'));
      if (priv) return toast(n ? tt('{n} houdt dit menu voortaan voor zichzelf', { n }) : tt('Dit menu is nu alleen van jou'));
      return toast(n ? tt('{n} heeft dit menu verwijderd', { n }) : tt('Dit menu is op een ander toestel verwijderd'), undo);
    }
    if (priv && old) return toast(tt('Deze week is er niet meer'));   // lang geleden verwijderd
    if (priv) return toast(n ? tt('{n} houdt deze week voortaan voor zichzelf', { n }) : tt('Deze week is nu alleen van jou'));
    toast(n ? tt('{n} heeft deze week verwijderd', { n }) : tt('Deze week is op een ander toestel verwijderd'), undo);
  }
  async function bringBack(id) {
    try { await Omgeving.restore(id); await loadRecipes(); await Menus.remote(); toast(isMenu(id) ? tt('Het menu is terug') : tt('De week is terug')); } catch (e) { toast(shareErr(e)); }
  }
  /* Een week of menu van jezelf voortaan samen, of andersom. Eerst staat de nieuwe er, dan pas gaat de oude weg. Geeft de nieuwe.
     edit: wat er meteen aan verandert (record → record) */
  async function move(id, shared, newId, edit = x => x) {
    const offline = () => tt('Dit kan alleen met internet. Probeer het straks opnieuw.');
    if (!await Omgeving.fresh()) throw new Error((navigator.onLine !== false && Omgeving.error) || offline());   // eerst alles van de ander binnen: na het omzetten is het bij de server echt weg
    const now = await DB.get(id); if (!now || now.deleted) throw new Error(isMenu(id) || now?.type === 'menu' ? tt('Dit menu is op een ander toestel verwijderd') : tt('Deze week is op een ander toestel verwijderd'));
    const { om, draft, fromUser, updatedAt, ...rest } = JSON.parse(JSON.stringify(edit(now)));
    const x = { ...rest, id: newId };
    if (!shared) await Omgeving.own(x);
    await DB.put(x);
    if (shared) {
      await Omgeving.sync();
      if (!(await DB.get(x.id))?.om?.rev) { const why = Omgeving.error; await Omgeving.drop(x.id); throw new Error(why || offline()); }   // niet aangekomen: dan blijft het van jezelf
      await DB.remove(id);
    } else { await Omgeving.drop(id, { priv: true }); Omgeving.sync(); }
    return x;
  }
  Omgeving.onLeft = async (was, rem) => {
    listId = null; await loadRecipes(); refresh();
    if (/^#\/menu\/__om-/.test(decodeURIComponent(location.hash))) location.hash = '#/menus'; else await Menus.remote();
    const by = rem && !rem.self && rem.by;
    toast(by ? tt('{n} heeft je weggehaald bij {t}. Je houdt een eigen kopie van alle weken en diners.', { n: by, t: nameOf(was) }) : tt('Je plant niet meer samen. Je houdt een eigen kopie van alle weken en diners.'));
  };

  return { nameOf, nameById, isShared, plan, mayMove, move, tag, slotHtml, bind, refresh, bannerHtml, openEnv, openStart, goneToast, bringBack, list: () => Omgeving.env?.list ? Samen.PRE + Omgeving.env.list : null };
})();
