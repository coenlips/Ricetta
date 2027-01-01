// Weekplanning: één tot zeven dagen achter elkaar, met per dag één of meer gerechten en een eigen aantal porties.
// Een week wordt bewaard als record '__week-…' en een gerecht zonder recept (naam met foto) als '__dish-…', zodat je het
// in latere weken weer kunt kiezen. Beide gaan mee met de online back-up. Bewust geen '__menu-…': een oudere versie van
// de app (op een ander toestel) zou zo'n record als menu willen tekenen en daarop vastlopen.
const Weeks = (() => {
  const PRE = '__week-', DISH = '__dish-';
  // Een week van jullie samen (omgeving.js) heeft een ander nummer, maar ziet er verder precies hetzelfde uit
  const isWeek = id => String(id || '').startsWith(PRE) || String(id || '').startsWith(Omgeving.W);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const toDate = s => new Date(s + 'T12:00');
  const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(toDate(s)) && iso(toDate(s)) === s;
  const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const loc = (d, o) => d.toLocaleDateString(I18N.locale, o);
  const short = d => loc(d, { weekday: 'short' }).replace('.', '');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const okPhoto = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
  const okPersons = (n, or = 4) => { n = Math.round(+n); return n >= 1 ? Math.min(n, 99) : or; };

  /* ---------- Bewaren ---------- */
  let dishes = new Map();   // gerechten zonder recept, op id
  let lent = new Map();     // en die van iemand met wie je samen plant: wel te zien, niet zelf te kiezen
  /* Een planning van één tot zeven dagen. In de opslag staan er altijd zeven (zo blijven een oudere versie van de app en de server
     ermee werken); 'len' zegt hoeveel ervan meedoen. Staat er toch een gerecht op een dag daarna, gezet door een oudere versie,
     dan telt die dag mee: er raakt nooit iets uit beeld. */
  const MAX = 7;
  const lenFor = (len, days) => { let n = Number.isInteger(len) && len >= 1 && len <= MAX ? len : MAX; (Array.isArray(days) ? days : []).slice(0, MAX).forEach((d, i) => { if (Array.isArray(d?.dishes) && d.dishes.length) n = Math.max(n, i + 1); }); return n; };
  // Alleen de dagen die meedoen, met geldige waarden, ook als een record beschadigd is
  function clean(w) {
    const persons = okPersons(w.persons), days = Array.isArray(w.days) ? w.days : [];
    const okDishes = l => (Array.isArray(l) ? l : []).filter(x => x && (x.id || x.dish));
    return { ...w, type: 'week', start: okDate(w.start) ? w.start : today(), persons, later: okDishes(w.later),
      days: Array.from({ length: lenFor(w.len, w.days) }, (_, i) => { const d = days[i] || {};
        return { ...d, id: String(d.id || `d${i}`), persons: okPersons(d.persons, persons), dishes: okDishes(d.dishes) }; }) };
  }
  // Om te bewaren: aangevuld tot zeven dagen, met lege dagen die al in de opslag stonden
  function pack(x, was) {
    const len = x.days.length, seen = new Set(x.days.map(d => d.id)), spare = (Array.isArray(was?.days) ? was.days : []).filter(d => d && d.id && !seen.has(String(d.id))).map(d => ({ ...d, dishes: [] }));
    const days = [...x.days, ...spare].slice(0, MAX); while (days.length < MAX) days.push({ id: uid(), persons: x.persons, dishes: [] });
    return { ...x, days, ...(len < MAX || x.len ? { len } : {}) };
  }
  // Andere dagen kiezen. Blijft het aantal gelijk of raken de nieuwe dagen de oude niet, dan schuift alles mee.
  // Anders blijft elk gerecht op zijn eigen datum staan. Wat niet meer past, gaat naar Later. by: welke oude dag de nieuwe eerste wordt.
  const offBy = (x, start, len) => { const off = Math.round((toDate(start) - toDate(x.start)) / 864e5); return len !== x.days.length && off < x.days.length && off + len > 0 ? off : 0; };
  function reshape(x, start, len) {
    if (len !== x.days.length) {
      const old = x.days, by = offBy(x, start, len), used = new Set();
      x.days = Array.from({ length: len }, (_, i) => { const d = old[i + by]; if (d) used.add(d); return d || { id: uid(), persons: x.persons, dishes: [] }; });
      old.filter(d => !used.has(d)).forEach(d => d.dishes.forEach(y => { x.later = [...without(x.later, y), y]; }));
    }
    x.start = start; return x;
  }
  async function all() {
    const rows = (await DB.all()).filter(r => !r.deleted);
    dishes = new Map(rows.filter(r => String(r.id).startsWith(DISH) && String(r.title || '').trim()).map(r => [r.id, r]));
    lent = new Map(rows.filter(r => String(r.id).startsWith(Omgeving.R)).map(r => [r.id, r]));
    return rows.filter(r => isWeek(r.id)).map(clean);
  }
  // Eén wijziging tegelijk, en altijd op de nieuwste versie uit de opslag: wat een ander toestel intussen veranderde, blijft staan.
  // Is alles bewaard, dan komt die nieuwste versie ook op het scherm.
  let queue = Promise.resolve(), pending = 0;
  const moved = new Map();   // net samen geworden: oud nummer → nieuw nummer, voor wat er nog op het oude scherm gebeurt
  const change = (w, fn) => { pending++; return (queue = queue.then(async () => {
    const now = await DB.get(moved.get(w.id) || w.id);
    if (!now || now.deleted) return null;   // op een ander toestel verwijderd: niet terugzetten
    const x = clean(now); fn(x); await DB.put(pack(x, now)); return x;
  }).then(x => { pending--; if (!x) gone(w); else if (!pending) show(x); return x; }, err => { pending--; toast(err.message); })); };
  // Venster sluiten als je naar een ander scherm gaat (bijvoorbeeld met de terugknop van de browser)
  let sheetNow = null;
  const closeOnLeave = s => { sheetNow = s; addEventListener('hashchange', () => s.close(), { once: true }); };
  // De tweede tik van dubbel tikken valt op het venster dat net opengaat: niet meetellen
  function ignoreDouble(s, e) {
    const t0 = Date.now();
    if (e) s.el.addEventListener('click', x => { if (Date.now() - t0 < 400 && Math.hypot(x.clientX - e.clientX, x.clientY - e.clientY) < 30) { x.stopPropagation(); x.preventDefault(); } }, true);
  }
  // Zelfde voor knoppen waarna er iets anders onder je vinger komt te staan, zonder venster
  function guard(e) {
    const t0 = Date.now(), stop = x => { if (Date.now() - t0 < 400 && Math.hypot(x.clientX - e.clientX, x.clientY - e.clientY) < 30) { x.stopPropagation(); x.preventDefault(); } };
    document.addEventListener('click', stop, true); setTimeout(() => document.removeEventListener('click', stop, true), 400);
  }
  // Naar het overzicht; daar ben je op de iPad misschien al (de week staat er naast de strook), dan opnieuw tekenen
  function toMenus() { if (sheetNow) sheetNow.close(); open = null; if (location.hash === '#/menus') route(); else location.hash = '#/menus'; }
  const onScreen = w => !!open && open.w.id === w.id && open.view.querySelector('.wk')?.dataset.week === w.id;
  function gone(w) { if (onScreen(w)) { toMenus(); if (Plannen.isShared(w)) Plannen.goneToast(w.id); else toast(tt('Deze week is op een ander toestel verwijderd')); } }
  // De gerechten van een dag om te tonen. Een recept dat is verwijderd valt weg; van een gerecht zonder recept blijft de naam staan.
  const entries = day => day.dishes.map(x => {
    if (x.id) { const r = recipeById(x.id), t = !r && Omgeving.titleOf(x.id); if (t) return { key: String(x.id), title: t, img: placeholder(x.id), free: true };   // van een ander en nog niet opgehaald, of zelf weggegooid: de naam blijft staan
      return r && { key: String(x.id), title: r.title, img: r.photo || placeholder(r.id), r }; }
    const d = dishes.get(x.dish) || lent.get(x.dish), title = String((d && d.title) || x.title || '').trim();
    return title && { key: String(x.dish), title, img: okPhoto(d && d.photo) || placeholder(x.dish), free: true };
  }).filter(Boolean);

  const lenOf = w => w.days ? w.days.length : lenFor(w.len);
  // Weeknummer: de week waar de meeste dagen in vallen
  function weekNo(start, n = MAX) {
    const d = toDate(addDays(start, Math.floor((n - 1) / 2))); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const first = new Date(d.getFullYear(), 0, 4, 12); first.setDate(first.getDate() + 3 - (first.getDay() + 6) % 7);
    return 1 + Math.round((d - first) / 6048e5);
  }
  const title = w => tt('Week {n}', { n: weekNo(w.start, lenOf(w)) });
  const endOf = w => addDays(w.start, lenOf(w) - 1);
  function range(w, kort) {
    const n = lenOf(w), a = toDate(w.start), b = toDate(endOf(w)), same = a.getMonth() === b.getMonth();
    if (kort && !same) return tt('{a} t/m {b}', { a: loc(a, { day: 'numeric', month: 'short' }), b: loc(b, { day: 'numeric', month: 'short' }) }).replace(/\./g, '');   // past op één regel in het venster
    if (n === 1) return loc(a, { day: 'numeric', month: 'long' });
    return tt('{a} t/m {b}', { a: same ? a.getDate() : loc(a, { day: 'numeric', month: 'long' }), b: loc(b, { day: 'numeric', month: 'long' }) });
  }
  // Zoals een menu in het overzicht (Menus.stripHtml)
  const asItem = w => ({ id: w.id, date: w.start, end: endOf(w), updatedAt: w.updatedAt, week: w });
  const allEntries = w => w.days.flatMap(entries);

  // Aantal porties voor een nieuwe week: wat in de laatst gemaakte week het vaakst voorkomt (zo hoeft een gezin het maar één keer te kiezen)
  function usualPersons(weeks) {
    const own = weeks.filter(w => !w.fromUser), last = [...(own.length ? own : weeks)].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (!last) return 4;
    const n = new Map(); last.days.forEach(d => n.set(d.persons, (n.get(d.persons) || 0) + 1));
    const top = Math.max(...n.values());
    return n.get(last.persons) === top ? last.persons : [...n].find(x => x[1] === top)[0];
  }
  // Eerstvolgende maandag (vandaag telt mee) die niet in een bestaande week valt
  function nextStart(weeks) {
    let s = today(); s = addDays(s, (8 - toDate(s).getDay()) % 7);
    while (weeks.some(w => overlaps(w, s))) s = addDays(s, 7);
    return s;
  }
  const overlaps = (w, s, n = MAX) => w.start <= addDays(s, n - 1) && endOf(w) >= s;

  /* ---------- Een eerdere week kopiëren: gerechten en porties, zonder vinkjes en boodschappenmerkjes ---------- */
  const mini = w => w.days.map(d => entries(d)[0]).filter(Boolean).map(e => `<img src="${esc(e.img)}" alt="" loading="lazy">`).join('');
  async function openCopy(e) {
    const weeks = (await all()).filter(w => allEntries(w).length).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 12); if (!weeks.length) return;
    let from = weeks.find(w => w.start <= today()) || weeks[0];
    const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Kopieer een week')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <p class="acc-sheet-text">${tt('Gerechten en porties gaan mee. Daarna verander je wat anders moet.')}</p>
      <div class="wk-copy">${weeks.map(w => `<button type="button" data-w="${esc(w.id)}"><span><b>${esc(title(w))}</b><small>${esc(range(w))}</small></span><span class="wk-mini">${mini(w)}</span></button>`).join('')}</div>
      <button type="button" class="btn" id="wcGo"></button>`, tt('Kopieer een week'));
    sheetDrag(s); closeOnLeave(s); ignoreDouble(s, e);
    const draw = () => { s.el.querySelectorAll('[data-w]').forEach(b => { const on = b.dataset.w === from.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); s.$('#wcGo').textContent = tt('Gebruik {t}', { t: title(from).toLowerCase() }); };
    s.el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { from = weeks.find(w => w.id === b.dataset.w); draw(); });
    s.$('#wcGo').onclick = x => { s.close(); openDate(null, x, from); };
    draw();
  }

  /* ---------- Begin en eind kiezen: nieuwe week, of een bestaande week aanpassen ---------- */
  async function openDate(w = null, e, copy = null) {
    const weeks = (await all()).filter(x => !w || x.id !== w.id), len0 = (w || copy)?.days.length || MAX;
    let start = w ? w.start : nextStart(weeks), end = addDays(start, len0 - 1), persons = usualPersons(weeks), busy = false;   // end leeg: het begin is gekozen, het eind nog niet
    const env = Plannen.plan(), was = Plannen.isShared(w), free = Plannen.mayMove(w), name = w ? tt('Week aanpassen') : tt('Welke dagen plan je?');
    let shared = w ? was : !!env;
    const s = openAccSheet(`<div class="sheet-head"><h3>${name}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <div class="wk-cal"><div class="wk-cal-h"><button type="button" class="icon-btn" id="wkPrev" aria-label="${tt('Vorige maand')}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><b id="wkMonth" aria-live="polite"></b><button type="button" class="icon-btn" id="wkNext" aria-label="${tt('Volgende maand')}"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
        <div class="wk-cal-g wk-cal-d" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<small>${esc(short(new Date(2024, 0, 1 + i, 12)))}</small>`).join('')}</div>
        <div class="wk-cal-g wk-cal-s" id="wkGrid"></div></div>
      <div class="wk-side"><div class="wk-sum"><div class="wk-sl1"><small id="wkLbl"></small><b id="wkRange" aria-live="polite"></b></div>
        ${env && free ? `<label class="wk-priv"><small>${tt('Privé')}</small><span class="switch"><input type="checkbox" id="wkPriv" role="switch" aria-label="${tt('Alleen voor jezelf')}"${shared ? '' : ' checked'}></span></label>` : ''}
        ${w || copy ? '' : `<div class="wk-sl2"><span class="stepper" role="group" aria-label="${tt('Aantal porties')}"><button type="button" id="wkMin" aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} <i id="wkPers"></i></span><button type="button" id="wkPlus" aria-label="${tt('Meer porties')}">+</button></span></div>`}</div>
      ${env && !free ? `<p class="acc-sheet-text">${tt('Deze week is van jullie samen: {t}.', { t: esc(Plannen.nameOf(env)) })}</p>` : ''}
      <p class="acc-sheet-text wk-note" id="wkNote" hidden>${tt('Je hebt al een week in deze periode.')}</p>
      <p class="acc-sheet-text" id="wkLess" hidden>${tt('Gerechten van dagen die wegvallen, komen bij Later.')}</p>
      ${copy ? `<p class="acc-sheet-text">${tt('Gerechten en porties komen uit {t}.', { t: esc(title(copy).toLowerCase()) })}</p>` : ''}
      <button type="button" class="btn" id="wkGo">${w ? tt('Bewaar') : tt('Maak weekplanning')}</button>
      ${!w && !copy && weeks.some(x => allEntries(x).length) ? `<button type="button" class="wk-del" id="wkCopy">${tt('Kopieer een eerdere week')}</button>` : ''}
      ${w ? `<button type="button" class="wk-del" id="wkDel">${tt('Week verwijderen')}</button>` : ''}</div>`, name);
    s.el.firstElementChild.classList.add('wk-dates'); sheetDrag(s); closeOnLeave(s); ignoreDouble(s, e); $('#toast').classList.remove('show');   // een oudere "Ongedaan maken" hoort niet bij wat je hier kiest
    // Eén doorlopende kalender, een regel per week: van een half jaar terug tot anderhalf jaar vooruit
    const box = s.$('#wkGrid'), monday = d => addDays(d, -((toDate(d).getDay() + 6) % 7)), t = today();
    const from = monday(addDays(start < t ? start : t, -182)), rows = Math.ceil((toDate(start > t ? start : t) - toDate(from)) / 6048e5) + 78;
    const rowOf = d => Math.floor(Math.round((toDate(d) - toDate(from)) / 864e5) / 7), dates = Array.from({ length: rows * 7 }, (_, i) => addDays(from, i));
    box.innerHTML = dates.map(d => `<button type="button" data-d="${d}" aria-label="${esc(loc(toDate(d), { weekday: 'long', day: 'numeric', month: 'long' }))}">${+d.slice(8)}</button>`).join('');
    const cells = [...box.children], high = () => cells[0].offsetHeight || 44, seen = () => Math.round(box.clientHeight / high()) || 5;   // vijf regels in beeld, op een liggende iPhone drie
    let month = '';
    // De maand van de middelste regel staat erboven; de dagen van een andere maand zijn grijs
    const look = () => {
      const mid = Math.min(rows - 1, Math.round(box.scrollTop / high()) + Math.floor(seen() / 2)), m = dates[mid * 7 + 3].slice(0, 7); if (m === month) return;
      month = m; s.$('#wkMonth').textContent = loc(toDate(m + '-01'), { month: 'long', year: 'numeric' });
      cells.forEach((b, i) => { const other = !dates[i].startsWith(m); b.classList.toggle('out', other); b.tabIndex = other ? -1 : 0; });
    };
    box.addEventListener('scroll', look, { passive: true });
    const draw = () => {
      const last = end || addDays(start, MAX - 1), n = end ? Math.round((toDate(end) - toDate(start)) / 864e5) + 1 : 0;
      cells.forEach((b, i) => { const d = dates[i], on = d >= start && d <= last;
        b.classList.toggle('in', on && !!end); b.classList.toggle('can', on && !end); b.classList.toggle('first', d === start); b.classList.toggle('last', d === end); b.classList.toggle('now', d === t);
        b.setAttribute('aria-pressed', d === start || d === end); });
      s.$('#wkLbl').textContent = end ? tt('Jouw week') : tt('Hoogstens 7 dagen');
      s.$('#wkRange').textContent = end ? range({ start, len: n }, true) : tt('Kies de laatste dag');
      if (s.$('#wkPers')) s.$('#wkPers').textContent = persons;
      s.$('#wkNote').hidden = !end || !weeks.some(x => overlaps(x, start, n));
      const by = w && end ? offBy(w, start, n) : 0, gone = (w || copy)?.days.filter((d, i) => i < by || i >= by + n) || [];   // dezelfde som als reshape
      s.$('#wkLess').hidden = !end || !gone.some(d => entries(d).length);
      s.$('#wkGo').disabled = !end;
    };
    const step = n => { const d = toDate(month + '-01'); d.setMonth(d.getMonth() + n); const to = iso(d); if (to < dates[0] && n < 0) return box.scrollTo({ top: 0, behavior: 'smooth' }); box.scrollTo({ top: Math.min(rows - seen(), rowOf(to)) * high(), behavior: 'smooth' }); };
    s.$('#wkPrev').onclick = () => step(-1);
    s.$('#wkNext').onclick = () => step(1);
    // Eerst het begin, dan het eind. Een dag ervoor of te ver erna is een nieuw begin.
    box.onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = b.dataset.d;
      if (!end && d >= start && d <= addDays(start, MAX - 1)) end = d; else { start = d; end = ''; } draw(); };
    if (s.$('#wkPriv')) s.$('#wkPriv').onchange = x => { shared = !x.target.checked; };
    if (s.$('#wkCopy')) s.$('#wkCopy').onclick = x => { s.close(); openCopy(x); };
    if (copy) { /* porties komen uit de gekopieerde week */ } else if (!w) {
      s.$('#wkMin').onclick = () => { persons = Math.max(1, persons - 1); draw(); };
      s.$('#wkPlus').onclick = () => { persons = Math.min(99, persons + 1); draw(); };
    } else s.$('#wkDel').onclick = async () => {
      if (!confirm(was ? tt('{t} verwijderen? De week verdwijnt bij iedereen die meedoet.', { t: title(w) }) : tt('{t} verwijderen? Je recepten blijven bewaard.', { t: title(w) }))) return;
      await DB.remove(w.id); w.days.forEach(d => { MenuTicks.forget(tickKey(w, d)); MenuSteps.forget(tickKey(w, d)); });
      toMenus(); toast(tt('Week verwijderd'), was ? { label: tt('Ongedaan maken'), fn: () => Plannen.bringBack(w.id) } : undefined);
    };
    s.$('#wkGo').onclick = async () => {
      if (busy || !end) return; busy = true;   // dubbel tikken maakt geen twee weken
      const n = Math.round((toDate(end) - toDate(start)) / 864e5) + 1;
      const env = Plannen.plan();   // intussen gestopt op een ander toestel? Dan is een nieuwe week gewoon van jezelf
      if (w) {
        let id = w.id;
        if (env && shared !== was) {   // omzetten kan even duren: tot die tijd niets anders doen met deze week
          const all = [...s.el.querySelectorAll('.sheet button:not([data-close]), .sheet input')], go = s.$('#wkGo'); all.forEach(b => { b.disabled = true; }); go.textContent = tt('Bezig…');
          try { id = await move(w, shared, start, n); } catch (err) { busy = false; all.forEach(b => { b.disabled = false; }); go.textContent = tt('Bewaar'); return toast(err.message); }
        } else await change(w, x => reshape(x, start, n));
        s.close(); const h = hashOf(id); if (location.hash === h) route(); else location.hash = h; return; }   // op de iPad staat hij soms alleen naast de lijst: dan zijn eigen adres, anders komt er een ander menu in beeld
      const some = l => l.filter(y => entries({ dishes: [y] }).length).map(({ shop, ...y }) => y), rest = copy ? copy.days.slice(n).flatMap(d => some(d.dishes)) : [];
      const x = pack({ id: env && shared ? Omgeving.W + Omgeving.newId() : PRE + uid(), type: 'week', start, persons: copy ? copy.persons : persons, later: rest.filter((y, i) => rest.findIndex(z => keyOf(z) === keyOf(y)) === i), createdAt: Date.now(),
        days: Array.from({ length: n }, (_, i) => { const d = copy && copy.days[i]; return { id: uid(), persons: d ? d.persons : persons, dishes: d ? some(d.dishes) : [] }; }) });
      try { if (!(env && shared)) await Omgeving.own(x); await DB.put(x); await all(); } catch (err) { busy = false; return toast(err.message); }
      s.close();
      location.hash = hashOf(x.id, true);
    };
    draw();
    box.scrollTop = Math.max(rowOf(start.slice(0, 7) + '-01'), rowOf(start) - seen() + 2) * high(); look();
  }

  // Een week van jezelf voortaan samen, of andersom. Geeft het nieuwe nummer.
  async function move(w, shared, start = w.start, len = w.days.length) {
    await queue;
    const to = shared ? Omgeving.W + Omgeving.newId() : PRE + uid(), x = await Plannen.move(w.id, shared, to, now => pack(reshape(clean(now), start, len), now),
      fn => { const p = queue.then(async () => { await fn(); if (shared) moved.set(w.id, to); }); queue = p.catch(() => {}); return p; });
    for (const T of [MenuTicks, MenuSteps]) w.days.forEach(d => T.rename(tickKey(w, d), tickKey(x, d)));   // vinkjes gaan mee
    await all(); return x.id;
  }

  // Je eigen weken die nog niet voorbij zijn, ook de lopende
  const own = async () => (await all()).filter(w => !Plannen.isShared(w) && endOf(w) >= today()).sort((a, b) => a.start.localeCompare(b.start));
  // Die allemaal voortaan samen. De week op het scherm komt als laatste: dan blijft die tot het eind staan. ready: net voor het naar de nieuwe week gaan.
  async function shareOwn(ready) {
    await queue;
    const seen = open && onScreen(open.w) ? open.w.id : null, l = await own(); l.sort((a, b) => (a.id === seen) - (b.id === seen));
    for (const w of l) { const id = await move(w, true); if (onScreen({ id: w.id })) { ready(); location.hash = hashOf(id); } }   // ook als je intussen een andere week opende
    ready(); if (/^#\/menus/.test(location.hash)) route();   // intussen ergens anders heen gegaan: daar blijven
  }

  /* ---------- Vul lege dagen: een voorstel uit je eigen hoofdgerechten; pas na akkoord in de week ---------- */
  let prop = null;   // { id: week, picks: dag-id → recept-id, seen: recepten die al voorbij kwamen }
  addEventListener('hashchange', () => { prop = null; });
  const AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.5-3.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.5 3.5M20 20v-4.5h-4.5"/></svg>';
  const emptyDays = w => w.days.filter(d => !entries(d).length);
  const propOf = (w, day) => { if (!prop || prop.id !== w.id || entries(day).length) return null; const id = prop.picks.get(day.id);
    return id == null || w.days.some(d => d.dishes.some(x => String(x.id) === String(id))) ? null : recipeById(id) || null; };   // intussen zelf op een dag gezet: niet nog een keer
  const propCount = w => w.days.filter(d => propOf(w, d)).length;
  // Wanneer stond een recept in een andere week? Het langst niet gepland komt eerst; nooit gepland vóór alles.
  const gap = (r, date) => { const l = prop.dates.get(String(r.id)); return l ? Math.min(...l.map(d => Math.abs(toDate(d) - toDate(date)) / 864e5)) : Infinity; };
  function lastText(r, date) {
    const l = prop.dates.get(String(r.id)); if (!l) return tt('Nog nooit gepland');
    const n = l.some(d => d > date) ? 0 : Math.floor(gap(r, date) / 7); return n ? tn(n, '{n} week niet gepland', '{n} weken niet gepland') : '';
  }
  // Volgend recept voor een dag: niet wat al in de week staat of wordt voorgesteld. Zijn ze allemaal geweest, dan begint de rij opnieuw.
  function nextPick(w, day) {
    const date = addDays(w.start, w.days.indexOf(day)), used = new Set([...w.days.flatMap(d => d.dishes), ...(w.later || [])].map(keyOf)); prop.picks.forEach(id => used.add(String(id)));
    const free = state.recipes.filter(r => main(r) && !used.has(String(r.id))); let list = free.filter(r => !prop.seen.has(String(r.id)));
    if (!list.length) { prop.seen.clear(); list = free; }
    list = list.map(r => [gap(r, date), prop.order.get(String(r.id)) || 0, r]).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : b[0] - a[0]));
    const r = list[0] && list[0][2]; if (r) { prop.seen.add(String(r.id)); prop.picks.set(day.id, r.id); } return !!r;
  }
  async function startFill(view, w) {
    const dates = new Map(); (await all()).forEach(x => { if (x.id !== w.id) x.days.forEach((d, i) => d.dishes.forEach(y => { if (y.id) dates.set(String(y.id), [...(dates.get(String(y.id)) || []), addDays(x.start, i)]); })); });
    if (!onScreen(w)) return;
    drop(view);
    prop = { id: w.id, picks: new Map(), seen: new Set(), dates, order: new Map(state.recipes.map(r => [String(r.id), Math.random()])) };
    emptyDays(w).forEach(d => nextPick(w, d));
    if (!prop.picks.size) { prop = null; return toast(state.recipes.some(main) ? tt('Al je hoofdgerechten staan al in deze week.') : tt('Geen hoofdgerechten gevonden. Kies bij een recept de gang Hoofdgerecht.')); }
    redraw(view, w); view.querySelector('.wk-pbar [data-pgo]')?.focus({ preventScroll: true });
  }
  // De balk boven de week: met een voorstel de knoppen daarvan, anders 'Vul lege dagen' als er lege dagen zijn
  function drawProp(view, w) {
    const old = [...view.querySelectorAll('.wk [data-day]')].find(el => el.matches('.wk-prop') !== !!propOf(w, w.days[+el.dataset.day])); if (old) return refresh(view, w, +old.dataset.day);   // die tekent de balk daarna
    const n = propCount(w); if (prop && prop.id === w.id && !n) prop = null;
    const on = n > 0; view.classList.toggle('wk-proposing', on);
    view.querySelectorAll('[data-wkfill]').forEach(b => { b.hidden = on || !emptyDays(w).length || !state.recipes.length; b.onclick = e => { guard(e); startFill(view, w); }; });
    let bar = view.querySelector('.wk-pbar');
    if (!on) { if (bar) bar.remove(); return; }
    if (!bar) {
      view.querySelector('.wk-bar, .wk .mm-head').insertAdjacentHTML('afterend', `<div class="wk-pbar" role="group" aria-label="${tt('Voorstel')}"><h2>${tt('Voorstel')}</h2><p>${tt('voor je lege dagen')}</p><button type="button" class="text-btn" data-pno>${tt('Annuleer')}</button><button type="button" class="btn" data-pgo></button></div>`);
      bar = view.querySelector('.wk-pbar');
      bar.querySelector('[data-pno]').onclick = e => { guard(e); prop = null; redraw(view, w); };
      bar.querySelector('[data-pgo]').onclick = e => {
        guard(e);
        const picks = w.days.map(d => [d.id, propOf(w, d)]).filter(x => x[1]).map(([id, r]) => [id, { id: r.id }]); prop = null;
        editWeek(view, w, x => picks.forEach(([id, item]) => { const d = x.days[at(x, id)]; if (d && !entries(d).length) d.dishes = [...d.dishes, item]; }), tn(picks.length, '{n} gerecht in je week gezet', '{n} gerechten in je week gezet'));
      };
    }
    bar.querySelector('[data-pgo]').textContent = tt('Zet {n} in je week', { n });
  }
  const propBtns = name => `<button type="button" class="wk-x" data-pskip aria-label="${esc(tt('Geen voorstel voor {d}', { d: name.toLowerCase() }))}">${CROSS}</button>`;
  const again = name => `<button type="button" class="wk-again" data-pnext aria-label="${esc(tt('Ander gerecht voor {d}', { d: name.toLowerCase() }))}">${AGAIN} <span>${tt('Ander')}</span></button>`;

  /* ---------- De week: de dagen onder elkaar ---------- */
  // Naast het weeknummer klein de eerste en de laatste dag, boven elkaar (do / wo)
  const spanHtml = w => `<span class="wk-span" aria-hidden="true">${[...new Set([0, w.days.length - 1])].map(i => `<i>${esc(short(toDate(addDays(w.start, i))))}</i>`).join('')}</span>`;
  const tickKey = (w, d) => `${w.id}/${d.id}`;   // vinkjes per dag: hetzelfde recept op twee dagen telt apart
  const dayName = (w, i) => cap(loc(toDate(addDays(w.start, i)), { weekday: 'long', day: 'numeric', month: 'long' }));
  // Koksmuts: de kookstand met de recepten van die dag. Niet als er alleen gerechten zonder recept zijn.
  const cookBtn = (w, i) => entries(w.days[i]).some(e => e.r) ? `<button type="button" class="icon-btn wk-hat" data-hat aria-label="${esc(tt('Koken: {t}', { t: dayName(w, i) }))}" title="${tt('Start koken')}">${ICONS.cook}</button>` : '';
  function startCook(w, i) {
    const day = w.days[i], first = entries(day).find(e => e.r); if (!first) return;
    state.startCook = true; openRecipe(w, day, i, first.key);
  }
  function rowHtml(w, i) {
    const day = w.days[i], es = entries(day), date = addDays(w.start, i), d = toDate(date);
    const p = propOf(w, day), name = dayName(w, i);
    if (p) return `<div class="wk-row wk-prop" data-day="${i}"><button type="button" class="wk-rb" data-pick aria-label="${esc(`${name}: ${tt('Voorstel')} ${p.title}`)}"><span class="wk-d"><i>${esc(short(d))}</i> ${d.getDate()}</span>
      <span class="wk-ph"><img src="${esc(p.photo || placeholder(p.id))}" alt=""></span><span class="wk-t"><b>${esc(p.title)}</b><em>${lastText(p, date)}</em></span></button>${again(name)}${propBtns(name)}</div>`;
    return `<div class="wk-row${es.length ? '' : ' empty'}${date === today() ? ' now' : ''}" data-day="${i}"><button type="button" class="wk-rb" data-pick aria-label="${esc(`${dayName(w, i)}: ${es.length ? es.map(e => e.title).join(', ') : tt('Kies een gerecht')}`)}">
      <span class="wk-d"><i>${esc(short(d))}</i> ${d.getDate()}</span>
      ${es.length ? `<span class="wk-ph${es.length > 1 ? ' two' : ''}">${es.slice(0, 2).map(e => `<img src="${esc(e.img)}" alt="" loading="lazy">`).join('')}</span>
        <span class="wk-t">${es.slice(0, 2).map(e => `<b>${esc(e.title)}</b>`).join('')}${es.length > 2 ? `<small>${tt('en {n} meer', { n: es.length - 2 })}</small>` : ''}</span>
        <span class="wk-p">${ICONS.people} ${day.persons}</span>`
        : `<span class="wk-plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><span class="wk-t">${tt('Kies een gerecht')}</span>`}</button>${cookBtn(w, i)}</div>`;
  }
  /* Weergaven: rijen (iPhone staand, en naast de strook op de iPad), kaartjes 4 + 3 (iPad staand), kaartjes naast elkaar met een
     eigen smalle balk (iPhone liggend) en alle zeven naast elkaar (iPad liggend en laptop, #/menu/…/week) */
  const LAND = matchMedia('(orientation: landscape) and (max-height: 500px)'), WIDE = matchMedia('(min-width: 900px)'), MID = matchMedia('(min-width: 700px)');
  const onBoard = () => /^#\/menu\/[^/]+\/week$/.test(location.hash);
  const viewMode = () => LAND.matches ? 'land' : WIDE.matches ? (onBoard() ? 'board' : 'split') : MID.matches ? 'grid' : 'rows';
  LAND.addEventListener('change', () => { const m = location.hash.match(/^#\/menu\/([^/]+)(\/week)?$/); if (m && isWeek(decodeURIComponent(m[1]))) route(); });
  let boardWas = false;   // op de iPad kom je uit een recept terug in de weergave waar je was
  const hashOf = (id, board = boardWas) => `#/menu/${encodeURIComponent(id)}${board && WIDE.matches && !LAND.matches ? '/week' : ''}`;
  const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  const PLUS_BIG = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  function cardHtml(w, i) {
    const day = w.days[i], es = entries(day), date = addDays(w.start, i), d = toDate(date), name = dayName(w, i);
    const p = propOf(w, day);
    if (p) return `<section class="wk-card wk-prop" data-day="${i}" aria-label="${esc(name)}"><div class="wk-ch"><b><i>${esc(short(d))}</i> ${d.getDate()}</b>${propBtns(name)}</div>
      <button type="button" class="wk-cb" data-pick aria-label="${esc(`${name}: ${tt('Voorstel')} ${p.title}`)}"><span class="wk-ci"><img src="${esc(p.photo || placeholder(p.id))}" alt=""></span><b>${esc(p.title)}</b><em>${lastText(p, date)}</em></button>${again(name)}</section>`;
    return `<section class="wk-card${date === today() ? ' now' : ''}" data-day="${i}" aria-label="${esc(name)}"><div class="wk-ch"><b><i>${esc(short(d))}</i> ${d.getDate()}</b>${cookBtn(w, i)}</div>
      ${es.length ? `<button type="button" class="wk-cb${es.length > 1 ? ' two' : ''}" data-pick aria-label="${esc(`${name}: ${es.map(e => e.title).join(', ')}`)}">${es.slice(0, 2).map(e => `<span class="wk-ci"><img src="${esc(e.img)}" alt="" loading="lazy">${e.free ? `<em>${tt('Zonder recept')}</em>` : ''}</span><b>${esc(e.title)}</b>`).join('')}${es.length > 2 ? `<small>${tt('en {n} meer', { n: es.length - 2 })}</small>` : ''}</button>`
        : `<button type="button" class="wk-cb wk-ce" data-pick aria-label="${esc(`${name}: ${tt('Kies een gerecht')}`)}">${PLUS_BIG}</button>`}
      <span class="stepper" role="group" aria-label="${esc(`${tt('Aantal porties')}, ${name}`)}"><button type="button" data-min aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} <i>${day.persons}</i></span><button type="button" data-plus aria-label="${tt('Meer porties')}">+</button></span></section>`;
  }
  const countText = w => { const n = allEntries(w).length; return `${range(w)} · ${n ? tn(n, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}`; };
  function mainHtml(w, acts, mode = viewMode(), top = '') {   // top: knoppen naast de titel (iPhone rechtop)
    const back = `<button type="button" class="icon-btn" data-back aria-label="${tt('Terug')}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>`;
    const cards = () => w.days.map((d, i) => cardHtml(w, i)).join('');
    if (mode === 'land' || mode === 'board') return `<div class="wk-wrap"><div class="mm-main wk wk-${mode}" data-week="${esc(w.id)}"><header class="wk-bar">${back}
      <h1>${esc(title(w))}</h1>${spanHtml(w)}<p>${esc(range(w))}</p>${Plannen.tag(w)}<span class="wk-acts"><button type="button" class="wk-fill" data-wkfill hidden>${tt('Vul lege dagen')}</button>${acts}</span></header><div class="wk-cards">${cards()}${mode === 'land' ? laterHtml(w) : ''}</div></div>${mode === 'board' ? stripHtml() : ''}</div>`;
    return `<div class="mm-main wk" data-week="${esc(w.id)}"><div class="mm-head"><div class="mm-ht">${mode === 'rows' ? `<div class="wk-ttl wk-top">${back}<h1>${esc(title(w))}</h1>${spanHtml(w)}<span class="wk-tacts">${top}</span></div>` : `<div class="wk-ttl"><h1>${esc(title(w))}</h1>${spanHtml(w)}</div>`}${mode === 'rows' ? `<div class="wk-dt"><p>${esc(countText(w))}</p>${acts}</div>` : `<p>${esc(countText(w))}</p>`}${Plannen.tag(w)}</div>${acts && mode !== 'rows' ? `<div class="mm-acts">${acts}</div>` : ''}</div><button type="button" class="wk-fill" data-wkfill hidden>${tt('Vul lege dagen')}</button>
      ${mode === 'grid' ? `<div class="wk-cards wk-grid">${cards()}${laterHtml(w)}</div>` : `<div class="wk-rows">${w.days.map((d, i) => rowHtml(w, i)).join('')}</div>${laterHtml(w, true)}`}</div>${mode === 'grid' ? stripHtml() : ''}`;
  }
  // Het vakje Later: gerechten die deze week niet meer passen. Vasthouden en slepen, of aantikken en dan een dag kiezen.
  function laterHtml(w, row = false) {
    const es = entries({ dishes: w.later || [] });
    return `<section class="wk-later${row ? ' wk-lrow' : ''}${es.length ? ' full' : ''}" data-later aria-label="${tt('Later')}"${row && !es.length ? ' hidden' : ''}><h3>${tt('Later')}</h3>${es.length ? `<ul>${es.map(e => `<li data-item="${esc(e.key)}"><button type="button" class="wk-li" data-take><img src="${esc(e.img)}" alt=""><b>${esc(e.title)}</b></button><button type="button" class="wk-x" data-lrm aria-label="${esc(tt('{t} weghalen', { t: e.title }))}">${CROSS}</button></li>`).join('')}</ul>`
      : `<p>${tt('Eet je iets toch niet? Sleep die dag hierheen en kies later een nieuwe dag.')}</p>`}</section>`;
  }
  // iPad: strook met recepten onder de week, om naar een dag te slepen
  const strip = { tab: 'recepten', q: '', x: 0 };
  const main = r => (r.courses || []).includes('Hoofdgerecht');
  const listOf = (tab, q) => tab === 'los' ? [...dishes.values()].filter(d => !q || searchKey(d.title).includes(q)).sort((a, b) => (b.usedAt || 0) - (a.usedAt || 0))
    : tab === 'ander' ? Plannen.borrowed(q) : state.recipes.filter(r => (tab !== 'fav' || r.favorite) && (!q || searchKey(r.title).includes(q))).sort((a, b) => main(b) - main(a) || a.title.localeCompare(b.title, 'nl'));
  const hasOthers = w => Plannen.isShared(w) && Plannen.borrowed().length > 0;   // tabblad met recepten van anderen: alleen in een week van jullie samen
  const stripHtml = () => `<section class="wk-strip" data-later><div class="wk-sh"><h2>${tt('Sleep naar een dag')}</h2><div class="chips">${[['recepten', tt('Recepten')], ['los', tt('Zonder recept')], ['fav', tt('Favorieten')], ['ander', tt('Van anderen')], ['later', tt('Later')]].map(([k, l]) => `<button type="button" class="chip" data-stab="${k}">${l}<i></i></button>`).join('')}</div>
    <div class="search">${ICONS.search}<input type="search" id="wkQ" placeholder="${tt('Zoek een recept')}" aria-label="${tt('Zoek een recept')}" autocomplete="off" value="${esc(strip.q)}"></div></div><ul class="wk-sl"></ul></section>`;
  function drawStrip(view, w) {
    const el = view.querySelector('.wk-strip'); if (!el) return;
    const others = hasOthers(w); if (strip.tab === 'ander' && !others) strip.tab = 'recepten'; el.querySelector('[data-stab=ander]').hidden = !others;
    const q = searchKey(strip.q.trim()), later = strip.tab === 'later', free = strip.tab === 'los', n = entries({ dishes: w.later || [] }).length;
    const list = later ? entries({ dishes: w.later || [] }).filter(e => !q || searchKey(e.title).includes(q)) : listOf(strip.tab, q).map(x => ({ key: String(x.id), title: x.title, img: (free ? okPhoto(x.photo) : x.photo) || placeholder(x.id), r: free ? null : x }));
    el.querySelectorAll('[data-stab]').forEach(b => { const on = b.dataset.stab === strip.tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (b.dataset.stab === 'later') b.querySelector('i').textContent = n ? ` ${n}` : ''; });
    const ul = el.querySelector('.wk-sl');
    ul.innerHTML = list.length ? list.map(e => { const t = e.r && formatTime((+e.r.prepTime || 0) + (+e.r.cookTime || 0));
      return `<li data-item="${esc(e.key)}"${free ? ' data-free' : ''}><button type="button" class="wk-sc" data-take><img src="${esc(e.img)}" alt="" loading="lazy"><b>${esc(e.title)}</b>${t ? `<small>${t}</small>` : ''}</button>${later ? `<button type="button" class="wk-x" data-lrm aria-label="${esc(tt('{t} weghalen', { t: e.title }))}">${CROSS}</button>` : ''}</li>`; }).join('')
      : `<li class="wk-none">${q ? tt('Niets gevonden.') : later ? tt('Eet je iets toch niet? Sleep die dag hierheen en kies later een nieuwe dag.') : free ? tt('Tik op een dag om zelf een gerecht toe te voegen.') : strip.tab === 'fav' ? tt('Je hebt nog geen favorieten.') : tt('Geen recepten gevonden')}</li>`;
    ul.scrollLeft = strip.x;
    markPicked(view);
  }
  function bindStrip(view, w) {
    const el = view.querySelector('.wk-strip'); if (!el) return;
    el.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { strip.tab = b.dataset.stab; strip.x = 0; drop(view); drawStrip(view, w); });
    el.querySelector('#wkQ').oninput = e => { strip.q = e.target.value; strip.x = 0; drawStrip(view, w); };
    const ul = el.querySelector('.wk-sl');
    ul.addEventListener('scroll', () => { strip.x = ul.scrollLeft; }, { passive: true });
    drawStrip(view, w);
  }

  /* ---------- Dagen en gerechten verplaatsen ---------- */
  // Alleen déze wijziging terugdraaien: wat er daarna nog is veranderd (porties, een gerecht erbij) blijft staan
  function undo(x, [days0, later0], [days1, later1]) {
    if (x.days.length !== days0.length) return;   // intussen korter of langer gemaakt: dan kloppen de oude dagen niet meer
    const has = (l, y) => (l || []).some(z => keyOf(z) === keyOf(y)), all = (days, later) => new Map([...days.map(d => [d.id, d.dishes]), ['later', later]]);
    const was0 = all(days0, later0), then1 = all(days1, later1), now2 = all(x.days.map(d => ({ ...d })), x.later || []);
    // Heb je het gerecht intussen zelf verder verplaatst of weggehaald, dan blijft dat zo en komt het niet ook nog terug
    const still = y => { const put = [...then1].filter(([id, l]) => has(l, y) && !has(was0.get(id), y)); return !put.length || put.some(([id]) => has(now2.get(id), y)); };
    const list = (now, was, then) => {
      if (JSON.stringify(now) === JSON.stringify(then)) return JSON.parse(JSON.stringify(was.filter(y => has(then, y) || still(y))));
      return [...now.filter(y => has(was, y) || !has(then, y)), ...was.filter(y => !has(then, y) && !has(now, y) && still(y))];
    };
    const by = (l, id) => l.find(d => d.id === id), later = list(x.later || [], later0, later1);
    x.days.filter(d => !by(days0, d.id)).forEach(d => d.dishes.forEach(y => { if (!(by(days1, d.id)?.dishes || []).some(z => keyOf(z) === keyOf(y))) later.push(y); }));
    x.days = days0.map(d => { const now = by(x.days, d.id), then = by(days1, d.id); if (!now || !then) return { ...d, dishes: list([], d.dishes, []) };
      return { ...now, persons: now.persons === then.persons ? d.persons : now.persons, dishes: list(now.dishes, d.dishes, then.dishes) }; });
    x.later = later;
  }
  // Een wijziging in de hele week (volgorde van de dagen, vakje Later), met Ongedaan maken
  function editWeek(view, w, fn, msg) {
    const copy = x => JSON.parse(JSON.stringify([x.days, x.later || []])), before = copy(w);
    fn(w); const after = copy(w), p = change(w, fn); redraw(view, w);
    if (msg) toast(msg, { label: tt('Ongedaan maken'), fn: () => {
      if (onScreen(w) && open.w.days.length !== before[0].length) return toast(tt('Dat kan niet meer: de week heeft nu andere dagen.'));
      const back = x => undo(x, before, after);
      if (onScreen(w)) { back(open.w); redraw(open.view, open.w); }
      p.then(() => change(w, back));
    } });
  }
  const keyOf = x => String(x.id || x.dish);
  const without = (list, x) => (list || []).filter(y => keyOf(y) !== keyOf(x));
  const at = (x, id) => x.days.findIndex(d => d.id === id);
  // Gerecht erbij op een dag
  const addTo = (id, item, later) => x => { const d = x.days[at(x, id)]; if (!d) return;
    if (later) x.later = without(x.later, item);
    d.dishes = [...without(d.dishes, item), item]; };
  // Gerecht ertussen: de rest schuift een dag op tot de eerste lege dag. Is alles vol, dan gaat de laatste dag naar Later.
  const insertAt = (id, after, item, later, newId) => x => { if (at(x, id) < 0) return;
    const end = x.days.length - 1, k = Math.min(end, at(x, id) + (after ? 1 : 0));
    if (later) x.later = without(x.later, item);
    let j = x.days.findIndex((d, i) => i >= k && !entries(d).length); if (j < 0) j = end;
    const [off] = x.days.splice(j, 1);
    off.dishes.forEach(y => { x.later = [...without(x.later, y), y]; });
    x.days.splice(k, 0, { id: newId, persons: x.persons, dishes: [item] }); };
  const moveDay = (id, ref, after) => x => { const a = at(x, id), b = at(x, ref); if (a < 0 || b < 0 || a === b) return;
    const [d] = x.days.splice(a, 1); x.days.splice(at(x, ref) + (after ? 1 : 0), 0, d); };
  const swapDays = (id, ref) => x => { const a = at(x, id), b = at(x, ref); if (a < 0 || b < 0) return; [x.days[a], x.days[b]] = [x.days[b], x.days[a]]; };
  const toLater = id => x => { const d = x.days[at(x, id)]; if (!d) return; d.dishes.forEach(y => { x.later = [...without(x.later, y), y]; }); d.dishes = []; };

  // Aantikken in plaats van slepen: gerecht aantikken, dan de dag
  let picked = null;
  const markPicked = view => view.querySelectorAll('[data-item]').forEach(li => li.classList.toggle('picked', !!picked && picked.key === li.dataset.item));
  function drop(view) { picked = null; view.classList.remove('wk-picking'); markPicked(view); }
  function itemOf(w, li) {
    const key = li.dataset.item, later = !li.closest('.wk-strip') || strip.tab === 'later';
    const item = later ? (w.later || []).find(x => keyOf(x) === key) : 'free' in li.dataset ? { dish: key, title: dishes.get(key)?.title || '' } : { id: recipeById(key)?.id ?? key };
    return item && { key, item, later, title: li.querySelector('b').textContent };
  }
  function placeOn(view, w, i, p) {
    const day = w.days[i], dup = day.dishes.some(x => keyOf(x) === p.key);
    if (dup && !p.later) return toast(tt('{t} staat al op deze dag', { t: p.title }));
    editWeek(view, w, addTo(day.id, p.item, p.later), tt('{t} staat op {d}', { t: p.title, d: dayName(w, i).toLowerCase() }));
  }
  // Vinger of muis op een dag of gerecht: dan niet opnieuw tekenen, anders verdwijnt wat je vasthoudt en blijft het slepen hangen
  let hold = false;
  addEventListener('hashchange', () => { hold = false; });
  function bindMove(view, w) {
    const root = view.querySelector('.wk').parentElement, HOLD = 320;
    let src = null, t = null, x0 = 0, y0 = 0, x = 0, y = 0, ghost = null, line = null, raf = 0, to = null;
    root.addEventListener('click', e => {
      const li = e.target.closest('[data-item]'); if (!li) return;
      const p = itemOf(w, li); if (!p) return;
      if (e.target.closest('[data-lrm]')) { drop(view); editWeek(view, w, x => { x.later = without(x.later, p.item); }, tt('{t} weggehaald', { t: p.title })); return; }
      if (!e.target.closest('[data-take]')) return;
      if (picked && picked.key === p.key) return drop(view);
      picked = p; view.classList.add('wk-picking'); markPicked(view); toast(tt('Tik nu op een dag voor {t}', { t: p.title }));
    });
    // Waar komt het terecht: op een dag, ertussen, of bij Later
    const target = () => {
      const days = [...root.querySelectorAll('.wk [data-day]')], rows = days[0].matches('.wk-row');
      for (const el of days) {
        const r = el.getBoundingClientRect(), g = rows ? 0 : 6;
        if (x < r.left - g || x > r.right + g || y < r.top - g || y > r.bottom + g) continue;
        const rel = rows ? (y - r.top) / r.height : (x - r.left) / r.width, edge = src.day ? .28 : .16, id = w.days[+el.dataset.day].id;
        if (src.day && id === src.day.id) return null;
        const side = rel < edge ? 'before' : rel > 1 - edge ? 'after' : 'on';
        if (src.day && side !== 'on') { const a = at(w, src.day.id), k = +el.dataset.day + (side === 'after' ? 1 : 0); if (k === a || k === a + 1) return null; }
        return { el, r, rows, side, id, i: +el.dataset.day };
      }
      if (src.day) { const el = [...root.querySelectorAll('[data-later]')].find(el => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); if (el) return { el, side: 'later' }; }
      return null;
    };
    const show = () => {
      root.querySelectorAll('.drop-on').forEach(el => el.classList.remove('drop-on')); line.hidden = true;
      to = target(); if (!to) return;
      if (to.side === 'on' || to.side === 'later') { to.el.classList.add('drop-on'); return; }
      const r = to.r, a = to.side === 'after'; line.hidden = false;
      Object.assign(line.style, to.rows ? { left: r.left + 'px', width: r.width + 'px', top: (a ? r.bottom : r.top) - 2 + 'px', height: '4px' } : { top: r.top + 'px', height: r.height + 'px', left: (a ? r.right + 2 : r.left - 7) + 'px', width: '5px' });
    };
    // Bij de rand schuift de week (liggend) of de pagina vanzelf mee
    const auto = () => {
      if (!ghost) return;
      const land = root.querySelector('.wk-land .wk-cards'), v = (p, max) => p < 50 ? -(50 - p) / 5 : p > max - 50 ? (p - max + 50) / 5 : 0;
      if (Math.hypot(x - x0, y - y0) > 12) { if (land) land.scrollLeft += v(x, innerWidth); else if (v(y, innerHeight)) scrollBy(0, v(y, innerHeight)); show(); }
      raf = requestAnimationFrame(auto);
    };
    const begin = () => {
      t = null; if (!src || !src.el.isConnected) { src = null; return; }
      drop(view); $('#toast').classList.remove('show');
      const r = src.el.getBoundingClientRect(); ghost = src.el.cloneNode(true);
      ghost.classList.add('wk-ghost'); ghost.removeAttribute('data-day'); ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      line = document.createElement('div'); line.className = 'wk-line'; line.hidden = true;
      document.body.append(ghost, line); src.el.classList.add('drag-src'); document.body.classList.add('shop-dragging');
      navigator.vibrate?.(10); move(); raf = requestAnimationFrame(auto);
    };
    const move = () => { ghost.style.transform = `translate(${x - x0}px,${y - y0}px) rotate(-3deg)`; show(); };
    const end = ok => {
      hold = false; clearTimeout(t); t = null; const s = src, d = to; src = to = null;
      if (!ghost) return;
      cancelAnimationFrame(raf); ghost.remove(); line.remove(); ghost = null;
      root.querySelectorAll('.drop-on, .drag-src').forEach(el => el.classList.remove('drop-on', 'drag-src')); document.body.classList.remove('shop-dragging');
      if (!ok || !d) return;
      if (s.day) {
        if (d.side === 'later') editWeek(view, w, toLater(s.day.id), tt('Bij Later gezet'));
        else if (d.side === 'on') editWeek(view, w, swapDays(s.day.id, d.id), tt('Dagen omgewisseld'));
        else editWeek(view, w, moveDay(s.day.id, d.id, d.side === 'after'), tt('Dag verplaatst'));
      } else if (d.side === 'on') placeOn(view, w, d.i, s.p);
      else { const id = uid(), end = w.days.length - 1, last = entries(w.days[end]).length && !w.days.some((q, i) => i >= Math.min(end, d.i + (d.side === 'after' ? 1 : 0)) && !entries(q).length);
        editWeek(view, w, insertAt(d.id, d.side === 'after', s.p.item, s.p.later, id), last ? tt('Ertussen gezet. De laatste dag staat nu bij Later.') : tt('Ertussen gezet')); }
    };
    const grab = (e, cx, cy) => {
      const el = e.target.closest('.wk [data-day], [data-item]'); src = null;
      if (!el || e.target.closest('.stepper, .wk-x, .wk-hat, input')) return false;
      if ('day' in el.dataset) { const day = w.days[+el.dataset.day]; if (!day.dishes.length) return false; src = { el, day }; }
      else { const p = itemOf(w, el); if (!p) return false; src = { el, p }; }
      x = x0 = cx; y = y0 = cy; hold = true; return true;
    };
    root.addEventListener('touchstart', e => {
      if (e.touches.length > 1) { end(false); return; }
      clearTimeout(t); t = null; if (grab(e, e.touches[0].clientX, e.touches[0].clientY)) t = setTimeout(begin, HOLD);
    }, { passive: true });
    root.addEventListener('touchmove', e => {
      const q = e.touches[0];
      if (!ghost) { if (t && Math.hypot(q.clientX - x0, q.clientY - y0) > 10) { clearTimeout(t); t = null; src = null; hold = false; } return; }
      e.preventDefault(); x = q.clientX; y = q.clientY; move();
    }, { passive: false });
    root.addEventListener('touchend', e => { if (ghost) e.preventDefault(); end(true); }, { passive: false });
    root.addEventListener('touchcancel', () => end(false));
    root.addEventListener('contextmenu', e => { if (ghost || t) e.preventDefault(); });
    root.addEventListener('dragstart', e => e.preventDefault());
    // Muis: meteen slepen zodra je beweegt
    root.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button || !grab(e, e.clientX, e.clientY)) return;
      const mv = q => { x = q.clientX; y = q.clientY; if (!ghost) { if (Math.hypot(x - x0, y - y0) < 6) return; begin(); if (!ghost) return; } move(); };
      const up = () => { stop(); if (ghost) { const no = c => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', no, { capture: true, once: true }); setTimeout(() => removeEventListener('click', no, true), 0); } end(true); };
      const key = q => { if (q.key === 'Escape') { stop(); end(false); } };
      const stop = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('keydown', key); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('keydown', key);
    });
  }

  let open = null, scroll = { id: '', x: 0 };   // open: de week die nu op het scherm staat, met het dagvenster als dat open is
  function bindDay(view, w, i) {
    const el = view.querySelector(`.wk [data-day="${i}"]`); if (!el) return;
    const pick = el.querySelector('[data-pick]'), hat = el.querySelector('[data-hat]');
    if (hat) hat.onclick = () => startCook(w, i);
    const skip = el.querySelector('[data-pskip]'), next = el.querySelector('[data-pnext]');
    if (skip) skip.onclick = () => { prop.picks.delete(w.days[i].id); refresh(view, w, i); };
    if (next) next.onclick = () => { const d = w.days[i], was = prop.picks.get(d.id); if (!nextPick(w, d) || prop.picks.get(d.id) === was) toast(tt('Je hebt geen ander hoofdgerecht meer')); refresh(view, w, i); view.querySelector(`.wk [data-day="${i}"] [data-pnext]`)?.focus({ preventScroll: true }); };
    pick.onclick = e => { if (picked) { const p = picked; drop(view); placeOn(view, w, i, p); } else openDay(view, w, i, e); };
    [['[data-min]', -1], ['[data-plus]', 1]].forEach(([q, n]) => { const b = el.querySelector(q); if (b) b.onclick = () => {
      const p = okPersons(Math.max(1, w.days[i].persons + n));
      if (p !== w.days[i].persons) { edit(view, w, i, d => { d.persons = p; }); view.querySelector(`.wk [data-day="${i}"] ${q}`)?.focus({ preventScroll: true }); } }; });
  }
  function bind(view, w) {
    open = { view, w, day: open && open.w.id === w.id ? open.day : null };   // draaien met een open dagvenster: dat venster hoort nog bij deze week
    w.days.forEach((d, i) => bindDay(view, w, i));
    drop(view); bindStrip(view, w); bindMove(view, w); drawProp(view, w);
    document.querySelectorAll('[data-wkshare]').forEach(b => b.onclick = e => openShare(w, e));
    document.querySelectorAll('[data-wkedit]').forEach(b => b.onclick = e => openDate(w, e));
    document.querySelectorAll('[data-wksave]').forEach(b => b.onclick = async () => { b.disabled = true; await queue; toMenus(); toast(tt('{t} bewaard', { t: title(w) })); });   // alles is al bewaard; dit is de weg terug naar de lijst
    document.querySelectorAll('[data-wkshop]').forEach(b => b.onclick = e => openShop(w, e));
    const mode = viewMode(); if (mode === 'board' || mode === 'split') boardWas = mode === 'board';
    const cards = view.querySelector('.wk-land .wk-cards');
    if (cards) {
      // Naar vandaag, of naar waar je was
      const now = cards.querySelector('.now');
      cards.scrollLeft = scroll.id === w.id ? scroll.x : now ? now.offsetLeft - cards.firstElementChild.offsetLeft : 0;
      cards.addEventListener('scroll', () => { scroll = { id: w.id, x: cards.scrollLeft }; }, { passive: true });
    }
    if (mode === 'rows') askTurn();
  }
  // iPhone rechtop: vragen om te draaien, één keer per keer dat je de app opent
  function askTurn() {
    let seen = false; try { seen = sessionStorage.getItem('ricetta-draaien') === '1'; } catch { /* geen opslag */ }
    if (seen || askTurn.done || document.querySelector('.wk-turn') || !matchMedia('(pointer: coarse)').matches) return;
    document.body.insertAdjacentHTML('beforeend', `<div class="wk-turn" role="dialog" aria-modal="true" aria-label="${tt('Draai je iPhone')}"><div class="wk-tp" aria-hidden="true"><i></i><svg viewBox="0 0 60 60"><path d="M8 38A24 24 0 0 1 44 12"/><path d="M34 9l11 3-4 11"/></svg><span><b></b><b></b><b></b><b></b><b></b></span></div>
      <h2>${tt('Draai je iPhone')}</h2><p>${tt('Liggend zie je de dagen van je week naast elkaar.')}</p><small>${tt('Draait het scherm niet mee? Zet dan de rotatievergrendeling uit in het bedieningspaneel.')}</small>
      <button type="button" class="btn">${tt('Toch staand bekijken')}</button></div>`);
    const el = document.querySelector('.wk-turn'), b = el.querySelector('button');
    const close = () => { el.remove(); removeEventListener('hashchange', close); LAND.removeEventListener('change', done); MID.removeEventListener('change', done); document.removeEventListener('keydown', key); };
    const done = () => { askTurn.done = true; try { sessionStorage.setItem('ricetta-draaien', '1'); } catch { /* geen opslag */ } close(); };
    const key = e => { if (e.key === 'Escape') done(); else if (e.key === 'Tab') { e.preventDefault(); b.focus(); } };
    b.onclick = done; b.focus({ preventScroll: true });
    addEventListener('hashchange', close); LAND.addEventListener('change', done); MID.addEventListener('change', done); document.addEventListener('keydown', key);
  }
  // Rondjes met de gerechten en de telling, voor het kaartje in het overzicht
  const stackHtml = w => { const es = allEntries(w); return `${es.slice(0, 5).map(e => `<img src="${esc(e.img)}" alt="" loading="lazy">`).join('')}<span>${es.length ? tn(es.length, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}</span>`; };
  // Laat de versie uit de opslag zien, als die anders is dan wat er staat
  const same = (a, b) => a.start === b.start && JSON.stringify([a.days, a.later || []]) === JSON.stringify([b.days, b.later || []]);
  function show(now, force) {
    if (!onScreen(now) || (!force && same(open.w, now))) return;
    if (hold) { setTimeout(remote, 300); return; }   // straks alsnog, met wat er dan staat
    const o = open, n = o.w.days.length; Object.assign(o.w, now);
    if (n !== o.w.days.length) { if (sheetNow) sheetNow.close(); return route(); }   // op een ander toestel meer of minder dagen gekozen
    const h = o.view.querySelector('.wk h1'); if (h) h.textContent = title(o.w);
    redraw(o.view, o.w);
    if (o.day) o.day();
  }
  // Er kwam iets binnen van een ander toestel terwijl de week openstaat (na wat hier nog bewaard wordt; komt er intussen een wijziging bij, dan tekent die)
  const remote = () => (queue = queue.then(async () => {
    const o = open; if (!o || !onScreen(o.w)) return;
    if (hold) { setTimeout(remote, 300); return; }
    const now = (await all()).find(x => x.id === o.w.id);
    if (hold) setTimeout(remote, 300); else if (!now) gone(o.w); else if (!pending) show(now, true);
  }).catch(err => { toast(err.message); }));
  // Na een wijziging alleen de rij of het kaartje en de telling bijwerken; de rest van de pagina blijft staan
  function refresh(view, w, i) {
    const el = view.querySelector(`.wk [data-day="${i}"]`); if (!el) return;
    el.outerHTML = el.matches('.wk-row') ? rowHtml(w, i) : cardHtml(w, i);
    bindDay(view, w, i);
    const p = view.querySelector('.wk .mm-head p'), r = view.querySelector('.wk-bar p');
    const stack = view.querySelector('.mm-week.on .mm-stack'); if (stack) stack.innerHTML = stackHtml(w);   // iPad: het kaartje in de strook
    if (p) p.textContent = countText(w);
    if (r) r.textContent = range(w);
    drawProp(view, w);
  }
  // Alle dagen en het vakje Later opnieuw tekenen
  function redraw(view, w) {
    if (view.querySelectorAll('.wk [data-day]').length !== w.days.length) return route();
    w.days.forEach((d, i) => refresh(view, w, i));
    const el = view.querySelector('.wk-later'); if (el) el.outerHTML = laterHtml(w, el.matches('.wk-lrow'));
    drawStrip(view, w);
  }
  // Alleen dat ene gerecht of het aantal porties van een dag wijzigen, op het scherm en in de opslag
  function edit(view, w, i, fn) {
    const id = w.days[i].id; fn(w.days[i]);
    change(w, x => { const d = x.days.find(d => d.id === id) || x.days[i]; if (d) fn(d); });
    refresh(view, w, i);
  }

  /* ---------- Eén dag: porties en gerechten kiezen ---------- */
  function openDay(view, w, i, e) {
    let day = w.days[i];
    let tab = 'recepten', photo = '', busy = false;
    const s = openAccSheet(`<div class="sheet-head"><h3>${esc(dayName(w, i))}</h3><button type="button" class="icon-btn wk-kbx" data-close aria-label="${tt('Sluiten')}" title="${tt('Sluiten')}">${CROSS}</button></div>
      <div class="wk-top"><span class="stepper" role="group" aria-label="${tt('Aantal porties')}"><button type="button" id="wdMin" aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} <i id="wdPers"></i></span><button type="button" id="wdPlus" aria-label="${tt('Meer porties')}">+</button></span></div>
      <div class="wk-picks" id="wdPicks"></div>
      <div class="chips wk-tabs">${[['recepten', tt('Recepten')], ['los', tt('Zonder recept')], ['fav', tt('Favorieten')], ['ander', tt('Van anderen')], ['later', tt('Later')]].map(([k, l]) => `<button type="button" class="chip" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="search mp-search">${ICONS.search}<input type="search" id="wdQ" placeholder="${tt('Zoek een recept')}" aria-label="${tt('Zoek een recept')}" autocomplete="off"></div>
      <form class="wk-new" id="wdNew" hidden><label class="wk-cam"><input type="file" accept="image/*" id="wdFile" hidden><span id="wdPrev"></span></label>
        <input type="text" id="wdName" maxlength="80" placeholder="${tt('Naam, bijv. Pizza')}" aria-label="${tt('Naam')}" enterkeyhint="done" autocomplete="off"><button class="btn" id="wdAdd">${tt('Voeg toe')}</button></form>
      <ul class="pick mp-pick" id="wdList"></ul>
      <button type="button" class="btn wk-done" data-close>${tt('Voeg toe aan dag')}</button>`, dayName(w, i));
    const sheet = s.el.querySelector('.sheet'), vv = window.visualViewport; sheet.classList.add('tall', 'wk-day');
    closeOnLeave(s); ignoreDouble(s, e);
    // Toetsenbord open: alleen zoeken (of de naam) en de lijst, anders blijft er op een klein scherm geen ruimte over
    const onKb = () => { if (!s.el.isConnected) return vv.removeEventListener('resize', onKb); sheet.classList.toggle('kb', innerHeight - vv.height > 80); };
    if (vv) vv.addEventListener('resize', onKb);
    const persist = fn => edit(view, w, i, fn);
    if (open) open.day = () => { if (s.el.isConnected) { w = open.w; day = w.days[i]; draw(); } };
    const has = k => day.dishes.some(x => keyOf(x) === String(k));
    const toggle = (k, free, name) => {
      const add = has(k) ? [] : [free ? { dish: k, title: name } : { id: recipeById(k)?.id ?? k }];
      persist(d => { d.dishes = [...d.dishes.filter(x => keyOf(x) !== String(k)), ...add]; }); draw();
    };
    const head = () => { s.$('#wdPers').textContent = day.persons; };
    const setPersons = n => { persist(d => { d.persons = okPersons(n, 1); }); head(); };
    s.$('#wdMin').onclick = () => { if (day.persons > 1) setPersons(day.persons - 1); };
    s.$('#wdPlus').onclick = () => setPersons(day.persons + 1);
    const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', PLUS = '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>';
    // Wat er al gekozen is: tik op een recept om het te openen, op het kruisje om het weg te halen
    const drawPicks = () => {
      const es = entries(day);
      s.$('#wdPicks').hidden = !es.length;
      s.$('#wdPicks').innerHTML = es.map(e => `<span class="wk-pick">${e.free ? `<span class="wk-po"><img src="${esc(e.img)}" alt=""><b>${esc(e.title)}</b></span>`
        : `<button type="button" class="wk-po" data-open="${esc(e.key)}" aria-label="${esc(tt('{t} openen', { t: e.title }))}"><img src="${esc(e.img)}" alt=""><b>${esc(e.title)}</b><i aria-hidden="true">›</i></button>`}<button type="button" class="wk-x" data-rm="${esc(e.key)}"${e.free ? ' data-free' : ''} aria-label="${esc(tt('{t} weghalen', { t: e.title }))}">${CROSS}</button></span>`).join('');
      s.el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => toggle(b.dataset.rm, 'free' in b.dataset));
      s.el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { s.close(); openRecipe(w, day, i, b.dataset.open); });
    };
    const drawList = () => {
      const q = searchKey(s.$('#wdQ').value.trim()), free = tab === 'los';
      if (tab === 'later') {
        const l = entries({ dishes: w.later || [] }).filter(e => !q || searchKey(e.title).includes(q));
        s.$('#wdList').innerHTML = l.length ? l.map(e => `<li><button type="button" class="mp-row" data-lt="${esc(e.key)}"><img src="${esc(e.img)}" alt="" loading="lazy"><b>${esc(e.title)}</b><span class="tick" aria-hidden="true">${PLUS}</span></button></li>`).join('') : `<li class="pick-none">${tt('Niets gevonden.')}</li>`;
        s.el.querySelectorAll('[data-lt]').forEach(b => b.onclick = () => { const item = w.later.find(x => keyOf(x) === b.dataset.lt); if (!item) return; editWeek(view, w, addTo(day.id, item, true)); if (!w.later.length) tab = 'recepten'; draw(); });
        return;
      }
      const list = listOf(tab, q);
      s.$('#wdList').innerHTML = (free && list.length ? `<li class="wk-lh">${tt('Eerder gebruikt')}</li>` : '') + (list.length ? list.map(x => { const on = has(x.id);
        return `<li${free ? ' class="wk-fr"' : ''}><button type="button" class="mp-row${on ? ' on' : ''}" data-mp="${esc(x.id)}" aria-pressed="${on}"><img src="${esc((free ? okPhoto(x.photo) : x.photo) || placeholder(x.id))}" alt="" loading="lazy"><b>${esc(x.title)}</b><span class="tick" aria-hidden="true">${on ? CHECK : PLUS}</span></button>${free ? `<button type="button" class="wk-x" data-forget="${esc(x.id)}" aria-label="${esc(tt('{t} uit deze lijst halen', { t: x.title }))}">${CROSS}</button>` : ''}</li>`; }).join('')
        : `<li class="pick-none">${free ? (q ? tt('Niets gevonden.') : tt('Hier komen de gerechten die je zelf toevoegt. Je kunt ze elke week opnieuw kiezen.')) : tab === 'fav' && !q ? tt('Je hebt nog geen favorieten.') : tt('Geen recepten gevonden')}</li>`);
      s.el.querySelectorAll('[data-mp]').forEach(b => b.onclick = () => { const d = free && dishes.get(b.dataset.mp);
        if (d && !has(d.id)) { d.usedAt = Date.now(); DB.put(d); }
        toggle(b.dataset.mp, free, d && d.title); });
      s.el.querySelectorAll('[data-forget]').forEach(b => b.onclick = async () => { const d = dishes.get(b.dataset.forget);
        if (!d || !confirm(tt('{t} uit deze lijst halen? In je weken blijft de naam staan.', { t: d.title }))) return;
        await DB.remove(d.id); dishes.delete(d.id); view.querySelectorAll('.wk [data-day]').forEach(r => refresh(view, w, +r.dataset.day)); draw(); });
    };
    const drawPhoto = () => { s.$('#wdPrev').innerHTML = photo ? `<img src="${esc(photo)}" alt="${tt('Foto')}">` : `${ICONS.camera}<small>${tt('Foto')}</small>`; };
    const draw = () => {
      const others = hasOthers(w); if (tab === 'ander' && !others) tab = 'recepten'; s.el.querySelector('[data-tab=ander]').hidden = !others;
      head(); drawPicks(); drawList();
      s.$('#wdNew').hidden = tab !== 'los'; s.el.querySelector('[data-tab=later]').hidden = !entries({ dishes: w.later || [] }).length;
      s.el.querySelectorAll('[data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-pressed', b.dataset.tab === tab); });
      s.$('#wdQ').placeholder = tab === 'los' ? tt('Zoek op naam') : tt('Zoek een recept'); s.$('#wdQ').setAttribute('aria-label', s.$('#wdQ').placeholder);
    };
    const check = () => { s.$('#wdAdd').disabled = !s.$('#wdName').value.trim(); };
    s.el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; s.$('#wdList').scrollTop = 0; draw(); });
    s.$('#wdQ').oninput = drawList;
    s.$('#wdName').oninput = check;
    s.$('#wdFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await resizeImage(f, 600); drawPhoto(); } catch (err) { toast(err.message); } };
    s.$('#wdNew').onsubmit = async e => {
      e.preventDefault();
      const name = s.$('#wdName').value.trim().slice(0, 80);
      if (!name || busy) return; busy = true;
      try {
        // Bestaat die naam al, dan wordt het hetzelfde gerecht (met de nieuwe foto, als je die koos)
        const old = [...dishes.values()].find(d => d.title.trim().toLowerCase() === name.toLowerCase());
        const d = { ...(old || { id: DISH + uid(), type: 'dish', title: name, createdAt: Date.now() }), usedAt: Date.now() };
        if (photo || !old) d.photo = photo;
        await DB.put(d); dishes.set(d.id, d);
        photo = ''; s.$('#wdName').value = ''; s.$('#wdFile').value = ''; s.$('#wdQ').value = ''; drawPhoto(); check();
        if (!has(d.id)) toggle(d.id, true, d.title); else { refresh(view, w, i); draw(); }
      } finally { busy = false; }
    };
    drawPhoto(); check(); draw();
  }
  /* ---------- Bovenaan Menu's: wat eten we vandaag (en morgen) ---------- */
  function todayOf(weeks) {
    const on = date => { for (const w of weeks) { const i = w.days.findIndex((d, k) => addDays(w.start, k) === date); if (i >= 0 && entries(w.days[i]).length) return { w, i, es: entries(w.days[i]) }; } return null; };
    return { now: on(today()), next: on(addDays(today(), 1)) };
  }
  // Vandaag ingeklapt tot één regel; per toestel onthouden
  const TODAY_SHUT = 'ricetta-vandaag-dicht', todayShut = () => { try { return localStorage.getItem(TODAY_SHUT) === '1'; } catch { return false; } };
  function todayHtml(weeks) {
    const { now, next } = todayOf(weeks); if (!now) return '';
    const t = now.es.map(e => esc(e.title)).join(' + '), cook = now.es.some(e => e.r), fold = `<button type="button" class="wk-tfold" data-tfold aria-expanded="${!todayShut()}" aria-label="${todayShut() ? tt('Uitklappen') : tt('Inklappen')}">`;
    if (todayShut()) return `<section class="wk-today shut" aria-label="${tt('Vandaag eten we')}">${fold.replace(/ aria-label="[^"]*"/, '')}<span><small>${tt('Vandaag:')}</small> <b>${t}</b></span>${ICONS.chevron}</button>${cook ? `<button type="button" class="icon-btn wk-hat" data-tcook aria-label="${tt('Start koken')}" title="${tt('Start koken')}">${ICONS.cook}</button>` : ''}</section>`;
    return `<section class="wk-today" aria-label="${tt('Vandaag eten we')}"><a href="${hashOf(now.w.id)}" class="wk-tl"><span class="wk-tph">${now.es.slice(0, 3).map(e => `<img src="${esc(e.img)}" alt="">`).join('')}</span>
      <span class="wk-tk"><small>${tt('Vandaag eten we')}</small><span>${ICONS.people} ${now.w.days[now.i].persons}</span></span><b>${t}</b></a>${fold}${ICONS.chevron}</button>
      <div class="wk-tf">${next ? `<span>${tt('Morgen: {t}', { t: esc(next.es.map(e => e.title).join(' + ')) })}</span>` : '<span></span>'}${cook ? `<button type="button" class="btn" data-tcook>${ICONS.cook} ${tt('Start koken')}</button>` : ''}</div></section>`;
  }
  function bindToday(view, weeks) {
    const b = view.querySelector('[data-tcook]'), f = view.querySelector('[data-tfold]'), { now } = todayOf(weeks); if (b && now) b.onclick = () => startCook(now.w, now.i);
    if (f) f.onclick = e => {
      try { if (todayShut()) localStorage.removeItem(TODAY_SHUT); else localStorage.setItem(TODAY_SHUT, '1'); } catch { return; }
      guard(e); f.closest('.wk-today').outerHTML = todayHtml(weeks); bindToday(view, weeks); view.querySelector('[data-tfold]')?.focus({ preventScroll: true });
    };
  }

  /* ---------- Week delen: als tekst, foto of pdf ---------- */
  const asText = w => { const l = w.days.map((d, i) => { const es = entries(d); return es.length ? `${dayName(w, i)} (${tn(d.persons, '{n} persoon', '{n} personen')}): ${es.map(e => e.title).join(' + ')}` : ''; }).filter(Boolean);
    return `${tt('Dit eten we')}: ${title(w).toLowerCase()} (${range(w)})\n\n${l.join('\n')}\n\n${tt('Gepland met Ricetta:')} ${APP_URL()}`; };
  function openShare(w, e) {
    if (!allEntries(w).length) return toast(tt('Kies eerst gerechten voor je week.'));
    const opt = (id, icon, label, tag = 'button type="button"') => `<${tag} class="share-opt" id="${id}"><span class="share-ic">${icon}</span><span class="share-lb">${label}</span></${tag.split(' ')[0]}>`;
    const name = title(w), text = asText(w), slug = name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase(), recipes = allEntries(w).some(x => x.r);
    const s = openAccSheet(`<div class="sheet-head"><h3>${tt('{t} delen', { t: esc(name) })}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <div id="pdfBody">${loggedIn() ? sendBoxHtml() : ''}<div class="share-opts">
        ${opt('wsWa', ICONS.whatsapp, 'WhatsApp', `a href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener"`)}
        ${opt('wsImg', PICTURE, tt('Foto'))}
        ${opt('wsPdf', ICONS.pdf, tt('Pdf met QR-code'))}
        ${opt('wsCopy', ICONS.copy, tt('Kopieer tekst'))}
        ${navigator.share ? opt('wsMore', ICONS.share, tt('Meer')) : ''}</div></div>`, tt('{t} delen', { t: name }));
    s.el.querySelector('.sheet').classList.add('share-menu'); sheetDrag(s); closeOnLeave(s); ignoreDouble(s, e);
    const row = loggedIn() && Plannen.weekRow();
    if (row) { s.$('.share-other').insertAdjacentHTML('beforebegin', row); s.$('#wsAll').onclick = x => { s.close(); Plannen.openWeeks(x); }; }
    if (loggedIn()) bindSendBox(s, async (to, message) => Sync.call('send_week', { to, message, ...await packWeek(w) }));
    const y = toDate(endOf(w)).getFullYear(), body = s.$('#pdfBody'), from = Sync.status().user?.name || '';
    const data = () => ({ title: name, sub: `${range(w)} ${y}`, days: w.days.map((d, i) => { const t = toDate(addDays(w.start, i));
      return { name: loc(t, { weekday: 'long' }), date: loc(t, { day: 'numeric', month: 'short' }).replace('.', ''), persons: d.persons, dishes: entries(d).map(x => ({ title: x.title, img: x.img })) }; }) });
    const wait = t => { body.innerHTML = `<div id="pdfWait">${loaderHtml(t)}</div>`; };
    const fail = err => { if (s.el.isConnected) body.innerHTML = `<p class="sync-msg">${esc(err.message)}</p>`; };
    s.$('#wsWa').onclick = () => setTimeout(s.close, 400);
    s.$('#wsImg').onclick = async () => { wait(tt('Foto maken…')); try { Menus.showFile(s, await RecipePdf.weekImage(data(), { url: APP_URL(), from }), `${slug}.jpg`, tt('Je week is klaar als foto.'), true, name, name); } catch (err) { fail(err); } };
    s.$('#wsCopy').onclick = async () => { try { await navigator.clipboard.writeText(text); toast(tt('Tekst gekopieerd')); setTimeout(s.close, 400); } catch { toast(tt('Kopiëren lukte niet')); } };
    if (s.$('#wsMore')) s.$('#wsMore').onclick = async () => { try { await navigator.share({ title: name, text }); s.close(); } catch { /* geannuleerd */ } };
    const pdf = async all => {
      wait(tt('Pdf maken…'));
      try {
        // Elk recept één keer per aantal porties, ook als het op meer dagen staat
        const seen = new Set(), list = all ? w.days.flatMap(d => entries(d).filter(x => x.r).map(x => ({ r: x.r, persons: d.persons }))).filter(x => { const k = `${x.r.id}/${x.persons}`; return !seen.has(k) && seen.add(k); }) : [];
        const { recipes: rs, opts } = await Menus.forPdf(list, s);
        const blob = await RecipePdf.week(data(), rs, { ...opts, url: APP_URL() });
        Menus.showFile(s, blob, `${slug}.pdf`, all ? tt('De pdf is klaar: je week met alle recepten.') : tt('De pdf van je week is klaar.'), false, name);
      } catch (err) { fail(err); }
    };
    s.$('#wsPdf').onclick = () => {
      if (!recipes) return pdf(false);
      body.innerHTML = `<p class="acc-sheet-text">${tt('Wat wil je in de pdf?')}</p><button type="button" class="btn" id="wpWeek">${ICONS.pdf} ${tt('Alleen de week')}</button><button type="button" class="btn ghost" id="wpAll">${ICONS.pdf} ${tt('Met alle recepten')}</button>`;
      s.$('#wpWeek').onclick = () => pdf(false); s.$('#wpAll').onclick = () => pdf(true);
    };
  }
  // Een week om te versturen: de recepten apart (elk één keer), zonder eigen notities. Bij veel grote foto's gaan die kleiner mee.
  async function packWeek(w) {
    const recipes = [], pos = new Map();
    const days = w.days.map(d => ({ persons: d.persons, dishes: entries(d).map(x => {
      if (!x.r) return { title: x.title, photo: okPhoto((dishes.get(x.key) || lent.get(x.key))?.photo) };
      if (!pos.has(x.key)) { pos.set(x.key, recipes.length); const r = { ...x.r }; ['id', 'links', 'favorite', 'shared', 'starter', 'notes', 'thumb', 'thumbS', 'thumbV', '_inboxId', 'updatedAt', 'type', 'om'].forEach(k => delete r[k]); recipes.push(r); }
      return { r: pos.get(x.key) };
    }) }));
    const pack = { week: { start: w.start, persons: w.persons, len: w.days.length, days }, recipes }, all = [...recipes, ...days.flatMap(d => d.dishes)];
    for (const max of [900, 600]) {
      if (JSON.stringify(pack).length < 4e6) break;
      for (const x of all) if (x.photo) try { const p = await resizeImage(x.photo, max); if (p.length < x.photo.length) x.photo = p; } catch { /* dan de foto zoals hij is */ }
    }
    return pack;
  }
  /* ---------- Een week van iemand anders: bekijken en als eigen kopie bewaren ---------- */
  // Wat binnenkomt eerst nalopen: geldige datum, één tot zeven dagen, alleen gerechten die er echt bij zitten
  function readReceived(data) {
    const w = clean({ ...(data.week || {}), len: lenFor(data.week?.len, data.week?.days), days: (Array.isArray(data.week?.days) ? data.week.days : []).map(d => ({ persons: d?.persons, dishes: [] })) }), recipes = Array.isArray(data.recipes) ? data.recipes : [];
    const list = w.days.map((d, i) => { const l = data.week?.days?.[i]?.dishes; return (Array.isArray(l) ? l : []).map(x => {
      const r = x && Number.isInteger(x.r) ? recipes[x.r] : null;
      if (r && String(r.title || '').trim()) return { n: x.r, r, title: String(r.title), img: okPhoto(r.photo) };
      const t = x && x.r === undefined ? String(x.title || '').trim() : ''; return t && { title: t, photo: okPhoto(x.photo), img: okPhoto(x.photo) };
    }).filter(Boolean); });
    return { w, list };
  }
  const receivedTitle = data => { const { w } = readReceived(data); return `${title(w)}, ${range(w)}`; };
  async function renderReceived(view, item) {
    const seq = routeSeq, { w, list } = readReceived(item.data), from = String(item.data.from?.name || ''), weeks = await all(); if (isStale(seq)) return;
    const n = new Set(list.flat().filter(x => x.r).map(x => x.n)).size;
    document.body.dataset.page = 'menus'; updateTabs('menu');
    setHeader({ title: title(w), back: true, timer: false, actions: `${accBtnHtml()}` });
    view.innerHTML = `<div class="mm-solo"><div class="mm-main wk wk-in"><div class="mm-head"><div class="mm-ht"><div class="wk-ttl"><h1>${esc(title(w))}</h1>${spanHtml(w)}</div><p>${esc(range(w))}${from ? ` · ${esc(tt('van {n}', { n: from }))}` : ''}</p></div></div>
      ${item.data.message ? `<p class="wk-msg">“${esc(item.data.message)}”</p>` : ''}
      <p class="acc-sheet-text">${tt('Je krijgt een eigen kopie. Wat jij verandert, ziet de ander niet.')}${n ? ` ${tn(n, 'Er komt {n} recept bij je eigen recepten, als je het nog niet hebt.', 'Er komen {n} recepten bij je eigen recepten, als je ze nog niet hebt.')}` : ''}</p>
      ${weeks.some(x => overlaps(x, w.start, w.days.length)) ? `<p class="acc-sheet-text wk-note">${tt('Je hebt al een week in deze periode.')} ${tt('Na het bewaren kun je andere dagen kiezen met het potlood.')}</p>` : ''}
      <button type="button" class="btn" id="wrSave">${tt('Bewaar in mijn weken')}</button><button type="button" class="wk-del" id="wrDrop">${tt('Weggooien')}</button>
      <div class="wk-rows">${list.map((es, i) => { const d = toDate(addDays(w.start, i)); return `<div class="wk-row"><div class="wk-rb"><span class="wk-d"><i>${esc(short(d))}</i> ${d.getDate()}</span>
        ${es.length ? `<span class="wk-ph${es.length > 1 ? ' two' : ''}">${es.slice(0, 2).map(x => `<img src="${esc(x.img || placeholder(x.title))}" alt="" loading="lazy">`).join('')}</span><span class="wk-t">${es.map(x => `<b>${esc(x.title)}</b>`).join('')}</span><span class="wk-p">${ICONS.people} ${w.days[i].persons}</span>` : `<span class="wk-t"><small>${tt('Nog niets gepland')}</small></span>`}</div></div>`; }).join('')}</div></div></div>`;
    const save = view.querySelector('#wrSave');
    save.onclick = async () => {
      if (save.disabled) return; save.disabled = true;
      try { const id = await saveReceived(`${item.id}-${item.created_at || 0}`, w, list, from); await Importer.dropInbox(item.id); toast(tt('Bewaard in je weken')); location.hash = hashOf(id, true); }
      catch (err) { save.disabled = false; toast(err.message); }
    };
    view.querySelector('#wrDrop').onclick = async () => { if (!confirm(tt('{t} weggooien?', { t: title(w) }))) return; await Importer.dropInbox(item.id); location.hash = '#/'; };
  }
  // Vaste id's per ontvangen week, recept en gerecht: twee keer tikken, of op iPhone en iPad tegelijk bewaren, geeft niets dubbel
  // (met de tijd erbij: een database kan het nummer van een weggehaald bericht opnieuw gebruiken).
  // Staat zo'n recept of gerecht er nog van een vorige keer, dan blijft het zoals het is: je kunt het zelf hebben aangepast.
  const kept = async id => { const x = await DB.get(id); return x && !x.deleted ? x : null; };
  async function saveReceived(inboxId, w, list, from) {
    const id = `${PRE}ontvangen-${inboxId}`, old = await DB.get(id); if (old && !old.deleted) return id;
    await all(); const own = new Map(), same2 = (a, b) => ['title', 'ingredients', 'steps'].every(k => String(a[k] || '').trim() === String(b[k] || '').trim());
    const days = [];
    for (const [i, es] of list.entries()) { const out = [];
      for (const x of es) {
        if (x.r) {
          if (!own.has(x.n)) { const have = state.recipes.find(r => same2(r, x.r)); if (have) own.set(x.n, have.id); else { const id = `ontvangen-week-${inboxId}-${x.n}`; if (!await kept(id)) { const c = { ...copyOf(x.r, from), id }; await DB.put(c); state.recipes.push(c); } own.set(x.n, id); } }
          if (!out.some(y => y.id === own.get(x.n))) out.push({ id: own.get(x.n) });
        } else {
          const did = `${DISH}ontvangen-${inboxId}-${i}-${es.indexOf(x)}`;
          let d = [...dishes.values()].find(y => searchKey(y.title) === searchKey(x.title)) || await kept(did);
          if (!d) { d = { id: did, type: 'dish', title: x.title, photo: x.photo, usedAt: Date.now() }; await DB.put(d); dishes.set(d.id, d); }
          else if (x.photo && !okPhoto(d.photo)) { d = { ...d, photo: x.photo }; await DB.put(d); dishes.set(d.id, d); }
          if (!out.some(y => y.dish === d.id)) out.push({ dish: d.id, title: d.title });
        } }
      days.push({ id: uid(), persons: w.days[i].persons, dishes: out }); }
    await DB.put(pack({ id, type: 'week', start: w.start, persons: w.persons, days, later: [], fromUser: from, createdAt: Date.now() }));
    await loadRecipes(); return id;
  }
  const PICTURE = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="M4.5 17l4.5-4 3 2.5 3.5-4 4.5 5"/></svg>';

  /* ---------- Alle boodschappen van de week in één keer ---------- */
  // Wat op de lijst is gezet krijgt een merkje (shop) bij het gerecht; dat gaat mee als je het verplaatst. De volgende keer staat het uit.
  function openShop(w, e) {
    const dishesOf = w.days.flatMap((d, i) => d.dishes.map(x => { const e = entries({ dishes: [x] })[0];
      return e && { g: `${d.id}/${e.key}`, day: d.id, course: dayName(w, i), date: addDays(w.start, i), persons: d.persons, was: !!x.shop, r: e.r || { item: true, id: e.key, title: e.title } }; }).filter(Boolean));
    if (!dishesOf.length) return toast(tt('Kies eerst gerechten voor je week.'));
    const days = w.days.map((d, i) => { const own = dishesOf.filter(x => x.day === d.id), date = addDays(w.start, i);
      return { id: d.id, short: short(toDate(date)), name: dayName(w, i), has: own.length > 0, on: own.some(x => !x.was) && (date >= today() || endOf(w) < today()) }; });
    Menus.shopSheet({ e, title: tt('Boodschappen {t}', { t: esc(title(w).toLowerCase()) }), label: tt('Boodschappen voor de week'), text: tt('Alles is omgerekend naar de porties per dag. Tik weg wat je al in huis hebt.'), dishes: dishesOf, days, list: Plannen.isShared(w) ? Plannen.list() : null,
      meta: gr => ({ course: gr.course, courses: days.map(d => d.name), menuId: w.id, menuTitle: title(w), menuEmoji: '', menuDate: w.start }),
      done: did => change(w, x => { x.days.forEach(d => { d.dishes = d.dishes.map(y => did.has(`${d.id}/${keyOf(y)}`) ? { ...y, shop: 1 } : y); }); }) });
  }
  // Een recept openen vanuit een dag: met de porties, de strook en de vinkjes van die dag, net als vanuit een menu
  function openRecipe(w, day, i, id) {
    const course = short(toDate(addDays(w.start, i)));
    state.fromMenu = w.id; state.fromMenuKey = tickKey(w, day); state.fromMenuTitle = title(w); state.fromMenuCourse = course; state.fromMenuPersons = day.persons;
    state.fromMenuDishes = entries(day).filter(e => e.r).map(e => ({ id: e.r.id, course }));
    location.hash = `#/r/${encodeURIComponent(id)}`;
  }

  return { all, isWeek, asItem, allEntries, title, range, weekNo, nextStart, usualPersons, openDate, mainHtml, viewMode, hashOf, stackHtml, bind, renderReceived, receivedTitle, todayHtml, bindToday, openShare, own, shareOwn, remote, closeOnLeave, ignoreDouble, isOpen: id => onScreen({ id }), holding: () => hold };
})();
