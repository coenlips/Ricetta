<?php
// Cronjob voor Ricetta: verstuurt wekkers als pushmelding, ook als de app dicht is.
// Laat dit elke minuut uitvoeren. Dat kan op twee manieren:
//  - via een url (zoals bij Webreus of cron-job.org): https://api.ricetta-app.nl/cron.php?key=JOUW_CRON_KEY
//    Zet daarvoor in config.php: const CRON_KEY = 'een lange willekeurige code';
//  - via de opdrachtregel: php /pad/naar/cron.php
// Het script loopt steeds ongeveer een minuut en kijkt elke 2 seconden of er een wekker afloopt.
// Draait de cronjob maar elke 5 minuten (zoals bij Webreus)? Zet dan &run=300 achter de url: dan loopt het 5 minuten door.
if (PHP_SAPI !== 'cli') {
    @include_once __DIR__ . '/config.php';
    $key = (string) ($_GET['key'] ?? '');
    if (!defined('CRON_KEY') || strlen((string) CRON_KEY) < 16 || !hash_equals((string) CRON_KEY, $key)) { http_response_code(404); exit; }
    ignore_user_abort(true);   // ook doorgaan als de cronservice de verbinding na 30 seconden verbreekt
}
define('RICETTA_CRON', true);
$_GET['action'] = 'cron_timers';
if (PHP_SAPI === 'cli' && isset($argv[1]) && ctype_digit($argv[1])) $_GET['run'] = $argv[1];
$_SERVER['REQUEST_METHOD'] = 'POST';
require __DIR__ . '/api.php';
