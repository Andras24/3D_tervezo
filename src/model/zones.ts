import { newZone } from './defaults';
import type { Front, PanelShape, SplitDir, Zone } from './types';

/** Belső fiók: ajtó mögötti fiók, nem takaró front (a felette lévő ajtó megmarad). */
export function isInnerFront(f: Front | undefined): boolean {
  return !!f && f.type === 'drawers' && !!f.inner;
}

/** Takaró (látható, a korpusz elé kerülő) front-e: minden front, kivéve a belső fiókot. */
export function isCoveringFront(f: Front | undefined): boolean {
  return !!f && f.type !== 'none' && !isInnerFront(f);
}

/**
 * Fiók, amelynek a fiókelője mögött belső fiók is van: a zóna egy (külső) fiókot kap, a részei
 * közül a belső fiókos rész(ek) a front mögött, a többi rész a külső fiók dobozának helye.
 */
export function isInnerHost(z: Zone): boolean {
  return z.front.type === 'drawers' && !z.front.inner && z.front.count <= 1 && !!z.split && z.split.dir === 'h' && z.split.divider === false && z.split.children.some((c) => isInnerStack(c));
}

/** A külső fiók (doboza) a belső fiókot tartó zónában: az első nem belső fiókos rész. */
export function hostBoxPart(z: Zone): Zone | undefined {
  return isInnerHost(z) ? z.split!.children.find((c) => !isInnerStack(c)) : undefined;
}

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

/**
 * A rekesz neve mindenhol ugyanúgy (projektfa, tulajdonságok, állapotsor): a gyökér „Belső tér”,
 * a többi „2. rész balról”, mélyebben „2.1. rész felülről” (a szülő felosztásának iránya szerint).
 */
export function zoneName(root: Zone, id: string): string {
  const path = zonePath(root, id);
  if (path.length <= 1) return 'Belső tér';
  const nums: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1];
    nums.push(partNumber(p, p.split?.children.findIndex((c) => c.id === path[i].id) ?? 0));
  }
  const parent = path[path.length - 2];
  if (isInnerHost(parent) && !isInnerStack(path[path.length - 1])) return `${nums.join('.')}. a fiók doboza`;
  if (isDrawerStack(parent)) return `${nums.join('.')}. ${isInnerStack(parent) ? 'belső fiók' : 'fiók'} felülről`;
  return `${nums.join('.')}. rész ${parent.split?.dir === 'v' ? 'balról' : 'felülről'}`;
}

/**
 * A rész sorszáma úgy, ahogy a 3D-ben látszik: egymás mellett balról jobbra,
 * egymás fölött felülről lefelé (a tárolt sorrend alulról felfelé halad).
 */
export function partNumber(parent: Zone, index: number): number {
  const n = parent.split?.children.length ?? 1;
  return parent.split?.dir === 'h' ? n - index : index + 1;
}

