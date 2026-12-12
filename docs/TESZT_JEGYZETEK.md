# Teljes rendszerpróba – jegyzetek (2026-12-08)

Cél: minden funkció végigpróbálása a böngészőben, a hibák feljegyzése későbbi javításhoz.
Ehhez nem nyúltam a kódhoz, csak teszteltem és jegyzeteltem.

## Környezet

- Fejlesztői szerver: `./node_modules/.bin/vite --host 127.0.0.1 --port 5180`
- Böngésző: a beépített Local browser, 1500×900 és 622×715 (szűk) ablakméretben.
- Szerver nélkül indult, ezért az app **„Helyi mód”**-ban futott (`api/auth.php` → 500).
  A PHP/MySQL részek ezért nem voltak próbálhatók (lásd lent).
- A gép nagyon lassan indult (a vite 105 s alatt állt fel), ez nem app-hiba.

## Ami működik (kipróbálva)

- **Projekt nézet**: szekrény kijelölése a fából, Duplikálás („Ajtós alsó másolat”, 4 szekrény),
  Forgatás, Tükrözés, Törlés (3 szekrény), Visszavonás (visszahozta a töröltet).
- **Új szekrény párbeszéd**: típusváltás (Alsó fiókos), méretek, szabálykészlet, lapok
  be/ki, élő előnézet, „Hozzáadás” → új szekrény a sor végére kerül (x = 2600), nem fed
  egymásra (`nextSlot`).
- **Szekrény szerkesztő** (fa-dupla kattintás / Enter): Zóna és Szekrény fül.
  - Fiókelő-magasság egyenként: 1. fiók 150 mm → a maradék két fiók automatikusan 213 mm.
  - Felosztás (Egymás fölé, 2 rész) → részek listája, méretmezők, „Új rész”.
  - Egybevonás: kijelölés után élő előnézet („2 rész → 1 rekesz: Fiókok, 0 polc”),
    majd a művelet lefut (77 lap, 22,39 m²).
  - Szekrény-méretek szerkesztése (Szélesség 850, Magasság 500) mentődik, 3D frissül.
- **Lapalak-szerkesztő** (Ribbon → Lapalak): lapváltás, „Kör” kivágás, Mentés →
  a szabásjegyzékben a sor mellett „1 kivágás” jelvény jelenik meg; újratöltés után is megvan.
- **Helyiség szerkesztő**: falak listája, falméret, sarokszög, nyílás hozzáadása (Ablak),
  élő mm-kiírás, konyhai előbeállítás (1050/1000) átvette az értékeket, Delete törölte a nyílást.
- **Szabályok ablak** (Beállítások menü): szabálykészletek, rész szabályok, élő szerkesztés.
- **Könyvtár**: Lapanyagok és Élzárók fül, anyagadatok, táblaméret, ár, szín, „5 korpusz használja”.
- **Alsó listák**: Szabásjegyzék (táblaigény, anyagonkénti m², élzáró fm, alakjelvény),
  Vasalatok (összesítve + korpuszonként), Fúrás (74 furat, oldal, X/Y, Ø, mélység),
  Költség (táblaigény szerinti anyagköltség, kihasználtság, élzáró, vasalat, munkadíj).
  Munkadíj 10% → 344 384 → 378 823 Ft (helyes).
- **Nézetkapcsolók**: méretek, robbantott, ajtók/fiók nyitása, drótváz, mágnes,
  perspektivikus/ortogonális, felülnézet — mind reagál.
- **Szekrény mozgatása egérrel**: húzás a 3D-ben → z 0 → 492 mm; egy húzás = egy visszavonás
  (Ctrl+Z visszaállította).
- **ELLENŐRZÉS**: keskeny szekrény (120 mm) → „a fiók túl keskeny (58 mm)” figyelmeztetés
  megjelenik a projekt-tulajdonságoknál.
- **Böngészős automentés**: újratöltés után minden megmaradt (szekrények, alakos ajtó,
  felosztás, méretek).

## Hibák és észrevételek (javítandó)

1. **Státuszsor költsége nem számol a munkadíjjal/kerekítéssel.** ✅ **Javítva (2026-12-12)**
   A Költség fül 10% munkadíjjal 378 823 Ft-ot mutat, a jobb alsó státuszsor továbbra is
   344 384 Ft. Ok: `src/ui/ViewBar.tsx` `StatusBar` a nyers anyag+vasalat összeget használja,
   a `project.costSettings`-et nem. Javítás: `costTotals(...)` használata ott is.
   Megoldás: a `costTotals` a `CutList.tsx`-ből exportálva, a `StatusBar` ezt hívja; a feliraton
   egérre a részletezés látszik (anyag + vasalat + munkadíj = összesen, kerekítve).
   Ellenőrzés: 10% munkadíjjal a státuszsor és a Költség fül is 290 157 Ft; 1000 Ft-ra
   kerekítve mindkettő 290 000 Ft.
