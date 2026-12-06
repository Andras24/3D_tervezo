import { describe, expect, it } from 'vitest';
import { findRal, parseHex } from '../src/ui/ColorField';
import { normalizeRoom } from '../src/model/normalize';
import {
  addOpening,
  clippedGrid,
  cornerAngle,
  cornerFillers,
  flipWall,
  headerHeight,
  makeWall,
  orientLoops,
  rectWalls,
  resizeRoom,
  setCornerAngle,
  setWallLength,
  signedArea,
  splitWall,
  wallInward,
  wallLength,
  wallLoops,
  wallOutline,
  wallWarnings,
} from '../src/model/walls';
import type { Room } from '../src/model/types';

const room = (walls = rectWalls(4000, 3000)): Room => ({ width: 4000, depth: 3000, height: 2600, floor: '#fff', wall: '#fff', showWalls: true, walls });

describe('falak', () => {
  it('régi terv: a helyiség méretéből négy fal lesz', () => {
    const r = normalizeRoom({ width: 3500, depth: 2800, height: 2700, floor: '#000', wall: '#fff', showWalls: true });
    expect(r.walls).toHaveLength(4);
    expect(r.walls!.map((w) => Math.round(wallLength(w)))).toEqual([3500, 2800, 3500, 2800]);
    expect([r.width, r.depth]).toEqual([3500, 2800]);
  });

  it('téglalap: a helyiség a falak belső oldalán, 90°-os sarkok, zárt lánc', () => {
    const ws = rectWalls(4000, 3000);
    expect(wallInward(ws[0])).toEqual({ x: -0, z: 1 });
    expect(ws.map((w) => cornerAngle(ws, w))).toEqual([90, 90, 90, 90]);
    const loops = wallLoops(ws);
    expect(loops).toHaveLength(1);
    expect(signedArea(loops[0].pts)).toBeGreaterThan(0);
    expect(cornerFillers(ws)).toHaveLength(4);
  });

  it('sarokszög: 92°-ra nyitás a fal kezdőpontja körül, a hossz megmarad, a következő fal követi', () => {
    const ws = rectWalls(4000, 3000);
    const right = ws[1];
    const out = setCornerAngle(ws, right.id, 92);
    const r2 = out.find((w) => w.id === right.id)!;
    expect(cornerAngle(out, r2)).toBeCloseTo(92, 0);
    expect(wallLength(r2)).toBeCloseTo(3000, -1);
    // A jobb fal alja kifelé (jobbra) nyílik.
    expect(r2.x2).toBeGreaterThan(4000);
    const front = out[2];
    expect([front.x1, front.z1]).toEqual([r2.x2, r2.z2]);
  });

  it('falhossz: a végpont és a csatlakozó fal kezdete együtt mozdul', () => {
    const ws = rectWalls(4000, 3000);
    const out = setWallLength(ws, ws[0].id, 4500);
    expect(out[0].x2).toBe(4500);
    expect(out[1].x1).toBe(4500);
    expect(out[1].x2).toBe(4000);
  });

  it('helyiség átméretezése a jobb és a szemközti falat tolja', () => {
    const r = resizeRoom(room(), 5000, 3500);
    expect(r.walls!.map((w) => Math.round(wallLength(w)))).toEqual([5000, 3500, 5000, 3500]);
  });

  it('fordított irányban rajzolt zárt lánc megfordul', () => {
    const pts = [
      { x: 0, z: 0 },
      { x: 0, z: 2000 },
      { x: 3000, z: 2000 },
      { x: 3000, z: 0 },
    ];
    const ws = pts.map((p, i) => makeWall(p, pts[(i + 1) % 4], i + 1));
    expect(signedArea(wallLoops(ws)[0].pts)).toBeLessThan(0);
    const fixed = orientLoops(ws);
    expect(signedArea(wallLoops(fixed)[0].pts)).toBeGreaterThan(0);
  });

  it('nyílások: ablak középre, ajtó a padlóig bevág, boltív ívvel', () => {
    let w = rectWalls(4000, 3000)[0];
    const a = addOpening(w, 'window', 2600);
    w = a.wall;
    const win = w.openings[0];
    expect(win.offset).toBe(1400);
    expect(win.bottom).toBe(900);
    w = addOpening(w, 'door', 2600).wall;
    const door = w.openings[1];
    expect(door.offset + door.width <= win.offset || door.offset >= win.offset + win.width).toBe(true);
    const r = room([w]);
    const o = wallOutline(w, r);
    expect(o.holes).toHaveLength(1);
    expect(o.outer.length).toBe(8);
    expect(wallWarnings(w, r)).toEqual([]);
    const arch = addOpening(rectWalls(4000, 3000)[0], 'arch', 2600).wall;
    const ao = wallOutline(arch, room([arch]));
    expect(ao.outer.length).toBeGreaterThan(20);
  });

  it('figyelmeztetés: kilógó és átfedő nyílás', () => {
    const w = rectWalls(2000, 3000)[0];
    w.openings = [
      { id: 'a', type: 'window', offset: 1500, width: 1000, bottom: 900, height: 1200 },
      { id: 'b', type: 'window', offset: 1200, width: 600, bottom: 1000, height: 1000 },
    ];
    const msgs = wallWarnings(w, room([w]));
    expect(msgs.some((m) => m.includes('kilóg'))).toBe(true);
    expect(msgs.some((m) => m.includes('átfedi'))).toBe(true);
  });

  it('felosztás és oldalcsere a nyílások helyét megtartja', () => {
    const ws = rectWalls(4000, 3000);
    ws[0] = { ...ws[0], openings: [{ id: 'o', type: 'window', offset: 3000, width: 600, bottom: 900, height: 1200 }] };
    const { walls, newId } = splitWall(ws, ws[0].id);
    const b = walls.find((w) => w.id === newId)!;
    expect(b.openings[0].offset).toBe(1000);
    const f = flipWall(ws[0]);
    expect(f.openings[0].offset).toBe(400);
  });
});

