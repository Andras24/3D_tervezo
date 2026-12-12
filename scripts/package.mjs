// Feltöltési csomag összeállítása a release/ mappába (npm run package).
// A mappák neve megmondja, mi hova kerül.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Ebben a kiadásban mit kell feltölteni / lefuttatni (minden kiadásnál frissítendő).
const MOST = `EBBEN A FRISSÍTÉSBEN (Blum katalógus 2024/2025 betöltése)
    - Csak az 1_webtarhely_aldomain/ tartalmát kell feltölteni (felülírja az api/ mappát is!).
    - Az adatbázis NEM változott, SQL-t most nem kell futtatni.
    - A 2_crm/designer_api.php NEM változott, azt nem kell újra feltölteni.
    - A korábbi kiadás minden javítása is benne van.
    - Vasalatkönyvtár: a Blum tételek a katalógus valódi cikkszámaival (CLIP top BLUMOTION, 155°/170°,
      MODUL pántok, szerelőtalpak, TIP-ON, TANDEMBOX antaro, LEGRABOX, MERIVOBOX, MOVENTO, TANDEM,
      AVENTOS HK top / HK-S / HK-XS / HKi / HL / HS / HF). A korábbi, becsült „Blum” tételek
      (fogantyú, polctartó, Minifix stb.) és a CRM-ből átvehető szerelvények kikerültek.
      A katalógusban nincs ár: az árat a Könyvtárban kell beírni, és az megmarad.
    - Fiókrendszer választásakor a tervező a korpusz mélységéhez a leghosszabb beférő NL-t választja,
      és a katalógus képletével számolja a fiók lapjait (pl. antaro: fenéklap LW−75 × NL−24,
      hátfal LW−87 × 84). Fa fióknál (MOVENTO, TANDEM): belső szélesség LW−42, hossz NL−10.
    - 3D: a fém kávás fiókoknál a káva látszik (a katalógus szerinti magassággal).
    - Vasalatlista és CSV: a tényleges NL-hez tartozó sín- és káva-cikkszám szerepel.
    - Blum pántnál a vasalatlista pántonként szerelőtalpat is számol (CLIP: 173L6100, MODUL: 193L6100).
    - Bukóajtó Blum pánttal: pántok helyett AVENTOS HK top erőhordozó készlet a teljesítményfaktor
      szerint (LF = ajtómagasság × előlapsúly), takarósapkával és előlaprögzítővel. Ha a HK top nem jó
      (pl. 600 mm-nél magasabb ajtó), a HL top (300–580 mm, emelőkarral és keresztstabilizátorral), majd
      a HS top (350–800 mm, emelőkarral) készletet választja magasság és előlapsúly szerint.
      800 mm fölött a lista jelzi, hogy két előlappal HF top kell, kézzel felvéve.
    - Szekrény szerkesztő: a zóna fülön is választható a zónához tartozó vasalat (pánt, fiókrendszer,
      fogantyú, polctartó).
    - Vasalatválasztás gyorskeresővel: gépelésre szűr a névre és a cikkszámra (ékezet nélkül is).
    - Javítva: bukóajtónál a két pánt furatai a furatlistában eddig egy helyre kerültek.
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

// macOS szemetet (`.DS_Store`) ne vigyük fel a tárhelyre.
for (const f of readdirSync(out, { recursive: true })) {
  if (String(f).endsWith('.DS_Store')) rmSync(join(out, String(f)), { force: true });
}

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
