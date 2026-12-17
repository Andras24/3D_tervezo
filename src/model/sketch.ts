import { placement } from './placement';
import type { Zone, ZoneBox } from './types';
import { drawerStack, findZone, isDrawerStack, isInnerFront, isInnerStack, mapZone, mergeZoneParts, setZoneFront, splitZone } from './zones';

/**
 * Elölnézeti rajzoló („Rajzold meg”): a szekrény belseje egy 2D elölnézeten rajzolható.
 * Vonalhúzással polc vagy válaszfal lesz, a kijelölt rekeszekre egy kattintással front kerül.
 * Minden függvény a meglévő zónafát módosítja, így a 3D szerkesztő és a rajzoló ugyanazt látja.
 */

/** A legkisebb rekesz (mm), amit rajzolással létre lehet hozni. */
export const SKETCH_MIN = 40;

export interface SketchCell {
  zoneId: string;
  box: ZoneBox;
  /** Fiókoszlop: a fiókok egy cellaként jelennek meg, a darabszám állítható. */
  drawerStack: boolean;
}

/** A rajzolható / kijelölhető cellák: a levélzónák, a fiókoszlop egyben. */
export function sketchCells(root: Zone, zones: ZoneBox[]): SketchCell[] {
  const out: SketchCell[] = [];
  const box = (id: string) => zones.find((z) => z.zoneId === id);
  const walk = (z: Zone) => {
    if (isDrawerStack(z)) {
      const b = box(z.id);
      if (b) out.push({ zoneId: z.id, box: b, drawerStack: true });
      return;
    }
    if (!z.split || z.split.children.length === 0) {
      const b = box(z.id);
      if (b) out.push({ zoneId: z.id, box: b, drawerStack: false });
      return;
    }
    z.split.children.forEach(walk);
  };
  walk(root);
  return out;
}

/** Melyik cellában van a pont (szekrény-helyi mm)? */
export function cellAt(cells: SketchCell[], x: number, y: number): SketchCell | undefined {
  return cells.find((c) => x >= c.box.x0 && x <= c.box.x1 && y >= c.box.y0 && y <= c.box.y1);
}

export interface DrawResult {
  ok: boolean;
  /** A lap közepe (mm), a két új rész mérete. */
  c: number;
  first: number;
  second: number;
  centered: boolean;
  /** Miért nem rajzolható (pl. túl kicsi lenne a rekesz). */
  reason?: string;
}

/** Polc ('h') vagy válaszfal ('v') berajzolásának előnézete egy cellában. */
export function previewBoard(cell: SketchCell, dir: 'h' | 'v', at: number, t: number): DrawResult {
  const b = cell.box;
  const lo = dir === 'h' ? b.y0 : b.x0;
  const hi = dir === 'h' ? b.y1 : b.x1;
  if (cell.drawerStack) return { ok: false, c: at, first: 0, second: 0, centered: false, reason: 'Fiókok közé nem rajzolható lap: a fiókok számát jobbra állítsd.' };
  if (hi - lo - t < 2 * SKETCH_MIN) return { ok: false, c: at, first: 0, second: 0, centered: false, reason: `Ide nem fér lap: ${SKETCH_MIN} mm alatti rekesz lenne.` };
  const raw = at - lo - t / 2;
  const rawAfter = hi - at - t / 2;
  const pl = placement(b, dir, at, t);
  // A vonal a cella szélén túl kicsi rekeszt hagyna: piros, elengedésre nem jön létre.
  const tooClose = !pl.centered && (raw < SKETCH_MIN || rawAfter < SKETCH_MIN);
  return {
    ok: !tooClose,
    c: pl.c,
    first: pl.first,
    second: pl.second,
    centered: pl.centered,
    reason: tooClose ? `Túl közel a szélhez (legalább ${SKETCH_MIN} mm kell).` : undefined,
  };
}

/** A lap berajzolása: a cella két részre oszlik, osztóelemmel (fix polc / válaszfal). */
export function drawBoard(root: Zone, cell: SketchCell, dir: 'h' | 'v', at: number, t: number): Zone {
  const p = previewBoard(cell, dir, at, t);
  if (!p.ok) return root;
  return mapZone(root, cell.zoneId, (zn) => {
    const sp = splitZone(zn, dir, 2, true);
    let children = sp.split!.children;
    if (dir === 'h') {
      // Polc alatt/felett az állítható polcok számát a rész magasságához igazítjuk (különben 9 mm-es nyílások lennének).
      const fit = (h: number, n: number) => Math.min(n, Math.max(0, Math.floor(h / 250) - 1));
      children = children.map((c, i) => ({ ...c, shelves: fit(i === 0 ? p.first : p.second, c.shelves) }));
    }
    return { ...sp, split: { ...sp.split!, children, sizes: [p.first, null] } };
  });
}

