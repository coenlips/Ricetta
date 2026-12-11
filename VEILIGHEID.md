# Veiligheid en onderhoud van Ricetta

Laatste controle: 11 december 2026 (app 1.64.2, alle onderdelen bijgewerkt)

## Gebruikte onderdelen van anderen

| Onderdeel | Versie in Ricetta | Nieuwste (dec 2026) | Waar | Licentie | Waarvoor |
|---|---|---|---|---|---|
| tesseract.js | 7.0.0 | 7.0.0 | `vendor/tesseract/` | Apache-2.0 | Tekst lezen uit een screenshot (alleen in de browser) |
| tesseract.js-core | 7.0.0 | 7.0.0 | `vendor/tesseract/` | Apache-2.0 | Rekenhart (wasm) van tesseract |
| Nederlandse taaldata (tessdata nld) | 4.0.0_best_int | – | `vendor/tesseract/lang/` | Apache-2.0 | Taalgegevens voor tekst lezen |
| zxing-wasm | 3.1.9 | 3.1.9 | `vendor/zxing/` | MIT | Barcodes scannen (klantkaarten) |
| QR Code Generator (Kazuhiko Arase, `qrcode-generator`) | 2.0.4 | 2.0.4 | `vendor/qrcode.js` | MIT | QR-code op de pdf |
| NEVO-tabel van het RIVM (voedingswaarden) | 2025/9.0 | 2025/9.0 | `data/nevo.json` (gemaakt met `tools/nevo2json.py`) | CC BY 4.0, bron vermelden | Voedingswaarde per portie. Komt ongeveer één keer per jaar uit; nieuwe versie downloaden bij het RIVM en omzetten |
| @playwright/test | 1.66.0 | 1.66.0 | `tests/` | Apache-2.0 | Alleen voor de automatische tests, niet in de app |

`npm audit` op deze versies: geen bekende kwetsbaarheden (11 december 2026).

De server (`server/api.php`, `server/cron.php`) is gewone PHP zonder onderdelen van anderen. Wel belangrijk:

- **PHP-versie bij Webreus.** Kijk in het controlepaneel welke versie draait. PHP 8.2 krijgt na 31 december 2026 geen beveiligingsupdates meer. Kies PHP 8.3 of 8.4.
- **MySQL/MariaDB** wordt door Webreus bijgehouden.

Alle onderdelen staan op de eigen site. De app laadt niets van een CDN of een andere site.

## Wat er al goed geregeld is

- Wachtwoorden met `password_hash`, inlogcodes als sha256-hash.
- Pogingen beperkt: 5 per naam en 20 per IP per kwartier.
- Alle databasevragen met `prepare()` (geen SQL-injectie).
- Elke gebruiker ziet alleen de eigen recepten. Gedeelde Ricette alleen met toestemming (`can_view`).
- CORS alleen voor de eigen app (en de Paklijst voor het postvak).
- Foto's alleen als echte jpg, png of webp (`real_image`).
- Recepten van websites ophalen: alleen openbare adressen, elke doorverwijzing opnieuw gecontroleerd.
- `config.php` (met het databasewachtwoord) staat niet in git.

## Verbeterd bij deze controle (1.64.0)

1. **Content-Security-Policy** in `index.html`. De browser voert alleen scripts van de eigen site uit, ook als er ooit iets kwaads in een recept terechtkomt.
2. **Foto-adressen worden altijd ge-escaped** in de html (bescherming tegen scripts in een gedeeld recept). Inline `onload`/`onerror` is vervangen door één centrale afhandeling.
3. **Pushmeldingen alleen naar echte pushdiensten**: Apple, Google, Mozilla en Microsoft. Daarvoor kon iemand de server naar elk https-adres laten sturen.
4. **Recepten ophalen:** de server verbindt met precies het adres dat gecontroleerd is (tegen DNS-trucs) en alleen via de gewone poorten.
5. **Extra headers op de API:** `nosniff`, `no-referrer` en `X-Frame-Options`.
6. Een nieuw wachtwoord via "Wachtwoord vergeten" volgt dezelfde regels als bij het aanmaken.

## Kleine punten om te onthouden

- `verify_poll` en `signup` laten zien of een e-mailadres al een account heeft. Dat is gebruikelijk en lastig te vermijden.
- De oude actie `request_account` maakt nog zonder bevestiging een account. Hij is beperkt tot 3 per uur per IP. Weghalen kan zodra niemand meer een heel oude versie van de app gebruikt.

## Maandelijkse controle

1. Vergelijk de versies in de tabel hierboven met `npm view <naam> version`.
2. Zoek bij elk onderdeel naar beveiligingsmeldingen (GitHub Security Advisories, `npm audit`).
3. Controleer de PHP-versie bij Webreus.
4. Werk een onderdeel bij als er een beveiligingsprobleem is of als hij ver achterloopt. Draai daarna de tests (`cd tests && npx playwright test --trace off`).
5. Werk de datum en de tabel hierboven bij.
