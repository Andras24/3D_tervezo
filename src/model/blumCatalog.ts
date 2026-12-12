import type { DrawerSystem, Hardware, Hole } from './types';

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

/**
 * AVENTOS HK top erőhordozó készlet (2 erőhordozó). Bukóajtónál a vasalatlista a teljesítményfaktor
 * szerint választja ki; készletenként takarósapka (22K8000) és előlaprögzítő (20S4200) is kell.
 */
function hkTop(code: string, lfMin: number, lfMax: number): Hardware {
  return {
    ...other(code, `AVENTOS HK top erőhordozó készlet, LF ${lfMin}–${lfMax}`, `${KAT}. KH 205–600 mm; max. 18 kg előlapsúly két erőhordozóval.`, 'készlet'),
    lift: { system: 'AVENTOS HK top', rank: 1, lfMin, lfMax, khMin: 205, khMax: 600, extras: ['blum:22K8000', 'blum:20S4200'] },
  };
}

/** AVENTOS HL top (felnyíló lift, KH 300–580 mm): erőhordozó a korpuszmagasság szerint; emelőkar, takarósapka, előlaprögzítő és keresztstabilizátor kell hozzá. */
function hlTop(code: string, khMin: number, khMax: number): Hardware {
  return {
    ...other(code, `AVENTOS HL top erőhordozó készlet, KH ${khMin}–${khMax} mm`, undefined, 'készlet'),
    lift: { system: 'AVENTOS HL top', rank: 2, khMin, khMax, extras: ['blum:22.8000', 'blum:20S4200', 'blum:22Q1076U'] },
  };
}

/** AVENTOS HL top emelőkar készlet: korpuszmagasság és előlapsúly szerint. */
function hlArm(code: string, khMin: number, khMax: number, fgMin: number, fgMax: number): Hardware {
  return {
    ...other(code, `AVENTOS HL top emelőkar készlet, KH ${khMin}–${khMax} mm, FG ${fgMin}–${fgMax} kg`, undefined, 'készlet'),
    lift: { system: 'AVENTOS HL top', rank: 2, part: 'arm', khMin, khMax, fgMin, fgMax },
  };
}

/** AVENTOS HS top (felbillenő, KH 350–800 mm): erőhordozó a korpuszmagasság és az előlapsúly szerint. */
function hsTop(code: string, khMin: number, khMax: number, fgMin: number, fgMax: number): Hardware {
  return {
    ...other(code, `AVENTOS HS top erőhordozó készlet, KH ${khMin}–${khMax} mm, FG ${fgMin}–${fgMax} kg`, undefined, 'készlet'),
    lift: { system: 'AVENTOS HS top', rank: 3, khMin, khMax, fgMin, fgMax, extras: ['blum:22S3500', 'blum:22.8000', 'blum:20S4200'] },
  };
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
      sideHeight,
      sideThickness: 16,
    },
    `Fenéklap LW − 75 × NL − 24, fahátfal LW − 87 × ${backHeight} mm, 16 mm forgácslap. Hátfal- és előlaprögzítő külön.`,
  );

// LEGRABOX: korpuszsín 750.xxx1S (40 kg), 650 mm-nél 753.6501S (70 kg); fenéklap LW−35 × NL−10, hátfal LW−38.
const legraRail = (nl: number) => (nl === 650 ? '753.6501S' : `750.${nl4(nl, '1')}S`);
const legrabox = (h: 'N' | 'M' | 'K' | 'C', nls: number[], sideHeight: number, backHeight: number, free = false) =>
  drawerSystem(
    `legrabox-${h}`,
    `LEGRABOX ${free ? 'free' : 'pure'} ${h} (káva ${sideHeight} mm)`,
    'garnitúra',
    {
      kind: 'box',
      lengths: lengths(nls, legraRail, (nl) => `${free ? '780' : '770'}${h}${nl4(nl, '2')}S`),
      widthDeduct: 35,
      lengthDeduct: 10,
      backWidthDeduct: 38,
      backHeight,
      sideHeight,
      sideThickness: 12.8,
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
      sideHeight,
      sideThickness: 14,
    },
    `Fenéklap LW − 51 × NL − 26, fahátfal LW − 51 × ${backHeight} mm, 16 mm forgácslap. Hátfal- és előlaprögzítő külön.`,
  );

// Vezetősínek fa fiókhoz: belső fiókszélesség SKW = LW − 42, fiókhossz SKL = NL − 10.
const runner = (id: string, name: string, nls: number[], rail: (nl: number) => string, note: string) =>
  drawerSystem(id, name, 'pár', { kind: 'runner', lengths: lengths(nls, rail), widthDeduct: 42, lengthDeduct: 10 }, `Belső fiókszélesség LW − 42, fiókhossz NL − 10. ${note}`);

