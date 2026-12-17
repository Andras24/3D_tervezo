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
  a következő szabad szám: **007**.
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

## Rajzolás elölnézetből, sablontár, mező–3D kapcsolat (2026-12-14)

- `src/model/sketch.ts` + `src/ui/SketchEditor.tsx`: „Rajzold meg elölnézetből” (store `sketch` / `openSketch(id|null|false)`, D billentyű). Cellák = levélzónák, a fiókoszlop egy cella; vonal = `splitZone(…, 2, true)`; front a kijelölt cellákra `applyFront` (közös ajtó a `coveringZone`-ra, mindig `setZoneFront`). Saját visszavonás a párbeszédben, a „Kész” egy lépés. Tesztek: `tests/sketch.test.ts`.
- `src/ui/FrontView.tsx`: elölnézeti SVG a geometriából (rajzoló és sablontár bélyegképei).
- `src/model/templates.ts` + `src/ui/StartScreen.tsx`: sablontár (store `galleryOpen`, K billentyű), saját sablonok localStorage `butortervezo.sablonok`; üres tervnél kezdőképernyő.
- `Section` (controls.tsx) új propjai: `summary` (csukott fejléc), `roles` + `zoneId` (egér fölötte → store `roleHover` → `RoleHighlight` a CabinetView-ban), `HoverRoles` burok mezőkhöz. 3D lapra kattintás → `focusSection(cím)` → a szakasz kinyílik és felvillan.
- Kiadás törlési jog nélkül: a `scripts/package.mjs` a `release/` törlésével kezd, ami jog nélkül EPERM. Ilyenkor fájlonként kell másolni (`.DS_Store` nélkül), és csak az OLVASS_EL.txt-t generálni.

## Beállítások egy helyen (2026-12-14 c)

- Szabály (András): minden beállításnak EGY otthona van. Beállítás = Tulajdonságok panel; művelet = eszközszalag; megjelenítés = nézetsáv (+ Nézet menü). Saját ablak: Helyiség szerkesztő, Könyvtár, Szabályok (= alapértelmezések új szekrényekhez).
- `src/ui/settingsMap.ts`: `SEC` szakaszcímek (Szekrény: Méret és hely, Felépítés, Anyag és szín, Élzárás, Vasalatok, Belső kialakítás; Rekesz: Felosztás, Részek, Polcok, Front, Rekesz vasalatai), `CABINET_SECTIONS`, `SETTINGS` keresőlista, `goToSetting`, `openSection`. Új beállításnál ide is vedd fel, és ne tegyél másolat-szerkesztőt máshová: ugorj a szakaszra (`openSection`).
- Store: `inspectorTab` (Szekrény/Rekesz fül; `focusSection` egy szekrényszakaszra a fület is váltja), `splitWithPanel` (szalag és panel közös). `cycleHwXray` 4 állapotú (rejtve → látszik → kijelölt áttetsző → mind áttetsző).
- `src/ui/SettingsSearch.tsx`: „Hol állítom?” kereső. Az egyszerű mód lépésnevei ugyanezek.

## Fülek, képes vasalatválasztó, panelek (2026-12-14 d)

- `SectionTabs` (controls.tsx): a gyerek `<Section title tab icon>`-ökből fülsor; fülön belül a Section nem csukható. `focusSection(cím)` a fülre vált. `SubTabs`: kis alfülek.
- `CabinetConstruction` alfülekkel; `cabFeatures(cab)` (Construction.tsx) dönti el, mi jelenjen meg (ajtó, tolóajtó, fiók, polc, fix lap, hátlap). Új beállításnál ehhez igazodj: ami a szekrényben nincs, az ne látsszon.
- `Construction.backThickness` (üres = anyagé); geometria `bt`. A fiókfenék az anyag vastagságát tartja.
- `src/model/hwFamily.ts` (gyártó → család → változat a nevekből) + `src/ui/HardwareBrowser.tsx` (`HardwareBrowser`, `HwChoiceCard`) a `HardwarePicker`-ben.
- App: `usePaneSizes` (localStorage `butortervezo.panelek.<mód>`), `Splitter`, `CollapsedRail`.

