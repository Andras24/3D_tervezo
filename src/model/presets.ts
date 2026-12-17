import { cloneConstruction, newZone } from './defaults';
import { drawerStack } from './zones';
import type { Cabinet, Zone } from './types';
import { BOARD_KINDS } from './board';

export interface Preset {
  key: string;
  label: string;
  hint: string;
  make: () => Partial<Cabinet>;
}

function leaf(patch: Partial<Zone> = {}): Zone {
  return { ...newZone(), ...patch };
}

export const PRESETS: Preset[] = [
  {
    key: 'base-door',
    label: 'Alsó, ajtós',
    hint: '600 × 720 × 560, 1 polc',
    make: () => ({ name: 'Alsó ajtós', root: leaf({ shelves: 1, front: { type: 'door-left', count: 0 } }) }),
  },
  {
    key: 'base-drawers',
    label: 'Alsó, fiókos',
    hint: '3 fiók',
    make: () => ({ name: 'Alsó fiókos', root: drawerStack(leaf(), 3) }),
  },
  {
    key: 'base-combo',
    label: 'Alsó, fiók + ajtó',
    hint: 'felül fiók, alul ajtó',
    make: () => {
      const bottom = leaf({ shelves: 1, front: { type: 'door-double', count: 0 } });
      const top = leaf({ front: { type: 'drawers', count: 1 } });
      return {
        name: 'Alsó kombinált',
        width: 800,
        root: { ...newZone(), split: { dir: 'h', children: [bottom, top], sizes: [null, 140] } },
      };
    },
  },
  {
    key: 'wall',
    label: 'Felső szekrény',
    hint: '600 × 720 × 320, falra',
    make: () => ({
      name: 'Felső',
      y: 1450,
      depth: 320,
      plinth: 0,
      construction: { ...cloneConstruction(), plinthType: 'none' },
      root: leaf({ shelves: 2, front: { type: 'door-left', count: 0 } }),
    }),
  },
  {
    key: 'tall',
    label: 'Magas szekrény',
    hint: '600 × 2100 × 580',
    make: () => {
      const bottom = drawerStack(leaf(), 2);
      const top = leaf({ shelves: 4, front: { type: 'door-left', count: 0 } });
      return {
        name: 'Magas',
        height: 2100,
        depth: 580,
        root: { ...newZone(), split: { dir: 'h', children: [bottom, top], sizes: [450, null] } },
      };
    },
  },
  {
    key: 'wardrobe',
    label: 'Gardrób',
    hint: '1200 × 2300 × 600, 2 rész',
    make: () => {
      const left = leaf({ shelves: 5 });
      const right = leaf({ shelves: 1 });
      return {
        name: 'Gardrób',
        width: 1200,
        height: 2300,
        depth: 600,
        root: {
          ...newZone(),
          front: { type: 'door-double', count: 0 },
          split: { dir: 'v', children: [left, right], sizes: [null, null] },
        },
      };
    },
  },
  {
    key: 'board',
    label: 'Bútorlap',
    hint: 'önálló lap: polc, munkalap, takaró',
    make: () => BOARD_KINDS[0].make(),
  },
  {
    key: 'empty',
    label: 'Üres korpusz',
    hint: 'front nélkül',
    make: () => ({ name: 'Korpusz', root: leaf() }),
  },
];
