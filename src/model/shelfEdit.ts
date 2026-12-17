import { childSizes, zoneOpenings } from './geometry';
import type { Zone, ZoneBox } from './types';
import { findZone, mapZone, mergeZoneParts } from './zones';

/**
 * Lerakott polcok és válaszfalak utólagos szerkesztése.
 * - `seam`: felosztás osztóeleme (fix polc vagy válaszfal) a `zoneId` zóna `index`. és `index+1`. része között.
 * - `shelf`: levélzóna állítható polca (`index`. polc alulról, 0-tól).
 */
export interface ShelfRef {
  kind: 'seam' | 'shelf';
  zoneId: string;
  index: number;
}

export interface ShelfItem {
  ref: ShelfRef;
  /** h = vízszintes lap (polc), v = függőleges lap (válaszfal). */
  dir: 'h' | 'v';
  /** A lap helye elölnézetben (szekrény-helyi mm). */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** A lap előtti (alatta / balra) és utáni (felette / jobbra) szabad méret, mm. */
  before: number;
  after: number;
  /** A két szomszédos tér együtt (a lap nélkül). */
  span: number;
  /** Fix polc / válaszfal / állítható polc. */
  label: string;
}

export const MIN_GAP = 20;

export const sameShelf = (a: ShelfRef | null | undefined, b: ShelfRef | null | undefined) =>
  !!a && !!b && a.kind === b.kind && a.zoneId === b.zoneId && a.index === b.index;

/** Minden polc és válaszfal a szekrényben, a 3D-s kijelöléshez és a tulajdonságokhoz. */
export function listShelves(root: Zone, boxes: ZoneBox[], t: number): ShelfItem[] {
  const out: ShelfItem[] = [];
  for (const b of boxes) {
    const z = findZone(root, b.zoneId);
    if (!z) continue;
    if (z.split && z.split.divider !== false && z.split.children.length > 1) {
      const dir = z.split.dir;
      const sizes = childSizes(z, dir === 'v' ? b.x1 - b.x0 : b.y1 - b.y0, t);
      let pos = dir === 'v' ? b.x0 : b.y0;
      for (let i = 0; i < sizes.length - 1; i++) {
        pos += sizes[i];
        const before = sizes[i];
        const after = sizes[i + 1];
        out.push({
          ref: { kind: 'seam', zoneId: z.id, index: i },
          dir: dir === 'v' ? 'v' : 'h',
          ...(dir === 'v' ? { x0: pos, x1: pos + t, y0: b.y0, y1: b.y1 } : { x0: b.x0, x1: b.x1, y0: pos, y1: pos + t }),
          before,
          after,
          span: before + after,
          label: dir === 'v' ? 'Válaszfal' : 'Fix polc',
        });
        pos += t;
      }
    } else if (!z.split && z.front.type !== 'drawers' && z.shelves > 0) {
      const ops = b.openings ?? zoneOpenings(z, b.y0, b.y1, t);
      for (let i = 0; i < ops.length - 1; i++) {
        const before = ops[i].y1 - ops[i].y0;
        const after = ops[i + 1].y1 - ops[i + 1].y0;
        out.push({
          ref: { kind: 'shelf', zoneId: z.id, index: i },
          dir: 'h',
          x0: b.x0,
          x1: b.x1,
          y0: ops[i].y1,
          y1: ops[i + 1].y0,
          before,
          after,
          span: before + after,
          label: 'Állítható polc',
        });
      }
    }
  }
  return out;
}

/** Két szomszédos méret új értéke úgy, hogy az összegük (és így a többi rész) ne változzon. */
function pairSizes(stored: (number | null)[], n: number, i: number, actual: number[], before: number): (number | null)[] {
  const arr = Array.from({ length: n }, (_, j) => stored[j] ?? null);
  const span = actual[i] + actual[i + 1];
  const b = Math.round(Math.min(span - MIN_GAP, Math.max(MIN_GAP, before)));
  arr[i] = b;
  arr[i + 1] = Math.round((span - b) * 10) / 10;
  return arr;
}

/** A polc / válaszfal áthelyezése: `before` = a lap alatti (bal oldali) szabad méret, mm. */
export function moveShelf(root: Zone, item: ShelfItem, before: number, box: ZoneBox, t: number): Zone {
  const { ref } = item;
  return mapZone(root, ref.zoneId, (z) => {
    if (ref.kind === 'seam' && z.split) {
      const actual = childSizes(z, z.split.dir === 'v' ? box.x1 - box.x0 : box.y1 - box.y0, t);
      return { ...z, split: { ...z.split, sizes: pairSizes(z.split.sizes, z.split.children.length, ref.index, actual, before) } };
    }
    if (ref.kind === 'shelf' && !z.split) {
      const ops = zoneOpenings(z, box.y0, box.y1, t);
      const actual = ops.map((o) => o.y1 - o.y0);
      return { ...z, shelfPositions: pairSizes(z.shelfPositions ?? [], z.shelves + 1, ref.index, actual, before) };
    }
    return z;
  });
}

/** Törölhető-e a lap (válaszfal / fix polc csak két tovább nem osztott rész között). */
export function canDeleteShelf(root: Zone, ref: ShelfRef): boolean {
  const z = findZone(root, ref.zoneId);
  if (!z) return false;
  if (ref.kind === 'shelf') return !z.split && z.shelves > ref.index;
  const kids = z.split?.children ?? [];
  if (!kids[ref.index] || !kids[ref.index + 1]) return false;
  // Két kész rész: egybeolvadnak. Két részes felosztásnál a lap el is hagyható (a részek maradnak).
  return (!kids[ref.index].split && !kids[ref.index + 1].split) || kids.length === 2;
}

/**
 * A lap törlése. Fix polc / válaszfal: a két szomszédos rész egy rekesszé olvad (a méretük és a lap
 * vastagsága összeadódik); ha valamelyik tovább osztott, a lap egyszerűen elmarad. Állítható polc: a két nyílás egybeolvad, a többi polc helye marad.
 */
export function deleteShelf(root: Zone, item: ShelfItem, box: ZoneBox, t: number): Zone {
  const { ref } = item;
  if (!canDeleteShelf(root, ref)) return root;
  return mapZone(root, ref.zoneId, (z) => {
    if (ref.kind === 'seam' && z.split) {
      const a = z.split.children[ref.index];
      const b = z.split.children[ref.index + 1];
      if (!a.split && !b.split) return mergeZoneParts(z, [a.id, b.id], t);
      // Tovább osztott részek: a lap megszűnik, a két rész osztóelem nélkül érintkezik (a hely nekik jut).
      const sizes = z.split.sizes.map((v, i) => (v != null && i === ref.index ? v + t : v));
      return { ...z, split: { ...z.split, divider: false, sizes } };
    }
    if (ref.kind === 'shelf' && !z.split) {
      const ops = zoneOpenings(z, box.y0, box.y1, t);
      const stored = Array.from({ length: z.shelves + 1 }, (_, j) => z.shelfPositions?.[j] ?? null);
      const k = ref.index;
      const fixed = stored[k] != null && stored[k + 1] != null;
      const merged = fixed ? Math.round(ops[k].y1 - ops[k].y0 + t + ops[k + 1].y1 - ops[k + 1].y0) : null;
      const next = [...stored.slice(0, k), merged, ...stored.slice(k + 2)];
      const shelves = z.shelves - 1;
      return { ...z, shelves, shelfPositions: shelves > 0 && next.some((v) => v != null) ? next : undefined };
    }
    return z;
  });
}
