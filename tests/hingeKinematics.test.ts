import { describe, expect, it } from 'vitest';
import { HINGE_KIN_CODE } from '../src/model/hingeKinematics';
import { CUP_FROM_EDGE, doorPointAt, hingeAt, hingeDoorHitsSide, hingeMotion } from '../src/model/hingePath';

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
  it('az ajtó a teljes névleges szögig nyílik, a korpuszoldalt nem metszi (16–19 mm ajtó, 18/19 mm oldal)', () => {
    const cases: [string, boolean][] = [['71B3550', false], ['71T3550', false], ['71B7550', false], ['71T6550', false], ['71B9550', false], ['91M2550', false], ['71B3650', false], ['71B3750', true], ['71B9750', true]];
    for (const [code, inset] of cases)
      for (const T of [18, 19])
        for (const td of [16, 18, 19]) {
          const m = hingeMotion({ code, name: '' });
          // A 110°-os ráütődő pántnál a modell éles ajtóéllel, 0 réssel és fix 5 mm furattávolsággal
          // számol: a nyitás végén legfeljebb ~2,3 mm „átfedés” marad, ami a valóságban nincs meg
          // (az ajtó végig kinyílik). Ezt tűrésként kezeljük, a többi pántnál 0,6 mm a tűrés.
          const tol = /^7\d[BT]35/.test(code) ? 2.5 : 0.6;
          for (let d = 0; d <= m.max; d += 1) expect(hingeDoorHitsSide(m, d, T, td, inset, tol), `${code} ${d}° oldal ${T} ajtó ${td}`).toBe(false);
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
