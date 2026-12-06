# Polyboard 8.11 – áttekintés és ütemterv

Forrás: a gépen telepített Polyboard 8.11 (Wine alatt fut) teljes magyar kezelőfelülete
(`Lang/PolyBoard.hu.dll`: minden menü, helyi menü, párbeszédablak és üzenet), a
mintafájlok (`PolyBoard Examples`) és az elemtár-fájlok listája. Élő bejárás a képernyőn
még nem volt (ehhez a Claude appnak Kisegítő lehetőségek + Képernyőfelvétel engedély kell).

## 1. A program felépítése

Három dokumentumtípus, mindegyik saját szerkesztővel:

| Polyboard | Mi ez | Nálunk |
|---|---|---|
| **Szekrény** (.pb-cab) | egy korpusz szerkesztője, csak az a szekrény látszik | Szekrény szerkesztő mód (dupla katt egy szekrényre) |
| **Projekt** (.pb-proj) | helyiség: padlók, falak, nyílások, elhelyezett szekrények | Projekt (helyiség) mód |
| **Katalógus** (.pb-cat) | szekrények gyűjteménye, újrafelhasználásra | Később: Saját szekrénykatalógus |

Ablakszerkezet: felső menüsor + eszköztárak, középen a 3D nézet (mellette kapcsolható
szembőlnézet / felülnézet / oldalnézet 2D ablakok), dokkolható panelek (szekrénylista,
tulajdonságrács), alul státuszsor. A tulajdonságok kategóriákba csoportosított rácsban
szerkeszthetők.

## 2. Menük (tartalom szerint)

**Fájl:** új szekrény / projekt / katalógus, megnyitás, mentés, információk, CSV, DXF 3D,
3DS export, post-processzor export (egy vagy több gépre), nyomtatás + előnézet, további
nézetek, címkék (nyomtatás, előnézet, beállítás), ajánlat (nyomtatás, előnézet, ügyfél és
ajánlat adatok, sablonok, vállalat adatai), legutóbbi fájlok.

**Szerkesztés:** visszavonás/újra, kivágás/másolás/beillesztés, törlés, csoportosítás,
mindent kijelöl, lapkialakítás másolása/beillesztése/elemtárba.

**Nézet:** nagyítás, középre, kijelölésre nagyítás, mozgatás, takart felületek, anyagtalan
lapok, szekrényméretek, rögzített méretek, sorozatfuratok, robbantott nézet, nézőpont, ár
elrejtése, teljes képernyő.

**Módosítás (szekrény):** szekrényelemek hozzáadása – vízszintes, függőleges, mélységi,
egyedi és keresztkötéses osztóelem, belső doboz, ajtó, fiók, felső záróléc, lábazat,
takarólap, szálanyag; sorozatfuratok; zóna másolása / beillesztése / kiürítése;
szerelvényezések listája; tetőalak (lejtős, összetett), sarokkitörés, szabad formájú
szekrény, tükrözés, elemtípusok cseréje, stílus módosítás, mérés-méretezés.

**Padlók és falak (projekt):** új padló, négyszögletes padló, fal, nyílás (ablak/ajtó),
import; szekrény hozzáadása / szerkesztése / duplikálása / mozgatása / forgatása /
csoportosítása, fedőlap (munkalap) készítése, takarólap, zárólap.

**Vágáslista:** vágáslista + beállítások (azonos elemek összesítve vagy darabonként,
nettó / élzárt méretek, anyagra csoportosítva), OptiCut export, CSV/TXT export,
szerelvénylista és export, ERP export.

**3D nézet:** 3D/2D váltás, automatikus forgatás, 6 fő nézet (Ctrl+1…6: szemből, hátul,
bal, jobb, felül, alul) + 8 izometrikus, tömör / drótváz / takart felületek, perspektív /
ortogonális, fények, ajtók és fiókok nyitása, megmunkálások mutatása.

**Beállítások:** elemtárak (lapanyagok, élzárók, lécanyagok, lapkialakítások, nyitott és
zárt görbék), szerelvényezés (szerelvények, önálló és párhuzamos lap szerelvények,
szerelési anyagok, tartományok, pozícionálási szabályok, 3D szerelvények,
szerszámazonosítók), kialakítási szabályok, **rész szabályok** (korpusz, anyagstílus,
élzárási stílus, osztóelem, szerelvényezés, sorozatfurat, horony és ráhagyás, ajtó, fiók,
keretszerkezet), mértékegységek, vonalkód, mappák, megmunkálási költségek.

**Lap helyi menü:** élmegmunkálás, sarokmegmunkálás (sarokkitörés, lekerekítés), lapfelület
megmunkálás (marás, fúrás), felület megosztás, többrétegű lap, keretszerkezet, önálló lap
szerelvények.

## 3. Kulcsfogalmak

