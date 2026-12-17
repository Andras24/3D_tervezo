import { describe, expect, it } from 'vitest';
import { doorMaxAngle, drawerMaxTravel } from '../src/model/swing';
import type { Cabinet, Panel, Room } from '../src/model/types';

const room = { width: 2000, depth: 2000, height: 2600, walls: [] } as unknown as Room;
const cab = (x: number, z = 0, rotation = 0) => ({ x, z, rotation, width: 600, depth: 560 }) as unknown as Cabinet;
const door = (hinge: 'left' | 'right'): Panel => ({ id: 'd', role: 'door', center: [300, 400, 569], size: [596, 700, 18], hinge }) as unknown as Panel;

describe('Nyitás a falig', () => {
  it('a fal melletti ajtó ~90°-nál megáll, a másik oldali szabadon nyílik', () => {
    const a = doorMaxAngle(cab(1400), door('right'), 110, room);
    expect(a).toBeGreaterThanOrEqual(84);
    expect(a).toBeLessThanOrEqual(92);
    expect(doorMaxAngle(cab(1400), door('left'), 110, room)).toBe(110);
  });
  it('a fiók a szemközti falig húzható ki', () => {
    const front = { id: 'f', role: 'drawer-front', center: [300, 400, 569], size: [596, 200, 18] } as unknown as Panel;
    // A szekrény eleje 1800-nál, a szemközti fal 2000-nél: legfeljebb ~200 mm.
    const t = drawerMaxTravel(cab(600, 1222), front, 400, room);
    expect(t).toBeGreaterThan(180);
    expect(t).toBeLessThan(205);
    expect(drawerMaxTravel(cab(600, 0), front, 400, room)).toBe(400);
  });
});
