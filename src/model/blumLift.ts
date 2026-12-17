import type { Hardware, LiftSystem, MotionSystem } from './types';

/**
 * Blum AVENTOS felnyílók és nyitástámogatás (TIP-ON, SERVO-DRIVE) a „Katalógus és Kézikönyv 2024/2025”
 * alapján. Az erőhordozó cikkszámát a tervező a korpusz magasságából és a front súlyából választja
 * (LF = KH × frontsúly kg). Ár nincs: a könyvtárban kell megadni. A beállítást érdemes a Blum
 * konfigurátorban is ellenőrizni.
 */

const KAT = 'Blum katalógus 2024/2025';

function lift(id: string, _family: string, name: string, spec: LiftSystem, note?: string): Hardware {
  return {
    id: `blum:${id}`,
    name: `Blum ${name}`,
    category: 'lift',
    manufacturer: 'Blum',
    unit: 'garnitúra',
    code: spec.variants[0].code,
    lift: spec,
    note: note ? `${KAT}. ${note}` : KAT,
  };
}

function motion(id: string, name: string, code: string, spec: MotionSystem, note?: string): Hardware {
  return { id: `blum:${id}`, name: `Blum ${name}`, category: 'motion', manufacturer: 'Blum', unit: 'db', code, motion: spec, note: note ? `${KAT}. ${note}` : KAT };
}

export const BLUM_LIFTS: Hardware[] = [
  lift(
    'aventos-hf',
    'AVENTOS HF top',
    'AVENTOS HF top – összecsukódó kétrészes felnyíló',
    {
      system: 'hf',
      needsHinges: false,
      khMin: 480,
      khMax: 1200,
      maxWidth: 1800,
      angle: 104,
      variants: [
        { code: '22F2500', lfMin: 2700, lfMax: 13500 },
        { code: '22F2800', lfMin: 10000, lfMax: 19300 },
      ],
      extras: [
        { code: '22F3200 / 22F3500 / 22F3900', name: 'Karszett (KH 480–610 / 600–910 / 840–1200)', qty: 1 },
        { code: '22.8000', name: 'Takarósapka-készlet', qty: 1 },
        { code: '20S4200', name: 'Előlaprögzítő készlet', qty: 1 },
        { code: '71B3590 + 175H5B00', name: 'Középső pánt (CLIP top) – 2-3 db a két front között', qty: 2 },
      ],
    },
    'A front két részből áll (felső + alsó, egyforma magas). LF = KH (mm) × frontsúly (kg).',
  ),
  lift(
    'aventos-hs',
    'AVENTOS HS top',
    'AVENTOS HS top – a korpusz fölé nyíló (up and over)',
    {
      system: 'hs',
      needsHinges: false,
      khMin: 350,
      khMax: 800,
      maxWidth: 1800,
      angle: 0,
      variants: [
        { code: '22S2200', khMin: 350, khMax: 540, fgMin: 2, fgMax: 12.5 },
        { code: '22S2500', khMin: 480, khMax: 660, fgMin: 2.75, fgMax: 15.25 },
        { code: '22S2800', khMin: 650, khMax: 800, fgMin: 3.5, fgMax: 18.5 },
      ],
      extras: [
        { code: '22S3500', name: 'Karszett', qty: 1 },
        { code: '22.8000', name: 'Takarósapka-készlet', qty: 1 },
        { code: '20S4200', name: 'Előlaprögzítő készlet', qty: 1 },
      ],
    },
  ),
  lift(
    'aventos-hl',
    'AVENTOS HL top',
    'AVENTOS HL top – párhuzamosan felfelé nyíló (lift up)',
    {
      system: 'hl',
      needsHinges: false,
      khMin: 300,
      khMax: 580,
      maxWidth: 1800,
      angle: 0,
      variants: [
        { code: '22L2200 + 22L3200', khMin: 300, khMax: 339, fgMin: 1.5, fgMax: 9 },
        { code: '22L2200 + 22L3500', khMin: 340, khMax: 389, fgMin: 1.75, fgMax: 10 },
        { code: '22L2500 + 22L3800', khMin: 390, khMax: 540, fgMin: 2, fgMax: 12.25 },
        { code: '22L2500 + 22L3900', khMin: 480, khMax: 580, fgMin: 2.5, fgMax: 14 },
      ],
      extras: [
        { code: '22.8000', name: 'Takarósapka-készlet', qty: 1 },
        { code: '20S4200', name: 'Előlaprögzítő készlet', qty: 1 },
        { code: '22Q1076U', name: 'Keresztstabilizátor rúd (LW − 113 mm-re vágva)', qty: 1 },
      ],
    },
    'Szerkezet + karszett együtt (a KH határozza meg a karszettet).',
  ),
  lift(
    'aventos-hk',
    'AVENTOS HK top',
    'AVENTOS HK top – felfelé billenő (stay lift)',
    {
      system: 'hk',
      needsHinges: true,
      khMin: 205,
      khMax: 600,
      maxWidth: 1800,
      angle: 107,
      variants: [
        { code: '22K2300', lfMin: 420, lfMax: 1610 },
        { code: '22K2500', lfMin: 930, lfMax: 2800 },
        { code: '22K2700', lfMin: 1730, lfMax: 5200 },
        { code: '22K2900', lfMin: 3200, lfMax: 9000 },
      ],
      extras: [
        { code: '22K8000', name: 'Takarósapka-készlet', qty: 1 },
        { code: '20S4200', name: 'Előlaprögzítő készlet', qty: 1 },
      ],
    },
    'Max. frontsúly 18 kg (két szerkezettel). A felső élen CLIP top pántok kellenek.',
  ),
  lift(
    'aventos-hks',
    'AVENTOS HK-S',
    'AVENTOS HK-S – kis felnyíló (stay lift)',
    {
      system: 'hk-s',
      needsHinges: true,
      khMin: 180,
      khMax: 600,
      maxWidth: 1800,
      angle: 107,
      variants: [
        { code: '20K2B00.06', lfMin: 220, lfMax: 500 },
        { code: '20K2C00.06', lfMin: 400, lfMax: 1000 },
        { code: '20K2E00.06', lfMin: 960, lfMax: 2215 },
      ],
      extras: [{ code: '175H3100', name: 'Előlaprögzítő (pár)', qty: 1 }],
    },
  ),
  lift(
    'aventos-hkxs',
    'AVENTOS HK-XS',
    'AVENTOS HK-XS – mini felnyíló (felső szekrényhez)',
    {
      system: 'hk-xs',
      needsHinges: true,
      khMin: 120,
      khMax: 600,
      maxWidth: 1800,
      angle: 105,
      variants: [
        { code: '20K1101', lfMin: 200, lfMax: 1000 },
        { code: '20K1301', lfMin: 500, lfMax: 1500 },
        { code: '20K1501', lfMin: 800, lfMax: 1800 },
      ],
      extras: [
        { code: '20K5101', name: 'Korpuszrögzítő', qty: 1 },
        { code: '20K4101', name: 'Előlaprögzítő', qty: 1 },
      ],
    },
    'LF két oldali szerkezettel duplázódik. KB ≥ 900 mm: 3 pánt, ≥ 1200 mm: 4 pánt.',
  ),
  lift(
    'aventos-hki',
    'AVENTOS HKi',
    'AVENTOS HKi – oldalfalba épített felnyíló',
    {
      system: 'hki',
      needsHinges: true,
      khMin: 220,
      khMax: 600,
      maxWidth: 1800,
      angle: 107,
      variants: [
        { code: '24K2300', lfMin: 420, lfMax: 1610 },
        { code: '24K2500', lfMin: 930, lfMax: 2800 },
        { code: '24K2700', lfMin: 1730, lfMax: 5200 },
        { code: '24K2800', lfMin: 2600, lfMax: 7800 },
      ],
      extras: [
        { code: '24K8000', name: 'Takarósapka-készlet', qty: 1 },
        { code: '24K42E1', name: 'Előlaprögzítő (EXPANDO)', qty: 1 },
      ],
    },
    'A szerkezet az oldalfalba marva (16–25 mm-es oldal): a korpusz belseje szabad marad.',
  ),
];

