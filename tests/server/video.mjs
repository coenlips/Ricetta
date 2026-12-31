// Lezen van wat Instagram en TikTok teruggeven, zonder die sites te bezoeken: de functies uit server/api.php met verzonnen antwoorden.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const api = fileURLToPath(new URL('../../server/api.php', import.meta.url));
// api.php stopt zelf (onbekende actie, geen config); daarna zijn de functies er wel
const call = (fn, ...args) => {
  const r = spawnSync('php', ['-d', 'display_errors=0', '-r', `$a = json_decode($argv[2], true); register_shutdown_function(function () use ($a, $argv) { while (ob_get_level()) ob_end_clean(); fwrite(STDERR, "\\n@@" . json_encode($argv[1](...$a))); }); ob_start(); $_GET['action'] = 'geen'; $_SERVER['REQUEST_METHOD'] = 'POST'; include '${api}';`, fn, JSON.stringify(args)], { encoding: 'utf8' });
  const m = r.stderr.lastIndexOf('@@');
  if (m < 0) throw new Error(r.stderr.slice(0, 500) || 'geen antwoord');
  return JSON.parse(r.stderr.slice(m + 2));
};
let bad = 0;
const ok = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want), c = g === w; console.log(`${c ? 'OK  ' : 'FOUT'} ${name}`, c ? '' : `\n   kreeg ${g}\n   wil   ${w}`); if (!c) bad++; };

for (const [url, want] of [
  ['https://www.instagram.com/reel/AbC-12_xyz/?hvrq=abc', ['Instagram', 'https://www.instagram.com/reel/AbC-12_xyz/', 'AbC-12_xyz']],
  ['https://instagram.com/kok.naam/reel/AbC12xyz', ['Instagram', 'https://www.instagram.com/reel/AbC12xyz/', 'AbC12xyz']],
  ['https://www.instagram.com/reels/AbC12xyz/', ['Instagram', 'https://www.instagram.com/reel/AbC12xyz/', 'AbC12xyz']],
  ['https://m.instagram.com/p/AbC12xyz/', ['Instagram', 'https://www.instagram.com/p/AbC12xyz/', 'AbC12xyz']],
  ['https://www.instagram.com/kok.naam/', null],
  ['https://www.tiktok.com/@kok.naam/video/7708736000419260000?_r=1', ['TikTok', 'https://www.tiktok.com/@kok.naam/video/7708736000419260000', '7708736000419260000']],
  ['https://m.tiktok.com/v/7708736000419260000.html', ['TikTok', 'https://www.tiktok.com/@/video/7708736000419260000', '7708736000419260000']],
  ['https://vm.tiktok.com/ZGabcdefg/', null],
  ['https://www.instagram.com.kwaad.nl/reel/AbC12xyz/', null],
  ['https://kwaad.nl/www.tiktok.com/@a/video/7708736000419260000', null],
]) ok(`adres ${url}`, call('video_ref', url), want);
for (const [url, want] of [['https://vm.tiktok.com/x', 'TikTok'], ['https://VT.tiktok.com/x', 'TikTok'], ['https://instagram.com/share/x', 'Instagram'], ['https://nottiktok.com/x', ''], ['https://tiktok.com.kwaad.nl/', '']]) ok(`site ${url}`, call('video_site', url), want);

for (const [naam, status, url, want] of [
  ['TikTok weigert', 403, 'https://vm.tiktok.com/ZGabcdefg/', true], ['TikTok: te druk', 429, 'https://vt.tiktok.com/x/', true], ['storing', 503, 'https://www.tiktok.com/t/x/', true],
  ['inlogpagina TikTok', 200, 'https://www.tiktok.com/login?redirect_url=x', true], ['inlogpagina Instagram', 200, 'https://www.instagram.com/accounts/login/?next=x', true],
  ['geen doorverwijzing', 200, 'https://vm.tiktok.com/ZGabcdefg/', true], ['Instagram delen zonder doorverwijzing', 200, 'https://www.instagram.com/share/reel/abc', true],
  ['link bestaat niet meer', 404, 'https://vm.tiktok.com/ZGabcdefg/', false], ['profiel', 200, 'https://www.tiktok.com/@login', false], ['hoofdpagina', 200, 'https://www.tiktok.com/', false],
  ['andere site', 302, 'https://voorbeeldkeuken.nl/login', false],
]) ok(`korte link, ${naam}: ${want ? 'geweigerd' : 'geen video'}`, call('video_refused', status, url), want);