2. **A visszavonás felirata legtöbbször nem mondja meg, mi történik.** ✅ **Javítva (2026-12-12)**
   A tooltip vagy „Visszavonás: Módosítás”, vagy semmi (pl. húzás után üres).
   Ok: `commit()` alapértéke `'Módosítás'`, és sok művelet (mozgatás, tükrözés, forgatás,
   törlés, hozzáadás, zóna-méretek, falak) nem ad címkét. Javítás: címkék pótlása.
   Megoldás: minden visszavonható művelet kapott feliratot. Példák: „Szekrény mozgatása”,
   „Szélesség húzása”, „Sarokpont mozgatása”, „Fal mozgatása”, „Duplikálás”, „Tükrözés”,
   „Forgatás”, „Szekrény törlése”, „Új szekrény”, „Lapalak szerkesztése”, „Fal módosítása”.
   A húzás is visz feliratot: a `beginLive(felirat)` eltárolja, az `endLive` beírja a
   visszavonási listába (és törli az újra-listát). A felirat a gomb tooltipjében és a
   Szerkesztés menüben is látszik.
   Ellenőrzés: forgatás után a tooltip „Visszavonás: Forgatás (Ctrl+Z)”, a menü
   „Visszavonás: Forgatás”; húzás után „Visszavonás: Magasság húzása”.
3. **Szűk ablakban szétesik az elrendezés.** ✅ **Javítva (2026-12-12)**
   622 px széles ablakban a 3D nézet 102 px-re szűkül, a nézetkapcsoló sáv és az úszó
   gomboszlop rálóg a tulajdonságokra, az Alaprajz dokk nagy üres területet hagy.
   A 1500×900-as méret rendben van. Javítás: minimum szélesség vagy a jobb dokk
   automatikus összecsukása / görgethető workspace.
   Megoldás: a `styles.css` végén új `@media` szabályok (a korábbiakat a későbbi
   `.workspace` szabály felülírta). 1200 px alatt 220/300 px, 1000 px alatt 190/270 px.
   860 px alatt egy oszlop: felül a 3D nézet, alatta a tulajdonságok; a bal dokk elrejtve,
   a lista a 3D fölé nyílik, a helyiség nézetben alaprajz felül, 3D alatta, az eszköztárak
   kisebb gombokkal egy sorban. Ellenőrzés 622×715-ben: a 3D nézet 622×284 px (előtte 102 px),
   nincs egymásra lógás; 1100 px-en 220/580/300 px; 1400 px-en változatlan.
   Utána a kamera is igazodik: ablakméretezéskor a 3D nézet magától újraigazít
   (`Scene.tsx` `CameraRig`, a méret változása is kiváltja az igazítást), nem kell F-et nyomni.
   Ha a felhasználó kézzel forgatta vagy nagyította a kamerát, a méretezés nem állítja vissza
   a képet; ilyenkor az F gomb igazít újra.
   Ellenőrzés: 1400×900 → 622×715 méretváltás után a terv a 622×283 px-es vászon 77%-át
   tölti ki, nem lóg ki; az F ugyanazt a képet adja, mint a méretezés.
4. **„THREE.WebGLRenderer: Context Lost” üzenetek a konzolon.** ✅ **Javítva (2026-12-12)**
   Oldalbetöltés és sok módosítás közben ismétlődnek (4–7 db). A kép nem romlik el,
   de gyanús, hogy a dokkolt előnézetek vászna minden változásnál eldobódik
   (`src/three/Preview.tsx` / `ViewDocks.tsx`). Érdemes megvizsgálni, mert lassíthat.
   Ok: a kis előnézetek vászna minden nézetváltáskor eldobódott, és a bezárt vászon a
   könyvtár `forceContextLoss`-ával kényszerítetten elvesztette a WebGL környezetet (ezt
   naplózta a three). A fő 3D nézet is újraépült, amikor helyiség módba léptünk, mert a
   fában más helyre került.
   Megoldás: (1) a fő nézet a `center-stage` wrapperben mindig ugyanazon a helyen van, ezért
   nem jön létre újra (a `styles.css`-ben új `.center-stage` szabály); (2) az előnézetek
   becsukáskor továbbra is azonnal eldobják a WebGL környezetet (ez kell, különben a
   környezetek gyűlnek), de a `Preview.tsx` kiszűri a hozzá tartozó egyetlen naplósort
   („THREE.WebGLRenderer: Context Lost.”); (3) az előnézetek `frameloop="demand"` módban
   rajzolnak, vagyis csak változáskor.
   Ellenőrzés: teljes kör (szekrény szerkesztő be/ki, Új szekrény és Szabályok ablak,
   helyiség be/ki) után a konzol **üres** (előtte 6 üzenet). Terhelés: 1 nyitott alaprajz-
   előnézettel a tétlen rajzolási hívások száma 2,5 s alatt 44 850-ről 36 300-ra csökkent
   (a fő nézet marad, az előnézet 0), változáskor az előnézet újrarajzol.
   Környezet-szivárgás vizsgálata (2026-12-12): amikor az előnézet becsukásakor csak
   `dispose()` futott (a kényszerített eldobás helyett), a környezetek nem szabadultak fel:
   26 megnyitás után 16 élt, és a böngésző magától eldobta a legrégebbieket (10 elveszett).
   A javítás után 33 megnyitásból 32 azonnal elveszett, 1 él (az éppen nyitott előnézet),
   és nincs „Too many active WebGL contexts” figyelmeztetés. Az előnézet élőben frissül:
   600 → 900 mm szélességnél a rajzolási hívások 30-cal nőttek, a kép azonnal szélesebb lett,
   utána 1,5 s tétlen alatt 0 további rajzolás.
