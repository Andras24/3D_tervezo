import { drawerStack, innerDrawerCount, isDrawerStack, isInnerStack, setInnerDrawers } from './zones';
import { newZone } from './defaults';
import type { Cabinet, Hardware, HardwareChoice, Zone } from './types';

/**
 * Egyszerű (ügyfél) mód: a vasalat minőségi szintekben és a belső kialakítás kész mintákban,
 * cikkszámok és zónafa nélkül. A választás a szakértő módban ugyanúgy látszik és finomítható.
 */

export type TierKey = 'alap' | 'premium' | 'tipon';

export interface Tier {
  key: TierKey;
  label: string;
  desc: string;
  bullets: string[];
}

export const TIERS: Tier[] = [
  {
    key: 'alap',
    label: 'Alap',
    desc: 'Megbízható, csendesen záródó vasalat fogantyúval.',
    bullets: ['Csillapított pántok (BLUMOTION)', 'TANDEMBOX antaro fiók, teljes kihúzás', 'Fogantyú a frontokon'],
  },
  {
    key: 'premium',
    label: 'Prémium',
    desc: 'Egyenes, keskeny acél kávás fiók, elegánsabb megjelenés.',
    bullets: ['Csillapított pántok (BLUMOTION)', 'LEGRABOX pure fiók, pihekönnyű futás', 'Fogantyú a frontokon'],
  },
  {
    key: 'tipon',
    label: 'Prémium, fogantyú nélkül',
    desc: 'Sima frontok: egy enyhe nyomásra nyílnak.',
    bullets: ['TIP-ON ajtók (nyomásra nyit)', 'LEGRABOX + TIP-ON BLUMOTION fiók', 'Nincs fogantyú'],
  },
];

const has = (hw: Hardware[], id: string) => hw.some((h) => h.id === id && !h.orphan);
const pick = (hw: Hardware[], ...ids: string[]) => ids.find((id) => has(hw, id)) ?? null;

/** A szint vasalatai: a szekrény választása és a rekeszenkénti felülírások (ajtó / fiók). */
export function applyTier(cab: Cabinet, tier: TierKey, hw: Hardware[]): Cabinet {
  const handle = cab.hardware.handle ?? hw.find((h) => h.category === 'handle' && !h.orphan)?.id ?? null;
  const base: Partial<HardwareChoice> =
    tier === 'alap'
      ? { hinge: pick(hw, 'blum:71B3550'), slide: pick(hw, 'blum:tandembox-antaro-M'), motion: null, handle }
      : tier === 'premium'
        ? { hinge: pick(hw, 'blum:71B3550'), slide: pick(hw, 'blum:legrabox-M'), motion: null, handle }
        : { hinge: pick(hw, 'blum:70T3550.TL', 'blum:71B3550'), slide: pick(hw, 'blum:legrabox-M'), motion: pick(hw, 'blum:tipon-blumotion'), handle: null };
  const keys = ['hinge', 'slide', 'motion', 'handle'] as const;
  // A szint a korábbi rekeszenkénti eltéréseket ezekre a kulcsokra felülírja.
  const walk = (z: Zone): Zone => {
    let hwz = z.hardware ? { ...z.hardware } : undefined;
    if (hwz) for (const k of keys) delete hwz[k];
    // Fogantyú nélküli szintnél az ajtós rekesz TIP-ON ajtóegységet kap.
    if (tier === 'tipon' && z.front.type.startsWith('door')) hwz = { ...hwz, motion: pick(hw, 'blum:tipon-door') };
    if (tier === 'tipon' && z.front.type === 'flap') hwz = { ...hwz, motion: pick(hw, 'blum:tipon-lift') };
    const out: Zone = { ...z, hardware: hwz && Object.keys(hwz).length ? hwz : undefined };
    if (z.split) out.split = { ...z.split, children: z.split.children.map(walk) };
    return out;
  };
  return { ...cab, hardware: { ...cab.hardware, ...base }, root: walk(cab.root) };
}

/** A szekrény jelenlegi szintje (ha a választás egy szintnek felel meg). */
export function currentTier(cab: Cabinet): TierKey | null {
  const h = cab.hardware;
  if (h.slide === 'blum:legrabox-M' && h.motion === 'blum:tipon-blumotion' && !h.handle) return 'tipon';
  if (h.slide === 'blum:legrabox-M' && !h.motion) return 'premium';
  if (h.slide === 'blum:tandembox-antaro-M' && !h.motion) return 'alap';
  return null;
}

export type LayoutKey = 'door1' | 'door2' | 'drawers2' | 'drawers3' | 'drawers4' | 'drawer-door' | 'door-inner' | 'flap' | 'open' | 'tall' | 'wardrobe' | 'wardrobe-inner';

export interface Layout {
  key: LayoutKey;
  label: string;
  /** Mely bútortípusnál ajánlott (magasság szerint). */
  fits: (c: { height: number; width: number }) => boolean;
  make: (shelves: number, w: number) => Zone;
}

const leaf = (p: Partial<Zone> = {}): Zone => ({ ...newZone(), ...p });
const low = (c: { height: number }) => c.height <= 1000;
const tall = (c: { height: number }) => c.height > 1300;

