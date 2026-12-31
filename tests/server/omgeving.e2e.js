// Samen plannen met twee telefoons, met de echte server en een echte database. omgeving.js zit nog niet in de app: de test laadt hem er zelf bij.
const { test, expect } = require('@playwright/test');
const path = require('path');

let S;
test.beforeAll(async () => { S = await (await import('./start.mjs')).start({ port: 8893, origins: ['http://localhost:8123'] }); });
test.afterAll(async () => { const e = S?.phpErrors() || []; S?.stop(); expect(e).toEqual([]); });
test.afterEach(() => { S.sql('DELETE FROM recepten_omg'); S.sql('DELETE FROM recepten_omg_members'); S.sql('DELETE FROM recepten'); });   // ook de back-up van de beheerder leeg: anders krijgt de volgende test de kopieën en namen van de vorige

async function telefoon(browser, u) {
  S.sql(`UPDATE recepten_users SET onboarded = 1, must_change = 0 WHERE id = ${u.id}`);
  const ctx = await browser.newContext({ bypassCSP: true, serviceWorkers: 'block' });
  await ctx.addInitScript(({ url, id, token, user }) => {
    localStorage.setItem('recepten-sync-config-override', JSON.stringify({ api: url })); localStorage.setItem('ricetta-onboarded', '1');
    if (!localStorage.getItem('recepten-sync-session')) { localStorage.setItem('recepten-sync-session', JSON.stringify({ token, user })); localStorage.setItem('recepten-sync-owner', JSON.stringify(id)); }
  }, { url: S.url, id: u.id, token: u.token, user: { ...u.user, onboarded: true, mustChange: false } });
  const page = await ctx.newPage(); page.u = u; page.fouten = []; page.on('pageerror', e => page.fouten.push(e.message));
  page.open = async () => { if (page.url() === 'about:blank') await page.goto('/#/'); else await page.reload(); await page.waitForFunction(() => typeof Weeks !== 'undefined' && document.querySelector('#view')?.children.length && Sync.status().state === 'on');
    await page.addScriptTag({ path: path.join(__dirname, '../../omgeving.js') });
    await page.evaluate(() => Omgeving.ready); };
  await page.open();
  return page;
}
const recept = (p, id, title, more = {}) => p.evaluate(r => DB.put(r), { id, title, ingredients: '1 ui', steps: 'Koken', notes: 'geheim', servings: 4, categories: [], tags: [], courses: [], createdAt: 1, ...more });
const sync = async (...ps) => { for (const p of ps) { await p.evaluate(() => Omgeving.sync()); expect(await p.evaluate(() => Omgeving.error)).toBe(''); } };
const maakWeek = (p, doc, l = []) => p.evaluate(({ doc, l }) => DB.put({ id: '__om-w-' + doc, type: 'week', start: '2027-01-04', persons: 4, createdAt: 1, later: [],
  days: Array.from({ length: 7 }, (_, i) => ({ id: 'd' + i, persons: 4, dishes: l[i] || [] })) }), { doc, l });
const wijzig = (p, doc, fn, arg) => p.evaluate(async ({ id, fn, arg }) => { const w = await DB.get(id); (0, eval)(`(${fn})`)(w, arg); await DB.put(w); }, { id: '__om-w-' + doc, fn: String(fn), arg });
// Wat staat er, met namen in plaats van nummers
const namen = (p, doc) => p.evaluate(async id => { const w = await DB.get(id); if (!w || w.deleted) return null; const t = async x => x.title || (await DB.get(x.id ?? x.dish))?.title;
  return [...await Promise.all(w.days.map(async d => (await Promise.all(d.dishes.map(t))).join('+'))), (await Promise.all(w.later.map(t))).join('+')].join('|'); }, '__om-w-' + doc);
const doc = n => String(n).padStart(24, 'a');

async function samen(browser) {
  const coen = S.admin, bram = await S.user('Bram' + Math.random().toString(36).slice(2, 7));
  const code = (await S.call('invite_create', {}, coen.token)).data.code; await S.call('invite_accept', { code }, bram.token);
  const a = await telefoon(browser, coen), b = await telefoon(browser, bram);
  await a.evaluate(async id => { await Omgeving.create('La Famiglia Rossi'); await Omgeving.invite([id]); }, bram.id);
  await sync(b);
  expect(await b.evaluate(() => Omgeving.invited.map(x => [x.name, x.by]))).toEqual([['La Famiglia Rossi', 'Coen']]);
  await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await sync(a);
  return [a, b];
}

