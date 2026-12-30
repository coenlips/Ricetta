// Weekmail op de echte server: draait met `node server/weekmail.mjs` (zie start.mjs voor de database).
// De mail gaat naar een nep-mailserver op dit toestel; er wordt niets echt verstuurd. Het tijdstip geven we mee, de klok blijft staan.
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { start } from './start.mjs';

// Nep-mailserver: bewaart wat binnenkomt. Met accept = false weigert hij de ontvanger.
const mails = [];
let accept = true;
const smtp = createServer(c => {
  let buf = '', data = null;
  c.on('error', () => {});
  c.write('220 nep\r\n');
  c.on('data', d => {
    buf += d;
    for (let i; (i = buf.indexOf('\r\n')) >= 0;) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data !== null) {
        if (line === '.') { mails.push(data); data = null; c.write('250 ok\r\n'); } else data += line + '\n';
      } else if (/^DATA/i.test(line)) { data = ''; c.write('354 ga\r\n'); }
      else if (/^QUIT/i.test(line)) c.end('221 dag\r\n');
      else if (/^RCPT/i.test(line) && !accept) c.write('451 nu niet\r\n');
      else c.write('250 ok\r\n');
    }
  });
});
await new Promise(r => smtp.listen(0, '127.0.0.1', r));

const S = await start({ port: 8896 });
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FOUT'} ${name}`, cond ? '' : JSON.stringify(extra)); if (!cond) bad++; };

const config = join(S.dir, 'config.php');
writeFileSync(config, readFileSync(config, 'utf8')
  .replace("SMTP_HOST=''", "SMTP_HOST='127.0.0.1'")
  .replace('SMTP_PORT=25', `SMTP_PORT=${smtp.address().port}`)
  .replace("ADMIN_EMAIL=''", "ADMIN_EMAIL='beheer@example.nl'"));

