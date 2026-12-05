<?php
// Cronjob voor Ricetta: verstuurt wekkers als pushmelding, ook als de app dicht is.
// Laat de cronjob dit bestand elke minuut uitvoeren met PHP (niet via de browser), bijvoorbeeld:
//   php /pad/naar/de/map/met/api.php/cron.php
// Het script loopt steeds ongeveer een minuut en kijkt elke 2 seconden of er een wekker afloopt.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('RICETTA_CRON', true);
$_GET['action'] = 'cron_timers';
$_SERVER['REQUEST_METHOD'] = 'POST';
require __DIR__ . '/api.php';
