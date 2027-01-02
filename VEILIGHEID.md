# Veiligheid en onderhoud van Ricetta

Laatste controle: 2 januari 2027 (app 1.97.2).

## Gebruikte onderdelen van anderen

| Onderdeel | Versie in Ricetta | Nieuwste (jan 2027) | Waar | Licentie | Waarvoor |
|---|---|---|---|---|---|
| tesseract.js | 7.0.0 | 7.0.0 | `vendor/tesseract/` | Apache-2.0 | Tekst lezen uit een screenshot (alleen in de browser) |
| tesseract.js-core | 7.0.0 | 7.0.0 | `vendor/tesseract/` | Apache-2.0 | Rekenhart (wasm) van tesseract |
| Nederlandse taaldata (tessdata nld) | 4.0.0_best_int | – | `vendor/tesseract/lang/` | Apache-2.0 | Taalgegevens voor tekst lezen |
| zxing-wasm | 3.1.9 | 3.1.9 | `vendor/zxing/` | MIT | Barcodes scannen (klantkaarten) |
| QR Code Generator (Kazuhiko Arase, `qrcode-generator`) | 2.0.4 | 2.0.4 | `vendor/qrcode.js` | MIT | QR-code op de pdf |
| NEVO-tabel van het RIVM (voedingswaarden) | 2025/9.0 | 2025/9.0 | `data/nevo.json` (gemaakt met `tools/nevo2json.py`) | CC BY 4.0, bron vermelden | Voedingswaarde per portie. Komt ongeveer één keer per jaar uit; nieuwe versie downloaden bij het RIVM en omzetten |
| @playwright/test | 1.66.1 | 1.66.1 | `tests/` | Apache-2.0 | Alleen voor de automatische tests, niet in de app |

`npm audit` op deze versies: geen bekende kwetsbaarheden (2 januari 2027). Ook geen meldingen van Dependabot.

De server (`server/api.php`, `server/cron.php`) is gewone PHP zonder onderdelen van anderen. Wel belangrijk:

- **PHP-versie bij Webreus:** 8.6 (gecontroleerd op 12 december 2026). Kijk elke maand of die nog beveiligingsupdates krijgt.
- **MySQL/MariaDB** wordt door Webreus bijgehouden.

Alle onderdelen staan op de eigen site. De app laadt geen scripts, lettertypes of opmaak van een CDN of een andere site.

**Eén uitzondering voor gegevens: Open Food Facts** (sinds 13 december 2026). Scan je een product bij Boodschappen, dan vraagt de app de naam, de productinformatie en het plaatje op bij `world.openfoodfacts.org` en `images.openfoodfacts.org`. Alleen de streepjescode gaat daarheen; Open Food Facts ziet wel het IP-adres. Alles wat terugkomt, wordt ge-escaped. Gegevens ophalen mag volgens de Content-Security-Policy alleen bij de eigen site, de eigen server en deze twee adressen (plaatjes tonen mag van elk https-adres). Dit staat ook in de privacyverklaring.

Alleen de app komt online. GitHub Pages zet alleen de bestanden neer die de app en de pagina `over/` nodig hebben (zie `.github/workflows/pages.yml`). `server/`, `tests/`, `tools/`, `README.md` en `VEILIGHEID.md` staan niet op ricetta-app.nl.

## Wat er al goed geregeld is

