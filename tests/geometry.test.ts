import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, demoProject, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet, childSizes } from '../src/model/geometry';
import { buildCutList } from '../src/model/cutlist';
import { mergeZoneParts, splitZone } from '../src/model/zones';

const M = DEFAULT_MATERIALS;

describe('korpusz geometria', () => {
  it('alap korpusz lapjai', () => {
    const c = newCabinet();
    const g = buildCabinet(c, M);
    const side = g.panels.find((p) => p.role === 'side')!;
    expect([side.length, side.width, side.thickness]).toEqual([720, 557, 18]);
    const top = g.panels.find((p) => p.role === 'top')!;
    expect([top.length, top.width]).toEqual([564, 557]);
    const back = g.panels.find((p) => p.role === 'back')!;
    expect([back.length, back.width, back.thickness]).toEqual([620, 600, 3]);
    const door = g.panels.find((p) => p.role === 'door')!;
    // Ráütődő ajtó: szélesség 600 - 3 fuga, magasság 720-100 - 3
    expect(door.size[0]).toBeCloseTo(597);
    expect(door.size[1]).toBeCloseTo(617);
    expect(door.edgesL + door.edgesW).toBe(4);
    expect(g.panels.filter((p) => p.role === 'shelf')).toHaveLength(1);
    expect(g.warnings).toEqual([]);
  });

  it('függőleges felosztás válaszfallal', () => {
    const c = newCabinet({ width: 1000 });
    c.root = splitZone(newZone(), 'v', 2, true);
    const g = buildCabinet(c, M);
    expect(g.panels.filter((p) => p.role === 'divider')).toHaveLength(1);
    const leaves = g.zones.filter((z) => z.leaf);
    expect(leaves).toHaveLength(2);
    expect(leaves[0].x1 - leaves[0].x0).toBeCloseTo((1000 - 36 - 18) / 2);
  });

  it('fix és automatikus méretek', () => {
    const z = splitZone(newZone(), 'h', 3, true);
    z.split!.sizes = [200, null, null];
    expect(childSizes(z, 1000, 18)).toEqual([200, 382, 382]);
  });

  it('fiókok', () => {
    const c = newCabinet({ root: { ...newZone(), front: { type: 'drawers', count: 3 } } });
    const g = buildCabinet(c, M);
    expect(g.panels.filter((p) => p.role === 'drawer-front')).toHaveLength(3);
    expect(g.panels.filter((p) => p.role === 'drawer-side')).toHaveLength(6);
    const ds = g.panels.find((p) => p.role === 'drawer-side')!;
    expect(ds.size[2]).toBe(500);
  });

  it('szabásjegyzék összevon', () => {
    const cl = buildCutList(demoProject(), M);
    expect(cl.panelCount).toBeGreaterThan(20);
    const sides = cl.rows.filter((r) => r.name === 'Oldal' && r.cabinet === 'Ajtós alsó');
    expect(sides).toHaveLength(1);
    expect(sides[0].qty).toBe(2);
  });
});

describe('felosztás', () => {
  it('az ajtó felosztáskor nem feleződik meg: a teljes zónán marad', () => {
    const z = splitZone({ ...newZone(), front: { type: 'door-double', count: 0 } }, 'v', 2, true);
    expect(z.front.type).toBe('door-double');
    expect(z.split!.children.map((c) => c.front.type)).toEqual(['none', 'none']);
  });
});

import { buildHardwareList, hingeCount } from '../src/model/hardware';
import { DEFAULT_HARDWARE } from '../src/model/defaults';
import { normalizeProject } from '../src/model/normalize';

