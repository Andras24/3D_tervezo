// Feltöltési csomag összeállítása a release/ mappába (npm run package).
// A mappák neve megmondja, mi hova kerül.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Ebben a kiadásban mit kell feltölteni / lefuttatni (minden kiadásnál frissítendő).
const MOST = `LEGÚJABB FRISSÍTÉS (2026-12-17 d: rejtett vasalatok jelzése, régi rekesz-vasalatok)

Mit kell feltölteni: a 1_webtarhely_aldomain/ teljes tartalmát (index.html + assets/). Az adatbázis
és a CRM nem változott.

- Ha a 3D nézetben a vasalatok ki vannak kapcsolva (Vasalat gomb – a böngésző megjegyzi), a nézet
  jobb felső sarkában jelzés látszik: „Pántok, felnyílók rejtve · Megjelenítés”. A fiókok fém kávája
  ilyenkor is látszik, ezért eddig úgy tűnt, mintha csak a pántok és felnyílók tűntek volna el.
- Régi terv: ha egy rekesz saját vasalata (pánt, felnyíló) egy már törölt tételre mutat, a rekesz
  a szekrény vasalatát kapja (eddig a felnyíló ilyenkor nem jelent meg).

KORÁBBI FRISSÍTÉS (2026-12-17 c: AVENTOS top Blum modellek)
- Az újra letöltött zip-ekből: AVENTOS HF top, HS top, HL top és HKi szerkezet (22 új modell, a
  karszettek és a HL keresztstabilizátor is). A 3D-ben a felnyílók háza mostantól mind a Blum modell
  (HK-XS kivételével); a HKi az oldallapba marva látszik.
- Csak a webtárhely mappát kell feltölteni. Ha a 006-os SQL még nem futott, azt futtasd le; új SQL nincs.

KORÁBBI FRISSÍTÉS (2026-12-17 b: a pántok valós nyitási íve)
- Az ajtók a pánt valódi mozgását követik, a Blum CAD modellekből kiszámolt csuklómechanizmus
  szerint: a 110°-os pánt közel tartja az ajtót a korpuszhoz (90°-nál ~3 mm), a 155°-os beugrás
  nélküli pánt 90°-nál a korpuszoldal síkjáig viszi, a 170°-os messze előre tolja (90°-nál ~17 mm,
  teljes nyitásnál ~21 mm hézag). Az ajtó a pánt teljes szögéig nyílik (a 110°-os is végig) (nincs 130°-os korlát), a
  falak továbbra is megállítják. A csuklókarok is a valós helyzetükben mozognak.
- Pántos bukóajtó (és AVENTOS HK pántokkal) ugyanígy, függőleges síkban.
- Pántválasztó (Vasalat fül): élő felülnézeti ábra a nyitási pályáról, a hézaggal 90°-nál és teljes
  nyitásnál.
- Feltöltés: 1_webtarhely_aldomain teljes tartalma (új pánt-modellek a blum3d mappában).
  Adatbázis és CRM: nem változott.

KORÁBBI FRISSÍTÉS (2026-12-17: Blum CAD-ellenőrzés, teszt vasalatok törlése)
- Blum CAD: 87 új modell a feltöltött zip-ekből (AVENTOS HK top / HK-S ház, TIP-ON, BLUMOTION
  ajtócsillapító, AMBIA-LINE keretek és evőeszköztartók, ORGA-LINE tálcák, fém belső előlap-profilok,
  SERVO-DRIVE, kiegészítők). A 3D-ben már a Blum modell látszik: AMBIA-LINE betétek, TIP-ON ajtónál /
  felnyílónál, BLUMOTION ajtócsillapító, AVENTOS HK top és HK-S ház. METABOX M NL 400: a helyes káva.
- AMBIA-LINE fadesign: javított cikkszámok (ZC7S…RH1 / RH2 / BH3 / RHU).
- Törölve: a CRM-ből átvett és a tesztként felvett vasalatok, valamint a becsült „Pánt 110°” és
  „Fiókcsúszó 500”. Helyettük alapból Blum CLIP top BLUMOTION 110° (71B3550) és TANDEMBOX antaro M.
  Régi tervekben ezek helyére automatikusan a Blum alapértelmezett kerül.
- Feltöltés: 1_webtarhely_aldomain teljes tartalma. A tárhelyen maradt api/crm_fittings.php már nem
  kell (törölheted), de nem is zavar.
- ADATBÁZIS: futtasd a 3_adatbazis/006_teszt_vasalatok_torlese.sql-t (a tervező adatbázisában).
  CRM: nem változott.

KORÁBBI FRISSÍTÉS (2026-12-15: egyszerűbb kezelés, négy változás)
- Rekesz kijelölésekor magától a hozzá illő fül nyílik (ajtós / fiókos rekesznél a Front, üresnél a
  Felosztás). A Front fül tetején képes választó: Nyitott, Ajtó bal / jobb, Két ajtó, Fiókok,
  Belső fiók, Felnyíló, Tolóajtó.
- Szakértő mód, Vasalat fül: fent a minőségi szintek egy kattintással (Alap, Prémium, Fogantyú
  nélkül), alatta a részletes kártyák.
- Nézetsáv: a négyállású vasalat gomb helyett három feliratos gomb: Nyit / Zár, Vasalat, Átlátszó
  (áttetsző frontok). Az Átlátszó a Nézet menüben is ott van. Alapból ki van kapcsolva.
- Egyszerű mód, Anyag és szín lépés: színpöttyök helyett névvel ellátott dekorkártyák (fotóval,
  ha a dekorhoz van kép), keresővel.
- Csak a webtárhely mappát kell újra feltölteni, adatbázis és CRM nem változott.

KORÁBBI FRISSÍTÉS (2026-12-14 f: fiókok 3D illesztése)
- A fiókdoboz most a front hátsó síkjától épül (mint a valóságban): a fenéklap a frontig ér, a
  fahátfal a fenék végénél áll, a Blum hátfalrögzítő a hátfal mögött fog. Megszűnt a TANDEMBOX
  hátsó sarkában látszó fekete, „fogazott” folt (a rögzítő a hátfalba csúszott).
- A magasító korlát (TANDEMBOX antaro C/D, LEGRABOX korlát) és az üveg magasító a hátfaltól a
  frontig ér (eddig ~10 mm rés maradt a front előtt). A káva is a frontig ér (eddig 2 mm rés).
- METABOX M NL 400: a hibás Blum CAD modell helyett a saját modell látszik.
- AVENTOS felnyíló: a kar nyitott frontnál is a szerkezet házához fut (eddig a levegőben lógott).
- Egyszerűbb felület: a vasalatkártyák alatti ismétlődő „vagy keresés listában” linkek helyett
  egy kapcsoló van felül; az Anyag fülön a mezők egymás alatt, a nevek nem vágódnak le.
A választott fiókhosszak (NL) és a szabáslista NEM változtak, csak a 3D elhelyezés.
Csak a webtárhely mappát kell feltölteni, adatbázis és CRM nem változott.

KORÁBBI FRISSÍTÉS (2026-12-14 e: vasalat törlése)
- Vasalat választásnál a kártya jobb felső ✕ gombjával törölhető (Nincs), a képes választóban
  minden lépésben ott a „Nincs” kártya, és a már kiválasztott kártyára újra kattintva is törlődik.
Csak a webtárhely mappát kell feltölteni.

KORÁBBI FRISSÍTÉS (2026-12-14 d: fülek, képes vasalatválasztó, méretezhető panelek)
- A Tulajdonságok panel fülekre oszlik: Szekrény (Méret · Felépítés · Anyag · Élzárás · Vasalat ·
  Belső), Rekesz (Felosztás/Részek · Polcok · Front · Vasalat), Projekt. Egyszerre egy fül látszik.
- A Felépítés alfülekre bomlik: Korpusz · Hátlap · Polcok · Frontok · Fiókdoboz · Lapok, mindegyik
  élő előnézettel. Csak az a rész jelenik meg, ami a szekrényben van.
- ÚJ: képes vasalatválasztó minden vasalatnál: Gyártó → termékcsalád → változat (méret, kivitel)
  rácsos kártyákon, kereséssel. A régi lista a „vagy keresés listában” linkkel továbbra is elérhető.
- ÚJ: a bal (projekt fa) és a jobb (Tulajdonságok) panel szélessége a szélük húzásával állítható,
  a szélén lévő ‹ › gombbal (vagy dupla kattintással) összecsukható. A böngésző megjegyzi.
- ÚJ: a hátlap vastagsága külön választható (Felépítés › Hátlap): anyag szerint, vagy 3–18 mm.
- Felesleges beállítások elrejtve: tolóajtó átfedés csak tolóajtónál, fiókdoboz és fiókanyag csak
  fióknál, front anyag/élzáró csak ha van front, hátlap csak ha van hátlap, polc-visszaállás csak
  polcnál, vasalatok közül csak a szekrényben ténylegesen használtak (láb csak lábas lábazatnál).
Csak a webtárhely mappát kell feltölteni, adatbázis és CRM nem változott.

KORÁBBI FRISSÍTÉS (2026-12-14 c: minden beállítás egy helyen)
- Minden beállítás jobbra, a Tulajdonságoknál van, mindig ugyanabban a sorrendben:
  Méret és hely · Felépítés · Anyag és szín · Élzárás · Vasalatok · Belső kialakítás.
  Rekesz kijelölésekor felül Szekrény | Rekesz fül (projektben és szekrény szerkesztőben is).
  Rekesz: Felosztás/Részek · Polcok · Front · Rekesz vasalatai (a pántok száma is itt).
- Összevonva: a lapok ki/be kapcsolása a Felépítésbe került, az élzáró anyaga + alapszabály +
  laponkénti élek egy szakaszba (Élzárás), a hely a szobában a Méret és hely alá.
- Az eszközszalag „Szekrény beállításai” gombjai nem kapcsolnak külön, hanem a Tulajdonságok
  megfelelő szakaszát nyitják meg (felvillan).
- Megjelenítés csak a nézetsávon (és a Nézet menüben): falak, vasalatok 3D-ben (egy gomb:
  rejtve / látszik / kijelölt front áttetsző / minden front áttetsző), méretek.
- A fal- és padlószín csak a Helyiség szerkesztőben állítható.
- ÚJ: „Hol állítom?” kereső a Tulajdonságok tetején (pl. lábazat, pánt, élzáró): odavisz.
- ÚJ: a Belső kialakítás szakaszban kattintható rekesz-térkép.
- Az Egyszerű mód lépései ugyanazokkal a nevekkel szerepelnek.
Csak a webtárhely mappát kell feltölteni, adatbázis és CRM nem változott.

KORÁBBI FRISSÍTÉS (2026-12-14 b: rajzolás javítása, rekeszek összevonása)
- Rajzolásnál a vízszintes húzás mindig polcot ad (az irányt a húzás eleje dönti el), a szekrényen kívülről indított húzás is működik.
- Polc rajzolásakor az állítható polcok száma a részhez igazodik (nincs apró nyílás).
- Összevonás: „Összevonás” eszköz (E), a lapra kattintva a két rekesz egybeolvad; több kijelölt rekesz egy gombbal összevonható (M).
Csak a webtárhely mappát kell feltölteni, adatbázis és CRM nem változott.

KORÁBBI FRISSÍTÉS (2026-12-14: rajzolás elölnézetből, mező–3D kapcsolat, kezdőképernyő)
    - ÚJ: „Rajzold meg elölnézetből” (D billentyű, „+ Új ▾” menü, a tulajdonságok fejlécében a
      ceruzás ikon, Egyszerű módban a Kialakítás lépésben). Egy rekeszen vízszintesen áthúzva polc,
      függőlegesen válaszfal lesz, élő méretekkel; középen zöld (egyenlő részek), 40 mm alatt piros.
      Kijelölés (V): rekeszekre kattintva (Shift: több, vagy keret) képes gombokkal ajtó balra/jobbra,
      két ajtó, bukóajtó, fiókok (darabszámmal) vagy nyitott polcos. Több szomszédos rekeszre egy
      közös ajtó kerül. Lapra kattintva húzható, mm-ben állítható, törölhető. Jobbra élő 3D.
      A „Kész” egyetlen visszavonható lépés.
    - ÚJ: üres tervnél kezdőképernyő: Kész bútorból / Rajzold meg / Üres szekrény, és „Előbb
      megadom a helyiséget”.
    - ÚJ: Sablontár (K billentyű, „+ Új ▾” menü): 19 kész bútor kategóriánként (alsó, felső, magas
      és gardrób, polcok és komódok, bútorlap) valódi elölnézeti képpel és kereséssel. A kijelölt
      bútor mentése saját sablonként (a böngészőben tárolva). A sablon a kijelölt bútor mellé kerül.
    - Mező és 3D összekötve: ha az egér egy beállítás (pl. Anyagok → Front, Szerkezet, Front,
      Állítható polcok) fölött áll, a 3D-ben narancs színnel kiemelődnek az érintett lapok. A már
      kijelölt szekrény lapjára kattintva a hozzá tartozó beállítás kinyílik és felvillan.
    - A csukott beállítás-szakaszok fejléce röviden mutatja az értéket (pl. „800 × 2100 × 580 mm ·
      láb 100”, „4 polc”, „Kétszárnyú ajtó”).
    - Ehhez a frissítéshez nem kell SQL: csak az 1_webtarhely_aldomain/ tartalmát kell feltölteni.

KORÁBBI FRISSÍTÉS (Blum szerelvények 3D-ben, rekeszenként állítható vasalat, C/D fiókok)
    - Fiókmagasító a katalógus szerint: TANDEMBOX antaro D egy korláttal vagy duplakorláttal,
      LEGRABOX C magasító korláttal vagy nagyfelületű üveg magasító elemmel (képes választó, a
      vasalatlistán is). Az antaro korlát szögletes, a korlát a káva színében.
    - Egy ajtó / fiók külön is nyitható: rákattintva a fronton megjelenik a Kinyit / Kihúz gomb.
      Nyitáskor az ajtó és a fiók megáll a falnál, nem megy bele.
    - Minden listás választó kereshető (anyagoknál színmintával, kóddal, vastagsággal).
    - Vasalat színváltozatok a katalógus szerint: LEGRABOX (orionszürke, selyemfehér, karbonfekete,
      rozsdamentes), MERIVOBOX (orionszürke, selyemfehér, indiumszürke), TANDEMBOX antaro
      (selyemfehér, RAL 9006), METABOX (krémfehér), pánt (nikkelezett, onyxfekete), AVENTOS és
      TIP-ON (világos-/sötétszürke, selyemfehér, karbonfekete). Színminták a Vasalatok panelen és
      az egyszerű mód Vasalat lépésében; a 3D-n azonnal látszik, a vasalatlistán a színkóddal.
    - Működő mechanizmus: nyitáskor a korpuszsín a korpuszban marad, csak a káva húzódik ki; a pánt
      csészéje az ajtóval fordul, a csuklókarok félúton, a kar a talpon marad.
    - A Blum hivatalos CAD modelljei a 3D-ben: 44 pánt, 9 szerelőtalp, 102 fiókkáva (LEGRABOX,
      TANDEMBOX antaro, MERIVOBOX, METABOX) és 60 sín (MOVENTO, TANDEM is) cikkszám szerint, a
      blum3d/ mappából (6,4 MB, csak a használt modellek töltődnek le). Ahol nincs CAD modell,
      a saját modell látszik.
    - Pánt 3D újramodellezve a katalógus méretrajza szerint (CLIP top 110°): Ø35 csésze a fészekben,
      csészeperem csavarokkal, csukló, kar állítócsavarokkal, keresztalakú szerelőtalp. Nyitáskor a
      kar és a talp a korpuszon marad, a csésze az ajtóval mozdul. Fiókkáva: lekerekített élek,
      hátsó takarósapka, logós takarósapka és előlaprögzítő a valós helyén (az elöl lévő fekete
      tömb megszűnt).
    - A 3D nézet induláskor, terv megnyitásakor, új bútornál és módváltáskor középre igazodik.
      A helyiség szerkesztő alaprajza is mindig a képernyőhöz igazodik (megnyitáskor, ablak-
      méretezéskor, F-re); kézi nagyítás / eltolás után csak az igazítás gomb állítja vissza.
      A Szerkezet rész kis korpusz-előnézete fix nézet: nem forgat, nem nagyít, a panel görgethető.
    - Vasalatok csukott ajtónál is: a kijelölt szekrény frontja áttetsző, így a pántok, felnyílók,
      fiókok látszanak. A 3D nézet jobb felső pánt ikonjával váltható: kijelöltnél / mindnél / ki.
    - ÚJ: önálló bútorlap a tervben (szalag: „Bútorlap”, Egyszerű módban az Új bútor kártyái
      között). Gyors kiindulók: fali polc, munkalap/fedlap, oldallap/takaró, falburkolat. Irány
      (fekvő / álló faltól előre / álló fal mentén), két méret, padlótól mért magasság, élzárás
      (nincs / elülső él / körbe), lapanyag és élzáró. A vastagságot a lapanyag adja. Ugyanúgy
      mozgatható és a falakon belül marad, mint a szekrények, és bekerül a szabásjegyzékbe és az árba.
    - Szekrény mozgatása a 3D-ben csak szándékosan: a kijelölt szekrény előtti narancs ✥ fogantyúval,
      vagy Shift + húzással. Sima kattintás / húzás a szekrényen csak kijelöl, a nézet forgatható.
    - A szekrény a falakon (helyiségen) kívülre nem kerülhet: húzás közben a falnál megáll / a fal
      mentén csúszik, és az X / Faltól mező, a forgatás és a szélesítés is a helyiségen belül tartja
      (a falnál szélesített szekrény befelé nő). Nyitott falláncnál a falak befoglaló téglalapja a
      határ; a régi tervben kívül álló szekrény első mozdításra bekerül a helyiségbe.
    - Új szekrénynél kiválasztható, hova kerüljön („…” mellé jobbra / balra, vagy az első szabad
      helyre), kis alaprajzi előnézettel. A másolat az eredeti mellé kerül.
    - Tulajdonságok panel: alapból minden fül csukva, a kinyitott fül nyitva marad.
    - C / D magasított fiókok: a TANDEMBOX antaro C (1 rúd) és D (2 rúd) korlátja, a LEGRABOX free C
      üveg/fa magasító eleme és az új LEGRABOX pure C, valamint a pure M + magasító korlát (C) látszik
      a 3D-ben. A fiókrendszernél ábrás magasság-választó (N, M, K, C, D): zöld, ami befér a fiókelő mögé.
    - REVEGO: a pocketfal bútorlapként a szabásjegyzékbe kerül, a polcok a pocketfalak közé szűkülnek.
    - Fiókbetétből csak a választott fiókrendszerhez illők választhatók.
    - Az 1_webtarhely_aldomain/ tartalmát kell feltölteni (felülírja az api/ mappát is!).
    - ÚJ SQL: 3_adatbazis/005_crm_vasalatok_torlese.sql – a tervező adatbázisában egyszer futtasd
      (törli a CRM-ből korábban átvett, nem valós vasalatokat a tervező könyvtárából; a CRM-et nem érinti).
    - Egyszerű / Szakértő mód (jobb felül): az Egyszerű mód vezetett tervezés ügyfeleknek
      (méret, kialakítás, szín, vasalatszint, összesítő árral); a Szakértő mód a megszokott felület.
    - Fiókok 3D-ben a valódi kávaformával (LEGRABOX egyenes, antaro lekerekített kettős fal, METABOX
      hajlított acél), a hátfal és a fenék hátsó síkja a káva végével egy síkban, a káva belső síkja
      a hátfal élével.
    - Régi tervek: a megszűnt pánt / fiókrendszer helyett az alapértelmezett, a bukóajtók AVENTOS-t kapnak.
    - A 2_crm/designer_api.php NEM változott, azt nem kell újra feltölteni.
    - Rekeszenkénti vasalat: a szekrény szerkesztőben a rekesz Vasalatok részében
      „Egész szekrény” / „Csak ez a rekesz” kapcsoló. Rekeszenként más pánt, fiókrendszer,
      fiókbetét, felnyíló, nyitástámogatás, REVEGO, fogantyú, polctartó adható meg; az eltérő
      vasalat narancs jelölést kap, a ↺ gombbal visszaállítható. A vasalatlista, a furatlista
      és a 3D is rekeszenként számol.
    - Új Blum tételek a 2024/2025-ös katalógusból: különleges pántok (vastag/profilajtó, oszlopos,
      szögpántok ±15°/30°/45°, üvegajtó, harmonikaajtó, EXPANDO T), LEGRABOX F, METABOX N/M/K/H,
      BLUMOTION ajtócsillapító, AMBIA-LINE (acél, fa) és ORGA-LINE fiókbetétek (a tervező a fiók
      mérete szerint összeállítja a kereteket / tálcákat cikkszámmal), REVEGO uno/duo pocketrendszer
      (méret-ellenőrzéssel), szekrényfelfüggesztő, CABLOXX központi zár, SPACE STEP, korpuszösszekötő.
    - 3D: pánttípusonként eltérő modell (BLUMOTION csillapító, 155°/170° kettős csukló, MODUL,
      üvegajtó, szögpánt dőléssel), fiókcsaládonként más káva (LEGRABOX, MERIVOBOX, TANDEMBOX,
      METABOX), MOVENTO/TANDEM rejtett sín, fiókbetétek a fiókban, REVEGO ajtó: kinyílik és
      becsúszik a pocketbe, TIP-ON BLUMOTION / SERVO-DRIVE egységek, felfüggesztő, CABLOXX,
      kihúzható SPACE STEP. Ajtónyitás: T billentyű.
    - Az előző kiadás (Blum katalógus, AVENTOS, árimport) minden része benne van.`;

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