- Wachtwoorden met `password_hash`, inlogcodes als sha256-hash.
- Pogingen beperkt: 5 per naam en 20 per IP per kwartier.
- Alle databasevragen met `prepare()` (geen SQL-injectie).
- Elke gebruiker ziet alleen de eigen recepten. Gedeelde recepten alleen met toestemming (`can_view`): standaard voor je hele brigade (sinds 1.95.0, `book_vis = 'brigade'`, alleen wie in `recepten_contacts` staat), of voor iedereen in Ricetta. Kiezen per brigadelid of met niemand delen kan alleen nog in een app van vóór 1.95. Een recept op privé (`shared = 0`) geeft de server nooit aan een ander. Notities in een gedeeld recept gaan wel mee (keuze van Coen). Uitzondering: een recept dat je zelf in een week of diner van Samen plannen zet, kan iedereen die meedoet openen, ook als het op privé staat; het venster zegt dat erbij.
- CORS alleen voor de eigen app (en de Paklijst voor het postvak).
- Foto's alleen als echte jpg, png of webp (`real_image`). Uitzondering: de foto bij een afbeelding met naam in een menu controleert alleen de app (`okPhoto` in menus.js, alleen data:jpeg/png/webp) en wordt altijd ge-escaped; alleen de eigenaar ziet zijn menu's.
- Recepten van websites ophalen: alleen openbare adressen, elke doorverwijzing opnieuw gecontroleerd. Hooguit 100 pagina's en 200 foto's per account per dag (sinds 1.86.1).
- Tekst onder een video (Instagram, TikTok, sinds 1.85.0): alleen vaste adressen van die twee sites, geen inloggegevens of cookies, hooguit 40 per account per dag. De app ontvangt platte tekst en een foto-adres van hun eigen fotoservers; tekst wordt ge-escaped. Lukt het ophalen niet, dan bewaren we alleen bij welke site, niet welke video. Uitzetten kan met `video_uit` in `recepten_kv`.
- `config.php` (met het databasewachtwoord) staat niet in git.
- Bij delen zijn alleen namen zichtbaar van mensen die elkaar kennen (`recepten_contacts`, sinds 1.82.0). Verder is een naam te zien bij wie met iedereen in Ricetta deelt, en voor wie een deellink of uitnodiging van diegene opent. Verbinden gaat met een uitnodiging: de code staat alleen als hash in de database, werkt een week en voor één persoon (codes uit een app van vóór 1.92 hooguit tien keer). Foute codes en geweigerde aanmeldingen zijn beperkt per internetadres.
- Een connectie vragen kan ook met een e-mailadres (`recepten_asks`). Het antwoord is altijd hetzelfde en de server zoekt niets op over dat adres, zodat niemand kan aflezen of er een account is, of dat de ander weigerde. Hooguit 10 verzoeken per dag en 20 tegelijk open. De ontvanger moet het adres hebben bevestigd. Mail en melding gaan later via de cronjob, hooguit één keer per dag per ontvanger. Verzoeken gaan na 30 dagen weg, weigeringen (`recepten_blocks`) na 90 dagen.
- Gedeelde boodschappenlijst (proef, sinds 1.82.1): alleen wie meedoet, kan een lijst lezen of wijzigen; dat wordt bij elk verzoek opnieuw gekeken. Alleen de maker nodigt uit, met een code voor één persoon, en kan iemand weghalen. Hooguit 500 boodschappen, 10 mensen en 20 lijsten. Van een boodschap bewaart de server alleen bekende velden; plaatjes alleen als echte kleine foto of van Open Food Facts. Klantkaarten en de koppeling met de Paklijst gaan nooit mee.
- Samen plannen (proef, server sinds 1.88.5, weken in de app sinds 1.89.0, diners sinds 1.90.0): alleen wie meedoet, kan de weken, diners en recepten van een omgeving lezen of wijzigen; dat wordt bij elk verzoek opnieuw gekeken. Vragen kan alleen de Chef-kok (wie begon) en, sinds 1.98.0, een Sous-chef, en alleen aan mensen die diegene zelf kent; iemand doet pas mee na een eigen ja. De server controleert de rol bij elk verzoek; de Chef-kok kan door niemand worden weggehaald. Van een recept gaat een kopie mee zonder notities en links, en je kunt alleen je eigen recepten bijwerken. Verwijderd: na 30 dagen gewist. Bij het verwijderen van een account verdwijnen ook de recepten van die persoon uit de omgeving. Hooguit 400 weken en diners per omgeving.
- Back-up van de database terugzetten: zet eerst het samen plannen uit (`omg_uit` = 1 in de tabel `recepten_kv`) en pas weer aan als alles terug is. Anders kan een telefoon een half teruggezette server zien, en verdwijnen gerechten uit gezamenlijke weken.
- Nieuwe accounts delen met niemand, tot iemand daar zelf voor kiest (sinds 1.81.0).
- De pagina bij een deellink (`server/deel.php`) toont alleen de naam en de foto van een recept dat iemand zelf met een link deelt. Teksten worden ge-escaped, er geldt een eigen Content-Security-Policy en zoekmachines mogen de pagina niet opnemen.
- Herkomst tellen: alleen een kanaal van een vaste lijst, los van naam en account.

## Nagekeken op 2 januari 2027 (1.97.2)

Niets hoefde in de code verbeterd te worden. Nagekeken is alles wat sinds 26 december veranderd is (1.80 tot en met 1.97.2), vooral de server:

1. **Keukenbrigade** (uitnodigen met een link, een code of een e-mailadres): codes staan alleen als hash in de database en werken een week, voor één persoon (een code uit een app van vóór 1.92 hooguit tien keer). Een verzoek per e-mail verraadt nooit of iemand een account heeft. Delen, iemand kiezen en uitnodigen voor Samen plannen kan alleen nog met je eigen brigade.
2. **Samen plannen en de gedeelde boodschappenlijst:** alleen wie meedoet, kan iets lezen of wijzigen; de server kijkt dat bij elk verzoek opnieuw na. Alleen de maker kan mensen uitnodigen of weghalen.
3. **Recepten uit een video:** de server haalt alleen iets op bij de vaste adressen van Instagram en TikTok en hun fotoservers, met een daglimiet. De tekst die terugkomt, wordt ge-escaped.
4. Alle nieuwe databasevragen gebruiken `prepare()`. CORS en de extra headers zijn niet veranderd. In de nieuwe schermen (brigade, weken, samen plannen, lijstjes) wordt alle tekst van anderen ge-escaped, er zijn geen inline `onclick` en de app laadt niets nieuws van andere sites.

