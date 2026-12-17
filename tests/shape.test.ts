import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { buildCutList } from '../src/model/cutlist';
import { placement } from '../src/model/placement';
import { cutoutPoints, isShaped, nearestEdge, outlineFor, panelPlane, shapeWarnings } from '../src/model/shape';
import { splitZone, setZoneFront } from '../src/model/zones';

const M = DEFAULT_MATERIALS;

describe('polc / válaszfal berajzolása', () => {
  const z = { x0: 0, x1: 564, y0: 0, y1: 1047 };
  it('a két új rész mérete a lap vastagságával együtt kiadja a rekeszt', () => {
    const p = placement(z, 'h', 700, 18);
    expect(p.first + p.second + 18).toBe(1047);
    expect(p.first).toBe(691);
  });
  it('középre ugrik közel a felezéshez', () => {
    const p = placement(z, 'v', 285, 18);
    expect(p.centered).toBe(true);
    expect(p.first).toBe(p.second);
  });
  it('nem enged a rekesz széle mellé', () => {
    const p = placement(z, 'h', 3, 18);
    expect(p.first).toBeGreaterThanOrEqual(40);
  });
  it('a lerakott méret a geometriában is megjelenik', () => {
    const c = newCabinet({ height: 1200 });
    const box = buildCabinet(c, M).zones.find((q) => q.zoneId === c.root.id)!;
    const pl = placement(box, 'h', box.y0 + 400, 18);
    const sp = splitZone(c.root, 'h', 2, true);
    c.root = { ...sp, split: { ...sp.split!, sizes: [pl.first, null] } };
    const g = buildCabinet(c, M);
    const fixed = g.panels.find((p) => p.role === 'fixed-shelf')!;
    expect(fixed.center[1] - fixed.size[1] / 2 - box.y0).toBeCloseTo(pl.first, 0);
  });
});

describe('lapalak', () => {
  it('stabil lapkulcsok', () => {
    const c = newCabinet();
    const keys = buildCabinet(c, M).panels.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(`${c.root.id}:door:0`);
  });
  it('a sík tengelyei', () => {
    expect(panelPlane([18, 720, 560])).toMatchObject({ t: 0, U: 560, V: 720 });
    expect(panelPlane([564, 18, 557])).toMatchObject({ t: 1, U: 564, V: 557 });
    expect(panelPlane([597, 617, 18])).toMatchObject({ t: 2, U: 597, V: 617 });
  });
  it('a kontúr méretváltozáskor arányosan nyúlik', () => {
    const o = outlineFor({ baseU: 100, baseV: 200, outline: [[0, 0], [100, 0], [50, 200]], cutouts: [] }, 200, 200);
    expect(o).toEqual([[0, 0], [200, 0], [100, 200]]);
  });
  it('kivágások pontjai és figyelmeztetések', () => {
    const circle = cutoutPoints({ id: 'a', type: 'circle', x: 50, y: 50, w: 20, h: 20, r: 0 });
    expect(Math.max(...circle.map((p) => p[0]))).toBeCloseTo(60);
    const w = shapeWarnings({ baseU: 100, baseV: 100, outline: null, cutouts: [{ id: 'b', type: 'rect', x: 95, y: 50, w: 20, h: 20, r: 0 }] }, 100, 100);
    expect(w[0]).toMatch(/kilóg/);
    expect(nearestEdge([[0, 0], [100, 0], [100, 100], [0, 100]], 50, -3).index).toBe(1);
  });
  it('az alakos lap külön sor a szabásjegyzékben', () => {
    const c = newCabinet({ width: 1000 });
    c.root = splitZone(c.root, 'v', 2, true);
    c.root = setZoneFront(c.root, c.root.split!.children[0].id, (z) => ({ ...z, front: { type: 'door-left', count: 0 } }));
    c.root = setZoneFront(c.root, c.root.split!.children[1].id, (z) => ({ ...z, front: { type: 'door-right', count: 0 } }));
    const doors = buildCabinet(c, M).panels.filter((p) => p.role === 'door');
    expect(doors).toHaveLength(2);
    c.shapes = { [doors[0].key]: { baseU: 1, baseV: 1, outline: null, cutouts: [{ id: 'x', type: 'circle', x: 100, y: 100, w: 35, h: 35, r: 0 }] } };
    const shaped = buildCabinet(c, M).panels.find((p) => p.key === doors[0].key)!;
    expect(isShaped(shaped.shape)).toBe(true);
    const rows = buildCutList({ ...demo(), cabinets: [c] }, M).rows.filter((r) => r.name.startsWith('Ajtó'));
    expect(rows.some((r) => r.shape === '1 kivágás')).toBe(true);
  });
});

function demo() {
  // Minimális projekt a szabásjegyzékhez.
  return { version: 1, id: 'p', name: 'teszt', cabinets: [], updatedAt: '' } as never as Parameters<typeof buildCutList>[0];
}
