// Gedeelde boodschappenlijst op de echte server: draait met `node server/samen.mjs` (zie start.mjs voor de database).
import { start } from './start.mjs';

const S = await start();
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FOUT'} ${name}`, cond ? '' : JSON.stringify(extra)); if (!cond) bad++; };
const hex = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');

// Een toestel: houdt bij wat het van de server weet, net als de app
class Phone {
  constructor(u, list) { this.u = u; this.list = list; this.dev = hex().slice(0, 16); this.rev = 0; this.n = 0; this.queue = []; this.items = {}; this.meta = {}; }
  do(op) { this.queue.push({ n: ++this.n, ...op }); return this; }
  add(id, name, qty = null, p = this.n * 1024 + 1024, more = {}) { return this.do({ t: 'add', id, i: { name, qty, unit: '', ...more }, p }); }
  async sync({ keep = false } = {}) {
    const { status, data } = await S.call('samen_sync', { lists: [{ id: this.list, dev: this.dev, rev: this.rev, ops: this.queue }] }, this.u.token);
    this.status = status; this.reply = data;
    const l = (data.lists || []).find(x => x.id === this.list);
    if (!l) { this.gone = true; return this; }
    if (keep) return this;   // antwoord onderweg kwijt: het toestel weet niet dat het gelukt is
    this.queue = this.queue.filter(o => o.n > l.ack);
    if (l.full) this.items = {};
    for (const i of l.items) if (i.d) delete this.items[i.id]; else this.items[i.id] = i;
    this.rev = l.rev; this.meta = l;
    return this;
  }
  // Zoals het op het scherm staat: 'melk 2, brood*' (* = afgevinkt)
  get show() { return Object.values(this.items).sort((a, b) => a.p - b.p || (a.id < b.id ? -1 : 1)).map(i => `${i.name}${i.qty == null ? '' : ' ' + i.qty}${i.checked ? '*' : ''}`).join(', '); }
}

