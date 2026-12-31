// Weekplanning: zeven dagen achter elkaar, met per dag één of meer gerechten en een eigen aantal porties.
// Een week wordt bewaard als record '__week-…' en een gerecht zonder recept (naam met foto) als '__dish-…', zodat je het
// in latere weken weer kunt kiezen. Beide gaan mee met de online back-up. Bewust geen '__menu-…': een oudere versie van
// de app (op een ander toestel) zou zo'n record als menu willen tekenen en daarop vastlopen.
const Weeks = (() => {
  const PRE = '__week-', DISH = '__dish-';
  const isWeek = id => String(id || '').startsWith(PRE);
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
  // Altijd zeven dagen met geldige waarden, ook als een record beschadigd is
  function clean(w) {
    const persons = okPersons(w.persons), days = Array.isArray(w.days) ? w.days : [];
    return { ...w, type: 'week', start: okDate(w.start) ? w.start : today(), persons,
      days: Array.from({ length: 7 }, (_, i) => { const d = days[i] || {};
        return { ...d, id: String(d.id || `d${i}`), persons: okPersons(d.persons, persons), dishes: (Array.isArray(d.dishes) ? d.dishes : []).filter(x => x && (x.id || x.dish)) }; }) };
  }
  async function all() {
    const rows = (await DB.all()).filter(r => !r.deleted);
    dishes = new Map(rows.filter(r => String(r.id).startsWith(DISH) && String(r.title || '').trim()).map(r => [r.id, r]));
    return rows.filter(r => isWeek(r.id)).map(clean);
  }
  // Eén wijziging tegelijk, en altijd op de nieuwste versie uit de opslag: wat een ander toestel intussen veranderde, blijft staan.
  // Is alles bewaard, dan komt die nieuwste versie ook op het scherm.
  let queue = Promise.resolve(), pending = 0;
  const change = (w, fn) => { pending++; return (queue = queue.then(async () => {
    const now = await DB.get(w.id);
    if (!now || now.deleted) return null;   // op een ander toestel verwijderd: niet terugzetten
    const x = clean(now); fn(x); await DB.put(x); return x;
  }).then(x => { pending--; if (!x) gone(w); else if (!pending) show(x); return x; }, err => { pending--; toast(err.message); })); };
  // Venster sluiten als je naar een ander scherm gaat (bijvoorbeeld met de terugknop van de browser)
  let sheetNow = null;
  const closeOnLeave = s => { sheetNow = s; addEventListener('hashchange', () => s.close(), { once: true }); };
  // De tweede tik van dubbel tikken valt op het venster dat net opengaat: niet meetellen
  function ignoreDouble(s, e) {
    const t0 = Date.now();
    if (e) s.el.addEventListener('click', x => { if (Date.now() - t0 < 400 && Math.hypot(x.clientX - e.clientX, x.clientY - e.clientY) < 30) { x.stopPropagation(); x.preventDefault(); } }, true);
  }
  // Naar het overzicht; daar ben je op de iPad misschien al (de week staat er naast de strook), dan opnieuw tekenen
  function toMenus() { if (sheetNow) sheetNow.close(); open = null; if (location.hash === '#/menus') route(); else location.hash = '#/menus'; }
  const onScreen = w => !!open && open.w.id === w.id && open.view.querySelector('.wk')?.dataset.week === w.id;
  function gone(w) { if (onScreen(w)) { toMenus(); toast(tt('Deze week is op een ander toestel verwijderd')); } }
  // De gerechten van een dag om te tonen. Een recept dat is verwijderd valt weg; van een gerecht zonder recept blijft de naam staan.
  const entries = day => day.dishes.map(x => {
    if (x.id) { const r = recipeById(x.id); return r && { key: String(x.id), title: r.title, img: r.photo || placeholder(r.id), r }; }
    const d = dishes.get(x.dish), title = String((d && d.title) || x.title || '').trim();
    return title && { key: String(x.dish), title, img: okPhoto(d && d.photo) || placeholder(x.dish), free: true };
  }).filter(Boolean);

  // Weeknummer: de week waar de meeste van de zeven dagen in vallen
  function weekNo(start) {
    const d = toDate(addDays(start, 3)); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const first = new Date(d.getFullYear(), 0, 4, 12); first.setDate(first.getDate() + 3 - (first.getDay() + 6) % 7);
    return 1 + Math.round((d - first) / 6048e5);
  }
  const title = w => tt('Week {n}', { n: weekNo(w.start) });
  const endOf = w => addDays(w.start, 6);
  function range(start) {
    const a = toDate(start), b = toDate(addDays(start, 6)), same = a.getMonth() === b.getMonth();
    return tt('{a} t/m {b}', { a: same ? a.getDate() : loc(a, { day: 'numeric', month: 'long' }), b: loc(b, { day: 'numeric', month: 'long' }) });
  }
  // Zoals een menu in het overzicht (Menus.stripHtml)
  const asItem = w => ({ id: w.id, date: w.start, end: endOf(w), updatedAt: w.updatedAt, week: w });
  const allEntries = w => w.days.flatMap(entries);

  // Aantal porties voor een nieuwe week: wat in de laatst gemaakte week het vaakst voorkomt (zo hoeft een gezin het maar één keer te kiezen)
  function usualPersons(weeks) {
    const last = [...weeks].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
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
  const overlaps = (w, s) => w.start <= addDays(s, 6) && endOf(w) >= s;

  /* ---------- Begindatum kiezen: nieuwe week, of een bestaande week verplaatsen ---------- */
  async function openDate(w = null, e) {
    const weeks = (await all()).filter(x => !w || x.id !== w.id);
    let start = w ? w.start : nextStart(weeks), persons = usualPersons(weeks), month = start.slice(0, 7) + '-01', busy = false;
    const s = openAccSheet(`<div class="sheet-head"><h3>${w ? tt('Week aanpassen') : tt('Wanneer begint je week?')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <div class="wk-cal"><div class="wk-cal-h"><button type="button" class="icon-btn" id="wkPrev" aria-label="${tt('Vorige maand')}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><b id="wkMonth" aria-live="polite"></b><button type="button" class="icon-btn" id="wkNext" aria-label="${tt('Volgende maand')}"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
        <div class="wk-cal-g" id="wkGrid"></div></div>
      <div class="wk-sum"><div><small>${tt('Jouw week')}</small><b id="wkRange"></b></div>
        ${w ? '' : `<span class="stepper" role="group" aria-label="${tt('Aantal porties')}"><button type="button" id="wkMin" aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} <i id="wkPers"></i></span><button type="button" id="wkPlus" aria-label="${tt('Meer porties')}">+</button></span>`}</div>
      <p class="acc-sheet-text wk-note" id="wkNote" hidden>${tt('Je hebt al een week in deze periode.')}</p>
      ${w ? '' : `<p class="acc-sheet-text">${tt('Ricetta onthoudt je aantal porties. Je volgende week begint daar weer mee.')}</p>`}
      <button type="button" class="btn" id="wkGo">${w ? tt('Bewaar') : tt('Maak weekplanning')}</button>
      ${w ? `<button type="button" class="wk-del" id="wkDel">${tt('Week verwijderen')}</button>` : ''}`, w ? tt('Week aanpassen') : tt('Wanneer begint je week?'));
    sheetDrag(s); closeOnLeave(s); ignoreDouble(s, e);
    const draw = () => {
      const first = toDate(month), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), lead = (first.getDay() + 6) % 7, end = addDays(start, 6), t = today();
      s.$('#wkMonth').textContent = loc(first, { month: 'long', year: 'numeric' });
      s.$('#wkGrid').innerHTML = Array.from({ length: 7 }, (_, i) => `<small aria-hidden="true">${esc(short(new Date(2024, 0, 1 + i, 12)))}</small>`).join('')
        + Array.from({ length: lead }, () => '<span></span>').join('')
        + Array.from({ length: n }, (_, i) => { const d = addDays(month, i), on = d >= start && d <= end;
          return `<button type="button" data-d="${d}" class="${[on && 'in', d === start && 'first', d === end && 'last', d === t && 'now'].filter(Boolean).join(' ')}" aria-pressed="${d === start}" aria-label="${esc(loc(toDate(d), { weekday: 'long', day: 'numeric', month: 'long' }))}">${i + 1}</button>`; }).join('');
      s.$('#wkRange').textContent = range(start);
      if (!w) s.$('#wkPers').textContent = persons;
      s.$('#wkNote').hidden = !weeks.some(x => overlaps(x, start));
    };
    const step = n => { const d = toDate(month); d.setMonth(d.getMonth() + n); month = iso(d); draw(); };
    s.$('#wkPrev').onclick = () => step(-1);
    s.$('#wkNext').onclick = () => step(1);
    s.$('#wkGrid').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; start = b.dataset.d; draw(); s.el.querySelector(`[data-d="${start}"]`)?.focus({ preventScroll: true }); };
    if (!w) {
      s.$('#wkMin').onclick = () => { persons = Math.max(1, persons - 1); draw(); };
      s.$('#wkPlus').onclick = () => { persons = Math.min(99, persons + 1); draw(); };
    } else s.$('#wkDel').onclick = async () => {
      if (!confirm(tt('{t} verwijderen? Je recepten blijven bewaard.', { t: title(w) }))) return;
      await DB.remove(w.id); w.days.forEach(d => { MenuTicks.forget(tickKey(w, d)); MenuSteps.forget(tickKey(w, d)); });
      toMenus(); toast(tt('Week verwijderd'));
    };
    s.$('#wkGo').onclick = async () => {
      if (busy) return; busy = true;   // dubbel tikken maakt geen twee weken
      if (w) { await change(w, x => { x.start = start; }); s.close(); return route(); }
      const x = { id: PRE + uid(), type: 'week', start, persons, days: Array.from({ length: 7 }, () => ({ id: uid(), persons, dishes: [] })), createdAt: Date.now() };
      await DB.put(x); s.close();
      location.hash = `#/menu/${encodeURIComponent(x.id)}`;
    };
    draw();
  }

  /* ---------- De week: zeven dagen onder elkaar ---------- */
  const tickKey = (w, d) => `${w.id}/${d.id}`;   // vinkjes per dag: hetzelfde recept op twee dagen telt apart
  const dayName = (w, i) => cap(loc(toDate(addDays(w.start, i)), { weekday: 'long', day: 'numeric', month: 'long' }));
  function rowHtml(w, i) {
    const day = w.days[i], es = entries(day), date = addDays(w.start, i), d = toDate(date);
    return `<button type="button" class="wk-row${es.length ? '' : ' empty'}${date === today() ? ' now' : ''}" data-day="${i}" aria-label="${esc(`${dayName(w, i)}: ${es.length ? es.map(e => e.title).join(', ') : tt('Kies een gerecht')}`)}">
      <span class="wk-d"><i>${esc(short(d))}</i> ${d.getDate()}</span>
      ${es.length ? `<span class="wk-ph${es.length > 1 ? ' two' : ''}">${es.slice(0, 2).map(e => `<img src="${esc(e.img)}" alt="" loading="lazy">`).join('')}</span>
        <span class="wk-t">${es.slice(0, 2).map(e => `<b>${esc(e.title)}</b>`).join('')}${es.length > 2 ? `<small>${tt('en {n} meer', { n: es.length - 2 })}</small>` : ''}</span>
        <span class="wk-p">${ICONS.people} ${day.persons}</span>`
        : `<span class="wk-plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><span class="wk-t">${tt('Kies een gerecht')}</span>`}</button>`;
  }
  const mainHtml = (w, acts) => { const n = allEntries(w).length;
    return `<div class="mm-main wk" data-week="${esc(w.id)}"><div class="mm-head"><div class="mm-ht"><h1>${esc(title(w))}</h1><p>${esc(range(w.start))} · ${n ? tn(n, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}</p></div>${acts}</div>
      <div class="wk-rows">${w.days.map((d, i) => rowHtml(w, i)).join('')}</div></div>`; };
  let open = null;   // de week die nu op het scherm staat, met het dagvenster als dat open is
  function bind(view, w) {
    open = { view, w, day: null };
    view.querySelectorAll('.wk-row').forEach(b => b.onclick = e => openDay(view, w, +b.dataset.day, e));
    document.querySelectorAll('[data-wkedit]').forEach(b => b.onclick = e => openDate(w, e));
  }
  // Rondjes met de gerechten en de telling, voor het kaartje in het overzicht
  const stackHtml = w => { const es = allEntries(w); return `${es.slice(0, 5).map(e => `<img src="${esc(e.img)}" alt="" loading="lazy">`).join('')}<span>${es.length ? tn(es.length, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}</span>`; };
  // Laat de versie uit de opslag zien, als die anders is dan wat er staat
  const same = (a, b) => a.start === b.start && JSON.stringify(a.days) === JSON.stringify(b.days);
  function show(now, force) {
    if (!onScreen(now) || (!force && same(open.w, now))) return;
    const o = open; Object.assign(o.w, now);
    const h = o.view.querySelector('.wk .mm-head h1'); if (h) h.textContent = title(o.w);
    o.w.days.forEach((d, i) => refresh(o.view, o.w, i));
    if (o.day) o.day();
  }
  // Er kwam iets binnen van een ander toestel terwijl de week openstaat (na wat hier nog bewaard wordt; komt er intussen een wijziging bij, dan tekent die)
  const remote = () => (queue = queue.then(async () => {
    const o = open; if (!o || !onScreen(o.w)) return;
    const now = (await all()).find(x => x.id === o.w.id);
    if (!now) gone(o.w); else if (!pending) show(now, true);
  }).catch(err => { toast(err.message); }));
  // Na een wijziging alleen de rij en de telling bijwerken; de rest van de pagina blijft staan
  function refresh(view, w, i) {
    const row = view.querySelector(`.wk-row[data-day="${i}"]`); if (!row) return;
    row.outerHTML = rowHtml(w, i);
    view.querySelector(`.wk-row[data-day="${i}"]`).onclick = e => openDay(view, w, i, e);
    const n = allEntries(w).length, p = view.querySelector('.wk .mm-head p');
    const stack = view.querySelector('.mm-week.on .mm-stack'); if (stack) stack.innerHTML = stackHtml(w);   // iPad: het kaartje in de strook
    if (p) p.textContent = `${range(w.start)} · ${n ? tn(n, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}`;
  }

  /* ---------- Eén dag: porties en gerechten kiezen ---------- */
  function openDay(view, w, i, e) {
    let day = w.days[i];
    let tab = 'recepten', photo = '', busy = false;
    const s = openAccSheet(`<div class="sheet-head"><h3>${esc(dayName(w, i))}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
      <div class="wk-top"><span class="stepper" role="group" aria-label="${tt('Aantal porties')}"><button type="button" id="wdMin" aria-label="${tt('Minder porties')}">−</button><span>${ICONS.people} <i id="wdPers"></i></span><button type="button" id="wdPlus" aria-label="${tt('Meer porties')}">+</button></span></div>
      <div class="wk-picks" id="wdPicks"></div>
      <div class="chips wk-tabs">${[['recepten', tt('Recepten')], ['los', tt('Zonder recept')], ['fav', tt('Favorieten')]].map(([k, l]) => `<button type="button" class="chip" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="search mp-search">${ICONS.search}<input type="search" id="wdQ" placeholder="${tt('Zoek een recept')}" aria-label="${tt('Zoek een recept')}" autocomplete="off"></div>
      <form class="wk-new" id="wdNew" hidden><label class="wk-cam"><input type="file" accept="image/*" id="wdFile" hidden><span id="wdPrev"></span></label>
        <input type="text" id="wdName" maxlength="80" placeholder="${tt('Naam, bijv. Pizza')}" aria-label="${tt('Naam')}" enterkeyhint="done" autocomplete="off"><button class="btn" id="wdAdd">${tt('Voeg toe')}</button></form>
      <ul class="pick mp-pick" id="wdList"></ul>`, dayName(w, i));
    const sheet = s.el.querySelector('.sheet'), vv = window.visualViewport; sheet.classList.add('tall', 'wk-day');
    closeOnLeave(s); ignoreDouble(s, e);
    // Toetsenbord open: alleen zoeken (of de naam) en de lijst, anders blijft er op een klein scherm geen ruimte over
    const onKb = () => { if (!s.el.isConnected) return vv.removeEventListener('resize', onKb); sheet.classList.toggle('kb', innerHeight - vv.height > 80); };
    if (vv) vv.addEventListener('resize', onKb);
    // Alleen dat ene gerecht of het aantal porties wijzigen, op het scherm en in de opslag
    const persist = fn => { const id = day.id; fn(day); change(w, x => { const d = x.days.find(d => d.id === id) || x.days[i]; fn(d); }); refresh(view, w, i); };
    if (open) open.day = () => { if (s.el.isConnected) { day = w.days[i]; draw(); } };
    const has = (k, free) => day.dishes.some(x => String(free ? x.dish : x.id) === String(k));
    const toggle = (k, free, name) => {
      const add = has(k, free) ? [] : [free ? { dish: k, title: name } : { id: recipeById(k)?.id ?? k }];
      persist(d => { d.dishes = [...d.dishes.filter(x => String(free ? x.dish : x.id) !== String(k)), ...add]; }); draw();
    };
    const head = () => { s.$('#wdPers').textContent = day.persons; };
    const setPersons = n => { persist(d => { d.persons = okPersons(n, 1); }); head(); };
    s.$('#wdMin').onclick = () => { if (day.persons > 1) setPersons(day.persons - 1); };
    s.$('#wdPlus').onclick = () => setPersons(day.persons + 1);
    const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', PLUS = '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>', CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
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
      const main = r => (r.courses || []).includes('Hoofdgerecht');
      const list = free ? [...dishes.values()].filter(d => !q || searchKey(d.title).includes(q)).sort((a, b) => (b.usedAt || 0) - (a.usedAt || 0))
        : state.recipes.filter(r => (tab !== 'fav' || r.favorite) && (!q || searchKey(r.title).includes(q))).sort((a, b) => main(b) - main(a) || a.title.localeCompare(b.title, 'nl'));
      s.$('#wdList').innerHTML = (free && list.length ? `<li class="wk-lh">${tt('Eerder gebruikt')}</li>` : '') + (list.length ? list.map(x => { const on = has(x.id, free);
        return `<li${free ? ' class="wk-fr"' : ''}><button type="button" class="mp-row${on ? ' on' : ''}" data-mp="${esc(x.id)}" aria-pressed="${on}"><img src="${esc((free ? okPhoto(x.photo) : x.photo) || placeholder(x.id))}" alt="" loading="lazy"><b>${esc(x.title)}</b><span class="tick" aria-hidden="true">${on ? CHECK : PLUS}</span></button>${free ? `<button type="button" class="wk-x" data-forget="${esc(x.id)}" aria-label="${esc(tt('{t} uit deze lijst halen', { t: x.title }))}">${CROSS}</button>` : ''}</li>`; }).join('')
        : `<li class="pick-none">${free ? (q ? tt('Niets gevonden.') : tt('Hier komen de gerechten die je zelf toevoegt. Je kunt ze elke week opnieuw kiezen.')) : tab === 'fav' && !q ? tt('Je hebt nog geen favorieten.') : tt('Geen recepten gevonden')}</li>`);
      s.el.querySelectorAll('[data-mp]').forEach(b => b.onclick = () => { const d = free && dishes.get(b.dataset.mp);
        if (d && !has(d.id, true)) { d.usedAt = Date.now(); DB.put(d); }
        toggle(b.dataset.mp, free, d && d.title); });
      s.el.querySelectorAll('[data-forget]').forEach(b => b.onclick = async () => { const d = dishes.get(b.dataset.forget);
        if (!d || !confirm(tt('{t} uit deze lijst halen? In je weken blijft de naam staan.', { t: d.title }))) return;
        await DB.remove(d.id); dishes.delete(d.id); view.querySelectorAll('.wk-row').forEach(r => refresh(view, w, +r.dataset.day)); draw(); });
    };
    const drawPhoto = () => { s.$('#wdPrev').innerHTML = photo ? `<img src="${esc(photo)}" alt="${tt('Foto')}">` : `${ICONS.camera}<small>${tt('Foto')}</small>`; };
    const draw = () => {
      head(); drawPicks(); drawList();
      s.$('#wdNew').hidden = tab !== 'los';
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
        if (!has(d.id, true)) toggle(d.id, true, d.title); else { refresh(view, w, i); draw(); }
      } finally { busy = false; }
    };
    drawPhoto(); check(); draw();
  }
  // Een recept openen vanuit een dag: met de porties, de strook en de vinkjes van die dag, net als vanuit een menu
  function openRecipe(w, day, i, id) {
    const course = short(toDate(addDays(w.start, i)));
    state.fromMenu = w.id; state.fromMenuKey = tickKey(w, day); state.fromMenuTitle = title(w); state.fromMenuCourse = course; state.fromMenuPersons = day.persons;
    state.fromMenuDishes = entries(day).filter(e => e.r).map(e => ({ id: e.r.id, course }));
    location.hash = `#/r/${encodeURIComponent(id)}`;
  }

  return { all, isWeek, asItem, allEntries, title, range, weekNo, nextStart, usualPersons, openDate, mainHtml, stackHtml, bind, remote, closeOnLeave, ignoreDouble };
})();