/** Az összes cella azonosítója egy zóna alatt (a fiókoszlop egy cella). */
export function cellIdsUnder(z: Zone): string[] {
  if (isDrawerStack(z) || !z.split || z.split.children.length === 0) return [z.id];
  return z.split.children.flatMap(cellIdsUnder);
}

/**
 * A legkisebb zóna, amely pontosan a kijelölt cellákat fedi (se többet, se kevesebbet).
 * Így két egymás melletti rekeszre egy közös ajtó tehető. Ha nincs ilyen, null.
 */
export function coveringZone(root: Zone, ids: string[]): Zone | null {
  if (ids.length === 0) return null;
  const want = new Set(ids);
  let best: Zone | null = null;
  const walk = (z: Zone) => {
    const under = cellIdsUnder(z);
    if (under.length === want.size && under.every((id) => want.has(id))) best = z;
    if (!isDrawerStack(z)) z.split?.children.forEach(walk);
  };
  walk(root);
  return best;
}

/** inner-drawers = belső fiók (ajtó mögé; a takaró ajtó megmarad). */
export type SketchFront = 'none' | 'door-left' | 'door-right' | 'door-double' | 'flap' | 'drawers' | 'inner-drawers';

/**
 * Front a kijelölt cellákra. Ajtó / bukó: ha a cellák együtt egy zónát adnak ki, egy közös front
 * takarja őket, különben cellánként külön. Fiók: cellánként fiókoszlop (`drawers` db).
 */
export function applyFront(root: Zone, ids: string[], kind: SketchFront, drawers = 3): Zone {
  if (ids.length === 0) return root;
  const front = (z: Zone): Zone => {
    if (kind === 'drawers' || kind === 'inner-drawers') return drawerStack(isDrawerStack(z) ? z : { ...z, split: undefined }, drawers, kind === 'inner-drawers');
    // Fiókoszlopból ajtós rekesz lesz: a fiókok megszűnnek.
    const base = isDrawerStack(z) ? { ...z, split: undefined } : z;
    if (kind === 'none') return { ...base, front: { type: 'none', count: 0 } };
    return { ...base, front: { type: kind, count: 0 } };
  };
  const cover = kind === 'drawers' || kind === 'inner-drawers' ? null : coveringZone(root, ids);
  if (cover && ids.length > 1) return setZoneFront(root, cover.id, front);
  let next = root;
  for (const id of ids) {
    if (!findZone(next, id)) continue;
    next = kind === 'none' ? mapZone(next, id, front) : setZoneFront(next, id, front);
  }
  return next;
}

/** Állítható polcok száma a kijelölt (nem fiókos) cellákban. */
export function setCellShelves(root: Zone, ids: string[], n: number): Zone {
  let next = root;
  for (const id of ids) {
    next = mapZone(next, id, (z) => (z.split || z.front.type === 'drawers' ? z : { ...z, shelves: Math.max(0, Math.min(12, Math.round(n))), shelfPositions: undefined }));
  }
  return next;
}

