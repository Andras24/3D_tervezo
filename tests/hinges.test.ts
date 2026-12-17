import { describe, expect, it } from 'vitest';
import { recommendedHinges } from '../src/model/hardware';
import { applyPriceCsv } from '../src/model/priceImport';
import { DEFAULT_HARDWARE } from '../src/model/defaults';
import { zoneName } from '../src/model/zones';
import type { Zone } from '../src/model/types';

describe('pántszám a Blum ajánlás szerint', () => {
  it('alacsony, könnyű ajtó: 2 pánt', () => {
    expect(recommendedHinges(700, 450, 18).n).toBe(2);
  });
  it('magas ajtó a magasság szerint', () => {
    expect(recommendedHinges(2000, 450, 18).n).toBe(4);
  });
  it('széles, nehéz ajtó a súly szerint több pántot kap', () => {
    const r = recommendedHinges(880, 900, 25);
    expect(r.n).toBeGreaterThan(2);
    expect(r.by).toBe('súly');
  });
});

describe('árlista CSV a rögzítőkre', () => {
  it('a hátfal- és előlaprögzítő cikkszáma is árat kap', () => {
    const r = applyPriceCsv(DEFAULT_HARDWARE, 'cikkszám;ár\nZB7M000S;420\nZF7M7002;310');
    const lg = r.hardware.find((h) => h.id === 'blum:legrabox-M')!;
    expect(lg.drawer!.backFixingPrice).toBe(420);
    expect(lg.drawer!.frontFixingPrice).toBe(310);
    expect(r.unmatched).toEqual([]);
  });
});

describe('rekesz neve', () => {
  it('a projektfával egyező név', () => {
    const z = (id: string, kids?: Zone[], dir: 'v' | 'h' = 'v') => ({ id, front: { type: 'none', count: 0 }, shelves: 0, ...(kids ? { split: { dir, children: kids } } : {}) }) as unknown as Zone;
    const root = z('r', [z('a'), z('b', [z('b1'), z('b2')], 'h')]);
    expect(zoneName(root, 'r')).toBe('Belső tér');
    expect(zoneName(root, 'a')).toBe('1. rész balról');
    expect(zoneName(root, 'b2')).toBe('2.1. rész felülről'); // a tárolt 2. (felső) rész felülről az 1.
    expect(zoneName(root, 'b1')).toBe('2.2. rész felülről');
  });
});
