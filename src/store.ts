import { create } from 'zustand';
import { libraryApi } from './api';
import { loadLocalLibrary, loadServerLibrary, saveLocalLibrary } from './library';
import { applyPriceCsv } from './model/priceImport';
import { cloneConstruction, defaultHardwareChoice, demoProject, isRemovedHardware, newCabinet, uid } from './model/defaults';
import { mergeOrphans, normalizeProject } from './model/normalize';
import { cloneZone, findParent, findZone, mapZone, mirrorZone, setZoneFront } from './model/zones';
import type { ShelfRef } from './model/shelfEdit';
import type { Cabinet, Hardware, Material, PanelEdgeSide, PanelRole, PanelShape, Project, RuleSet, Wall, Zone } from './model/types';
import { syncRoomBox } from './model/walls';
import { constrainCabinet, fitsAt, freeSpot, placeNextTo } from './model/snap';
import { syncBoard } from './model/board';

export type ViewMode = 'edit' | 'render';
/** Polyboard-szerű két szerkesztő: helyiség (projekt) és egyetlen szekrény. */
export type EditorMode = 'project' | 'cabinet' | 'room';
/** Helyiség szerkesztő eszköze: kijelölés/mozgatás vagy falrajzolás. */
export type RoomTool = 'select' | 'draw';
export type RenderStyle = 'solid' | 'xray' | 'wire';
export type Projection = 'persp' | 'ortho';
export type ViewPreset = 'front' | 'back' | 'left' | 'right' | 'top' | 'iso' | 'iso-left';
export type BottomTab = 'none' | 'cutlist' | 'hardware' | 'cost' | 'drill';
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

export type UiMode = 'simple' | 'expert';

