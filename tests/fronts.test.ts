import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import type { Zone } from '../src/model/types';
import { cloneZone, drawerStack, isDrawerStack, mergeZone, mergeZoneParts, setZoneFront, splitZone } from '../src/model/zones';

const door = (z: Zone): Zone => ({ ...z, front: { type: 'door-left', count: 0 } });

describe('front és felosztás szabályai', () => {
  it('felosztáskor az ajtó a teljes szekrényen marad, egy ajtó lesz a 3D-ben is', () => {
    const c = newCabinet({ width: 800 });
    c.root = splitZone({ ...c.root, front: { type: 'door-double', count: 0 } }, 'h', 2);
    expect(c.root.front.type).toBe('door-double');
    const doors = buildCabinet(c, DEFAULT_MATERIALS).panels.filter((p) => p.role === 'door');
    expect(doors).toHaveLength(2); // a kétszárnyú ajtó két szárnya, nem négy
  });

  it('ha egy részre ajtót állítok, a teljes szekrény ajtaja megszűnik', () => {
    let root = splitZone({ ...newZone(), front: { type: 'door-double', count: 0 } }, 'h', 2);
    root = setZoneFront(root, root.split!.children[0].id, door);
    expect(root.front.type).toBe('none');
    expect(root.split!.children[0].front.type).toBe('door-left');
  });

  it('ha egy részre fiókot állítok, a takaró ajtó megszűnik (mélyebb szinten is)', () => {
    let root = splitZone({ ...newZone(), front: { type: 'door-left', count: 0 } }, 'v', 2);
    const left = root.split!.children[0].id;
    root = setZoneFront(root, left, (z) => splitZone(z, 'h', 2));
    const deep = root.split!.children[0].split!.children[1].id;
    root = setZoneFront(root, deep, (z) => drawerStack(z, 2));
    expect(root.front.type).toBe('none');
    expect(isDrawerStack(root.split!.children[0].split!.children[1])).toBe(true);
  });

  it('közös front beállítása a részek saját frontjait megszünteti', () => {
    let root = splitZone(newZone(), 'v', 2);
    root = setZoneFront(root, root.split!.children[0].id, door);
    root = setZoneFront(root, root.split!.children[1].id, (z) => drawerStack(z, 3));
    root = setZoneFront(root, root.id, (z) => ({ ...z, front: { type: 'door-double', count: 0 } }));
    expect(root.front.type).toBe('door-double');
    expect(root.split!.children.every((c) => c.front.type === 'none' && !c.split?.children.some((k) => k.front.type !== 'none'))).toBe(true);
  });

  it('nyitottra állítás nem érinti a többi frontot', () => {
    let root = splitZone({ ...newZone(), front: { type: 'door-left', count: 0 } }, 'v', 2);
    root = setZoneFront(root, root.split!.children[0].id, (z) => ({ ...z, front: { type: 'none', count: 0 } }));
    expect(root.front.type).toBe('door-left');
  });

  it('fiókos rekesz felosztásakor a fiókok a részekre kerülnek, nem takarnak két rekeszt', () => {
    const z = splitZone({ ...newZone(), front: { type: 'drawers', count: 3 } }, 'v', 2);
    expect(z.front.type).toBe('none');
    expect(z.split!.children.every(isDrawerStack)).toBe(true);
  });

  it('régi terv: közös ajtó + részfront figyelmeztet', () => {
    const c = newCabinet();
    c.root = splitZone({ ...c.root, front: { type: 'door-left', count: 0 } }, 'h', 2);
    c.root.split!.children[0] = door(c.root.split!.children[0]);
    expect(buildCabinet(c, DEFAULT_MATERIALS).warnings.some((w) => /két front/.test(w))).toBe(true);
  });

  it('osztóelem nélküli egybevonás nem ad hozzá lapvastagságot, és megtartja a zóna azonosítóját', () => {
    const z = splitZone(newZone(), 'v', 3);
    z.split!.sizes = [300, 300, 300];
    const ids = z.split!.children.slice(0, 2).map((c) => c.id);
    expect(mergeZoneParts(z, ids, 18).split!.sizes[0]).toBe(600);
    const all = mergeZoneParts(z, z.split!.children.map((c) => c.id), 18);
    expect(all.id).toBe(z.id);
  });

  it('fiókok egybevonásakor a fiókok száma összeadódik', () => {
    const z = drawerStack(newZone(), 3);
    const m = mergeZoneParts({ ...z, split: { ...z.split!, children: z.split!.children, sizes: [null, null, null] } }, z.split!.children.slice(0, 2).map((c) => c.id), 18);
    expect(m.split!.children[0].front).toMatchObject({ type: 'drawers', count: 2 });
    expect(mergeZone(z).front).toMatchObject({ type: 'drawers', count: 3 });
  });

  it('másoláskor az osztóelem-beállítás megmarad', () => {
    const z = splitZone(newZone(), 'v', 2, false);
    let n = 0;
    expect(cloneZone(z, () => `x${n++}`).split!.divider).toBe(false);
  });
});

describe('sorrend a 3D szerint', () => {
  it('egymás fölötti részek felülről lefelé listázódnak', async () => {
    const { visualOrder, partNumber } = await import('../src/model/zones');
    const z = splitZone(newZone(), 'h', 3);
    const order = visualOrder(z.split!.children, true);
    expect(order.map((o) => o.index)).toEqual([2, 1, 0]);
    expect(order.map((o) => o.num)).toEqual([1, 2, 3]);
    expect(partNumber(z, 2)).toBe(1);
    expect(partNumber(splitZone(newZone(), 'v', 3), 0)).toBe(1);
  });
});
