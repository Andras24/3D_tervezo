# Bútortervező (3D)

Böngészős 3D bútortervező a Polyboard logikája szerint: korpuszok, zónákra osztás
(válaszfalak, fix polcok), állítható polcok, ajtók, bukóajtók, fiókok, anyagok,
látványterv és szabásjegyzék.

## Fejlesztés a gépen

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # a geometria és a szabásjegyzék tesztjei
npm run build    # éles változat a dist/ mappába
npm run package  # feltöltési csomag a release/ mappába (lásd lent)
```

Ha a `node`/`npm` „Library not loaded: …libsimdjson…” hibával leáll, a Homebrew-s Node
telepítés sérült (egy frissítés után nem egyezik a simdjson könyvtárral). Javítás:

```bash
brew update && brew upgrade node
# ha még mindig hibás:
brew reinstall simdjson node
```

Node nélkül is megnézhető a kész változat: `cd dist && python3 -m http.server 8000`,
majd böngészőben http://localhost:8000 (ilyenkor „Helyi mód”-ban fut).

## camelRun ügynök (szerveroldali)

A `scripts/camelrun.mjs` a camelRun (Claude Managed Agents) kompatibilis API-t használja,
ezért a hívás a szerveren történik, a böngészőben soha. A kulcs csak környezeti változóban él
(`CAMELRUN_API_KEY`, lásd `.env.example`), a kódba nem kerül bele.

```bash
CAMELRUN_API_KEY=cr_live_… npm run camelrun
# más modell (pl. a kezdő kredithez): CAMELRUN_MODEL=azure/gpt-6-luna npm run camelrun
```

A szkript felhő-környezetet, ügynököt és munkamenetet hoz létre a `https://run.camelai.com/anthropic`
végponton, elküld egy üzenetet, megvárja az ügynök válaszát és a hiba nélküli lezárást
(`session.status_idle`, `end_turn`), majd ugyanabban a munkamenetben egy folytatást is kipróbál.

## Két külön rendszer: tervező és CRM

A tervezőnek **saját adatbázisa** van, a CRM adatbázisához nem nyúl. A két rendszer
egyetlen kapun át beszél: a CRM-ben lévő `designer_api.php`-n, közös titkos kulccsal.
Ezen keresztül a tervező csak két dolgot kér: ellenőrzi a belépést (CRM-es e-mail és jelszó),
és lekéri az ügyfelek nevét. Ír a CRM-be semmit nem.

## Feltöltési csomag

`npm run package` után a `release/` mappában minden a helye szerint van szétválogatva:

- `1_webtarhely_aldomain/` – a tervező aldomainjének gyökerébe (ez a dist tartalma)
- `2_crm/` – a CRM gyökerébe (`designer_api.php`)
- `3_adatbazis/` – SQL frissítések a tervező adatbázisához, sorszámozva
- `OLVASS_EL.txt` – rövid leírás

Az adatbázis-frissítések a `database/` mappában vannak, sorszámmal (`001_…`, `002_…`),
mindegyiket egyszer kell lefuttatni.

## Feltöltés a tárhelyre (saját aldomain)

1. A tárhelyen hozz létre egy **új, üres adatbázist** a tervezőnek, és futtasd le benne
   (pl. phpMyAdminban) a `database/` mappa SQL fájljait sorrendben.
2. Találj ki egy hosszú véletlen kulcsot (legalább 24 karakter). Írd be a CRM
   `config.local.php`-jába: `'designer_api_key' => 'a-kulcs',` és töltsd fel a CRM-be a
   `designer_api.php` fájlt (a CRM gyökerébe, az `index.php` mellé).
