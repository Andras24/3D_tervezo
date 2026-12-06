// Helyiség falai: alaprajzi számítások (mm). A falak belső síkja a kezdőponttól a
// végpontig fut; a helyiség a haladási iránytól jobbra (alaprajzon, ahol z lefelé nő),
// a falvastagság balra, kifelé esik. Így az óramutató járása szerint körbejárt
// téglalap (hátsó → jobb → szemközti → bal fal) belső mérete pontosan a helyiség mérete.

import { uid } from './defaults';
import type { OpeningType, Room, Wall, WallOpening } from './types';

export const DEFAULT_WALL_THICKNESS = 120;
/** Ennyi mm-en belül két falvég egy sarokpontnak számít. */
export const JOIN_TOL = 2;

export interface Pt {
  x: number;
  z: number;
}

export function wallLength(w: Pick<Wall, 'x1' | 'z1' | 'x2' | 'z2'>): number {
  return Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
}

/** Egységvektor a fal irányában. */
export function wallDir(w: Pick<Wall, 'x1' | 'z1' | 'x2' | 'z2'>): Pt {
  const l = wallLength(w) || 1;
  return { x: (w.x2 - w.x1) / l, z: (w.z2 - w.z1) / l };
}

/** A helyiség felé mutató normális (a haladási iránytól jobbra). */
export function wallInward(w: Pick<Wall, 'x1' | 'z1' | 'x2' | 'z2'>): Pt {
  const d = wallDir(w);
  return { x: -d.z, z: d.x };
}

export function wallHeight(w: Wall, room: Pick<Room, 'height'>): number {
  return w.height ?? room.height;
}

export function samePt(a: Pt, b: Pt, tol = JOIN_TOL): boolean {
  return Math.abs(a.x - b.x) <= tol && Math.abs(a.z - b.z) <= tol;
}

export const startOf = (w: Wall): Pt => ({ x: w.x1, z: w.z1 });
export const endOf = (w: Wall): Pt => ({ x: w.x2, z: w.z2 });

/** A falirány szöge alaprajzon fokban (0 = jobbra, 90 = lefelé / a néző felé). */
export function wallAngle(w: Wall): number {
  return norm360((Math.atan2(w.z2 - w.z1, w.x2 - w.x1) * 180) / Math.PI);
}

function norm360(a: number): number {
  return ((a % 360) + 360) % 360;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** A fal, amelyik ennek a falnak a kezdőpontjába fut be (előző fal a láncban). */
export function prevWall(walls: Wall[], w: Wall): Wall | null {
  return walls.find((o) => o.id !== w.id && samePt(endOf(o), startOf(w))) ?? null;
}

/** A fal, amelyik ennek a falnak a végpontjából indul (következő fal a láncban). */
export function nextWall(walls: Wall[], w: Wall): Wall | null {
  return walls.find((o) => o.id !== w.id && samePt(startOf(o), endOf(w))) ?? null;
}

/**
 * Sarokszög a fal kezdőpontjában, az előző fal és e fal között, a helyiség felől mérve
 * (téglalapnál 90°, L alaprajz belső sarkánál 270°). Null, ha a kezdőpont szabad.
 */
export function cornerAngle(walls: Wall[], w: Wall): number | null {
  const p = prevWall(walls, w);
  if (!p) return null;
  const a = wallDir(p);
  const b = wallDir(w);
  const turn = (Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) * 180) / Math.PI;
  return r1(180 - turn);
}

/** Pont elforgatása alaprajzon egy középpont körül (fok, alaprajzon az óramutató járása szerint). */
function rotate(p: Pt, c: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  return { x: c.x + dx * Math.cos(r) - dz * Math.sin(r), z: c.z + dx * Math.sin(r) + dz * Math.cos(r) };
}

const round = (p: Pt): Pt => ({ x: Math.round(p.x), z: Math.round(p.z) });

/**
 * Egy sarokpont áthelyezése: minden falvég, ami ebben a pontban van, vele mozog
 * (így a csatlakozó falak összeérnek maradnak).
 */
export function moveVertex(walls: Wall[], from: Pt, to: Pt): Wall[] {
  const t = round(to);
  return walls.map((w) => {
    let n = w;
    if (samePt(startOf(w), from)) n = { ...n, x1: t.x, z1: t.z };
    if (samePt(endOf(w), from)) n = { ...n, x2: t.x, z2: t.z };
    return n;
  });
}