describe('vasalatok és szabási méret', () => {
  it('pántszám ajtómagasság szerint', () => {
    expect([hingeCount(700), hingeCount(1200), hingeCount(1900), hingeCount(2300)]).toEqual([2, 3, 4, 5]);
  });

  it('vasalatlista a bemutató tervre', () => {
    const hw = buildHardwareList(demoProject(), M, DEFAULT_HARDWARE);
    const total = (id: string) => hw.totals.find((t) => t.hardwareId === id)?.qty ?? 0;
    // Ajtós alsó: 1 ajtó (617 magas) = 2 pánt; magas: kétszárnyú, 2 × (1600 alatti?) ajtó
    expect(total('blum:71B3550')).toBeGreaterThanOrEqual(2 + 2 * 3);
    expect(total('blum:tandembox-antaro-M')).toBe(3 + 2);
    expect(total('hw-lab-100')).toBe(12);
    expect(total('hw-polctarto-5')).toBe((1 + 4) * 4);
    expect(hw.cost).toBeGreaterThan(0);
  });

  it('szabási méret = kész méret - élzáró', () => {
    const cl = buildCutList(demoProject(), M);
    const door = cl.rows.find((r) => r.name === 'Ajtó' && r.cabinet === 'Ajtós alsó')!;
    expect(door.edgeName).toBe('ABS tölgy 2');
    expect(door.cutLength).toBe(door.length - 4);
    expect(door.cutWidth).toBe(door.width - 4);
    const side = cl.rows.find((r) => r.name === 'Oldal' && r.cabinet === 'Ajtós alsó')!;
    expect(side.cutLength).toBe(720);
    expect(side.cutWidth).toBe(556.2);
    expect(cl.byEdge.length).toBe(2);
  });

  it('régi terv kiegészítése', () => {
    const p = demoProject();
    const old = { ...p, cabinets: p.cabinets.map((c) => {
      const { hardware: _h, ...rest } = c;
      return { ...rest, materials: { carcass: c.materials.carcass, front: c.materials.front, back: c.materials.back, drawer: c.materials.drawer } };
    }) } as unknown as typeof p;
    const n = normalizeProject(old, M, DEFAULT_HARDWARE);
    expect(n.cabinets[0].hardware.hinge).toBe('blum:71B3550');
    expect(n.cabinets[0].materials.edge).toBe('abs-feher-08');
  });
});

describe('szerkezeti szabályok', () => {
  const con = (patch: Partial<ReturnType<typeof newCabinet>['construction']>) => {
    const c = newCabinet();
    c.construction = { ...c.construction, ...patch };
    return c;
  };

  it('felfekvő tető: teljes szélesség, rövidebb oldalak', () => {
    const g = buildCabinet(con({ topJoint: 'over' }), M);
    const top = g.panels.find((p) => p.role === 'top')!;
    expect(top.size[0]).toBe(600);
    const side = g.panels.find((p) => p.role === 'side')!;
    expect(side.size[1]).toBe(702);
  });

  it('merevítőlécek a tető helyett', () => {
    const g = buildCabinet(con({ topType: 'rails', railWidth: 100 }), M);
    expect(g.panels.filter((p) => p.role === 'top')).toHaveLength(0);
    const rails = g.panels.filter((p) => p.role === 'rail');
    expect(rails).toHaveLength(2);
    expect(rails[0].size[2]).toBe(100);
  });

  it('horonyba tolt hátlap', () => {
    const g = buildCabinet(con({ back: 'groove', backInset: 16, grooveDepth: 8 }), M);
    const back = g.panels.find((p) => p.role === 'back')!;
    // Belső szélesség 564 + 2 × 7 mm a horonyba
    expect(back.size[0]).toBe(578);
    expect(back.center[2]).toBeCloseTo(17.5);
    const side = g.panels.find((p) => p.role === 'side')!;
    expect(side.size[2]).toBe(560);
  });

  it('közézáródó ajtó a nyílásban', () => {
    const g = buildCabinet(con({ frontMount: 'inset', gaps: { top: 2, bottom: 2, sides: 2, between: 3 } }), M);
    const door = g.panels.find((p) => p.role === 'door')!;
    expect(door.size[0]).toBeCloseTo(564 - 4);
    expect(door.center[2]).toBeCloseTo(560 - 9);
  });

  it('külön lábazat, fenék az oldalak alatt', () => {
    const g = buildCabinet(con({ plinthType: 'separate', bottomJoint: 'under' }), M);
    const bottom = g.panels.find((p) => p.role === 'bottom')!;
    expect(bottom.size[0]).toBe(600);
    expect(bottom.center[1]).toBe(109);
    const side = g.panels.find((p) => p.role === 'side')!;
    expect(side.size[1]).toBe(720 - 118);
    expect(g.warnings).toEqual([]);
  });

  it('tolóajtó: két szárny átfedéssel, pánt nélkül', () => {
    const c = con({ slidingOverlap: 30 });
    c.width = 1200;
    c.root = { ...newZone(), front: { type: 'sliding', count: 2 } };
    const g = buildCabinet(c, M);
    const doors = g.panels.filter((p) => p.role === 'door');
    expect(doors).toHaveLength(2);
    expect(doors[0].size[0]).toBeCloseTo((1200 - 3 + 30) / 2);
    expect(doors.every((d) => d.hinge === 'slide')).toBe(true);
    expect(doors[0].center[2]).not.toBe(doors[1].center[2]);
  });
});

