// Controle van de bestanden: alles wat de app offline bewaart bestaat, en de versienummers kloppen met elkaar.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

test('service worker: alle bestanden bestaan en VERSION past bij APP_VERSION', async () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const files = [...sw.matchAll(/^\s*'([^']+\.[a-z0-9]+)',$/gm)].map(m => m[1]);
  expect(files.length).toBeGreaterThan(10);
  for (const f of files) expect(fs.existsSync(path.join(root, f)), f).toBe(true);
  for (let i = 1; i <= 8; i++) expect(fs.existsSync(path.join(root, `images/placeholders/p${i}.svg`))).toBe(true);
  const v = sw.match(/const VERSION = 'v([\d.]+)'/)[1];
  const a = app.match(/const APP_VERSION = '([\d.]+) /)[1];
  expect(v).toBe(a);
});

test('online zetten: elk script uit index.html staat in de lijst van de GitHub Pages-workflow', async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const yml = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"\/]+\.js)"/g)].map(m => m[1]);
  expect(scripts.length).toBeGreaterThan(10);
  for (const f of scripts) expect(yml, `${f} ontbreekt in pages.yml`).toMatch(new RegExp(`\\s${f.replace('.', '\\.')}\\s`));
});

test('geen geheimen in de repository', async () => {
  expect(fs.existsSync(path.join(root, 'server/config.php')) && !fs.readFileSync(path.join(root, '.gitignore'), 'utf8').includes('server/config.php')).toBe(false);
});
