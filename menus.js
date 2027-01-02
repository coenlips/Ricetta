// Menu's: recepten per gang samenstellen voor Kerst, Pasen of een etentje.
// Een menu wordt bewaard als record '__menu-…' (gaat mee met de online back-up, maar is geen recept).
const Menus = (() => {
  const KINDS = {
    kerst: { label: tt('Kerst'), emoji: '🎄', title: () => tt('Kerstdiner {y}', { y: nextDate(11, 24).slice(0, 4) }), date: () => nextDate(11, 24), courses: ['Voorgerecht', 'Hoofdgerecht', 'Nagerecht'] },
    pasen: { label: tt('Pasen'), emoji: '🐣', title: () => tt('Paasbrunch {y}', { y: easter().slice(0, 4) }), date: () => easter(), courses: ['Ontbijt', 'Lunch', 'Nagerecht'] },
    etentje: { label: tt('Etentje'), emoji: '🍷', title: () => tt('Etentje'), date: () => '', courses: ['Voorgerecht', 'Hoofdgerecht', 'Nagerecht'] },
    anders: { label: tt('Anders'), emoji: '', title: () => tt('Nieuw menu'), date: () => '', courses: ['Voorgerecht', 'Hoofdgerecht', 'Nagerecht'] },
  };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date());
  // Eerstvolgende dag/maand (vandaag telt mee)
  function nextDate(month, day) { const n = new Date(), d = new Date(n.getFullYear(), month, day); if (iso(d) < iso(n)) d.setFullYear(n.getFullYear() + 1); return iso(d); }
  // Eerste paasdag (algoritme van Meeus/Jones/Butcher), het eerstvolgende
  function easter(year = new Date().getFullYear()) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const date = iso(new Date(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1));
    return date < today() ? easter(year + 1) : date;
  }
  const fmtDate = (s, long = true) => s ? new Date(s + 'T12:00').toLocaleDateString(I18N.locale, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' }) : '';
  const all = async () => (await DB.all()).filter(r => (String(r.id).startsWith('__menu-') || String(r.id).startsWith(Omgeving.M)) && !r.deleted);   // Omgeving.M: samen met iemand (plannen.js)
  // Een gerecht in een menu is een recept ({ id, course }) of alleen een afbeelding met een naam, zonder recept
  // ({ item, course, title, photo }), bijvoorbeeld een kaasplank of gekocht ijs. Dat komt in het menu en op de menukaart,
  // maar niet in de boodschappen, de kookplanning of de pdf met recepten.
  const okPhoto = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
  // Samen plannen: een recept dat hier niet (meer) staat, blijft in het menu staan met zijn naam
  const nameOnly = (m, d) => { const title = (Omgeving.isDoc(m.id) || Omgeving.isId(d.id)) && Omgeving.titleOf(d.id); return title ? { id: d.id, title, photo: '', item: true } : null; };
  const entriesOf = m => (m.dishes || []).map(d => d && d.item
    ? (String(d.title || '').trim() ? { ...d, r: { id: String(d.item), title: String(d.title).trim(), photo: okPhoto(d.photo), item: true } } : null)
    : d && { ...d, r: recipeById(d.id) || nameOnly(m, d) }).filter(d => d && d.r);
  const dishesOf = m => entriesOf(m).filter(d => !d.r.item);   // alleen de recepten
  const coursesOfMenu = m => {
    const used = [...new Set(entriesOf(m).map(d => d.course))];
    const base = (m.courses && m.courses.length ? m.courses : KINDS[m.kind || 'anders'].courses);
    const order = courseList();
    return [...new Set([...base, ...used])].sort((x, y) => (order.indexOf(x) + 1 || 99) - (order.indexOf(y) + 1 || 99));
  };
  // Gerechten van een menu in de volgorde van de gangen (voor het wisselen tussen recepten tijdens het koken)
  const dishOrder = m => { const ds = dishesOf(m); return coursesOfMenu(m).flatMap(c => ds.filter(d => d.course === c).map(d => ({ id: d.r.id, course: c }))); };
  const save = async m => { m.updatedAt = Date.now(); await DB.put(m); };
  const coverImgs = (m, n = 4) => {
    const imgs = entriesOf(m).map(d => d.r.photo || placeholder(d.r.id)).slice(0, n);
    for (let i = 0; imgs.length < n; i++) imgs.push(`images/placeholders/p${(hashStr(m.id) + i) % 8 + 1}.svg`);
    return imgs;
  };
  // Serveerstolp
  const MENU_ICON = '<svg viewBox="0 0 24 24"><path d="M3 18.5a9 9 0 0 1 18 0"/><path d="M1.8 18.5h20.4"/><path d="M12 9.5V7.5M10.3 7.5h3.4"/><path d="M6.6 15a5.6 5.6 0 0 1 2.9-3.1"/></svg>';

  // Eerstvolgende menu's bovenaan, dan zonder datum, dan voorbije (nieuwste eerst)
  function sortMenus(menus) {
    const t = today();
    return menus.sort((a, b) => {
      const ga = !a.date ? 1 : (a.end || a.date) >= t ? 0 : 2, gb = !b.date ? 1 : (b.end || b.date) >= t ? 0 : 2;   // end: laatste dag van een week
      return ga - gb || (ga === 2 ? b.date.localeCompare(a.date) : (a.date || '').localeCompare(b.date || '')) || (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }
  // Serveerstolp met plusje: recept toevoegen aan een menu
  const MENU_PLUS = '<svg viewBox="0 0 24 24"><path d="M2.5 19a8 8 0 0 1 16 0"/><path d="M1.5 19h18"/><path d="M10.5 11V9M9 9h3"/><path d="M5.7 15.9a5 5 0 0 1 2.6-2.75"/><path d="M19.5 1.5v6M16.5 4.5h6"/></svg>';   // plusje op dezelfde plek als bij het pannetje (POT_PLUS)
  const WEEK_ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 10v10M15 10v10"/></svg>';
  const NEXT = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';

  // draft: een nieuw menu dat straks van jullie samen wordt (true), of toch niet (false). Staat in het menu zelf, zodat het klopt als Ricetta intussen opnieuw start.
  const asDraft = () => Plannen.plan() ? { draft: true } : {};
  // Vanuit een recept: kies een menu, dan een gang
  async function openAddSheet(r) {
    const menus = sortMenus(await all());
    const s = openAccSheet(`<div id="tmBody"></div>`, tt('Toevoegen aan menu'));
    const body = s.$('#tmBody');
    const short = d => d ? new Date(d + 'T12:00').toLocaleDateString(I18N.locale, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
    const step1 = () => {
      body.innerHTML = `<div class="sheet-head"><h3>${tt('Toevoegen aan menu')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
        <p class="tm-sub">${esc(r.title)}</p>
        ${menus.length ? `<ul class="tm-list">${menus.map(m => {
          const n = entriesOf(m).length, inIt = (m.dishes || []).some(d => !d.item && d.id === r.id);
          return `<li><button type="button" class="tm-row${m.date && m.date < today() ? ' past' : ''}" data-m="${esc(m.id)}"><span class="tm-covers">${coverImgs(m).map(x => `<img src="${esc(x)}" alt="" loading="lazy">`).join('')}</span>
            <span class="tm-tx"><small>${esc([KINDS[m.kind]?.label, short(m.date)].filter(Boolean).join(' · '))}</small><b>${esc(m.title || tt('Menu'))}</b><span>${tn(m.persons, '{n} persoon', '{n} personen')} · ${n ? `${tn(n, '{n} gerecht', '{n} gerechten')}` : tt('nog leeg')}</span></span>
            ${inIt ? '<span class="tm-in">✓ staat erin</span>' : ''}<span class="tm-chev">${NEXT}</span></button></li>`;
        }).join('')}</ul>` : tt('<p class="tm-sub">Je hebt nog geen menu\'s.</p>')}
        <button type="button" class="btn ghost tm-new" id="tmNew">${MENU_ICON} ${tt('Nieuw menu met dit recept')}</button>`;
      body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => step2(menus.find(m => m.id === b.dataset.m)));
      body.querySelector('#tmNew').onclick = async () => {
        const course = (r.courses || []).find(c => courseList().includes(c)) || courseList()[0] || 'Hoofdgerecht';
        const k = KINDS.anders;
        const m = { id: `__menu-${uid()}`, type: 'menu', kind: 'anders', title: k.title(), date: '', persons: +r.servings || 4, personsAuto: true, courses: [...new Set([...k.courses.filter(c => courseList().includes(c)), course])], dishes: [{ id: r.id, course }], createdAt: Date.now(), ...asDraft() };
        await save(m); state.newMenu = m.id; s.close();
        location.hash = `#/menu/${encodeURIComponent(m.id)}/bewerk`;
      };
    };
    const step2 = m => {
      const courses = coursesOfMenu(m);
      let extra = false, pick = (r.courses || []).find(c => courses.includes(c)) || courses[0];
      const draw = () => {
        const shown = extra ? [...courses, ...courseList().filter(c => !courses.includes(c))] : courses;
        const already = (m.dishes || []).some(d => !d.item && d.id === r.id && d.course === pick);
        body.innerHTML = `<div class="sheet-head"><h3>${esc(m.title || tt('Menu'))}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
          ${menus.length > 1 ? tt('<button type="button" class="tm-back" id="tmBack">‹ Ander menu</button>') : ''}
          <p class="tm-q">${tt('In welke gang?')}</p>
          <div class="tm-courses">${shown.map(c => `<button type="button" class="chip${c === pick ? ' on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}${extra ? '' : '<button type="button" class="chip" id="tmMore">+ Andere gang</button>'}</div>
          <button type="button" class="btn tm-go" id="tmGo"${already || !pick ? ' disabled' : ''}>${already ? tt('Staat al bij {c}', { c: esc(tt(pick)) }) : tt('Toevoegen aan {c}', { c: esc(tt(pick || '')) })}</button>`;
        body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { pick = b.dataset.c; draw(); });
        if (body.querySelector('#tmMore')) body.querySelector('#tmMore').onclick = () => { extra = true; draw(); };
        if (body.querySelector('#tmBack')) body.querySelector('#tmBack').onclick = step1;
        body.querySelector('#tmGo').onclick = async () => {
          if (Omgeving.isDoc(m.id) && ((await DB.get(m.id)) || { deleted: true }).deleted) { s.close(); return toast(tt('Dit menu is op een ander toestel verwijderd')); }
          m.dishes = [...(m.dishes || []), { id: r.id, course: pick }];
          if (!(m.courses || []).includes(pick)) m.courses = [...coursesOfMenu(m).filter(c => c !== pick), pick];
          await save(m); s.close();
          toast(`${tt('Toegevoegd aan {t}', { t: m.title || tt('menu') })} · ${tt(pick)}`);
        };
      };
      draw();
    };
    menus.length ? step1() : step1();
  }

  async function create(kind) {
    const k = KINDS[kind] || KINDS.anders;
    const m = { id: `__menu-${uid()}`, type: 'menu', kind, title: k.title(), date: k.date(), persons: 4, personsAuto: true, courses: k.courses.filter(c => courseList().includes(c)), dishes: [], createdAt: Date.now(), ...asDraft() };
    if (!m.courses.length) m.courses = courseList().slice(0, 3);
    await save(m);
    state.newMenu = m.id;   // Annuleer bij een nieuw menu: weer weghalen
    location.hash = `#/menu/${encodeURIComponent(m.id)}/bewerk`;
  }

  // Plusknop bij Menu's: kies een diner (gerechten per gang) of een weekplanning (weeks.js)
  function openNew(e) {
    const tile = (k, icon, t, sub) => `<button type="button" class="mn-tile" data-kind="${k}"><span class="mn-ic" aria-hidden="true">${icon}</span><b>${t}</b><small>${sub}</small></button>`;
    const s = openAccSheet(`<div class="sheet-head"><h3>${tt('Nieuw menu')}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
      <div class="mn-tiles">${tile('diner', MENU_ICON, tt('Diner'), tt('Eén avond, gerechten per gang'))}${tile('week', WEEK_ICON, tt('Weekplanning'), tt('Zeven dagen in één overzicht'))}</div>`, tt('Nieuw menu'));
    sheetDrag(s); Weeks.closeOnLeave(s); Weeks.ignoreDouble(s, e);
    let done = false;
    s.el.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { if (done) return; done = true; s.close(); b.dataset.kind === 'week' ? Weeks.openDate() : create('anders'); });
  }

  /* ---------- Overzicht ---------- */
  async function renderList(view) {
    return renderSplit(view, null);   // zelfde stijl op alle schermen; de oude opzet hieronder wordt niet meer gebruikt
    const seq = routeSeq;
    document.body.dataset.page = 'menus';
    setHeader({ docTitle: tt("Menu's"), timer: false, actions: `${accBtnHtml()}` });
    const menus = sortMenus(await all());
    if (isStale(seq)) return;
    const t = today();
    view.innerHTML = `<section class="mx">
      <div class="page-flag">${flagHtml(tt("Menu's"))}</div>
      <p class="mx-intro">${tt('Stel een menu samen voor een feest of een etentje. Ricetta zet de boodschappen voor je klaar.')}</p>
      <div class="mx-new">
        ${['kerst', 'pasen', 'etentje'].map(k => `<button class="chip" data-new="${k}">${KINDS[k].emoji} ${KINDS[k].label}</button>`).join('')}
      </div>
      ${menus.length ? `<ul class="mx-list">${menus.map(m => {
        const n = dishesOf(m).length;
        return `<li><a class="mx-card${m.date && m.date < t ? ' past' : ''}" href="#/menu/${encodeURIComponent(m.id)}"><div class="covers">${coverImgs(m).map(s => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div>
          <div><span class="mx-tag">${esc([KINDS[m.kind]?.label, fmtDate(m.date, false)].filter(Boolean).join(' · '))}</span><b>${esc(m.title || tt('Menu'))}</b>
          <small>${tn(m.persons, '{n} persoon', '{n} personen')} · ${tn(n, '{n} gerecht', '{n} gerechten')}</small></div></a></li>`;
      }).join('')}</ul>` : `<div class="card-box mx-empty"><p>${tt('Nog geen menu\'s. Kies hierboven waarvoor je een menu wilt maken, of tik op de plusknop.')}</p></div>`}
    </section>`;
    view.querySelectorAll('[data-new]').forEach(b => b.onclick = () => create(b.dataset.new));
  }

  /* ---------- iPad liggend en laptop: strook met alle menu's links, gerechten van het gekozen menu rechts ---------- */
  const SPLIT = matchMedia('(min-width: 900px)');
  let stripScroll = 0;
  SPLIT.addEventListener('change', () => { if (/^#\/menus?(\/[^/]+(\/week)?)?$/.test(location.hash)) route(); });
  let pastOpen = false;   // menu's die geweest zijn: standaard ingeklapt; opengeklapt blijft zo tot de app opnieuw start
  let filter = 'alles';   // alles, diners of weken; blijft staan tot de app opnieuw start
  const inFilter = x => filter === 'alles' || (filter === 'weken') === !!x.week;
  // De strook met alle menu's (links op iPad liggend en laptop)
  function stripHtml(items, selId, big = false) {
    const t = today(), menus = items.filter(inFilter), isPast = x => !!x.date && (x.end || x.date) < t;
    const upcoming = menus.filter(x => !isPast(x)), past = menus.filter(isPast);
    // Kaartje: datumblok (of het icoon van het soort menu), titel, wat het is en de gerechten als rondjes
    const until = d => { const n = Math.round((new Date(d + 'T12:00') - new Date(t + 'T12:00')) / 864e5);
      return n < 0 ? '' : n === 0 ? tt('vandaag') : n === 1 ? tt('morgen') : tt('nog {n} dagen', { n }); };
    // Een week: van en tot, het weeknummer als titel en of hij bezig is
    const weekInfo = x => [Weeks.range(x.week), x.date <= t && x.end >= t ? tt('nu bezig') : until(x.date)].filter(Boolean).join(' · ');
    const weekItem = x => {
      const es = Weeks.allEntries(x.week), n = es.length, a = new Date(x.date + 'T12:00'), b = new Date(x.end + 'T12:00'), title = Weeks.title(x.week);
      const mon = esc(a.toLocaleDateString(I18N.locale, { month: 'short' }).replace('.', '')), count = n ? tn(n, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten');
      if (big) {
        const imgs = es.slice(0, 3).map(e => e.img);
        for (let i = 0; imgs.length < 3; i++) imgs.push(`images/placeholders/p${(hashStr(x.id) + i) % 8 + 1}.svg`);
        return withShare(x, n, title, `<a class="mm-big${isPast(x) ? ' past' : ''}" href="#/menu/${encodeURIComponent(x.id)}" data-mid="${esc(x.id)}"><div class="mm-mos">${imgs.map(src => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}
          <span class="mm-cal" aria-hidden="true"><i>${mon}</i><b>${a.getDate()}</b></span></div><div class="mm-bd"><span class="mm-tag">${tt('Weekplanning')}</span><b>${Plannen.mark(x.week)}${esc(title)}</b></div>
          <div class="mm-ft"><span>${esc(weekInfo(x))}</span><span class="mm-ftn">${count}</span></div></a>`);
      }
      const on = x.id === selId;
      return `<a class="mm-item mm-week${on ? ' on' : ''}${isPast(x) ? ' past' : ''}" href="#/menu/${encodeURIComponent(x.id)}"${on ? ' aria-current="true"' : ''} data-mid="${esc(x.id)}">
        <span class="mm-dt" aria-hidden="true"><i>${mon}</i><b>${a.getDate()}${x.end > x.date ? `–${b.getDate()}` : ''}</b><small>${tn(x.week.days.length, '{n} dag', '{n} dagen')}</small></span><div class="mm-mid"><b>${Plannen.mark(x.week)}${esc(title)}</b><small>${esc(weekInfo(x))}</small>
        <span class="mm-stack">${Weeks.stackHtml(x.week)}</span></div><span class="mm-go" aria-hidden="true">›</span></a>`;
    };
    // Ruim kaartje met een icoon om meteen te delen; de knop staat naast de link (een knop in een link mag niet)
    const withShare = (x, n, name, html) => `<div class="mm-bigw">${html}${n ? `<button type="button" class="icon-btn mm-sh" data-sharecard="${esc(x.id)}" aria-label="${esc(tt('{t} delen', { t: name }))}" title="${tt('Delen')}">${ICONS.share}</button>` : ''}</div>`;
    const dateBox = x => {
      if (!x.date) return `<span class="mm-dt nodate" aria-hidden="true">${KINDS[x.kind]?.emoji || MENU_ICON}</span>`;
      const d = new Date(x.date + 'T12:00');
      return `<span class="mm-dt" aria-hidden="true"><i>${esc(d.toLocaleDateString(I18N.locale, { month: 'short' }).replace('.', ''))}</i><b>${d.getDate()}</b><small>${esc(d.toLocaleDateString(I18N.locale, { weekday: 'long' }))}</small></span>`;
    };
    // Ruim: grote foto's, kalenderblaadje met de datum en onderin hoeveel dagen het nog is
    const bigItem = x => { const n = entriesOf(x).length, d = x.date && new Date(x.date + 'T12:00');
      const kind = x.kind && x.kind !== 'anders' ? `${KINDS[x.kind]?.emoji || ''} ${KINDS[x.kind]?.label || ''}`.trim() : '';
      const tag = [kind, d ? d.toLocaleDateString(I18N.locale, { weekday: 'long' }) : tt('Nog geen datum')].filter(Boolean).join(' · ');
      const cd = x.date ? until(x.date) : '';
      return withShare(x, n, x.title || tt('Menu'), `<a class="mm-big${d ? '' : ' nodate'}${x.date && x.date < t ? ' past' : ''}" href="#/menu/${encodeURIComponent(x.id)}" data-mid="${esc(x.id)}">
        <div class="mm-mos">${coverImgs(x, 3).map(src => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}
        ${d ? `<span class="mm-cal" aria-hidden="true"><i>${esc(d.toLocaleDateString(I18N.locale, { month: 'short' }).replace('.', ''))}</i><b>${d.getDate()}</b></span>` : ''}</div>
        <div class="mm-bd"><span class="mm-tag">${esc(tag)}</span><b>${Plannen.mark(x)}${esc(x.title || tt('Menu'))}</b></div>
        <div class="mm-ft"><span>${ICONS.people} ${esc(x.persons || 0)}</span><span>${n ? tn(n, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}</span>${cd ? `<span class="mm-cd">${esc(cd)}</span>` : ''}</div></a>`); };
    const item = x => { if (x.week) return weekItem(x); if (big) return bigItem(x);
      const ds = entriesOf(x), n = ds.length, on = x.id === selId;
      const kind = x.kind && x.kind !== 'anders' ? `${KINDS[x.kind]?.emoji || ''} ${KINDS[x.kind]?.label || ''}`.trim() : '';
      const info = [x.date ? kind : (kind ? `${KINDS[x.kind]?.label}` : ''), x.date ? '' : tt('Nog geen datum'), tn(x.persons, '{n} persoon', '{n} personen'), x.date ? until(x.date) : ''].filter(Boolean).join(' · ');
      const dots = ds.slice(0, 5).map(d => `<img src="${esc(d.r.photo || placeholder(d.r.id))}" alt="" loading="lazy">`).join('');
      return `<a class="mm-item${on ? ' on' : ''}${x.date && x.date < t ? ' past' : ''}" href="#/menu/${encodeURIComponent(x.id)}"${on ? ' aria-current="true"' : ''} data-mid="${esc(x.id)}">
        ${dateBox(x)}<div class="mm-mid"><b>${Plannen.mark(x)}${esc(x.title || tt('Menu'))}</b><small>${esc(info)}</small>
        <span class="mm-stack">${dots}<span>${n ? tn(n, '{n} gerecht', '{n} gerechten') : tt('Nog geen gerechten')}</span></span></div><span class="mm-go" aria-hidden="true">›</span></a>`; };
    // Geen komend menu: aanmoediging om er een te maken; de knop doet hetzelfde als de plusknop
    const wk = filter === 'weken';
    const invite = upcoming.length ? '' : `<div class="mm-invite"><span class="mm-inv-ic" aria-hidden="true">${wk ? WEEK_ICON : MENU_ICON}</span>
      <h3>${wk ? tt('Wat eten jullie deze week?') : menus.length ? tt('Wat wordt je volgende menu?') : tt('Maak je eerste menu')}</h3>
      <p>${wk ? tt('Zet per dag klaar wat je gaat eten.') : tt('Kies de gerechten per gang. Ricetta zet de boodschappen voor je klaar.')}</p>
      <button type="button" class="btn" data-new="${{ alles: 'kies', diners: 'anders', weken: 'week' }[filter]}">${wk ? tt('Week plannen') : tt('Menu maken')}</button></div>`;
    return `<aside class="mm-side" aria-label="${tt('Alle menu\'s')}">
      <h2 class="page-title mm-title">${tt("Menu's")}</h2>${Weeks.todayHtml(items.filter(x => x.week).map(x => x.week))}${Plannen.slotHtml()}
      <div class="mm-filter"><div class="mm-new" role="group" aria-label="${tt('Filter')}">${[['alles', tt('Alles')], ['diners', tt('Diners')], ['weken', tt('Weken')]].map(([k, l]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" data-filter="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}</div></div>
      ${invite}${upcoming.length ? `<div class="mm-h">${tt('Binnenkort')}</div>${upcoming.map(item).join('')}` : ''}
        ${past.length ? `<details class="mm-past"${pastOpen ? ' open' : ''}><summary class="mm-h">${tt('Geweest')}<span class="fold-chevron" aria-hidden="true">${ICONS.chevron}</span></summary>${past.map(item).join('')}</details>` : ''}
    </aside>`;
  }
  function bindStrip(view, beforeLeave, page, id, menus) {
    Weeks.bindToday(view, menus.filter(x => x.week).map(x => x.week)); Plannen.bind(view); Plannen.bind(document.getElementById('topActions'));
    const strip = view.querySelector('.mm-side');
    strip.querySelectorAll('[data-sharecard]').forEach(b => b.onclick = e => { const x = menus.find(y => y.id === b.dataset.sharecard); if (!x) return;
      x.week ? Weeks.openShare(x.week, e) : openPdf(x, entriesOf(x), coursesOfMenu(x).filter(c => entriesOf(x).some(d => d.course === c))); });
    view.querySelectorAll('.mm-side [data-new]').forEach(b => b.onclick = async () => { if (beforeLeave) await beforeLeave(); const k = b.dataset.new; k === 'kies' ? openNew() : k === 'week' ? Weeks.openDate() : create(k); });
    view.querySelectorAll('.mm-side [data-filter]').forEach(b => b.onclick = async () => { filter = b.dataset.filter; stripScroll = 0; await renderSplit(view, id); view.querySelector(`[data-filter="${filter}"]`)?.focus({ preventScroll: true }); });
    const pastBox = strip.querySelector('.mm-past');
    if (pastBox) pastBox.addEventListener('toggle', () => { pastOpen = pastBox.open; });
    if (page) return;   // eigen pagina (iPhone): gewone links, de pagina scrolt zelf
    strip.scrollTop = stripScroll;
    strip.addEventListener('scroll', () => { stripScroll = strip.scrollTop; }, { passive: true });
    view.querySelectorAll('.mm-item, .mm-big').forEach(a => a.addEventListener('click', async e => { e.preventDefault(); if (beforeLeave) await beforeLeave(); location.replace(a.getAttribute('href')); }));
  }
  /* Samen plannen: er kwam iets binnen terwijl het overzicht of een menu in beeld is (op de iPad staat het overzicht naast de week).
     shown: het menu op het scherm en hoe het eruitziet. editing: het menu dat je aan het aanpassen bent; dat tekenen we niet onder je vingers opnieuw,
     bij het bewaren komt alles bij elkaar. */
  let shown = null, editing = null, moving = null;   // moving: wordt net omgezet; wie dat doet, brengt je naar het nieuwe menu
  const keyOf = m => JSON.stringify([m.title, m.date, m.persons, m.kind, coursesOfMenu(m), entriesOf(m).map(d => [d.course, d.r])]);
  const atEdit = () => !!editing && location.hash === `#/menu/${encodeURIComponent(editing.id)}/bewerk`;
  const isOpen = id => (atEdit() && editing.id === id) || (!!shown && shown.id === id && !!document.querySelector('#view .mm-main') && /^#\/menus?(\/[^/]+)?$/.test(location.hash));
  async function remote() {
    const ed = atEdit() ? editing : null, cur = ed || (shown && isOpen(shown.id) ? shown : null);
    if (cur && cur.id === moving) return;
    if (ed && !Omgeving.env) await ed.left();
    if (cur && Omgeving.isDoc(cur.id)) {
      const now = await DB.get(cur.id); if (!isOpen(cur.id)) return;
      if (!now || now.deleted) { if (ed) { ed.stop(); ed.drop(); } shown = null; Plannen.goneToast(cur.id); if (location.hash === '#/menus') route(); else location.hash = '#/menus'; return; }
      if (!ed && keyOf(now) !== shown.key) {
        const view = document.getElementById('view'), y = scrollY, top = view.querySelector('.mm-main')?.scrollTop || 0;
        await renderSplit(view, cur.id); if (isOpen(cur.id)) { scrollTo(0, y); const el = view.querySelector('.mm-main'); if (el) el.scrollTop = top; } return;
      }
    }
    const page = /^#\/(menus|menu\/[^/]+)(\/week)?$/.test(location.hash), side = document.querySelector('#view .mm-side'); if (!page || !side) return;
    if (Weeks.holding() || document.body.classList.contains('shop-dragging')) { setTimeout(remote, 1000); return; }
    const seq = routeSeq, menus = sortMenus([...await all(), ...(await Weeks.all()).map(Weeks.asItem)]); if (isStale(seq) || !side.isConnected) return;
    const one = !!side.closest('.mm-one'), id = side.querySelector('.mm-item.on')?.dataset.mid || null, view = document.getElementById('view');
    if (!one && !menus.some(x => x.id === id)) return route();
    const box = document.createElement('div'); box.innerHTML = stripHtml(menus, id, one && bigView());
    side.replaceWith(box.firstElementChild); bindStrip(view, null, one, id, menus);
  }
  // Overzicht compact (lijst) of ruim (grote kaarten); per toestel onthouden
  const bigView = () => { try { return localStorage.getItem('ricetta-menu-view') === 'ruim'; } catch { return false; } };
  const VIEW_BIG = '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="10" rx="1.5"/><path d="M3.5 17.5h17M3.5 20.5h11"/></svg>';
  const VIEW_LIST = '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="5" height="5" rx="1"/><rect x="3.5" y="15" width="5" height="5" rx="1"/><path d="M11.5 5.5h9M11.5 8h6M11.5 16.5h9M11.5 19h6"/></svg>';
  const viewBtn = () => { const big = bigView(), l = big ? tt('Compact overzicht') : tt('Ruim overzicht');
    return `<button class="icon-btn" id="mmView" aria-label="${l}" title="${l}">${big ? VIEW_LIST : VIEW_BIG}</button>`; };
  async function renderSplit(view, id) {
    const seq = routeSeq;
    document.body.dataset.page = 'menus';
    const one = !SPLIT.matches;   // iPhone en iPad staand: het overzicht en een menu elk als eigen pagina
    const menus = sortMenus([...await all(), ...(await Weeks.all()).map(Weeks.asItem)]);
    if (isStale(seq)) return;
    document.querySelectorAll('body > .page-fab').forEach(b => b.remove());   // opnieuw getekend zonder van pagina te wisselen (filter)
    const m = (id && menus.find(x => x.id === id)) || (!id && !one && menus.find(x => inFilter(x) && !(x.week && Weeks.viewMode() === 'land'))) || null;
    // Een grote iPhone liggend toont een week schermvullend: zonder adres dan de lijst laten zien, niet meteen weer de week
    if (id && !m) { location.replace('#/menus'); return; }
    shown = m && !m.week ? { id: m.id, key: keyOf(m) } : null;
    if (m && m.week) return renderWeek(view, menus, m, one);
    if (one && m) {
      setHeader({ title: m.title || tt('Menu'), back: true, timer: false, actions: `${accBtnHtml()}` }); Shopping.updateBadge();
      // iPhone: bewerken als ronde rode knop rechtsonder (op de plek van de plusknop)
      document.body.insertAdjacentHTML('beforeend', `<button class="page-fab" data-go="#/menu/${encodeURIComponent(m.id)}/bewerk" aria-label="${tt('Menu aanpassen')}" title="${tt('Menu aanpassen')}">${ICONS.edit}</button>`);
    }
    else setHeader({ docTitle: tt("Menu's"), timer: false, actions: `${one && !m ? viewBtn() : ''}${Plannen.topHtml()}${accBtnHtml()}` });
    const side = stripHtml(menus, m && m.id, one && !m && bigView());
    let main = `<div class="mm-main"><p class="mm-intro">${tt('Stel een menu samen voor een feest of een etentje. Ricetta zet de boodschappen voor je klaar.')}</p></div>`;
    let dishes = [], entries = [], courses = [], acts_html = '';
    if (m) {
      dishes = dishesOf(m); entries = entriesOf(m);   // dishes: alleen recepten; entries: ook de afbeeldingen met een naam
      courses = coursesOfMenu(m).filter(c => entries.some(d => d.course === c));
      const timeOf = r => formatTime((+r.prepTime || 0) + (+r.cookTime || 0));
      const kick = [m.kind && m.kind !== 'anders' ? `${KINDS[m.kind]?.emoji || ''} ${KINDS[m.kind]?.label || ''}` : '', fmtDate(m.date)].filter(s => s.trim()).join(' · ');
      // iconen: op de iPhone in de regel van '‹ Menu's' (meer ruimte voor de titel), anders naast de titel
      acts_html = `
            <button class="icon-btn" id="mkShop" aria-label="${tt('Boodschappen op de lijst zetten')}" title="${tt('Boodschappen op de lijst')}"${entries.length ? '' : ' disabled'}>${ICONS.basketPlus}</button>
            <button class="icon-btn" id="mkPdf" aria-label="${tt('Menu delen')}" title="${tt('Menukaart delen als pdf of afbeelding')}"${entries.length ? '' : ' disabled'}>${ICONS.share}</button>
            <button class="icon-btn" id="mkPlan" aria-label="${tt('Kookplanning met AI')}" title="${tt('Kookplanning met je eigen AI')}"${dishes.length ? '' : ' disabled'}>${PLAN_ICON}</button>
            ${one ? '' : `<button class="icon-btn" data-go="#/menu/${encodeURIComponent(m.id)}/bewerk" aria-label="${tt('Menu aanpassen')}" title="${tt('Menu aanpassen')}">${ICONS.edit}</button>`}`;
      main = `<div class="mm-main">
        <div class="mm-head"><div class="mm-ht">${kick ? `<div class="mm-kick">${esc(kick)}</div>` : ''}<h1>${esc(m.title || tt('Menu'))}</h1>
          <p>${[`${tn(m.persons, '{n} persoon', '{n} personen')}`, `${tn(entries.length, '{n} gerecht', '{n} gerechten')}`, courses.length ? `${tn(courses.length, '{n} gang', '{n} gangen')}` : ''].filter(Boolean).join(' · ')}</p>${Plannen.tag(m)}</div>
          ${one ? '' : `<div class="mm-acts">${acts_html}</div>`}</div>
        ${courses.length ? courses.map(c => `<section class="mm-course"><h3>${esc(tt(c))}</h3><div class="mm-grid">${entries.filter(d => d.course === c).map(d => d.r.item ? `
          <div class="mm-dish mm-free"><div class="ph"><img src="${esc(d.r.photo || placeholder(d.r.id))}" alt="" loading="lazy"></div><b>${esc(d.r.title)}</b></div>` : `
          <a class="mm-dish" href="#/r/${encodeURIComponent(d.r.id)}" data-course="${esc(c)}"><div class="ph"><img src="${esc(d.r.photo || placeholder(d.r.id))}" alt="" loading="lazy">${menuBadgeHtml(d.r, m.id)}</div>
            <b>${esc(d.r.title)}</b>${timeOf(d.r) ? `<small>${timeOf(d.r)}</small>` : ''}</a>`).join('')}</div></section>`).join('')
          : `<div class="mm-empty"><p>${tt('Nog geen gerechten in dit menu.')}</p><button class="btn" data-go="#/menu/${encodeURIComponent(m.id)}/bewerk">${ICONS.edit} ${tt('Gerechten kiezen')}</button></div>`}
      </div>`;
    }
    if (one && !m) {
      view.innerHTML = `<div class="mm-one">${side}</div>`; bindStrip(view, null, true, null, menus);
      const vb = document.getElementById('mmView');
      if (vb) vb.onclick = () => { try { localStorage.setItem('ricetta-menu-view', bigView() ? 'compact' : 'ruim'); } catch { /* geen opslag */ } renderSplit(view, null); };
    }
    else if (one) view.innerHTML = `<div class="mm-solo"><div class="crumb-row crumb-top">${crumbHtml(tt("Menu's"))}${m ? `<span class="crumb-acts">${acts_html}</span>` : ''}</div>${main}</div>`;
    else { view.innerHTML = `<div class="mm">${side}${main}</div>`; bindStrip(view, null, false, id, menus); }
    if (m) {
      view.querySelectorAll('a.mm-dish').forEach(el => el.addEventListener('click', () => {
        state.fromMenu = m.id; state.fromMenuKey = ''; state.fromMenuTitle = m.title || tt('Menu'); state.fromMenuCourse = el.dataset.course || ''; state.fromMenuDishes = dishOrder(m); state.fromMenuPersons = +m.persons || 0;
      }));
      $('#mkShop').onclick = () => openShop(m, entries);
      $('#mkPdf').onclick = () => openPdf(m, entries, courses);
      $('#mkPlan').onclick = () => openPlan(m, dishes, courses.filter(c => dishes.some(d => d.course === c)));
    }
  }

  // Een week: op de iPhone een eigen pagina, op iPad liggend en laptop naast de strook
  function renderWeek(view, menus, m, one) {
    const w = m.week, mode = Weeks.viewMode(), label = tt('Week aanpassen'), btn = cls => `<button type="button" class="${cls}" data-wkedit aria-label="${label}" title="${label}">${ICONS.edit}</button>`,
      ib = (attr, l, icon) => `<button type="button" class="icon-btn" ${attr} aria-label="${l}" title="${l}">${icon}</button>`,
      save = `<button type="button" class="btn small wk-save" data-wksave>${tt('Bewaar')}</button>`,
      shopL = tt('Boodschappen op de lijst zetten'), share = ib('data-wkshare', tt('Week delen'), ICONS.share),
      acts = ib('data-wkshop', shopL, ICONS.basketPlus) + share;
    if (mode === 'land') {   // iPhone liggend: eigen smalle balk, zonder kopbalk en tabbladen
      document.body.dataset.page = 'week';
      setHeader({ title: Weeks.title(w), back: true, timer: false });
      view.innerHTML = Weeks.mainHtml(w, acts + btn('icon-btn') + save, mode);
    } else if (one) {
      setHeader({ title: Weeks.title(w), back: true, timer: false, actions: `${accBtnHtml()}` }); Shopping.updateBadge();
      const grid = mode === 'grid';   // iPad staand: alles naast de titel, onderin staat de strook met recepten. iPhone: pijltje terug, week, delen en Bewaar op één regel, boodschappen als ronde knop, potlood achter de datum
      if (!grid) document.body.insertAdjacentHTML('beforeend', `<button type="button" class="page-fab" data-wkshop aria-label="${shopL}" title="${shopL}">${ICONS.basketPlus}</button>`);
      view.innerHTML = `<div class="mm-solo">${grid ? `<div class="crumb-row crumb-top">${crumbHtml(tt("Menu's"))}</div>` : ''}${Weeks.mainHtml(w, grid ? acts + btn('icon-btn') + save : btn('icon-btn'), mode, share + save)}</div>`;
    } else {
      setHeader({ docTitle: tt("Menu's"), timer: false, actions: `${Plannen.topHtml()}${accBtnHtml()}` }); Plannen.bind(document.getElementById('topActions'));
      if (mode === 'board') view.innerHTML = Weeks.mainHtml(w, acts + btn('icon-btn') + save, mode);
      else {
        view.innerHTML = `<div class="mm">${stripHtml(menus, m.id)}${Weeks.mainHtml(w, `<a class="wk-all" href="${Weeks.hashOf(w.id, true)}">${tt('Hele week')}</a>${acts}${btn('icon-btn')}`, mode)}</div>`;
        bindStrip(view, null, false, m.id, menus);
      }
    }
    Weeks.bind(view, w);
  }

  /* ---------- Kookplanning met je eigen AI ---------- */
  // Ricetta maakt één tekst (prompt) met het menu en alle recepten, omgerekend naar het aantal personen.
  // Die plak je in je eigen AI (ChatGPT, Claude, Gemini, Copilot…); die maakt er een planning van:
  // wat je de dagen vooraf al kunt doen en een tijdschema voor de dag zelf. Ricetta stuurt zelf niets naar een AI.
  const PLAN_ICON = '<svg viewBox="0 0 24 24"><path d="M9 4h6v3H9z"/><path d="M15 5h2a1 1 0 0 1 1 1v6M9 5H7a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5"/><path d="M9 11h5M9 15h3"/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/></svg>';
  const DAYS_NL = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

  const clockMinus = (t, min) => { const [h, mm] = String(t || '19:00').split(':').map(Number); const v = ((h * 60 + mm - min) % 1440 + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };
  // Instellingen voor de planning, bewaard bij het menu
  const planOf = m => {
    const p = m.plan || {}, time = p.time || m.planTime || (m.kind === 'pasen' ? '11:00' : '19:00');
    return { time, guests: p.guests || clockMinus(time, 60), guestsSet: !!p.guests, cooks: +p.cooks || +m.planCooks || 1,
      ovens: +p.ovens || 1, burners: +p.burners || 4, notes: p.notes ?? m.planNotes ?? '' };
  };

  function planPrompt(m, dishes, courses, o) {
    if (I18N.lang === 'en') return planPromptEn(m, dishes, courses, o);
    const persons = +m.persons || 4, time = o.time || '19:00', guests = o.guests || clockMinus(time, 60), cooks = +o.cooks || 1;
    const date = m.date ? new Date(m.date + 'T12:00') : null;
    const dayBefore = n => { if (!date) return `${n} ${n === 1 ? 'dag' : 'dagen'} van tevoren`; const d = new Date(date); d.setDate(d.getDate() - n); return `${DAYS_NL[d.getDay()]} ${d.getDate()} ${d.toLocaleDateString(I18N.locale, { month: 'long' })}`; };
    const mins = v => (+v || 0) ? formatTime(+v) : '';
    const recipeBlock = (r, label) => {
      const base = Math.max(1, +r.servings || 1), f = persons / base;
      const times = [mins(r.prepTime) && `voorbereiden ${mins(r.prepTime)}`, mins(r.cookTime) && `koken/oven ${mins(r.cookTime)}`].filter(Boolean).join(', ');
      return [`### ${label}`, times ? `(Tijden volgens het recept: ${times})` : '', recipeAsText(r, persons, f)].filter(Boolean).join('\n');
    };
    const blocks = [];
    courses.forEach(c => dishes.filter(d => d.course === c).forEach(({ r }) => {
      blocks.push(recipeBlock(r, `${c}: ${r.title}`));
      relatedOf(r).parts.filter(Boolean).forEach(p => blocks.push(recipeBlock(p, `${c}: ${p.title} (onderdeel van ${r.title})`)));
    }));
    const menuList = courses.map(c => `- ${c}: ${dishes.filter(d => d.course === c).map(d => d.r.title).join(', ')}`).join('\n');
    const who = cooks === 1 ? 'Ik kook alleen.' : `We koken met ${cooks} personen (${['kok A', 'kok B', 'kok C'].slice(0, cooks).join(', ').replace(/, ([^,]*)$/, ' en $1')}).`;
    const ovens = +o.ovens === 1 ? '1 oven' : `${o.ovens} ovens`, burners = +o.burners >= 6 ? tt('6 of meer kookpitten') : `${o.burners} kookpitten`;
    return `Je bent een ervaren chef-kok en een strakke planner. Ik kook thuis het menu hieronder en wil een praktische kookplanning, zodat alles op tijd en op de juiste temperatuur op tafel staat, en de koks zoveel mogelijk bij de gasten kunnen zijn.

## Mijn situatie
- Menu: ${m.title || tt('Menu')}${date ? `\n- Datum: ${DAYS_NL[date.getDay()]} ${fmtDate(m.date, false)} ${date.getFullYear()}` : ''}
- Aantal personen: ${persons} (de hoeveelheden in de recepten zijn al omgerekend naar ${persons} personen)
- De gasten komen om: ${guests}
- We gaan aan tafel om: ${time}
- ${who}
- Keuken: ${ovens} en ${burners}
${o.notes ? `- Verder: ${o.notes}\n` : ''}
## Ga hiervan uit
- De koks zijn redelijk ervaren thuiskoks met meer dan de standaarduitrusting: een kernthermometer, keukenmachine, staafmixer, goede messen en genoeg pannen en ovenschalen. Gebruik die waar het helpt; geef bij vlees en vis de kerntemperatuur in plaats van alleen een tijd.
- Plan binnen de capaciteit van ${ovens} en ${burners}. Zie je een moment waarop er meer nodig is dan er is (bijvoorbeeld twee oventemperaturen tegelijk, of meer pannen dan pitten), los dat op in de planning en zeg hoe.
- Schat zelf aan de hand van het aantal porties hoeveel pannen, ovenschalen en bakplaten er per gerecht nodig zijn, en reken met de ovenruimte die dat kost. Zet het aantal erbij.
- Gerechten worden in de keuken op borden opgemaakt. Staat er een gerecht tussen dat net zo goed (of beter) in schalen aan tafel kan, zeg dat dan; dat scheelt tijd in de keuken.
- De koks zijn graag bij de gasten. Alles wat vooraf kan, gebeurt vóór ${guests}. Vanaf dat moment ${cooks > 1 ? tt('blijft er hooguit één kok af en toe in de keuken; de rest is bij de gasten') : tt('wil ik zo weinig mogelijk in de keuken staan')}. Alleen als het echt niet anders kan, plan je meer keukentijd; zeg dan waarom.

## Het menu
${menuList}

## Wat ik van je wil
Gebruik alleen de recepten hieronder. Verander geen hoeveelheden en verzin geen extra gerechten. Ontbreekt er iets (bijvoorbeeld een oventemperatuur of een rusttijd), neem dan een redelijke aanname en zet die er duidelijk bij.

Maak de planning in deze volgorde, in het Nederlands, kort en overzichtelijk:

1. **In één oogopslag**: maximaal 5 regels. Wat kan vooraf, wat is het drukste moment, en waar moet ik extra op letten.

2. **Dagen vooraf**: wat kan ik al eerder maken zonder dat de smaak of structuur achteruitgaat? Denk aan marineren, deeg maken, fond of saus trekken, desserts die moeten opstijven, groente snijden, vlees uit de vriezer halen. Zet het per dag (bijvoorbeeld ${dayBefore(2)}, ${dayBefore(1)}) en vermeld bij elke taak hoe ik het bewaar (koelkast, vriezer, afgedekt, apart van de saus). Plan niets vooraf wat beter vers kan.

3. **Op de dag zelf, tot de gasten komen**: een tijdschema met echte kloktijden tot ${guests}. Gebruik een tabel met de kolommen Tijd | Taak | Gerecht${cooks > 1 ? ' | Wie' : ''} | Oven/pitten. Neem ook mee: vers brood halen als dat nodig is, vlees op tijd uit de koelkast, borden en schalen klaarzetten, voorverwarmen of koud zetten, de tafel dekken, de keuken opruimen en een moment om zelf even op adem te komen.

4. **Vanaf ${guests} tot en met het dessert**: hetzelfde soort tabel, met per gang wat er in de keuken moet gebeuren (afmaken, opwarmen, opmaken, opdienen), wie dat doet en hoe lang die kok weg is van tafel. Ga uit van ongeveer 30 tot 45 minuten per gang, tenzij het menu om iets anders vraagt.

5. **Pannen, schalen en apparaten**: per gerecht wat er nodig is en hoeveel (jouw schatting bij ${persons} personen), en waar ovens of pitten elkaar in de weg zitten.

Eindig met de drie belangrijkste tips om deze avond stressvrij te laten verlopen.

## De recepten

${blocks.join('\n\n---\n\n')}
`;
  }

  // Dezelfde prompt in het Engels
  function planPromptEn(m, dishes, courses, o) {
    const persons = +m.persons || 4, time = o.time || '19:00', guests = o.guests || clockMinus(time, 60), cooks = +o.cooks || 1;
    const date = m.date ? new Date(m.date + 'T12:00') : null;
    const dayBefore = n => { if (!date) return `${n} ${n === 1 ? 'day' : 'days'} ahead`; const d = new Date(date); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
    const mins = v => (+v || 0) ? formatTime(+v) : '';
    const recipeBlock = (r, label) => {
      const base = Math.max(1, +r.servings || 1), f = persons / base;
      const times = [mins(r.prepTime) && `prep ${mins(r.prepTime)}`, mins(r.cookTime) && `cooking/oven ${mins(r.cookTime)}`].filter(Boolean).join(', ');
      return [`### ${label}`, times ? `(Times according to the recipe: ${times})` : '', recipeAsText(r, persons, f)].filter(Boolean).join('\n');
    };
    const blocks = [];
    courses.forEach(c => dishes.filter(d => d.course === c).forEach(({ r }) => {
      blocks.push(recipeBlock(r, `${tt(c)}: ${r.title}`));
      relatedOf(r).parts.filter(Boolean).forEach(p => blocks.push(recipeBlock(p, `${tt(c)}: ${p.title} (part of ${r.title})`)));
    }));
    const menuList = courses.map(c => `- ${tt(c)}: ${dishes.filter(d => d.course === c).map(d => d.r.title).join(', ')}`).join('\n');
    const who = cooks === 1 ? 'I cook alone.' : `We cook with ${cooks} people (${['cook A', 'cook B', 'cook C'].slice(0, cooks).join(', ').replace(/, ([^,]*)$/, ' and $1')}).`;
    const ovens = +o.ovens === 1 ? '1 oven' : `${o.ovens} ovens`, burners = +o.burners >= 6 ? '6 or more burners' : `${o.burners} burners`;
    return `You are an experienced chef and a tight planner. I'm cooking the menu below at home and want a practical cooking plan, so that everything is on the table on time and at the right temperature, and the cooks can spend as much time as possible with the guests.

## My situation
- Menu: ${m.title || 'Menu'}${date ? `\n- Date: ${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}` : ''}
- Number of people: ${persons} (the quantities in the recipes are already scaled to ${persons} people)
- Guests arrive at: ${guests}
- We sit down to eat at: ${time}
- ${who}
- Kitchen: ${ovens} and ${burners}
${o.notes ? `- Also: ${o.notes}\n` : ''}
## Assume this
- The cooks are fairly experienced home cooks with more than the standard equipment: a probe thermometer, food processor, hand blender, good knives and plenty of pans and oven dishes. Use them where it helps; for meat and fish give the core temperature rather than just a time.
- Plan within the capacity of ${ovens} and ${burners}. If you see a moment where more is needed than is available (for example two oven temperatures at once, or more pans than burners), solve it in the plan and say how.
- Estimate from the number of servings how many pans, oven dishes and baking trays each dish needs, and account for the oven space that takes. Include the numbers.
- Dishes are plated in the kitchen. If a dish could just as well (or better) be served in bowls at the table, say so; it saves time in the kitchen.
- The cooks like to be with the guests. Everything that can be done ahead happens before ${guests}. From that moment ${cooks > 1 ? 'at most one cook pops into the kitchen now and then; the rest is with the guests' : 'I want to spend as little time in the kitchen as possible'}. Only plan more kitchen time if there's really no other way, and say why.

## The menu
${menuList}

## What I want from you
Use only the recipes below. Don't change any quantities and don't invent extra dishes. If something is missing (for example an oven temperature or a resting time), make a reasonable assumption and state it clearly.

Make the plan in this order, in English, short and clear:

1. **At a glance**: at most 5 lines. What can be done ahead, what's the busiest moment, and what should I watch out for.

2. **Days ahead**: what can I make earlier without the taste or texture suffering? Think of marinating, making dough, making stock or sauce, desserts that need to set, cutting vegetables, taking meat out of the freezer. List it per day (for example ${dayBefore(2)}, ${dayBefore(1)}) and say for each task how to store it (fridge, freezer, covered, separate from the sauce). Don't plan anything ahead that's better fresh.

3. **On the day itself, until the guests arrive**: a schedule with real clock times until ${guests}. Use a table with the columns Time | Task | Dish${cooks > 1 ? ' | Who' : ''} | Oven/burners. Also include: getting fresh bread if needed, taking meat out of the fridge in time, setting out plates and dishes, preheating or chilling, laying the table, tidying the kitchen and a moment to catch your breath.

4. **From ${guests} through dessert**: the same kind of table, with per course what needs to happen in the kitchen (finishing, reheating, plating, serving), who does it and how long that cook is away from the table. Assume about 30 to 45 minutes per course, unless the menu calls for something else.

5. **Pans, dishes and appliances**: per dish what's needed and how many (your estimate for ${persons} people), and where ovens or burners get in each other's way.

End with the three most important tips to make this evening stress-free.

## The recipes

${blocks.join('\n\n---\n\n')}
`;
  }

  async function openPlan(m, dishes, courses) {
    const newest = await DB.get(m.id); if (newest && !newest.deleted) m = newest;   // de ander kan de planning intussen hebben aangepast
    const P = planOf(m);
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Kookplanning met AI')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
      <div id="planBody">
        <p class="acc-sheet-text">${tn(m.persons, 'Ricetta zet het menu en alle recepten (voor {n} persoon) in één prompt. Plak die in je eigen AI, zoals ChatGPT, Claude of Gemini. Je krijgt een planning terug: wat je de dagen vooraf al kunt doen, en een tijdschema voor de dag zelf.', 'Ricetta zet het menu en alle recepten (voor {n} personen) in één prompt. Plak die in je eigen AI, zoals ChatGPT, Claude of Gemini. Je krijgt een planning terug: wat je de dagen vooraf al kunt doen, en een tijdschema voor de dag zelf.')}</p>
        <div class="plan-form">
          <label><span>${tt('Gasten komen om')}</span><input type="time" id="planGuests" value="${esc(P.guests)}"></label>
          <label><span>${tt('Aan tafel om')}</span><input type="time" id="planTime" value="${esc(P.time)}"></label>
          <div class="plan-row3">
            <label><span>${tt('Koks')}</span><select id="planCooks">${[1, 2, 3].map(n => `<option value="${n}"${P.cooks === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
            <label><span>${tt('Ovens')}</span><select id="planOvens">${[1, 2, 3].map(n => `<option value="${n}"${P.ovens === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
            <label><span>${tt('Kookpitten')}</span><select id="planBurners">${[2, 3, 4, 5, 6].map(n => `<option value="${n}"${P.burners === n ? ' selected' : ''}>${n === 6 ? '6+' : n}</option>`).join('')}</select></label>
          </div>
          <label class="plan-notes"><span>${tt('Iets dat de AI moet weten?')} <small>${tt('(niet verplicht)')}</small></span>
            <textarea id="planNotes" rows="2" placeholder="${tt('Bijv. het dessert moet glutenvrij, één gast eet geen vis')}">${esc(P.notes)}</textarea></label>
        </div>
        <button class="btn" id="planCopy">${ICONS.copy || ''} ${tt('Kopieer de prompt')}</button>
        <button class="btn ghost" id="planFile">${ICONS.pdf} ${tt('Als tekstbestand bewaren of delen')}</button>
        <p class="small-note">${tt('Ricetta stuurt zelf niets naar een AI. Jij bepaalt waar je de tekst plakt.')}</p>
      </div>`, tt('Kookplanning met AI'));
    const opts = () => ({ time: s.$('#planTime').value, guests: s.$('#planGuests').value, cooks: +s.$('#planCooks').value || 1,
      ovens: +s.$('#planOvens').value || 1, burners: +s.$('#planBurners').value || 4, notes: s.$('#planNotes').value.trim() });
    // Gasten standaard een uur voor het eten, zolang je dat veld zelf niet hebt aangepast
    let guestsSet = P.guestsSet;
    s.$('#planGuests').oninput = () => { guestsSet = true; };
    s.$('#planTime').oninput = () => { if (!guestsSet && s.$('#planTime').value) s.$('#planGuests').value = clockMinus(s.$('#planTime').value, 60); };
    // Keuzes onthouden bij het menu (voor de volgende keer)
    // Alleen wat je hier veranderde: bij een menu van jullie samen kan de ander intussen iets anders hebben ingevuld
    const chosen = () => { const o = opts(); return { ...o, guests: guestsSet ? o.guests : '' }; };
    let start = chosen();
    const remember = async () => {
      const now = chosen(), was = m, mine = Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== start[k])); start = now;
      if (!Object.keys(mine).length) return;
      m = { ...m, plan: { ...m.plan, ...mine } };
      if (Omgeving.isDoc(m.id)) await Omgeving.putFrom(m, was);
      else { const fresh = await DB.get(m.id); if (fresh) await save({ ...fresh, plan: { ...fresh.plan, ...mine } }); }
    };
    const slug = (m.title || 'menu').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'menu';
    s.$('#planCopy').onclick = async () => {
      const text = planPrompt(m, dishes, courses, opts()); remember();
      try { await navigator.clipboard.writeText(text); s.$('#planCopy').textContent = tt('✓ Gekopieerd. Plak de prompt in je AI'); }
      catch { toast(tt('Kopiëren lukte niet. Bewaar de prompt als bestand.')); }
    };
    s.$('#planFile').onclick = async () => {
      const text = planPrompt(m, dishes, courses, opts()); remember();
      const name = `kookplanning-${slug}.txt`, file = new File([text], name, { type: 'text/plain' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: `Kookplanning ${m.title || ''}`.trim() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
  }

  /* ---------- Menukaart ---------- */
  const LEAF = 'M0,0 Q4,-6 8,-5 L10,-10 L14,-6 Q18,-9 22,-7 L25,-12 L28,-7 Q33,-8 36,-5 L42,0 L36,5 Q33,8 28,7 L25,12 L22,7 Q18,9 14,6 L10,10 L8,5 Q4,6 0,0Z';
  const DECOR = {
    kerst: c => `<svg class="mk-deco ${c}" viewBox="0 0 90 60" aria-hidden="true"><g transform="translate(46 30) rotate(-28)"><path d="${LEAF}" fill="#2f7a3d"/></g><g transform="translate(44 34) rotate(200)"><path d="${LEAF}" fill="#3b8f4a"/></g><g transform="translate(46 31) rotate(95) scale(.8)"><path d="${LEAF}" fill="#286c35"/></g><circle cx="42" cy="30" r="5.5" fill="#c62d1f"/><circle cx="51" cy="33" r="5" fill="#b02418"/><circle cx="45" cy="39" r="5" fill="#d23a2a"/></svg>`,
    pasen: c => `<svg class="mk-deco ${c}" viewBox="0 0 90 60" aria-hidden="true"><ellipse cx="38" cy="34" rx="13" ry="17" fill="#f2c94c" transform="rotate(-16 38 34)"/><path d="M27 30q5-4 10 0t10 0" stroke="#fff" stroke-width="2.4" fill="none" transform="rotate(-16 38 34)"/><ellipse cx="58" cy="38" rx="11" ry="14" fill="#9fd3c7" transform="rotate(14 58 38)"/><circle cx="55" cy="34" r="2" fill="#fff"/><circle cx="61" cy="40" r="2" fill="#fff"/><circle cx="56" cy="44" r="1.6" fill="#fff"/><path d="M20 50q10-8 22-2" stroke="#6aa84f" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  };
  async function renderMenu(view, id) {
    return renderSplit(view, id);
    const seq = routeSeq;
    document.body.dataset.page = 'menus';
    const m = await DB.get(id);
    if (isStale(seq)) return;
    if (!m) { location.hash = '#/menus'; return; }
    const dishes = dishesOf(m), kind = m.kind || 'anders';
    setHeader({ title: m.title, back: true, timer: false });
    Shopping.updateBadge();
    const courses = coursesOfMenu(m).filter(c => dishes.some(d => d.course === c));
    const timeOf = r => formatTime((+r.prepTime || 0) + (+r.cookTime || 0));
    view.innerHTML = `<section class="mx-wide">
      <div class="crumb-row crumb-top">${crumbHtml(tt("Menu's"))}<span class="crumb-acts">
        <button class="icon-btn" id="mkPdf" aria-label="${tt('Menu als pdf')}" title="${tt('Menu als pdf (menukaart, met of zonder recepten)')}"${dishes.length ? '' : ' disabled'}>${ICONS.share}</button>
        <button class="icon-btn" data-go="#/menu/${encodeURIComponent(m.id)}/bewerk" aria-label="${tt('Menu aanpassen')}" title="${tt('Menu aanpassen')}">${ICONS.edit}</button></span></div>
      <div class="mk-wrap"><div class="mk mk-${kind}">${DECOR[kind] ? DECOR[kind]('l') + DECOR[kind]('r') : ''}
        <div class="mk-kicker">${tt('Menu')}</div>
        <h1>${esc(m.title || tt('Menu'))}</h1>
        <p class="mk-sub">${[fmtDate(m.date), `${tn(m.persons, '{n} persoon', '{n} personen')}`].filter(Boolean).map(t => `<span class="nowrap">${esc(t)}</span>`).join(' · ')}</p>
        <div class="mk-orn" aria-hidden="true">✦ ✦ ✦</div>
        ${courses.length ? courses.map(c => `<div class="mk-course"><h4>${esc(tt(c))}</h4>${dishes.filter(d => d.course === c).map(d => `
          <a class="mk-dish" href="#/r/${encodeURIComponent(d.r.id)}"><img src="${esc(d.r.photo || placeholder(d.r.id))}" alt=""><span><b>${esc(d.r.title)}</b>${timeOf(d.r) ? `<small>${timeOf(d.r)}</small>` : ''}</span></a>`).join('')}</div>`).join('')
          : tt('<p class="mk-none">Nog geen gerechten. Tik op <b>Menu aanpassen</b> om recepten toe te voegen.</p>')}
        <div class="mk-orn" aria-hidden="true">✦ ✦ ✦</div>
      </div></div>
      <div class="mk-actions">
        <button class="btn" id="mkShop"${dishes.length ? '' : ' disabled'}>${ICONS.basket} ${tn(m.persons, 'Boodschappen voor {n} persoon', 'Boodschappen voor {n} personen')}</button>
      </div>
    </section>`;
    view.querySelectorAll('.mk-dish').forEach(el => el.addEventListener('click', () => {
      state.fromMenu = m.id; state.fromMenuKey = ''; state.fromMenuTitle = m.title || tt('Menu'); state.fromMenuCourse = el.closest('.mk-course')?.querySelector('h4')?.textContent || ''; state.fromMenuDishes = dishOrder(m); state.fromMenuPersons = +m.persons || 0;
    }));
    $('#mkShop').onclick = () => openShop(m, dishes);
    $('#mkPdf').onclick = () => openPdf(m, dishes, courses);
  }

  // Boodschappen voor het hele menu: per gerecht omgerekend naar het aantal personen; wat meestal in huis is staat uit
  // Boodschappen voor het hele menu. Elk gerecht en elk gekoppeld onderdeel (bijv. oubliehoorntjes) is een groep
  // met een eigen portiekiezer; alles begint op het aantal personen van het menu.
  function openShop(m, dishes) {   // dishes: recepten en afbeeldingen met een naam
    shopSheet({ title: tt('Boodschappen voor {t}', { t: esc(m.title) }), label: tt('Boodschappen voor het menu'),
      text: tn(m.persons, 'Omgerekend naar {n} persoon; per gerecht of onderdeel aan te passen. Tik weg wat je al in huis hebt.', 'Omgerekend naar {n} personen; per gerecht of onderdeel aan te passen. Tik weg wat je al in huis hebt.'),
      dishes: dishes.map(d => ({ ...d, g: d.r.id, persons: Math.max(1, +m.persons || 4) })), list: Plannen.isShared(m) ? Plannen.list() : null,
      meta: gr => ({ course: gr.course || '', courses: coursesOfMenu(m), menuId: m.id, menuTitle: m.title || tt('Menu'), menuEmoji: (KINDS[m.kind || 'anders'] || {}).emoji || '', menuDate: m.date || '', persons: m.persons }) });
  }
  // Venster met alle ingrediënten, voor een diner of een week. o.dishes: { g (uniek), r, course, persons, day?, was? }; bij een week:
  // day = id van de dag, was = staat al op de lijst, o.days = de dagen om aan of uit te zetten, o.done = welke gerechten erop zijn gezet
  function shopSheet(o) {
    const groups = [];
    o.dishes.forEach(({ r, course, g, persons, day, was }) => {
      const x = { course, day, was, dish: g, serv: persons };
      // Zonder recept: één boodschap met die naam. Bij een diner zonder porties, bij een week naam × porties.
      if (r.item) { groups.push({ ...x, g, src: null, item: true, count: !!o.days, title: r.title, skip: new Set() }); return; }
      const parts = relatedOf(r).parts.filter(Boolean);
      const linked = ingredientLinks(ingrNoTools(r.ingredients), parts);
      groups.push({ ...x, g, src: r, title: r.title, skip: new Set(linked.keys()) });
      parts.forEach(p => groups.push({ ...x, g: g + '>' + p.id, src: p, title: p.title, sub: tt('onderdeel van {t}', { t: r.title }), skip: new Set() }));
    });
    groups.forEach(gr => { gr.base = gr.item ? 1 : Math.max(1, +gr.src.servings || 1); });
    const rows = [];
    // Op volgorde van de week; bij een diner eerst de gerechten zonder recept
    (o.days ? groups : [...groups.filter(gr => gr.item), ...groups.filter(gr => !gr.item)]).forEach(gr => {
      if (gr.item) { rows.push({ key: gr.g + ':0', gr, line: gr.title, buy: !gr.was, home: false }); return; }
      ingrNoTools(gr.src.ingredients).forEach((l, i) => {
        if (l.startsWith('#') || gr.skip.has(i) || Shopping.isHeading(l)) return;
        const home = inPantry(l);
        rows.push({ key: gr.g + ':' + i, gr, line: l, buy: !home && !gr.was, home });
      });
    });
    const active = gr => !o.days || !!o.days.find(d => d.id === gr.day)?.on;
    const tmp = document.createElement('div');
    const textOf = x => { if (x.gr.item) return x.gr.count ? `${x.gr.serv} × ${x.line}` : x.line; tmp.innerHTML = scaleLine(x.line, x.gr.serv / x.gr.base); return tmp.textContent; };
    const s = openAccSheet(`
      <div class="sheet-head shop-sheet-head"><button class="text-btn" data-close>${tt('Annuleer')}</button><button class="btn small" id="shopAddTop"></button></div>
      <h3 class="shop-title">${o.title}</h3>
      <p class="acc-sheet-text">${o.text}</p>
      ${Shopping.pickerHtml(o.list)}${o.days ? `<div class="wk-sdays" role="group" aria-label="${tt('Voor welke dagen')}"></div>` : ''}<div class="shop-pick" id="shopPick"></div>
      <button class="btn" id="shopAdd"></button>`, o.label);
    if (o.days) { sheetDrag(s); Weeks.closeOnLeave(s); Weeks.ignoreDouble(s, o.e); }   // tweede tik van een dubbele tik: anders gaat er ongemerkt iets uit
    const draw = () => {
      if (o.days) {
        s.$('.wk-sdays').innerHTML = o.days.map(d => `<button type="button" data-sday="${esc(d.id)}" class="${d.on ? 'on' : ''}" aria-pressed="${d.on}" aria-label="${esc(d.name)}"${d.has ? '' : ' disabled'}>${esc(d.short)}</button>`).join('');
        s.el.querySelectorAll('[data-sday]').forEach(b => b.onclick = () => { const d = o.days.find(x => x.id === b.dataset.sday); d.on = !d.on; draw(); s.el.querySelector(`[data-sday="${CSS.escape(d.id)}"]`).focus({ preventScroll: true }); });
      }
      const html = groups.filter(active).map(gr => {
        const rs = rows.filter(x => x.gr === gr);
        if (!rs.length) return '';
        return `<div class="shop-group">
          <div class="shop-head mx-shop-head"><span class="mx-shop-title">${o.days && !gr.sub ? `<small class="wk-sd">${esc(gr.course)}</small>` : ''}<b>${esc(gr.title)}</b>${gr.sub ? `<small>${esc(gr.sub)}</small>` : ''}${gr.item ? `<small>${tt('Zonder recept')}</small>` : ''}${gr.was ? `<small>${tt('Al op je lijst gezet')}</small>` : ''}</span>
            ${gr.item && !gr.count ? '' : `<span class="stepper shop-stepper" aria-label="${gr.item ? tt('Aantal') : tt('Aantal porties')}"><button type="button" data-min="${esc(gr.g)}" aria-label="${gr.item ? tt('Minder') : tt('Minder porties')}">−</button><span>${ICONS.people} ${gr.serv}</span><button type="button" data-plus="${esc(gr.g)}" aria-label="${gr.item ? tt('Meer') : tt('Meer porties')}">+</button></span>`}</div>
          ${rs.map(x => `<button type="button" class="shop-row${x.buy ? ' on' : ''}" data-k="${esc(x.key)}" role="checkbox" aria-checked="${x.buy}">
            <span class="tick" aria-hidden="true">${x.buy ? '✓' : ''}</span><span class="shop-text"><span class="shop-name">${esc(textOf(x))}</span>${x.home && !x.buy ? `<small>${tt('meestal in huis')}</small>` : ''}</span></button>`).join('')}
        </div>`;
      }).join('');
      s.$('#shopPick').innerHTML = html || (o.days ? `<p class="acc-sheet-text">${tt('Kies hierboven voor welke dagen je boodschappen doet.')}</p>` : '');
      const n = rows.filter(x => x.buy && active(x.gr)).length;
      for (const id of ['#shopAdd', '#shopAddTop']) { s.$(id).textContent = n ? `${tt('Toevoegen')} (${n})` : tt('Niets toevoegen'); s.$(id).disabled = !n; }
      s.el.querySelectorAll('.shop-row').forEach(b => b.onclick = () => { const x = rows.find(y => y.key === b.dataset.k); x.buy = !x.buy; draw(); });
      s.el.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { const gr = groups.find(g => g.g === b.dataset.min); if (gr.serv > 1) { gr.serv--; draw(); } });
      s.el.querySelectorAll('[data-plus]').forEach(b => b.onclick = () => { const gr = groups.find(g => g.g === b.dataset.plus); gr.serv++; draw(); });
    };
    draw();
    s.$('#shopAddTop').onclick = () => s.$('#shopAdd').click();
    const target = Shopping.bindPicker(s.el, o.list);
    let busy = false;
    s.$('#shopAdd').onclick = async () => {
      if (busy) return; busy = true;   // dubbel tikken zet niets dubbel op de lijst
      const pick = rows.filter(x => x.buy && active(x.gr)), did = new Set();
      for (const gr of groups) {
        const ls = pick.filter(x => x.gr === gr);
        if (!ls.length) continue;
        did.add(gr.dish);
        await Shopping.addFromRecipe(ls.map(x => x.line), gr.item ? 1 : gr.serv / gr.base, gr.title, { ...(gr.item ? {} : { recipeId: gr.src.id, servings: gr.serv }), sub: gr.sub || '', ...o.meta(gr) }, target(), gr.item ? (gr.count ? gr.serv : true) : false);
      }
      await rememberPantry(rows.filter(x => !x.gr.item && !x.gr.was && active(x.gr)).map(x => ({ line: x.line, buy: x.buy })));
      if (o.done) await o.done(did);
      s.close(); Shopping.updateBadge();
      toast(tn(pick.length, '{n} item op de lijst', '{n} items op de lijst'));
    };
  }

  // Een gemaakte foto of pdf laten zien, met de knoppen om hem te delen of te bewaren (menu en weekplanning)
  function showFile(s, blob, name, text, img, title, alt = '') {
    if (!s.el.isConnected) return;
    const file = new File([blob], name, { type: img ? 'image/jpeg' : 'application/pdf' }), href = URL.createObjectURL(blob);
    s.$('#pdfBody').innerHTML = `
      <p class="acc-sheet-text">${text}</p>
      ${navigator.canShare && navigator.canShare({ files: [file] }) ? `<button class="btn" id="pdfSend">${ICONS.share} ${tt('Delen…')}</button>` : ''}
      ${img ? `<img class="mk-img" src="${href}" alt="${esc(alt || tt('Menukaart'))}">` : ''}
      <a class="btn ghost" id="pdfOpen" href="${href}" download="${esc(name)}" target="_blank" rel="noopener">${img ? `${ICONS.camera} ${tt('Afbeelding bekijken of bewaren')}` : `${ICONS.pdf} ${tt('Pdf bekijken of bewaren')}`}</a>`;
    const send = s.$('#pdfSend');
    if (send) send.onclick = async () => { try { await navigator.share({ files: [file], title }); s.close(); } catch { /* geannuleerd */ } };
  }
  // Recepten voor in een pdf ([{ r, persons }]): ingrediënten omgerekend (het recept zelf blijft zoals het is) en per recept
  // een deellink voor de QR-code (ingelogd); anders verwijst de code naar Ricetta zelf
  async function forPdf(list, s) {
    const tmp = document.createElement('div');
    const scaled = ({ r, persons }) => { const base = Math.max(1, +r.servings || 1), f = (+persons || base) / base;
      if (f === 1) return r;
      const ing = String(r.ingredients || '').split('\n').map(l => { if (/^\s*#/.test(l) || !l.trim()) return l; tmp.innerHTML = scaleLine(l.trim(), f); return tmp.textContent; }).join('\n');
      return { ...r, servings: +persons, ingredients: ing }; };
    const urls = {}, rs = [...new Set(list.map(x => x.r))];
    if (loggedIn()) await Promise.all(rs.filter(r => !Omgeving.isId(r.id)).map(async r => { try { const { token } = await Sync.call('link_create', { recipe: r }); urls[r.id] = `${APP_URL()}#/deel/${token}`; } catch { /* dan de app zelf */ } }));
    return { recipes: list.map(scaled), opts: { from: Sync.status().user?.name || '', urlOf: r => urls[r.id] || APP_URL(), placeholderOf: r => placeholder(r.id),
      onStep: (i, n) => { const w = s.$('#pdfWait'); if (w) w.innerHTML = loaderHtml(tt('Recept {i} van {n}…', { i, n })); } } };
  }

  async function openPdf(m, dishes, courses) {   // dishes: recepten en afbeeldingen met een naam
    const nRec = dishes.filter(d => !d.r.item).length;
    const s = openAccSheet(`
      <div class="sheet-head"><h3>${tt('Menu delen')}</h3><button class="text-btn" data-close>${tt('Sluit')}</button></div>
      <div id="pdfBody">
        <p class="acc-sheet-text">${tt('Wat wil je delen?')}</p>
        ${nRec ? `<button class="btn" id="pdfBook">${ICONS.pdf} ${tt('Menukaart met alle recepten')}</button>` : ''}
        <button class="btn${nRec ? ' ghost' : ''}" id="pdfCard">${ICONS.pdf} ${tt('Alleen de menukaart')}</button>
        <button class="btn ghost" id="pdfImg">${ICONS.camera} ${tt('Menukaart als afbeelding')}</button>
        ${nRec ? `<p class="small-note">${tn(m.persons, 'De recepten staan erin voor {n} persoon, zoals in het menu.', 'De recepten staan erin voor {n} personen, zoals in het menu.')}</p>` : ''}
      </div>`, tt('Menu delen'));
    const groups = () => courses.map(c => ({ course: c, dishes: dishes.filter(d => d.course === c).map(d => ({ ...d.r, _ph: placeholder(d.r.id) })) }));
    const slug = (m.title || 'menu').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'menu';
    const ready = (blob, name, text, img = false) => showFile(s, blob, name, text, img, m.title);
    const fail = err => { if (s.el.isConnected) s.$('#pdfBody').innerHTML = `<p class="sync-msg">${esc(err.message)}</p>`; };
    s.$('#pdfImg').onclick = async () => {
      s.$('#pdfBody').innerHTML = loaderHtml(tt('Menukaart maken…'));
      try { ready(await RecipePdf.menuImage({ ...m, dateText: fmtDate(m.date) }, groups()), `menukaart-${slug}.jpg`, tt('De menukaart van <strong>{t}</strong> is klaar als afbeelding. Deel hem met je gasten, bijvoorbeeld in WhatsApp.', { t: esc(m.title) }), true); } catch (err) { fail(err); }
    };
    s.$('#pdfCard').onclick = async () => {
      s.$('#pdfBody').innerHTML = loaderHtml(tt('Menukaart maken…'));
      try { ready(await RecipePdf.menu({ ...m, dateText: fmtDate(m.date) }, groups()), `menu-${slug}.pdf`, tt('De menukaart van <strong>{t}</strong> is klaar. Print hem voor op tafel of stuur hem naar je gasten.', { t: esc(m.title) })); } catch (err) { fail(err); }
    };
    if (s.$('#pdfBook')) s.$('#pdfBook').onclick = async () => {
      s.$('#pdfBody').innerHTML = `<div id="pdfWait">${loaderHtml(tt('Pdf maken…'))}</div>`;
      try {
        const list = courses.flatMap(c => dishes.filter(d => d.course === c && !d.r.item).map(d => d.r));
        const { recipes, opts } = await forPdf(list.map(r => ({ r, persons: m.persons })), s);
        const blob = await RecipePdf.book({ ...m, dateText: fmtDate(m.date) }, groups(), recipes, opts);
        ready(blob, `menu-${slug}-recepten.pdf`, tt('De pdf van <strong>{t}</strong> is klaar: de menukaart met alle {n} recepten ({k} kB).', { t: esc(m.title), n: list.length, k: Math.max(1, Math.round(blob.size / 1024)) }));
      } catch (err) { fail(err); }
    };
  }

  /* ---------- Samenstellen ---------- */
  // Eerste keer Menu aanpassen op iPad/laptop: een gerecht 'vliegt' van de lijst naar een gang, met uitleg
  const HINT = 'ricetta-hint-menu-drag';
  function dragHint(view) {
    try { if (localStorage.getItem(HINT)) return; } catch { return; }
    const src = view.querySelector('#meList .me-item'), dst = view.querySelector('#mmEdit .mm-course .mm-grid');
    if (!src || !dst || !view.isConnected) return;
    const a = src.getBoundingClientRect(), d = dst.getBoundingClientRect();
    const ghost = src.cloneNode(true);
    ghost.className = 'me-item me-ghost'; ghost.removeAttribute('draggable');
    Object.assign(ghost.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px' });
    const hand = document.createElement('div');
    hand.className = 'me-hand';
    hand.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-1.2a5 5 0 0 1-4-2l-3-4.1a1.5 1.5 0 0 1 2.3-1.9L9 14"/></svg>';
    ghost.appendChild(hand);
    const tip = document.createElement('div');
    tip.className = 'me-tip'; tip.setAttribute('role', 'status');
    tip.innerHTML = `<b>${tt('Sleep je gerechten naar een gang')}</b><span>${tt('Pak een gerecht uit de lijst links en laat het los bij de juiste gang. Versleep een gerecht om het naar een andere gang te verplaatsen.')}</span><button type="button" class="btn">${tt('Begrepen')}</button>`;
    // naast het eerste vak van de gang, zodat de animatie en de gangen eronder zichtbaar blijven
    const cell = dst.firstElementChild?.getBoundingClientRect() || d;
    Object.assign(tip.style, { left: Math.min(innerWidth - 380, cell.right + 28) + 'px', top: Math.max(cell.top, 90) + 'px' });
    document.body.append(ghost, tip);
    const dx = d.left + 20 - a.left, dy = d.top + 30 - a.top;
    const anim = ghost.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 0, offset: 0 },
      { transform: 'translate(0,0) scale(1.04)', opacity: 1, offset: .12 },
      { transform: `translate(${dx * .5}px, ${dy * .5 - 40}px) rotate(-3deg) scale(1.04)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx}px, ${dy}px) rotate(0) scale(1)`, opacity: 1, offset: .82 },
      { transform: `translate(${dx}px, ${dy}px) scale(.96)`, opacity: 0, offset: 1 },
    ], { duration: 2200, iterations: Infinity, easing: 'ease-in-out', delay: 200 });
    const zone = dst.closest('.mm-course');
    const pulse = setInterval(() => { zone?.classList.add('drop-on'); setTimeout(() => zone?.classList.remove('drop-on'), 500); }, 2200);
    setTimeout(() => { zone?.classList.add('drop-on'); setTimeout(() => zone?.classList.remove('drop-on'), 500); }, 1800);
    const done = () => {
      try { localStorage.setItem(HINT, '1'); } catch { /* geen opslag */ }
      anim.cancel(); clearInterval(pulse); ghost.remove(); tip.remove(); zone?.classList.remove('drop-on');
      removeEventListener('hashchange', done); view.removeEventListener('dragstart', done, true);
    };
    tip.querySelector('button').onclick = done;
    addEventListener('hashchange', done);
    view.addEventListener('dragstart', done, true);
  }

  async function renderEdit(view, id) {
    if (Weeks.isWeek(id)) { location.replace(`#/menu/${encodeURIComponent(id)}`); return; }   // een week pas je op de pagina zelf aan
    const seq = routeSeq;
    document.body.dataset.page = 'menus';
    const m = await DB.get(id);
    if (isStale(seq)) return;
    if (!m) { location.hash = '#/menus'; return; }
    if (m.deleted) { location.replace('#/menus'); return; }   // staat er nog voor Ongedaan maken
    const wide = SPLIT.matches;
    let menus = [];
    if (wide) {
      menus = sortMenus(await all());
      if (isStale(seq)) return;
      setHeader({ docTitle: tt('Menu aanpassen'), timer: false, actions: `${accBtnHtml()}` });
      view.innerHTML = `<div class="mm">${recipePanelHtml()}<div class="mm-main mm-edit"><div class="mm-head mm-ehead"><div class="mm-ht"><div class="mm-kick">${tt('Menu aanpassen')}</div></div>
        <div class="mm-eacts"><button class="btn ghost" id="mkCancel">${tt('Annuleer')}</button><button class="btn" id="mkDone">${ICONS.check} ${tt('Bewaar')}</button></div></div><div id="mmEdit"></div></div></div>`;
    } else
    setHeader({ title: tt('Menu aanpassen'), back: true, timer: false, actions: `<button class="text-btn cancel-btn" id="mkCancel">${tt('Annuleer')}</button><button class="text-btn" id="mkDone">${tt('Bewaar')}</button>` });
    /* Wijzigingen worden tussendoor al bewaard; Annuleer zet de oude versie terug (of haalt een nieuw menu weg).
       Van jullie samen: alleen wat jij veranderde wordt bewaard of teruggezet, wat de ander intussen deed blijft staan.
       Een nieuw menu is tot je klaar bent alleen van jezelf; pas daarna gaat het naar de ander. */
    const orig = JSON.parse(JSON.stringify(m)), isNew = state.newMenu === m.id, was = Plannen.isShared(m), draft = 'draft' in m;
    let timer = null, last = orig, shared = draft ? !!m.draft && !!Plannen.plan() : was, busy = false;
    const store = async (rec = m) => {
      clearTimeout(timer); timer = null;
      if (!was) return save(rec);
      const from = last; last = JSON.parse(JSON.stringify(rec));
      try { await Omgeving.putFrom(last, from); } catch (e) { last = from; throw e; }
    };
    const persist = () => { clearTimeout(timer); timer = setTimeout(store, 300); };
    const together = () => draft && shared && !!Plannen.plan();
    const lends = (x = m) => (x.dishes || []).some(d => Omgeving.isId(d?.item ?? d?.id));
    const finish = async () => {
      if (draft && !together()) { delete m.draft; if (lends()) await Omgeving.own(m); }   // toch voor jezelf: een recept van een ander wordt een naam met foto
      await store();
    };
    const others = q => was || (draft && shared && Plannen.plan()) ? Plannen.borrowed(q) : [];   // recepten van anderen, alleen in een menu van jullie samen
    const publish = async () => { const { updatedAt, draft: _, ...rest } = JSON.parse(JSON.stringify(m)), x = { ...rest, id: Omgeving.M + Omgeving.newId() }; await DB.put(x); await DB.remove(m.id); return x; };
    const ed = editing = { id: m.id, stop() { if (editing === ed) editing = null; if (isNew && state.newMenu === m.id) state.newMenu = null; }, drop() { clearTimeout(timer); timer = null; },
      // Je plant niet meer samen terwijl je een nieuw menu maakt: dan is het gewoon van jezelf
      async left() { if (!draft || busy || !(shared || lends())) return; shared = m.draft = false; if (lends()) await Omgeving.own(m); await store(); if (atEdit() && editing === ed) draw(); } };
    // Weg zonder Bewaar of Annuleer (terugvegen, een ander tabblad): je menu blijft, en een nieuw menu is dan ook van jullie samen
    addEventListener('hashchange', async () => {
      if (editing !== ed || atEdit()) return;
      ed.stop(); if (busy) return;   // Bewaar is al bezig
      try {
        if (draft) await finish(); else if (timer) await store();   // niets veranderd: niet bewaren, een ander toestel heeft misschien iets nieuwers
        if (!together()) return;
        const here = `#/menu/${encodeURIComponent(m.id)}`, x = await publish();
        if (location.hash === here) location.replace(`#/menu/${encodeURIComponent(x.id)}`); else remote();
      } catch (e) { toast(e.message); }
    }, { once: true });
    $('#mkDone').onclick = async () => {
      if (busy) return; busy = true;
      const done = $('#mkDone'), html = done.innerHTML; let id = m.id;
      try {
        await finish();
        if (Plannen.plan() && shared !== was) {
          if (draft) id = (await publish()).id;
          else {   // omzetten kan even duren: tot die tijd niets anders doen met dit menu
            moving = m.id; document.body.classList.add('ms-busy'); done.textContent = tt('Bezig…');
            id = (await Plannen.move(m.id, shared, shared ? Omgeving.M + Omgeving.newId() : `__menu-${uid()}`)).id;
            for (const T of [MenuTicks, MenuSteps]) T.rename(m.id, id);   // vinkjes gaan mee
          }
        }
        const here = atEdit(), to = `#/menu/${encodeURIComponent(id)}`; ed.stop(); moving = null;
        if (here) location.hash = to; else if (location.hash === `#/menu/${encodeURIComponent(m.id)}`) location.replace(to); else remote();
      } catch (e) { busy = false; moving = null; done.innerHTML = html; toast(e.message); }
      document.body.classList.remove('ms-busy');
    };
    $('#mkCancel').onclick = async () => {
      if (busy) return; ed.stop(); clearTimeout(timer);
      if (isNew) { await DB.remove(m.id); location.hash = '#/menus'; return; }
      delete orig.draft; if (draft && lends(orig)) await Omgeving.own(orig); await store(orig); location.hash = `#/menu/${encodeURIComponent(m.id)}`;
    };
    const shareHtml = () => { const env = Plannen.plan(); if (!env) return '';
      return Plannen.mayMove(m) ? `<label class="sp-sw"><span><b>${esc(Plannen.nameOf(env))}</b><small id="msWho">${whoText()}</small></span><span class="switch"><input type="checkbox" id="msShared" role="switch" aria-label="${tt('Samen plannen')}"${shared ? ' checked' : ''}></span></label>`
        : `<p class="acc-sheet-text ms-both">${tt('Dit menu is van jullie samen: {t}.', { t: esc(Plannen.nameOf(env)) })}</p>`; };
    const whoText = () => shared ? tt('Wie meedoet, kan dit menu zien en veranderen') : tt('Alleen voor jezelf');
    // Nog niets gekozen: de datum van vandaag en het aantal personen staan er grijs, als voorbeeld.
    // De datum blijft leeg tot er een gekozen is; het aantal telt wel mee (personsAuto: nog niet zelf gekozen).
    const dateHtml = () => `<span class="ms-date${m.date ? '' : ' unset'}"><input type="date" id="msDate" value="${esc(m.date || '')}"><i aria-hidden="true">${esc(new Date().toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short', year: 'numeric' }))}</i></span>`;
    // Geen label: een tik naast de knoppen zou dan op de min terechtkomen
    const personsHtml = () => `<div class="ms-box" role="group" aria-label="${tt('Personen')}"><span>${tt('Personen')}</span><span class="stepper ms-pers"><button type="button" id="msMin" aria-label="${tt('Minder personen')}">−</button><button type="button" id="msPers"${m.personsAuto ? ' class="unset"' : ''}>${esc(m.persons)}</button><button type="button" id="msPlus" aria-label="${tt('Meer personen')}">+</button></span></div>`;
    const setPersons = n => { m.persons = n; delete m.personsAuto; const b = $('#msPers'); b.textContent = n; b.classList.remove('unset'); persist(); };
    const draw = () => { drawForm(); if (wide) drawPanel(); };
    const drawForm = () => {
      const courses = coursesOfMenu(m), dishes = entriesOf(m);   // ook de afbeeldingen met een naam
      const extra = courseList().filter(c => !courses.includes(c));
      const box = wide ? view.querySelector('#mmEdit') : view;
      if (wide) {
        box.innerHTML = `<section class="ms ms-wide">
        <input id="msTitle" class="mm-etitle" value="${esc(m.title || '')}" placeholder="${tt('Naam van het menu')}" aria-label="${tt('Naam van het menu')}">
        <div class="ms-wrow">
          <div class="chips ms-kinds">${Object.entries(KINDS).map(([k, d]) => `<button type="button" class="chip${m.kind === k ? ' on' : ''}" data-kind="${k}">${d.emoji ? d.emoji + ' ' : ''}${d.label}</button>`).join('')}</div>
          <div class="ms-stat">
            <label><span>${tt('Datum')}</span>${dateHtml()}</label>
            ${personsHtml()}
          </div>
        </div>${shareHtml()}
        ${courses.map(c => `<section class="mm-course" data-drop="${esc(c)}"><h3>${esc(c)}</h3><div class="mm-grid">
          ${dishes.filter(d => d.course === c).map(d => `<div class="mm-dish mm-edish${d.r.item ? ' mm-free' : ''}" draggable="true" data-drag="${esc(d.r.id)}" data-from="${esc(c)}"${d.item ? ` data-edititem="${esc(d.r.id)}" role="button" tabindex="0" title="${tt('Afbeelding of naam wijzigen')}"` : ''}><div class="ph"><img src="${esc(d.r.photo || placeholder(d.r.id))}" alt=""><button type="button" class="mm-x" data-rm="${esc(d.r.id)}" data-course="${esc(c)}" aria-label="${esc(d.r.title)} weghalen" title="${tt('Weghalen')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div><b>${esc(d.r.title)}</b></div>`).join('')}
          ${dishes.some(d => d.course === c) ? '' : `<div class="mm-dish mm-dropzone" aria-hidden="true"><div class="ph">${POT_PLUS}<span>${tt('Sleep hier een gerecht naartoe')}</span></div></div>`}
          <button type="button" class="mm-dish mm-additem" data-additem="${esc(c)}"><span class="ph">${ICONS.camera}<span>${tt('Afbeelding met naam')}</span></span></button>
        </div></section>`).join('')}
        ${extra.length ? `<div class="ms-more"><span>${tt('Gang toevoegen:')}</span>${extra.map(c => `<button type="button" class="chip" data-gang="${esc(c)}" data-drop="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>` : ''}
        <button type="button" class="ed-del" id="msDel">${tt('Menu verwijderen')}</button>
      </section>`;
        bindDrops();
      } else
      view.innerHTML = `<section class="ms">
        <div class="ms-top">
          <input id="msTitle" value="${esc(m.title || '')}" placeholder="${tt('Naam van het menu')}" aria-label="${tt('Naam van het menu')}">
          <div class="chips ms-kinds">${Object.entries(KINDS).map(([k, d]) => `<button type="button" class="chip${m.kind === k ? ' on' : ''}" data-kind="${k}">${d.emoji ? d.emoji + ' ' : ''}${d.label}</button>`).join('')}</div>
          <div class="ms-stat">
            <label><span>${tt('Datum')}</span>${dateHtml()}</label>
            ${personsHtml()}
          </div>${shareHtml()}
        </div>
        ${courses.map(c => `<h3>${esc(tt(c))}</h3>
          ${dishes.filter(d => d.course === c).map(d => `<div class="ms-row">${d.item
            ? `<button type="button" class="ms-free" data-edititem="${esc(d.r.id)}" aria-label="${esc(d.r.title)}: ${tt('afbeelding of naam wijzigen')}"><img src="${esc(d.r.photo || placeholder(d.r.id))}" alt=""><b>${esc(d.r.title)}</b><small>${tt('Zonder recept')}</small></button>`
            : `<img src="${esc(d.r.photo || placeholder(d.r.id))}" alt=""><b>${esc(d.r.title)}</b>`}<button type="button" class="ms-x" data-rm="${esc(d.r.id)}" data-course="${esc(c)}" aria-label="${esc(d.r.title)} weghalen">×</button></div>`).join('')}
          <button type="button" class="ms-add" data-add="${esc(c)}">+ ${tt('Recept toevoegen')}</button>
          <button type="button" class="ms-add ms-additem" data-additem="${esc(c)}">+ ${tt('Afbeelding met naam')}</button>`).join('')}
        ${extra.length ? `<div class="ms-more"><span>${tt('Gang toevoegen:')}</span>${extra.map(c => `<button type="button" class="chip" data-gang="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>` : ''}
        <button type="button" class="ed-del" id="msDel">${tt('Menu verwijderen')}</button>
      </section>`;
      $('#msTitle').oninput = e => { m.title = e.target.value; persist(); const it = wide && view.querySelector(`.mm-item[data-mid="${CSS.escape(m.id)}"] b`); if (it) it.textContent = m.title || tt('Menu'); };
      if ($('#msShared')) $('#msShared').onchange = e => { shared = e.target.checked; if (draft) { m.draft = shared; persist(); } if (wide) drawPanel(); $('#msWho').textContent = whoText(); };
      $('#msDate').onchange = e => { m.date = e.target.value; e.target.parentElement.classList.toggle('unset', !m.date); persist(); };
      $('#msDate').onblur = e => e.target.parentElement.classList.toggle('unset', !m.date && !e.target.validity.badInput);   // half getypt: blijft te zien
      $('#msMin').onclick = () => { if (m.persons > 1) setPersons(m.persons - 1); };
      $('#msPers').onclick = () => { if (m.personsAuto) setPersons(m.persons); };   // tik op het grijze aantal: dat kies je
      $('#msPlus').onclick = () => setPersons((+m.persons || 0) + 1);
      view.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { m.kind = b.dataset.kind; persist(); draw(); });
      view.querySelectorAll('[data-rm]').forEach(b => b.onclick = e => { e.stopPropagation(); m.dishes = m.dishes.filter(d => !((d.item ? d.item === b.dataset.rm : d.id === b.dataset.rm) && d.course === b.dataset.course)); persist(); draw(); });
      view.querySelectorAll('[data-additem]').forEach(b => b.onclick = () => itemSheet(b.dataset.additem));
      view.querySelectorAll('[data-edititem]').forEach(b => {
        const open = () => { const it = m.dishes.find(d => d.item === b.dataset.edititem); if (it) itemSheet(it.course, it); };
        b.onclick = open;
        if (b.tagName !== 'BUTTON') b.onkeydown = e => { if (e.target !== b) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
      });
      view.querySelectorAll('[data-gang]').forEach(b => b.onclick = () => { m.courses = [...coursesOfMenu(m), b.dataset.gang]; persist(); draw(); });
      view.querySelectorAll('[data-add]').forEach(b => b.onclick = () => pick(b.dataset.add));
      $('#msDel').onclick = async () => {
        if (busy || !confirm(was ? tt('Het menu "{t}" verwijderen? Het verdwijnt bij iedereen die meedoet.', { t: m.title }) : tt('Het menu "{t}" verwijderen? De recepten zelf blijven bewaard.', { t: m.title }))) return;
        ed.stop(); clearTimeout(timer); if (was) await store(); await DB.remove(m.id); MenuTicks.forget(m.id); MenuSteps.forget(m.id); location.hash = '#/menus';
        toast(tt('Menu verwijderd'), was ? { label: tt('Ongedaan maken'), fn: () => Plannen.bringBack(m.id) } : undefined);
      };
    };
    // iPad liggend en laptop: links al je gerechten, die je naar de juiste gang sleept
    function recipePanelHtml() {
      return `<aside class="mm-side me-side" aria-label="${tt('Je gerechten')}">
        <h2 class="page-title">${tt('Gerechten')}</h2>
        <p class="bk-intro">${tt('Sleep een gerecht naar de juiste gang.')}</p>
        <div class="search me-search">${ICONS.search}<input type="search" id="meQ" placeholder="${tt('Zoek een recept')}" autocomplete="off"></div>
        <ul class="me-list" id="meList"></ul>
      </aside>`;
    }
    let dragId = null, dragFrom = null;
    function drawPanel() {
      const list = view.querySelector('#meList'); if (!list) return;
      const q = searchKey((view.querySelector('#meQ')?.value || '').trim());
      const rs = state.recipes.filter(x => !q || searchKey(x.title).includes(q)).sort((a, b) => a.title.localeCompare(b.title, 'nl'));
      const more = others(q), row = x => {
        const inMenu = m.dishes.some(d => !d.item && d.id === x.id);
        return `<li class="me-item${inMenu ? ' in' : ''}" draggable="true" data-drag="${esc(x.id)}" title="${tt('Sleep naar een gang')}">
          <img src="${esc(x.photo || placeholder(x.id))}" alt="" loading="lazy" draggable="false"><span><b>${esc(x.title)}</b>${(x.courses || []).length ? `<small>${esc(x.courses.join(', '))}</small>` : ''}</span>
          ${inMenu ? tt('<i class="me-in" aria-label="Staat in het menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>') : ''}</li>`;
      };
      list.innerHTML = rs.map(row).join('') + (more.length ? `<li class="wk-lh">${tt('Van anderen')}</li>${more.map(row).join('')}` : '') || tt('<li class="pick-none">Geen recepten gevonden.</li>');
    }
    // Slepen: uit de lijst links (toevoegen) of een gerecht in het menu (naar een andere gang verplaatsen)
    const dnd = wide ? view.querySelector('.mm') : null;
    dnd?.addEventListener('dragstart', e => {
      const el = e.target.closest?.('[data-drag]'); if (!el) return;
      dragId = el.dataset.drag; dragFrom = el.dataset.from || null;
      e.dataTransfer.effectAllowed = dragFrom ? 'move' : 'copy';
      try { e.dataTransfer.setData('text/plain', dragId); } catch { /* oudere browsers */ }
      el.classList.add('dragging'); view.classList.add('me-dragging');
    });
    dnd?.addEventListener('dragend', e => {
      e.target.closest?.('[data-drag]')?.classList.remove('dragging');
      view.classList.remove('me-dragging'); view.querySelectorAll('.drop-on').forEach(x => x.classList.remove('drop-on'));
      dragId = dragFrom = null;
    });
    function bindDrops() {
      view.querySelectorAll('#mmEdit [data-drop]').forEach(t => {
        t.addEventListener('dragover', e => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = dragFrom ? 'move' : 'copy'; t.classList.add('drop-on'); });
        t.addEventListener('dragleave', e => { if (!t.contains(e.relatedTarget)) t.classList.remove('drop-on'); });
        t.addEventListener('drop', e => {
          e.preventDefault(); t.classList.remove('drop-on'); view.classList.remove('me-dragging');
          const course = t.dataset.drop, id = dragId, from = dragFrom;
          if (!id) return;
          if (!coursesOfMenu(m).includes(course)) m.courses = [...coursesOfMenu(m), course];
          const it = from && m.dishes.find(d => d.item === id && d.course === from);
          if (it) { it.course = course; dragId = dragFrom = null; persist(); draw(); drawPanel(); return; }   // afbeelding met naam naar een andere gang
          if (from) m.dishes = m.dishes.filter(d => !(!d.item && d.id === id && d.course === from));
          if (!m.dishes.some(d => !d.item && d.id === id && d.course === course)) m.dishes.push({ id, course });
          const r = recipeById(id);
          if (!from && r) toast(tt('{t} bij {c} gezet', { t: r.title, c: tt(course).toLowerCase() }));
          dragId = dragFrom = null;
          persist(); draw(); drawPanel();
        });
      });
    }
    // Recepten kiezen voor een gang: recepten van die gang bovenaan, aantikken = toevoegen of weghalen
    const pick = course => {
      const s = openAccSheet(`
        <div class="sheet-head"><h3>${esc(course)}</h3><button class="text-btn" data-close>${tt('Klaar')}</button></div>
        <div class="search mp-search">${ICONS.search}<input type="search" id="mpSearch" placeholder="${tt('Zoek een recept')}" autocomplete="off"><button type="button" class="search-clear" id="mpClear" aria-label="${tt('Zoekveld leegmaken')}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
        <ul class="pick mp-pick" id="mpList"></ul>`, tt('Recept kiezen: {c}', { c: tt(course) }));
      s.el.querySelector('.sheet').classList.add('tall');   // vaste hoogte: blijft boven het toetsenbord, ook met weinig resultaten
      const drawPick = () => {
        const q = searchKey(s.$('#mpSearch').value.trim());
        const list = state.recipes.filter(x => !q || searchKey(x.title).includes(q))
          .sort((a, b) => ((b.courses || []).includes(course) - (a.courses || []).includes(course)) || a.title.localeCompare(b.title, 'nl'));
        const more = others(q), row = x => {
          const on = m.dishes.some(d => !d.item && d.id === x.id && d.course === course);
          return `<li><button type="button" class="mp-row${on ? ' on' : ''}" data-mp="${esc(x.id)}" aria-pressed="${on}"><img src="${esc(x.photo || placeholder(x.id))}" alt="" loading="lazy"><b>${esc(x.title)}</b><span class="tick" aria-hidden="true">${on ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>'}</span></button></li>`;
        };
        s.$('#mpList').innerHTML = list.map(row).join('') + (more.length ? `<li class="wk-lh">${tt('Van anderen')}</li>${more.map(row).join('')}` : '') || tt('<li class="pick-none">Geen recepten gevonden.</li>');
        s.el.querySelectorAll('[data-mp]').forEach(b => b.onclick = () => {
          const id = b.dataset.mp, i = m.dishes.findIndex(d => !d.item && d.id === id && d.course === course);
          if (i >= 0) m.dishes.splice(i, 1); else m.dishes.push({ id, course });
          persist(); drawPick(); draw();
        });
      };
      s.$('#mpSearch').oninput = () => { s.$('#mpClear').hidden = !s.$('#mpSearch').value; drawPick(); };
      s.$('#mpClear').onclick = () => { s.$('#mpSearch').value = ''; s.$('#mpClear').hidden = true; drawPick(); s.$('#mpSearch').focus({ preventScroll: true }); };
      drawPick();
      // Alleen op de computer meteen in het zoekveld; op de telefoon niet, anders schuift het toetsenbord
      // (met de iOS-balk ˄ ˅ ✓) over de lijst. Eerst bladeren en aantikken, zoeken pas als je op het veld tikt.
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) s.$('#mpSearch').focus({ preventScroll: true });
    };
    // Afbeelding met een naam (zonder recept) toevoegen aan een gang, of wijzigen
    const itemSheet = (course, it = null) => {
      let photo = it ? okPhoto(it.photo) : '';
      const s = openAccSheet(`
        <div class="sheet-head"><h3>${it ? tt('Afbeelding met naam') : esc(tt(course))}</h3><button class="text-btn" data-close>${tt('Annuleer')}</button></div>
        <p class="acc-sheet-text">${tt('Voor iets zonder recept, zoals een kaasplank of gekocht ijs. Het staat in het menu en op de menukaart.')}</p>
        <label class="mi-photo" id="miPick"><input type="file" accept="image/*" id="miFile" hidden><span class="mi-img" id="miPrev"></span></label>
        <button type="button" class="text-btn mi-rmphoto" id="miNoPhoto">${tt('Foto weghalen')}</button>
        <input type="text" id="miName" class="mi-name" maxlength="80" value="${esc(it ? it.title : '')}" placeholder="${tt('Naam, bijvoorbeeld Kaasplank')}" aria-label="${tt('Naam')}" enterkeyhint="done" autocomplete="off">
        <button type="button" class="btn" id="miSave">${it ? tt('Bewaar') : tt('Toevoegen aan {c}', { c: esc(tt(course)) })}</button>`, tt('Afbeelding met naam'));
      const drawPhoto = () => {
        s.$('#miPrev').innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : `<span class="photo-empty">${ICONS.camera}<span>${tt('Foto toevoegen')}</span></span>`;
        s.$('#miNoPhoto').hidden = !photo;
      };
      const check = () => { s.$('#miSave').disabled = !s.$('#miName').value.trim(); };
      drawPhoto(); check();
      s.$('#miFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photo = await resizeImage(f, 600); drawPhoto(); } catch (err) { toast(err.message); } };
      s.$('#miNoPhoto').onclick = () => { photo = ''; s.$('#miFile').value = ''; drawPhoto(); };
      s.$('#miName').oninput = check;
      s.$('#miName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); s.$('#miSave').click(); } };
      s.$('#miSave').onclick = () => {
        const title = s.$('#miName').value.trim().slice(0, 80);
        if (!title) return;
        if (it) Object.assign(it, { title, photo, ...(Omgeving.isId(it.item) ? { item: `item-${uid()}` } : {}) });   // samen plannen: een andere naam of foto is daar een ander gerecht
        else {
          m.dishes = [...(m.dishes || []), { item: `item-${uid()}`, course, title, photo }];
          if (!coursesOfMenu(m).includes(course)) m.courses = [...coursesOfMenu(m), course];
        }
        persist(); s.close(); draw();
        if (!it) toast(tt('{t} bij {c} gezet', { t: title, c: tt(course).toLowerCase() }));
      };
    };
    draw();
    if (wide) { view.querySelector('#meQ').oninput = drawPanel; setTimeout(() => dragHint(view), 500); }
  }

  return { create, openNew, renderList, renderMenu, renderEdit, openAddSheet, MENU_ICON, MENU_PLUS, KINDS, easter, shopSheet, showFile, forPdf, remote, isOpen };
})();