export const LAYOUTS: Layout[] = [
  { key: 'door1', label: '1 ajtó', fits: (c) => c.width <= 650, make: (s) => leaf({ shelves: s, front: { type: 'door-left', count: 0 } }) },
  { key: 'door2', label: '2 ajtó', fits: (c) => c.width >= 500, make: (s) => leaf({ shelves: s, front: { type: 'door-double', count: 0 } }) },
  { key: 'drawers2', label: '2 fiók', fits: low, make: () => drawerStack(leaf(), 2) },
  { key: 'drawers3', label: '3 fiók', fits: low, make: () => drawerStack(leaf(), 3) },
  { key: 'drawers4', label: '4 fiók', fits: low, make: () => drawerStack(leaf(), 4) },
  {
    key: 'drawer-door',
    label: 'Fiók + ajtó',
    fits: low,
    make: (s, w) => ({
      ...newZone(),
      split: { dir: 'h', sizes: [null, 140], children: [leaf({ shelves: s, front: { type: w > 650 ? 'door-double' : 'door-left', count: 0 } }), leaf({ front: { type: 'drawers', count: 1 } })] },
    }),
  },
  {
    key: 'door-inner',
    label: 'Ajtó, mögötte 2 belső fiók',
    fits: (c) => c.height >= 650,
    make: (s, w) => setInnerDrawers(leaf({ shelves: s, front: { type: w > 650 ? 'door-double' : 'door-left', count: 0 } }), 2, 170),
  },
  { key: 'flap', label: 'Felnyíló ajtó', fits: (c) => c.height <= 900, make: (s) => leaf({ shelves: s, front: { type: 'flap', count: 0 } }) },
  { key: 'open', label: 'Nyitott polcos', fits: () => true, make: (s) => leaf({ shelves: Math.max(1, s), front: { type: 'none', count: 0 } }) },
  {
    key: 'tall',
    label: 'Fiókok + ajtó fent',
    fits: tall,
    make: (s, w) => ({
      ...newZone(),
      split: { dir: 'h', sizes: [450, null], children: [drawerStack(leaf(), 2), leaf({ shelves: s, front: { type: w > 650 ? 'door-double' : 'door-left', count: 0 } })] },
    }),
  },
  {
    key: 'wardrobe',
    label: 'Gardrób, 2 rész',
    fits: (c) => tall(c) && c.width >= 800,
    make: (s) => ({
      ...newZone(),
      front: { type: 'door-double', count: 0 },
      split: { dir: 'v', sizes: [null, null], children: [leaf({ shelves: Math.max(1, s + 2) }), leaf({ shelves: 1 })] },
    }),
  },
  {
    key: 'wardrobe-inner',
    label: 'Gardrób belső fiókokkal',
    fits: (c) => tall(c) && c.width >= 800,
    make: (s) => ({
      ...newZone(),
      front: { type: 'door-double', count: 0 },
      split: { dir: 'v', sizes: [null, null], children: [setInnerDrawers(leaf({ shelves: Math.max(1, s + 1) }), 3, 170), leaf({ shelves: 1 })] },
    }),
  },
];

/** A szekrény elrendezése (ha valamelyik mintának felel meg) – a kiemeléshez. */
export function currentLayout(cab: Cabinet): LayoutKey | null {
  const r = cab.root;
  const t = r.front.type;
  if (isDrawerStack(r)) {
    const n = r.split!.children.length;
    return n === 2 ? 'drawers2' : n === 4 ? 'drawers4' : n === 3 ? 'drawers3' : null;
  }
  if (!r.split) {
    if (t === 'door-left' || t === 'door-right') return 'door1';
    if (t === 'door-double') return 'door2';
    if (t === 'drawers') return r.front.count === 2 ? 'drawers2' : r.front.count === 4 ? 'drawers4' : 'drawers3';
    if (t === 'flap') return 'flap';
    if (t === 'none') return 'open';
    return null;
  }
  const [a, b] = r.split.children;
  if (r.split.dir === 'v' && t === 'door-double') return innerDrawerCount(r) > 0 ? 'wardrobe-inner' : 'wardrobe';
  if (r.split.dir === 'h' && t !== 'none' && a && isInnerStack(a)) return 'door-inner';
  if (r.split.dir === 'h' && a?.front.type.startsWith('door') && b?.front.type === 'drawers') return 'drawer-door';
  if (r.split.dir === 'h' && (a?.front.type === 'drawers' || (a && isDrawerStack(a))) && b?.front.type.startsWith('door')) return 'tall';
  return null;
}

/** Polcok száma a mintában (az első polcos levélzónából). */
export function shelfCount(z: Zone): number {
  if (!z.split) return z.shelves;
  if (isDrawerStack(z)) return 0;
  for (const c of z.split.children) if (!c.split && c.front.type !== 'drawers') return c.shelves;
  return 0;
}

/** Egyajtós szekrény nyitási iránya. */
export function doorSide(z: Zone): 'left' | 'right' | null {
  const find = (x: Zone): Zone | null => (x.front.type === 'door-left' || x.front.type === 'door-right' ? x : (x.split?.children.map(find).find(Boolean) ?? null));
  const d = find(z);
  return d ? (d.front.type === 'door-left' ? 'left' : 'right') : null;
}

export function setDoorSide(z: Zone, side: 'left' | 'right'): Zone {
  const walk = (x: Zone): Zone => ({
    ...x,
    front: x.front.type === 'door-left' || x.front.type === 'door-right' ? { ...x.front, type: side === 'left' ? 'door-left' : 'door-right' } : x.front,
    split: x.split ? { ...x.split, children: x.split.children.map(walk) } : undefined,
  });
  return walk(z);
}
