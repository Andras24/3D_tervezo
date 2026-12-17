import { describe, expect, it } from 'vitest';
import { newCabinet } from '../src/model/defaults';
import { constrainCabinet, fitsAt, freeSpot, insideRoom, keepInside, placeNextTo } from '../src/model/snap';
import { rectWalls } from '../src/model/walls';
import type { Room } from '../src/model/types';

const room: Room = { width: 3000, depth: 2500, height: 2600, floor: '', wall: '', showWalls: true, walls: rectWalls(3000, 2500) };

describe('Elhelyezés a helyiségben', () => {
  it('a falon túl nem lehet', () => {
    const c = newCabinet({ width: 600, depth: 560 });
    expect(insideRoom(c, 0, 0, room)).toBe(true);
    expect(insideRoom(c, 2500, 0, room)).toBe(false);
    expect(keepInside(c, 2600, -50, { x: 2000, z: 0 }, room)).toMatchObject({ x: 2400, z: 0, clamped: true });
  });

  it('elforgatott szekrény a bal falnál', () => {
    const c = newCabinet({ width: 600, depth: 560, rotation: 90 });
    // 90°-nál a szekrény az origótól balra (x−560…x) és lefelé (z…z+600) áll.
    expect(insideRoom(c, 560, 1000, room)).toBe(true);
    expect(insideRoom(c, 550, 1000, room)).toBe(false);
  });

  it('új szekrény a kijelölt mellé, és az első szabad hely', () => {
    const a = newCabinet({ x: 0, z: 0, width: 600 });
    expect(placeNextTo(a, 'right', 400)).toEqual({ x: 600, z: 0, rotation: 0 });
    expect(placeNextTo(a, 'left', 400)).toEqual({ x: -400, z: 0, rotation: 0 });
    const n = newCabinet({ width: 800 });
    const s = freeSpot(n, [a], room);
    expect(s).toEqual({ x: 600, z: 0, rotation: 0 });
    expect(fitsAt({ ...n, ...s }, s.x, s.z, [a], room)).toBe(true);
  });

  it('nyitott falláncnál is korlátoz, és a kívül álló szekrényt behúzza', () => {
    const open = { ...room, walls: rectWalls(3000, 2500).slice(0, 3) };
    const c = newCabinet({ width: 600, depth: 560 });
    expect(insideRoom(c, 2600, 0, open)).toBe(false);
    // Régi tervben kívül állt: húzáskor a helyiségbe kerül, nem marad kint.
    const k = keepInside(c, 5000, -900, { x: 4000, z: -800 }, room);
    expect(insideRoom(c, k.x, k.z, room)).toBe(true);
  });

  it('szélesítés / forgatás a falnál befelé tolja a szekrényt', () => {
    const c = newCabinet({ x: 2400, z: 0, width: 600, depth: 560 });
    const w = constrainCabinet(c, { ...c, width: 900 }, room);
    expect(w.x).toBe(2100);
    const r = constrainCabinet(c, { ...c, rotation: 90 }, room);
    expect(insideRoom(r, r.x, r.z, room)).toBe(true);
  });
});
