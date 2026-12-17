import { describe, expect, it } from 'vitest';
import { BLUM_HARDWARE } from '../src/model/blumCatalog';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, defaultHardwareChoice, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet, pickNominalLength } from '../src/model/geometry';
import { buildHardwareList } from '../src/model/hardware';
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

  it('TANDEMBOX: a hátfal a fenéklap mögött áll; LEGRABOX/METABOX: a fenéklapon', () => {
    const lo = (p: { center: number[]; size: number[] }, i: number) => p.center[i] - p.size[i] / 2;
    const hi = (p: { center: number[]; size: number[] }, i: number) => p.center[i] + p.size[i] / 2;
    const t = buildCabinet(drawerCab('blum:tandembox-antaro-M'), M, H).panels;
    const [tb, tk] = [t.find((p) => p.role === 'drawer-bottom')!, t.find((p) => p.role === 'drawer-back')!];
    expect(lo(tk, 1)).toBeCloseTo(lo(tb, 1));
    expect(lo(tb, 2)).toBeCloseTo(hi(tk, 2));
    const l = buildCabinet(drawerCab('blum:legrabox-M'), M, H).panels;
    const [lb, lk] = [l.find((p) => p.role === 'drawer-bottom')!, l.find((p) => p.role === 'drawer-back')!];
    expect(lo(lk, 1)).toBeCloseTo(hi(lb, 1));
    expect(lo(lb, 2)).toBeCloseTo(lo(lk, 2));
    const m = buildCabinet(drawerCab('blum:metabox-M'), M, H).panels;
    const lw = 600 - 2 * 18;
    expect(m.find((p) => p.role === 'drawer-back')!.size[0]).toBe(lw - 31);
    expect(m.find((p) => p.role === 'drawer-back')!.size[1]).toBe(71);
    expect(m.find((p) => p.role === 'drawer-bottom')!.size[0]).toBe(lw - 31);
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
    // fiókonként 1 pár hátfalrögzítő (katalógus: Z30M000S.04)
    expect(sum.totals.find((t) => t.code === 'Z30M000S.04')?.qty).toBe(3);
    const lg = buildHardwareList({ ...p, cabinets: [drawerCab('blum:legrabox-M')] }, M, H);
    expect(lg.totals.find((t) => t.code === 'ZB7M000S')?.qty).toBe(3);
    expect(lg.totals.find((t) => t.code === 'ZF7M7002')?.qty).toBe(3);
    expect(sum.totals.find((t) => t.code === 'ZSF.35A2')?.qty).toBe(3);
    const mb = buildHardwareList({ ...p, cabinets: [drawerCab('blum:metabox-M')] }, M, H);
    expect(mb.totals.some((t) => /hátfalrögzítő/.test(t.name))).toBe(false);
  });

  it('Blum pántnál pántonként egy szerelőtalpat számol', () => {
    const cab = newCabinet({ root: { ...newZone(), front: { type: 'door-left', count: 1 } }, hardware: { ...defaultHardwareChoice(H), hinge: 'blum:71B3550' } });
    const sum = buildHardwareList(proj([cab]), M, H);
    const hinges = sum.totals.find((t) => t.code === '71B3550')!;
    const plates = sum.totals.find((t) => t.code === '173L6100')!;
    expect(hinges.qty).toBeGreaterThan(0);
    expect(plates.qty).toBe(hinges.qty);
  });

  it('bukóajtónál AVENTOS HK top készlet a teljesítményfaktor szerint, takarósapkával és előlaprögzítővel', () => {
    const sum = buildHardwareList(proj([flapCab(360)]), M, H);
    // HK top mellett a pántok megmaradnak (a front felső élén), szerelőtalppal.
    expect(sum.totals.find((t) => t.code === '71B3550')?.qty).toBe(2);
    // ≈ 2,6 kg-os front + fogantyú, KH ≈ 357 → LF ≈ 1100: a 22K2300 és a 22K2500 tartományába is esik,
    // átfedésnél az erősebb a javasolt.
    expect(sum.totals.find((t) => t.code === '22K2500')?.qty).toBe(1);
    expect(sum.totals.find((t) => t.code === '22K8000')?.qty).toBe(1);
    expect(sum.totals.find((t) => t.code === '20S4200')?.qty).toBe(1);
  });

  it('túl magas bukóajtónál HK toppal figyelmeztet', () => {
    const sum = buildHardwareList(proj([flapCab(900)]), M, H);
    expect(sum.warnings.length).toBe(1);
    expect(sum.lines.some((l) => l.warning)).toBe(true);
  });
});
