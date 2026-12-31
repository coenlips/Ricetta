// Een week sturen op de echte server: draait met `node server/week.mjs` (zie start.mjs voor de database).
import { start } from './start.mjs';

const S = await start({ port: 8895 });
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FOUT'} ${name}`, cond ? '' : JSON.stringify(extra)); if (!cond) bad++; };
const dag = (dishes = [], persons = 4) => ({ persons, dishes });
const week = (start, ...days) => ({ start, persons: 4, days });

try {
  const anna = await S.user('Anna'), bram = await S.user('Bram'), cees = await S.user('Cees');
  const code = (await S.call('invite_create', {}, anna.token)).data.code;
  await S.call('invite_accept', { code }, bram.token);
  const recipes = [{ title: 'Risotto', ingredients: '300 g rijst', notes: 'geheim', links: ['x'], photo: 'https://elders.nl/a.jpg' }, { title: 'Zit niet in de week' }, { title: 'Soep' }];
  const w = week('2027-01-04', dag([{ r: 0 }, { r: 2 }], 2), dag([{ title: '  Pizza\n ', photo: 'javascript:alert(1)' }]), dag([{ r: 0 }, { r: 9 }, { r: 'x' }, 'gek']), 'gek', dag([], 500));
  const stuur = (to, extra = {}, u = anna) => S.call('send_week', { to, week: w, recipes, message: 'Eet  smakelijk', ...extra }, u.token);

  const a = await stuur([bram.id, cees.id]);
  ok('alleen naar wie je kent', a.status === 200 && a.data.sent.join() === 'Bram', a);
  ok('zonder inloggen niet', (await stuur([bram.id], {}, { token: '' })).status === 401);
  const post = v => S.call('inbox_list', v ? { v } : {}, bram.token).then(x => x.data);
  ok('oudere app ziet de week niet', (await post()).length === 0 && (await post(2)).length === 0);
  const [m] = await post(3), d = m.data;
  ok('nieuwe app wel', d.kind === 'week' && d.from.name === 'Anna' && d.message === 'Eet smakelijk' && d.week.start === '2027-01-04', d);
  ok('altijd zeven dagen, porties binnen de grens', d.week.days.length === 7 && d.week.days[0].persons === 2 && d.week.days[4].persons === 99 && d.week.days[3].persons === 4, d.week.days);
  ok('alleen recepten uit de week, elk één keer', d.recipes.map(r => r.title).join() === 'Risotto,Soep' && JSON.stringify(d.week.days[0].dishes) === '[{"r":0},{"r":1}]' && JSON.stringify(d.week.days[2].dishes) === '[{"r":0}]', d);
  ok('geen eigen notities, koppelingen of vreemde foto', !('notes' in d.recipes[0]) && !('links' in d.recipes[0]) && d.recipes[0].photo === '', d.recipes[0]);
  ok('gerecht zonder recept opgeschoond', JSON.stringify(d.week.days[1].dishes) === '[{"title":"Pizza","photo":""}]', d.week.days[1]);
  for (const [naam, extra] of [['geen week', { week: null }], ['foute datum', { week: week('2027-02-31', dag([{ r: 0 }])) }], ['lege week', { week: week('2027-01-04') }]]) ok(`${naam}: geweigerd`, (await stuur([bram.id], extra)).status === 400);
  ok('te groot: geweigerd', (await stuur([bram.id], { recipes: [{ title: 'x', ingredients: 'a'.repeat(6.5e6) }] })).status === 413);
  ok('en daar is niets van blijven liggen', (await post(3)).length === 1);

  // Een recept sturen werkt nog als eerst
  ok('recept sturen', (await S.call('send_recipe', { to: [bram.id, cees.id], recipe: recipes[0] }, anna.token)).data.sent?.join() === 'Bram');
  ok('recept komt aan, ook in een oudere app', (await post(2)).map(x => x.data.kind).join() === 'recipe');
  ok('recept naar een onbekende: geweigerd', (await S.call('send_recipe', { to: [cees.id], recipe: recipes[0] }, anna.token)).status === 400);
  S.sql(`UPDATE recepten_users SET accept_send = 0 WHERE id = ${bram.id}`);
  ok('wie niets wil ontvangen, krijgt niets', (await stuur([bram.id])).status === 400);
  S.sql(`UPDATE recepten_users SET accept_send = 1 WHERE id = ${bram.id}`);
  for (let i = 0; i < 48; i++) S.sql(`INSERT INTO recepten_sends (from_id, to_id, at) VALUES (${anna.id}, ${bram.id}, ${Date.now()})`);
  ok('daggrens telt weken en recepten samen', (await stuur([bram.id])).status === 429);
  ok('geen waarschuwingen van PHP', !S.phpErrors().length, S.phpErrors().slice(0, 5));
} catch (e) { console.error(e); bad++; } finally { S.stop(); }
console.log(bad ? `\n${bad} fout` : '\nAlles goed');
process.exit(bad ? 1 : 0);
