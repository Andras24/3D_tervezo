# Blum CAD import – ellenőrzés (2026-12-17)

Forrás: a `Blum/` mappa 44 zip-je (mind 2026-12-13 00:24–00:30 között töltődött le, vagyis egyik sem
újabb a 12-13-i importnál). A `blum_cad/` mappa üres. Összevetve a tervező katalógusával
(`blumCatalog.ts`, `blumLift.ts`, `blumInsert.ts`, rögzítők, előlaptartók, galériák) és a
`public/blum3d` + `src/model/blum3d.ts` jegyzékkel.

## Összegzés
- Eddig importálva: 242 modell. Most újonnan: **87 GLB** (összesen 329).
- Új, a 3D-ben már bekötve: METABOX M NL 400 káva (320M4000C – a zipben megvan a helyes elem, kézi
  felülbírálással ezt választja a szkript), AVENTOS HK top (22K2300/2500/2700/2900) és HK-S
  (20K2B00/2C00/2E00.06) háza, TIP-ON ajtóhoz / felnyílóhoz (956.1004, 956A1006F), BLUMOTION
  ajtócsillapító (973A0500.01 / 0600 / 0700), AMBIA-LINE keretek és evőeszköztartók (acél és fa) –
  ez utóbbi csak ha a modell mérete illik a fiók helyéhez, különben a saját modell marad.
- Konvertálva, de még nincs elhelyezve (a Blum keret és a tervező keret kapcsolata nem biztos):
  AVENTOS HK-XS (20K1101/1301/1501), HK előlap- és korpuszrögzítők (20S4200, 20K4101, 20K5101),
  takarósapkák (22K8000, 22.8000), szerelőtalpak 175H3100 / 175H5B00, nyitásszög-határoló 70T3553,
  BLUMOTION 973A6000, TIP-ON adapter 956.1201, TIP-ON BLUMOTION T60L7140, SERVO-DRIVE
  (Z10A3000.04, 23.A000, 23KA000), fém belső előlap-profilok (Z31L1036A, ZV4.1042M, ZV7.1043C01),
  METABOX belső előlaprögzítő ZIF.3030 / ZIF.3050, kuplungok (T51.1700.04, T51.7601),
  ORGA-LINE tálcák (a CAD-ben egy-egy tálca van, nem a teljes szett – ezért nem cseréli a saját modellt).
- Kihagyva (rossz alkatrész a zipben): AMBIA-LINE evőeszköztartó ZC7S550BS3 / ZC7S600BS3 /
  ZC7S650BS3 – a zipben a hozzájuk tartozó modell rövidebb (NL 450/500 hosszú); itt a saját modell látszik.
- Javítva: az AMBIA-LINE fadesign cikkszámai (a tervező eddig ZC7H… kódot adott, a helyes ZC7S…RH1 / RH2 / BH3 / RHU).

## Újra le kell tölteni (üres, 22 bájtos zip-ek)
- AVENTOS HF top, AVENTOS HL top, AVENTOS HS top, AVENTOS HKi, TIP-ON for TANDEMBOX.
  A katalógus HF/HL/HS top cikkszámai (22F…, 22L…, 22S…) és a HKi (24K…) ezért nincs modell.
  A meglévő „AVENTOS HF / HL / HS” zip-ek a régebbi (nem top) 20F / 20L / 20S termékcsaládot tartalmazzák.

## Katalóguskódok, amikhez nincs CAD a zip-ekben

22F2500 22F2800 22F3200 22F3500 22F3900 22L2200 22L2500 22L3200 22L3500 22L3800 22L3900 22Q1076U 22S2200 22S2500 22S2800 22S3500 24K2300 24K2500 24K2700 24K2800 24K42E1 24K8000 320K3000C 320M3000C 320N3000C 40.2000 48N0510.02 48N0510.03 48N0610.02 48N0610.03 Z10K800AE Z80S0542BA Z80S0542CA Z80S0760 Z80S1260 Z80V1163W Z95.4100 Z95.4600 Z95Q1040A ZIF.3000 ZIF.3010

(Z10K800AE elosztókábel – nem kell modell; 320K/M/N3000C – ilyen METABOX NL a zipben nincs.)

## Zip-enként

