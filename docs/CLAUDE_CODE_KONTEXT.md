# Betöltött Claude Code kontextus

Ez a fájl a Claude Code-ból átemelt projektkontextust rögzíti, hogy a munka ott folytatható
legyen, ahol abbamaradt.

## Honnan jött

- Projektmemória: `~/.claude/projects/-Users-hegedusandras-Documents-Programoz-s-3D-tervez-/memory/`
  (`MEMORY.md`, `project-overview.md`, `polyboard.md`).
- Munkamenet-napló: ugyanott `418411f1-e6e2-433a-96dc-1b23bd4c6466.jsonl`
  (2026-12-02 19:58 – 2026-12-04 22:24), amelynek utolsó összefoglalója (2026-12-04 21:09)
  az alábbi állapot forrása.
- A két „scratch” munkaterület (`Claude scratch-workspaces/…2026-12-02…`, `…2026-12-04…`)
  nem tartalmaz projektkódot: az egyik üres, a másik egy 2026-12-04-i, csak képbemenetet
  tartalmazó rövid beszélgetés.

## Projekt

András saját böngészős 3D bútortervezője, a Polyboard logikájával és munkafolyamatával, de
modern, saját látvánnyal. Stack: React/Vite/Three.js + zustand, PHP/MySQL. Élő:
https://3d.hegebutor.hu. Forrás: ez a mappa (2026-12-06 óta git repo). Minden szöveg magyarul.

Kiadási rend: `npm run package` → `release/1_webtarhely_aldomain`, `release/2_crm`,
`release/3_adatbazis` (sorszámozott SQL, következő: 005), `release/OLVASS_EL.txt`
(a `scripts/package.mjs` `MOST` szövegéből).

## Állandó kérés (András)

„Minden funkció amit beleépítesz nagyon látványos és vizuális legyen. Hogy könnyen és
érthetően lehessen tudni mit csinálunk az adott beállítással. Pl egy példa folyamatos látványa.”

A koordinátor kiegészítése: élő visszajelzés húzás közben is (illesztési vezetővonalak,
méretkiírás), és készüljön új release csomag.

## Legutóbbi kérés (elkészült, ellenőrzésre vár)

„Ha mozgatok egy szekrényt akkor az ilyen mágnes hatással illeszkedjen a mellette vagy ráhúzott
szekrény fal stb-re ha közelítem hozzá nagyon. Tehát segítse a pontos illesztést. Ezt lehessen
kikapcsolni is. Illetve mozgatni a bútort ne így tengelyenként lehessen, hanem szinte teljesen
szabadon, intuitívan érzékelje merre szeretném mozgatni. A szekrények méretét lehessen húzással
is megadni a 3d nézeten belül vagy a szekrény szerkesztőjén belül.”

Megvalósítás:

- `src/model/snap.ts` – `footprint()`, `snapMove()`: falhoz (0, `room.width`, `room.depth`) és a
  szomszéd szekrények éleihez igazít, 60 mm-es küszöbbel, 300 mm-es átfedés-tűréssel;
  vezetővonalakat és találatokat ad vissza.
- `src/three/Interaction.tsx` – `useRay`, `useMoveDrag` (padlóra vetített szabad mozgatás,
  OrbitControls kikapcsolása húzás közben, mágnes kikapcsolható vagy Alt-tal megkerülhető,
  `live`/`endLive` miatt egy húzás egy visszavonás), `ResizeHandles` (szélesség/magasság/mélység
  fogantyúk, 10 mm lépés mágnessel, 1 mm nélküle, határok 100–3000 / 100–3000 / 100–1200),
  `SnapGuides` (szaggatott narancs vonalak + felirat), `ScreenSize` (képernyő-állandó fogantyú).
- `src/store.ts` – `magnet`/`toggleMagnet` (localStorage `butortervezo.magnet`), `guides`,
  `liveBase`/`beginLive`/`live`/`endLive`.
- `src/three/Scene.tsx` – MoveGizmo és TransformControls kivéve, `SnapGuides` be.
- Felület: mágnes gomb a `ViewBar`-ban, „Mágneses illesztés” a menüben (G), súgó a húzásról.

