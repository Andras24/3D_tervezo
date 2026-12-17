import { describe, expect, it } from 'vitest';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, defaultHardwareChoice, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { LAYOUTS, applyTier, currentLayout, currentTier, doorSide, setDoorSide, shelfCount } from '../src/model/simple';
import { effectiveChoice } from '../src/model/hwChoice';

const H = DEFAULT_HARDWARE;
const cab0 = () => newCabinet({ root: { ...newZone(), front: { type: 'drawers', count: 3 } }, hardware: defaultHardwareChoice(H) });

describe('Egyszerű mód', () => {
  it('a vasalatszint beállítja és felismeri a választást', () => {
    for (const t of ['alap', 'premium', 'tipon'] as const) expect(currentTier(applyTier(cab0(), t, H))).toBe(t);
  });

  it('fogantyú nélküli szint: ajtós rekesz TIP-ON ajtóegységet kap, fogantyú nincs', () => {
    const c = newCabinet({ root: LAYOUTS.find((l) => l.key === 'drawer-door')!.make(1, 600), hardware: defaultHardwareChoice(H) });
    const t = applyTier(c, 'tipon', H);
    const door = t.root.split!.children[0];
    expect(effectiveChoice(t, door.id).motion).toBe('blum:tipon-door');
    expect(effectiveChoice(t, t.root.split!.children[1].id).motion).toBe('blum:tipon-blumotion');
    expect(t.hardware.handle).toBeNull();
    // Vissza Alapra: a rekeszenkénti TIP-ON eltűnik.
    const a = applyTier(t, 'alap', H);
    expect(effectiveChoice(a, door.id).motion).toBeNull();
  });

  it('minden kialakítás-minta felismerhető és legyártható', () => {
    for (const l of LAYOUTS) {
      const c = newCabinet({ height: l.key === 'tall' || l.key === 'wardrobe' ? 2100 : 720, width: 900, root: l.make(2, 900), hardware: defaultHardwareChoice(H) });
      expect(currentLayout(c)).toBe(l.key);
      expect(buildCabinet(c, DEFAULT_MATERIALS, H).panels.length).toBeGreaterThan(4);
    }
  });

  it('polcszám és nyitási irány', () => {
    const z = LAYOUTS.find((l) => l.key === 'door1')!.make(3, 500);
    expect(shelfCount(z)).toBe(3);
    expect(doorSide(z)).toBe('left');
    expect(doorSide(setDoorSide(z, 'right'))).toBe('right');
  });
});

import { normalizeProject } from '../src/model/normalize';
describe('Régi tervek', () => {
  it('megszűnt pánt helyett alapértelmezett, bukóajtó AVENTOS-t kap', () => {
    const c = newCabinet({ root: { ...newZone(), front: { type: 'flap', count: 0 } } }) as unknown as Record<string, unknown>;
    c.hardware = { hinge: 'blum-regi-pant', slide: null, shelfSupport: null, connector: null, handle: null, leg: null, extras: [] };
    const p = normalizeProject({ version: 1, id: 'p', name: 'x', room: { width: 1, depth: 1, height: 1, floor: '', wall: '', showWalls: false }, cabinets: [c as never], updatedAt: '' }, DEFAULT_MATERIALS, H);
    expect(p.cabinets[0].hardware.hinge).toBe(defaultHardwareChoice(H).hinge);
    expect(p.cabinets[0].hardware.lift).toBe('blum:aventos-hk');
  });
});