export const BLUM_MOTION: Hardware[] = [
  motion('tipon-door', 'TIP-ON ajtóhoz (nyomásra nyit), mágneses', '956.1004', { system: 'tip-on', appliesTo: ['door'], handleless: true, perDoor: 1 }, 'Csillapítás nélküli pánttal (70T…TL). 1300 mm feletti ajtón 2 db. Adapterlap: 956.1201.'),
  motion('tipon-door-long', 'TIP-ON ajtóhoz, hosszú, erős rugó (magas ajtóhoz)', '956A1006F', { system: 'tip-on', appliesTo: ['door'], handleless: true, perDoor: 1 }),
  motion('tipon-blumotion', 'TIP-ON BLUMOTION fiókhoz (nyomásra nyit, csillapítva zár)', 'T60L7140', { system: 'tip-on-blumotion', appliesTo: ['drawer'], handleless: true, perDrawer: 1 }, 'Egység + szinkronizáló rúd fiókonként. A pontos cikkszám a teherbírás és NL szerint (konfigurátor).'),
  motion('tipon-lift', 'TIP-ON felnyílóhoz (AVENTOS HK/HK-S/HK-XS „T” kivitel)', '956.1004', { system: 'tip-on', appliesTo: ['lift'], handleless: true, perLift: 1 }),
  motion('blumotion-door', 'BLUMOTION ajtócsillapító, ráütődő ajtóhoz (973A0500)', '973A0500.01', { system: 'blumotion', appliesTo: ['door'], handleless: false, perDoor: 1 }, 'Rugós (csillapítás nélküli) pánthoz utólag; a korpuszoldalra csavarozva. 1 db/ajtó, magas ajtón 2 db.'),
  motion('blumotion-door-half', 'BLUMOTION ajtócsillapító, félráütődő ajtóhoz (973A0600)', '973A0600', { system: 'blumotion', appliesTo: ['door'], handleless: false, perDoor: 1 }),
  motion('blumotion-door-inset', 'BLUMOTION ajtócsillapító, közézáródó ajtóhoz (973A0700)', '973A0700', { system: 'blumotion', appliesTo: ['door'], handleless: false, perDoor: 1 }),
  motion('servo-drawer', 'SERVO-DRIVE fiókhoz (elektromos nyitás)', 'Z10A3000.04', { system: 'servo-drive', appliesTo: ['drawer'], handleless: true, perDrawer: 1 }, 'Fiókonként 1 meghajtó + elosztókábel (Z10K800AE) + tápegység (Z10NE…).'),
  motion('servo-aventos', 'SERVO-DRIVE AVENTOS felnyílóhoz', '23.A000', { system: 'servo-drive', appliesTo: ['lift'], handleless: true, perLift: 1 }, 'HF/HS/HL: 23.A000, HK top: 23KA000. 3+ szerkezetnél 2 szinkron meghajtó.'),
  motion('servo-all', 'SERVO-DRIVE teljes konyha (fiók + felnyíló)', 'Z10A3000.04 / 23.A000', { system: 'servo-drive', appliesTo: ['drawer', 'lift'], handleless: true, perDrawer: 1, perLift: 1 }),
];