| Zip | Dátum | Cikkszámok a zipben | Ebből a tervezőben | Állapot |
|---|---|---|---|---|
| CAM-data_CLIP-top-BLUMOTION_FMC.zip | 2026-12-13 00:24 | 0 | – | nem 3D DAE (CAM / 2D DWG) – nem kell |
| AMBIA-LINE | 2026-12-13 00:30 | 205 | 29 | ÚJ, bekötve: 29 (ZC7S300RHU, ZC7S300RSU, ZC7S450BH3, ZC7S450BS3, ZC7S450RH1, ZC7S450RH2…) |
| AMPEROS-AC | 2026-12-13 00:30 | 9 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| AVENTOS-HF-bi-fold-lift-system | 2026-12-13 00:26 | 127 | 3 | már importálva: 1; ÚJ, konvertálva, nincs elhelyezve: 2 (175H3100, 175H5B00) |
| AVENTOS-HF-top---bi-fold-lift-system | 2026-12-13 00:25 | 0 | – | ÜRES zip (22 bájt, sikertelen letöltés) – újra le kell tölteni |
| AVENTOS-HK-S-small-stay-lift | 2026-12-13 00:26 | 57 | 5 | már importálva: 1; ÚJ, bekötve: 3 (20K2B00.06, 20K2C00.06, 20K2E00.06); ÚJ, konvertálva, nincs elhelyezve: 1 (175H3100) |
| AVENTOS-HK-XS-small-stay-lift | 2026-12-13 00:26 | 100 | 7 | már importálva: 2; ÚJ, konvertálva, nincs elhelyezve: 5 (20K1101, 20K1301, 20K1501, 20K4101, 20K5101) |
| AVENTOS-HK-stay-lift | 2026-12-13 00:26 | 55 | 1 | ÚJ, konvertálva, nincs elhelyezve: 1 (20S4200) |
| AVENTOS-HK-top---stay-lift | 2026-12-13 00:26 | 137 | 7 | ÚJ, bekötve: 4 (22K2300, 22K2500, 22K2700, 22K2900); ÚJ, konvertálva, nincs elhelyezve: 3 (20S4200, 22.8000, 22K8000) |
| AVENTOS-HKi---integrated-stay-lift | 2026-12-13 00:25 | 0 | – | ÜRES zip (22 bájt, sikertelen letöltés) – újra le kell tölteni |
| AVENTOS-HL-lift-up | 2026-12-13 00:26 | 128 | 1 | ÚJ, konvertálva, nincs elhelyezve: 1 (20S4200) |
| AVENTOS-HL-top---lift-up | 2026-12-13 00:25 | 0 | – | ÜRES zip (22 bájt, sikertelen letöltés) – újra le kell tölteni |
| AVENTOS-HS-top---up-&-over-lift-system | 2026-12-13 00:25 | 0 | – | ÜRES zip (22 bájt, sikertelen letöltés) – újra le kell tölteni |
| AVENTOS-HS-up-&-over-lift-system | 2026-12-13 00:26 | 93 | 1 | ÚJ, konvertálva, nincs elhelyezve: 1 (20S4200) |
| BLUMOTION-for-doors | 2026-12-13 00:25 | 45 | 4 | ÚJ, bekötve: 3 (973A0500.01, 973A0600, 973A0700); ÚJ, konvertálva, nincs elhelyezve: 1 (973A6000) |
| CLIP-top-BLUMOTION | 2026-12-13 00:24 | 726 | 38 | már importálva: 35; ÚJ, konvertálva, nincs elhelyezve: 3 (175H3100, 175H5B00, 70T3553) |
| CLIP-top | 2026-12-13 00:24 | 799 | 24 | már importálva: 21; ÚJ, konvertálva, nincs elhelyezve: 3 (175H3100, 175H5B00, 70T3553) |
| CLIP | 2026-12-13 00:25 | 477 | 11 | már importálva: 8; ÚJ, konvertálva, nincs elhelyezve: 3 (175H3100, 175H5B00, 70T3553) |
| LEGRABOX | 2026-12-13 00:27 | 1473 | 63 | már importálva: 62; ÚJ, konvertálva, nincs elhelyezve: 1 (ZV7.1043C01) |
| MERIVOBOX | 2026-12-13 00:27 | 685 | 29 | már importálva: 28; ÚJ, konvertálva, nincs elhelyezve: 1 (ZV4.1042M) |
| METABOX | 2026-12-13 00:28 | 277 | 24 | már importálva: 21; ÚJ, bekötve: 1 (320M4000C); ÚJ, konvertálva, nincs elhelyezve: 2 (ZIF.3030, ZIF.3050) |
| MODUL | 2026-12-13 00:25 | 137 | 5 | már importálva: 5 |
| MOVENTO | 2026-12-13 00:28 | 209 | 24 | már importálva: 23; ÚJ, konvertálva, nincs elhelyezve: 1 (T51.7601) |
| ORGA-LINE | 2026-12-13 00:30 | 486 | 21 | ÚJ, konvertálva, nincs elhelyezve: 21 (ZSI.450BI1N, ZSI.450BI2N, ZSI.450BI3N, ZSI.450FI2N, ZSI.450KI4N, ZSI.500BI1N…) |
| PLICOBOX | 2026-12-13 00:28 | 233 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| REVEGO | 2026-12-13 00:29 | 304 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| SERVO-DRIVE-for-AVENTOS | 2026-12-13 00:26 | 157 | 3 | ÚJ, konvertálva, nincs elhelyezve: 2 (23.A000, 23KA000) |
| SERVO-DRIVE-for-box-systems | 2026-12-13 00:28 | 156 | 2 | ÚJ, konvertálva, nincs elhelyezve: 1 (Z10A3000.04) |
| SERVO-DRIVE-for-runner-systems | 2026-12-13 00:29 | 155 | 2 | ÚJ, konvertálva, nincs elhelyezve: 1 (Z10A3000.04) |
| STANDARD | 2026-12-13 00:29 | 4 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| TANDEMBOX | 2026-12-13 00:28 | 1407 | 42 | már importálva: 41; ÚJ, konvertálva, nincs elhelyezve: 1 (Z31L1036A) |
| TANDEM | 2026-12-13 00:29 | 470 | 15 | már importálva: 14; ÚJ, konvertálva, nincs elhelyezve: 1 (T51.1700.04) |
| TIP-ON-BLUMOTION-for-LEGRABOX | 2026-12-13 00:28 | 110 | 10 | már importálva: 9; ÚJ, konvertálva, nincs elhelyezve: 1 (T60L7140) |
| TIP-ON-BLUMOTION-for-MERIVOBOX | 2026-12-13 00:28 | 79 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| TIP-ON-BLUMOTION-for-MOVENTO | 2026-12-13 00:29 | 114 | 24 | már importálva: 23; ÚJ, konvertálva, nincs elhelyezve: 1 (T60L7140) |
| TIP-ON-BLUMOTION-for-TANDEMBOX | 2026-12-13 00:28 | 92 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| TIP-ON-for-AVENTOS | 2026-12-13 00:27 | 153 | 2 | ÚJ, bekötve: 2 (956.1004, 956A1006F) |
| TIP-ON-for-LEGRABOX | 2026-12-13 00:28 | 11 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| TIP-ON-for-MOVENTO | 2026-12-13 00:29 | 37 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| TIP-ON-for-TANDEMBOX | 2026-12-13 00:28 | 0 | – | ÜRES zip (22 bájt, sikertelen letöltés) – újra le kell tölteni |
| TIP-ON-for-TANDEM | 2026-12-13 00:29 | 172 | 0 | nincs katalógus-egyezés (a tervező katalógusában nincs ilyen termék) |
| TIP-ON-for-doors | 2026-12-13 00:25 | 69 | 3 | ÚJ, bekötve: 2 (956.1004, 956A1006F); ÚJ, konvertálva, nincs elhelyezve: 1 (956.1201) |
| Installation-situation-(2D)_CLIP-top-BLUMOTION_DWG.zip | 2026-12-13 00:24 | 0 | – | nem 3D DAE (CAM / 2D DWG) – nem kell |

