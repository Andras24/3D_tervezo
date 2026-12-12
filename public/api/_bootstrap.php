<?php
declare(strict_types=1);

/**
 * A 3D tervező kis API-ja. A CRM adatbázisát használja (ugyanazok a felhasználók
 * és ügyfelek), de saját munkamenettel fut a saját aldomainjén.
 */

$configFile = __DIR__ . '/config.local.php';
if (!is_file($configFile)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'not_configured', 'message' => 'Hiányzik az api/config.local.php (lásd config.local.example.php).']);
    exit;
}
$GLOBALS['BT_CONFIG'] = require $configFile;

function cfg(string $key, mixed $default = null): mixed
{
    return $GLOBALS['BT_CONFIG'][$key] ?? $default;
}

set_exception_handler(function (Throwable $ex): void {
    error_log('[Butortervezo] ' . $ex);
    json_out(['error' => 'server', 'message' => cfg('debug') ? $ex->getMessage() : 'Szerverhiba.'], 500);
});

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('butortervezo');
session_set_cookie_params([
    'lifetime' => 180 * 24 * 3600,
    'path'     => '/',
    'secure'   => $https,
    'httponly' => true,
    'samesite' => 'Lax',
]);
ini_set('session.gc_maxlifetime', (string)(180 * 24 * 3600));
ini_set('session.use_strict_mode', '1');
session_start();

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = cfg('db');
        $pdo = new PDO(
            sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], $c['port'] ?? 3306, $c['name']),
            $c['user'],
            $c['pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]
        );
    }
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function json_out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function json_in(): array
{
    $raw = file_get_contents('php://input') ?: '';
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

/**
 * Hívás a CRM felé (designer_api.php). A két rendszer adatbázisa külön van,
 * a tervező csak ezen a kapun át kérdezi a CRM-et (belépés, ügyfelek).
 */
function crm(string $action, array $query = [], ?array $body = null): array
{
    $c = cfg('crm');
    if (!is_array($c) || empty($c['url']) || empty($c['key'])) {
        json_out(['error' => 'crm_not_configured', 'message' => 'A CRM kapcsolat nincs beállítva (config.local.php: crm).'], 503);
    }
    $url = $c['url'] . '?' . http_build_query(['action' => $action] + $query);
    $headers = "X-Designer-Key: {$c['key']}\r\nAccept: application/json\r\n";
    $opts = ['method' => $body === null ? 'GET' : 'POST', 'timeout' => 8, 'ignore_errors' => true];
    if ($body !== null) {
        $headers .= "Content-Type: application/json\r\n";
        $opts['content'] = json_encode($body);
    }
    $opts['header'] = $headers;
    $raw = @file_get_contents($url, false, stream_context_create(['http' => $opts]));
    $status = 0;
    foreach ($http_response_header ?? [] as $h) {
        if (preg_match('#^HTTP/\S+ (\d{3})#', $h, $m)) {
            $status = (int)$m[1];
        }
    }
    $data = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($data)) {
        json_out(['error' => 'crm_unreachable', 'message' => 'A CRM nem érhető el.'], 502);
    }
    $data['_status'] = $status;
    return $data;
}

function current_user(): ?array
{
    $u = $_SESSION['user'] ?? null;
    if (!is_array($u)) {
        return null;
    }
    // Óránként újra rákérdezünk a CRM-re, hogy a letiltott felhasználó kiessen.
    if ((int)($_SESSION['checked_at'] ?? 0) < time() - 3600) {
        $r = crm('user', ['id' => $u['id']]);
        if (empty($r['user'])) {
            $_SESSION = [];
            return null;
        }
        $_SESSION['user'] = $u = $r['user'];
        $_SESSION['checked_at'] = time();
    }
    return $u;
}

function require_user(): array
{
    $u = current_user();
    if (!$u) {
        json_out(['error' => 'auth', 'message' => 'Jelentkezz be.'], 401);
    }
    return $u;
}

/**
 * Ki szerkesztheti (mentheti, törölheti) a tervet: a létrehozó, admin szerepkörű
 * felhasználó, vagy – régi, gazdátlan tervnél – bárki, aki be van jelentkezve.
 */
function can_edit_project(array $user, ?int $createdBy): bool
{
    $role = strtolower((string)($user['role'] ?? ''));
    if (in_array($role, ['admin', 'administrator', 'owner', 'superadmin'], true)) {
        return true;
    }
    if ($createdBy === null || $createdBy === 0) {
        return true;
    }
    return (int)$createdBy === (int)($user['id'] ?? 0);
}

/** Írásnál csak a saját oldalról érkező kérést fogadjuk el (CSRF ellen). */
function require_same_origin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return;
    }
    $host = parse_url($origin, PHP_URL_HOST);
    if ($host !== ($_SERVER['HTTP_HOST'] ?? '') && $host !== parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST)) {
        json_out(['error' => 'origin'], 403);
    }
}
