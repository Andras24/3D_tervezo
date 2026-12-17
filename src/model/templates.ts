import { cloneConstruction, newZone, uid } from './defaults';
import { PRESETS } from './presets';
import type { Cabinet, Zone } from './types';
import { cloneZone, drawerStack, setInnerDrawers } from './zones';

/**
 * Sablontár: a beépített kész bútorok kategóriákba rendezve, és a felhasználó saját sablonjai
 * (a böngészőben tárolva). A sablontár képeit az elölnézeti rajz adja (FrontView).
 */

export interface Template {
  key: string;
  label: string;
  hint: string;
  category: string;
  make: () => Partial<Cabinet>;
  /** Saját sablon (törölhető). */
  own?: boolean;
}

export const CATEGORIES = ['Alsó szekrények', 'Felső szekrények', 'Magas és gardrób', 'Polcok és komódok', 'Bútorlap', 'Saját sablonok'] as const;

const leaf = (patch: Partial<Zone> = {}): Zone => ({ ...newZone(), ...patch });
const wall = (patch: Partial<Cabinet>): Partial<Cabinet> => ({
  y: 1450,
  depth: 320,
  plinth: 0,
  construction: { ...cloneConstruction(), plinthType: 'none' },
  ...patch,
});

const CAT: Record<string, string> = {
  'base-door': 'Alsó szekrények',
  'base-drawers': 'Alsó szekrények',
  'base-combo': 'Alsó szekrények',
  wall: 'Felső szekrények',
  tall: 'Magas és gardrób',
  wardrobe: 'Magas és gardrób',
  board: 'Bútorlap',
  empty: 'Alsó szekrények',
};

const EXTRA: Template[] = [
  {
    key: 'base-inner',
    label: 'Alsó, ajtó mögött belső fiókok',
    hint: '600 × 720 × 560, 2 belső fiók',
    category: 'Alsó szekrények',
    make: () => ({ name: 'Alsó belső fiókos', root: setInnerDrawers(leaf({ shelves: 0, front: { type: 'door-left', count: 0 } }), 2, 170) }),
  },
  {
    key: 'tall-inner',
    label: 'Magas, belső fiókokkal',
    hint: '600 × 2100 × 580, ajtó mögött 3 belső fiók',
    category: 'Magas és gardrób',
    make: () => ({ name: 'Magas belső fiókos', height: 2100, depth: 580, root: setInnerDrawers(leaf({ shelves: 3, front: { type: 'door-left', count: 0 } }), 3, 180) }),
  },
  {
    key: 'wardrobe-inner',
    label: 'Gardrób belső fiókokkal',
    hint: '1000 × 2300 × 600, bal oldalt 3 belső fiók',
    category: 'Magas és gardrób',
    make: () => ({
      name: 'Gardrób belső fiókos',
      width: 1000,
      height: 2300,
      depth: 600,
      root: {
        ...newZone(),
        front: { type: 'door-double', count: 0 },
        split: { dir: 'v', children: [setInnerDrawers(leaf({ shelves: 3 }), 3, 180), leaf({ shelves: 1 })], sizes: [null, null] },
      },
    }),
  },
  {
    key: 'base-2door',
    label: 'Alsó, két ajtós',
    hint: '800 × 720 × 560, 1 polc',
    category: 'Alsó szekrények',
    make: () => ({ name: 'Alsó két ajtós', width: 800, root: leaf({ shelves: 1, front: { type: 'door-double', count: 0 } }) }),
  },
  {
    key: 'base-4drawers',
    label: 'Alsó, 4 fiókos',
    hint: '600 × 720 × 560',
    category: 'Alsó szekrények',
    make: () => ({ name: 'Alsó 4 fiókos', root: drawerStack(leaf(), 4) }),
  },
  {
    key: 'base-sink',
    label: 'Mosogató alá',
    hint: '800, két ajtó, polc nélkül',
    category: 'Alsó szekrények',
    make: () => ({ name: 'Mosogatós alsó', width: 800, root: leaf({ shelves: 0, front: { type: 'door-double', count: 0 } }) }),
  },
  {
    key: 'wall-2door',
    label: 'Felső, két ajtós',
    hint: '800 × 720 × 320',
    category: 'Felső szekrények',
    make: () => wall({ name: 'Felső két ajtós', width: 800, root: leaf({ shelves: 2, front: { type: 'door-double', count: 0 } }) }),
  },
  {
    key: 'wall-flap',
    label: 'Felső, bukóajtós',
    hint: '800 × 400 × 320, felfelé nyílik',
    category: 'Felső szekrények',
    make: () => wall({ name: 'Felső bukóajtós', width: 800, height: 400, y: 1770, root: leaf({ front: { type: 'flap', count: 0 } }) }),
  },
  {
    key: 'wall-open',
    label: 'Fali polc, nyitott',
    hint: '800 × 720 × 300',
    category: 'Felső szekrények',
    make: () => wall({ name: 'Fali polc', width: 800, depth: 300, root: leaf({ shelves: 2 }) }),
  },
  {
    key: 'wardrobe3',
    label: 'Gardrób, 3 részes',
    hint: '1800 × 2300 × 600, fiókokkal',
    category: 'Magas és gardrób',
    make: () => {
      const left = leaf({ shelves: 5, front: { type: 'door-left', count: 0 } });
      const mid = { ...newZone(), split: { dir: 'h' as const, children: [drawerStack(leaf(), 3), leaf({ shelves: 2, front: { type: 'door-right', count: 0 } })], sizes: [500, null], divider: true } };
      const right = leaf({ shelves: 1, front: { type: 'door-right', count: 0 } });
      return { name: 'Gardrób 3 részes', width: 1800, height: 2300, depth: 600, root: { ...newZone(), split: { dir: 'v', children: [left, mid, right], sizes: [null, null, null], divider: true } } };
    },
  },
  {
    key: 'bookcase',
    label: 'Könyvespolc',
    hint: '800 × 2000 × 300, nyitott',
    category: 'Polcok és komódok',
    make: () => ({ name: 'Könyvespolc', width: 800, height: 2000, depth: 300, root: leaf({ shelves: 4 }) }),
  },
  {
    key: 'bookcase-doors',
    label: 'Polc alul ajtóval',
    hint: '800 × 2000 × 350',
    category: 'Polcok és komódok',
    make: () => ({
      name: 'Polcos szekrény',
      width: 800,
      height: 2000,
      depth: 350,
      root: { ...newZone(), split: { dir: 'h', children: [leaf({ shelves: 1, front: { type: 'door-double', count: 0 } }), leaf({ shelves: 3 })], sizes: [700, null], divider: true } },
    }),
  },
  {
    key: 'dresser',
    label: 'Komód, 2 × 3 fiók',
    hint: '1000 × 850 × 450',
    category: 'Polcok és komódok',
    make: () => ({
      name: 'Komód',
      width: 1000,
      height: 850,
      depth: 450,
      root: { ...newZone(), split: { dir: 'v', children: [drawerStack(leaf(), 3), drawerStack(leaf(), 3)], sizes: [null, null], divider: true } },
    }),
  },
  {
    key: 'tv',
    label: 'TV-szekrény',
    hint: '1600 × 450 × 400, fiók + nyitott',
    category: 'Polcok és komódok',
    make: () => ({
      name: 'TV-szekrény',
      width: 1600,
      height: 450,
      depth: 400,
      root: { ...newZone(), split: { dir: 'v', children: [leaf({ front: { type: 'flap', count: 0 } }), leaf(), leaf({ front: { type: 'flap', count: 0 } })], sizes: [null, null, null], divider: true } },
    }),
  },
];

