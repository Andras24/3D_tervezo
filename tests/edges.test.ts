import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { buildCutList } from '../src/model/cutlist';

describe('élzárás laponként', () => {
  it('kézi élzárás felülírja az alap szabályt és a szabási méretet', () => {
    const c = newCabinet();
    const side0 = buildCabinet(c, DEFAULT_MATERIALS).panels.find((p) => p.role === 'side')!;
    expect(side0.edgeSides).toBeDefined();
    const all = [...side0.edgeSides!.l, ...side0.edgeSides!.w];
    const c2 = { ...c, edges: { [side0.key]: all } };
    const side = buildCabinet(c2, DEFAULT_MATERIALS).panels.find((p) => p.key === side0.key)!;
    expect(side.edgesCustom).toBe(true);
    expect(side.edgesL + side.edgesW).toBe(4);
    const c3 = { ...c, edges: { [side0.key]: [] } };
    const bare = buildCabinet(c3, DEFAULT_MATERIALS).panels.find((p) => p.key === side0.key)!;
    expect(bare.edgesL + bare.edgesW).toBe(0);
    const cut = buildCutList({ ...({} as never), name: 't', cabinets: [c2] } as never, DEFAULT_MATERIALS);
    expect(cut.rows.some((r) => r.bandedSides.length === 4)).toBe(true);
  });
});