// send_week_mail aanroepen met een Nederlandse tijd ('2027-01-02 18:00'); geeft terug wat de functie antwoordt
const run = promisify(execFile);
const warnings = [];   // waarschuwingen van PHP tijdens de weekmail zelf
const at = async when => {
  const code = `register_shutdown_function(function () use ($argv) { while (ob_get_level()) ob_end_clean();
      fwrite(STDERR, "\\n@@" . send_week_mail(new DateTimeImmutable($argv[2], new DateTimeZone('Europe/Amsterdam')))); });
    ob_start(); $_GET['action'] = 'geen'; $_SERVER['REQUEST_METHOD'] = 'POST'; include $argv[1];`;
  const { stderr } = await run('php', ['-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'error_log=', '-d', 'error_reporting=E_ALL', '-r', code, join(S.dir, 'api.php'), when], { encoding: 'utf8' });
  const m = stderr.lastIndexOf('@@');
  if (m < 0) throw new Error(stderr.slice(0, 500) || 'geen antwoord');
  warnings.push(...stderr.slice(0, m).split('\n').filter(l => /PHP (Warning|Notice|Deprecated|Fatal|Parse)/.test(l)));
  return stderr.slice(m + 2);
};
const clear = () => { S.sql("DELETE FROM recepten_kv WHERE k = 'week_mail'"); mails.length = 0; accept = true; };
const state = () => JSON.parse(S.sql("SELECT v FROM recepten_kv WHERE k = 'week_mail'")[0]?.v ?? 'null');
const subject = m => /^Subject: (.*)$/m.exec(m)?.[1];

try {
  // Niet op het verkeerde moment: vrijdag, zaterdag vóór 18:00, zondag en doordeweeks (winter- en zomertijd)
  clear();
  for (const when of ['2027-01-01 18:00', '2027-01-01 23:59', '2027-01-02 00:00', '2027-01-02 17:59', '2027-01-03 00:00', '2027-01-03 17:59', '2027-01-03 18:00', '2027-01-03 23:59',
    '2027-01-04 18:00', '2027-01-05 18:00', '2027-01-06 18:00', '2027-01-07 18:00', '2027-07-02 18:00', '2027-07-03 17:59', '2027-07-04 18:00']) {
    const r = await at(when);
    ok(`geen mail op ${when}`, r === 'nog niet', r);
  }
  ok('en er is niets verstuurd of bijgehouden', mails.length === 0 && state() === null, { n: mails.length, s: state() });

  // Zaterdag vanaf 18:00 precies één mail: winter, zomer en de zaterdagen rond het verzetten van de klok
  for (const day of ['2027-01-02', '2027-03-27', '2027-07-03', '2027-10-30', '2027-11-06']) {
    clear();
    const got = [await at(`${day} 17:59`), await at(`${day} 18:00`), await at(`${day} 18:00`), await at(`${day} 18:31`), await at(`${day} 23:59`)];
    ok(`één mail op zaterdag ${day}`, got.join() === 'nog niet,verstuurd,al gedaan,al gedaan,al gedaan' && mails.length === 1, { got, n: mails.length });
  }
  clear();
  await at('2027-07-03 18:00');
  ok('mail gaat naar de beheerder, met weeknummer', mails[0]?.includes('To: <beheer@example.nl>') && subject(mails[0]) === 'Ricetta: cijfers van week 26', mails[0]?.slice(0, 300));

  // Twee cronjobs tegelijk
  clear();
  const same = await Promise.all(Array.from({ length: 8 }, () => at('2027-01-02 18:00')));
  ok('8 keer tegelijk: één mail', mails.length === 1 && same.filter(r => r === 'verstuurd').length === 1, { same, n: mails.length });

  // Overgang: het oude bestand stuurde op zondag 27 december (week 52); de zaterdag erna komt gewoon
  clear();
  const sunday = Date.parse('2026-12-27T18:00:00+01:00') / 1000;
  S.sql(`INSERT INTO recepten_kv (k, v) VALUES ('week_mail', '${JSON.stringify({ ok: true, week: '2026-52', tries: 1, at: sunday })}')`);
  ok('na een zondagmail komt de eerste zaterdag (2 januari 2027) gewoon', await at('2027-01-02 18:00') === 'verstuurd' && mails.length === 1 && subject(mails[0]) === 'Ricetta: cijfers van week 53', { mails: mails.map(subject), s: state() });
  ok('dat telt als week 53 van 2026', state()?.week === '2026-53', state());
  // Jaarwisseling: daarna week 1 en 2 van 2027
  ok('zaterdag 9 januari: week 1', await at('2027-01-09 18:00') === 'verstuurd' && subject(mails.at(-1)) === 'Ricetta: cijfers van week 1' && state()?.week === '2027-01', state());
  ok('zaterdag 16 januari: week 2', await at('2027-01-16 18:00') === 'verstuurd' && mails.length === 3, state());

  // Mislukt: hooguit drie pogingen, met minstens een half uur ertussen
  clear(); accept = false;
  const tries = [];
  for (const t of ['18:00', '18:01', '18:29', '18:30', '18:59', '19:00', '19:30', '23:59']) tries.push(await at(`2027-01-02 ${t}`));
  ok('drie pogingen, niet meer', tries.join() === 'mislukt,al gedaan,al gedaan,mislukt,al gedaan,mislukt,al gedaan,al gedaan' && state()?.tries === 3 && state()?.ok === false, { tries, s: state() });
  accept = true;
  ok('de week erna begint opnieuw', await at('2027-01-09 18:00') === 'verstuurd' && mails.length === 1 && state()?.tries === 1, state());
  clear(); accept = false;
  const first = await at('2027-01-02 18:00');
  accept = true;
  const retry = [first, await at('2027-01-02 18:30'), await at('2027-01-02 19:00')];
  ok('opnieuw proberen lukt, daarna niet nog eens', retry.join() === 'mislukt,verstuurd,al gedaan' && mails.length === 1, { retry, n: mails.length });

  warnings.push(...S.phpErrors());
  ok('geen waarschuwingen van PHP', !warnings.length, warnings.slice(0, 5));
} catch (e) { console.error(e); bad++; } finally { S.stop(); smtp.close(); }
console.log(bad ? `\n${bad} fout` : '\nAlles goed');
process.exit(bad ? 1 : 0);
