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
