<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$user = require_user();
$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

if ($method === 'GET' && $id === 0) {
    // Keresés név és ügyfélnév szerint; előnézethez a helyiség adatai is jönnek.
    $q = trim((string)($_GET['q'] ?? ''));
    $sql = 'SELECT id, name, customer_id, customer_name, updated_at, updated_by_name AS updated_by, created_by,
                   JSON_EXTRACT(data, \'$.room\') AS room
              FROM furniture_projects';
    $params = [];
    if ($q !== '') {
        $sql .= ' WHERE name LIKE ? OR customer_name LIKE ?';
        $params = ['%' . $q . '%', '%' . $q . '%'];
    }
    $sql .= ' ORDER BY updated_at DESC LIMIT 200';
    $rows = q($sql, $params)->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int)$row['id'];
        $row['created_by'] = $row['created_by'] === null ? null : (int)$row['created_by'];
        $row['can_edit'] = can_edit_project($user, $row['created_by']);
        $row['room'] = is_string($row['room'] ?? null) ? json_decode($row['room'], true) : null;
    }
    unset($row);
    json_out(['projects' => $rows]);
}

if ($method === 'GET') {
    $row = q('SELECT id, name, customer_id, customer_name, data, created_by, updated_at, updated_by_name AS updated_by FROM furniture_projects WHERE id = ?', [$id])->fetch();
    if (!$row) {
        json_out(['error' => 'not_found'], 404);
    }
    $row['id'] = (int)$row['id'];
    $row['created_by'] = $row['created_by'] === null ? null : (int)$row['created_by'];
    $row['can_edit'] = can_edit_project($user, $row['created_by']);
    $row['data'] = json_decode($row['data'], true);
    json_out(['project' => $row]);
}

require_same_origin();

if ($method === 'POST') {
    $in = json_in();
    $name = mb_substr(trim((string)($in['name'] ?? '')), 0, 190) ?: 'Névtelen terv';
    $data = $in['data'] ?? null;
    if (!is_array($data) || ($data['version'] ?? null) !== 1) {
        json_out(['error' => 'invalid', 'message' => 'Érvénytelen terv.'], 422);
    }
    $customer = is_array($data['customer'] ?? null) ? $data['customer'] : null;
    $customerId = $customer && (int)($customer['id'] ?? 0) > 0 ? (int)$customer['id'] : null;
    $customerName = $customerId ? mb_substr((string)($customer['name'] ?? ''), 0, 190) : null;
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    if (strlen($json) > 8 * 1024 * 1024) {
        json_out(['error' => 'too_large', 'message' => 'A terv túl nagy.'], 413);
    }
    if ($id > 0) {
        $row = q('SELECT created_by, updated_at FROM furniture_projects WHERE id = ?', [$id])->fetch();
        if (!$row) {
            json_out(['error' => 'not_found'], 404);
        }
        if (!can_edit_project($user, $row['created_by'] === null ? null : (int)$row['created_by'])) {
            json_out(['error' => 'forbidden', 'message' => 'Ezt a tervet más hozta létre: csak megnyitni tudod, menteni nem.'], 403);
        }
        // Ütközésvédelem: ha a kliens a betöltött verziót küldi, és azóta más is mentett,
        // nem írjuk felül csendben a másik munkáját.
        $expected = isset($in['expected_updated_at']) ? (string)$in['expected_updated_at'] : '';
        if ($expected !== '' && $expected !== (string)$row['updated_at']) {
            json_out([
                'error' => 'conflict',
                'message' => 'A terv időközben módosult a szerveren. Nyisd meg újra a Tervek listából, hogy ne veszítsd el a másik mentését.',
                'updated_at' => $row['updated_at'],
            ], 409);
        }
        q(
            'UPDATE furniture_projects SET name = ?, customer_id = ?, customer_name = ?, data = ?, updated_by = ?, updated_by_name = ? WHERE id = ?',
            [$name, $customerId, $customerName, $json, $user['id'], $user['name'], $id]
        );
        $savedAt = q('SELECT updated_at FROM furniture_projects WHERE id = ?', [$id])->fetch()['updated_at'] ?? null;
    } else {
        q(
            'INSERT INTO furniture_projects (name, customer_id, customer_name, data, created_by, updated_by, updated_by_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$name, $customerId, $customerName, $json, $user['id'], $user['id'], $user['name']]
        );
        $id = (int)db()->lastInsertId();
        $savedAt = q('SELECT updated_at FROM furniture_projects WHERE id = ?', [$id])->fetch()['updated_at'] ?? null;
    }
    json_out(['id' => $id, 'updated_at' => $savedAt]);
}

if ($method === 'DELETE' && $id > 0) {
    $row = q('SELECT created_by FROM furniture_projects WHERE id = ?', [$id])->fetch();
    if (!$row) {
        json_out(['error' => 'not_found'], 404);
    }
    if (!can_edit_project($user, $row['created_by'] === null ? null : (int)$row['created_by'])) {
        json_out(['error' => 'forbidden', 'message' => 'Ezt a tervet más hozta létre, ezért nem törölheted.'], 403);
    }
    q('DELETE FROM furniture_projects WHERE id = ?', [$id]);
    json_out(['ok' => true]);
}

json_out(['error' => 'method'], 405);