describe('videók alapján: lapok jelenléte, fiók szabály, szabálykészletek', () => {
  it('kikapcsolt bal oldal: a tető és fenék kitolódik, nincs bal oldallap', () => {
    const c = newCabinet();
    c.parts = { ...c.parts, left: false };
    const g = buildCabinet(c, M);
    expect(g.panels.filter((p) => p.role === 'side')).toHaveLength(1);
    const top = g.panels.find((p) => p.role === 'top')!;
    expect(top.size[0]).toBe(600 - 18);
  });

  it('hátlap nélkül nincs hátlap a listában', () => {
    const c = newCabinet();
    c.parts = { ...c.parts, back: false };
    expect(buildCabinet(c, M).panels.some((p) => p.role === 'back')).toBe(false);
  });

  it('fiók: fix mélység és fix dobozmagasság, oldalhézag', () => {
    const c = newCabinet({ root: { ...newZone(), front: { type: 'drawers', count: 2 } } });
    c.construction = { ...c.construction, drawer: { ...c.construction.drawer, sideGap: 20, topRef: 'height', height: 120, backRef: 'depth', depth: 400 } };
    const g = buildCabinet(c, M);
    const bottom = g.panels.find((p) => p.role === 'drawer-bottom')!;
    expect(bottom.size[0]).toBe(564 - 40);
    expect(bottom.size[2]).toBe(400);
    const side = g.panels.find((p) => p.role === 'drawer-side')!;
    expect(side.size[1]).toBe(120 - 3);
  });

  it('állítható polc visszaállása a szabályból', () => {
    const c = newCabinet();
    c.construction = { ...c.construction, setbacks: { shelf: 50, fixed: 0 } };
    const shelf = buildCabinet(c, M).panels.find((p) => p.role === 'shelf')!;
    expect(shelf.center[2] + shelf.size[2] / 2).toBe(560 - 50);
  });

  it('régi terv: szabálykészletek létrejönnek, a szekrény a hozzá illő készletet kapja', async () => {
    const { normalizeProject } = await import('../src/model/normalize');
    const { DEFAULT_HARDWARE } = await import('../src/model/defaults');
    const p = demoProject();
    const old = { ...p, ruleSets: undefined, defaultRuleSetId: undefined, cabinets: p.cabinets.map((c) => ({ ...c, ruleSetId: undefined, parts: undefined })) } as unknown as typeof p;
    const n = normalizeProject(old, M, DEFAULT_HARDWARE);
    expect(n.ruleSets!.length).toBeGreaterThan(1);
    expect(n.cabinets[0].ruleSetId).toBe('rs-alap');
    expect(n.cabinets[0].parts.back).toBe(true);
  });
});

