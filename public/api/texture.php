<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

/** Textúrakép feltöltése (a kliens már 1024 px-re kicsinyítve küldi). */
require_user();
require_same_origin();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out(['error' => 'method'], 405);
}
$f = $_FILES['file'] ?? null;
if (!is_array($f) || ($f['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
    json_out(['error' => 'upload', 'message' => 'A feltöltés nem sikerült.'], 400);
}
if ($f['size'] > 4 * 1024 * 1024) {
    json_out(['error' => 'too_large', 'message' => 'A kép legfeljebb 4 MB lehet.'], 413);
}
$info = @getimagesize($f['tmp_name']);
$ext = match ($info[2] ?? 0) {
    IMAGETYPE_JPEG => 'jpg',
    IMAGETYPE_PNG => 'png',
    IMAGETYPE_WEBP => 'webp',
    default => null,
};
if ($ext === null) {
    json_out(['error' => 'type', 'message' => 'Csak JPG, PNG vagy WebP kép tölthető fel.'], 415);
}
$dir = __DIR__ . '/uploads/textures';
if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
    json_out(['error' => 'server', 'message' => 'A feltöltési mappa nem hozható létre.'], 500);
}
$name = bin2hex(random_bytes(12)) . '.' . $ext;
if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
    json_out(['error' => 'server', 'message' => 'A kép mentése nem sikerült.'], 500);
}
json_out(['url' => 'api/uploads/textures/' . $name]);
