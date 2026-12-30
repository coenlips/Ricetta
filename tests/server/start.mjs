// Start de echte server (server/api.php) op dit toestel, met een lege testdatabase. Nooit tegen de echte server.
// Nodig: PHP met pdo_mysql en gd, en een MySQL of MariaDB. Instellen met TEST_DB_HOST, TEST_DB_PORT, TEST_DB_NAME, TEST_DB_USER en TEST_DB_PASS.
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const E = process.env;
const db = { host: E.TEST_DB_HOST || '127.0.0.1', port: E.TEST_DB_PORT || '3306', name: E.TEST_DB_NAME || 'ricetta_test', user: E.TEST_DB_USER || 'ricetta', pass: E.TEST_DB_PASS || 'ricetta' };
export const PASSWORD = 'beheer-test-1234';

export async function start({ port = 8897, origins = [] } = {}) {
  if (!/test/.test(db.name)) throw new Error('De naam van de testdatabase moet "test" bevatten: hij wordt eerst leeggemaakt.');
  const dir = mkdtempSync(join(tmpdir(), 'ricetta-server-'));
  cpSync(join(dirname(fileURLToPath(import.meta.url)), '../../server'), dir, { recursive: true });
  const q = v => `'${String(v).replace(/[\\']/g, '\\$&')}'`;
  writeFileSync(join(dir, 'config.php'), `<?php
const DB_HOST=${q(`${db.host};port=${db.port}`)}; const DB_NAME=${q(db.name)}; const DB_USER=${q(db.user)}; const DB_PASS=${q(db.pass)};
const APP_PASSWORD=${q(PASSWORD)}; const ALLOWED_ORIGINS=[${origins.map(q).join(',')}];
const SMTP_HOST=''; const SMTP_PORT=25; const SMTP_SECURE='none'; const SMTP_USER=''; const MAIL_FROM='test@example.nl'; const ADMIN_EMAIL=''; const CRON_KEY='';
`);
  const sql = query => execFileSync('php', ['-r', `$p=new PDO('mysql:host=${db.host};port=${db.port};dbname=${db.name};charset=utf8mb4',$argv[1],$argv[2],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    if($argv[3]==='LEEG'){ $p->exec('SET FOREIGN_KEY_CHECKS=0'); foreach($p->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $t) $p->exec("DROP TABLE \`$t\`"); exit; }
    $s=$p->query($argv[3]); echo json_encode($s->columnCount()?$s->fetchAll(PDO::FETCH_ASSOC):[]);`, db.user, db.pass, query], { encoding: 'utf8' });
  sql('LEEG');
  const log = [];
  const php = spawn('php', ['-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'error_reporting=E_ALL', '-S', `127.0.0.1:${port}`, '-t', dir], { env: { ...E, PHP_CLI_SERVER_WORKERS: '6' }, stdio: ['ignore', 'ignore', 'pipe'] });
  php.stderr.on('data', d => log.push(String(d)));
  const url = `http://127.0.0.1:${port}/api.php`;
  const call = async (action, body = {}, token = '') => {
    const r = await fetch(`${url}?action=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Token': token } : {}) }, body: JSON.stringify(body) });
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = { error: `geen json: ${text.slice(0, 300)}` }; }
    return { status: r.status, data };
  };
  for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const admin = (await call('login', { name: 'Coen', password: PASSWORD })).data;
  if (!admin.token) throw new Error(`Inloggen op de testserver lukt niet: ${JSON.stringify(admin)}\n${log.join('')}`);
  // Account maken en inloggen: { id, name, token, user }
  const user = async name => {
    const made = (await call('user_create', { name }, admin.token)).data;
    const got = (await call('login', { name, password: made.password })).data;
    return { id: made.id, name, token: got.token, user: got.user, password: made.password };
  };
  return { url, dir, call, user, sql: s => JSON.parse(sql(s) || '[]'), admin: { id: admin.user.id, name: 'Coen', token: admin.token, user: admin.user },
    phpErrors: () => log.join('').split('\n').filter(l => /PHP (Warning|Notice|Deprecated|Fatal|Parse)/.test(l)),
    stop: () => { php.kill(); rmSync(dir, { recursive: true, force: true }); } };
}
