'use strict';

/* Samen boodschappen doen: een boodschappenlijst die je met een huisgenoot deelt.

   De gewone back-up (sync.js) bewaart een lijst als één geheel: wie het laatst bewaart, wint. Met twee mensen zouden er dan
   boodschappen verdwijnen. Een gedeelde lijst staat daarom per boodschap op de server, en de app stuurt wat je deed
   ('melk afgevinkt'), niet de hele lijst.

   Het scherm (shopping.js) hoeft dit niet te weten: het past gewoon 'list.items' aan en roept save() aan. Hier wordt dan
   vergeleken met hoe de lijst er de vorige keer uitzag. De verschillen gaan in een wachtrij op dit toestel en van daar naar de server.

   Per lijst staat er één record op het toestel ('__sl-<id>'): base = wat de server zei, queue = wat nog niet verstuurd is.
   Wat je ziet = base met de wachtrij erop. Dit record gaat niet mee met de gewone back-up. */
const Samen = (() => {
  const PRE = '__sl-';
  const FIELDS = ['name', 'unit', 'size', 'code', 'img', 'aisle', 'from', 'sing'];
  const STEP = 1024;            // ruimte tussen twee plekken, om er later iets tussen te kunnen zetten
  const EVERY = 12000;          // zo vaak kijken of er iets nieuws is, zolang de lijst in beeld is
  const recs = new Map();       // id → record, zoals het op het toestel staat
  const lives = new Map();      // id → het lijstje waar het scherm mee werkt (steeds hetzelfde object)
  const prevs = new Map();      // id → hoe dat lijstje er de vorige keer uitzag, met de plekken
  const inflight = new Map();   // id → wijzigingen die nog niet op het toestel zijn bewaard
  const listeners = new Set();
  let can = false, old = false, error = '', checked = 0, tried = 0, epoch = 0;   // epoch: telt op bij uitloggen, zodat een laat antwoord niets meer terugzet

  /* Vangnet: bewaren in de database van het toestel duurt even. Sluit je de app vlak na een tik, dan kan die tik weg zijn.
     Daarom staat elke wijziging eerst direct in localStorage (dat gaat zonder wachten), tot hij in de database staat.
     Elke wijziging heeft een eigen kenmerk (k); done onthoudt welke al verwerkt zijn, zodat niets dubbel telt. */
  const NET = 'ricetta-samen-net-', TAB = NET + Math.random().toString(36).slice(2, 10);
  function net() {
    const o = {};
    inflight.forEach((ops, id) => { if (ops.length) o[id] = ops; });
    try { if (Object.keys(o).length) localStorage.setItem(TAB, JSON.stringify(o)); else localStorage.removeItem(TAB); } catch { /* vol of geen opslag */ }
  }
  let netRead = false;
  // Bij het openen: wat vorige keer nog in het vangnet stond, alsnog verwerken
  function readNet() {
    if (netRead) return;
    netRead = true;
    let keys = [];
    try { keys = Object.keys(localStorage).filter(k => k.startsWith(NET) && k !== TAB); } catch { return; }
    for (const key of keys) {
      let o = {};
      try { o = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* onleesbaar */ }
      const jobs = Object.entries(o).filter(([id, ops]) => recs.has(id) && Array.isArray(ops)).map(([id, all]) => {
        const ops = all.filter(x => x && x.k && !(recs.get(id).done || []).includes(x.k));
        if (!ops.length) return null;
        inflight.set(id, [...(inflight.get(id) || []), ...ops]);
        return write(id, ops);
      });
      net();
      Promise.all(jobs).then(() => { try { localStorage.removeItem(key); } catch { /* */ } if (jobs.some(Boolean)) soon(300); }).catch(() => {});
    }
  }

  const isId = id => String(id).startsWith(PRE);
  const online = () => typeof Sync !== 'undefined' && Sync.status().state === 'on';
  const copy = v => JSON.parse(JSON.stringify(v));
  const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const round = n => Math.round(n * 1000) / 1000;
  const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const waiting = id => (recs.get(id)?.queue.length || 0) + (inflight.get(id)?.length || 0);

  // Eén ding tegelijk per lijst, ook als Ricetta in twee tabbladen open staat
  const chains = new Map();
  function lock(id, fn) {
    if (navigator.locks) return navigator.locks.request('ricetta-' + id, fn);
    const p = (chains.get(id) || Promise.resolve()).then(fn, fn);
    chains.set(id, p.catch(() => {}));
    return p;
  }

  /* ---------- Van server en wachtrij naar wat je ziet ---------- */

  function view(rec, extra = []) {
    const m = new Map(Object.values(rec.base).map(i => [i.id, copy(i)]));
    const look = { name: rec.name, emoji: rec.emoji, color: rec.color };
    for (const o of [...rec.queue, ...extra]) {
      if (o.t === 'meta') { Object.assign(look, { name: o.name, emoji: o.emoji, color: o.color }); continue; }
      if (o.t === 'add') { if (!m.has(o.id)) m.set(o.id, { ...copy(o.i), id: o.id, p: o.p }); continue; }
      if (o.t === 'del') { m.delete(o.id); continue; }
      const i = m.get(o.id);
      if (!i) continue;
      for (const [k, v] of Object.entries(o.f || {})) if (v == null) delete i[k]; else i[k] = v;
      if ('dq' in o) { const n = round((i.qty ?? 1) + o.dq); i.qty = n > 0 ? n : o.q; } else if ('q' in o) i.qty = o.q;
      if ('c' in o) i.checked = !!o.c;
      if ('p' in o) i.p = o.p;
    }
    const items = [...m.values()].sort((a, b) => (a.p || 0) - (b.p || 0) || (a.id < b.id ? -1 : 1));
    // Gescand product zonder inhoud of afdeling: leeg in plaats van onbekend, anders zoekt het scherm het steeds opnieuw op
    return { ...look, items: items.map(i => ({ ...(i.code ? { size: '', aisle: '' } : {}), ...i, qty: i.qty ?? null, unit: i.unit || '', checked: !!i.checked, from: Array.isArray(i.from) ? i.from : [] })) };
  }

  // Het lijstje op het scherm bijwerken zonder de objecten te vervangen: een knop die nog bij een boodschap hoort, blijft zo werken
  function show(id) {
    const rec = recs.get(id);
    if (!rec) return false;
    let l = lives.get(id);
    const first = !l;
    if (first) lives.set(id, l = { id, type: 'shoplist', samen: true, items: [], sources: copy(rec.local?.sources || []), card: rec.local?.card });
    else collect(l);   // wat hier intussen is gewijzigd, eerst in de wachtrij
    const v = view(rec, inflight.get(id)), have = new Map(l.items.map(i => [i.id, i]));
    const before = first ? '' : JSON.stringify([l.name, l.emoji, l.color, l.members, l.items]);
    l.items = v.items.map(n => {
      const i = have.get(n.id) || {}, { p, ...f } = n;
      for (const k of Object.keys(i)) if (!(k in f)) delete i[k];
      return Object.assign(i, f);
    });
    Object.assign(l, { name: v.name, emoji: v.emoji, color: v.color, members: rec.members || [], owner: rec.owner, createdAt: rec.joined || 0 });
    prevs.set(id, { name: v.name, emoji: v.emoji, color: v.color, items: copy(v.items) });
    return first || before !== JSON.stringify([l.name, l.emoji, l.color, l.members, l.items]);
  }

  /* ---------- Van wat je deed naar wijzigingen ---------- */

  // Langste reeks die al op volgorde stond: alleen de rest is echt verplaatst
  function inOrder(ranks) {
    const best = [], from = [], ends = [];
    ranks.forEach((r, k) => {
      let a = 0, b = ends.length;
      while (a < b) { const m = (a + b) >> 1; if (ranks[ends[m]] < r) a = m + 1; else b = m; }
      from[k] = a ? ends[a - 1] : -1; ends[a] = k;
    });
    for (let k = ends.length ? ends[ends.length - 1] : -1; k >= 0; k = from[k]) best.push(k);
    return new Set(best);
  }

  function diff(prev, l) {
    const ops = [], was = new Map(prev.items.map((i, k) => [i.id, { i, k }])), items = l.items.filter((i, k, all) => all.findIndex(x => x.id === i.id) === k);
    if (['name', 'emoji', 'color'].some(k => (l[k] || '') !== (prev[k] || ''))) ops.push({ t: 'meta', name: l.name || '', emoji: l.emoji || '', color: l.color || '' });
    const ids = new Set(items.map(i => i.id));
    for (const { i } of was.values()) if (!ids.has(i.id)) ops.push({ t: 'del', id: i.id, ...(i.checked ? { c: 1 } : {}) });
    // Plekken: wat op volgorde bleef, houdt zijn plek; de rest komt tussen zijn buren
    const kept = items.filter(i => was.has(i.id)), stay = inOrder(kept.map(i => was.get(i.id).k)), pos = new Map();
    kept.forEach((i, k) => { if (stay.has(k)) pos.set(i.id, was.get(i.id).i.p || 0); });
    let lo = null, tight = false;
    items.forEach((i, k) => {
      if (!pos.has(i.id)) {
        const next = items.slice(k + 1).find(x => pos.has(x.id)), hi = next ? pos.get(next.id) : null;
        const p = lo == null ? (hi == null ? STEP : hi - STEP) : hi == null ? lo + STEP : (lo + hi) / 2;
        if ((lo != null && p <= lo) || (hi != null && p >= hi)) tight = true;
        pos.set(i.id, p);
      }
      lo = pos.get(i.id);
    });
    if (tight) items.forEach((i, k) => pos.set(i.id, (k + 1) * STEP));   // geen ruimte meer: alles opnieuw nummeren
    for (const i of items) {
      const p = pos.get(i.id), w = was.get(i.id)?.i;
      if (!w) {
        const n = { qty: i.qty ?? null };
        FIELDS.forEach(f => { if (i[f] != null && i[f] !== '' && i[f] !== false) n[f] = copy(i[f]); });
        if (i.checked) n.checked = true;
        ops.push({ t: 'add', id: i.id, i: n, p });
        continue;
      }
      const o = {}, f = {};
      FIELDS.forEach(k => { const a = w[k] || null, b = i[k] || null; if (!eq(Array.isArray(a) && !a.length ? null : a, Array.isArray(b) && !b.length ? null : b)) f[k] = b == null ? null : copy(b); });
      if (Object.keys(f).length) o.f = f;
      if ((w.qty ?? null) !== (i.qty ?? null)) {
        o.q = i.qty ?? null;
        // Niet 'er staan er nu 3', maar 'eentje erbij': verhoogt de ander ook, dan telt het op
        if (!('unit' in f) && i.qty != null) o.dq = round(i.qty - (w.qty ?? 1));
      }
      if (!!w.checked !== !!i.checked) { o.c = i.checked ? 1 : 0; o.bq = i.qty ?? 1; }
      if (p !== (w.p || 0)) o.p = p;
      if (!Object.keys(o).length) continue;
      if ('dq' in o || 'c' in o) o.u = i.unit || '';
      if ('dq' in o && w.checked) o.w = 1;   // hij was hier al afgevinkt: gewoon het aantal aanpassen
      ops.push({ t: 'set', id: i.id, ...o });
    }
    return { ops, next: { name: l.name || '', emoji: l.emoji || '', color: l.color || '', items: items.map(i => ({ ...copy(i), p: pos.get(i.id) })) } };
  }

  // Vergelijken en in de wachtrij zetten. Het vergelijken gebeurt meteen (zonder wachten), zodat er niets tussendoor kan komen.
  function collect(l) {
    const prev = prevs.get(l.id);
    if (!prev) return Promise.resolve();
    const { ops, next } = diff(prev, l);
    if (!ops.length) return Promise.resolve();
    ops.forEach(o => { o.k = rnd(5); });
    prevs.set(l.id, next);
    const list = inflight.get(l.id) || [];
    list.push(...ops); inflight.set(l.id, list);
    net();
    return write(l.id, ops);
  }
  const write = (id, ops) => lock(id, async () => {
    const rec = await DB.get(id), l = lives.get(id);
    if (rec) {
      const done = new Set(rec.done || []);
      ops.filter(o => !done.has(o.k)).forEach(({ k, ...o }) => rec.queue.push({ n: ++rec.seq, ...o }));
      rec.done = [...(rec.done || []), ...ops.map(o => o.k)].slice(-300);
      rec.local = { sources: copy(l?.sources || []), card: l?.card };
      await DB.rawPut(rec);
      recs.set(id, rec);
    }
    const left = (inflight.get(id) || []).filter(o => !ops.includes(o));
    if (left.length) inflight.set(id, left); else inflight.delete(id);
    net();
  });

  async function save(l) {
    // Je doet niet meer mee, maar het scherm stond er nog op: dan komt het op het eigen lijstje
    if (!recs.has(l.id)) { kept++; return Samen.onLate?.(l); }
    const wrote = collect(l), rec = recs.get(l.id);
    await wrote;
    if (rec && !eq([rec.local?.sources || [], rec.local?.card], [l.sources || [], l.card])) await write(l.id, []);   // alleen voor jezelf: bij welk recept het hoort en welke klantkaart
    tell();
    soon(500);
  }

  /* ---------- Heen en weer met de server ---------- */

  let busy = null, again = false, timer = null;
  function soon(ms = 500) { if (online()) { clearTimeout(timer); timer = setTimeout(sync, ms); } }
  function sync() {
    if (busy) { again = true; return busy; }
    busy = run().catch(e => { error = e.message || 'fout'; }).finally(() => { busy = null; tell(); if (again) { again = false; soon(100); } });
    return busy;
  }

  // Niet te veel in één keer: hooguit 200 wijzigingen of ongeveer 1 MB (plaatjes)
  function batch(queue) {
    const out = []; let size = 0;
    for (const o of queue) { size += JSON.stringify(o).length; if (out.length && (out.length >= 200 || size > 1e6)) break; out.push(o); }
    return out;
  }

  async function run() {
    if (!online() || old) return;
    tried = Date.now();
    await Promise.all([...recs.keys()].map(id => lock(id, () => {})));   // eerst wat nog bewaard wordt
    const sent = [...recs.values()], mine = epoch;
    let res;
    try { res = await Sync.call('samen_sync', { lists: sent.map(r => ({ id: r.id.slice(PRE.length), dev: r.dev, rev: r.rev, ops: batch(r.queue) })) }); }
    catch (e) { if (/Onbekende actie/.test(e.message)) { old = true; return; } throw e; }
    if (mine !== epoch) return;
    error = ''; checked = Date.now(); can = !!res.can;
    let changed = false, other = false, more = false;   // other: er kwam een lijst bij of er ging er een weg
    for (const s of res.lists || []) {
      if (!lives.has(PRE + s.id)) other = true;
      if (await take(s, mine)) changed = true;
      if (s.toomany) toast(tt('Er passen hooguit 500 boodschappen op een gedeelde lijst'));
      if (recs.get(PRE + s.id)?.queue.length) more = true;
    }
    try {
      // Weggehaald door de maker: wat erop staat blijft van jou, als eigen lijstje (op één toestel; de rest krijgt het via de back-up)
      for (const g of res.removed || []) {
        const l = lives.get(PRE + g.id);
        if (!l || going.has(l.id)) continue;
        const again = !!recs.get(l.id).leaving;   // vorige keer viel het antwoord weg: misschien was dit toestel toen aan de beurt
        if (!await Sync.syncFresh()) { stuck.add(l.id); continue; }   // eerst zeker weten dat het eigen lijstje bewaard kan worden
        if (mine !== epoch) return;   // intussen uitgelogd
        await mark(l.id);
        const keep = (await Sync.call('samen_keep', { list: g.id })).ok;
        if (await gone(l.id, keep || again, mine)) other = true;
      }
      // Op een ander toestel gestopt: hier ook weg. Waren wij zelf aan het stoppen, dan wordt het hier een eigen lijstje.
      const now = new Set([...(res.lists || []), ...(res.removed || [])].map(s => PRE + s.id));
      for (const r of sent) if (!now.has(r.id) && recs.has(r.id) && !going.has(r.id)) {
        if (await gone(r.id, !!recs.get(r.id).leaving, mine)) other = true;
      }
    } finally { if ((changed || other) && mine === epoch) await Samen.onChange?.(other); }   // ook als er halverwege iets misging: het scherm mag niet blijven hangen aan een lijst die weg is
    if (more) again = true;
  }

  // Je doet niet meer mee. all: van de hele lijst een eigen lijstje maken; anders alleen van wat hier nog niet was verstuurd.
  // Lukt dat nu niet (geen verbinding voor de back-up), dan blijft alles staan tot de volgende ronde.
  async function gone(id, all, mine) {
    const l = lives.get(id), still = () => mine === epoch;   // still: niet intussen uitgelogd
    if (!still()) return false;
    if (l) {
      const unsent = () => { collect(l); return [...recs.get(id).queue, ...(inflight.get(id) || [])].filter(o => o.t === 'add').map(o => o.id); };
      if (await Samen.onGone?.(l, { all, dev: recs.get(id).dev, unsent, still }) === false || !still()) { if (still()) stuck.add(id); return false; }
      kept++;
    }
    stuck.delete(id);
    await forget(id);
    if (l) await Samen.onLate?.(l);
    return true;
  }

  const take = (s, mine) => lock(PRE + s.id, async () => {
    if (mine !== epoch) return false;
    const id = PRE + s.id;
    const rec = await DB.get(id) || { id, type: 'samen', dev: rnd(8), seq: 0, rev: 0, queue: [], base: {}, local: {} };
    rec.queue = rec.queue.filter(o => o.n > s.ack);
    stuck.delete(id); late.delete(id);
    if (rec.leaving && !going.has(id) && Date.now() - rec.leaving > 60000) delete rec.leaving;   // stoppen was niet gelukt: je doet nog gewoon mee
    if (s.reset || s.rev >= rec.rev) {   // een antwoord dat later binnenkomt dan een nieuwer: overslaan
      if (s.full) rec.base = {};
      for (const i of s.items) if (i.d) delete rec.base[i.id]; else rec.base[i.id] = i;
      Object.assign(rec, { rev: s.rev, name: s.name, emoji: s.emoji, color: s.color, owner: s.owner, members: s.members, joined: s.joined });
    }
    await DB.rawPut(rec);
    recs.set(id, rec);
    return show(id);
  });

  const forget = id => lock(id, async () => {
    await DB.rawRemove(id);
    [recs, lives, prevs, inflight].forEach(m => m.delete(id));
  });

  /* ---------- Beginnen en stoppen ---------- */

  // Van een gewoon lijstje (l) een gedeelde lijst maken: eerst open op de server, dan adopt op het toestel.
  // sid staat al op het lijstje: mislukt het halverwege, dan gaat het de volgende keer verder met dezelfde lijst.
  const open = (sid, look) => Sync.call('samen_create', { id: sid, ...look });
  async function adopt(l, look) {
    const id = PRE + l.sid;
    if (!lives.has(id)) await lock(id, async () => {
      const u = Sync.status().user || {};
      const rec = { id, type: 'samen', dev: rnd(8), seq: 0, rev: 0, queue: [], base: {}, ...look, owner: u.id, members: [{ id: u.id, name: u.name }], joined: Date.now(), local: { sources: copy(l.sources || []), card: l.card } };
      await DB.rawPut(rec);
      recs.set(id, rec); show(id);
    });
    // Bestaat de lijst al (het antwoord van de server viel de vorige keer weg)? Dan alles erop wat er nog niet op staat.
    const live = lives.get(id), there = new Set(live.items.map(i => i.id));
    live.items = [...live.items, ...copy(l.items.filter(i => !there.has(i.id)))];
    if (!live.sources?.length) live.sources = copy(l.sources || []);
    if (!live.card) live.card = l.card;
    await save(live);
    return live;
  }
  // Eerst een merkje op het toestel, dan pas de server. Valt het antwoord weg, dan ziet run() aan het merkje dat er nog een eigen
  // lijstje van gemaakt moet worden. Het record gaat pas weg als dat eigen lijstje er is.
  const going = new Set();
  const late = new Map();    // lijsten waar je net niet meer aan meedoet: welk eigen lijstje ervoor in de plaats kwam, en wat daar toen op stond
  const stuck = new Set();   // lijsten waar nog een eigen lijstje van gemaakt moet worden, maar dat lukte net niet
  let kept = 0;   // hoe vaak er hier een eigen lijstje is gemaakt: dan moet er voor het uitloggen nog een back-up
  const mark = id => lock(id, async () => { const rec = await DB.get(id); if (rec) { rec.leaving = Date.now(); await DB.rawPut(rec); recs.set(id, rec); } });
  async function leave(l, keepOwn) {
    await sync(); if (waiting(l.id)) await sync();
    if (waiting(l.id)) throw new Error(tt('Nog niet alles is verstuurd. Probeer het zo opnieuw.'));
    if (!await Sync.syncFresh()) throw new Error(tt('Geen verbinding met de server.'));   // eerst gelijk met je andere toestellen
    going.add(l.id);
    try {
      await mark(l.id);
      await Sync.call('samen_leave', { list: l.id.slice(PRE.length) });
      await keepOwn(l);
      await forget(l.id);
      await Samen.onLate?.(l);
    } finally { going.delete(l.id); }
  }
  const kick = (l, user) => Sync.call('samen_leave', { list: l.id.slice(PRE.length), user }).then(sync);

  /* ---------- Voor de rest van de app ---------- */

  // Alle gedeelde lijsten, uit de records op het toestel. Wat al in beeld is, blijft hetzelfde object.
  function from(all) {
    const fresh = all.filter(r => isId(r.id) && !recs.has(r.id) && !lives.has(r.id));
    fresh.forEach(r => recs.set(r.id, r));
    readNet();
    fresh.forEach(r => show(r.id));
    return [...lives.values()];
  }
  // Het standaardlijstje verwijst naar een lijst die dit toestel nog niet kent (net gedeeld op een ander toestel): één keer navragen
  const asked = new Set();
  function want(id) { if (isId(id) && !lives.has(id) && !asked.has(id)) { asked.add(id); soon(50); } }
  // Voor het uitloggen: is alles verstuurd, en is er niets dat nog een eigen lijstje moet worden?
  async function flush() {
    if (!recs.size) return true;
    await sync(); if ([...recs.keys()].some(waiting)) await sync();
    return ![...recs.values()].some(r => waiting(r.id) || stuck.has(r.id) || (r.leaving && error));
  }
  const settle = async () => { while (busy) await busy; };
  function tell() { listeners.forEach(fn => { try { fn(); } catch { /* */ } }); }
  const clear = DB.clear;
  DB.clear = async () => {
    epoch++; [recs, lives, prevs, inflight, stuck, late].forEach(m => m.clear()); asked.clear();
    try { Object.keys(localStorage).filter(k => k.startsWith(NET)).forEach(k => localStorage.removeItem(k)); } catch { /* */ }
    can = false; error = ''; return clear(); };

  const watching = () => document.visibilityState === 'visible' && location.hash === '#/boodschappen';
  setInterval(() => { if (recs.size && watching() && Date.now() - tried >= EVERY) sync(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (recs.size || Date.now() - checked > 60000)) soon(200); });
  addEventListener('hashchange', () => { if (recs.size && watching()) soon(50); });
  addEventListener('online', () => soon(300));
  soon(1500);   // bij het openen van de app: doe je op een ander toestel al mee met een lijst?

  return { PRE, isId, from, want, save, sync, soon, open, adopt, leave, kick, flush, settle, kept: () => kept, drop: sid => Sync.call('samen_leave', { list: sid }).catch(() => {}), waiting, newId: () => rnd(12), can: () => can && online(), error: () => error, old: () => old,
    listen: fn => { listeners.add(fn); return () => listeners.delete(fn); }, late, onChange: null, onGone: null, onLate: null, _diff: diff, _view: view };
})();
