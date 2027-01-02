'use strict';

/* Samen plannen: de schermen. Het halen, brengen en samenvoegen zelf zit in omgeving.js.
   Hier: de regel bovenaan Menu's, beginnen, ja of nee zeggen op een vraag, de naam, wie er meedoen en stoppen. */
const Plannen = (() => {
  const EXAMPLE = 'La Famiglia Rossi', MAX = 6;   // MAX: zoals OMG_MEMBERS op de server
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
  const tag = w => isShared(w) && Omgeving.env ? `<span class="sp-tag">${ICONS.together}<span>${esc(nameOf(Omgeving.env))}</span></span>` : '';
  // In het overzicht alleen het icoon, voor de naam van de week of het menu
  const mark = w => isShared(w) && Omgeving.env ? `<span class="sp-mark" role="img" aria-label="${esc(nameOf(Omgeving.env))}">${ICONS.together}</span>` : '';

  /* ---------- Bovenaan Menu's ----------
     In de bovenbalk, naast het accounticoon, een knop (agenda met twee mensen) naar het venster; alleen een vraag van iemand staat op de pagina zelf, want daar moet je op antwoorden. */
  const slotInner = () => Omgeving.invited.map(x => `<button type="button" class="sp-row ask" data-spask="${esc(x.id)}"><span class="sp-ic" aria-hidden="true">${ICONS.people}</span><span class="sp-t"><b>${tt('{n} vraagt je om samen te plannen', { n: esc(x.by || tt('Iemand')) })}</b><small>${esc(inviteName(x))}</small></span><span class="mm-go" aria-hidden="true">›</span></button>`).join('');
  function topInner() {
    const env = Omgeving.env, btn = (attr, label, cls = '', dot = '') => `<button type="button" class="sp-topbtn${cls}" ${attr} aria-label="${esc(label)}" title="${esc(label)}">${ICONS.together}${dot}</button>`;
    if (!env) return Omgeving.can && !Omgeving.invited.length ? btn('data-spstart', tt('Samen plannen'), ' start') : '';
    const o = others(env), a = asked(env), stuck = !Omgeving.off && Omgeving.error && o.length;
    const sub = Omgeving.off ? tt('Staat even uit') : stuck ? tt('Nog niet alles is verstuurd') : o.length ? tt('Samen met {n}', { n: list(o.map(m => m.name)) }) : a.length ? tt('Wacht op {n}', { n: list(a.map(m => m.name)) }) : tt('Je bent nog alleen');
    return btn('data-spenv', `${String(env.name || '').trim() || tt('Samen plannen')}: ${sub}`, '', stuck ? '<i class="sp-dot" aria-hidden="true"></i>' : '');
  }
  // Bovenaan het tabblad Brigade: met wie je samen plant en wie wat is. Het pennetje opent het venster.
  // In- of uitgeklapt wordt per toestel onthouden; ingeklapt blijft de familienaam over.
  const TEAM_SHUT = 'ricetta-samen-dicht', teamShut = () => { try { return localStorage.getItem(TEAM_SHUT) === '1'; } catch { return false; } };
  function teamInner() {
    const env = Omgeving.env, head = `<p class="opt-head">${tt('Mijn brigade')}</p>`;
    if (!env) return Omgeving.invited.length ? head + slotInner() : Omgeving.can ? `${head}<div class="sp-team"><p>${tt('Je plant nog met niemand samen.')}</p><button type="button" class="btn small" data-spstart>${tt('Beginnen')}</button></div>` : '';
    const title = String(env.name || '').trim(), alone = env.members.length < 2;
    const who = m => { const r = roleOf(env, m), self = m.id === me(); return `<li>${HATS[r] ? `<span class="sp-role ${r}">${HATS[r]}</span>` : ''}<span><b>${esc(m.name)}</b> <small>${[roleName(r) || tt('nog geen antwoord'), self ? tt('jij') : ''].filter(Boolean).join(' · ')}</small></span></li>`; };
    const shut = teamShut(), fold = shut ? tt('Uitklappen') : tt('Inklappen');
    const acts = `<span class="sp-btns">${shut ? '' : `<button type="button" class="icon-btn" data-spenv aria-label="${tt('Samen plannen wijzigen')}" title="${tt('Wijzigen')}">${ICONS.edit}</button>`}<button type="button" class="icon-btn sp-fold" data-spfold aria-expanded="${!shut}" aria-label="${tt('Mijn brigade')}: ${fold}" title="${fold}">${ICONS.chevron}</button></span>`;
    // Ingeklapt: op één rij de rondjes van wie meedoet (wie nog geen antwoord gaf niet). Zonder familienaam staan ze vooraan; uitgeklapt staan de knoppen dan naast de eerste
    const joined = env.members.filter(m => !m.asked);
    const faces = shut ? `<span class="sp-faces" role="img" aria-label="${esc(joined.map(m => m.name).join(', '))}">${joined.map(m => avatarHtml(m.name)).join('')}</span>` : '';
    const name = title ? `<strong>${esc(title)}</strong>` : '';
    const list = shut ? '' : `<div><ul>${env.members.map(who).join('')}</ul>${alone ? `<p>${tt('Je bent nog alleen')}</p>` : ''}${Omgeving.off ? `<p>${tt('Staat even uit')}</p>` : ''}</div>`;
    return `${head}<div class="sp-team${name || shut ? ' named' : ''}">${name || shut ? `<div class="sp-fam">${name}${faces}${acts}</div>${list}` : list + acts}</div>`;
  }
  // Het kopje boven de andere brigadeleden. Wie bovenaan niets over samen plannen ziet, heeft maar één lijst: dan heet die Mijn brigade.
  const restHead = () => teamInner() ? tt('Andere chefs') : tt('Mijn brigade');
  const teamHtml = () => `<div class="sp-brig">${teamInner()}</div>`;
  const slotHtml = () => `<div class="sp-slot">${slotInner()}</div>`;
  const topHtml = () => `<span class="sp-top">${topInner()}</span>`;
  function bind(root = document) {
    root.querySelectorAll('[data-spstart]').forEach(b => b.onclick = e => openStart(e));
    root.querySelectorAll('[data-spenv]').forEach(b => b.onclick = e => openEnv(e));
    root.querySelectorAll('[data-spfold]').forEach(b => b.onclick = () => {
      try { if (teamShut()) localStorage.removeItem(TEAM_SHUT); else localStorage.setItem(TEAM_SHUT, '1'); } catch { return; }
      const box = b.closest('.sp-brig'); refresh(); box.querySelector('[data-spfold]')?.focus({ preventScroll: true });
    });
    root.querySelectorAll('[data-spask]').forEach(b => b.onclick = () => openAnswer(b.dataset.spask));
  }
  function refresh() {
    for (const [sel, now] of [['.sp-slot', slotInner()], ['.sp-top', topInner()], ['.sp-brig', teamInner()]]) document.querySelectorAll(sel).forEach(el => { if (el._now === now) return; el.innerHTML = el._now = now; bind(el); });
    document.querySelectorAll('[data-sprest]').forEach(el => { el.textContent = restHead(); });
    document.querySelectorAll('[data-sphouse]').forEach(b => { if (b.onclick) drawHouse(b); });
    Importer.renderBanner();
  }
  /* ---------- Wie is wat ----------
     De Chef-kok is wie begon en blijft dat. Een Sous-chef kan ook vragen en Apprenti's weghalen. Een server van voor v1.98.0 stuurt geen rollen: dan telt env.owner. */
  const roles = env => env.members.some(m => m.role);
  const roleOf = (env, m) => m.asked ? 'asked' : (roles(env) ? m.role === 'chef' : m.id === env.owner) ? 'chef' : m.role === 'sous' ? 'sous' : 'apprenti';
  const myRole = env => { const m = env.members.find(x => x.id === me()); return m ? roleOf(env, m) : ''; };
  const leads = env => ['chef', 'sous'].includes(myRole(env));
  const mayKick = (env, id) => { const m = env.members.find(x => x.id === id); return !!m && id !== me() && (myRole(env) === 'chef' || (myRole(env) === 'sous' && ['asked', 'apprenti'].includes(roleOf(env, m)))); };
  // Hoge muts, lage muts, bandana
  const HATS = {
    chef: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.6 21v-4L5.6 5.4C5.4 4 8.2 2.9 12 2.9s6.6 1.1 6.4 2.5L16.4 17v4z"/><path d="M7.6 17.2h8.8M9.5 7.4l.8 6.4M14.5 7.4l-.8 6.4"/></svg>',
    sous: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.8 19.5v-5.1A3.4 3.4 0 1 1 7.9 7.8 4.9 4.9 0 0 1 16.1 7.8 3.4 3.4 0 1 1 17.2 14.4v5.1z"/><path d="M6.8 16.6h10.4"/></svg>',
    apprenti: '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(-.6 -1.9)"><path d="M3.4 18.2C3.2 12.2 6.2 8 10.9 8c4.6 0 7.5 3.7 7.5 8.6-4.9-1.5-10.3-1-15 1.6z"/><path d="M18.4 16.6l3.6-2M18.4 16.6l2.6 3.2"/><circle cx="8.2" cy="13" r=".95" fill="currentColor" stroke="none"/><circle cx="12" cy="11.4" r=".95" fill="currentColor" stroke="none"/><circle cx="14.6" cy="14" r=".95" fill="currentColor" stroke="none"/></g></svg>',
  };
  const roleName = r => ({ chef: tt('Chef-kok'), sous: tt('Sous-chef'), apprenti: tt('Apprenti') })[r] || '';

  /* De knop op de pagina van een brigadelid: met diegene beginnen, of erbij vragen */
  function drawHouse(b) {
    const id = +b.dataset.sphouse, env = Omgeving.env, m = env?.members.find(x => x.id === id), label = m ? m.asked ? tt('Samen plannen: nog geen antwoord') : tt('Jullie plannen samen') : tt('Samen plannen');
    b.hidden = Omgeving.off || (!m && !b._accept) || !(env ? m || leads(env) && env.members.length < MAX : Omgeving.can && !Omgeving.invited.length);
    const html = ICONS.together; if (b._now !== html) b.innerHTML = b._now = html;
    b.setAttribute('aria-label', label); b.title = label;
  }
  function bindHouse(b, p) {
    if (!b) return;
    b._accept = p.accept;
    b.onclick = e => { const id = +b.dataset.sphouse, env = Omgeving.env; if (!env) return openStart(e, id); openEnv(e, env.members.some(m => m.id === id) ? 0 : id); };
    drawHouse(b);
  }
  // Melding op het beginscherm, op de plek van een ontvangen recept
  function bannerHtml() {
    const x = Omgeving.invited[0]; if (!x || Omgeving.env) return '';
    return `<div class="acc-avatar inbox-av" aria-hidden="true">${esc((x.by || '?').charAt(0).toUpperCase())}</div><div class="inbox-text"><strong>${tt('{n} vraagt je om samen te plannen', { n: esc(x.by || tt('Iemand')) })}</strong><small>${esc(inviteName(x))}</small></div>
      <button class="btn small" data-spask="${esc(x.id)}">${tt('Bekijken')}</button>`;
  }

  // Recepten van anderen die in jullie weken en diners staan: ook te kiezen voor een andere dag of gang
  const borrowed = (q = '') => [...state.lent.values()].filter(r => r.om?.by && r.om.by !== me() && String(r.title || '').trim() && (!q || searchKey(r.title).includes(q))).sort((a, b) => a.title.localeCompare(b.title, 'nl'));

  /* ---------- Vensters ---------- */
  function sheet(title, html) {
    const s = openAccSheet(`<div class="sheet-head"><h3>${title}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>${html}<p class="sync-msg" data-err role="alert" hidden></p>`, title);
    sheetDrag(s); Weeks.closeOnLeave(s); return s;
  }
  const oops = e => navigator.onLine === false ? tt('Geen internet. Probeer het straks opnieuw.') : shareErr(e);   // dit gebeurt niet vanzelf later
  // Knop met wachten en een foutmelding in het venster zelf
  const act = (s, b, fn) => { if (b) b.onclick = async () => {
    const err = s.$('[data-err]'), all = [...s.el.querySelectorAll('.sheet button:not([data-close])')].filter(x => !x.disabled); all.forEach(x => { x.disabled = true; }); err.hidden = true;
    try { await fn(); } catch (e) { err.hidden = false; err.textContent = oops(e); err.scrollIntoView({ block: 'nearest' }); }
    all.forEach(x => { x.disabled = false; });
  }; };
  const nameField = value => `<label class="sp-l" for="spName">${tt('Naam')}</label><input class="msg-in sp-name" id="spName" maxlength="40" placeholder="${EXAMPLE}" value="${esc(value)}" autocomplete="off" enterkeyhint="done">`;
  async function picker(s, onChange, init = []) {
    const box = s.$('#spWho'), sel = new Set(init), why = p => { const m = (Omgeving.env?.members || []).find(x => x.id === p.id); return m ? m.asked ? tt('al gevraagd') : tt('doet al mee') : p.accept ? '' : tt('ontvangt geen recepten'); };
    try {
      const d = await loadPeople(); if (!box.isConnected) return sel;
      for (const id of [...sel]) { const p = d.people.find(x => x.id === id); if (!p || why(p)) sel.delete(id); }
      peopleRow(box, { people: d.people, top: d.top, selected: sel, single: true, title: tt('Wie vraag je?'), disabled: why, onChange, invites: d.invites });
      box.querySelector('.ppl.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    } catch (e) { box.innerHTML = `<p class="people-none">${esc(shareErr(e))}</p>`; }
    return sel;
  }
  const HOW = (own = tt('Weken en diners die je al had, blijven van jou alleen.')) => `<ul class="sp-how"><li>${tt('Nieuwe weken en diners zijn vanzelf van jullie samen. Wie meedoet, kan alles veranderen.')}</li><li>${tt('Jullie krijgen een gezamenlijke boodschappenlijst.')}</li><li>${own}</li><li>${tt('Wie meedoet, kan de recepten daarin openen, ook als ze op Privé staan, maar zonder jouw notities. Wat je bij de kookplanning van een diner invult, is wel te zien.')}</li></ul>`;

  /* ---------- Al je weken samen, vanuit het deelmenu van een week ---------- */
  const weekRow = () => { const env = plan(), o = env ? others(env) : [], a = env ? asked(env) : [];
    if (Omgeving.off || (!env && (!Omgeving.can || Omgeving.invited.length))) return '';
    return `<button type="button" class="sp-row sp-all" id="wsAll"><span class="sp-ic" aria-hidden="true">${ICONS.together}</span><span class="sp-t"><b>${tt('Samen plannen')}</b><small>${o.length ? tt('Met {n}, in dezelfde planning', { n: esc(list(o.map(m => m.name))) }) : a.length ? tt('Wacht op {n}', { n: esc(list(a.map(m => m.name))) }) : tt('Deel al je weken met je huisgenoot')}</small></span><span class="mm-go" aria-hidden="true">›</span></button>`; };
  const weekList = l => `<ul class="sp-weeks">${l.map(w => `<li><b>${esc(Weeks.title(w))}</b> <span>${esc(Weeks.range(w))}</span></li>`).join('')}</ul>`;
  async function openWeeks(e) {
    if (opening) return;
    opening = true; let l; try { l = await Weeks.own(); } finally { opening = false; }
    const env = plan();
    if (!env || !(others(env).length || asked(env).length)) return openStart(e);   // ook als er (nog) niemand meedoet
    if (!l.length) { openEnv(); return toast(tt('Je lopende en komende weken zijn al van jullie samen')); }
    const o = others(env), n = esc(list((o.length ? o : asked(env)).map(m => m.name)));
    const s = sheet(tt('Samen plannen'), `<p class="acc-sheet-text">${o.length ? tt('Deze weken worden van jullie samen. {n} kan ze zien en veranderen.', { n }) : tt('Deze weken worden van jullie samen zodra {n} ja zegt.', { n })}</p><div id="spList">${weekList(l)}</div>
      <p class="small-note">${tt('De recepten in deze weken gaan mee, ook als ze op Privé staan. Oude weken blijven van jou alleen.')}</p><button type="button" class="btn" id="spAll">${tt('Deel deze weken')}</button>`);
    Weeks.ignoreDouble(s, e);
    act(s, s.$('#spAll'), async () => { s.$('#spAll').textContent = tt('Bezig…'); try { await Weeks.shareOwn(s.close); } catch (err) { if (!s.el.isConnected) toast(oops(err)); s.$('#spAll').textContent = tt('Deel deze weken'); s.$('#spList').innerHTML = weekList(await Weeks.own()); throw err; } toast(tt('Je weken zijn nu van jullie samen')); });
  }

  // Je lopende en komende weken gaan meteen mee, waar je ook begint
  // who: iemand die vast gekozen is
  let opening = false;   // de weken lezen duurt even bij veel recepten: een tweede tik opent dan geen tweede venster
  async function openStart(e, who = 0) {
    if (opening) return;
    opening = true; let weeks; try { weeks = await Weeks.own(); } finally { opening = false; }
    const s = sheet(tt('Samen plannen'), `<p class="acc-sheet-text">${tt('Maak je weekplanning en je diners samen met iemand uit je brigade.')}</p>${weeks.length ? `<p class="acc-sheet-text">${tt('Deze weken gaan meteen mee:')}</p>${weekList(weeks)}${HOW(tt('Oude weken en diners die je al had, blijven van jou alleen.'))}` : HOW()}
      ${nameField(Omgeving.env?.name || '')}<p class="small-note">${tt('Mag leeg blijven. De naam kun je later nog veranderen.')}</p>
      <div id="spWho"><p class="people-none">${tt('Laden…')}</p></div>
      <button type="button" class="btn" id="spGo" disabled>${tt('Vraag om mee te doen')}</button><p class="small-note">${tt('Dit is een proef. Gaat er iets mis, laat het dan weten.')}</p>`);
    const go = s.$('#spGo'); let sel = new Set(); if (e) Weeks.ignoreDouble(s, e);
    act(s, go, async () => {
      if (!sel.size) return;
      const name = s.$('#spName').value.trim();
      if (!Omgeving.env) await Omgeving.create(name); else if (name !== String(Omgeving.env.name || '')) await Omgeving.rename(name);
      if (!Omgeving.env) throw new Error(Omgeving.error || tt('Geen verbinding met de server.'));
      await ask(sel);
      if (!weeks.length) return s.close();
      go.textContent = tt('Bezig…');
      try { await Weeks.shareOwn(s.close); } catch (err) { if (s.el.isConnected) { s.close(); await openWeeks(); } toast(oops(err)); }   // de vraag is al weg: alleen de weken nog een keer proberen
    });
    sel = await picker(s, () => { go.disabled = !sel.size; }, who ? [who] : []); go.disabled = !sel.size;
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

  // who: iemand om erbij te vragen, vast gekozen
  function openEnv(e, who = 0) {
    if (!Omgeving.env) return;
    const s = sheet(tt('Samen plannen'), '<div id="spBox"></div>'), box = s.$('#spBox');
    if (e) Weeks.ignoreDouble(s, e);
    let sel = new Set(who ? [who] : []), before = '', more = !!who, bin = 0;   // more: 'Nog iemand vragen' is open; bin: hoeveel er onlangs verwijderd zijn
    const draw = () => {
      const env = Omgeving.env; if (!env || !s.el.isConnected) return;
      const key = JSON.stringify([env.name, env.members, env.owner, Omgeving.error, Omgeving.off, more, bin]); if (key === before) return;
      if (before && box.contains(document.activeElement) && document.activeElement.id === 'spName') return;   // niet onder je vingers opnieuw tekenen
      const typed = before && !s.$('#spSave').hidden ? s.$('#spName').value : null;   // een half getypte naam blijft staan
      before = key;
      const mine = myRole(env), owner = leads(env), alone = !others(env).length && !asked(env).length, full = env.members.length >= MAX, pick = owner && !full && (alone || more);
      const row = m => {
        const r = roleOf(env, m), self = m.id === me(), b = (attr, text, label, cls = '') => `<button type="button" class="link${cls}" ${attr}="${m.id}" aria-label="${esc(label)}">${text}</button>`;
        const acts = m.asked ? owner ? b('data-spback', tt('Intrekken'), tt('Vraag aan {n} intrekken', { n: m.name }), ' danger') : ''
          : (owner && roles(env) && r === 'apprenti' ? b('data-spsous', tt('Maak Sous-chef'), tt('{n} Sous-chef maken', { n: m.name })) : '')
          + (r === 'sous' && self ? b('data-spapp', tt('Stop als Sous-chef'), tt('Stop als Sous-chef')) : r === 'sous' && mine === 'chef' ? b('data-spapp', tt('Maak weer Apprenti'), tt('{n} weer Apprenti maken', { n: m.name })) : '')
          + (mayKick(env, m.id) ? b('data-spout', tt('Weghalen'), tt('{n} weghalen', { n: m.name }), ' danger') : '');
        return `<li>${avatarHtml(m.name)}<b>${esc(m.name)}<small>${[m.asked ? tt('nog geen antwoord') : `<span class="sp-role ${r}">${HATS[r]}${roleName(r)}</span>`, self ? tt('jij') : ''].filter(Boolean).join(' · ')}</small>${acts ? `<span class="sp-acts">${acts}</span>` : ''}</b></li>`;
      };
      const heads = env.members.filter(m => ['chef', 'sous'].includes(roleOf(env, m))), n = esc(list(heads.map(m => m.name)));
      const note = !owner ? heads.length ? heads.length > 1 ? tt('{n} kunnen iemand erbij vragen of weghalen.', { n }) : tt('{n} kan iemand erbij vragen of weghalen.', { n }) : ''
        : full ? tt('Je kunt met hooguit 6 mensen samen plannen.') : '';
      const rule = !roles(env) || !others(env).length ? '' : mine === 'chef' ? tt("Een Sous-chef kan ook mensen uitnodigen en Apprenti's weghalen. Jou kan niemand weghalen.") : mine === 'sous' ? tt("Als Sous-chef kun je mensen uitnodigen en Apprenti's weghalen.") : '';
      box.innerHTML = `${nameField(typed ?? (env.name || ''))}<button type="button" class="btn small" id="spSave"${typed === null ? ' hidden' : ''}>${tt('Bewaar naam')}</button>
        <p class="people-head">${tt('Wie doen er mee')}</p><ul class="people my-people sp-people">${env.members.map(row).join('')}</ul>
        ${[rule, note].filter(Boolean).map(t => `<p class="small-note">${t}</p>`).join('')}
        ${owner && !full && !pick ? `<button type="button" class="btn ghost" id="spMore">${ICONS.plus} ${tt('Nog iemand vragen')}</button>` : ''}
        ${pick ? `<div id="spWho"><p class="people-none">${tt('Laden…')}</p></div><button type="button" class="btn" id="spGo" disabled>${tt('Vraag om mee te doen')}</button>` : ''}
        ${Omgeving.off ? `<p class="acc-sheet-text warn">${tt('Staat even uit')}</p>` : ''}${Omgeving.error ? `<p class="acc-sheet-text warn">${tt('Nog niet alles is verstuurd')}: ${esc(Omgeving.error)}</p>` : ''}${HOW(tt('Lopende en komende weken die nog alleen van jou zijn, deel je via het deelmenu van een week.'))}
        ${bin ? `<button type="button" class="sp-bin" id="spBin"><span>${tt('Onlangs verwijderd')}</span><b>${bin}</b><span class="mm-go" aria-hidden="true">›</span></button>` : ''}
        <button type="button" class="btn ghost" id="spStop">${tt('Stoppen met samen plannen')}</button>`;
      const name = s.$('#spName'), save = s.$('#spSave');
      name.oninput = () => { save.hidden = name.value.trim() === String(env.name || ''); };
      name.onkeydown = e => { if (e.key === 'Enter' && !save.hidden) save.click(); };
      act(s, save, async () => { await Omgeving.rename(name.value.trim()); name.blur(); save.hidden = true; refresh(); draw(); toast(tt('Naam bewaard')); });
      box.querySelectorAll('[data-spback]').forEach(b => act(s, b, async () => { await Omgeving.kick(+b.dataset.spback); refresh(); draw(); }));
      box.querySelectorAll('[data-spout]').forEach(b => act(s, b, async () => {
        const id = +b.dataset.spout, n = nameById(id); if (!confirm(tt('{n} weghalen? {n} houdt een eigen kopie van alle weken en diners, en ziet niet meer wat jullie veranderen.', { n }))) return;
        name.blur(); await Omgeving.kick(id); refresh(); draw(); toast(tt('{n} doet niet meer mee', { n }));
      }));
      box.querySelectorAll('[data-spsous]').forEach(b => act(s, b, async () => {
        const id = +b.dataset.spsous, n = nameById(id); if (!confirm(tt("{n} Sous-chef maken? {n} kan dan mensen uit de eigen brigade uitnodigen, Apprenti's weghalen en anderen Sous-chef maken.", { n }))) return;
        name.blur(); try { await Omgeving.sous(id, true); } finally { refresh(); draw(); } toast(tt('{n} is nu Sous-chef', { n }));
      }));
      box.querySelectorAll('[data-spapp]').forEach(b => act(s, b, async () => {
        const id = +b.dataset.spapp, n = nameById(id), self = id === me();
        if (!confirm(self ? tt('Stoppen als Sous-chef? Je blijft meedoen, maar kunt niemand meer uitnodigen of weghalen.') : tt('{n} weer Apprenti maken? {n} blijft meedoen, maar kan niemand meer uitnodigen of weghalen.', { n }))) return;
        name.blur(); try { await Omgeving.sous(id, false); } finally { refresh(); draw(); } toast(self ? tt('Je bent nu Apprenti') : tt('{n} is nu Apprenti', { n }));
      }));
      if (s.$('#spMore')) s.$('#spMore').onclick = () => { name.blur(); more = true; draw(); };
      if (s.$('#spBin')) s.$('#spBin').onclick = e => { s.close(); openBin(e); };
      if (s.$('#spGo')) { act(s, s.$('#spGo'), async () => { if (sel.size) { await ask(sel); sel = new Set(); more = false; draw(); } }); const ready = () => { const go = s.$('#spGo'); if (go) go.disabled = !sel.size; }; picker(s, ready, [...sel].filter(id => !env.members.some(m => m.id === id))).then(x => { sel = x; ready(); }); }   // wie je koos blijft gekozen als er intussen iets verandert
      act(s, s.$('#spStop'), async () => {
        const o = others(env), next = mine === 'chef' && roles(env) && (o.find(m => m.role === 'sous') || o[0]);   // zo kiest de server het ook
        if (!confirm(o.length ? tt('Stoppen met samen plannen? Je houdt een eigen kopie van alle weken en diners. De rest gaat gewoon verder.') + (next ? ' ' + tt('{n} wordt dan Chef-kok.', { n: next.name }) : '') : tt('Stoppen met samen plannen? Je houdt een eigen kopie van alle weken en diners.'))) return;
        await Omgeving.leave(); s.close();
      });
    };
    const count = async () => { const n = (await Omgeving.trash()).length; if (n !== bin) { bin = n; draw(); } };
    draw(); count();
    const off = Omgeving.listen(() => { if (!s.el.isConnected) return off(); draw(); count(); });
  }

  // Wat iemand de laatste 30 dagen verwijderde
  async function openBin(e) {
    const s = sheet(tt('Onlangs verwijderd'), `<p class="acc-sheet-text">${tt('Een week of diner kun je 30 dagen lang terughalen. Dan staat het weer bij iedereen die meedoet.')}</p><ul class="sp-trash" id="spTrash"></ul>`); Weeks.ignoreDouble(s, e);
    const day = t => new Date(t).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long' });
    const draw = async () => {
      const l = await Omgeving.trash(), ul = s.$('#spTrash'); if (!s.el.isConnected) return;
      const who = x => x.by === me() ? tt('Verwijderd door jou op {d}', { d: day(x.at) }) : nameById(x.by) ? tt('Verwijderd door {n} op {d}', { n: esc(nameById(x.by)), d: day(x.at) }) : tt('Verwijderd op {d}', { d: day(x.at) });
      const html = l.length ? l.map(x => `<li><span><b>${esc(x.week ? /^\d{4}-\d\d-\d\d$/.test(x.start) ? `${Weeks.title(x)} · ${Weeks.range(x)}` : tt('Weekplanning') : x.title.trim() || tt('Menu'))}</b><small>${who(x)}</small></span><button type="button" class="btn small" data-spget="${esc(x.id)}">${tt('Terughalen')}</button></li>`).join('') : `<li class="people-none">${tt('Er is niets meer om terug te halen.')}</li>`;
      if (ul.dataset.s === html) return; ul.dataset.s = html; ul.innerHTML = html;
      ul.querySelectorAll('[data-spget]').forEach(b => act(s, b, async () => { await bringBack(b.dataset.spget); await draw(); }));
    };
    await draw();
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
    if (!Omgeving.env) return;   // je doet niet meer mee: daar komt al een eigen melding van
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
    try { await Omgeving.restore(id); await loadRecipes(); await Menus.remote(); toast(isMenu(id) ? tt('Het menu is terug') : tt('De week is terug')); } catch (e) { toast(oops(e)); }
  }
  /* Een week of menu van jezelf voortaan samen, of andersom. Eerst staat de nieuwe er, dan pas gaat de oude weg. Geeft de nieuwe.
     edit: wat er meteen aan verandert (record → record); last: voert de laatste stap uit, bijvoorbeeld in de wachtrij van wijzigingen */
  async function move(id, shared, newId, edit = x => x, last = fn => fn()) {
    const offline = () => tt('Dit kan alleen met internet. Probeer het straks opnieuw.');
    if (!await Omgeving.fresh()) throw new Error((navigator.onLine !== false && Omgeving.error) || offline());   // eerst alles van de ander binnen: na het omzetten is het bij de server echt weg
    const now = await DB.get(id); if (!now || now.deleted) throw new Error(isMenu(id) || now?.type === 'menu' ? tt('Dit menu is op een ander toestel verwijderd') : tt('Deze week is op een ander toestel verwijderd'));
    const copyOf = r => { const { om, draft, fromUser, updatedAt, ...rest } = JSON.parse(JSON.stringify(edit(r))); return { ...rest, id: newId }; };
    const x = copyOf(now), was = JSON.stringify(now);
    if (!shared) await Omgeving.own(x);
    await DB.put(x);
    if (shared) {
      await Omgeving.sync();
      if (!(await DB.get(x.id))?.om?.rev) { const why = Omgeving.error; await Omgeving.drop(x.id, { priv: true }); throw new Error(why || offline()); }   // niet aangekomen: dan blijft het van jezelf
      await last(async () => {   // versturen kan even duren: wat je intussen nog aan de oude veranderde, gaat ook mee
        const late = await DB.get(id);
        if (late && !late.deleted && JSON.stringify(late) !== was) await Omgeving.putFrom(copyOf(late), JSON.parse(JSON.stringify(x)));
        await DB.remove(id);
      });
    } else { await Omgeving.drop(id, { priv: true }); Omgeving.sync(); }
    return x;
  }
  Omgeving.onLeft = async (was, rem) => {
    listId = null; await loadRecipes(); refresh();
    if (/^#\/menu\/__om-/.test(decodeURIComponent(location.hash))) location.hash = '#/menus'; else await Menus.remote();
    const by = rem && !rem.self && rem.by;
    toast(by ? tt('{n} heeft je weggehaald bij {t}. Je houdt een eigen kopie van alle weken en diners.', { n: by, t: nameOf(was) }) : tt('Je plant niet meer samen. Je houdt een eigen kopie van alle weken en diners.'));
  };

  return { nameOf, nameById, mayKick, isShared, borrowed, plan, mayMove, move, tag, mark, slotHtml, topHtml, teamHtml, restHead, bind, bindHouse, refresh, bannerHtml, openEnv, openStart, weekRow, openWeeks, goneToast, bringBack, list: () => Omgeving.env?.list ? Samen.PRE + Omgeving.env.list : null };
})();
