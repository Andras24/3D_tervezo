import { describe, expect, it } from 'vitest';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, newCabinet, newZone } from '../src/model/defaults';
import { buildDrillList, buildHardwareList, cabinetDrills, connectorsPerJoint, hingeCount, hingePositions } from '../src/model/hardware';
import type { Project } from '../src/model/types';

const M = DEFAULT_MATERIALS;
const H = DEFAULT_HARDWARE;
const project = (cabs = [newCabinet()]): Project => ({
  version: 1,
  id: 'p',
  name: 'teszt',
  room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true },
  cabinets: cabs,
  updatedAt: '',
});

describe('vasalat és furatlista', () => {
  it('pántszám az ajtó magassága szerint', () => {
    expect(hingeCount(700)).toBe(2);
    expect(hingeCount(1200)).toBe(3);
    expect(hingeCount(1800)).toBe(4);
    expect(hingeCount(2100)).toBe(5);
  });

  it('pántok egyenletesen oszlanak a nyíló él mentén', () => {
    const p = hingePositions(1000, 3);
    expect(p).toHaveLength(3);
    expect(p[0]).toBeCloseTo(-400);
    expect(p[2]).toBeCloseTo(400);
  });

  it('összekötők száma a mélység szerint', () => {
    expect(connectorsPerJoint(300)).toBe(2);
    expect(connectorsPerJoint(600)).toBe(3);
    expect(connectorsPerJoint(900)).toBe(4);
  });

  it('a vasalatlista a korpuszból számol', () => {
    const sum = buildHardwareList(project(), M, H);
    const hinge = sum.totals.find((t) => t.hardwareId === 'blum:71B3550')!;
    expect(hinge.qty).toBe(2); // egy ajtó, 720 mm → 2 pánt
    const support = sum.totals.find((t) => t.hardwareId === 'hw-polctarto-5')!;
    expect(support.qty).toBe(4); // egy polc × 4
    const handle = sum.totals.find((t) => t.hardwareId === 'hw-fogantyu-128')!;
    expect(handle.qty).toBe(1);
    expect(sum.cost).toBeGreaterThan(0);
  });

  it('a furatlista a könyvtári furatképekből készül', () => {
    const c = newCabinet({ root: { ...newZone(), shelves: 1, front: { type: 'door-left', count: 0 } } });
    const rows = cabinetDrills(c, M, H);
    expect(rows.length).toBeGreaterThan(6);
    expect(rows.every((r) => r.diameter > 0 && r.depth > 0)).toBe(true);
    const doorHole = rows.find((r) => r.panel.startsWith('Ajtó') && r.diameter === 35);
    expect(doorHole).toBeDefined();
    const sum = buildDrillList(project([c]), M, H);
    expect(sum.holes).toBeGreaterThanOrEqual(rows.length);
    expect(sum.panels).toBeGreaterThan(0);
  });

  it('fiókoknál csúszó és fogantyú szerepel', () => {
    const c = newCabinet({ root: { ...newZone(), front: { type: 'drawers', count: 3 } } });
    const sum = buildHardwareList(project([c]), M, H);
    expect(sum.totals.find((t) => t.hardwareId === 'blum:tandembox-antaro-M')!.qty).toBe(3);
    expect(sum.totals.find((t) => t.hardwareId === 'hw-fogantyu-128')!.qty).toBe(3);
  });
});