/** A fal hosszának megadása: a végpont (és a hozzá csatlakozó falvég) mozdul a fal irányában. */
export function setWallLength(walls: Wall[], id: string, length: number): Wall[] {
  const w = walls.find((x) => x.id === id);
  if (!w) return walls;
  const d = wallDir(w);
  return clampOpenings(moveVertex(walls, endOf(w), { x: w.x1 + d.x * length, z: w.z1 + d.z * length }), id);
}

/**
 * Sarokszög megadása a fal kezdőpontjában: a fal a kezdőpontja körül elfordul, a
 * végpontja (és a következő fal kezdete) vele mozdul. Helyszíni felmérésnél így
 * vihető be, ha a fal szétnyílik (pl. 91,5°) vagy szűkebb a derékszögnél.
 */
export function setCornerAngle(walls: Wall[], id: string, angle: number): Wall[] {
  const w = walls.find((x) => x.id === id);
  const cur = w ? cornerAngle(walls, w) : null;
  if (!w || cur == null) return walls;
  const to = rotate(endOf(w), startOf(w), cur - angle);
  return moveVertex(walls, endOf(w), to);
}

/** A fal irányának megadása (szabad kezdőpontú falnál): elforgatás a kezdőpont körül. */
export function setWallAngle(walls: Wall[], id: string, angle: number): Wall[] {
  const w = walls.find((x) => x.id === id);
  if (!w) return walls;
  return moveVertex(walls, endOf(w), rotate(endOf(w), startOf(w), angle - wallAngle(w)));
}

/** A fal eltolása a saját normálisa mentén (kitolás / behúzás); a csatlakozó falvégek követik. */
export function offsetWall(walls: Wall[], id: string, dist: number): Wall[] {
  const w = walls.find((x) => x.id === id);
  if (!w) return walls;
  const n = wallInward(w);
  const a = startOf(w);
  const b = endOf(w);
  let out = moveVertex(walls, a, { x: a.x + n.x * dist, z: a.z + n.z * dist });
  // A végpontot az eredeti helyéről mozgatjuk (a kezdőpont mozgatása nem érintette).
  out = moveVertex(out, b, { x: b.x + n.x * dist, z: b.z + n.z * dist });
  return out;
}

/** A fal irányának megfordítása (a belső oldal átkerül a másik oldalra); a nyílások a helyükön maradnak. */
export function flipWall(w: Wall): Wall {
  const L = wallLength(w);
  return {
    ...w,
    x1: w.x2,
    z1: w.z2,
    x2: w.x1,
    z2: w.z1,
    openings: w.openings.map((o) => ({
      ...o,
      offset: Math.round(L - o.offset - o.width),
      hinge: o.hinge ? (o.hinge === 'left' ? 'right' : 'left') : o.hinge,
      swing: o.swing ? (o.swing === 'in' ? 'out' : 'in') : o.swing,
    })),
  };
}

/** Fal felosztása két falra egy ponton (a nyílások a helyükön maradnak). */
export function splitWall(walls: Wall[], id: string, at?: number): { walls: Wall[]; newId: string } {
  const w = walls.find((x) => x.id === id);
  if (!w) return { walls, newId: id };
  const L = wallLength(w);
  const t = Math.round(at ?? L / 2);
  const d = wallDir(w);
  const m = round({ x: w.x1 + d.x * t, z: w.z1 + d.z * t });
  const a: Wall = { ...w, x2: m.x, z2: m.z, openings: w.openings.filter((o) => o.offset + o.width / 2 < t) };
  const b: Wall = {
    ...w,
    id: uid('w'),
    name: `${w.name} (2)`,
    x1: m.x,
    z1: m.z,
    openings: w.openings.filter((o) => o.offset + o.width / 2 >= t).map((o) => ({ ...o, offset: o.offset - t })),
  };
  const i = walls.indexOf(w);
  return { walls: [...walls.slice(0, i), a, b, ...walls.slice(i + 1)], newId: b.id };
}