- **Zóna:** a korpusz belső tere; osztóelemekkel tovább bontható. (Ez nálunk már megvan.)
- **Osztóelem:** vízszintes (fix polc), függőleges (válaszfal), mélységi, egyedi
  (tetszőleges síkú), keresztkötéses (félbevágott, egymásba csúsztatott). Megadható darabszám,
  vastagság, pozíció arányosan vagy aljától/tetejétől mm-ben.
- **Rész szabályok (stílusok):** a szekrény szerkezeti szabályai, egyszer megadva minden
  szekrényre: melyik lap fut végig (oldal az alj mellett vagy alj az oldalak között),
  visszaállások és túlnyúlások, hátlap horonyba vagy ráfekvő, élzárási stílus lapfajtánként,
  ajtó (ráütődő / közézáródó, hézagok), fiók (fiókdoboz méretezése a zónához), szerelvényezés.
  Alkalmazható a teljes szekrényre, csak a nem módosított paraméterekre, vagy az új elemekre.
- **Szerelvényezés:** két lap kapcsolata (ráfekvő és aláfekvő lap) és a hozzá tartozó
  vasalat + pozícionálási szabály (első/utolsó távolság, osztás, tartomány a lap hosszától
  függően). Ebből lesz a furatkép.
- **Sorozatfurat:** 32 mm-es polctartó furatsor, az osztóelemek ehhez illeszthetők.
- **Ajtó:** ráütődő / közézáródó, egy- vagy kétszárnyú, tolóajtó (szintek, átfedés),
  hézagok külön (felső, alsó, pánt oldali, nyitás oldali).
- **Fiók:** fiókcsoport a zónában, egyenlő magasság vagy egyenlő zóna, frontok közti hézag,
  belső elemek (oldal, hátlap, fenék, belső előlap) hézagai a zónához képest.
- **CNC kimenet:** post-processzorok WoodWOP (MPR), BiesseWorks (CID/CIX), Xilog, Maestro,
  WinXiso, XConverter, DXF; szerszámazonosítók, élzárás export, címkék vonalkóddal.

## 4. Fájlformátum és kompatibilitás

A .pb-cab / .pb-proj / .pb-lib saját, zárt bináris formátum, nyilvános leírása nincs, így
közvetlen írása nem megbízható. A partner Polyboard-jához reális út: a szabásjegyzék
**OptiCut / CSV** formában, a lapok **DXF**-ben (körvonal + furatok rétegenként), és
a CNC-hez **MPR** (WoodWOP) kimenet. Ezek mind beolvashatók a partner oldalán.

## 5. Ütemterv (javasolt sorrend)

1. **Új kezelőfelület** (kész, 2026-12-02) a Polyboard munkafolyamata szerint (ez a lépés): menüsor, eszköztár a
   szekrényelemekkel, Projekt és Szekrény szerkesztő mód, bal oldali fa (szekrények → zónák),
   jobb oldali tulajdonságrács, nézőpontok (szemből/felül/oldal/izometrikus), tömör/drótváz,
   perspektív/ortogonális, méretek, robbantott nézet, státuszsor.
2. **Szerkezeti szabályok** (kész, 2026-12-02): lapkapcsolatok (oldal/alj sorrend), hátlap horonyba vagy
   ráfekvő, ráütődő/közézáródó ajtók, hézagok, élzárási stílus, lábazat/záróléc/takarólap,
   mélységi osztó, tolóajtó, tükrözés, zóna másolás/beillesztés.
3. **Helyiség:** falak tetszőleges alaprajzzal, nyílások, munkalap (fedőlap) a szekrénysorra.
4. **Vasalatok és furatok:** szerelvényezési szabályok, pozícionálás, sorozatfurat, furatkép a lapokon.
5. **Kimenetek:** OptiCut/CSV, DXF lapok, MPR (WoodWOP), címkék, ajánlat PDF a CRM ügyféladataival.

### A 2. lépésben elkészült szabályok

Szekrényenként (Tulajdonságok → Szerkezet) és projekt-alapértelmezésként (Beállítások → Szerkezeti szabályok):
tető az oldalak között / az oldalakon, vagy két merevítőléc; fenék az oldalak között / alattuk; lábazat:
oldalak a padlóig vagy külön lábazat; hátlap ráfekvő / horonyba (horonymélység, hátsó éltől mért távolság) /
befelé tolva; frontok ráütődő / közézáródó; hézagok külön (felső, alsó, oldalsó, frontok között);
tolóajtó 2–4 szárnnyal, átfedéssel; korpusz élzárása csak elöl vagy minden élen.
Még hátra van ebből a körből: mélységi osztóelem, keresztkötéses osztó, takarólap, ferde tető.

## 6. Amit a képernyővideókból láttam (2026-12-04)

Forrás: Andras 4 képernyőfelvétele (kb. 11 perc). Kétmásodpercenként kivett állóképeket néztem át
(97 különböző kocka), hang nélkül.