interface State {
  project: Project;
  /** Egyszerű (vezetett, ügyfeleknek) vagy szakértő (Polyboard-szerű) felület. */
  uiMode: UiMode;
  setUiMode: (m: UiMode) => void;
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
  beginLive: (label?: string) => void;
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
  importHardwarePrices: (csv: string) => Promise<{ matched: number; changed: number; unmatched: string[] }>;
  selectedCabinetId: string | null;
  selectedZoneId: string | null;
  /** Kijelölt polc / válaszfal (a szekrény szerkesztőben), utólagos mozgatáshoz és törléshez. */
  selectedShelf: (ShelfRef & { cabinetId: string }) | null;
  selectShelf: (cabinetId: string, ref: ShelfRef | null) => void;
  /** Szekrény szerkesztőben: az egybevonáshoz kijelölt részek (zónánként). */
  mergeSelection: { zoneId: string; ids: string[] } | null;
  setMergeSelection: (sel: { zoneId: string; ids: string[] } | null) => void;
  viewMode: ViewMode;
  bottomTab: BottomTab;
  frontsHidden: boolean;
  doorsOpen: boolean;
  /** Egyenként kinyitott ajtók / fiókok („szekrényId|lapId” vagy „szekrényId|fiókkulcs”). */
  openParts: string[];
  /** A legutóbb rákattintott front (ezen jelenik meg a nyitógomb). */
  focusFront: string | null;
  toggleOpenPart: (k: string) => void;
  setFocusFront: (k: string | null) => void;
  editorMode: EditorMode;
  renderStyle: RenderStyle;
  projection: Projection;
  showDims: boolean;
  /** Költségbecslés beállításai a tervben. */
  setCostSettings: (patch: Partial<NonNullable<Project['costSettings']>>) => void;
  exploded: boolean;
  /** Szekrény szerkesztőben: polc ('h') vagy válaszfal ('v') berajzolása egérrel. */
  placeTool: 'h' | 'v' | null;
  setPlaceTool: (t: 'h' | 'v' | null) => void;
  /** Vasalatok (pántok, polctartók, sínek) megjelenítése 3D-ben. */
  showHardware: boolean;
  toggleHardware: () => void;
  /** Áttetsző frontok, hogy a pántok, felnyílók és fiókok csukott ajtónál is látsszanak. */
  hwXray: 'off' | 'selected' | 'all';
  cycleHwXray: () => void;
  /** Átlátszó front be / ki (a vasalatok megjelenítését is bekapcsolja). */
  setHwXray: (v: 'off' | 'selected' | 'all') => void;
  /** Megnyitott lapalak-szerkesztő. */
  shapeEditor: { cabinetId: string; key: string } | null;
  /** Elölnézeti rajzoló: meglévő szekrény (id) vagy új bútor (null). */
  sketch: { cabinetId: string | null } | null;
  openSketch: (cabinetId: string | null | false) => void;
  /** Sablontár (kész bútorok és saját sablonok). */
  galleryOpen: boolean;
  setGalleryOpen: (v: boolean) => void;
  /** Egy beállítás fölötti egér: ezek a lapok kiemelődnek a 3D-ben. */
  roleHover: { cabinetId: string; roles: PanelRole[]; zoneId?: string | null } | null;
  setRoleHover: (h: { cabinetId: string; roles: PanelRole[]; zoneId?: string | null } | null) => void;
  /** 3D-ben lapra kattintás: a hozzá tartozó beállítás kinyílik, odagördül és felvillan. */
  sectionFocus: { title: string; tick: number } | null;
  focusSection: (title: string) => void;
  /** Tulajdonságok panel füle, ha rekesz is ki van jelölve: a rekesz vagy a teljes szekrény. */
  inspectorTab: 'zone' | 'cabinet';
  setInspectorTab: (t: 'zone' | 'cabinet') => void;
  /** Felosztáskor kerüljön-e lap a részek közé (az eszközszalag és a panel közös beállítása). */
  splitWithPanel: boolean;
  setSplitWithPanel: (v: boolean) => void;
  openShapeEditor: (cabinetId: string, key: string | null) => void;
  setPanelShape: (cabinetId: string, key: string, shape: PanelShape | null) => void;
  /** Laponkénti élzárás: a megadott lapok élzárt oldalai (null = vissza az alap szabályra). */
  setPanelEdges: (cabinetId: string, edges: Record<string, PanelEdgeSide[] | null>, label?: string) => void;
  /** Az élzárás-szerkesztőben rámutatott lapok (a 3D nézet kiemeli őket). */
  edgeHover: { cabinetId: string; keys: string[] } | null;
  setEdgeHover: (h: { cabinetId: string; keys: string[] } | null) => void;
  /** Kért nézőpont (a jelenet a tick változására áll be). */
  view: { preset: ViewPreset; tick: number };
  zoneClipboard: Zone | null;
  past: Project[];
  future: Project[];
  /** A visszavonási lépések feliratai (tooltiphez). */
  pastLabels: string[];
  futureLabels: string[];
  /** Ha a böngésző tárolója megtelt: figyelmeztetés szövege. */
  storageError: string | null;
  setStorageError: (msg: string | null) => void;
  /** Kamera igazítás kérése (a jelenet figyeli a változást). */
  fitTick: number;
  requestFit: () => void;

