import { describe, expect, it } from 'vitest';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, demoProject, newCabinet, newZone } from '../src/model/defaults';
import { effectiveChoice } from '../src/model/hwChoice';
import { normalizeProject } from '../src/model/normalize';
import type { Cabinet } from '../src/model/types';

describe('régi terv: rekeszenkénti vasalat törölt tételre', () => {
  it('a törölt / ismeretlen pánt és felnyíló felülírása kikerül, a rekesz a szekrény vasalatát kapja', () => {
    const c = newCabinet();
    const flap = { ...newZone(), front: { type: 'flap', count: 0 }, hardware: { hinge: 'hw-pant-110', lift: 'blum:22K2300', handle: 'hw-fogantyu-128' } } as Cabinet['root'];
    const cab: Cabinet = { ...c, root: { ...newZone(), split: { dir: 'h', children: [newZone(), flap], sizes: [null, null], divider: true } } as Cabinet['root'] };
    const p = normalizeProject({ ...demoProject(), cabinets: [cab] }, DEFAULT_MATERIALS, DEFAULT_HARDWARE);
    const out = p.cabinets[0];
    const z = out.root.split!.children[1];
    expect(z.hardware).toEqual({ handle: 'hw-fogantyu-128' });
    const ch = effectiveChoice(out, z.id);
    expect(ch.hinge).toBe(out.hardware.hinge);
    expect(ch.hinge).toBeTruthy();
    expect(ch.lift).toBe(out.hardware.lift);
    // A változatlan rekesz ugyanaz az objektum marad.
    expect(out.root.split!.children[0]).toBe(cab.root.split!.children[0]);
  });
});
