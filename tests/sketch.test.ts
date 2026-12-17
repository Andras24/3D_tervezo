import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { applyFront, cellFront, coveringZone, drawBoard, mergeCells, previewBoard, setCellShelves, sketchCells } from '../src/model/sketch';
import { isDrawerStack } from '../src/model/zones';

const M = DEFAULT_MATERIALS;
const geo = (c: ReturnType<typeof newCabinet>) => buildCabinet(c, M);

describe('elölnézeti rajzoló', () => {
  it('egy üres korpusz egy cella', () => {
    const c = newCabinet({ width: 1000, height: 2000, root: newZone() });
    const cells = sketchCells(c.root, geo(c).zones);
    expect(cells).toHaveLength(1);
  });

  it('vízszintes vonal fix polcot rajzol, a két rész mérete pontos', () => {
    const c = newCabinet({ width: 1000, height: 2000, root: newZone() });
    const g = geo(c);
    const [cell] = sketchCells(c.root, g.zones);
    const at = cell.box.y0 + 600 + 9;
    const p = previewBoard(cell, 'h', at, 18);
    expect(p.ok).toBe(true);
    expect(p.first).toBe(600);
    c.root = drawBoard(c.root, cell, 'h', at, 18);
    const g2 = geo(c);
    expect(sketchCells(c.root, g2.zones)).toHaveLength(2);
    expect(g2.panels.filter((x) => x.role === 'fixed-shelf')).toHaveLength(1);
    expect(g2.warnings).toEqual([]);
  });

  it('polc rajzolásakor az állítható polcok száma a részhez igazodik (nincs apró nyílás)', () => {
    const c = newCabinet({ width: 800, height: 2000, root: { ...newZone(), shelves: 5 } });
    const [cell] = sketchCells(c.root, geo(c).zones);
    c.root = drawBoard(c.root, cell, 'h', cell.box.y1 - 300, 18);
    const g = geo(c);
    expect(g.warnings).toEqual([]);
    expect(c.root.split!.children[1].shelves).toBe(0);
  });

  it('a szélhez túl közeli vonal piros, nem rajzol', () => {
    const c = newCabinet({ width: 1000, height: 2000, root: newZone() });
    const [cell] = sketchCells(c.root, geo(c).zones);
    const p = previewBoard(cell, 'v', cell.box.x0 + 15, 18);
    expect(p.ok).toBe(false);
    expect(drawBoard(c.root, cell, 'v', cell.box.x0 + 15, 18)).toBe(c.root);
  });

  it('két szomszédos cellára közös ajtó kerül, egyre külön', () => {
    const c = newCabinet({ width: 1000, height: 2000, root: newZone() });
    const [cell] = sketchCells(c.root, geo(c).zones);
    c.root = drawBoard(c.root, cell, 'v', (cell.box.x0 + cell.box.x1) / 2, 18);
    const cells = sketchCells(c.root, geo(c).zones);
    const ids = cells.map((x) => x.zoneId);
    expect(coveringZone(c.root, ids)?.id).toBe(c.root.id);
    const both = applyFront(c.root, ids, 'door-double');
    expect(both.front.type).toBe('door-double');
    expect(cellFront(both, ids[0]).coveredBy).toBe(c.root.id);
    // utána az egyik cellára fiók: a közös ajtó megszűnik
    const mixed = applyFront(both, [ids[0]], 'drawers', 3);
    expect(mixed.front.type).toBe('none');
    const left = mixed.split!.children[0];
    expect(isDrawerStack(left)).toBe(true);
    expect(cellFront(mixed, left.id)).toMatchObject({ kind: 'drawers', drawers: 3 });
    expect(buildCabinet({ ...c, root: mixed }, M).panels.filter((p) => p.role === 'drawer-front')).toHaveLength(3);
  });

  it('a fiókoszlop egy cella, ajtóra cserélve a fiókok megszűnnek', () => {
    const c = newCabinet({ root: newZone() });
    let root = applyFront(c.root, [c.root.id], 'drawers', 4);
    const cells = sketchCells(root, buildCabinet({ ...c, root }, M).zones);
    expect(cells).toHaveLength(1);
    expect(cells[0].drawerStack).toBe(true);
    expect(previewBoard(cells[0], 'h', 300, 18).ok).toBe(false);
    root = applyFront(root, [cells[0].zoneId], 'door-left');
    expect(root.split).toBeUndefined();
    expect(root.front.type).toBe('door-left');
  });

  it('polcszám a kijelölt cellákban', () => {
    const c = newCabinet({ root: newZone() });
    const root = setCellShelves(c.root, [c.root.id], 3);
    expect(root.shelves).toBe(3);
  });

  it('két rekesz összevonása, a többi marad', () => {
    const c = newCabinet({ width: 1200, height: 2000, root: newZone() });
    const [cell] = sketchCells(c.root, geo(c).zones);
    c.root = drawBoard(c.root, cell, 'v', cell.box.x0 + 400, 18);
    let cells = sketchCells(c.root, geo(c).zones);
    // a jobb oldali részbe még egy válaszfal: 3 rekesz egymás mellett (beágyazva)
    c.root = drawBoard(c.root, cells[1], 'v', cells[1].box.x0 + 380, 18);
    cells = sketchCells(c.root, geo(c).zones);
    expect(cells).toHaveLength(3);
    const r = mergeCells(c.root, [cells[1].zoneId, cells[2].zoneId], 18);
    expect(r.id).toBeTruthy();
    const after = sketchCells(r.root, buildCabinet({ ...c, root: r.root }, M).zones);
    expect(after).toHaveLength(2);
    expect(buildCabinet({ ...c, root: r.root }, M).warnings).toEqual([]);
    // mind: egy rekesz lesz
    const all = mergeCells(r.root, after.map((x) => x.zoneId), 18);
    expect(all.root.split).toBeUndefined();
  });

  it('nem szomszédos rekeszek nem vonhatók össze', () => {
    const c = newCabinet({ width: 1200, height: 2000, root: newZone() });
    const [cell] = sketchCells(c.root, geo(c).zones);
    c.root = drawBoard(c.root, cell, 'h', cell.box.y0 + 600, 18);
    let cells = sketchCells(c.root, geo(c).zones);
    c.root = drawBoard(c.root, cells[1], 'h', cells[1].box.y0 + 600, 18);
    cells = sketchCells(c.root, geo(c).zones);
    // alsó (0) és a legfelső (2) nem szomszédos
    const bottom = cells.find((x) => x.box.y0 === Math.min(...cells.map((q) => q.box.y0)))!;
    const top = cells.find((x) => x.box.y1 === Math.max(...cells.map((q) => q.box.y1)))!;
    const r = mergeCells(c.root, [bottom.zoneId, top.zoneId], 18);
    expect(r.id).toBeNull();
    expect(r.reason).toBeTruthy();
  });
});