5. **Helyiség szerkesztőben a státuszsor „Projekt”-et ír.** ✅ **Javítva (2026-12-12)**
   `StatusBar` csak a `cabinet` módot nevezi meg; room módban is „Projekt” látszik.
   Javítás: „Helyiség” felirat room módban. Megoldás: a `StatusBar` három módot nevez meg:
   „Projekt”, „Szekrény szerkesztő”, „Helyiség”. Ellenőrzés: helyiség szerkesztőben a
   státuszsor bal szélén „Helyiség” látszik.
6. **Egybevonás után „1 részes felosztás” marad.** ✅ **Javítva (2026-12-12)**
   Két rész egybevonásakor a zóna felosztva marad egyetlen gyerekkel: a „Részek alulról
   felfelé” sáv és a „Felosztás megszüntetése” gomb megmarad. Működik, de félrevezető;
   ha minden rész egybeolvad, a felosztást meg lehetne szüntetni (`mergeZoneParts`).
   Megoldás: ha az egybevonás után egyetlen rész marad, a `mergeZoneParts` levélzónát ad
   vissza (a felosztás megszűnik). Az előnézet zöld jelzést kap: „minden rész egybeolvad:
   a felosztás megszűnik”. Két másik hiba is javítva a művelet körül: a felosztás most
   továbbadja a polcokat a részeknek (eddig elvesztek), és az egybevonás a szülő tolóajtaját
   is megtartja.
   Ellenőrzés a böngészőben: felosztás 2 részre → 60 lap; mindkét rész kijelölése →
   „2 rész → 1 rekesz: Ajtó, bal pántos, 1 polc”; egybevonás után nincs felosztás, 57 lap,
   16,89 m², a polc megmarad.
7. **Szerveres funkciók nem próbálhatók helyben.**
   `api/auth.php` 500 → „Helyi mód”. A bejelentkezés, tervek listája, kereső, mentés,
   ütközés (409), törlés-jog csak éles tárhelyen ellenőrizhető (két felhasználóval).
8. **Letöltések (CSV, Kép mentése) nem ellenőrizhetők innen.**
   A gombok hiba nélkül lefutottak, de a letöltött fájl tartalmát a böngészőből nem láttam.
9. **Fájl mentés/megnyitás (Ctrl+S / Ctrl+O) nem lett végigpróbálva.**
   A böngészős automentést igen. A fájlból megnyitást érdemes kézzel kipróbálni.
10. **Húzásos méretezés (narancs fogantyúk) nem lett kipróbálva.**
    A szabad mozgatás igen. A fogantyúk képernyő-állandó méretűek; ortho nézetben a
    mélység-fogantyú használhatatlan (korábbi ismert buktató).
11. **Gyors gépelés + Enter a méretmezőkben elvetheti az értéket.** ✅ **Javítva (2026-12-12)**
    Szimulált, nagyon gyors gépelésnél a mező Enterre a régi értéket commitálta
    (a mezőben az új szám maradt). Normál tempójú gépeléssel nem jött elő.
    Ok: a `NumberField` a mentéskor a React állapotából (`text`) olvasta az értéket. Ha a
    fókuszvesztés a legutolsó billentyű feldolgozása előtt futott le, a régi szöveg mentődött.
    Megoldás: a mentés (`controls.tsx`, `commit(raw)`) az `input` elem aktuális szövegét kapja
    (`onBlur` → `e.target.value`), nem a késleltetett állapotot. Az Esc visszaállítja a mentett
    értéket, a mezőben marad a fókusz; utána a fókuszvesztés sem ment újra.
    Ellenőrzés: 600 → 950 Enterrel azonnal mentődik (a fában is 950 látszik); 880 beírása
    után Esc a mezőt és a fában látható értéket is 950-re állítja vissza; 920 + fókuszvesztés
    920-at ment. A fejlesztői szerveren és a kész buildben is ugyanígy működik.
    Megjegyzés: a régi hibát szimulált gyors gépeléssel sem sikerült újra előidézni (React a
    billentyűket egyenként dolgozza fel), ezért a javítás a biztosabb útra állítja a mentést.
