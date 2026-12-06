import type { Cabinet, Room } from './types';
import { wallInward } from './walls';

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
