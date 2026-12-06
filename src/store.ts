import { create } from 'zustand';
import { libraryApi } from './api';
import { loadLocalLibrary, loadServerLibrary, saveLocalLibrary } from './library';
import { cloneConstruction, defaultHardwareChoice, demoProject, newCabinet, uid } from './model/defaults';
import { mergeOrphans, normalizeProject } from './model/normalize';
import { cloneZone, findParent, findZone, mapZone, mirrorZone } from './model/zones';
import type { Cabinet, Hardware, Material, Project, RuleSet, Wall, Zone } from './model/types';
import { syncRoomBox } from './model/walls';

export type ViewMode = 'edit' | 'render';
/** Polyboard-szerű két szerkesztő: helyiség (projekt) és egyetlen szekrény. */
export type EditorMode = 'project' | 'cabinet' | 'room';
/** Helyiség szerkesztő eszköze: kijelölés/mozgatás vagy falrajzolás. */
export type RoomTool = 'select' | 'draw';
export type RenderStyle = 'solid' | 'xray' | 'wire';
export type Projection = 'persp' | 'ortho';
export type ViewPreset = 'front' | 'back' | 'left' | 'right' | 'top' | 'iso' | 'iso-left';
export type BottomTab = 'none' | 'cutlist' | 'hardware' | 'cost';
export type LibrarySource = 'local' | 'server';
/** Dokkolható ablakok (Polyboard: Nézet → Eszköztárak és dokkolható ablakok). */
export interface Docks {
  tree: boolean;
  inspector: boolean;
  preview: boolean;
  side: boolean;
}
export const DEFAULT_DOCKS: Docks = { tree: true, inspector: true, preview: true, side: true };
const DOCKS_KEY = 'butortervezo.docks.v1';
function loadDocks(): Docks {
  try {
    return { ...DEFAULT_DOCKS, ...JSON.parse(localStorage.getItem(DOCKS_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_DOCKS };
  }
}

const STORAGE_KEY = 'butortervezo.project.v1';
const HISTORY_LIMIT = 100;

interface State {
  project: Project;
  /** A könyvtár (és a megnyitott terv könyvtárban már nem szereplő tételei, orphan jelöléssel). */
  materials: Material[];
  hardware: Hardware[];
  librarySource: LibrarySource;
  libraryOpen: boolean;
  constructionOpen: boolean;
  setConstructionOpen: (open: boolean) => void;
  /** Mágneses illesztés mozgatáskor és méretezéskor. */
  magnet: boolean;
  toggleMagnet: () => void;
  /** Húzás közbeni vezetővonalak és felirat (mm, világkoordinátában). */
  guides: { x: number[]; z: number[]; label?: string; at?: [number, number, number] } | null;
  setGuides: (g: State['guides']) => void;
  /** Folyamatos (húzás közbeni) módosítás: egyetlen visszavonható lépés lesz belőle. */
  liveBase: Project | null;
  beginLive: () => void;
  live: (fn: (p: Project) => Project) => void;
  endLive: () => void;
  newCabinetOpen: boolean;
  setNewCabinetOpen: (open: boolean) => void;
  docks: Docks;
  toggleDock: (k: keyof Docks) => void;
  resetDocks: () => void;
  /** A projekt nézet vetítése a szekrény szerkesztő megnyitása előtt (kilépéskor visszaáll). */
  projectProjection: Projection;
  /** Szabálykészletek mentése; a megadott készleteket használó szekrények frissülnek. */
  saveRuleSets: (sets: RuleSet[], defaultId: string, applyTo: string[]) => void;
  /** A szekrény szabálykészletének cseréje (a szabályok átmásolódnak). */
  setCabinetRuleSet: (cabinetId: string, ruleSetId: string | null) => void;
  setLibraryOpen: (open: boolean) => void;
  /** Bejelentkezés után a szerveres könyvtárra váltás. */
  useServerLibrary: () => Promise<void>;
  useLocalLibrary: () => void;
  saveMaterial: (m: Material) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;
  saveHardware: (h: Hardware) => Promise<void>;
  deleteHardware: (id: string) => Promise<void>;
  selectedCabinetId: string | null;
  selectedZoneId: string | null;
  viewMode: ViewMode;
  bottomTab: BottomTab;
  frontsHidden: boolean;
  doorsOpen: boolean;
  editorMode: EditorMode;
  renderStyle: RenderStyle;
  projection: Projection;
  showDims: boolean;
  exploded: boolean;
  /** Kért nézőpont (a jelenet a tick változására áll be). */
  view: { preset: ViewPreset; tick: number };
  zoneClipboard: Zone | null;
  past: Project[];
  future: Project[];
  /** Kamera igazítás kérése (a jelenet figyeli a változást). */
  fitTick: number;
  requestFit: () => void;

  /** Módosítás visszavonható lépésként. */
  commit: (fn: (p: Project) => Project) => void;
  undo: () => void;
  redo: () => void;

  selectCabinet: (id: string | null) => void;
  selectZone: (cabinetId: string, zoneId: string | null) => void;
  setViewMode: (m: ViewMode) => void;
  setBottomTab: (t: BottomTab) => void;
  toggleFronts: () => void;
  toggleDoors: () => void;
  enterCabinet: (id?: string | null) => void;
  exitCabinet: () => void;
  setRenderStyle: (r: RenderStyle) => void;
  setProjection: (p: Projection) => void;
  toggleDims: () => void;
  toggleExploded: () => void;
  setView: (preset: ViewPreset) => void;
  copyZone: () => void;
  pasteZone: () => void;
  clearZone: () => void;
  mirrorCabinet: (id: string) => void;
  rotateCabinet: (id: string, delta: number) => void;

  addCabinet: (preset?: Partial<Cabinet>) => void;
  duplicateCabinet: (id: string) => void;
  removeCabinet: (id: string) => void;
  updateCabinet: (id: string, patch: Partial<Cabinet>) => void;
  updateZone: (cabinetId: string, zoneId: string, fn: (z: Zone) => Zone) => void;
  selectParentZone: () => void;

  /** Helyiség szerkesztő: kijelölt fal és nyílás. */
  selectedWallId: string | null;
  selectedOpeningId: string | null;
  roomTool: RoomTool;
  setRoomTool: (t: RoomTool) => void;
  enterRoom: (wallId?: string | null, openingId?: string | null) => void;
  exitRoom: () => void;
  selectWall: (wallId: string | null, openingId?: string | null) => void;
  /** A falak módosítása visszavonható lépésként (a befoglaló méret frissül). */
  setWalls: (fn: (walls: Wall[]) => Wall[]) => void;
  /** Ugyanez húzás közben (beginLive / endLive között). */
  liveWalls: (fn: (walls: Wall[]) => Wall[]) => void;

  newProject: () => void;
  loadProject: (p: Project) => void;
  renameProject: (name: string) => void;
}

function loadInitial(): Project {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Project;
      if (p && p.version === 1 && Array.isArray(p.cabinets)) return p;
    }
  } catch {
    /* üres vagy sérült tároló: bemutató projekttel indulunk */
  }
  return demoProject();
}

