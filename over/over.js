// Script van de Over-pagina's (Nederlands en Engels). Los bestand, zodat de Content-Security-Policy geen inline scripts hoeft toe te staan.
(function () {
  var page = document.documentElement.lang === 'en' ? 'en' : 'nl';
  // Zelfde taalkeuze als de app: gekozen taal, anders de taal van de browser (Nederlands of Engels)
  (function () {
    if (/bot|crawl|spider|slurp|lighthouse/i.test(navigator.userAgent)) return;   // zoekmachines: elke taal op zijn eigen adres
    var l = null; try { l = localStorage.getItem('ricetta-lang'); } catch (e) {}
    if (!l) l = (navigator.languages || [navigator.language || '']).some(function (x) { return /^nl\b/i.test(x); }) ? 'nl' : 'en';
    if (l !== page && /^(nl|en)$/.test(l)) location.replace((page === 'nl' ? 'en/' : '../') + location.search + location.hash);
  })();
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('a.lang').forEach(function (a) {
      a.addEventListener('click', function () { try { localStorage.setItem('ricetta-lang', a.getAttribute('hreflang')); } catch (e) {} });
    });
    // Vanuit de app geopend: knop Terug in plaats van Open de app
    var fromApp = /[?&]app=1\b/.test(location.search);
    try { var r = document.referrer && new URL(document.referrer); if (r && r.origin === location.origin && !/^\/over\//.test(r.pathname)) fromApp = true; } catch (e) {}
    try { if (fromApp) sessionStorage.setItem('ricetta-over-app', '1'); else fromApp = sessionStorage.getItem('ricetta-over-app') === '1'; } catch (e) {}
    if (!fromApp) return;
    var b = document.getElementById('backApp'), o = document.getElementById('openApp');
    b.hidden = false; o.hidden = true;
    b.onclick = function () { var r = null; try { r = new URL(document.referrer); } catch (e) {} if (history.length > 1 && r && r.origin === location.origin && !/^\/over\//.test(r.pathname)) history.back(); else location.href = '/'; };
  });
})();
