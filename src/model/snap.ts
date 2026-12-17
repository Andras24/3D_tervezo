import type { Cabinet, Room } from './types';
import { wallInward, wallLoops, type Pt } from './walls';

/** A szekrény alaprajzi befoglalója a saját origójához (bal-hátsó sarok) képest, elforgatással (mm). */
export function footprint(c: Pick<Cabinet, 'width' | 'depth' | 'rotation'>): { x0: number; x1: number; z0: number; z1: number } {
  const rot = (-c.rotation * Math.PI) / 180;
  const xs: number[] = [];
  const zs: number[] = [];
  for (const [x, z] of [
    [0, 0],
    [c.width, 0],
    [0, c.depth],
    [c.width, c.depth],
  ]) {
    xs.push(Math.round(x * Math.cos(rot) + z * Math.sin(rot)));
    zs.push(Math.round(-x * Math.sin(rot) + z * Math.cos(rot)));
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

export interface SnapResult {
  x: number;
  z: number;
  /** Illesztési vezetővonalak: x = állandó x-nél futó vonal, z = állandó z-nél futó vonal (mm). */
  guides: { x: number[]; z: number[] };
  /** Mihez illesztett (a felirathoz). */
  hits: string[];
}

/**
 * Mágneses illesztés mozgatáskor: ha a szekrény éle `threshold` mm-en belül van egy másik
 * szekrény élétől vagy a faltól, odaugrik. A két tengely külön illeszkedik.
 */
export function snapMove(cab: Cabinet, x: number, z: number, others: Cabinet[], room: Room | null, threshold = 60): SnapResult {
  const f = footprint(cab);
  let bestX: { d: number; at: number; label: string } | null = null;
  let bestZ: { d: number; at: number; label: string } | null = null;
  const tryX = (edge: number, target: number, label: string) => {
    const d = target - edge;
    if (Math.abs(d) <= threshold && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, at: target, label };
  };
  const tryZ = (edge: number, target: number, label: string) => {
    const d = target - edge;
    if (Math.abs(d) <= threshold && (!bestZ || Math.abs(d) < Math.abs(bestZ.d))) bestZ = { d, at: target, label };
  };
  const mx0 = x + f.x0;
  const mx1 = x + f.x1;
  const mz0 = z + f.z0;
  const mz1 = z + f.z1;
  if (room?.walls?.length) {
    // Tengelyirányú falak belső síkjához illeszt (ferde falhoz nem), ha a szekrény a fal hossza mentén van.
    for (const w of room.walls) {
      const n = wallInward(w);
      const name = w.name.toLowerCase();
      if (Math.abs(n.x) < 0.01 && Math.abs(Math.abs(n.z) - 1) < 0.01) {
        const a = Math.min(w.x1, w.x2) - 300;
        const b = Math.max(w.x1, w.x2) + 300;
        if (mx1 < a || mx0 > b) continue;
        if (n.z > 0) tryZ(mz0, w.z1, name);
        else tryZ(mz1, w.z1, name);
      } else if (Math.abs(n.z) < 0.01 && Math.abs(Math.abs(n.x) - 1) < 0.01) {
        const a = Math.min(w.z1, w.z2) - 300;
        const b = Math.max(w.z1, w.z2) + 300;
        if (mz1 < a || mz0 > b) continue;
        if (n.x > 0) tryX(mx0, w.x1, name);
        else tryX(mx1, w.x1, name);
      }
    }
  } else if (room) {
    tryX(mx0, 0, 'bal fal');
    tryX(mx1, room.width, 'jobb fal');
    tryZ(mz0, 0, 'hátsó fal');
    tryZ(mz1, room.depth, 'szemközti fal');
  }
  for (const o of others) {
    if (o.id === cab.id) continue;
    const g = footprint(o);
    const ox0 = o.x + g.x0;
    const ox1 = o.x + g.x1;
    const oz0 = o.z + g.z0;
    const oz1 = o.z + g.z1;
    // Csak a közeli szekrényekhez (a másik tengelyen átfednek vagy közel vannak).
    const nearZ = mz0 < oz1 + 300 && mz1 > oz0 - 300;
    const nearX = mx0 < ox1 + 300 && mx1 > ox0 - 300;
    if (nearZ) {
      tryX(mx0, ox1, o.name);
      tryX(mx1, ox0, o.name);
      tryX(mx0, ox0, o.name);
      tryX(mx1, ox1, o.name);
    }
    if (nearX) {
      tryZ(mz0, oz0, o.name);
      tryZ(mz1, oz1, o.name);
      tryZ(mz0, oz1, o.name);
      tryZ(mz1, oz0, o.name);
    }
  }
  const bx = bestX as { d: number; at: number; label: string } | null;
  const bz = bestZ as { d: number; at: number; label: string } | null;
  const hits = [bx?.label, bz?.label].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
  return {
    x: Math.round(x + (bx?.d ?? 0)),
    z: Math.round(z + (bz?.d ?? 0)),
    guides: { x: bx ? [bx.at] : [], z: bz ? [bz.at] : [] },
    hits,
  };
}

/** A szekrény alaprajzi sarkai (elforgatással, világkoordinátában, mm). */
export function cornerPoints(c: Pick<Cabinet, 'width' | 'depth' | 'rotation'>, x: number, z: number): Pt[] {
  const rot = (-c.rotation * Math.PI) / 180;
  return [
    [0, 0],
    [c.width, 0],
    [c.width, c.depth],
    [0, c.depth],
  ].map(([a, b]) => ({ x: x + a * Math.cos(rot) + b * Math.sin(rot), z: z - a * Math.sin(rot) + b * Math.cos(rot) }));
}

/** Pont a sokszögben (a határon is benne, `tol` mm tűréssel). */
export function inPoly(p: Pt, poly: Pt[], tol = 1.5): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    // A határon (a fal belső síkján) lévő pont benne van.
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
    if (Math.hypot(a.x + t * dx - p.x, a.z + t * dz - p.z) <= tol) return true;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** A helyiség alaprajza(i): a zárt fallánc(ok), falak nélkül a befoglaló téglalap. */
export function roomPolygons(room: Room | null): Pt[][] {
  if (!room) return [];
  const loops = room.walls?.length ? wallLoops(room.walls).map((l) => l.pts) : [];
  if (loops.length) return loops;
  if (room.walls?.length) {
    // Nyitott fallánc: a falak befoglaló téglalapja a korlát.
    const ps: Pt[] = room.walls.flatMap((w) => [{ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 }]);
    if (ps.length) {
      const xs = ps.map((q) => q.x);
      const zs = ps.map((q) => q.z);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      if (x1 - x0 > 1 && z1 - z0 > 1)
        return [[{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]];
    }
  }
  if (!(room.width > 0 && room.depth > 0)) return [];
  return [
    [
      { x: 0, z: 0 },
      { x: room.width, z: 0 },
      { x: room.width, z: room.depth },
      { x: 0, z: room.depth },
    ],
  ];
}

/** A szekrény teljes alapterülete a helyiségen belül van-e (a falakon nem lóghat át). */
export function insideRoom(c: Pick<Cabinet, 'width' | 'depth' | 'rotation'>, x: number, z: number, room: Room | null): boolean {
  const polys = roomPolygons(room);
  if (!polys.length) return true;
  const pts = cornerPoints(c, x, z);
  // A sarkok és az élek közepe (L alakú helyiség belső sarkánál is jól döntsön).
  const mids = pts.map((p, i) => ({ x: (p.x + pts[(i + 1) % 4].x) / 2, z: (p.z + pts[(i + 1) % 4].z) / 2 }));
  return polys.some((poly) => [...pts, ...mids].every((p) => inPoly(p, poly)));
}

/**
 * A helyiségen belül tartott hely: ha a kért hely kilógna, a befoglaló téglalapra szorítjuk,
 * és ha az sem jó (pl. L alak), a korábbi helyen marad.
 */
export function keepInside(c: Pick<Cabinet, 'width' | 'depth' | 'rotation'>, x: number, z: number, prev: { x: number; z: number }, room: Room | null): { x: number; z: number; clamped: boolean } {
  if (insideRoom(c, x, z, room)) return { x, z, clamped: false };
  const polys = roomPolygons(room);
  const f = footprint(c);
  for (const poly of polys) {
    const xs = poly.map((p) => p.x);
    const zs = poly.map((p) => p.z);
    const cx = Math.max(Math.min(...xs) - f.x0, Math.min(Math.max(...xs) - f.x1, x));
    const cz = Math.max(Math.min(...zs) - f.z0, Math.min(Math.max(...zs) - f.z1, z));
    if (insideRoom(c, cx, cz, room)) return { x: Math.round(cx), z: Math.round(cz), clamped: true };
    // Csak az egyik tengelyen mozdulva (fal mentén csúszás).
    if (insideRoom(c, cx, prev.z, room)) return { x: Math.round(cx), z: prev.z, clamped: true };
    if (insideRoom(c, prev.x, cz, room)) return { x: prev.x, z: Math.round(cz), clamped: true };
  }
  // Ha az előző hely is kívül volt (régi terv), legalább a befoglaló téglalapon belülre húzzuk.
  if (polys.length && !insideRoom(c, prev.x, prev.z, room)) {
    const xs = polys.flat().map((p) => p.x);
    const zs = polys.flat().map((p) => p.z);
    const cx = Math.max(Math.min(...xs) - f.x0, Math.min(Math.max(...xs) - f.x1, x));
    const cz = Math.max(Math.min(...zs) - f.z0, Math.min(Math.max(...zs) - f.z1, z));
    return { x: Math.round(cx), z: Math.round(cz), clamped: true };
  }
  return { x: prev.x, z: prev.z, clamped: true };
}

/**
 * Szekrény módosítás a helyiségen belül tartva: ha a hely, forgatás vagy méret miatt kilógna a
 * falon, a legközelebbi belső helyre tolja (pl. szélesítés a jobb falnál balra nő).
 */
export function constrainCabinet(prev: Cabinet, next: Cabinet, room: Room | null): Cabinet {
  if (insideRoom(next, next.x, next.z, room)) return next;
  const k = keepInside(next, next.x, next.z, { x: prev.x, z: prev.z }, room);
  return { ...next, x: k.x, z: k.z };
}

export type NeighbourSide = 'right' | 'left';

/**
 * Új szekrény helye egy meglévő mellett: ugyanabba a sorba (azonos forgatás, hátfal-sík és
 * magasság szerint), jobbra vagy balra illesztve.
 */
export function placeNextTo(target: Cabinet, side: NeighbourSide, width: number): { x: number; z: number; rotation: number } {
  const rot = (-target.rotation * Math.PI) / 180;
  const along = side === 'right' ? target.width : -width;
  return { x: Math.round(target.x + along * Math.cos(rot)), z: Math.round(target.z - along * Math.sin(rot)), rotation: target.rotation };
}

/** Két szekrény alapterülete (és magassága) átfed-e. */
export function overlaps(a: Cabinet, ax: number, az: number, b: Cabinet): boolean {
  const fa = footprint(a);
  const fb = footprint(b);
  const ya0 = a.y ?? 0;
  const yb0 = b.y ?? 0;
  const eps = 1;
  return (
    ax + fa.x0 < b.x + fb.x1 - eps &&
    ax + fa.x1 > b.x + fb.x0 + eps &&
    az + fa.z0 < b.z + fb.z1 - eps &&
    az + fa.z1 > b.z + fb.z0 + eps &&
    ya0 < yb0 + b.height - eps &&
    ya0 + a.height > yb0 + eps
  );
}

/** Elfér-e ott a szekrény: a helyiségen belül, más szekrénybe nem lóg bele. */
export function fitsAt(c: Cabinet, x: number, z: number, others: Cabinet[], room: Room | null): boolean {
  return insideRoom(c, x, z, room) && !others.some((o) => o.id !== c.id && overlaps(c, x, z, o));
}

/**
 * Első szabad hely egy új szekrénynek: a meglévők mellé (előbb jobbra, aztán balra), a fal
 * mentén; ha egyik sem jó, a helyiség hátsó fala mentén balról az első szabad hely.
 */
export function freeSpot(c: Cabinet, others: Cabinet[], room: Room | null): { x: number; z: number; rotation: number } {
  for (const o of [...others].reverse()) {
    for (const side of ['right', 'left'] as const) {
      const p = placeNextTo(o, side, c.width);
      const cc = { ...c, rotation: p.rotation };
      if (fitsAt(cc, p.x, p.z, others, room)) return p;
    }
  }
  const polys = roomPolygons(room);
  const xs = polys.flat().map((p) => p.x);
  const zs = polys.flat().map((p) => p.z);
  const x0 = xs.length ? Math.min(...xs) : 0;
  const x1 = xs.length ? Math.max(...xs) : 6000;
  const z0 = zs.length ? Math.min(...zs) : 0;
  for (let x = x0; x + c.width <= x1; x += 50) {
    const cc = { ...c, rotation: 0 };
    if (fitsAt(cc, x, z0, others, room)) return { x, z: z0, rotation: 0 };
  }
  return { x: x0, z: z0, rotation: 0 };
}
