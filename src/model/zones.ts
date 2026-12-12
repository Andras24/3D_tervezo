import { newZone } from './defaults';
import type { PanelShape, SplitDir, Zone } from './types';

export function collectZoneIds(z: Zone): string[] {
  const out = [z.id];
  for (const c of z.split?.children ?? []) out.push(...collectZoneIds(c));
  return out;
}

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
    const c = { ...newZone(), shelves: z.shelves };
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

/**
 * Felosztáskor a szülő zóna egyedi lapalakjai (kontúr, kivágás) átkerülnek az első
 * gyerekre, hogy ne vesszenek el. A gyerek zóna azonosítója kötelező hozzá.
 */
export function transferShapesForSplit(
  shapes: Record<string, PanelShape> | undefined,
  zoneId: string,
  children: Zone[],
): { shapes: Record<string, PanelShape>; moved: number } {
  const out: Record<string, PanelShape> = {};
  if (!shapes) return { shapes: out, moved: 0 };
  const prefix = `${zoneId}:`;
  let moved = 0;
  for (const [key, shape] of Object.entries(shapes)) {
    if (!key.startsWith(prefix)) {
      out[key] = shape;
      continue;
    }
    const rest = key.slice(prefix.length);
    if (children[0]) {
      out[`${children[0].id}:${rest}`] = shape;
      moved += 1;
    }
  }
  return { shapes: out, moved };
}

/** Hány egyedi lapalak kötődik a megadott zónákhoz (egybevonás előtti figyelmeztetéshez). */
export function transferShapesForMerge(shapes: Record<string, PanelShape> | undefined, mergedIds: string[], targetId: string): { shapes: Record<string, PanelShape>; moved: number } {
  const out: Record<string, PanelShape> = {};
  if (!shapes) return { shapes: out, moved: 0 };
  let moved = 0;
  for (const [key, shape] of Object.entries(shapes)) {
    const hit = mergedIds.find((id) => id !== targetId && key.startsWith(`${id}:`));
    if (hit) {
      const rest = key.slice(hit.length + 1);
      const newKey = `${targetId}:${rest}`;
      if (!(newKey in out)) { out[newKey] = shape; moved += 1; }
      continue;
    }
    out[key] = shape;
  }
  return { shapes: out, moved };
}

export function countShapesForZones(shapes: Record<string, PanelShape> | undefined, zoneIds: string[]): number {
  if (!shapes) return 0;
  const prefixes = zoneIds.map((id) => `${id}:`);
  return Object.keys(shapes).filter((k) => prefixes.some((p) => k.startsWith(p))).length;
}

/**
 * Kijelölt, szomszédos részek egybevonása egyetlen rekeszbe: a válaszfal eltűnik, a méretek
 * összeadódnak (a kivett válaszfal vastagságával), és a rekesz egyetlen frontot – jellemzően
 * egy ajtót – kap. Csak kész (tovább nem osztott) részek vonhatók össze.
 */
export function mergeZoneParts(z: Zone, ids: string[], t: number): Zone {
  if (!z.split || ids.length < 2) return z;
  const { children, sizes } = z.split;
  const idx = ids
    .map((id) => children.findIndex((c) => c.id === id))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);
  if (idx.length < 2) return z;
  // Csak összefüggő szakasz vonható össze.
  for (let k = 1; k < idx.length; k++) if (idx[k] !== idx[k - 1] + 1) return z;
  const first = idx[0];
  const last = idx[idx.length - 1];
  const group = children.slice(first, last + 1);
  if (group.some((c) => c.split)) return z;
  const gs = sizes.slice(first, last + 1);
  const size = gs.every((s) => s != null)
    ? gs.reduce<number>((a, b) => a + (b as number), 0) + (group.length - 1) * t
    : null;
  const front = group.find((c) => c.front.type !== 'none')?.front ?? group[0].front;
  const merged: Zone = {
    ...group[0],
    shelves: Math.max(...group.map((c) => c.shelves)),
    front: { ...front },
    split: undefined,
  };
  const nextChildren = [...children.slice(0, first), merged, ...children.slice(last + 1)];
  const nextSizes = [...sizes.slice(0, first), size, ...sizes.slice(last + 1)];
  if (nextChildren.length === 1) {
    // Minden rész egybeolvadt: a felosztás megszűnik, a zóna újra egyetlen rekesz.
    const leaf = nextChildren[0];
    return { ...leaf, front: z.front.type === 'sliding' ? { ...z.front } : leaf.front };
  }
  return { ...z, split: { ...z.split, children: nextChildren, sizes: nextSizes } };
}

/**
 * Rész helycseréje a szomszédjával (delta = -1 balra/lefelé, +1 jobbra/felé).
 * A rész a méretével együtt mozdul, így a sorrend a beállított méretekkel is követhető.
 */
export function moveZonePart(z: Zone, index: number, delta: number): Zone {
  if (!z.split) return z;
  const { children, sizes } = z.split;
  const j = index + delta;
  if (index < 0 || index >= children.length || j < 0 || j >= children.length) return z;
  const nextChildren = [...children];
  const nextSizes = [...sizes];
  [nextChildren[index], nextChildren[j]] = [nextChildren[j], nextChildren[index]];
  [nextSizes[index], nextSizes[j]] = [nextSizes[j], nextSizes[index]];
  return { ...z, split: { ...z.split, children: nextChildren, sizes: nextSizes } };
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