## Verbeterd op 26 december 2026 (1.79.1)

1. **Testhulpmiddel bijgewerkt:** @playwright/test van 1.66.0 naar 1.66.1. Dat zit alleen in de automatische tests, niet in de app.
2. Nagekeken: de nieuwe code van 1.74 tot en met 1.79.1 (boodschappen vegen en slepen, menu's met vinkjes, menukaart als afbeelding). Teksten van gebruikers worden overal ge-escaped en de app laadt niets nieuws van andere sites. De server is niet veranderd.

## Verbeterd op 19 december 2026 (1.73.2)

1. **De laatste ruwe gegevens worden ge-escaped:** de emoji van een boodschappenlijstje en van een menu, foto-adressen in menu's en lijstjes, en het aantal porties of personen. Met een aangepast back-upbestand (of bij de porties: een toegestuurd recept) had daar html in kunnen staan. Scripts werden al tegengehouden, maar neptekst of een neplink niet.
2. **Content-Security-Policy op de Over-pagina's** (`over/` en `over/en/`). Die staan op hetzelfde adres als de app, maar hadden deze bescherming nog niet. Het script staat nu in `over/over.js` en er is geen inline `onclick` meer.

## Verbeterd op 12 december 2026

1. **Alleen de app online.** Voorheen zette de publicatie de hele repo op ricetta-app.nl, ook `server/api.php`, `server/cron.php`, `tests/`, `tools/`, de README en dit bestand. Nu alleen de bestanden die de app nodig heeft, net als bij de Paklijst, de knutselkast en Canasta. Zo kan niemand de servercode of de testbestanden meer via de website bekijken.
2. **PHP 8.6 bij Webreus** (gecontroleerd op 12 december 2026).

## Verbeterd bij de controle van 11 december 2026 (1.64.0)

1. **Content-Security-Policy** in `index.html`. De browser voert alleen scripts van de eigen site uit, ook als er ooit iets kwaads in een recept terechtkomt.
2. **Foto-adressen worden altijd ge-escaped** in de html (bescherming tegen scripts in een gedeeld recept). Inline `onload`/`onerror` is vervangen door één centrale afhandeling.
3. **Pushmeldingen alleen naar echte pushdiensten**: Apple, Google, Mozilla en Microsoft. Daarvoor kon iemand de server naar elk https-adres laten sturen.
4. **Recepten ophalen:** de server verbindt met precies het adres dat gecontroleerd is (tegen DNS-trucs) en alleen via de gewone poorten.
5. **Extra headers op de API:** `nosniff`, `no-referrer` en `X-Frame-Options`.
6. Een nieuw wachtwoord via "Wachtwoord vergeten" volgt dezelfde regels als bij het aanmaken.

## Kleine punten om te onthouden

- `signup` laat zien of een naam of e-mailadres al een account heeft. Dat is gebruikelijk en lastig te vermijden; sinds 1.82.0 hooguit 10 geweigerde pogingen per uur per internetadres. `verify_poll` kijkt alleen nog naar accounts van de laatste week.
- Bij de overstap naar de brigade (1.82 en 1.95) zijn contacten gemaakt uit wie elkaar ooit een recept stuurde, in beide richtingen, en wie met niemand of een paar mensen deelde, deelt sindsdien met de hele brigade. Recepten op privé blijven privé. Wie vroeger recepten naar veel mensen stuurde, kan zo brigadelid van al die mensen zijn geworden: een eenmalige controle in de database is verstandig.
- Een gebruikte uitnodiging voor een boodschappenlijst kan iemand die al op die lijst staat, nog één keer gebruiken om weer brigadelid van de maker te worden. Alleen die persoon zelf kan dat, met een code van de maker.
- `hello`/`via` (herkomst tellen) werkt zonder inloggen, dus iemand kan de tellingen opblazen. Geen privacyrisico: alleen kanalen van een vaste lijst.
- De oude actie `request_account` maakt nog zonder bevestiging een account. Hij is beperkt tot 3 per uur per IP. Weghalen kan zodra niemand meer een heel oude versie van de app gebruikt.

## Maandelijkse controle

1. Vergelijk de versies in de tabel hierboven met `npm view <naam> version`.
2. Zoek bij elk onderdeel naar beveiligingsmeldingen (GitHub Security Advisories, `npm audit`).
3. Controleer de PHP-versie bij Webreus.
4. Werk een onderdeel bij als er een beveiligingsprobleem is of als hij ver achterloopt. Draai daarna de tests (`cd tests && npx playwright test --trace off`).
5. Werk de datum en de tabel hierboven bij.
