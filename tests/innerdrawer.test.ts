import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { buildHardwareList, doorHingePositions, hingePositionsAvoiding } from '../src/model/hardware';
import { applyFront, cellFront } from '../src/model/sketch';
import { drawerStack, findZone, isInnerHost, innerDrawerCount, innerKindOf, isInnerStack, setInnerDrawers, setInnerKind, setZoneFront } from '../src/model/zones';
import { buildCutList } from '../src/model/cutlist';
import { BLUM_HARDWARE } from '../src/model/blumCatalog';
import type { Hardware } from '../src/model/types';
import { withInnerMetalDefault } from '../src/model/innerMetal';

const M = DEFAULT_MATERIALS;

function tallWithInner(n = 2, door: 'door-left' | 'door-right' | 'door-double' = 'door-left') {
  const root = setInnerDrawers({ ...newZone(), shelves: 3, front: { type: door, count: 0 } }, n);
  return newCabinet({ width: 600, height: 2000, depth: 580, root });
}

describe('belső fiók', () => {
  it('az ajtós rekeszbe tett belső fiókok mögött az ajtó megmarad', () => {
    const c = tallWithInner(2);
    expect(c.root.front.type).toBe('door-left');
    expect(innerDrawerCount(c.root)).toBe(2);
    const g = buildCabinet(c, M);
    expect(g.panels.filter((p) => p.role === 'door')).toHaveLength(1);
    const fronts = g.panels.filter((p) => p.role === 'drawer-front');
    expect(fronts).toHaveLength(2);
    expect(fronts.every((p) => p.inner)).toBe(true);
    expect(g.warnings.filter((w) => w.includes('két front'))).toEqual([]);
  });

  it('a belső elő a korpusz elülső éle mögött van, az ajtó előtte', () => {
    const c = tallWithInner(2);
    const g = buildCabinet(c, M);
    const f = g.panels.find((p) => p.role === 'drawer-front')!;
    const door = g.panels.find((p) => p.role === 'door')!;
    expect(f.center[2] + f.size[2] / 2).toBeLessThanOrEqual(c.depth - 3 + 0.01);
    expect(door.center[2] - door.size[2] / 2).toBeGreaterThanOrEqual(c.depth - 0.01);
  });

  it('a pánt oldalán távtartó léc, a fiók keskenyebb', () => {
    const c = tallWithInner(2, 'door-left');
    const g = buildCabinet(c, M);
    const sp = g.panels.filter((p) => p.role === 'spacer');
    expect(sp).toHaveLength(2);
    expect(sp.every((p) => p.name.includes('bal'))).toBe(true);
    const f = g.panels.find((p) => p.role === 'drawer-front')!;
    // bal oldal: 18 (oldal) + 18 (léc) + 2 hézag
    expect(f.center[0] - f.size[0] / 2).toBeCloseTo(18 + 18 + 2, 1);
    expect(f.center[0] + f.size[0] / 2).toBeCloseTo(600 - 18 - 2, 1);
  });

  it('kétszárnyú ajtónál mindkét oldalon távtartó', () => {
    const g = buildCabinet(tallWithInner(1, 'door-double'), M);
    expect(g.panels.filter((p) => p.role === 'spacer')).toHaveLength(2);
  });

  it('beugrás nélküli (155°) pántnál nem kell távtartó', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const zero = hw.find((h) => h.category === 'hinge' && /beugrás nélkül/.test(h.name))!;
    const c = tallWithInner(2, 'door-left');
    c.hardware = { ...c.hardware, hinge: zero.id };
    const g = buildCabinet(c, M, hw);
    expect(g.panels.filter((p) => p.role === 'spacer')).toHaveLength(0);
    c.construction = { ...c.construction, drawer: { ...c.construction.drawer, innerSpacer: 'hinge' } };
    expect(buildCabinet(c, M, hw).panels.filter((p) => p.role === 'spacer')).toHaveLength(2);
  });

  it('a pántok kikerülik a belső fiókok sínjét', () => {
    const c = tallWithInner(2);
    const g = buildCabinet(c, M);
    const door = g.panels.find((p) => p.role === 'door')!;
    expect(door.hingeAvoid?.length).toBe(2);
    const pos = doorHingePositions(door, door.size[1], 4);
    for (const v of pos) for (const [a, b] of door.hingeAvoid!) expect(v > a && v < b).toBe(false);
  });

  it('pánthely-kerülés: az ütköző pánt a legközelebbi szabad helyre csúszik', () => {
    const p = hingePositionsAvoiding(2000, 2, [[-950, -800]]);
    expect(p[0]).toBeCloseTo(-800, 5);
    expect(p[1]).toBeCloseTo(900, 5);
  });

  it('új takaró ajtó a részekre nem törli a belső fiókokat', () => {
    const c = tallWithInner(2);
    const root = setZoneFront(c.root, c.root.id, (z) => ({ ...z, front: { type: 'door-double', count: 0 } }));
    expect(innerDrawerCount(root)).toBe(2);
    // fiókelő takaró front viszont igen
    const root2 = setZoneFront(c.root, c.root.id, (z) => ({ ...z, front: { type: 'drawers', count: 2 } }));
    expect(innerDrawerCount(root2)).toBe(0);
  });

  it('darabszám módosítása és törlése', () => {
    let z = setInnerDrawers({ ...newZone(), front: { type: 'door-right', count: 0 } }, 2);
    z = setInnerDrawers(z, 3);
    expect(innerDrawerCount(z)).toBe(3);
    z = setInnerDrawers(z, 0);
    expect(innerDrawerCount(z)).toBe(0);
    expect(z.split).toBeUndefined();
    expect(z.front.type).toBe('door-right');
  });

  it('rajzolóban: belső fiók a cellára, a közös ajtó megmarad', () => {
    const c = tallWithInner(2);
    const lower = c.root.split!.children[0];
    expect(isInnerStack(lower)).toBe(true);
    expect(cellFront(c.root, lower.id).kind).toBe('inner-drawers');
    const upper = c.root.split!.children[1];
    const r = applyFront(c.root, [upper.id], 'inner-drawers', 2);
    expect(r.front.type).toBe('door-left');
    expect(innerDrawerCount(r)).toBe(4);
  });

  it('vasalatlista: belső fiókhoz sín, METABOX-nál belső előlaprögzítő', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const meta = hw.find((h) => h.id.includes('metabox-M'))!;
    const c = tallWithInner(2);
    c.hardware = { ...c.hardware, slide: meta.id };
    const list = buildHardwareList({ id: 'p', name: 'p', cabinets: [c], room: { width: 4000, depth: 3000, height: 2600 } } as never, M, hw);
    const inner = list.lines.find((l) => l.code === 'ZIF.3000');
    expect(inner?.qty).toBe(2);
    // belső fióknál alapból nincs fogantyú
    const h = list.lines.find((l) => l.key.endsWith(':handle'));
    expect(h?.qty ?? 0).toBe(1);
  });

  it('gyári fém belső előlap (LEGRABOX): nincs lapból elő, a vasalatlistában profil + előlaptartó', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const legra = hw.find((h) => h.id === 'blum:legrabox-M')!;
    expect(legra.drawer?.innerMetal?.code).toBe('ZV7.1043C01');
    const c = tallWithInner(2);
    c.root = setInnerKind(c.root, 'metal');
    expect(innerKindOf(c.root)).toBe('metal');
    c.hardware = { ...c.hardware, slide: legra.id };
    const g = buildCabinet(c, M, hw);
    const fronts = g.panels.filter((p) => p.role === 'drawer-front' && p.inner);
    expect(fronts).toHaveLength(2);
    expect(fronts.every((p) => p.metal?.code === 'ZV7.1043C01')).toBe(true);
    expect(fronts[0].edgesL + fronts[0].edgesW).toBe(0);
    // a profil vágott hossza: LW − 126 (LW = a távtartó utáni belső szélesség)
    const bottom = g.panels.find((p) => p.role === 'drawer-bottom')!;
    const lw = bottom.size[0] + 35;
    expect(fronts[0].metal!.cut).toBe(Math.round(lw - 126));
    const project = { id: 'p', name: 'p', cabinets: [c], room: { width: 4000, depth: 3000, height: 2600 } } as never;
    const cut = buildCutList(project, M, hw);
    expect(cut.rows.some((r) => /belső előlap/i.test(r.name))).toBe(false);
    const list = buildHardwareList(project, M, hw);
    expect(list.lines.find((l) => l.code === 'ZV7.1043C01')?.qty).toBe(2);
    expect(list.lines.find((l) => l.code === 'ZI7.0MS0')?.qty).toBe(2);
    // a csavaros előlaprögzítő nem kell a fém elős belső fiókhoz
    expect(list.lines.find((l) => l.code === 'ZF7M7002')).toBeUndefined();
  });

  it('alapból gyári fém elő (LEGRABOX), előlaptartóval; kifejezett lapból választásnál bútorlap', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const c = tallWithInner(2);
    c.hardware = { ...c.hardware, slide: 'blum:legrabox-K' };
    const g = buildCabinet(c, M, hw);
    const fronts = g.panels.filter((p) => p.role === 'drawer-front' && p.inner);
    expect(fronts.every((p) => p.metal?.holder === 'ZI7.0KS0')).toBe(true);
    c.root = setInnerKind(c.root, 'wood');
    const g2 = buildCabinet(c, M, hw);
    expect(g2.panels.filter((p) => p.role === 'drawer-front' && p.inner).every((p) => !p.metal)).toBe(true);
  });

  it('új belső fióknál ha a fiókrendszernek nincs fém előlapja, a belső rész LEGRABOX M-re vált', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const meta = hw.find((h) => h.id.includes('metabox-M'))!;
    const c = newCabinet({ width: 600, height: 2000, depth: 580, root: { ...newZone(), shelves: 3, front: { type: 'door-left', count: 0 } } });
    c.hardware = { ...c.hardware, slide: meta.id };
    const z = withInnerMetalDefault(c, hw, setInnerDrawers(c.root, 2));
    c.root = z;
    const g = buildCabinet(c, M, hw);
    const fronts = g.panels.filter((p) => p.role === 'drawer-front' && p.inner);
    expect(fronts).toHaveLength(2);
    expect(fronts.every((p) => p.metal?.code === 'ZV7.1043C01')).toBe(true);
  });

  it('fiók hossza (NL) kézzel: ha befér, azt használja; ha nem, figyelmeztet', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const c = newCabinet({ width: 600, height: 720, depth: 560, root: drawerStack({ ...newZone(), front: { type: 'drawers', count: 2 } }, 2, false) });
    c.hardware = { ...c.hardware, slide: 'blum:legrabox-M' };
    const g = buildCabinet(c, M, hw);
    const auto = g.drawers[0].nl;
    expect(auto).toBeGreaterThan(400);
    c.hardware = { ...c.hardware, slideNl: '400' };
    expect(buildCabinet(c, M, hw).drawers.every((d) => d.nl === 400)).toBe(true);
    c.hardware = { ...c.hardware, slideNl: '650' };
    const g3 = buildCabinet(c, M, hw);
    expect(g3.drawers.every((d) => d.nl === auto)).toBe(true);
    expect(g3.warnings.some((w) => w.includes('NL 650'))).toBe(true);
  });

  it('fém belső előlap nélküli rendszernél lapból készül, figyelmeztetéssel', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const meta = hw.find((h) => h.id.includes('metabox-M'))!;
    const c = tallWithInner(1);
    c.root = setInnerKind(c.root, 'metal');
    c.hardware = { ...c.hardware, slide: meta.id };
    const g = buildCabinet(c, M, hw);
    const f = g.panels.find((p) => p.role === 'drawer-front' && p.inner)!;
    expect(f.metal).toBeUndefined();
    expect(g.warnings.some((w) => w.includes('nincs gyári fém belső előlap'))).toBe(true);
  });

  it('fiókelő mögött: egy kattintással a front marad, alul a doboz, fölötte a belső fiók', () => {
    const hw = BLUM_HARDWARE as Hardware[];
    const legra = hw.find((h) => h.id === 'blum:legrabox-M')!;
    const stack = drawerStack({ ...newZone() }, 2, false);
    const upper = stack.split!.children[1];
    const root = { ...stack, split: { ...stack.split!, sizes: [null, null] } };
    const r2 = { ...root, split: { ...root.split!, children: [root.split!.children[0], setInnerDrawers(upper, 1, 150)] } };
    const c = newCabinet({ width: 600, height: 760, depth: 560, root: r2 });
    c.hardware = { ...c.hardware, slide: legra.id };
    const host = findZone(c.root, upper.id)!;
    expect(isInnerHost(host)).toBe(true);
    const g = buildCabinet(c, M, hw);
    const fronts = g.panels.filter((p) => p.role === 'drawer-front');
    expect(fronts.filter((p) => !p.inner)).toHaveLength(2);
    expect(fronts.filter((p) => p.inner)).toHaveLength(1);
    // a felső fiókelő akkora, mint az alsó (a front nem változik)
    const outer = fronts.filter((p) => !p.inner).sort((a, b) => a.center[1] - b.center[1]);
    expect(Math.abs(outer[0].size[1] - outer[1].size[1])).toBeLessThan(1);
    // a külső doboz a belső fiók alatt
    const innerF = fronts.find((p) => p.inner)!;
    const bottoms = g.panels.filter((p) => p.role === 'drawer-bottom' && p.drawer === outer[1].drawer);
    expect(bottoms).toHaveLength(1);
    expect(bottoms[0].center[1]).toBeLessThan(innerF.center[1] - innerF.size[1] / 2);
    expect(g.warnings.filter((w) => /két front|több részt/.test(w))).toEqual([]);
  });

  it('felosztott fiók felső része belső fiók lesz: automatikusan közös fiókelő', () => {
    const stack = drawerStack({ ...newZone() }, 2, false);
    const upper = stack.split!.children[1];
    const next = setZoneFront(stack, upper.id, (z) => drawerStack({ ...z, split: undefined }, 1, true));
    expect(isInnerHost(next)).toBe(true);
    expect(next.front.type).toBe('drawers');
    expect(next.split!.children[0].front.type).toBe('none');
    expect(isInnerStack(next.split!.children[1])).toBe(true);
    // 3 fiókos oszlopban csak az alatta lévő fiókkal vonódik össze
    const s3 = drawerStack({ ...newZone() }, 3, false);
    const top = s3.split!.children[2];
    const n3 = setZoneFront(s3, top.id, (z) => drawerStack({ ...z, split: undefined }, 1, true));
    expect(n3.split!.children).toHaveLength(2);
    expect(isInnerHost(n3.split!.children[1])).toBe(true);
  });
});
