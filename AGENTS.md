# Bútortervező (3D) – projektútmutató

Böngészős 3D bútortervező a Polyboard logikája és munkafolyamata szerint, modern, saját
látvánnyal. Élő verzió: https://3d.hegebutor.hu. Ez a mappa a forrás (git repo, `main` ág).

Ez a fájl a Claude Code-ban felhalmozott projektmemóriából és a legutóbbi munkamenet
összefoglalójából készült, hogy a kontextus itt is meglegyen. Részletek:
`docs/CLAUDE_CODE_KONTEXT.md`, `docs/POLYBOARD_JEGYZETEK.md`, `README.md`.

## Nyelv

Minden felhasználónak szóló szöveg, felületi szöveg, dokumentáció és kiadási leírás **magyarul**.

## Stack és parancsok

React 19 + Vite 7 + TypeScript (`tsc -b`), `@react-three/fiber` + `drei`, three 0.180,
zustand, vitest. A szerveroldal PHP/MySQL (`public/api/`).

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest (geometria, szabásjegyzék, illesztés)
npm run build    # tsc -b && vite build -> dist/
npm run package  # build + scripts/package.mjs -> release/
```

## Architektúra

- `src/model/` – adatmodell mm-ben: `types.ts`, `defaults.ts`, `normalize.ts`, `zones.ts`,
  `geometry.ts` (korpusz → lapok), `cutlist.ts` (szabásjegyzék), `hardware.ts`, `snap.ts`
  (mágneses illesztés), `presets.ts`, `walls.ts` (falak, sarokszög, nyílások, falhurkok), `shape.ts` (lapalak: síktengelyek,
  kontúr, kivágások), `placement.ts` (polc/válaszfal berajzolásának helye és méretei), `blumCatalog.ts` (Blum 2024/2025 katalógus: cikkszámok, NL-hosszak, fiókszabási képletek).
- `src/three/` – `Scene.tsx`, `CabinetView.tsx`, `Interaction.tsx` (szabad mozgatás,
  húzásos méretezés, `SnapGuides`, `ScreenSize`), `Walls.tsx`, `DimLine.tsx` (3D méretvonal), `HardwareView.tsx` (pántok, polctartók,
  fióksínek), `shapeGeometry.ts` (alakos lap kihúzott teste), `Preview.tsx` (önálló ortho
  előnézet), `Legs.tsx`, `textures.ts`.
- `src/ui/` – `App.tsx`, `MenuBar.tsx`, `Ribbon.tsx`, `ProjectTree.tsx`, `Inspector.tsx`,
  `Construction.tsx` (szabálykészletek, élő előnézet), `NewCabinet.tsx`, `ViewDocks.tsx`,
  `CutList.tsx`, `Library.tsx`, `ServerProjects.tsx`, `ViewBar.tsx`, `FloorPlan.tsx`
  (alaprajz-szerkesztő), `RoomInspector.tsx` (helyiség/falak), `ColorField.tsx`
  (színek: paletta, RAL, HEX), `ShapeEditor.tsx` (lapalak-szerkesztő).
- `tests/` – `geometry.test.ts`, `walls.test.ts`, `shape.test.ts` (`npx vitest run`: 3 fájl, 47 teszt).
- `src/store.ts` – zustand store; `beginLive`/`live`/`endLive` (egy húzás = egy visszavonás),
  dokkolt nézetek és mágnes-beállítás localStorage-ban.
- `public/api/` – saját adatbázis a terveknek; belépés és ügyfélnevek a CRM
  `designer_api.php`-jén keresztül, közös kulccsal. A tervező a CRM-be nem ír.
- `database/` – sorszámozott SQL (`001…004`), mindegyiket egyszer kell lefuttatni;
  a következő szabad szám: **005**.
- `docs/` – `POLYBOARD_JEGYZETEK.md` és Polyboard videó-stillek.

## Szabályok és konvenciók

- Minden méret **mm**-ben.
- **Vizuális szabály (András):** minden új funkció látványos és önmagát magyarázó legyen –
  minden beállításhoz élő előnézet / frissülő illusztráció (mint a Polyboard párbeszédablakai).
  Húzás közben is legyen élő visszajelzés (illesztési vezetővonalak, méretkiírás).
- **Kiadás:** minden javítás után futtasd az `npm run package` parancsot, hogy a
  `release/1_webtarhely_aldomain/` mindig a legfrissebb, feltölthető build legyen. Ezután a
  `release/` tartalma:
  `1_webtarhely_aldomain/` (a dist tartalma az aldomain gyökerébe), `2_crm/`
  (`designer_api.php` a CRM gyökerébe), `3_adatbazis/` (SQL-ek), `OLVASS_EL.txt`.
  Az `OLVASS_EL.txt` a `scripts/package.mjs` `MOST` szövegéből jön: minden kiadásnál írd át,
  pontosan mit kell feltölteni és lefuttatni.
- Új adatbázis-változás = új fájl a `database/` mappában, következő szabad sorszámmal.

## Lapalak és lapkulcs

- `Panel.key` = `zónaId:szerep:sorszám` – stabil, ehhez kötődik a `Cabinet.shapes[key]` (egyedi
  kontúr és kivágások). A `Panel.id` sorszám alapú, változhat, ne kösd hozzá adatot.
- Az alak a lap síkjában (U × V, mm, bal-alsó origó); méretváltozáskor a kontúr arányosan nyúlik,
  a kivágások mm-ben maradnak. Szabásjegyzékben a befoglaló téglalap + „alakos” jelölés.
- Szekrény szerkesztőben: dupla kattintás egy lapra = lapalak-szerkesztő; „Polc/Válaszfal
  rajzolása” eszköz (Esc kilép), rekesz fölött az egér a belméreteket mutatja.

## Ismert buktatók

- A drei `Html` z-indexe nagyon magas (~16777271), ezért a modálok `z-index: 16777300`.
- Húzás utáni kattintás elnyomása: `e.delta > 4`.
- A méretező fogantyúk képernyő-állandó méretűek (`ScreenSize`); ortho nézetben a kamera felé
  mutató (mélység) fogantyú használhatatlan – érdemes elrejteni.
- `node`/`npm` „Library not loaded: …libsimdjson…” hiba: `brew upgrade node`, majd ha kell
  `brew reinstall simdjson node`.
- Node nélkül is megnézhető: `cd dist && python3 -m http.server 8000` („Helyi mód”).

## Állapot (2026-12-06, ellenőrizve a kódon)

Kész:

- Polyboard-szerű felület: menüsor, ribbon, Projekt/Szekrény mód, fa, dokkolt nézetek,
  nézetkapcsolók, drót/takart, ortho, robbantott nézet.
- Szerkezeti szabályok + elnevezett szabálykészletek (Konyha alsó/felső, Gardrób, Középrázáródó).
- „Új szekrény” párbeszéd élő előnézettel; szekrény-szerkesztő 2D elölnézettel és dokkolt
  3D/oldalnézettel.
- Szabad mozgatás mágneses illesztéssel (G ki/be, Alt ideiglenesen ki), húzásos méretezés
  mm-kiírással, egy húzás = egy visszavonás.
- Szabásjegyzék, anyag- és vasalatkönyvtár, Egger dekorok (`003`, `004`), lábazat
  („csak lábak” opcióval).
- **Helyiség-szerkesztő**: falak rajzolása az alaprajzon (`FloorPlan.tsx`), sarokszög,
  falmagasság, ablak / ajtó / boltív / felső elem nyílások, falhurkok és sarokkitöltők,
  színek alappalettával, RAL- és HEX-kóddal (`walls.ts`, `Walls.tsx`, `RoomInspector.tsx`).
  Régi terveknél a helyiség automatikusan négy fallá alakul, változatlan mérettel.

Nyitott / következő:

1. Munkalap a helyiségben (a `worktop` fogalom már szerepel a típusokban/ribbonban).
2. L-alakú és sarok korpusz, élzárási tábla.
3. Fúrások, vasalatok automatikus elhelyezése.
4. Kimenetek: OptiCut/CSV, DXF, MPR (WoodWOP), címkék, ajánlat. A `.pb-cab` zárt bináris,
   ezért a Polyboard-kompatibilitás OptiCut/CSV/DXF/MPR útvonalon megy.
5. A kamera felé mutató mélység-fogantyú elrejtése ortho nézetben (kozmetika).

Megjegyzés: a mappa 2026-12-06 óta **git alatt** van (`main` ág, kezdő commit: c8ad4df), és a
fájlokon más eszköz (Claude Code) is dolgozhat párhuzamosan – szerkesztés előtt érdemes
`git status`-szal megnézni a nem commitolt változásokat, és csak a saját módosításokat commitolni.
