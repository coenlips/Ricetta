<?php
// Pagina bij een gedeeld recept: https://api.ricetta-app.nl/deel.php?r=CODE
// WhatsApp, Facebook en andere apps lezen hier de naam en de foto van het gerecht voor het voorbeeld onder de link.
// Wie de link opent, gaat meteen door naar het recept in Ricetta. Zet dit bestand in dezelfde map als api.php.
define('RICETTA_DEEL', true);
$_GET['action'] = 'link_page';
require __DIR__ . '/api.php';
