import { BLUM_INSERTS } from './blumInsert';
import { BLUM_LIFTS, BLUM_MOTION } from './blumLift';
import type { AccessoryModel, DrawerSystem, Hardware, Hole, PocketSystem } from './types';

/**
 * Blum szerelvények a „Katalógus és Kézikönyv 2024/2025” alapján (cikkszámok, NL-hosszak,
 * szabási képletek). Ár a katalógusban nincs: a könyvtárban kell megadni a beszállítói ár szerint.
 * Az azonosító „blum:<cikkszám>”, így a katalógus frissítésekor a tételek egyértelműen cserélhetők.
 */

const KAT = 'Blum katalógus 2024/2025';

/** Kivetőpánt furatképe: Ø35 edény 4 mm edénytávolsággal (TB), a rögzítés 45 mm osztással, 9,5 mm-rel beljebb. */
function hingeDrilling(mount: 'screw' | 'inserta' | 'press'): Hole[] {
  const cup: Hole = { x: 21.5, y: 0, d: 35, depth: 13 };
  if (mount === 'screw') {
    // Csavaros edény: a facsavarok (Ø3,5 × 15) helyének előfúrása.
    return [cup, { x: 31, y: -22.5, d: 2.5, depth: 3 }, { x: 31, y: 22.5, d: 2.5, depth: 3 }];
  }
  return [cup, { x: 31, y: -22.5, d: 8, depth: 11.5 }, { x: 31, y: 22.5, d: 8, depth: 11.5 }];
}

const MOUNT_LABEL = { screw: 'csavaros', inserta: 'INSERTA', press: 'bepréselős' } as const;

/** Pánt; a szerelőtalpat a vasalatlista pántonként automatikusan számolja (alapból 173L6100). */
function hinge(code: string, title: string, mount: keyof typeof MOUNT_LABEL, note?: string, plate = 'blum:173L6100'): Hardware {
  return {
    id: `blum:${code}`,
    name: `Blum ${title}, ${MOUNT_LABEL[mount]} (${code})`,
    category: 'hinge',
    code,
    manufacturer: 'Blum',
    unit: 'db',
    drilling: hingeDrilling(mount),
    plate,
    note: note ?? `${KAT}. Szerelőtalp: pántonként 1 db ${plate.slice(5)}, a vasalatlista automatikusan számolja.`,
  };
}

function other(code: string, name: string, note?: string, unit = 'db'): Hardware {
  return { id: `blum:${code}`, name: `Blum ${name} (${code})`, category: 'other', code, manufacturer: 'Blum', unit, note: note ?? KAT };
}

/** NL-hosszak a cikkszámokból: a sín és a káva-készlet kódja a hossz szerint. */
function lengths(nls: number[], rail: (nl: number) => string, side?: (nl: number) => string): DrawerSystem['lengths'] {
  return nls.map((nl) => ({ nl, code: rail(nl), sideCode: side?.(nl) }));
}

/** Négyjegyű hosszkód a Blum cikkszámokban: nl4(270, '1') → „2701”, nl4(500, '2') → „5002”. */
const nl4 = (nl: number, last: string) => `${nl / 10}0${last}`;

function drawerSystem(id: string, name: string, unit: string, drawer: DrawerSystem, note: string): Hardware {
  return { id: `blum:${id}`, name: `Blum ${name}`, category: 'slide', manufacturer: 'Blum', unit, drawer, note: `${KAT}. ${note}` };
}