12. **Kilépés a helyiség nézetből: a kamera a szobára marad igazítva.** ✅ **Javítva (2026-12-12)**
    Projekt → helyiség szerkesztő → vissza projektbe: a 3D kamera távol maradt, a szobát
    mutatta, nem a szekrényeket.
    Ok: az `exitRoom` nem kért új igazítást, és a perspektív igazítás a testátlóra számolt,
    ezért túl messze vitte a kamerát.
    Megoldás: (1) az `exitRoom` új igazítást kér (`fitTick`); (2) a `Scene.tsx` `apply()`
    a doboz kép síkjába eső kiterjedésére igazít (jobbra és felfelé), 25% rátartással,
    perspektív és ortogonális kameránál is. A testátló helyett ez a méret kell, mert a
    testátló túl messze vinné a kamerát.
    Ellenőrzés: projekt → helyiség → projekt: a kamera a szekrényekre igazodik, perspektív és
    ortogonális nézetben is. A „Szemből” nézet és az „Igazítás a képernyőre” (F) is jó
    rátartással dolgozik, a szekrény felső éle nem ér a kép széléhez.

## Szekrény szerkesztő átnézése (2026-12-12)

Végigpróbálva a kész buildben: belépés (dupla kattintás / Enter), zónafa, eszközszalag,
tulajdonságok két füle, osztóelemek, polcok, frontok, lapalak-szerkesztő, visszavonás.

Javítva:

- **Dupla kattintás egy lapra a szekrény szerkesztőben nem nyitotta a lapalak-szerkesztőt.**
  A rekesz fölötti kattintó sík (`ZoneOverlay`) fogta az eseményt, ezért a lap nem kapta meg.
  Most a dupla kattintás a rekesz frontjának (ajtó, fiókelő) lapalak-szerkesztőjét nyitja;
  ha nincs front, a rekesz első lapját.
- **A letiltott eszközök nem mondták meg, miért nem használhatók.** A letiltott gomb nem kap
egeret, ezért a böngésző nem mutatta a tooltipet. Most a gombot egy `span.rb-tip` fogja
  körül, azon látszik a magyarázat (pl. „Előbb jelölj ki egy tovább nem osztott rekeszt”).
- **„Megszüntet” felirat** → „Megszüntetés”, magyarázattal (felosztva / nincs felosztva).
- **A visszavonás feliratai** a zónaműveleteknél pontosak: „Zóna felosztása”, „Részek
egybevonása”, „Rész mérete”, „Rész törlése”, „Új rész”, „Polcok száma”, „Polcmagasság”,
  „Front módosítása”, „Fiókelő mérete”, „Zóna kiürítése”, „Zóna beillesztése”, „Láb / lábazat”.
- **A „Szekrény” fülön az „Elhelyezés” rész** (X, falmagasság, faltól, forgatás) nem látszik
  a szekrény szerkesztőben: ott nincs jelentősége.
- **A zónafa feliratai nem ismétlődnek:** a rész sorszáma a szülő sorszámával együtt jelenik
  meg („1. rész alulról”, „2.1. rész balról”, „2.2. rész balról”). Ellenőrzés: 2 részre
  osztás után a második ág gyerekei „2.1.” és „2.2.” feliratot kaptak.
- **A részek sorrendje cserélhető** a szekrény szerkesztőben: a „Részek …” szakasz
  minden sorában két nyílgomb (balra/jobbra vagy lefelé/felfelé) helyet cserél a szomszédos
  résszel együtt a méretével. Visszavonás-felirat: „Részek sorrendje”.
- **A státuszsor a szekrény szerkesztőben** a kijelölt szekrény összesítőit mutatja
  (szekrények száma, lapszám, terület, élzáró, költség).
- **A „Listák” a szekrény szerkesztőben** csak a kijelölt szekrényre szűr; fejlécben
  „Csak a kijelölt szekrény” felirattal.
- **A zóna tulajdonságainál gyors „Lapalak” gomb** nyitja a lapalak-szerkesztőt a rekesz
  első (jellemzően front) lapjára.

Javaslatok (még nincsenek benne):

(mind a nyitott javaslatok megvalósultak.)

## Megjegyzés a teszthez

A próba a bemutató projekttel történt; a végén visszaállítottam az eredeti 3 szekrényes
bemutató állapotot (`demoProject`), a teszthez felvett szekrények nem maradtak meg.
