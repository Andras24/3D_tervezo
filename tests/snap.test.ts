import { describe, expect, it } from 'vitest';
import { newCabinet } from '../src/model/defaults';
import { footprint, snapMove } from '../src/model/snap';
import type { Room } from '../src/model/types';

const emptyRoom: Room = { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: false, walls: [] };

describe('mágneses illesztés', () => {
  it('a befoglaló méret elforgatással is helyes', () => {
    const f = footprint({ width: 600, depth: 500, rotation: 90 });
    expect(f.x1 - f.x0).toBeCloseTo(500);
    expect(f.z1 - f.z0).toBeCloseTo(600);
  });

  it('szekrény szomszédos szekrényhez ugrik', () => {
    const a = newCabinet({ x: 0, z: 0 });
    const b = newCabinet({ x: 610, z: 0 });
    const r = snapMove(b, 610, 0, [a, b], emptyRoom, 60);
    expect(r.x).toBe(600);
    expect(r.guides.x).toContain(600);
  });

  it('távoli helyzet nem ugrik', () => {
    const a = newCabinet({ x: 0, z: 0 });
    const b = newCabinet({ x: 2000, z: 0 });
    const r = snapMove(b, 2000, 0, [a, b], emptyRoom, 60);
    expect(r.x).toBe(2000);
    expect(r.guides.x).toEqual([]);
  });

  it('falhoz illesztés a hátsó falnál', () => {
    const b = newCabinet({ x: 700, z: 14 });
    const r = snapMove(b, 700, 14, [b], emptyRoom, 60);
    expect(r.z).toBe(0);
    expect(r.hits.length).toBeGreaterThan(0);
  });
});
