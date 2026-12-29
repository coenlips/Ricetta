// Herkomst van een nieuw toestel: via welk kanaal opent iemand Ricetta voor het eerst?
// Komt uit de link (ricetta-app.nl/?via=instagram) of anders uit de site waar de bezoeker vandaan komt.
// Alleen de naam van het kanaal wordt onthouden. De app stuurt die één keer mee met het tellen (sayHello in app.js).
// Los bestand, want de app en de Over-pagina's gebruiken het allebei. Dezelfde lijst staat in server/api.php (VIA_CHANNELS).
(function () {
  var CHANNELS = ['google', 'zoekmachine', 'instagram', 'facebook', 'pinterest', 'groep', 'blog', 'pers', 'deellink'];
  var SITES = [
    [/^(www\.)?google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, 'google'],
    [/(^|\.)(bing\.com|duckduckgo\.com|ecosia\.org|startpage\.com|qwant\.com|search\.brave\.com|search\.yahoo\.com)$/, 'zoekmachine'],
    [/(^|\.)instagram\.com$/, 'instagram'],
    [/(^|\.)facebook\.com$/, 'facebook'],
    [/(^|\.)pinterest\.[a-z.]+$/, 'pinterest'],
  ];
  try {
    var params = new URLSearchParams(location.search), given = params.get('via');
    var via = CHANNELS.indexOf(given) >= 0 ? given : '';
    if (!via && document.referrer) {
      var host = new URL(document.referrer).hostname.toLowerCase();
      SITES.forEach(function (s) { if (!via && s[0].test(host)) via = s[1]; });
    }
    // Alleen bij een toestel dat nog nooit geteld is, en alleen de eerste keer
    if (via && !localStorage.getItem('ricetta-device') && !localStorage.getItem('ricetta-via')) localStorage.setItem('ricetta-via', via);
    // ?via= uit de adresbalk halen, zodat het niet meegaat als iemand het adres bewaart of doorstuurt
    if (given !== null) {
      params.delete('via');
      var rest = params.toString();
      history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    }
  } catch (e) { /* geen opslag: herkomst niet tellen */ }
})();
