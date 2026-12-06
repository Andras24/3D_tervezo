import { newZone } from './defaults';
import type { SplitDir, Zone } from './types';

export function findZone(root: Zone, id: string): Zone | null {
  if (root.id === id) return root;
  for (const c of root.split?.children ?? []) {
    const f = findZone(c, id);
    if (f) return f;
  }
  return null;
}

export function findParent(root: Zone, id: string): Zone | null {
  for (const c of root.split?.children ?? []) {
    if (c.id === id) return root;
    const f = findParent(c, id);
    if (f) return f;
  }
  return null;
}

/** A zóna mélysége a fában (gyökér = 0). */
export function zonePath(root: Zone, id: string): Zone[] {
  if (root.id === id) return [root];
  for (const c of root.split?.children ?? []) {
    const p = zonePath(c, id);
    if (p.length) return [root, ...p];
  }
  return [];
}

/** Immutábilis módosítás: a megadott zónát a fn eredményére cseréli. */
export function mapZone(root: Zone, id: string, fn: (z: Zone) => Zone): Zone {
  if (root.id === id) return fn(root);
  if (!root.split) return root;
  let changed = false;
  const children = root.split.children.map((c) => {
    const n = mapZone(c, id, fn);
    if (n !== c) changed = true;
    return n;
  });
  return changed ? { ...root, split: { ...root.split, children } } : root;
}

/**
 * Zóna felosztása n részre. A zóna frontja átkerül a részekre (mindegyik saját
 * ajtót/fiókot kap), a kétszárnyú ajtóból egymás mellett bal és jobb pántos ajtók lesznek.
 */
export function splitZone(z: Zone, dir: SplitDir, n: number): Zone {
  const count = Math.max(2, Math.min(12, n));
  // A tolóajtó a teljes zónát takarja, a felosztás alatta marad.
  const keepFront = z.front.type === 'sliding';
  const children: Zone[] = Array.from({ length: count }, (_, i) => {
    const c = newZone();
    if (keepFront) return c;
    if (z.front.type === 'door-double' && dir === 'v') {
      c.front = { type: i < count / 2 ? 'door-left' : 'door-right', count: 0 };
    } else if (z.front.type === 'drawers') {
      c.front = { type: 'drawers', count: dir === 'h' ? 1 : z.front.count };
    } else {
      c.front = { ...z.front };
    }
    return c;
  });
  return {
    ...z,
    shelves: 0,
    front: keepFront ? z.front : { type: 'none', count: 0 },
    split: { dir, children, sizes: children.map(() => null) },
  };
}

/** A felosztás megszüntetése: a zóna újra levél lesz. */
export function mergeZone(z: Zone): Zone {
  const { split: _split, ...rest } = z;
  void _split;
  return { ...rest };
}

export function countLeaves(z: Zone): number {
  if (!z.split) return 1;
  return z.split.children.reduce((s, c) => s + countLeaves(c), 0);
}

/** Mély másolat új azonosítókkal (korpusz duplikálásához). */
export function cloneZone(z: Zone, idFn: () => string): Zone {
  return {
    ...z,
    id: idFn(),
    front: { ...z.front },
    split: z.split
      ? { dir: z.split.dir, sizes: [...z.split.sizes], children: z.split.children.map((c) => cloneZone(c, idFn)) }
      : undefined,
  };
}

/** Tükrözés a függőleges középtengelyre: a balról jobbra sorrend és a pántoldal megfordul. */
export function mirrorZone(z: Zone): Zone {
  const flip: Record<string, Zone['front']['type']> = { 'door-left': 'door-right', 'door-right': 'door-left' };
  return {
    ...z,
    front: { ...z.front, type: flip[z.front.type] ?? z.front.type },
    split: z.split
      ? z.split.dir === 'v'
        ? { ...z.split, children: [...z.split.children].reverse().map(mirrorZone), sizes: [...z.split.sizes].reverse() }
        : { ...z.split, children: z.split.children.map(mirrorZone) }
      : undefined,
  };
}

/** Rövid leírás a fához: mi van a zónában. */
export function zoneLabel(z: Zone): string {
  if (z.split) {
    const base = z.split.dir === 'v' ? `${z.split.children.length} rész egymás mellett` : `${z.split.children.length} rész egymás fölött`;
    return z.front.type === 'sliding' ? `${base}, ${z.front.count} tolóajtó` : base;
  }
  const parts: string[] = [];
  if (z.shelves) parts.push(`${z.shelves} polc`);
  const f = z.front.type;
  if (f === 'drawers') parts.push(`${z.front.count} fiók`);
  else if (f === 'door-left') parts.push('ajtó (bal)');
  else if (f === 'door-right') parts.push('ajtó (jobb)');
  else if (f === 'door-double') parts.push('kétszárnyú ajtó');
  else if (f === 'flap') parts.push('bukóajtó');
  else if (f === 'sliding') parts.push(`${z.front.count} tolóajtó`);
  return parts.length ? parts.join(', ') : 'üres, nyitott';
}
