import { describe, expect, it } from 'vitest';
import { BOARD_KINDS, reorient, syncBoard } from '../src/model/board';
import { demoProject, newCabinet } from '../src/model/defaults';
import { DEFAULT_MATERIALS } from '../src/model/defaults';
import { buildCabinet } from '../src/model/geometry';
import { buildCutList } from '../src/model/cutlist';
import { buildHardwareList } from '../src/model/hardware';
import { normalizeProject } from '../src/model/normalize';
import { DEFAULT_HARDWARE } from '../src/model/defaults';

const mats = DEFAULT_MATERIALS;
const hw = DEFAULT_HARDWARE;

describe('Önálló bútorlap', () => {
  it('egyetlen lap a korpusz anyagából, a vastagság az anyagból', () => {
    const c = syncBoard(newCabinet(BOARD_KINDS[0].make()), mats);
    const g = buildCabinet(c, mats, hw);
    expect(g.panels).toHaveLength(1);
    const p = g.panels[0];
    expect(p.role).toBe('board');
    expect([p.length, p.width].sort((a, b) => a - b)).toEqual([250, 800]);
    expect(c.height).toBe(p.thickness);
  });

  it('irányváltás átfordítja a méreteket', () => {
    const c = syncBoard(newCabinet(BOARD_KINDS[0].make()), mats);
    const u = reorient(c, 'upright', mats);
    expect(u.height).toBe(800);
    expect(u.depth).toBe(250);
    expect(u.width).toBe(c.height);
  });

  it('a szabásjegyzékbe kerül, vasalat nem tartozik hozzá, betöltéskor megmarad', () => {
    const p0 = demoProject();
    const b = syncBoard(newCabinet({ ...BOARD_KINDS[1].make(), x: 0, z: 0 }), mats);
    const p = { ...p0, cabinets: [b] };
    const cut = buildCutList(p, mats, hw);
    expect(cut.rows.some((r) => r.cabinet === b.name)).toBe(true);
    expect(buildHardwareList(p, mats, hw).lines.length).toBe(0);
    const n = normalizeProject(JSON.parse(JSON.stringify(p)), mats, hw);
    expect(n.cabinets[0].board).toEqual(b.board);
  });
});
