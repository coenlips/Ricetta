// Tests met de echte server erbij (en een lege testdatabase, zie start.mjs): npx playwright test -c server
const base = require('../playwright.config.js');
module.exports = { ...base, testDir: __dirname, testMatch: /\.e2e\.js$/, workers: 1, timeout: 90_000, use: { ...base.use, actionTimeout: 8000 },
  webServer: { ...base.webServer, cwd: require('path').join(__dirname, '..') }, projects: base.projects.filter(p => p.name === 'iphone').map(({ testIgnore, ...p }) => p) };