3. `npm run build`, majd a **dist/** mappa teljes tartalmát töltsd fel az aldomain gyökerébe.
4. Az aldomainen az `api/` mappában másold le a `config.local.example.php`-t `config.local.php`
   néven: ide az új adatbázis adatai és a CRM címe + ugyanaz a kulcs kerül.
5. Belépés a CRM-es e-mail címmel és jelszóval. Ezután a tervek a szerverre menthetők és ügyfélhez rendelhetők.

Szerver nélkül „Helyi mód”-ban fut: a terv a böngészőben automatikusan mentődik, és fájlba
(.butorterv.json) is menthető/megnyitható.

## Frissítés (2. lépés: anyag- és vasalatkönyvtár)

1. A tervező adatbázisában futtasd le egyszer: `database/002_konyvtar.sql` (phpMyAdmin → SQL).
2. Töltsd fel a **dist/** mappa tartalmát (felülírva a régit). Az `api/config.local.php` maradjon a helyén.
   Az `api/uploads/` mappa legyen írható (ide kerülnek a feltöltött textúraképek).
3. A CRM-be töltsd fel a frissített `crm/designer_api.php`-t (a CRM gyökerébe), ettől működik
   a „Átvétel a CRM szerelvénytárából” gomb.

Az első belépéskor a szerveres könyvtár automatikusan feltöltődik az alap anyagokkal és vasalatokkal
(és a böngészőben addig felvett tételekkel).

## Frissítés (Egger dekorok)

A tervező adatbázisában futtasd le egyszer: `database/003_egger_dekorok.sql`. Ez 408 Egger dekort
tesz a lapanyag-könyvtárba, a dekorkód és felület szerint elnevezve (pl. `H1145 ST10`), Egger szállítóval,
2800×2070 táblamérettel (PerfectSense PM/TM/PG/PA: 19 mm, a többi 18 mm). Ár nincs benne. A webtárhely
fájljai nem változtak. A már meglévő, azonos azonosítójú tételeket nem írja felül.
Utána a `database/004_egger_szinek.sql` 249 dekornak valós színt ad (a JAF Holz EDC26+ katalógus mintáiból mérve).

## Frissítés (helyiség szerkesztő)

Csak a webtárhely fájljai változtak (`release/1_webtarhely_aldomain`), adatbázis- és CRM-változás nincs.
A régi tervek helyiségéből automatikusan négy fal lesz.

- Belépés: eszközszalag → Helyiség → Szerkesztés, dupla kattintás a fában a „Helyiség” sorra, vagy Beállítások menü.
- Alaprajz (2D) és 3D egymás mellett; a falak rajzolhatók (W), a sarokpontok és falak húzhatók, a hossz begépelhető.
- Falanként: hossz, vastagság, magasság (alapból a belmagasság), sarokszög (helyszíni felméréshez), szín.
- Nyílások és elemek: ablak, ajtó (nyitásiránnyal vagy átjáróként), boltív, felső elem (koffer/szemöldök a plafonig).
- Színek: alapszín-paletta, RAL Classic kód (`src/model/ral.ts`, tájékoztató képernyős értékek) és HEX kód.
- A modell: `src/model/walls.ts`, a felület: `src/ui/FloorPlan.tsx`, `src/ui/RoomInspector.tsx`, 3D: `src/three/Walls.tsx`.

## Felépítés

- `src/model/` – adatmodell és számítások (mm-ben). `geometry.ts` állítja elő a korpuszból a lapokat,
  `cutlist.ts` a szabásjegyzéket (kész és szabási méret), `hardware.ts` a vasalatlistát, `zones.ts` a zónák felosztását.
- `src/library.ts`, `src/ui/Library.tsx` – anyag- és vasalatkönyvtár (szerveren vagy a böngészőben).
- `src/three/` – 3D nézet (Three.js / react-three-fiber), procedurális textúrák.
- `src/ui/` – felület (eszköztár, elemlista, tulajdonságpanel, szabásjegyzék, szerveres mentés).
- `public/api/` – PHP API (saját adatbázis a terveknek; belépés és ügyfelek a CRM `designer_api.php`-n keresztül).

## Következő lépések

2. Anyag- és vasalatadatbázis kezelőfelülettel (a CRM szerelvénytárára építve).
3. Polyboard-kompatibilis export (.pb-cab / .pb-proj).
4. Összekötések, vasalatok automatikus elhelyezése, CNC-kimenet, asztali verzió.
