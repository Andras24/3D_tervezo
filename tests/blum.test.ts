import { describe, expect, it } from 'vitest';
import { BLUM_HARDWARE } from '../src/model/blumCatalog';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, defaultHardwareChoice, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet, pickNominalLength } from '../src/model/geometry';
import { aventosFor, buildHardwareList } from '../src/model/hardware';
import type { Cabinet, Project } from '../src/model/types';

const M = DEFAULT_MATERIALS;
const H = DEFAULT_HARDWARE;
const byId = (id: string) => BLUM_HARDWARE.find((h) => h.id === id)!;

const proj = (cabs: Cabinet[]): Project => ({ version: 1, id: 'p', name: 't', room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true }, cabinets: cabs, updatedAt: '' });

/** Bukóajtós felső szekrény Blum pánttal. */
function flapCab(height: number): Cabinet {
  return newCabinet({
    height,
    depth: 320,
    plinth: 0,
    root: { ...newZone(), front: { type: 'flap', count: 1 } },
    hardware: { ...defaultHardwareChoice(H), hinge: 'blum:71B3550' },
  });
}

/** 600 × 720 × 560-as korpusz három fiókkal, a megadott fiókrendszerrel. */
function drawerCab(slide: string, depth = 560): Cabinet {
  return newCabinet({
    depth,
    root: { ...newZone(), front: { type: 'drawers', count: 3 } },
    hardware: { ...defaultHardwareChoice(H), slide },
  });
}

