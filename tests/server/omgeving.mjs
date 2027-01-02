// Samen plannen (omgeving met weken, diners en boodschappenlijst) op de echte server: draait met `node server/omgeving.mjs` (zie start.mjs voor de database).
import { start } from './start.mjs';

const S = await start({ port: 8896 });
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FOUT'} ${name}`, cond ? '' : JSON.stringify(extra).slice(0, 900)); if (!cond) bad++; };
const hex = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAACXBIWXMAAA7EAAAOxAGVKw4bAAADrElEQVRIia1We1BMYRw9JhVatSgaWkzsahCqoa1IDGlQlgxiTVJpkhmvpNCINZpGJEOqGVPRGA3RyCPV5hWbwnhUY9KDFpuIkSGk+OPu3G7fvXt3b5y/zu+c8/t939397gPoK9y1cmYpKrIGkDrdmynuc7CleUjynl79UyADkPf0p9CFj1VPZ4tLtoYD0LUcpJWIghIjgzbFJBCK7sdLQ+GVLqX807LkcTSfF3PUyNoAtP4SQ5bPHZXC8RdPb2GKPc0HW7dQJD4klhYzkzsByK9G6etrolE84zZ6LzJkORw3finTJogNem6KTKP9NHyTxQAGdVwm9GCnJkJplg6kyOND1otHdxf7D+Gbu8t9gynLnzv928SNtks62GJJ4Gc87//MxBFM+H1XGc3cTKyZ0fRW8OiYFDNmKQ7Qn1JbhUk/yXyVp7D1isNmGrIiq8cJmyUIV3NEAL7UzRbUVeM7HMBFiU1a6yP+5GhbxhlM1Bh5GvCgOXAHsxz7tJEIaG7sZZa/dIzDkS776Oxezh4qdnSlSNusCNO3Un7Bni0uy/ALbVDG5QcA0KpEejVhSCsAlcaRZ9yV9DVssaRkGc3rzV5xNq7qXMI9MWDrF7Yoy66hiMeDXIoU3ksnMgVNE2m+PYh8BGX82Mm53LXYYRZuoRzGV68rnA1vUnQAJj2s4XQ5MfmOpSFL3Da+pxh6uJOw3U860fzAQCdwoWuhq+lbAXAg7R0p7XcuBZAkDWGnPTvl0ZeimMpUWS2zvC5yoIiLl7+yci3RHhx1KvXIAEH7E4zqvSP5A2FHffRMnV8OYKR3mY/oLG2nx7+nSKVESXRuKdsDoC21FUBeRDfTig6zIsKZkZYAZLUNVHlCcZEi4S8GkztSjOkGMNTsG1O0OM91DrlwtjmXWUbktlOk2Jz3nWgIFlbmPO6KJ7d53EaNli0mTWrhiB6M73WODkmSiIA6q4hQEgrq2XPs7v6pk1dT3ENTyw70wLY9EcBSG4P3H4HM0hEUWXxhF0XcPOI5k8u1cwAUFvUjjfYPOs6GmR3k5fYNeV11gfWeANRVk/WS+bqVzETj5QUAzpypoBXLNfoP488bKtR2zv9lH3ocbya/3KTbUgF4bk7OzooFUBWzmuluF+VQxCFrN0XOLVQuxaevNr3++08Z+meRYn0QLarCqgAo487/045vZlcZzTRI1TR3Kfci7ZYKvhuGB43WM3p4vrargnyJ0dji681t3Jr7QRoe3bflBeF+zmsAfwGw5guyK0naSgAAAABJRU5ErkJggg==';
const call = (u, a, b = {}) => S.call(a, b, u.token);
const sync = async (u, id, rev = 0) => (await call(u, 'omg_sync', { id, rev })).data;
const week = (rs = [], more = {}) => ({ start: '2027-01-04', persons: 4, days: Array.from({ length: 7 }, (_, i) => ({ id: `dag${i}`, persons: 4, dishes: rs[i] ? [{ r: rs[i] }] : [] })), later: [], ...more });
const n = q => Number(S.sql(q)[0].n);
const SECRET = 'geheim-notitie-123';