const cdn = 'https://scontent-ams2-1.cdninstagram.com/v/a.jpg?x=1';
ok('Instagram: tekst, maker en foto', call('instagram_read', JSON.stringify({ title: 'Pasta 🍝\r\n\r\n• 200 g   pasta', author_name: 'kok.naam', thumbnail_url: cdn, html: '<script>' })), { text: 'Pasta 🍝\n\n• 200 g pasta', author: 'kok.naam', image: cdn });
ok('Instagram: foto van elders niet', call('instagram_read', JSON.stringify({ title: 'x', author_name: '<b>kok</b>', thumbnail_url: 'https://kwaad.nl/cdninstagram.com/a.jpg' })), { text: 'x', author: 'bkokb', image: '' });
for (const [n, v] of [['inlogpagina', '<html>Log in</html>'], ['geen tekst', '{"version":"1.0"}'], ['tekst is een lijst', '{"title":["a"]}'], ['leeg', '']]) ok(`Instagram: ${n}`, call('instagram_read', v), null);

const cover = 'https://p16-sign-va.tiktokcdn.com/obj/a.jpeg?x=1';
const embed = d => `<html><script id="__FRONTITY_CONNECT_STATE__" type="application/json">${JSON.stringify(d)}</script></html>`;
ok('TikTok: pagina voor websites', call('tiktok_read', embed({ source: { data: { '/embed/v2/77': { videoData: { itemInfos: { text: 'Soep #fy', covers: [cover] }, authorInfos: { uniqueId: 'kok' } } } } } })), { text: 'Soep #fy', author: 'kok', image: cover });
ok('TikTok: gewone pagina', call('tiktok_read', `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({ __DEFAULT_SCOPE__: { 'webapp.video-detail': { itemInfo: { itemStruct: { desc: 'Soep\nmet ui', author: { uniqueId: 'kok' }, video: { cover } } } } } })}</script>`), { text: 'Soep\nmet ui', author: 'kok', image: cover });
ok('TikTok: video weg', call('tiktok_read', embed({ source: { data: { '/embed/v2/77': { isError: true } } } })), null);
ok('TikTok: controlepagina', call('tiktok_read', '<html>Verify to continue</html>'), null);