export const BUILTIN_TEMPLATES: Template[] = [...PRESETS.map((p) => ({ ...p, category: CAT[p.key] ?? 'Alsó szekrények' })), ...EXTRA];

// ---- saját sablonok ----

const KEY = 'butortervezo.sablonok';

export interface OwnTemplate {
  id: string;
  name: string;
  savedAt: string;
  cabinet: Partial<Cabinet>;
}

export function loadOwnTemplates(): OwnTemplate[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as OwnTemplate[]) : [];
    return Array.isArray(list) ? list.filter((t) => t && t.id && t.cabinet) : [];
  } catch {
    return [];
  }
}

function writeOwn(list: OwnTemplate[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** A szekrény mentése saját sablonként: a hely és az azonosító nélkül. */
export function saveOwnTemplate(cab: Cabinet, name: string): OwnTemplate {
  const { id: _id, x: _x, z: _z, ...rest } = cab;
  const t: OwnTemplate = { id: uid('t'), name: name.trim() || cab.name, savedAt: new Date().toISOString(), cabinet: JSON.parse(JSON.stringify({ ...rest, name: name.trim() || cab.name })) };
  writeOwn([t, ...loadOwnTemplates()]);
  return t;
}

export function deleteOwnTemplate(id: string) {
  writeOwn(loadOwnTemplates().filter((t) => t.id !== id));
}

/** Saját sablon mint Template: minden lerakáskor új zónaazonosítókkal. */
export function ownAsTemplate(t: OwnTemplate): Template {
  return {
    key: t.id,
    label: t.name,
    hint: `${t.cabinet.width ?? ''} × ${t.cabinet.height ?? ''} × ${t.cabinet.depth ?? ''} mm`,
    category: 'Saját sablonok',
    own: true,
    make: () => {
      const c = JSON.parse(JSON.stringify(t.cabinet)) as Partial<Cabinet>;
      if (c.root) c.root = cloneZone(c.root, () => uid('z'));
      // a lapalakok és élzárás zónaazonosítóhoz kötöttek: új azonosítókkal nem érvényesek
      delete c.shapes;
      delete c.edges;
      return c;
    },
  };
}

/** Keresés: név, leírás és kategória, kis- és nagybetű, ékezet nélkül is. */
export function matchTemplate(t: Template, q: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const n = norm(q.trim());
  if (!n) return true;
  return norm(`${t.label} ${t.hint} ${t.category}`).includes(n);
}