/** A cella (vagy őt takaró felmenő) frontja: ezt mutatja a rajzoló a kijelölt celláknál. */
export function cellFront(root: Zone, id: string): { kind: SketchFront; drawers: number; coveredBy: string | null } {
  const z = findZone(root, id);
  if (!z) return { kind: 'none', drawers: 0, coveredBy: null };
  // Belső fiók: a takaró ajtó (felmenő) megmarad előtte.
  const coverOf = () => [...pathTo(root, id)].slice(0, -1).reverse().find((a) => a.front.type !== 'none' && !isInnerFront(a.front))?.id ?? null;
  if (isDrawerStack(z)) return isInnerStack(z) ? { kind: 'inner-drawers', drawers: z.split!.children.length, coveredBy: coverOf() } : { kind: 'drawers', drawers: z.split!.children.length, coveredBy: null };
  if (z.front.type === 'drawers') return z.front.inner ? { kind: 'inner-drawers', drawers: Math.max(1, z.front.count), coveredBy: coverOf() } : { kind: 'drawers', drawers: Math.max(1, z.front.count), coveredBy: null };
  if (z.front.type !== 'none') return { kind: z.front.type === 'sliding' ? 'door-double' : (z.front.type as SketchFront), drawers: 0, coveredBy: null };
  // takaró felmenő front
  let cover: Zone | null = null;
  const walk = (n: Zone, chain: Zone[]): boolean => {
    if (n.id === id) {
      cover = [...chain].reverse().find((a) => a.front.type !== 'none' && !isInnerFront(a.front)) ?? null;
      return true;
    }
    return !!n.split?.children.some((c) => walk(c, [...chain, n]));
  };
  walk(root, []);
  const cz = cover as Zone | null;
  if (cz) return { kind: cz.front.type === 'drawers' || cz.front.type === 'sliding' ? 'none' : (cz.front.type as SketchFront), drawers: 0, coveredBy: cz.id };
  return { kind: 'none', drawers: 0, coveredBy: null };
}

/** A zóna egyetlen rekesszé: a belső felosztás megszűnik (a takaró front, ill. a fiókok száma marad). */
function collapse(z: Zone): Zone {
  if (!z.split) return z;
  if (isDrawerStack(z)) return { ...z, split: undefined, shelves: 0, shelfPositions: undefined, front: { type: 'drawers', count: z.split.children.length, ...(isInnerStack(z) ? { inner: true } : {}) } };
  return { ...z, split: undefined, shelves: 0, shelfPositions: undefined };
}

function pathTo(root: Zone, id: string): Zone[] {
  if (root.id === id) return [root];
  for (const c of root.split?.children ?? []) {
    const p = pathTo(c, id);
    if (p.length) return [root, ...p];
  }
  return [];
}

/**
 * A kijelölt rekeszek összevonása egy rekesszé. Csak egymás melletti (összefüggő) részek vonhatók
 * össze; a köztük lévő lapok és a bennük lévő további felosztások megszűnnek.
 * Visszaadja az új fát és az összevont rekesz azonosítóját, vagy az okát, ha nem lehet.
 */
export function mergeCells(root: Zone, ids: string[], t: number): { root: Zone; id: string | null; reason?: string } {
  const uniq = [...new Set(ids)];
  if (uniq.length < 2) return { root, id: null, reason: 'Legalább két rekeszt jelölj ki.' };
  const paths = uniq.map((id) => pathTo(root, id));
  if (paths.some((p) => !p.length)) return { root, id: null };
  // legmélyebb közös felmenő
  let depth = 0;
  while (paths.every((p) => p.length > depth + 1 && p[depth].id === paths[0][depth].id)) depth++;
  const lca = paths[0][depth - 1];
  if (!lca || !lca.split) return { root, id: null };
  // A teljes zóna ki van jelölve: egy rekesszé válik.
  const want = new Set(uniq);
  const under = cellIdsUnder(lca);
  if (under.every((id) => want.has(id)) && under.length === want.size) {
    return { root: mapZone(root, lca.id, collapse), id: lca.id };
  }
  const kids = lca.split.children;
  const touched = [...new Set(paths.map((p) => p[depth].id))];
  // minden érintett részt teljesen ki kell jelölni
  for (const kid of kids.filter((k) => touched.includes(k.id))) {
    if (!cellIdsUnder(kid).every((id) => want.has(id))) return { root, id: null, reason: 'Csak teljes, egymás melletti rekeszek vonhatók össze.' };
  }
  const idx = touched.map((id) => kids.findIndex((k) => k.id === id)).sort((a, b) => a - b);
  for (let k = 1; k < idx.length; k++) if (idx[k] !== idx[k - 1] + 1) return { root, id: null, reason: 'A rekeszek nem szomszédosak: csak egymás melletti rekeszek vonhatók össze.' };
  const flat: Zone = { ...lca, split: { ...lca.split, children: kids.map((k) => (touched.includes(k.id) ? collapse(k) : k)) } };
  const merged = mergeZoneParts(flat, touched, t);
  const firstId = kids[idx[0]].id;
  const next = mapZone(root, lca.id, () => merged);
  return { root: next, id: merged.split ? firstId : merged.id };
}
