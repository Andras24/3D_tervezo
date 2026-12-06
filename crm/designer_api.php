<?php
declare(strict_types=1);

/**
 * Kapcsolat a 3D bútortervezőhöz (külön aldomain, külön adatbázis).
 * A tervező szervere hívja, közös titkos kulccsal (config.local.php: 'designer_api_key').
 * Csak a belépés ellenőrzését, az ügyfelek és a szerelvénytár olvasását engedi, a CRM adataiba nem ír.
 */
require_once __DIR__ . '/app/db.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function dapi_out(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

$key = (string)config('designer_api_key', '');
$given = (string)($_SERVER['HTTP_X_DESIGNER_KEY'] ?? '');
if (strlen($key) < 24 || !hash_equals($key, $given)) {
    dapi_out(['error' => 'forbidden'], 403);
}

try {
    $action = (string)($_GET['action'] ?? '');

    if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode(file_get_contents('php://input') ?: '', true);
        $email = mb_strtolower(trim((string)($in['email'] ?? '')));
        $pass = (string)($in['password'] ?? '');
        $row = query('SELECT id, name, email, role, password_hash FROM users WHERE email = ? AND is_active = 1', [$email])->fetch();
        // Időzítéses támadás ellen nem létező címnél is lefut az ellenőrzés.
        $hash = $row['password_hash'] ?? '$2y$10$abcdefghijklmnopqrstuuJ3HEpp0VQ0n8Jm4gk1t7mFh0eqW0cVK';
        if (!password_verify($pass, $hash) || !$row) {
            dapi_out(['error' => 'credentials'], 401);
        }
        dapi_out(['user' => ['id' => (int)$row['id'], 'name' => $row['name'], 'email' => $row['email'], 'role' => $row['role']]]);
    }

    if ($action === 'user') {
        $row = query('SELECT id, name, email, role FROM users WHERE id = ? AND is_active = 1', [(int)($_GET['id'] ?? 0)])->fetch();
        dapi_out(['user' => $row ?: null]);
    }

    if ($action === 'customers') {
        $term = trim((string)($_GET['q'] ?? ''));
        $rows = $term === ''
            ? query('SELECT id, name FROM customers ORDER BY id DESC LIMIT 30')->fetchAll()
            : query('SELECT id, name FROM customers WHERE name LIKE ? ORDER BY name LIMIT 30', ['%' . $term . '%'])->fetchAll();
        dapi_out(['customers' => $rows]);
    }

    if ($action === 'fittings') {
        // A szerelvénytár tételei, hogy a tervező könyvtárába át lehessen venni őket.
        $rows = query(
            'SELECT f.id, f.name, f.unit, t.name AS type_name
               FROM fittings f
               JOIN fitting_types t ON t.id = f.type_id
              ORDER BY t.sort_order, t.name, f.sort_order, f.name'
        )->fetchAll();
        dapi_out(['fittings' => $rows]);
    }

    dapi_out(['error' => 'unknown'], 400);
} catch (Throwable $ex) {
    error_log('[CRM designer_api] ' . $ex);
    dapi_out(['error' => 'server'], 500);
}