/** Faforgácslap kb. 650 kg/m³ → kg. */
export const BOARD_DENSITY = 650;

export function frontWeight(widthMm: number, heightMm: number, thicknessMm: number, handleKg = 0): number {
  return (widthMm * heightMm * thicknessMm * BOARD_DENSITY) / 1e9 + handleKg;
}

export interface LiftPick {
  code: string | null;
  lf: number;
  kh: number;
  fg: number;
  ok: boolean;
  message?: string;
}

/**
 * A felnyíló változatának kiválasztása: erőtényezős típusoknál (HF, HK…) LF = KH × FG,
 * HS/HL-nél a korpuszmagasság és a frontsúly tartomány szerint.
 */
export function pickLift(spec: LiftSystem, kh: number, fg: number, width: number): LiftPick {
  const lf = Math.round(kh * fg);
  const base = { lf, kh, fg };
  if (kh < spec.khMin - 0.5 || kh > spec.khMax + 0.5)
    return {
      ...base,
      code: null,
      ok: false,
      message:
        `A front magassága (${Math.round(kh)} mm) kívül esik a(z) ${LIFT_LABEL[spec.system]} tartományán (${spec.khMin}–${spec.khMax} mm).` +
        (kh > spec.khMax ? (kh <= 800 ? ' Válassz HL (≤ 580 mm) vagy HS (≤ 800 mm) felnyílót.' : ' 800 mm fölött HF (kétrészes front) kell.') : ''),
    };
  if (width > spec.maxWidth) return { ...base, code: null, ok: false, message: `A korpusz túl széles (${Math.round(width)} > ${spec.maxWidth} mm).` };
  const usesLf = spec.variants.some((v) => v.lfMin !== undefined);
  if (usesLf) {
    // Átfedésnél az erősebb változat (Blum-ajánlás: a front így biztosan nyitva marad).
    const fit = spec.variants.filter((x) => lf >= (x.lfMin ?? 0) && lf <= (x.lfMax ?? Infinity));
    const v = fit[fit.length - 1];
    if (v) return { ...base, code: v.code, ok: true };
    const lo = Math.min(...spec.variants.map((x) => x.lfMin ?? 0));
    return { ...base, code: null, ok: false, message: lf < lo ? `Túl könnyű front (LF ${lf} < ${lo}).` : `Túl nehéz front (LF ${lf}): több szerkezet vagy könnyebb front kell.` };
  }
  const v = spec.variants.find((x) => kh >= (x.khMin ?? 0) && kh <= (x.khMax ?? Infinity) && fg >= (x.fgMin ?? 0) && fg <= (x.fgMax ?? Infinity));
  if (v) return { ...base, code: v.code, ok: true };
  return { ...base, code: null, ok: false, message: `Nincs ${Math.round(kh)} mm magas, ${fg.toFixed(1)} kg-os fronthoz illő szerkezet.` };
}

/** Pántszám Blum-ajánlás szerint: magasság, felnyílónál a szélesség alapján. */
export function liftHingeCount(width: number): number {
  return width >= 1200 ? 4 : width >= 900 ? 3 : 2;
}

export const LIFT_LABEL: Record<LiftSystem['system'], string> = {
  hf: 'Összecsukódó (HF)',
  hs: 'Fölé nyíló (HS)',
  hl: 'Párhuzamosan emelkedő (HL)',
  hk: 'Felbillenő (HK)',
  'hk-s': 'Felbillenő, kicsi (HK-S)',
  'hk-xs': 'Felbillenő, mini (HK-XS)',
  hki: 'Oldalfalba épített (HKi)',
};
