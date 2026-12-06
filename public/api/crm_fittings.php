<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

// A CRM szerelvénytárának tételei (csak olvasás), a könyvtárba átvételhez.
require_user();
$r = crm('fittings');
if (($r['_status'] ?? 200) >= 400) {
    json_out(['error' => 'crm', 'message' => 'A CRM nem adta ki a szerelvénytárat. Frissítsd a CRM-ben a designer_api.php-t.'], 502);
}
json_out(['fittings' => $r['fittings'] ?? []]);