/** A nyílások a falon belül maradjanak, ha a fal rövidebb lett. */
export function clampOpenings(walls: Wall[], id: string): Wall[] {
  return walls.map((w) => {
    if (w.id !== id) return w;
    const L = Math.round(wallLength(w));
    return {
      ...w,
      openings: w.openings.map((o) => {
        const width = Math.min(o.width, L);
        return { ...o, width, offset: Math.max(0, Math.min(o.offset, L - width)) };
      }),
    };
  });
}

/** Téglalap alaprajz négy fallal: hátsó, jobb, szemközti (elülső), bal. */
export function rectWalls(width: number, depth: number, thickness = DEFAULT_WALL_THICKNESS): Wall[] {
  const pts: [number, number][] = [
    [0, 0],
    [width, 0],
    [width, depth],
    [0, depth],
  ];
  const names = ['Hátsó fal', 'Jobb fal', 'Szemközti fal', 'Bal fal'];
  return pts.map(([x, z], i) => {
    const [x2, z2] = pts[(i + 1) % 4];
    return { id: uid('w'), name: names[i], x1: x, z1: z, x2, z2, thickness, height: null, color: null, openings: [] };
  });
}

/** L alakú alaprajz (a jobb első sarok kivágva). */
export function lShapeWalls(width: number, depth: number, cutW: number, cutD: number, thickness = DEFAULT_WALL_THICKNESS): Wall[] {
  const pts: [number, number][] = [
    [0, 0],
    [width, 0],
    [width, depth - cutD],
    [width - cutW, depth - cutD],
    [width - cutW, depth],
    [0, depth],
  ];
  return pts.map(([x, z], i) => {
    const [x2, z2] = pts[(i + 1) % pts.length];
    return { id: uid('w'), name: `Fal ${i + 1}`, x1: x, z1: z, x2, z2, thickness, height: null, color: null, openings: [] };
  });
}

/** A falak befoglaló téglalapja (mm). */
export function wallsBox(walls: Wall[]): { x0: number; z0: number; x1: number; z1: number } | null {
  if (!walls.length) return null;
  const xs = walls.flatMap((w) => [w.x1, w.x2]);
  const zs = walls.flatMap((w) => [w.z1, w.z2]);
  return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
}

/** A helyiség befoglaló méretének frissítése a falakból (a régi mezők a fa és a mágnes számára). */
export function syncRoomBox(room: Room): Room {
  const b = wallsBox(room.walls ?? []);
  if (!b) return room;
  return { ...room, width: Math.max(500, Math.round(b.x1)), depth: Math.max(500, Math.round(b.z1)) };
}

/**
 * A helyiség szélességének / mélységének átírása: a jobb szélső (illetve szemközti)
 * falvégek eltolódnak, így téglalap és L alaprajz is arányosan követi.
 */
export function resizeRoom(room: Room, width: number, depth: number): Room {
  const walls = room.walls ?? [];
  const b = wallsBox(walls);
  if (!b) return { ...room, width, depth };
  const dx = width - b.x1;
  const dz = depth - b.z1;
  const mx = (x: number) => (Math.abs(x - b.x1) <= JOIN_TOL ? x + dx : x);
  const mz = (z: number) => (Math.abs(z - b.z1) <= JOIN_TOL ? z + dz : z);
  const next = walls.map((w) => ({ ...w, x1: mx(w.x1), x2: mx(w.x2), z1: mz(w.z1), z2: mz(w.z2) }));
  let out = next;
  for (const w of next) out = clampOpenings(out, w.id);
  return { ...room, walls: out, width, depth };
}

/** Előjeles terület (cipőfűző képlet); pozitív = helyes körüljárás (a helyiség a falaktól jobbra). */
export function signedArea(pts: Pt[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.z - b.x * a.z;
  }
  return s / 2;
}

/**
 * Zárt falláncok (körbeérő falak) sorrendben. Csak a helyes irányú (fejtől farokig
 * kapcsolódó) láncokat keresi; a padló ezek alapján készül.
 */
export function wallLoops(walls: Wall[]): { ids: string[]; pts: Pt[] }[] {
  const used = new Set<string>();
  const loops: { ids: string[]; pts: Pt[] }[] = [];
  for (const w0 of walls) {
    if (used.has(w0.id)) continue;
    const ids = [w0.id];
    const pts = [startOf(w0)];
    let cur = w0;
    let closed = false;
    for (let guard = 0; guard < walls.length; guard++) {
      const n = nextWall(walls, cur);
      if (!n || ids.includes(n.id)) {
        closed = !!n && n.id === w0.id;
        break;
      }
      ids.push(n.id);
      pts.push(startOf(n));
      cur = n;
    }
    if (closed && ids.length >= 3) {
      ids.forEach((id) => used.add(id));
      loops.push({ ids, pts });
    }
  }
  return loops;
}

