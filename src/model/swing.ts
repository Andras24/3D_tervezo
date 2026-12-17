import { inPoly, roomPolygons } from './snap';
import type { Pt } from './walls';
import type { Cabinet, Panel, Room } from './types';

/**
 * Nyitás a helyiség falaiig: az ajtó szabad éle, illetve a fiókelő nem mehet át a falon. A
 * számítás alaprajzban (x, z) történik, a szekrény elforgatásával, a helyiség körvonalán belül.
 */

/** Szekrény-helyi pont (x jobbra, z előre, mm) a helyiség koordinátáiban. */
function toWorld(cab: Pick<Cabinet, 'x' | 'z' | 'rotation'>, a: number, b: number): Pt {
  const rot = (-cab.rotation * Math.PI) / 180;
  return { x: cab.x + a * Math.cos(rot) + b * Math.sin(rot), z: cab.z - a * Math.sin(rot) + b * Math.cos(rot) };
}

const inside = (p: Pt, polys: Pt[][]) => !polys.length || polys.some((poly) => inPoly(p, poly, 0.5));

/**
 * Az ajtó legnagyobb nyitásszöge (fok) a `want` szögig, amíg a szabad éle (és az ajtó lapja) a
 * helyiségben marad. Felső pántos (bukó) ajtónál nem korlátoz.
 */
export function doorMaxAngle(cab: Cabinet, p: Panel, want: number, room: Room | null): number {
  if (p.hinge !== 'left' && p.hinge !== 'right') return want;
  const polys = roomPolygons(room);
  if (!polys.length) return want;
  const [cx, , cz] = p.center;
  const [sx, , sz] = p.size;
  const sign = p.hinge === 'right' ? 1 : -1;
  const px = cx + (sign * sx) / 2;
  const pz = cz - sz / 2;
  // Az ajtó pontjai a forgáspont körül (csukott állás): a szabad él és két köztes pont, elöl-hátul.
  const pts: [number, number][] = [];
  for (const f of [0.5, 0.8, 1]) for (const t of [0, sz]) pts.push([-sign * sx * f, t]);
  const ok = (deg: number) => {
    const th = sign * ((deg * Math.PI) / 180);
    return pts.every(([x, z]) => inside(toWorld(cab, px + x * Math.cos(th) + z * Math.sin(th), pz - x * Math.sin(th) + z * Math.cos(th)), polys));
  };
  if (!ok(0)) return want; // már csukva is kint van: nem korlátozunk
  let best = 0;
  for (let d = 2; d <= want; d += 2) {
    if (!ok(d)) break;
    best = d;
  }
  return best >= want - 2 ? want : best;
}

/** A fiók legnagyobb kihúzása (mm) a `want` távolságig, amíg a fiókelő a helyiségben marad. */
export function drawerMaxTravel(cab: Cabinet, front: Panel, want: number, room: Room | null): number {
  const polys = roomPolygons(room);
  if (!polys.length) return want;
  const [cx, , cz] = front.center;
  const [sx, , sz] = front.size;
  const zf = cz + sz / 2;
  const ok = (d: number) => [cx - sx / 2, cx, cx + sx / 2].every((x) => inside(toWorld(cab, x, zf + d), polys));
  if (!ok(0)) return want;
  if (ok(want)) return want;
  let lo = 0;
  let hi = want;
  for (let i = 0; i < 16; i++) {
    const m = (lo + hi) / 2;
    if (ok(m)) lo = m;
    else hi = m;
  }
  return Math.max(0, lo - 2);
}
