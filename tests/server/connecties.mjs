// Connecties (vragen per e-mail, accepteren, weigeren, verwijderen) op de echte server: draait met `node server/connecties.mjs` (zie start.mjs voor de database).
// Mails gaan naar een nep-mailserver op dit toestel; er wordt niets echt verstuurd.
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { start } from './start.mjs';

const mails = [];
const smtp = createServer(c => {
  let buf = '', data = null;
  c.on('error', () => {});
  c.write('220 nep\r\n');
  c.on('data', d => {
    buf += d;
    for (let i; (i = buf.indexOf('\r\n')) >= 0;) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data !== null) { if (line === '.') { mails.push(data); data = null; c.write('250 ok\r\n'); } else data += line + '\n'; }
      else if (/^DATA/i.test(line)) { data = ''; c.write('354 ga\r\n'); }
      else if (/^QUIT/i.test(line)) c.end('221 dag\r\n');
      else c.write('250 ok\r\n');
    }
  });
});
await new Promise(r => smtp.listen(0, '127.0.0.1', r));

const S = await start({ port: Number(process.env.TEST_PORT) || 8895 });
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FOUT'} ${name}`, cond ? '' : JSON.stringify(extra).slice(0, 900)); if (!cond) bad++; };
const config = join(S.dir, 'config.php');
writeFileSync(config, readFileSync(config, 'utf8').replace("SMTP_HOST=''", "SMTP_HOST='127.0.0.1'").replace('SMTP_PORT=25', `SMTP_PORT=${smtp.address().port}`));

