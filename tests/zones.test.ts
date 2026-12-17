import { describe, expect, it } from 'vitest';
import { newZone } from '../src/model/defaults';
import {
  countShapesForZones,
  mergeZone,
  mergeZoneParts,
  mirrorZone,
  splitZone,
  transferShapesForSplit,
} from '../src/model/zones';
import type { PanelShape } from '../src/model/types';

const shape = (u: number, v: number): PanelShape => ({ baseU: u, baseV: v, outline: null, cutouts: [] });

describe('zónaműveletek', () => {
  it('felosztás után a méretek és a gyerekek száma rendben', () => {
    const z = splitZone(newZone(), 'v', 3);
    expect(z.split!.children).toHaveLength(3);
    expect(z.split!.sizes).toEqual([null, null, null]);
    expect(z.split!.dir).toBe('v');
  });

  it('a felosztás megszüntetése levélzónát ad', () => {
    const z = mergeZone(splitZone(newZone(), 'h', 2));
    expect(z.split).toBeUndefined();
  });

  it('szomszédos részek egybevonása összeadja a méreteket', () => {
    const z = splitZone(newZone(), 'v', 3, true);
    z.split!.sizes = [300, 400, 500];
    const ids = z.split!.children.slice(0, 2).map((c) => c.id);
    const m = mergeZoneParts(z, ids, 18);
    expect(m.split!.children).toHaveLength(2);
    expect(m.split!.sizes[0]).toBe(300 + 400 + 18);
    expect(m.split!.sizes[1]).toBe(500);
  });

  it('ha minden rész egybeolvad, a felosztás megszűnik', () => {
    const z = splitZone({ ...newZone(), shelves: 2 }, 'v', 2);
    z.split!.sizes = [300, 300];
    // A felosztás a polcokat is továbbadja, így az egybevonás nem veszít el semmit.
    expect(z.split!.children.map((c) => c.shelves)).toEqual([2, 2]);
    const ids = z.split!.children.map((c) => c.id);
    const m = mergeZoneParts(z, ids, 18);
    expect(m.split).toBeUndefined();
    expect(m.id).toBe(z.id);
    expect(m.shelves).toBe(2);
  });

  it('nem szomszédos részek nem vonhatók össze', () => {
    const z = splitZone(newZone(), 'v', 3);
    const ids = [z.split!.children[0].id, z.split!.children[2].id];
    expect(mergeZoneParts(z, ids, 18)).toBe(z);
  });

  it('a felosztás átviszi a lapalakokat az első részre', () => {
    const z = splitZone(newZone(), 'v', 2);
    const shapes = { [`${z.id}:door:0`]: shape(400, 600), 'mas:door:0': shape(1, 1) };
    const { shapes: next, moved } = transferShapesForSplit(shapes, z.id, z.split!.children);
    expect(moved).toBe(1);
    expect(next[`${z.split!.children[0].id}:door:0`]).toBeDefined();
    expect(next['mas:door:0']).toBeDefined();
    expect(next[`${z.id}:door:0`]).toBeUndefined();
  });

  it('az egybevonás előtt megszámolja a beolvadó lapalakokat', () => {
    const shapes = { 'a:door:0': shape(1, 1), 'b:shelf:0': shape(1, 1), 'c:door:0': shape(1, 1) };
    expect(countShapesForZones(shapes, ['b', 'c'])).toBe(2);
    expect(countShapesForZones(undefined, ['b'])).toBe(0);
  });

  it('a tükrözés megfordítja a pántoldalt', () => {
    const z = newZone();
    z.front = { type: 'door-left', count: 0 };
    expect(mirrorZone(z).front.type).toBe('door-right');
  });
});
