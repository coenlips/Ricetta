<?php
// Online opslag voor de receptenapp Ricetta, met eigen accounts per persoon.
// Zet dit bestand samen met config.php in een map op je website,
// bijvoorbeeld https://api.ricetta-app.nl/api.php
// De tabellen worden bij de eerste aanroep vanzelf aangemaakt of bijgewerkt.
//
// Overstappen vanaf de versie zonder accounts: log in de app in met je naam en het
// oude app-wachtwoord (APP_PASSWORD). Dan wordt jouw account aangemaakt als beheerder
// en worden alle bestaande recepten van jou.

declare(strict_types=1);

// Meldingen van PHP (zoals 'deprecated' bij een nieuwere PHP-versie) nooit in het antwoord: dat breekt de JSON voor de app.
// Ze komen wel in het foutenlog van de hoster.
ini_set('display_errors', '0');
ini_set('log_errors', '1');

// Taal van de app (?lang=en in elke aanroep). Mails en meldingen aan gebruikers gaan in hun taal; zie L() en en_texts().
$GLOBALS['lang'] = ($_GET['lang'] ?? '') === 'en' ? 'en' : 'nl';
function L(string $nl, array $vars = []): string {
    static $en = null;
    if (($GLOBALS['lang'] ?? 'nl') === 'en') { $en ??= en_texts(); $nl = $en[$nl] ?? $nl; }
    return $vars ? strtr($nl, $vars) : $nl;
}
// Even in de taal van een andere gebruiker werken (bijv. een melding of mail aan die gebruiker)
function in_lang(string $lang, callable $fn) {
    $prev = $GLOBALS['lang'];
    $GLOBALS['lang'] = $lang === 'en' ? 'en' : 'nl';
    try { return $fn(); } finally { $GLOBALS['lang'] = $prev; }
}
function user_lang(int $id): string {
    $st = db()->prepare('SELECT lang FROM recepten_users WHERE id = ?');
    $st->execute([$id]);
    return $st->fetchColumn() === 'en' ? 'en' : 'nl';
}

$config = __DIR__ . '/config.php';
if (!is_file($config)) fail(500, 'config.php ontbreekt op de server.');
try {
    require_once $config;
} catch (Throwable $e) {
    fail(500, 'Fout in config.php op regel ' . $e->getLine() . '. Controleer de aanhalingstekens (gebruik \', geen ’).');
}
foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS', 'APP_PASSWORD', 'ALLOWED_ORIGINS'] as $c) {
    if (!defined($c)) fail(500, "In config.php ontbreekt $c.");
}

/* ---------- CORS: alleen de app mag deze API aanroepen ---------- */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
// Andere eigen apps mogen alleen iets in het postvak leggen (met de deelsleutel), bijv. boodschappen uit de Paklijst
$inboxOrigins = ['https://paklijst.coenlips.nl'];
if (in_array($origin, ALLOWED_ORIGINS, true) || (in_array($_GET['action'] ?? '', ['inbox_add', 'shopping_status'], true) && in_array($origin, $inboxOrigins, true))) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-Token');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
if (!headers_sent()) {   // de cronjob heeft zijn antwoord al gestuurd (zie cron.php)
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('X-Frame-Options: DENY');
}

/* ---------- Hulpfuncties ---------- */

// Deelsleutel (of het app-wachtwoord) → id van de gebruiker; anders 403
function share_key_user(PDO $pdo, string $key): int {
    if ($key !== '' && hash_equals(APP_PASSWORD, $key)) {
        return (int) ($pdo->query('SELECT id FROM recepten_users WHERE is_admin = 1 ORDER BY id LIMIT 1')->fetchColumn() ?: 0);
    }
    if (preg_match('/^[a-f0-9]{32}$/', $key)) {
        $st = $pdo->prepare('SELECT id FROM recepten_users WHERE share_key = ?');
        $st->execute([$key]);
        $id = $st->fetchColumn();
        if ($id) return (int) $id;
    }
    sleep(2);
    fail(403, 'Deelsleutel klopt niet. Kopieer hem opnieuw in Ricetta bij Instellingen.');
}

