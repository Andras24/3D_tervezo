import { HINGE_KIN_CODE, HINGE_KIN_FAMILY, HINGE_KIN_TABLES, type HingeKinTable } from './hingeKinematics';
import type { Hardware } from './types';

/**
 * A pánt valós nyitási pályája (a Blum CAD modelljeiből kiszámolt csuklómechanizmus, lásd
 * scripts/blum-cad/4_kinematika.py és src/model/hingeKinematics.ts).
 *
 * A rejtett (fészkes) pánt nem egy tengely körül forgatja az ajtót: a csuklókarok miatt az ajtó
 * nyitás közben el is mozdul. A 110°-os pántnál az ajtó közel marad a korpuszhoz, a 155°-os
 * (beugrás nélküli) pánt 90°-nál a korpuszoldal belső síkjáig viszi az ajtót, a 170°-os pánt pedig
 * messze előre és kifelé tolja – ezért keletkezik nagy hézag az ajtó és a korpusz között.
 *
 * Keret (a csésze kerete, mm): u az ajtó síkjában a pánt felőli él felé, w az ajtóra merőlegesen
 * előre (a korpuszból kifelé). A referenciapont a csésze közepe az ajtó belső síkján.
 */

export interface HingeMotion {
  /** A pánt névleges nyitásszöge (fok). */
  max: number;
  table: HingeKinTable;
  /** cad: a pánt saját CAD modelljéből; family: azonos szögű Blum pánt pályája (nincs saját modell). */
  src: 'cad' | 'family';
  /** A táblázat forrása (cikkszám). */
  ref: string;
}

export interface HingePose {
  /** Az ajtó elfordulása (fok). */
  theta: number;
  /** A csésze közepének elmozdulása (mm) a csésze keretében: u a pánt felőli él felé, w előre. */
  du: number;
  dw: number;
  /** A csuklókarok helyzete a csészéhez képest: [forgás y körül (rad), x, z eltolás mm a CAD tengelyein]. */
  links: [number, number, number][];
}

/** Nyitásszög a pánt nevéből (a szögpánt „+30°” jelölése nem nyitásszög). */
export function hingeNameAngle(name: string | undefined): number | undefined {
  const m = /(?<![+−–-])\b(\d{2,3})°/.exec(name ?? '');
  return m ? Number(m[1]) : undefined;
}

/** A pánt nyitási pályája: saját CAD tábla, különben az azonos (legközelebbi) szögű család táblája. */
export function hingeMotion(h?: Pick<Hardware, 'code' | 'name'> | null): HingeMotion {
  const code = h?.code?.replace(/^blum:/, '');
  const own = code ? HINGE_KIN_CODE[code] : undefined;
  if (own) {
    const table = HINGE_KIN_TABLES[own.t];
    return { max: table.max, table, src: 'cad', ref: code! };
  }
  const want = hingeNameAngle(h?.name) ?? 110;
  let best = HINGE_KIN_FAMILY[0];
  for (const f of HINGE_KIN_FAMILY) if (Math.abs(f.angle - want) < Math.abs(best.angle - want)) best = f;
  const table = HINGE_KIN_TABLES[HINGE_KIN_CODE[best.code].t];
  // A család pályája a saját névleges szögig (legfeljebb a család táblájának végéig).
  return { max: Math.min(want, table.max), table, src: 'family', ref: best.code };
}

/** A pánt csészéjének helye a CAD keretben (a GLB modell elhelyezéséhez), cikkszám szerint. */
export function hingeCupFrame(code: string): { x: number; z: number; tilt: number } | undefined {
  const c = HINGE_KIN_CODE[code.replace(/^blum:/, '')];
  return c ? { x: c.x, z: c.z, tilt: c.tilt } : undefined;
}

