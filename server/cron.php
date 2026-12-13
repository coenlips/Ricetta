<?php
// Cronjob voor Ricetta: verstuurt wekkers als pushmelding, ook als de app dicht is.
// Laat dit elke minuut uitvoeren. Dat kan op twee manieren:
//  - via een url (zoals bij Webreus of cron-job.org): https://api.ricetta-app.nl/cron.php?key=JOUW_CRON_KEY
//    Zet daarvoor in config.php: const CRON_KEY = 'een lange willekeurige code';
//  - via de opdrachtregel: php /pad/naar/cron.php
// Het script antwoordt meteen "ok" en loopt daarna nog ongeveer een minuut door: elke 2 seconden kijkt het of er een wekker afloopt.
// Draait de cronjob maar elke 5 minuten (zoals bij Webreus)? Zet dan &run=300 achter de url: dan loopt het 5 minuten door.
// Meteen antwoorden en daarna pas het werk doen: cronservices (zoals cron-job.org) wachten hooguit 30 seconden
// op antwoord. Bleef de verbinding open tot het script klaar was, dan telde elke run als 'mislukt (timeout)' en
// zet de service de cronjob na een reeks mislukkingen vanzelf uit.
function cron_answer_now(): void {
    ignore_user_abort(true);   // doorgaan nadat de verbinding dicht is
    http_response_code(200);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('Content-Encoding: none');   // niet inpakken: dan klopt de lengte hieronder
    header('Content-Length: 3');
    header('Connection: close');
    echo "ok\n";
    if (function_exists('fastcgi_finish_request')) { fastcgi_finish_request(); return; }      // PHP-FPM
    if (function_exists('litespeed_finish_request')) { litespeed_finish_request(); return; }  // LiteSpeed
    while (ob_get_level() > 0) @ob_end_flush();
    flush();
}
if (PHP_SAPI !== 'cli') {
    @include_once __DIR__ . '/config.php';
    $key = (string) ($_GET['key'] ?? '');
    $ok = defined('CRON_KEY') && strlen((string) CRON_KEY) >= 16 && hash_equals((string) CRON_KEY, $key);
    if ($ok) cron_answer_now();
    // Elke aanroep bijhouden (tijd, of de code klopte, wie belde), zodat de beheerder kan zien of de cronjob van de hoster aankomt.
    // De code zelf wordt niet bewaard.
    try {
        $pdo = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_kv (k VARCHAR(64) NOT NULL PRIMARY KEY, v TEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $hits = json_decode((string) $pdo->query("SELECT v FROM recepten_kv WHERE k = 'cron_hits'")->fetchColumn(), true);
        $why = $ok ? 'ok' : (!defined('CRON_KEY') ? 'geen CRON_KEY in config.php' : (strlen((string) CRON_KEY) < 16 ? 'CRON_KEY te kort' : ($key === '' ? 'geen code in de url' : 'code klopt niet (' . strlen($key) . ' tekens ontvangen, ' . strlen((string) CRON_KEY) . ' verwacht)')));
        $hits = array_slice(array_merge(is_array($hits) ? $hits : [], [['at' => (int) round(microtime(true) * 1000), 'why' => $why,
            'run' => (string) ($_GET['run'] ?? ''), 'ua' => substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 60)]]), -12);
        $pdo->prepare("REPLACE INTO recepten_kv (k, v) VALUES ('cron_hits', ?)")->execute([json_encode($hits, JSON_UNESCAPED_UNICODE)]);
        $pdo = null;
    } catch (Throwable $e) { /* bijhouden mislukt: niet erg */ }
    if (!$ok) { http_response_code(404); exit; }
    ob_start(static fn() => '');   // wat api.php hierna nog uitvoert, gaat nergens meer heen
}
define('RICETTA_CRON', true);
$_GET['action'] = 'cron_timers';
if (PHP_SAPI === 'cli' && isset($argv[1]) && ctype_digit($argv[1])) $_GET['run'] = $argv[1];
$_SERVER['REQUEST_METHOD'] = 'POST';
require __DIR__ . '/api.php';
