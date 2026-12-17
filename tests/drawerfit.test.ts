import { describe, expect, it } from 'vitest';
import { BLUM_HARDWARE } from '../src/model/blumCatalog';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, defaultHardwareChoice, newCabinet, newZone } from '../src/model/defaults';
import { backBehindBottom, buildCabinet } from '../src/model/geometry';

const H = [...DEFAULT_HARDWARE, ...BLUM_HARDWARE];

/** 600 × 720 × 560-as korpusz egy fiókkal, a megadott fiókrendszerrel. */
function geo(slide: string) {
  const cab = newCabinet({ root: { ...newZone(), front: { type: 'drawers', count: 1 } }, hardware: { ...defaultHardwareChoice(H), slide } });
  return { cab, g: buildCabinet(cab, DEFAULT_MATERIALS, H) };
}
const zr = (p: { center: number[]; size: number[] }) => [p.center[2] - p.size[2] / 2, p.center[2] + p.size[2] / 2];

describe('Fiókdoboz illesztése a fronthoz', () => {
  for (const id of ['blum:tandembox-antaro-M', 'blum:tandembox-antaro-D', 'blum:legrabox-M', 'blum:legrabox-M-korlat', 'blum:merivobox-M', 'blum:metabox-M']) {
    it(`${id}: a fenék a front hátsó síkjáig ér, a hátfal a fenék végénél`, () => {
      const { cab, g } = geo(id);
      const sys = H.find((h) => h.id === id)!.drawer!;
      const front = g.panels.find((p) => p.role === 'drawer-front')!;
      const bottom = g.panels.find((p) => p.role === 'drawer-bottom')!;
      const back = g.panels.find((p) => p.role === 'drawer-back')!;
      const [, fz1] = zr(bottom);
      expect(fz1).toBeCloseTo(zr(front)[0], 5); // nincs rés a fenék és a front között
      expect(zr(front)[0]).toBe(cab.depth);
      const [bk0, bk1] = zr(back);
      const [b0] = zr(bottom);
      if (backBehindBottom(sys)) expect(bk1).toBeCloseTo(b0, 5);
      else expect(bk0).toBeCloseTo(b0, 5);
      // A választott NL nem változott: NL + 3 ≤ belső mélység.
      const nl = g.drawers[0].nl;
      expect(fz1 - nl).toBeGreaterThanOrEqual(0);
      // TANDEMBOX antaro: a hátfal hátsó síkja 8 mm-rel a káva vége előtt (NL − 24 + 16).
      if (id.includes('antaro')) expect(bk0 - (fz1 - nl)).toBeCloseTo(8, 5);
    });
  }
});