function mapCabinet(p: Project, id: string, fn: (c: Cabinet) => Cabinet): Project {
  return { ...p, cabinets: p.cabinets.map((c) => (c.id === id ? fn(c) : c)) };
}

/** A következő szabad hely a sorban: a jobb szélső korpusz mellé. */
function nextSlot(p: Project): { x: number; z: number } {
  if (p.cabinets.length === 0) return { x: 0, z: 0 };
  const right = p.cabinets.reduce((m, c) => (c.x + c.width > m.x + m.width ? c : m));
  return { x: right.x + right.width, z: right.z };
}

const initialLibrary = loadLocalLibrary();
const initialProject = loadInitial();

/** Terv betöltésekor: a hiányzó mezők pótlása és a pillanatkép-tételek hozzáadása a listákhoz. */
function prepareProject(p: Project, materials: Material[], hardware: Hardware[]) {
  const mats = mergeOrphans(materials, p.library?.materials);
  const hw = mergeOrphans(hardware, p.library?.hardware);
  return { project: normalizeProject(p, mats, hw), materials: mats, hardware: hw };
}

const initial = prepareProject(initialProject, initialLibrary.materials, initialLibrary.hardware);

export const useStore = create<State>((set, get) => ({
  project: initial.project,
  materials: initial.materials,
  hardware: initial.hardware,
  librarySource: 'local',
  libraryOpen: false,
  constructionOpen: false,
  setConstructionOpen: (constructionOpen) => set({ constructionOpen }),
  magnet: localStorage.getItem('butortervezo.magnet') !== '0',
  toggleMagnet: () => {
    const magnet = !get().magnet;
    localStorage.setItem('butortervezo.magnet', magnet ? '1' : '0');
    set({ magnet });
  },
  guides: null,
  setGuides: (guides) => set({ guides }),
  liveBase: null,
  beginLive: () => set({ liveBase: get().project }),
  live: (fn) => set({ project: { ...fn(get().project), updatedAt: new Date().toISOString() } }),
  endLive: () => {
    const base = get().liveBase;
    if (base && base !== get().project) set({ past: [...get().past, base].slice(-HISTORY_LIMIT), future: [], liveBase: null, guides: null });
    else set({ liveBase: null, guides: null });
  },
  newCabinetOpen: false,
  setNewCabinetOpen: (newCabinetOpen) => set({ newCabinetOpen }),
  docks: loadDocks(),
  toggleDock: (k) => {
    const docks = { ...get().docks, [k]: !get().docks[k] };
    localStorage.setItem(DOCKS_KEY, JSON.stringify(docks));
    set({ docks });
  },
  resetDocks: () => {
    localStorage.removeItem(DOCKS_KEY);
    set({ docks: { ...DEFAULT_DOCKS } });
  },
  projectProjection: 'persp',
  saveRuleSets: (sets, defaultId, applyTo) =>
    get().commit((p) => ({
      ...p,
      ruleSets: sets.map((r) => ({ ...r, construction: cloneConstruction(r.construction) })),
      defaultRuleSetId: defaultId,
      cabinets: p.cabinets.map((c) => {
        if (c.ruleSetId && !sets.some((r) => r.id === c.ruleSetId)) return { ...c, ruleSetId: null };
        const rs = sets.find((r) => r.id === c.ruleSetId);
        return rs && applyTo.includes(rs.id) ? { ...c, construction: cloneConstruction(rs.construction) } : c;
      }),
    })),
  setCabinetRuleSet: (cabinetId, ruleSetId) =>
    get().commit((p) => {
      const rs = p.ruleSets?.find((r) => r.id === ruleSetId);
      return mapCabinet(p, cabinetId, (c) => ({ ...c, ruleSetId: rs ? rs.id : null, construction: rs ? cloneConstruction(rs.construction) : c.construction }));
    }),
  setLibraryOpen: (libraryOpen) => set({ libraryOpen }),
  useServerLibrary: async () => {
    const lib = await loadServerLibrary();
    const prepared = prepareProject(get().project, lib.materials, lib.hardware);
    set({ materials: prepared.materials, hardware: prepared.hardware, project: prepared.project, librarySource: 'server' });
  },
  useLocalLibrary: () => {
    const lib = loadLocalLibrary();
    const prepared = prepareProject(get().project, lib.materials, lib.hardware);
    set({ materials: prepared.materials, hardware: prepared.hardware, librarySource: 'local' });
  },
  saveMaterial: async (m) => {
    const clean = { ...m };
    delete clean.orphan;
    if (get().librarySource === 'server') await libraryApi.saveMaterial(clean);
    const list = get().materials;
    const materials = list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? clean : x)) : [...list, clean];
    set({ materials });
    if (get().librarySource === 'local') saveLocalLibrary({ materials, hardware: get().hardware });
  },
  deleteMaterial: async (id) => {
    if (get().librarySource === 'server') await libraryApi.remove('material', id);
    const materials = get().materials.filter((x) => x.id !== id);
    set({ materials });
    if (get().librarySource === 'local') saveLocalLibrary({ materials, hardware: get().hardware });
  },
  saveHardware: async (h) => {
    const clean = { ...h };
    delete clean.orphan;
    if (get().librarySource === 'server') await libraryApi.saveHardware(clean);
    let list = get().hardware;
    // Kategóriánként csak egy alapértelmezett lehet.
    if (clean.isDefault) list = list.map((x) => (x.category === clean.category && x.id !== clean.id && x.isDefault ? { ...x, isDefault: false } : x));
    const hardware = list.some((x) => x.id === h.id) ? list.map((x) => (x.id === h.id ? clean : x)) : [...list, clean];
    set({ hardware });
    if (get().librarySource === 'local') saveLocalLibrary({ materials: get().materials, hardware });
  },
  deleteHardware: async (id) => {
    if (get().librarySource === 'server') await libraryApi.remove('hardware', id);
    const hardware = get().hardware.filter((x) => x.id !== id);
    set({ hardware });
    if (get().librarySource === 'local') saveLocalLibrary({ materials: get().materials, hardware });
  },
  selectedCabinetId: null,
  selectedZoneId: null,
  viewMode: 'edit',
  bottomTab: 'none',
  frontsHidden: false,
  doorsOpen: false,
  editorMode: 'project',
  renderStyle: 'solid',
  projection: 'persp',
  showDims: true,
  exploded: false,
  view: { preset: 'iso', tick: 0 },
  zoneClipboard: null,
  past: [],
  future: [],
  fitTick: 0,
  requestFit: () => set({ fitTick: get().fitTick + 1 }),

  commit: (fn) => {
    const prev = get().project;
    const next = { ...fn(prev), updatedAt: new Date().toISOString() };
    set({ project: next, past: [...get().past, prev].slice(-HISTORY_LIMIT), future: [] });
  },
  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future] });
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], future: future.slice(1), past: [...past, project] });
  },

  selectCabinet: (id) => {
    const st = get();
    if (st.editorMode === 'room') return;
    if (st.editorMode === 'cabinet') {
      // Szekrény szerkesztőben mindig van kijelölt szekrény; üres kattintás = a teljes belső tér.
      const cab = st.project.cabinets.find((c) => c.id === (id ?? st.selectedCabinetId));
      if (cab) set({ selectedCabinetId: cab.id, selectedZoneId: cab.root.id });
      return;
    }
    set({ selectedCabinetId: id, selectedZoneId: null });
  },
  selectZone: (cabinetId, zoneId) => set({ selectedCabinetId: cabinetId, selectedZoneId: zoneId }),
  setViewMode: (viewMode) => set({ viewMode }),
  setBottomTab: (bottomTab) => set({ bottomTab }),
  toggleFronts: () => set({ frontsHidden: !get().frontsHidden }),
  toggleDoors: () => set({ doorsOpen: !get().doorsOpen }),
  enterCabinet: (id) => {
    const cid = id ?? get().selectedCabinetId ?? get().project.cabinets[0]?.id;
    const cab = get().project.cabinets.find((c) => c.id === cid);
    if (!cab) return;
    const st = get();
    // A Polyboard szekrény szerkesztője 2D szembőlnézettel nyílik; a térhatású kép az előnézet ablakban marad.
    set({
      selectedWallId: null,
      selectedOpeningId: null,
      roomTool: 'select',
      editorMode: 'cabinet',
      projectProjection: st.editorMode === 'project' ? st.projection : st.projectProjection,
      projection: 'ortho',
      selectedCabinetId: cab.id,
      selectedZoneId: get().selectedCabinetId === cab.id && get().selectedZoneId ? get().selectedZoneId : cab.root.id,
      view: { preset: 'front', tick: get().view.tick + 1 },
    });
  },
  exitCabinet: () => {
    if (get().editorMode === 'room') return get().exitRoom();
    if (get().editorMode !== 'cabinet') return set({ selectedZoneId: null });
    set({ editorMode: 'project', projection: get().projectProjection, selectedZoneId: null, view: { preset: 'iso', tick: get().view.tick + 1 } });
  },
  setRenderStyle: (renderStyle) => set({ renderStyle }),
  setProjection: (projection) => set({ projection, fitTick: get().fitTick + 1 }),
  toggleDims: () => set({ showDims: !get().showDims }),
  toggleExploded: () => set({ exploded: !get().exploded }),
  setView: (preset) => set({ view: { preset, tick: get().view.tick + 1 } }),
  copyZone: () => {
    const { selectedCabinetId, selectedZoneId, project } = get();
    const cab = project.cabinets.find((c) => c.id === selectedCabinetId);
    const z = cab && selectedZoneId ? findZone(cab.root, selectedZoneId) : null;
    if (z) set({ zoneClipboard: cloneZone(z, () => uid('z')) });
  },
  pasteZone: () => {
    const { selectedCabinetId, selectedZoneId, zoneClipboard } = get();
    if (!selectedCabinetId || !selectedZoneId || !zoneClipboard) return;
    // A beillesztett zóna megtartja a cél azonosítóját, a belseje friss azonosítókat kap.
    get().updateZone(selectedCabinetId, selectedZoneId, (z) => ({ ...cloneZone(zoneClipboard, () => uid('z')), id: z.id }));
  },
  clearZone: () => {
    const { selectedCabinetId, selectedZoneId } = get();
    if (!selectedCabinetId || !selectedZoneId) return;
    get().updateZone(selectedCabinetId, selectedZoneId, (z) => ({ id: z.id, shelves: 0, front: { type: 'none', count: 0 } }));
  },
  mirrorCabinet: (id) => get().commit((p) => mapCabinet(p, id, (c) => ({ ...c, root: mirrorZone(c.root) }))),
  rotateCabinet: (id, delta) =>
    get().commit((p) => mapCabinet(p, id, (c) => ({ ...c, rotation: (((c.rotation + delta) % 360) + 360) % 360 }))),

  addCabinet: (preset = {}) => {
    const slot = nextSlot(get().project);
    const p0 = get().project;
    const rs = p0.ruleSets?.find((r) => r.id === p0.defaultRuleSetId) ?? p0.ruleSets?.[0];
    const c = newCabinet({
      ...slot,
      name: `Korpusz ${p0.cabinets.length + 1}`,
      hardware: defaultHardwareChoice(get().hardware),
      ...(rs ? { construction: cloneConstruction(rs.construction), ruleSetId: rs.id } : {}),
      ...preset,
    });
    get().commit((p) => ({ ...p, cabinets: [...p.cabinets, c] }));
    set({ selectedCabinetId: c.id, selectedZoneId: null, fitTick: get().fitTick + 1 });
  },
  duplicateCabinet: (id) => {
    const src = get().project.cabinets.find((c) => c.id === id);
    if (!src) return;
    const slot = nextSlot(get().project);
    const c: Cabinet = {
      ...src,
      id: uid('c'),
      name: `${src.name} másolat`,
      x: slot.x,
      z: src.z,
      materials: { ...src.materials },
      construction: cloneConstruction(src.construction),
      parts: { ...src.parts },
      hardware: { ...src.hardware, extras: src.hardware.extras.map((e) => ({ ...e, id: uid('x') })) },
      root: cloneZone(src.root, () => uid('z')),
    };
    get().commit((p) => ({ ...p, cabinets: [...p.cabinets, c] }));
    set({ selectedCabinetId: c.id, selectedZoneId: null });
  },
  removeCabinet: (id) => {
    get().commit((p) => ({ ...p, cabinets: p.cabinets.filter((c) => c.id !== id) }));
    set({ selectedCabinetId: null, selectedZoneId: null, editorMode: 'project' });
  },
  updateCabinet: (id, patch) => get().commit((p) => mapCabinet(p, id, (c) => ({ ...c, ...patch }))),
  updateZone: (cabinetId, zoneId, fn) =>
    get().commit((p) => mapCabinet(p, cabinetId, (c) => ({ ...c, root: mapZone(c.root, zoneId, fn) }))),
  selectParentZone: () => {
    const { selectedCabinetId, selectedZoneId, project } = get();
    const cab = project.cabinets.find((c) => c.id === selectedCabinetId);
    if (!cab || !selectedZoneId) return;
    const parent = findParent(cab.root, selectedZoneId);
    set({ selectedZoneId: parent ? parent.id : null });
  },

  selectedWallId: null,
  selectedOpeningId: null,
  roomTool: 'select',
  setRoomTool: (roomTool) => set({ roomTool }),
  enterRoom: (wallId = null, openingId = null) => {
    const st = get();
    set({
      editorMode: 'room',
      projectProjection: st.editorMode === 'project' ? st.projection : st.projectProjection,
      projection: 'persp',
      selectedCabinetId: null,
      selectedZoneId: null,
      selectedWallId: wallId,
      selectedOpeningId: openingId,
      roomTool: 'select',
      view: { preset: 'iso', tick: st.view.tick + 1 },
    });
  },
  exitRoom: () => {
    if (get().editorMode !== 'room') return;
    set({ editorMode: 'project', projection: get().projectProjection, selectedWallId: null, selectedOpeningId: null, roomTool: 'select' });
  },
  selectWall: (selectedWallId, selectedOpeningId = null) => set({ selectedWallId, selectedOpeningId }),
  setWalls: (fn) => get().commit((p) => ({ ...p, room: syncRoomBox({ ...p.room, walls: fn(p.room.walls ?? []) }) })),
  liveWalls: (fn) => get().live((p) => ({ ...p, room: syncRoomBox({ ...p.room, walls: fn(p.room.walls ?? []) }) })),

  newProject: () => {
    const p = demoProject();
    p.cabinets = [newCabinet({ name: 'Korpusz 1', hardware: defaultHardwareChoice(get().hardware) })];
    set({ project: normalizeProject(p, get().materials, get().hardware), past: [], future: [], selectedCabinetId: null, selectedZoneId: null, selectedWallId: null, selectedOpeningId: null, editorMode: 'project', fitTick: get().fitTick + 1 });
  },
  loadProject: (p) => {
    const prepared = prepareProject(p, get().materials, get().hardware);
    set({ ...prepared, past: [], future: [], selectedCabinetId: null, selectedZoneId: null, selectedWallId: null, selectedOpeningId: null, editorMode: 'project', fitTick: get().fitTick + 1 });
  },
  renameProject: (name) => get().commit((p) => ({ ...p, name })),
}));

// Automatikus mentés a böngészőbe (a szerveres mentés külön gombbal megy).
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s.project));
    } catch {
      /* privát mód vagy tele a tároló: nem kritikus */
    }
  }, 400);
});

export function useSelectedCabinet(): Cabinet | null {
  return useStore((s) => s.project.cabinets.find((c) => c.id === s.selectedCabinetId) ?? null);
}