## Belső fiók (ajtó mögötti fiók) – 2026-12-14
- Modell: `Front{type:'drawers', inner:true}`. Nem takaró front (`isCoveringFront` = false), így a felette lévő ajtó/lift/toló megmarad. Mindig `setInnerDrawers` / `setZoneFront` (zones.ts) – a takaró front cseréje megtartja a belső fiókokat.
- Geometria: `ctx.cover` (takaró ajtó pántoldala, beugrás nélküli pánt felismerése), `spacer` szerep = távtartó léc, belső elő a korpusz anyagából (`materials.innerFront`) `innerSetback`-kel beljebb; ajtópántok kikerülik a síneket (`Panel.hingeAvoid`, `hingePositionsAvoiding`, min. 70 mm a végektől).
- Szabályok: `Construction.drawer.innerSetback/innerSideGap/innerSpacer/innerSpacerThickness/innerSpacerHeight` (Felépítés › Belső fiók). UI: src/ui/InnerDrawers.tsx (Rekesz › Front kártya, felülnézet). 3D: ajtó előbb nyílik, fiók `INNER_DELAY` után.
- Nincs még: Blum fém belső elő-profil (LEGRABOX/antaro „Előlap nút nélkül” + előlaptartó). METABOX belső előlaprögzítő kódok vannak (innerFrontFixing).
- Fém belső előlap (2026-12-14 este): `Front.innerKind: 'metal'` (zones.ts setInnerKind/innerKindOf), `DrawerSystem.innerMetal` {code, stock, deduct, holder, holderByGallery} a katalógusban (LEGRABOX ZV7.1043C01 LW−126, MERIVOBOX ZV4.1042M LW−126, antaro Z31L1036A LW−132; tartók ZI7.*, ZI4.*, ZIF.71/76*). Geometria: `Panel.metal` {code, cut} – szabáslista és élzárás kihagyja, 3D fémként rajzolja, vasalatlista: profil + előlaptartó készlet, csavaros előlaprögzítő nélkül. Nem támogatott rendszernél lapból + figyelmeztetés; a UI (InnerKindPicker) ilyenkor LEGRABOX M-re váltja a rekesz fiókrendszerét.
- Belső fiók fiókelő mögött (2026-12-14): `isInnerHost` (zones.ts) = egy külső fiók (front drawers, count 1) h-felosztással: a belső fiókos rész(ek) a front mögött, a többi rész (`hostBoxPart`) a külső doboz helye. `setInnerDrawers` egy fiókra így alakít; `setZoneFront` belső fióknál `absorbIntoDrawer`-rel összevonja a szomszéd (alatta lévő) fiókkal. `isDrawerStack` elfogadja az ilyen gyereket. Geometria: a doboz a `hostBoxPart` zónájában; 3D: előbb a külső fiók nyílik (coverOf/innerBehind), csukáskor vár a belsőre. UI: DrawerGroupInnerCard (melyik fiók mögé), InnerDrawerCard fióknál is.

## 2026-12-14 belső fiók: fém előlaptartók, kávamagasság, NL
- Fém belső előlap előlaptartói (Blum ZI7.0MS0/0KS0/2CS0/3CS0, ZI4.0MS1/1KS1, ZIF.71M0/71K0/76C0/76D0) CAD GLB-ként a public/blum3d-ben (BLUM3D 'f' bejegyzések), `Panel.metal.holder` (drawerGallery `innerHolderCode`) → DrawerSides `holder` prop.
- Belső fiók eleje alapból gyári fém (`Front.innerKind` undefined = fém, ha a rendszernek van `innerMetal`); új belső fióknál `withInnerMetalDefault` (src/model/innerMetal.ts) LEGRABOX M-re állítja a belső rész vasalatát, ha kell.
- Kávamagasság-csempék (InnerKindPicker): csak `innerMetal`-os változatok. Fiókhossz: `HardwareChoice.slideNl` + `NlChips` (HwColorPicker), csak a beférő NL-ek.

## Blum CAD-ellenőrzés, teszt vasalatok törlése (2026-12-17)
- `scripts/blum-cad/1_valogatas.py` most a repo `Blum/` mappájából maga indexel (`python3 1_valogatas.py <kimenet> [kód,kód]`), új módok: lift (l), motion (t), inner (i), insert (n), other (o). 320M4000C kézi felülbírálással (helyes káva).
- Új 3D-bekötés: `CadFit` (BlumParts.tsx, befoglaló doboz szerinti illesztés) – AMBIA-LINE betét (csak ha a méret illik), TIP-ON (`TipOnUnits code`), BLUMOTION 973A (`MotionUnits code`, pánt-keret), AVENTOS HK top / HK-S ház (`LiftHousings`). Konvertálva, de nincs elhelyezve: HK-XS, SERVO-DRIVE, TIP-ON BLUMOTION, fém belső előlap-profil, ORGA-LINE (a CAD egy tálca, nem a szett), kiegészítők.
- AVENTOS HF / HS / HL top és HKi zip-ek újra letöltve és importálva (a ház mind CAD, HK-XS kivételével; HKi az oldallap közepén). TIP-ON for TANDEMBOX zip továbbra is üres (nincs ilyen katalógustétel).
- Vasalat: `REMOVED_HARDWARE_IDS`, `STRUCTURAL_HARDWARE_IDS`, `isRemovedHardware` (defaults.ts); a becsült pánt/csúszó megszűnt, alapértelmezett 71B3550 + antaro M. Helyi könyvtár egyszeri tisztítása (`library.ts cleanupOnce`), szerveren `database/006`. Jelentés: `_regi_buildek/blum_cad_audit_2026-12-17.md`.

## Pántok valós nyitási íve (2026-12-17)
- `src/model/hingeKinematics.ts` (GENERÁLT, scripts/blum-cad/4_kinematika.py + 4b_tabla_ts.py): a Blum CAD pánt-összeállításokból felismert csapokkal megoldott csuklómechanizmus, 2°-os mintákkal (ajtó elfordulás, csészeközép eltolás, csuklókarok helyzete). `src/model/hingePath.ts`: `hingeMotion(hw)` (saját tábla vagy névleges szög szerinti család), `hingeAt`, `doorPointAt`, `hingeClearAngle` (csak teszt/ellenőrzés: a 3D nézet a pánt teljes szögéig nyit, mert a 110°-os ajtó a valóságban is kinyílik – András).
- 3D: `Door` (CabinetView) és `LiftFront` (pántos bukó) a táblából mozog; `DoorSwing` kontextus = `{deg, motion}`; `CadHinge` a csészét a táblabeli helyre igazítja (x, z, dőlés), a pánt GLB-kben `link0…linkN` külön csuklókarok (`5_pant_glb.py`). `doorMaxAngle(…, motion)` a valós pályán vizsgálja a falat.
- UI: `src/ui/HingePathPreview.tsx` a Vasalat fül pántsoránál. Teszt: `tests/hingeKinematics.test.ts`.