/** Elemek a 3D-s látvány sorrendjében (egymás fölött: felül az első), az eredeti indexszel. */
export function visualOrder<T>(items: T[], stacked: boolean): { item: T; index: number; num: number }[] {
  const out = items.map((item, index) => ({ item, index, num: stacked ? items.length - index : index + 1 }));
  return stacked ? out.reverse() : out;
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
 * Fiókok egymás fölött, mindegyik külön rekeszben (osztóelem nélküli felosztás), így a fiókok
 * egyenként szerkeszthetők (magasság, vasalat, fogantyú). 1 fióknál egyszerű fiókos rekesz.
 */
export function drawerStack(z: Zone, n: number, inner?: boolean): Zone {
  const count = Math.max(1, Math.min(12, Math.round(n)));
  // inner nincs megadva: a meglévő fiókok fajtája marad (belső / normál).
  const wasInner = isDrawerStack(z) ? isInnerFront(z.split!.children[0].front) : isInnerFront(z.front);
  const inn = inner ?? wasInner;
  const df = (f?: Front): Front => ({ ...(f && f.type === 'drawers' ? f : {}), type: 'drawers', count: 1, ...(inn ? { inner: true } : { inner: undefined, innerKind: undefined, innerHandle: undefined }) });
  if (count === 1) return { ...z, split: undefined, shelves: 0, front: df(z.front.type === 'drawers' ? z.front : undefined) };
  // Ha már fiókoszlop, a meglévő fiókok (és beállításaik) maradnak, csak a darabszám változik.
  const old = isDrawerStack(z) ? z.split!.children : [];
  const children: Zone[] = Array.from({ length: count }, (_, i) => (old[i] ? { ...old[i], front: df(old[i].front) } : { ...newZone(), front: df(old[0]?.front ?? (z.front.type === 'drawers' ? z.front : undefined)) }));
  const sizes = Array.from({ length: count }, (_, i) => (old.length === count ? (z.split!.sizes[i] ?? null) : null));
  return { ...z, shelves: 0, shelfPositions: undefined, front: { type: 'none', count: 0 }, split: { dir: 'h', children, sizes, divider: false } };
}

/** Osztóelem nélküli fiókoszlop (minden rész egy-egy fiók)? */
export function isDrawerStack(z: Zone): boolean {
  const sp = z.split;
  return !!sp && sp.dir === 'h' && sp.divider === false && sp.children.length > 1 && sp.children.every((c) => (!c.split || isInnerHost(c)) && c.front.type === 'drawers' && c.front.count <= 1);
}

/** Belső fiókokból álló fiókoszlop (vagy egyetlen belső fiók)? */
export function isInnerStack(z: Zone): boolean {
  return isDrawerStack(z) ? z.split!.children.every((c) => isInnerFront(c.front)) : !z.split && isInnerFront(z.front);
}

/** A zónát takaró legközelebbi front (saját vagy felmenőé), a belső fiókot nem számítva. */
export function coveringZone(root: Zone, id: string): Zone | null {
  const path = zonePath(root, id);
  for (let i = path.length - 1; i >= 0; i--) if (isCoveringFront(path[i].front)) return path[i];
  return null;
}

/**
 * Belső fiókok egy ajtós rekeszbe: a rekesz két részre oszlik (osztóelem nélkül), alul a belső
 * fiókok (n db, egyenként szerkeszthetők), felül a maradék tér a polcokkal; az ajtó a teljes rekeszt
 * takarja tovább. n = 0: a belső fiókok törlődnek (a rész visszaolvad).
 */
export function setInnerDrawers(z: Zone, n: number, drawerH = 180): Zone {
  const count = Math.max(0, Math.min(8, Math.round(n)));
  // Már van belső fiókos rész: csak a darabszám (és a rész magassága) változik.
  if (z.split && z.split.dir === 'h' && z.split.divider === false) {
    const idx = z.split.children.findIndex((c) => isInnerStack(c));
    if (idx >= 0) {
      if (count === 0) {
        const rest = z.split.children.filter((_, i) => i !== idx);
        const restSizes = z.split.sizes.filter((_, i) => i !== idx);
        if (rest.length === 1) return { ...rest[0], id: z.id, front: z.front, split: rest[0].split, shelves: rest[0].shelves };
        return { ...z, split: { ...z.split, children: rest, sizes: restSizes.map(() => null) } };
      }
      const children = z.split.children.map((c, i) => (i === idx ? drawerStack(c, count, true) : c));
      const sizes = z.split.sizes.map((s, i) => (i === idx ? count * drawerH : s));
      return { ...z, split: { ...z.split, children, sizes } };
    }
  }
  if (count === 0) return z;
  // Egy (külső) fiók: a fiókelő marad, alatta a doboz helye, fölötte a belső fiók(ok).
  if (!z.split && z.front.type === 'drawers' && !z.front.inner && z.front.count <= 1) {
    const box: Zone = { ...newZone(), shelves: 0 };
    const inner = drawerStack(newZone(), count, true);
    return { ...z, shelves: 0, shelfPositions: undefined, split: { dir: 'h', children: [box, inner], sizes: [null, count * drawerH], divider: false } };
  }
  if (!z.split && z.front.type === 'drawers') return drawerStack(z, count, true);
  const upper: Zone = { ...newZone(), shelves: z.split ? 0 : z.shelves, shelfPositions: undefined, split: z.split };
  const lower = drawerStack(newZone(), count, true);
  return {
    ...z,
    shelves: 0,
    shelfPositions: undefined,
    split: { dir: 'h', children: [lower, upper], sizes: [count * drawerH, null], divider: false },
  };
}

/** A belső fiókok elejének fajtája ('wood' lap / 'metal' gyári fém) a rekeszben: az első belső fiók szerint. */
export function innerKindOf(z: Zone): 'wood' | 'metal' {
  return innerKindRaw(z) === 'wood' ? 'wood' : 'metal';
}

/** A tárolt választás (üres = alapértelmezés: gyári fém, ha a fiókrendszernek van). */
export function innerKindRaw(z: Zone): 'wood' | 'metal' | undefined {
  if (!z.split) return isInnerFront(z.front) ? z.front.innerKind : undefined;
  for (const c of z.split.children) if (innerDrawerCount(c)) return innerKindRaw(c);
  return undefined;
}

/** A belső fiókos rész (fiókoszlop vagy egy belső fiók) a zónában: maga a zóna vagy a gyereke. */
export function innerStackOf(z: Zone): Zone | undefined {
  if (isInnerStack(z)) return z;
  return z.split?.children.find((c) => isInnerStack(c));
}

/** A rekesz (és részei) összes belső fiókjának elő-fajtája. */
export function setInnerKind(z: Zone, kind: 'wood' | 'metal'): Zone {
  const front = isInnerFront(z.front) ? { ...z.front, innerKind: kind } : z.front;
  return { ...z, front, split: z.split ? { ...z.split, children: z.split.children.map((c) => setInnerKind(c, kind)) } : undefined };
}

/** A rekeszben (vagy a részeiben) lévő belső fiókok száma. */
export function innerDrawerCount(z: Zone): number {
  if (!z.split) return isInnerFront(z.front) ? Math.max(1, z.front.count) : 0;
  return z.split.children.reduce((n, c) => n + innerDrawerCount(c), 0);
}

/**
 * Zóna felosztása n részre (alapból osztóelem nélkül). Az ajtó a teljes zónán marad.
 */
export function splitZone(z: Zone, dir: SplitDir, n: number, divider = false): Zone {
  const count = Math.max(2, Math.min(12, n));
  // Az ajtó (és bukó-, tolóajtó) a teljes zónát takarja tovább: felosztáskor NEM feleződik meg.
  // Ha egy részre külön frontot állítasz, a takaró front akkor szűnik meg (setZoneFront).
  // Fióknál a részek kapják a fiókot (egy fiókelő nem takarhat több rekeszt).
  const drawers = z.front.type === 'drawers';
  const inner = isInnerFront(z.front);
  const children: Zone[] = Array.from({ length: count }, () => {
    const c: Zone = { ...newZone(), shelves: z.shelves };
    if (!drawers) return c;
    c.front = { type: 'drawers', count: 1, ...(inner ? { inner: true } : {}) };
    // Függőleges felosztásnál minden oszlop külön fiókoszlop lesz.
    if (dir === 'v' && z.front.count > 1) return drawerStack(c, z.front.count, inner);
    return c;
  });
  return {
    ...z,
    shelves: 0,
    shelfPositions: undefined,
    front: drawers ? { type: 'none', count: 0 } : z.front,
    split: { dir, children, sizes: children.map(() => null), divider },
  };
}

/** Van-e a zónában vagy a részeiben takaró front? (A belső fiók nem takaró front.) */
export function hasFront(z: Zone): boolean {
  return isCoveringFront(z.front) || !!z.split?.children.some(hasFront);
}

/**
 * A zóna és minden része front nélkül. keepInner: a belső fiókok megmaradnak (ajtó mögé
 * kerülhetnek); fiókelő takaró frontnál viszont azok is megszűnnek.
 */
function clearFronts(z: Zone, keepInner = false): Zone {
  return {
    ...z,
    front: keepInner && isInnerFront(z.front) ? z.front : { type: 'none', count: 0 },
    split: z.split ? { ...z.split, children: z.split.children.map((c) => clearFronts(c, keepInner)) } : undefined,
  };
}

/**
 * Front beállítása egy zónára úgy, hogy soha ne legyen két front egymáson:
 * ha a zóna (vagy fiókoszlopa) frontot kap, a felette lévő, őt is takaró frontok megszűnnek
 * (pl. a teljes szekrény ajtaja), és a részeinek saját frontjai is (a zóna frontja takarja őket).
 */
export function setZoneFront(root: Zone, zoneId: string, fn: (z: Zone) => Zone): Zone {
  const path = zonePath(root, zoneId);
  if (!path.length) return root;
  let next = mapZone(root, zoneId, fn);
  const updated = findZone(next, zoneId);
  if (!updated) return next;
  const stack = isDrawerStack(updated);
  if (hasFront(updated)) {
    // felmenők takaró frontja megszűnik
    for (const anc of path.slice(0, -1)) {
      const a = findZone(next, anc.id);
      if (a && a.front.type !== 'none') next = mapZone(next, anc.id, (x) => ({ ...x, front: { type: 'none', count: 0 } }));
    }
  }
  // a saját front alatti részek frontjai megszűnnek (a fiókoszlop fiókjai maradnak);
  // ajtó, bukó- és tolóajtó mögött a belső fiókok is megmaradnak
  if (isCoveringFront(updated.front) && !stack && updated.split) {
    const keepInner = updated.front.type !== 'drawers' || updated.front.count <= 1;
    next = mapZone(next, zoneId, (x) => ({ ...x, split: { ...x.split!, children: x.split!.children.map((c) => clearFronts(c, keepInner)) } }));
  }
  // Fiókoszlop egyik része lett belső fiók: a szomszéd (alatta lévő) fiók frontja a kettőt együtt
  // takarja, a szomszéd rész a külső fiók dobozának helye lesz.
  if (isInnerStack(updated)) next = absorbIntoDrawer(next, zoneId);
  return next;
}

/**
 * A belső fiókos rész és a szomszéd külső fiók összevonása egy fiókká (közös fiókelő, mögötte a
 * belső fiók). Csak front nélküli, osztóelem nélküli egymás fölötti felosztásban; a szülő
 * takaró frontja (pl. ajtó) mellett nem kell.
 */
export function absorbIntoDrawer(root: Zone, innerId: string): Zone {
  const parent = findParent(root, innerId);
  if (!parent?.split || parent.split.dir !== 'h' || parent.split.divider !== false || isCoveringFront(parent.front)) return root;
  if (coveringZone(root, innerId)) return root;
  const kids = parent.split.children;
  const k = kids.findIndex((c) => c.id === innerId);
  const isOuter = (c?: Zone) => !!c && !c.split && c.front.type === 'drawers' && !c.front.inner && c.front.count <= 1;
  const j = isOuter(kids[k - 1]) ? k - 1 : isOuter(kids[k + 1]) ? k + 1 : -1;
  if (j < 0) return root;
  const nb = kids[j];
  const lo = Math.min(j, k);
  const pair = j < k ? [{ ...nb, front: { type: 'none' as const, count: 0 } }, kids[k]] : [kids[k], { ...nb, front: { type: 'none' as const, count: 0 } }];
  const ps = parent.split.sizes;
  const pairSizes = j < k ? [ps[j] ?? null, ps[k] ?? null] : [ps[k] ?? null, ps[j] ?? null];
  const { sizes: _drop, ...nbFront } = nb.front;
  void _drop;
  const hostFront: Front = { ...nbFront, type: 'drawers', count: 1 };
  if (kids.length === 2) {
    // A szülő maga lesz a fiók (az azonosítója marad).
    return mapZone(root, parent.id, (p) => ({ ...p, front: hostFront, split: { ...p.split!, children: pair, sizes: pairSizes } }));
  }
  const host: Zone = { ...newZone(), shelves: 0, front: hostFront, split: { dir: 'h', children: pair, sizes: pairSizes, divider: false } };
  const total = pairSizes.every((s) => s != null) ? (pairSizes[0] as number) + (pairSizes[1] as number) : null;
  return mapZone(root, parent.id, (p) => ({
    ...p,
    split: {
      ...p.split!,
      children: [...kids.slice(0, lo), host, ...kids.slice(lo + 2)],
      sizes: [...ps.slice(0, lo), total, ...ps.slice(lo + 2)],
    },
  }));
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
    ? gs.reduce<number>((a, b) => a + (b as number), 0) + (group.length - 1) * (z.split.divider === false ? 0 : t)
    : null;
  const f0 = group.find((c) => c.front.type !== 'none')?.front ?? group[0].front;
  // Fiókok egybevonásakor a fiókok száma összeadódik (nem vész el fiók).
  const front = f0.type === 'drawers' ? { ...f0, sizes: undefined, count: group.reduce((n, c) => n + (c.front.type === 'drawers' ? Math.max(1, c.front.count) : 0), 0) } : f0;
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
    // A zóna azonosítója és a közös (takaró) frontja megmarad.
    const leaf = nextChildren[0];
    return { ...leaf, id: z.id, front: z.front.type !== 'none' ? { ...z.front } : leaf.front };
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
  const { split, ...rest } = z;
  if (!split) return { ...rest };
  // A részek berendezése nem vész el: a takaró front marad, különben az első részfront
  // (fiókoszlopnál a fiókok száma), a polcok a legtöbb polcos rész szerint.
  const leaves = split.children;
  const kidFront = leaves.find((c) => c.front.type !== 'none')?.front;
  const front =
    z.front.type !== 'none'
      ? z.front
      : isDrawerStack(z)
        ? { type: 'drawers' as const, count: leaves.length, ...(isInnerStack(z) ? { inner: true } : {}) }
        : kidFront
          ? { ...kidFront, ...(kidFront.type === 'drawers' ? { count: leaves.filter((c) => c.front.type === 'drawers').reduce((n, c) => n + Math.max(1, c.front.count), 0) } : {}) }
          : z.front;
  return { ...rest, front, shelves: front.type === 'drawers' ? 0 : Math.max(z.shelves, ...leaves.map((c) => (c.split ? 0 : c.shelves))) };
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
      ? { ...z.split, sizes: [...z.split.sizes], children: z.split.children.map((c) => cloneZone(c, idFn)) }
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
  if (isDrawerStack(z)) return `${z.split!.children.length} ${isInnerStack(z) ? 'belső fiók' : 'fiók'}, külön szerkeszthető`;
  if (isInnerHost(z)) return `fiók, mögötte ${innerDrawerCount(z)} belső fiók`;
  if (z.split) {
    const base = z.split.dir === 'v' ? `${z.split.children.length} rész egymás mellett` : `${z.split.children.length} rész egymás fölött`;
    const f = z.front.type;
    const cover = f === 'sliding' ? `${z.front.count} tolóajtó` : f === 'door-left' ? 'ajtó (bal)' : f === 'door-right' ? 'ajtó (jobb)' : f === 'door-double' ? 'kétszárnyú ajtó' : f === 'flap' ? 'bukóajtó' : '';
    return cover ? `${base}, közös ${cover}` : base;
  }
  const parts: string[] = [];
  if (z.shelves) parts.push(`${z.shelves} polc`);
  const f = z.front.type;
  if (f === 'drawers') parts.push(`${z.front.count} ${z.front.inner ? 'belső fiók' : 'fiók'}`);
  else if (f === 'door-left') parts.push('ajtó (bal)');
  else if (f === 'door-right') parts.push('ajtó (jobb)');
  else if (f === 'door-double') parts.push('kétszárnyú ajtó');
  else if (f === 'flap') parts.push('bukóajtó');
  else if (f === 'sliding') parts.push(`${z.front.count} tolóajtó`);
  return parts.length ? parts.join(', ') : 'üres, nyitott';
}