describe('mágneses illesztés', () => {
  it('a közeli szekrény élére és a hátsó falra ugrik', async () => {
    const { snapMove } = await import('../src/model/snap');
    const a = newCabinet({ x: 0, z: 0 });
    const b = newCabinet({ x: 640, z: 25 });
    const room = { width: 4000, depth: 3000, height: 2600, floor: '', wall: '', showWalls: true };
    const r = snapMove(b, 640, 25, [a, b], room);
    expect(r.x).toBe(600);
    expect(r.z).toBe(0);
    expect(r.guides.x).toEqual([600]);
  });

  it('távol nem illeszt', async () => {
    const { snapMove } = await import('../src/model/snap');
    const a = newCabinet({ x: 0, z: 0 });
    const b = newCabinet({ x: 900, z: 400 });
    const r = snapMove(b, 900, 400, [a, b], null);
    expect([r.x, r.z]).toEqual([900, 400]);
  });
});

describe('nettó belmagasság, láb nélküli korpusz, egybevonás', () => {
  it('a polcok közötti szabad magasság a lapvastagság nélkül', () => {
    const c = newCabinet();
    c.root = { ...newZone(), shelves: 2 };
    const g = buildCabinet(c, M);
    const z = g.zones[0];
    expect(z.openings).toHaveLength(3);
    const op = z.openings!;
    const clear = op[0].y1 - op[0].y0;
    expect(clear).toBeCloseTo((z.y1 - z.y0 - 2 * 18) / 3);
    // A nyílások és a két polc együtt kiadják a teljes belmagasságot.
    const sum = op.reduce((s, o) => s + (o.y1 - o.y0), 0) + 2 * 18;
    expect(sum).toBeCloseTo(z.y1 - z.y0);
  });

  it('láb és lábazat nélkül a korpusz a padlóra áll', () => {
    const base = newCabinet({ width: 600, height: 720, plinth: 100 });
    const c = { ...base, construction: { ...base.construction, plinthType: 'none' as const } };
    const g = buildCabinet(c, M);
    expect(g.panels.some((p) => p.role === 'plinth')).toBe(false);
    expect(g.legs).toHaveLength(0);
    const side = g.panels.find((p) => p.role === 'side')!;
    expect(side.center[1] - side.size[1] / 2).toBe(0);
    expect(side.center[1] + side.size[1] / 2).toBe(720);
  });

  it('két szomszédos rész egybevonva egy rekesz, egy ajtó', () => {
    const a = { ...newZone(), front: { type: 'door-left' as const, count: 0 } };
    const b = { ...newZone(), front: { type: 'door-right' as const, count: 0 } };
    const z = { ...newZone(), split: { dir: 'v' as const, children: [a, b], sizes: [300, 300] } };
    const m = mergeZoneParts(z, [a.id, b.id], 18);
    // Minden rész egybeolvadt, ezért a felosztás megszűnik (nincs 1 részes felosztás).
    expect(m.split).toBeUndefined();
    expect(m.id).toBe(z.id);
    expect(m.front.type).toBe('door-left');
    // Nem szomszédos vagy tovább osztott részek nem vonhatók össze.
    expect(mergeZoneParts(z, [a.id], 18).split!.children).toHaveLength(2);
  });
});

describe('csak lábak lábazat', () => {
  it('nincs lábazati lap, az oldalak a láb tetejéig érnek, lábak vannak', () => {
    const base = newCabinet({ width: 600, height: 720, plinth: 100 });
    const c = { ...base, construction: { ...base.construction, plinthType: 'legs' as const } };
    const g = buildCabinet(c, DEFAULT_MATERIALS);
    expect(g.panels.some((p) => p.role === 'plinth')).toBe(false);
    const side = g.panels.find((p) => p.role === 'side')!;
    expect(side.center[1] - side.size[1] / 2).toBe(100);
    expect(side.center[1] + side.size[1] / 2).toBe(720);
    expect(g.legs.length).toBe(4);
    const wide = buildCabinet({ ...c, width: 1200 }, DEFAULT_MATERIALS);
    expect(wide.legs.length).toBe(6);
    const hw = buildHardwareList({ ...demoProject(), cabinets: [c] }, DEFAULT_MATERIALS, DEFAULT_HARDWARE);
    expect(hw.lines.find((l) => l.key.endsWith(':leg'))?.qty).toBe(4);
  });
});
