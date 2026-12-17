import { findZone } from './zones';
import type { Cabinet, HandlePlace, Panel } from './types';

/** Alapértelmezett elhelyezés: középen; oldalra nyíló ajtón függőleges, a nyitó oldalon. */
export function defaultHandlePlace(kind: 'door' | 'drawer'): HandlePlace {
  return kind === 'door'
    ? { orient: 'auto', vFrom: 'center', vDist: 0, vRef: 'center', hFrom: 'open', hDist: 50, hRef: 'center' }
    : { orient: 'auto', vFrom: 'center', vDist: 0, vRef: 'center', hFrom: 'center', hDist: 0, hRef: 'center' };
}

export const frontKind = (p: Pick<Panel, 'role'>): 'door' | 'drawer' => (p.role === 'drawer-front' ? 'drawer' : 'door');

/** A lapra érvényes elhelyezés: rekesz saját → szekrény (ajtó/fiók) → alap. */
export function handlePlaceFor(cab: Cabinet | undefined, panel: Pick<Panel, 'role' | 'zoneId' | 'hinge'>): HandlePlace {
  const kind = frontKind(panel);
  const zone = cab && panel.zoneId ? findZone(cab.root, panel.zoneId) : null;
  if (zone?.front.handlePlace) return zone.front.handlePlace;
  // Bukóajtó: a fogantyú alul, középen (a szekrény ajtó-beállítása az oldalra nyílókra vonatkozik).
  if (panel.hinge === 'top') return { ...defaultHandlePlace('drawer'), vFrom: 'bottom', vDist: 40 };
  return cab?.handlePlace?.[kind] ?? defaultHandlePlace(kind);
}

export interface HandleLayout {
  vertical: boolean;
  /** Fogantyú közepe a lap síkjában (bal-alsó sarok = 0,0; mm). */
  u: number;
  v: number;
  /** Teljes hossz és furattáv. */
  length: number;
  spacing: number;
  /** Furatok a lap síkjában (abszolút, mm). */
  holes: { u: number; v: number; d: number; depth: number }[];
}

/** A rúdfogantyú szélessége (keresztirányban), a „széléig” méréshez. */
export const HANDLE_WIDTH = 12;

/**
 * A fogantyú helye, iránya és furatai egy fronton. `drilling` a könyvtári furatkép
 * (vízszintes fogantyúra, a közép körül); `spacing` megadásával két furat a középtől ±spacing/2.
 */
export function handleLayout(
  panel: Pick<Panel, 'role' | 'hinge' | 'size'>,
  place: HandlePlace,
  drilling?: { x: number; y: number; d: number; depth: number }[],
): HandleLayout {
  const [W, H] = panel.size;
  const sideDoor = panel.role === 'door' && (panel.hinge === 'left' || panel.hinge === 'right');
  const vertical = place.orient === 'v' || (place.orient === 'auto' && sideDoor);
  const base = drilling?.length ? drilling : [{ x: -64, y: 0, d: 5, depth: 25 }, { x: 64, y: 0, d: 5, depth: 25 }];
  const xs = base.map((h) => h.x);
  const libSpacing = Math.max(...xs) - Math.min(...xs);
  const spacing = place.spacing ?? libSpacing;
  const holes0 = place.spacing
    ? [
        { x: -spacing / 2, y: 0, d: base[0].d, depth: base[0].depth },
        { x: spacing / 2, y: 0, d: base[0].d, depth: base[0].depth },
      ]
    : base.map((h) => ({ ...h, x: h.x - (Math.max(...xs) + Math.min(...xs)) / 2 }));
  const length = Math.max(spacing + 10, place.length ?? spacing + 36);
  // A fogantyú kiterjedése vízszintesen (eu) és függőlegesen (ev).
  const eu = vertical ? HANDLE_WIDTH : length;
  const ev = vertical ? length : HANDLE_WIDTH;

  const hFrom = place.hFrom === 'open' ? (panel.hinge === 'left' ? 'right' : panel.hinge === 'right' ? 'left' : 'center') : place.hFrom;
  const hOff = place.hDist + (place.hRef === 'edge' ? eu / 2 : 0);
  let u = hFrom === 'left' ? hOff : hFrom === 'right' ? W - hOff : W / 2;
  const vOff = place.vDist + (place.vRef === 'edge' ? ev / 2 : 0);
  let v = place.vFrom === 'top' ? H - vOff : place.vFrom === 'bottom' ? vOff : H / 2;
  // A fogantyú ne lógjon le a frontról.
  u = Math.min(W - eu / 2, Math.max(eu / 2, u));
  v = Math.min(H - ev / 2, Math.max(ev / 2, v));

  const holes = holes0.map((h) => (vertical ? { u: u + h.y, v: v + h.x, d: h.d, depth: h.depth } : { u: u + h.x, v: v + h.y, d: h.d, depth: h.depth }));
  return { vertical, u, v, length, spacing, holes };
}

/** Gyakori furattávolságok (mm). */
export const HANDLE_SPACINGS = [32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 448, 640];