/** Ha egy zárt lánc rossz irányba lett rajzolva (a helyiség kívül esne), megfordítja. */
export function orientLoops(walls: Wall[]): Wall[] {
  let out = walls;
  for (const loop of wallLoops(walls)) {
    if (signedArea(loop.pts) < 0) {
      const set = new Set(loop.ids);
      out = out.map((w) => (set.has(w.id) ? flipWall(w) : w));
    }
  }
  return out;
}

// ---------- Nyílások ----------

export const OPENING_LABEL: Record<OpeningType, string> = {
  window: 'Ablak',
  door: 'Ajtó',
  arch: 'Boltív',
  header: 'Felső elem',
};

/** Új felső elem alapértelmezett magassága (a plafontól lefelé, mm). */
export const HEADER_DEFAULT = 300;

export function defaultOpening(type: OpeningType, roomHeight: number): Omit<WallOpening, 'id' | 'offset'> {
  switch (type) {
    case 'window':
      return { type, width: 1200, bottom: 900, height: 1200, color: null };
    case 'door':
      return { type, width: 900, bottom: 0, height: 2100, hinge: 'left', swing: 'in', leaf: true, color: null };
    case 'arch':
      return { type, width: 1000, bottom: 0, height: 2300, rise: 300 };
    case 'header':
      return { type, width: 1200, bottom: 0, height: Math.max(500, roomHeight - HEADER_DEFAULT) };
  }
}

/** Az első szabad hely a falon, ahová a nyílás befér (a fal közepéhez legközelebb). */
export function freeOffset(w: Wall, width: number, ignoreId?: string): number {
  const L = wallLength(w);
  const busy = w.openings.filter((o) => o.id !== ignoreId).map((o) => [o.offset, o.offset + o.width] as const);
  const fits = (x: number) => x >= 0 && x + width <= L && busy.every(([a, b]) => x + width <= a + 0.5 || x >= b - 0.5);
  const center = Math.round((L - width) / 2);
  if (fits(center)) return center;
  const candidates = [0, ...busy.map(([, b]) => b + 100), ...busy.map(([a]) => a - 100 - width), L - width]
    .map((x) => Math.round(x))
    .filter(fits)
    .sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
  return candidates[0] ?? Math.max(0, center);
}

export function addOpening(w: Wall, type: OpeningType, roomHeight: number): { wall: Wall; id: string } {
  const base = defaultOpening(type, roomHeight);
  const L = wallLength(w);
  const width = Math.min(base.width, Math.round(L));
  const o: WallOpening = { ...base, width, id: uid('o'), offset: freeOffset(w, width) };
  return { wall: { ...w, openings: [...w.openings, o] }, id: o.id };
}

/** A nyílás felső élének magassága. */
export function openingTop(o: WallOpening): number {
  return o.bottom + o.height;
}

/** Felső elem: a nyílás fölötti falsáv magassága a plafonig (mm). */
export function headerHeight(o: WallOpening, wallH: number): number {
  return Math.max(0, wallH - o.bottom - o.height);
}

/**
 * Régi felső elem (falból kinyúló koffer, `bottom`-tól a plafonig) átalakítása egyenes
 * tetejű átjáróvá: az átjáró a padlótól a régi alsó élig ér, fölötte marad a fal.
 */
export function migrateHeader(o: WallOpening): WallOpening {
  if (o.type !== 'header' || o.height > 0) return o;
  const out: WallOpening = { ...o, bottom: 0, height: Math.max(0, o.bottom) };
  delete out.depth;
  delete out.color;
  return out;
}

