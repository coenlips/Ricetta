// Standaard delen met je brigade op de echte server: draait met `node server/delen.mjs` (zie start.mjs voor de database).
import { execFileSync } from 'node:child_process';
import { start } from './start.mjs';

const S = await start({ port: Number(process.env.TEST_PORT) || 8896 });
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FOUT'} ${name}`, cond ? '' : JSON.stringify(extra).slice(0, 900)); if (!cond) bad++; };
const call = (u, a, b = {}) => S.call(a, b, u.token);
const link = (a, b) => S.sql(`INSERT INTO recepten_contacts (user_id, contact_id, created_at) VALUES (${a.id}, ${b.id}, 1), (${b.id}, ${a.id}, 1)`);
const unlink = (a, b) => S.sql(`DELETE FROM recepten_contacts WHERE (user_id = ${a.id} AND contact_id = ${b.id}) OR (user_id = ${b.id} AND contact_id = ${a.id})`);
const vis = u => S.sql(`SELECT book_vis v FROM recepten_users WHERE id = ${u.id}`)[0].v;
const share = async u => (await call(u, 'share_get', { brigade: true })).data;
const sees = async (a, b) => (await call(a, 'book', { owner: b.id })).status === 200;
const books = async u => (await call(u, 'books')).data.map(b => b.id ?? b.owner?.id).sort();
const foto = `data:image/jpeg;base64,${execFileSync('php', ['-r', 'ob_start(); imagejpeg(imagecreatetruecolor(40, 30)); echo base64_encode(ob_get_clean());'])}`;

