import type { Hardware, HardwareChoice } from './types';

/**
 * Blum vasalatok színváltozatai a katalógus (2024–2025) színkódjai szerint. A szín a rendelési
 * kód része (pl. 770M5002S OG-M), a 3D modellen a látható fő rész színe ez lesz.
 */
export interface HwColor {
  code: string;
  name: string;
  hex: string;
  /** Fémes felület (nikkelezett, rozsdamentes acél). */
  metal?: boolean;
}

const C = (code: string, name: string, hex: string, metal?: boolean): HwColor => ({ code, name, hex, metal });

export const HW_COLORS = {
  'OG-M': C('OG-M', 'Orionszürke matt', '#5f6163'),
  'SW-M': C('SW-M', 'Selyemfehér matt', '#e8e6e0'),
  'CS-M': C('CS-M', 'Karbonfekete matt', '#2a2b2d'),
  INGL: C('INGL', 'Rozsdamentes acél', '#b9bcbe', true),
  'IG-M': C('IG-M', 'Indiumszürke matt', '#8d9092'),
  SW: C('SW', 'Selyemfehér', '#eceae4'),
  R9006: C('R9006', 'RAL 9006 szürke (fehéralumínium)', '#a3a6a8', true),
  R9001: C('R9001', 'RAL 9001 krémfehér', '#ebe3d0'),
  NI: C('NI', 'Nikkelezett', '#c9ced4', true),
  ONS: C('ONS', 'Onyxfekete', '#26272a'),
  HGR: C('HGR', 'Világosszürke', '#bfc2c4'),
  TGR: C('TGR', 'Sötétszürke', '#56595c'),
  CS: C('CS', 'Karbonfekete', '#2c2d2f'),
} satisfies Record<string, HwColor>;

export type ColorCode = keyof typeof HW_COLORS;

/** A színválasztás kulcsa vasalat-kategóriánként a HardwareChoice-ban. */
export type ColorKey = 'slideColor' | 'hingeColor' | 'liftColor' | 'motionColor';
export const COLOR_KEY: Record<'slide' | 'hinge' | 'lift' | 'motion', ColorKey> = { slide: 'slideColor', hinge: 'hingeColor', lift: 'liftColor', motion: 'motionColor' };

const BY_SYSTEM: Record<string, ColorCode[]> = {
  legrabox: ['OG-M', 'SW-M', 'CS-M', 'INGL'],
  merivobox: ['OG-M', 'SW-M', 'IG-M'],
  tandembox: ['SW', 'R9006'],
  metabox: ['R9001'],
};

/** Egy vasalat választható színei (üres: nincs színváltozat, pl. MOVENTO / TANDEM sín). */
export function colorOptions(h?: Hardware | null): HwColor[] {
  if (!h || h.manufacturer !== 'Blum') return [];
  let codes: ColorCode[] = [];
  if (h.drawer) codes = h.drawer.kind === 'box' ? (BY_SYSTEM[h.drawer.system ?? ''] ?? []) : [];
  else if (h.category === 'hinge') codes = ['NI', 'ONS'];
  else if (h.lift) codes = ['HGR', 'SW', 'TGR', 'CS'];
  else if (h.motion) codes = h.motion.system === 'tip-on' ? ['HGR', 'SW', 'TGR', 'CS'] : ['HGR', 'SW', 'TGR'];
  return codes.map((c) => HW_COLORS[c]);
}

/** A választott szín (ha nem érvényes a vasalathoz, az első, alapértelmezett színváltozat). */
export function colorOf(h: Hardware | null | undefined, code?: string | null): HwColor | undefined {
  const opts = colorOptions(h);
  return opts.find((o) => o.code === code) ?? opts[0];
}

/** A választás színe egy kategóriához. */
export function choiceColor(h: Hardware | null | undefined, choice: HardwareChoice, cat: keyof typeof COLOR_KEY): HwColor | undefined {
  return colorOf(h, choice[COLOR_KEY[cat]]);
}