function fail(int $status, string $message): void {
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function out($data): void {
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function has_column(PDO $pdo, string $table, string $column): bool {
    $st = $pdo->prepare("SHOW COLUMNS FROM `$table` LIKE ?");
    $st->execute([$column]);
    return (bool) $st->fetch();
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER, DB_PASS,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
        );
    } catch (PDOException $e) {
        fail(500, 'Kan geen verbinding maken met de database. Controleer config.php.');
    }
    // Recepten (en de boodschappenlijst) per gebruiker
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten (
        user_id INT NOT NULL DEFAULT 0,
        id VARCHAR(64) NOT NULL,
        data LONGTEXT NULL,
        deleted TINYINT(1) NOT NULL DEFAULT 0,
        updated_at BIGINT NOT NULL,
        PRIMARY KEY (user_id, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_tokens (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 0,
        created_at BIGINT NOT NULL,
        last_used BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Postvak: recepten die vanaf de iPhone (via een opdracht) zijn gedeeld
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_inbox (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 0,
        created_at BIGINT NOT NULL,
        data LONGTEXT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Gebruikers. Wachtwoorden alleen als onomkeerbare hash (password_hash).
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(40) NOT NULL,
        name_key VARCHAR(40) NOT NULL UNIQUE,
        pw_hash VARCHAR(255) NOT NULL,
        is_admin TINYINT(1) NOT NULL DEFAULT 0,
        must_change TINYINT(1) NOT NULL DEFAULT 0,
        share_key CHAR(32) NOT NULL UNIQUE,
        created_at BIGINT NOT NULL,
        last_seen BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Aanvragen voor een account (van het inlogscherm). Wordt verwijderd na goedkeuren of afwijzen.
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_requests (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(40) NOT NULL,
        email VARCHAR(190) NOT NULL,
        ip VARCHAR(45) NOT NULL,
        created_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Mislukte inlogpogingen (om het raden van wachtwoorden te remmen)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_fails (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name_key VARCHAR(40) NOT NULL,
        ip VARCHAR(45) NOT NULL,
        at BIGINT NOT NULL,
        INDEX (at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Bijwerken vanaf de versie zonder accounts
    if (!has_column($pdo, 'recepten', 'user_id')) {
        $pdo->exec("ALTER TABLE recepten ADD COLUMN user_id INT NOT NULL DEFAULT 0 FIRST, DROP PRIMARY KEY, ADD PRIMARY KEY (user_id, id)");
    }
    if (!has_column($pdo, 'recepten_tokens', 'user_id')) {
        $pdo->exec("ALTER TABLE recepten_tokens ADD COLUMN user_id INT NOT NULL DEFAULT 0 AFTER token_hash");
    }
    if (!has_column($pdo, 'recepten_inbox', 'user_id')) {
        $pdo->exec("ALTER TABLE recepten_inbox ADD COLUMN user_id INT NOT NULL DEFAULT 0 AFTER id");
    }
    // Delen met andere gebruikers: wie mag iemands Ricette bekijken, en wie wil recepten ontvangen
    if (!has_column($pdo, 'recepten_users', 'book_vis')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN book_vis VARCHAR(8) NOT NULL DEFAULT 'none', ADD COLUMN accept_send TINYINT(1) NOT NULL DEFAULT 1");
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_book_access (
        owner_id INT NOT NULL, viewer_id INT NOT NULL, PRIMARY KEY (owner_id, viewer_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_sends (
        id INT AUTO_INCREMENT PRIMARY KEY, from_id INT NOT NULL, to_id INT NOT NULL, at BIGINT NOT NULL, INDEX (from_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Lichte gegevens per recept (zonder grote foto), zodat de Ricette van anderen snel laden
    if (!has_column($pdo, 'recepten', 'meta')) {
        $pdo->exec("ALTER TABLE recepten ADD COLUMN shared TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN meta MEDIUMTEXT NULL,
            ADD COLUMN thumb MEDIUMTEXT NULL, ADD COLUMN thumb_s MEDIUMTEXT NULL, ADD COLUMN light_v TINYINT NOT NULL DEFAULT 0,
            ADD INDEX user_shared (user_id, shared)");
    }
    // Deellinks (QR-code op de pdf): een kopie van het recept onder een korte, openbare code
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_links (
        token VARCHAR(16) NOT NULL PRIMARY KEY, user_id INT NOT NULL, recipe_id VARCHAR(64) NOT NULL, data LONGTEXT NOT NULL,
        revoked TINYINT(1) NOT NULL DEFAULT 0, views INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
        INDEX user_recipe (user_id, recipe_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Mislukte imports (recept van een website ophalen), zodat de beheerder ziet welke sites niet lukken
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_import_fails (
        id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, site VARCHAR(190) NOT NULL, url VARCHAR(500) NOT NULL DEFAULT '',
        reason VARCHAR(16) NOT NULL, status INT NOT NULL DEFAULT 0, at BIGINT NOT NULL, INDEX (site)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // E-mailadres per account (optioneel; alleen de beheerder ziet het, om mensen te kunnen bereiken)
    if (!has_column($pdo, 'recepten_users', 'email')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN email VARCHAR(190) NULL");
    }
    // Testaccounts (alleen zichtbaar voor de beheerder)
    if (!has_column($pdo, 'recepten_users', 'is_test')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN is_test TINYINT(1) NOT NULL DEFAULT 0");
    }
    // Korte rondleiding na de eerste keer inloggen (ook bestaande gebruikers krijgen de vraag over delen één keer)
    if (!has_column($pdo, 'recepten_users', 'onboarded')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN onboarded TINYINT(1) NOT NULL DEFAULT 0");
    }
    // Foutmeldingen en ideeën van gebruikers (de beheerder ziet ze bij Instellingen → Wat is er nieuw)
    // Wachtwoord vergeten: eenmalige link per mail (alleen de hash van de code wordt bewaard, een uur geldig)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_resets (
        token_hash CHAR(64) NOT NULL PRIMARY KEY, user_id INT NOT NULL, created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Anoniem gebruik tellen: per toestel een willekeurige code, één regel per dag (geen IP-adres, geen account)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_visits (
        day INT NOT NULL, device CHAR(32) NOT NULL, account TINYINT(1) NOT NULL DEFAULT 0, installed TINYINT(1) NOT NULL DEFAULT 0,
        PRIMARY KEY (day, device), INDEX (device)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Toestellen zonder account: hoeveel eigen recepten, als groepje (0 = geen, 1 = 1 tot 5, 2 = meer dan 5; NULL = onbekend)
    if (!has_column($pdo, 'recepten_visits', 'own_group')) {
        $pdo->exec('ALTER TABLE recepten_visits ADD COLUMN own_group TINYINT NULL DEFAULT NULL');
    }
    // Via welk kanaal een nieuw toestel binnenkwam (bijv. instagram): één regel per toestel, alleen de naam van het kanaal
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_via (
        device CHAR(32) NOT NULL PRIMARY KEY, via VARCHAR(16) NOT NULL, day INT NOT NULL, INDEX (day)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_feedback (
        id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, kind VARCHAR(8) NOT NULL, text TEXT NOT NULL,
        done TINYINT(1) NOT NULL DEFAULT 0, app_version VARCHAR(40) NOT NULL DEFAULT '', device VARCHAR(255) NOT NULL DEFAULT '',
        created_at BIGINT NOT NULL, INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Pushmeldingen: per toestel een abonnement (adres van de pushdienst van Apple/Google/Mozilla + sleutels van dat toestel)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_push (
        endpoint_hash CHAR(64) NOT NULL PRIMARY KEY, user_id INT NOT NULL, endpoint VARCHAR(1000) NOT NULL,
        p256dh VARCHAR(200) NOT NULL, auth VARCHAR(64) NOT NULL, dev VARCHAR(40) NOT NULL DEFAULT '', kinds VARCHAR(100) NOT NULL DEFAULT '',
        created_at BIGINT NOT NULL, last_ok BIGINT NOT NULL DEFAULT 0, INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Wekkers die als melding moeten afgaan (de cronjob verstuurt ze op tijd, ook als de app dicht is)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_push_timers (
        endpoint_hash CHAR(64) NOT NULL, timer_id VARCHAR(20) NOT NULL, user_id INT NOT NULL, label VARCHAR(120) NOT NULL DEFAULT '',
        fire_at BIGINT NOT NULL, PRIMARY KEY (endpoint_hash, timer_id), INDEX (fire_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // E-mailadres bevestigen (nieuwe accounts en een nieuw e-mailadres). Bestaande accounts gelden als bevestigd.
    if (!has_column($pdo, 'recepten_users', 'email_verified')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 1");
    }
    // Taal per gebruiker (voor mails en meldingen): 'nl' of 'en'
    if (!has_column($pdo, 'recepten_users', 'lang')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN lang VARCHAR(2) NOT NULL DEFAULT 'nl'");
    }
    // Lopende bevestigingen: alleen de hash van de code (6 cijfers, 30 minuten geldig) en van de link (24 uur geldig)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_verify (
        id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, purpose VARCHAR(8) NOT NULL, email VARCHAR(190) NOT NULL,
        code_hash CHAR(64) NOT NULL, token_hash CHAR(64) NOT NULL, tries INT NOT NULL DEFAULT 0, sends INT NOT NULL DEFAULT 1,
        created_at BIGINT NOT NULL, sent_at BIGINT NOT NULL, code_expires BIGINT NOT NULL, expires_at BIGINT NOT NULL,
        INDEX (user_id), INDEX (token_hash)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Instellingen van de server zelf (o.a. de VAPID-sleutels voor pushmeldingen; worden vanzelf aangemaakt)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_kv (
        k VARCHAR(64) NOT NULL PRIMARY KEY, v TEXT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Mensen die elkaar kennen in Ricetta: altijd in beide richtingen. Alleen hun namen zie je; andere accounts blijven onzichtbaar.
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_contacts (
        user_id INT NOT NULL, contact_id INT NOT NULL, created_at BIGINT NOT NULL, PRIMARY KEY (user_id, contact_id), INDEX (contact_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Uitnodigingen (link of code): alleen de hash van de code, een week geldig en hooguit tien keer te gebruiken
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_invites (
        code_hash CHAR(64) NOT NULL PRIMARY KEY, user_id INT NOT NULL, uses INT NOT NULL DEFAULT 0, max_uses INT NOT NULL,
        created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if (!has_column($pdo, 'recepten_invites', 'list_id')) $pdo->exec('ALTER TABLE recepten_invites ADD COLUMN list_id CHAR(24) NULL DEFAULT NULL');
    // Samen boodschappen doen: de lijst staat hier per boodschap, zodat twee mensen tegelijk iets kunnen wijzigen.
    // rev telt op bij elke wijziging; de app vraagt alleen wat nieuwer is. min_rev: tot en met hier zijn verwijderde regels opgeruimd.
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_samen_lists (
        id CHAR(24) NOT NULL PRIMARY KEY, owner_id INT NOT NULL, name VARCHAR(60) NOT NULL, emoji VARCHAR(32) NOT NULL DEFAULT '', color VARCHAR(12) NOT NULL DEFAULT '',
        rev BIGINT NOT NULL DEFAULT 0, min_rev BIGINT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_samen_members (
        list_id CHAR(24) NOT NULL, user_id INT NOT NULL, joined_at BIGINT NOT NULL, removed TINYINT(1) NOT NULL DEFAULT 0, PRIMARY KEY (list_id, user_id), INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_samen_items (
        list_id CHAR(24) NOT NULL, item_id VARCHAR(48) NOT NULL, data MEDIUMTEXT NOT NULL, qty DOUBLE NULL, checked TINYINT(1) NOT NULL DEFAULT 0, pos DOUBLE NOT NULL DEFAULT 0,
        deleted TINYINT(1) NOT NULL DEFAULT 0, rev BIGINT NOT NULL, added_by INT NOT NULL DEFAULT 0, updated_at BIGINT NOT NULL, PRIMARY KEY (list_id, item_id), INDEX (list_id, rev)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Tot welk volgnummer de wijzigingen van een toestel zijn verwerkt: komt een verzoek dubbel aan, dan telt het één keer
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_samen_seen (
        list_id CHAR(24) NOT NULL, dev CHAR(16) NOT NULL, seq BIGINT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (list_id, dev)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Samen plannen: een omgeving met weken en diners die van iedereen zijn. rev telt op bij elke wijziging; de app vraagt alles na een nummer.
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_omg (
        id CHAR(24) NOT NULL PRIMARY KEY, owner_id INT NOT NULL, name VARCHAR(60) NOT NULL DEFAULT '', list_id CHAR(24) NULL, rev BIGINT NOT NULL DEFAULT 0,
        created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL, INDEX (list_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // state: 0 = gevraagd, 1 = doet mee, 2 = doet niet meer mee (by_id: wie dat deed)
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_omg_members (
        env_id CHAR(24) NOT NULL, user_id INT NOT NULL, state TINYINT NOT NULL DEFAULT 0, by_id INT NOT NULL DEFAULT 0, since BIGINT NOT NULL, PRIMARY KEY (env_id, user_id), INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // De Chef-kok is owner_id van de omgeving: wie begon. sous = 1: Sous-chef, kan ook mensen vragen. Ieder ander is Apprenti.
    if (!has_column($pdo, 'recepten_omg_members', 'sous')) $pdo->exec('ALTER TABLE recepten_omg_members ADD COLUMN sous TINYINT(1) NOT NULL DEFAULT 0');
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_omg_docs (
        env_id CHAR(24) NOT NULL, doc_id CHAR(24) NOT NULL, soort VARCHAR(12) NOT NULL, data MEDIUMTEXT NOT NULL, ends CHAR(10) NOT NULL DEFAULT '', created_by INT NOT NULL DEFAULT 0, changed_by INT NOT NULL DEFAULT 0,
        deleted TINYINT(1) NOT NULL DEFAULT 0, rev BIGINT NOT NULL, updated_at BIGINT NOT NULL, PRIMARY KEY (env_id, doc_id), INDEX (env_id, rev)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_omg_recipes (
        env_id CHAR(24) NOT NULL, r CHAR(24) NOT NULL, owner_id INT NOT NULL DEFAULT 0, src VARCHAR(96) NOT NULL DEFAULT '', soort VARCHAR(12) NOT NULL, title VARCHAR(200) NOT NULL DEFAULT '', v BIGINT NOT NULL DEFAULT 0,
        data MEDIUMTEXT NOT NULL, used VARCHAR(10) NOT NULL DEFAULT '', rev BIGINT NOT NULL, updated_at BIGINT NOT NULL, PRIMARY KEY (env_id, r), INDEX (env_id, rev), INDEX (owner_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_omg_uses (
        env_id CHAR(24) NOT NULL, doc_id CHAR(24) NOT NULL, r CHAR(24) NOT NULL, PRIMARY KEY (env_id, doc_id, r), INDEX (env_id, r)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Verzoeken om een connectie per e-mailadres. De server zoekt bij het vragen nooit op of het adres een account heeft: wie het adres heeft,
    // vindt het verzoek zelf. told: de mail of melding is verstuurd (door de cronjob).
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_asks (
        id INT AUTO_INCREMENT PRIMARY KEY, from_id INT NOT NULL, email VARCHAR(190) NOT NULL, asked_at BIGINT NOT NULL, until_at BIGINT NOT NULL,
        told TINYINT(1) NOT NULL DEFAULT 0, UNIQUE KEY from_email (from_id, email), INDEX (email), INDEX (until_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Geweigerd of verwijderd: user_id ziet zolang geen verzoek van from_id. De vrager krijgt dit nooit te horen.
    $pdo->exec("CREATE TABLE IF NOT EXISTS recepten_blocks (
        user_id INT NOT NULL, from_id INT NOT NULL, at BIGINT NOT NULL, until_at BIGINT NOT NULL, PRIMARY KEY (user_id, from_id), INDEX (from_id), INDEX (until_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // Mail bij een verzoek (ieder kiest zelf), en wanneer de laatste mail of melding daarover ging
    if (!has_column($pdo, 'recepten_users', 'connect_mail')) {
        $pdo->exec("ALTER TABLE recepten_users ADD COLUMN connect_mail TINYINT(1) NOT NULL DEFAULT 1, ADD COLUMN connect_told BIGINT NOT NULL DEFAULT 0");
    }
    fill_contacts_once($pdo);
    // Standaard delen met je brigade (book_vis = 'brigade': al je connecties, zonder losse lijst). Eenmalig gaat iedereen die met niemand of
    // met een paar mensen deelde over; 'all' blijft. De oude keuze staat in book_vis_was en de gekozen mensen in recepten_book_access.
    // share_told: weet diegene het al? De kolom komt als laatste: breekt het halverwege af, dan gaat het de volgende keer verder.
    if (!has_column($pdo, 'recepten_users', 'share_told')) {
        if (!has_column($pdo, 'recepten_users', 'book_vis_was')) $pdo->exec("ALTER TABLE recepten_users ADD COLUMN book_vis_was VARCHAR(8) NOT NULL DEFAULT ''");
        $pdo->exec("UPDATE recepten_users SET book_vis_was = book_vis, book_vis = 'brigade' WHERE book_vis IN ('none', 'some') AND book_vis_was = '' AND is_test = 0");
        $pdo->exec('ALTER TABLE recepten_users ADD COLUMN share_told TINYINT(1) NOT NULL DEFAULT 0');
    }
    return $pdo;
}

// Eenmalig: wie elkaar ooit een recept stuurde of koos bij het delen, kent elkaar al. Eerst vullen, dan pas afvinken:
// breekt het halverwege af, dan gaat het de volgende keer gewoon verder.
function fill_contacts_once(PDO $pdo): void {
    if ($pdo->query("SELECT 1 FROM recepten_kv WHERE k = 'contacts_v1'")->fetchColumn()) return;
    foreach ([['recepten_sends', 'from_id', 'to_id'], ['recepten_sends', 'to_id', 'from_id'],
              ['recepten_book_access', 'owner_id', 'viewer_id'], ['recepten_book_access', 'viewer_id', 'owner_id']] as [$t, $a, $b]) {
        $pdo->prepare("INSERT IGNORE INTO recepten_contacts (user_id, contact_id, created_at)
            SELECT DISTINCT x.$a, x.$b, ? FROM $t x JOIN recepten_users u ON u.id = x.$a JOIN recepten_users v ON v.id = x.$b WHERE x.$a <> x.$b")
            ->execute([now_ms()]);
    }
    $pdo->exec("INSERT IGNORE INTO recepten_kv (k, v) VALUES ('contacts_v1', '1')");
}

/* ---------- Pushmeldingen (Web Push met VAPID, versleuteld volgens RFC 8291; geen extra bibliotheken nodig) ---------- */

function b64u(string $bin): string { return rtrim(strtr(base64_encode($bin), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }

// Ruwe openbare sleutel (65 bytes, 0x04 || x || y) → PEM, zodat openssl ermee kan rekenen
function p256_pub_pem(string $raw): string {
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}
function p256_raw_pub($key): string {
    $d = openssl_pkey_get_details($key)['ec'];
    return "\x04" . str_pad($d['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['y'], 32, "\0", STR_PAD_LEFT);
}

// Sleutelpaar van deze server voor pushmeldingen. Wordt één keer gemaakt en in de database bewaard (niet in de code).
function vapid_keys(): array {
    static $keys = null;
    if ($keys) return $keys;
    $pdo = db();
    $pem = (string) $pdo->query("SELECT v FROM recepten_kv WHERE k = 'vapid_private'")->fetchColumn();
    if ($pem === '') {
        $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        if (!$key) fail(500, 'Kan geen sleutel voor pushmeldingen maken (openssl).');
        openssl_pkey_export($key, $pem);
        $pdo->prepare("INSERT IGNORE INTO recepten_kv (k, v) VALUES ('vapid_private', ?)")->execute([$pem]);
        $pem = (string) $pdo->query("SELECT v FROM recepten_kv WHERE k = 'vapid_private'")->fetchColumn();
    }
    $priv = openssl_pkey_get_private($pem);
    return $keys = ['private' => $priv, 'public' => b64u(p256_raw_pub($priv))];
}

// DER-handtekening (ECDSA) → 64 bytes r || s, zoals JWT (ES256) die wil
function der_to_raw_sig(string $der): string {
    $pos = 2; if (ord($der[1]) & 0x80) $pos += ord($der[1]) & 0x7f;
    $out = '';
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]); $int = substr($der, $pos + 2, $len); $pos += 2 + $len;
        $out .= str_pad(ltrim($int, "\0"), 32, "\0", STR_PAD_LEFT);
    }
    return $out;
}

function vapid_header(string $endpoint): string {
    $k = vapid_keys();
    $p = parse_url($endpoint);
    $claims = ['aud' => $p['scheme'] . '://' . $p['host'], 'exp' => time() + 12 * 3600,
               'sub' => (defined('ADMIN_EMAIL') && ADMIN_EMAIL) ? 'mailto:' . ADMIN_EMAIL : 'https://ricetta-app.nl/'];
    $data = b64u('{"typ":"JWT","alg":"ES256"}') . '.' . b64u(json_encode($claims, JSON_UNESCAPED_SLASHES));
    openssl_sign($data, $sig, $k['private'], OPENSSL_ALGO_SHA256);
    return 'vapid t=' . $data . '.' . b64u(der_to_raw_sig($sig)) . ', k=' . $k['public'];
}

// Versleutel de inhoud voor één toestel (aes128gcm, RFC 8188/8291)
function push_encrypt(string $payload, string $uaPubB64, string $authB64): string {
    $uaPub = b64u_dec($uaPubB64); $auth = b64u_dec($authB64);
    if (strlen($uaPub) !== 65 || strlen($auth) !== 16) throw new RuntimeException('ongeldige sleutels');
    $local = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
    $asPub = p256_raw_pub($local);
    $shared = openssl_pkey_derive(openssl_pkey_get_public(p256_pub_pem($uaPub)), $local, 32);
    if ($shared === false) throw new RuntimeException('sleuteluitwisseling mislukt');
    $hmac = fn($key, $data) => hash_hmac('sha256', $data, $key, true);
    $ikm = $hmac($hmac($auth, $shared), "WebPush: info\0" . $uaPub . $asPub . "\x01");
    $salt = random_bytes(16);
    $prk = $hmac($salt, $ikm);
    $cek = substr($hmac($prk, "Content-Encoding: aes128gcm\0\x01"), 0, 16);
    $nonce = substr($hmac($prk, "Content-Encoding: nonce\0\x01"), 0, 12);
    $cipher = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
    return $salt . pack('N', 4096) . chr(65) . $asPub . $cipher . $tag;
}

// Alleen de echte pushdiensten van Apple, Google, Mozilla en Microsoft (de server stuurt nooit iets naar een ander adres)
function push_endpoint_ok(string $endpoint): bool {
    if (!preg_match('#^https://([a-z0-9.-]+)(:443)?/[^\s]{4,980}$#i', $endpoint, $m)) return false;
    $host = strtolower($m[1]);
    foreach (['push.apple.com', 'fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com'] as $ok) {
        if ($host === $ok || str_ends_with($host, '.' . $ok)) return true;
    }
    return false;
}

// Stuur een melding naar één abonnement. Geeft de HTTP-status van de pushdienst terug (201 = gelukt).
function push_send_one(array $sub, array $payload): int {
    try { $body = push_encrypt(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $sub['p256dh'], $sub['auth']); }
    catch (Throwable $e) { return 0; }
    if (!push_endpoint_ok((string) $sub['endpoint'])) return 410;   // geen echte pushdienst: aanmelding laten opruimen
    $ch = curl_init($sub['endpoint']);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER => ['Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', 'TTL: 86400', 'Urgency: normal',
            'Authorization: ' . vapid_header($sub['endpoint'])]]);
    curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return $status;
}

// Melding naar alle toestellen van deze gebruikers die dit soort melding aan hebben ($exceptDev: niet naar het toestel dat het zelf deed)
function push_notify(array $userIds, string $kind, array $payload, string $exceptDev = ''): int {
    $userIds = array_values(array_unique(array_filter(array_map('intval', $userIds))));
    if (!$userIds || !function_exists('curl_init')) return 0;
    $pdo = db();
    $in = implode(',', array_fill(0, count($userIds), '?'));
    $st = $pdo->prepare("SELECT * FROM recepten_push WHERE user_id IN ($in)");
    $st->execute($userIds);
    $sent = 0;
    foreach ($st->fetchAll() as $sub) {
        if (!in_array($kind, explode(',', $sub['kinds']), true) || ($exceptDev !== '' && $sub['dev'] === $exceptDev)) continue;
        $p = $payload;
        if (isset($p['badgeFor'])) { $p['badge'] = shop_badge((int) $sub['user_id']); unset($p['badgeFor']); }
        $status = push_send_one($sub, $p);
        if ($status === 404 || $status === 410) $pdo->prepare('DELETE FROM recepten_push WHERE endpoint_hash = ?')->execute([$sub['endpoint_hash']]);
        elseif ($status >= 200 && $status < 300) { $sent++; $pdo->prepare('UPDATE recepten_push SET last_ok = ? WHERE endpoint_hash = ?')->execute([now_ms(), $sub['endpoint_hash']]); }
    }
    return $sent;
}

// Hoeveel er in het postvak ligt. Boodschappen en recepten tellen apart, zodat de een de ander niet kan blokkeren.
function inbox_count(int $userId, bool $shopping): int {
    $st = db()->prepare('SELECT COUNT(*) FROM recepten_inbox WHERE user_id = ? AND data ' . ($shopping ? 'LIKE' : 'NOT LIKE') . ' ?');
    $st->execute([$userId, '{"kind":"shopping"%']);
    return (int) $st->fetchColumn();
}

// Een recept of week in het postvak van anderen leggen. Alleen bij mensen die je kent, hooguit 20 per keer en 50 per dag.
// Geeft de namen terug van wie het heeft gekregen.
function inbox_send(array $u, $to, string $json): array {
    $sent = [];
    $to_ids = array_values(array_intersect(array_unique(array_map('intval', array_filter((array) $to, 'is_scalar'))), contact_ids($u)));
    if (count($to_ids) > 20) fail(400, L('Je kunt een recept naar hooguit 20 mensen tegelijk sturen.'));
    $st = db()->prepare('SELECT COUNT(*) FROM recepten_sends WHERE from_id = ? AND at > ?');
    $st->execute([$u['id'], now_ms() - 86400 * 1000]);
    if ($to_ids && (int) $st->fetchColumn() + count($to_ids) > 50) fail(429, L('Je hebt vandaag al veel recepten verstuurd. Probeer het morgen nog eens.'));
    $find = db()->prepare('SELECT id, name, accept_send FROM recepten_users WHERE id = ?');
    foreach ($to_ids as $id) {
        $find->execute([$id]);
        $t = $find->fetch();
        if (!$t || !$t['accept_send']) continue;
        if (inbox_count($id, false) >= 50) continue;
        db()->prepare('INSERT INTO recepten_inbox (user_id, created_at, data) VALUES (?, ?, ?)')->execute([$id, now_ms(), $json]);
        db()->prepare('INSERT INTO recepten_sends (from_id, to_id, at) VALUES (?, ?, ?)')->execute([$u['id'], $id, now_ms()]);
        $sent[] = $t['name'];
    }
    return $sent;
}

// Aantal boodschappen dat nog open staat (op het standaardlijstje + nog in het postvak). Wat naar het lijstje Vakantie gaat (v 2) telt niet mee.
function shop_badge(int $userId): int {
    $pdo = db();
    $st = $pdo->prepare("SELECT data FROM recepten WHERE user_id = ? AND id = '__shopping' AND deleted = 0");
    $st->execute([$userId]);
    $list = json_decode((string) $st->fetchColumn(), true);
    $n = count(array_filter((array) ($list['items'] ?? []), fn($i) => is_array($i) && empty($i['checked'])));
    if (is_string($list['main'] ?? null) && str_starts_with($list['main'], '__sl-')) {   // het standaardlijstje is een gedeelde lijst
        $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_samen_items i JOIN recepten_samen_members m ON m.list_id = i.list_id AND m.user_id = ? AND m.removed = 0 WHERE i.list_id = ? AND i.deleted = 0 AND i.checked = 0');
        $st->execute([$userId, substr($list['main'], 5, 24)]);
        if ($c = (int) $st->fetchColumn()) $n = $c;
    }
    $st = $pdo->prepare('SELECT data FROM recepten_inbox WHERE user_id = ?');
    $st->execute([$userId]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $json) { $d = json_decode((string) $json, true); if (($d['kind'] ?? '') === 'shopping' && ($d['v'] ?? 1) !== 2) $n += count((array) ($d['items'] ?? [])); }
    return $n;
}

// Wekkers die nu (of binnen een seconde) aflopen: melding naar het toestel dat ze zette
function run_due_timers(): int {
    $pdo = db();
    $st = $pdo->prepare('SELECT t.*, p.endpoint, p.p256dh, p.auth, p.kinds, u.lang FROM recepten_push_timers t LEFT JOIN recepten_push p ON p.endpoint_hash = t.endpoint_hash LEFT JOIN recepten_users u ON u.id = p.user_id WHERE t.fire_at <= ? ORDER BY t.fire_at LIMIT 100');
    $st->execute([now_ms() + 1000]);
    $sent = 0;
    foreach ($st->fetchAll() as $t) {
        // Eerst opeisen: lopen er twee cronjobs tegelijk, dan verstuurt er maar één deze wekker
        $del = $pdo->prepare('DELETE FROM recepten_push_timers WHERE endpoint_hash = ? AND timer_id = ? AND fire_at = ?');
        $del->execute([$t['endpoint_hash'], $t['timer_id'], $t['fire_at']]);
        if ($del->rowCount() !== 1) continue;
        if (!$t['endpoint'] || !in_array('timer', explode(',', (string) $t['kinds']), true)) {
            $pdo->prepare("REPLACE INTO recepten_kv (k, v) VALUES ('timer_last', ?)")->execute([json_encode(['at' => now_ms(), 'fire_at' => (int) $t['fire_at'], 'status' => -1])]);
            continue;
        }
        if (now_ms() - (int) $t['fire_at'] > 15 * 60 * 1000) continue;   // veel te laat (cronjob lag stil): niet meer sturen
        $status = in_lang((string) ($t['lang'] ?? 'nl'), fn() => push_send_one($t, ['title' => '⏰ ' . ($t['label'] !== '' ? $t['label'] : L('Wekker')), 'body' => L('De wekker is afgelopen.'),
            'tag' => 'timer-' . $t['timer_id'], 'url' => '', 'timer' => 1]));
        $pdo->prepare("REPLACE INTO recepten_kv (k, v) VALUES ('timer_last', ?)")->execute([json_encode(['at' => now_ms(), 'fire_at' => (int) $t['fire_at'], 'status' => $status])]);
        if ($status === 404 || $status === 410) $pdo->prepare('DELETE FROM recepten_push WHERE endpoint_hash = ?')->execute([$t['endpoint_hash']]);
        elseif ($status >= 200 && $status < 300) $sent++;
    }
    return $sent;
}

// Korte opsomming voor in een melding: "melk, kaas en 3 meer"
function short_list(array $names): string {
    $names = array_values(array_filter(array_map(fn($n) => trim((string) $n), $names)));
    if (count($names) <= 3) return count($names) > 1 ? implode(', ', array_slice($names, 0, -1)) . L(' en ') . end($names) : ($names[0] ?? '');
    return implode(', ', array_slice($names, 0, 2)) . L(' en ') . (count($names) - 2) . L(' meer');
}

// Melding voor de beheerder(s)
function push_admins(string $title, string $text, string $url): void {
    try {
        $ids = db()->query('SELECT id FROM recepten_users WHERE is_admin = 1')->fetchAll(PDO::FETCH_COLUMN);
        push_notify($ids, 'admin', ['title' => $title, 'body' => $text, 'tag' => 'admin-' . now_ms(), 'url' => $url]);
    } catch (Throwable $e) { /* een melding mag het verzoek zelf nooit laten mislukken */ }
}

function body(): array {
    static $data = null;
    if ($data !== null) return $data;
    $raw = file_get_contents('php://input') ?: '';
    $data = json_decode($raw, true);
    if (!is_array($data)) $data = [];
    return $data;
}

function now_ms(): int { return (int) round(microtime(true) * 1000); }

function client_ip(): string { return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45); }

/* ---------- Gebruikers ---------- */

function clean_name(string $name): string {
    $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
    if ($name === '' || mb_strlen($name) > 40 || preg_match('/[\x00-\x1F\x7F<>]/u', $name)) {
        fail(400, 'Kies een naam van 1 tot 40 tekens.');
    }
    return $name;
}
function name_key(string $name): string { return mb_strtolower($name); }

function check_new_password(string $pw): void {
    if (mb_strlen($pw) < 8) fail(400, 'Kies een wachtwoord van minstens 8 tekens.');
    if (mb_strlen($pw) > 200) fail(400, 'Dat wachtwoord is te lang.');
}

// Makkelijk door te geven tijdelijk wachtwoord, zoals 'tomaat-basilicum-47'
function temp_password(): string {
    $w = ['tomaat', 'basilicum', 'pasta', 'risotto', 'olijf', 'citroen', 'salie', 'rozemarijn', 'oregano', 'knoflook',
          'pecorino', 'ricotta', 'burrata', 'polenta', 'gnocchi', 'ravioli', 'pesto', 'espresso', 'focaccia', 'venkel',
          'aubergine', 'courgette', 'artisjok', 'kappertje', 'peterselie', 'tijm', 'lasagne', 'parmezaan', 'cannoli', 'amaretto'];
    $a = $w[random_int(0, count($w) - 1)];
    do { $b = $w[random_int(0, count($w) - 1)]; } while ($b === $a);
    return $a . '-' . $b . '-' . random_int(10, 99);
}

function user_out(array $u): array {
    return ['id' => (int) $u['id'], 'name' => $u['name'], 'admin' => (bool) $u['is_admin'], 'mustChange' => (bool) $u['must_change'], 'test' => !empty($u['is_test']), 'onboarded' => !empty($u['onboarded']), 'verified' => !isset($u['email_verified']) || !empty($u['email_verified'])];
}

function new_token(int $userId): string {
    $token = bin2hex(random_bytes(32));
    db()->prepare('INSERT INTO recepten_tokens (token_hash, user_id, created_at, last_used) VALUES (?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $userId, now_ms(), now_ms()]);
    return $token;
}

// Ingelogde gebruiker bij het meegestuurde token, of 401
function require_user(): array {
    $token = $_SERVER['HTTP_X_TOKEN'] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) fail(401, 'Niet ingelogd.');
    $st = db()->prepare('SELECT u.* FROM recepten_tokens t JOIN recepten_users u ON u.id = t.user_id WHERE t.token_hash = ?');
    $st->execute([hash('sha256', $token)]);
    $u = $st->fetch();
    if (!$u) fail(401, 'Niet ingelogd.');
    $now = now_ms();
    if ($now - (int) $u['last_seen'] > 60000) {   // hooguit eens per minuut bijwerken
        db()->prepare('UPDATE recepten_tokens SET last_used = ? WHERE token_hash = ?')->execute([$now, hash('sha256', $token)]);
        db()->prepare('UPDATE recepten_users SET last_seen = ? WHERE id = ?')->execute([$now, $u['id']]);
    }
    // Taal van de app onthouden (alleen nieuwe versies sturen ?lang mee)
    if (isset($_GET['lang']) && ($u['lang'] ?? 'nl') !== $GLOBALS['lang']) {
        db()->prepare('UPDATE recepten_users SET lang = ? WHERE id = ?')->execute([$GLOBALS['lang'], $u['id']]);
        $u['lang'] = $GLOBALS['lang'];
    }
    return $u;
}

function require_admin(): array {
    $u = require_user();
    if (!$u['is_admin']) fail(403, 'Alleen voor de beheerder.');
    return $u;
}

function find_user(int $id): array {
    $st = db()->prepare('SELECT * FROM recepten_users WHERE id = ?');
    $st->execute([$id]);
    $u = $st->fetch();
    if (!$u) fail(404, 'Deze gebruiker bestaat niet (meer).');
    return $u;
}

// Inlogpogingen en tellers per dag: na 24 uur weg (zie de privacyverklaring). Ook de cronjob doet dit, voor als er een tijd niemand inlogt
function clean_fails(): void {
    db()->prepare('DELETE FROM recepten_fails WHERE at < ?')->execute([now_ms() - 24 * 3600 * 1000]);
}
// Mislukte imports: na 90 dagen weg, en bij een video nooit de link (die bewaarden versies voor 1.85 nog wel)
function clean_import_fails(): void {
    db()->prepare('DELETE FROM recepten_import_fails WHERE at < ?')->execute([now_ms() - 90 * 86400 * 1000]);
    db()->exec("UPDATE recepten_import_fails SET url = '' WHERE url <> '' AND site IN ('instagram.com', 'm.instagram.com', 'tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com')");
}
// Remt het raden van wachtwoorden: per naam en per internetadres een maximum per kwartier
function throttle(string $key): void {
    $since = now_ms() - 15 * 60 * 1000;
    clean_fails();
    clean_invites();
    $st = db()->prepare('SELECT
        SUM(name_key = ?) AS by_name, SUM(ip = ?) AS by_ip FROM recepten_fails WHERE at > ?');
    $st->execute([$key, client_ip(), $since]);
    $c = $st->fetch();
    if ((int) $c['by_name'] >= 5 || (int) $c['by_ip'] >= 20) {
        fail(429, 'Te vaak een verkeerd wachtwoord. Probeer het over een kwartier opnieuw.');
    }
}
function name_taken(string $name): bool {
    $st = db()->prepare('SELECT 1 FROM recepten_users WHERE name_key = ?');
    $st->execute([name_key($name)]);
    return (bool) $st->fetchColumn();
}

// Nieuwe gebruiker met een tijdelijk wachtwoord (moet bij de eerste keer inloggen een eigen kiezen)
function create_user(string $name): array {
    if (name_taken($name)) fail(409, L('Er is al iemand met de naam {name}.', ['{name}' => $name]));
    $pw = temp_password();
    // Nieuwe gebruikers delen standaard met hun brigade (aan te passen bij Instellingen → Toevoegen & delen)
    db()->prepare("INSERT INTO recepten_users (name, name_key, pw_hash, is_admin, must_change, share_key, created_at, last_seen, book_vis, share_told)
        VALUES (?, ?, ?, 0, 1, ?, ?, 0, 'brigade', 1)")
        ->execute([$name, name_key($name), password_hash($pw, PASSWORD_DEFAULT), bin2hex(random_bytes(16)), now_ms()]);
    $id = (int) db()->lastInsertId();
    if ($GLOBALS['lang'] !== 'nl') db()->prepare('UPDATE recepten_users SET lang = ? WHERE id = ?')->execute([$GLOBALS['lang'], $id]);
    return ['id' => $id, 'name' => $name, 'password' => $pw];
}

// Pogingen beperken per internetadres (bijv. foute uitnodigingscodes). Los van het inloggen: het adres staat er alleen als hash in.
function limit_key(string $kind): string { return $kind . ':' . substr(hash('sha256', client_ip() . '|' . APP_PASSWORD), 0, 24); }
function limit_check(string $kind, int $max, int $minutes): void {
    $st = db()->prepare('SELECT COUNT(*) FROM recepten_fails WHERE name_key = ? AND at > ?');
    $st->execute([limit_key($kind), now_ms() - $minutes * 60 * 1000]);
    if ((int) $st->fetchColumn() >= $max) fail(429, L('Dit is te vaak geprobeerd. Probeer het later nog eens.'));
}
// Grens per account per dag voor alles wat de server voor iemand ophaalt. Telt ook als het ophalen mislukt. We bewaren niet wat er is opgehaald.
function day_limit(string $kind, array $u, int $max, string $message): void {
    clean_fails();
    $key = $kind . ':' . $u['id'];
    $st = db()->prepare("SELECT COUNT(*) FROM recepten_fails WHERE name_key = ? AND ip = '' AND at > ?");
    $st->execute([$key, now_ms() - 86400 * 1000]);
    if ((int) $st->fetchColumn() >= $max) fail(429, L($message));
    db()->prepare("INSERT INTO recepten_fails (name_key, ip, at) VALUES (?, '', ?)")->execute([$key, now_ms()]);
}
function limit_hit(string $kind): void {
    db()->prepare("INSERT INTO recepten_fails (name_key, ip, at) VALUES (?, '', ?)")->execute([limit_key($kind), now_ms()]);
}

// Naam of e-mailadres bestaat al. Zulke pogingen tellen mee, zodat niemand namen of adressen op een rij kan uitproberen.
function signup_refused(string $message): void { limit_hit('signup'); fail(409, $message); }

// Een gebruiker met alles erop en eraan verwijderen
function delete_user_all(int $id): void {
    omg_forget_user($id);
    samen_forget_user($id);
    foreach (['recepten', 'recepten_tokens', 'recepten_inbox', 'recepten_feedback', 'recepten_links', 'recepten_import_fails',
              'recepten_push', 'recepten_push_timers', 'recepten_verify', 'recepten_resets', 'recepten_invites'] as $t) {
        db()->prepare("DELETE FROM $t WHERE user_id = ?")->execute([$id]);
    }
    db()->prepare('DELETE FROM recepten_book_access WHERE owner_id = ? OR viewer_id = ?')->execute([$id, $id]);
    db()->prepare('DELETE FROM recepten_sends WHERE from_id = ? OR to_id = ?')->execute([$id, $id]);
    db()->prepare('DELETE FROM recepten_contacts WHERE user_id = ? OR contact_id = ?')->execute([$id, $id]);
    // Verzoeken áán deze persoon blijven staan tot ze verlopen: verdwijnen ze meteen, dan ziet de vrager dat er een account was
    db()->prepare('DELETE FROM recepten_asks WHERE from_id = ?')->execute([$id]);
    db()->prepare('DELETE FROM recepten_blocks WHERE user_id = ? OR from_id = ?')->execute([$id, $id]);
    db()->prepare('DELETE FROM recepten_omg_members WHERE state = 0 AND by_id = ?')->execute([$id]);   // diens open vragen om samen te plannen
    db()->prepare('DELETE FROM recepten_users WHERE id = ?')->execute([$id]);
}

// Testaccounts: Italiaanse namen met 20, 30, 40 en 50 verzonnen recepten, alleen gedeeld met de beheerder
const TEST_ACCOUNTS = ['Giulia' => 20, 'Marco' => 30, 'Francesca' => 40, 'Lorenzo' => 50];
function test_recipes(int $count, int $seed): array {
    mt_srand($seed);
    $dishes = ['Risotto', 'Lasagne', 'Minestrone', 'Tiramisu', 'Focaccia', 'Gnocchi', 'Ossobuco', 'Panna cotta', 'Bruschetta', 'Saltimbocca',
        'Pasta carbonara', 'Pasta pesto', 'Spaghetti vongole', 'Ribollita', 'Arancini', 'Caponata', 'Frittata', 'Polenta', 'Cannoli', 'Zuppa toscana',
        'Paella', 'Tortilla', 'Gazpacho', 'Albóndigas', 'Pad thai', 'Nasi goreng', 'Ramen', 'Dumplings', 'Groene curry', 'Saté',
        'Quiche lorraine', 'Quiche met spinazie', 'Erwtensoep', 'Tomatensoep', 'Kerststol', 'Pepernoten', 'Speculaas', 'Kerstrollade', 'Banketstaaf', 'Tarte tatin'];
    $extra = ['', '', ' della nonna', ' alla siciliana', ' uit de oven', ' met paddenstoelen', ' met citroen', ' snel', ' met verse kruiden', ' feestelijk'];
    $courses = ['Ontbijt', 'Lunch', 'Voorgerecht', 'Tussengerecht', 'Hoofdgerecht', 'Nagerecht', 'Patisserie'];
    $cats = ['Italiaans', 'Oosters', 'Spaans', 'Kerst', 'Sinterklaas', 'Soep', 'Pasta', 'Quiche'];
    $ingr = ['250 g bloem', '2 eieren', '1 ui', '2 tenen knoflook', '400 g tomaten', '200 g pasta', '1 el olijfolie', '100 g parmezaan', '500 ml bouillon',
        '1 courgette', '200 g champignons', '1 citroen', '150 g room', 'snufje zout', 'versgemalen peper', '1 bos basilicum', '300 g kipfilet', '100 g boter', '75 g suiker', '1 tl kaneel'];
    $stepsAll = ['Snijd de ui en knoflook fijn.', 'Verwarm de olie in een pan en fruit de ui glazig.', 'Voeg de groenten toe en bak ze 5 minuten.',
        'Breng op smaak met zout en peper.', 'Laat 20 minuten zachtjes pruttelen.', 'Kook de pasta beetgaar volgens de verpakking.',
        'Verwarm de oven voor op 180 °C.', 'Meng alles goed door elkaar.', 'Bak 25 minuten in de oven tot het goudbruin is.', 'Garneer met verse kruiden en serveer meteen.'];
    $out = []; $used = [];
    for ($i = 0; count($out) < $count && $i < 1000; $i++) {
        $title = $dishes[mt_rand(0, count($dishes) - 1)] . $extra[mt_rand(0, count($extra) - 1)];
        if (isset($used[$title])) continue;
        $used[$title] = 1;
        $ing = $ingr; shuffle($ing); $st = $stepsAll; shuffle($st);
        $c = [$cats[mt_rand(0, count($cats) - 1)]];
        if (mt_rand(0, 3) === 0) $c[] = $cats[mt_rand(0, count($cats) - 1)];
        $n = count($out);
        $out[] = ['title' => $title, 'description' => mt_rand(0, 2) ? '' : 'Een testrecept om de app uit te proberen.',
            'courses' => [$courses[mt_rand(0, count($courses) - 1)]], 'categories' => array_values(array_unique($c)),
            'diet' => ['', '', '', 'vegetarisch', 'vegan'][mt_rand(0, 4)], 'servings' => [2, 4, 4, 6, 8][mt_rand(0, 4)],
            'prepTime' => mt_rand(1, 6) * 5, 'cookTime' => mt_rand(0, 12) * 5, 'favorite' => mt_rand(0, 5) === 0,
            'ingredients' => implode("\n", array_slice($ing, 0, mt_rand(4, 9))), 'steps' => implode("\n", array_slice($st, 0, mt_rand(3, 6))),
            'notes' => '', 'tags' => ['test'], 'photo' => '', 'shared' => true,
            'createdAt' => now_ms() - ($n * 37 + mt_rand(0, 30)) * 3600 * 1000, 'updatedAt' => now_ms()];
    }
    return $out;
}

// Welkomstmail met de inloggegevens: [onderwerp, tekst, html]
function welcome_mail(string $name, string $password, string $url, string $email = ''): array {
    if ($password === '') return welcome_mail_verified($name, $email, $url);
    $h = fn($v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
    $site = rtrim($url, '/') . '/';
    $logo = 'https://ricetta-app.nl/images/mail-logo.png';
    $text = L("Hoi {name},\n\nWelkom bij Ricetta! Je account is klaar.\n\n"
        . "Je naam: {name}\nTijdelijk wachtwoord: {password}\n\nOpen Ricetta: {site}\n\n"
        . "Zo begin je:\n1. Log in met je naam en het tijdelijke wachtwoord hierboven.\n2. Kies meteen een eigen wachtwoord van minstens 8 tekens.\n"
        . "3. Tip: zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies Zet op beginscherm.\n\n"
        . "Eet smakelijk!\nTeam Ricetta\n\n--\nJe krijgt deze mail omdat je een account voor Ricetta hebt aangevraagd met dit e-mailadres. Heb je dat niet gedaan? Dan kun je deze mail negeren.\nVragen? Mail naar beheer@ricetta-app.nl\n",
        ['{name}' => $name, '{password}' => $password, '{site}' => $site]);
    $lbl = 'font:600 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#a8821f;';
    $dot = 'display:inline-block;width:24px;height:24px;border-radius:12px;background:#c62d1f;color:#fff;font:700 13px/24px Helvetica,Arial,sans-serif;text-align:center;';
    $html = '<!doctype html><html lang="' . $GLOBALS['lang'] . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . L('Welkom bij Ricetta') . '</title></head>'
      . '<body style="margin:0;padding:0;background:#efe8da;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efe8da;"><tr><td align="center" style="padding:28px 12px;">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f7f2e8;border-radius:10px;overflow:hidden;">'
      . '<tr><td style="height:14px;font-size:0;line-height:0;background:#c62d1f;background-image:repeating-linear-gradient(90deg,#c62d1f 0 22px,#f7f2e8 22px 44px);">&nbsp;</td></tr>'
      . '<tr><td align="center" style="padding:30px 28px 10px;"><img src="' . $logo . '" width="220" alt="Ricetta" style="display:block;width:220px;max-width:70%;height:auto;border:0;"></td></tr>'
      . '<tr><td style="padding:0 28px;"><div style="height:2px;border-top:2px solid #5fa39a;border-bottom:2px solid #5fa39a;"></div></td></tr>'
      . '<tr><td style="padding:26px 32px 4px;font-family:Helvetica,Arial,sans-serif;color:#2b1d14;">'
      . '<p style="margin:0 0 6px;font:600 12px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#a8821f;">' . L('Welkom bij Ricetta') . '</p>'
      . '<h1 style="margin:0 0 14px;font:700 26px/1.2 \'Arial Narrow\',Helvetica,Arial,sans-serif;color:#2b1d14;">' . L('Hoi {name}, je account is klaar!', ['{name}' => $h($name)]) . '</h1>'
      . '<p style="margin:0 0 18px;font:16px/1.6 Helvetica,Arial,sans-serif;color:#5b4c41;">' . L('Vanaf nu staan al je recepten op één plek: bewaar ze van een website of uit een kookboek, stel menu\'s samen en zet de boodschappen met één tik op je lijst.') . '</p></td></tr>'
      . '<tr><td style="padding:0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffdf8;border:1px solid #e4d9c6;border-left:4px solid #c62d1f;border-radius:6px;">'
      . '<tr><td style="padding:16px 20px 6px;' . $lbl . '">' . L('Je naam') . '</td></tr>'
      . '<tr><td style="padding:0 20px 12px;font:700 20px/1.3 Helvetica,Arial,sans-serif;color:#2b1d14;">' . $h($name) . '</td></tr>'
      . '<tr><td style="padding:0 20px;"><div style="border-top:1px dashed #e4d9c6;"></div></td></tr>'
      . '<tr><td style="padding:12px 20px 6px;' . $lbl . '">' . L('Tijdelijk wachtwoord') . '</td></tr>'
      . '<tr><td style="padding:0 20px 16px;font:700 20px/1.3 \'SFMono-Regular\',Menlo,Consolas,monospace;color:#2b1d14;">' . $h($password) . '</td></tr></table></td></tr>'
      . '<tr><td align="center" style="padding:24px 32px 8px;"><a href="' . $h($site) . '" style="display:inline-block;background:#c62d1f;color:#ffffff;text-decoration:none;font:700 16px/1 Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:16px 34px;border-radius:4px;">Open Ricetta</a></td></tr>'
      . '<tr><td align="center" style="padding:0 32px 22px;font:13px/1.5 Helvetica,Arial,sans-serif;color:#8a7a6c;">' . L('of ga naar') . ' <a href="' . $h($site) . '" style="color:#c62d1f;">' . $h(preg_replace('#^https?://|/$#', '', $site)) . '</a></td></tr>'
      . '<tr><td style="padding:0 32px 8px;"><p style="margin:0 0 10px;font:600 12px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#a8821f;">' . L('Zo begin je') . '</p>'
      . '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#5b4c41;">'
      . '<tr><td valign="top" width="34" style="padding:0 0 10px;"><span style="' . $dot . '">1</span></td><td style="padding:2px 0 10px;">' . L('Log in met je naam en het tijdelijke wachtwoord hierboven.') . '</td></tr>'
      . '<tr><td valign="top" style="padding:0 0 10px;"><span style="' . $dot . '">2</span></td><td style="padding:2px 0 10px;">' . L('Kies meteen een eigen wachtwoord van minstens 8 tekens.') . '</td></tr>'
      . '<tr><td valign="top" style="padding:0 0 10px;"><span style="' . $dot . '">3</span></td><td style="padding:2px 0 10px;"><b style="color:#2b1d14;">Tip:</b> ' . L('zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies <i>Zet op beginscherm</i>.') . '</td></tr>'
      . '</table></td></tr>'
      . '<tr><td style="padding:14px 32px 26px;font:16px/1.6 Helvetica,Arial,sans-serif;color:#5b4c41;">' . L('Eet smakelijk!') . '<br><span style="color:#2b1d14;font-weight:700;">Team Ricetta</span></td></tr>'
      . '<tr><td style="background:#efe8da;padding:16px 32px 20px;border-top:2px solid #5fa39a;font:12px/1.6 Helvetica,Arial,sans-serif;color:#8a7a6c;">'
      . L('Je krijgt deze mail omdat je een account voor Ricetta hebt aangevraagd met dit e-mailadres. Heb je dat niet gedaan? Dan kun je deze mail negeren.') . '<br>'
      . L('Vragen? Mail naar') . ' <a href="mailto:beheer@ricetta-app.nl" style="color:#c62d1f;">beheer@ricetta-app.nl</a> · <a href="' . $h($site) . '#/settings/app/privacy" style="color:#c62d1f;">Privacy</a></td></tr>'
      . '</table></td></tr></table></body></html>';
    return [L('Welkom bij Ricetta: je account is klaar'), $text, $html];
}

// Welkomstmail na het bevestigen van het e-mailadres (zonder wachtwoord: dat heeft de gebruiker zelf gekozen)
function welcome_mail_verified(string $name, string $email, string $url): array {
    $h = fn($v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
    $site = rtrim($url, '/') . '/';
    $logo = 'https://ricetta-app.nl/images/mail-logo.png';
    $text = L("Hoi {name},\n\nWelkom bij Ricetta! Je account is klaar.\n\nJe logt in met je e-mailadres ({email}) en het wachtwoord dat je zelf hebt gekozen.\n\n"
        . "Open Ricetta: {site}\n\nTip: zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies Zet op beginscherm. Log daar één keer in.\n\n"
        . "Eet smakelijk!\nTeam Ricetta\n\n--\nVragen? Mail naar beheer@ricetta-app.nl\n",
        ['{name}' => $name, '{email}' => $email, '{site}' => $site]);
    $dot = 'display:inline-block;width:24px;height:24px;border-radius:12px;background:#c62d1f;color:#fff;font:700 13px/24px Helvetica,Arial,sans-serif;text-align:center;';
    $html = '<!doctype html><html lang="' . $GLOBALS['lang'] . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . L('Welkom bij Ricetta') . '</title></head>'
      . '<body style="margin:0;padding:0;background:#efe8da;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efe8da;"><tr><td align="center" style="padding:28px 12px;">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f7f2e8;border-radius:10px;overflow:hidden;">'
      . '<tr><td style="height:14px;font-size:0;line-height:0;background:#c62d1f;background-image:repeating-linear-gradient(90deg,#c62d1f 0 22px,#f7f2e8 22px 44px);">&nbsp;</td></tr>'
      . '<tr><td align="center" style="padding:30px 28px 10px;"><img src="' . $logo . '" width="220" alt="Ricetta" style="display:block;width:220px;max-width:70%;height:auto;border:0;"></td></tr>'
      . '<tr><td style="padding:0 28px;"><div style="height:2px;border-top:2px solid #5fa39a;border-bottom:2px solid #5fa39a;"></div></td></tr>'
      . '<tr><td style="padding:26px 32px 4px;font-family:Helvetica,Arial,sans-serif;color:#2b1d14;">'
      . '<p style="margin:0 0 6px;font:600 12px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#a8821f;">' . L('Welkom bij Ricetta') . '</p>'
      . '<h1 style="margin:0 0 14px;font:700 26px/1.2 \'Arial Narrow\',Helvetica,Arial,sans-serif;color:#2b1d14;">' . L('Hoi {name}, je account is klaar!', ['{name}' => $h($name)]) . '</h1>'
      . '<p style="margin:0 0 18px;font:16px/1.6 Helvetica,Arial,sans-serif;color:#5b4c41;">' . L('Vanaf nu staan al je recepten op één plek: bewaar ze van een website of uit een kookboek, stel menu\'s samen en zet de boodschappen met één tik op je lijst.') . '</p></td></tr>'
      . '<tr><td style="padding:0 32px 8px;"><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#5b4c41;">'
      . '<tr><td valign="top" width="34" style="padding:0 0 10px;"><span style="' . $dot . '">1</span></td><td style="padding:2px 0 10px;">' . L('Je logt in met je e-mailadres {email} en het wachtwoord dat je zelf hebt gekozen.', ['{email}' => '<b style="color:#2b1d14;">' . $h($email) . '</b>']) . '</td></tr>'
      . '<tr><td valign="top" style="padding:0 0 10px;"><span style="' . $dot . '">2</span></td><td style="padding:2px 0 10px;"><b style="color:#2b1d14;">Tip:</b> ' . L('zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies <i>Zet op beginscherm</i>. Log daar één keer in.') . '</td></tr>'
      . '</table></td></tr>'
      . '<tr><td align="center" style="padding:16px 32px 8px;"><a href="' . $h($site) . '" style="display:inline-block;background:#c62d1f;color:#ffffff;text-decoration:none;font:700 16px/1 Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:16px 34px;border-radius:4px;">Open Ricetta</a></td></tr>'
      . '<tr><td style="padding:14px 32px 26px;font:16px/1.6 Helvetica,Arial,sans-serif;color:#5b4c41;">' . L('Eet smakelijk!') . '<br><span style="color:#2b1d14;font-weight:700;">Team Ricetta</span></td></tr>'
      . '<tr><td style="background:#efe8da;padding:16px 32px 20px;border-top:2px solid #5fa39a;font:12px/1.6 Helvetica,Arial,sans-serif;color:#8a7a6c;">'
      . L('Vragen? Mail naar') . ' <a href="mailto:beheer@ricetta-app.nl" style="color:#c62d1f;">beheer@ricetta-app.nl</a> · <a href="' . $h($site) . '#/settings/app/privacy" style="color:#c62d1f;">Privacy</a></td></tr>'
      . '</table></td></tr></table></body></html>';
    return [L('Welkom bij Ricetta: je account is klaar'), $text, $html];
}

function clean_email(string $email): string {
    $email = strtolower(trim($email));
    if (strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail(400, 'Vul een geldig e-mailadres in.');
    return $email;
}

/* ---------- E-mailadres bevestigen ---------- */

function verify_code_hash(int $userId, string $code): string { return hash('sha256', $userId . ':' . $code); }

// Nieuwe accounts die na 7 dagen nog niet zijn bevestigd opruimen (de naam en het adres komen dan weer vrij)
function cleanup_unverified(): void {
    $old = db()->prepare('SELECT id FROM recepten_users WHERE email_verified = 0 AND created_at < ?');
    $old->execute([now_ms() - 7 * 86400 * 1000]);
    foreach ($old->fetchAll(PDO::FETCH_COLUMN) as $id) delete_user_all((int) $id);
    db()->prepare('DELETE FROM recepten_verify WHERE expires_at < ?')->execute([now_ms()]);
}

// Code en link mailen. Een nieuwe code maakt de vorige ongeldig. Met $cooldown: hooguit eens per minuut en 6 keer in totaal.
function verify_start(array $u, string $purpose, string $email, string $appUrl, bool $cooldown): bool {
    $st = db()->prepare('SELECT * FROM recepten_verify WHERE user_id = ? AND purpose = ? ORDER BY id DESC LIMIT 1');
    $st->execute([$u['id'], $purpose]);
    $prev = $st->fetch();
    $sends = 1;
    if ($prev && (int) $prev['expires_at'] > now_ms()) {
        if ($cooldown && now_ms() - (int) $prev['sent_at'] < 60000) fail(429, 'We hebben net een mail gestuurd. Wacht een minuutje en probeer het dan opnieuw.');
        $sends = (int) $prev['sends'] + 1;
        if ($sends > 6) fail(429, 'We hebben al een paar mails gestuurd. Kijk ook in je map met ongewenste mail, of probeer het morgen opnieuw.');
    }
    db()->prepare('DELETE FROM recepten_verify WHERE user_id = ? AND purpose = ?')->execute([$u['id'], $purpose]);
    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $token = bin2hex(random_bytes(24));
    $now = now_ms();
    db()->prepare('INSERT INTO recepten_verify (user_id, purpose, email, code_hash, token_hash, sends, created_at, sent_at, code_expires, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$u['id'], $purpose, $email, verify_code_hash((int) $u['id'], $code), hash('sha256', $token), $sends, $now, $now, $now + 30 * 60000, $now + 24 * 3600000]);
    $link = rtrim(app_url($appUrl), '/') . '/#/verify/' . $token;
    [$subj, $text, $html] = verify_mail((string) $u['name'], $code, $link, $purpose);
    return send_mail($email, $subj, $text, $html);
}

function verify_mail(string $name, string $code, string $link, string $purpose): array {
    $h = fn($v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
    $logo = 'https://ricetta-app.nl/images/mail-logo.png';
    $new = $purpose === 'signup';
    $intro = $new ? L('Nog één stap: bevestig je e-mailadres, dan is je Ricetta-account klaar.') : L('Bevestig je nieuwe e-mailadres voor Ricetta. Daarna log je ermee in.');
    $text = L("Hoi {name},\n\n{intro}\n\nJe code: {code}\n(Vul hem in de app in. De code is 30 minuten geldig.)\n\n"
        . "Of open deze link (24 uur geldig):\n{link}\n\n"
        . "Heb je dit niet zelf gedaan? Dan kun je deze mail negeren.\n\nTeam Ricetta\n",
        ['{name}' => $name, '{intro}' => $intro, '{code}' => $code, '{link}' => $link]);
    $html = '<!doctype html><html lang="' . $GLOBALS['lang'] . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . L('Bevestig je e-mailadres') . '</title></head>'
      . '<body style="margin:0;padding:0;background:#efe8da;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efe8da;"><tr><td align="center" style="padding:28px 12px;">'
      . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f7f2e8;border-radius:10px;overflow:hidden;">'
      . '<tr><td style="height:14px;font-size:0;line-height:0;background:#c62d1f;background-image:repeating-linear-gradient(90deg,#c62d1f 0 22px,#f7f2e8 22px 44px);">&nbsp;</td></tr>'
      . '<tr><td align="center" style="padding:30px 28px 10px;"><img src="' . $logo . '" width="200" alt="Ricetta" style="display:block;width:200px;max-width:70%;height:auto;border:0;"></td></tr>'
      . '<tr><td style="padding:0 28px;"><div style="height:2px;border-top:2px solid #5fa39a;border-bottom:2px solid #5fa39a;"></div></td></tr>'
      . '<tr><td style="padding:26px 32px 4px;font-family:Helvetica,Arial,sans-serif;color:#2b1d14;">'
      . '<h1 style="margin:0 0 12px;font:700 24px/1.25 \'Arial Narrow\',Helvetica,Arial,sans-serif;color:#2b1d14;">' . L('Hoi {name},', ['{name}' => $h($name)]) . '</h1>'
      . '<p style="margin:0 0 18px;font:16px/1.6 Helvetica,Arial,sans-serif;color:#5b4c41;">' . $h($intro) . ' ' . L('Vul deze code in de app in:') . '</p></td></tr>'
      . '<tr><td align="center" style="padding:0 32px;"><div style="display:inline-block;background:#fffdf8;border:1px solid #e4d9c6;border-radius:8px;padding:16px 26px;font:700 34px/1 \'SFMono-Regular\',Menlo,Consolas,monospace;letter-spacing:.3em;color:#2b1d14;">' . $h($code) . '</div>'
      . '<p style="margin:10px 0 0;font:13px/1.5 Helvetica,Arial,sans-serif;color:#8a7a6c;">' . L('30 minuten geldig') . '</p></td></tr>'
      . '<tr><td align="center" style="padding:22px 32px 6px;font:15px/1.5 Helvetica,Arial,sans-serif;color:#5b4c41;">' . L('of tik op de knop:') . '</td></tr>'
      . '<tr><td align="center" style="padding:6px 32px 24px;"><a href="' . $h($link) . '" style="display:inline-block;background:#c62d1f;color:#ffffff;text-decoration:none;font:700 15px/1 Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:15px 28px;border-radius:4px;">' . L('E-mailadres bevestigen') . '</a></td></tr>'
      . '<tr><td style="background:#efe8da;padding:16px 32px 20px;border-top:2px solid #5fa39a;font:12px/1.6 Helvetica,Arial,sans-serif;color:#8a7a6c;">'
      . L('Heb je dit niet zelf gedaan? Dan kun je deze mail negeren.') . '<br>' . L('Vragen? Mail naar') . ' <a href="mailto:beheer@ricetta-app.nl" style="color:#c62d1f;">beheer@ricetta-app.nl</a></td></tr>'
      . '</table></td></tr></table></body></html>';
    return [$new ? L('Je code voor Ricetta: {code}', ['{code}' => $code]) : L('Bevestig je e-mailadres voor Ricetta: {code}', ['{code}' => $code]), $text, $html];
}

// Mail versturen via de mailfunctie van de hoster. Afzender: MAIL_FROM uit config.php,
// anders noreply@ het eigen domein. Antwoorden gaan naar ADMIN_EMAIL als die is ingesteld.
// Mail versturen. Met SMTP_HOST in config.php via SMTP met inloggen (zoals Webreus vraagt),
// anders via de mailfunctie van PHP. Afzender: MAIL_FROM, anders SMTP_USER, anders noreply@ het eigen domein.
// Antwoorden gaan naar ADMIN_EMAIL als die is ingesteld. Bij een fout staat de reden in $GLOBALS['mail_error'].
function mail_from(): string {
    if (defined('MAIL_FROM') && MAIL_FROM) return MAIL_FROM;
    if (defined('SMTP_USER') && SMTP_USER && filter_var(SMTP_USER, FILTER_VALIDATE_EMAIL)) return SMTP_USER;
    $host = preg_replace(['/^www\./', '/:\d+$/'], '', strtolower((string) ($_SERVER['HTTP_HOST'] ?? 'localhost')));
    return 'noreply@' . $host;
}
function mail_method(): string { return defined('SMTP_HOST') && SMTP_HOST ? 'smtp' : 'mail'; }

function send_mail(string $to, string $subject, string $body, string $html = ''): bool {
    $GLOBALS['mail_error'] = '';
    $from = mail_from();
    $enc = fn(string $t) => quoted_printable_encode(str_replace("\n", "\r\n", str_replace(["\r\n", "\r"], "\n", $t)));
    if ($html !== '') {
        // Opgemaakte mail met een gewone tekstversie erbij (voor mailprogramma's zonder opmaak)
        $b = 'ricetta-' . bin2hex(random_bytes(8));
        $headers = ['From: Ricetta <' . $from . '>', 'MIME-Version: 1.0', 'Content-Type: multipart/alternative; boundary="' . $b . '"'];
        $qp = "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n" . $enc($body)
            . "\r\n--$b\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n" . $enc($html)
            . "\r\n--$b--\r\n";
    } else {
        $headers = ['From: Ricetta <' . $from . '>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable'];
        // Regeleinden als CRLF vóór het coderen, anders worden ze als =0A gecodeerd
        $qp = $enc($body);
    }
    if (defined('ADMIN_EMAIL') && ADMIN_EMAIL) $headers[] = 'Reply-To: ' . ADMIN_EMAIL;
    $subject = mb_encode_mimeheader($subject, 'UTF-8');
    if (mail_method() === 'smtp') return smtp_send($from, $to, $subject, $qp, $headers);
    if (!function_exists('mail')) { $GLOBALS['mail_error'] = 'De mailfunctie van PHP staat uit.'; return false; }
    $h = implode("\r\n", $headers);
    // Eerst met de afzender als envelop-afzender (-f); sommige hosters weigeren dat, dan zonder.
    if (@mail($to, $subject, $qp, $h, '-f' . $from) || @mail($to, $subject, $qp, $h)) return true;
    $GLOBALS['mail_error'] = 'De mailfunctie van PHP weigerde de mail. Stel SMTP in (zie config.example.php).';
    return false;
}

// Klein SMTP-programmaatje: SSL (poort 465) of STARTTLS (poort 587), inloggen met AUTH LOGIN.
// Instellingen in config.php: SMTP_HOST, SMTP_PORT, SMTP_SECURE ('ssl', 'tls' of 'none'), SMTP_USER, SMTP_PASS.
function smtp_send(string $from, string $to, string $subject, string $qpBody, array $headers): bool {
    $host = SMTP_HOST;
    $secure = defined('SMTP_SECURE') ? strtolower((string) SMTP_SECURE) : 'ssl';
    $port = defined('SMTP_PORT') && SMTP_PORT ? (int) SMTP_PORT : ($secure === 'ssl' ? 465 : 587);
    $err = function (string $m) { $GLOBALS['mail_error'] = $m; return false; };
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $host]]);
    $s = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$s) return $err("Geen verbinding met de mailserver $host:$port ($errstr).");
    stream_set_timeout($s, 20);
    $read = function () use ($s): string {
        $data = '';
        while (($line = fgets($s, 1024)) !== false) { $data .= $line; if (strlen($line) < 4 || $line[3] === ' ') break; }
        return $data;
    };
    $cmd = function (string $c, array $ok) use ($s, $read): string|false {
        if ($c !== '') fwrite($s, $c . "\r\n");
        $r = $read();
        return in_array((int) substr($r, 0, 3), $ok, true) ? $r : false;
    };
    $me = preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $close = function () use ($s) { @fwrite($s, "QUIT\r\n"); @fclose($s); };
    if (!$cmd('', [220])) { $close(); return $err('De mailserver gaf geen welkom.'); }
    if (!$cmd("EHLO $me", [250])) { $close(); return $err('De mailserver accepteerde EHLO niet.'); }
    if ($secure === 'tls') {
        if (!$cmd('STARTTLS', [220])) { $close(); return $err('De mailserver ondersteunt geen STARTTLS. Probeer SMTP_SECURE = \'ssl\' met poort 465.'); }
        if (!@stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) { $close(); return $err('Beveiligde verbinding (TLS) met de mailserver mislukt.'); }
        if (!$cmd("EHLO $me", [250])) { $close(); return $err('De mailserver accepteerde EHLO na STARTTLS niet.'); }
    }
    if (defined('SMTP_USER') && SMTP_USER !== '') {
        if (!$cmd('AUTH LOGIN', [334]) || !$cmd(base64_encode(SMTP_USER), [334]) || !$cmd(base64_encode(defined('SMTP_PASS') ? SMTP_PASS : ''), [235])) {
            $close(); return $err('Inloggen bij de mailserver mislukt. Controleer SMTP_USER en SMTP_PASS in config.php.');
        }
    }
    if (!$cmd("MAIL FROM:<$from>", [250])) { $close(); return $err("De mailserver weigert afzender $from. Gebruik als MAIL_FROM hetzelfde adres als SMTP_USER."); }
    if (!$cmd("RCPT TO:<$to>", [250, 251])) { $close(); return $err("De mailserver weigert ontvanger $to."); }
    if (!$cmd('DATA', [354])) { $close(); return $err('De mailserver weigerde de mail (DATA).'); }
    $msg = array_merge(["To: <$to>", "Subject: $subject", 'Date: ' . date('r'), 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . substr(strrchr($from, '@'), 1) . '>'], $headers);
    $data = implode("\r\n", $msg) . "\r\n\r\n" . str_replace("\n", "\r\n", str_replace("\r\n", "\n", $qpBody));
    $data = preg_replace('/^\./m', '..', $data);   // regels die met een punt beginnen
    if (!$cmd($data . "\r\n.", [250])) { $close(); return $err('De mailserver heeft de mail niet aangenomen.'); }
    $close();
    return true;
}

// Adres van de app voor in de mail: alleen een adres dat bij ALLOWED_ORIGINS hoort
function app_url(string $given): string {
    $given = preg_replace('/[?#].*$/', '', trim($given));
    foreach (ALLOWED_ORIGINS as $o) {
        if ($given === $o || str_starts_with($given, rtrim($o, '/') . '/')) return $given;
    }
    return ALLOWED_ORIGINS[0] ?? '';
}

/* ---------- Delen ---------- */

// Mag $viewer de Ricette di $owner bekijken?
function can_view(array $owner, int $viewerId): bool {
    if ((int) $owner['id'] === $viewerId) return false;
    if ($owner['book_vis'] === 'all') return true;
    if ($owner['book_vis'] === 'brigade') {   // niet connected(): dan zou een testaccount bij iedereen mogen kijken
        $st = db()->prepare('SELECT 1 FROM recepten_contacts WHERE user_id = ? AND contact_id = ?');
        $st->execute([$owner['id'], $viewerId]);
        return (bool) $st->fetchColumn();
    }
    if ($owner['book_vis'] !== 'some') return false;
    $st = db()->prepare('SELECT 1 FROM recepten_book_access WHERE owner_id = ? AND viewer_id = ?');
    $st->execute([$owner['id'], $viewerId]);
    return $st->fetchColumn() && connected((int) $owner['id'], $viewerId);
}

// Iemands kookboek openen. Bestaat de gebruiker niet of deelt die niet met jou: precies hetzelfde antwoord, zodat je niets kunt aflezen.
function viewable_owner(int $id, int $viewerId): array {
    $st = db()->prepare('SELECT * FROM recepten_users WHERE id = ?');
    $st->execute([$id]);
    $o = $st->fetch();
    if (!$o || !can_view($o, $viewerId)) fail(403, 'Deze Ricette worden niet (meer) met je gedeeld.');
    return $o;
}

// De mensen die je kent: alleen aan hen kun je iets sturen of je recepten laten zien. De beheerder ziet ook de testaccounts.
function contact_ids(array $u): array {
    $st = db()->prepare('SELECT u.id FROM recepten_contacts c JOIN recepten_users u ON u.id = c.contact_id WHERE c.user_id = ? AND u.is_test = 0');
    $st->execute([$u['id']]);
    $ids = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    if ($u['is_admin']) $ids = array_merge($ids, array_map('intval', db()->query('SELECT id FROM recepten_users WHERE is_test = 1')->fetchAll(PDO::FETCH_COLUMN)));
    return array_values(array_unique($ids));
}

/* ---------- Connecties: pas na een ja van de ander kun je iemand iets sturen of samen plannen ---------- */

const ASK_DAYS = 30;       // zo lang blijft een verzoek staan
const BLOCK_DAYS = 90;     // zo lang komt een nieuw verzoek niet aan na weigeren of verwijderen
const ASKS_OPEN = 20;      // openstaande verzoeken per persoon
const ASKS_PER_DAY = 10;

// Hebben deze twee een connectie? Testaccounts (alleen bij de beheerder te zien) hebben geen regel in de tabel.
function connected(int $a, int $b): bool {
    $st = db()->prepare('SELECT 1 FROM recepten_contacts WHERE user_id = ? AND contact_id = ? UNION SELECT 1 FROM recepten_users WHERE is_test = 1 AND id IN (?, ?)');
    $st->execute([$a, $b, $a, $b]);
    return (bool) $st->fetchColumn();
}

// Twee gebruikers op slot, altijd in dezelfde volgorde. Geeft hun gegevens terug, op id.
function connect_lock(PDO $pdo, int $a, int $b): array {
    $rows = [];
    foreach ([min($a, $b), max($a, $b)] as $id) {
        $st = $pdo->prepare('SELECT * FROM recepten_users WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        if ($u = $st->fetch()) $rows[$id] = $u;
    }
    return $rows;
}

// De connectie maken, in beide richtingen. Wat er tussen deze twee nog openstond, is daarmee klaar. Geeft true als hij nieuw is.
function connect_make(PDO $pdo, array $a, array $b): bool {
    $new = 0;
    foreach ([[$a, $b], [$b, $a]] as [$x, $y]) {
        $st = $pdo->prepare('INSERT IGNORE INTO recepten_contacts (user_id, contact_id, created_at) VALUES (?, ?, ?)');
        $st->execute([$x['id'], $y['id'], now_ms()]);
        $new += $st->rowCount();
        $pdo->prepare('DELETE FROM recepten_blocks WHERE user_id = ? AND from_id = ?')->execute([$x['id'], $y['id']]);
        if (!empty($y['email'])) $pdo->prepare('DELETE FROM recepten_asks WHERE from_id = ? AND email = ?')->execute([$x['id'], $y['email']]);
    }
    return $new > 0;
}

function connect_block(PDO $pdo, int $userId, int $fromId): void {
    $pdo->prepare('REPLACE INTO recepten_blocks (user_id, from_id, at, until_at) VALUES (?, ?, ?, ?)')->execute([$userId, $fromId, now_ms(), now_ms() + BLOCK_DAYS * 86400 * 1000]);
}

// Mijn eigen verzoek aan iemand wissen als ik die weiger of verwijder: anders kan diegene het daarna nog accepteren
function connect_drop(PDO $pdo, int $userId, array $other): void {
    if (!empty($other['email'])) $pdo->prepare('DELETE FROM recepten_asks WHERE from_id = ? AND email = ?')->execute([$userId, $other['email']]);
}

// Alleen vanuit de cronjob: zou elke aanroep dit doen, dan zitten accepteren en opruimen elkaar in de weg. Verlopen regels tellen nergens mee.
function clean_connect(): void {
    db()->prepare('DELETE FROM recepten_asks WHERE until_at < ?')->execute([now_ms()]);
    db()->prepare('DELETE FROM recepten_blocks WHERE until_at < ?')->execute([now_ms()]);
}

// Verzoeken aan mij. Alleen met een bevestigd e-mailadres, anders kon je met andermans adres diens verzoeken lezen.
function connect_in(array $u): array {
    if (empty($u['email']) || !$u['email_verified']) return [];
    $st = db()->prepare('SELECT a.id, a.asked_at, u.name FROM recepten_asks a JOIN recepten_users u ON u.id = a.from_id
        WHERE a.email = ? AND a.until_at > ? AND a.from_id <> ? AND u.is_test = 0
          AND NOT EXISTS (SELECT 1 FROM recepten_contacts c WHERE c.user_id = ? AND c.contact_id = a.from_id)
          AND NOT EXISTS (SELECT 1 FROM recepten_blocks b WHERE b.user_id = ? AND b.from_id = a.from_id AND b.until_at > ?)
        ORDER BY a.asked_at DESC, a.id DESC LIMIT 50');
    $st->execute([$u['email'], now_ms(), $u['id'], $u['id'], $u['id'], now_ms()]);
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'at' => (int) $r['asked_at']], $st->fetchAll());
}

// De app vanaf 1.95 (stuurt 'brigade' mee) kent alleen nog je hele brigade of iedereen; per recept kies je privé. Wie in een oudere app
// met niemand of een paar mensen deelde, gaat over zodra de nieuwe app er is, en krijgt daar het kaartje. Tot die tijd geldt de oude keuze.
function always_brigade(array $u): array {
    if (empty(body()['brigade']) || !in_array($u['book_vis'], ['none', 'some'], true) || !empty($u['is_test'])) return $u;
    db()->prepare("UPDATE recepten_users SET book_vis_was = book_vis, book_vis = 'brigade', share_told = 0 WHERE id = ? AND book_vis IN ('none', 'some')")->execute([$u['id']]);
    return ['book_vis' => 'brigade', 'share_told' => 0] + $u;
}

// Mail over nieuwe verzoeken. Een naam die op een webadres lijkt gaat niet mee: mailprogramma's maken daar een link van.
function connect_mail_text(string $name, array $names): array {
    $safe = array_filter($names, fn($n) => !preg_match('~[.:/@\\\\]~', $n));
    $who = count($names) === 1 && $safe ? $names[0] : '';
    $n = count($names);
    $line = $n > 1 ? L('{n} mensen willen bij je brigade in Ricetta.', ['{n}' => $n])
        : ($who !== '' ? L('{who} wil bij je brigade in Ricetta.', ['{who}' => $who]) : L('Iemand wil bij je brigade in Ricetta.'));
    return [L('Nieuwe uitnodiging in Ricetta'), L("Hoi {name},\n\n{line} Je keukenbrigade is het team met wie jij kookt. Accepteer je dat, dan kunnen jullie elkaar recepten sturen en samen plannen. Jullie zien dan ook elkaars recepten, behalve wat op privé staat.\n\n"
        . "Open Ricetta en ga naar het tabblad Brigade. Daar kies je Accepteren of Weigeren.\n{url}\n\n"
        . "Ken je deze persoon niet? Kies dan Weigeren. Wil je hier geen mail meer over? Dat zet je uit bij Instellingen → Meldingen.\n\nTeam Ricetta\n",
        ['{name}' => $name, '{line}' => $line, '{url}' => app_url('')])];
}

// Eén persoon laten weten dat er een verzoek klaarstaat, per mail en als melding, zoals die zelf koos. Alleen vanuit de cronjob:
// zou connect_ask dit zelf doen, dan verraadt de wachttijd of het adres een account heeft. Pas na een minuut (dan kun je je nog
// bedenken) en hooguit één keer per dag per ontvanger, ook als iemand steeds intrekt en opnieuw vraagt. Nooit naar wie nog
// nooit inlogde: die maakte het account misschien niet zelf. Geeft true als er iemand aan de beurt was.
function connect_tell(): bool {
    $pdo = db(); $now = now_ms();
    $st = $pdo->prepare('SELECT u.* FROM recepten_asks a JOIN recepten_users u ON u.email COLLATE utf8mb4_general_ci = a.email COLLATE utf8mb4_general_ci
        JOIN recepten_users f ON f.id = a.from_id
        WHERE a.told = 0 AND a.asked_at < ? AND a.until_at > ? AND u.email_verified = 1 AND u.last_seen > 0 AND u.is_test = 0 AND u.connect_told < ? AND f.is_test = 0 AND a.from_id <> u.id
          AND NOT EXISTS (SELECT 1 FROM recepten_contacts c WHERE c.user_id = u.id AND c.contact_id = a.from_id)
          AND NOT EXISTS (SELECT 1 FROM recepten_blocks b WHERE b.user_id = u.id AND b.from_id = a.from_id AND b.until_at > ?)
        ORDER BY a.asked_at LIMIT 1');
    $st->execute([$now - 60 * 1000, $now, $now - 86400 * 1000, $now]);
    $u = $st->fetch();
    if (!$u) return false;
    // Eerst opeisen: lopen er twee cronjobs tegelijk, dan verstuurt er maar één
    $claim = $pdo->prepare('UPDATE recepten_users SET connect_told = ? WHERE id = ? AND connect_told = ?');
    $claim->execute([$now, $u['id'], $u['connect_told']]);
    if ($claim->rowCount() !== 1) return true;
    $in = array_values(array_filter(connect_in($u), fn($r) => $r['at'] < $now - 60 * 1000));
    $pdo->prepare('UPDATE recepten_asks SET told = 1 WHERE email = ? AND asked_at < ?')->execute([$u['email'], $now - 60 * 1000]);
    if (!$in) return true;
    in_lang((string) ($u['lang'] ?? 'nl'), function () use ($u, $in) {
        $names = array_column($in, 'name');
        $text = count($names) > 1 ? L('{n} mensen willen bij je brigade.', ['{n}' => count($names)]) : L('{who} wil bij je brigade.', ['{who}' => $names[0]]);
        push_notify([(int) $u['id']], 'connect', ['title' => L('Nieuwe uitnodiging'), 'body' => $text, 'tag' => 'connect', 'url' => '#/settings/delen/connecties']);
        if ($u['connect_mail'] && !send_mail($u['email'], ...connect_mail_text($u['name'], $names))) error_log('Mail over een verzoek: ' . ($GLOBALS['mail_error'] ?? ''));
    });
    return true;
}

// Verlopen uitnodigingen wissen (een dag later, want de telling per dag kijkt ernaar)
function clean_invites(): void {
    db()->prepare('DELETE FROM recepten_invites WHERE expires_at < ?')->execute([now_ms() - 86400 * 1000]);
}

/* ---------- Samen boodschappen doen ---------- */

const SAMEN_ITEMS = 500;     // boodschappen per lijst
const SAMEN_MEMBERS = 10;    // mensen per lijst
const SAMEN_LISTS = 20;      // gedeelde lijsten per persoon
const SAMEN_KEEP_DAYS = 60;  // zo lang onthouden we dat iets is verwijderd

// Proef: alleen de beheerder kan een lijst delen. Wie hij uitnodigt, doet volledig mee.
// Voor iedereen aanzetten: regel 'samen_open' met waarde 1 in recepten_kv.
function samen_allowed(array $u): bool {
    return $u['is_admin'] || db()->query("SELECT v FROM recepten_kv WHERE k = 'samen_open'")->fetchColumn() === '1';
}
function samen_id($v): string { return is_string($v) && preg_match('/^[a-f0-9]{24}$/', $v) ? $v : ''; }
function samen_text($v, int $max): string { return is_scalar($v) ? mb_substr(trim((string) preg_replace('/\s+/u', ' ', (string) $v)), 0, $max) : ''; }
function samen_num($v): ?float { return is_int($v) || is_float($v) ? (is_finite((float) $v) && abs($v) <= 1e9 ? round((float) $v, 3) : null) : null; }
function samen_pos($v): float { return (is_int($v) || is_float($v)) && is_finite((float) $v) && abs($v) <= 1e15 ? (float) $v : 0.0; }
// Naam, emoji en kleur van een lijst
function samen_look(array $b): array {
    return ['name' => samen_text($b['name'] ?? '', 60) ?: 'Boodschappen', 'emoji' => mb_substr(samen_text($b['emoji'] ?? '', 16), 0, 8), 'color' => substr((string) preg_replace('/[^a-z]/', '', samen_text($b['color'] ?? '', 12)), 0, 12)];
}
// Alleen de velden die bij een boodschap horen; plaatjes alleen als echte kleine foto of van Open Food Facts
function samen_fields($f): array {
    $out = [];
    if (!is_array($f)) return $out;
    foreach (['name' => 200, 'unit' => 20, 'size' => 60, 'aisle' => 60] as $k => $max) if (array_key_exists($k, $f)) $out[$k] = $f[$k] === null ? null : samen_text($f[$k], $max);
    if (isset($out['name']) && $out['name'] === '') unset($out['name']);
    if (array_key_exists('code', $f)) $out['code'] = is_scalar($f['code']) ? (substr((string) preg_replace('/[^0-9A-Za-z]/', '', (string) $f['code']), 0, 40) ?: null) : null;
    if (array_key_exists('sing', $f)) $out['sing'] = $f['sing'] === null ? null : (bool) $f['sing'];
    if (array_key_exists('from', $f)) $out['from'] = array_slice(array_values(array_unique(array_filter(array_map(fn($x) => samen_text($x, 160), is_array($f['from']) ? $f['from'] : [])))), 0, 12);
    if (array_key_exists('img', $f)) {
        $img = is_string($f['img']) && strlen($f['img']) <= 90000 ? $f['img'] : '';
        $out['img'] = (preg_match('~^https://images\.openfoodfacts\.org/[A-Za-z0-9/_.%-]{1,300}$~', $img) ? $img : real_image($img)) ?: null;
    }
    return $out;
}

// Lijst op slot, en kijken of deze gebruiker (nog) meedoet. Alleen binnen een transactie.
function samen_lock(PDO $pdo, string $id, int $userId): ?array {
    $st = $pdo->prepare('SELECT * FROM recepten_samen_lists WHERE id = ? FOR UPDATE');
    $st->execute([$id]);
    $l = $st->fetch();
    if (!$l) return null;
    $st = $pdo->prepare('SELECT 1 FROM recepten_samen_members WHERE list_id = ? AND user_id = ? AND removed = 0');
    $st->execute([$id, $userId]);
    return $st->fetchColumn() ? $l : null;
}

function samen_store(PDO $pdo, string $list, string $item, array $r, int $rev): void {
    $pdo->prepare('INSERT INTO recepten_samen_items (list_id, item_id, data, qty, checked, pos, deleted, rev, added_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE data = VALUES(data), qty = VALUES(qty), checked = VALUES(checked), pos = VALUES(pos), deleted = VALUES(deleted), rev = VALUES(rev), added_by = VALUES(added_by), updated_at = VALUES(updated_at)')
        ->execute([$list, $item, json_encode($r['data'] ?: new stdClass(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE), $r['qty'], (int) $r['checked'], $r['pos'], (int) $r['deleted'], $rev, $r['added_by'], now_ms()]);
}

/* Eén wijziging van een toestel verwerken. De app stuurt wat iemand deed, niet de hele lijst:
     add  – nieuwe boodschap (of een verwijderde terug, met Ongedaan maken)
     set  – f: velden, dq: zoveel erbij of eraf (q: wat er op dat toestel kwam te staan), c: afgevinkt of niet (bq: hoeveel er toen stond), p: plek, w: was daar al afgevinkt
     del  – weg (c: hij was daar afgevinkt)
     meta – naam, emoji en kleur van de lijst
   Verhogen jullie allebei, dan telt het op. Vinkt de een af terwijl de ander verhoogde, dan blijft de rest als losse regel staan.
   Verwijderd blijft verwijderd. Geeft false als de lijst vol is. */
function samen_apply(PDO $pdo, array &$l, int $userId, array $op, int $rev, int &$count): bool {
    $t = $op['t'] ?? '';
    if ($t === 'meta') {
        $look = samen_look($op);
        $pdo->prepare('UPDATE recepten_samen_lists SET name = ?, emoji = ?, color = ? WHERE id = ?')->execute([$look['name'], $look['emoji'], $look['color'], $l['id']]);
        $l = array_merge($l, $look);
        return true;
    }
    $id = $op['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-z0-9~-]{1,48}$/', $id)) return true;
    $st = $pdo->prepare('SELECT * FROM recepten_samen_items WHERE list_id = ? AND item_id = ?');
    $st->execute([$l['id'], $id]);
    $r = $st->fetch() ?: null;
    if ($r) { $r['data'] = json_decode($r['data'], true) ?: []; $r['qty'] = $r['qty'] === null ? null : (float) $r['qty']; $r['checked'] = (int) $r['checked']; $r['deleted'] = (int) $r['deleted']; $r['pos'] = (float) $r['pos']; }

    if ($t === 'add') {
        if ($r && !$r['deleted']) return true;
        if ($count >= SAMEN_ITEMS) return false;
        $i = is_array($op['i'] ?? null) ? $op['i'] : [];
        $data = array_filter(samen_fields($i), fn($v) => $v !== null && $v !== '' && $v !== [] && $v !== false);
        if (!isset($data['name'])) return true;
        samen_store($pdo, $l['id'], $id, ['data' => $data, 'qty' => samen_num($i['qty'] ?? null), 'checked' => !empty($i['checked']), 'pos' => samen_pos($op['p'] ?? 0), 'deleted' => 0, 'added_by' => $userId], $rev);
        $count++;
        return true;
    }
    if (!$r || $r['deleted']) return true;
    if ($t === 'del') {
        if (!empty($op['c']) && !$r['checked']) return true;   // de ander heeft hem intussen weer uitgevinkt: dan is hij nog nodig
        samen_store($pdo, $l['id'], $id, ['data' => [], 'qty' => null, 'checked' => 0, 'pos' => $r['pos'], 'deleted' => 1, 'added_by' => $r['added_by']], $rev);
        $count--;
        return true;
    }
    if ($t !== 'set') return true;

    // De rest van een regel die al is afgevinkt: een eigen regel, op dezelfde plek
    $rest = function (float $qty) use ($pdo, $l, $id, $rev, &$r, &$count, $userId): void {
        $rid = substr($id, 0, 30) . '~' . $rev;
        $st = $pdo->prepare('SELECT qty FROM recepten_samen_items WHERE list_id = ? AND item_id = ? AND deleted = 0');
        $st->execute([$l['id'], $rid]);
        $had = $st->fetchColumn();
        samen_store($pdo, $l['id'], $rid, ['data' => $r['data'], 'qty' => round($qty + (float) $had, 3), 'checked' => 0, 'pos' => $r['pos'], 'deleted' => 0, 'added_by' => $userId], $rev);
        if ($had === false) $count++;
    };
    $unit = (string) ($r['data']['unit'] ?? '');
    foreach (samen_fields($op['f'] ?? null) as $k => $v) {
        if ($v === null || $v === '' || $v === [] || $v === false) unset($r['data'][$k]); else $r['data'][$k] = $v;
    }
    if (!isset($r['data']['name'])) return true;
    $q = samen_num($op['q'] ?? null);
    $dq = samen_num($op['dq'] ?? null);
    if ($dq !== null) {
        if ((string) ($op['u'] ?? '') !== $unit) { /* de ander koos intussen een andere eenheid: 3 stuks bij 200 gram optellen kan niet */ }
        elseif ($r['checked'] && $dq > 0 && empty($op['w'])) $rest($dq);   // de ander vinkte hem intussen af (w: dat wist dit toestel al)
        else {
            $n = round(($r['qty'] ?? 1) + $dq, 3);
            $r['qty'] = $n > 0 ? $n : $q;
        }
    } elseif (array_key_exists('q', $op)) $r['qty'] = $q;
    if (array_key_exists('c', $op)) {
        $bq = samen_num($op['bq'] ?? null) ?? 1.0;
        if ($op['c'] && !$r['checked']) {
            $over = round(($r['qty'] ?? 1) - $bq, 3);
            if ($over > 0 && $bq > 0 && (string) ($op['u'] ?? '') === (string) ($r['data']['unit'] ?? '')) { $rest($over); $r['qty'] = $bq; }
        }
        $r['checked'] = $op['c'] ? 1 : 0;
    }
    if (array_key_exists('p', $op)) $r['pos'] = samen_pos($op['p']);
    samen_store($pdo, $l['id'], $id, $r, $rev);
    return true;
}

// Alle wijzigingen van één toestel op één lijst, in één keer: of alles wordt bewaard, of niets
function samen_ops(PDO $pdo, array &$l, int $userId, string $dev, array $ops): bool {
    $st = $pdo->prepare('SELECT seq FROM recepten_samen_seen WHERE list_id = ? AND dev = ?');
    $st->execute([$l['id'], $dev]);
    $seen = (int) $st->fetchColumn();
    $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_samen_items WHERE list_id = ? AND deleted = 0');
    $st->execute([$l['id']]);
    $count = (int) $st->fetchColumn();
    $rev = (int) $l['rev'] + 1; $last = $seen; $fits = true;
    foreach ($ops as $op) {
        if (!is_array($op) || !is_int($op['n'] ?? null) || $op['n'] <= $last) continue;
        if (!samen_apply($pdo, $l, $userId, $op, $rev, $count)) $fits = false;
        $last = $op['n'];
    }
    if ($last === $seen) return true;
    $pdo->prepare('REPLACE INTO recepten_samen_seen (list_id, dev, seq, at) VALUES (?, ?, ?, ?)')->execute([$l['id'], $dev, $last, now_ms()]);
    // Lang geleden verwijderd: opruimen. Een toestel dat zo lang niet is geweest, krijgt de hele lijst opnieuw.
    $st = $pdo->prepare('SELECT MAX(rev) FROM recepten_samen_items WHERE list_id = ? AND deleted = 1 AND updated_at < ?');
    $old = now_ms() - SAMEN_KEEP_DAYS * 86400 * 1000;
    $st->execute([$l['id'], $old]);
    if ($gone = (int) $st->fetchColumn()) {
        $pdo->prepare('DELETE FROM recepten_samen_items WHERE list_id = ? AND deleted = 1 AND updated_at < ?')->execute([$l['id'], $old]);
        $l['min_rev'] = max((int) $l['min_rev'], $gone);
    }
    $l['rev'] = $rev;
    $pdo->prepare('UPDATE recepten_samen_lists SET rev = ?, min_rev = ?, updated_at = ? WHERE id = ?')->execute([$rev, $l['min_rev'], now_ms(), $l['id']]);
    return $fits;
}

// Wat er sinds $since is veranderd op een lijst, zoals de app het krijgt
function samen_state(PDO $pdo, array $l, int $userId, string $dev, int $since): array {
    $rev = (int) $l['rev'];
    $full = $since === 0 || $since > $rev || $since < (int) $l['min_rev'];
    $st = $pdo->prepare('SELECT item_id, data, qty, checked, pos, deleted FROM recepten_samen_items WHERE list_id = ? AND rev > ?' . ($full ? ' AND deleted = 0' : ''));
    $st->execute([$l['id'], $full ? 0 : $since]);
    $items = array_map(fn($r) => $r['deleted'] ? ['id' => $r['item_id'], 'd' => 1]
        : ['id' => $r['item_id'], 'qty' => $r['qty'] === null ? null : (float) $r['qty'], 'checked' => (bool) $r['checked'], 'p' => (float) $r['pos']] + (json_decode($r['data'], true) ?: []), $st->fetchAll());
    $st = $pdo->prepare('SELECT m.user_id, m.joined_at, u.name FROM recepten_samen_members m JOIN recepten_users u ON u.id = m.user_id WHERE m.list_id = ? AND m.removed = 0 ORDER BY m.joined_at, m.user_id');
    $st->execute([$l['id']]);
    $members = []; $joined = 0;
    foreach ($st->fetchAll() as $m) { $members[] = ['id' => (int) $m['user_id'], 'name' => $m['name']]; if ((int) $m['user_id'] === $userId) $joined = (int) $m['joined_at']; }
    $ack = 0;
    if ($dev !== '') { $st = $pdo->prepare('SELECT seq FROM recepten_samen_seen WHERE list_id = ? AND dev = ?'); $st->execute([$l['id'], $dev]); $ack = (int) $st->fetchColumn(); }
    return ['id' => $l['id'], 'rev' => $rev, 'name' => $l['name'], 'emoji' => $l['emoji'], 'color' => $l['color'], 'owner' => (int) $l['owner_id'], 'joined' => $joined,
        'members' => $members, 'items' => $items, 'ack' => $ack] + ($full ? ['full' => true] : []) + ($since > $rev ? ['reset' => true] : []);
}

// Iemand stopt met een lijst. Was die de maker, dan wordt degene die het langst meedoet de nieuwe. Doet niemand meer mee, dan gaat de lijst weg.
function samen_leave(PDO $pdo, string $list, int $userId): void {
    $pdo->prepare('DELETE FROM recepten_samen_members WHERE list_id = ? AND user_id = ?')->execute([$list, $userId]);
    $st = $pdo->prepare('SELECT user_id FROM recepten_samen_members WHERE list_id = ? ORDER BY removed, joined_at, user_id LIMIT 1');
    $st->execute([$list]);
    $next = $st->fetchColumn();
    if ($next === false) {
        foreach (['recepten_samen_items', 'recepten_samen_seen', 'recepten_invites'] as $t) $pdo->prepare("DELETE FROM $t WHERE list_id = ?")->execute([$list]);
        $pdo->prepare('DELETE FROM recepten_samen_lists WHERE id = ?')->execute([$list]);
        return;
    }
    $pdo->prepare('UPDATE recepten_samen_lists SET owner_id = ? WHERE id = ? AND owner_id = ?')->execute([(int) $next, $list, $userId]);
    $pdo->prepare('UPDATE recepten_invites SET expires_at = ? WHERE list_id = ? AND user_id = ? AND expires_at > ?')->execute([now_ms() - 1, $list, $userId, now_ms() - 1]);
}
// Bij het verwijderen van een account: overal uitstappen, en nergens meer onthouden wat diegene toevoegde
function samen_forget_user(int $id): void {
    $pdo = db();
    $st = $pdo->prepare('SELECT list_id FROM recepten_samen_members WHERE user_id = ?');
    $st->execute([$id]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $list) {
        $own = !$pdo->inTransaction();
        if ($own) $pdo->beginTransaction();
        $pdo->prepare('SELECT id FROM recepten_samen_lists WHERE id = ? FOR UPDATE')->execute([$list]);   // niet tegelijk met iemand die net meedoet
        samen_leave($pdo, $list, $id);
        if ($own) $pdo->commit();
    }
    $pdo->prepare('UPDATE recepten_samen_items SET added_by = 0 WHERE added_by = ?')->execute([$id]);
}

/* ---------- Samen plannen: een omgeving waarin weken en diners van iedereen zijn ----------
   Een week of diner is één document met een volgnummer (rev). De app stuurt mee van welk nummer hij uitging; klopt dat niet meer,
   dan krijgt hij de nieuwste versie terug, voegt hij samen en probeert hij het opnieuw. Eén teller per omgeving: de app vraagt alles na nummer X.
   Recepten in een document zijn een momentopname die de app van de eigenaar zelf stuurt. De server leest nooit iemands eigen recepten voor een ander.
   Volgorde van de sloten, overal: gebruiker, omgeving, boodschappenlijst. */
const OMG_MEMBERS = 6;            // mensen per omgeving, ook wie nog niet heeft geantwoord
const OMG_DOCS = 400;             // weken en diners
const OMG_RECIPES = 500;
const OMG_BYTES = 60 * 1024 * 1024;       // alle recepten van een omgeving samen
const OMG_RECIPE_BYTES = 1536 * 1024;     // één recept met foto
const OMG_KEEP_DAYS = 30;         // zo lang kun je iets terughalen
const OMG_PHOTO_DAYS = 180;       // zo lang niet gepland: de foto gaat weg, tot het recept weer gepland wordt

function omg_kv(string $k): bool { $st = db()->prepare('SELECT v FROM recepten_kv WHERE k = ?'); $st->execute([$k]); return $st->fetchColumn() === '1'; }
// Beginnen mag in de proef alleen de beheerder; wie gevraagd is doet gewoon mee. Voor iedereen: regel 'omg_open' met waarde 1 in recepten_kv.
function omg_allowed(array $u): bool { return $u['is_admin'] || omg_kv('omg_open'); }
// Noodrem: regel 'omg_uit' met waarde 1. De toestellen bewaren dan alles en sturen het later.
function omg_guard(): void { if (omg_kv('omg_uit')) fail(503, L('Samen plannen staat even uit. Je wijzigingen blijven op dit toestel bewaard.')); }

function omg_of(PDO $pdo, int $userId): string {
    $st = $pdo->prepare('SELECT env_id FROM recepten_omg_members WHERE user_id = ? AND state = 1 ORDER BY since DESC LIMIT 1');
    $st->execute([$userId]);
    return (string) $st->fetchColumn();
}
// Begin een wijziging: de omgeving op slot. Stopt met een fout als je niet (meer) meedoet.
function omg_begin(PDO $pdo, array $u): array {
    omg_guard();
    $id = omg_of($pdo, (int) $u['id']);
    $pdo->beginTransaction();
    if ($id !== '') {
        $st = $pdo->prepare('SELECT * FROM recepten_omg WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        $e = $st->fetch();
        $st = $pdo->prepare('SELECT 1 FROM recepten_omg_members WHERE env_id = ? AND user_id = ? AND state = 1');   // pas kijken als het slot er is
        $st->execute([$id, $u['id']]);
        if ($e && $st->fetchColumn()) return $e;
    }
    $pdo->rollBack();
    fail(403, L('Je doet niet mee met samen plannen.'));
}
function omg_lock_user(PDO $pdo, int $id): void { $pdo->prepare('SELECT id FROM recepten_users WHERE id = ? FOR UPDATE')->execute([$id]); }
function omg_abort(PDO $pdo, int $status, string $message): void { $pdo->rollBack(); fail($status, L($message)); }
// Het volgnummer is de tijd in milliseconden, en altijd hoger dan het vorige. Zo komt een nummer ook na het terugzetten van een back-up nooit twee keer voor.
function omg_bump(PDO $pdo, array &$e): int {
    $e['rev'] = max((int) $e['rev'] + 1, now_ms());
    $pdo->prepare('UPDATE recepten_omg SET rev = ?, updated_at = ? WHERE id = ?')->execute([$e['rev'], now_ms(), $e['id']]);
    return $e['rev'];
}
function omg_members(PDO $pdo, string $env): array {
    $st = $pdo->prepare('SELECT m.user_id, m.state, m.sous, e.owner_id, u.name FROM recepten_omg_members m JOIN recepten_omg e ON e.id = m.env_id JOIN recepten_users u ON u.id = m.user_id WHERE m.env_id = ? AND m.state < 2 ORDER BY m.state DESC, m.since, m.user_id');
    $st->execute([$env]);
    return array_map(fn($m) => ['id' => (int) $m['user_id'], 'name' => $m['name']] + ((int) $m['state'] ? ((int) $m['user_id'] === (int) $m['owner_id'] ? ['role' => 'chef'] : ($m['sous'] ? ['role' => 'sous'] : [])) : ['asked' => true]), $st->fetchAll());
}
// Wat iemand is: 'chef', 'sous', 'apprenti', 'asked' (nog geen antwoord) of '' (doet niet mee). Pas vragen als de omgeving op slot staat.
function omg_role(PDO $pdo, array $e, int $id): string {
    $st = $pdo->prepare('SELECT state, sous FROM recepten_omg_members WHERE env_id = ? AND user_id = ? AND state < 2');
    $st->execute([$e['id'], $id]);
    $m = $st->fetch();
    if (!$m) return '';
    if (!(int) $m['state']) return 'asked';
    return (int) $e['owner_id'] === $id ? 'chef' : ($m['sous'] ? 'sous' : 'apprenti');
}
function omg_date($v): string { return is_string($v) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $v : ''; }
function omg_json($v): string { return (string) json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE); }
// Velden die deze server nog niet kent, maar een nieuwere app wel: korte teksten en getallen blijven bewaard
function omg_extra($a, array $known): array {
    $out = [];
    foreach (is_array($a) ? $a : [] as $k => $v) {
        if (count($out) >= 12) break;
        if (!is_string($k) || in_array($k, $known, true) || !preg_match('/^[a-zA-Z][a-zA-Z0-9]{0,19}$/', $k)) continue;
        if (is_bool($v) || is_int($v)) $out[$k] = $v;
        elseif (is_float($v) && is_finite($v)) $out[$k] = $v;
        elseif (is_string($v)) $out[$k] = mb_substr($v, 0, 200);
    }
    return $out;
}
/* Alleen bekende velden van een week of diner. Geeft [document, laatste dag, de recepten die erin staan], of null als het niet klopt. */
function omg_clean(string $soort, $d): ?array {
    if (!is_array($d)) return null;
    $uses = [];
    $persons = fn($v) => is_numeric($v) ? max(1, min(99, (int) $v)) : 4;
    $line = fn($v, int $max) => samen_text($v, $max);
    $dishes = function ($list, int $max, bool $diner) use (&$uses, $line): array {
        $out = [];
        foreach (is_array($list) ? $list : [] as $x) {
            if (!is_array($x) || ($r = samen_id($x['r'] ?? '')) === '') continue;
            $y = ['r' => $r];
            if ($diner) $y['course'] = $line($x['course'] ?? '', 60);
            if (is_int($x['shop'] ?? null) && $x['shop'] > 0) $y['shop'] = $x['shop'];
            $key = $r . '|' . ($y['course'] ?? '');
            if (isset($out[$key]) || count($out) >= $max) continue;
            $uses[$r] = 1;
            $out[$key] = $y + omg_extra($x, ['r', 'course', 'shop', 'id', 'dish', 'item']);
        }
        return array_values($out);
    };
    if ($soort === 'week') {
        $start = omg_date($d['start'] ?? '');
        if ($start === '') return null;
        $days = []; $ids = [];
        for ($i = 0; $i < 7; $i++) {
            $x = is_array($d['days'][$i] ?? null) ? $d['days'][$i] : [];
            $id = is_string($x['id'] ?? null) && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $x['id']) && !isset($ids[$x['id']]) ? $x['id'] : "d$i-" . bin2hex(random_bytes(4));
            $ids[$id] = 1;
            $days[] = ['id' => $id, 'persons' => $persons($x['persons'] ?? null), 'dishes' => $dishes($x['dishes'] ?? null, 30, false)] + omg_extra($x, ['id', 'persons', 'dishes']);
        }
        $doc = ['start' => $start, 'persons' => $persons($d['persons'] ?? null), 'days' => $days, 'later' => $dishes($d['later'] ?? null, 60, false)] + omg_extra($d, ['id', 'type', 'start', 'persons', 'days', 'later', 'updatedAt', 'rev']);
        return [$doc, (new DateTime($start))->modify('+6 days')->format('Y-m-d'), array_map('strval', array_keys($uses))];
    }
    if ($soort === 'diner') {
        $courses = array_values(array_unique(array_filter(array_map(fn($c) => $line($c, 60), array_slice(array_values(is_array($d['courses'] ?? null) ? $d['courses'] : []), 0, 15)), fn($c) => $c !== '')));
        $p = is_array($d['plan'] ?? null) ? $d['plan'] : [];
        $time = fn($v) => is_string($v) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v) ? $v : null;
        $plan = array_filter(['time' => $time($p['time'] ?? null), 'guests' => $time($p['guests'] ?? null),
            'notes' => is_string($p['notes'] ?? null) ? mb_substr($p['notes'], 0, 2000) : null] + array_map(fn($k) => is_numeric($p[$k] ?? null) ? max(1, min(20, (int) $p[$k])) : null, ['cooks' => 'cooks', 'ovens' => 'ovens', 'burners' => 'burners']), fn($v) => $v !== null);
        $date = omg_date($d['date'] ?? '');
        $doc = ['title' => $line($d['title'] ?? '', 120), 'kind' => $line($d['kind'] ?? '', 20), 'date' => $date, 'persons' => $persons($d['persons'] ?? null), 'auto' => !empty($d['auto']),
            'courses' => $courses, 'dishes' => $dishes($d['dishes'] ?? null, 60, true), 'plan' => $plan ?: new stdClass()] + omg_extra($d, ['id', 'type', 'title', 'kind', 'date', 'persons', 'auto', 'courses', 'dishes', 'plan', 'updatedAt', 'rev']);
        return [$doc, $date, array_map('strval', array_keys($uses))];
    }
    return null;
}
// Eén document zoals de app het krijgt. Verwijderd: nog 30 dagen met inhoud, zodat het terug te halen is; daarna (of als iemand het voor zichzelf hield) leeg.
function omg_doc_out(array $d): array {
    $o = ['id' => $d['doc_id'], 'soort' => $d['soort'], 'rev' => (int) $d['rev'], 'at' => (int) $d['updated_at'], 'made' => (int) $d['created_by'], 'by' => (int) $d['changed_by']];
    if ($d['deleted']) $o['del'] = true;
    if ($d['data'] !== '') $o['data'] = json_decode($d['data']);
    return $o;
}
function omg_doc(PDO $pdo, string $env, string $doc): ?array {
    $st = $pdo->prepare('SELECT * FROM recepten_omg_docs WHERE env_id = ? AND doc_id = ?');
    $st->execute([$env, $doc]);
    return $st->fetch() ?: null;
}
// Opruimen, bij elk nieuw document en vanuit de cronjob: lang geleden verwijderd wordt leeg, ongebruikte recepten gaan weg, foto's van lang niet geplande recepten ook
function omg_clean_up(PDO $pdo, array $e, int $rev): void {
    $old = now_ms() - OMG_KEEP_DAYS * 86400 * 1000;
    $st = $pdo->prepare("SELECT doc_id FROM recepten_omg_docs WHERE env_id = ? AND deleted = 1 AND data <> '' AND updated_at < ?");
    $st->execute([$e['id'], $old]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $doc) {
        $pdo->prepare('DELETE FROM recepten_omg_uses WHERE env_id = ? AND doc_id = ?')->execute([$e['id'], $doc]);
        $pdo->prepare("UPDATE recepten_omg_docs SET data = '' WHERE env_id = ? AND doc_id = ?")->execute([$e['id'], $doc]);
    }
    $pdo->prepare('DELETE FROM recepten_omg_recipes WHERE env_id = ? AND updated_at < ? AND r NOT IN (SELECT r FROM recepten_omg_uses WHERE env_id = ?)')->execute([$e['id'], $old, $e['id']]);
    $pdo->prepare('DELETE FROM recepten_omg_members WHERE state = 2 AND since < ?')->execute([now_ms() - 90 * 86400 * 1000]);
    $st = $pdo->prepare("SELECT r, data FROM recepten_omg_recipes WHERE env_id = ? AND used <> '' AND used < ? AND v > 0 AND owner_id > 0 LIMIT 20");
    $st->execute([$e['id'], date('Y-m-d', time() - OMG_PHOTO_DAYS * 86400)]);
    foreach ($st->fetchAll() as $r) {
        $d = json_decode($r['data'], true) ?: [];
        unset($d['photo']);
        // met een nieuw volgnummer: zo weet het toestel van de eigenaar dat de foto weg is, en stuurt het hem weer als het recept opnieuw gepland wordt
        $pdo->prepare('UPDATE recepten_omg_recipes SET data = ?, v = 0, rev = ? WHERE env_id = ? AND r = ?')->execute([omg_json($d ?: new stdClass()), $rev, $e['id'], $r['r']]);
    }
}
// Eén keer per run van de cronjob: ook opruimen als niemand meer iets nieuws maakt
function omg_clean_old(): void {
    if (omg_kv('omg_uit')) return;
    $pdo = db();
    $st = $pdo->prepare("SELECT DISTINCT env_id FROM recepten_omg_docs WHERE deleted = 1 AND data <> '' AND updated_at < ? LIMIT 20");
    $st->execute([now_ms() - OMG_KEEP_DAYS * 86400 * 1000]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $id) {
        $pdo->beginTransaction();
        $s2 = $pdo->prepare('SELECT * FROM recepten_omg WHERE id = ? FOR UPDATE');
        $s2->execute([$id]);
        if ($e = $s2->fetch()) omg_clean_up($pdo, $e, omg_bump($pdo, $e));
        $pdo->commit();
    }
}
/* De boodschappenlijst die bij de omgeving hoort: iedereen die meedoet staat erop. Hadden jullie al een lijst met precies deze mensen, dan wordt het die. */
function omg_list(PDO $pdo, array &$e): void {
    $st = $pdo->prepare('SELECT user_id FROM recepten_omg_members WHERE env_id = ? AND state = 1 ORDER BY user_id');
    $st->execute([$e['id']]);
    $who = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    if (count($who) < 2) return;
    $list = '';
    if ($e['list_id']) {
        $st = $pdo->prepare('SELECT id FROM recepten_samen_lists WHERE id = ? FOR UPDATE');
        $st->execute([$e['list_id']]);
        $list = (string) $st->fetchColumn();
    }
    if ($list === '') {
        $st = $pdo->prepare('SELECT l.id FROM recepten_samen_lists l JOIN recepten_samen_members m ON m.list_id = l.id AND m.removed = 0
            WHERE l.owner_id IN (' . implode(',', array_fill(0, count($who), '?')) . ') AND l.id NOT IN (SELECT list_id FROM recepten_omg WHERE list_id IS NOT NULL)
            GROUP BY l.id, l.owner_id, l.updated_at HAVING GROUP_CONCAT(m.user_id ORDER BY m.user_id) = ? ORDER BY l.owner_id = ? DESC, l.updated_at DESC LIMIT 1');
        $st->execute([...$who, implode(',', $who), $e['owner_id']]);
        $list = (string) $st->fetchColumn();
        if ($list !== '') {   // op slot; is er net iemand uitgestapt, dan zet de regel hieronder diegene er weer op
            $st = $pdo->prepare('SELECT id FROM recepten_samen_lists WHERE id = ? FOR UPDATE');
            $st->execute([$list]);
            $list = (string) $st->fetchColumn();
        }
    }
    if ($list === '') {
        $list = bin2hex(random_bytes(12));
        $pdo->prepare('INSERT INTO recepten_samen_lists (id, owner_id, name, emoji, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$list, $e['owner_id'], $e['name'] ?: 'Boodschappen', '', '', now_ms(), now_ms()]);
    }
    $ins = $pdo->prepare('INSERT INTO recepten_samen_members (list_id, user_id, joined_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE joined_at = IF(removed = 1, VALUES(joined_at), joined_at), removed = 0');
    foreach ($who as $id) $ins->execute([$list, $id, now_ms()]);
    omg_end_invites($pdo, $list);
    // Kwam er op het laatste moment nog iemand bij met een oude uitnodiging? Die hoort er niet bij.
    $pdo->prepare('UPDATE recepten_samen_members SET removed = 1 WHERE list_id = ? AND user_id NOT IN (' . implode(',', array_fill(0, count($who), '?')) . ')')->execute([$list, ...$who]);
    if ($e['list_id'] !== $list) $pdo->prepare('UPDATE recepten_omg SET list_id = ? WHERE id = ?')->execute([$list, $e['id']]);
    $e['list_id'] = $list;
}
// Hoort deze boodschappenlijst bij een omgeving? Dan komt er niemand bij met een uitnodiging voor de lijst, wie die ook maakte.
function omg_has_list(string $list): bool {
    $st = db()->prepare('SELECT 1 FROM recepten_omg WHERE list_id = ?');
    $st->execute([$list]);
    return (bool) $st->fetchColumn();
}
// Uitnodigingen voor de lijst die nog openstaan, vervallen
function omg_end_invites(PDO $pdo, string $list): void {
    $pdo->prepare('UPDATE recepten_invites SET expires_at = ? WHERE list_id = ? AND expires_at > ?')->execute([now_ms() - 1, $list, now_ms() - 1]);
}
// Hoort deze boodschappenlijst bij een omgeving waar je aan meedoet? Dan stop je daar, niet bij de lijst.
function omg_owns_list(string $list, int $userId): bool {
    $st = db()->prepare('SELECT 1 FROM recepten_omg e JOIN recepten_omg_members m ON m.env_id = e.id AND m.state = 1 WHERE e.list_id = ? AND m.user_id = ?');
    $st->execute([$list, $userId]);
    return (bool) $st->fetchColumn();
}
/* Iemand doet niet meer mee (de omgeving staat op slot). De regel blijft met state 2 staan: zo weet elk toestel van diegene dat er een eigen kopie moet komen.
   Van de boodschappenlijst maakt het toestel zelf een eigen lijstje, net als bij weghalen (removed = 1). $gone: het account wordt verwijderd. */
function omg_leave(PDO $pdo, array $e, int $userId, int $by, bool $gone = false): void {
    if ($gone) $pdo->prepare('DELETE FROM recepten_omg_members WHERE env_id = ? AND user_id = ?')->execute([$e['id'], $userId]);
    else {
        $pdo->prepare('UPDATE recepten_omg_members SET state = 2, sous = 0, by_id = ?, since = ? WHERE env_id = ? AND user_id = ?')->execute([$by, now_ms(), $e['id'], $userId]);
        if ($e['list_id']) $pdo->prepare('UPDATE recepten_samen_members SET removed = 1 WHERE list_id = ? AND user_id = ?')->execute([$e['list_id'], $userId]);
    }
    $st = $pdo->prepare('SELECT user_id FROM recepten_omg_members WHERE env_id = ? AND state = 1 ORDER BY sous DESC, since, user_id LIMIT 1');   // een Sous-chef gaat voor, anders wie het langst meedoet
    $st->execute([$e['id']]);
    $next = $st->fetchColumn();
    if ($next === false) {   // niemand meer: alles weg
        foreach (['recepten_omg_docs', 'recepten_omg_recipes', 'recepten_omg_uses'] as $t) $pdo->prepare("DELETE FROM $t WHERE env_id = ?")->execute([$e['id']]);
        $pdo->prepare('DELETE FROM recepten_omg_members WHERE env_id = ? AND state = 0')->execute([$e['id']]);
        $pdo->prepare('DELETE FROM recepten_omg WHERE id = ?')->execute([$e['id']]);
        return;
    }
    if ($e['list_id']) {   // de lijst kan van iemand anders zijn dan de omgeving: wie weg is, mag er niets meer over te zeggen hebben
        $pdo->prepare('UPDATE recepten_samen_lists SET owner_id = ? WHERE id = ? AND owner_id = ?')->execute([(int) $next, $e['list_id'], $userId]);
        omg_end_invites($pdo, $e['list_id']);
    }
    if ((int) $e['owner_id'] === $userId) {
        $pdo->prepare('UPDATE recepten_omg SET owner_id = ? WHERE id = ?')->execute([(int) $next, $e['id']]);
        $pdo->prepare('UPDATE recepten_omg_members SET sous = 0 WHERE env_id = ? AND user_id = ?')->execute([$e['id'], (int) $next]);
    }
    omg_bump($pdo, $e);
}
// Account verwijderd: overal eruit. Van de recepten van diegene blijft in weken en diners alleen de naam staan.
function omg_forget_user(int $id): void {
    $pdo = db();
    $st = $pdo->prepare('SELECT env_id FROM recepten_omg_members WHERE user_id = ? UNION SELECT env_id FROM recepten_omg_recipes WHERE owner_id = ? UNION SELECT env_id FROM recepten_omg_docs WHERE created_by = ? OR changed_by = ?');
    $st->execute([$id, $id, $id, $id]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $env) {
        $own = !$pdo->inTransaction();
        if ($own) $pdo->beginTransaction();
        $s2 = $pdo->prepare('SELECT * FROM recepten_omg WHERE id = ? FOR UPDATE');
        $s2->execute([$env]);
        if ($e = $s2->fetch()) {
            $rev = omg_bump($pdo, $e);
            $s3 = $pdo->prepare('SELECT r, title FROM recepten_omg_recipes WHERE env_id = ? AND owner_id = ?');
            $s3->execute([$env, $id]);
            foreach ($s3->fetchAll() as $r) $pdo->prepare("UPDATE recepten_omg_recipes SET owner_id = 0, src = '', soort = 'los', data = ?, v = v + 1, rev = ? WHERE env_id = ? AND r = ?")->execute([omg_json(['title' => $r['title']]), $rev, $env, $r['r']]);
            foreach (['created_by', 'changed_by'] as $c) $pdo->prepare("UPDATE recepten_omg_docs SET $c = 0 WHERE env_id = ? AND $c = ?")->execute([$env, $id]);
            $s3 = $pdo->prepare('SELECT 1 FROM recepten_omg_members WHERE env_id = ? AND user_id = ? AND state = 1');
            $s3->execute([$env, $id]);
            if ($s3->fetchColumn()) omg_leave($pdo, $e, $id, $id, true);
        }
        $pdo->prepare('DELETE FROM recepten_omg_members WHERE env_id = ? AND user_id = ?')->execute([$env, $id]);
        if ($own) $pdo->commit();
    }
}

// Uitnodigingscode zoals iemand hem intypt of plakt (ook een hele link) → alleen de tekens die meetellen
function clean_invite_code($v): string {
    $c = is_string($v) ? trim($v) : '';
    if (preg_match('~#/samen/([A-Za-z0-9-]+)~', $c, $m)) $c = $m[1];
    return strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', $c));
}
// Geldige uitnodiging met de naam van wie uitnodigt. Fout, verlopen, opgebruikt: altijd dezelfde melding.
function find_invite(string $code, bool $lock = false): array {
    limit_check('invite', 10, 15);
    $st = db()->prepare('SELECT i.*, u.name FROM recepten_invites i JOIN recepten_users u ON u.id = i.user_id
        WHERE i.code_hash = ? AND i.expires_at > ?' . ($lock ? ' FOR UPDATE' : ''));
    $st->execute([hash('sha256', $code), now_ms()]);
    $i = $st->fetch();
    return $i ?: [];
}
function invite_invalid(): void {
    if (db()->inTransaction()) db()->rollBack();
    limit_hit('invite');
    fail(410, L('Deze uitnodiging klopt niet of is verlopen. Vraag een nieuwe.'));
}

// Alleen echte foto's: een data-URL van jpg, png of webp waarvan de inhoud ook echt zo'n afbeelding is.
// Al het andere (svg, html, gewone links, kapotte of vermomde bestanden) wordt leeggemaakt.
function real_image($v): string {
    if (!is_string($v) || $v === '') return '';
    if (!preg_match('#^data:image/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$#', $v, $m)) return '';
    $bin = base64_decode($m[2], true);
    if ($bin === false || strlen($bin) < 100) return '';
    $info = @getimagesizefromstring($bin);
    $ok = [IMAGETYPE_JPEG => 'jpeg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($ok[$info[2]]) || $info[0] < 1 || $info[1] < 1 || $info[0] > 8000 || $info[1] > 8000) return '';
    return 'data:image/' . $ok[$info[2]] . ';base64,' . $m[2];
}
// Alle fotovelden van een recept controleren (foto en voorbeeldfoto's)
function clean_recipe_images($r) {
    if (!is_array($r)) return $r;
    foreach (['photo', 'thumb', 'thumbS'] as $k) if (array_key_exists($k, $r)) $r[$k] = real_image($r[$k]);
    return $r;
}

// Lichte versie van een recept: zonder grote foto, voorbeeldfoto's en koppelingen. Notities gaan wel mee (keuze van Coen).
// Wordt bij het opslaan apart bewaard (kolommen shared, meta, thumb, thumb_s).
const LIGHT_V = 1;
function light_cols($r): array {
    if (!is_array($r)) return [0, null, null, null];
    $img = fn($v) => real_image($v) ?: null;
    $m = $r;
    unset($m['photo'], $m['thumb'], $m['thumbS'], $m['thumbV'], $m['links'], $m['favorite'], $m['_inboxId']);
    return [empty($r['shared']) ? 0 : 1, json_encode($m, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $img($r['thumb'] ?? null), $img($r['thumbS'] ?? null)];
}

// Eenmalig (en daarna alleen voor oudere rijen): de lichte kolommen vullen uit de volledige recepten
function backfill_light(): void {
    static $done = false;
    if ($done) return;
    $done = true;
    $pdo = db();
    $sel = $pdo->prepare('SELECT user_id, id, data, deleted FROM recepten WHERE light_v < ? LIMIT 100');
    $upd = $pdo->prepare('UPDATE recepten SET shared = ?, meta = ?, thumb = ?, thumb_s = ?, light_v = ? WHERE user_id = ? AND id = ?');
    for ($i = 0; $i < 30; $i++) {
        $sel->execute([LIGHT_V]);
        $rows = $sel->fetchAll();
        if (!$rows) return;
        foreach ($rows as $row) {
            $c = $row['deleted'] ? [0, null, null, null] : light_cols(json_decode((string) $row['data'], true));
            $upd->execute([...$c, LIGHT_V, $row['user_id'], $row['id']]);
        }
    }
}

// Adres van een voorbeeldfoto: ondertekend en een week geldig, zodat de browser hem kan bewaren
function thumb_url(int $owner, string $id, string $size, int $v): string {
    $week = 7 * 86400;
    $exp = (intdiv(time(), $week) + 2) * $week;
    $sig = substr(hash_hmac('sha256', "$owner|$id|$size|$v|$exp", APP_PASSWORD . '|thumb'), 0, 32);
    $https = (($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $base = ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? '') . strtok((string) ($_SERVER['REQUEST_URI'] ?? '/api.php'), '?');
    return $base . '?' . http_build_query(['action' => 'thumb', 'o' => $owner, 'i' => $id, 's' => $size, 'v' => $v, 'e' => $exp, 'k' => $sig]);
}

// De gedeelde recepten van iemand, licht (met adressen van de voorbeeldfoto's)
function shared_recipes(int $ownerId): array {
    backfill_light();
    $st = db()->prepare("SELECT id, meta, updated_at, thumb IS NOT NULL AS has_m, thumb_s IS NOT NULL AS has_s
        FROM recepten WHERE user_id = ? AND shared = 1 AND deleted = 0 AND id NOT LIKE '\\_\\_%'");
    $st->execute([$ownerId]);
    $out = [];
    foreach ($st->fetchAll() as $row) {
        $r = json_decode((string) $row['meta'], true);
        if (!is_array($r)) continue;
        $v = (int) $row['updated_at'];
        unset($r['fromUser']);   // van wie je het kreeg, gaat een ander niet aan
        $r['id'] = $row['id'];
        $r['updatedAt'] = $v;
        if ($row['has_m']) $r['thumb'] = thumb_url($ownerId, $row['id'], 'm', $v);
        if ($row['has_s'] || $row['has_m']) $r['thumbS'] = thumb_url($ownerId, $row['id'], $row['has_s'] ? 's' : 'm', $v);
        $out[] = $r;
    }
    usort($out, fn($a, $b) => strcasecmp((string) ($a['title'] ?? ''), (string) ($b['title'] ?? '')));
    return $out;
}

function login_failed(string $key): void {
    db()->prepare('INSERT INTO recepten_fails (name_key, ip, at) VALUES (?, ?, ?)')->execute([$key, client_ip(), now_ms()]);
    sleep(1);
    fail(403, str_contains($key, '@') ? 'E-mailadres of wachtwoord klopt niet.' : 'Naam of wachtwoord klopt niet.');
}

/* ---------- Webpagina's ophalen (voor recepten importeren) ---------- */

const FETCH_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

// Alleen openbare adressen: nooit iets binnen het netwerk van de server zelf.
function check_public_url(string $url): array {
    $p = parse_url($url);
    if (!$p || !in_array(strtolower($p['scheme'] ?? ''), ['http', 'https'], true) || empty($p['host'])) fail(400, 'Ongeldig adres.');
    if (isset($p['user']) || isset($p['pass'])) fail(400, 'Ongeldig adres.');
    if (isset($p['port']) && !in_array((int) $p['port'], [80, 443, 8080, 8443], true)) fail(400, 'Dit adres is niet toegestaan.');
    $host = $p['host'];
    if (defined('FETCH_SKIP_IP_CHECK') && FETCH_SKIP_IP_CHECK) return $p;   // alleen voor lokaal testen
    $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
    if (!$ips) fail(400, 'Deze website bestaat niet of is niet bereikbaar.');
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) fail(400, 'Dit adres is niet toegestaan.');
    }
    $p['ip'] = $ips[0];   // curl verbindt met precies dit (gecontroleerde) adres, niet opnieuw opzoeken
    return $p;
}

// Haalt een adres op (volgt zelf maximaal 5 doorverwijzingen, elke keer opnieuw gecontroleerd).
// $stop: bij een doorverwijzing alvast stoppen als het nieuwe adres genoeg zegt (dan wordt die pagina niet opgehaald)
function http_get(string $url, int $maxBytes, string $accept, ?callable $stop = null): array {
    for ($hop = 0; $hop < 6; $hop++) {
        $p = check_public_url($url);
        $headers = []; $body = '';
        $ch = curl_init($url);
        if (!empty($p['ip']) && !filter_var($p['host'], FILTER_VALIDATE_IP)) {
            $port = (int) ($p['port'] ?? (strtolower($p['scheme']) === 'https' ? 443 : 80));
            curl_setopt($ch, CURLOPT_RESOLVE, [$p['host'] . ':' . $port . ':' . $p['ip']]);
        }
        curl_setopt_array($ch, [
            CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_ENCODING => '',
            CURLOPT_HTTPHEADER => ['User-Agent: ' . FETCH_UA, 'Accept: ' . $accept, 'Accept-Language: nl-NL,nl;q=0.9,en;q=0.6'],
            CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$headers) {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) $headers[strtolower(trim($parts[0]))] = trim($parts[1]);
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$body, $maxBytes) {
                $body .= $chunk;
                return strlen($body) > $maxBytes ? 0 : strlen($chunk);   // te groot: afbreken
            },
        ]);
        $ok = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        if ($ok === false && strlen($body) <= $maxBytes) fail(502, 'De website reageert niet (' . $err . ').');
        if ($status >= 300 && $status < 400 && !empty($headers['location'])) {
            $url = resolve_url($url, $headers['location']);
            if ($stop && $stop($url)) return ['status' => $status, 'body' => '', 'type' => '', 'url' => $url];
            continue;
        }
        return ['status' => $status, 'body' => substr($body, 0, $maxBytes), 'type' => $headers['content-type'] ?? '', 'url' => $url];
    }
    fail(502, 'Te veel doorverwijzingen.');
}

function resolve_url(string $base, string $rel): string {
    if (preg_match('#^https?://#i', $rel)) return $rel;
    $b = parse_url($base);
    $origin = $b['scheme'] . '://' . $b['host'] . (isset($b['port']) ? ':' . $b['port'] : '');
    if (str_starts_with($rel, '//')) return $b['scheme'] . ':' . $rel;
    if (str_starts_with($rel, '/')) return $origin . $rel;
    $dir = preg_replace('#/[^/]*$#', '/', $b['path'] ?? '/');
    return $origin . $dir . $rel;
}

/* ---------- Recept uit een video van Instagram of TikTok ----------
   De maker zet het recept vaak in de tekst onder de video. Die openbare tekst halen we op: één video per keer, alleen als iemand
   zelf een link plakt, zonder inloggen. Weigert de site, dan stoppen we en vraagt de app om de tekst of een screenshot.
   Uitzetten kan zonder nieuwe versie: regel 'video_uit' met waarde 1 in recepten_kv. */

const VIDEO_PER_DAY = 40;
const PAGES_PER_DAY = 100;    // websites ophalen
const IMAGES_PER_DAY = 200;   // foto's: ruim genoeg voor elke website en video hierboven

function video_site(string $url): string {
    $host = strtolower((string) parse_url($url, PHP_URL_HOST));
    return preg_match('/^((www|m)\.)?instagram\.com$/', $host) ? 'Instagram' : (preg_match('/^((www|m|vm|vt)\.)?tiktok\.com$/', $host) ? 'TikTok' : '');
}
// Vast adres van een video: ['Instagram', 'https://www.instagram.com/reel/CODE/', 'CODE'], of null als het geen video is
function video_ref(string $url): ?array {
    $path = (string) parse_url($url, PHP_URL_PATH);
    $site = video_site($url);
    if ($site === 'Instagram' && preg_match('~^/(?:[A-Za-z0-9_.]{1,40}/)?(reels?|p|tv)/([A-Za-z0-9_-]{5,24})(?:/|$)~', $path, $m)) {
        return [$site, 'https://www.instagram.com/' . ($m[1] === 'p' ? 'p' : ($m[1] === 'tv' ? 'tv' : 'reel')) . '/' . $m[2] . '/', $m[2]];
    }
    if ($site === 'TikTok' && preg_match('~/(?:(@[A-Za-z0-9_.]{1,40})/)?(video|photo|v|embed(?:/v2)?)/(\d{15,22})~', $path, $m)) {
        return [$site, 'https://www.tiktok.com/' . ($m[1] !== '' ? $m[1] : '@') . '/' . ($m[2] === 'photo' ? 'photo' : 'video') . '/' . $m[3], $m[3]];
    }
    return null;
}
// Een korte link die niet doorstuurt naar een video: weigert de site ons (foutcode, inlogpagina, of we blijven op de korte link staan),
// of is het echt geen video (de link bestaat niet meer, gaat naar een profiel of naar een andere site)?
function video_refused(int $status, string $url): bool {
    if (video_site($url) === '' || in_array($status, [404, 410], true)) return false;
    return $status >= 400 || preg_match('~^https?://v[mt]\.|^https?://[^/]+/(share|t|login|accounts/login|challenge)(/|\?|$)~i', $url) === 1;
}
// Alleen platte tekst, met regeleinden
function video_text($v, int $max): string {
    if (!is_string($v)) return '';
    return mb_substr(trim((string) preg_replace('/[^\S\n]+/u', ' ', str_replace(["\r\n", "\r"], "\n", mb_scrub($v, 'UTF-8')))), 0, $max);
}
function video_out(string $text, string $author, $image): array {
    $image = is_string($image) && preg_match('~^https://[a-z0-9.-]+\.(cdninstagram\.com|fbcdn\.net|tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com)/~i', $image) ? $image : '';
    return ['text' => video_text($text, 8000), 'author' => mb_substr((string) preg_replace('/[^A-Za-z0-9_.]/', '', $author), 0, 40), 'image' => $image];
}
// Instagram: het antwoord waarmee andere websites een bericht tonen (title is de tekst onder de video)
function instagram_read(string $json): ?array {
    $d = json_decode($json, true);
    if (!is_array($d) || !is_string($d['title'] ?? null)) return null;
    return video_out($d['title'], (string) ($d['author_name'] ?? ''), $d['thumbnail_url'] ?? '');
}
// TikTok: de gegevens in de pagina waarmee websites een video tonen, of anders in de gewone pagina
function tiktok_read(string $html): ?array {
    if (!preg_match('~<script[^>]+id="(?:__FRONTITY_CONNECT_STATE__|__UNIVERSAL_DATA_FOR_REHYDRATION__)"[^>]*>(.*?)</script>~s', $html, $m)) return null;
    $find = function ($v, int $depth = 0) use (&$find) {
        if (!is_array($v) || $depth > 8) return null;
        if (is_string($v['videoData']['itemInfos']['text'] ?? null)) { $i = $v['videoData']; return [$i['itemInfos']['text'], (string) ($i['authorInfos']['uniqueId'] ?? ''), $i['itemInfos']['covers'][0] ?? '']; }
        if (is_string($v['itemStruct']['desc'] ?? null)) { $i = $v['itemStruct']; return [$i['desc'], (string) ($i['author']['uniqueId'] ?? ''), $i['video']['cover'] ?? '']; }
        foreach ($v as $x) if ($r = $find($x, $depth + 1)) return $r;
        return null;
    };
    $r = $find(json_decode($m[1], true));
    return $r ? video_out(...$r) : null;
}

// Leesbare tekst van een pagina, met regeleinden, voor pagina's zonder receptgegevens
function page_text(string $html): string {
    $h = preg_replace('#<(script|style|noscript|svg|head)[^>]*>.*?</\1>#is', ' ', $html);
    $h = preg_replace('#<(br|/p|/li|/h[1-6]|/div|/tr|/section|/article|/ul|/ol)[^>]*>#i', "\n", $h);
    $t = html_entity_decode(strip_tags($h), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $t = preg_replace("/[ \t\x{00A0}]+/u", ' ', $t);
    $t = preg_replace("/\s*\n\s*/", "\n", $t);
    return mb_substr(trim($t), 0, 30000);
}

// Haalt de receptgegevens uit een pagina: alle JSON-LD-blokken en de Open Graph-gegevens.
function extract_page(string $html): array {
    preg_match_all('#<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>#is', $html, $m);
    $og = [];
    if (preg_match_all('#<meta[^>]+(?:property|name)=["\'](og:title|og:image|og:description|description)["\'][^>]*>#i', $html, $mm)) {
        foreach ($mm[0] as $i => $tag) {
            if (preg_match('#content=["\']([^"\']*)["\']#i', $tag, $c)) $og[$mm[1][$i]] = html_entity_decode($c[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }
    }
    preg_match('#<title[^>]*>(.*?)</title>#is', $html, $t);
    $title = trim(html_entity_decode($t[1] ?? '', ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    $blocked = (bool) preg_match('#(Access Denied|Human Verification|captcha|Just a moment|Attention Required)#i', $title . ' ' . substr($html, 0, 3000));
    return ['jsonld' => array_values(array_map('trim', $m[1])), 'og' => $og, 'title' => $title, 'blocked' => $blocked];
}

/* ---------- Gebruik en herkomst (anoniem) ---------- */

// Kanalen waarvan we de herkomst tellen. Dezelfde lijst staat in via.js van de app.
const VIA_CHANNELS = ['google', 'zoekmachine', 'instagram', 'facebook', 'pinterest', 'groep', 'blog', 'pers', 'deellink'];

// Eerste dag van de laatste $days dagen (vandaag telt mee), als getal: 20270103
function usage_since(int $days): int { return (int) date('Ymd', strtotime('-' . ($days - 1) . ' days')); }

// Aantal toestellen per periode, met account en op het beginscherm
function usage_periods(array $periods): array {
    $q = db()->prepare('SELECT COUNT(DISTINCT device) AS n, COUNT(DISTINCT CASE WHEN account = 1 THEN device END) AS acc,
        COUNT(DISTINCT CASE WHEN installed = 1 THEN device END) AS inst FROM recepten_visits WHERE day >= ?');
    $out = [];
    foreach ($periods as $k => $d) {
        $q->execute([usage_since($d)]); $r = $q->fetch();
        $out[$k] = ['devices' => (int) $r['n'], 'account' => (int) $r['acc'], 'installed' => (int) $r['inst']];
    }
    return $out;
}

function active_accounts(int $days): int {
    $st = db()->prepare('SELECT COUNT(*) FROM recepten_users WHERE is_test = 0 AND last_seen >= ?');
    $st->execute([now_ms() - $days * 86400 * 1000]);
    return (int) $st->fetchColumn();
}

// Nieuwe toestellen per kanaal: hoeveel er binnenkwamen, hoeveel daarvan inlogden, en hoeveel er zonder account eigen recepten bewaarden
function via_stats(int $days): array {
    $st = db()->prepare('SELECT v.via, COUNT(DISTINCT v.device) AS n, COUNT(DISTINCT CASE WHEN s.account = 1 THEN v.device END) AS acc,
        COUNT(DISTINCT CASE WHEN s.own_group >= 1 THEN v.device END) AS own
        FROM recepten_via v LEFT JOIN recepten_visits s ON s.device = v.device WHERE v.day >= ? GROUP BY v.via ORDER BY n DESC, v.via');
    $st->execute([usage_since($days)]);
    return array_map(fn($r) => ['via' => $r['via'], 'devices' => (int) $r['n'], 'account' => (int) $r['acc'], 'own' => (int) $r['own']], $st->fetchAll());
}

/* ---------- Weekmail voor de beheerder ---------- */

// Tekst van de weekmail: alleen totalen, geen namen of toestelcodes. Vaste opbouw, zodat ook een hulpprogramma hem kan lezen.
function week_mail_text(): string {
    $p = usage_periods(['week' => 7, 'month' => 30]);
    $st = db()->prepare('SELECT COUNT(*) FROM recepten_users WHERE is_test = 0 AND email_verified = 1 AND created_at >= ?');
    $st->execute([now_ms() - 7 * 86400 * 1000]);
    $lines = function (int $days): string {
        $rows = via_stats($days);
        if (!$rows) return "- nog niemand via een kanaal\n";
        return implode('', array_map(fn($r) => "- {$r['via']}: {$r['devices']} nieuw, {$r['account']} ingelogd, {$r['own']} met eigen recepten zonder account\n", $rows));
    };
    return "Hoi,\n\nDit zijn de cijfers van Ricetta. Geteld worden toestellen, anoniem.\n\n"
        . "GEBRUIK\n- laatste 7 dagen: {$p['week']['devices']} toestellen, {$p['week']['account']} met account\n"
        . "- laatste 30 dagen: {$p['month']['devices']} toestellen, {$p['month']['account']} met account\n"
        . '- nieuwe accounts laatste 7 dagen: ' . (int) $st->fetchColumn() . "\n\n"
        . "HERKOMST, LAATSTE 7 DAGEN\n" . $lines(7) . "\nHERKOMST, LAATSTE 90 DAGEN\n" . $lines(90)
        . "\nJe ziet dit ook in de app bij Instellingen → Beheer → Gebruik.\n";
}

// Loopt er binnen een minuut een wekker af? Dan wacht de weekmail: een trage mailserver mag een wekker nooit ophouden.
function timer_soon(): bool {
    $st = db()->prepare('SELECT 1 FROM recepten_push_timers WHERE fire_at <= ? LIMIT 1');
    $st->execute([now_ms() + 60 * 1000]);
    return (bool) $st->fetchColumn();
}

// Elke zaterdag vanaf 18:00 (Nederlandse tijd) één mail naar de beheerder, zodat de cijfers er zondagochtend zijn. Wordt aangeroepen door de cronjob.
// Lukt versturen niet, dan nog hooguit twee keer proberen, met minstens een half uur ertussen.
function send_week_mail(?DateTimeImmutable $now = null): string {
    $now ??= new DateTimeImmutable('now', new DateTimeZone('Europe/Amsterdam'));
    if ($now->format('N') !== '6' || (int) $now->format('G') < 18) return 'nog niet';
    $pdo = db();
    $to = defined('ADMIN_EMAIL') && ADMIN_EMAIL ? (string) ADMIN_EMAIL
        : (string) ($pdo->query("SELECT email FROM recepten_users WHERE is_admin = 1 AND email IS NOT NULL ORDER BY id LIMIT 1")->fetchColumn() ?: '');
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return 'geen adres';
    $week = $now->format('o-W');
    $get = $pdo->prepare("SELECT v FROM recepten_kv WHERE k = 'week_mail'");
    $get->execute();
    $old = $get->fetchColumn();
    $s = $old === false ? null : json_decode((string) $old, true);
    $tries = ($s['week'] ?? '') === $week ? (int) $s['tries'] : 0;
    if ($tries && (!empty($s['ok']) || $tries >= 3 || $now->getTimestamp() - (int) $s['at'] < 1800)) return 'al gedaan';
    // Eerst opeisen: lopen er twee cronjobs tegelijk, dan verstuurt er maar één deze mail
    $state = ['week' => $week, 'tries' => $tries + 1, 'at' => $now->getTimestamp(), 'ok' => false];
    if ($old === false) { $claim = $pdo->prepare("INSERT IGNORE INTO recepten_kv (k, v) VALUES ('week_mail', ?)"); $claim->execute([json_encode($state)]); }
    else { $claim = $pdo->prepare("UPDATE recepten_kv SET v = ? WHERE k = 'week_mail' AND v = ?"); $claim->execute([json_encode($state), $old]); }
    if ($claim->rowCount() !== 1) return 'al bezig';
    $ok = send_mail($to, 'Ricetta: cijfers van week ' . (int) $now->format('W'), week_mail_text());
    $pdo->prepare("UPDATE recepten_kv SET v = ? WHERE k = 'week_mail'")->execute([json_encode(['ok' => $ok] + $state)]);
    return $ok ? 'verstuurd' : 'mislukt';
}

/* ---------- Pagina bij een deellink: voorbeeld met foto en naam in WhatsApp, Facebook enz. ---------- */

const LINK_TOKEN = '/^[A-Za-z0-9]{6,16}$/';

// Staat deel.php op de server? Dan maakt de app deellinks naar die pagina, anders rechtstreeks naar de app.
function has_link_page(): bool { return is_file(__DIR__ . '/deel.php'); }

// Wordt aangeroepen door deel.php. De bezoeker gaat meteen door naar het recept in de app.
function link_page(string $token, bool $photo): void {
    header_remove('Cache-Control');
    header('X-Robots-Tag: noindex');   // gedeelde recepten horen niet in zoekmachines
    $r = null;
    if (preg_match(LINK_TOKEN, $token)) {
        $st = db()->prepare('SELECT data FROM recepten_links WHERE token = ? AND revoked = 0');
        $st->execute([$token]);
        $r = json_decode((string) $st->fetchColumn(), true);
    }
    $r = is_array($r) && trim((string) ($r['title'] ?? '')) !== '' ? $r : null;
    if ($photo) { link_photo($r ? real_image($r['photo'] ?? '') : ''); return; }

    $h = fn(string $t) => htmlspecialchars($t, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $app = rtrim(app_url('https://ricetta-app.nl'), '/') . '/';
    $to = $r ? $app . '?via=deellink#/deel/' . $token : $app;
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    if (!preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host)) $host = 'api.ricetta-app.nl';
    $https = (($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $self = ($https ? 'https' : 'http') . '://' . $host . strtok((string) ($_SERVER['REQUEST_URI'] ?? '/deel.php'), '?') . '?r=' . $token;
    $en = $GLOBALS['lang'] === 'en';
    $title = $r ? mb_substr(trim((string) $r['title']), 0, 150) : 'Ricetta';
    $text = $r ? L('Bekijk dit recept in Ricetta, de gratis receptenapp zonder advertenties.') : L('Dit recept wordt niet meer gedeeld.');
    $hasPhoto = $r && real_image($r['photo'] ?? '') !== '';
    $image = $hasPhoto ? $self . '&foto=1' : $app . 'icons/icon-512-w.png';
    $nonce = base64_encode(random_bytes(16));

    if (!$r) http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: ' . ($r ? 'public, max-age=300' : 'no-store'));
    header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; style-src 'nonce-$nonce'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    echo '<!doctype html><html lang="' . ($en ? 'en' : 'nl') . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<meta name="robots" content="noindex"><title>' . $h($title) . '</title>'
        . '<meta property="og:type" content="article"><meta property="og:site_name" content="Ricetta">'
        . '<meta property="og:locale" content="' . ($en ? 'en_GB' : 'nl_NL') . '">'
        . '<meta property="og:title" content="' . $h($title) . '"><meta property="og:description" content="' . $h($text) . '">'
        . '<meta property="og:url" content="' . $h($r ? $self . ($en ? '&lang=en' : '') : $app) . '"><meta property="og:image" content="' . $h($image) . '">'
        . ($hasPhoto && link_photo_size($r['photo']) ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : '')
        . '<meta name="twitter:card" content="' . ($hasPhoto ? 'summary_large_image' : 'summary') . '">'
        . '<style nonce="' . $nonce . '">body{font:17px/1.5 system-ui,sans-serif;color:#2b2622;background:#fbf7f0;text-align:center;margin:0;padding:18vh 24px}'
        . 'h1{font-size:24px;margin:0 0 8px}a{display:inline-block;margin-top:16px;padding:12px 22px;border-radius:999px;background:#c62d1f;color:#fff;text-decoration:none;font-weight:600}</style>'
        . '</head><body><h1>' . $h($title) . '</h1><p>' . $h($text) . '</p><a href="' . $h($to) . '">' . $h($r ? L('Open het recept') : L('Naar Ricetta')) . '</a>'
        . ($r ? '<script nonce="' . $nonce . '">location.replace(' . json_encode($to, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) . ')</script>' : '')
        . '</body></html>';
}

// Kan de server deze foto uitsnijden? Heel grote foto's niet: uitpakken kost dan te veel geheugen.
function link_photo_size(string $dataUrl): bool {
    $size = getimagesizefromstring((string) base64_decode(substr($dataUrl, strpos($dataUrl, ',') + 1)));
    return function_exists('imagecreatefromstring') && $size && $size[0] * $size[1] <= 12000000;
}

// De foto voor het voorbeeld: liggend uitgesneden (1200 × 630) en klein genoeg voor WhatsApp. Zonder GD de foto zoals hij is.
function link_photo(string $dataUrl): void {
    if ($dataUrl === '' || !preg_match('#^data:(image/[a-z]+);base64,#', $dataUrl, $m)) {
        http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store'); return;
    }
    $type = $m[1];
    $bin = (string) base64_decode(substr($dataUrl, strlen($m[0])));
    [$w, $h] = getimagesizefromstring($bin);
    if (link_photo_size($dataUrl) && ($src = @imagecreatefromstring($bin))) {
        $scale = max(1200 / $w, 630 / $h);
        $cw = (int) round(1200 / $scale); $ch = (int) round(630 / $scale);
        $dst = imagecreatetruecolor(1200, 630);
        imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
        imagecopyresampled($dst, $src, 0, 0, intdiv($w - $cw, 2), intdiv($h - $ch, 2), 1200, 630, $cw, $ch);
        ob_start(); imagejpeg($dst, null, 80); $bin = (string) ob_get_clean(); $type = 'image/jpeg';
    }
    header('Content-Type: ' . $type);
    header('Content-Length: ' . strlen($bin));
    header('Cache-Control: public, max-age=3600');
    echo $bin;
}

/* ---------- Acties ---------- */

$action = $_GET['action'] ?? '';

switch ($action) {
    // Pagina bij een deellink (zie deel.php)
    case 'link_page':
        if (!defined('RICETTA_DEEL')) fail(404, 'Onbekende actie.');
        link_page(is_string($_GET['r'] ?? null) ? $_GET['r'] : '', !empty($_GET['foto']));
        exit;

    case 'ping':
        db();
        out(['ok' => true, 'accounts' => true]);

    // Anoniem: dit toestel heeft de app vandaag gebruikt (met of zonder account, geïnstalleerd of in de browser)
    case 'hello': {
        $b = body();
        $dev = strtolower((string) ($b['device'] ?? ''));
        if (!preg_match('/^[a-f0-9]{32}$/', $dev)) fail(400, 'Ongeldig.');
        $day = (int) date('Ymd');
        $own = empty($b['account']) && in_array($b['own'] ?? null, [0, 1, 2], true) ? $b['own'] : null;
        db()->prepare('INSERT INTO recepten_visits (day, device, account, installed, own_group) VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE account = GREATEST(account, VALUES(account)), installed = GREATEST(installed, VALUES(installed)),
              own_group = COALESCE(VALUES(own_group), own_group)')
            ->execute([$day, $dev, empty($b['account']) ? 0 : 1, empty($b['installed']) ? 0 : 1, $own]);
        // Herkomst: alleen een kanaal van de vaste lijst, alleen bij een nieuw toestel, en alleen de eerste keer
        if (in_array($b['via'] ?? null, VIA_CHANNELS, true)) {
            $st = db()->prepare('SELECT 1 FROM recepten_visits WHERE device = ? AND day < ? LIMIT 1');
            $st->execute([$dev, $day]);
            if (!$st->fetchColumn()) db()->prepare('INSERT IGNORE INTO recepten_via (device, via, day) VALUES (?, ?, ?)')->execute([$dev, $b['via'], $day]);
        }
        if (random_int(1, 50) === 1) {
            foreach (['recepten_visits', 'recepten_via'] as $t) db()->prepare("DELETE FROM $t WHERE day < ?")->execute([(int) date('Ymd', strtotime('-400 days'))]);
        }
        out(['ok' => true, 'via' => true]);   // via: deze server kent de herkomst, de app hoeft hem niet meer mee te sturen
    }

    // Beheerder: hoeveel toestellen gebruiken de app
    case 'stats': {
        require_admin();
        $out = usage_periods(['today' => 1, 'week' => 7, 'month' => 30, 'year' => 365]);
        // Zonder account, laatste 30 dagen: per toestel het laatst bekende groepje (dag en groepje samen in één getal)
        $q = db()->prepare('SELECT MOD(k, 10) AS g, COUNT(*) AS n FROM (SELECT MAX(day * 10 + own_group) AS k FROM recepten_visits
            WHERE day >= ? GROUP BY device HAVING MAX(account) = 0) t GROUP BY g');
        $q->execute([usage_since(30)]);
        $names = ['0' => 'none', '1' => 'few', '2' => 'many'];
        $out['own30'] = ['none' => 0, 'few' => 0, 'many' => 0, 'unknown' => 0];
        foreach ($q->fetchAll() as $r) $out['own30'][$r['g'] === null ? 'unknown' : $names[(string) $r['g']]] = (int) $r['n'];
        $out['since'] = (int) (db()->query('SELECT MIN(day) FROM recepten_visits')->fetchColumn() ?: 0);
        $out['activeAccounts30'] = active_accounts(30);
        $out['via90'] = via_stats(90);
        out($out);
    }

    /* ---------- Inloggen en account ---------- */

    case 'login': {
        $b = body();
        if (!isset($b['name']) && !isset($b['email'])) fail(400, 'Werk de app bij: sluit hem helemaal af en open hem opnieuw.');
        // Inloggen met je e-mailadres; met je naam kan ook nog (accounts van vóór december 2026)
        $who = trim((string) ($b['email'] ?? $b['name']));
        $byEmail = str_contains($who, '@');
        if ($byEmail && mb_strlen($who) > 190) fail(400, 'Vul een geldig e-mailadres in.');
        $name = $byEmail ? $who : clean_name($who);
        $key = $byEmail ? mb_strtolower($who) : name_key($name);
        $password = (string) ($b['password'] ?? '');
        throttle($key);
        $pdo = db();
        if ($byEmail && !(int) $pdo->query('SELECT COUNT(*) FROM recepten_users')->fetchColumn()) fail(400, 'Log de eerste keer in met je naam.');

        // Eerste keer na het bijwerken (nog geen gebruikers): wie inlogt met het oude
        // app-wachtwoord wordt beheerder en krijgt alle bestaande recepten.
        if (!(int) $pdo->query('SELECT COUNT(*) FROM recepten_users')->fetchColumn()) {
            if (APP_PASSWORD === '' || APP_PASSWORD === 'kies-hier-een-wachtwoord') fail(500, 'Stel eerst een wachtwoord in in config.php.');
            if (!hash_equals(APP_PASSWORD, $password)) login_failed($key);
            $pdo->prepare('INSERT INTO recepten_users (name, name_key, pw_hash, is_admin, must_change, share_key, created_at, last_seen)
                VALUES (?, ?, ?, 1, 0, ?, ?, ?)')
                ->execute([$name, $key, password_hash($password, PASSWORD_DEFAULT), bin2hex(random_bytes(16)), now_ms(), now_ms()]);
            $id = (int) $pdo->lastInsertId();
            $pdo->prepare('UPDATE recepten SET user_id = ? WHERE user_id = 0')->execute([$id]);
            $pdo->prepare('UPDATE recepten_inbox SET user_id = ? WHERE user_id = 0')->execute([$id]);
            $pdo->exec('DELETE FROM recepten_tokens WHERE user_id = 0');
            $u = find_user($id);
            out(['token' => new_token($id), 'user' => user_out($u), 'firstAdmin' => true]);
        }

        if ($byEmail) {
            // Oude accounts kunnen hetzelfde adres hebben: het account waarbij het wachtwoord past
            $st = $pdo->prepare('SELECT * FROM recepten_users WHERE email = ? ORDER BY email_verified DESC, id');
            $st->execute([mb_strtolower($who)]);
            $u = null;
            foreach ($st->fetchAll() as $c) { if (password_verify($password, $c['pw_hash'])) { $u = $c; break; } }
        } else {
            $st = $pdo->prepare('SELECT * FROM recepten_users WHERE name_key = ?');
            $st->execute([$key]);
            $u = $st->fetch();
            if ($u && !password_verify($password, $u['pw_hash'])) $u = null;
        }
        if (!$u) login_failed($key);
        $pdo->prepare('DELETE FROM recepten_fails WHERE name_key = ?')->execute([$key]);
        // Nog niet bevestigd: (zo nodig) een nieuwe code sturen en de app naar het codescherm sturen
        if (isset($u['email_verified']) && !(int) $u['email_verified']) {
            $st = $pdo->prepare("SELECT sent_at, code_expires FROM recepten_verify WHERE user_id = ? AND purpose = 'signup'");
            $st->execute([$u['id']]);
            $v = $st->fetch();
            if (!$v || (int) $v['code_expires'] < now_ms() + 5 * 60000) {
                verify_start($u, 'signup', (string) $u['email'], (string) ($b['appUrl'] ?? ''), false);
            }
            out(['unverified' => true, 'email' => (string) $u['email'], 'name' => $u['name']]);
        }
        if (password_needs_rehash($u['pw_hash'], PASSWORD_DEFAULT)) {
            $pdo->prepare('UPDATE recepten_users SET pw_hash = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $u['id']]);
        }
        $pdo->prepare('UPDATE recepten_users SET last_seen = ? WHERE id = ?')->execute([now_ms(), $u['id']]);
        out(['token' => new_token((int) $u['id']), 'user' => user_out($u)]);
    }

    // Wachtwoord vergeten: e-mailadres (of naam) → mail met een link om een nieuw wachtwoord te kiezen.
    // Het antwoord is altijd hetzelfde, zodat niemand kan uitzoeken welke namen of adressen bestaan.
    case 'forgot': {
        $b = body();
        $who = trim((string) ($b['who'] ?? ''));
        if ($who === '' || mb_strlen($who) > 190) fail(400, 'Vul je naam of e-mailadres in.');
        throttle(name_key($who));
        db()->prepare('INSERT INTO recepten_fails (name_key, ip, at) VALUES (?, ?, ?)')->execute(['forgot:' . client_ip(), client_ip(), now_ms()]);
        $st = db()->prepare('SELECT * FROM recepten_users WHERE name_key = ? OR (email IS NOT NULL AND LOWER(email) = ?) LIMIT 1');
        $st->execute([name_key($who), mb_strtolower($who)]);
        $u = $st->fetch();
        if ($u && !empty($u['email'])) {
            db()->prepare('DELETE FROM recepten_resets WHERE expires_at < ?')->execute([now_ms()]);
            $n = db()->prepare('SELECT COUNT(*) FROM recepten_resets WHERE user_id = ?');
            $n->execute([$u['id']]);
            if ((int) $n->fetchColumn() < 3) {
                $token = bin2hex(random_bytes(24));
                db()->prepare('INSERT INTO recepten_resets (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
                    ->execute([hash('sha256', $token), $u['id'], now_ms(), now_ms() + 3600 * 1000]);
                $url = rtrim(app_url((string) ($b['appUrl'] ?? '')), '/') . '/#/reset/' . $token;
                send_mail((string) $u['email'], L('Nieuw wachtwoord voor Ricetta'),
                    L("Hoi {name},\n\nJe hebt gevraagd om een nieuw wachtwoord voor Ricetta. Kies het via deze link (een uur geldig):\n\n{url}\n\n"
                    . "Daarna log je in met je e-mailadres: {email}\n\nHeb je dit niet zelf gevraagd? Dan kun je deze mail negeren; je wachtwoord blijft hetzelfde.\n",
                    ['{name}' => $u['name'], '{url}' => $url, '{email}' => $u['email']]));
            }
        }
        out(['ok' => true]);
    }

    case 'reset_password': {
        $b = body();
        $hash = hash('sha256', (string) ($b['token'] ?? ''));
        $pw = (string) ($b['password'] ?? '');
        check_new_password($pw);
        $st = db()->prepare('SELECT * FROM recepten_resets WHERE token_hash = ? AND expires_at > ?');
        $st->execute([$hash, now_ms()]);
        $r = $st->fetch();
        if (!$r) fail(400, 'Deze link is verlopen of al gebruikt. Vraag een nieuwe aan via "Wachtwoord vergeten?".');
        $u = find_user((int) $r['user_id']);
        db()->prepare('UPDATE recepten_users SET pw_hash = ?, must_change = 0, email_verified = 1 WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
        db()->prepare('DELETE FROM recepten_resets WHERE user_id = ?')->execute([$u['id']]);
        db()->prepare('DELETE FROM recepten_tokens WHERE user_id = ?')->execute([$u['id']]);
        db()->prepare('DELETE FROM recepten_fails WHERE name_key = ?')->execute([$u['name_key']]);
        out(['ok' => true, 'name' => $u['name'], 'email' => (string) ($u['email'] ?? '')]);
    }

    case 'onboarded': {
        $u = require_user();
        db()->prepare('UPDATE recepten_users SET onboarded = 1 WHERE id = ?')->execute([$u['id']]);
        out(['ok' => true]);
    }

    case 'logout': {
        $token = $_SERVER['HTTP_X_TOKEN'] ?? '';
        db()->prepare('DELETE FROM recepten_tokens WHERE token_hash = ?')->execute([hash('sha256', $token)]);
        out(['ok' => true]);
    }

    case 'me': {
        $u = require_user();
        $st = db()->prepare("SELECT COUNT(*) FROM recepten WHERE user_id = ? AND deleted = 0 AND id NOT LIKE '\\_\\_%'");
        $st->execute([$u['id']]);
        $extra = [];
        if ($u['is_admin']) {
            $extra['requests'] = (int) db()->query('SELECT COUNT(*) FROM recepten_requests')->fetchColumn();
            $extra['feedback'] = (int) db()->query('SELECT COUNT(*) FROM recepten_feedback WHERE done = 0')->fetchColumn();
        }
        out(user_out($u) + ['recipes' => (int) $st->fetchColumn(), 'shareKey' => $u['share_key'], 'email' => (string) ($u['email'] ?? '')] + $extra);
    }

    case 'change_password': {
        $u = require_user();
        $b = body();
        $new = (string) ($b['new'] ?? '');
        if (!$u['must_change']) {
            throttle(name_key($u['name']));
            if (!password_verify((string) ($b['current'] ?? ''), $u['pw_hash'])) {
                db()->prepare('INSERT INTO recepten_fails (name_key, ip, at) VALUES (?, ?, ?)')->execute([name_key($u['name']), client_ip(), now_ms()]);
                sleep(1);
                fail(403, 'Je huidige wachtwoord klopt niet.');
            }
        }
        check_new_password($new);
        db()->prepare('UPDATE recepten_users SET pw_hash = ?, must_change = 0 WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        // Overal anders uitloggen, behalve hier
        db()->prepare('DELETE FROM recepten_tokens WHERE user_id = ? AND token_hash <> ?')
            ->execute([$u['id'], hash('sha256', $_SERVER['HTTP_X_TOKEN'] ?? '')]);
        out(['ok' => true]);
    }

    /* ---------- Gebruikers beheren (alleen beheerder) ---------- */

    case 'users': {
        require_admin();
        $rows = db()->query("SELECT u.id, u.name, u.email, u.email_verified, u.is_admin, u.must_change, u.is_test, u.created_at, u.last_seen,
            (SELECT COUNT(*) FROM recepten r WHERE r.user_id = u.id AND r.deleted = 0 AND r.id NOT LIKE '\\_\\_%') AS recipes
            FROM recepten_users u ORDER BY u.is_admin DESC, u.name")->fetchAll();
        out(array_map(fn($r) => user_out($r) + ['email' => (string) ($r['email'] ?? ''), 'recipes' => (int) $r['recipes'], 'created' => (int) $r['created_at'], 'lastSeen' => (int) $r['last_seen']], $rows));
    }

    case 'user_create': {
        require_admin();
        out(create_user(clean_name((string) (body()['name'] ?? ''))));
    }

    /* ---------- Account aanmaken met een eigen wachtwoord en een bevestigd e-mailadres ---------- */

    case 'signup': {
        $b = body();
        if (!empty($b['website'])) out(['ok' => true, 'email' => '']);   // onzichtbaar veld: alleen robots vullen dat in
        $name = clean_name((string) ($b['name'] ?? ''));
        $email = clean_email((string) ($b['email'] ?? ''));
        $pw = (string) ($b['password'] ?? '');
        check_new_password($pw);
        limit_check('signup', 10, 60);
        $pdo = db();
        cleanup_unverified();
        // Hoogstens 3 nieuwe accounts per uur vanaf hetzelfde adres
        $st = $pdo->prepare("SELECT COUNT(*) FROM recepten_fails WHERE name_key = 'account:new' AND ip = ? AND at > ?");
        $st->execute([client_ip(), now_ms() - 3600 * 1000]);
        if ((int) $st->fetchColumn() >= 3) fail(429, 'Je hebt net al een account aangemaakt. Probeer het over een uur nog eens.');
        // Al een account met dit adres? Een eerdere, nooit bevestigde poging maakt plaats voor deze.
        $st = $pdo->prepare('SELECT id, email_verified FROM recepten_users WHERE email = ?');
        $st->execute([$email]);
        $same = $st->fetchAll();
        foreach ($same as $r) if ((int) $r['email_verified']) signup_refused('Er is al een account met dit e-mailadres. Log in, of kies "Wachtwoord vergeten?".');
        foreach ($same as $r) delete_user_all((int) $r['id']);
        // Zelfde naam, eerder met een ander (nooit bevestigd) adres en hetzelfde wachtwoord: dat was deze persoon zelf
        $st = $pdo->prepare('SELECT id, pw_hash FROM recepten_users WHERE name_key = ? AND email_verified = 0');
        $st->execute([name_key($name)]);
        foreach ($st->fetchAll() as $r) if (password_verify($pw, $r['pw_hash'])) delete_user_all((int) $r['id']);
        if (name_taken($name)) signup_refused(L('Er is al iemand met de naam {name}. Kies een andere naam, bijvoorbeeld met je achternaam erbij.', ['{name}' => $name]));
        $pdo->prepare("INSERT INTO recepten_fails (name_key, ip, at) VALUES ('account:new', ?, ?)")->execute([client_ip(), now_ms()]);
        // Nieuwe gebruikers delen standaard met hun brigade (aan te passen bij Instellingen → Toevoegen & delen)
        $pdo->prepare("INSERT INTO recepten_users (name, name_key, pw_hash, is_admin, must_change, share_key, created_at, last_seen, book_vis, share_told, email, email_verified, lang)
            VALUES (?, ?, ?, 0, 0, ?, ?, 0, 'brigade', 1, ?, 0, ?)")
            ->execute([$name, name_key($name), password_hash($pw, PASSWORD_DEFAULT), bin2hex(random_bytes(16)), now_ms(), $email, $GLOBALS['lang']]);
        $u = find_user((int) $pdo->lastInsertId());
        if (!verify_start($u, 'signup', $email, (string) ($b['appUrl'] ?? ''), false)) {
            delete_user_all((int) $u['id']);
            fail(400, 'Het lukte niet om een mail naar dit adres te sturen. Klopt je e-mailadres?');
        }
        out(['ok' => true, 'email' => $email, 'name' => $name]);
    }

    // Bevestigen met de code (in de app) of met de link uit de mail
    case 'verify_email': {
        $b = body();
        $pdo = db();
        $token = (string) ($b['token'] ?? '');
        if ($token !== '') {
            if (!preg_match('/^[a-f0-9]{48}$/', $token)) fail(400, 'Deze link klopt niet.');
            $st = $pdo->prepare('SELECT * FROM recepten_verify WHERE token_hash = ? AND expires_at > ?');
            $st->execute([hash('sha256', $token), now_ms()]);
            $v = $st->fetch();
            if (!$v) fail(410, 'Deze link is verlopen of al gebruikt.');
        } else {
            $code = preg_replace('/\D/', '', (string) ($b['code'] ?? ''));
            if (strlen($code) !== 6) fail(400, 'Vul de 6 cijfers uit de mail in.');
            if (!empty($_SERVER['HTTP_X_TOKEN'])) {
                $me = require_user();
                $st = $pdo->prepare("SELECT * FROM recepten_verify WHERE user_id = ? AND purpose = 'email'");
                $st->execute([$me['id']]);
            } else {
                $email = clean_email((string) ($b['email'] ?? ''));
                throttle('verify:' . $email);
                $st = $pdo->prepare("SELECT v.* FROM recepten_verify v JOIN recepten_users u ON u.id = v.user_id
                    WHERE v.purpose = 'signup' AND v.email = ? AND u.email_verified = 0 ORDER BY v.id DESC LIMIT 1");
                $st->execute([$email]);
            }
            $v = $st->fetch();
            if (!$v || (int) $v['code_expires'] < now_ms()) fail(400, 'Deze code is verlopen. Tik op "Stuur een nieuwe code".');
            if ((int) $v['tries'] >= 5) fail(429, 'Te vaak een verkeerde code. Tik op "Stuur een nieuwe code".');
            if (!hash_equals($v['code_hash'], verify_code_hash((int) $v['user_id'], $code))) {
                $pdo->prepare('UPDATE recepten_verify SET tries = tries + 1 WHERE id = ?')->execute([$v['id']]);
                sleep(1);
                $left = 4 - (int) $v['tries'];
                fail(400, $left > 0 ? 'Deze code klopt niet. Kijk nog even goed in de mail.' : 'Te vaak een verkeerde code. Tik op "Stuur een nieuwe code".');
            }
        }
        $u = find_user((int) $v['user_id']);
        $pdo->prepare('DELETE FROM recepten_verify WHERE user_id = ? AND purpose = ?')->execute([$u['id'], $v['purpose']]);
        if ($v['purpose'] === 'email') {
            $st = $pdo->prepare('SELECT id, email_verified FROM recepten_users WHERE email = ? AND id <> ?');
            $st->execute([$v['email'], $u['id']]);
            foreach ($st->fetchAll() as $r) {
                if ((int) $r['email_verified']) fail(409, 'Er is al een account met dit e-mailadres.');
                delete_user_all((int) $r['id']);   // nooit bevestigde poging met dit adres
            }
            $pdo->prepare('UPDATE recepten_users SET email = ?, email_verified = 1 WHERE id = ?')->execute([$v['email'], $u['id']]);
            out(['ok' => true, 'purpose' => 'email', 'email' => $v['email']]);
        }
        $pdo->prepare('UPDATE recepten_users SET email_verified = 1, last_seen = ? WHERE id = ?')->execute([now_ms(), $u['id']]);
        $email = (string) $u['email'];
        [$subj, $text, $html] = welcome_mail($u['name'], '', app_url((string) ($b['appUrl'] ?? '')), $email);
        send_mail($email, $subj, $text, $html);
        if (defined('ADMIN_EMAIL') && ADMIN_EMAIL) {
            send_mail(ADMIN_EMAIL, 'Nieuw account voor Ricetta', "{$u['name']} ($email) heeft een account voor Ricetta aangemaakt en het e-mailadres bevestigd.\n\nJe ziet het account in de app bij Instellingen → Beheer → Gebruikers.\n");
        }
        push_admins('Nieuw account', "{$u['name']} heeft een account aangemaakt.", '#/settings/beheer');
        $u = find_user((int) $u['id']);
        out(['ok' => true, 'purpose' => 'signup', 'email' => $email, 'token' => new_token((int) $u['id']), 'user' => user_out($u)]);
    }

    // Nieuwe code sturen (nieuw account: met het e-mailadres; nieuw e-mailadres: ingelogd)
    case 'verify_resend': {
        $b = body();
        $appUrl = (string) ($b['appUrl'] ?? '');
        if (!empty($_SERVER['HTTP_X_TOKEN'])) {
            $me = require_user();
            $st = db()->prepare("SELECT email FROM recepten_verify WHERE user_id = ? AND purpose = 'email'");
            $st->execute([$me['id']]);
            $email = $st->fetchColumn();
            if (!$email) fail(400, 'Vul je nieuwe e-mailadres opnieuw in.');
            if (!verify_start($me, 'email', (string) $email, $appUrl, true)) fail(400, 'Het lukte niet om de mail te versturen.');
            out(['ok' => true]);
        }
        $email = clean_email((string) ($b['email'] ?? ''));
        $st = db()->prepare('SELECT * FROM recepten_users WHERE email = ? AND email_verified = 0 ORDER BY id DESC LIMIT 1');
        $st->execute([$email]);
        $u = $st->fetch();
        if ($u && !verify_start($u, 'signup', $email, $appUrl, true)) fail(400, 'Het lukte niet om de mail te versturen.');
        out(['ok' => true]);
    }

    // Is dit adres al bevestigd (bijv. met de link, in een ander venster)? Dan gaat het codescherm vanzelf verder.
    case 'verify_poll': {
        $email = clean_email((string) (body()['email'] ?? ''));
        // Alleen voor accounts van de laatste week (net aangemaakt): zo is niet na te gaan welke adressen al langer een account hebben
        $st = db()->prepare('SELECT COUNT(*) FROM recepten_users WHERE email = ? AND email_verified = 1 AND created_at > ?');
        $st->execute([$email, now_ms() - 7 * 86400 * 1000]);
        out(['verified' => (bool) $st->fetchColumn()]);
    }

    /* ---------- Account aanvragen (vanaf het inlogscherm; oude versies van de app) ---------- */

    case 'request_account': {
        $b = body();
        if (!empty($b['website'])) out(['ok' => true]);   // onzichtbaar veld: alleen robots vullen dat in
        $name = clean_name((string) ($b['name'] ?? ''));
        $email = clean_email((string) ($b['email'] ?? ''));
        limit_check('signup', 10, 60);
        $pdo = db();
        // Hoogstens 3 nieuwe accounts per uur vanaf hetzelfde adres (bijgehouden in de tabel met mislukte pogingen, 24 uur bewaard)
        $st = $pdo->prepare("SELECT COUNT(*) FROM recepten_fails WHERE name_key = 'account:new' AND ip = ? AND at > ?");
        $st->execute([client_ip(), now_ms() - 3600 * 1000]);
        if ((int) $st->fetchColumn() >= 3) fail(429, 'Je hebt net al een account aangevraagd. Probeer het later nog eens.');
        if (name_taken($name)) signup_refused(L('Er is al iemand met de naam {name}. Kies een andere naam, bijvoorbeeld met je achternaam erbij.', ['{name}' => $name]));
        $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_users WHERE email = ?');
        $st->execute([$email]);
        if ((int) $st->fetchColumn()) signup_refused('Er is al een account met dit e-mailadres. Wachtwoord vergeten? Gebruik dan "Wachtwoord vergeten?" bij het inloggen.');
        // Meteen een account maken en de inloggegevens mailen (geen goedkeuring meer nodig)
        $pdo->prepare("INSERT INTO recepten_fails (name_key, ip, at) VALUES ('account:new', ?, ?)")->execute([client_ip(), now_ms()]);
        $user = create_user($name);
        $pdo->prepare('UPDATE recepten_users SET email = ? WHERE id = ?')->execute([$email, $user['id']]);
        [$subj, $text, $html] = welcome_mail($name, $user['password'], app_url((string) ($b['appUrl'] ?? '')));
        $mailed = send_mail($email, $subj, $text, $html);
        if (!$mailed) { delete_user_all((int) $user['id']);
            fail(400, 'Het lukte niet om de mail met je inloggegevens te versturen. Controleer je e-mailadres en probeer het opnieuw.'); }
        $pdo->prepare('DELETE FROM recepten_requests WHERE email = ?')->execute([$email]);   // eventuele oude aanvraag opruimen
        if (defined('ADMIN_EMAIL') && ADMIN_EMAIL) {
            send_mail(ADMIN_EMAIL, 'Nieuw account voor Ricetta', "$name ($email) heeft een account voor Ricetta aangemaakt.\n\nDe inloggegevens zijn naar $email gestuurd. Je ziet het account in de app bij Instellingen → Beheer → Gebruikers.\n");
        }
        push_admins('Nieuw account', "$name heeft een account aangemaakt.", '#/settings/beheer');
        out(['ok' => true, 'created' => true]);
    }

    case 'requests': {
        require_admin();
        $rows = db()->query('SELECT id, name, email, created_at FROM recepten_requests ORDER BY created_at')->fetchAll();
        out(array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'email' => $r['email'], 'created' => (int) $r['created_at'], 'taken' => name_taken($r['name'])], $rows));
    }

    // Goedkeuren: account aanmaken en de inloggegevens mailen. De aanvraag (met het e-mailadres) wordt daarna verwijderd.
    case 'request_approve': {
        $admin = require_admin();
        $b = body();
        $st = db()->prepare('SELECT * FROM recepten_requests WHERE id = ?');
        $st->execute([(int) ($b['id'] ?? 0)]);
        $req = $st->fetch();
        if (!$req) fail(404, 'Deze aanvraag bestaat niet (meer).');
        $name = clean_name((string) (($b['name'] ?? '') !== '' ? $b['name'] : $req['name']));
        $user = create_user($name);
        db()->prepare('UPDATE recepten_users SET email = ? WHERE id = ?')->execute([$req['email'], $user['id']]);
        [$subj, $text, $html] = welcome_mail($name, $user['password'], app_url((string) ($b['appUrl'] ?? '')));
        $mailed = send_mail($req['email'], $subj, $text, $html);
        db()->prepare('DELETE FROM recepten_requests WHERE id = ?')->execute([$req['id']]);
        out($user + ['email' => $req['email'], 'mailed' => $mailed]);
    }

    // Testmail (beheerder): laat zien of de server mail kan versturen en vanaf welk adres
    case 'mail_test': {
        $admin = require_admin();
        $to = (defined('ADMIN_EMAIL') && ADMIN_EMAIL) ? (string) ADMIN_EMAIL : '';
        if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
            out(['sent' => false, 'to' => $to, 'from' => mail_from(), 'reason' => $to === '' ? 'no_admin_email' : 'bad_admin_email']);
        }
        $sent = send_mail($to, 'Testmail van Ricetta', "Hoi {$admin['name']},\n\nDit is een testmail van Ricetta. Komt deze aan, dan kan de server mail versturen.\n");
        out(['sent' => $sent, 'to' => $to, 'from' => mail_from(), 'method' => mail_method(), 'error' => $GLOBALS['mail_error'] ?? '']);
    }

    // Fout melden of een idee insturen (iedere ingelogde gebruiker)
    case 'feedback_send': {
        $u = require_user();
        $b = body();
        $kind = ($b['kind'] ?? '') === 'idee' ? 'idee' : 'fout';
        $text = trim((string) ($b['text'] ?? ''));
        if (mb_strlen($text) < 3) fail(400, 'Schrijf even wat er aan de hand is.');
        $text = mb_substr($text, 0, 4000);
        $st = db()->prepare('SELECT COUNT(*) FROM recepten_feedback WHERE user_id = ? AND created_at > ?');
        $st->execute([$u['id'], now_ms() - 24 * 3600 * 1000]);
        if ((int) $st->fetchColumn() >= 20) fail(429, 'Je hebt vandaag al veel ingestuurd. Probeer het morgen nog eens.');
        db()->prepare('INSERT INTO recepten_feedback (user_id, kind, text, app_version, device, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$u['id'], $kind, $text, mb_substr((string) ($b['version'] ?? ''), 0, 40), mb_substr((string) ($b['device'] ?? ''), 0, 255), now_ms()]);
        if (defined('ADMIN_EMAIL') && ADMIN_EMAIL && !$u['is_admin']) {
            send_mail(ADMIN_EMAIL, $kind === 'idee' ? 'Nieuw idee voor Ricetta' : 'Foutmelding in Ricetta',
                "{$u['name']} stuurde " . ($kind === 'idee' ? 'een idee' : 'een foutmelding') . ":\n\n$text\n\nJe vindt alle meldingen in de app bij Instellingen → Wat is er nieuw.\n");
        }
        if (!$u['is_admin']) push_admins($kind === 'idee' ? "Idee van {$u['name']}" : "Foutmelding van {$u['name']}", mb_strimwidth($text, 0, 140, '…'), '#/settings/beheer/meldingen');
        out(['ok' => true]);
    }

    case 'feedback_list': {
        require_admin();
        $rows = db()->query('SELECT f.*, u.name, u.email FROM recepten_feedback f LEFT JOIN recepten_users u ON u.id = f.user_id ORDER BY f.done, f.created_at DESC LIMIT 200')->fetchAll();
        out(array_map(fn($r) => ['id' => (int) $r['id'], 'kind' => $r['kind'], 'text' => $r['text'], 'done' => (bool) $r['done'],
            'name' => $r['name'] ?? 'Verwijderde gebruiker', 'email' => (string) ($r['email'] ?? ''), 'version' => $r['app_version'], 'device' => $r['device'], 'created' => (int) $r['created_at']], $rows));
    }

    case 'feedback_set': {
        require_admin();
        $b = body();
        $id = (int) ($b['id'] ?? 0);
        if (!empty($b['delete'])) db()->prepare('DELETE FROM recepten_feedback WHERE id = ?')->execute([$id]);
        else db()->prepare('UPDATE recepten_feedback SET done = ? WHERE id = ?')->execute([empty($b['done']) ? 0 : 1, $id]);
        out(['ok' => true]);
    }

    // Eigen e-mailadres instellen of weghalen (leeg)
    case 'set_email': {
        // Een nieuw adres geldt pas na de code uit de mail naar dat adres (zie verify_email)
        $u = require_user();
        $b = body();
        $raw = trim((string) ($b['email'] ?? ''));
        if ($raw === '') fail(400, 'Je e-mailadres heb je nodig om in te loggen en als je je wachtwoord kwijt bent.');
        $email = clean_email($raw);
        if (strtolower((string) ($u['email'] ?? '')) === $email) out(['ok' => true, 'email' => $email]);
        $st = db()->prepare('SELECT COUNT(*) FROM recepten_users WHERE email = ? AND email_verified = 1 AND id <> ?');
        $st->execute([$email, $u['id']]);
        if ((int) $st->fetchColumn()) fail(409, 'Er is al een account met dit e-mailadres.');
        if (!verify_start($u, 'email', $email, (string) ($b['appUrl'] ?? ''), true)) fail(400, 'Het lukte niet om een mail naar dit adres te sturen. Klopt het adres?');
        out(['ok' => true, 'pending' => true, 'email' => $email]);
    }

    case 'request_reject': {
        require_admin();
        db()->prepare('DELETE FROM recepten_requests WHERE id = ?')->execute([(int) (body()['id'] ?? 0)]);
        out(['ok' => true]);
    }

    case 'user_reset': {
        $me = require_admin();
        $u = find_user((int) (body()['id'] ?? 0));
        if ((int) $u['id'] === (int) $me['id']) fail(400, 'Je eigen wachtwoord wijzig je bij Account.');
        $pw = temp_password();
        db()->prepare('UPDATE recepten_users SET pw_hash = ?, must_change = 1 WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
        db()->prepare('DELETE FROM recepten_tokens WHERE user_id = ?')->execute([$u['id']]);
        db()->prepare('DELETE FROM recepten_fails WHERE name_key = ?')->execute([$u['name_key']]);
        // Desgewenst de nieuwe inloggegevens mailen naar het e-mailadres van de gebruiker
        $b = body(); $mailed = null; $email = (string) ($u['email'] ?? '');
        if (!empty($b['mail']) && $email !== '') {
            $url = app_url((string) ($b['appUrl'] ?? ''));
            $mailed = in_lang((string) ($u['lang'] ?? 'nl'), fn() => send_mail($email, L('Je inloggegevens voor Ricetta'),
                L("Hoi {name},\n\nHier zijn je inloggegevens voor Ricetta.\n\n"
                . "Open de app: {url}\nNaam: {name}\nTijdelijk wachtwoord: {password}\n\n"
                . "Bij het inloggen kies je zelf een nieuw wachtwoord.\n"
                . "Tip: op de iPhone open je de app in Safari en kies je Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) → Zet op beginscherm.\n\n"
                . "Eet smakelijk!\n{admin}\n", ['{name}' => $u['name'], '{url}' => $url, '{password}' => $pw, '{admin}' => $me['name']])));
        }
        out(['name' => $u['name'], 'password' => $pw, 'email' => $email, 'mailed' => $mailed]);
    }

    case 'user_delete': {
        $me = require_admin();
        $u = find_user((int) (body()['id'] ?? 0));
        if ((int) $u['id'] === (int) $me['id']) fail(400, 'Je kunt jezelf niet verwijderen.');
        delete_user_all((int) $u['id']);
        out(['ok' => true]);
    }

    // Testaccounts aanmaken (of opnieuw vullen) en weer weghalen. Alleen de beheerder ziet en bekijkt ze.
    case 'test_accounts': {
        $me = require_admin();
        $pdo = db();
        foreach ($pdo->query('SELECT id FROM recepten_users WHERE is_test = 1')->fetchAll(PDO::FETCH_COLUMN) as $id) delete_user_all((int) $id);
        if (!empty(body()['remove'])) out(['ok' => true, 'accounts' => []]);
        $made = [];
        $ins = $pdo->prepare('INSERT INTO recepten (user_id, id, data, deleted, updated_at, shared, meta, thumb, thumb_s, light_v) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?)');
        $seed = 1;
        foreach (TEST_ACCOUNTS as $name => $count) {
            $nm = $name;
            for ($k = 2; name_taken($nm); $k++) $nm = "$name $k";
            $pdo->prepare('INSERT INTO recepten_users (name, name_key, pw_hash, is_admin, must_change, share_key, created_at, last_seen, is_test, book_vis, accept_send)
                VALUES (?, ?, ?, 0, 0, ?, ?, 0, 1, ?, 1)')
                ->execute([$nm, name_key($nm), password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), bin2hex(random_bytes(16)), now_ms(), 'some']);
            $uid = (int) $pdo->lastInsertId();
            $pdo->prepare('INSERT INTO recepten_book_access (owner_id, viewer_id) VALUES (?, ?)')->execute([$uid, $me['id']]);
            foreach (test_recipes($count, $seed++ * 1000) as $i => $r) {
                $r['id'] = "test-$uid-$i";
                $ins->execute([$uid, $r['id'], json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), now_ms(), ...light_cols($r), LIGHT_V]);
            }
            $made[] = ['name' => $nm, 'recipes' => $count];
        }
        out(['ok' => true, 'accounts' => $made]);
    }

    /* ---------- Recepten (elk ziet alleen de eigen recepten) ---------- */

    case 'list': {
        $u = require_user();
        $st = db()->prepare('SELECT id, deleted, updated_at FROM recepten WHERE user_id = ?');
        $st->execute([$u['id']]);
        out(array_map(fn($r) => ['id' => $r['id'], 'deleted' => (bool) $r['deleted'], 'updated_at' => (int) $r['updated_at']], $st->fetchAll()));
    }

    case 'get': {
        $u = require_user();
        $ids = array_values(array_filter((array) (body()['ids'] ?? []), 'is_string'));
        if (!$ids) out([]);
        $in = implode(',', array_fill(0, count($ids), '?'));
        $st = db()->prepare("SELECT id, data, updated_at FROM recepten WHERE user_id = ? AND deleted = 0 AND id IN ($in)");
        $st->execute([$u['id'], ...$ids]);
        out(array_map(fn($r) => ['id' => $r['id'], 'data' => json_decode((string) $r['data'], true), 'updated_at' => (int) $r['updated_at']], $st->fetchAll()));
    }

    case 'put': {
        $u = require_user();
        $b = body();
        $rows = (array) ($b['rows'] ?? []);
        // Boodschappenlijst: welke items stonden er al open? (om andere toestellen te melden wat erbij kwam)
        $shopBefore = null;
        foreach ($rows as $r) if (is_array($r) && ($r['id'] ?? '') === '__shopping') {
            $st0 = db()->prepare("SELECT data, updated_at FROM recepten WHERE user_id = ? AND id = '__shopping'");
            $st0->execute([$u['id']]);
            $old0 = $st0->fetch() ?: ['data' => null, 'updated_at' => 0];
            $shopBefore = ['ids' => array_map(fn($i) => (string) ($i['id'] ?? ''), (array) (json_decode((string) $old0['data'], true)['items'] ?? [])), 'at' => (int) $old0['updated_at']];
        }
        // Alleen overschrijven als de nieuwe versie minstens zo recent is.
        $st = db()->prepare('INSERT INTO recepten (user_id, id, data, deleted, updated_at, shared, meta, thumb, thumb_s, light_v) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              data       = IF(VALUES(updated_at) >= updated_at, VALUES(data), data),
              deleted    = IF(VALUES(updated_at) >= updated_at, VALUES(deleted), deleted),
              shared     = IF(VALUES(updated_at) >= updated_at, VALUES(shared), shared),
              meta       = IF(VALUES(updated_at) >= updated_at, VALUES(meta), meta),
              thumb      = IF(VALUES(updated_at) >= updated_at, VALUES(thumb), thumb),
              thumb_s    = IF(VALUES(updated_at) >= updated_at, VALUES(thumb_s), thumb_s),
              light_v    = IF(VALUES(updated_at) >= updated_at, VALUES(light_v), light_v),
              updated_at = GREATEST(updated_at, VALUES(updated_at))');
        foreach ($rows as $r) {
            if (!is_array($r) || !isset($r['id']) || !is_string($r['id']) || strlen($r['id']) > 64) continue;
            if (str_starts_with($r['id'], '__om-')) continue;   // samen plannen: hoort niet in iemands eigen back-up
            $deleted = !empty($r['deleted']);
            if (!$deleted && is_array($r['data'] ?? null)) $r['data'] = clean_recipe_images($r['data']);
            $st->execute([
                $u['id'],
                $r['id'],
                $deleted ? null : json_encode($r['data'] ?? null, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $deleted ? 1 : 0,
                (int) ($r['updated_at'] ?? now_ms()),
                ...($deleted ? [0, null, null, null] : light_cols($r['data'] ?? null)),
                LIGHT_V,
            ]);
        }
        if ($shopBefore !== null) {
            foreach ($rows as $r) {
                if (!is_array($r) || ($r['id'] ?? '') !== '__shopping' || !empty($r['deleted']) || (int) ($r['updated_at'] ?? 0) < $shopBefore['at']) continue;
                $new = array_filter((array) ($r['data']['items'] ?? []), fn($i) => is_array($i) && empty($i['checked']) && !in_array((string) ($i['id'] ?? ''), $shopBefore['ids'], true));
                if (!$new || $shopBefore['at'] === 0) continue;
                $names = array_map(fn($i) => (string) ($i['name'] ?? $i['text'] ?? ''), $new);
                try {
                    push_notify([$u['id']], 'shop', ['title' => L('Boodschappen'), 'body' => L('Erbij: ') . short_list($names), 'tag' => 'shop', 'url' => '#/boodschappen', 'badgeFor' => 1],
                        substr((string) ($b['dev'] ?? ''), 0, 40));
                } catch (Throwable $e) { /* melding mislukt: de back-up zelf is wel gelukt */ }
            }
        }
        out(['ok' => true]);
    }

    case 'fetch': {
        $u = require_user();
        $url = trim((string) (body()['url'] ?? ''));
        if ($url === '' || strlen($url) > 2000) fail(400, 'Geef een adres op.');
        if (!str_contains($url, '://')) $url = 'https://' . $url;   // 'www.jumbo.com/...' mag ook
        // Instagram en TikTok gaan via video_info; de pagina zelf halen we niet op (een oudere app vraagt dan om de tekst)
        if ($site = video_site($url)) out(['status' => 200, 'url' => $url, 'jsonld' => [], 'og' => [], 'title' => $site, 'blocked' => true]);
        day_limit('page', $u, PAGES_PER_DAY, 'Je hebt vandaag al veel websites opgehaald. Probeer het morgen nog eens, of plak de tekst van het recept.');
        $r = http_get($url, 4 * 1024 * 1024, 'text/html,application/xhtml+xml');
        $page = extract_page($r['body']);
        out(['status' => $r['status'], 'url' => $r['url']] + $page);
    }

    // Tekst onder een video van Instagram of TikTok
    case 'video_info': {
        $u = require_user();
        $url = trim((string) (body()['url'] ?? ''));
        if (!preg_match('~^https?://~i', $url)) $url = 'https://' . $url;
        $url = (string) preg_replace('~^http://~i', 'https://', $url);
        $site = strlen($url) <= 2000 ? video_site($url) : '';
        if ($site === '') fail(400, L('Dit is geen link van Instagram of TikTok.'));
        $no = fn(string $at) => out(['blocked' => true, 'site' => $site, 'url' => $at]);
        if (db()->query("SELECT v FROM recepten_kv WHERE k = 'video_uit'")->fetchColumn() === '1') $no($url);
        day_limit('video', $u, VIDEO_PER_DAY, 'Je hebt vandaag al veel video’s opgehaald. Probeer het morgen nog eens, of plak de tekst.');
        $ref = video_ref($url);
        // Korte link (vm.tiktok.com, instagram.com/share): alleen kijken waar hij heen gaat
        if (!$ref) {
            $r = http_get($url, 2000, 'text/html', fn($to) => video_site($to) === '' || video_ref($to) !== null);
            $ref = video_site($r['url']) !== '' ? video_ref($r['url']) : null;
            if (!$ref && video_refused($r['status'], $r['url'])) $no($url);
            if (!$ref) fail(400, L('Deze link gaat niet naar een video. Kopieer de link bij de video zelf.'));
        }
        [$site, $url, $id] = $ref;
        $got = null;
        if ($site === 'Instagram') {
            $r = http_get('https://www.instagram.com/api/v1/oembed/?url=' . rawurlencode($url), 1024 * 1024, 'application/json');
            if ($r['status'] === 200) $got = instagram_read($r['body']);
        } else {
            $r = http_get('https://www.tiktok.com/embed/v2/' . $id, 4 * 1024 * 1024, 'text/html');
            if ($r['status'] === 200) $got = tiktok_read($r['body']);
            if (!$got && $r['status'] < 400) { $r = http_get($url, 4 * 1024 * 1024, 'text/html'); if ($r['status'] === 200) $got = tiktok_read($r['body']); }
        }
        if (!$got) $no($url);
        out($got + ['site' => $site, 'url' => $url]);
    }

    case 'image': {
        $u = require_user();
        $url = trim((string) (body()['url'] ?? ''));
        day_limit('image', $u, IMAGES_PER_DAY, 'Je hebt vandaag al veel foto’s opgehaald. Probeer het morgen nog eens.');
        $r = http_get($url, 8 * 1024 * 1024, 'image/avif,image/webp,image/jpeg,image/png,image/*');
        $type = strtolower(explode(';', $r['type'])[0]);
        if ($r['status'] !== 200 || !str_starts_with($type, 'image/')) fail(502, 'De foto kon niet worden opgehaald.');
        // Alleen echte foto's (geen svg of iets vermomds); de app verkleint ze daarna tot jpg
        $info = @getimagesizefromstring($r['body']);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF, defined('IMAGETYPE_AVIF') ? IMAGETYPE_AVIF : -1], true)) fail(415, 'Dit is geen foto die Ricetta kan gebruiken.');
        $type = $info['mime'];
        out(['data' => 'data:' . $type . ';base64,' . base64_encode($r['body'])]);
    }

    /* ---------- Delen met andere gebruikers ---------- */

    case 'share_get': {
        $u = always_brigade(require_user());
        $st = db()->prepare('SELECT u.id, u.name FROM recepten_book_access a JOIN recepten_users u ON u.id = a.viewer_id WHERE a.owner_id = ? ORDER BY u.name');
        $st->execute([$u['id']]);
        $people = $st->fetchAll(); $vis = $u['book_vis'];
        if ($vis === 'brigade' && empty(body()['brigade'])) {   // een oudere app kent deze keuze niet: laat zien wie er nu mag kijken
            $vis = 'some';
            $st = db()->prepare('SELECT u.id, u.name FROM recepten_contacts c JOIN recepten_users u ON u.id = c.contact_id WHERE c.user_id = ? ORDER BY u.name');
            $st->execute([$u['id']]);
            $people = $st->fetchAll();
        }
        out(['visibility' => $vis, 'brigade' => true, 'accept' => (bool) $u['accept_send'],
             'connectMail' => (bool) $u['connect_mail'], 'people' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name']], $people)]);
    }

    case 'share_set': {
        $u = require_user();
        $b = body();
        $vis = in_array($b['visibility'] ?? '', ['none', 'some', 'all', 'brigade'], true) ? $b['visibility'] : $u['book_vis'];
        $people = isset($b['people']) && is_array($b['people']);
        if ($people && $vis === 'brigade') $vis = 'some';   // een oudere app liet de hele brigade zien als losse mensen, en daar is nu iets in gewijzigd
        $told = isset($b['visibility']) || $people || !empty($b['told']) ? 1 : (int) $u['share_told'];
        $accept = array_key_exists('accept', $b) ? (!empty($b['accept']) ? 1 : 0) : (int) $u['accept_send'];
        $mail = array_key_exists('connectMail', $b) ? (!empty($b['connectMail']) ? 1 : 0) : (int) $u['connect_mail'];   // mail bij een verzoek om een connectie
        db()->prepare('UPDATE recepten_users SET book_vis = ?, accept_send = ?, connect_mail = ?, share_told = ? WHERE id = ?')->execute([$vis, $accept, $mail, $told, $u['id']]);
        if ($people) {
            db()->prepare('DELETE FROM recepten_book_access WHERE owner_id = ?')->execute([$u['id']]);
            $ins = db()->prepare('INSERT IGNORE INTO recepten_book_access (owner_id, viewer_id) VALUES (?, ?)');
            // Alleen mensen die je kent: anders kon je met een los nummer iemands naam opvragen
            foreach (array_intersect(array_map('intval', array_filter($b['people'], 'is_scalar')), contact_ids($u)) as $pid) $ins->execute([$u['id'], $pid]);
        }
        out(['ok' => true]);
    }

    // Andere gebruikers (voor versturen en kiezen met wie je deelt), met de 3 met wie je het meest deelt
    case 'people': {
        $u = require_user();
        // Alleen mensen die je al kent. Namen van andere accounts gaan nooit mee.
        $ids = contact_ids($u);
        $people = [];
        if ($ids) {
            $st = db()->prepare('SELECT id, name, accept_send, is_test FROM recepten_users WHERE id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY name');
            $st->execute($ids);
            $people = array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'accept' => (bool) $r['accept_send']]
                + ($r['is_test'] ? ['test' => true] : []), $st->fetchAll());   // testaccounts: alleen bij de beheerder
        }
        $st = db()->prepare('SELECT to_id AS id, COUNT(*) AS n FROM recepten_sends WHERE from_id = ? GROUP BY to_id');
        $st->execute([$u['id']]);
        $score = [];
        foreach ($st->fetchAll() as $r) $score[(int) $r['id']] = (int) $r['n'];
        $st = db()->prepare('SELECT viewer_id FROM recepten_book_access WHERE owner_id = ?');
        $st->execute([$u['id']]);
        foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $id) $score[(int) $id] = ($score[(int) $id] ?? 0) + 1;
        arsort($score);
        // invites en connect: deze server kent uitnodigingen en verzoeken (een oudere niet; dan laat de app die knoppen weg)
        out(['people' => $people, 'top' => array_slice(array_values(array_intersect(array_keys($score), $ids)), 0, 3), 'invites' => true, 'connect' => true]);
    }

    // Iemand vragen met een e-mailadres. Het antwoord is altijd hetzelfde, ook als het adres geen account heeft, jullie al een connectie hebben
    // of diegene je eerder weigerde: anders kun je daar iets uit aflezen. Daarom hier ook niets opzoeken over dat adres.
    case 'connect_ask': {
        $u = require_user();
        $email = clean_email(is_string(body()['email'] ?? null) ? body()['email'] : '');
        if ($email === strtolower((string) ($u['email'] ?? ''))) fail(400, L('Dit is je eigen e-mailadres.'));
        day_limit('ask', $u, ASKS_PER_DAY, 'Je hebt vandaag al veel mensen uitgenodigd. Probeer het morgen nog eens.');
        $st = db()->prepare('SELECT COUNT(*) FROM recepten_asks WHERE from_id = ? AND email <> ? AND until_at > ?');
        $st->execute([$u['id'], $email, now_ms()]);
        if ((int) $st->fetchColumn() >= ASKS_OPEN) fail(400, L('Je hebt al 20 uitnodigingen openstaan. Trek er eerst een paar in.'));
        // Staat het verzoek er al, dan verandert er niets; alleen een verlopen verzoek begint opnieuw (until_at als laatste: de rest kijkt ernaar)
        db()->prepare('INSERT INTO recepten_asks (from_id, email, asked_at, until_at) VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE told = IF(until_at > VALUES(asked_at), told, 0), asked_at = IF(until_at > VALUES(asked_at), asked_at, VALUES(asked_at)), until_at = IF(until_at > VALUES(asked_at), until_at, VALUES(until_at))')
            ->execute([$u['id'], $email, now_ms(), now_ms() + ASK_DAYS * 86400 * 1000]);
        out(['ok' => true]);
    }
    // in: verzoeken aan mij. out: wat ik zelf vroeg, alleen het adres dat ik typte. links: hoeveel links of codes van mij nog werken.
    // email: heb ik een bevestigd e-mailadres? Zonder kunnen anderen mij alleen met een link of code vragen.
    case 'connect_list': {
        $u = always_brigade(require_user());
        $st = db()->prepare('SELECT id, email, asked_at, until_at FROM recepten_asks WHERE from_id = ? AND until_at > ? ORDER BY asked_at DESC, id DESC');
        $st->execute([$u['id'], now_ms()]);
        $out = array_map(fn($r) => ['id' => (int) $r['id'], 'email' => $r['email'], 'at' => (int) $r['asked_at'], 'until' => (int) $r['until_at']], $st->fetchAll());
        $st = db()->prepare('SELECT COUNT(*) FROM recepten_invites WHERE user_id = ? AND list_id IS NULL AND uses < max_uses AND expires_at > ?');
        $st->execute([$u['id'], now_ms()]);
        $links = (int) $st->fetchColumn();
        $st = db()->prepare('SELECT 1 FROM recepten_contacts WHERE user_id = ? LIMIT 1');
        $st->execute([$u['id']]);
        $known = (bool) $st->fetchColumn();   // zonder brigade valt er nog niets te vertellen
        out(['in' => connect_in($u), 'out' => $out, 'links' => $links, 'email' => !empty($u['email']) && $u['email_verified'],
            'vis' => $u['book_vis'], 'tellShare' => $u['book_vis'] === 'brigade' && !$u['share_told'] && $known]);   // tellShare: één keer vertellen dat de brigade nu meekijkt
    }
    // Accepteren of weigeren. Weigeren hoort de vrager niet: het verzoek blijft bij hem gewoon staan tot het verloopt.
    case 'connect_answer': {
        $u = require_user(); $pdo = db(); $id = (int) (is_scalar(body()['id'] ?? null) ? body()['id'] : 0); $yes = body()['yes'] ?? null;
        if (!is_bool($yes)) fail(400, 'Ongeldige gegevens.');
        $gone = L('Deze uitnodiging is er niet meer.');
        $find = fn() => array_values(array_filter(connect_in($u), fn($r) => $r['id'] === $id))[0] ?? null;
        $st = $pdo->prepare('SELECT from_id FROM recepten_asks WHERE id = ?');
        $st->execute([$id]);
        $from = (int) $st->fetchColumn();
        if (!$from || !$find()) fail(410, $gone);
        $pdo->beginTransaction();
        $rows = connect_lock($pdo, (int) $u['id'], $from);
        // Nog eens kijken nu het slot er is: misschien is het verzoek net ingetrokken of op een ander toestel al beantwoord
        $st = $pdo->prepare('SELECT id FROM recepten_asks WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        $u = $rows[(int) $u['id']] ?? $u;
        if (count($rows) !== 2 || !$st->fetchColumn() || !$find()) { $pdo->rollBack(); fail(410, $gone); }
        if (!$yes) {
            connect_block($pdo, (int) $u['id'], $from);
            connect_drop($pdo, (int) $u['id'], $rows[$from]);
            $pdo->commit();
            out(['ok' => true]);
        }
        connect_make($pdo, $u, $rows[$from]);
        $pdo->commit();
        out(['ok' => true, 'id' => $from, 'name' => $rows[$from]['name']]);
    }
    // Eigen verzoek intrekken, of alle links en codes die nog werken (niet die van een boodschappenlijst)
    case 'connect_cancel': {
        $u = require_user();
        if (!empty(body()['links'])) db()->prepare('UPDATE recepten_invites SET expires_at = ? WHERE user_id = ? AND list_id IS NULL AND expires_at > ?')->execute([now_ms() - 1, $u['id'], now_ms() - 1]);
        else db()->prepare('DELETE FROM recepten_asks WHERE id = ? AND from_id = ?')->execute([(int) (is_scalar(body()['id'] ?? null) ? body()['id'] : 0), $u['id']]);
        out(['ok' => true]);
    }

    // Uitnodiging maken: een code voor in een link of om over te typen. Alleen de hash wordt bewaard.
    case 'invite_create': {
        $u = require_user();
        $pdo = db();
        clean_invites();
        // Voor een gedeelde boodschappenlijst: alleen de maker nodigt uit, en zo'n uitnodiging werkt voor één persoon
        $list = null;
        if (isset(body()['list'])) {
            $list = samen_id(body()['list']);
            $st = $pdo->prepare('SELECT l.id, (SELECT COUNT(*) FROM recepten_samen_members m WHERE m.list_id = l.id AND m.removed = 0) AS n FROM recepten_samen_lists l WHERE l.id = ? AND l.owner_id = ?');
            $st->execute([$list, $u['id']]);
            $l = $st->fetch();
            if (!$l) fail(403, L('Alleen wie de lijst heeft gemaakt, kan mensen uitnodigen.'));
            if (omg_has_list($list)) fail(400, L('Deze lijst hoort bij samen plannen. Mensen vragen doe je daar.'));
            if ((int) $l['n'] >= SAMEN_MEMBERS) fail(400, L('Een lijst kun je met hooguit 10 mensen gebruiken.'));
        }
        $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_invites WHERE user_id = ? AND created_at > ?');
        $st->execute([$u['id'], now_ms() - 86400 * 1000]);
        if ((int) $st->fetchColumn() >= 20) fail(429, L('Je hebt vandaag al veel uitnodigingen gemaakt. Probeer het morgen nog eens.'));
        $abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // zonder tekens die op elkaar lijken (I, L, O, 0 en 1)
        $code = '';
        for ($i = 0; $i < 10; $i++) $code .= $abc[random_int(0, strlen($abc) - 1)];
        $exp = now_ms() + 7 * 86400 * 1000;
        $uses = $list || !empty(body()['one']) ? 1 : 10;   // one: een nieuwe app. Een oudere app zegt er zelf bij dat de code voor 10 mensen is.
        $pdo->prepare('INSERT INTO recepten_invites (code_hash, user_id, max_uses, created_at, expires_at, list_id) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([hash('sha256', $code), $u['id'], $uses, now_ms(), $exp, $list]);
        out(['code' => $code, 'expires' => $exp, 'uses' => $uses]);
    }
    // Wie nodigt mij uit? Ook zonder inloggen; geeft alleen de naam.
    case 'invite_info': {
        $i = find_invite(clean_invite_code(body()['code'] ?? ''));
        if (!$i || (int) $i['uses'] >= (int) $i['max_uses']) invite_invalid();
        $list = null;
        if ($i['list_id']) {
            $st = db()->prepare('SELECT name, emoji FROM recepten_samen_lists WHERE id = ?');
            $st->execute([$i['list_id']]);
            $list = $st->fetch() ?: invite_invalid();
        }
        out(['name' => $i['name']] + ($list ? ['list' => $list] : []));
    }
    case 'invite_accept': {
        $u = require_user();
        $pdo = db();
        $code = clean_invite_code(body()['code'] ?? '');
        $i = find_invite($code);
        if (!$i) invite_invalid();
        if ((int) $i['user_id'] === (int) $u['id']) fail(400, L('Dit is je eigen uitnodiging. Stuur hem naar iemand anders.'));
        $pdo->beginTransaction();   // eerst de twee mensen op slot, dan de uitnodiging, tot de telling klopt
        $rows = connect_lock($pdo, (int) $u['id'], (int) $i['user_id']);
        $i = find_invite($code, true);
        if (!$i || count($rows) !== 2) invite_invalid();
        // Heeft de uitnodiger jou daarna geweigerd of verwijderd, dan werkt een oude code niet meer
        $st = $pdo->prepare('SELECT 1 FROM recepten_blocks WHERE user_id = ? AND from_id = ? AND at >= ? AND until_at > ?');
        $st->execute([$i['user_id'], $u['id'], $i['created_at'], now_ms()]);
        if ($st->fetchColumn()) invite_invalid();
        $st = $pdo->prepare('SELECT 1 FROM recepten_contacts WHERE user_id = ? AND contact_id = ?');
        $st->execute([$u['id'], $i['user_id']]);
        $known = (bool) $st->fetchColumn();
        $used = (int) $i['uses'] >= (int) $i['max_uses'];
        // Uitnodiging voor een lijst: ook meedoen met die lijst (wie al meedoet, verandert niets)
        $joined = 0;
        if ($i['list_id']) {
            $st = $pdo->prepare('SELECT id FROM recepten_samen_lists WHERE id = ? FOR UPDATE');
            $st->execute([$i['list_id']]);
            if (!$st->fetchColumn()) invite_invalid();
            $st = $pdo->prepare('SELECT removed FROM recepten_samen_members WHERE list_id = ? AND user_id = ?');
            $st->execute([$i['list_id'], $u['id']]);
            $member = $st->fetchColumn();
            if ($member === false || (int) $member === 1) {
                if ($used || omg_has_list($i['list_id'])) invite_invalid();
                $st = $pdo->prepare('SELECT (SELECT COUNT(*) FROM recepten_samen_members WHERE list_id = ? AND removed = 0) AS people, (SELECT COUNT(*) FROM recepten_samen_members WHERE user_id = ? AND removed = 0) AS lists');
                $st->execute([$i['list_id'], $u['id']]);
                $n = $st->fetch();
                if ((int) $n['people'] >= SAMEN_MEMBERS) { $pdo->rollBack(); fail(400, L('Een lijst kun je met hooguit 10 mensen gebruiken.')); }
                if ((int) $n['lists'] >= SAMEN_LISTS) { $pdo->rollBack(); fail(400, L('Je doet al mee met 20 gedeelde lijsten.')); }
                $pdo->prepare('REPLACE INTO recepten_samen_members (list_id, user_id, joined_at, removed) VALUES (?, ?, ?, 0)')->execute([$i['list_id'], $u['id'], now_ms()]);
                $joined = 1;
            }
        }
        if (!$known) {
            if ($used && !$i['list_id']) invite_invalid();
            $new = connect_make($pdo, $rows[(int) $u['id']], $rows[(int) $i['user_id']]);
        }
        if ($i['list_id'] ? $joined : !empty($new)) $pdo->prepare('UPDATE recepten_invites SET uses = uses + 1 WHERE code_hash = ?')->execute([$i['code_hash']]);
        $pdo->commit();
        out(['id' => (int) $i['user_id'], 'name' => $i['name'], 'known' => $known] + ($i['list_id'] ? ['list' => $i['list_id']] : []));
    }
    // Iemand uit je mensen halen: jullie zien elkaars naam en recepten dan niet meer (behalve wat iemand met iedereen deelt)
    case 'contact_remove': {
        $u = require_user();
        $id = (int) (body()['id'] ?? 0);
        $pdo = db();
        $pdo->beginTransaction();   // tegelijk met accepteren: altijd de hele connectie of geen
        $rows = connect_lock($pdo, (int) $u['id'], $id);
        $st = $pdo->prepare('DELETE FROM recepten_contacts WHERE (user_id = ? AND contact_id = ?) OR (user_id = ? AND contact_id = ?)');
        $st->execute([$u['id'], $id, $id, $u['id']]);
        if ($st->rowCount()) { connect_block($pdo, (int) $u['id'], $id); connect_drop($pdo, (int) $u['id'], $rows[$id] ?? []); }
        $pdo->prepare('DELETE FROM recepten_book_access WHERE (owner_id = ? AND viewer_id = ?) OR (owner_id = ? AND viewer_id = ?)')->execute([$u['id'], $id, $id, $u['id']]);
        // Een open vraag om samen te plannen vervalt ook. Doen jullie al samen mee, dan blijft dat zo: stoppen is een eigen keuze.
        $pdo->prepare('DELETE FROM recepten_omg_members WHERE state = 0 AND ((user_id = ? AND by_id = ?) OR (user_id = ? AND by_id = ?))')->execute([$u['id'], $id, $id, $u['id']]);
        // Openstaande uitnodigingen vervallen, anders komt diegene met dezelfde code zo weer terug
        $pdo->prepare('UPDATE recepten_invites SET expires_at = ? WHERE user_id = ? AND expires_at > ?')->execute([now_ms() - 1, $u['id'], now_ms() - 1]);
        $pdo->commit();
        out(['ok' => true]);
    }

    // Gedeelde boodschappenlijst maken. De app kiest het id: komt het verzoek dubbel aan, dan blijft het één lijst.
    case 'samen_create': {
        $u = require_user();
        $b = body(); $id = samen_id($b['id'] ?? ''); $pdo = db();
        if ($id === '') fail(400, 'Ongeldige gegevens.');
        if (!samen_allowed($u)) fail(403, L('Samen boodschappen doen is nog in de proeffase.'));
        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_samen_members WHERE user_id = ? AND removed = 0 AND list_id <> ?');
        $st->execute([$u['id'], $id]);
        if ((int) $st->fetchColumn() >= SAMEN_LISTS) { $pdo->rollBack(); fail(400, L('Je doet al mee met 20 gedeelde lijsten.')); }
        $look = samen_look($b);
        $st = $pdo->prepare('INSERT IGNORE INTO recepten_samen_lists (id, owner_id, name, emoji, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $st->execute([$id, $u['id'], $look['name'], $look['emoji'], $look['color'], now_ms(), now_ms()]);
        if ($st->rowCount()) $pdo->prepare('INSERT INTO recepten_samen_members (list_id, user_id, joined_at) VALUES (?, ?, ?)')->execute([$id, $u['id'], now_ms()]);
        $l = samen_lock($pdo, $id, (int) $u['id']);
        if (!$l) { $pdo->rollBack(); fail(409, 'Deze lijst bestaat al.'); }
        $pdo->commit();
        out(['ok' => true, 'id' => $id]);
    }

    // Wijzigingen brengen en halen, voor alle gedeelde lijsten tegelijk
    case 'samen_sync': {
        $u = require_user();
        $pdo = db(); $want = [];
        foreach (array_slice(is_array(body()['lists'] ?? null) ? body()['lists'] : [], 0, 30) as $w) if (is_array($w) && ($id = samen_id($w['id'] ?? '')) !== '') $want[$id] = $w;
        $st = $pdo->prepare('SELECT m.list_id, m.removed, l.name FROM recepten_samen_members m JOIN recepten_samen_lists l ON l.id = m.list_id WHERE m.user_id = ?');
        $st->execute([$u['id']]);
        $lists = []; $removed = [];
        foreach ($st->fetchAll() as $m) {
            if ($m['removed']) { $removed[] = ['id' => $m['list_id'], 'name' => $m['name']]; continue; }
            $w = $want[$m['list_id']] ?? [];
            $dev = is_string($w['dev'] ?? null) && preg_match('/^[a-z0-9]{8,16}$/', $w['dev']) ? $w['dev'] : '';
            $ops = $dev !== '' && is_array($w['ops'] ?? null) ? array_slice($w['ops'], 0, 300) : [];
            $fits = true;
            $pdo->beginTransaction();   // de lijst op slot als er iets verandert; anders lezen we één moment
            if ($ops) {
                $l = samen_lock($pdo, $m['list_id'], (int) $u['id']);
                if ($l) $fits = samen_ops($pdo, $l, (int) $u['id'], $dev, $ops);
            } else {
                $s2 = $pdo->prepare('SELECT * FROM recepten_samen_lists WHERE id = ?');
                $s2->execute([$m['list_id']]);
                $l = $s2->fetch();
            }
            if ($l) $lists[] = samen_state($pdo, $l, (int) $u['id'], $dev, max(0, (int) ($w['rev'] ?? 0))) + ($fits ? [] : ['toomany' => true]);
            $pdo->commit();
        }
        out(['lists' => $lists, 'removed' => $removed, 'can' => samen_allowed($u)]);
    }

    // Stoppen met een lijst, of (alleen de maker) iemand anders weghalen
    case 'samen_leave': {
        $u = require_user();
        $id = samen_id(body()['list'] ?? ''); $who = (int) (body()['user'] ?? $u['id']); $pdo = db();
        if (omg_owns_list($id, (int) $u['id'])) fail(400, L('Deze lijst hoort bij samen plannen. Stoppen doe je daar.'));
        $pdo->beginTransaction();
        $l = samen_lock($pdo, $id, (int) $u['id']);
        if ($l && $who !== (int) $u['id']) {
            if ((int) $l['owner_id'] !== (int) $u['id']) { $pdo->rollBack(); fail(403, L('Alleen wie de lijst heeft gemaakt, kan iemand weghalen.')); }
            // Eerst een streepje: het toestel van diegene maakt er dan een eigen lijstje van
            $pdo->prepare('UPDATE recepten_samen_members SET removed = 1 WHERE list_id = ? AND user_id = ?')->execute([$id, $who]);
            $pdo->prepare('UPDATE recepten_invites SET expires_at = ? WHERE list_id = ? AND expires_at > ?')->execute([now_ms() - 1, $id, now_ms() - 1]);
        } elseif ($l) samen_leave($pdo, $id, (int) $u['id']);
        $pdo->commit();
        out(['ok' => true]);
    }
    // Weggehaald door de maker: het eerste toestel dat dit vraagt, bewaart de boodschappen als eigen lijstje
    case 'samen_keep': {
        $u = require_user();
        $id = samen_id(body()['list'] ?? ''); $pdo = db();
        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT 1 FROM recepten_samen_members WHERE list_id = ? AND user_id = ? AND removed = 1 FOR UPDATE');
        $st->execute([$id, $u['id']]);
        $mine = (bool) $st->fetchColumn();
        if ($mine) samen_leave($pdo, $id, (int) $u['id']);
        $pdo->commit();
        out(['ok' => $mine]);
    }

    /* ---------- Samen plannen ---------- */
    // Beginnen. De app kiest het id: komt het verzoek dubbel aan, dan blijft het één omgeving.
    case 'omg_create': {
        $u = require_user();
        $id = samen_id(body()['id'] ?? ''); $pdo = db();
        if ($id === '') fail(400, 'Ongeldige gegevens.');
        if (!omg_allowed($u)) fail(403, L('Samen plannen is nog in de proeffase.'));
        omg_guard();
        $pdo->beginTransaction();
        omg_lock_user($pdo, (int) $u['id']);
        $cur = omg_of($pdo, (int) $u['id']);
        if ($cur !== '' && $cur !== $id) omg_abort($pdo, 409, 'Je plant al samen met iemand. Stop daar eerst mee.');
        if ($cur === '') {
            $st = $pdo->prepare('SELECT 1 FROM recepten_omg_members WHERE env_id = ?');
            $st->execute([$id]);
            if ($st->fetchColumn()) omg_abort($pdo, 409, 'Je plant al samen met iemand. Stop daar eerst mee.');
            $pdo->prepare('INSERT INTO recepten_omg (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')->execute([$id, $u['id'], samen_text(body()['name'] ?? '', 40), now_ms(), now_ms()]);
            $pdo->prepare('INSERT INTO recepten_omg_members (env_id, user_id, state, by_id, since) VALUES (?, ?, 1, ?, ?)')->execute([$id, $u['id'], $u['id'], now_ms()]);
        }
        $pdo->commit();
        out(['ok' => true, 'id' => $id]);
    }
    // Iemand vragen: alleen de Chef-kok en de Sous-chefs, en alleen mensen die je kent en die recepten ontvangen
    case 'omg_invite': {
        $u = require_user(); $pdo = db();
        $ids = array_values(array_intersect(array_unique(array_map('intval', array_filter(is_array(body()['users'] ?? null) ? body()['users'] : [], 'is_scalar'))), contact_ids($u)));
        if (!$ids) fail(400, L('Kies iemand uit je brigade.'));
        day_limit('omg', $u, 20, 'Je hebt vandaag al veel uitnodigingen gemaakt. Probeer het morgen nog eens.');
        $e = omg_begin($pdo, $u);
        if (!in_array(omg_role($pdo, $e, (int) $u['id']), ['chef', 'sous'], true)) omg_abort($pdo, 403, 'Alleen de Chef-kok en een Sous-chef kunnen iemand vragen.');
        $asked = [];
        foreach ($ids as $id) {
            if ($id === (int) $u['id']) continue;
            $st = $pdo->prepare('SELECT u.name, u.accept_send, m.state FROM recepten_users u LEFT JOIN recepten_omg_members m ON m.user_id = u.id AND m.env_id = ? WHERE u.id = ?');
            $st->execute([$e['id'], $id]);
            $p = $st->fetch();
            if (!$p || !$p['accept_send'] || ($p['state'] !== null && (int) $p['state'] < 2)) continue;
            $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_omg_members WHERE env_id = ? AND state < 2');
            $st->execute([$e['id']]);
            if ((int) $st->fetchColumn() >= OMG_MEMBERS) omg_abort($pdo, 400, 'Je kunt met hooguit 6 mensen samen plannen.');
            $pdo->prepare('REPLACE INTO recepten_omg_members (env_id, user_id, state, by_id, since) VALUES (?, ?, 0, ?, ?)')->execute([$e['id'], $id, $u['id'], now_ms()]);
            $asked[] = $p['name'];
        }
        $pdo->commit();
        out(['ok' => true, 'asked' => $asked]);
    }
    // Antwoord op zo'n vraag. Doe je al ergens anders mee, dan moet je daar eerst stoppen: nooit vanzelf overstappen.
    case 'omg_answer': {
        $u = require_user(); $pdo = db(); $id = samen_id(body()['id'] ?? ''); $yes = !empty(body()['yes']);
        omg_guard();
        $pdo->beginTransaction();
        omg_lock_user($pdo, (int) $u['id']);
        $st = $pdo->prepare('SELECT * FROM recepten_omg WHERE id = ? FOR UPDATE');
        $st->execute([$id]);
        $e = $st->fetch();
        $st = $pdo->prepare('SELECT state, by_id FROM recepten_omg_members WHERE env_id = ? AND user_id = ?');
        $st->execute([$id, $u['id']]);
        $m = $st->fetch();
        $state = $m ? $m['state'] : false;
        if ($e && $state !== false && (int) $state === 1) { $pdo->commit(); out(['ok' => true, 'id' => $id]); }   // het antwoord kwam dubbel aan
        if (!$yes) { $pdo->prepare('DELETE FROM recepten_omg_members WHERE env_id = ? AND user_id = ? AND state = 0')->execute([$id, $u['id']]); $pdo->commit(); out(['ok' => true]); }
        if (!$e || $state === false || (int) $state !== 0 || !connected((int) $u['id'], (int) $m['by_id'])) omg_abort($pdo, 410, 'Deze uitnodiging is er niet meer.');
        if (omg_of($pdo, (int) $u['id']) !== '') omg_abort($pdo, 409, 'Je plant al samen met iemand. Stop daar eerst mee.');
        $pdo->prepare('UPDATE recepten_omg_members SET state = 1, since = ? WHERE env_id = ? AND user_id = ?')->execute([now_ms(), $id, $u['id']]);
        omg_list($pdo, $e);
        omg_bump($pdo, $e);
        $pdo->commit();
        out(['ok' => true, 'id' => $id]);
    }
    // Stoppen, iemand weghalen of een vraag intrekken. De Chef-kok mag iedereen weghalen, een Sous-chef alleen een Apprenti.
    case 'omg_leave': {
        $u = require_user(); $pdo = db(); $who = (int) (body()['user'] ?? $u['id']);
        $e = omg_begin($pdo, $u);
        if (isset(body()['id']) && $e['id'] !== samen_id(body()['id'])) omg_abort($pdo, 403, 'Je doet niet mee met samen plannen.');
        if ($who !== (int) $u['id']) {
            $role = omg_role($pdo, $e, (int) $u['id']);
            if (!in_array($role, ['chef', 'sous'], true)) omg_abort($pdo, 403, 'Alleen de Chef-kok en een Sous-chef kunnen iemand weghalen.');
            if ($role === 'sous' && in_array(omg_role($pdo, $e, $who), ['chef', 'sous'], true)) omg_abort($pdo, 403, 'Een Sous-chef kan alleen een Apprenti weghalen.');
        }
        $st = $pdo->prepare('SELECT state FROM recepten_omg_members WHERE env_id = ? AND user_id = ?');
        $st->execute([$e['id'], $who]);
        $state = $st->fetchColumn();
        if ($state !== false && (int) $state === 0) $pdo->prepare('DELETE FROM recepten_omg_members WHERE env_id = ? AND user_id = ?')->execute([$e['id'], $who]);
        elseif ($state !== false && (int) $state === 1) omg_leave($pdo, $e, $who, (int) $u['id']);
        $pdo->commit();
        out(['ok' => true]);
    }
    // Iemand Sous-chef maken (Chef-kok en Sous-chefs), of weer Apprenti (alleen de Chef-kok, of jezelf). De Chef-kok blijft altijd Chef-kok.
    case 'omg_sous': {
        $u = require_user(); $pdo = db(); $who = (int) (body()['user'] ?? 0); $on = !empty(body()['on']);
        $e = omg_begin($pdo, $u);
        if ($e['id'] !== samen_id(body()['id'] ?? '')) omg_abort($pdo, 403, 'Je doet niet mee met samen plannen.');
        $role = omg_role($pdo, $e, (int) $u['id']); $now = omg_role($pdo, $e, $who);
        if ($on ? !in_array($role, ['chef', 'sous'], true) : ($role !== 'chef' && $who !== (int) $u['id'])) omg_abort($pdo, 403, $on ? 'Alleen de Chef-kok en een Sous-chef kunnen iemand Sous-chef maken.' : 'Alleen de Chef-kok kan dit veranderen.');
        if ($now === 'chef') omg_abort($pdo, 400, 'De Chef-kok blijft Chef-kok.');
        if (!in_array($now, ['sous', 'apprenti'], true)) omg_abort($pdo, 400, 'Deze persoon doet niet mee.');
        if ($now !== ($on ? 'sous' : 'apprenti')) {   // een dubbel verzoek verandert niets
            $pdo->prepare('UPDATE recepten_omg_members SET sous = ? WHERE env_id = ? AND user_id = ?')->execute([$on ? 1 : 0, $e['id'], $who]);
            omg_bump($pdo, $e);
        }
        $pdo->commit();
        out(['ok' => true]);
    }
    case 'omg_name': {
        $u = require_user(); $pdo = db(); $name = samen_text(body()['name'] ?? '', 40);
        $e = omg_begin($pdo, $u);
        // De boodschappenlijst heet mee, zolang niemand die een eigen naam gaf
        if ($e['list_id']) $pdo->prepare('UPDATE recepten_samen_lists SET name = ? WHERE id = ? AND name = ?')->execute([$name ?: 'Boodschappen', $e['list_id'], $e['name'] ?: 'Boodschappen']);
        $pdo->prepare('UPDATE recepten_omg SET name = ? WHERE id = ?')->execute([$name, $e['id']]);
        omg_bump($pdo, $e);
        $pdo->commit();
        out(['ok' => true, 'name' => $name]);
    }
    // Wat is er nieuw na volgnummer rev?
    case 'omg_sync': {
        $u = require_user(); $pdo = db(); $uid = (int) $u['id'];
        $out = ['api' => 1, 'can' => omg_allowed($u), 'env' => null, 'invited' => [], 'removed' => []];
        if (omg_kv('omg_uit')) out($out + ['off' => true]);
        $pdo->beginTransaction();   // alles van één moment
        $st = $pdo->prepare('SELECT m.env_id, m.state, m.by_id, m.since, u.name AS by_name, e.name FROM recepten_omg_members m LEFT JOIN recepten_omg e ON e.id = m.env_id LEFT JOIN recepten_users u ON u.id = m.by_id WHERE m.user_id = ? AND (m.state < 2 OR m.since > ?) ORDER BY m.since');
        $st->execute([$uid, now_ms() - 90 * 86400 * 1000]);
        $cur = '';
        foreach ($st->fetchAll() as $m) {
            if ((int) $m['state'] === 1) $cur = $m['env_id'];
            elseif ((int) $m['state'] === 2) $out['removed'][] = ['id' => $m['env_id'], 'at' => (int) $m['since'], 'self' => (int) $m['by_id'] === $uid, 'by' => (string) $m['by_name']];
            else {
                $s2 = $pdo->prepare('SELECT soort, COUNT(*) AS n FROM recepten_omg_docs WHERE env_id = ? AND deleted = 0 GROUP BY soort');
                $s2->execute([$m['env_id']]);
                $n = array_map('intval', array_column($s2->fetchAll(), 'n', 'soort'));
                $out['invited'][] = ['id' => $m['env_id'], 'name' => (string) $m['name'], 'by' => (string) $m['by_name'], 'weeks' => $n['week'] ?? 0, 'diners' => $n['diner'] ?? 0,
                    'members' => array_column(array_filter(omg_members($pdo, $m['env_id']), fn($x) => empty($x['asked'])), 'name')];
            }
        }
        if ($cur !== '') {
            $st = $pdo->prepare('SELECT * FROM recepten_omg WHERE id = ?');
            $st->execute([$cur]);
            $e = $st->fetch();
            if (!$e) omg_abort($pdo, 503, 'Samen plannen staat even uit. Je wijzigingen blijven op dit toestel bewaard.');   // er wordt net een back-up teruggezet
            $since = samen_id(body()['id'] ?? '') === $cur ? max(0, (int) (body()['rev'] ?? 0)) : 0;
            $full = $since === 0 || $since > (int) $e['rev'];   // na het terugzetten van een back-up van de server kan rev lager zijn
            $new = $full && empty(body()['all']) && empty(body()['rev']);   // een nieuw toestel hoeft niet te weten wat allang weg is
            if ($full) $since = 0;
            $st = $pdo->prepare('SELECT * FROM recepten_omg_docs WHERE env_id = ? AND rev > ?' . ($new ? " AND data <> ''" : '') . ' ORDER BY rev LIMIT 101');
            $st->execute([$cur, $since]);
            $docs = $st->fetchAll();
            $more = count($docs) > 100;
            if ($more) array_pop($docs);
            $upto = $more ? (int) end($docs)['rev'] : (int) $e['rev'];
            $st = $pdo->prepare('SELECT r, owner_id, src, soort, title, v FROM recepten_omg_recipes WHERE env_id = ? AND rev > ? AND rev <= ? AND (owner_id = ? OR r IN (SELECT r FROM recepten_omg_uses WHERE env_id = ?))');
            $st->execute([$cur, $since, $upto, $uid, $cur]);   // van een ander alleen wat ergens in staat
            $out['env'] = ['id' => $cur, 'rev' => $upto, 'name' => $e['name'], 'owner' => (int) $e['owner_id'], 'list' => $e['list_id'], 'members' => omg_members($pdo, $cur)] + ($full ? ['full' => true] : []) + ($more ? ['more' => true] : []);
            // Controlegetal over wat er nu staat: klopt het niet met het toestel (bijvoorbeeld na het terugzetten van een back-up), dan vraagt de app alles opnieuw
            $st2 = $pdo->prepare('SELECT COUNT(*) AS n, COALESCE(SUM(rev), 0) AS s FROM recepten_omg_docs WHERE env_id = ? AND deleted = 0');
            $st2->execute([$cur]);
            $c = $st2->fetch();
            $out['env']['check'] = $c['n'] . ':' . $c['s'];
            $out['docs'] = array_map('omg_doc_out', $docs);
            $out['recipes'] = array_map(fn($r) => ['r' => $r['r'], 'soort' => $r['soort'], 'title' => $r['title'], 'v' => (int) $r['v']] + ((int) $r['owner_id'] === $uid ? ['src' => $r['src']] : ['by' => (int) $r['owner_id']]), $st->fetchAll());
        }
        $pdo->commit();
        out($out);
    }
    // Een week of diner bewaren
    case 'omg_put': {
        $u = require_user(); $pdo = db(); $b = body();
        $id = samen_id($b['doc'] ?? ''); $soort = in_array($b['soort'] ?? '', ['week', 'diner'], true) ? $b['soort'] : '';
        $c = $id !== '' && $soort !== '' ? omg_clean($soort, $b['data'] ?? null) : null;
        if (!$c) fail(400, 'Ongeldige gegevens.');
        [$data, $ends, $uses] = $c;
        $e = omg_begin($pdo, $u);
        if (isset($b['id']) && $e['id'] !== samen_id($b['id'])) omg_abort($pdo, 403, 'Je doet niet mee met samen plannen.');
        $old = omg_doc($pdo, $e['id'], $id); $rev = (int) ($b['rev'] ?? 0);
        if ($old && $old['soort'] !== $soort) omg_abort($pdo, 400, 'Ongeldige gegevens.');
        if ($old && $old['deleted']) { $pdo->commit(); out(['gone' => true, 'doc' => omg_doc_out($old)]); }
        if (!$old && $rev > 0) { $pdo->commit(); out(['gone' => true]); }
        if ($old && (int) $old['rev'] !== $rev) { $pdo->commit(); out(['conflict' => true, 'doc' => omg_doc_out($old)]); }
        $json = omg_json($data);
        if ($old && $old['data'] === $json) { $pdo->commit(); out(['ok' => true, 'rev' => $rev]); }
        $have = [];
        if ($uses) {
            $st = $pdo->prepare('SELECT r FROM recepten_omg_recipes WHERE env_id = ? AND r IN (' . implode(',', array_fill(0, count($uses), '?')) . ')');
            $st->execute([$e['id'], ...$uses]);
            $have = $st->fetchAll(PDO::FETCH_COLUMN);
        }
        if ($need = array_values(array_diff($uses, $have))) { $pdo->commit(); out(['need' => $need]); }
        if (!$old) {
            $st = $pdo->prepare('SELECT COUNT(*) FROM recepten_omg_docs WHERE env_id = ? AND deleted = 0');
            $st->execute([$e['id']]);
            if ((int) $st->fetchColumn() >= OMG_DOCS) omg_abort($pdo, 400, 'Er staan al 400 weken en diners in jullie omgeving. Verwijder eerst een paar oude.');
        }
        $new = omg_bump($pdo, $e);
        // Staat een recept nu voor het eerst ergens in, dan krijgen de anderen het vanaf nu te zien
        if ($uses) $pdo->prepare('UPDATE recepten_omg_recipes SET rev = ? WHERE env_id = ? AND r IN (' . implode(',', array_fill(0, count($uses), '?')) . ') AND r NOT IN (SELECT r FROM recepten_omg_uses WHERE env_id = ?)')->execute([$new, $e['id'], ...$uses, $e['id']]);
        $pdo->prepare('INSERT INTO recepten_omg_docs (env_id, doc_id, soort, data, ends, created_by, changed_by, deleted, rev, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
            ON DUPLICATE KEY UPDATE data = VALUES(data), ends = VALUES(ends), changed_by = VALUES(changed_by), rev = VALUES(rev), updated_at = VALUES(updated_at)')
            ->execute([$e['id'], $id, $soort, $json, $ends, $u['id'], $u['id'], $new, now_ms()]);
        $pdo->prepare('DELETE FROM recepten_omg_uses WHERE env_id = ? AND doc_id = ?')->execute([$e['id'], $id]);
        foreach ($uses as $r) $pdo->prepare('INSERT INTO recepten_omg_uses (env_id, doc_id, r) VALUES (?, ?, ?)')->execute([$e['id'], $id, $r]);
        if ($uses) $pdo->prepare('UPDATE recepten_omg_recipes SET used = GREATEST(used, ?) WHERE env_id = ? AND r IN (' . implode(',', array_fill(0, count($uses), '?')) . ')')->execute([max($ends, date('Y-m-d')), $e['id'], ...$uses]);
        if (!$old) omg_clean_up($pdo, $e, $new);
        $pdo->commit();
        out(['ok' => true, 'rev' => $new]);
    }
    // Recept (of gerecht zonder recept) dat in een week of diner staat: alleen je eigen, en alleen een nieuwere versie
    case 'omg_recipe': {
        $u = require_user(); $pdo = db(); $b = body();
        $src = is_string($b['src'] ?? null) ? $b['src'] : ''; $v = is_numeric($b['v'] ?? null) ? (int) $b['v'] : 0; $r = is_array($b['recipe'] ?? null) ? $b['recipe'] : [];
        $soort = ($b['soort'] ?? '') === 'los' ? 'los' : 'recept'; $title = samen_text($r['title'] ?? '', 160);
        if ($src === '' || strlen($src) > 96 || $v < 1 || $title === '') fail(400, 'Ongeldige gegevens.');
        if ($soort === 'los') $r = ['title' => $title, 'photo' => real_image($r['photo'] ?? '')];
        else {   // niets wat alleen van jou is
            foreach (['id', 'links', 'favorite', 'shared', 'starter', 'notes', 'fromUser', '_inboxId', 'thumb', 'thumbS', 'thumbV', 'updatedAt', 'deleted', 'type'] as $k) unset($r[$k]);
            $r = clean_recipe_images($r);
        }
        $json = omg_json($r);
        if ($json === '' || strlen($json) > OMG_RECIPE_BYTES) fail(413, L('Dit recept is te groot om te delen (te grote foto).'));
        $e = omg_begin($pdo, $u);
        if (isset($b['id']) && $e['id'] !== samen_id($b['id'])) omg_abort($pdo, 403, 'Je doet niet mee met samen plannen.');
        $id = substr(hash('sha256', $e['id'] . '|' . $u['id'] . '|' . $src), 0, 24);
        $st = $pdo->prepare('SELECT v FROM recepten_omg_recipes WHERE env_id = ? AND r = ?');
        $st->execute([$e['id'], $id]);
        $old = $st->fetchColumn();
        if ($old !== false && (int) $old >= $v) { $pdo->commit(); out(['r' => $id, 'v' => (int) $old]); }
        $st = $pdo->prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)), 0) AS b FROM recepten_omg_recipes WHERE env_id = ? AND r <> ?');
        $st->execute([$e['id'], $id]);
        $n = $st->fetch();
        if ((int) $n['n'] >= OMG_RECIPES || (int) $n['b'] + strlen($json) > OMG_BYTES) omg_abort($pdo, 413, 'Jullie omgeving is vol. Verwijder een paar oude weken of diners.');
        $rev = omg_bump($pdo, $e);
        $pdo->prepare("INSERT INTO recepten_omg_recipes (env_id, r, owner_id, src, soort, title, v, data, used, rev, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
            ON DUPLICATE KEY UPDATE owner_id = VALUES(owner_id), src = VALUES(src), soort = VALUES(soort), title = VALUES(title), v = VALUES(v), data = VALUES(data), rev = VALUES(rev), updated_at = VALUES(updated_at)")
            ->execute([$e['id'], $id, $u['id'], $src, $soort, $title, $v, $json, $rev, now_ms()]);
        $pdo->commit();
        out(['r' => $id, 'v' => $v]);
    }
    // Recepten lezen: alleen als je meedoet, en alleen wat nu in een week of diner staat
    case 'omg_recipe_get': {
        $u = require_user(); omg_guard();
        $rs = array_slice(array_values(array_filter(array_map('samen_id', is_array(body()['rs'] ?? null) ? body()['rs'] : []))), 0, 5);
        $env = omg_of(db(), (int) $u['id']);
        if ($env === '' || !$rs) out(['recipes' => []]);
        $st = db()->prepare('SELECT c.r, c.soort, c.v, c.data FROM recepten_omg_recipes c WHERE c.env_id = ? AND c.r IN (' . implode(',', array_fill(0, count($rs), '?')) . ')
            AND EXISTS (SELECT 1 FROM recepten_omg_uses s JOIN recepten_omg_docs d ON d.env_id = s.env_id AND d.doc_id = s.doc_id AND d.deleted = 0 WHERE s.env_id = c.env_id AND s.r = c.r)');
        $st->execute([$env, ...$rs]);
        out(['recipes' => array_map(fn($r) => ['r' => $r['r'], 'soort' => $r['soort'], 'v' => (int) $r['v'], 'recipe' => json_decode($r['data'])], $st->fetchAll())]);
    }
    // Verwijderen voor iedereen. private: wie het maakte houdt het voortaan voor zichzelf; dan blijft er hier niets van over (verrassing).
    case 'omg_delete': {
        $u = require_user(); $pdo = db(); $private = !empty(body()['private']);
        $e = omg_begin($pdo, $u);
        $d = omg_doc($pdo, $e['id'], samen_id(body()['doc'] ?? ''));
        if (!$d || ($d['deleted'] && !($private && $d['data'] !== ''))) { $pdo->commit(); out(['ok' => true]); }
        if ($private && (int) $d['created_by'] !== (int) $u['id']) omg_abort($pdo, 403, 'Alleen wie dit heeft gemaakt, kan het voor zichzelf houden.');
        $rev = omg_bump($pdo, $e);
        $pdo->prepare('UPDATE recepten_omg_docs SET deleted = 1, changed_by = ?, rev = ?, updated_at = ?' . ($private ? ", data = ''" : '') . ' WHERE env_id = ? AND doc_id = ?')->execute([$u['id'], $rev, now_ms(), $e['id'], $d['doc_id']]);
        if ($private) {   // ook van de eigen recepten die nergens anders in staan blijft niets achter; nodig? dan stuurt de app ze opnieuw
            $pdo->prepare('DELETE FROM recepten_omg_uses WHERE env_id = ? AND doc_id = ?')->execute([$e['id'], $d['doc_id']]);
            $pdo->prepare('DELETE FROM recepten_omg_recipes WHERE env_id = ? AND owner_id = ? AND r NOT IN (SELECT r FROM recepten_omg_uses WHERE env_id = ?)')->execute([$e['id'], $u['id'], $e['id']]);
        }
        $pdo->commit();
        out(['ok' => true, 'rev' => $rev]);
    }
    case 'omg_restore': {
        $u = require_user(); $pdo = db();
        $e = omg_begin($pdo, $u);
        $d = omg_doc($pdo, $e['id'], samen_id(body()['doc'] ?? ''));
        if (!$d || $d['data'] === '') omg_abort($pdo, 410, 'Dit is niet meer terug te halen.');
        if (!$d['deleted']) { $pdo->commit(); out(['ok' => true, 'rev' => (int) $d['rev']]); }
        $rev = omg_bump($pdo, $e);
        $pdo->prepare('UPDATE recepten_omg_docs SET deleted = 0, changed_by = ?, rev = ?, updated_at = ? WHERE env_id = ? AND doc_id = ?')->execute([$u['id'], $rev, now_ms(), $e['id'], $d['doc_id']]);
        $pdo->commit();
        out(['ok' => true, 'rev' => $rev]);
    }

    // Een recept naar anderen sturen: komt in hun postvak, zij kiezen of ze het bewaren
    case 'send_recipe': {
        $u = require_user();
        $b = body();
        $r = $b['recipe'] ?? null;
        if (!is_array($r) || trim((string) ($r['title'] ?? '')) === '') fail(400, 'Geen recept ontvangen.');
        unset($r['links'], $r['favorite'], $r['shared'], $r['_inboxId']);
        $r = clean_recipe_images($r);
        $msg = mb_substr(trim(preg_replace('/\s+/u', ' ', (string) ($b['message'] ?? ''))), 0, 200);
        $data = ['kind' => 'recipe', 'from' => ['id' => (int) $u['id'], 'name' => $u['name']], 'message' => $msg, 'recipe' => $r, 'title' => $r['title']];
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        if (strlen($json) > 6 * 1024 * 1024) fail(413, 'Dit recept is te groot om te versturen (te grote foto).');
        $sent = inbox_send($u, $b['to'] ?? [], $json);
        if (!$sent) fail(400, 'Het recept kon niet worden verstuurd. Misschien ontvangt deze persoon geen recepten.');
        out(['sent' => $sent]);
    }

    // Een week uit de weekplanning naar anderen sturen, met de recepten erbij: zij krijgen een eigen kopie als ze hem bewaren.
    // week: { start, persons, len: hoeveel dagen meedoen (1 tot 7, weggelaten is 7), days: 7 × { persons, dishes: [{ r: nummer in recipes } of { title, photo }] } }
    case 'send_week': {
        $u = require_user();
        $b = body();
        $w = is_array($b['week'] ?? null) ? $b['week'] : [];
        $start = is_string($w['start'] ?? null) ? $w['start'] : '';
        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $start, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) fail(400, L('Geen week ontvangen.'));
        $persons = fn($v) => is_numeric($v) ? max(1, min(99, (int) $v)) : 4;
        $len = is_int($w['len'] ?? null) && $w['len'] >= 1 && $w['len'] < 7 ? ['len' => $w['len']] : [];
        $src = array_values(array_slice((array) ($b['recipes'] ?? []), 0, 100));
        $recipes = []; $pos = []; $days = []; $n = 0;
        for ($i = 0; $i < 7; $i++) {
            $d = is_array($w['days'][$i] ?? null) ? $w['days'][$i] : [];
            $dishes = [];
            foreach (array_slice((array) ($d['dishes'] ?? []), 0, 30) as $x) {
                if (!is_array($x)) continue;
                if (is_int($x['r'] ?? null)) {   // alleen recepten die echt in de week staan gaan mee
                    $k = $x['r']; $r = $src[$k] ?? null;
                    if (!isset($pos[$k])) {
                        if (!is_array($r) || !is_string($r['title'] ?? null) || trim($r['title']) === '') continue;
                        unset($r['links'], $r['favorite'], $r['shared'], $r['starter'], $r['notes'], $r['fromUser'], $r['_inboxId'], $r['thumb'], $r['thumbS'], $r['thumbV']);
                        $pos[$k] = count($recipes);
                        $recipes[] = clean_recipe_images($r);
                    }
                    $dishes[] = ['r' => $pos[$k]]; $n++;
                } elseif (is_string($x['title'] ?? null) && ($t = mb_substr(trim(preg_replace('/\s+/u', ' ', $x['title']) ?? ''), 0, 80)) !== '') {
                    $dishes[] = ['title' => $t, 'photo' => real_image($x['photo'] ?? '')]; $n++;
                }
            }
            $days[] = ['persons' => $persons($d['persons'] ?? null), 'dishes' => $dishes];
        }
        if (!$n) fail(400, L('Geen week ontvangen.'));
        $msg = mb_substr(trim(preg_replace('/\s+/u', ' ', is_string($b['message'] ?? null) ? $b['message'] : '') ?? ''), 0, 200);
        $json = json_encode(['kind' => 'week', 'from' => ['id' => (int) $u['id'], 'name' => $u['name']], 'message' => $msg,
            'week' => ['start' => $start, 'persons' => $persons($w['persons'] ?? null), 'days' => $days] + $len, 'recipes' => $recipes], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        if (!is_string($json) || strlen($json) > 6 * 1024 * 1024) fail(413, L('Deze week is te groot om te versturen (te grote foto’s).'));
        $sent = inbox_send($u, $b['to'] ?? [], $json);
        if (!$sent) fail(400, L('De week kon niet worden verstuurd. Misschien ontvangt deze persoon geen recepten.'));
        out(['sent' => $sent]);
    }

    // Ricette die met mij gedeeld zijn
    case 'books': {
        $u = require_user();
        // Alleen wie iets met mij kan delen; can_view kijkt daarna precies
        $st = db()->prepare("SELECT * FROM recepten_users WHERE book_vis = 'all' OR (book_vis = 'brigade' AND id IN (SELECT user_id FROM recepten_contacts WHERE contact_id = ?))
            OR (book_vis = 'some' AND id IN (SELECT owner_id FROM recepten_book_access WHERE viewer_id = ?)) ORDER BY name");
        $st->execute([$u['id'], $u['id']]);
        $rows = $st->fetchAll();
        $out = [];
        foreach ($rows as $o) {
            if (!can_view($o, (int) $u['id'])) continue;
            $list = shared_recipes((int) $o['id']);
            if (!$list) continue;
            $week = now_ms() - 7 * 86400 * 1000;
            $byNew = $list;
            usort($byNew, fn($a, $b) => ($b['updatedAt'] ?? 0) <=> ($a['updatedAt'] ?? 0));
            $thumbs = array_values(array_filter(array_map(fn($r) => $r['thumbS'] ?? '', $byNew)));
            $out[] = ['id' => (int) $o['id'], 'name' => $o['name'], 'count' => count($list),
                      'new' => count(array_filter($list, fn($r) => ($r['createdAt'] ?? 0) > $week)),
                      'thumbs' => array_slice($thumbs, 0, 5), 'admin' => (bool) $o['is_admin']];
        }
        out($out);
    }

    case 'book': {
        $u = require_user();
        $o = viewable_owner((int) (body()['owner'] ?? 0), (int) $u['id']);
        out(['owner' => ['id' => (int) $o['id'], 'name' => $o['name']], 'recipes' => shared_recipes((int) $o['id'])]);
    }

    // Startkookboek: recepten die de beheerder heeft uitgekozen voor nieuwe gebruikers (recept met starter = true)
    case 'starter': {
        require_user();
        $admin = db()->query('SELECT * FROM recepten_users WHERE is_admin = 1 ORDER BY id LIMIT 1')->fetch();
        if (!$admin) out(['owner' => null, 'recipes' => []]);
        $st = db()->prepare("SELECT id, data, updated_at FROM recepten WHERE user_id = ? AND deleted = 0 AND id NOT LIKE '\\_\\_%'");
        $st->execute([(int) $admin['id']]);
        $out = [];
        foreach ($st->fetchAll() as $row) {
            $r = json_decode((string) $row['data'], true);
            if (!is_array($r) || empty($r['starter'])) continue;
            if (($r['starter'] === 'en') !== ($GLOBALS['lang'] === 'en')) continue;   // een startkookboek per taal
            $thumb = (is_string($r['thumbS'] ?? null) && str_starts_with($r['thumbS'], 'data:image/')) ? $r['thumbS'] : '';
            unset($r['photo'], $r['thumb'], $r['thumbS'], $r['thumbV'], $r['links'], $r['favorite'], $r['_inboxId'], $r['notes'], $r['shared'], $r['starter']);
            $r['id'] = $row['id'];
            $r['updatedAt'] = (int) $row['updated_at'];
            if ($thumb) $r['thumbS'] = $thumb;
            $out[] = $r;
        }
        usort($out, fn($a, $b) => strcasecmp((string) ($a['title'] ?? ''), (string) ($b['title'] ?? '')));
        out(['owner' => ['id' => (int) $admin['id'], 'name' => $admin['name']], 'recipes' => $out]);
    }

    case 'starter_recipe': {
        require_user();
        $admin = db()->query('SELECT id FROM recepten_users WHERE is_admin = 1 ORDER BY id LIMIT 1')->fetch();
        $st = db()->prepare('SELECT data, updated_at FROM recepten WHERE user_id = ? AND id = ? AND deleted = 0');
        $st->execute([(int) ($admin['id'] ?? 0), (string) (body()['id'] ?? '')]);
        $row = $st->fetch();
        $r = $row ? json_decode((string) $row['data'], true) : null;
        if (!is_array($r) || empty($r['starter'])) fail(404, 'Dit recept staat niet (meer) in het startkookboek.');
        unset($r['links'], $r['favorite'], $r['_inboxId'], $r['thumb'], $r['thumbS'], $r['thumbV'], $r['notes'], $r['shared'], $r['starter']);
        $r['id'] = (string) body()['id'];
        out($r);
    }

    case 'book_recipe': {
        $u = require_user();
        $b = body();
        $o = viewable_owner((int) ($b['owner'] ?? 0), (int) $u['id']);
        backfill_light();
        $st = db()->prepare('SELECT data, updated_at FROM recepten WHERE user_id = ? AND id = ? AND shared = 1 AND deleted = 0');
        $st->execute([(int) $o['id'], (string) ($b['id'] ?? '')]);
        $row = $st->fetch();
        $r = $row ? json_decode((string) $row['data'], true) : null;
        if (!is_array($r)) fail(404, 'Dit recept wordt niet (meer) gedeeld.');
        unset($r['links'], $r['favorite'], $r['_inboxId'], $r['thumb'], $r['thumbS'], $r['fromUser']);
        $r['id'] = (string) $b['id'];
        $r['updatedAt'] = (int) $row['updated_at'];
        out($r);
    }

    // Voorbeeldfoto van een gedeeld recept (adres komt uit shared_recipes, ondertekend; zonder inloggen te laden als <img>)
    case 'thumb': {
        $o = (int) ($_GET['o'] ?? 0); $id = (string) ($_GET['i'] ?? ''); $size = ($_GET['s'] ?? '') === 's' ? 's' : 'm';
        $v = (int) ($_GET['v'] ?? 0); $exp = (int) ($_GET['e'] ?? 0);
        $sig = substr(hash_hmac('sha256', "$o|$id|$size|$v|$exp", APP_PASSWORD . '|thumb'), 0, 32);
        if (!hash_equals($sig, (string) ($_GET['k'] ?? '')) || $exp < time()) fail(403, 'Deze foto is niet (meer) beschikbaar.');
        $st = db()->prepare('SELECT ' . ($size === 's' ? 'thumb_s' : 'thumb') . ' FROM recepten WHERE user_id = ? AND id = ? AND shared = 1 AND deleted = 0');
        $st->execute([$o, $id]);
        $data = (string) ($st->fetchColumn() ?: '');
        if (!preg_match('#^data:(image/[a-z+.-]+);base64,#i', $data, $m)) fail(404, 'Geen foto.');
        header('Content-Type: ' . $m[1]);
        header('Cache-Control: public, max-age=' . max(60, $exp - time()) . ', immutable');
        echo base64_decode(substr($data, strlen($m[0])));
        exit;
    }

    /* ---------- Mislukte imports ---------- */

    // De app meldt een mislukte import: site, adres en reden (geblokkeerd, geen recept, foutmelding van de site)
    case 'import_fail': {
        $u = require_user();
        $b = body();
        $site = strtolower(preg_replace('/^www\./', '', mb_substr(trim((string) ($b['site'] ?? '')), 0, 190)));
        if ($site === '' || !preg_match('/^[a-z0-9.-]+$/', $site)) out(['ok' => true]);
        $reason = in_array($b['reason'] ?? '', ['blocked', 'norecipe', 'http', 'error', 'iphone'], true) ? $b['reason'] : 'error';
        // Bij een video alleen onthouden dat het misging, niet bij welke (ook als een oudere app de link meestuurt)
        $link = preg_match('/(^|\.)(instagram|tiktok)\.com$/', $site) ? '' : mb_substr((string) ($b['url'] ?? ''), 0, 500);
        // Mislukte imports hooguit 90 dagen bewaren (zie de privacyverklaring)
        clean_import_fails();
        $st = db()->prepare('SELECT COUNT(*) FROM recepten_import_fails WHERE user_id = ? AND at > ?');
        $st->execute([$u['id'], now_ms() - 86400 * 1000]);
        if ((int) $st->fetchColumn() < 100) {
            db()->prepare('INSERT INTO recepten_import_fails (user_id, site, url, reason, status, at) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([$u['id'], $site, $link, $reason, (int) ($b['status'] ?? 0), now_ms()]);
        }
        out(['ok' => true]);
    }

    // Beheerder: per site hoe vaak het misging, waarom, door hoeveel mensen, en het laatste adres
    case 'import_fails': {
        require_admin();
        clean_import_fails();
        $rows = db()->query("SELECT site, COUNT(*) AS n, COUNT(DISTINCT user_id) AS users, MAX(at) AS last,
            SUM(reason = 'blocked') AS blocked, SUM(reason = 'norecipe') AS norecipe, SUM(reason = 'http') AS http, SUM(reason = 'error') AS error, SUM(reason = 'iphone') AS iphone
            FROM recepten_import_fails GROUP BY site ORDER BY n DESC, last DESC LIMIT 100")->fetchAll();
        $last = db()->prepare('SELECT url, status FROM recepten_import_fails WHERE site = ? ORDER BY at DESC LIMIT 1');
        out(array_map(function ($r) use ($last) {
            $last->execute([$r['site']]); $l = $last->fetch() ?: ['url' => '', 'status' => 0];
            return ['site' => $r['site'], 'count' => (int) $r['n'], 'users' => (int) $r['users'], 'last' => (int) $r['last'], 'url' => $l['url'], 'status' => (int) $l['status'],
                'reasons' => array_filter(['blocked' => (int) $r['blocked'], 'norecipe' => (int) $r['norecipe'], 'http' => (int) $r['http'], 'error' => (int) $r['error'], 'iphone' => (int) $r['iphone']])];
        }, $rows));
    }

    case 'import_fails_clear': {
        require_admin();
        $site = (string) (body()['site'] ?? '');
        if ($site === '') db()->exec('DELETE FROM recepten_import_fails');
        else db()->prepare('DELETE FROM recepten_import_fails WHERE site = ?')->execute([$site]);
        out(['ok' => true]);
    }

    /* ---------- Deellinks (QR-code op een pdf) ---------- */

    // Link maken of bijwerken: zelfde recept houdt dezelfde code (dus dezelfde QR), met de nieuwste versie erachter
    case 'link_create': {
        $u = require_user();
        $r = body()['recipe'] ?? null;
        if (!is_array($r) || empty($r['id']) || !is_string($r['id']) || trim((string) ($r['title'] ?? '')) === '') fail(400, 'Geen recept meegestuurd.');
        unset($r['links'], $r['favorite'], $r['notes'], $r['shared'], $r['_inboxId'], $r['thumb'], $r['thumbS'], $r['thumbV']);
        $r = clean_recipe_images($r);
        $json = json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($json) > 6 * 1024 * 1024) fail(413, 'Dit recept is te groot om te delen (de foto is erg groot).');
        $st = db()->prepare('SELECT token FROM recepten_links WHERE user_id = ? AND recipe_id = ? AND revoked = 0 LIMIT 1');
        $st->execute([$u['id'], $r['id']]);
        $token = $st->fetchColumn();
        if ($token) {
            db()->prepare('UPDATE recepten_links SET data = ?, updated_at = ? WHERE token = ?')->execute([$json, now_ms(), $token]);
        } else {
            $abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            do { $token = ''; for ($i = 0; $i < 10; $i++) $token .= $abc[random_int(0, strlen($abc) - 1)];
                 $st = db()->prepare('SELECT 1 FROM recepten_links WHERE token = ?'); $st->execute([$token]); } while ($st->fetchColumn());
            db()->prepare('INSERT INTO recepten_links (token, user_id, recipe_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([$token, $u['id'], $r['id'], $json, now_ms(), now_ms()]);
        }
        out(['token' => $token, 'page' => has_link_page()]);
    }

    // Is er een (niet ingetrokken) link voor dit recept?
    case 'link_status': {
        $u = require_user();
        $st = db()->prepare('SELECT token, views, created_at FROM recepten_links WHERE user_id = ? AND recipe_id = ? AND revoked = 0 LIMIT 1');
        $st->execute([$u['id'], (string) (body()['id'] ?? '')]);
        $row = $st->fetch();
        out($row ? ['token' => $row['token'], 'views' => (int) $row['views'], 'created' => (int) $row['created_at'], 'page' => has_link_page()] : ['token' => null]);
    }

    case 'link_revoke': {
        $u = require_user();
        db()->prepare('UPDATE recepten_links SET revoked = 1, data = ? WHERE user_id = ? AND recipe_id = ?')->execute(['{}', $u['id'], (string) (body()['id'] ?? '')]);
        out(['ok' => true]);
    }

    // Openbaar: het recept achter een code (iedereen met de QR-code of link mag kijken)
    case 'link_get': {
        $token = (string) (body()['token'] ?? ($_GET['t'] ?? ''));
        if (!preg_match('/^[A-Za-z0-9]{6,16}$/', $token)) fail(404, 'Deze link klopt niet.');
        $st = db()->prepare('SELECT l.data, l.revoked, u.name FROM recepten_links l LEFT JOIN recepten_users u ON u.id = l.user_id WHERE l.token = ?');
        $st->execute([$token]);
        $row = $st->fetch();
        if (!$row) fail(404, 'Deze link klopt niet (meer).');
        if ($row['revoked']) fail(410, 'Dit recept wordt niet meer gedeeld.');
        db()->prepare('UPDATE recepten_links SET views = views + 1 WHERE token = ?')->execute([$token]);
        out(['recipe' => json_decode((string) $row['data'], true), 'from' => $row['name'] ?? '']);
    }

    /* ---------- Postvak: recepten gedeeld vanaf de iPhone ---------- */

    // Vanuit een opdracht op de iPhone: zonder inlogtoken, maar met je persoonlijke deelsleutel
    // (staat in de app bij Instellingen → Delen). Het oude app-wachtwoord werkt ook nog en
    // hoort bij de beheerder, zodat een bestaande opdracht blijft werken.
    // Twee vormen: JSON {key, data} (Safari-opdracht, recept al uit de pagina gelezen), of een
    // formulier {key, url, html} waarin html de door de iPhone opgehaalde pagina is (Chrome-opdracht).
    case 'shopping_status': {
        // Paklijst: welke doorgestuurde boodschappen zijn in Ricetta al afgevinkt (of van de lijst gehaald)?
        $b = $_POST ?: body();
        $pdo = db();
        $userId = share_key_user($pdo, (string) ($b['key'] ?? ''));
        $refs = array_values(array_unique(array_filter(array_map('strval', (array) ($b['refs'] ?? [])), fn($r) => $r !== '' && strlen($r) <= 64)));
        $refs = array_slice($refs, 0, 500);
        $state = [];   // ref => 'open' | 'checked'
        $dropped = [];   // stond nog open op een lijstje dat in zijn geheel is verwijderd: niet gekocht
        // Alle lijstjes, want een boodschap kan op Vakantie staan of naar een ander lijstje zijn verplaatst
        $st = $pdo->prepare("SELECT data FROM recepten WHERE user_id = ? AND deleted = 0 AND (id = '__shopping' OR LEFT(id, 11) = '__shopping-')");
        $st->execute([$userId]);
        foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $json) {
            $list = json_decode((string) $json, true);
            foreach ((array) ($list['dropped'] ?? []) as $r) $dropped[(string) $r] = true;
            foreach ((array) ($list['items'] ?? []) as $it) {
                foreach ((array) ($it['refs'] ?? []) as $r) {
                    $r = (string) $r;
                    if (($state[$r] ?? '') === 'open') continue;   // ergens nog open: dan is het nog niet klaar
                    $state[$r] = empty($it['checked']) ? 'open' : 'checked';
                }
            }
        }
        // Nog in het postvak (Ricetta nog niet geopend): nog niet gekocht
        $st = $pdo->prepare('SELECT data FROM recepten_inbox WHERE user_id = ?');
        $st->execute([$userId]);
        foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $json) {
            $d = json_decode((string) $json, true);
            if (($d['kind'] ?? '') !== 'shopping') continue;
            foreach ((array) ($d['items'] ?? []) as $it) if (is_array($it) && !empty($it['ref'])) $state[(string) $it['ref']] = 'pending';
        }
        $out = ['checked' => [], 'open' => [], 'pending' => [], 'gone' => [], 'dropped' => []];
        foreach ($refs as $r) $out[$state[$r] ?? (isset($dropped[$r]) ? 'dropped' : 'gone')][] = $r;
        out(['ok' => true] + $out);
    }

    case 'inbox_add': {
        $b = $_POST ?: body();
        $pdo = db();
        $userId = share_key_user($pdo, (string) ($b['key'] ?? ''));
        $data = $b['data'] ?? null;
        if (is_string($data)) $data = json_decode($data, true);
        // Boodschappen uit een andere app (bijv. de Paklijst): komen op de boodschappenlijst
        if (is_array($data) && ($data['kind'] ?? '') === 'shopping') {
            $items = [];
            foreach ((array) ($data['items'] ?? []) as $it) {
                // tekst, of { text, ref } met ref = het id in de andere app (om afvinken terug te melden)
                $ref = is_array($it) ? substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($it['ref'] ?? '')), 0, 64) : '';
                $text = trim(preg_replace('/\s+/u', ' ', (string) (is_array($it) ? ($it['text'] ?? '') : $it)));
                if ($text !== '') $items[] = $ref !== '' ? ['text' => mb_substr($text, 0, 200), 'ref' => $ref] : mb_substr($text, 0, 200);
                if (count($items) >= 200) break;
            }
            // v 2: voor het lijstje Vakantie, en met remove = ids van boodschappen die in de andere app zijn verwijderd
            $v2 = (int) ($data['v'] ?? 1) === 2;
            $remove = [];
            foreach ($v2 ? (array) ($data['remove'] ?? []) : [] as $r) {
                $r = is_scalar($r) ? substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) $r), 0, 64) : '';
                if ($r !== '') $remove[] = $r;
                if (count($remove) >= 200) break;
            }
            if (!$items && !$remove) fail(400, 'Geen boodschappen ontvangen.');
            $data = ['kind' => 'shopping'] + ($v2 ? ['v' => 2, 'remove' => $remove] : []) + ['items' => $items, 'title' => mb_substr(trim((string) ($data['title'] ?? '')), 0, 120)];
            if (inbox_count($userId, true) >= 300) fail(429, 'Het postvak is vol. Open eerst Ricetta.');
            $pdo->prepare('INSERT INTO recepten_inbox (user_id, created_at, data) VALUES (?, ?, ?)')
                ->execute([$userId, now_ms(), json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE)]);
            if (!$items) out(['ok' => true, 'message' => 'Verwijderd']);   // alleen iets weggehaald: geen melding
            try {
                $names = array_map(fn($it) => is_array($it) ? $it['text'] : $it, $items);
                in_lang(user_lang($userId), fn() => push_notify([$userId], 'shop', ['title' => L('Boodschappen') . ($data['title'] !== '' ? ' · ' . $data['title'] : ''),
                    'body' => count($items) . (count($items) === 1 ? L(' boodschap') : L(' boodschappen')) . L(' erbij: ') . short_list($names),
                    'tag' => 'shop', 'url' => '#/boodschappen', 'badgeFor' => 1]));
            } catch (Throwable $e) { /* melding mislukt: de boodschappen staan wel in het postvak */ }
            out(['ok' => true, 'message' => count($items) . (count($items) === 1 ? ' boodschap' : ' boodschappen') . ' naar Ricetta gestuurd']);
        }
        if (!is_array($data)) {
            $url = trim((string) ($b['url'] ?? ''));
            if (!preg_match('#^https?://#i', $url)) fail(400, 'Geen receptadres ontvangen.');
            $html = '';
            if (!empty($_FILES['html']['tmp_name']) && is_uploaded_file($_FILES['html']['tmp_name'])) {
                $html = (string) file_get_contents($_FILES['html']['tmp_name'], false, null, 0, 6 * 1024 * 1024);
            } elseif (isset($b['html'])) {
                $html = (string) $b['html'];
            }
            $data = ['url' => $url];
            if (video_site($url)) $data['title'] = video_site($url);   // de app haalt de tekst onder de video op; de pagina zelf bewaren we niet
            elseif ($html !== '') {
                $page = extract_page($html);
                $data += ['title' => $page['title'], 'jsonld' => $page['jsonld'], 'og' => $page['og'],
                          'text' => page_text($html), 'blocked' => $page['blocked']];
            }
        }
        if (empty($data['url'])) fail(400, 'Geen receptgegevens ontvangen.');
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        if (strlen($json) > 3 * 1024 * 1024) fail(413, 'Pagina is te groot.');
        if (inbox_count($userId, false) >= 50) fail(429, 'Het postvak is vol. Open eerst Ricetta.');
        $pdo->prepare('INSERT INTO recepten_inbox (user_id, created_at, data) VALUES (?, ?, ?)')->execute([$userId, now_ms(), $json]);
        $msg = !empty($data['blocked']) ? 'Doorgestuurd, maar de website blokkeerde het ophalen. Open Ricetta om de tekst te plakken.' : 'Recept naar Ricetta gestuurd';
        out(['ok' => true, 'message' => $msg]);
    }

    case 'inbox_list': {
        $u = require_user();
        $st = db()->prepare('SELECT id, created_at, data FROM recepten_inbox WHERE user_id = ? ORDER BY id');
        $st->execute([$u['id']]);
        $rows = array_map(fn($r) => ['id' => (int) $r['id'], 'created_at' => (int) $r['created_at'], 'data' => json_decode($r['data'], true)], $st->fetchAll());
        // Een oudere app kent weghalen en het lijstje Vakantie niet: die regels blijven liggen tot de app is bijgewerkt
        if ((int) (body()['v'] ?? 1) < 2) $rows = array_values(array_filter($rows, fn($r) => ($r['data']['v'] ?? 1) !== 2));
        // Net zo voor een gestuurde week (vanaf v 3)
        if ((int) (body()['v'] ?? 1) < 3) $rows = array_values(array_filter($rows, fn($r) => ($r['data']['kind'] ?? '') !== 'week'));
        out($rows);
    }

    // Even als enige het postvak verwerken: staan iPhone en iPad tegelijk open, dan zou de een de lijst van de ander overschrijven.
    // Vervalt vanzelf na een minuut (bijvoorbeeld als de app intussen is afgesloten).
    case 'inbox_claim': {
        $u = require_user();
        $b = body();
        $by = preg_replace('/[^a-z0-9]/', '', substr((string) ($b['by'] ?? ''), 0, 40));
        if ($by === '') fail(400, 'Ongeldige gegevens.');
        $k = 'inbox_claim_' . $u['id'];
        if (!empty($b['release'])) {
            db()->prepare("UPDATE recepten_kv SET v = '0' WHERE k = ? AND SUBSTRING_INDEX(v, ':', -1) = ?")->execute([$k, $by]);
            out(['ok' => true]);
        }
        db()->prepare("INSERT IGNORE INTO recepten_kv (k, v) VALUES (?, '0')")->execute([$k]);
        $st = db()->prepare("UPDATE recepten_kv SET v = ? WHERE k = ? AND CAST(SUBSTRING_INDEX(v, ':', 1) AS UNSIGNED) < ?");
        $st->execute([(now_ms() + 60000) . ':' . $by, $k, now_ms()]);
        out(['ok' => $st->rowCount() === 1]);
    }

    case 'inbox_delete': {
        $u = require_user();
        db()->prepare('DELETE FROM recepten_inbox WHERE id = ? AND user_id = ?')->execute([(int) (body()['id'] ?? 0), $u['id']]);
        out(['ok' => true]);
    }

    // Pushmeldingen: openbare sleutel van de server (nodig om je aan te melden)
    case 'push_key': {
        out(['key' => vapid_keys()['public']]);
    }

    // Dit toestel aanmelden (of de soorten meldingen bijwerken). kinds: shop (boodschappen), admin (beheerder), connect (verzoek om een connectie)
    case 'push_subscribe': {
        $u = require_user();
        $b = body();
        $sub = (array) ($b['subscription'] ?? []);
        $endpoint = (string) ($sub['endpoint'] ?? '');
        $p256dh = (string) ($sub['keys']['p256dh'] ?? ''); $auth = (string) ($sub['keys']['auth'] ?? '');
        if (!push_endpoint_ok($endpoint) || strlen(b64u_dec($p256dh)) !== 65 || strlen(b64u_dec($auth)) !== 16) fail(400, 'Ongeldige aanmelding voor meldingen.');
        $kinds = array_values(array_intersect(['shop', 'admin', 'timer', 'connect'], array_map('strval', (array) ($b['kinds'] ?? []))));
        if (!$u['is_admin']) $kinds = array_values(array_diff($kinds, ['admin']));
        $hash = hash('sha256', $endpoint);
        if (!$kinds) {
            db()->prepare('DELETE FROM recepten_push WHERE endpoint_hash = ?')->execute([$hash]);
            db()->prepare('DELETE FROM recepten_push_timers WHERE endpoint_hash = ?')->execute([$hash]);
            out(['ok' => true, 'kinds' => []]);
        }
        db()->prepare('INSERT INTO recepten_push (endpoint_hash, user_id, endpoint, p256dh, auth, dev, kinds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth), dev = VALUES(dev), kinds = VALUES(kinds)')
            ->execute([$hash, $u['id'], $endpoint, $p256dh, $auth, substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($b['dev'] ?? '')), 0, 40), implode(',', $kinds), now_ms()]);
        out(['ok' => true, 'kinds' => $kinds]);
    }

    // Lopende wekkers van dit toestel (vervangt de vorige lijst). timers: [{ id, label, at }] met at = eindtijd in ms
    case 'push_timers': {
        $u = require_user();
        $b = body();
        $hash = hash('sha256', (string) ($b['endpoint'] ?? ''));
        $st = db()->prepare('SELECT user_id FROM recepten_push WHERE endpoint_hash = ?');
        $st->execute([$hash]);
        if ((int) $st->fetchColumn() !== (int) $u['id']) fail(404, 'Dit toestel is niet aangemeld voor meldingen.');
        db()->prepare('DELETE FROM recepten_push_timers WHERE endpoint_hash = ?')->execute([$hash]);
        $ins = db()->prepare('INSERT INTO recepten_push_timers (endpoint_hash, timer_id, user_id, label, fire_at) VALUES (?, ?, ?, ?, ?)');
        $n = 0;
        foreach (array_slice((array) ($b['timers'] ?? []), 0, 20) as $t) {
            $id = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($t['id'] ?? '')), 0, 20);
            $at = (int) ($t['at'] ?? 0);
            if ($id === '' || $at < now_ms() - 60000 || $at > now_ms() + 48 * 3600 * 1000) continue;
            $ins->execute([$hash, $id, $u['id'], mb_substr(trim((string) ($t['label'] ?? '')), 0, 120), $at]);
            $n++;
        }
        out(['ok' => true, 'timers' => $n]);
    }

    // Alleen via cron.php (de cronjob): een minuut lang elke 2 seconden de wekkers versturen die aflopen
    case 'cron_timers': {
        if (!defined('RICETTA_CRON')) fail(404, 'Onbekende actie.');
        // Hoe lang dit keer doorlopen: standaard een minuut; met ?run=300 vijf minuten (voor een cronjob die elke 5 minuten draait)
        $run = max(30, min(300, (int) ($_GET['run'] ?? 60)));
        @set_time_limit($run + 20);
        $max = (int) ini_get('max_execution_time');   // sommige hosters staan minder toe
        $sent = 0; $until = microtime(true) + ($max > 0 && $max < $run + 2 ? max(5, $max - 5) : $run - 3);
        $start = now_ms();
        // Laatste 12 starttijden bewaren: zo is te zien hoe vaak de hoster de cronjob echt start
        $starts = json_decode((string) db()->query("SELECT v FROM recepten_kv WHERE k = 'cron_starts'")->fetchColumn(), true);
        $starts = array_slice(array_merge(is_array($starts) ? $starts : [], [$start]), -12);
        db()->prepare("REPLACE INTO recepten_kv (k, v) VALUES ('cron_starts', ?)")->execute([json_encode($starts)]);
        $mark = db()->prepare("REPLACE INTO recepten_kv (k, v) VALUES ('cron_last', ?)");
        clean_fails();
        clean_import_fails();
        $mail = true;   // weekmail: één keer per run kijken, op een moment dat er geen wekker aankomt
        do {
            $sent += run_due_timers();
            if ($mail && !timer_soon()) {
                $mail = false;
                try { omg_clean_old(); } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); error_log('Opruimen samen plannen: ' . $e->getMessage()); }
                try { clean_connect(); for ($k = 0; $k < 20 && !timer_soon() && connect_tell(); $k++); } catch (Throwable $e) { error_log('Verzoeken: ' . $e->getMessage()); }
                try { send_week_mail(); } catch (Throwable $e) { error_log('Weekmail: ' . $e->getMessage()); }
            }
            $mark->execute([json_encode(['start' => $start, 'last' => now_ms(), 'run' => $run, 'max' => $max])]);   // om te zien hoe lang de hoster het laat lopen
            if (microtime(true) < $until) sleep(2);
        } while (microtime(true) < $until);
        out(['ok' => true, 'sent' => $sent]);
    }

    case 'push_unsubscribe': {
        $u = require_user();
        db()->prepare('DELETE FROM recepten_push WHERE endpoint_hash = ? AND user_id = ?')->execute([hash('sha256', (string) (body()['endpoint'] ?? '')), $u['id']]);
        db()->prepare('DELETE FROM recepten_push_timers WHERE endpoint_hash = ? AND user_id = ?')->execute([hash('sha256', (string) (body()['endpoint'] ?? '')), $u['id']]);
        out(['ok' => true]);
    }

    // Beheerder: wanneer liep de cronjob voor de wekker voor het laatst, en hoe lang
    case 'cron_status': {
        require_admin();
        $v = json_decode((string) db()->query("SELECT v FROM recepten_kv WHERE k = 'cron_last'")->fetchColumn(), true);
        $last = json_decode((string) db()->query("SELECT v FROM recepten_kv WHERE k = 'timer_last'")->fetchColumn(), true);
        $pending = db()->query('SELECT COUNT(*) AS n, MIN(fire_at) AS next FROM recepten_push_timers')->fetch();
        $subs = db()->query("SELECT COUNT(*) FROM recepten_push WHERE FIND_IN_SET('timer', kinds)")->fetchColumn();
        $hits = json_decode((string) db()->query("SELECT v FROM recepten_kv WHERE k = 'cron_hits'")->fetchColumn(), true);
        $starts = json_decode((string) db()->query("SELECT v FROM recepten_kv WHERE k = 'cron_starts'")->fetchColumn(), true);
        out(['ok' => true, 'now' => now_ms(), 'pending' => (int) $pending['n'], 'next' => (int) $pending['next'], 'timerLast' => $last ?: null, 'timerDevices' => (int) $subs, 'starts' => is_array($starts) ? $starts : [], 'hits' => is_array($hits) ? $hits : []]
            + (is_array($v) ? $v : []));
    }

    // Testmelding naar dit toestel
    case 'push_test': {
        $u = require_user();
        $st = db()->prepare('SELECT * FROM recepten_push WHERE endpoint_hash = ? AND user_id = ?');
        $st->execute([hash('sha256', (string) (body()['endpoint'] ?? '')), $u['id']]);
        $sub = $st->fetch();
        if (!$sub) fail(404, 'Dit toestel is niet aangemeld voor meldingen.');
        $status = push_send_one($sub, ['title' => 'Ricetta', 'body' => L('Meldingen werken op dit toestel.'), 'tag' => 'test', 'badge' => shop_badge((int) $u['id'])]);
        if ($status === 404 || $status === 410) { db()->prepare('DELETE FROM recepten_push WHERE endpoint_hash = ?')->execute([$sub['endpoint_hash']]);
            fail(410, 'De aanmelding van dit toestel is verlopen. Zet de melding uit en weer aan.'); }
        out(['ok' => $status >= 200 && $status < 300, 'status' => $status]);
    }

    default:
        fail(404, 'Onbekende actie.');
}

// Engelse teksten voor L(): Nederlandse tekst → Engels
function en_texts(): array {
    return [
        "Er is al iemand met de naam {name}." => "There is already someone called {name}.",
        "Er is al iemand met de naam {name}. Kies een andere naam, bijvoorbeeld met je achternaam erbij." => "There is already someone called {name}. Choose another name, for example with your surname added.",
        "Hoi {name},\n\nWelkom bij Ricetta! Je account is klaar.\n\nJe naam: {name}\nTijdelijk wachtwoord: {password}\n\nOpen Ricetta: {site}\n\nZo begin je:\n1. Log in met je naam en het tijdelijke wachtwoord hierboven.\n2. Kies meteen een eigen wachtwoord van minstens 8 tekens.\n3. Tip: zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies Zet op beginscherm.\n\nEet smakelijk!\nTeam Ricetta\n\n--\nJe krijgt deze mail omdat je een account voor Ricetta hebt aangevraagd met dit e-mailadres. Heb je dat niet gedaan? Dan kun je deze mail negeren.\nVragen? Mail naar beheer@ricetta-app.nl\n" => "Hi {name},\n\nWelcome to Ricetta! Your account is ready.\n\nYour name: {name}\nTemporary password: {password}\n\nOpen Ricetta: {site}\n\nHow to start:\n1. Log in with your name and the temporary password above.\n2. Choose your own password of at least 8 characters right away.\n3. Tip: put Ricetta on your home screen. On iPhone: open the app in Safari, tap Share (sometimes behind the ≡ or ⋯ button next to the address bar) and choose Add to Home Screen.\n\nEnjoy your meal!\nTeam Ricetta\n\n--\nYou're receiving this email because you requested a Ricetta account with this email address. Didn't do that? Then you can ignore this email.\nQuestions? Email beheer@ricetta-app.nl\n",
        "Hoi {name},\n\nWelkom bij Ricetta! Je account is klaar.\n\nJe logt in met je e-mailadres ({email}) en het wachtwoord dat je zelf hebt gekozen.\n\nOpen Ricetta: {site}\n\nTip: zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies Zet op beginscherm. Log daar één keer in.\n\nEet smakelijk!\nTeam Ricetta\n\n--\nVragen? Mail naar beheer@ricetta-app.nl\n" => "Hi {name},\n\nWelcome to Ricetta! Your account is ready.\n\nYou log in with your email address ({email}) and the password you chose yourself.\n\nOpen Ricetta: {site}\n\nTip: put Ricetta on your home screen. On iPhone: open the app in Safari, tap Share (sometimes behind the ≡ or ⋯ button next to the address bar) and choose Add to Home Screen. Log in there once.\n\nEnjoy your meal!\nTeam Ricetta\n\n--\nQuestions? Email beheer@ricetta-app.nl\n",
        "Welkom bij Ricetta" => "Welcome to Ricetta",
        "Hoi {name}, je account is klaar!" => "Hi {name}, your account is ready!",
        "Vanaf nu staan al je recepten op één plek: bewaar ze van een website of uit een kookboek, stel menu's samen en zet de boodschappen met één tik op je lijst." => "From now on all your recipes are in one place: save them from a website or a cookbook, put together menus and add the shopping to your list with one tap.",
        "Je naam" => "Your name",
        "Tijdelijk wachtwoord" => "Temporary password",
        "of ga naar" => "or go to",
        "Zo begin je" => "How to start",
        "Log in met je naam en het tijdelijke wachtwoord hierboven." => "Log in with your name and the temporary password above.",
        "Kies meteen een eigen wachtwoord van minstens 8 tekens." => "Choose your own password of at least 8 characters right away.",
        "zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies <i>Zet op beginscherm</i>." => "put Ricetta on your home screen. On iPhone: open the app in Safari, tap Share (sometimes behind the ≡ or ⋯ button next to the address bar) and choose <i>Add to Home Screen</i>.",
        "zet Ricetta op je beginscherm. Op de iPhone: open de app in Safari, tik op Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) en kies <i>Zet op beginscherm</i>. Log daar één keer in." => "put Ricetta on your home screen. On iPhone: open the app in Safari, tap Share (sometimes behind the ≡ or ⋯ button next to the address bar) and choose <i>Add to Home Screen</i>. Log in there once.",
        "Je logt in met je e-mailadres {email} en het wachtwoord dat je zelf hebt gekozen." => "You log in with your email address {email} and the password you chose yourself.",
        "Eet smakelijk!" => "Enjoy your meal!",
        "Je krijgt deze mail omdat je een account voor Ricetta hebt aangevraagd met dit e-mailadres. Heb je dat niet gedaan? Dan kun je deze mail negeren." => "You're receiving this email because you requested a Ricetta account with this email address. Didn't do that? Then you can ignore this email.",
        "Vragen? Mail naar" => "Questions? Email",
        "Welkom bij Ricetta: je account is klaar" => "Welcome to Ricetta: your account is ready",
        "Nog één stap: bevestig je e-mailadres, dan is je Ricetta-account klaar." => "One more step: confirm your email address and your Ricetta account is ready.",
        "Bevestig je nieuwe e-mailadres voor Ricetta. Daarna log je ermee in." => "Confirm your new email address for Ricetta. After that you log in with it.",
        "Hoi {name},\n\n{intro}\n\nJe code: {code}\n(Vul hem in de app in. De code is 30 minuten geldig.)\n\nOf open deze link (24 uur geldig):\n{link}\n\nHeb je dit niet zelf gedaan? Dan kun je deze mail negeren.\n\nTeam Ricetta\n" => "Hi {name},\n\n{intro}\n\nYour code: {code}\n(Enter it in the app. The code is valid for 30 minutes.)\n\nOr open this link (valid for 24 hours):\n{link}\n\nDidn't do this yourself? Then you can ignore this email.\n\nTeam Ricetta\n",
        "Bevestig je e-mailadres" => "Confirm your email address",
        "Hoi {name}," => "Hi {name},",
        "Vul deze code in de app in:" => "Enter this code in the app:",
        "30 minuten geldig" => "Valid for 30 minutes",
        "of tik op de knop:" => "or tap the button:",
        "E-mailadres bevestigen" => "Confirm email address",
        "Heb je dit niet zelf gedaan? Dan kun je deze mail negeren." => "Didn't do this yourself? Then you can ignore this email.",
        "Je code voor Ricetta: {code}" => "Your Ricetta code: {code}",
        "Bevestig je e-mailadres voor Ricetta: {code}" => "Confirm your email address for Ricetta: {code}",
        "Nieuw wachtwoord voor Ricetta" => "New password for Ricetta",
        "Hoi {name},\n\nJe hebt gevraagd om een nieuw wachtwoord voor Ricetta. Kies het via deze link (een uur geldig):\n\n{url}\n\nDaarna log je in met je e-mailadres: {email}\n\nHeb je dit niet zelf gevraagd? Dan kun je deze mail negeren; je wachtwoord blijft hetzelfde.\n" => "Hi {name},\n\nYou asked for a new password for Ricetta. Choose it via this link (valid for one hour):\n\n{url}\n\nAfter that you log in with your email address: {email}\n\nDidn't ask for this yourself? Then you can ignore this email; your password stays the same.\n",
        "Je inloggegevens voor Ricetta" => "Your login details for Ricetta",
        "Hoi {name},\n\nHier zijn je inloggegevens voor Ricetta.\n\nOpen de app: {url}\nNaam: {name}\nTijdelijk wachtwoord: {password}\n\nBij het inloggen kies je zelf een nieuw wachtwoord.\nTip: op de iPhone open je de app in Safari en kies je Deel (soms achter de knop ≡ of ⋯ naast de adresbalk) → Zet op beginscherm.\n\nEet smakelijk!\n{admin}\n" => "Hi {name},\n\nHere are your login details for Ricetta.\n\nOpen the app: {url}\nName: {name}\nTemporary password: {password}\n\nWhen you log in you choose a new password yourself.\nTip: on iPhone, open the app in Safari and choose Share (sometimes behind the ≡ or ⋯ button next to the address bar) → Add to Home Screen.\n\nEnjoy your meal!\n{admin}\n",
        "Wekker" => "Timer",
        "De wekker is afgelopen." => "The timer has gone off.",
        " en " => " and ",
        " meer" => " more",
        "Boodschappen" => "Shopping",
        "Erbij: " => "Added: ",
        " boodschap" => " item",
        " boodschappen" => " items",
        " erbij: " => " added: ",
        "Bekijk dit recept in Ricetta, de gratis receptenapp zonder advertenties." => "View this recipe in Ricetta, the free recipe app without ads.",
        "Dit recept wordt niet meer gedeeld." => "This recipe is no longer shared.",
        "Open het recept" => "Open the recipe",
        "Naar Ricetta" => "Go to Ricetta",
        "Dit is te vaak geprobeerd. Probeer het later nog eens." => "Too many attempts. Please try again later.",
        "Deze uitnodiging klopt niet of is verlopen. Vraag een nieuwe." => "This invitation is not valid or has expired. Ask for a new one.",
        "Dit is je eigen uitnodiging. Stuur hem naar iemand anders." => "This is your own invitation. Send it to someone else.",
        "Je kunt een recept naar hooguit 20 mensen tegelijk sturen." => "You can send a recipe to at most 20 people at a time.",
        "Alleen wie de lijst heeft gemaakt, kan mensen uitnodigen." => "Only the person who made the list can invite people.",
        "Alleen wie de lijst heeft gemaakt, kan iemand weghalen." => "Only the person who made the list can remove someone.",
        "Een lijst kun je met hooguit 10 mensen gebruiken." => "You can use a list with at most 10 people.",
        "Je doet al mee met 20 gedeelde lijsten." => "You are already on 20 shared lists.",
        "Samen boodschappen doen is nog in de proeffase." => "Shopping together is still being tested.",
        "Dit is geen link van Instagram of TikTok." => "This isn't a link from Instagram or TikTok.",
        "Deze link gaat niet naar een video. Kopieer de link bij de video zelf." => "This link doesn't lead to a video. Copy the link from the video itself.",
        "Je hebt vandaag al veel websites opgehaald. Probeer het morgen nog eens, of plak de tekst van het recept." => "You've already fetched a lot of websites today. Try again tomorrow, or paste the text of the recipe.",
        "Je hebt vandaag al veel foto’s opgehaald. Probeer het morgen nog eens." => "You've already fetched a lot of photos today. Try again tomorrow.",
        "Je hebt vandaag al veel video’s opgehaald. Probeer het morgen nog eens, of plak de tekst." => "You've already fetched a lot of videos today. Try again tomorrow, or paste the text.",
        "Je hebt vandaag al veel uitnodigingen gemaakt. Probeer het morgen nog eens." => "You've already made a lot of invitations today. Try again tomorrow.",
        "Je hebt vandaag al veel recepten verstuurd. Probeer het morgen nog eens." => "You've already sent a lot of recipes today. Try again tomorrow.",
        "Dit is je eigen e-mailadres." => "This is your own email address.",
        "Je hebt vandaag al veel mensen uitgenodigd. Probeer het morgen nog eens." => "You've already invited a lot of people today. Try again tomorrow.",
        "Je hebt al 20 uitnodigingen openstaan. Trek er eerst een paar in." => "You already have 20 open invitations. Withdraw a few first.",
        "Nieuwe uitnodiging" => "New invitation",
        "Nieuwe uitnodiging in Ricetta" => "New invitation in Ricetta",
        "{who} wil bij je brigade." => "{who} wants to join your brigade.",
        "{n} mensen willen bij je brigade." => "{n} people want to join your brigade.",
        "{who} wil bij je brigade in Ricetta." => "{who} wants to join your brigade in Ricetta.",
        "Iemand wil bij je brigade in Ricetta." => "Someone wants to join your brigade in Ricetta.",
        "{n} mensen willen bij je brigade in Ricetta." => "{n} people want to join your brigade in Ricetta.",
        "Hoi {name},\n\n{line} Je keukenbrigade is het team met wie jij kookt. Accepteer je dat, dan kunnen jullie elkaar recepten sturen en samen plannen. Jullie zien dan ook elkaars recepten, behalve wat op privé staat.\n\nOpen Ricetta en ga naar het tabblad Brigade. Daar kies je Accepteren of Weigeren.\n{url}\n\nKen je deze persoon niet? Kies dan Weigeren. Wil je hier geen mail meer over? Dat zet je uit bij Instellingen → Meldingen.\n\nTeam Ricetta\n"
            => "Hi {name},\n\n{line} Your kitchen brigade is the team you cook with. If you accept, you can send each other recipes and plan together. You will also see each other's recipes, except the private ones.\n\nOpen Ricetta and go to the Brigade tab. There you choose Accept or Decline.\n{url}\n\nDon't know this person? Then choose Decline. Don't want emails about this? You can switch them off in Settings → Notifications.\n\nTeam Ricetta\n",
        "Geen week ontvangen." => "No week received.",
        "Deze week is te groot om te versturen (te grote foto’s)." => "This week is too large to send (photos too big).",
        "De week kon niet worden verstuurd. Misschien ontvangt deze persoon geen recepten." => "The week couldn't be sent. Maybe this person doesn't receive recipes.",
        "Meldingen werken op dit toestel." => "Notifications work on this device.",
        "Samen plannen staat even uit. Je wijzigingen blijven op dit toestel bewaard." => "Planning together is switched off for a moment. Your changes are kept on this device.",
        "Je doet niet mee met samen plannen." => "You aren't planning together.",
        "Samen plannen is nog in de proeffase." => "Planning together is still being tested.",
        "Je plant al samen met iemand. Stop daar eerst mee." => "You are already planning together with someone. Stop that first.",
        "Kies iemand uit je brigade." => "Choose someone from your brigade.",
        "Alleen de Chef-kok en een Sous-chef kunnen iemand vragen." => "Only the Head chef and a Sous-chef can ask someone.",
        "Alleen de Chef-kok en een Sous-chef kunnen iemand weghalen." => "Only the Head chef and a Sous-chef can remove someone.",
        "Een Sous-chef kan alleen een Apprenti weghalen." => "A Sous-chef can only remove an Apprentice.",
        "Alleen de Chef-kok en een Sous-chef kunnen iemand Sous-chef maken." => "Only the Head chef and a Sous-chef can make someone a Sous-chef.",
        "Alleen de Chef-kok kan dit veranderen." => "Only the Head chef can change this.",
        "De Chef-kok blijft Chef-kok." => "The Head chef stays the Head chef.",
        "Deze persoon doet niet mee." => "This person is not taking part.",
        "Je kunt met hooguit 6 mensen samen plannen." => "You can plan together with at most 6 people.",
        "Deze uitnodiging is er niet meer." => "This invitation is no longer there.",
        "Er staan al 400 weken en diners in jullie omgeving. Verwijder eerst een paar oude." => "You already have 400 weeks and dinners together. Delete a few old ones first.",
        "Dit recept is te groot om te delen (te grote foto)." => "This recipe is too large to share (photo too big).",
        "Jullie omgeving is vol. Verwijder een paar oude weken of diners." => "Your shared space is full. Delete a few old weeks or dinners.",
        "Alleen wie dit heeft gemaakt, kan het voor zichzelf houden." => "Only the person who made this can keep it private.",
        "Dit is niet meer terug te halen." => "This can no longer be restored.",
        "Deze lijst hoort bij samen plannen. Stoppen doe je daar." => "This list belongs to planning together. You can stop there.",
        "Deze lijst hoort bij samen plannen. Mensen vragen doe je daar." => "This list belongs to planning together. You can ask people there.",
    ];
}
