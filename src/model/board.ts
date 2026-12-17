import { cloneConstruction, materialById, newZone } from './defaults';
import type { BoardOrient, Cabinet, Material } from './types';

/**
 * Önálló bútorlap (nem szekrény): egyetlen lap a korpusz anyagából, saját mérettel és hellyel.
 * A szekrényekkel azonos módon mozgatható, a falakon belül marad, és a szabásjegyzékbe kerül.
 */

export const ORIENTS: { key: BoardOrient; label: string; hint: string }[] = [
  { key: 'flat', label: 'Fekvő', hint: 'polc, munkalap, fedlap' },
  { key: 'upright', label: 'Álló, faltól előre', hint: 'oldallap, takaró, válaszfal' },
  { key: 'wall', label: 'Álló, fal mentén', hint: 'falburkolat, hátfal, takaró' },
];

/** Gyors kiindulók: a lap fajtája méretjavaslattal. */
export const BOARD_KINDS: { key: string; label: string; hint: string; make: () => Partial<Cabinet> }[] = [
  { key: 'shelf', label: 'Fali polc', hint: '800 × 250, 1200 mm magasan', make: () => boardPreset('Fali polc', 'flat', { width: 800, depth: 250, y: 1200 }) },
  { key: 'top', label: 'Munkalap / fedlap', hint: '1200 × 600, 870 mm magasan', make: () => boardPreset('Munkalap', 'flat', { width: 1200, depth: 600, y: 870 }, 'front') },
  { key: 'side', label: 'Oldallap / takaró', hint: '720 × 560, álló', make: () => boardPreset('Takaró oldallap', 'upright', { height: 720, depth: 560, y: 0 }) },
  { key: 'panel', label: 'Falburkolat', hint: '600 × 720, a fal mentén', make: () => boardPreset('Falburkolat', 'wall', { width: 600, height: 720, y: 0 }, 'all') },
];

function boardPreset(name: string, orient: BoardOrient, dims: Partial<Cabinet>, banded: 'front' | 'all' | 'none' = 'front'): Partial<Cabinet> {
  return {
    name,
    width: 18,
    height: 18,
    depth: 18,
    plinth: 0,
    ...dims,
    construction: { ...cloneConstruction(), plinthType: 'none' },
    parts: { top: false, bottom: false, left: false, right: false, back: false },
    root: newZone(),
    board: { orient, banded },
  };
}

/** A lap vastagsága irányú méret (amit az anyag ad). */
export function thicknessKey(o: BoardOrient): 'width' | 'height' | 'depth' {
  return o === 'flat' ? 'height' : o === 'upright' ? 'width' : 'depth';
}

/** A lap két szabad mérete a felhasználó nyelvén. */
export function boardDims(o: BoardOrient): { key: 'width' | 'height' | 'depth'; label: string }[] {
  if (o === 'flat')
    return [
      { key: 'width', label: 'Hossz' },
      { key: 'depth', label: 'Mélység' },
    ];
  if (o === 'upright')
    return [
      { key: 'height', label: 'Magasság' },
      { key: 'depth', label: 'Mélység' },
    ];
  return [
    { key: 'width', label: 'Szélesség' },
    { key: 'height', label: 'Magasság' },
  ];
}

/** A befoglaló méret vastagság irányát az anyag vastagságához igazítja. */
export function syncBoard(cab: Cabinet, mats: Material[]): Cabinet {
  if (!cab.board) return cab;
  const t = materialById(mats, cab.materials.carcass).thickness;
  const k = thicknessKey(cab.board.orient);
  return cab[k] === t ? cab : { ...cab, [k]: t };
}

/**
 * Irányváltás: a lap méretei átfordulnak, hogy a lap a régi felületével álljon az új irányba
 * (pl. a fekvő 800 × 250-es polcból 800 magas, 250 mély álló lap lesz).
 */
export function reorient(cab: Cabinet, to: BoardOrient, mats: Material[]): Cabinet {
  if (!cab.board || cab.board.orient === to) return cab;
  const from = boardDims(cab.board.orient).map((d) => cab[d.key]);
  const next: Cabinet = { ...cab, board: { ...cab.board, orient: to } };
  boardDims(to).forEach((d, i) => (next[d.key] = from[i]));
  return syncBoard(next, mats);
}