export const BLUM_HARDWARE: Hardware[] = [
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
  other('956.1004', 'TIP-ON 956 rövid változat mágnessel, ajtóhoz'),
  other('956A1004', 'TIP-ON 956A hosszított változat mágnessel, ajtóhoz'),
  other('70T3553', 'CLIP top nyitásszög-határoló 86°'),

  // Fiókrendszerek – TANDEMBOX antaro
  antaro('N', [400, 450, 500, 550], 68.5, 69),
  antaro('M', [270, 300, 350, 400, 450, 500, 550, 600, 650], 83.6, 84),
  antaro('K', [270, 300, 350, 400, 450, 500, 550, 600, 650], 115.6, 116),
  // LEGRABOX
  legrabox('N', [400, 450, 500, 550], 66.5, 39),
  legrabox('M', [270, 300, 350, 400, 450, 500, 550, 600, 650], 90.5, 63),
  legrabox('K', [300, 350, 400, 450, 500, 550, 600], 128.5, 101),
  legrabox('C', [350, 400, 450, 500, 550, 600, 650], 177, 148, true),
  // MERIVOBOX
  merivobox('M', [270, 300, 350, 400, 450, 500, 550, 600], 91, 83),
  merivobox('K', [300, 350, 400, 450, 500, 550, 600], 129, 121),
  // Vezetősínek fa fiókhoz
  runner('movento-760h', 'MOVENTO BLUMOTION S 760H, 40 kg (fa fiókhoz)', [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600], (nl) => `760H${nl4(nl, '0')}S`, 'Kuplung T51.7601 bal/jobb külön.'),
  runner('movento-766h', 'MOVENTO BLUMOTION S 766H, 60 kg (fa fiókhoz)', [450, 500, 520, 550, 580, 600, 650, 700, 750], (nl) => `766H${nl4(nl, '0')}S`, 'Kuplung T51.7601 bal/jobb külön.'),
  runner('tandem-560h', 'TANDEM teljes kihúzás BLUMOTION 560H, 30 kg (fa fiókhoz)', [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600], (nl) => `560H${nl4(nl, '0')}B`, 'Kuplung T51.1700.04 bal/jobb külön.'),

  // AVENTOS felnyílók – erőhordozó készletek (a teljesítményfaktor LF = korpuszmagasság × előlapsúly szerint)
  hkTop('22K2300', 420, 1610),
  hkTop('22K2500', 930, 2800),
  hkTop('22K2700', 1730, 5200),
  hkTop('22K2900', 3200, 9000),
  other('22K8000', 'AVENTOS HK top takarósapka-készlet', undefined, 'készlet'),
  other('20S4200', 'AVENTOS előlaprögzítő készlet (fa előlaphoz)', undefined, 'készlet'),
  other('20K2B00.06', 'AVENTOS HK-S erőhordozó készlet, LF 220–500', undefined, 'készlet'),
  other('20K2C00.06', 'AVENTOS HK-S erőhordozó készlet, LF 400–1000', undefined, 'készlet'),
  other('20K2E00.06', 'AVENTOS HK-S erőhordozó készlet, LF 960–2215', undefined, 'készlet'),
  other('20K1101', 'AVENTOS HK-XS erőhordozó, LF 200–1000'),
  other('20K1301', 'AVENTOS HK-XS erőhordozó, LF 500–1500'),
  other('20K1501', 'AVENTOS HK-XS erőhordozó, LF 800–1800'),
  other('20K5101', 'AVENTOS HK-XS korpuszrögzítés, csavaros'),
  other('20K4101', 'AVENTOS HK-XS előlaprögzítő, csavaros'),
  other('24K2300', 'AVENTOS HKi erőhordozó készlet, LF 420–1610', undefined, 'készlet'),
  other('24K2500', 'AVENTOS HKi erőhordozó készlet, LF 930–2800', undefined, 'készlet'),
  other('24K2700', 'AVENTOS HKi erőhordozó készlet, LF 1730–5200', undefined, 'készlet'),
  other('24K2800', 'AVENTOS HKi erőhordozó készlet, LF 2600–7800', undefined, 'készlet'),
  hlTop('22L2200', 300, 389),
  hlTop('22L2500', 390, 580),
  hlArm('22L3200', 300, 339, 1.5, 9),
  hlArm('22L3500', 340, 389, 1.75, 10),
  hlArm('22L3800', 390, 540, 2, 12.25),
  hlArm('22L3900', 480, 580, 2.5, 14),
  other('22Q1076U', 'AVENTOS HL top keresztstabilizátor 1076 mm (szabás: LW − 113 mm)'),
  other('22.8000', 'AVENTOS HL top / HS top takarósapka-készlet', undefined, 'készlet'),
  // HS top: a 350–540 mm-es készlet előlapsúly-tartománya KH 450 mm-ig 2,00–11,50 kg, fölötte 2,50–12,50 kg.
  hsTop('22S2200', 350, 540, 2, 12.5),
  hsTop('22S2500', 480, 660, 2.75, 15.25),
  hsTop('22S2800', 650, 800, 3.5, 18.5),
  other('22S3500', 'AVENTOS HS top emelőkar készlet', undefined, 'készlet'),
  other('22F2500', 'AVENTOS HF top erőhordozó készlet, LF 2700–13500', undefined, 'készlet'),
  other('22F2800', 'AVENTOS HF top erőhordozó készlet, LF 10000–19300', undefined, 'készlet'),
];

/** A tervezőben korábban szereplő, nem katalógusból származó „Blum” tételek azonosítói (ezeket kiszűrjük). */
export function isRetiredBlumId(id: string): boolean {
  return id.startsWith('blum-');
}
