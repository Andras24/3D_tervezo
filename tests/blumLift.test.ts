import { describe, expect, it } from 'vitest';
import { BLUM_HARDWARE } from '../src/model/blumCatalog';
import { frontWeight, pickLift } from '../src/model/blumLift';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, defaultHardwareChoice, demoProject, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { buildHardwareList, cabinetDrills, liftChecks } from '../src/model/hardware';
import { normalizeProject } from '../src/model/normalize';
import type { Cabinet, LiftSystem, Project } from '../src/model/types';

const M = DEFAULT_MATERIALS;
const HW = DEFAULT_HARDWARE;
const lift = (id: string) => BLUM_HARDWARE.find((h) => h.id === id)!.lift as LiftSystem;

function cab(patch: Partial<Cabinet> = {}, hw: Partial<Cabinet['hardware']> = {}): Cabinet {
  const c = newCabinet(patch);
  c.hardware = { ...defaultHardwareChoice(HW), ...hw };
  return c;
}

function project(cabinets: Cabinet[]): Project {
  return { ...demoProject(), cabinets };
}

const flapRoot = () => ({ ...newZone(), front: { type: 'flap' as const, count: 0 } });

describe('Blum AVENTOS felnyílók és nyitástámogatás', () => {
  it('a felnyílók és nyitástámogatások a katalógusban vannak, blum: azonosítóval', () => {
    const lifts = HW.filter((h) => h.category === 'lift');
    expect(lifts.map((h) => h.lift!.system).sort()).toEqual(['hf', 'hk', 'hk-s', 'hk-xs', 'hki', 'hl', 'hs']);
    expect(HW.filter((h) => h.category === 'motion').length).toBeGreaterThanOrEqual(5);
    expect(HW.every((h) => h.manufacturer !== 'Blum' || h.id.startsWith('blum:'))).toBe(true);
  });

  it('új korpusznál az alapértelmezett felnyíló az AVENTOS HK top', () => {
    expect(defaultHardwareChoice(HW).lift).toBe('blum:aventos-hk');
    expect(defaultHardwareChoice(HW).motion).toBeNull();
  });

  it('AVENTOS HK: erőtényező szerinti változat', () => {
    const s = lift('blum:aventos-hk');
    expect(pickLift(s, 400, 3, 600).code).toBe('22K2500'); // LF 1200: átfedés 22K2300 és 22K2500 között → az erősebb
    expect(pickLift(s, 400, 1.5, 600).code).toBe('22K2300'); // LF 600
    expect(pickLift(s, 400, 1, 600).ok).toBe(false); // LF 400 < 420
    expect(pickLift(s, 700, 5, 600).ok).toBe(false); // KH túl nagy
  });

  it('AVENTOS HS / HL: korpuszmagasság és frontsúly szerint', () => {
    expect(pickLift(lift('blum:aventos-hs'), 600, 8, 900).code).toBe('22S2500');
    expect(pickLift(lift('blum:aventos-hl'), 320, 5, 900).code).toBe('22L2200 + 22L3200');
  });

  it('frontsúly: 600 × 400 × 18 mm forgácslap ≈ 2,8 kg', () => {
    expect(frontWeight(600, 400, 18)).toBeCloseTo(2.81, 1);
  });

  it('AVENTOS HF: a bukóajtó két egyforma félfrontra oszlik, pánt nélkül', () => {
    const c = cab({ height: 720, plinth: 0, root: flapRoot() }, { lift: 'blum:aventos-hf' });
    const g = buildCabinet(c, M, HW);
    const flaps = g.panels.filter((p) => p.role === 'door');
    expect(flaps.map((p) => p.lift).sort()).toEqual(['hf-lower', 'hf-upper']);
    expect(flaps[0].size[1]).toBeCloseTo(flaps[1].size[1]);
    const checks = liftChecks(c, M, HW, g);
    expect(checks).toHaveLength(1);
    expect(checks[0].panels).toHaveLength(2);
    const list = buildHardwareList(project([c]), M, HW);
    expect(list.lines.find((l) => l.key.endsWith(':hinge'))).toBeUndefined();
    expect(list.lines.some((l) => l.hardwareId === 'blum:aventos-hf' && l.code?.startsWith('22F'))).toBe(true);
    // HF-nél pántfurat sincs a frontokon
    expect(cabinetDrills(c, M, HW).some((r) => r.hardware === HW.find((h) => h.id === c.hardware.hinge)?.name)).toBe(false);
  });

  it('AVENTOS HK: pántok a front szélessége szerint, TIP-ON-nal fogantyú nélkül', () => {
    const c = cab({ width: 1000, height: 400, plinth: 0, root: flapRoot() }, { lift: 'blum:aventos-hk', motion: 'blum:tipon-lift' });
    const list = buildHardwareList(project([c]), M, HW);
    expect(list.lines.find((l) => l.key.endsWith(':hinge'))!.qty).toBe(3);
    expect(list.lines.find((l) => l.key.endsWith(':handle'))).toBeUndefined();
    expect(list.lines.find((l) => l.key.endsWith(':motion'))!.qty).toBe(1);
  });

  it('túl nehéz front esetén figyelmeztetés kerül a vasalatlistára', () => {
    const c = cab({ width: 1200, height: 600, plinth: 0, root: flapRoot() }, { lift: 'blum:aventos-hkxs' });
    const list = buildHardwareList(project([c]), M, HW);
    expect(list.warnings.length).toBe(1);
  });

  it('régi terv betöltésekor a bukóajtó egyszerű pántos marad (nincs automatikus felnyíló)', () => {
    const c = newCabinet();
    const old = { ...c, hardware: { hinge: null, slide: null, shelfSupport: null, connector: null, handle: null, leg: null, extras: [] } } as unknown as Cabinet;
    const p = normalizeProject(project([old]), M, HW);
    expect(p.cabinets[0].hardware.lift).toBeNull();
    expect(p.cabinets[0].hardware.motion).toBeNull();
  });
});
