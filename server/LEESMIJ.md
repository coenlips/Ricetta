# Back-upserver voor de receptenapp

Deze map gaat op je eigen website (bijv. `https://coenlips.nl/recepten-api/`).

1. Maak in het beheerpaneel van je hoster een MySQL-database met een gebruiker.
2. Kopieer `config.example.php` naar `config.php` en vul de databasegegevens en een
   app-wachtwoord in (daarmee log je de eerste keer in als beheerder). Zet `config.php` nooit op GitHub.
3. Upload `api.php`, `deel.php`, `cron.php`, `config.php` en `index.html` naar de map op je website.
   (`index.html` is leeg en voorkomt dat iemand de inhoud van de map kan bekijken.)
4. Test: open `https://coenlips.nl/recepten-api/api.php?action=ping` → je moet `{"ok":true,"accounts":true}` zien.
5. Zet het adres van `api.php` in `config.js` van de app.

De tabellen worden bij de eerste aanroep vanzelf aangemaakt (of bijgewerkt vanaf een oudere versie).

## Accounts

Iedereen logt in met een **naam en wachtwoord** en heeft een eigen receptenverzameling, boodschappenlijst en postvak.
Wachtwoorden worden alleen als onomkeerbare hash bewaard (`password_hash`). Na 5 foute pogingen voor een naam
(of 20 vanaf hetzelfde internetadres) wordt inloggen een kwartier geblokkeerd.

- **Eerste keer / overstappen vanaf de versie zonder accounts:** log in de app in met je naam en het `APP_PASSWORD`
  uit `config.php`. Dat account wordt de **beheerder** en krijgt alle bestaande recepten en het postvak.
  Daarna kan niemand anders op die manier beheerder worden. Wijzig daarna gerust je wachtwoord in de app.
- **Nieuwe gebruikers** maakt de beheerder aan in de app (Instellingen → Account → Gebruikers beheren). De app maakt
  een tijdelijk wachtwoord; bij de eerste keer inloggen kiest de gebruiker zelf een wachtwoord.
- **Wachtwoord vergeten:** de beheerder geeft in hetzelfde scherm een nieuw tijdelijk wachtwoord.
- Een gebruiker verwijderen verwijdert ook al diens recepten en postvak.

Tabellen: `recepten` (per gebruiker), `recepten_users`, `recepten_tokens`, `recepten_inbox`, `recepten_fails`.

Geen `.htaccess` gebruiken: veel hostingpakketten staan de instelling `Options` daarin niet toe en geven dan een *Internal Server Error*.

## Recepten van websites

`api.php` kan ook receptpagina's en foto's ophalen voor de app (acties `fetch` en `image`, alleen na inloggen).
Daarvoor moet PHP de extensie **curl** hebben (standaard bij de meeste hosters). De server haalt alleen openbare
webadressen op (http/https), nooit adressen binnen het eigen netwerk, en maximaal 4 MB per pagina en 8 MB per foto.
Per account haalt de server hooguit 100 pagina's en 200 foto's per dag op (`PAGES_PER_DAY` en `IMAGES_PER_DAY` in `api.php`), tegen misbruik.

## Postvak (delen vanuit Safari)

Iedere gebruiker heeft een eigen **deelsleutel** (in de app bij Instellingen → Delen); die gaat als `key` mee, zodat
het recept in de juiste verzameling komt. Het `APP_PASSWORD` werkt ook als sleutel en hoort bij de beheerder, zodat een
bestaande opdracht blijft werken.

De opdracht *Ricetta importeren* op de iPhone haalt de receptpagina op en stuurt die als formulier (`key`, `url`, en het
bestand `html`) naar `api.php?action=inbox_add`; de server haalt er het recept en de tekst uit. Een Safari-variant stuurt
de al uitgelezen gegevens als JSON (`key`, `data`). De app haalt ze op met `inbox_list` en verwijdert ze na bewaren met `inbox_delete`.
De tabel `recepten_inbox` wordt vanzelf aangemaakt. Het postvak houdt maximaal 50 recepten per gebruiker vast.

Ook wat gebruikers elkaar sturen komt in het postvak: een recept (`send_recipe`) of een hele week met de recepten erbij (`send_week`; heeft de week minder dan zeven dagen, dan staat het aantal in `len`).
Een week gaat alleen naar apps vanaf versie 1.88 (`inbox_list` met `v` 3); in een oudere app blijft hij liggen tot die is bijgewerkt.