// TANDEMBOX antaro: korpuszsín 578.xxx1M (30 kg), 650 mm-nél 576.6501M (65 kg); fenéklap LW−75 × NL−24, hátfal LW−87.
const antaroRail = (nl: number) => (nl === 650 ? '576.6501M' : `578.${nl4(nl, '1')}M`);
const antaro = (h: 'N' | 'M' | 'K', nls: number[], sideHeight: number, backHeight: number) =>
  drawerSystem(
    `tandembox-antaro-${h}`,
    `TANDEMBOX antaro ${h} (káva ${sideHeight} mm)`,
    'garnitúra',
    {
      kind: 'box',
      lengths: lengths(nls, antaroRail, (nl) => `378${h}${nl4(nl, '2')}SA`),
      widthDeduct: 75,
      lengthDeduct: 24,
      backWidthDeduct: 87,
      backHeight,
      backFixing: h === 'K' ? 'Z30K000S' : `Z30${h}000S.04`,
      frontFixing: 'ZSF.35A2',
      // Katalógus: belső fiók – „Előlap nút nélkül” Z31L1036A (LW − 132) + előlaptartó készlet.
      ...(h === 'N' ? {} : { innerMetal: { code: 'Z31L1036A', stock: 1036, deduct: 132, holder: h === 'K' ? 'ZIF.71K0' : 'ZIF.71M0', py: [-2.3, 96.1], depth: 23.9, ahead: 1.1 } }),
      sideHeight,
      sideThickness: 16,
      system: 'tandembox',
    },
    `Fenéklap LW − 75 × NL − 24, fahátfal LW − 87 × ${backHeight} mm, 16 mm forgácslap. Hátfal- és előlaprögzítő külön.`,
  );

/** Antaro korlátos (railing) változat: magasító korláttal, a káva kódja a `sideCodeLetter` szerint. */
const antaroRailing = (id: string, title: string, sideCodeLetter: string, nls: number[], sideHeight: number, backHeight: number) =>
  drawerSystem(
    `tandembox-antaro-${id}`,
    `TANDEMBOX antaro ${title} (káva ${sideHeight} mm)`,
    'garnitúra',
    {
      kind: 'box',
      lengths: lengths(nls, antaroRail, (nl) => `378${sideCodeLetter}${nl4(nl, '2')}SA`),
      widthDeduct: 75,
      lengthDeduct: 24,
      backWidthDeduct: 87,
      backHeight,
      backFixing: backHeight > 180 ? 'Z30D000S' : 'Z30C000S',
      frontFixing: 'ZSF.35A2',
      sideHeight,
      sideThickness: 16,
      railing: true,
      innerMetal: { code: 'Z31L1036A', stock: 1036, deduct: 132, holder: backHeight > 180 ? 'ZIF.76D0' : 'ZIF.76C0', py: [-2.3, 96.1], depth: 23.9, ahead: 1.1 },
      gallery: { kind: 'rail', height: backHeight, rails: backHeight > 180 ? 2 : 1 },
      // Katalógus: C – egy magasító korláttal; D – egy korláttal vagy duplakorláttal.
      galleryOptions:
        backHeight > 180
          ? [
              { id: 'rail2', label: 'Duplakorlát (2 hosszanti korlát)', gallery: { kind: 'rail', height: backHeight, rails: 2 } },
              { id: 'rail1', label: 'Egy magasító korlát', gallery: { kind: 'rail', height: backHeight, rails: 1 } },
            ]
          : [{ id: 'rail1', label: 'Egy magasító korlát', gallery: { kind: 'rail', height: backHeight, rails: 1 } }],
      system: 'tandembox',
    },
    `Fenéklap LW − 75 × NL − 24, fahátfal LW − 87 × ${backHeight} mm, 16 mm forgácslap. Magasító korláttal. Hátfal- és előlaprögzítő külön.`,
  );