test('samen een week maken en allebei wijzigen', async ({ browser }) => {
  const [a, b] = await samen(browser);
  expect(await b.evaluate(() => [Omgeving.env.name, Omgeving.env.members.length, !!Omgeving.env.list, Omgeving.invited.length])).toEqual(['La Famiglia Rossi', 2, true, 0]);
  await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await recept(b, 'rb', 'Soep'); await a.evaluate(() => DB.put({ id: '__dish-p', type: 'dish', title: 'Pizza', photo: '' }));
  await maakWeek(a, doc(1), [[{ id: 'ra', shop: 1 }], [{ dish: '__dish-p', title: 'Pizza' }]]);
  await sync(a, b);
  expect(await namen(b, doc(1))).toBe('Lasagne|Pizza||||||');
  // Het recept is bij Bram te openen, zonder de notities van Coen, en telt niet als eigen recept
  const r = await b.evaluate(async () => { const all = await DB.all(); return [all.find(x => x.title === 'Lasagne'), all.filter(x => !String(x.id).startsWith('__')).map(x => x.title)]; });
  expect(r[0].ingredients).toBe('1 ui'); expect(r[0].notes).toBeUndefined(); expect(r[1]).not.toContain('Lasagne');

  // Tegelijk op dezelfde dag: allebei blijft staan
  await wijzig(a, doc(1), w => { w.days[2].dishes.push({ id: 'rc' }); w.days[0].persons = 6; }); await wijzig(b, doc(1), w => { w.days[2].dishes.push({ id: 'rb' }); w.days[1].dishes = []; });
  await Promise.all([a, b].map(p => p.evaluate(() => Omgeving.sync()))); await sync(a, b, a);
  const na = await namen(a, doc(1)); expect(na).toBe(await namen(b, doc(1))); expect(na.split('|')[2].split('+').sort()).toEqual(['Curry', 'Soep']); expect(na.split('|')[1]).toBe('');
  expect(await b.evaluate(async id => (await DB.get(id)).days[0].persons, '__om-w-' + doc(1))).toBe(6);
  // Bij Coen blijft zijn eigen recept zijn eigen recept
  expect(await a.evaluate(async id => (await DB.get(id)).days[0].dishes, '__om-w-' + doc(1))).toEqual([{ id: 'ra', shop: 1 }]);
  // Niets blijft zomaar heen en weer gaan
  const rev = () => a.evaluate(() => Omgeving.env.rev); const was = await rev(); await sync(a, b, a, b, a); expect(await rev()).toBe(was);

  // Recept aangepast: ook bij de ander nieuw
  await recept(a, 'ra', 'Lasagne bolognese', { ingredients: '2 uien' }); await sync(a, b); expect(await namen(b, doc(1))).toMatch(/^Lasagne bolognese\|/);
  // Niets hiervan gaat mee met de gewone back-up
  await a.evaluate(() => Sync.syncFresh()); expect(S.sql("SELECT COUNT(*) n FROM recepten WHERE id LIKE '\\\\_\\\\_om-%'")[0].n * 1).toBe(0);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('zonder internet, na opnieuw openen en met een scherm dat achterloopt', async ({ browser }) => {
  const [a, b] = await samen(browser);
  await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await recept(b, 'rb', 'Soep');
  await maakWeek(a, doc(2), [[{ id: 'ra' }]]); await sync(a, b);
  await b.evaluate(() => { window.echt = window.fetch; window.fetch = () => Promise.reject(new TypeError('offline')); });
  await wijzig(b, doc(2), w => { w.days[4].dishes.push({ id: 'rb' }); }); await b.evaluate(() => Omgeving.sync()); expect(await b.evaluate(() => Omgeving.error)).not.toBe('');
  expect(await b.evaluate(() => Omgeving.waiting())).toBe(1);
  await wijzig(a, doc(2), w => { w.days[3].dishes = w.days[0].dishes; w.days[0].dishes = []; }); await sync(a);
  await b.open(); await sync(b, a);
  expect(await namen(b, doc(2))).toBe('|||Lasagne|Soep|||'); expect(await namen(a, doc(2))).toBe('|||Lasagne|Soep|||');
  // Bram heeft de week open, er komt iets nieuws binnen, en daarna bewaart hij wat er op zijn scherm stond
  await b.evaluate(async id => { window.oud = await DB.get(id); }, '__om-w-' + doc(2));
  await wijzig(a, doc(2), w => { w.later.push({ id: 'rc' }); }); await sync(a, b);
  await b.evaluate(async () => { oud.days[4].dishes = []; await DB.put(oud); }); await sync(b, a);
  expect(await namen(a, doc(2))).toBe('|||Lasagne||||Curry'); expect(await namen(b, doc(2))).toBe('|||Lasagne||||Curry');
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('verwijderen, terughalen, privé en stoppen', async ({ browser }) => {
  const [a, b] = await samen(browser);
  await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  for (const n of [3, 4]) await maakWeek(a, doc(n), [[{ id: 'ra' }]]);
  await sync(a, b); await wijzig(b, doc(3), w => { w.days[1].dishes.push({ id: 'rb' }); }); await sync(b, a);
  await b.evaluate(() => { window.weg = []; Omgeving.onGone = id => weg.push(id); });
  await a.evaluate(id => DB.remove(id), '__om-w-' + doc(3)); await sync(a, b);
  expect(await namen(b, doc(3))).toBe(null); expect(await b.evaluate(() => weg.length)).toBe(1);
  await b.evaluate(id => Omgeving.restore(id), '__om-w-' + doc(3)); await sync(a);
  expect(await namen(a, doc(3))).toBe('Lasagne|Soep||||||'); expect(await namen(b, doc(3))).toBe('Lasagne|Soep||||||');
  // Meteen ongedaan maken, voordat het verstuurd is
  await a.evaluate(async id => { await DB.remove(id); await Omgeving.restore(id); }, '__om-w-' + doc(3)); await sync(a, b); expect(await namen(b, doc(3))).toBe('Lasagne|Soep||||||'); expect(await namen(a, doc(3))).toBe('Lasagne|Soep||||||');
  // Voor jezelf houden: weg bij de ander, ook niet terug te halen
  await a.evaluate(id => Omgeving.drop(id, { priv: true }), '__om-w-' + doc(4)); await sync(a, b); expect(await namen(b, doc(4))).toBe(null);
  // Stoppen: Bram houdt een eigen kopie, Coen houdt de omgeving
  await b.evaluate(() => Omgeving.leave());
  const over = await b.evaluate(async () => { const all = await DB.all(); return { om: all.filter(x => String(x.id).startsWith('__om-')).length, w: (await Weeks.all()).map(w => [w.id, w.days[0].dishes, w.days[1].dishes, w.om]), eigen: all.filter(x => !String(x.id).startsWith('__')).map(x => x.title) }; });
  expect(over.om).toBe(0); expect(over.w).toHaveLength(1); expect(over.w[0][1][0]).toMatchObject({ title: 'Lasagne' }); expect(over.w[0][1][0].dish).toMatch(/^__dish-uit-/); expect(over.w[0][2]).toEqual([{ id: 'rb' }]); expect(over.w[0][3]).toBeUndefined();
  expect(over.eigen).toContain('Soep'); expect(over.eigen).not.toContain('Lasagne');
  await sync(a); expect(await a.evaluate(() => Omgeving.env.members.length)).toBe(1); expect(await namen(a, doc(3))).toMatch(/^Lasagne\|Soep/);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('een diner met gangen en een afbeelding samen maken', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep');
  const id = '__om-m-' + doc(5);
  await a.evaluate(id => DB.put({ id, type: 'menu', title: 'Kerst', date: '2027-12-25', persons: 6, courses: ['Voorgerecht', 'Hoofdgerecht'], dishes: [{ id: 'ra', course: 'Hoofdgerecht' }, { item: 'abc', title: 'Wijn', photo: '', course: 'Voorgerecht' }], plan: { time: '18:30' }, createdAt: 1 }), id);
  await sync(a, b);
  const zie = p => p.evaluate(async id => { const m = await DB.get(id); return [m.title, m.persons, m.courses, m.plan, await Promise.all(m.dishes.map(async x => [x.title || (await DB.get(x.id)).title, x.course])).then(l => m.courses.flatMap(c => l.filter(x => x[1] === c)))]; }, id);
  expect(await zie(b)).toEqual(['Kerst', 6, ['Voorgerecht', 'Hoofdgerecht'], { time: '18:30' }, [['Wijn', 'Voorgerecht'], ['Lasagne', 'Hoofdgerecht']]]);
  await a.evaluate(async id => { const m = await DB.get(id); m.courses.push('Toetje'); m.plan.notes = 'Tafel dekken'; await DB.put(m); }, id);
  await b.evaluate(async id => { const m = await DB.get(id); m.title = 'Eerste kerstdag'; m.dishes.push({ id: 'rb', course: 'Voorgerecht' }); await DB.put(m); }, id);
  await Promise.all([a, b].map(p => p.evaluate(() => Omgeving.sync()))); await sync(a, b, a);
  const A = await zie(a); expect(A).toEqual(await zie(b)); expect(A).toEqual(['Eerste kerstdag', 6, ['Voorgerecht', 'Hoofdgerecht', 'Toetje'], { time: '18:30', notes: 'Tafel dekken' }, [['Wijn', 'Voorgerecht'], ['Soep', 'Voorgerecht'], ['Lasagne', 'Hoofdgerecht']]]);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('samenvoegen verliest niets: duizenden willekeurige wijzigingen', async ({ browser }) => {
  const a = await telefoon(browser, S.admin);
  const fout = await a.evaluate(() => {
    let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, cp = v => JSON.parse(JSON.stringify(v));
    const spots = w => [...w.days.map(d => d.dishes), w.later], at = w => { const m = {}; spots(w).forEach((l, i) => l.forEach(x => (m[x.r] = m[x.r] || []).push(i))); return m; };
    const wild = (w, own) => { w = cp(w); for (let n = rnd(4); n--;) { const s = spots(w), from = s[rnd(8)], to = s[rnd(8)], k = rnd(3);
      if (k === 0) { const r = own + rnd(3); if (!to.some(x => x.r === r)) to.push({ r }); } else if (k === 1) from.splice(0, 1); else if (from.length && !to.some(x => x.r === from[0].r)) to.push(from.shift()); if (!rnd(3)) w.days[rnd(7)].persons = 1 + rnd(9); } return w; };
    const J = JSON.stringify, zelfde = (x, y) => J(x.days.map(d => [d.persons, d.dishes])) + J(x.later) === J(y.days.map(d => [d.persons, d.dishes])) + J(y.later);
    for (let i = 0; i < 6000; i++) {
      const o = wild(wild({ start: '2027-01-04', persons: 4, later: [], days: Array.from({ length: 7 }, (_, d) => ({ id: 'd' + d, persons: 4, dishes: [{ r: 'g' + d }] })) }, 'g'), 'g'), m = wild(o, 'm'), t = wild(o, 't'), x = Omgeving._merge('week', o, m, t);
      if (!zelfde(Omgeving._merge('week', o, m, o), m)) return ['alleen ik', o, m]; if (!zelfde(Omgeving._merge('week', o, o, t), t)) return ['alleen ander', o, t];
      const O = at(o), M = at(m), T = at(t), X = at(x);
      if (spots(x).some(l => new Set(l.map(y => y.r)).size !== l.length)) return ['dubbel', o, m, t, x];
      for (const r of new Set([...Object.keys(M), ...Object.keys(T)])) { if (M[r] && T[r] && (O[r] || []).length < 2 && !X[r]) return ['kwijt', r, o, m, t, x]; if (!O[r] && !X[r]) return ['nieuw kwijt', r, o, m, t, x]; }
    }
    return null;
  });
  expect(fout).toBe(null);
});

/* ---------- Randgevallen van de tester ---------- */

test('uitzetten, eigen recept verwijderd, weggehaald met onverstuurd werk, uitloggen midden in een ronde', async ({ browser }) => {
  const [a, b] = await samen(browser);
  await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await recept(b, 'rb', 'Soep');
  await maakWeek(a, doc(11), [[{ id: 'ra' }]]); await sync(a, b);
  await a.evaluate(() => DB.remove('ra')); await sync(a, b);
  expect(await namen(b, doc(11))).toBe('Lasagne|||||||');
  S.sql("INSERT INTO recepten_kv (k, v) VALUES ('omg_uit', '1')");
  await wijzig(a, doc(11), w => { w.days[2].dishes.push({ id: 'rc' }); }); await sync(a);
  expect(await a.evaluate(async () => [Omgeving.off, !!Omgeving.env, await Omgeving.waiting()])).toEqual([true, true, 1]);
  S.sql("DELETE FROM recepten_kv WHERE k = 'omg_uit'"); await sync(a, b);
  expect(await namen(b, doc(11))).toBe('Lasagne||Curry|||||');
  await b.evaluate(() => { window.echt = window.fetch; window.fetch = () => Promise.reject(new TypeError('offline')); });
  await wijzig(b, doc(11), w => { w.days[4].dishes.push({ id: 'rb' }); });
  await a.evaluate(id => Omgeving.kick(id), b.u.id);
  await b.evaluate(() => { window.fetch = window.echt; }); await sync(b);
  expect(await b.evaluate(async () => (await DB.all()).filter(r => String(r.id).startsWith('__om-')).length)).toBe(0);
  expect(await b.evaluate(async () => (await Weeks.all())[0].days[4].dishes)).toEqual([{ id: 'rb' }]);
  // Uitloggen midden in een ronde, zoals de app het doet (eerst de sessie weg, dan alles wissen). Het uitloggen zelf niet bij de server: andere tests gebruiken dit account.
  await a.route('**/api.php?action=logout*', r => r.abort());
  expect(await a.evaluate(async () => { const s = Omgeving.sync(); await new Promise(f => setTimeout(f, 30)); await Sync.signOut({ force: true }); await s; await new Promise(f => setTimeout(f, 1200));
    return (await DB.all()).filter(r => String(r.id).startsWith('__om-')).length; })).toBe(0);
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('je eigen wijziging terugdraaien blijft terug, ook als het scherm het oude record nog vasthoudt', async ({ browser }) => {
  const [a] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rb', 'Soep');
  const na = await a.evaluate(async id => {
    const m = { id, type: 'menu', title: 'Kerst', date: '2027-12-25', persons: 4, courses: ['Hoofdgerecht'], dishes: [{ id: 'ra', course: 'Hoofdgerecht' }], plan: {}, createdAt: 1 };
    await DB.put(m); await Omgeving.sync();
    m.persons = 6; m.dishes.push({ id: 'rb', course: 'Hoofdgerecht' }); await DB.put(m); await Omgeving.sync();
    m.persons = 4; m.dishes = m.dishes.filter(d => d.id !== 'rb'); await DB.put(m); await Omgeving.sync();
    const s = await DB.get(id); return [s.persons, s.dishes.map(d => d.id)];
  }, '__om-m-' + doc(12));
  expect(na).toEqual([4, ['ra']]);
});

test('verwijderen terwijl het net wordt verstuurd komt niet terug', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne');
  await a.route('**/api.php?action=omg_put*', async r => { const res = await r.fetch(); await new Promise(f => setTimeout(f, 1500)); await r.fulfill({ response: res }); });
  await maakWeek(a, doc(13), [[{ id: 'ra' }]]);
  await a.evaluate(() => { window.bezig = Omgeving.sync(); }); await a.waitForTimeout(700);
  await a.evaluate(id => DB.remove(id), '__om-w-' + doc(13)); await a.evaluate(() => bezig);
  await sync(a, b, a);
  expect(await namen(a, doc(13))).toBe(null); expect(await namen(b, doc(13))).toBe(null);
});

test('verwijderen en ongedaan maken verliest niets dat nog niet verstuurd was', async ({ browser }) => {
  const [a] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry');
  await maakWeek(a, doc(14), [[{ id: 'ra' }]]); await sync(a);
  await a.evaluate(() => { window.fetch = () => Promise.reject(new TypeError('offline')); });
  await wijzig(a, doc(14), w => { w.days[1].dishes.push({ id: 'rc' }); }); await maakWeek(a, doc(15), [[{ id: 'ra' }]]);
  for (const n of [14, 15]) await a.evaluate(async id => { await DB.remove(id); await Omgeving.restore(id); }, '__om-w-' + doc(n));
  expect([await namen(a, doc(14)), await namen(a, doc(15))]).toEqual(['Lasagne|Curry||||||', 'Lasagne|||||||']);
});

test('een geweigerd recept houdt de rest niet tegen', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rx', 'Kookboek', { steps: 'x'.repeat(1700000) });
  await maakWeek(a, doc(16), [[{ id: 'rx' }]]); await maakWeek(a, doc(17), [[{ id: 'ra' }]]);
  await a.evaluate(() => Omgeving.sync()); await b.evaluate(() => Omgeving.sync());
  expect(await namen(b, doc(17))).toBe('Lasagne|||||||');
});

test('een lang niet gepland recept krijgt zijn foto terug als het weer gepland wordt', async ({ browser }) => {
  const [a] = await samen(browser);
  const photo = await a.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 150, 100); return c.toDataURL('image/jpeg'); });
  await recept(a, 'rf', 'Risotto', { photo }); await maakWeek(a, doc(18), [[{ id: 'rf' }]]); await sync(a);
  S.sql("UPDATE recepten_omg_recipes SET used = '2020-01-01' WHERE title = 'Risotto'");
  await maakWeek(a, doc(19), []); await sync(a);   // een nieuw document ruimt op
  await maakWeek(a, doc(20), [[{ id: 'rf' }]]); await sync(a);
  expect(Number(S.sql("SELECT data LIKE '%data:image%' AS n FROM recepten_omg_recipes WHERE title = 'Risotto' ORDER BY updated_at DESC LIMIT 1")[0].n)).toBe(1);
});

test('stoppen: niet verstuurd werk komt op al je toestellen, en een eerdere eigen kopie blijft', async ({ browser }) => {
  const [a, b] = await samen(browser); const c = await telefoon(browser, b.u);
  await recept(a, 'ra', 'Lasagne'); await recept(b, 'rb', 'Soep'); await maakWeek(a, doc(21), [[{ id: 'ra' }]]); await sync(a, b, c);
  await b.evaluate(() => { window.echt = window.fetch; window.fetch = () => Promise.reject(new TypeError('offline')); });
  await wijzig(b, doc(21), w => { w.days[4].dishes.push({ id: 'rb' }); });
  await a.evaluate(id => Omgeving.kick(id), b.u.id); await b.evaluate(() => { window.fetch = echt; }); await sync(b); await b.evaluate(() => Sync.syncFresh()); await sync(c);
  for (const p of [c, b, c]) await p.evaluate(() => Sync.syncFresh());
  const week = p => p.evaluate(async () => (await Weeks.all()).map(w => w.days.map(d => d.dishes.length).join('')));
  expect(await week(b)).toEqual(['1000100']); expect(await week(c)).toEqual(['1000100']);
  // Opnieuw meedoen en weer stoppen: de eerste kopie blijft zoals hij was
  await a.evaluate(id => Omgeving.invite([id]), b.u.id); await sync(b); await b.evaluate(() => Omgeving.answer(Omgeving.invited[0].id, true)); await b.evaluate(() => Omgeving.leave());
  expect((await week(b)).sort()).toEqual(['1000000', '1000100']);
});

test('ongedaan maken terwijl het verwijderen net wordt verstuurd', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await maakWeek(a, doc(22), [[{ id: 'ra' }]]); await sync(a, b);
  await a.route('**/api.php?action=omg_delete*', async r => { const res = await r.fetch(); await new Promise(f => setTimeout(f, 1200)); await r.fulfill({ response: res }); });
  await a.evaluate(async id => { const w = await DB.get(id); w.days[1].dishes.push({ id: 'rc' }); await DB.put(w); await DB.remove(id); window.bezig = Omgeving.sync(); }, '__om-w-' + doc(22)); await a.waitForTimeout(700);
  await a.evaluate(async id => { await Omgeving.restore(id); await bezig; }, '__om-w-' + doc(22)); await sync(a, b, a);
  for (const p of [a, b]) expect(await namen(p, doc(22))).toBe('Lasagne|Curry||||||');
  // Al verstuurd verwijderd en daarna teruggehaald: ook wat nooit verstuurd was is er nog
  await a.evaluate(async id => { const w = await DB.get(id); w.days[2].dishes.push({ id: 'rc' }); await DB.put(w); await DB.remove(id); await Omgeving.sync(); await Omgeving.sync(); await Omgeving.restore(id); }, '__om-w-' + doc(22)); await sync(a, b);
  for (const p of [a, b]) expect(await namen(p, doc(22))).toBe('Lasagne|Curry|Curry|||||');
});

test('weggehaald: een toestel dat achterliep krijgt dezelfde kopie als je andere toestel', async ({ browser }) => {
  const [a, b] = await samen(browser); const c = await telefoon(browser, b.u);
  await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await maakWeek(a, doc(23), [[{ id: 'ra' }]]); await sync(a, b, c);
  await wijzig(a, doc(23), w => { w.days[2].dishes.push({ id: 'rc' }); }); await sync(a, b);   // c heeft dit nog niet gezien
  await a.evaluate(id => Omgeving.kick(id), b.u.id);
  await sync(c); await c.evaluate(() => Sync.syncFresh()); await sync(b);
  for (const p of [b, c, b, c]) await p.evaluate(() => Sync.syncFresh());
  const week = p => p.evaluate(async () => (await Weeks.all()).map(w => w.days.map(d => d.dishes.length).join('')));
  expect(await week(b)).toEqual(['1010000']); expect(await week(c)).toEqual(['1010000']);
});

test('onverstuurd werk blijft als de ander de week verwijdert en zelf terughaalt', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await maakWeek(a, doc(24), [[{ id: 'ra' }]]); await sync(a, b);
  await a.evaluate(() => { window.echt = window.fetch; window.fetch = () => Promise.reject(new TypeError('offline')); });
  await wijzig(a, doc(24), w => { w.days[1].dishes.push({ id: 'rc' }); }); await b.evaluate(id => DB.remove(id), '__om-w-' + doc(24)); await sync(b);
  await a.evaluate(() => { window.fetch = echt; }); await sync(a); expect(await namen(a, doc(24))).toBe(null);
  await b.evaluate(id => Omgeving.restore(id), '__om-w-' + doc(24)); await sync(a, b);
  for (const p of [a, b]) expect(await namen(p, doc(24))).toBe('Lasagne|Curry||||||');
});

test('server teruggezet naar een oudere back-up, en een recept met rare inhoud', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry', { tags: 5 });
  await maakWeek(a, doc(25), [[{ id: 'ra' }]]); await sync(a, b);
  const T = ['', '_docs', '_recipes', '_uses']; for (const t of T) { S.sql(`DROP TABLE IF EXISTS bak_omg${t}`); S.sql(`CREATE TABLE bak_omg${t} AS SELECT * FROM recepten_omg${t}`); }
  await wijzig(a, doc(25), w => { w.days[1].dishes.push({ id: 'rc' }); }); await maakWeek(a, doc(26), [[{ id: 'rc' }]]); await sync(a, b); expect(await namen(b, doc(26))).toBe('Curry|||||||');
  expect(await b.evaluate(async () => (await DB.all()).find(r => r.title === 'Curry').tags)).toEqual([]);
  for (const t of T) { S.sql(`DELETE FROM recepten_omg${t}`); S.sql(`INSERT INTO recepten_omg${t} SELECT * FROM bak_omg${t}`); }
  await sync(a, b, a);
  expect(await namen(b, doc(26))).toBe('Curry|||||||');   // wat na de back-up kwam, gaat er opnieuw naartoe
  await wijzig(a, doc(25), w => { w.days[3].dishes.push({ id: 'ra' }); }); await sync(a, b);
  expect(await namen(b, doc(25))).toBe(await namen(a, doc(25))); expect((await namen(b, doc(25))).split('|')[3]).toBe('Lasagne');
  expect(a.fouten).toEqual([]); expect(b.fouten).toEqual([]);
});

test('server teruggezet naar een back-up: toestel en server zijn het daarna weer eens', async ({ browser }) => {
  const [a] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await maakWeek(a, doc(31), [[{ id: 'ra' }]]); await sync(a);
  const T = ['recepten_omg', 'recepten_omg_members', 'recepten_omg_docs', 'recepten_omg_recipes', 'recepten_omg_uses'];
  for (const t of T) { S.sql(`DROP TABLE IF EXISTS bk_${t}`); S.sql(`CREATE TABLE bk_${t} AS SELECT * FROM ${t}`); }
  await wijzig(a, doc(31), w => { w.days[1].dishes.push({ id: 'rc' }); }); await sync(a);   // na de back-up, en daarna kijkt dit toestel niet meer
  for (const t of T) { S.sql(`DELETE FROM ${t}`); S.sql(`INSERT INTO ${t} SELECT * FROM bk_${t}`); S.sql(`DROP TABLE bk_${t}`); }
  await sync(a, a);
  const server = JSON.parse(S.sql(`SELECT data FROM recepten_omg_docs WHERE doc_id = '${doc(31)}'`)[0].data);
  expect(await a.evaluate(async id => (await DB.get(id)).days.map(d => d.dishes.length).join(''), '__om-w-' + doc(31))).toBe(server.days.map(d => d.dishes.length).join(''));
  expect(await namen(a, doc(31))).toBe('Lasagne|Curry||||||');   // wat dit toestel nog had, blijft
});

test('server teruggezet terwijl een ander toestel alweer verder is', async ({ browser }) => {
  const [a, b] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await recept(a, 'rc', 'Curry'); await maakWeek(a, doc(32), [[{ id: 'ra' }]]); await sync(a, b);
  const T = ['', '_docs', '_recipes', '_uses']; for (const t of T) { S.sql(`DROP TABLE IF EXISTS bk_omg${t}`); S.sql(`CREATE TABLE bk_omg${t} AS SELECT * FROM recepten_omg${t}`); }
  await wijzig(a, doc(32), w => { w.days[1].dishes.push({ id: 'rc' }); }); await sync(a, b, a);
  for (const t of T) { S.sql(`DELETE FROM recepten_omg${t}`); S.sql(`INSERT INTO recepten_omg${t} SELECT * FROM bk_omg${t}`); S.sql(`DROP TABLE bk_omg${t}`); }
  const env = S.sql('SELECT id FROM recepten_omg')[0].id; await S.call('omg_put', { id: env, doc: doc(33), soort: 'week', rev: 0, data: { start: '2027-02-01', persons: 2, days: [], later: [] } }, b.u.token);   // een derde toestel zet iets nieuws neer
  await sync(a, b, a, b); const rev = await a.evaluate(() => Omgeving.env.rev);
  for (const p of [a, b]) { expect(await namen(p, doc(32))).toBe('Lasagne|Curry||||||'); expect(await namen(p, doc(33))).toBe('|||||||'); }
  await sync(a, b, a); expect(await a.evaluate(() => Omgeving.env.rev)).toBe(rev);
});

test('de server weet even van niets: het toestel gooit niets weg', async ({ browser }) => {
  const [a] = await samen(browser); await recept(a, 'ra', 'Lasagne'); await maakWeek(a, doc(34), [[{ id: 'ra' }]]); await sync(a);
  const M = S.sql('SELECT * FROM recepten_omg_members'); S.sql('DELETE FROM recepten_omg_members'); await sync(a, a);
  expect(await namen(a, doc(34))).toBe('Lasagne|||||||');
  for (const m of M) S.sql(`INSERT INTO recepten_omg_members (env_id, user_id, state, by_id, since) VALUES ('${m.env_id}', ${m.user_id}, ${m.state}, ${m.by_id}, ${m.since})`);
  await wijzig(a, doc(34), w => { w.days[1].dishes.push({ id: 'ra' }); }); await sync(a); expect(await a.evaluate(() => Omgeving.waiting())).toBe(0);
  // Na een dag nog steeds niets: dan een eigen kopie
  S.sql('DELETE FROM recepten_omg_members'); await sync(a); await a.evaluate(async () => { const e = await DB.get('__om-env'); await DB.rawPut({ ...e, lost: Date.now() - 2 * 864e5 }); }); await sync(a);
  expect(await a.evaluate(async () => [Omgeving.env, (await Weeks.all()).length])).toEqual([null, 1]);
});
