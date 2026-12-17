import { describe, expect, it } from 'vitest';
import { HINGE_KIN_CODE } from '../src/model/hingeKinematics';
import { CUP_FROM_EDGE, doorPointAt, hingeAt, hingeClearAngle, hingeMotion } from '../src/model/hingePath';

/**
 * A pánt valós nyitási pályája (Blum CAD-ből). Keret: a pánt CAD kerete (x = 0 a korpuszoldal belső
 * síkja, +x az oldalba; z előre), jobb oldali pánt (sign = +1). A korpusz eleje az ajtó belső síkján.
 */
type P = [number, number];
const pose = (code: string, deg: number) => hingeAt(hingeMotion({ code, name: '' }), deg);

/** Az ajtó sarkai (a pánt felőli él két sarka és a túlsó él) adott szögnél. */
function doorQuad(code: string, deg: number, td: number, width = 500): P[] {
  const c = HINGE_KIN_CODE[code];
  const cup: P = [c.x, c.z];
  const edge = c.x + CUP_FROM_EDGE;
  const ps = pose(code, deg);
  return ([[edge, c.z], [edge, c.z + td], [edge - width, c.z + td], [edge - width, c.z]] as P[]).map((q) => doorPointAt(ps, 1, cup, q));
}
function inPoly(p: P, poly: P[]): boolean {
  let s = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) s = !s;
  }
  return s;
}
/** Metszi-e az ajtó a korpuszoldalt (x 0…T, z a front síkja mögött), 0,5 mm tűréssel. */
function hitsSide(code: string, deg: number, T: number, td: number, inset: boolean): boolean {
  const c = HINGE_KIN_CODE[code];
  const front = (inset ? c.z + td : c.z) - 0.6;
  const side: P[] = [[0.6, front], [T - 0.6, front], [T - 0.6, front - 400], [0.6, front - 400]];
  const door = doorQuad(code, deg, td);
  const edges = (poly: P[]) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]] as [P, P]);
  const cross = (a: P, b: P, c2: P) => (b[0] - a[0]) * (c2[1] - a[1]) - (b[1] - a[1]) * (c2[0] - a[0]);
  const segHit = ([a, b]: [P, P], [c2, d]: [P, P]) => cross(a, b, c2) * cross(a, b, d) < 0 && cross(c2, d, a) * cross(c2, d, b) < 0;
  return door.some((p) => inPoly(p, side)) || side.some((p) => inPoly(p, door)) || edges(door).some((e) => edges(side).some((f) => segHit(e, f)));
}
/** Hézag (mm) a korpusz eleje és az ajtó pánt felőli éle között, adott szögnél. */
function gap(code: string, deg: number, td = 19): number {
  const c = HINGE_KIN_CODE[code];
  return Math.min(...doorQuad(code, deg, td).slice(0, 2).map((p) => p[1])) - c.z;
}

describe('Pánt valós nyitási pályája (CAD-ből)', () => {
  it('0°-nál a csukott helyzet, a névleges nyitásszög', () => {
    for (const [code, max] of [['71B3550', 110], ['71B7550', 155], ['71T6550', 170], ['71B9550', 95], ['91M2550', 100]] as const) {
      const m = hingeMotion({ code, name: '' });
      expect(m.src).toBe('cad');
      expect(m.max).toBe(max);
      const p0 = hingeAt(m, 0);
      expect(Math.abs(p0.du) + Math.abs(p0.dw)).toBeLessThan(0.01);
      for (const l of p0.links) expect(Math.abs(l[0]) + Math.abs(l[1]) + Math.abs(l[2])).toBeLessThan(0.05);
    }
  });
  it('a szög monoton nő, a pálya folytonos', () => {
    for (const code of Object.keys(HINGE_KIN_CODE)) {
      const m = hingeMotion({ code, name: '' });
      let prev = hingeAt(m, 0);
      for (let d = 1; d <= m.max; d += 1) {
        const p = hingeAt(m, d);
        expect(p.theta).toBeGreaterThan(prev.theta);
        expect(Math.hypot(p.du - prev.du, p.dw - prev.dw)).toBeLessThan(2.5);
        prev = p;
      }
    }
  });
  it('az ajtó egyik szögnél sem metszi a korpuszoldalt (18/19 mm oldal és ajtó)', () => {
    const cases: [string, boolean][] = [['71B3550', false], ['71T3550', false], ['71B7550', false], ['71T6550', false], ['71B9550', false], ['91M2550', false], ['71B3650', false], ['71B3750', true], ['71B9750', true]];
    for (const [code, inset] of cases)
      for (const T of [18, 19])
        for (const td of [18, 19]) {
          const m = hingeMotion({ code, name: '' });
          // A nézet a korpuszoldalig nyit (hingeClearAngle); a 155° / 170°-os pánt a teljes szögig.
          const lim = hingeClearAngle(m, T, td, inset);
          if (m.max >= 155) expect(lim).toBe(m.max);
          expect(lim).toBeGreaterThanOrEqual(Math.min(m.max, 95));
          for (let d = 0; d <= lim; d += 1) expect(hitsSide(code, d, T, td, inset), `${code} ${d}° oldal ${T} ajtó ${td}`).toBe(false);
        }
  });
  it('a 170°-os pánt 90°-nál jóval messzebb viszi az ajtót a korpusztól, mint a 110°-os', () => {
    expect(gap('71T6550', 90)).toBeGreaterThan(gap('71B3550', 90) + 10);
    expect(gap('71B3550', 90)).toBeLessThan(8);
  });
  it('a 155°-os beugrás nélküli pánt 90°-nál nem lóg be a nyílásba', () => {
    const q = doorQuad('71B7550', 90, 19);
    // a pánt felőli él belső sarka nem lehet a korpuszoldal belső síkján (x = 0) belül
    expect(Math.min(q[0][0], q[1][0])).toBeGreaterThan(-1);
  });
  it('család: saját CAD nélküli pánt a névleges szöge szerinti pályát kapja', () => {
    expect(hingeMotion({ code: 'X', name: 'Pánt 170°' }).ref).toBe('71T6550');
    expect(hingeMotion({ code: 'X', name: 'Pánt 110°' }).src).toBe('family');
  });
});