// LEGRABOX: korpuszsín 750.xxx1S (40 kg), 650 mm-nél 753.6501S (70 kg); fenéklap LW−35 × NL−10, hátfal LW−38.
const legraRail = (nl: number) => (nl === 650 ? '753.6501S' : `750.${nl4(nl, '1')}S`);
const legrabox = (
  h: 'N' | 'M' | 'K' | 'C' | 'F',
  nls: number[],
  sideHeight: number,
  backHeight: number,
  free = false,
  opt: { id?: string; title?: string; gallery?: DrawerSystem['gallery']; galleryOptions?: DrawerSystem['galleryOptions']; sideLetter?: string; innerHolder?: string; innerHolderByGallery?: Record<string, string> } = {},
) =>
  drawerSystem(
    opt.id ?? `legrabox-${h}`,
    opt.title ?? `LEGRABOX ${free ? 'free' : 'pure'} ${h} (káva ${sideHeight} mm)`,
    'garnitúra',
    {
      kind: 'box',
      lengths: lengths(nls, legraRail, (nl) => `${free ? '780' : '770'}${opt.sideLetter ?? h}${nl4(nl, '2')}S`),
      widthDeduct: 35,
      lengthDeduct: 10,
      backWidthDeduct: 38,
      backHeight,
      // Hátfalrögzítő a hátfal magassága szerint (C-magas hátfalhoz ZB7C000S).
      backFixing: `ZB7${h === 'F' ? 'F' : backHeight >= 140 ? 'C' : h}000S`,
      // Előlaprögzítő (csavaros) a káva magassága szerint; F-hez a katalógus kivonatában nincs kód.
      frontFixing: h === 'F' ? undefined : `ZF7${opt.sideLetter ?? h}7002`,
      // Katalógus: belső fiók – „Előlap nút nélkül” ZV7.1043C01 (LW − 126) + előlaptartó készlet (M, K, C).
      ...(h === 'N' || h === 'F'
        ? {}
        : { innerMetal: { code: 'ZV7.1043C01', stock: 1043, deduct: 126, holder: opt.innerHolder ?? (h === 'K' ? 'ZI7.0KS0' : h === 'C' ? 'ZI7.2CS0' : 'ZI7.0MS0'), holderByGallery: opt.innerHolderByGallery, py: [-8.9, 89.6], depth: 19.6, ahead: 1.6 } }),
      sideHeight,
      sideThickness: 12.8,
      gallery: opt.gallery,
      galleryOptions: opt.galleryOptions,
      system: 'legrabox',
    },
    `Fenéklap LW − 35 × NL − 10, fahátfal LW − 38 × ${backHeight} mm, 16 mm forgácslap. Hátfal- és előlaprögzítő külön.`,
  );

// MERIVOBOX: korpuszsín 450.xxx1B (40 kg); fenéklap LW−51 × NL−26, hátfal LW−51.
const merivobox = (h: 'M' | 'K', nls: number[], sideHeight: number, backHeight: number) =>
  drawerSystem(
    `merivobox-${h}`,
    `MERIVOBOX ${h} (káva ${sideHeight} mm)`,
    'garnitúra',
    {
      kind: 'box',
      lengths: lengths(nls, (nl) => `450.${nl4(nl, '1')}B`, (nl) => `470${h}${nl4(nl, '2')}S`),
      widthDeduct: 51,
      lengthDeduct: 26,
      backWidthDeduct: 51,
      backHeight,
      backFixing: `ZB4${h}000S`,
      frontFixing: 'ZF4.1002',
      // Katalógus: belső fiók – „Előlap nút nélkül” ZV4.1042M (LW − 126) + előlaptartó készlet.
      innerMetal: { code: 'ZV4.1042M', stock: 1042, deduct: 126, holder: h === 'K' ? 'ZI4.1KS1' : 'ZI4.0MS1', py: [-8.7, 90.3], depth: 23.8, ahead: 1.4 },
      sideHeight,
      sideThickness: 14,
      system: 'merivobox',
    },
    `Fenéklap LW − 51 × NL − 26, fahátfal LW − 51 × ${backHeight} mm, 16 mm forgácslap. Hátfal- és előlaprögzítő külön.`,
  );

// Vezetősínek fa fiókhoz: belső fiókszélesség SKW = LW − 42, fiókhossz SKL = NL − 10.
const runner = (id: string, name: string, nls: number[], rail: (nl: number) => string, note: string) =>
  drawerSystem(id, name, 'pár', { kind: 'runner', lengths: lengths(nls, rail), widthDeduct: 42, lengthDeduct: 10, system: id.startsWith('movento') ? 'movento' : 'tandem' }, `Belső fiókszélesség LW − 42, fiókhossz NL − 10. ${note}`);


function accessory(code: string, name: string, model: AccessoryModel, note: string, unit = 'db'): Hardware {
  return { id: `blum:${code}`, name: `Blum ${name} (${code})`, category: 'other', code, manufacturer: 'Blum', unit, model, note: `${KAT}. ${note}` };
}

