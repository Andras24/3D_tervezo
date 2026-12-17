import { describe, expect, it } from 'vitest';
import { defaultHandlePlace, handleLayout } from '../src/model/handle';

const drill = [
  { x: -64, y: 0, d: 5, depth: 25 },
  { x: 64, y: 0, d: 5, depth: 25 },
];
describe('fogantyú elhelyezése', () => {
  it('fiók: alapból középen, vízszintes', () => {
    const l = handleLayout({ role: 'drawer-front', size: [596, 300, 18] } as never, defaultHandlePlace('drawer'), drill);
    expect(l.vertical).toBe(false);
    expect([l.u, l.v]).toEqual([298, 150]);
    expect(l.holes.map((h) => h.u)).toEqual([234, 362]);
  });
  it('bal pántos ajtó: függőleges, nyitó oldalon 50 mm, felülről 100 mm a széléig', () => {
    const p = { ...defaultHandlePlace('door'), vFrom: 'top' as const, vDist: 100, vRef: 'edge' as const };
    const l = handleLayout({ role: 'door', hinge: 'left', size: [600, 700, 18] } as never, p, drill);
    expect(l.vertical).toBe(true);
    expect(l.u).toBe(550);
    expect(l.v).toBe(700 - 100 - l.length / 2);
    expect(l.holes.map((h) => h.v).sort()).toEqual([l.v - 64, l.v + 64].sort());
  });
  it('furattáv felülírása', () => {
    const l = handleLayout({ role: 'drawer-front', size: [596, 300, 18] } as never, { ...defaultHandlePlace('drawer'), spacing: 320 }, drill);
    expect(l.spacing).toBe(320);
    expect(l.length).toBe(356);
  });
});