/** Figyelmeztetések a falhoz (nyílás kilóg, átfed, túl magas). */
export function wallWarnings(w: Wall, room: Room): string[] {
  const out: string[] = [];
  const L = wallLength(w);
  const H = wallHeight(w, room);
  const holes = w.openings;
  for (const o of w.openings) {
    const name = OPENING_LABEL[o.type];
    if (o.offset < 0 || o.offset + o.width > L + 0.5) out.push(`${name}: kilóg a falból (a fal ${Math.round(L)} mm hosszú).`);
    if (o.type === 'header' && o.bottom + o.height >= H) out.push(`${name}: az átjáró eléri a plafont, nem marad felső elem.`);
    else if (o.bottom + o.height > H) out.push(`${name}: magasabb, mint a fal (${H} mm).`);
    if (o.type === 'arch' && (o.rise ?? 0) > o.height) out.push(`${name}: az ív magasabb, mint a nyílás.`);
  }
  for (let i = 0; i < holes.length; i++)
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i];
      const b = holes[j];
      const xo = a.offset < b.offset + b.width && b.offset < a.offset + a.width;
      const yo = a.bottom < b.bottom + b.height && b.bottom < a.bottom + a.height;
      if (xo && yo) out.push(`${OPENING_LABEL[a.type]} és ${OPENING_LABEL[b.type].toLowerCase()} átfedi egymást.`);
    }
  return out;
}

/**
 * A fal nézetének (a helyiségből nézve) körvonala és lyukai, a fal saját síkjában:
 * u a fal hossza mentén (0 = kezdőpont, bal vég), v a padlótól felfelé (mm).
 * A padlóig érő nyílások (ajtó, boltív) a körvonalba vágnak be, a többi lyuk.
 */
export function wallOutline(w: Wall, room: Room): { outer: Pt[]; holes: Pt[][] } {
  const L = wallLength(w);
  const H = wallHeight(w, room);
  const cut = w.openings
    .map((o) => ({ ...o, offset: Math.max(0, o.offset), width: Math.min(o.width, L - Math.max(0, o.offset)) }))
    .filter((o) => o.width > 1 && o.height > 1 && o.bottom < H - 1);
  const floorCuts = cut.filter((o) => o.bottom <= 0.5).sort((a, b) => a.offset - b.offset);
  const holes = cut.filter((o) => o.bottom > 0.5);
  // u = x, v = z a Pt-ben (egyszerűség kedvéért)
  const outer: Pt[] = [{ x: 0, z: 0 }];
  let cursor = 0;
  for (const o of floorCuts) {
    if (o.offset < cursor) continue; // átfedő: kihagyjuk
    const top = Math.min(o.bottom + o.height, H - 1);
    outer.push({ x: o.offset, z: 0 });
    outer.push(...openingTopPath(o, top, true));
    outer.push({ x: o.offset + o.width, z: 0 });
    cursor = o.offset + o.width;
  }
  outer.push({ x: L, z: 0 }, { x: L, z: H }, { x: 0, z: H });
  const holePaths = holes.map((o) => {
    const top = Math.min(o.bottom + o.height, H - 1);
    return [{ x: o.offset, z: o.bottom }, ...openingTopPath(o, top, true), { x: o.offset + o.width, z: o.bottom }];
  });
  return { outer: dedupe(outer), holes: holePaths };
}

/** A nyílás felső pereme balról jobbra (a két oldalsó él tetejével együtt). Boltívnél ívelt. */
export function openingTopPath(o: WallOpening, top: number, withSides: boolean): Pt[] {
  const x0 = o.offset;
  const x1 = o.offset + o.width;
  if (o.type === 'arch') {
    const rise = Math.max(0, Math.min(o.rise ?? o.width / 2, top - o.bottom, o.width / 2 + 1e6));
    const spring = top - rise;
    if (rise < 1) return withSides ? [{ x: x0, z: top }, { x: x1, z: top }] : [];
    // Körív a két vállponton és a tetőponton át.
    const half = o.width / 2;
    const R = (half * half + rise * rise) / (2 * rise);
    const cz = top - R;
    const a0 = Math.atan2(spring - cz, -half);
    const a1 = Math.atan2(spring - cz, half);
    const pts: Pt[] = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push({ x: x0 + half + R * Math.cos(a), z: cz + R * Math.sin(a) });
    }
    return withSides ? [{ x: x0, z: spring }, ...pts.slice(1, -1), { x: x1, z: spring }] : pts;
  }
  return [
    { x: x0, z: top },
    { x: x1, z: top },
  ];
}

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => i === 0 || !samePt(p, pts[i - 1], 0.01));
}