function pocket(id: string, name: string, code: string, spec: PocketSystem, note: string): Hardware {
  return { id: `blum:${id}`, name: `Blum ${name}`, category: 'pocket', code, manufacturer: 'Blum', unit: 'garnitúra', pocket: spec, note: `${KAT}. ${note}` };
}

// METABOX: acélkávás fiók, a sín a kávába integrált (katalógus: fenéklap LW − 31 × NL − 2, fahátfal LW − 31 × káva − 15 mm).
const metabox = (h: 'N' | 'M' | 'K' | 'H', nls: number[], sideHeight: number) =>
  drawerSystem(
    `metabox-${h}`,
    `METABOX ${h} (káva ${sideHeight} mm)`,
    'garnitúra',
    {
      kind: 'box',
      lengths: lengths(nls, (nl) => `320${h}${nl4(nl, '0')}C`),
      widthDeduct: 31,
      lengthDeduct: 2,
      backWidthDeduct: 31,
      backHeight: sideHeight - 15,
      // Katalógus: „Előlaprögzítő belső fiókhoz” káva-magasság szerint (bal/jobb oldalt kell rendelni).
      innerFrontFixing: { N: 'ZIF.3010', M: 'ZIF.3000', K: 'ZIF.3030', H: 'ZIF.3050' }[h],
      sideHeight,
      sideThickness: 13,
      system: 'metabox',
    },
    `Fenéklap LW − 31 × NL − 2, fahátfal LW − 31 × ${sideHeight - 15} mm (a fenéklapon áll). A cikkszám a konfigurátorban ellenőrizendő (a katalógus csak áttekintést ad).`,
  );

