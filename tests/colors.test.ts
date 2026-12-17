import { describe, expect, it } from 'vitest';
import { DEFAULT_HARDWARE } from '../src/model/defaults';
import { colorOf, colorOptions } from '../src/model/blumColors';

const H = (id: string) => DEFAULT_HARDWARE.find((h) => h.id === id)!;

describe('Blum színváltozatok', () => {
  it('rendszerenként a katalógus színei', () => {
    expect(colorOptions(H('blum:legrabox-M')).map((c) => c.code)).toEqual(['OG-M', 'SW-M', 'CS-M', 'INGL']);
    expect(colorOptions(H('blum:merivobox-M')).map((c) => c.code)).toEqual(['OG-M', 'SW-M', 'IG-M']);
    expect(colorOptions(H('blum:tandembox-antaro-M')).map((c) => c.code)).toEqual(['SW', 'R9006']);
    expect(colorOptions(H('blum:71B3550')).map((c) => c.code)).toEqual(['NI', 'ONS']);
    expect(colorOptions(H('blum:movento-760h'))).toEqual([]);
  });
  it('érvénytelen színnél az alapszín', () => {
    expect(colorOf(H('blum:merivobox-M'), 'CS-M')?.code).toBe('OG-M');
    expect(colorOf(H('blum:legrabox-M'), 'CS-M')?.code).toBe('CS-M');
  });
});