## Mensen die elkaar kennen

Bij delen zien gebruikers alleen de namen van mensen met wie ze verbonden zijn (tabel `recepten_contacts`, altijd in beide richtingen).
Iemands naam is daarnaast te zien als diegene met iedereen in Ricetta deelt, en voor wie een deellink of uitnodiging van diegene opent.
Verbinden gaat met een uitnodiging (tabel `recepten_invites`, alleen de hash van de code, een week geldig; voor één persoon, bij een app van vóór versie 1.92 voor hooguit tien).
Bij de eerste aanroep na het uploaden vult de server de tabel één keer: wie elkaar ooit een recept stuurde of koos bij het delen, is al verbonden.
Verwijder de regel `contacts_v1` uit `recepten_kv` niet: dan vult de server opnieuw en komen ook mensen terug die iemand heeft weggehaald.

Sinds versie 1.95.0 deelt iedereen standaard met de hele brigade (`book_vis` = `brigade`). Bij de eerste aanroep na het uploaden gaat iedereen die
met niemand of met een paar mensen deelde één keer over; wie met iedereen deelt, blijft dat doen. De oude keuze staat in `book_vis_was` en de
gekozen mensen in `recepten_book_access`. Verwijder de kolom `share_told` niet: dan gebeurt het overzetten opnieuw voor wie daarna iets anders koos.

Iemand vragen kan ook met een e-mailadres (tabel `recepten_asks`, 30 dagen geldig). De ander ziet het verzoek in de app en kiest accepteren of
weigeren. De vrager krijgt altijd hetzelfde antwoord, ook als het adres geen account heeft of de ander weigert. Zoek daarom in `connect_ask` nooit
iets op over dat adres en verstuur daar niets: anders verraadt het antwoord of de wachttijd wie er een account heeft. De mail en de melding gaan
via de cronjob (`connect_tell`), na een minuut en hooguit één keer per dag per ontvanger. Ieder kiest zelf: de mail met `connect_mail` in
`recepten_users`, de melding per toestel. Na weigeren of verwijderen komt een nieuw verzoek 90 dagen niet aan (tabel `recepten_blocks`).

## Samen boodschappen doen

Een gedeelde boodschappenlijst staat per boodschap in de database (tabellen `recepten_samen_lists`, `_members`, `_items` en `_seen`;
ze worden vanzelf aangemaakt). De app stuurt met `samen_sync` wat iemand deed en krijgt terug wat er nieuw is. Een gewone lijst gaat
nog steeds als één geheel mee met de back-up.

Dit is nog een proef: alleen de beheerder kan een lijst delen, en wie hij uitnodigt doet volledig mee. Voor iedereen aanzetten:
voeg in `recepten_kv` een regel toe met `k` = `samen_open` en `v` = `1`. Weghalen van die regel zet het delen weer uit; bestaande
gedeelde lijsten blijven werken.

## Samen plannen (omgeving)

Wie samen plant, deelt weken, diners en één boodschappenlijst (tabellen `recepten_omg`, `_members`, `_docs`, `_recipes` en `_uses`; ze worden
vanzelf aangemaakt). Iemand hoort bij hooguit één omgeving. De app haalt met `omg_sync` op wat er nieuw is en bewaart met `omg_put`; de server
neemt een wijziging alleen aan als de app van de nieuwste versie uitging, anders voegt de app eerst samen. Van een recept in een week of diner
staat er een kopie zonder notities. Een verwijderde week of een verwijderd diner is 30 dagen terug te halen; daarna wist de server de inhoud.
Deze gegevens gaan niet mee met de gewone back-up.

Wie begint is de Chef-kok (`owner_id`) en blijft dat tot die stopt. Een Sous-chef (`sous` = 1 in `_members`) kan ook mensen vragen, een Apprenti weghalen en
anderen Sous-chef maken; alleen de Chef-kok haalt een Sous-chef weg of maakt er weer een Apprenti van. Stopt de Chef-kok, dan wordt een Sous-chef het, en anders
wie het langst meedoet.

Ook dit is nog een proef: alleen de beheerder kan beginnen, en wie hij vraagt doet volledig mee. Voor iedereen aanzetten: in `recepten_kv` een regel
met `k` = `omg_open` en `v` = `1`. Gaat er iets mis: een regel met `k` = `omg_uit` en `v` = `1` zet alles stil. De telefoons bewaren wijzigingen dan
zelf en sturen ze later alsnog. De boodschappenlijst blijft werken.

