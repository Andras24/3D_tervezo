<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

/**
 * Anyag- és vasalatkönyvtár. A tételek JSON-ként tárolódnak (a tervező adatmodellje szerint),
 * azonosítójuk a kliensen készül, így a helyi és a szerveres könyvtár ugyanazt a formát használja.
 */
$user = require_user();
$method = $_SERVER['REQUEST_METHOD'];
$types = ['material', 'hardware'];

if ($method === 'GET') {
    $out = ['materials' => [], 'hardware' => []];
    // Rendezés PHP-ben: egyes MySQL verziók sok TEXT sor rendezésénél „Out of sort memory” hibát adnak.
    $rows = q('SELECT type, data, sort_order, updated_at FROM library_items')->fetchAll();
    usort($rows, fn($a, $b) => [(int)$a['sort_order'], $a['updated_at']] <=> [(int)$b['sort_order'], $b['updated_at']]);
    foreach ($rows as $row) {
        $item = json_decode($row['data'], true);
        if (is_array($item)) {
            $out[$row['type'] === 'material' ? 'materials' : 'hardware'][] = $item;
        }
    }
    json_out($out);
}

require_same_origin();

function lib_validate(string $type, mixed $item): array
{
    if (!is_array($item) || !is_string($item['id'] ?? null) || !preg_match('/^[A-Za-z0-9_.-]{1,64}$/', $item['id'])) {
        json_out(['error' => 'invalid', 'message' => 'Érvénytelen tétel.'], 422);
    }
    if (trim((string)($item['name'] ?? '')) === '') {
        json_out(['error' => 'invalid', 'message' => 'A név kötelező.'], 422);
    }
    unset($item['orphan']);
    $json = json_encode($item, JSON_UNESCAPED_UNICODE);
    if (strlen($json) > 64 * 1024) {
        json_out(['error' => 'too_large', 'message' => 'A tétel túl nagy (a textúrát fájlként töltsd fel).'], 413);
    }
    return [$item['id'], $json];
}

$action = $_GET['action'] ?? '';

if ($method === 'POST' && $action === 'seed') {
    // Első indítás: az alap könyvtár feltöltése, csak ha még üres.
    if (q('SELECT COUNT(*) AS n FROM library_items')->fetch()['n'] > 0) {
        json_out(['ok' => true, 'seeded' => false]);
    }
    $in = json_in();
    $i = 0;
    foreach (['material' => 'materials', 'hardware' => 'hardware'] as $type => $key) {
        foreach (($in[$key] ?? []) as $item) {
            [$id, $json] = lib_validate($type, $item);
            q('INSERT IGNORE INTO library_items (type, id, data, sort_order, updated_by) VALUES (?, ?, ?, ?, ?)', [$type, $id, $json, $i++, $user['id']]);
        }
    }
    json_out(['ok' => true, 'seeded' => true]);
}

$type = (string)($_GET['type'] ?? '');
if (!in_array($type, $types, true)) {
    json_out(['error' => 'type'], 400);
}

if ($method === 'POST') {
    [$id, $json] = lib_validate($type, json_in());
    $next = (int)q('SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM library_items')->fetch()['n'];
    q(
        'INSERT INTO library_items (type, id, data, sort_order, updated_by) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE data = VALUES(data), updated_by = VALUES(updated_by)',
        [$type, $id, $json, $next, $user['id']]
    );
    json_out(['ok' => true]);
}

if ($method === 'DELETE') {
    q('DELETE FROM library_items WHERE type = ? AND id = ?', [$type, (string)($_GET['id'] ?? '')]);
    json_out(['ok' => true]);
}

json_out(['error' => 'method'], 405);