  /** Módosítás visszavonható lépésként, opcionális felirattal. */
  commit: (fn: (p: Project) => Project, label?: string) => void;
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
  updateCabinet: (id: string, patch: Partial<Cabinet>, label?: string) => void;
  updateZone: (cabinetId: string, zoneId: string, fn: (z: Zone) => Zone, label?: string) => void;
  /** Front módosítása: a takaró (felmenő) és a takart (rész) frontok automatikusan megszűnnek. */
  updateZoneFront: (cabinetId: string, zoneId: string, fn: (z: Zone) => Zone, label?: string) => void;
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
const initialLibrary = loadLocalLibrary();
const initialProject = loadInitial();

/** Terv betöltésekor: a hiányzó mezők pótlása és a pillanatkép-tételek hozzáadása a listákhoz. */
function prepareProject(p: Project, materials: Material[], hardware: Hardware[]) {
  const mats = mergeOrphans(materials, p.library?.materials);
  // A terv pillanatképéből a megszűnt (becsült / CRM-ből átvett) vasalatok nem kerülnek vissza.
  const hw = mergeOrphans(hardware, p.library?.hardware?.filter((h) => !isRemovedHardware(h)));
  return { project: normalizeProject(p, mats, hw), materials: mats, hardware: hw };
}

const initial = prepareProject(initialProject, initialLibrary.materials, initialLibrary.hardware);

/** A folyamatos (húzás közbeni) módosítás felirata a visszavonási listához. */
let liveLabel = 'Módosítás';

/**
 * Visszavonás / újra után a kijelölés maradjon érvényes: ha a kijelölt szekrény vagy zóna már
 * nincs a tervben, a kijelölés törlődik (szekrény szerkesztőből vissza a projekt nézetbe).
 */
function validSelection(st: State, p: Project): Partial<State> {
  const cab = st.selectedCabinetId ? p.cabinets.find((c) => c.id === st.selectedCabinetId) : null;
  if (st.selectedCabinetId && !cab) {
    return { selectedCabinetId: null, selectedZoneId: null, shapeEditor: null, ...(st.editorMode === 'cabinet' ? { editorMode: 'project' as const, projection: st.projectProjection } : {}) };
  }
  if (cab && st.selectedZoneId && !findZone(cab.root, st.selectedZoneId)) return { selectedZoneId: st.editorMode === 'cabinet' ? cab.root.id : null };
  const walls = p.room.walls ?? [];
  const wall = st.selectedWallId ? walls.find((w) => w.id === st.selectedWallId) : null;
  if (st.selectedWallId && !wall) return { selectedWallId: null, selectedOpeningId: null };
  if (wall && st.selectedOpeningId && !wall.openings.some((o) => o.id === st.selectedOpeningId)) return { selectedOpeningId: null };
  return {};
}

export const useStore = create<State>((set, get) => ({
  project: initial.project,
  uiMode: localStorage.getItem('butortervezo.uimode') === 'expert' ? 'expert' : 'simple',
  setUiMode: (uiMode) => {
    localStorage.setItem('butortervezo.uimode', uiMode);
    // Egyszerű módban nincs szekrény szerkesztő / helyiség mód: vissza a projekthez.
    if (uiMode === 'simple') {
      if (get().editorMode === 'cabinet') get().exitCabinet();
      else if (get().editorMode === 'room') get().exitRoom();
    }
    // Módváltáskor az elrendezés megváltozik: a terv újra középre igazodik.
    set({ uiMode, fitTick: get().fitTick + 1 });
  },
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
  beginLive: (label = 'Módosítás') => {
    liveLabel = label;
    set({ liveBase: get().project });
  },
  live: (fn) => set({ project: { ...fn(get().project), updatedAt: new Date().toISOString() } }),
  endLive: () => {
    const base = get().liveBase;
    if (base && base !== get().project)
      set({
        past: [...get().past, base].slice(-HISTORY_LIMIT),
        pastLabels: [...get().pastLabels, liveLabel].slice(-HISTORY_LIMIT),
        future: [],
        futureLabels: [],
        liveBase: null,
        guides: null,
      });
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
    }), 'Szabálykészletek mentése'),
  setCabinetRuleSet: (cabinetId, ruleSetId) =>
    get().commit((p) => {
      const rs = p.ruleSets?.find((r) => r.id === ruleSetId);
      return mapCabinet(p, cabinetId, (c) => ({ ...c, ruleSetId: rs ? rs.id : null, construction: rs ? cloneConstruction(rs.construction) : c.construction }));
    }, 'Szabálykészlet alkalmazása'),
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
    // Kategóriánként csak egy alapértelmezett lehet; a szerveren is le kell venni a régiről
    // (különben újratöltés után több alapértelmezett lenne).
    if (clean.isDefault) {
      const demoted = list.filter((x) => x.category === clean.category && x.id !== clean.id && x.isDefault && !x.orphan);
      if (get().librarySource === 'server') for (const x of demoted) await libraryApi.saveHardware({ ...x, isDefault: false });
      list = list.map((x) => (demoted.includes(x) ? { ...x, isDefault: false } : x));
    }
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
  importHardwarePrices: async (csv) => {
    const result = applyPriceCsv(get().hardware, csv);
    const changedItems = result.hardware.filter((h, i) => {
      const prev = get().hardware[i];
      return JSON.stringify(prev) !== JSON.stringify(h);
    });
    if (get().librarySource === 'server') {
      for (const h of changedItems) {
        const clean = { ...h };
        delete clean.orphan;
        await libraryApi.saveHardware(clean);
      }
    }
    set({ hardware: result.hardware });
    if (get().librarySource === 'local') saveLocalLibrary({ materials: get().materials, hardware: result.hardware });
    return { matched: result.matched, changed: result.changed, unmatched: result.unmatched };
  },
  selectedCabinetId: null,
  selectedZoneId: null,
  selectedShelf: null,
  selectShelf: (cabinetId, ref) =>
    set(ref ? { selectedCabinetId: cabinetId, selectedZoneId: ref.zoneId, selectedShelf: { ...ref, cabinetId } } : { selectedShelf: null }),
  mergeSelection: null,
  viewMode: 'edit',
  bottomTab: 'none',
  frontsHidden: false,
  doorsOpen: false,
  openParts: [],
  focusFront: null,
  editorMode: 'project',
  renderStyle: 'solid',
  projection: 'persp',
  showDims: localStorage.getItem('butortervezo.dims') !== '0',
  exploded: false,
  placeTool: null,
  setPlaceTool: (placeTool) => set({ placeTool }),
  showHardware: localStorage.getItem('butortervezo.hardware3d') !== '0',
  // Két állapotú kapcsoló (Átlátszó gomb): a régi „csak a kijelöltnél” érték kikapcsoltnak számít.
  hwXray: localStorage.getItem('butortervezo.hwxray') === 'all' ? 'all' : 'off',
  cycleHwXray: () => {
    // Egy gomb a nézetsávon: rejtve → látszik → kijelölt front áttetsző → minden front áttetsző → rejtve.
    const st = get();
    const cur = !st.showHardware ? 'hidden' : st.hwXray;
    const order = ['hidden', 'off', 'selected', 'all'] as const;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    if (next === 'hidden') {
      if (st.showHardware) st.toggleHardware();
      return;
    }
    if (!st.showHardware) st.toggleHardware();
    localStorage.setItem('butortervezo.hwxray', next);
    set({ hwXray: next });
  },
  setHwXray: (v) => {
    if (v !== 'off' && !get().showHardware) get().toggleHardware();
    localStorage.setItem('butortervezo.hwxray', v);
    set({ hwXray: v });
  },
  toggleHardware: () => {
    const showHardware = !get().showHardware;
    localStorage.setItem('butortervezo.hardware3d', showHardware ? '1' : '0');
    set({ showHardware });
  },
  shapeEditor: null,
  sketch: null,
  openSketch: (cabinetId) => set({ sketch: cabinetId === false ? null : { cabinetId } }),
  galleryOpen: false,
  setGalleryOpen: (galleryOpen) => set({ galleryOpen }),
  roleHover: null,
  setRoleHover: (roleHover) => set({ roleHover }),
  sectionFocus: null,
  focusSection: (title) => set({ sectionFocus: { title, tick: (get().sectionFocus?.tick ?? 0) + 1 } }),
  inspectorTab: 'zone',
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  splitWithPanel: false,
  setSplitWithPanel: (splitWithPanel) => set({ splitWithPanel }),
  openShapeEditor: (cabinetId, key) => set({ shapeEditor: key ? { cabinetId, key } : null }),
  setPanelEdges: (cabinetId, edges, label) =>
    get().commit(
      (p) =>
        mapCabinet(p, cabinetId, (c) => {
          const next = { ...(c.edges ?? {}) };
          for (const [k, v] of Object.entries(edges)) {
            if (v) next[k] = v;
            else delete next[k];
          }
          return { ...c, edges: Object.keys(next).length ? next : undefined };
        }),
      label ?? 'Élzárás',
    ),
  edgeHover: null,
  setEdgeHover: (edgeHover) => set({ edgeHover }),
  setPanelShape: (cabinetId, key, shape) =>
    get().commit((p) =>
      mapCabinet(p, cabinetId, (c) => {
        const shapes = { ...(c.shapes ?? {}) };
        if (shape) shapes[key] = shape;
        else delete shapes[key];
        return { ...c, shapes };
      }),
      'Lapalak szerkesztése',
    ),
  view: { preset: 'iso', tick: 0 },
  zoneClipboard: null,
  past: [],
  future: [],
  pastLabels: [],
  futureLabels: [],
  storageError: null,
  setStorageError: (storageError) => set({ storageError }),
  fitTick: 0,
  requestFit: () => set({ fitTick: get().fitTick + 1 }),

  commit: (fn, label = 'Módosítás') => {
    const prev = get().project;
    const next = { ...fn(prev), updatedAt: new Date().toISOString() };
    set({
      project: next,
      past: [...get().past, prev].slice(-HISTORY_LIMIT),
      pastLabels: [...get().pastLabels, label].slice(-HISTORY_LIMIT),
      future: [],
      futureLabels: [],
    });
  },
  setCostSettings: (patch) =>
    get().commit(
      (p) => ({ ...p, costSettings: { labourPercent: p.costSettings?.labourPercent ?? 0, rounding: p.costSettings?.rounding ?? 0, ...patch } }),
      'Költségbeállítás',
    ),
  undo: () => {
    const { past, project, future, pastLabels, futureLabels } = get();
    if (!past.length) return;
    const label = pastLabels[pastLabels.length - 1] ?? 'Módosítás';
    set({
      project: past[past.length - 1],
      past: past.slice(0, -1),
      future: [project, ...future],
      pastLabels: pastLabels.slice(0, -1),
      futureLabels: [label, ...futureLabels],
      ...validSelection(get(), past[past.length - 1]),
    });
  },
  redo: () => {
    const { past, project, future, futureLabels, pastLabels } = get();
    if (!future.length) return;
    const label = futureLabels[0] ?? 'Módosítás';
    set({
      project: future[0],
      future: future.slice(1),
      past: [...past, project],
      pastLabels: [...pastLabels, label],
      futureLabels: futureLabels.slice(1),
      ...validSelection(get(), future[0]),
    });
  },

  selectCabinet: (id) => {
    const st = get();
    if (st.roleHover) set({ roleHover: null });
    if (st.editorMode === 'room') return;
    if (st.editorMode === 'cabinet') {
      // Szekrény szerkesztőben mindig van kijelölt szekrény; üres kattintás = a teljes belső tér.
      const cab = st.project.cabinets.find((c) => c.id === (id ?? st.selectedCabinetId));
      if (cab) set({ selectedCabinetId: cab.id, selectedZoneId: cab.root.id });
      return;
    }
    set({ selectedCabinetId: id, selectedZoneId: null, selectedShelf: null });
  },
  selectZone: (cabinetId, zoneId) =>
    set({ selectedCabinetId: cabinetId, selectedZoneId: zoneId, selectedShelf: null, roleHover: null, ...(zoneId ? { inspectorTab: 'zone' as const } : {}) }),
  setMergeSelection: (mergeSelection) => set({ mergeSelection }),
  setViewMode: (viewMode) => set({ viewMode }),
  setBottomTab: (bottomTab) => set({ bottomTab }),
  toggleFronts: () => set({ frontsHidden: !get().frontsHidden }),
  toggleDoors: () => set({ doorsOpen: !get().doorsOpen, openParts: [] }),
  toggleOpenPart: (k) => {
    const cur = get().openParts;
    set({ openParts: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
  },
  setFocusFront: (focusFront) => set({ focusFront }),
  enterCabinet: (id) => {
    const cid = id ?? get().selectedCabinetId ?? get().project.cabinets[0]?.id;
    const cab = get().project.cabinets.find((c) => c.id === cid);
    // Önálló bútorlapnak nincs belső kialakítása: nincs szekrény szerkesztő.
    if (!cab || cab.board) return;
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
    if (get().placeTool) return set({ placeTool: null });
    if (get().editorMode !== 'cabinet') return set({ selectedZoneId: null });
    set({ placeTool: null, editorMode: 'project', projection: get().projectProjection, selectedZoneId: null, view: { preset: 'iso', tick: get().view.tick + 1 } });
  },
  setRenderStyle: (renderStyle) => set({ renderStyle }),
  setProjection: (projection) => set({ projection, fitTick: get().fitTick + 1 }),
  toggleDims: () => {
    const showDims = !get().showDims;
    try {
      localStorage.setItem('butortervezo.dims', showDims ? '1' : '0');
    } catch {
      /* privát mód: csak a munkamenetre érvényes */
    }
    set({ showDims });
  },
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
    get().updateZoneFront(selectedCabinetId, selectedZoneId, (z) => ({ ...cloneZone(zoneClipboard, () => uid('z')), id: z.id }), 'Zóna beillesztése');
  },
  clearZone: () => {
    const { selectedCabinetId, selectedZoneId } = get();
    if (!selectedCabinetId || !selectedZoneId) return;
    get().updateZone(selectedCabinetId, selectedZoneId, (z) => ({ id: z.id, shelves: 0, front: { type: 'none', count: 0 } }), 'Zóna kiürítése');
  },
  mirrorCabinet: (id) => get().commit((p) => mapCabinet(p, id, (c) => ({ ...c, root: mirrorZone(c.root) })), 'Tükrözés'),
  rotateCabinet: (id, delta) =>
    get().commit((p) => mapCabinet(p, id, (c) => constrainCabinet(c, { ...c, rotation: (((c.rotation + delta) % 360) + 360) % 360 }, p.room)), 'Forgatás'),

  addCabinet: (preset = {}) => {
    const p0 = get().project;
    const slot = { x: 0, z: 0 };
    const rs = p0.ruleSets?.find((r) => r.id === p0.defaultRuleSetId) ?? p0.ruleSets?.[0];
    const c = newCabinet({
      ...slot,
      name: `Korpusz ${p0.cabinets.length + 1}`,
      hardware: defaultHardwareChoice(get().hardware),
      ...(rs ? { construction: cloneConstruction(rs.construction), ruleSetId: rs.id } : {}),
      ...preset,
    });
    if (c.board) Object.assign(c, syncBoard(c, get().materials), { name: preset.name ?? 'Bútorlap' });
    // Hely nélkül: az első szabad hely a meglévők mellett, a helyiségen belül.
    if (preset.x === undefined || preset.z === undefined) Object.assign(c, freeSpot(c, p0.cabinets, p0.room));
    get().commit((p) => ({ ...p, cabinets: [...p.cabinets, c] }), 'Új szekrény');
    set({ selectedCabinetId: c.id, selectedZoneId: null, fitTick: get().fitTick + 1 });
  },
  duplicateCabinet: (id) => {
    const src = get().project.cabinets.find((c) => c.id === id);
    if (!src) return;
    const c: Cabinet = {
      ...src,
      id: uid('c'),
      name: `${src.name} másolat`,
      materials: { ...src.materials },
      construction: cloneConstruction(src.construction),
      parts: { ...src.parts },
      hardware: { ...src.hardware, extras: src.hardware.extras.map((e) => ({ ...e, id: uid('x') })) },
      root: cloneZone(src.root, () => uid('z')),
    };
    // A másolat közvetlenül az eredeti mellé kerül (jobbra, ha ott nincs hely, balra / szabad helyre).
    const p0 = get().project;
    const right = placeNextTo(src, 'right', src.width);
    const left = placeNextTo(src, 'left', src.width);
    Object.assign(c, fitsAt(c, right.x, right.z, p0.cabinets, p0.room) ? right : fitsAt(c, left.x, left.z, p0.cabinets, p0.room) ? left : freeSpot(c, p0.cabinets, p0.room));
    get().commit((p) => ({ ...p, cabinets: [...p.cabinets, c] }), 'Duplikálás');
    set({ selectedCabinetId: c.id, selectedZoneId: null });
  },
  removeCabinet: (id) => {
    get().commit((p) => ({ ...p, cabinets: p.cabinets.filter((c) => c.id !== id) }), 'Szekrény törlése');
    set({ selectedCabinetId: null, selectedZoneId: null, editorMode: 'project' });
  },
  updateCabinet: (id, patch, label = 'Szekrény módosítása') =>
    get().commit(
      (p) =>
        mapCabinet(p, id, (c) => {
          const n = syncBoard({ ...c, ...patch }, get().materials);
          // Hely, forgatás vagy alapterület változásakor a falakon belül marad.
          const geo = 'x' in patch || 'z' in patch || 'rotation' in patch || 'width' in patch || 'depth' in patch || 'board' in patch || 'materials' in patch;
          return geo ? constrainCabinet(c, n, p.room) : n;
        }),
      label,
    ),
  updateZone: (cabinetId, zoneId, fn, label = 'Zóna módosítása') =>
    get().commit((p) => mapCabinet(p, cabinetId, (c) => ({ ...c, root: mapZone(c.root, zoneId, fn) })), label),
  updateZoneFront: (cabinetId, zoneId, fn, label = 'Front módosítása') =>
    get().commit((p) => mapCabinet(p, cabinetId, (c) => ({ ...c, root: setZoneFront(c.root, zoneId, fn) })), label),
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
    // Vissza a projekthez: a kamera a szekrényekre igazodik, nem marad a szobára állítva.
    set({ editorMode: 'project', projection: get().projectProjection, selectedWallId: null, selectedOpeningId: null, roomTool: 'select', fitTick: get().fitTick + 1 });
  },
  selectWall: (selectedWallId, selectedOpeningId = null) => set({ selectedWallId, selectedOpeningId }),
  setWalls: (fn) => get().commit((p) => ({ ...p, room: syncRoomBox({ ...p.room, walls: fn(p.room.walls ?? []) }) }), 'Fal módosítása'),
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
  renameProject: (name) => get().commit((p) => ({ ...p, name }), 'Projekt átnevezése'),
}));