/** A pálya adott szögnél (fok), lineáris interpolációval a 2°-os minták között. */
export function hingeAt(m: HingeMotion, deg: number): HingePose {
  const s = m.table.s;
  const d = Math.max(0, Math.min(deg, m.max, s[s.length - 1][0]));
  let i = 0;
  while (i < s.length - 2 && s[i + 1][0] < d) i++;
  const a = s[i];
  const b = s[Math.min(i + 1, s.length - 1)];
  const k = b[0] > a[0] ? (d - a[0]) / (b[0] - a[0]) : 0;
  const L = (j: number) => a[j] + (b[j] - a[j]) * k;
  const links: [number, number, number][] = [];
  for (let l = 0; l < m.table.links; l++) links.push([L(3 + l * 3), L(4 + l * 3), L(5 + l * 3)]);
  return { theta: d, du: L(1), dw: L(2), links };
}

/**
 * Egy ajtópont helye nyitott állásban, oldalsó pántnál, az ajtó csukott helyzetének síkjában
 * (x jobbra, z előre, mm). `sign`: +1 jobb oldali, −1 bal oldali pánt; `cup`: a csésze közepe
 * (az ajtó belső síkján), `p`: a pont csukott állásban.
 */
export function doorPointAt(pose: HingePose, sign: number, cup: [number, number], p: [number, number]): [number, number] {
  const a = (sign * pose.theta * Math.PI) / 180;
  const x = p[0] - cup[0];
  const z = p[1] - cup[1];
  return [cup[0] + sign * pose.du + x * Math.cos(a) + z * Math.sin(a), cup[1] + pose.dw - x * Math.sin(a) + z * Math.cos(a)];
}

/** A csésze közepe a pánt felőli ajtóéltől (mm): 5 mm furattávolság + Ø35/2. */
export const CUP_FROM_EDGE = 22.5;

type P2 = [number, number];
function inPoly2(p: P2, poly: P2[]): boolean {
  let s = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) s = !s;
  }
  return s;
}
const cross2 = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segHit = (a: P2, b: P2, c: P2, d: P2) => cross2(a, b, c) * cross2(a, b, d) < 0 && cross2(c, d, a) * cross2(c, d, b) < 0;

/**
 * Metszi-e az ajtó a pánt felőli korpuszoldalt `deg` szögnél (a pánt CAD keretében: az oldal x 0…T,
 * a front síkja mögött; ráütődő ajtónál a front síkja az ajtó belső síkja, közézáródónál a külső).
 * `tol`: tűrés mm-ben.
 */
export function hingeDoorHitsSide(m: HingeMotion, deg: number, T: number, td: number, inset: boolean, tol = 0.5): boolean {
  const c = HINGE_KIN_CODE[m.ref];
  const cup: P2 = [c.x, c.z];
  const edge = c.x + CUP_FROM_EDGE;
  const pose = hingeAt(m, deg);
  const door = ([[edge, c.z], [edge, c.z + td], [edge - 600, c.z + td], [edge - 600, c.z]] as P2[]).map((q) => doorPointAt(pose, 1, cup, q));
  const front = (inset ? c.z + td : c.z) - tol;
  const side: P2[] = [[tol, front], [T - tol, front], [T - tol, front - 400], [tol, front - 400]];
  if (door.some((p) => inPoly2(p, side)) || side.some((p) => inPoly2(p, door))) return true;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (segHit(door[i], door[(i + 1) % 4], side[j], side[(j + 1) % 4])) return true;
  return false;
}

/**
 * A legnagyobb nyitásszög (fok, a névlegesig), amelynél az ajtó még nem ér a korpuszoldalba: a
 * 110°-os pántnál vastag ajtó és keskeny ráütődés mellett az ajtó külső éle a teljes nyitás
 * végén az oldal elejéhez ér – a 3D nézet itt megállítja, hogy az ajtó ne menjen bele.
 */
export function hingeClearAngle(m: HingeMotion, T: number, td: number, inset: boolean): number {
  let best = 0;
  for (let d = 1; d <= m.max; d += 1) {
    if (hingeDoorHitsSide(m, d, T, td, inset)) break;
    best = d;
  }
  return best >= m.max - 1 ? m.max : best;
}
