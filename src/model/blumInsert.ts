import type { Hardware, InsertSystem } from './types';

/**
 * Blum belső osztórendszerek (AMBIA-LINE, ORGA-LINE) a „Katalógus és Kézikönyv 2024/2025”
 * 6. fejezete alapján. A tervező fiókonként a névleges hossz (NL) és a belső szélesség (LW)
 * szerint állítja össze a kereteket / tálcákat; a 3D nézet ugyanebből rajzol.
 */

const KAT = 'Blum katalógus 2024/2025';

function insert(id: string, name: string, spec: InsertSystem, note: string): Hardware {
  return { id: `blum:${id}`, name: `Blum ${name}`, category: 'insert', manufacturer: 'Blum', unit: 'db', insert: spec, note: `${KAT}. ${note}` };
}

export const BLUM_INSERTS: Hardware[] = [
  insert(
    'ambia-line-acel',
    'AMBIA-LINE acéldesign (LEGRABOX, MERIVOBOX)',
    { system: 'ambia-line', design: 'steel', height: 51, fits: ['legrabox', 'merivobox'] },
    'Evőeszköztartó (300 mm) + fiókkeretek 200 / 100 mm, NL 450–650; NL 270–400: 242 mm-es keret. Keretmagasság 51 mm, M és K kávához.',
  ),
  insert(
    'ambia-line-fa',
    'AMBIA-LINE fadesign (LEGRABOX, MERIVOBOX)',
    { system: 'ambia-line', design: 'wood', height: 51, fits: ['legrabox', 'merivobox'] },
    'Fa keretek: evőeszköztartó (300 mm) + fiókkeretek 200 / 100 mm. A cikkszámok a katalógus fadesign táblája szerint, a színt a konfigurátorban ellenőrizd.',
  ),
  insert(
    'orga-line-talca',
    'ORGA-LINE tálca-szett (TANDEMBOX antaro)',
    { system: 'orga-line', design: 'plastic', height: 60, fits: ['tandembox'] },
    'Kiemelhető, mosogatógépben tisztítható tálcák. A szett a korpuszszélesség (KB) és az NL szerint választódik (NL 450 / 500 / 550).',
  ),
];

export interface InsertPart {
  code: string;
  name: string;
  qty: number;
  /** A 3D-hez: a darab szélessége (mm) és hogy evőeszköztartó / tálca-e (belső osztással). */
  width: number;
  divided?: boolean;
}

export interface InsertLayout {
  parts: InsertPart[];
  warning?: string;
}

/** ORGA-LINE tálca-szettek NL szerinti végződése: 450 → N-es kód, 500/550 → a katalógus kódja. */
function orga(nl: number, kind: 'BI1N' | 'BI2N' | 'BI3N' | 'KI4N' | 'FI2N'): string {
  // A katalógusban NL 500 / 550-nél a BI3 és KI4 kód „N” nélkül szerepel.
  const k = nl !== 450 && (kind === 'BI3N' || kind === 'KI4N') ? kind.slice(0, -1) : kind;
  return `ZSI.${nl}${k}`;
}

const ORGA_WIDTH: Record<string, number> = { BI1N: 230, BI2N: 280, BI3N: 380, KI4N: 430, FI2N: 180 };

function orgaSet(kb: number, nl: number): InsertPart[] | null {
  const p = (kind: keyof typeof ORGA_WIDTH, qty = 1): InsertPart => ({ code: orga(nl, kind as 'BI1N'), name: `tálca-szett ${kind}`, qty, width: ORGA_WIDTH[kind], divided: true });
  const full = (w: number): InsertPart => ({ code: `ZSI.${w}VEI${nl === 450 ? 4 : nl === 500 ? 6 : 7}`, name: 'teljes kitöltésű szett', qty: 1, width: w * 10 - 70, divided: true });
  if (kb < 275) return null;
  if (kb < 300) return [p('BI1N')];
  if (kb < 400) return [p('BI2N')];
  if (kb < 550) return [p('BI3N')];
  if (kb < 600) return [p('BI1N'), p('BI3N')];
  if (kb === 600) return [full(60)];
  if (kb < 700) return [p('BI1N'), p('BI3N')];
  if (kb < 800) return [p('BI2N'), p('BI3N')];
  if (kb < 900) return [p('BI3N', 2)];
  if (kb === 900) return [full(90)];
  if (kb < 1000) return [p('BI3N'), p('KI4N')];
  if (kb < 1100) return [p('KI4N', 2)];
  if (kb < 1200) return [p('BI3N', 2), p('FI2N')];
  if (kb === 1200) return [full(120)];
  return null;
}

/**
 * Egy fiók belső osztója: az elemek cikkszáma és szélessége. `lw` a fiók helyének belső
 * szélessége (LW), `kb` a korpusz külső szélessége, `nl` a fiók névleges hossza.
 */
export function insertLayout(h: Hardware, lw: number, kb: number, nl: number): InsertLayout {
  const s = h.insert;
  if (!s) return { parts: [] };
  if (s.system === 'orga-line') {
    const n = nl >= 550 ? 550 : nl >= 500 ? 500 : nl >= 450 ? 450 : 0;
    if (!n) return { parts: [], warning: `ORGA-LINE tálca-szett NL 450 mm-től kapható (a fiók NL ${nl} mm).` };
    const set = orgaSet(Math.round(kb), n);
    if (!set) return { parts: [], warning: `ORGA-LINE tálca-szett KB 275–1200 mm-hez kapható (a korpusz ${Math.round(kb)} mm).` };
    return { parts: set };
  }
  // AMBIA-LINE: ZC7S…R/B + design-betű (acél „S”, fa „H”), pl. ZC7S500RS1 / ZC7S500RH1 (a Blum CAD-csomag szerint).
  const m = s.design === 'wood' ? 'H' : 'S';
  if (nl < 270) return { parts: [], warning: `AMBIA-LINE NL 270 mm-től kapható (a fiók NL ${nl} mm).` };
  if (nl <= 400) {
    const n = Math.max(1, Math.floor((lw - 70) / 242));
    return { parts: [{ code: `ZC7S300R${m}U`, name: 'fiókkeret 242 mm', qty: n, width: 242 }] };
  }
  const nlc = Math.min(650, Math.floor(nl / 50) * 50);
  // Hely a kereteknek: a káva és a hátfal miatt kb. 70 mm-rel kevesebb a fiók LW-jénél.
  let free = lw - 70;
  const parts: InsertPart[] = [];
  if (free >= 300) {
    parts.push({ code: `ZC7S${nlc}B${m}3`, name: 'evőeszköztartó 300 mm', qty: 1, width: 300, divided: true });
    free -= 300;
  }
  const n200 = Math.floor(free / 200);
  if (n200) parts.push({ code: `ZC7S${nlc}R${m}2`, name: 'fiókkeret 200 mm', qty: n200, width: 200 });
  free -= n200 * 200;
  const n100 = Math.floor(free / 100);
  if (n100) parts.push({ code: `ZC7S${nlc}R${m}1`, name: 'fiókkeret 100 mm', qty: n100, width: 100 });
  if (!parts.length) return { parts, warning: `A fiók túl keskeny az AMBIA-LINE kerethez (LW ${Math.round(lw)} mm).` };
  return { parts };
}
