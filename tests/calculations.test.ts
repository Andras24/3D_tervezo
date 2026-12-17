import { describe, expect, it } from 'vitest';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, demoProject, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { childSizes, distributeSizes, legPositions, zoneFrontHeights, zoneOpenings } from '../src/model/geometry';
import {
  collectZoneIds,
  countLeaves,
  countShapesForZones,
  findParent,
  findZone,
  mapZone,
  mergeZoneParts,
  mirrorZone,
  moveZonePart,
  splitZone,
  transferShapesForMerge,
  transferShapesForSplit,
  zoneLabel,
  zonePath,
} from '../src/model/zones';
import { shapeArea, cutoutArea, signedArea, pointInPolygon } from '../src/model/shape';
import { normalizeProject, normalizeRoom, mergeOrphans, usedLibrary } from '../src/model/normalize';
import type { PanelShape } from '../src/model/types';
import { buildCutList, costTotals } from '../src/model/cutlist';
import { buildHardwareList, handleCenter } from '../src/model/hardware';
import { snapMove } from '../src/model/snap';


const M = DEFAULT_MATERIALS;
const H = DEFAULT_HARDWARE;

describe('zóna számítások', () => {
  it('moveZonePart: a rész a méretével együtt cserél helyet', () => {
    const z = splitZone(newZone(), 'v', 3, true);
    z.split!.sizes = [100, 200, 300];
    const out = moveZonePart(z, 1, -1);
    expect(out.split!.children.map((c) => c.id)).toEqual([
      z.split!.children[1].id,
      z.split!.children[0].id,
      z.split!.children[2].id,
    ]);
    expect(out.split!.sizes).toEqual([200, 100, 300]);
    // határon nem változik
    expect(moveZonePart(z, 0, -1)).toBe(z);
    expect(moveZonePart(z, 2, 1)).toBe(z);
  });

  it('transferShapesForMerge: a beolvadó részek alakjai az első részre kerülnek', () => {
    const shapes: Record<string, PanelShape> = {
      'a:door:0': { baseU: 1, baseV: 1, outline: null, cutouts: [] },
      'b:shelf:0': { baseU: 1, baseV: 1, outline: null, cutouts: [] },
      'c:door:0': { baseU: 1, baseV: 1, outline: null, cutouts: [] },
    };
    const { shapes: next, moved } = transferShapesForMerge(shapes, ['a', 'b'], 'a');
    expect(next['a:shelf:0']).toBeDefined();
    expect(next['b:shelf:0']).toBeUndefined();
    expect(moved).toBe(1);
    expect(next['a:door:0']).toBeDefined();
    expect(next['c:door:0']).toBeDefined();
    expect(transferShapesForMerge(undefined, ['a'], 'a').moved).toBe(0);
  });

  it('transferShapesForSplit: csak a szülő alakjai kerülnek át', () => {
    const shapes: Record<string, PanelShape> = {
      'z:door:0': { baseU: 1, baseV: 1, outline: null, cutouts: [] },
      'other:door:0': { baseU: 1, baseV: 1, outline: null, cutouts: [] },
    };
    const z = splitZone({ ...newZone(), id: 'z' } as any, 'v', 2, true);
    const r = transferShapesForSplit(shapes, 'z', z.split!.children);
    expect(r.moved).toBe(1);
    expect(r.shapes['other:door:0']).toBeDefined();
    expect(r.shapes['z:door:0']).toBeUndefined();
  });

  it('findZone / findParent / zonePath / mapZone', () => {
    const z = splitZone(newZone(), 'v', 2, true);
    const childId = z.split!.children[0].id;
    expect(findZone(z, childId)?.id).toBe(childId);
    expect(findParent(z, childId)?.id).toBe(z.id);
    expect(zonePath(z, childId).map((x) => x.id)).toEqual([z.id, childId]);
    const mapped = mapZone(z, childId, (c) => ({ ...c, shelves: 9 }));
    expect(findZone(mapped, childId)?.shelves).toBe(9);
    expect(findZone(z, childId)?.shelves).toBe(0);
  });

  it('countLeaves / mirrorZone / zoneLabel', () => {
    const z = splitZone(newZone(), 'v', 2, true);
    expect(countLeaves(z)).toBe(2);
    const d = newZone();
    d.front = { type: 'door-left', count: 0 };
    expect(mirrorZone(d).front.type).toBe('door-right');
    const m = mirrorZone(z);
    expect(m.split!.children.map((c) => c.id)).toEqual([...z.split!.children].reverse().map((c) => c.id));
    expect(zoneLabel(newZone())).toBe('üres, nyitott');
  });

  it('mergeZoneParts: szomszédos részek egybevonása', () => {
    const z = splitZone(newZone(), 'v', 3, true);
    z.split!.sizes = [300, 400, 500];
    const ids = z.split!.children.slice(0, 2).map((c) => c.id);
    const m = mergeZoneParts(z, ids, 18);
    expect(m.split!.children).toHaveLength(2);
    expect(m.split!.sizes[0]).toBe(300 + 400 + 18);
    const ids2 = [z.split!.children[0].id, z.split!.children[2].id];
    expect(mergeZoneParts(z, ids2, 18)).toBe(z);
    const z2 = splitZone(newZone(), 'v', 2, true);
    z2.split!.sizes = [300, 300];
    const all = z2.split!.children.map((c) => c.id);
    const m2 = mergeZoneParts(z2, all, 18);
    expect(m2.split).toBeUndefined();
  });

  it('collectZoneIds: az egész leszármazott ágat bejárja', () => {
    const z = splitZone(newZone(), 'v', 2, true);
    const child = z.split!.children[0];
    const sub = splitZone(child, 'h', 2, true);
    // replace child with split version
    z.split!.children[0] = sub;
    const ids = collectZoneIds(z);
    expect(ids).toContain(z.id);
    expect(ids).toContain(sub.id);
    expect(ids).toContain(sub.split!.children[0].id);
    expect(ids).toContain(sub.split!.children[1].id);
    expect(ids).toContain(z.split!.children[1].id);
  });

  it('countShapesForZones', () => {
    const shapes = { 'a:door:0': {} as PanelShape, 'b:shelf:0': {} as PanelShape, 'c:door:0': {} as PanelShape };
    expect(countShapesForZones(shapes, ['b', 'c'])).toBe(2);
    expect(countShapesForZones(undefined, ['b'])).toBe(0);
  });
});

