<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$user = require_user();
$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

if ($method === 'GET' && $id === 0) {
    $rows = q(
        'SELECT id, name, customer_id, customer_name, updated_at, updated_by_name AS updated_by
           FROM furniture_projects
          ORDER BY updated_at DESC
          LIMIT 200'
    )->fetchAll();
    json_out(['projects' => $rows]);
}

if ($method === 'GET') {
    $row = q('SELECT id, name, customer_id, customer_name, data, updated_at FROM furniture_projects WHERE id = ?', [$id])->fetch();
    if (!$row) {
        json_out(['error' => 'not_found'], 404);
    }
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
        if (!q('SELECT 1 FROM furniture_projects WHERE id = ?', [$id])->fetch()) {
            json_out(['error' => 'not_found'], 404);
        }
        q(
            'UPDATE furniture_projects SET name = ?, customer_id = ?, customer_name = ?, data = ?, updated_by = ?, updated_by_name = ? WHERE id = ?',
            [$name, $customerId, $customerName, $json, $user['id'], $user['name'], $id]
        );
    } else {
        q(
            'INSERT INTO furniture_projects (name, customer_id, customer_name, data, created_by, updated_by, updated_by_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$name, $customerId, $customerName, $json, $user['id'], $user['id'], $user['name']]
        );
        $id = (int)db()->lastInsertId();
    }
    json_out(['id' => $id]);
}

if ($method === 'DELETE' && $id > 0) {
    q('DELETE FROM furniture_projects WHERE id = ?', [$id]);
    json_out(['ok' => true]);
}

json_out(['error' => 'method'], 405);
