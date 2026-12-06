<?php
// Másold le config.local.php néven ebbe az api mappába. Ez a fájl ne kerüljön verziókezelésbe.
return [
    'debug' => false,

    // A tervező SAJÁT adatbázisa (nem a CRM-é). A tárhelyen hozz létre neki egy új adatbázist.
    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'name' => 'butortervezo',
        'user' => 'felhasznalo',
        'pass' => 'jelszo',
    ],

    // Kapcsolat a CRM-hez: belépés a CRM-es fiókkal és az ügyfelek listája.
    // A 'key' ugyanaz legyen, mint a CRM config.local.php-jában a 'designer_api_key' (legalább 24 karakter).
    'crm' => [
        'url' => 'https://crm.hegebutor.hu/designer_api.php',
        'key' => 'ide-egy-hosszu-veletlen-kulcs',
    ],
];