/**
 * Sarokkitöltés a falak külső oldalán: két csatlakozó fal közötti ék, hogy a sarkok
 * kívülről is zártak legyenek. Alaprajzi sokszögként (mm).
 */
export function cornerFillers(walls: Wall[]): { pts: Pt[]; height: (room: Room) => number; ids: [string, string] }[] {
  const out: { pts: Pt[]; height: (room: Room) => number; ids: [string, string] }[] = [];
  for (const w of walls) {
    const p = prevWall(walls, w);
    if (!p) continue;
    const v = startOf(w);
    const np = wallInward(p);
    const nw = wallInward(w);
    const a = { x: v.x - np.x * p.thickness, z: v.z - np.z * p.thickness };
    const b = { x: v.x - nw.x * w.thickness, z: v.z - nw.z * w.thickness };
    // A két külső síkvonal metszéspontja.
    const dp = wallDir(p);
    const dw = wallDir(w);
    const den = dp.x * dw.z - dp.z * dw.x;
    if (Math.abs(den) < 1e-6) continue; // egy egyenesbe esnek
    const t = ((b.x - a.x) * dw.z - (b.z - a.z) * dw.x) / den;
    const m = { x: a.x + dp.x * t, z: a.z + dp.z * t };
    // Belső (homorú) saroknál a külső ék a falakon belül esik: ott nem kell kitöltés.
    const turn = dp.x * dw.z - dp.z * dw.x;
    if (turn < 0) continue;
    if (Math.hypot(m.x - v.x, m.z - v.z) > 5 * Math.max(p.thickness, w.thickness)) continue;
    out.push({ pts: [v, a, m, b], height: (room) => Math.min(wallHeight(p, room), wallHeight(w, room)), ids: [p.id, w.id] });
  }
  return out;
}

/** Új fal két pont között, alapértelmezett adatokkal. */
export function makeWall(a: Pt, b: Pt, n: number, thickness = DEFAULT_WALL_THICKNESS): Wall {
  return { id: uid('w'), name: `Fal ${n}`, x1: Math.round(a.x), z1: Math.round(a.z), x2: Math.round(b.x), z2: Math.round(b.z), thickness, height: null, color: null, openings: [] };
}

/** Következő szabad falsorszám a névhez. */
export function nextWallNumber(walls: Wall[]): number {
  let n = walls.length + 1;
  const names = new Set(walls.map((w) => w.name));
  while (names.has(`Fal ${n}`)) n++;
  return n;
}

export interface GridLine {
  a: Pt;
  b: Pt;
  /** Méteres (fő) rácsvonal. */
  major: boolean;
}

/**
 * Padlórács a helyiség alaprajzára vágva: `step` mm-enként vízszintes és függőleges vonalak,
 * csak a sokszögek belsejében (páros–páratlan szabály, így a lyukak is kimaradnak).
 */
export function clippedGrid(polys: Pt[][], step = 100, majorEvery = 10): GridLine[] {
  const out: GridLine[] = [];
  const pts = polys.flat();
  if (!pts.length || step <= 0) return out;
  // u: a vonalak menti tengely, v: amelyen a vonalak lépkednek.
  const axis = (vKey: 'x' | 'z') => {
    const uKey = vKey === 'x' ? 'z' : 'x';
    const vs = pts.map((p) => p[vKey]);
    const k0 = Math.ceil(Math.min(...vs) / step);
    const k1 = Math.floor(Math.max(...vs) / step);
    for (let k = k0; k <= k1; k++) {
      const v = k * step;
      const cuts: number[] = [];
      for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) {
          const p = poly[i];
          const q = poly[(i + 1) % poly.length];
          if (p[vKey] <= v === q[vKey] <= v) continue;
          cuts.push(p[uKey] + ((v - p[vKey]) / (q[vKey] - p[vKey])) * (q[uKey] - p[uKey]));
        }
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        if (cuts[i + 1] - cuts[i] < 1e-6) continue;
        const at = (u: number): Pt => (vKey === 'x' ? { x: v, z: u } : { x: u, z: v });
        out.push({ a: at(cuts[i]), b: at(cuts[i + 1]), major: k % majorEvery === 0 });
      }
    }
  };
  axis('x');
  axis('z');
  return out;
}