const BLUM_HARDWARE_RAW: Hardware[] = [
  // Kivetőpántok – CLIP top BLUMOTION 110° (integrált csillapítás)
  hinge('71B3550', 'CLIP top BLUMOTION 110° ráütődő', 'screw'),
  hinge('71B3590', 'CLIP top BLUMOTION 110° ráütődő', 'inserta'),
  hinge('71B3580', 'CLIP top BLUMOTION 110° ráütődő', 'press'),
  hinge('71B3650', 'CLIP top BLUMOTION 110° félráütődő (ikerráütődő)', 'screw'),
  hinge('71B3690', 'CLIP top BLUMOTION 110° félráütődő (ikerráütődő)', 'inserta'),
  hinge('71B3680', 'CLIP top BLUMOTION 110° félráütődő (ikerráütődő)', 'press'),
  hinge('71B3750', 'CLIP top BLUMOTION 110° közézáródó', 'screw'),
  hinge('71B3790', 'CLIP top BLUMOTION 110° közézáródó', 'inserta'),
  hinge('71B3780', 'CLIP top BLUMOTION 110° közézáródó', 'press'),
  hinge('73B3550', 'CLIP top BLUMOTION 110° ráütődő, nagy ráütődés (vastag oldalhoz)', 'screw'),
  // CLIP top rugós (csillapítás nélkül) és rugó nélkül (TIP-ON ajtóhoz)
  hinge('71T3550', 'CLIP top 110° ráütődő, rugós', 'screw'),
  hinge('71T3650', 'CLIP top 110° félráütődő, rugós', 'screw'),
  hinge('71T3750', 'CLIP top 110° közézáródó, rugós', 'screw'),
  hinge('70T3550.TL', 'CLIP top 110° ráütődő, rugó nélkül (TIP-ON ajtóhoz)', 'screw', `${KAT}. TIP-ON 956 egységgel együtt használandó.`),
  // Nagy nyitásszög
  hinge('71B7550', 'CLIP top BLUMOTION 155° ráütődő, beugrás nélkül', 'screw'),
  hinge('71B7590', 'CLIP top BLUMOTION 155° ráütődő, beugrás nélkül', 'inserta'),
  hinge('71B7580', 'CLIP top BLUMOTION 155° ráütődő, beugrás nélkül', 'press'),
  hinge('71B7650', 'CLIP top BLUMOTION 155° félráütődő', 'screw'),
  hinge('71T6550', 'CLIP top 170° ráütődő, rugós', 'screw', `${KAT}. Csillapításhoz BLUMOTION 973A6000 külön.`),
  hinge('71T6650', 'CLIP top 170° félráütődő, rugós', 'screw', `${KAT}. Csillapításhoz BLUMOTION 973A6000 külön.`),
  hinge('71T6540B', 'CLIP top 170° ráütődő, rugós', 'inserta', `${KAT}. Csillapításhoz BLUMOTION 973A6000 külön.`),
  // MODUL 100°
  hinge('91M2550', 'MODUL 100° ráütődő', 'screw', `${KAT}. Szerelőtalp: pántonként 1 db 193L6100.`, 'blum:193L6100'),
  hinge('91M2650', 'MODUL 100° félráütődő', 'screw', `${KAT}. Szerelőtalp: pántonként 1 db 193L6100.`, 'blum:193L6100'),
  hinge('91M2750', 'MODUL 100° közézáródó', 'screw', `${KAT}. Szerelőtalp: pántonként 1 db 193L6100.`, 'blum:193L6100'),
  hinge('91M2580', 'MODUL 100° ráütődő', 'press', `${KAT}. Szerelőtalp: pántonként 1 db 193L6100.`, 'blum:193L6100'),

  // Különleges pántok (katalógus 3. fejezet)
  hinge('71B9550', 'CLIP top BLUMOTION 95° vastag ajtóhoz / profilajtóhoz, ráütődő', 'screw'),
  hinge('71B9650', 'CLIP top BLUMOTION 95° vastag ajtóhoz / profilajtóhoz, félráütődő', 'screw'),
  hinge('71B9750', 'CLIP top BLUMOTION 95° vastag ajtóhoz / profilajtóhoz, közézáródó', 'screw'),
  hinge('79B9550', 'CLIP top BLUMOTION 95° oszlopos pánt, közézáródó', 'screw'),
  hinge('79B9950', 'CLIP top BLUMOTION 95° oszlopos pánt, ráütődő', 'screw'),
  hinge('79B9596', 'CLIP top BLUMOTION szögpánt +30°, ráütődő', 'screw', `${KAT}. Ferde (30°-os) korpuszoldalhoz.`),
  hinge('79B9456', 'CLIP top BLUMOTION szögpánt +30°, közézáródó', 'screw', `${KAT}. Ferde (30°-os) korpuszoldalhoz.`),
  hinge('79B9494', 'CLIP top BLUMOTION szögpánt +15°, közézáródó', 'screw', `${KAT}. Ferde (15°-os) korpuszoldalhoz.`),
  hinge('79B9658', 'CLIP top BLUMOTION szögpánt +45°, ráütődő', 'screw', `${KAT}. Ferde (45°-os) korpuszoldalhoz.`),
  hinge('79B3453', 'CLIP top BLUMOTION szögpánt −15°, közézáródó', 'screw', `${KAT}. Befelé dőlő (−15°) korpuszoldalhoz.`),
  hinge('79B3450', 'CLIP top BLUMOTION szögpánt −45°, közézáródó', 'screw', `${KAT}. Befelé dőlő (−45°) korpuszoldalhoz.`),
  hinge('79T8500', 'CLIP top sarokpánt harmonikaajtóhoz (ajtó-ajtó kapcsolat)', 'screw', `${KAT}. Sarok-harmonikaajtó két szárnyának összekötésére.`),
  hinge('71B4500C', 'CLIP top BLUMOTION 94° üveg- / tükörajtó pánt', 'press', `${KAT}. Üvegajtóhoz: ragasztott edénytartó, a furatkép az üvegen nem fúrható.`),
  hinge('75T4100', 'CLIP üvegajtó pánt 94°, ráütődő', 'press', `${KAT}. Üvegajtóhoz, fúrás nélkül szorítva.`),
  hinge('75T4200', 'CLIP üvegajtó pánt 94°, félráütődő', 'press', `${KAT}. Üvegajtóhoz, fúrás nélkül szorítva.`),
  hinge('75T4300', 'CLIP üvegajtó pánt 94°, közézáródó', 'press', `${KAT}. Üvegajtóhoz, fúrás nélkül szorítva.`),
  // EXPANDO T: vékony (8–14 mm) frontokhoz
  hinge('71B453T', 'CLIP top BLUMOTION 110° EXPANDO T, vékony ajtóhoz, ráütődő', 'press', `${KAT}. 8–14 mm vastag frontokhoz, EXPANDO T rögzítéssel.`),
  hinge('71T453T', 'CLIP top 110° EXPANDO T, vékony ajtóhoz, rugós', 'press', `${KAT}. 8–14 mm vastag frontokhoz, EXPANDO T rögzítéssel.`),
  hinge('70T453T.TL', 'CLIP top 110° EXPANDO T, rugó nélkül (TIP-ON)', 'press', `${KAT}. 8–14 mm vastag front, TIP-ON-nal.`),

  // CLIP szerelőtalpak (a pántokhoz egyedi tételként vehetők fel, pántonként 1 db)
  other('173L6100', 'CLIP keresztalakú szerelőtalp 37/32, 0 mm, facsavaros'),
  other('173L6130', 'CLIP keresztalakú szerelőtalp 37/32, 3 mm, facsavaros'),
  other('175H9160', 'CLIP keresztalakú szerelőtalp 37/32, 6 mm'),
  other('174H7100E', 'CLIP excenteres keresztalakú szerelőtalp 37/32, 0 mm, EXPANDO'),
  other('174H7130E', 'CLIP excenteres keresztalakú szerelőtalp 37/32, 3 mm, EXPANDO'),
  other('174H7100I', 'CLIP keresztalakú szerelőtalp INSERTA 37/32, 0 mm'),
  other('173L8100', 'CLIP keresztalakú szerelőtalp 37/32, 0 mm, eurocsavaros'),
  other('177H3100', 'CLIP egyenes excenteres szerelőtalp 20/32, 0 mm, EXPANDO'),
  other('193L6100', 'MODUL keresztalakú szerelőtalp 37/32, 0 mm'),
  // Ajtó-kiegészítők
  other('973A6000', 'BLUMOTION 973A felpattintható csillapító (170°-os pánthoz)'),
  other('70T3553', 'CLIP top nyitásszög-határoló 86°'),

  // Fiókrendszerek – TANDEMBOX antaro
  antaro('N', [400, 450, 500, 550], 68.5, 69),
  antaro('M', [270, 300, 350, 400, 450, 500, 550, 600, 650], 83.6, 84),
  antaro('K', [270, 300, 350, 400, 450, 500, 550, 600, 650], 115.6, 116),
  // Antaro korlátos (railing) változatok: C (167 mm hátfal), D (199 mm hátfal), D K-kávával.
  antaroRailing('C', 'C', 'M', [270, 300, 350, 400, 450, 500, 550, 600, 650], 83.6, 167),
  antaroRailing('D', 'D', 'M', [270, 300, 350, 400, 450, 500, 550, 600, 650], 83.6, 199),
  antaroRailing('D-K', 'D (K kávával)', 'K', [270, 300, 350, 400, 450, 500, 550, 600, 650], 115.6, 199),
  // LEGRABOX
  legrabox('N', [400, 450, 500, 550], 66.5, 39),
  legrabox('M', [270, 300, 350, 400, 450, 500, 550, 600, 650], 90.5, 63),
  legrabox('K', [300, 350, 400, 450, 500, 550, 600], 128.5, 101),
  // LEGRABOX free C: M-es káva + nagyfelületű magasító elem (üveg / fa / kő betét) 177 mm-ig.
  legrabox('C', [350, 400, 450, 500, 550, 600, 650], 90.5, 148, true, { title: 'LEGRABOX free C (káva 90,5 mm + magasító elem, 177 mm)', gallery: { kind: 'panel', height: 177 } }),
  // LEGRABOX pure C: magas, egyenes káva.
  legrabox('C', [350, 400, 450, 500, 550, 600, 650], 177, 148, false, { id: 'legrabox-pure-C' }),
  // Belső, magasított fiók magasító korláttal (C): M-es káva + ZR7 korlát.
  legrabox('M', [350, 400, 450, 500, 550, 600, 650], 90.5, 148, false, {
    id: 'legrabox-M-korlat',
    title: 'LEGRABOX pure M + magasító korlát, C (káva 90,5 mm, 177 mm)',
    gallery: { kind: 'rail', height: 177, rails: 1 },
    innerHolder: 'ZI7.3CS0',
    innerHolderByGallery: { rail1: 'ZI7.3CS0', panel: 'ZI7.2CS0' },
    // Katalógus: belső magasított fiók magasító korláttal vagy nagyfelületű fiókmagasító elemmel (üveg).
    galleryOptions: [
      { id: 'rail1', label: 'Magasító korlát', gallery: { kind: 'rail', height: 177, rails: 1 } },
      { id: 'panel', label: 'Nagyfelületű magasító elem (üveg)', gallery: { kind: 'panel', height: 177 } },
    ],
  }),
  legrabox('F', [400, 450, 500, 550, 600, 650], 241, 213),
  // MERIVOBOX
  merivobox('M', [270, 300, 350, 400, 450, 500, 550, 600], 91, 83),
  merivobox('K', [300, 350, 400, 450, 500, 550, 600], 129, 121),
  // METABOX (acélkávás, egyszerű fiók)
  metabox('N', [270, 300, 350, 400, 450, 500, 550], 54),
  metabox('M', [270, 300, 350, 400, 450, 500, 550], 86),
  metabox('K', [300, 350, 400, 450, 500, 550], 118),
  metabox('H', [350, 400, 450, 500, 550], 150),
  // Vezetősínek fa fiókhoz
  runner('movento-760h', 'MOVENTO BLUMOTION S 760H, 40 kg (fa fiókhoz)', [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600], (nl) => `760H${nl4(nl, '0')}S`, 'Kuplung T51.7601 bal/jobb külön.'),
  runner('movento-766h', 'MOVENTO BLUMOTION S 766H, 60 kg (fa fiókhoz)', [450, 500, 520, 550, 580, 600, 650, 700, 750], (nl) => `766H${nl4(nl, '0')}S`, 'Kuplung T51.7601 bal/jobb külön.'),
  runner('tandem-560h', 'TANDEM teljes kihúzás BLUMOTION 560H, 30 kg (fa fiókhoz)', [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600], (nl) => `560H${nl4(nl, '0')}B`, 'Kuplung T51.1700.04 bal/jobb külön.'),


  // AVENTOS felnyílók: az erőhordozót a tervező választja (LF = KH × frontsúly), lásd blumLift.ts
  ...BLUM_LIFTS,
  // Nyitástámogatás: TIP-ON, TIP-ON BLUMOTION, SERVO-DRIVE, BLUMOTION ajtóhoz
  ...BLUM_MOTION,
  // Belső osztók a fiókba: AMBIA-LINE, ORGA-LINE (lásd blumInsert.ts)
  ...BLUM_INSERTS,

  // REVEGO pocketrendszer: az ajtó kinyitás után a korpusz oldala mellé tolható
  pocket('revego-uno', 'REVEGO uno (1 ajtó, oldalra betolható)', '550A…', { system: 'uno', pocketWidth: 100, frontHeightMin: 1130, frontHeightMax: 2980, frontWidthMin: 442, frontWidthMax: 898, maxWeight: 35 }, 'Belső szélesség EB 450–900, frontmagasság 1130–2980, vastagság 18–26 mm, max. 35 kg/front. Pocketfal és saját pántok a garnitúrában; TIP-ON-nal fogantyú nélküli. A cikkszám a magasság szerint (konfigurátor).'),
  pocket('revego-duo', 'REVEGO duo (2 ajtó, két oldalra betolható)', '551A…', { system: 'duo', pocketWidth: 100, frontHeightMin: 1130, frontHeightMax: 2980, frontWidthMin: 442, frontWidthMax: 748, maxWeight: 35 }, 'Belső szélesség EB 900–1500, frontszélesség 442–748, frontmagasság 1130–2980 mm. Két pocket, két ajtó. A cikkszám a magasság szerint (konfigurátor).'),

  // Egyéb tartozékok 3D-modellel (egyedi tételként vehetők fel a szekrényhez)
  accessory('48N0510.02', 'szekrényfelfüggesztő, csavaros, jobb', 'hanger', 'Felső szekrényhez, párban 130 kg. A falsín külön.'),
  accessory('48N0510.03', 'szekrényfelfüggesztő, csavaros, bal', 'hanger', 'Felső szekrényhez, párban 130 kg. A falsín külön.'),
  accessory('48N0610.02', 'szekrényfelfüggesztő, bepréselős, jobb', 'hanger', 'Felső szekrényhez, párban 130 kg.'),
  accessory('48N0610.03', 'szekrényfelfüggesztő, bepréselős, bal', 'hanger', 'Felső szekrényhez, párban 130 kg.'),
  accessory('40.2000', 'korpuszösszekötő', 'connector', 'Két szomszédos korpusz összecsavarozásához (Ø5 mm furat).'),
  accessory('Z80S0760', 'CABLOXX központi zár (rúdkészlet KH ≤ 800)', 'cabloxx', 'Egy kulccsal zárja az összes fiókot. Retesz fiókonként: Z80S0542CA (LEGRABOX) / Z80S0542BA. Tengely Z80V1163W (LW − 7).', 'garnitúra'),
  accessory('Z80S1260', 'CABLOXX központi zár (rúdkészlet KH ≤ 1300)', 'cabloxx', 'Magas szekrényhez. Retesz fiókonként külön.', 'garnitúra'),
  accessory('Z95.4600', 'SPACE STEP lábazati fellépő (NL 460)', 'space-step', 'A lábazatba épített, kihúzható fellépő. Lábazatmagasság 150–250 mm, keresztprofil Z95Q1040A (LW − 130).', 'garnitúra'),
  accessory('Z95.4100', 'SPACE STEP lábazati fellépő (NL 410)', 'space-step', 'A lábazatba épített, kihúzható fellépő. Lábazatmagasság 150–250 mm.', 'garnitúra'),
];

