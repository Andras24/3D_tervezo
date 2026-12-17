# Blum CAD → public/blum3d

A Blum oldalról letöltött „Egyedi termék (3D)” DAE zip-ek (a `Blum/` mappában) feldolgozása:

1. `1_valogatas.py` – a tervező katalógusában szereplő cikkszámokhoz kiválasztja a megfelelő
   alkatrészt a zip-ekből (pánt: a teljes pánt; káva/sín: a jobb oldali elem; szín: orion szürke /
   nikkel), és `cad_valogatas/<cikkszám>.dae` + `manifest.json` néven kimásolja.
2. `2_conv.*` – böngészőben (three.js ColladaLoader → GLTFExporter) GLB-be alakít, színenként
   összevont hálókkal; a pántnál `door` (csésze) és `carcass` (kar) csoportra bont.
3. `3_tomorites.mjs` – gltf-transform: hegesztés, kvantálás, meshopt tömörítés.

A kész fájlok a `public/blum3d/` mappába, a befoglaló dobozok a `src/model/blum3d.ts` jegyzékbe kerülnek.
Ha nincs modell egy cikkszámhoz, a tervező a saját (procedurális) modelljét mutatja.

## Futtatás helyben (2026-12-17)

1. `python3 scripts/blum-cad/1_valogatas.py <kimeneti_mappa> [kód,kód,...]` – a zip-eket a repo `Blum/`
   mappájából olvassa, a kimenetbe `<kód>.dae` + `manifest.json` kerül (a meglévő manifesthez fűzve).
2. `2_conv.tsx`: egy Vite szerver (a `node_modules` symlinkelve) + böngésző; a kódonkénti GLB-t egy
   egyszerű `/save` middleware írja ki (lásd a 2026-12-17-i jelentést).
3. `3_tomorites.mjs <be> <ki>` – a `@gltf-transform/*` csomagokkal (külön mappába telepítve).
Új módok: lift (AVENTOS ház), motion (TIP-ON / BLUMOTION / SERVO-DRIVE), inner (fém belső előlap-profil),
insert (AMBIA-LINE / ORGA-LINE), other (egyéb). A modellek kódja a `src/model/blum3d.ts`-ben.

## Pántok valós nyitási pályája (2026-12-17)

A Blum CAD pánt-összeállítás (DAE) minden alkatrésze külön csomópont: kar, csésze, csuklókarok,
szerelőtalp-rész. Ebből a pánt síkbeli csuklós mechanizmusa felépíthető és megoldható:

- `kin_geo.py` – DAE olvasó (alkatrészenként, a csomópont-mátrixszal, mm-ben, a Blum keretben).
- `kin_circ.py` – csapfuratok keresése: felülnézetben (x, z) a csúcsokra illesztett körök
  (RANSAC, r 0,7–3,3 mm, legalább 12 szektorban). Két alkatrész közös körközéppontja = csukló.
- `kin_cupframe.py` – a csésze kerete: a perem síkja (a legtöbb csúcsot tartalmazó sík) és a
  Ø35 (üvegpántnál Ø26) csészefészek közepe → a referenciapont (x, z) és a szögpántok dőlése.
- `4_kinematika.py <cikkszám> <névleges szög>` – a kar (a mélységállító csapot tartalmazó, az
  ajtó felé is nyúló alkatrész) a rögzített test, a csésze az ajtó; a csukló nélküli részek a
  karhoz vagy a csészéhez tapadnak. Szabadságfok-ellenőrzés (3·testek − 2·csuklók = 1), majd
  Newton-iteráció 0,5°-onként 0°-tól a névleges szögig (+30°). Kimenet: `out/<kód>.json`.
  A `4_pantok.txt` a cikkszám–szög lista (`xargs -P 8 -n 2 python3 4_kinematika.py < 4_pantok.txt`).
- `4b_tabla_ts.py <cél.ts>` – a megoldásokból a `src/model/hingeKinematics.ts` (azonos pályájú
  pántok közös táblával) és a `parts.json` (alkatrész → door / carcass / linkN).
- `5_pant_glb.py <kód> <pi_kód.json> <mappa>` – a pánt GLB újraépítése: `carcass`, `door` és
  `link` → `link0`, `link1`, … (minden csuklókar külön), utána `3_tomorites.mjs`.

Eredmény (felismert csapok, 1 szabadságfok, a megoldás végigfut a névleges szögig):

| Család | Cikkszámok | Csuklók | Pálya |
|---|---|---|---|
| CLIP top 110° | 71B35xx/36xx/37xx, 71T35/36/3750, 70T3550.TL, 73B3550 | 4 (2 csuklókar, négycsuklós) | 90°-nál ~3 mm hézag a korpusz elejéig |
| CLIP top 155° beugrás nélkül | 71B7550/7580/7590/7650 | 7 (4 kar, hatcsuklós) | 90°-nál az ajtó belső síkja a korpuszoldal belső síkján (0 beugrás), ~30 mm hézag |
| CLIP top 170° | 71T6550/6650/6540B | 7 (4 kar, hatcsuklós) | 90°-nál ~17 mm, 170°-nál ~21 mm hézag |
| CLIP top 95° vastag ajtóhoz | 71B9550/9650/9750 | 4 | ~2 mm |
| MODUL 100° | 91M2550/2580/2650/2750 | 4 | ~4 mm |
| CLIP üvegajtó 94° | 75T4100/4200/4300 | 4 | |
| Szögpántok | 79B3450/3453, 79B9456/9494/9596/9658 | 4 | a csésze dőlésével |

Saját pálya nélkül (a csésze nem ismerhető fel vagy szokatlan keret): 71B453T, 71T453T,
70T453T.TL (EXPANDO T), 79B9550/9950 (oszlopos), 79T8500 (harmonika), 71B4500C – ezek a névleges
szögük szerinti család pályáját kapják (`HINGE_KIN_FAMILY`). A 110°-os pánt 18–19 mm-es ajtónál a
számolt pályán ~102° fölött 1–2 mm-rel az oldal elejébe érne (fix 5 mm furattávolság, 0 rés,
éles ajtóél); a valóságban szépen kinyílik (András), ezért a 3D nézet a teljes 110°-ig nyit.
A `hingeClearAngle` csak ellenőrzésre / tesztre maradt.
