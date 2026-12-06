<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$action = $_GET['action'] ?? 'me';

if ($action === 'me') {
    json_out(['user' => current_user()]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out(['error' => 'method'], 405);
}
require_same_origin();

if ($action === 'login') {
    if ((int)($_SESSION['lock_until'] ?? 0) > time()) {
        json_out(['error' => 'locked', 'message' => 'Túl sok próbálkozás. Próbáld újra 5 perc múlva.'], 429);
    }
    $in = json_in();
    $r = crm('login', [], ['email' => (string)($in['email'] ?? ''), 'password' => (string)($in['password'] ?? '')]);
    if (empty($r['user'])) {
        $_SESSION['fails'] = ($_SESSION['fails'] ?? 0) + 1;
        if ($_SESSION['fails'] >= 5) {
            $_SESSION['lock_until'] = time() + 300;
            $_SESSION['fails'] = 0;
        }
        json_out(['error' => 'credentials', 'message' => 'Hibás e-mail cím vagy jelszó.'], 401);
    }
    session_regenerate_id(true);
    $_SESSION['user'] = $r['user'];
    $_SESSION['checked_at'] = time();
    $_SESSION['fails'] = 0;
    json_out(['user' => $r['user']]);
}

if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    json_out(['ok' => true]);
}

json_out(['error' => 'unknown'], 400);