describe('Blum katalógus', () => {
  it('a cikkszámok a katalógus mintáját követik', () => {
    const antaro = byId('blum:tandembox-antaro-M').drawer!;
    expect(antaro.lengths.find((l) => l.nl === 270)).toEqual({ nl: 270, code: '578.2701M', sideCode: '378M2702SA' });
    expect(antaro.lengths.find((l) => l.nl === 500)).toEqual({ nl: 500, code: '578.5001M', sideCode: '378M5002SA' });
    expect(antaro.lengths.find((l) => l.nl === 650)?.code).toBe('576.6501M');
    expect(byId('blum:legrabox-M').drawer!.lengths.find((l) => l.nl === 650)?.code).toBe('753.6501S');
    expect(byId('blum:legrabox-C').drawer!.lengths.find((l) => l.nl === 450)?.sideCode).toBe('780C4502S');
    expect(byId('blum:movento-760h').drawer!.lengths.find((l) => l.nl === 500)?.code).toBe('760H5000S');
    expect(byId('blum:tandem-560h').drawer!.lengths.find((l) => l.nl === 250)?.code).toBe('560H2500B');
    expect(byId('blum:71B3550').code).toBe('71B3550');
  });

  it('nincsenek ismétlődő azonosítók', () => {
    const ids = H.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a leghosszabb beférő NL-t választja (NL + 3 mm helyigény)', () => {
    const sys = byId('blum:tandembox-antaro-M').drawer!;
    expect(pickNominalLength(sys, 555)).toBe(550);
    expect(pickNominalLength(sys, 500)).toBe(450);
    expect(pickNominalLength(sys, 200)).toBeNull();
  });

  it('TANDEMBOX antaro M: fenéklap LW − 75 × NL − 24, hátfal LW − 87 × 84, fa káva nélkül', () => {
    const g = buildCabinet(drawerCab('blum:tandembox-antaro-M'), M, H);
    const lw = 600 - 2 * 18;
    const bottoms = g.panels.filter((p) => p.role === 'drawer-bottom');
    const backs = g.panels.filter((p) => p.role === 'drawer-back');
    expect(bottoms).toHaveLength(3);
    expect(g.panels.some((p) => p.role === 'drawer-side' || p.role === 'drawer-front-inner')).toBe(false);
    expect(g.drawers.map((d) => d.nl)).toEqual([550, 550, 550]);
    expect(bottoms[0].size[0]).toBe(lw - 75);
    expect(bottoms[0].size[2]).toBe(550 - 24);
    expect(bottoms[0].thickness).toBe(16);
    expect(backs[0].size[0]).toBe(lw - 87);
    expect(backs[0].size[1]).toBe(84);
  });

  it('vezetősín fa fiókhoz: belső szélesség LW − 42, fiókhossz NL − 10', () => {
    const g = buildCabinet(drawerCab('blum:tandem-560h', 500), M, H);
    const sides = g.panels.filter((p) => p.role === 'drawer-side');
    const lw = 600 - 2 * 18;
    const inner = Math.abs(sides[1].center[0] - sides[0].center[0]) - sides[0].size[0];
    expect(inner).toBeCloseTo(lw - 42);
    expect(sides[0].size[2]).toBe(g.drawers[0].nl - 10);
  });

  it('a vasalatlistán az NL szerinti sín- és káva-cikkszám szerepel', () => {
    const p: Project = { version: 1, id: 'p', name: 't', room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true }, cabinets: [drawerCab('blum:tandembox-antaro-M')], updatedAt: '' };
    const sum = buildHardwareList(p, M, H);
    const rail = sum.totals.find((t) => t.code === '578.5501M');
    const sides = sum.totals.find((t) => t.code === '378M5502SA');
    expect(rail?.qty).toBe(3);
    expect(sides?.qty).toBe(3);
  });

  it('Blum pántnál pántonként egy szerelőtalpat számol', () => {
    const cab = newCabinet({ root: { ...newZone(), front: { type: 'door-left', count: 1 } }, hardware: { ...defaultHardwareChoice(H), hinge: 'blum:71B3550' } });
    const sum = buildHardwareList(proj([cab]), M, H);
    const hinges = sum.totals.find((t) => t.code === '71B3550')!;
    const plates = sum.totals.find((t) => t.code === '173L6100')!;
    expect(hinges.qty).toBeGreaterThan(0);
    expect(plates.qty).toBe(hinges.qty);
  });

  it('bukóajtónál AVENTOS HK top készlet a teljesítményfaktor szerint, pánt nélkül', () => {
    const sum = buildHardwareList(proj([flapCab(360)]), M, H);
    expect(sum.totals.some((t) => t.code === '71B3550')).toBe(false);
    // 597 × 357 × 18 mm tölgy előlap ≈ 2,7 kg + 2 × 0,15 kg fogantyú → LF ≈ 1070: a 22K2300 és a 22K2500
    // tartományába is esik, átfedésnél az erősebb a javasolt.
    expect(sum.totals.find((t) => t.code === '22K2500')?.qty).toBe(1);
    expect(sum.totals.find((t) => t.code === '22K8000')?.qty).toBe(1);
    expect(sum.totals.find((t) => t.code === '20S4200')?.qty).toBe(1);
  });

  it('600 mm fölötti bukóajtónál AVENTOS HS top a magasság szerint, emelőkarral és tartozékokkal', () => {
    // 720 mm-es korpusz lábazat nélkül: 717 mm-es előlap → KH 650–800: 22S2800.
    const sum = buildHardwareList(proj([flapCab(720)]), M, H);
    expect(sum.totals.find((t) => t.code === '22S2800')?.qty).toBe(1);
    for (const code of ['22S3500', '22.8000', '20S4200']) expect(sum.totals.find((t) => t.code === code)?.qty).toBe(1);
    expect(sum.totals.some((t) => t.code?.startsWith('22K'))).toBe(false);
    expect(sum.totals.some((t) => t.code === '71B3550' || t.code === '173L6100')).toBe(false);
  });

  it('a HL top emelőkar magasság és súly szerint illeszkedik', () => {
    const hl = H.filter((h) => h.lift?.system === 'AVENTOS HL top');
    const onlyHl = [...hl, ...H.filter((h) => !h.lift)];
    const g = buildCabinet(flapCab(450), M, H);
    const door = g.panels.find((p) => p.role === 'door')!;
    const a = aventosFor(door, onlyHl, true);
    expect(a.kit?.code).toBe('22L2500');
    expect(a.arm?.code).toBe('22L3800');
  });

  it('800 mm fölötti bukóajtónál jelzi, hogy kézi választás kell', () => {
    const g = buildCabinet(flapCab(1000), M, H);
    const door = g.panels.find((p) => p.role === 'door')!;
    const a = aventosFor(door, H, true);
    expect(a.kit).toBeUndefined();
    expect(a.problem).toMatch(/nincs egyrészes AVENTOS/);
    expect(buildHardwareList(proj([flapCab(1000)]), M, H).totals.some((t) => t.missing && t.name.includes('AVENTOS'))).toBe(true);
  });
});