try {
  const coen = S.admin, bram = await S.user('Bram'), els = await S.user('Els'), dirk = await S.user('Dirk'), vreemd = await S.user('Vreemd');
  const know = async (a, b) => { const c = (await call(a, 'invite_create')).data.code; await call(b, 'invite_accept', { code: c }); };
  for (const p of [bram, els, dirk]) await know(coen, p);
  await know(bram, els);
  const E = hex();

  // Beginnen en vragen
  ok('zonder inloggen niets', (await S.call('omg_sync', {})).status === 401 && (await S.call('omg_create', { id: hex() })).status === 401);
  ok('proef: alleen de beheerder begint', (await call(bram, 'omg_create', { id: hex() })).status === 403 && (await sync(bram)).can === false);
  ok('beginnen met een naam', (await call(coen, 'omg_create', { id: E, name: '  La Famiglia   Rossi ' })).status === 200);
  ok('dubbel verzoek blijft één omgeving', (await call(coen, 'omg_create', { id: E, name: 'x' })).status === 200 && n('SELECT COUNT(*) n FROM recepten_omg') === 1);
  ok('geen tweede omgeving', (await call(coen, 'omg_create', { id: hex() })).status === 409);
  let s = await sync(coen);
  ok('stand voor de maker', s.env.name === 'La Famiglia Rossi' && s.env.owner === coen.id && s.env.members.length === 1 && s.env.list === null && s.can === true, s);
  ok('onbekende vragen kan niet', (await call(coen, 'omg_invite', { users: [vreemd.id] })).status === 400);
  ok('niet-lid kan niet vragen', (await call(bram, 'omg_invite', { users: [els.id] })).status === 403);
  ok('Bram vragen', (await call(coen, 'omg_invite', { users: [bram.id] })).data.asked?.join() === 'Bram');
  ok('nog een keer vragen verandert niets', (await call(coen, 'omg_invite', { users: [bram.id] })).data.asked?.length === 0);
  s = await sync(coen); ok('nog geen antwoord', s.env.members.find(m => m.id === bram.id)?.asked === true && s.env.list === null, s.env);

  // Recept en week vóór het meedoen
  const rec = (u, src, title, v = 1, more = {}) => call(u, 'omg_recipe', { src, v, soort: 'recept', recipe: { id: src, title, ingredients: '1 ui', photo: PNG, notes: SECRET, favorite: true, links: ['x'], shared: true, fromUser: 'Iemand', ...more } });
  const lasagne = (await rec(coen, 'x1', 'Lasagne')).data.r;
  ok('recept krijgt een eigen nummer', /^[a-f0-9]{24}$/.test(lasagne));
  const W = hex();
  let p = (await call(coen, 'omg_put', { doc: W, soort: 'week', rev: 0, data: week([lasagne]) })).data;
  ok('week bewaren', p.ok && p.rev > 0, p);
  const asked = (await sync(bram));
  ok('gevraagd: alleen naam, wie en aantallen', asked.env === null && !asked.docs && asked.invited[0].name === 'La Famiglia Rossi' && asked.invited[0].by === 'Coen' && asked.invited[0].weeks === 1 && asked.invited[0].members.join() === 'Coen' && !JSON.stringify(asked).includes('Lasagne'), asked);
  ok('gevraagd: nog niets lezen of wijzigen', (await call(bram, 'omg_recipe_get', { rs: [lasagne] })).data.recipes.length === 0 && (await call(bram, 'omg_put', { doc: W, soort: 'week', rev: p.rev, data: week() })).status === 403 && (await call(bram, 'omg_delete', { doc: W })).status === 403 && (await call(bram, 'omg_name', { name: 'x' })).status === 403);
  ok('ander kan niet namens Bram antwoorden', (await call(els, 'omg_answer', { id: E, yes: true })).status === 410);

  // Weigeren, opnieuw vragen, meedoen
  await call(bram, 'omg_answer', { id: E, yes: false }); s = await sync(coen);
  ok('nee: vraag is weg', s.env.members.length === 1 && (await sync(bram)).invited.length === 0);
  ok('na nee niet alsnog mee', (await call(bram, 'omg_answer', { id: E, yes: true })).status === 410);
  await call(coen, 'omg_invite', { users: [bram.id] });
  ok('meedoen, ook als het antwoord dubbel aankomt', (await call(bram, 'omg_answer', { id: E, yes: true })).data.id === E && (await call(bram, 'omg_answer', { id: E, yes: true })).status === 200 && (await call(bram, 'omg_answer', { id: E, yes: false })).status === 200);
  let b = await sync(bram);
  ok('Bram ziet de week', b.env.members.length === 2 && b.docs.length === 1 && b.docs[0].data.days[0].dishes[0].r === lasagne && b.docs[0].made === coen.id, b);
  ok('Bram ziet het recept zonder herkomst', b.recipes[0].title === 'Lasagne' && !('src' in b.recipes[0]) && (await sync(coen)).recipes[0].src === 'x1');
  let got = (await call(bram, 'omg_recipe_get', { rs: [lasagne, hex()] })).data.recipes;
  ok('recept lezen met foto', got.length === 1 && got[0].recipe.title === 'Lasagne' && got[0].recipe.photo.startsWith('data:image/png'), got);
  ok('notities en eigen velden gaan niet mee', !JSON.stringify(got).includes(SECRET) && !['notes', 'favorite', 'links', 'shared', 'fromUser', 'id'].some(k => k in got[0].recipe) && n(`SELECT COUNT(*) n FROM recepten_omg_recipes WHERE data LIKE '%${SECRET}%'`) === 0);

  // Boodschappenlijst hoort er vanzelf bij
  const list = b.env.list, lists = async u => (await call(u, 'samen_sync', { lists: [] })).data;
  ok('gedeelde boodschappenlijst is er vanzelf', /^[a-f0-9]{24}$/.test(list) && (await lists(coen)).lists[0].id === list && (await lists(bram)).lists[0].name === 'La Famiglia Rossi' && (await lists(bram)).lists[0].members.length === 2, await lists(bram));
  ok('bij die lijst zelf stoppen of vragen kan niet', (await call(bram, 'samen_leave', { list })).status === 400 && (await call(coen, 'samen_leave', { list, user: bram.id })).status === 400 && (await call(coen, 'invite_create', { list })).status === 400);
  ok('boodschap komt bij de ander', (await call(coen, 'samen_sync', { lists: [{ id: list, dev: 'aabbccddee', rev: 0, ops: [{ n: 1, t: 'add', id: 'm1', i: { name: 'Melk', qty: 1 }, p: 1024 }] }] })).status === 200 && (await lists(bram)).lists[0].items[0].name === 'Melk');

  // Naam
  await call(bram, 'omg_name', { name: 'Thuis <b>&' }); s = await sync(coen);
  ok('iedereen mag de naam wijzigen, de lijst heet mee', s.env.name === 'Thuis <b>&' && (await lists(coen)).lists[0].name === 'Thuis <b>&', s.env);
  S.sql(`UPDATE recepten_samen_lists SET name = 'Eigen naam' WHERE id = '${list}'`);
  await call(bram, 'omg_name', { name: 'x'.repeat(90) });
  ok('lange naam wordt ingekort, een eigen lijstnaam blijft', (await sync(coen)).env.name.length === 40 && (await lists(coen)).lists[0].name === 'Eigen naam');
  await call(coen, 'omg_name', { name: '' }); ok('naam mag leeg', (await sync(coen)).env.name === '');

  // Tegelijk wijzigen
  s = await sync(coen); const rev = s.docs.find(d => d.id === W).rev;
  const pizza = (await call(bram, 'omg_recipe', { src: 'dish-1', v: 1, soort: 'los', recipe: { title: 'Pizza', photo: PNG, notes: SECRET } })).data.r;
  const two = await Promise.all([call(coen, 'omg_put', { doc: W, soort: 'week', rev, data: week([lasagne, lasagne]) }), call(bram, 'omg_put', { doc: W, soort: 'week', rev, data: week([lasagne, null, pizza]) })]);
  ok('tegelijk: één wint, de ander krijgt de nieuwste', two.filter(x => x.data.ok).length === 1 && two.filter(x => x.data.conflict && x.data.doc.data.days).length === 1, two.map(x => x.data));
  const now = (await sync(coen)).docs.find(d => d.id === W);
  ok('zelfde inhoud opnieuw sturen geeft geen nieuw nummer', (await call(coen, 'omg_put', { doc: W, soort: 'week', rev: now.rev, data: now.data })).data.rev === now.rev);
  ok('zonder iets nieuws een klein antwoord', await (async () => { const e = (await sync(coen)).env, x = await sync(coen, E, e.rev); return x.docs.length === 0 && x.recipes.length === 0 && x.env.rev === e.rev && !x.env.full; })());
  p = (await call(bram, 'omg_put', { doc: W, soort: 'week', rev: now.rev, data: week([lasagne, null, pizza], { later: [{ r: pizza, shop: coen.id }], x: 'nieuw veld', raar: { a: 1 } }) })).data;
  s = await sync(coen, E, now.rev); const d = s.docs[0].data;
  ok('alleen wat nieuw is, met later en merkje', s.docs.length === 1 && d.later[0].shop === coen.id && d.x === 'nieuw veld' && !('raar' in d) && s.docs[0].by === bram.id, s.docs);
  ok('onbekend recept: eerst sturen', (await call(coen, 'omg_put', { doc: W, soort: 'week', rev: p.rev, data: week([hex()]) })).data.need?.length === 1);

  // Vreemde inhoud
  const badW = await call(coen, 'omg_put', { doc: hex(), soort: 'week', rev: 0, data: { start: '2027-02-31' } });
  ok('onmogelijke datum, soort of id geweigerd', badW.status === 400 && (await call(coen, 'omg_put', { doc: hex(), soort: 'feest', rev: 0, data: week() })).status === 400 && (await call(coen, 'omg_put', { doc: '../x', soort: 'week', rev: 0, data: week() })).status === 400);
  const odd = hex(); await call(coen, 'omg_put', { doc: odd, soort: 'week', rev: 0, data: { start: '2027-03-01', persons: 'veel', days: [{ id: '<img>', persons: 9999, dishes: 'x' }, null, 7], later: { a: 1 } } });
  const o = (await sync(coen)).docs.find(x => x.id === odd).data;
  ok('rare week wordt netjes', o.days.length === 7 && o.persons === 4 && o.days[0].persons === 99 && /^[\w-]+$/.test(o.days[0].id) && new Set(o.days.map(x => x.id)).size === 7 && o.later.length === 0, o);
  ok('een document verandert niet van soort', (await call(coen, 'omg_put', { doc: odd, soort: 'diner', rev: 1, data: { title: 'x' } })).status === 400);

  // Diner
  const K = hex(), diner = { title: 'Kerst', kind: 'kerst', date: '2027-12-25', persons: 8, auto: false, courses: ['Voorgerecht', 'Hoofdgerecht', 'Voorgerecht'], dishes: [{ r: lasagne, course: 'Hoofdgerecht' }, { r: lasagne, course: 'Voorgerecht' }, { r: lasagne, course: 'Voorgerecht' }], plan: { time: '19:00', cooks: 2, notes: 'Oom komt later\nEn tante ook', guests: '99:99' } };
  p = (await call(bram, 'omg_put', { doc: K, soort: 'diner', rev: 0, data: diner })).data; s = (await sync(coen)).docs.find(x => x.id === K);
  ok('diner met gangen en kookplanning', p.ok && s.soort === 'diner' && s.data.courses.length === 2 && s.data.dishes.length === 2 && s.data.plan.time === '19:00' && s.data.plan.cooks === 2 && s.data.plan.notes.includes('\n') && !('guests' in s.data.plan) && s.data.persons === 8, s);
  const leeg = hex(); await call(bram, 'omg_put', { doc: leeg, soort: 'diner', rev: 0, data: { title: '', date: '' } });
  ok('leeg diner mag', JSON.stringify((await sync(coen)).docs.find(x => x.id === leeg).data.plan) === '{}');

  // Recept van een ander bijwerken kan niet; nieuwere versie alleen omhoog
  const other = (await rec(bram, 'x1', 'Nep-lasagne', 99)).data.r;
  ok('zelfde nummer bij een ander is een ander recept', other !== lasagne && (await call(bram, 'omg_recipe_get', { rs: [lasagne] })).data.recipes[0].recipe.title === 'Lasagne');
  ok('recept dat nergens in staat is niet te lezen', (await call(coen, 'omg_recipe_get', { rs: [other] })).data.recipes.length === 0);
  await rec(coen, 'x1', 'Lasagne 5', 5); await rec(coen, 'x1', 'Oude lasagne', 3);
  ok('recept beweegt mee, een ouder toestel zet niets terug', (await call(bram, 'omg_recipe_get', { rs: [lasagne] })).data.recipes[0].recipe.title === 'Lasagne 5');
  ok('te groot recept geweigerd', (await rec(coen, 'groot', 'Groot', 1, { ingredients: 'x'.repeat(1600 * 1024) })).status === 413);
  ok('nepfoto gaat eruit', await (async () => { const r = (await rec(coen, 'nep', 'Nep', 1, { photo: 'https://kwaad.nl/x.png' })).data.r; return JSON.parse(S.sql(`SELECT data FROM recepten_omg_recipes WHERE r = '${r}'`)[0].data).photo === ''; })());

  // Verwijderen, terughalen, privé
  await call(bram, 'omg_delete', { doc: K }); s = (await sync(coen)).docs.find(x => x.id === K);
  ok('verwijderd voor iedereen, nog terug te halen', s.del === true && s.by === bram.id && s.data.title === 'Kerst', s);
  ok('wijzigen terwijl het weg is: melding', (await call(coen, 'omg_put', { doc: K, soort: 'diner', rev: p.rev, data: diner })).data.gone === true);
  ok('terughalen', (await call(coen, 'omg_restore', { doc: K })).data.ok && !(await sync(bram)).docs.find(x => x.id === K).del);
  ok('alleen de maker houdt het voor zichzelf', (await call(coen, 'omg_delete', { doc: K, private: true })).status === 403);
  const before = (await sync(coen)).env.rev;
  await call(bram, 'omg_delete', { doc: K, private: true }); s = (await sync(coen, E, before)).docs.find(x => x.id === K);
  ok('privé: er blijft niets van over', s.del === true && !('data' in s) && n(`SELECT COUNT(*) n FROM recepten_omg_docs WHERE doc_id = '${K}' AND data <> ''`) === 0 && (await call(coen, 'omg_restore', { doc: K })).status === 410, s);
  ok('en een nieuw toestel hoort er niets van', !(await sync(coen)).docs.some(x => x.id === K));
  await call(coen, 'omg_delete', { doc: odd }); S.sql(`UPDATE recepten_omg_docs SET updated_at = 1 WHERE doc_id = '${odd}'`); S.sql(`UPDATE recepten_omg_recipes SET updated_at = 1 WHERE r = '${other}'`);
  S.sql(`UPDATE recepten_omg_recipes SET used = '2020-01-01' WHERE r = '${lasagne}'`);
  await call(coen, 'omg_put', { doc: hex(), soort: 'week', rev: 0, data: week() });
  ok('opruimen: na 30 dagen leeg, ongebruikt recept weg, oude foto weg', (await call(coen, 'omg_restore', { doc: odd })).status === 410 && n(`SELECT COUNT(*) n FROM recepten_omg_recipes WHERE r = '${other}'`) === 0 && n(`SELECT v n FROM recepten_omg_recipes WHERE r = '${lasagne}'`) === 0 && !S.sql(`SELECT data FROM recepten_omg_recipes WHERE r = '${lasagne}'`)[0].data.includes('photo'));
  await rec(coen, 'x1', 'Lasagne 5', 5);
  ok('opnieuw sturen zet de foto terug', (await call(bram, 'omg_recipe_get', { rs: [lasagne] })).data.recipes[0].recipe.photo.length > 50);

  // Gewone back-up neemt niets van samen plannen aan
  await call(coen, 'put', { rows: [{ id: '__om-w-x', data: { a: 1 }, updated_at: 5 }, { id: 'gewoon', data: { title: 'Gewoon' }, updated_at: 5 }] });
  ok('back-up slaat __om- over', n("SELECT COUNT(*) n FROM recepten WHERE id LIKE '\\_\\_om-%'") === 0 && n("SELECT COUNT(*) n FROM recepten WHERE id = 'gewoon'") === 1);

  // Derde persoon
  ok('alleen de maker vraagt', (await call(bram, 'omg_invite', { users: [els.id] })).status === 403);
  await call(coen, 'omg_invite', { users: [els.id, dirk.id] }); await call(coen, 'omg_leave', { user: dirk.id });
  ok('vraag intrekken', (await sync(dirk)).invited.length === 0 && (await call(dirk, 'omg_answer', { id: E, yes: true })).status === 410);
  await call(els, 'omg_answer', { id: E, yes: true });
  ok('Els doet mee, ook met de lijst', (await sync(els)).docs.length > 0 && (await lists(els)).lists[0].id === list && (await lists(coen)).lists[0].members.length === 3);

  // Al samen met iemand anders
  S.sql("INSERT INTO recepten_kv (k, v) VALUES ('omg_open', '1')"); const E2 = hex();
  ok('open voor iedereen: Dirk begint zelf', (await call(dirk, 'omg_create', { id: E2 })).status === 200);
  await call(coen, 'omg_invite', { users: [dirk.id] });
  ok('eerst stoppen, nooit vanzelf overstappen', (await call(dirk, 'omg_answer', { id: E, yes: true })).status === 409);
  await call(dirk, 'omg_leave', { id: E2 });
  ok('na stoppen wel; de lege omgeving is weg', (await call(dirk, 'omg_answer', { id: E, yes: true })).status === 200 && n('SELECT COUNT(*) n FROM recepten_omg') === 1);
  const E3 = hex(), race = await Promise.all([call(vreemd, 'omg_create', { id: E3 }), call(vreemd, 'omg_create', { id: hex() }), call(vreemd, 'omg_create', { id: hex() })]);
  ok('drie keer tegelijk beginnen: één omgeving', race.filter(x => x.status === 200).length === 1 && n(`SELECT COUNT(*) n FROM recepten_omg_members WHERE user_id = ${vreemd.id} AND state = 1`) === 1, race);

  // Weghalen en stoppen
  ok('alleen de maker haalt weg', (await call(bram, 'omg_leave', { user: els.id })).status === 403);
  await call(coen, 'omg_leave', { user: els.id }); s = await sync(els);
  ok('weggehaald: ziet niets meer, weet het wel', s.env === null && !s.docs && s.removed[0].id === E && s.removed[0].self === false && s.removed[0].by === 'Coen' && (await call(els, 'omg_recipe_get', { rs: [lasagne] })).data.recipes.length === 0 && (await call(els, 'omg_put', { doc: W, soort: 'week', rev: 1, data: week() })).status === 403, s);
  ok('en is van de boodschappenlijst af', (await lists(els)).removed[0].id === list && (await lists(els)).lists.length === 0);
  await call(coen, 'omg_leave'); s = await sync(bram);
  ok('maker stopt: Bram wordt maker, alles blijft', s.env.owner === bram.id && s.docs.some(x => x.id === W) && (await sync(coen)).removed[0].self === true);
  ok('recept van wie stopte blijft leesbaar', (await call(bram, 'omg_recipe_get', { rs: [lasagne] })).data.recipes[0].recipe.title === 'Lasagne 5');
  await call(bram, 'omg_invite', { users: [coen.id] }); await call(coen, 'omg_answer', { id: E, yes: true }); s = await sync(coen);
  ok('opnieuw meedoen', s.env.id === E && s.removed.length === 0 && (await lists(coen)).lists[0]?.id === list, s.removed);

  // Account verwijderd: van diens recepten alleen de naam
  await call(bram, 'omg_leave', { user: dirk.id });
  const pr = (await sync(coen)).docs.find(x => x.id === W);
  await call(coen, 'omg_put', { doc: W, soort: 'week', rev: pr.rev, data: week([lasagne, pizza]) });
  await call(coen, 'user_delete', { id: bram.id }); s = await sync(coen); got = (await call(coen, 'omg_recipe_get', { rs: [pizza] })).data.recipes;
  ok('account weg: maker schuift door, alleen de naam blijft', s.env.owner === coen.id && s.env.members.length === 1 && JSON.stringify(got[0].recipe) === '{"title":"Pizza"}' && n(`SELECT COUNT(*) n FROM recepten_omg_recipes WHERE owner_id = ${bram.id}`) === 0 && n(`SELECT COUNT(*) n FROM recepten_omg_docs WHERE created_by = ${bram.id} OR changed_by = ${bram.id}`) === 0, { s: s.env, got });

  // Bestaande gedeelde lijst wordt hergebruikt
  await call(coen, 'omg_leave'); ok('laatste stopt: alles van de server', n('SELECT COUNT(*) n FROM recepten_omg_docs') === 0 && n('SELECT COUNT(*) n FROM recepten_omg_recipes') === 0 && n('SELECT COUNT(*) n FROM recepten_omg_uses') === 0);
  const L = hex(); let E4 = hex(); await call(coen, 'samen_create', { id: L, name: 'Huis' }); await call(els, 'invite_accept', { code: (await call(coen, 'invite_create', { list: L })).data.code });
  await call(coen, 'omg_create', { id: E4, name: 'Nieuw' }); await call(coen, 'omg_invite', { users: [els.id] }); await call(els, 'omg_answer', { id: E4, yes: true });
  ok('hadden jullie al een lijst samen, dan wordt het die', (await sync(els)).env.list === L && S.sql(`SELECT name FROM recepten_samen_lists WHERE id = '${L}'`)[0].name === 'Huis');

  // De lijst is van iemand anders dan de omgeving: na weghalen heeft die er niets meer over te zeggen
  await call(els, 'omg_leave'); await call(coen, 'omg_leave');
  const eva = await S.user('Eva'), H = hex(), E5 = hex(), L2 = hex(); await know(coen, eva);
  S.sql(`UPDATE recepten_users SET is_admin = 1 WHERE id = ${eva.id}`);   // mag een lijst beginnen
  await call(eva, 'samen_create', { id: L2, name: 'Van Eva' }); await call(coen, 'invite_accept', { code: (await call(eva, 'invite_create', { list: L2 })).data.code });
  const oud = (await call(eva, 'invite_create', { list: L2 })).data.code;
  await call(coen, 'omg_create', { id: E5, name: 'Vijf' }); await call(coen, 'omg_invite', { users: [eva.id] }); await call(eva, 'omg_answer', { id: E5, yes: true });
  ok('lijst van een ander overgenomen', (await sync(coen)).env.list === L2 && !!oud);
  ok('oude uitnodiging voor de lijst werkt niet meer', (await call(vreemd, 'invite_accept', { code: oud })).status === 410 && (await lists(vreemd)).lists.length === 0);
  // Verrassing: weg is weg, ook het recept
  const taart = (await rec(coen, 'vt', 'Verrassingstaart')).data.r;
  ok('recept dat nergens in staat blijft onbekend voor de ander', !JSON.stringify(await sync(eva)).includes('Verrassing') && JSON.stringify(await sync(coen)).includes('Verrassing'));
  const voor = (await sync(eva)).env.rev; await call(coen, 'omg_put', { doc: H, soort: 'week', rev: 0, data: week([taart]) });
  ok('gepland: nu wel', (await sync(eva, E5, voor)).recipes[0]?.title === 'Verrassingstaart');
  await call(coen, 'omg_delete', { doc: H, private: true });
  ok('voor jezelf gehouden: ook het recept is weg', !JSON.stringify(await sync(eva)).includes('Verrassing') && (await call(eva, 'omg_put', { doc: hex(), soort: 'week', rev: 0, data: week([taart]) })).data.need?.[0] === taart && n(`SELECT COUNT(*) n FROM recepten_omg_recipes WHERE env_id = '${E5}'`) === 0);
  await call(coen, 'omg_leave', { user: eva.id });
  ok('weggehaald: maakt geen uitnodiging meer voor de lijst', (await call(eva, 'invite_create', { list: L2 })).status === 403 && Number(S.sql(`SELECT owner_id n FROM recepten_samen_lists WHERE id = '${L2}'`)[0].n) === coen.id);
  // Opruimen vanuit de cronjob, ook als niemand iets nieuws maakt
  const D = hex(); await call(coen, 'omg_put', { doc: D, soort: 'week', rev: 0, data: week() }); await call(coen, 'omg_delete', { doc: D });
  S.sql(`UPDATE recepten_omg_docs SET updated_at = 1 WHERE doc_id = '${D}'`);
  const { spawn } = await import('node:child_process'); const cron = spawn('php', [`${S.dir}/cron.php`, '30'], { stdio: 'ignore' });
  for (let i = 0; i < 40 && S.sql(`SELECT data FROM recepten_omg_docs WHERE doc_id = '${D}'`)[0].data !== ''; i++) await new Promise(f => setTimeout(f, 250));
  cron.kill(); ok('na 30 dagen echt leeg via de cronjob', S.sql(`SELECT data FROM recepten_omg_docs WHERE doc_id = '${D}'`)[0].data === '');
  await call(coen, 'omg_leave'); E4 = hex();
  await call(coen, 'omg_create', { id: E4, name: 'Nieuw' }); await call(coen, 'omg_invite', { users: [els.id] }); await call(els, 'omg_answer', { id: E4, yes: true });

  // Veel documenten in stukken, grenzen, noodrem
  const base = Number((await sync(coen)).env.rev);
  S.sql(`INSERT INTO recepten_omg_docs (env_id, doc_id, soort, data, rev, updated_at) SELECT '${E4}', LPAD(HEX(seq), 24, '0'), 'week', '${JSON.stringify(week())}', ${base} + seq, 1 FROM seq_1_to_250`);
  S.sql(`UPDATE recepten_omg SET rev = ${base + 250} WHERE id = '${E4}'`);
  let r2 = 0, seen = new Set(), rounds = 0, x; do { x = await sync(els, E4, r2); x.docs.forEach(y => seen.add(y.id)); r2 = x.env.rev; rounds++; } while (x.env.more && rounds < 9);
  ok('250 weken in drie keer', seen.size === 250 && rounds === 3, { n: seen.size, rounds });
  ok('server met een lager nummer: alles opnieuw', (await sync(els, E4, 9e15)).env.full === true);
  S.sql(`INSERT INTO recepten_omg_docs (env_id, doc_id, soort, data, rev, updated_at) SELECT '${E4}', LPAD(HEX(seq), 24, 'f'), 'week', '{}', 1, 1 FROM seq_1_to_150`);
  ok('hooguit 400 weken en diners', (await call(coen, 'omg_put', { doc: hex(), soort: 'week', rev: 0, data: week() })).status === 400);
  S.sql("INSERT INTO recepten_kv (k, v) VALUES ('omg_uit', '1')");
  x = await sync(coen); ok('noodrem', x.off === true && x.env === null && x.removed.length === 0 && (await call(coen, 'omg_put', { doc: hex(), soort: 'week', rev: 0, data: week() })).status === 503 && (await call(coen, 'omg_leave')).status === 503);
  S.sql("DELETE FROM recepten_kv WHERE k = 'omg_uit'");
  ok('Engels', (await fetch(`${S.url}?action=omg_answer&lang=en`, { method: 'POST', headers: { 'X-Token': coen.token }, body: JSON.stringify({ id: hex(), yes: true }) }).then(r => r.json())).error === 'This invitation is no longer there.');

  // Chef-kok, Sous-chef en Apprenti
  const [chef, an, bo, cas, neef] = await Promise.all(['Chef', 'An', 'Bo', 'Cas', 'Neef'].map(x => S.user(x))), R1 = hex(); await know(chef, an); await know(chef, bo); await know(chef, cas); await know(an, neef);
  const mee = async (door, wie) => { await call(door, 'omg_invite', { users: [wie.id] }); return call(wie, 'omg_answer', { id: R1, yes: true }); };
  const sous = (door, wie, on = true, id = R1) => call(door, 'omg_sous', { id, user: wie.id, on }).then(r => r.status), weg = (door, wie) => call(door, 'omg_leave', { user: wie.id }).then(r => r.status);
  const rol = async door => Object.fromEntries((await sync(door)).env.members.map(m => [m.name, m.role || (m.asked ? 'asked' : 'apprenti')]));
  await call(chef, 'omg_create', { id: R1 }); await mee(chef, an); await mee(chef, bo); await call(chef, 'omg_invite', { users: [cas.id] });
  S.sql('ALTER TABLE recepten_omg_members DROP COLUMN sous');   // een database van voor v1.98.0
  ok('bestaande omgeving: wie begon is Chef-kok, de rest Apprenti', JSON.stringify(await rol(bo)) === JSON.stringify({ Chef: 'chef', An: 'apprenti', Bo: 'apprenti', Cas: 'asked' }), await rol(bo));
  ok('Apprenti en buitenstaander maken niemand Sous-chef, ook zichzelf niet', await sous(an, an) === 403 && await sous(an, bo) === 403 && await sous(cas, an) === 403 && await sous(neef, an) === 403 && await sous(chef, an, true, hex()) === 403);
  ok('wie nog geen antwoord gaf of niet meedoet, kan het niet worden', await sous(chef, cas) === 400 && await sous(chef, neef) === 400);
  ok('Chef-kok maakt Sous-chef, ook dubbel', await sous(chef, an) === 200 && await sous(chef, an) === 200 && (await rol(bo)).An === 'sous');
  ok('Sous-chef trekt een vraag in en vraagt uit de eigen brigade', await weg(an, cas) === 200 && (await call(an, 'omg_invite', { users: [neef.id] })).data.asked?.[0] === 'Neef' && (await call(neef, 'omg_answer', { id: R1, yes: true })).status === 200);
  ok('Sous-chef maakt Sous-chef, maar neemt het niet af', await sous(an, bo) === 200 && await sous(an, bo, false) === 403 && await sous(bo, an, false) === 403);
  ok('Chef-kok is beschermd', await weg(an, chef) === 403 && await sous(an, chef, false) === 403 && await sous(chef, chef, false) === 400 && await sous(chef, chef) === 400 && (await rol(an)).Chef === 'chef');
  ok('Sous-chef haalt geen Sous-chef weg, wel een Apprenti', await weg(an, bo) === 403 && await weg(an, neef) === 200 && !('Neef' in await rol(an)));
  ok('afgenomen of zelf gestopt: geen rechten meer', await sous(chef, an, false) === 200 && (await call(an, 'omg_invite', { users: [neef.id] })).status === 403 && await sous(bo, bo, false) === 200 && await weg(bo, an) === 403);
  await sous(chef, bo); await weg(chef, bo); await mee(chef, bo); ok('weg en weer terug: gewoon Apprenti', (await rol(chef)).Bo === 'apprenti');
  await sous(chef, bo); await call(chef, 'omg_leave'); let na = await rol(an);
  ok('Chef-kok stopt: een Sous-chef gaat voor op wie langer meedoet', na.Bo === 'chef' && na.An === 'apprenti' && n(`SELECT SUM(sous) n FROM recepten_omg_members WHERE env_id = '${R1}'`) === 0, na);
  await mee(bo, chef); await sous(bo, chef); await call(coen, 'user_delete', { id: bo.id }); na = await rol(an);
  ok('account van de Chef-kok weg: Sous-chef volgt op', na.Chef === 'chef' && na.An === 'apprenti', na);
  await sous(chef, an); const bots = await Promise.all([weg(chef, an), call(an, 'omg_invite', { users: [neef.id] }).then(r => r.status)]);
  ok('tegelijk weghalen en vragen: daarna heeft die niets meer te zeggen', bots[0] === 200 && [200, 403].includes(bots[1]) && (await call(an, 'omg_invite', { users: [neef.id] })).status === 403, bots);

  ok('geen waarschuwingen van PHP', S.phpErrors().length === 0, S.phpErrors().slice(0, 5));
} catch (e) { bad++; console.error(e); } finally { S.stop(); }
console.log(bad ? `\n${bad} fout` : '\nAlles goed');
process.exit(bad ? 1 : 0);