- **Új szekrény ablak:** bal oldalt a típus (standard korpusz, L alakú, sarok ferde fronttal, szabad formájú,
  fájlból), alatta tulajdonságrács: szabálykészlet, méretek, és lapanként „Jelen van / Pozicionálás”
  (tető, fenék, jobb és bal oldal, hátlap, front). Jobbra élő előnézet nézőpont gombokkal.
- **Szekrény szerkesztő:** középen 2D szembőlnézet, bal oldalt dokkolt kis ablakok (3D előnézet,
  szembőlnézet, bal nézet), jobbra a Tulajdonságok rács (Szabály, Méretek, Külső zónák, Lapanyagok).
- **Szabályok:** elnevezett szabálykészletek (pl. Cuisine, DÉFAUT, Prédéfini, Socle), mindegyik 10 rész
  szabályból áll (korpusz, anyag stílus, élzárási stílus, osztóelemek, szerelvényezés, sorozatfuratok,
  horony és ráhagyás, ajtók, fiókok, keretszerkezet). A korpusz szabály: csatlakozások sorrendje
  (hátlap, oldallap, tetőlap, fenéklap) + visszaállás/túlnyúlás táblázat. A fiók kialakítás: oldalhézag,
  felső/alsó/hátsó referencia hézagokkal, a doboz lapjainak sorrendje, előnézet.
- **Élzárás stílus:** táblázat (élzárt elem, kapcsolódó elem, csatlakozás, élzárás típusa).
- **Elemtárak:** lapanyagok és élzárók táblázata (anyag, leírás, vastagság, szálirány, ár, szín,
  átlátszóság, fényesség, textúra); szerelvényezés ablak két lap kapcsolatának előnézetével.
- **Projekt:** 2D alaprajz rács, 3D előnézet ablak, szekrénylista táblázat (db, magasság, szélesség, mélység),
  több projekt fülön. Fájl menü: post-processzorok (DXF, WoodWOP MPR, TpaCAD, BiesseWorks CID/CIX,
  NC-HOPS, Xilog, Maestro, OptiNest, Format4, G-kód), címkék, ajánlat.

### Ami ebből bekerült

- **Új szekrény… ablak** (N): típus, név, szabálykészlet, méretek, lábazat, padlótól, lapok ki-be,
  élő 3D előnézet öt nézőponttal.
- **Szabálykészletek** (Beállítások → Szabályok…): öt gyári készlet (Alapértelmezett, Konyha alsó,
  Konyha felső, Gardrób, Közézáródó frontos), új / másolat / törlés / átnevezés / alapértelmezett.
  Hat rész szabály, mindegyik élő előnézettel, ahol a szabály lapjai kiemelve látszanak, és egy mondat
  elmagyarázza a beállítást. Mentéskor a készletet használó szekrények frissülnek.
- A korpusz lapkapcsolatai választóval (tető közé / ráfekvő / merevítőléc, fenék közé / alá); a Polyboard-féle csatlakozási sorrend listát Andras kérésére kivettem.
- **Fiók szabály:** oldalhézag, alsó hézag, felső referencia (zóna teteje / fix magasság, legfeljebb),
  hátsó referencia (csúszóhosszra kerekítve / zóna hátulja / fix mélység).
- **Visszaállások:** állítható polc és fix polc / válaszfal a front síkjától.
- **Lapok jelenléte:** tető, fenék, bal és jobb oldal, hátlap kikapcsolható (szekrényenként is).
- **Szekrény szerkesztő:** 2D szembőlnézettel nyílik (ortogonális), bal oldalt 3D előnézet és oldalnézet
  ablak; projektben alaprajz ablak. Nézet → Ablakok menüben kapcsolhatók, alaphelyzetbe állíthatók.
- **Szekrénylista** a projekt fában (Lista fül): azonos szekrények összevonva, darabszámmal.
- A szekrény tulajdonságainál: szabálykészlet választó, „módosítva” jelzés, visszaállítás / mentés a
  készletbe, és élő előnézet, ami azt a részt emeli ki, amit éppen állítasz.

Még nem: L alakú és sarok korpusz, szabad formájú szekrény, élzárás táblázat lapfajtánként,
anyag stílus, sorozatfurat és horony szabály, keretszerkezet, post-processzor export (5. lépés).

### Mozgatás és méretezés (Andras kérésére, 2026-12-04)

- Szabad mozgatás: a szekrényt megfogva a padló síkjában bármely irányba húzható (nincs tengelyes nyíl).
- Mágneses illesztés (G, vagy a mágnes gomb a nézet jobb oldalán): 60 mm-en belül a szomszéd szekrény
  élére vagy a falra ugrik, szaggatott narancs vezetővonal és felirat mutatja, mihez illesztett.
  Húzás közben az Alt ideiglenesen kikapcsolja. A beállítás megmarad.
- Méretezés húzással: a kijelölt szekrényen narancs nyilak (jobb oldal = szélesség, tető = magasság,
  eleje = mélység), projektben és a szekrény szerkesztőben is. Húzás közben a méret élőben látszik,
  mágnessel 10 mm-es lépésben. Egy húzás egy visszavonható lépés.
