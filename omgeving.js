'use strict';

/* Samen plannen: een omgeving waarin weken en diners van iedereen zijn die meedoet.

   Een gedeelde week of een gedeeld diner staat op dit toestel in dezelfde vorm als een gewone (weeks.js en menus.js), met er een stukje bij:
   om = { rev, base }: het nummer en de inhoud die de server het laatst gaf. Verschilt wat er nu staat van base, dan moet er nog iets verstuurd.
   De server neemt een nieuwe versie alleen aan als wij van de nieuwste uitgingen. Anders geeft hij die terug, voegen we samen (merge) en proberen het opnieuw.

   Op het toestel:
     __om-env      de omgeving: naam, mensen, volgnummer, en van elk recept het nummer (r)
     __om-w-<id>   een week, __om-m-<id> een diner
     __om-r-<r>    een recept (of gerecht zonder recept) van iemand anders, zodat het ook zonder internet te openen is
   Niets hiervan gaat mee met de gewone back-up (sync.js). */
const Omgeving = (() => {
  const PRE = '__om-', ENV = PRE + 'env', W = PRE + 'w-', M = PRE + 'm-', R = PRE + 'r-', X = PRE + 'x-';
  const EVERY = 12000;   // zo vaak kijken zolang Menu's in beeld is
  const isId = id => String(id).startsWith(PRE), isDoc = id => /^__om-[wmx]-/.test(String(id));
  const prefix = soort => soort === 'week' ? W : soort === 'diner' ? M : X;
  const copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  // Zelfde inhoud, ook als de velden in een andere volgorde staan
  const canon = v => Array.isArray(v) ? `[${v.map(canon).join()}]` : v && typeof v === 'object' ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join()}}` : JSON.stringify(v ?? null);
  const same = (a, b) => canon(a) === canon(b);

  /* ---------- Samenvoegen ----------
     old: waar ik van uitging, me: wat ik ervan maakte, other: wat er nu op de server staat. Een week en een diner zijn allebei
     'gerechten op plekken': dag 1 t/m 7 en Later, of de gangen. */
  const pick = (o, m, t) => same(o, m) ? t : m;   // mijn waarde als ik die veranderde, anders die van de ander
  function fields(old, me, other, skip) {
    const out = {};
    for (const k of new Set([...Object.keys(other), ...Object.keys(me)])) if (!skip.includes(k)) { const v = pick(old[k], me[k], other[k]); if (v !== undefined) out[k] = copy(v); }
    return out;
  }
  // o, m, t: Map van plek → lijst met gerechten
  function places(o, m, t) {
    const at = map => { const s = new Map(); map.forEach((l, p) => l.forEach(x => s.set(x.r, (s.get(x.r) || new Set()).add(p)))); return s; };
    const O = at(o), T = at(t), none = new Set(), out = new Map();
    // Zette de ander dit gerecht ook ergens anders neer? Dan geldt diens plek: die was het eerst op de server.
    const moved = r => { const a = O.get(r) || none, b = T.get(r) || none; return [...a].some(p => !b.has(p)) && [...b].some(p => !a.has(p)); };
    const mineMoved = r => { const a = O.get(r) || none, b = at(m).get(r) || none; return [...a].some(p => !b.has(p)); };
    for (const p of new Set([...t.keys(), ...m.keys()])) {
      const op = o.get(p) || [], mp = m.get(p) || [], tp = t.get(p) || [];
      if (same(op, tp) && !mp.some(x => !op.some(y => y.r === x.r) && moved(x.r) && mineMoved(x.r))) { out.set(p, copy(mp)); continue; }   // de ander deed hier niets: ook mijn volgorde
      const find = (l, r) => l.find(x => x.r === r), list = [];
      for (const x of tp) {
        const a = find(op, x.r), b = find(mp, x.r);
        if (a && !b) continue;   // weggehaald door mij
        list.push(a && b ? fields(a, b, x, []) : copy(x));
      }
      for (const x of mp) if (!find(op, x.r) && !find(list, x.r) && !(moved(x.r) && mineMoved(x.r))) list.push(copy(x));
      out.set(p, list);
    }
    return out;
  }
  function mergeWeek(old, me, other) {
    const map = w => new Map([...w.days.map((d, i) => [i, d.dishes]), ['later', w.later || []]]), P = places(map(old), map(me), map(other));
    const ids = w => w.days.map(d => d.id), order = same(ids(old), ids(other)) ? ids(me) : ids(other);
    return { ...fields(old, me, other, ['days', 'later']), later: P.get('later'),
      days: other.days.map((d, i) => ({ ...fields(old.days[i], me.days[i], d, ['id', 'dishes']), id: order[i], dishes: P.get(i) })) };
  }
  function mergeDiner(old, me, other) {
    const map = d => { const m = new Map(); (d.dishes || []).forEach(({ course, ...x }) => m.set(course, [...(m.get(course) || []), x])); return m; };
    const P = places(map(old), map(me), map(other)), o = old.courses || [], m = me.courses || [], t = other.courses || [];
    const courses = same(o, t) ? [...m] : [...t.filter(c => !o.includes(c) || m.includes(c)), ...m.filter(c => !o.includes(c) && !t.includes(c))];
    const dishes = []; P.forEach((l, c) => { if (l.length && !courses.includes(c)) courses.push(c); });   // een gang met gerechten verdwijnt nooit
    [...new Set([...courses, ...P.keys()])].forEach(c => (P.get(c) || []).forEach(x => dishes.push({ ...x, course: c })));
    return { ...fields(old, me, other, ['courses', 'dishes', 'plan']), courses, dishes, plan: fields(old.plan || {}, me.plan || {}, other.plan || {}, []) };
  }
  const merge = (soort, old, me, other) => (soort === 'week' ? mergeWeek : mergeDiner)(old, me, other);
  const EMPTY = { week: w => ({ ...copy(w), days: w.days.map(d => ({ ...copy(d), dishes: [] })), later: [] }), diner: d => ({ ...copy(d), courses: [], dishes: [], plan: {} }) };

  /* ---------- Van en naar de vorm van de server ----------
     Een recept heeft daar een nummer (r), gemaakt uit de omgeving, de eigenaar en het nummer op diens toestel. Dezelfde som staat in api.php (omg_recipe). */
  const hashes = new Map();
  async function sha(text) {
    if (!hashes.has(text)) hashes.set(text, [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''));
    return hashes.get(text);
  }
  const me = () => (typeof Sync !== 'undefined' && Sync.status().user || {}).id;
  const itemSrc = async x => 'i-' + await sha(`${x.title}|${x.photo || ''}`);   // afbeelding met een naam in een diner: verandert er iets, dan is het een ander gerecht
  const srcOf = async x => x.item !== undefined ? itemSrc(x) : String(x.id ?? x.dish);
  async function rOf(x) {
    const ref = String(x.item ?? x.id ?? x.dish);
    return ref.startsWith(R) ? ref.slice(R.length) : sha(`${env.id}|${me()}|${await srcOf(x)}`);
  }
  const soortOf = id => String(id).startsWith(W) ? 'week' : String(id).startsWith(M) ? 'diner' : '';
  const EIGEN = ['id', 'type', 'om', 'draft', 'deleted', 'updatedAt', 'createdAt', 'fromUser'];   // alleen op dit toestel
  const rest = (o, skip) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !skip.includes(k) && ['string', 'number', 'boolean'].includes(typeof v)));
  async function toServer(rec) {
    const dish = async (x, more = []) => ({ r: await rOf(x), ...rest(x, ['id', 'dish', 'item', 'title', 'photo', 'r', ...more]) });
    const list = l => Promise.all((l || []).map(x => dish(x)));
    const uniq = (l, key) => l.filter((x, i) => l.findIndex(y => key(y) === key(x)) === i);
    if (soortOf(rec.id) === 'week') return { ...rest(rec, EIGEN), later: uniq(await list(rec.later), x => x.r), days: await Promise.all(rec.days.map(async d => ({ ...rest(d, []), dishes: uniq(await list(d.dishes), x => x.r) }))) };
    const { personsAuto, ...top } = rest(rec, [...EIGEN, 'planTime', 'planCooks', 'planNotes']);
    return { ...top, auto: !!personsAuto, courses: copy(rec.courses || []), plan: copy(rec.plan || {}), dishes: uniq(await Promise.all((rec.dishes || []).map(x => dish(x))), x => x.r + '|' + x.course) };
  }
  // rows: alles op het toestel (Map op id). Mijn eigen recept blijft mijn eigen recept, zolang ik het nog heb.
  async function toLocal(id, soort, data, om, rows, hint = new Map()) {
    const dish = x => {
      const { r, ...more } = x, meta = env.recipes[r] || {}, src = meta.src || hint.get(r), los = meta.soort === 'los' || (!meta.soort && !!src && src.startsWith('__dish-'));
      const mine = src && rows.has(src);
      if (soort === 'diner' && los) { const b = rows.get(R + r) || {}; return { item: R + r, title: meta.title || b.title || '', photo: b.photo || '', ...more }; }
      if (los) return { dish: mine ? src : R + r, title: meta.title || '', ...more };
      return { id: mine ? src : R + r, ...more };
    };
    const base = rows.get(id) || {}, top = { id, om, createdAt: base.createdAt || om.at || Date.now(), updatedAt: om.at || Date.now(), ...(base.draft ? { draft: true } : {}) };
    if (soort === 'week') return { ...rest(data, []), ...top, type: 'week', days: data.days.map(d => ({ ...d, dishes: d.dishes.map(dish) })), later: (data.later || []).map(dish) };
    const { auto, ...more } = rest(data, []);
    return { ...more, ...top, type: 'menu', personsAuto: !!auto, courses: copy(data.courses || []), plan: copy(data.plan || {}), dishes: (data.dishes || []).map(dish) };
  }
  // Welk recept van mij hoort bij welk nummer, ook als de server het nog niet kent
  async function hints(rec) {
    const m = new Map();
    for (const x of dishesIn(rec)) if (x.item === undefined && !String(x.id ?? x.dish).startsWith(R)) m.set(await rOf(x), String(x.id ?? x.dish));
    return m;
  }
  const dishesIn = rec => (rec.deleted ? [] : rec.days ? [...rec.days.flatMap(d => d?.dishes || []), ...(rec.later || [])] : rec.dishes || []).filter(Boolean);

  /* ---------- Stand op dit toestel ---------- */

  let env = null, invited = [], can = false, off = false, old = false, error = '', tried = 0, epoch = 0, busy = null, again = false, checked = 0, timer = null;
  const listeners = new Set();
  const changed = async () => { try { await Omgeving.onChange?.(); } catch (e) { console.warn(e); } };   // gaat het tekenen mis, dan gaat het halen en brengen gewoon door
  const online = () => typeof Sync !== 'undefined' && Sync.status().state === 'on';
  const tell = () => listeners.forEach(fn => { try { fn(); } catch { /* */ } });
  const chains = new Map();
  function lock(id, fn) {   // één ding tegelijk per document, ook met Ricetta in twee tabbladen
    if (navigator.locks) return navigator.locks.request('ricetta-' + id, fn);
    const p = (chains.get(id) || Promise.resolve()).then(fn, fn); chains.set(id, p.catch(() => {})); return p;
  }
  const load = async () => { env = await loadEnv(); };
  const everything = async () => new Map((await rawAll()).map(r => [r.id, r]));
  const dirty = async rec => !rec.draft && !rec.deleted && !!soortOf(rec.id) && ((!rec.om.rev && !rec.om.hold) || !same(await toServer(rec), rec.om.base));
  const docs = rows => [...rows.values()].filter(r => isDoc(r.id));

  /* Bewaren en verwijderen gaan gewoon via DB.put en DB.remove. Kwam er intussen iets nieuws van de server binnen terwijl een scherm nog
     met de vorige versie werkte, dan voegen we hier samen in plaats van dat werk van de ander te overschrijven. */
  const rawGet = DB.get, rawAll = DB.all, rawPut = DB.rawPut || DB.put, rawRemove = DB.rawRemove || DB.remove, put = DB.put, remove = DB.remove, clear = DB.clear;
  /* Wat stond er toen het scherm dit las? Dat gaat mee als symbool: een kopie met { ...w } neemt het mee, de opslag slaat het over.
     Zo weten we ook bij 'terug naar zoals het was' wat jij veranderde, al is er intussen verstuurd of iets binnengekomen. */
  const SEEN = Symbol('gezien');
  const see = r => { if (r && isDoc(r.id) && !r.deleted) r[SEEN] = JSON.stringify(r); return r; };
  DB.get = async id => see(await rawGet(id));
  DB.all = async () => (await rawAll()).map(see);
  DB.put = r => !isDoc(r && r.id) ? put(r) : lock(r.id, async () => {
    if (!env) await load();
    r.updatedAt = Date.now();
    const cur = await rawGet(r.id), soort = soortOf(r.id);
    if (cur && cur.deleted) return;   // intussen verwijderd: niet stilletjes terugzetten
    if (!cur) r.om = { rev: 0, base: null, made: me() };
    else if (env && soort) {
      const theirs = await toServer(cur), mine = await toServer(r);
      const from = r[SEEN] ? await toServer(JSON.parse(r[SEEN])) : r.om?.base || (r.om ? EMPTY[soort](theirs) : theirs);
      if (same(from, theirs)) r.om = cur.om;
      else Object.assign(r, await toLocal(r.id, soort, merge(soort, from, mine, theirs), cur.om, await everything(), new Map([...await hints(cur), ...await hints(r)])), { updatedAt: r.updatedAt });
    }
    await rawPut(r); see(r); soon();
  });
  // Bewaren vanuit een scherm dat blijft openstaan (menu aanpassen). from: wat dat scherm als laatste las of bewaarde. Zo gaat alleen mee wat jij veranderde.
  async function putFrom(rec, from) {
    if (!await rawGet(rec.id)) return;   // intussen gestopt met samen plannen
    const r = copy(rec); r[SEEN] = JSON.stringify(from); await DB.put(r);
  }
  DB.remove = id => isDoc(id) ? drop(id) : remove(id);
  /* Verwijderen voor iedereen. privé: het is voortaan alleen van mij; dan blijft er bij de ander niets van over.
     De inhoud blijft hier staan voor Ongedaan maken, ook met wat nog niet verstuurd was. En de server hoort het altijd, ook als we denken
     dat hij het nog niet had: misschien is het juist onderweg. */
  const drop = (id, { priv = false } = {}) => lock(id, async () => {
    const cur = await rawGet(id);
    if (!cur) return;
    await rawPut({ ...cur, deleted: true, om: { ...cur.om, wait: priv ? 'prive' : 'weg', gone: Date.now() } });
    soon();
  });
  const alive = ({ deleted, ...r }) => ({ ...r, om: { ...r.om, wait: undefined, gone: undefined } });
  // Ongedaan maken of terughalen
  async function restore(id) {
    const now = await lock(id, async () => { const cur = await rawGet(id); if (cur?.deleted && cur.om.wait === 'weg') { await rawPut(alive(cur)); return true; } return cur?.deleted ? cur : true; });
    if (now === true) { soon(0); return; }
    try { await call('omg_restore', { doc: docId(id) }); } catch (e) {
      if (e.status !== 410) throw e;
      if (now.om.rev) { await lock(id, async () => { const cur = await rawGet(id); if (cur?.deleted) await rawPut({ ...cur, om: { ...cur.om, priv: true } }); }); throw e; }   // niet meer terug te halen: ook uit Onlangs verwijderd. Nummer 0: de server heeft het nooit gehad
    }
    await lock(id, async () => { const cur = await rawGet(id); if (cur?.deleted && (cur.days || cur.dishes)) await rawPut(alive(cur)); });
    await sync();
  }
  // Onlangs verwijderd en nog terug te halen, het laatste eerst. Wat iemand voortaan voor zichzelf houdt (priv) hoort daar niet bij.
  async function trash() {
    const l = env ? docs(await everything()).filter(r => r.deleted && soortOf(r.id) && r.om.wait !== 'prive' && !r.om.priv && (r.days || r.dishes || r.om.base)) : [];
    return l.map(r => { const b = r.days || r.dishes ? r : r.om.base; return { id: r.id, week: soortOf(r.id) === 'week', start: String(b.start || ''), len: b.len, title: String(b.title || ''), by: r.om.wait ? me() : r.om.by, at: r.om.wait ? r.om.gone || r.updatedAt : r.om.at }; })
      .filter(x => x.at > Date.now() - 30 * 864e5).sort((a, b) => b.at - a.at);
  }
  const docId = id => String(id).slice(W.length);

  /* ---------- Halen en brengen ---------- */

  const STOP = new Error('gestopt');
  async function call(action, body = {}) { const mine = epoch, d = await Sync.call(action, body); if (mine !== epoch) throw STOP; return d; }

  async function sync() {
    if (busy) { again = true; await busy; if (!busy) return; return busy; }
    busy = (async () => {
      try { do { again = false; await (navigator.locks ? navigator.locks.request('ricetta-omgeving', run) : run()); } while (again); error = ''; }
      catch (e) { if (e !== STOP) error = e.message; }
      finally { busy = null; tell(); }
    })();
    return busy;
  }
  // Precies gelijk met de server? Voor stappen die je niet mag doen met een oude versie (offline, noodrem)
  async function fresh() { await sync(); return online() && !old && !off && !error && !!env; }
  function soon(ms = 800) { clearTimeout(timer); timer = setTimeout(sync, ms); }

  async function run() {
    if (!online() || old) return;
    tried = Date.now(); await load();
    let other = false, more = true, reset = false; const got = new Set();   // reset: alles opnieuw vergelijken, bijvoorbeeld omdat er op de server een back-up is teruggezet
    while (more) {
      let res;
      try { res = await call('omg_sync', env ? { id: env.id, rev: env.rev, ...(env.again ? { all: true } : {}) } : {}); } catch (e) { if (/Onbekende actie/.test(e.message)) { old = true; return; } throw e; }
      can = !!res.can; off = !!res.off;
      if (off) return;
      if (!same(invited, res.invited)) { invited = res.invited || []; other = true; }
      if (env && (!res.env || res.env.id !== env.id)) {   // ik doe niet meer mee
        const rem = (res.removed || []).find(x => x.id === env.id);
        // Weet de server er helemaal niets van, dan wordt er misschien net een back-up teruggezet: pas na een dag geloven we het
        if (!rem && !res.env && !invited.some(x => x.id === env.id) && !(env.lost < Date.now() - 864e5)) { env.lost = env.lost || Date.now(); await saveEnvAs(); return; }
        await gone(rem); other = true;
      }
      if (!res.env) break;
      const e = res.env, before = env ? canon([env.name, env.members, env.owner, env.list]) : '';
      env = { ...(env || { type: 'omgeving', rev: 0, recipes: {} }), lost: undefined, id: e.id, name: e.name, owner: e.owner, members: e.members, list: e.list };
      if (before !== canon([env.name, env.members, env.owner, env.list])) other = true;
      if (e.full) { env.recipes = {}; if (env.rev || env.again) { reset = true; env.again = false; got.clear(); } }
      for (const { r, ...m } of res.recipes) env.recipes[r] = m;
      await saveEnvAs();
      for (const d of res.docs) { got.add(prefix(d.soort) + d.id); if (await take(d, reset)) other = true; }
      if (await fetchRecipes(res.recipes)) other = true;
      env.rev = e.rev; await saveEnvAs();   // pas verder tellen als alles er staat
      more = !!e.more;
      if (!more && !reset && e.check && e.check !== await checksum() && Date.now() - checked > 600000) { checked = Date.now(); env.rev = 0; env.again = true; more = true; }
    }
    // Wat de server daardoor niet meer kent en hier nog staat, gaat er opnieuw naartoe, door wie het maakte: die heeft ook de recepten (hold: daarop wachten)
    if (env && reset) for (const { id } of docs(await everything())) if (!got.has(id)) await lock(id, async () => { const r = await rawGet(id); if (r && !r.deleted && r.om.rev) await rawPut({ ...r, om: { ...r.om, rev: 0, hold: r.om.made !== me() } }); });
    if (other) await changed();
    if (env) { await push(); await tidy(); }
  }
  // env.id is het nummer van de omgeving; in de opslag heet het record altijd __om-env
  const saveEnvAs = () => rawPut({ ...env, id: ENV, env: env.id });
  async function loadEnv() { const e = await rawGet(ENV); return e ? { ...e, id: e.env } : null; }

  // Een document van de server verwerken. Geeft true als er iets te zien is.
  // Hetzelfde getal als de server maakt (omg_sync): hoeveel weken en diners er staan en al hun nummers bij elkaar
  async function checksum() {
    let n = 0, s = 0;
    for (const r of docs(await everything())) if (r.om.rev && (!r.deleted || r.om.wait || r.om.live)) { n++; s += r.om.rev; }
    return `${n}:${s}`;
  }
  // force: ook als wij een hoger nummer hebben, want dan is de server zelf teruggezet
  const take = (d, force = false) => lock(prefix(d.soort) + d.id, async () => {
    const id = prefix(d.soort) + d.id, cur = await rawGet(id), om = { rev: d.rev, base: d.data, made: d.made, by: d.by, at: d.at };
    if (cur && cur.om.rev > d.rev && !force) return false;
    if (prefix(d.soort) === X) { await rawPut({ id, soort: d.soort, deleted: true, om: { ...om, live: !d.del } }); return false; }   // van een nieuwere versie van Ricetta: bewaren, niet tonen
    if (d.del) {
      if (!cur && !d.data) return false;
      const lost = cur && !cur.deleted && await dirty(cur);
      await rawPut({ ...cur, id, deleted: true, om: { ...(cur ? { ...om, base: cur.om.base } : om), priv: !d.data } });   // base blijft: zo is na terughalen nog te zien wat er niet verstuurd was
      if (cur && !cur.deleted) Omgeving.onGone?.(id, om, lost);
      return !!cur && !cur.deleted;
    }
    if (cur && cur.om.wait) { await rawPut({ ...cur, om: { ...om, wait: cur.om.wait } }); return false; }   // hier verwijderd, dat moet nog verstuurd
    if (cur && !cur.deleted && cur.om.rev === d.rev && same(cur.om.base, d.data)) return false;
    let data = d.data, hint;
    if (cur && !cur.deleted && cur.om.rev > d.rev) cur.om.base = d.data;   // op de server teruggezet: wat hier staat is nieuwer en gaat er weer naartoe
    const mine = cur && (cur.days || cur.dishes) ? alive(cur) : null;   // ook als het verwijderd was en iemand het terughaalt: wat hier nog niet verstuurd was, telt mee
    if (mine) { hint = await hints(mine); if (await dirty(mine)) data = merge(d.soort, mine.om.base || EMPTY[d.soort](d.data), await toServer(mine), d.data); }
    const rec = await toLocal(id, d.soort, data, om, await everything(), hint);
    delete rec.draft;
    await rawPut(rec);
    return true;
  });

  // Recepten van anderen die in een week of diner staan, om ze ook zonder internet te kunnen openen
  async function fetchRecipes(changed = []) {
    const rows = await everything(), want = new Set();
    for (const rec of docs(rows)) for (const x of dishesIn(rec)) { const ref = String(x.item ?? x.id ?? x.dish); if (ref.startsWith(R)) want.add(ref.slice(R.length)); }
    const need = [...want].filter(r => env.recipes[r] && rows.get(R + r)?.om?.v !== env.recipes[r].v && !(env.recipes[r].v === 0 && rows.has(R + r)));   // 0: de server ruimde de foto op, hier staat hij nog
    let got = false;
    for (let i = 0; i < need.length; i += 5) {
      const { recipes } = await call('omg_recipe_get', { rs: need.slice(i, i + 5) });
      for (const x of recipes) { const { id, ...recipe } = safeRecipe(x.recipe); await rawPut({ ...recipe, id: R + x.r, type: 'omrecept', om: { r: x.r, v: x.v, soort: x.soort, by: env.recipes[x.r].by || 0 } }); got = true; }
    }
    // Naam of foto van een gerecht zonder recept staat ook in het document zelf
    if (got || changed.some(x => x.soort === 'los')) for (const rec of docs(rows)) if (!rec.deleted && dishesIn(rec).some(x => x.item !== undefined || x.dish)) await lock(rec.id, async () => {
      const now = await rawGet(rec.id); if (!now || now.deleted) return; let hit = false;
      for (const x of dishesIn(now)) { const ref = String(x.item ?? x.dish ?? ''); if (!ref.startsWith(R)) continue; const m = env.recipes[ref.slice(R.length)], b = await rawGet(ref);
        if (m && x.title !== m.title) { x.title = m.title; hit = true; } if (x.item !== undefined && b && x.photo !== (b.photo || '')) { x.photo = b.photo || ''; hit = true; } }
      if (hit) await rawPut(now);
    });
    return got;
  }

  const PRIVATE = ['id', 'links', 'favorite', 'shared', 'starter', 'notes', 'fromUser', '_inboxId', 'thumb', 'thumbS', 'thumbV', 'updatedAt', 'deleted', 'type', 'om'];   // de server haalt dit ook weg
  const shrink = (src, max) => new Promise(done => {
    const i = new Image();
    i.onload = () => { const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', .8)); };
    i.onerror = () => done(''); i.src = src;
  });
  async function fits(photo) {   // versturen mag nooit blijven hangen op een te grote foto
    let p = /^data:image\//.test(photo || '') ? photo : '';
    for (const max of [1200, 800, 500]) { if (p.length < 700000) return p; p = await shrink(photo, max); }
    return p.length < 700000 ? p : '';
  }
  // Een eigen recept naar de server als hij het nog niet heeft, of als het hier nieuwer is
  async function upload(x, force = false) {
    const ref = String(x.item ?? x.id ?? x.dish);
    if (ref.startsWith(R)) return;
    const r = await rOf(x), meta = env.recipes[r], rec = x.item !== undefined ? { title: x.title, photo: x.photo, updatedAt: 1 } : await rawGet(ref) || (x.dish && x.title ? { title: x.title, updatedAt: 1 } : null);
    if (!rec || !String(rec.title || '').trim()) return;
    const v = Math.max(1, Math.round(rec.updatedAt || rec.createdAt || 1)), n = force ? Math.max(v, (meta?.v || 0) + 1) : v;
    if (meta && meta.v >= n) return;
    const soort = x.id !== undefined ? 'recept' : 'los', recipe = Object.fromEntries(Object.entries(rec).filter(([k]) => !PRIVATE.includes(k)));
    recipe.photo = await fits(recipe.photo);
    const src = await srcOf(x);
    let res;
    try { res = await call('omg_recipe', { id: env.id, src, v: n, soort, recipe }); }
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 401) e.message = `${String(rec.title).trim()}: ${e.message}`; throw e; }   // zeggen welk recept het is: haal je dat uit de week, dan kan de rest door
    env.recipes[res.r] = { soort, title: String(rec.title).trim(), v: res.v, src };
    await saveEnvAs();
  }

  // Weigert de server één ding (te groot, omgeving vol), dan gaat de rest gewoon door
  async function push() {
    let first = null, down = 0;
    const attempt = async fn => { try { return await fn(); } catch (e) { if (e === STOP || (!e.status && ++down >= 3)) throw e; first = first || e; return true; } };
    for (const { id } of docs(await everything())) for (let n = 0; n < 8; n++) if (await attempt(() => pushOne(id))) break;
    // Eigen recepten die hier zijn aangepast: alleen in weken en diners die nog niet voorbij zijn
    const d = new Date(), day = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), rows = await everything();
    for (const rec of docs(rows)) {
      if (rec.deleted || rec.draft || await dirty(rec)) continue;
      const end = rec.days ? new Date(Date.parse(rec.start + 'T12:00Z') + 6 * 864e5).toISOString().slice(0, 10) : rec.date;
      if (!end || end >= day) for (const x of dishesIn(rec)) if (x.item === undefined) await attempt(() => upload(x));
    }
    if (first) throw first;
  }
  // Elk gerecht in een week of diner vervangen; null haalt het weg
  async function eachDish(rec, fn) {
    const all = async l => (await Promise.all((l || []).filter(Boolean).map(fn))).filter(Boolean);
    if (rec.days) { for (const d of rec.days) d.dishes = await all(d.dishes); rec.later = await all(rec.later); } else rec.dishes = await all(rec.dishes);
  }
  // Een recept dat ik zelf niet heb, wordt een eigen gerecht: een naam met foto
  let past = new Map();   // de recepten van anderen van net voor het stoppen: een diner dat nog openstaat, heeft ze nog nodig
  async function asOwn(x, r, week, rows, name, at) {
    const b = rows.get(R + r) || past.get(R + r) || {}, title = String(b.title || name || x.title || '').trim(), { id, dish, item, ...more } = x;
    if (!title) return null;
    if (!week) return { ...more, item: 'uit-' + r, title, photo: b.photo || '' };
    const d = '__dish-uit-' + r;
    if (!rows.has(d)) await rawPut({ id: d, type: 'dish', title, photo: b.photo || '', createdAt: at, updatedAt: at });
    return { ...more, dish: d, title };
  }
  // Een kopie die alleen van mij wordt: recepten van een ander worden een eigen gerecht, met naam en foto
  async function own(rec) {
    const rows = await everything();
    await eachDish(rec, x => { const ref = String(x.item ?? x.id ?? x.dish), r = ref.slice(R.length); return ref.startsWith(R) ? asOwn(x, r, !!rec.days, rows, env?.recipes[r]?.title, Date.now()) : x; });
    return rec;
  }
  // Naam van een gerecht dat hier niet (meer) te openen is
  const titleOf = id => { const m = env?.recipes || {}, t = String(id), x = t.startsWith(R) ? m[t.slice(R.length)] : Object.values(m).find(y => y.src === t); return String(x?.title || ''); };
  // Eén document versturen; true = klaar
  async function pushOne(id) {
    const rec = await rawGet(id), soort = soortOf(id), doc = docId(id);
    if (!rec || !soort) return true;
    if (rec.deleted) {
      if (!rec.om.wait) return true;
      const priv = rec.om.wait === 'prive';
      await call('omg_delete', { doc, ...(priv ? { private: true } : {}) });
      const back = await lock(id, async () => { const now = await rawGet(id); if (!now?.deleted) return !!now; if (priv) await rawRemove(id); else await rawPut({ ...now, om: { ...now.om, wait: undefined, gone: undefined, at: Date.now(), by: me() } }); return false; });
      if (back) { try { await call('omg_restore', { doc }); } catch (e) { if (e.status !== 410) throw e; } return false; }   // intussen ongedaan gemaakt
      return true;
    }
    if (!await dirty(rec)) return true;
    for (const x of dishesIn(rec)) await upload(x);
    const data = await toServer(rec), res = await call('omg_put', { id: env.id, doc, soort, rev: rec.om.rev, data });
    if (res.ok) { await lock(id, async () => { const now = await rawGet(id); if (now && now.om.rev <= res.rev) await rawPut({ ...now, om: { ...now.om, rev: res.rev, hold: undefined, base: data, ...(now.om.rev ? {} : { made: me() }) } }); }); return false; }   // nog een keer kijken: misschien veranderde er intussen iets
    if (res.conflict) { await take(res.doc, true); await fetchRecipes(); await changed(); return false; }
    if (res.gone) { await take(res.doc || { id: doc, soort, rev: rec.om.rev + 1, del: true }); await changed(); return true; }
    if (res.need) {   // de server kent een recept niet (meer): opnieuw sturen als het van mij is, anders gaat het verder als gerecht met naam en foto
      const lost = new Map();
      for (const x of dishesIn(rec)) { const r = await rOf(x), meta = env.recipes[r]; if (!res.need.includes(r)) continue; delete env.recipes[r]; await upload(x, true); if (!env.recipes[r]) lost.set(r, meta?.title); }
      if (lost.size) await lock(id, async () => {
        const now = await rawGet(id); if (!now || now.deleted) return;
        const rows = await everything();
        await eachDish(now, async x => { const r = await rOf(x); return lost.has(r) ? asOwn(x, r, !!now.days, rows, lost.get(r), Date.now()) : x; }); await rawPut(now);
      });
      return false;
    }
    return true;
  }
  // Eigen weken en diners. In een nieuw diner dat nog niet bewaard is, kan een recept van een ander staan
  const mine = rows => [...rows.values()].filter(r => !r.deleted && !isId(r.id) && (r.days || r.dishes));
  // Recepten van anderen die nergens meer in staan
  async function tidy() {
    const rows = await everything(), used = new Set([...docs(rows), ...mine(rows)].flatMap(dishesIn).map(x => String(x.item ?? x.id ?? x.dish)));
    for (const id of rows.keys()) if (String(id).startsWith(R) && !used.has(id)) await rawRemove(id);
    for (const r of docs(rows)) if (r.deleted && !r.om.wait && r.om.at < Date.now() - 31 * 864e5) await rawRemove(r.id);   // niet meer terug te halen
  }

  /* ---------- Stoppen ----------
     Van elke week en elk diner komt er een eigen kopie. Eigen recepten blijven recepten, die van een ander worden een naam met foto.
     Vaste nummers en het tijdstip van de server: twee toestellen maken zo precies dezelfde kopie, en een kopie die je later weggooit komt niet terug.
     Het tijdstip zit ook in het nummer: doe je later weer mee en stop je opnieuw, dan blijft je eerste kopie zoals hij was. */
  async function gone(rem) {
    const rows = await everything(), at = rem?.at || Date.now(), early = at - 36e5, nr = rem ? at.toString(36) : 'x';
    for (const rec of docs(rows)) {
      if (rec.deleted || !soortOf(rec.id)) continue;
      const { om, draft, ...own } = copy(rec);
      await eachDish(own, x => { const ref = String(x.item ?? x.id ?? x.dish), r = ref.slice(R.length); return ref.startsWith(R) ? asOwn(x, r, !!rec.days, rows, env.recipes[r]?.title, early) : x; });
      // Hebben twee toestellen van dezelfde persoon niet precies hetzelfde, dan wint wat nooit verstuurd was, en anders de nieuwste versie (rev is een tijd).
      // Alles ligt vóór of op het moment van stoppen, zodat elke wijziging daarna nieuwer is.
      await rawPut({ ...own, id: `${rec.days ? '__week' : '__menu'}-uit-${docId(rec.id)}-${nr}`, updatedAt: await dirty(rec) ? at + rec.updatedAt % 100 : Math.min(rec.om.rev, at - 1) });
    }
    for (const rec of mine(rows)) if (dishesIn(rec).some(x => String(x.item ?? x.id ?? x.dish).startsWith(R))) await rawPut({ ...await own(copy(rec)), updatedAt: Date.now() });
    past = new Map([...rows].filter(([id]) => String(id).startsWith(R)));
    Sync.syncNow();
    for (const id of rows.keys()) if (isId(id)) await rawRemove(id);
    const was = env; env = null;
    Omgeving.onLeft?.(was, rem);
  }
  const waiting = async () => { let n = 0; for (const r of docs(await everything())) if (r.om.wait || await dirty(r)) n++; return n; };
  async function leave() {
    await sync();
    if (!env) return;   // intussen al gestopt of weggehaald: de eigen kopie is er al
    if (error || await waiting()) throw new Error(error || tt('Nog niet alles is verstuurd. Probeer het zo opnieuw.'));
    if (!await Sync.syncFresh()) throw new Error(tt('Geen verbinding met de server.'));
    await call('omg_leave', { id: env.id });
    await sync();
  }
  // Voor het uitloggen: is alles verstuurd?
  async function flush() { await ready; if (!env) return true; await sync(); return !error && !await waiting(); }

  DB.clear = async () => { epoch++; env = null; invited = []; can = false; error = ''; hashes.clear(); return clear(); };
  const ready = loadEnv().then(e => { env = env || e; }).catch(() => {});

  const watching = () => document.visibilityState === 'visible' && /^#\/(menus?|week|kookboeken)/.test(location.hash);
  function watch() {
    setInterval(() => { if (env && watching() && Date.now() - tried >= (error ? 10 * EVERY : EVERY)) sync(); }, 3000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (env || Date.now() - tried > 60000)) soon(200); });
    addEventListener('hashchange', () => { if (env && watching() && Date.now() - tried > 3000) soon(50); });
    addEventListener('online', () => soon(300));
    soon(1200);
  }

  /* ---------- Beginnen en antwoorden ---------- */
  const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  const then = fn => async (...a) => { const r = await fn(...a); await sync(); return r; };

  return { isId, isDoc, W, M, R, newId, sync, fresh, soon, watch, flush, waiting, leave, drop, putFrom, restore, trash, ready, own, titleOf,
    create: then(name => Sync.call('omg_create', { id: newId(), name })), invite: then(users => Sync.call('omg_invite', { users })), answer: then((id, yes) => Sync.call('omg_answer', { id, yes })),
    rename: then(name => Sync.call('omg_name', { name })), kick: then(user => Sync.call('omg_leave', { user })),
    sous: async (user, on) => { try { return await Sync.call('omg_sous', { id: env?.id, user, on }); } finally { await sync(); } },   // ook na een fout: misschien ben jij het zelf net niet meer
    get env() { return env; }, get invited() { return invited; }, get can() { return can && online(); }, get off() { return off; }, get error() { return error; },
    listen: fn => { listeners.add(fn); return () => listeners.delete(fn); }, onChange: null, onGone: null, onLeft: null, _merge: merge, _toServer: toServer };
})();
