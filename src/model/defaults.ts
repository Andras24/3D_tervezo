import { rectWalls } from './walls';
import { BLUM_HARDWARE, isRetiredBlumId } from './blumCatalog';

const BLUM_DEFAULT_IDS = new Set(['blum:71B3550', 'blum:tandembox-antaro-M']);
import type { Cabinet, CabinetParts, Construction, RuleSet, Hardware, HardwareCategory, HardwareChoice, Material, Project, Zone } from './types';

let counter = 0;
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${counter}`;
}

/**
 * Kezdő anyaglista. Az első indításkor ez kerül a könyvtárba; utána a Könyvtár ablakban
 * szerkeszthető (bejelentkezve a szerveren, egyébként a böngészőben tárolva).
 */
export const DEFAULT_MATERIALS: Material[] = [
  { id: 'lap-feher-18', name: 'Fehér laminált 18', kind: 'board', thickness: 18, color: '#f2f1ee', texture: 'solid', grain: false, price: 6500, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'lap-antracit-18', name: 'Antracit laminált 18', kind: 'board', thickness: 18, color: '#3b3d40', texture: 'solid', grain: false, price: 8200, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'lap-kasmir-18', name: 'Kasmír laminált 18', kind: 'board', thickness: 18, color: '#cdc3b5', texture: 'solid', grain: false, price: 8200, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'lap-tolgy-18', name: 'Natúr tölgy 18', kind: 'board', thickness: 18, color: '#c89a64', texture: 'wood', grain: true, price: 9800, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'lap-diofa-18', name: 'Sötét dió 18', kind: 'board', thickness: 18, color: '#6b4a33', texture: 'wood', grain: true, price: 9800, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'lap-beton-18', name: 'Betonhatású 18', kind: 'board', thickness: 18, color: '#9a9893', texture: 'stone', grain: false, price: 9500, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'lap-feher-16', name: 'Fehér laminált 16', kind: 'board', thickness: 16, color: '#f4f3f0', texture: 'solid', grain: false, price: 5900, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'hdf-feher-3', name: 'Fehér HDF 3', kind: 'back', thickness: 3, color: '#efeeea', texture: 'solid', grain: false, price: 1900, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'hdf-szurke-3', name: 'Szürke HDF 3', kind: 'back', thickness: 3, color: '#8d8f93', texture: 'solid', grain: false, price: 1900, sheetLength: 2800, sheetWidth: 2070 },
  { id: 'abs-feher-08', name: 'ABS fehér 0,8', kind: 'edge', thickness: 0.8, width: 22, color: '#f2f1ee', texture: 'solid', grain: false, price: 90 },
  { id: 'abs-feher-2', name: 'ABS fehér 2', kind: 'edge', thickness: 2, width: 22, color: '#f2f1ee', texture: 'solid', grain: false, price: 180 },
  { id: 'abs-tolgy-2', name: 'ABS tölgy 2', kind: 'edge', thickness: 2, width: 22, color: '#c89a64', texture: 'wood', grain: false, price: 260 },
  { id: 'abs-antracit-2', name: 'ABS antracit 2', kind: 'edge', thickness: 2, width: 22, color: '#3b3d40', texture: 'solid', grain: false, price: 220 },
];

/**
 * Az alap vasalatlista: a Blum katalógus tételei + néhány általános szerkezeti tétel (polctartó,
 * összekötők, fogantyú, láb), amire a geometria, a furatkép és a vasalatlista épít.
 * A korábbi becsült (nem katalógusos) pánt és fiókcsúszó, valamint a CRM-ből átvett tételek
 * 2026-12-17-én kikerültek (lásd REMOVED_HARDWARE_IDS, isRemovedHardware).
 * Alapértelmezett: CLIP top BLUMOTION 110° pánt és TANDEMBOX antaro M (az egyszerű mód „alap” csomagja).
 */
export const DEFAULT_HARDWARE: Hardware[] = [
  { id: 'hw-polctarto-5', name: 'Polctartó Ø5', category: 'shelf-support', unit: 'db', price: 20, isDefault: true, drilling: [{ x: 0, y: 0, d: 5, depth: 10 }] },
  { id: 'hw-konfirmat', name: 'Konfirmát csavar 7×50', category: 'connector', unit: 'db', price: 15, isDefault: true, drilling: [{ x: 0, y: 0, d: 7, depth: 50 }] },
  { id: 'hw-excenter', name: 'Excenter Ø15 + csap', category: 'connector', unit: 'db', price: 90, drilling: [{ x: 0, y: 0, d: 15, depth: 13.5 }] },
  { id: 'hw-tipli-8', name: 'Tipli 8×35', category: 'connector', unit: 'db', price: 5, drilling: [{ x: 0, y: 0, d: 8, depth: 12 }] },
  {
    id: 'hw-fogantyu-128',
    name: 'Fogantyú 128 mm',
    category: 'handle',
    unit: 'db',
    price: 1200,
    isDefault: true,
    drilling: [
      { x: -64, y: 0, d: 5, depth: 18 },
      { x: 64, y: 0, d: 5, depth: 18 },
    ],
  },
  { id: 'hw-lab-100', name: 'Állítható láb 100', category: 'leg', unit: 'db', price: 250, isDefault: true },
  ...BLUM_HARDWARE.map((h) => (BLUM_DEFAULT_IDS.has(h.id) ? { ...h, isDefault: true } : h)),
];

/** Megszűnt alaptételek: a becsült pánt és fiókcsúszó (helyettük a Blum alapértelmezettek). */
export const REMOVED_HARDWARE_IDS = new Set(['hw-pant-110', 'hw-csuszo-500']);

/** Az általános szerkezeti tételek, amik a Blum mellett maradnak (a geometria / furatkép használja). */
export const STRUCTURAL_HARDWARE_IDS = new Set(['hw-polctarto-5', 'hw-konfirmat', 'hw-excenter', 'hw-tipli-8', 'hw-fogantyu-128', 'hw-lab-100']);

/**
 * Kiszűrendő vasalat: a megszűnt alaptételek, a CRM szerelvénytárából korábban átvett tételek
 * (crmFittingId) és a régi, nem katalógusból származó „Blum” tételek.
 */
export function isRemovedHardware(h: Pick<Hardware, 'id'> & { crmFittingId?: unknown }): boolean {
  return REMOVED_HARDWARE_IDS.has(h.id) || isRetiredBlumId(h.id) || 'crmFittingId' in h;
}

export const HARDWARE_CATEGORIES: { value: HardwareCategory; label: string; choiceKey?: keyof Omit<HardwareChoice, 'extras'> }[] = [
  { value: 'hinge', label: 'Pánt', choiceKey: 'hinge' },
  { value: 'slide', label: 'Fiókrendszer', choiceKey: 'slide' },
  { value: 'lift', label: 'Felnyíló', choiceKey: 'lift' },
  { value: 'motion', label: 'Nyitástámogatás', choiceKey: 'motion' },
  { value: 'insert', label: 'Fiókbetét (osztó)', choiceKey: 'insert' },
  { value: 'pocket', label: 'Pocket (REVEGO)', choiceKey: 'pocket' },
  { value: 'shelf-support', label: 'Polctartó', choiceKey: 'shelfSupport' },
  { value: 'connector', label: 'Összekötő', choiceKey: 'connector' },
  { value: 'handle', label: 'Fogantyú', choiceKey: 'handle' },
  { value: 'leg', label: 'Láb', choiceKey: 'leg' },
  { value: 'other', label: 'Egyéb' },
];

/** Az új korpusz vasalatai: kategóriánként az alapértelmezett (vagy az első) tétel. */
export function defaultHardwareChoice(hw: Hardware[]): HardwareChoice {
  const pick = (c: HardwareCategory) => {
    const list = hw.filter((h) => h.category === c && !h.orphan);
    return (list.find((h) => h.isDefault) ?? list[0])?.id ?? null;
  };
  return {
    hinge: pick('hinge'),
    slide: pick('slide'),
    // Felnyíló: a megjelölt alapértelmezett, különben az AVENTOS HK top (a leggyakoribb bukóajtó-vasalat).
    lift: (() => {
      const list = hw.filter((h) => h.category === 'lift' && !h.orphan);
      return (list.find((h) => h.isDefault) ?? list.find((h) => h.lift?.system === 'hk') ?? list[0])?.id ?? null;
    })(),
    // Nyitástámogatás csak akkor, ha kifejezetten alapértelmezettnek jelölték.
    motion: hw.find((h) => h.category === 'motion' && !h.orphan && h.isDefault)?.id ?? null,
    // Fiókbetét és pocketrendszer csak külön választásra.
    insert: hw.find((h) => h.category === 'insert' && !h.orphan && h.isDefault)?.id ?? null,
    pocket: null,
    shelfSupport: pick('shelf-support'),
    connector: pick('connector'),
    handle: pick('handle'),
    leg: pick('leg'),
    extras: [],
  };
}

export function materialById(materials: Material[], id: string): Material {
  return materials.find((m) => m.id === id) ?? materials[0];
}

export const DEFAULT_CONSTRUCTION: Construction = {
  topJoint: 'between',
  topType: 'panel',
  railWidth: 100,
  bottomJoint: 'between',
  plinthType: 'sides',
  back: 'overlay',
  backInset: 16,
  grooveDepth: 8,
  frontMount: 'overlay',
  gaps: { top: 1.5, bottom: 1.5, sides: 1.5, between: 3 },
  slidingOverlap: 30,
  carcassEdges: 'front',
  setbacks: { shelf: 20, fixed: 0 },
  drawer: { sideGap: 13, topRef: 'zone', topGap: 30, height: 120, maxHeight: 250, bottomGap: 15, backRef: 'auto', backGap: 10, depth: 450, innerSetback: 3, innerSideGap: 2, innerSpacer: 'auto', innerSpacerThickness: 0, innerSpacerHeight: 60 },
};

export function cloneConstruction(c: Construction = DEFAULT_CONSTRUCTION): Construction {
  return {
    ...DEFAULT_CONSTRUCTION,
    ...c,
    gaps: { ...DEFAULT_CONSTRUCTION.gaps, ...c.gaps },
    setbacks: { ...DEFAULT_CONSTRUCTION.setbacks, ...c.setbacks },
    drawer: { ...DEFAULT_CONSTRUCTION.drawer, ...c.drawer },
  };
}

export function sameConstruction(a: Construction, b: Construction): boolean {
  return JSON.stringify(cloneConstruction(a)) === JSON.stringify(cloneConstruction(b));
}

export const ALL_PARTS: CabinetParts = { top: true, bottom: true, left: true, right: true, back: true };

/** Gyári szabálykészletek (a Polyboard mintakészleteinek mintájára, saját tartalommal). */
export function defaultRuleSets(base: Construction = DEFAULT_CONSTRUCTION): RuleSet[] {
  const c = (patch: Partial<Construction>) => ({ ...cloneConstruction(base), ...patch });
  return [
    { id: 'rs-alap', name: 'Alapértelmezett', construction: cloneConstruction(base) },
    { id: 'rs-konyha-also', name: 'Konyha alsó', construction: c({ topType: 'rails', plinthType: 'separate', back: 'groove', bottomJoint: 'under' }) },
    { id: 'rs-felso', name: 'Konyha felső', construction: c({ back: 'groove', topJoint: 'over', bottomJoint: 'under' }) },
    { id: 'rs-gardrob', name: 'Gardrób', construction: c({ back: 'groove', topJoint: 'over', plinthType: 'separate', carcassEdges: 'front' }) },
    { id: 'rs-kozezarodo', name: 'Közézáródó frontos', construction: c({ frontMount: 'inset', gaps: { top: 2, bottom: 2, sides: 2, between: 3 } }) },
  ];
}

export function newZone(): Zone {
  return { id: uid('z'), shelves: 0, front: { type: 'none', count: 0 } };
}

export function newCabinet(partial: Partial<Cabinet> = {}): Cabinet {
  return {
    id: uid('c'),
    name: 'Korpusz',
    x: 0,
    y: 0,
    z: 0,
    rotation: 0,
    width: 600,
    height: 720,
    depth: 560,
    plinth: 100,
    plinthSetback: 50,
    gap: 3,
    materials: {
      carcass: 'lap-feher-18',
      front: 'lap-tolgy-18',
      back: 'hdf-feher-3',
      drawer: 'lap-feher-16',
      edge: 'abs-feher-08',
      frontEdge: 'abs-tolgy-2',
    },
    hardware: defaultHardwareChoice(DEFAULT_HARDWARE),
    construction: cloneConstruction(),
    ruleSetId: 'rs-alap',
    parts: { ...ALL_PARTS },
    root: { ...newZone(), shelves: 1, front: { type: 'door-left', count: 0 } },
    ...partial,
  };
}

/** Bemutató projekt: egy alsó szekrénysor és egy magas szekrény. */
export function demoProject(): Project {
  const base = newCabinet({ name: 'Ajtós alsó', x: 0 });
  const drawers = newCabinet({
    name: 'Fiókos alsó',
    x: 600,
    root: { ...newZone(), front: { type: 'drawers', count: 3 } },
  });
  const tallLeft = newZone();
  tallLeft.shelves = 4;
  tallLeft.front = { type: 'door-double', count: 0 };
  const tallBottom = newZone();
  tallBottom.front = { type: 'drawers', count: 2 };
  const tall: Cabinet = newCabinet({
    name: 'Magas szekrény',
    x: 1200,
    width: 800,
    height: 2100,
    depth: 580,
    root: {
      ...newZone(),
      split: { dir: 'h', children: [tallBottom, tallLeft], sizes: [500, null] },
    },
  });
  return {
    version: 1,
    id: uid('p'),
    name: 'Új terv',
    customer: null,
    room: { width: 4000, depth: 3200, height: 2600, floor: '#d9cfc1', wall: '#f3f1ed', showWalls: true, walls: rectWalls(4000, 3200) },
    ruleSets: defaultRuleSets(),
    defaultRuleSetId: 'rs-alap',
    cabinets: [base, drawers, tall],
    updatedAt: new Date().toISOString(),
  };
}
