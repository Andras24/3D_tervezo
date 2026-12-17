import { describe, expect, it } from 'vitest';
import { BLUM_HARDWARE } from '../src/model/blumCatalog';
import { insertLayout } from '../src/model/blumInsert';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, defaultHardwareChoice, newCabinet, newZone } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { buildHardwareList, cabinetDrills } from '../src/model/hardware';
import { effectiveChoice, overriddenKeys } from '../src/model/hwChoice';
import type { Cabinet, Project, Zone } from '../src/model/types';
import { hingeInfo } from '../src/ui/HardwareVisual';

const M = DEFAULT_MATERIALS;
const H = DEFAULT_HARDWARE;
const byId = (id: string) => BLUM_HARDWARE.find((h) => h.id === id)!;
const proj = (cabs: Cabinet[]): Project => ({ version: 1, id: 'p', name: 't', room: { width: 4000, depth: 3200, height: 2600, floor: '', wall: '', showWalls: true }, cabinets: cabs, updatedAt: '' });

/** 1000 széles korpusz: bal rekeszben ajtó, jobb rekeszben 3 fiók. */
function mixedCab(left: Partial<Zone> = {}, right: Partial<Zone> = {}): Cabinet {
  const l: Zone = { ...newZone(), id: 'zl', front: { type: 'door-left', count: 1 }, ...left };
  const r: Zone = { ...newZone(), id: 'zr', front: { type: 'drawers', count: 3 }, ...right };
  return newCabinet({
    width: 1000,
    root: { ...newZone(), id: 'root', split: { dir: 'v', children: [l, r], sizes: [null, null] } },
    hardware: { ...defaultHardwareChoice(H), hinge: 'blum:71B3550', slide: 'blum:tandembox-antaro-M' },
  });
}

describe('Rekeszenkénti vasalat', () => {
  it('a rekesz felülírása csak arra a rekeszre érvényes', () => {
    const cab = mixedCab({}, { hardware: { slide: 'blum:legrabox-M' } });
    expect(effectiveChoice(cab, 'zr').slide).toBe('blum:legrabox-M');
    expect(effectiveChoice(cab, 'zl').slide).toBe('blum:tandembox-antaro-M');
    expect([...overriddenKeys(cab, 'zr')]).toEqual(['slide']);
  });

  it('a fiókok a rekesz fiókrendszerét kapják, a vasalatlista azt számolja', () => {
    const cab = mixedCab({}, { hardware: { slide: 'blum:legrabox-M' } });
    const g = buildCabinet(cab, M, H);
    expect(g.drawers.every((d) => d.slideId === 'blum:legrabox-M')).toBe(true);
    const lines = buildHardwareList(proj([cab]), M, H).lines;
    expect(lines.some((l) => l.hardwareId === 'blum:legrabox-M')).toBe(true);
    expect(lines.some((l) => l.hardwareId === 'blum:tandembox-antaro-M')).toBe(false);
    // A pántok továbbra is a szekrény választása szerint.
    expect(lines.find((l) => l.hardwareId === 'blum:71B3550')?.qty).toBe(2);
  });

  it('rekeszenként más pánt: a furatok is a rekesz pántja szerint', () => {
    const cab = mixedCab({ hardware: { hinge: 'blum:71B7550' } });
    const lines = buildHardwareList(proj([cab]), M, H).lines;
    expect(lines.find((l) => l.hardwareId === 'blum:71B7550')?.qty).toBe(2);
    expect(lines.some((l) => l.hardwareId === 'blum:71B3550')).toBe(false);
    expect(cabinetDrills(cab, M, H).some((r) => r.hardware.includes('155°'))).toBe(true);
  });
});