try {
  const anna = S.admin, bram = await S.user('Bram'), cees = await S.user('Cees');
  const L = hex();
  // Meedoen
  ok('alleen de beheerder deelt in de proef', (await S.call('samen_create', { id: hex(), name: 'Nee' }, bram.token)).status === 403);
  ok('lijst maken', (await S.call('samen_create', { id: L, name: 'Weekend', emoji: '🏕️', color: 'teal' }, anna.token)).status === 200);
  ok('twee keer maken blijft één lijst', (await S.call('samen_create', { id: L, name: 'Weekend' }, anna.token)).status === 200 && S.sql('SELECT COUNT(*) n FROM recepten_samen_lists')[0].n == 1);
  ok('lijst van een ander maken kan niet', (S.sql("INSERT INTO recepten_kv (k, v) VALUES ('samen_open', '1')"), (await S.call('samen_create', { id: L, name: 'x' }, bram.token)).status) === 409);
  S.sql("DELETE FROM recepten_kv WHERE k = 'samen_open'");
  ok('niet-lid ziet niets', (await new Phone(bram, L).sync()).gone === true);
  ok('niet-lid kan niets wijzigen', (await new Phone(bram, L).add('x1', 'Gif').sync()).gone && S.sql('SELECT COUNT(*) n FROM recepten_samen_items')[0].n == 0);
  ok('niet-lid kan niet uitnodigen', (await S.call('invite_create', { list: L }, bram.token)).status === 403);
  const code = (await S.call('invite_create', { list: L }, anna.token)).data.code;
  const info = await S.call('invite_info', { code });
  ok('uitnodiging noemt de lijst', info.data.name === 'Coen' && info.data.list?.name === 'Weekend', info);
  const acc = await S.call('invite_accept', { code }, bram.token);
  ok('Bram doet mee', acc.data.list === L && acc.data.known === false, acc);
  ok('en ze kennen elkaar', (await S.call('people', {}, bram.token)).data.people.some(p => p.name === 'Coen'));
  ok('uitnodiging werkt voor één persoon', (await S.call('invite_accept', { code }, cees.token)).status === 410);
  ok('alleen de maker nodigt uit', (await S.call('invite_create', { list: L }, bram.token)).status === 403);

  // Twee telefoons
  const A = new Phone(anna, L), B = new Phone(bram, L);
  const both = async () => { await A.sync(); await B.sync(); await A.sync(); };
  const same = (name, want) => ok(name, A.show === want && B.show === want, { A: A.show, B: B.show, want });
  await A.add('a1', 'Melk', 1).add('a2', 'Brood').sync(); await B.sync();
  same('Bram ziet wat Anna toevoegt', 'Melk 1, Brood');
  ok('naam, emoji en mensen', B.meta.name === 'Weekend' && B.meta.emoji === '🏕️' && B.meta.members.map(m => m.name).join() === 'Coen,Bram' && B.meta.owner === anna.id, B.meta);
  B.add('b1', 'Kaas', 1, 9000); A.add('a3', 'Eieren', 6, 8000); await both();
  same('allebei iets toevoegen: alles blijft', 'Melk 1, Brood, Eieren 6, Kaas 1');
  A.do({ t: 'set', id: 'a1', dq: 1, q: 2, u: '' }); B.do({ t: 'set', id: 'a1', dq: 2, q: 3, u: '' }); await both();
  same('allebei verhogen telt op', 'Melk 4, Brood, Eieren 6, Kaas 1');
  A.do({ t: 'set', id: 'a1', dq: -3, q: 1, u: '' }); B.do({ t: 'set', id: 'a1', dq: -3, q: 1, u: '' }); await both();
  same('allebei verlagen gaat nooit onder nul', 'Melk 1, Brood, Eieren 6, Kaas 1');
  A.do({ t: 'set', id: 'a3', c: 1, bq: 6, u: '' }); B.do({ t: 'set', id: 'a3', dq: 4, q: 10, u: '' });
  await B.sync(); await A.sync(); await B.sync();
  same('afvinken terwijl de ander verhoogt: de rest blijft staan', 'Melk 1, Brood, Eieren 6*, Eieren 4, Kaas 1');
  A.do({ t: 'set', id: 'b1', c: 1, bq: 1, u: '' }); B.do({ t: 'set', id: 'b1', dq: 2, q: 3, u: '' }); await both();
  same('andersom ook', 'Melk 1, Brood, Eieren 6*, Eieren 4, Kaas 1*, Kaas 2');
  A.do({ t: 'del', id: 'a2' }); B.do({ t: 'set', id: 'a2', f: { name: 'Bruin brood' } }); await both();
  same('verwijderd blijft verwijderd', 'Melk 1, Eieren 6*, Eieren 4, Kaas 1*, Kaas 2');
  A.do({ t: 'add', id: 'a2', i: { name: 'Brood', qty: null }, p: 2048 }); await both();
  same('ongedaan maken zet hem terug', 'Melk 1, Brood, Eieren 6*, Eieren 4, Kaas 1*, Kaas 2');
  A.do({ t: 'del', id: 'b1', c: 1 }); B.do({ t: 'set', id: 'b1', c: 0, bq: 1 }); await B.sync(); await A.sync(); await B.sync();
  same('mandje wissen haalt niet weg wat de ander net uitvinkte', 'Melk 1, Brood, Eieren 6*, Eieren 4, Kaas 1, Kaas 2');
  A.do({ t: 'set', id: 'a1', f: { name: 'Halfvolle melk' } }); B.do({ t: 'set', id: 'a1', c: 1, bq: 1, u: '' }); await both();
  same('naam en vinkje tegelijk: allebei blijven', 'Halfvolle melk 1*, Brood, Eieren 6*, Eieren 4, Kaas 1, Kaas 2');
  A.do({ t: 'set', id: 'a2', p: 99999 }); await both();
  same('slepen: nieuwe plek', 'Halfvolle melk 1*, Eieren 6*, Eieren 4, Kaas 1, Kaas 2, Brood');
  A.do({ t: 'set', id: 'a2', f: { unit: 'g' }, q: 500 }); B.do({ t: 'set', id: 'a2', dq: 1, q: 2, u: '' }); await both();
  same('andere eenheid: niet optellen', 'Halfvolle melk 1*, Eieren 6*, Eieren 4, Kaas 1, Kaas 2, Brood 500');

  A.add('w1', 'Room', 5, 200000); await both();
  A.do({ t: 'set', id: 'w1', c: 1, bq: 5, u: '' }); await both();
  B.do({ t: 'set', id: 'w1', dq: 2, q: 7, u: '', w: 1 }); await both();
  ok('aantal van een al afgevinkte regel aanpassen: geen extra regel', A.show === B.show && A.show.endsWith('Room 7*'), A.show);
  A.do({ t: 'del', id: 'w1', c: 1 }); await both();

  // Antwoord kwijt, dubbel versturen, tegelijk
  A.add('a9', 'Appels', 2, 1); await A.sync({ keep: true }); await A.sync(); await A.sync(); await B.sync();
  ok('antwoord kwijt en opnieuw gestuurd telt één keer', A.show === B.show && A.show.startsWith('Appels 2,') && A.show.split('Appels').length === 2, A.show);
  A.do({ t: 'set', id: 'a9', dq: 1, q: 3, u: '' }); await A.sync({ keep: true }); await A.sync(); await B.sync();
  ok('ook bij een aantal', A.show === B.show && A.show.startsWith('Appels 3,'), A.show);
  A.add('t0', 'Teller', 1, 2); await both();
  await Promise.all(Array.from({ length: 24 }, (_, k) => { const P = new Phone(k % 2 ? anna : bram, L); P.rev = A.rev; return P.do({ t: 'set', id: 't0', dq: 1, q: 2, u: '' }).sync(); }));
  await both();
  ok('24 keer tegelijk verhogen: 25', A.items.t0.qty === 25 && B.items.t0.qty === 25, A.items.t0);

  // Rare invoer
  const before = A.show;
  A.do({ t: 'set', id: "a9' OR 1=1", f: { name: 'x' } }).do({ t: 'boem' }).do({ t: 'set', id: 'a9', f: { name: '' } }).do({ t: 'set', id: 'a9', dq: 'x' }).do({ t: 'add', id: 'leeg', i: {} }).do({ t: 'add', id: 'UPPER', i: { name: 'x' } }); await both();
  ok('rare invoer verandert niets', A.show === before, { A: A.show, before });
  const T = 'data:image/png;base64,' + 'A'.repeat(400);
  A.do({ t: 'add', id: 'img1', i: { name: '<img src=x onerror=alert(1)>', qty: 1e300, img: 'https://kwaad.example/volg.gif', from: ['Soep', { a: 1 }, 'Soep'], code: '87 12<script>', refs: ['geheim'] }, p: 5 })
    .do({ t: 'add', id: 'img2', i: { name: 'Nep', img: T }, p: 6 }).do({ t: 'add', id: 'img3', i: { name: 'Echt', img: 'https://images.openfoodfacts.org/images/products/871/front_nl.4.200.jpg' }, p: 7 });
  await both();
  const x = B.items.img1;
  ok('naam blijft tekst, plaatje van elders en onbekende velden weg', x.name === '<img src=x onerror=alert(1)>' && !x.img && !x.refs && x.qty === null && x.from.join() === 'Soep' && x.code === '8712script', x);
  ok('nepfoto geweigerd, foto van Open Food Facts mag', !B.items.img2.img && /openfoodfacts/.test(B.items.img3.img));
  A.do({ t: 'meta', name: 'Feest'.repeat(40), emoji: '🎂', color: 'rood"><b>' }); await both();
  ok('naam van de lijst', B.meta.name.length === 60 && B.meta.emoji === '🎂' && B.meta.color === 'roodb', B.meta);

  // Vol
  const V = hex(); await S.call('samen_create', { id: V, name: 'Vol' }, anna.token);
  const F = new Phone(anna, V); for (let i = 0; i < 300; i++) F.add('v' + i, 'Item ' + i, 1); await F.sync(); for (let i = 300; i < 510; i++) F.add('v' + i, 'Item ' + i, 1); await F.sync();
  ok('hooguit 500 boodschappen, met melding', Object.keys(F.items).length === 500 && F.meta.toomany === true, Object.keys(F.items).length);

  // Lang niet geweest en een teruggezette database
  const old = new Phone(bram, L); await old.sync();
  A.do({ t: 'del', id: 'img2' }); await A.sync();
  S.sql("UPDATE recepten_samen_items SET updated_at = 1 WHERE item_id = 'img2'"); A.do({ t: 'set', id: 'a9', c: 1, bq: 3 }); await A.sync(); await A.sync();
  ok('oude verwijderde regels opgeruimd', S.sql("SELECT COUNT(*) n FROM recepten_samen_items WHERE item_id = 'img2'")[0].n == 0);
  await old.sync();
  ok('wie lang weg was, krijgt de hele lijst opnieuw', old.meta.full === true && !old.items.img2 && old.show === A.show, old.show);
  const future = new Phone(anna, L); future.rev = 1e6; await future.sync();
  ok('oudere stand op de server: alles opnieuw', future.meta.reset === true && future.show === A.show);

  // Weghalen, stoppen, account weg
  ok('Bram kan niemand weghalen', (await S.call('samen_leave', { list: L, user: anna.id }, bram.token)).status === 403);
  const open = (await S.call('invite_create', { list: L }, anna.token)).data.code;
  await S.call('samen_leave', { list: L, user: bram.id }, anna.token);
  await B.sync();
  ok('weggehaald: Bram ziet niets meer', B.gone && B.reply.removed[0]?.id === L && !JSON.stringify(B.reply.lists).includes('Appels'), B.reply);
  ok('en kan niets meer wijzigen', (await B.add('stiekem', 'Stiekem').sync()).gone && !S.sql("SELECT 1 x FROM recepten_samen_items WHERE item_id = 'stiekem'").length);
  ok('open uitnodigingen vervallen', (await S.call('invite_accept', { code: open }, bram.token)).status === 410);
  const keep = await Promise.all([1, 2, 3].map(() => S.call('samen_keep', { list: L }, bram.token)));
  ok('één toestel mag de kopie bewaren', keep.filter(k => k.data.ok).length === 1, keep);
  const c2 = (await S.call('invite_create', { list: L }, anna.token)).data.code; await S.call('invite_accept', { code: c2 }, bram.token);
  const c3 = (await S.call('invite_create', { list: L }, anna.token)).data.code; await S.call('invite_accept', { code: c3 }, cees.token);
  await S.call('samen_leave', { list: L }, anna.token);
  const B2 = await new Phone(bram, L).sync();
  ok('maker stopt: de lijst loopt door, de langste meedoener wordt maker', B2.meta.owner === bram.id && B2.meta.members.map(m => m.name).join() === 'Bram,Cees' && B2.show.includes('Eieren'), B2.meta);
  B2.add('nb', 'Van Bram'); await B2.sync();
  await S.call('user_delete', { id: bram.id }, S.admin.token);
  const C2 = await new Phone(cees, L).sync();
  ok('account weg: Cees houdt de lijst', C2.meta.owner === cees.id && C2.meta.members.length === 1 && C2.show.includes('Van Bram'), C2.meta);
  ok('en van Bram blijft geen nummer over', S.sql(`SELECT COUNT(*) n FROM recepten_samen_items WHERE added_by = ${bram.id}`)[0].n == 0);
  await S.call('samen_leave', { list: L }, cees.token);
  ok('laatste stopt: alles van de lijst weg', ['lists', 'items', 'members', 'seen'].every(t => S.sql(`SELECT COUNT(*) n FROM recepten_samen_${t} WHERE ${t === 'lists' ? 'id' : 'list_id'} = '${L}'`)[0].n == 0));
  ok('gewone uitnodiging werkt nog', (await S.call('invite_info', { code: (await S.call('invite_create', {}, anna.token)).data.code })).data.list === undefined);
  ok('geen waarschuwingen van PHP', !S.phpErrors().length, S.phpErrors().slice(0, 5));
} catch (e) { console.error(e); bad++; } finally { S.stop(); }
console.log(bad ? `\n${bad} fout` : '\nAlles goed');
process.exit(bad ? 1 : 0);