describe('színek', () => {
  it('RAL és HEX kód', () => {
    expect(findRal('9010')?.hex).toBe('#f7f9ef');
    expect(findRal('RAL 7016')?.name).toBe('Anthracite grey');
    expect(findRal('1234')).toBeNull();
    expect(parseHex('abc')).toBe('#aabbcc');
    expect(parseHex('#F3F1ED')).toBe('#f3f1ed');
    expect(parseHex('xyz')).toBeNull();
  });
});

describe('clippedGrid', () => {
  it('a téglalapon belül marad, és 100 mm-enként húz vonalat', () => {
    const lines = clippedGrid([[{ x: 0, z: 0 }, { x: 1000, z: 0 }, { x: 1000, z: 500 }, { x: 0, z: 500 }]]);
    // A felső szélre (x = 1000, z = 500) eső vonal a fal síkjára esik, az kimarad.
    expect(lines.filter((l) => l.a.x === l.b.x)).toHaveLength(10);
    expect(lines.filter((l) => l.a.z === l.b.z)).toHaveLength(5);
    for (const l of lines) for (const p of [l.a, l.b]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1000);
      expect(p.z).toBeGreaterThanOrEqual(0);
      expect(p.z).toBeLessThanOrEqual(500);
    }
    expect(lines.filter((l) => l.major).map((l) => l.a.x === l.b.x ? l.a.x : l.a.z).sort()).toEqual([0, 0]);
  });

  it('L-alaprajzon a kivágott sarokba nem rajzol', () => {
    const L = [{ x: 0, z: 0 }, { x: 2000, z: 0 }, { x: 2000, z: 1000 }, { x: 1000, z: 1000 }, { x: 1000, z: 2000 }, { x: 0, z: 2000 }];
    const lines = clippedGrid([L]);
    const inCut = (p: { x: number; z: number }) => p.x > 1000 + 1e-6 && p.z > 1000 + 1e-6;
    for (const l of lines) {
      const mid = { x: (l.a.x + l.b.x) / 2, z: (l.a.z + l.b.z) / 2 };
      expect(inCut(mid)).toBe(false);
    }
    const x1500 = lines.find((l) => l.a.x === 1500 && l.b.x === 1500)!;
    expect(Math.max(x1500.a.z, x1500.b.z)).toBe(1000);
  });
});

describe('felső elem (egyenes tetejű átjáró)', () => {
  it('új felső elem: padlótól induló átjáró, fölötte 300 mm-es falsáv', () => {
    const r = room();
    const { wall, id } = addOpening(r.walls![0], 'header', r.height);
    const o = wall.openings.find((x) => x.id === id)!;
    expect(o.bottom).toBe(0);
    expect(headerHeight(o, 2600)).toBe(300);
    // A fal körvonala a padlótól 2300 mm-ig bevágva, egyenes tetővel.
    const { outer } = wallOutline(wall, r);
    expect(outer).toContainEqual({ x: o.offset, z: 2300 });
    expect(outer).toContainEqual({ x: o.offset + o.width, z: 2300 });
    expect(outer).toContainEqual({ x: o.offset, z: 0 });
  });

  it('a régi, falból kinyúló felső elemből betöltéskor átjáró lesz', () => {
    const r = room();
    r.walls![0] = { ...r.walls![0], openings: [{ id: 'h', type: 'header', offset: 500, width: 1200, bottom: 2200, height: 0, depth: 350, color: null }] };
    const o = normalizeRoom(r).walls![0].openings[0];
    expect(o).toMatchObject({ type: 'header', bottom: 0, height: 2200 });
    expect(o.depth).toBeUndefined();
    expect(headerHeight(o, 2600)).toBe(400);
  });
});
