import { describe, expect, it } from 'vitest';
import { buildCutList, cutSize, estimateSheets } from '../src/model/cutlist';
import { DEFAULT_MATERIALS, newCabinet } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import type { PanelShape } from '../src/model/types';

const M = DEFAULT_MATERIALS;
const edge2 = M.find((m) => m.id === 'abs-feher-2')!;

describe('szabásjegyzék', () => {
  it('a szabási méret levonja az élzáró vastagságát', () => {
    const door = buildCabinet(newCabinet(), M).panels.find((p) => p.role === 'door')!;
    const { cutLength, cutWidth } = cutSize(door, edge2);
    expect(cutLength).toBeCloseTo(door.length - door.edgesW * 2, 1);
    expect(cutWidth).toBeCloseTo(door.width - door.edgesL * 2, 1);
  });

  it('az élzárt oldalak fizikailag is megvannak (ajtó: mind a négy éle)', () => {
    const door = buildCabinet(newCabinet(), M).panels.find((p) => p.role === 'door')!;
    expect(door.bandedEdges).toHaveLength(4);
    expect(door.bandedEdges?.sort()).toEqual(['bottom', 'left', 'right', 'top']);
    expect(door.edgesL + door.edgesW).toBe(4);
  });

  it('polcnál csak az elülső él zárt', () => {
    const shelf = buildCabinet(newCabinet(), M).panels.find((p) => p.role === 'shelf')!;
    expect(shelf.bandedEdges).toEqual(['front']);
  });

  it('alakos lap területe a kivágással csökken', () => {
    const c = newCabinet();
    c.root = { ...c.root, front: { type: 'door-left', count: 0 } };
    const door = buildCabinet(c, M).panels.find((p) => p.role === 'door')!;
    const shape: PanelShape = {
      baseU: door.length,
      baseV: door.width,
      outline: null,
      cutouts: [{ id: 'k1', type: 'rect', x: 100, y: 100, w: 200, h: 100, r: 0 }],
    };
    const c2 = { ...c, shapes: { [door.key]: shape } };
    const sum = buildCutList({ version: 1, id: 'p', name: 't', room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true }, cabinets: [c2], updatedAt: '' }, M);
    const row = sum.rows.find((r) => r.name === 'Ajtó')!;
    expect(row.shape).toContain('kivágás');
    expect(row.area).toBeCloseTo((door.length * door.width - 200 * 100) / 1e6, 4);
  });

  it('a terv anyagkódja és erezete megjelenik a sorban', () => {
    const c = newCabinet();
    const sum = buildCutList(
      { version: 1, id: 'p', name: 't', room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true }, cabinets: [c], updatedAt: '' },
      M,
    );
    const front = sum.rows.find((r) => r.name === 'Ajtó')!;
    expect(front.grain).toBe(true); // a natúr tölgy erezett
    expect(front.materialName).toContain('tölgy');
  });

  it('táblaigény: a nagy lapok külön táblára kerülnek', () => {
    const one = estimateSheets([{ length: 2000, width: 1000, canRotate: true }], 2800, 2070);
    expect(one.sheets).toBe(1);
    const two = estimateSheets(
      [
        { length: 2770, width: 2050, canRotate: false },
        { length: 2770, width: 2050, canRotate: false },
      ],
      2800,
      2070,
    );
    expect(two.sheets).toBe(2);
  });

  it('táblaigény a tervben is megjelenik, ha van táblaméret', () => {
    const sum = buildCutList(
      { version: 1, id: 'p', name: 't', room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true }, cabinets: [newCabinet()], updatedAt: '' },
      M,
    );
    expect(sum.sheetCount).toBeGreaterThan(0);
    expect(sum.byMaterial.every((m) => m.sheets == null || m.sheets >= 0)).toBe(true);
    expect(sum.byMaterial.some((m) => m.yieldPct != null)).toBe(true);
  });
});