// De actie zelf, met een account en een echte database. Geen van deze gevallen gaat naar Instagram of TikTok.
const { start } = await import('./start.mjs');
const S = await start({ port: 8895 });
try {
  const reel = 'https://www.instagram.com/reel/AbC12xyz/', u = await S.user('Kok');
  ok('zonder inloggen: nee', (await S.call('video_info', { url: reel })).status, 401);
  ok('andere site: nee', (await S.call('video_info', { url: 'https://kwaad.nl/instagram.com/reel/AbC12xyz/' }, u.token)).status, 400);
  S.sql("INSERT INTO recepten_kv (k, v) VALUES ('video_uit', '1')");
  ok('uitgezet door de beheerder', (await S.call('video_info', { url: 'instagram.com/reel/AbC12xyz' }, u.token)).data, { blocked: true, site: 'Instagram', url: 'https://instagram.com/reel/AbC12xyz' });
  ok('uitgezet telt niet mee', S.sql(`SELECT COUNT(*) n FROM recepten_fails WHERE name_key = 'video:${u.id}'`)[0].n == 0, true);
  S.sql("DELETE FROM recepten_kv WHERE k = 'video_uit'");
  S.sql(`INSERT INTO recepten_fails (name_key, ip, at) VALUES ${Array(40).fill(`('video:${u.id}', '', ${Date.now()})`).join()}`);
  ok('na veertig keer op een dag: nee', (await S.call('video_info', { url: reel }, u.token)).status, 429);
  ok('de pagina zelf wordt niet opgehaald', (await S.call('fetch', { url: reel }, u.token)).data.blocked, true);
  // Websites en foto's: ook een grens per dag. 127.0.0.1 mag de server nooit ophalen (400), maar het telt wel mee
  const intern = 'http://127.0.0.1/', rijen = (soort, n) => S.sql(`INSERT INTO recepten_fails (name_key, ip, at) VALUES ${Array(n).fill(`('${soort}:${u.id}', '', ${Date.now()})`).join()}`);
  rijen('page', 99); rijen('image', 199);
  ok('website nummer honderd mag nog', (await S.call('fetch', { url: intern }, u.token)).status, 400);
  const vol = await S.call('fetch', { url: intern }, u.token);
  ok('daarna niet meer, met uitleg', [vol.status, /morgen/.test(vol.data.error)], [429, true]);
  ok('foto nummer tweehonderd mag nog', (await S.call('image', { url: intern }, u.token)).status, 400);
  ok('daarna geen foto meer', (await S.call('image', { url: intern }, u.token)).status, 429);
  const ander = await S.user('Ander');
  ok('een ander account merkt er niets van', [(await S.call('fetch', { url: intern }, ander.token)).status, (await S.call('image', { url: intern }, ander.token)).status], [400, 400]);
  S.sql(`UPDATE recepten_fails SET at = ${Date.now() - 25 * 3600e3} WHERE name_key IN ('page:${u.id}', 'image:${u.id}')`);
  ok('een dag later mag het weer', [(await S.call('fetch', { url: intern }, u.token)).status, (await S.call('image', { url: intern }, u.token)).status], [400, 400]);
  // Bij een mislukte video bewaren we niet welke het was, ook niet als een oudere app de link meestuurt
  const oud = Date.now() - 25 * 3600e3;
  S.sql(`INSERT INTO recepten_import_fails (user_id, site, url, reason, status, at) VALUES (${u.id}, 'vm.tiktok.com', 'https://vm.tiktok.com/oud/', 'blocked', 0, ${oud})`);
  await S.call('import_fail', { site: 'instagram.com', url: reel, reason: 'blocked' }, u.token);
  await S.call('import_fail', { site: 'voorbeeldkeuken.nl', url: 'https://voorbeeldkeuken.nl/soep', reason: 'http', status: 500 }, u.token);
  ok('mislukte video zonder link, website met link', S.sql('SELECT site, url FROM recepten_import_fails ORDER BY site').map(r => [r.site, r.url]), [['instagram.com', ''], ['vm.tiktok.com', ''], ['voorbeeldkeuken.nl', 'https://voorbeeldkeuken.nl/soep']]);
  // De teller per dag en oude inlogpogingen verdwijnen na 24 uur, ook als er niemand inlogt
  S.sql(`UPDATE recepten_fails SET at = ${oud}`); S.sql(`INSERT INTO recepten_fails (name_key, ip, at) VALUES ('iemand', '127.0.0.1', ${oud}), ${Array(40).fill(`('video:${u.id}', '', ${Date.now()})`).join()}`);
  await S.call('video_info', { url: reel }, u.token);
  const teOud = () => +S.sql(`SELECT COUNT(*) n FROM recepten_fails WHERE at < ${Date.now() - 24 * 3600e3}`)[0].n;
  ok('na 24 uur gewist bij een video', teOud(), 0);
  S.sql(`INSERT INTO recepten_fails (name_key, ip, at) VALUES ('iemand', '127.0.0.1', ${oud})`);
  spawnSync('php', [`${S.dir}/cron.php`], { timeout: 3000 });   // loopt anders een minuut door
  ok('en door de cronjob, ook als niemand iets doet', teOud(), 0);
  ok('geen waarschuwingen van PHP', S.phpErrors(), []);
} finally { S.stop(); }
console.log(bad ? `\n${bad} fout` : '\nAlles goed');
process.exit(bad ? 1 : 0);
