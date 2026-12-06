<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

// Az ügyfelek a CRM-ből jönnek (csak olvasás), a tervező adatbázisában csak az azonosító és a név marad meg.
require_user();
$r = crm('customers', ['q' => trim((string)($_GET['q'] ?? ''))]);
json_out(['customers' => $r['customers'] ?? []]);