describe('geometria számítások', () => {
  it('childSizes', () => {
    const z = splitZone(newZone(), 'h', 3, true);
    z.split!.sizes = [200, null, null];
    expect(childSizes(z, 1000, 18)).toEqual([200, 382, 382]);
  });

  it('distributeSizes', () => {
    expect(distributeSizes(1000, [200, null, null], 3, 36)).toEqual([200, 382, 382]);
    expect(distributeSizes(100, [10, 20], 2, 0)).toEqual([10, 90]);
  });

  it('zoneOpenings: polcok közötti nettó magasság', () => {
    const z = newZone();
    z.shelves = 2;
    const opens = zoneOpenings(z, 0, 1000, 18);
    expect(opens).toHaveLength(3);
    const sum = opens.reduce((s, o) => s + (o.y1 - o.y0), 0) + 2 * 18;
    expect(sum).toBeCloseTo(1000);
  });

  it('zoneFrontHeights', () => {
    const z = newZone();
    z.front = { type: 'drawers', count: 3, sizes: [100, null, null] };
    const box: any = { outer: { top: true, bottom: true }, y0: 0, y1: 600 };
    const c = { gaps: { top: 2, bottom: 2, sides: 2, between: 3 } } as any;
    const h = zoneFrontHeights(box, z, c);
    expect(h).toHaveLength(3);
    expect(h[0]).toBeCloseTo(100);
  });

  it('legPositions', () => {
    expect(legPositions(600, 500, 100, 0, 0)).toHaveLength(4);
    expect(legPositions(1200, 500, 100, 0, 0)).toHaveLength(6);
    expect(legPositions(600, 500, 0, 0, 0)).toHaveLength(0);
  });
});

