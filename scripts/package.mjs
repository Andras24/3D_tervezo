// Feltöltési csomag összeállítása a release/ mappába (npm run package).
// A mappák neve megmondja, mi hova kerül.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Ebben a kiadásban mit kell feltölteni / lefuttatni (minden kiadásnál frissítendő).
const MOST = `EBBEN A FRISSÍTÉSBEN
    - Felső elem: a falból kinyúló doboz helyett egyenes tetejű átjáró a falban (mint a boltív,
      csak egyenes tetővel); fölötte a falsáv a felső elem, a magassága megadható.
      A régi tervek felső elemei betöltéskor automatikusan átjáróvá alakulnak.
    - A padló rácsa csak a helyiségen belül látszik; falszerkesztés közben marad a nagy rács.
    - Csak az 1_webtarhely_aldomain/ tartalmát kell feltölteni (felülírva a régit).
    - A CRM fájl és az adatbázis NEM változott, SQL-t most nem kell futtatni.
    - Benne van az előző frissítés is (helyiség szerkesztő: falak, sarokszög, nyílások, színek).
`;

const out = 'release';
rmSync(out, { recursive: true, force: true });
const web = join(out, '1_webtarhely_aldomain');
const crm = join(out, '2_crm');
const db = join(out, '3_adatbazis');
for (const d of [web, crm, db]) mkdirSync(d, { recursive: true });

cpSync('dist', web, { recursive: true });
cpSync('crm', crm, { recursive: true });
cpSync('database', db, { recursive: true });

const sql = readdirSync('database').filter((f) => f.endsWith('.sql')).sort();
writeFileSync(
  join(out, 'OLVASS_EL.txt'),
  `HegeBútor 3D tervező – feltöltési csomag
=========================================

${MOST}

1_webtarhely_aldomain/
    A tervező aldomainjének gyökerébe kerül a mappa TELJES TARTALMA
    (a rejtett .htaccess fájlokkal együtt). Felülírhatod vele a régit.
    Ami a tárhelyen marad, ne töröld: api/config.local.php és api/uploads/.

2_crm/
    A CRM gyökerébe (az index.php mellé) kerül: designer_api.php.
    Ez a kapu a tervező és a CRM között (belépés, ügyfelek, szerelvénytár; a CRM-be nem ír).

3_adatbazis/
    A TERVEZŐ adatbázisában kell lefuttatni (phpMyAdmin → SQL), NEM a CRM-ében.
    Mindegyiket csak egyszer, sorrendben. Ami már lefutott, azt nem kell újra.
${sql.map((f) => `      - ${f}`).join('\n')}
`,
);
console.log('Kész: release/');