## Nincs katalógus-egyezés
AMPEROS-AC, PLICOBOX, REVEGO (a tervező REVEGO tétele még konfigurátoros „550A…” kódú), STANDARD,
TIP-ON-BLUMOTION MERIVOBOX / TANDEMBOX, TIP-ON LEGRABOX / MOVENTO / TANDEM: a zipben vannak modellek,
de a tervező katalógusában nincs ilyen cikkszámú tétel. Ha ezeket felvesszük a katalógusba, a
`1_valogatas.py` táblájába csak a kódot és a módot kell beírni.

## Vasalat-tisztítás
- Kódból törölve: „Pánt 110°, ráütődő, csillapított” (hw-pant-110), „Fiókcsúszó, teljes kihúzás, 500”
  (hw-csuszo-500), a CRM szerelvénytár-import maradéka (api.ts, public/api/crm_fittings.php → ide, a
  `2026-12-17-crm-teszt-vasalatok` mappába). Régi tervekben a helyükre a Blum alapértelmezett kerül
  (CLIP top BLUMOTION 110° 71B3550, TANDEMBOX antaro M).
- Megtartva (a geometria / furatkép / vasalatlista használja, ár becsült – döntsd el, mi legyen velük):
  Polctartó Ø5 (20 Ft), Konfirmát 7×50 (15 Ft), Excenter Ø15 (90 Ft), Tipli 8×35 (5 Ft),
  Fogantyú 128 mm (1200 Ft), Állítható láb 100 (250 Ft).
- Szerveren: `database/006_teszt_vasalatok_torlese.sql` (minden nem „blum:” és nem a fenti 6 tétel törlődik).
  Böngészőben tárolt könyvtárnál ugyanez egyszer, automatikusan lefut.
- A CRM `designer_api.php`-je változatlan (a „fittings” végpont a későbbi szinkronhoz megmarad).

## Kiegészítés (2026-12-17 este): újra letöltött zip-ek
- AVENTOS HF top (279 cikkszám), HS top (96), HL top (118), HKi (38): rendben. Importálva 22 modell:
  szerkezetek 22F2500/2800, 22S2200/2500/2800, 22L2200/2500, 24K2300/2500/2700/2800 – bekötve
  (a ház a korpuszoldalon, HKi az oldallap közepén); karszettek 22F3200/3500/3900, 22S3500,
  22L3200/3500/3800/3900, keresztstabilizátor 22Q1076U, HKi előlaprögzítő 24K42E1 és sapka 24K8000 –
  konvertálva, nincs elhelyezve.
- TIP-ON for TANDEMBOX: továbbra is 22 bájtos (üres); a tervező katalógusában nincs ilyen tétel.
