import { describe, expect, it } from 'vitest';
import { splitHwName } from '../src/model/hwName';

describe('vasalatnév szétbontása', () => {
  it('rendszer + rész + szín', () => {
    const r = splitHwName('Blum LEGRABOX pure M (káva 90.5 mm) – káva-készlet NL 550 – Orionszürke matt (OG-M)', '770M5502S');
    expect(r.title).toBe('LEGRABOX pure M');
    expect(r.details).toEqual(['káva-készlet NL 550', 'Orionszürke matt (OG-M)', 'káva 90.5 mm']);
  });
  it('pánt: cikkszám és szerelési mód', () => {
    const r = splitHwName('Blum CLIP top BLUMOTION 110°, ráütődő (71B3550)', '71B3550');
    expect(r.title).toBe('CLIP top BLUMOTION 110°');
    expect(r.details).toEqual(['ráütődő']);
  });
  it('egyszerű név változatlan', () => {
    expect(splitHwName('Polctartó csap').title).toBe('Polctartó csap');
  });
});

import { BLUM_HARDWARE } from '../src/model/blumCatalog';
describe('oldalmagasítás korlátos fióknál', () => {
  it('antaro D ↔ D K kávával', () => {
    const d = BLUM_HARDWARE.find((h) => h.id === 'blum:tandembox-antaro-D')!;
    const dk = BLUM_HARDWARE.find((h) => h.id === 'blum:tandembox-antaro-D-K')!;
    expect(d.drawer!.raiseVariants!.map((v) => v.hw)).toEqual([d.id, dk.id]);
    expect(dk.drawer!.raiseVariants![1].raised).toBe(true);
    expect(dk.drawer!.sideHeight!).toBeGreaterThan(d.drawer!.sideHeight!);
  });
});