const DAY = 864e5, hex = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
const call = (u, a, b = {}) => S.call(a, b, u.token);
const list = async u => (await call(u, 'connect_list')).data;
const n = q => Number(S.sql(q)[0].n);
const contacts = (a, b) => n(`SELECT COUNT(*) n FROM recepten_contacts WHERE (user_id=${a.id} AND contact_id=${b.id}) OR (user_id=${b.id} AND contact_id=${a.id})`);
const mail = u => `${u.name.toLowerCase()}@example.nl`;
const user = async name => { const u = await S.user(name); S.sql(`UPDATE recepten_users SET email = '${mail(u)}', email_verified = 1 WHERE id = ${u.id}`); return u; };
const ask = (a, b) => call(a, 'connect_ask', { email: typeof b === 'string' ? b : mail(b) });
const freeLimit = () => S.sql("DELETE FROM recepten_fails WHERE name_key LIKE 'ask:%'");
const week = { start: '2027-01-04', persons: 4, days: [{ persons: 4, dishes: [{ title: 'Pizza' }] }] };
// connect_tell aanroepen zoals de cronjob dat doet, tot er niemand meer aan de beurt is
const run = promisify(execFile), warnings = [];
const tell = async (old = true) => {
  if (old) S.sql('UPDATE recepten_asks SET asked_at = asked_at - 120000');
  mails.length = 0;
  const code = `register_shutdown_function(function () { while (ob_get_level()) ob_end_clean(); $k = 0; while ($k < 20 && connect_tell()) $k++; fwrite(STDERR, "\\n@@$k"); });
    ob_start(); $_GET['action'] = 'geen'; $_SERVER['REQUEST_METHOD'] = 'POST'; include $argv[1];`;
  const { stderr } = await run('php', ['-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'error_log=', '-d', 'error_reporting=E_ALL', '-r', code, join(S.dir, 'api.php')], { encoding: 'utf8' });
  warnings.push(...stderr.split('\n').filter(l => /PHP |Mail over/.test(l)));
  return mails.map(m => ({ to: /^To: (.*)$/m.exec(m)?.[1], text: Buffer.from(m.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8') }));
};

try {
  const coen = S.admin, ann = await user('Ann'), bas = await user('Bas'), cas = await user('Cas'), dia = await user('Dia'), eva = await user('Eva');

  // Vragen
  ok('zonder inloggen niets', (await Promise.all(['connect_ask', 'connect_list', 'connect_answer', 'connect_cancel'].map(a => S.call(a, { id: 1 })))).every(r => r.status === 401));
  ok('de app kan zien dat deze server verzoeken kent', (await call(ann, 'people')).data.connect === true);
  const first = await ask(ann, bas);
  ok('vragen', first.status === 200 && JSON.stringify(first.data) === '{"ok":true}', first);
  let a = await list(ann), b = await list(bas);
  ok('de vrager ziet alleen het adres', a.out.length === 1 && Object.keys(a.out[0]).sort().join() === 'at,email,id,until' && a.out[0].email === mail(bas) && !JSON.stringify(a).includes('Bas'), a);
  ok('de ander ziet de naam, geen adres', b.in.length === 1 && b.in[0].name === 'Ann' && !JSON.stringify(b).includes('@') && b.email === true, b);
  ok('een ander ziet niets', (await list(cas)).in.length === 0);
  ok('eigen adres, ook met hoofdletters', (await ask(ann, ' ANN@example.nl ')).status === 400);
  ok('geen of vreemd adres', (await ask(ann, 'geen adres')).status === 400 && (await call(ann, 'connect_ask', { email: ['x'] })).status === 400 && (await call(ann, 'connect_ask')).status === 400);

  // Zonder connectie kan er niets
  const without = await Promise.all([call(ann, 'send_recipe', { to: [bas.id], recipe: { title: 'Soep' } }), call(ann, 'send_week', { to: [bas.id], week, recipes: [] })]);
  await call(ann, 'share_set', { visibility: 'some', people: [bas.id] });
  await call(ann, 'share_set', { visibility: 'brigade' });
  ok('zonder connectie: niets sturen, niemand laten meekijken', without.every(r => r.status === 400) && (await call(ann, 'share_get')).data.people.length === 0 && n(`SELECT COUNT(*) n FROM recepten_inbox WHERE user_id = ${bas.id}`) === 0, without);

  // Andermans verzoek
  const id = b.in[0].id;
  ok('andermans verzoek beantwoorden of intrekken lukt niet', (await call(cas, 'connect_answer', { id, yes: true })).status === 410 && (await call(ann, 'connect_answer', { id, yes: true })).status === 410 && (await call(cas, 'connect_cancel', { id })).status === 200 && (await list(bas)).in.length === 1 && contacts(ann, bas) === 0);
  S.sql(`UPDATE recepten_users SET email_verified = 0 WHERE id = ${bas.id}`);
  b = await list(bas);
  ok('een adres dat niet bevestigd is, ziet niets', b.in.length === 0 && b.email === false && (await call(bas, 'connect_answer', { id, yes: true })).status === 410, b);
  S.sql(`UPDATE recepten_users SET email_verified = 1 WHERE id = ${bas.id}`);

  // Accepteren, op twee toestellen tegelijk
  const two = await Promise.all([1, 2].map(() => call(bas, 'connect_answer', { id, yes: true })));
  ok('accepteren op twee toestellen: één connectie', two.map(r => r.status).sort().join() === '200,410' && two.find(r => r.status === 200).data.name === 'Ann' && contacts(ann, bas) === 2, two);
  ok('na accepteren zijn beide lijsten leeg en kijken ze bij elkaar mee (standaard)', (await list(ann)).out.length === 0 && (await list(bas)).in.length === 0 && (await call(ann, 'share_get')).data.people.map(p => p.name).join() === 'Bas' && (await call(bas, 'book', { owner: ann.id })).status === 200);
  ok('nu kan sturen wel', (await call(ann, 'send_recipe', { to: [bas.id], recipe: { title: 'Soep' } })).data.sent?.join() === 'Bas');
  await call(ann, 'share_set', { visibility: 'some', people: [bas.id] });
  ok('nu kan meekijken wel', (await call(bas, 'book', { owner: ann.id })).status === 200);
  S.sql(`DELETE FROM recepten_contacts WHERE user_id = ${ann.id} AND contact_id = ${bas.id}`);
  ok('een achtergebleven recht om mee te kijken werkt niet zonder connectie', (await call(bas, 'book', { owner: ann.id })).status === 403);
  S.sql(`INSERT INTO recepten_contacts (user_id, contact_id, created_at) VALUES (${ann.id}, ${bas.id}, 1)`);

  // Weigeren: de vrager merkt niets
  await ask(ann, cas);
  const before = JSON.stringify((await list(ann)).out);
  const no = await call(cas, 'connect_answer', { id: (await list(cas)).in[0].id, yes: false });
  ok('weigeren: weg bij de een, precies gelijk bij de ander', no.status === 200 && (await list(cas)).in.length === 0 && JSON.stringify((await list(ann)).out) === before && contacts(ann, cas) === 0);
  ok('na weigeren niet alsnog accepteren', (await call(cas, 'connect_answer', { id: JSON.parse(before)[0].id, yes: true })).status === 410);
  freeLimit();
  const answers = [await ask(ann, bas), await ask(ann, cas), await ask(ann, 'niemand@example.nl'), await ask(ann, 'niemand@example.nl'), await ask(ann, dia)];
  ok('zelfde antwoord: al verbonden, geweigerd, onbekend, al gevraagd, nieuw', answers.every(r => r.status === 200 && JSON.stringify(r.data) === '{"ok":true}'), answers);
  ok('de lijst van de vrager verraadt ook niets', (await list(ann)).out.length === 4 && (await list(ann)).out.every(r => Object.keys(r).length === 4) && (await list(bas)).in.length === 0);
  const src = readFileSync(join(S.dir, 'api.php'), 'utf8').match(/case 'connect_ask'[\s\S]*?case 'connect_list'/)[0];
  ok('connect_ask zoekt geen gebruikers op en stuurt niets', !/recepten_users|recepten_contacts|recepten_blocks|send_mail|push_/.test(src));
  await call(ann, 'connect_cancel', { id: (await list(ann)).out.find(r => r.email === mail(cas)).id });
  await ask(ann, cas);
  ok('intrekken en opnieuw vragen komt ook niet aan', (await list(cas)).in.length === 0 && (await list(ann)).out.some(r => r.email === mail(cas)));
  ok('de weigeraar kan zelf wel vragen', (await ask(cas, ann)).status === 200 && (await list(ann)).in[0]?.name === 'Cas');
  await call(cas, 'connect_cancel', { id: (await list(cas)).out[0].id });
  ok('ingetrokken verzoek is weg', (await list(ann)).in.length === 0);
  S.sql('UPDATE recepten_blocks SET until_at = 1');
  ok('na 90 dagen komt een verzoek weer aan', (await list(cas)).in[0]?.name === 'Ann');
  S.sql(`UPDATE recepten_asks SET until_at = 1 WHERE email = '${mail(cas)}'`);
  ok('na 30 dagen is een verzoek weg', (await list(cas)).in.length === 0 && !(await list(ann)).out.some(r => r.email === mail(cas)));

  freeLimit(); await ask(ann, cas);
  ok('een verlopen verzoek kun je opnieuw doen', (await list(cas)).in.length === 1 && (await list(ann)).out.some(r => r.email === mail(cas)));
  await ask(cas, ann);
  ok('antwoord moet ja of nee zijn', (await call(cas, 'connect_answer', { id: (await list(cas)).in[0].id, yes: 'false' })).status === 400 && (await call(cas, 'connect_answer', { id: (await list(cas)).in[0].id })).status === 400);
  await call(cas, 'connect_answer', { id: (await list(cas)).in[0].id, yes: false });
  ok('wie weigert, trekt ook het eigen verzoek in', (await list(ann)).in.length === 0 && (await list(cas)).out.length === 0);
  S.sql('DELETE FROM recepten_blocks'); S.sql('DELETE FROM recepten_asks');

  // Elkaar vragen, en tegelijk accepteren
  freeLimit();
  await ask(cas, dia); await ask(dia, cas);
  const atCas = (await list(cas)).in[0].id, atDia = (await list(dia)).in.find(r => r.name === 'Cas').id;
  const each = await Promise.all([call(cas, 'connect_answer', { id: atCas, yes: true }), call(dia, 'connect_answer', { id: atDia, yes: true })]);
  ok('elkaar tegelijk accepteren', each.some(r => r.status === 200) && each.every(r => [200, 410].includes(r.status)) && contacts(cas, dia) === 2 && (await list(cas)).out.length === 0 && (await list(dia)).out.length === 0, each);
  for (let i = 0; i < 8; i++) {
    S.sql(`DELETE FROM recepten_contacts; DELETE FROM recepten_blocks`); freeLimit();
    await ask(cas, dia); const q = (await list(dia)).in.find(r => r.name === 'Cas').id;
    await Promise.all([call(dia, 'connect_answer', { id: q, yes: true }), call(cas, 'contact_remove', { id: dia.id }), call(cas, 'connect_cancel', { id: q })]);
    if (contacts(cas, dia) === 1) { ok('nooit een halve connectie', false); break; }
    if (i === 7) ok('tegelijk accepteren, intrekken en verwijderen: nooit een halve connectie', true);
    S.sql('DELETE FROM recepten_asks');
  }
  S.sql('DELETE FROM recepten_contacts'); S.sql('DELETE FROM recepten_blocks'); S.sql('DELETE FROM recepten_asks'); freeLimit();

  // Links en codes
  const one = (await call(ann, 'invite_create', { one: true })).data, ten = (await call(ann, 'invite_create')).data;
  ok('nieuwe app: voor één persoon, oude app: voor tien', one.uses === 1 && ten.uses === 10 && (await list(ann)).links === 2);
  ok('code voor één persoon', (await call(bas, 'invite_accept', { code: one.code })).status === 200 && (await call(cas, 'invite_accept', { code: one.code })).status === 410 && contacts(ann, bas) === 2 && contacts(ann, cas) === 0);
  ok('oude code werkt voor meer mensen', (await call(cas, 'invite_accept', { code: ten.code })).status === 200 && (await call(dia, 'invite_accept', { code: ten.code })).status === 200);
  ok('eigen code en foute code', (await call(ann, 'invite_accept', { code: ten.code })).status === 400 && (await call(bas, 'invite_accept', { code: 'AAAAABBBBB' })).status === 410);
  const race = (await call(eva, 'invite_create', { one: true })).data.code;
  const both = await Promise.all([bas, cas, dia].map(u => call(u, 'invite_accept', { code: race })));
  ok('drie mensen tegelijk met één code: één wint', both.filter(r => r.status === 200).length === 1 && both.filter(r => r.status === 410).length === 2, both);
  await call(ann, 'connect_cancel', { links: true });
  ok('links intrekken', (await list(ann)).links === 0 && (await call(eva, 'invite_accept', { code: ten.code })).status === 410);
  S.sql("DELETE FROM recepten_fails");
  // Geweigerd ná het maken van de code: dan werkt die code voor diegene niet
  const late = (await call(ann, 'invite_create')).data.code;
  await ask(eva, ann); await call(ann, 'connect_answer', { id: (await list(ann)).in[0].id, yes: false });
  ok('code van wie je weigerde werkt niet, voor een ander wel', (await call(eva, 'invite_accept', { code: late })).status === 410 && contacts(ann, eva) === 0);
  await new Promise(r => setTimeout(r, 5));
  const fresh = (await call(ann, 'invite_create', { one: true })).data.code;
  ok('een nieuwe code heft de weigering op', (await call(eva, 'invite_accept', { code: fresh })).status === 200 && contacts(ann, eva) === 2 && n('SELECT COUNT(*) n FROM recepten_blocks') === 0);

  // Verwijderen
  await call(ann, 'share_set', { visibility: 'some', people: [bas.id] });
  const open = (await call(ann, 'invite_create')).data.code;
  await call(ann, 'contact_remove', { id: bas.id });
  ok('verwijderen: aan beide kanten weg, ook het meekijken', contacts(ann, bas) === 0 && (await call(bas, 'book', { owner: ann.id })).status === 403 && (await call(bas, 'send_recipe', { to: [ann.id], recipe: { title: 'Soep' } })).status === 400);
  ok('oude code werkt niet meer', (await call(bas, 'invite_accept', { code: open })).status === 410);
  freeLimit(); await ask(bas, ann); await ask(ann, bas);
  ok('verzoek van wie je verwijderde komt niet aan, andersom wel', !(await list(ann)).in.length && (await list(bas)).in[0]?.name === 'Ann');
  await call(cas, 'contact_remove', { id: bas.id }); await call(cas, 'contact_remove', { id: 999999 });
  ok('wie geen connectie is verwijderen doet niets', n(`SELECT COUNT(*) n FROM recepten_blocks WHERE user_id = ${cas.id}`) === 0);

  // Samen plannen
  const E = hex(), know = async p => { const c = (await call(coen, 'invite_create')).data.code; await call(p, 'invite_accept', { code: c }); };
  await know(bas); await know(cas); await know(dia);
  await call(coen, 'omg_create', { id: E, name: 'Thuis' });
  await call(coen, 'omg_invite', { users: [bas.id, cas.id, dia.id] });
  ok('vraag om samen te plannen kan met een connectie', (await call(bas, 'omg_answer', { id: E, yes: true })).status === 200);
  await call(coen, 'contact_remove', { id: cas.id });
  ok('na verwijderen is de open planvraag weg', (await call(cas, 'omg_sync', { id: '', rev: 0 })).data.invited.length === 0 && (await call(cas, 'omg_answer', { id: E, yes: true })).status === 410);
  S.sql(`DELETE FROM recepten_contacts WHERE user_id = ${dia.id} AND contact_id = ${coen.id}`);
  ok('meedoen zonder connectie kan niet', (await call(dia, 'omg_answer', { id: E, yes: true })).status === 410);
  await call(coen, 'contact_remove', { id: bas.id });
  ok('wie al samen plant, blijft dat doen', (await call(bas, 'omg_sync', { id: E, rev: 0 })).data.env?.members.filter(m => !m.asked).length === 2);

  // Iedereen in Ricetta en testaccounts: zoals het was
  await call(dia, 'share_set', { visibility: 'all' });
  ok('kookboek voor iedereen blijft open zonder connectie', (await call(bas, 'book', { owner: dia.id })).status === 200);
  await call(coen, 'test_accounts');
  const test = S.sql('SELECT id FROM recepten_users WHERE is_test = 1')[0];
  ok('testaccounts werken nog voor de beheerder', (await call(coen, 'book', { owner: Number(test.id) })).status === 200 && (await call(coen, 'people')).data.people.some(p => p.test));
  await call(coen, 'test_accounts', { remove: true });

  // Mail: ieder kiest zelf
  for (const t of ['asks', 'blocks', 'contacts']) S.sql(`DELETE FROM recepten_${t}`);
  freeLimit();
  ok('mail staat aan tot je hem uitzet', (await call(ann, 'share_get')).data.connectMail === true);
  await ask(bas, ann); await ask(bas, 'niemand@example.nl');
  ok('eerste minuut nog geen mail', (await tell(false)).length === 0);
  let m = await tell();
  ok('één mail, naar de juiste persoon, met de naam', m.length === 1 && m[0].to.includes(mail(ann)) && m[0].text.includes('Bas wil bij je brigade') && m[0].text.includes('Weigeren'), m);
  ok('niet nog een keer', (await tell()).length === 0);
  await call(bas, 'connect_cancel', { id: (await list(bas)).out.find(r => r.email === mail(ann)).id }); await ask(bas, ann); await ask(cas, ann);
  ok('hooguit één mail per dag, ook na intrekken en opnieuw vragen', (await tell()).length === 0);
  S.sql(`UPDATE recepten_users SET connect_told = connect_told - ${DAY + 1000}`);
  m = await tell();
  ok('een dag later samen in één mail', m.length === 1 && m[0].text.includes('2 mensen willen'), m);
  S.sql('DELETE FROM recepten_asks'); S.sql('UPDATE recepten_users SET connect_told = 0'); freeLimit();
  await call(ann, 'share_set', { connectMail: false });
  const kept = (await call(ann, 'share_get')).data;
  ok('uitzetten verandert niets aan het delen', kept.connectMail === false && kept.visibility === 'some' && kept.accept === true, kept);
  await call(ann, 'share_set', { accept: true });
  await ask(bas, ann);
  ok('mail uit: geen mail, wel in de app', (await tell()).length === 0 && (await list(ann)).in.length === 1);
  await call(ann, 'share_set', { connectMail: true }); S.sql('UPDATE recepten_users SET connect_told = 0'); S.sql('UPDATE recepten_asks SET told = 0');
  await call(ann, 'connect_answer', { id: (await list(ann)).in[0].id, yes: false });
  ok('geweigerd: geen mail', (await tell()).length === 0);
  S.sql('DELETE FROM recepten_blocks'); S.sql(`UPDATE recepten_users SET name = 'win.example.com', name_key = 'win.example.com' WHERE id = ${bas.id}`); S.sql(`UPDATE recepten_users SET lang = 'en' WHERE id = ${ann.id}`);
  m = await tell();
  ok('Engelse mail, en een naam die op een webadres lijkt staat er niet in', m.length === 1 && m[0].text.includes('Someone wants to join') && !m[0].text.includes('win.example.com'), m);
  // Melding op het toestel
  const sub = { endpoint: 'https://web.push.apple.com/test-abc', keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') } };
  ok('melding over verzoeken is per toestel aan te zetten', (await call(ann, 'push_subscribe', { subscription: sub, kinds: ['connect', 'shop'] })).data.kinds?.sort().join() === 'connect,shop');
  await call(ann, 'push_unsubscribe', { endpoint: sub.endpoint });

  // Grenzen
  S.sql('DELETE FROM recepten_asks'); freeLimit();
  let last; for (let i = 0; i < 11; i++) last = await ask(cas, `x${i}@example.nl`);
  ok('hooguit 10 per dag', last.status === 429 && (await list(cas)).out.length === 10, last);
  freeLimit(); for (let i = 11; i < 22; i++) { if (i === 20) freeLimit(); last = await ask(cas, `x${i}@example.nl`); }
  ok('hooguit 20 tegelijk open', last.status === 400 && (await list(cas)).out.length === 20, last);

  // Account weg
  S.sql('DELETE FROM recepten_asks'); freeLimit();
  await ask(ann, eva); await ask(eva, ann); const same = JSON.stringify((await list(ann)).out);
  await call(coen, 'user_delete', { id: eva.id });
  ok('account weg: eigen verzoeken weg, bij de vrager verandert niets', (await list(ann)).in.length === 0 && JSON.stringify((await list(ann)).out) === same && n(`SELECT COUNT(*) n FROM recepten_asks WHERE from_id = ${eva.id}`) === 0);
  const again = await S.user('Eefje'); S.sql(`UPDATE recepten_users SET email = '${mail(eva)}', email_verified = 1 WHERE id = ${again.id}`);
  ok('wie later een account maakt met dat adres, ziet het verzoek', (await list(again)).in[0]?.name === 'Ann');

  // Vragen terwijl er al een connectie is (de app weet niet welk adres bij wie hoort), en daarna zelf verwijderen
  S.sql('DELETE FROM recepten_asks'); S.sql('DELETE FROM recepten_blocks'); S.sql('DELETE FROM recepten_contacts'); freeLimit();
  const link = async (x, y) => call(y, 'invite_accept', { code: (await call(x, 'invite_create', { one: true })).data.code });
  await link(cas, dia); await ask(cas, dia);
  await call(cas, 'contact_remove', { id: dia.id });
  const stale = (await list(dia)).in;
  ok('na zelf verwijderen krijgt de ander geen oud verzoek van jou', !stale.some(r => r.name === 'Cas'), stale);

  // De echte cron.php, twee tegelijk. Meldingen: een nep-adres wordt bij een poging opgeruimd, zo is te zien welk toestel aan de beurt was
  S.sql('DELETE FROM recepten_asks'); S.sql('DELETE FROM recepten_blocks'); S.sql('DELETE FROM recepten_push'); S.sql('UPDATE recepten_users SET connect_told = 0'); freeLimit();
  // Een echte sleutel (het punt G van P-256): met een ongeldige komt de server niet eens bij het adres
  const key = Buffer.from('046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c2964fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5', 'hex').toString('base64url');
  for (const [h, u, kinds] of [['met', dia, 'shop,connect'], ['zonder', dia, 'shop,timer'], ['ander', cas, 'connect']]) {
    S.sql(`INSERT INTO recepten_push (endpoint_hash, user_id, endpoint, p256dh, auth, dev, kinds, created_at) VALUES ('${h}', ${u.id}, 'nep:${h}', '${key}', '${sub.keys.auth}', '', '${kinds}', 1)`);
  }
  await ask(cas, dia); S.sql('UPDATE recepten_asks SET asked_at = asked_at - 120000');
  mails.length = 0;
  const crons = await Promise.all([1, 2].map(() => run('php', [join(S.dir, 'cron.php'), '30'], { encoding: 'utf8' })));
  ok('twee keer cron.php tegelijk: één mail', mails.length === 1 && mails[0].includes(mail(dia)) && crons.every(c => c.stdout.includes('"ok":true')), [mails.length, crons]);
  const left = S.sql('SELECT endpoint_hash h FROM recepten_push ORDER BY 1').map(r => r.h).join();
  ok('melding alleen naar een toestel van de ontvanger dat die aan heeft', left === 'ander,zonder', left);

  // De een accepteert terwijl de ander de pagina open heeft: niemand krijgt een serverfout
  const failed = [];
  for (let i = 0; i < 150 && !failed.length; i++) {
    S.sql('DELETE FROM recepten_asks'); S.sql('DELETE FROM recepten_blocks'); S.sql('DELETE FROM recepten_contacts'); freeLimit();
    await ask(cas, dia); await ask(dia, cas);
    const x = (await list(cas)).in[0].id, y = (await list(dia)).in[0].id;
    const res = await Promise.all([call(cas, 'connect_answer', { id: x, yes: true }), call(dia, 'connect_answer', { id: y, yes: true }), call(cas, 'connect_list'), call(dia, 'connect_list')]);
    failed.push(...res.filter(r => r.status >= 500).map(r => ({ round: i, status: r.status })));
  }
  ok('accepteren terwijl de lijst wordt opgehaald: geen serverfout', !failed.length, failed);

  // Mail: niet naar wie nog nooit inlogde, alleen verzoeken ouder dan een minuut, en een verlopen verzoek telt weer als nieuw
  for (const t of ['asks', 'blocks', 'contacts']) S.sql(`DELETE FROM recepten_${t}`);
  S.sql('UPDATE recepten_users SET connect_told = 0'); freeLimit();
  S.sql(`UPDATE recepten_users SET last_seen = 0 WHERE id = ${dia.id}`);
  await ask(cas, dia);
  ok('geen mail naar wie nog nooit inlogde', (await tell()).length === 0);
  await list(dia);
  S.sql('UPDATE recepten_asks SET asked_at = asked_at - 120000'); await ask(ann, dia);
  let got = await tell(false);
  ok('de mail noemt alleen verzoeken ouder dan een minuut', got.length === 1 && got[0].text.includes('Cas wil') && !got[0].text.includes('Ann'), got);
  S.sql('DELETE FROM recepten_asks WHERE from_id <> ' + cas.id); S.sql('UPDATE recepten_users SET connect_told = 0'); S.sql('UPDATE recepten_asks SET until_at = 1');
  await ask(cas, dia);
  got = await tell();
  ok('na verlopen opnieuw gevraagd: weer een mail', got.length === 1 && got[0].to.includes(mail(dia)), got);

  ok('geen waarschuwingen van PHP', S.phpErrors().length === 0 && !warnings.length, [S.phpErrors(), warnings]);
} catch (e) { console.log('FOUT', e); bad++; }
S.stop(); smtp.close();
console.log(bad ? `\n${bad} fout` : '\nAlles goed');
process.exit(bad ? 1 : 0);