try {
  const coen = S.admin;
  const [ann, bas, cas, dia] = [await S.user('Ann'), await S.user('Bas'), await S.user('Cas'), await S.user('Dia')];
  const row = (id, title, shared, more = {}) => ({ id, updated_at: 5, data: { title, shared, photo: foto, thumb: foto, thumbS: foto, notes: 'Extra zout', fromUser: 'Geheim', ...more } });
  await call(ann, 'put', { rows: [row('soep', 'Soep', true), row('geheim', 'Geheime taart', false)] });

  // Nieuw account
  ok('nieuw account deelt met de hele brigade en krijgt geen kaartje', vis(ann) === 'brigade' && (await share(ann)).visibility === 'brigade' && (await share(ann)).brigade === true && (await call(ann, 'connect_list')).data.tellShare === false);
  ok('een vreemde ziet niets', !(await sees(bas, ann)) && !(await books(bas)).includes(ann.id));
  link(ann, bas);
  const book = (await call(bas, 'book', { owner: ann.id })).data;
  ok('brigadelid ziet alleen het gedeelde recept', JSON.stringify(book).includes('Soep') && !JSON.stringify(book).includes('Geheim'), book);
  ok('en het kookboek staat in de lijst, bij een ander niet', (await books(bas)).includes(ann.id) && !(await books(cas)).includes(ann.id), await books(bas));
  const full = await call(bas, 'book_recipe', { owner: ann.id, id: 'soep' });
  ok('notities gaan mee, van wie je het kreeg niet', full.status === 200 && JSON.stringify(full.data).includes('Extra zout') && !JSON.stringify(full.data).includes('Geheim'), full);
  ok('privé recept is niet te openen', (await call(bas, 'book_recipe', { owner: ann.id, id: 'geheim' })).status >= 400);
  const url = JSON.stringify(book).match(/"thumb":"([^"]+)"/)?.[1].replaceAll('\\/', '/');
  ok('foto van het gedeelde recept werkt', !!url && (await fetch(url)).status === 200, url);
  await call(ann, 'put', { rows: [{ ...row('soep', 'Soep', false), updated_at: 9 }] });
  ok('op privé: meteen weg, ook de foto', !JSON.stringify((await call(bas, 'book', { owner: ann.id })).data).includes('Soep') && (await call(bas, 'book_recipe', { owner: ann.id, id: 'soep' })).status >= 400 && (await fetch(url)).status !== 200);
  await call(ann, 'put', { rows: [{ ...row('soep', 'Soep', true), updated_at: 12 }] });
  unlink(ann, bas);
  ok('uit de brigade: meteen dicht', !(await sees(bas, ann)) && !(await books(bas)).includes(ann.id) && (await call(bas, 'book_recipe', { owner: ann.id, id: 'soep' })).status === 403);

  // Testaccounts
  await call(coen, 'test_accounts');
  const test = Number(S.sql('SELECT id FROM recepten_users WHERE is_test = 1 LIMIT 1')[0].id);
  S.sql(`UPDATE recepten_users SET pw_hash = (SELECT p FROM (SELECT pw_hash p FROM recepten_users WHERE id = ${ann.id}) x) WHERE id = ${test}`);
  const tester = (await S.call('login', { name: S.sql(`SELECT name FROM recepten_users WHERE id = ${test}`)[0].name, password: ann.password })).data;
  ok('een testaccount ziet het kookboek van een echte gebruiker niet, en andersom', tester.token && !(await sees(tester, ann)) && !(await sees(ann, { id: test })), tester);

  // Oudere app
  link(ann, bas); link(ann, cas);
  let old = (await call(ann, 'share_get')).data;
  ok('een oudere app ziet de hele brigade als gekozen mensen', old.visibility === 'some' && old.people.map(p => p.name).join() === 'Bas,Cas', old);
  await call(ann, 'share_set', { accept: true });
  ok('iets anders wijzigen laat delen met de brigade staan', vis(ann) === 'brigade');
  await call(ann, 'share_set', { people: [bas.id] });
  ok('mensen wijzigen in een oudere app: alleen die mensen', vis(ann) === 'some' && await sees(bas, ann) && !(await sees(cas, ann)));
  await call(ann, 'share_set', { visibility: 'none' });
  ok('niemand is niemand', !(await sees(bas, ann)));
  await call(ann, 'share_set', { visibility: 'brigade' });
  ok('en weer de hele brigade', await sees(bas, ann) && await sees(cas, ann));

  // Overzetten van bestaande mensen, zoals bij de eerste aanroep na het uploaden
  await call(ann, 'share_set', { visibility: 'none' });
  await call(bas, 'share_set', { visibility: 'some', people: [ann.id] });
  await call(cas, 'share_set', { visibility: 'all' });
  S.sql('ALTER TABLE recepten_users DROP COLUMN share_told, DROP COLUMN book_vis_was');
  const testVis = vis({ id: test });
  await call(dia, 'share_get');
  ok('niemand en een paar mensen gaan over, iedereen blijft iedereen, testaccounts blijven', vis(ann) === 'brigade' && vis(bas) === 'brigade' && vis(cas) === 'all' && vis({ id: test }) === testVis);
  const was = S.sql(`SELECT book_vis_was v FROM recepten_users WHERE id IN (${ann.id}, ${bas.id}, ${cas.id}) ORDER BY id`).map(r => r.v).join();
  ok('de oude keuze is bewaard, ook de gekozen mensen', was === 'none,some,' && (await share(bas)).people.map(p => p.name).join() === 'Ann', was);
  ok('een kaartje voor wie is overgezet en een brigade heeft', (await call(ann, 'connect_list')).data.tellShare === true && (await call(cas, 'connect_list')).data.tellShare === false && (await call(dia, 'connect_list')).data.tellShare === false);
  await call(ann, 'share_set', { told: true });
  ok('gezien: kaartje komt niet terug, delen blijft', (await call(ann, 'connect_list')).data.tellShare === false && vis(ann) === 'brigade');
  await call(bas, 'share_set', { visibility: 'none' });
  await call(bas, 'share_get'); await call(dia, 'share_get');
  ok('wie daarna uitzet, wordt niet opnieuw overgezet', vis(bas) === 'none' && (await call(bas, 'connect_list')).data.tellShare === false);
  // Halverwege afgebroken: de tweede kolom ontbreekt nog
  S.sql('ALTER TABLE recepten_users DROP COLUMN share_told');
  await call(dia, 'share_get');
  ok('halverwege afgebroken: gaat verder en laat latere keuzes staan', vis(bas) === 'none' && vis(ann) === 'brigade');

  // Oudere app koos niemand; zodra de nieuwe app er is, geldt weer de hele brigade, met kaartje
  await call(ann, 'share_set', { visibility: 'none' }); await call(ann, 'connect_list');
  ok('oudere app: niemand blijft niemand', vis(ann) === 'none');
  const nu = (await call(ann, 'connect_list', { brigade: true })).data;
  ok('nieuwe app: hele brigade, met kaartje', vis(ann) === 'brigade' && nu.vis === 'brigade' && nu.tellShare === true, nu);
  await call(cas, 'connect_list', { brigade: true });
  ok('iedereen in Ricetta blijft staan', vis(cas) === 'all');

  ok('geen meldingen van PHP', S.phpErrors().length === 0, S.phpErrors());
} finally { S.stop(); }
console.log(bad ? `${bad} FOUT` : 'Alles goed');
process.exit(bad ? 1 : 0);