// Automatikus mentés a böngészőbe (a szerveres mentés külön gombbal megy).
// Siker esetén az előző jó állapot egy külön kulcsba kerül, hiba esetén pedig látható
// figyelmeztetés jelenik meg (eddig ez némán elveszett).
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const BACKUP_KEY = 'butortervezo.project.backup.v1';
useStore.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const json = JSON.stringify(s.project);
      const old = localStorage.getItem(STORAGE_KEY);
      if (old && old !== json) localStorage.setItem(BACKUP_KEY, old);
      localStorage.setItem(STORAGE_KEY, json);
      if (useStore.getState().storageError) useStore.setState({ storageError: null });
    } catch {
      useStore.setState({
        storageError:
          'A böngésző tárolója betelt, ezért a terv nem mentődött a böngészőbe. Mentsd ki fájlba (Ctrl+S), majd törölj felesleges textúrákat vagy anyagokat.',
      });
    }
  }, 400);
});

/** Az utolsó jó böngészős mentés visszaállítása (ha a legutóbbi írás megszakadt). */
export function restoreLocalBackup(): boolean {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return false;
    const p = JSON.parse(raw) as Project;
    if (!p || p.version !== 1 || !Array.isArray(p.cabinets)) return false;
    useStore.getState().loadProject(p);
    return true;
  } catch {
    return false;
  }
}

export function useSelectedCabinet(): Cabinet | null {
  return useStore((s) => s.project.cabinets.find((c) => c.id === s.selectedCabinetId) ?? null);
}