/**
 * Oldalmagasítás korlátos fióknál (katalógus: „magasító korláttal – D” ill. „– D – kávák K”).
 * Alapból nincs magasítás; a választóval a rokon, magasabb kávás tételre vált.
 */
const RAISE_GROUPS: { id: string; label: string; hw: string; raised?: boolean }[][] = [
  [
    { id: 'none', label: 'Nincs (M káva + korlát)', hw: 'blum:tandembox-antaro-D' },
    { id: 'K', label: 'Magasított oldal (K káva + korlát)', hw: 'blum:tandembox-antaro-D-K', raised: true },
  ],
];

export const BLUM_HARDWARE: Hardware[] = BLUM_HARDWARE_RAW.map((h) => {
  const g = h.drawer && RAISE_GROUPS.find((grp) => grp.some((v) => v.hw === h.id));
  return g ? { ...h, drawer: { ...h.drawer!, raiseVariants: g } } : h;
});

/** A tervezőben korábban szereplő, nem katalógusból származó „Blum” tételek azonosítói (ezeket kiszűrjük). */
export function isRetiredBlumId(id: string): boolean {
  return id.startsWith('blum-') || RETIRED_CODES.has(id);
}

/** Korábbi egyedi AVENTOS / TIP-ON tételek: ezeket most a felnyíló- és nyitástámogatás-tételek tartalmazzák. */
const RETIRED_CODES = new Set(['956.1004', '956A1004', '22K2300', '22K2500', '22K2700', '22K2900', '22K8000', '20S4200', '20K2B00.06', '20K2C00.06', '20K2E00.06', '20K1101', '20K1301', '20K1501', '20K5101', '20K4101', '24K2300', '24K2500', '24K2700', '24K2800', '22L2200', '22L2500', '22L3200', '22L3500', '22L3800', '22L3900', '22.8000', '22S2200', '22S2500', '22S2800', '22F2500', '22F2800'].map((c) => `blum:${c}`));
