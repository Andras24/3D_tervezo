import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { drawerStack, isDrawerStack, splitZone } from '../src/model/zones';

describe('fiókoszlop és nyitott felosztás', () => {
  it('a fiókok külön részek, lap nélkül, a frontok között csak a hézag', () => {
    const c = newCabinet();
    c.root = drawerStack(newZone(), 3);
    expect(isDrawerStack(c.root)).toBe(true);
    const g = buildCabinet(c, DEFAULT_MATERIALS);
    expect(g.panels.filter((p) => p.role === 'fixed-shelf').length).toBe(0);
    const fr = g.panels.filter((p) => p.role === 'drawer-front').sort((a, b) => a.center[1] - b.center[1]);
    expect(fr.length).toBe(3);
    const gap = c.construction.gaps.between;
    for (let i = 1; i < 3; i++) {
      const lo = fr[i - 1].center[1] + fr[i - 1].size[1] / 2;
      const hi = fr[i].center[1] - fr[i].size[1] / 2;
      expect(Math.round((hi - lo) * 10) / 10).toBe(gap);
    }
    expect(new Set(fr.map((p) => p.zoneId)).size).toBe(3);
  });
  it('a darabszám változtatása megtartja a meglévő fiókokat', () => {
    const z = drawerStack(newZone(), 2);
    const z3 = drawerStack(z, 3);
    expect(z3.split!.children[0].id).toBe(z.split!.children[0].id);
    expect(z3.split!.children.length).toBe(3);
  });
  it('alap felosztás lap nélkül, kérésre válaszfallal', () => {
    const c = newCabinet();
    c.root = splitZone(newZone(), 'v', 2);
    expect(buildCabinet(c, DEFAULT_MATERIALS).panels.filter((p) => p.role === 'divider').length).toBe(0);
    c.root = splitZone(newZone(), 'v', 2, true);
    expect(buildCabinet(c, DEFAULT_MATERIALS).panels.filter((p) => p.role === 'divider').length).toBe(1);
  });
});