describe('lapalak számítások', () => {
  it('shapeArea: téglalap és kivágás', () => {
    const shape: PanelShape = { baseU: 100, baseV: 100, outline: null, cutouts: [{ id: 'k', type: 'rect', x: 50, y: 50, w: 20, h: 20, r: 0 }] };
    expect(shapeArea(shape, 100, 100)).toBeCloseTo(10000 - 400);
    expect(shapeArea(undefined, 100, 100)).toBe(10000);
  });

  it('cutoutArea: kör', () => {
    expect(cutoutArea({ id: 'c', type: 'circle', x: 0, y: 0, w: 10, h: 10, r: 0 })).toBeCloseTo(Math.PI * 25);
  });

  it('signedArea és pointInPolygon', () => {
    const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(signedArea(sq)).toBe(100);
    expect(pointInPolygon(5, 5, sq)).toBe(true);
    expect(pointInPolygon(15, 5, sq)).toBe(false);
  });
});

describe('normalizálás', () => {
  it('normalizeRoom: régi tervből négy fal', () => {
    const r = normalizeRoom({ width: 3500, depth: 2800, height: 2700, floor: '#000', wall: '#fff', showWalls: true } as any);
    expect(r.walls).toHaveLength(4);
  });

  it('mergeOrphans', () => {
    const base = [{ id: 'a' }, { id: 'b' }];
    const snap = [{ id: 'b' }, { id: 'c' }];
    const out = mergeOrphans(base as any, snap as any);
    expect(out.map((x: any) => x.id)).toEqual(['a', 'b', 'c']);
    expect((out[2] as any).orphan).toBe(true);
  });

  it('usedLibrary: csak a használt anyagok', () => {
    const p = demoProject();
    const lib = usedLibrary(p, M, H);
    expect(lib.materials.length).toBeGreaterThan(0);
    expect(lib.hardware.length).toBeGreaterThan(0);
  });

  it('normalizeProject: szabálykészletek és anyagok pótlása', () => {
    const p = demoProject();
    const old = { ...p, ruleSets: undefined, defaultRuleSetId: undefined, cabinets: p.cabinets.map((c) => ({ ...c, ruleSetId: undefined, parts: undefined })) } as any;
    const n = normalizeProject(old, M, H);
    expect(n.ruleSets!.length).toBeGreaterThan(1);
    expect(n.cabinets[0].parts.back).toBe(true);
  });
});


describe('költség számítás', () => {
  it('costTotals: munkadíj és kerekítés', () => {
    const cut = buildCutList(demoProject(), M);
    const hw = buildHardwareList(demoProject(), M, H);
    const c = costTotals(cut, hw, { labourPercent: 10, rounding: 1000 });
    expect(c.labour).toBeCloseTo((c.boards + c.edges + c.hardware) * 0.1);
    expect(c.rounded % 1000).toBe(0);
    expect(c.total).toBeCloseTo(c.boards + c.edges + c.hardware + c.labour);
    // 0% munkadíj, nincs kerekítés
    const c2 = costTotals(cut, hw, { labourPercent: 0, rounding: 0 });
    expect(c2.labour).toBe(0);
    expect(c2.rounded).toBe(c2.total);
  });
});

describe('handleCenter', () => {
  it('ajtó: a nyitó él felől, alul', () => {
    const panel: any = { role: 'door', size: [600, 700, 18], hinge: 'left' };
    const c = handleCenter(panel);
    expect(c.u).toBe(550);
    expect(c.v).toBe(550);
  });
  it('jobb pántos ajtó', () => {
    const panel: any = { role: 'door', size: [600, 700, 18], hinge: 'right' };
    const c = handleCenter(panel);
    expect(c.u).toBe(50);
    expect(c.v).toBe(550);
  });
  it('felnyíló (top hinge)', () => {
    const panel: any = { role: 'door', size: [600, 400, 18], hinge: 'top' };
    const c = handleCenter(panel);
    expect(c.u).toBe(550);
    expect(c.v).toBe(40);
  });
  it('fiókelő: középen', () => {
    const panel: any = { role: 'drawer-front', size: [500, 200, 18] };
    const c = handleCenter(panel);
    expect(c.u).toBe(250);
    expect(c.v).toBe(100);
  });
});

describe('snap számítások', () => {
  it('snapMove: falhoz illesztés', () => {
    const b = newCabinet({ x: 700, z: 14 });
    const room = { width: 4000, depth: 3000, height: 2600, floor: '', wall: '', showWalls: true };
    const r = snapMove(b, 700, 14, [b], room as any, 60);
    expect(r.z).toBe(0);
  });
});
