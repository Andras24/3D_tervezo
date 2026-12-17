import { describe, expect, it } from 'vitest';
import { DEFAULT_MATERIALS, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { canDeleteShelf, deleteShelf, listShelves, moveShelf } from '../src/model/shelfEdit';
import { splitZone } from '../src/model/zones';

const M = DEFAULT_MATERIALS;
const T = 18;
const geoOf = (c: ReturnType<typeof newCabinet>) => buildCabinet(c, M);

describe('lerakott polcok utólag', () => {
  it('fix polc: listázás, mozgatás a két szomszéd összegét tartva, törlés', () => {
    const c = newCabinet({ width: 600, height: 720 });
    c.root = splitZone({ ...c.root, shelves: 0, front: { type: 'door-left', count: 0 } }, 'h', 2, true);
    c.root.split!.sizes = [300, null];
    let g = geoOf(c);
    const t = g.panels.find((p) => p.role === 'side')!.size[0] || T;
    const items = listShelves(c.root, g.zones, t);
    expect(items).toHaveLength(1);
    expect(items[0].dir).toBe('h');
    expect(Math.round(items[0].before)).toBe(300);
    const span = items[0].span;
    const box = g.zones.find((z) => z.zoneId === c.root.id)!;
    c.root = moveShelf(c.root, items[0], 200, box, t);
    g = geoOf(c);
    const it2 = listShelves(c.root, g.zones, t)[0];
    expect(Math.round(it2.before)).toBe(200);
    expect(Math.round(it2.span)).toBe(Math.round(span));
    // nem mehet a szélén túl
    c.root = moveShelf(c.root, it2, 5000, box, t);
    expect(Math.round(listShelves(c.root, geoOf(c).zones, t)[0].after)).toBe(20);
    // törlés: egy rekesz marad, a közös ajtó megmarad
    const root = deleteShelf(c.root, listShelves(c.root, geoOf(c).zones, t)[0], box, t);
    expect(root.split).toBeUndefined();
    expect(root.id).toBe(c.root.id);
    expect(root.front.type).toBe('door-left');
  });

  it('válaszfal három rész között: csak a két érintett rész változik', () => {
    const c = newCabinet({ width: 900 });
    c.root = splitZone({ ...c.root, shelves: 0 }, 'v', 3, true);
    const g = geoOf(c);
    const items = listShelves(c.root, g.zones, T);
    expect(items.map((i) => i.dir)).toEqual(['v', 'v']);
    const box = g.zones.find((z) => z.zoneId === c.root.id)!;
    const before3 = items[1].after;
    c.root = moveShelf(c.root, items[0], items[0].before - 50, box, T);
    const after = listShelves(c.root, geoOf(c).zones, T);
    expect(Math.round(after[1].after)).toBe(Math.round(before3));
    expect(Math.round(after[0].after)).toBe(Math.round(items[0].after + 50));
  });

  it('állítható polc mozgatása és egyenkénti törlése', () => {
    const c = newCabinet({ height: 720 });
    c.root = { ...newZone(), id: c.root.id, shelves: 2 };
    const g = geoOf(c);
    const items = listShelves(c.root, g.zones, T);
    expect(items).toHaveLength(2);
    const box = g.zones.find((z) => z.zoneId === c.root.id)!;
    c.root = moveShelf(c.root, items[0], 150, box, T);
    expect(Math.round(listShelves(c.root, geoOf(c).zones, T)[0].before)).toBe(150);
    const upper = listShelves(c.root, geoOf(c).zones, T)[1];
    const r2 = deleteShelf(c.root, upper, box, T);
    expect(r2.shelves).toBe(1);
    expect(Math.round(listShelves(r2, buildCabinet({ ...c, root: r2 }, M).zones, T)[0].before)).toBe(150);
  });

  it('tovább osztott részek közti lap nem törölhető', () => {
    let z = splitZone(newZone(), 'h', 2, true);
    z = { ...z, split: { ...z.split!, children: [splitZone(z.split!.children[0], 'v', 2), z.split!.children[1]] } };
    z = { ...z, split: { ...z.split!, children: [...z.split!.children, newZone()], sizes: [null, null, null] } };
    expect(canDeleteShelf(z, { kind: 'seam', zoneId: z.id, index: 0 })).toBe(false);
  });
});

describe('két részes felosztás tovább osztott résszel', () => {
  it('a fix polc törlése után a részek maradnak, lap nélkül', () => {
    const c = newCabinet({ height: 720 });
    let z = splitZone({ ...c.root, shelves: 0 }, 'h', 2, true);
    z = { ...z, split: { ...z.split!, sizes: [400, null], children: [splitZone(z.split!.children[0], 'v', 2), z.split!.children[1]] } };
    c.root = z;
    const g = buildCabinet(c, M);
    const it = listShelves(c.root, g.zones, T).find((s) => s.ref.zoneId === z.id)!;
    expect(canDeleteShelf(z, it.ref)).toBe(true);
    const r = deleteShelf(z, it, g.zones.find((b) => b.zoneId === z.id)!, T);
    expect(r.split!.divider).toBe(false);
    expect(r.split!.sizes[0]).toBe(400 + T);
    expect(r.split!.children[0].split).toBeDefined();
  });
});