Korábbi, szintén elkészült lépések: Polyboard-szerű felület (menüsor, ribbon, Projekt/Szekrény
mód, fa, dokkolt nézetek, nézetkapcsolók, drót/takart, ortho, robbantott), szerkezeti szabályok
és elnevezett szabálykészletek, „Új szekrény” párbeszéd élő előnézettel, szekrény-szerkesztő
2D elölnézettel és dokkolt 3D/oldalnézettel, szabálykészlet-választó „módosítva” jelvénnyel,
szabásjegyzék, anyag/vasalatkönyvtár, Egger dekorok.

## Hibák és tanulságok

- TS2783 duplikált kulcs a `parts` szórásakor → `cab.parts ?? {…}`.
- Nem használt importok a `Scene.tsx`-ben a MoveGizmo törlése után → eltávolítva.
- drei `Html` méretfeliratok a modálok fölé kerültek → modál `z-index: 16777300`.
- Húzás utáni kattintás zónát jelölt ki → `e.delta > 4` ellenőrzés.
- A fogantyúk kicsik voltak kicsinyítéskor, majd nagyok `px=30`-nál → `px=20`, kisebb kúp/gömb;
  ez még ellenőrizetlen.
- András visszajelzése: a csatlakozási sorrend listája nem tetszett → kivéve, helyette
  Tető/Fenék/Lábazat legördülők.

## Ellenőrzött működés (böngészőben)

- Új szekrény párbeszéd, szerkesztő dokkokkal, Szabályok párbeszéd mindkét változata.
- Mozgatás illesztéssel: a szekrény pontosan x=2000, z=0-ra ugrott a szomszéd mellé.
- Magasság átméretezés 720 → 1040, 10 mm-es lépésekben, egy visszavonással.
- Szélesség átméretezés 600 → 760 a szerkesztőben, a dokkok élőben frissültek.
- `tests/geometry.test.ts`: a tesztek zöldek (lapok jelenléte, fiókszabály, polc-hátralépés,
  szabálykészlet-normalizálás, `snapMove`); a legutóbbi futáskor 23 eset futott át.

## A napló összefoglalója óta történt (2026-12-06-i ellenőrzés)

A munkamenet-összefoglaló (2026-12-04 21:09) után a projekt tovább fejlődött:

- **Helyiség-szerkesztő elkészült.** `src/model/walls.ts` (falhossz, sarokszög, falszög,
  eltolás, tükrözés, osztás, nyílások, falhurkok, sarokkitöltők, `rectWalls`/`lShapeWalls`),
  `src/three/Walls.tsx`, `src/ui/FloorPlan.tsx` (falak rajzolása az alaprajzon),
  `src/ui/RoomInspector.tsx` (falmagasság, ablak / ajtó / boltív / felső elem, sarokszög),
  `src/ui/ColorField.tsx` (alappaletta, RAL, HEX). A `release/OLVASS_EL.txt` szerint ez már
  kiment: csak az `1_webtarhely_aldomain/` tartalmát kell feltölteni, SQL és CRM nem változott;
  a régi tervek helyiségéből automatikusan négy fal lesz, változatlan mérettel.
- **Tesztkészlet:** `tests/geometry.test.ts` + `tests/walls.test.ts` → `npx vitest run`:
  2 fájl, 34 teszt zöld; `npx tsc --noEmit -p .` hibátlan (2026-12-06).
- A fenti „Ellenőrzött működés” és a hibatanulságok a 2026-12-04-i állapotra vonatkoznak.

## Nyitott feladatok

1. Munkalap a helyiségben (a `worktop` fogalom már a típusokban és a ribbonban szerepel).
2. A fogantyúméret ellenőrzése a `px=20` beállítás után; a kamera felé mutató mélység-fogantyú
   elrejtése ortho nézetben.
3. L-alakú és sarok korpusz, élzárási tábla.
4. Fúrások, vasalatok automatikus elhelyezése.
5. Kimenetek: OptiCut/CSV, DXF, MPR, címkék, ajánlat. A `.pb-cab` zárt bináris, ezért a
   partneregyüttműködés az OptiCut/CSV/DXF/MPR útvonalon megy.

## Munkamód

A mappa 2026-12-06 óta git alatt van (`main` ág, kezdő commit: c8ad4df), és a fájlokon más
eszköz is dolgozhat (2026-12-06-án 22:15-kor több `src/ui` fájl frissült). Szerkesztés előtt
érdemes `git status`-szal megnézni a nem commitolt változásokat.