## Testen van de server

Testen met een echte database: zie `tests/server/`. Nooit tegen de echte server draaien.

## Recept uit een video van Instagram of TikTok

Plakt iemand zo'n link, dan haalt `video_info` de openbare tekst onder die ene video op (zonder inloggen, hooguit 40 per account per dag).
Beide sites staan automatisch ophalen volgens hun voorwaarden niet toe. Willen ze dat we stoppen, of gaat er iets mis: voeg in `recepten_kv`
een regel toe met `k` = `video_uit` en `v` = `1`. De app vraagt dan om de tekst of een screenshot. Een nieuwe versie is daarvoor niet nodig.

## Deellinks met voorbeeld

Deelt iemand een recept via WhatsApp of mail, dan gaat de link naar `deel.php?r=CODE`. WhatsApp, Facebook en andere apps lezen
daar de naam en de foto van het gerecht. Wie de link opent, gaat meteen door naar het recept in de app. Staat `deel.php` niet
op de server, dan maakt de app vanzelf de oude deellinks (zonder voorbeeld). De QR-code op de pdf gaat altijd rechtstreeks naar de app.

## Herkomst en weekmail

Links zoals `ricetta-app.nl/?via=instagram` laten zien via welk kanaal nieuwe mensen komen (Instellingen → Beheer → Gebruik).
De kanalen staan in `VIA_CHANNELS` in `api.php` en in `via.js` van de app. In de tabel `recepten_via` staan alleen de
toestelcode, het kanaal en de dag; na ruim een jaar wordt dat gewist.

Elke zaterdag vanaf 18:00 stuurt `cron.php` een mail met de totalen naar `ADMIN_EMAIL` (of anders naar het e-mailadres van de
beheerder). Daarvoor moet de cronjob voor de wekkers draaien en moet mail versturen werken. Er staan geen namen in.

## Pushmeldingen

De server kan meldingen sturen naar toestellen waarop Ricetta op het beginscherm staat (iPhone en iPad vanaf iOS 16.4, Android, en browsers op de computer):

- **Boodschappen**: als er boodschappen bijkomen via de Paklijst (alleen de beheerder) of op een ander toestel. Het rode bolletje op het app-icoon wordt dan ook meteen bijgewerkt.
- **Beheerder**: bij een nieuw account, een foutmelding of een idee.

Er is niets extra's nodig in `config.php`. Bij de eerste aanmelding maakt de server zelf een sleutelpaar (VAPID) en bewaart dat in de tabel `recepten_kv`. Verwijder die regel niet: dan werken de aanmeldingen van alle toestellen niet meer en moet iedereen de meldingen opnieuw aanzetten.

De server heeft PHP met `openssl` en `curl` nodig (standaard bij Webreus) en moet naar buiten kunnen verbinden met de pushdiensten van Apple (`web.push.apple.com`), Google (`fcm.googleapis.com`) en Mozilla.

### Wekker als melding (cronjob)

Wekkers gaan als melding af, ook als de app dicht is, als `cron.php` elke minuut wordt uitgevoerd. Zet `cron.php` in dezelfde map als `api.php`. Het script loopt steeds ongeveer een minuut en kijkt elke 2 seconden of er een wekker afloopt.

Kan je hoster een cronjob elke minuut via de opdrachtregel draaien: `php /pad/naar/de/map/cron.php`.

Staat je hoster maar één keer per paar minuten toe, of alleen via een url (zoals Webreus): zet in `config.php` een eigen code, `const CRON_KEY = '...';` (minstens 16 tekens), en laat een gratis cronservice zoals cron-job.org elke minuut deze url openen:

    https://api.ricetta-app.nl/cron.php?key=JOUW_CODE

Draait de cronjob maar elke 5 minuten (bij Webreus is `*/5` het kortste), zet dan `&run=300` achter de url. Dan loopt het script 5 minuten door, tot de volgende keer. In de app zie je bij Instellingen → Beheer → Cronjob voor de wekker hoe lang het de laatste keer liep; is dat korter dan 5 minuten, dan breekt de hoster het af en komen wekkers soms te laat.

Zonder de juiste code doet `cron.php` niets. Met de code kan iemand alleen wekkers laten versturen die toch al klaarstonden.