describe('Fiókbetétek', () => {
  it('AMBIA-LINE: evőeszköztartó + keretek a belső szélesség szerint', () => {
    const lay = insertLayout(byId('blum:ambia-line-acel'), 564, 600, 500);
    expect(lay.parts.map((p) => p.code)).toEqual(['ZC7S500BS3', 'ZC7S500RS1']);
    expect(insertLayout(byId('blum:ambia-line-acel'), 864, 900, 500).parts.find((p) => p.code === 'ZC7S500RS2')?.qty).toBe(2);
  });

  it('ORGA-LINE: a szett a korpuszszélesség szerint', () => {
    const t = byId('blum:orga-line-talca');
    expect(insertLayout(t, 525, 600, 500).parts[0].code).toBe('ZSI.60VEI6');
    expect(insertLayout(t, 725, 800, 450).parts.map((p) => [p.code, p.qty])).toEqual([['ZSI.450BI3N', 2]]);
    expect(insertLayout(t, 200, 250, 500).warning).toBeTruthy();
  });

  it('a vasalatlistában fiókonként megjelenik a betét', () => {
    const cab = mixedCab({}, { hardware: { insert: 'blum:orga-line-talca' } });
    const lines = buildHardwareList(proj([cab]), M, H).lines;
    const tray = lines.filter((l) => l.code?.startsWith('ZSI.'));
    expect(tray.length).toBeGreaterThan(0);
    expect(tray.reduce((s, l) => s + l.qty, 0)).toBeGreaterThanOrEqual(3);
  });
});

describe('REVEGO és különleges pántok', () => {
  it('a REVEGO ajtóra nem kerül pánt és fogantyú, a garnitúra a listában', () => {
    const cab = newCabinet({ width: 600, height: 2000, root: { ...newZone(), front: { type: 'door-left', count: 1 } }, hardware: { ...defaultHardwareChoice(H), hinge: 'blum:71B3550', pocket: 'blum:revego-uno' } });
    const lines = buildHardwareList(proj([cab]), M, H).lines;
    expect(lines.some((l) => l.hardwareId === 'blum:revego-uno')).toBe(true);
    expect(lines.some((l) => l.hardwareId === 'blum:71B3550')).toBe(false);
  });

  it('a szögpánt dőlése nem nyitásszög', () => {
    expect(hingeInfo(byId('blum:79B9596')).angle).toBe(110);
    expect(hingeInfo(byId('blum:79B9596')).tilt).toBe(30);
    expect(hingeInfo(byId('blum:79B3450')).tilt).toBe(-45);
    expect(hingeInfo(byId('blum:71B7550')).angle).toBe(155);
  });

  it('az új fiókrendszerek a 3D-hez megjelölik a családot', () => {
    expect(byId('blum:legrabox-F').drawer?.system).toBe('legrabox');
    expect(byId('blum:metabox-M').drawer?.sideHeight).toBe(86);
    expect(byId('blum:movento-760h').drawer?.system).toBe('movento');
  });
});

describe('Javítások (2. kör)', () => {
  it('REVEGO: pocketfal kerül a szabásjegyzékbe, a polc a pocketfalak közé', () => {
    const cab = newCabinet({ width: 1000, height: 2000, root: { ...newZone(), shelves: 2, front: { type: 'door-double', count: 2 } }, hardware: { ...defaultHardwareChoice(H), pocket: 'blum:revego-duo' } });
    const g = buildCabinet(cab, M, H);
    const walls = g.panels.filter((p) => p.name === 'REVEGO pocketfal');
    expect(walls).toHaveLength(2);
    const shelf = g.panels.find((p) => p.role === 'shelf')!;
    const plain = buildCabinet({ ...cab, hardware: { ...cab.hardware, pocket: null } }, M, H).panels.find((p) => p.role === 'shelf')!;
    expect(plain.size[0] - shelf.size[0]).toBeGreaterThan(200);
  });

  it('C / D magasító: korlát és magasító elem adatai', () => {
    expect(byId('blum:tandembox-antaro-D').drawer?.gallery).toEqual({ kind: 'rail', height: 199, rails: 2 });
    expect(byId('blum:tandembox-antaro-C').drawer?.gallery?.rails).toBe(1);
    expect(byId('blum:legrabox-C').drawer?.gallery?.kind).toBe('panel');
    expect(byId('blum:legrabox-pure-C').drawer?.sideHeight).toBe(177);
    expect(byId('blum:legrabox-M-korlat').drawer?.gallery?.kind).toBe('rail');
  });
});
