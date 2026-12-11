// Automatische tests van Ricetta. De app draait lokaal (zonder server-API), in een nagebootste iPhone en iPad.
// Lokaal draaien: cd tests && npm install && npm test
const { defineConfig, devices } = require('@playwright/test');
const fs = require('fs');
// In de cloudomgeving van Claude staat een vaste Chromium klaar; elders (en in GitHub) de eigen browser van Playwright
const localChromium = !process.env.CI && fs.existsSync('/opt/pw-browsers/chromium') ? { launchOptions: { executablePath: '/opt/pw-browsers/chromium' } } : {};

module.exports = defineConfig({
  testDir: '.',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  // Nederlandse browser: de app is dan Nederlands (taal.spec.js test het Engels)
  use: { baseURL: 'http://localhost:8123', trace: 'off', locale: 'nl-NL', ...localChromium },
  webServer: {
    command: 'python3 -m http.server 8123 --bind 127.0.0.1 --directory ..',
    url: 'http://localhost:8123/index.html',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 14'], browserName: 'chromium' }, testIgnore: /ipad\.spec\.js/ },
    { name: 'ipad', use: { ...devices['iPad Pro 11 landscape'], browserName: 'chromium' }, testMatch: /ipad\.spec\.js/ },
  ],
});
