import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { HingePathPreview } from './HingePathPreview';
import { HARDWARE_CATEGORIES, newZone, uid } from '../model/defaults';
import { buildCabinet, childSizes, zoneFrontHeights } from '../model/geometry';
import type { Cabinet, FrontType, Hardware, HardwareChoice, Room, Zone, ZoneBox } from '../model/types';
import { liftChecks, recommendedHinges } from '../model/hardware';
import { effectiveChoice, overriddenKeys } from '../model/hwChoice';
import { insertLayout } from '../model/blumInsert';
import { HardwareIcon, LiftGauge, heightCode, hingeInfo, specChips } from './HardwareVisual';
import { collectZoneIds, countShapesForZones, visualOrder, drawerStack, findZone, isDrawerStack, isCoveringFront, isInnerStack, setInnerDrawers, mapZone, mergeZone, mergeZoneParts, moveZonePart, splitZone, transferShapesForMerge, transferShapesForSplit, zoneName, zonePath, isInnerHost } from '../model/zones';
import { useSelectedCabinet, useStore } from '../store';
import { TIERS, applyTier, currentTier } from '../model/simple';
import { Icon } from './icons';
import { ShelfCard } from './ShelfCard';
import { listShelves, sameShelf } from '../model/shelfEdit';
import { NumberField, SearchSelect, HoverRoles, Section, SectionTabs, Segmented, SelectField, Stepper, SubGroup, TextField } from './controls';
import { CabinetConstruction, ConstructionEditor, cabFeatures } from './Construction';
import { RoomInspector } from './RoomInspector';
import { GalleryChips, HwColorChips, NlChips, RaiseChips } from './HwColorPicker';
import { COLOR_KEY } from '../model/blumColors';
import { BoardInspector } from './BoardEditor';
import { EdgeEditor } from './EdgeEditor';
import { HandlePlaceBlock } from './HandlePlacer';
import { HardwareBrowser, HwChoiceCard } from './HardwareBrowser';
import { CABINET_SECTIONS, SEC } from './settingsMap';
import { SettingsSearch } from './SettingsSearch';
import { FrontView } from './FrontView';
import { DrawerGroupInnerCard, InnerDrawerCard, InnerInfoCard, withInnerMetalDefault } from './InnerDrawers';

/** A rekesz polcai / osztóelemei gombokként (felülről, balról): kattintva kijelölhető, mozgatható, törölhető. */
function ShelfChips({ cab, zones, t, zoneId }: { cab: Cabinet; zones: ZoneBox[]; t: number; zoneId: string }) {
  const sel = useStore((s) => s.selectedShelf);
  const selectShelf = useStore((s) => s.selectShelf);
  const items = listShelves(cab.root, zones, t).filter((s) => s.ref.zoneId === zoneId);
  if (!items.length) return null;
  const h = items[0].dir === 'h';
  const word = items[0].ref.kind === 'shelf' ? 'polc' : h ? 'fix polc' : 'válaszfal';
  return (
    <div className="shelf-chips">
      <span className="muted small">Áthelyezés, törlés:</span>
      {visualOrder(items, h).map(({ item, num }) => (
        <button key={item.ref.index} className={`chip ${sel?.cabinetId === cab.id && sameShelf(sel, item.ref) ? 'on' : ''}`} onClick={() => selectShelf(cab.id, item.ref)}>
          {num}. {word}
        </button>
      ))}
    </div>
  );
}

const COVER_NAME: Partial<Record<FrontType, string>> = { 'door-left': 'ajtaja', 'door-right': 'ajtaja', 'door-double': 'kétszárnyú ajtaja', flap: 'bukóajtaja', sliding: 'tolóajtaja', drawers: 'fiókja' };
const FRONT_OPTIONS: { value: FrontType; label: string }[] = [
  { value: 'none', label: 'Nincs front (nyitott)' },
  { value: 'door-left', label: 'Ajtó, bal pántos' },
  { value: 'door-right', label: 'Ajtó, jobb pántos' },
  { value: 'door-double', label: 'Kétszárnyú ajtó' },
  { value: 'flap', label: 'Bukóajtó (felfelé nyíló)' },
  { value: 'drawers', label: 'Fiókok' },
  { value: 'sliding', label: 'Tolóajtó' },
];
/** A front választó: a belső fiók külön elem (a modellben 'drawers' + inner). */
type FrontPick = FrontType | 'inner';

/** A front fajtái rajzos csempéken (a lenyíló lista helyett): egy pillantásra látszik, mi mit jelent. */
const FRONT_TILES: { value: FrontPick; label: string; hint: string }[] = [
  { value: 'none', label: 'Nyitott', hint: 'Nincs front: nyitott polcos rész' },
  { value: 'door-left', label: 'Ajtó, bal', hint: 'Egy ajtó, a pánt bal oldalon' },
  { value: 'door-right', label: 'Ajtó, jobb', hint: 'Egy ajtó, a pánt jobb oldalon' },
  { value: 'door-double', label: 'Két ajtó', hint: 'Kétszárnyú ajtó' },
  { value: 'drawers', label: 'Fiókok', hint: 'Fiókok egymás alatt, egyenként állíthatók' },
  { value: 'inner', label: 'Belső fiók', hint: 'Fiók az ajtó (vagy fiókelő) mögött, a korpuszon belül' },
  { value: 'flap', label: 'Felnyíló', hint: 'Bukóajtó, felfelé nyílik' },
  { value: 'sliding', label: 'Tolóajtó', hint: 'Sínen csúszó ajtók' },
];

function FrontTileIcon({ k }: { k: FrontPick }) {
  const st = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const body = <rect x="6" y="5" width="32" height="34" rx="1.5" {...st} />;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
      {body}
      {k === 'none' && <path d="M6 17 H38 M6 28 H38" {...st} strokeDasharray="3 3" />}
      {k === 'door-left' && <><path d="M33 20 V25" {...st} strokeWidth={2.4} /><path d="M6 9 H9 M6 35 H9" {...st} strokeWidth={2.4} /></>}
      {k === 'door-right' && <><path d="M11 20 V25" {...st} strokeWidth={2.4} /><path d="M35 9 H38 M35 35 H38" {...st} strokeWidth={2.4} /></>}
      {k === 'door-double' && <><path d="M22 5 V39" {...st} /><path d="M19 20 V25 M25 20 V25" {...st} strokeWidth={2.4} /></>}
      {k === 'drawers' && <><path d="M6 16.5 H38 M6 28 H38" {...st} /><path d="M18 11 H26 M18 22 H26 M18 33.5 H26" {...st} strokeWidth={2.4} /></>}
      {k === 'inner' && <><rect x="10" y="22" width="24" height="6" rx="1" {...st} /><rect x="10" y="30" width="24" height="6" rx="1" {...st} /><path d="M33 12 V16" {...st} strokeWidth={2.4} /><path d="M10 9 H26" {...st} strokeDasharray="3 3" /></>}
      {k === 'flap' && <><path d="M22 28 V14 M17 19 L22 14 L27 19" {...st} /><path d="M18 34 H26" {...st} strokeWidth={2.4} /></>}
      {k === 'sliding' && <><path d="M24 5 V39" {...st} /><path d="M20 5 V39" {...st} strokeDasharray="3 3" /><path d="M11 22 H17 M14.5 19.5 L17 22 L14.5 24.5 M33 22 H27 M29.5 19.5 L27 22 L29.5 24.5" {...st} /></>}
    </svg>
  );
}

function FrontTiles({ value, onChange }: { value: FrontPick; onChange: (v: FrontPick) => void }) {
  return (
    <div className="front-tiles" role="radiogroup" aria-label="Front fajtája">
      {FRONT_TILES.map((t) => (
        <button key={t.value} role="radio" aria-checked={value === t.value} className={`front-tile ${value === t.value ? 'on' : ''}`} title={t.hint} onClick={() => value !== t.value && onChange(t.value)}>
          <FrontTileIcon k={t.value} />
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Minőségi szintek a szakértő módban is: egy kattintással beállítja a szekrény pántját, fiókját, nyitását. */
function TierQuick({ cab }: { cab: Cabinet }) {
  const hardware = useStore((s) => s.hardware);
  const update = useStore((s) => s.updateCabinet);
  const cur = currentTier(cab);
  return (
    <div className="tier-quick">
      <span className="tier-quick-label">Gyors beállítás – minőségi szint</span>
      <div className="tier-quick-row">
        {TIERS.map((t) => (
          <button
            key={t.key}
            className={`tier-chip ${cur === t.key ? 'on' : ''}`}
            title={`${t.desc}\n• ${t.bullets.join('\n• ')}\nA szekrény minden rekeszére érvényes (a rekeszenkénti pánt-, fiók- és fogantyúválasztást felülírja).`}
            onClick={() => {
              const next = applyTier(cab, t.key, hardware);
              update(cab.id, { hardware: next.hardware, root: next.root }, `Vasalat: ${t.label}`);
            }}
          >
            <b>{t.key === 'tipon' ? 'Fogantyú nélkül' : t.label}</b>
            <small>{t.key === 'alap' ? 'TANDEMBOX' : t.key === 'premium' ? 'LEGRABOX' : 'LEGRABOX + TIP-ON'}</small>
          </button>
        ))}
      </div>
      <p className="muted small">{cur ? 'Alatta egyenként is módosíthatod a vasalatokat.' : 'Most egyedi a választás. Egy szintre kattintva a pánt, a fiók és a nyitás egyszerre áll be.'}</p>
    </div>
  );
}

export function Inspector() {
  const cab = useSelectedCabinet();
  const selectedZoneId = useStore((s) => s.selectedZoneId);
  const mode = useStore((s) => s.editorMode);
  const tab = useStore((s) => s.inspectorTab);
  const setTab = useStore((s) => s.setInspectorTab);
  const focus = useStore((s) => s.sectionFocus);
  // Egy szakaszra ugráskor (3D kattintás, eszközszalag, kereső) a megfelelő fül nyílik.
  useEffect(() => {
    if (!focus || !selectedZoneId) return;
    setTab(CABINET_SECTIONS.has(focus.title) ? 'cabinet' : 'zone');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.tick]);
  let body;
  if (mode === 'room') body = <RoomInspector />;
  else if (!cab) body = <ProjectInspector />;
  else if (cab.board) body = <BoardInspector cab={cab} />;
  else if (selectedZoneId) {
    // Rekesz kijelölve (projektben és szekrény szerkesztőben egyformán): két fül, a rekesz és a teljes szekrény.
    body = (
      <>
        <div className="dock-tabs">
          <button className={tab === 'cabinet' ? 'on' : ''} onClick={() => setTab('cabinet')} title="A teljes szekrény: méret, felépítés, anyag, élzárás, vasalat">
            Szekrény
          </button>
          <button className={tab === 'zone' ? 'on' : ''} onClick={() => setTab('zone')} title="A kijelölt rekesz: felosztás, polcok, front, vasalat">
            Rekesz
          </button>
        </div>
        {tab === 'zone' ? <ZoneInspector cab={cab} zoneId={selectedZoneId} /> : <CabinetInspector cab={cab} />}
      </>
    );
  } else body = <CabinetInspector cab={cab} />;
  return (
    <aside className="dock right inspector">
      <div className="dock-head">
        <h3>Tulajdonságok</h3>
      </div>
      <SettingsSearch />
      <div className="dock-body">{body}</div>
    </aside>
  );
}

function CabinetInspector({ cab }: { cab: Cabinet }) {
  const update = useStore((s) => s.updateCabinet);
  const materials = useStore((s) => s.materials);
  const duplicate = useStore((s) => s.duplicateCabinet);
  const remove = useStore((s) => s.removeCabinet);
  const set = (patch: Partial<Cabinet>) => update(cab.id, patch);
  // Kereshető anyaglista színmintával, a kód és a vastagság is kereshető.
  const opt = (m: (typeof materials)[number]) => ({
    value: m.id,
    label: m.name,
    hint: [m.code, m.thickness ? `${m.thickness} mm` : ''].filter(Boolean).join(' · ') || undefined,
    swatch: m.textureUrl ? `center / cover url("${m.textureUrl}")` : m.color,
  });
  const boards = materials.filter((m) => m.kind === 'board').map(opt);
  const backs = materials.filter((m) => m.kind === 'back' || m.kind === 'board').map(opt);
  const edges = [{ value: '', label: 'Nincs élzárás' }, ...materials.filter((m) => m.kind === 'edge').map(opt)];
  const setLibraryOpen = useStore((s) => s.setLibraryOpen);
  const hardware = useStore((s) => s.hardware);
  const warnings = useMemo(() => buildCabinet(cab, materials, hardware).warnings, [cab, materials, hardware]);
  const mode = useStore((s) => s.editorMode);
  const enter = useStore((s) => s.enterCabinet);
  // Ami nincs a szekrényben (front, fiók…), annak a beállítása nem jelenik meg.
  const feat = useMemo(() => {
    const f = cabFeatures(cab, 0);
    return { ...f, fronts: f.doors || f.drawers || f.sliding };
  }, [cab]);

  return (
    <>
      <div className="inspector-head">
        <TextField value={cab.name} onChange={(name) => set({ name })} />
        <div className="row-actions">
          {!cab.board && (
            <button className="icon-btn" title="Rajzold meg elölnézetből: polcok, válaszfalak, frontok (D)" onClick={() => useStore.getState().openSketch(cab.id)}>
              <Icon.drawShelf />
            </button>
          )}
          <button className="icon-btn" title="Mentés saját sablonként (Sablontár)" onClick={() => useStore.getState().setGalleryOpen(true)}>
            <Icon.save />
          </button>
          <button className="icon-btn" title="Másolat" onClick={() => duplicate(cab.id)}>
            <Icon.copy />
          </button>
          <button className="icon-btn danger" title="Törlés" onClick={() => remove(cab.id)}>
            <Icon.trash />
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="warning">
          {warnings.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}

      <SectionTabs id="cabinet">
      <Section
        title={SEC.size}
        tab="Méret"
        icon={<Icon.ruler />}
        hint="méretek, láb, hely a szobában"
        roles={['side', 'top', 'bottom', 'plinth']}
        summary={`${cab.width} × ${cab.height} × ${cab.depth} mm${cab.construction.plinthType !== 'none' ? ` · láb ${cab.plinth}` : ''}`}
      >
        <SubGroup title="Korpusz (mm)">
          <div className="grid3">
            <NumberField label="Szélesség" value={cab.width} min={100} max={3000} onChange={(v) => set({ width: v! })} />
            <NumberField label="Magasság" value={cab.height} min={100} max={3000} onChange={(v) => set({ height: v! })} />
            <NumberField label="Mélység" value={cab.depth} min={100} max={1200} onChange={(v) => set({ depth: v! })} />
          </div>
        </SubGroup>
        <SubGroup title={cab.construction.plinthType === 'legs' ? 'Lábak' : 'Láb / lábazat'}>
          {cab.construction.plinthType === 'none' ? (
            <p className="muted small">Nincs láb és lábazat: a korpusz a padlóra áll.</p>
          ) : (
            <div className="grid2">
              <NumberField label={cab.construction.plinthType === 'legs' ? 'Láb magassága' : 'Lábazat'} value={cab.plinth} min={0} max={300} onChange={(v) => set({ plinth: v! })} />
              <NumberField label={cab.construction.plinthType === 'legs' ? 'Lábak hátrahúzása' : 'Láb. hátrahúzás'} value={cab.plinthSetback} min={0} max={200} onChange={(v) => set({ plinthSetback: v! })} />
            </div>
          )}
          <button className="link-btn" onClick={() => useStore.getState().focusSection(SEC.build)}>
            Lábazat típusa (lábak, takaró, padlóig érő oldal) → {SEC.build}
          </button>
        </SubGroup>
        {/* A szekrény szerkesztőben a szobabeli hely nem számít: ott ez a rész nem látszik. */}
        {mode !== 'cabinet' && (
          <SubGroup title="Hely a szobában">
            <div className="grid3">
              <NumberField label="X" value={cab.x} onChange={(v) => set({ x: v! })} />
              <NumberField label="Falmagasság" value={cab.y ?? 0} min={0} max={3000} onChange={(v) => set({ y: v! })} />
              <NumberField label="Faltól" value={cab.z} onChange={(v) => set({ z: v! })} />
            </div>
            <div className="btn-row">
              {[0, 90, 180, 270].map((r) => (
                <button key={r} className={`chip ${cab.rotation === r ? 'on' : ''}`} onClick={() => set({ rotation: r })}>
                  {r}°
                </button>
              ))}
            </div>
          </SubGroup>
        )}
      </Section>

      <Section
        title={SEC.build}
        tab="Felépítés"
        icon={<Icon.cube />}
        hint="szabálykészlet, korpusz, lábazat, hátlap, frontok"
        roles={['side', 'top', 'bottom', 'back', 'rail', 'plinth']}
        summary={`${constructionSummary(cab)} · ${partsSummary(cab)}`}
      >
        <CabinetConstruction
          cab={cab}
          onChange={(construction) => set({ construction })}
          hide={['edges']}
          extra={{
            label: 'Lapok',
            hint: 'mely lapok kerüljenek a szekrénybe',
            node: (
              <>
          <div className="part-toggles">
            {(
              [
                ['top', 'Tető'],
                ['bottom', 'Fenék'],
                ['left', 'Bal oldal'],
                ['right', 'Jobb oldal'],
                ['back', 'Hátlap'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className={`chip ${cab.parts[k] ? 'on' : ''}`}>
                <input type="checkbox" checked={cab.parts[k]} onChange={(e) => set({ parts: { ...cab.parts, [k]: e.target.checked } })} />
                {l}
              </label>
            ))}
          </div>
          <p className="muted small">Kikapcsolt lap nem kerül a szabásjegyzékbe (pl. közös oldal a szomszéddal, falra szerelt hátlap nélküli polc).</p>
                      </>
            ),
          }}
        />
      </Section>

      <Section title={SEC.material} tab="Anyag" icon={<Icon.sheets />} hint="korpusz, front, hátlap, fiókdoboz" summary={`${materialName(materials, cab.materials.carcass)} / ${materialName(materials, cab.materials.front)}`}>
        <HoverRoles roles={['side', 'top', 'bottom', 'divider', 'fixed-shelf', 'shelf', 'rail']}>
          <SelectField label="Korpusz" value={cab.materials.carcass} options={boards} onChange={(v) => set({ materials: { ...cab.materials, carcass: v } })} />
        </HoverRoles>
        {feat.fronts && <HoverRoles roles={['door', 'drawer-front']}>
          <SelectField label="Front" value={cab.materials.front} options={boards} onChange={(v) => set({ materials: { ...cab.materials, front: v } })} />
        </HoverRoles>}
        <div>
          {cab.parts.back && <HoverRoles roles={['back']}>
            <SelectField label="Hátlap" value={cab.materials.back} options={backs} onChange={(v) => set({ materials: { ...cab.materials, back: v } })} />
          </HoverRoles>}
          {feat.drawers && <HoverRoles roles={['drawer-side', 'drawer-back', 'drawer-front-inner', 'drawer-bottom']}>
            <SelectField label="Fiókdoboz" value={cab.materials.drawer} options={boards} onChange={(v) => set({ materials: { ...cab.materials, drawer: v } })} />
          </HoverRoles>}
          {feat.innerDrawers && <HoverRoles roles={["drawer-front"]}>
            <SelectField
              label="Belső fiókelő"
              value={cab.materials.innerFront || ''}
              options={[{ value: '', label: 'Mint a korpusz' }, ...boards]}
              onChange={(v) => set({ materials: { ...cab.materials, innerFront: v || undefined } })}
            />
          </HoverRoles>}
        </div>
        <p className="muted small">
          Az élzáró színe az <button className="link-btn" onClick={() => useStore.getState().focusSection(SEC.edges)}>{SEC.edges}</button> fülön, a hátlap vastagsága
          ({cab.construction.backThickness ? `${cab.construction.backThickness} mm` : 'anyag szerint'}) a{' '}
          <button className="link-btn" onClick={() => useStore.getState().focusSection(SEC.build)}>{SEC.build}</button> › Hátlap alatt állítható.
        </p>
      </Section>

      <Section
        title={SEC.edges}
        tab="Élzárás"
        icon={<Icon.edgeBand />}
        hint="élzáró anyaga, alapszabály, laponként"
        summary={`${materialName(materials, cab.materials.edge)} · ${cab.construction.carcassEdges === 'all' ? 'minden él' : 'csak elöl'}${Object.keys(cab.edges ?? {}).length ? ` · ${Object.keys(cab.edges ?? {}).length} egyedi lap` : ''}`}
      >
        <SubGroup title="Élzáró anyaga">
          <div className="grid2">
            <SelectField label="Korpusz" value={cab.materials.edge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, edge: v } })} />
            {feat.fronts && <SelectField label="Front" value={cab.materials.frontEdge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, frontEdge: v } })} />}
          </div>
        </SubGroup>
        <SubGroup title="Alapszabály a korpuszlapokra">
          <ConstructionEditor value={cab.construction} onChange={(construction) => set({ construction })} only="edges" />
        </SubGroup>
        <SubGroup title="Laponként (kattints a lap élére)">
          <EdgeEditor cab={cab} />
        </SubGroup>
      </Section>

      <Section
        title={SEC.hardware}
        tab="Vasalat"
        icon={<Icon.hinge />}
        hint="pánt, fiók, felnyíló, fogantyú és helye"
        roles={['door', 'drawer-front', 'drawer-side']}
        actions={
          <button className="link-btn" onClick={() => setLibraryOpen(true)}>
            Könyvtár
          </button>
        }
      >
        <HardwarePicker cab={cab} keys={cabinetHardwareKeys(cab)} />
        <p className="muted small">Csak a szekrényben lévő elemek vasalata látszik: ha fiókot vagy bukóajtót teszel be, a fiókrendszer és a felnyíló választója is megjelenik.</p>
        <p className="muted small">A pántok száma és a csak egy rekeszre érvényes vasalat a rekesz kijelölésével, a Rekesz fülön állítható.</p>
      </Section>

      <Section title={SEC.interior} tab="Belső" icon={<Icon.cabinet />} hint="rekeszek, polcok, frontok" summary={interiorSummary(cab)}>
        <InteriorMap cab={cab} />
        <div className="btn-row">
          {mode !== 'cabinet' && (
            <button className="btn primary" onClick={() => enter(cab.id)}>
              <Icon.cabinet /> Szekrény szerkesztő
            </button>
          )}
          <button className="btn ghost" onClick={() => useStore.getState().openSketch(cab.id)}>
            <Icon.drawShelf /> Rajzold meg elölnézetből
          </button>
        </div>
      </Section>
      </SectionTabs>
    </>
  );
}

function ZoneInspector({ cab, zoneId }: { cab: Cabinet; zoneId: string }) {
  const updateZone = useStore((s) => s.updateZone);
  const updateZoneFront = useStore((s) => s.updateZoneFront);
  const selectZone = useStore((s) => s.selectZone);
  const openShapeEditor = useStore((s) => s.openShapeEditor);
  const materials = useStore((s) => s.materials);
  const [count, setCount] = useState(2);
  const withPanel = useStore((s) => s.splitWithPanel);
  const setWithPanel = useStore((s) => s.setSplitWithPanel);
  const mergeSelection = useStore((s) => s.mergeSelection);
  const setMergeSelection = useStore((s) => s.setMergeSelection);
  const zone = findZone(cab.root, zoneId);
  const dirV = zone?.split?.dir === 'v';
  const hardware = useStore((s) => s.hardware);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  const updateCab = useStore((s) => s.updateCabinet);
  if (!zone) return null;
  const path = zonePath(cab.root, zoneId);
  const stack = isDrawerStack(zone);
  const parent = path.length > 1 ? path[path.length - 2] : null;
  const inStack = !!parent && isDrawerStack(parent);
  // Felette lévő, ezt a részt is takaró front (pl. a teljes szekrény ajtaja).
  const coverIdx = path.slice(0, -1).map((a) => isCoveringFront(a.front)).lastIndexOf(true);
  const cover = coverIdx >= 0 ? path[coverIdx] : null;
  const childFronts = !!zone.split && !stack && zone.split.children.some(function f(c: Zone): boolean { return isCoveringFront(c.front) || !!c.split?.children.some(f); });
  const innerHere = isInnerStack(zone) || (!!parent && isInnerStack(parent) && !zone.split);
  const box = geo.zones.find((z) => z.zoneId === zoneId);
  const zoneShapeCount = Object.keys(cab.shapes ?? {}).filter((k) => k.startsWith(`${zoneId}:`)).length;
  const t = materials.find((m) => m.id === cab.materials.carcass)?.thickness ?? 18;
  const set = (fn: (z: Zone) => Zone, label?: string) => updateZone(cab.id, zoneId, fn, label);
  const setFront = (fn: (z: Zone) => Zone, label = 'Front módosítása') => updateZoneFront(cab.id, zoneId, fn, label);
  const leaf = !zone.split;
  const openings = box?.openings ?? [];
  const netText = (() => {
    if (!openings.length) return '';
    const groups: { v: number; n: number }[] = [];
    for (const o of openings) {
      const v = Math.round(o.y1 - o.y0);
      const g = groups.find((x) => x.v === v);
      if (g) g.n += 1;
      else groups.push({ v, n: 1 });
    }
    return groups.map((g) => (g.n > 1 ? `${g.n} × ${g.v}` : `${g.v}`)).join(' · ') + ' mm';
  })();

  // Egybevonás: a kijelölt, szomszédos és tovább nem osztott részek egy rekeszbe olvadnak.
  const mergeIds = mergeSelection?.zoneId === zoneId ? mergeSelection.ids : [];
  const kids = zone.split?.children ?? [];
  const selIdx = mergeIds
    .map((id) => kids.findIndex((k) => k.id === id))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);
  const contiguous = selIdx.length >= 2 && selIdx.every((v, i) => i === 0 || v === selIdx[i - 1] + 1);
  const canMerge = contiguous && selIdx.every((i) => !kids[i].split);
  const toggleMerge = (id: string) => {
    const cur = mergeSelection?.zoneId === zoneId ? mergeSelection.ids : [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setMergeSelection(next.length ? { zoneId, ids: next } : null);
  };

  // Felosztáskor a zóna egyedi lapalakjai átkerülnek az első részre (nem vesznek el).
  const split = (dir: 'v' | 'h') => {
    const next = splitZone(zone, dir, count, withPanel);
    const { shapes, moved } = transferShapesForSplit(cab.shapes, zoneId, next.split?.children ?? []);
    updateCab(cab.id, { root: mapZone(cab.root, zoneId, () => next), ...(moved ? { shapes } : {}) }, 'Zóna felosztása');
  };

  // Egybevonás előnézete: mi lesz a kijelölt részekből.
  const mergeParts = selIdx.map((i) => kids[i]);
  const mergePreview = canMerge
    ? {
        count: mergeParts.length,
        shelves: Math.max(...mergeParts.map((c) => c.shelves)),
        front: mergeParts.find((c) => c.front.type !== 'none')?.front.type ?? 'none',
        frontsDiffer: new Set(mergeParts.map((c) => c.front.type).filter((f) => f !== 'none')).size > 1,
        movedShapes: countShapesForZones(
          cab.shapes,
          mergeParts.slice(1).map((c) => c.id),
        ),
        collapsesAll: mergeParts.length === kids.length,
      }
    : null;
  const frontName = (t: FrontType) => FRONT_OPTIONS.find((o) => o.value === t)?.label ?? 'nincs front';

  return (
    <>
      <div className="inspector-head">
        <div>
          <div className="eyebrow">{cab.name}</div>
          <h2>{zoneName(cab.root, zoneId)}</h2>
        </div>
        <div className="row-actions">
          <button
            className="icon-btn sm"
            title="Lapalak-szerkesztő: a rekesz lapjainak körvonala és kivágásai"
            disabled={geo.panels.filter((p) => p.key.startsWith(`${zoneId}:`)).length === 0}
            onClick={() => {
              const panels = geo.panels.filter((p) => p.key.startsWith(`${zoneId}:`));
              const pick = panels.find((p) => p.role === 'door' || p.role === 'drawer-front') ?? panels[0];
              if (pick) openShapeEditor(cab.id, pick.key);
            }}
          >
            <Icon.shapeEdit />
          </button>
        </div>
      </div>

      <nav className="breadcrumb">
        {path.map((z) => (
          <button key={z.id} className={z.id === zoneId ? 'on' : ''} onClick={() => selectZone(cab.id, z.id)}>
            {zoneName(cab.root, z.id)}
          </button>
        ))}
      </nav>

      <ShelfCard cab={cab} zones={geo.zones} t={t} />

      {box && (
        <p className="muted small">
          Belméret: {Math.round(box.x1 - box.x0)} × {Math.round(box.y1 - box.y0)} mm, mélység {Math.round(box.depth)} mm
        </p>
      )}
      {openings.length > 0 && (
        <p className="muted small net-line">
          Nettó belmagasság{openings.length > 1 ? 'ok' : ''}: <b>{netText}</b>
        </p>
      )}

      <SectionTabs id="zone" preferKey={zone.id} prefer={zone.front.type !== 'none' || stack || inStack || innerHere ? SEC.front : leaf ? SEC.split : SEC.parts}>
      {leaf ? (
        <Section title={SEC.split} tab="Felosztás" icon={<Icon.splitV />} hint="részekre bontás, osztóelemmel vagy anélkül" roles={['divider', 'fixed-shelf', 'shelf', 'door', 'drawer-front']} zoneId={zone.id} summary="nincs felosztva">
          <div className="split-panel-toggle">
            <span className="field-label">A részek között</span>
            <Segmented<'none' | 'panel'>
              value={withPanel ? 'panel' : 'none'}
              onChange={(v) => setWithPanel(v === 'panel')}
              options={[
                { value: 'none', label: 'Nincs lap', title: 'Csak a frontok és a berendezés oszlik, a részek külön szerkeszthetők' },
                { value: 'panel', label: 'Válaszfal / fix polc', title: 'Bútorlap kerül a részek közé' },
              ]}
            />
          </div>
                      <div className="split-row">
            <Stepper value={count} min={2} max={10} onChange={setCount} />
            <button className="btn" onClick={() => split('v')} title={withPanel ? 'Függőleges válaszfalakkal' : 'Egymás mellé, lap nélkül'}>
              <Icon.splitV /> Egymás mellé
            </button>
            <button className="btn" onClick={() => split('h')} title={withPanel ? 'Vízszintes fix polcokkal' : 'Egymás fölé, lap nélkül'}>
              <Icon.splitH /> Egymás fölé
            </button>
          </div>
          {zoneShapeCount > 0 && (
            <p className="muted small">
              {zoneShapeCount} egyedi lapalak tartozik ehhez a zónához: felosztáskor az 1. részre kerülnek, hogy ne vesszenek el.
            </p>
          )}
        </Section>
      ) : (
        <Section
          title={SEC.parts}
          tab="Részek"
          icon={<Icon.split />}
          hint={`${stack ? 'fiókok felülről lefelé' : zone.split!.dir === 'v' ? 'balról jobbra' : 'felülről lefelé'}: méretek, törlés, egybevonás`}
          roles={['divider', 'fixed-shelf']}
          zoneId={zone.id}
          summary={`${zone.split!.children.length} ${stack ? 'fiók' : 'rész'}${zone.split!.divider === false ? ', lap nélkül' : ''}`}
          actions={
            <button className="link-btn" onClick={() => set(mergeZone, 'Felosztás megszüntetése')}>
              Felosztás megszüntetése
            </button>
          }
        >
          <div className="split-panel-toggle">
            <span className="field-label">A részek között</span>
            <Segmented<'none' | 'panel'>
              value={zone.split!.divider === false ? 'none' : 'panel'}
              onChange={(v) => set((z) => ({ ...z, split: { ...z.split!, divider: v === 'panel' } }), 'Osztóelem')}
              options={[
                { value: 'none', label: 'Nincs lap' },
                { value: 'panel', label: zone.split!.dir === 'v' ? 'Válaszfal' : 'Fix polc' },
              ]}
            />
          </div>
          <p className="muted small">
            Üres mező = automatikus méret (a maradék egyenlően oszlik). A nyilakkal a rész a szomszédjával helyet cserél.
          </p>
          <ShelfChips cab={cab} zones={geo.zones} t={t} zoneId={zoneId} />
          <div className="sizes">
            {visualOrder(zone.split!.children, !dirV).map(({ item: c, index: i, num }) => {
              const auto = box ? childSizes(zone, zone.split!.dir === 'v' ? box.x1 - box.x0 : box.y1 - box.y0, t)[i] : 0;
              return (
                <div key={c.id} className="part-row">
                  <input
                    type="checkbox"
                    className="merge-check"
                    checked={mergeIds.includes(c.id)}
                    disabled={!!c.split}
                    title={c.split ? 'Előbb bontsd fel ezt a részt' : 'Kijelölés egybevonáshoz'}
                    aria-label={c.split ? 'Előbb bontsd fel ezt a részt' : 'Kijelölés egybevonáshoz'}
                    onChange={() => toggleMerge(c.id)}
                  />
                  <button className="chip" onClick={() => selectZone(cab.id, c.id)} title="Rész kijelölése">
                    {num}.
                  </button>
                  <NumberField
                    value={zone.split!.sizes[i]}
                    allowEmpty
                    placeholder={`auto (${Math.round(auto)})`}
                    min={20}
                    onChange={(v) =>
                      set((z) => ({ ...z, split: { ...z.split!, sizes: z.split!.sizes.map((s, j) => (j === i ? v : s)) } }), 'Rész mérete')
                    }
                  />
                  <button
                    className="icon-btn move-btn"
                    title={dirV ? 'Mozgatás balra' : 'Mozgatás lefelé'}
                    aria-label={dirV ? 'Mozgatás balra' : 'Mozgatás lefelé'}
                    disabled={i === 0}
                    onClick={() => set((z) => moveZonePart(z, i, -1), 'Részek sorrendje')}
                  >
                    {dirV ? '←' : '↓'}
                  </button>
                  <button
                    className="icon-btn move-btn"
                    title={dirV ? 'Mozgatás jobbra' : 'Mozgatás felfelé'}
                    aria-label={dirV ? 'Mozgatás jobbra' : 'Mozgatás felfelé'}
                    disabled={i === zone.split!.children.length - 1}
                    onClick={() => set((z) => moveZonePart(z, i, 1), 'Részek sorrendje')}
                  >
                    {dirV ? '→' : '↑'}
                  </button>
                  <button
                    className="icon-btn"
                    title="Rész törlése"
                    disabled={zone.split!.children.length <= 2}
                    onClick={() => {
                      const child = zone.split!.children[i];
                      const ids = new Set(collectZoneIds(child));
                      const nextRoot = mapZone(cab.root, zoneId, (z) => ({
                        ...z,
                        split: {
                          ...z.split!,
                          children: z.split!.children.filter((_, j) => j !== i),
                          sizes: z.split!.sizes.filter((_, j) => j !== i),
                        },
                      }));
                      const shapesChanged = !!cab.shapes && Object.keys(cab.shapes).some((k) => ids.has(k.split(':')[0]));
                      const nextShapes = shapesChanged
                        ? Object.fromEntries(Object.entries(cab.shapes!).filter(([k]) => !ids.has(k.split(':')[0])))
                        : cab.shapes;
                      // A törölt rész azonosítóját kivesszük az egybevonás-kijelölésből is.
                      const ms = useStore.getState().mergeSelection;
                      if (ms?.zoneId === zoneId && ms.ids.some((id) => ids.has(id))) {
                        const nextIds = ms.ids.filter((id) => !ids.has(id));
                        useStore.getState().setMergeSelection(nextIds.length ? { zoneId, ids: nextIds } : null);
                      }
                      updateCab(cab.id, { root: nextRoot, ...(shapesChanged ? { shapes: nextShapes } : {}) }, 'Rész törlése');
                    }}
                  >
                    <Icon.x />
                  </button>
                </div>
              );
            })}
          </div>
          <button
            className="btn ghost"
            onClick={() =>
              set(
                (z) =>
                  isDrawerStack(z)
                    ? drawerStack(z, z.split!.children.length + 1)
                    : { ...z, split: { ...z.split!, children: [...z.split!.children, newZone()], sizes: [...z.split!.sizes, null] } },
                'Új rész',
              )
            }
          >
            <Icon.plus /> Új rész
          </button>
          <div className="merge-bar">
            <button
              className="btn ghost"
              disabled={!canMerge}
              title={canMerge ? 'A válaszfal eltűnik, a részek egy rekesz és egy ajtó alá kerülnek' : 'Jelölj ki legalább két szomszédos, tovább nem osztott részet'}
              onClick={() => {
                // Ha minden rész egybeolvad, a rekesz a zóna saját azonosítóját viszi tovább.
                const targetId = selIdx.length === kids.length ? zoneId : kids[selIdx[0]]?.id;
                const { shapes, moved } = targetId
                  ? transferShapesForMerge(cab.shapes, mergeIds, targetId)
                  : { shapes: cab.shapes ?? {}, moved: 0 };
                const root = mapZone(cab.root, zoneId, (z) => mergeZoneParts(z, mergeIds, t));
                updateCab(cab.id, { root, ...(moved ? { shapes } : {}) }, 'Részek egybevonása');
                setMergeSelection(null);
              }}
            >
              <Icon.merge /> Kijelöltek egybevonása
            </button>
            <span className="muted small">
              A fenti négyzetekkel jelölhető ki két szomszédos rész: egybevonva egy rekesz lesz belőlük, egyetlen ajtóval. A válaszfal eltűnik, a méretek összeadódnak.
            </span>
          </div>
          {mergePreview && (
            <div className="merge-preview">
              <b>
                {mergePreview.count} rész → 1 rekesz: {frontName(mergePreview.front)}, {mergePreview.shelves} polc
              </b>
              {mergePreview.collapsesAll && <span className="hint-tag">minden rész egybeolvad: a felosztás megszűnik</span>}
              {mergePreview.frontsDiffer && (
                <span className="warn-tag">a részek frontja eltér: az első nem üres front marad meg</span>
              )}
              {mergePreview.movedShapes > 0 && (
                <span className="muted small">{mergePreview.movedShapes} egyedi lapalak átkerül az első részre</span>
              )}
            </div>
          )}
        </Section>
      )}

      {leaf && zone.front.type !== 'drawers' && (
        <Section title={SEC.shelves} tab="Polcok" icon={<Icon.shelf />} hint="magasságok, nettó nyílások" roles={['shelf']} zoneId={zone.id} summary={zone.shelves ? `${zone.shelves} polc` : 'nincs polc'}>
          <div className="inline-field">
            <span>Polcok száma</span>
            <Stepper
              value={zone.shelves}
              max={12}
              onChange={(v) => set((z) => ({ ...z, shelves: v, shelfPositions: undefined }), 'Polcok száma')}
            />
          </div>
          {zone.shelves > 0 && box && (
            <>
              <ShelfChips cab={cab} zones={geo.zones} t={t} zoneId={zoneId} />
              <p className="muted small">A polcok alatti/feletti szabad magasság. Üres mező = automatikus (a maradék egyenlően oszlik).</p>
              <div className="opening-list">
                {visualOrder(openings, true).map(({ item: o, index: i, num }) => (
                  <div className="opening-row" key={i}>
                    <span className="opening-idx">{num}.</span>
                    <NumberField
                      allowEmpty
                      value={zone.shelfPositions?.[i] ?? null}
                      placeholder={`auto (${Math.round(o.y1 - o.y0)})`}
                      min={20}
                      onChange={(v) =>
                        set((z) => {
                          const arr = Array.from({ length: z.shelves + 1 }, (_, j) => z.shelfPositions?.[j] ?? null);
                          arr[i] = v;
                          return { ...z, shelfPositions: arr };
                        }, 'Polcmagasság')
                      }
                    />
                    <span className="opening-note">{i < openings.length - 1 ? 'polc alatt' : 'legfelül'}</span>
                  </div>
                ))}
              </div>
              <p className="muted small net-line">
                Nettó belmagasság: <b>{netText}</b>
              </p>
            </>
          )}
        </Section>
      )}

      <Section title={SEC.front} tab="Front" icon={<Icon.door />} hint="ajtó, fiók, belső fiók, tolóajtó" roles={['door', 'drawer-front']} zoneId={zone.id} summary={stack ? `${zone.split!.children.length} ${isInnerStack(zone) ? 'belső fiók' : 'fiók'}` : zone.front.inner ? 'Belső fiók' : (FRONT_OPTIONS.find((o) => o.value === zone.front.type)?.label ?? '')}>
        <FrontTiles
          value={stack ? (isInnerStack(zone) ? 'inner' : 'drawers') : zone.front.inner ? 'inner' : zone.front.type}
          onChange={(v) =>
            setFront((z) => {
              // Belső fiók: ajtós rekeszben az ajtó megmarad, alul belső fiókos rész lesz; máshol a rekesz belső fiókoszlop lesz.
              if (v === 'inner') {
                if (isCoveringFront(z.front) && z.front.type !== 'drawers') return withInnerMetalDefault(cab, hardware, setInnerDrawers(z, 2));
                const n = Math.max(1, isDrawerStack(z) ? z.split!.children.length : z.front.type === 'drawers' ? z.front.count : 2);
                return withInnerMetalDefault(cab, hardware, drawerStack(isDrawerStack(z) ? z : { ...z, split: undefined }, n, true));
              }
              // Fiókok: a rekesz egyből külön fiókokra oszlik (osztóelem nélkül), egyenként szerkeszthetők.
              if (v === 'drawers' && (!z.split || isDrawerStack(z))) return drawerStack(z, Math.max(1, z.front.count || (isDrawerStack(z) ? z.split!.children.length : 3)), false);
              const count = v === 'sliding' ? Math.min(4, Math.max(2, z.front.count || 2)) : z.front.count;
              if (isDrawerStack(z)) return { ...z, split: undefined, front: { type: v, count } };
              return { ...z, front: { type: v, count } };
            }, 'Front módosítása')
          }
        />
        {(zone.front.type === 'door-left' || zone.front.type === 'door-right' || zone.front.type === 'door-double' || zone.front.type === 'flap' || zone.front.type === 'sliding' || (cover && leaf && zone.front.type === 'none') || (zone.front.type === 'drawers' && !zone.front.inner && zone.front.count <= 1 && (leaf || isInnerHost(zone)))) && (
          <InnerDrawerCard cab={cab} zone={zone} />
        )}
        {((leaf && zone.front.type === 'drawers' && !zone.front.inner && zone.front.count > 1) || (stack && !isInnerStack(zone))) && <DrawerGroupInnerCard cab={cab} zone={zone} />}
        {innerHere && (
          <InnerInfoCard
            cab={cab}
            zone={stack ? zone : zone}
            onHandle={(v) =>
              set((z) =>
                z.split
                  ? { ...z, split: { ...z.split, children: z.split.children.map((c) => ({ ...c, front: { ...c.front, innerHandle: v || undefined } })) } }
                  : { ...z, front: { ...z.front, innerHandle: v || undefined } },
                'Belső fiók fogantyúja',
              )
            }
          />
        )}
        {stack && (
          <div className="drawer-stack-note">
            <div className="inline-field">
              <span>Fiókok száma</span>
              <Stepper value={zone.split!.children.length} min={1} max={8} onChange={(v) => set((z) => drawerStack(z, v), 'Fiókok száma')} />
            </div>
            <p className="muted small">Minden fiók külön rész: kattints rá a fában vagy a 3D nézetben, és egyenként állíthatod a magasságát, vasalatát, fogantyúját.</p>
            <div className="chips-row">
              {visualOrder(zone.split!.children, true).map(({ item: c, num }) => (
                <button key={c.id} className="chip" onClick={() => selectZone(cab.id, c.id)}>
                  {num}. fiók
                </button>
              ))}
            </div>
          </div>
        )}
        {inStack && (
          <p className="muted small">
            Ez egy fiók a fiókoszlopban.{' '}
            <button className="link-btn" onClick={() => selectZone(cab.id, parent!.id)}>
              Fiókoszlop (darabszám, magasságok)
            </button>
          </p>
        )}
        {zone.front.type.startsWith('door') && (
          <p className="muted small">
            Pántok száma és típusa:{' '}
            <button className="link-btn" onClick={() => useStore.getState().focusSection(SEC.zoneHardware)}>
              {SEC.zoneHardware}
            </button>
          </p>
        )}
        {zone.front.type === 'sliding' && (
          <div className="inline-field">
            <span>Szárnyak száma</span>
            <Stepper value={zone.front.count} min={2} max={4} onChange={(v) => set((z) => ({ ...z, front: { ...z.front, count: v } }), 'Front módosítása')} />
          </div>
        )}
        {zone.front.type === 'drawers' && !inStack && (
          <>
            <div className="inline-field">
              <span>Fiókok száma</span>
              <Stepper
                value={zone.front.count}
                min={1}
                max={8}
                onChange={(v) => setFront((z) => (z.split ? { ...z, front: { ...z.front, count: v, sizes: undefined } } : drawerStack(z, v)))}
              />
            </div>
            {zone.front.count > 1 && !zone.split && (
              <button className="btn ghost" onClick={() => setFront((z) => drawerStack(z, z.front.count), 'Fiókok szétbontása')}>
                Szétbontás külön szerkeszthető fiókokra
              </button>
            )}
            {box && (
              <div className="opening-list">
                {visualOrder(zoneFrontHeights(box, zone, cab.construction), true).map(({ item: h, index: i, num }) => (
                  <div className="opening-row" key={i}>
                    <span className="opening-idx">{num}.</span>
                    <NumberField
                      allowEmpty
                      value={zone.front.sizes?.[i] ?? null}
                      placeholder={`auto (${Math.round(h)})`}
                      min={40}
                      onChange={(v) =>
                        set((z) => {
                          const n = Math.max(1, z.front.count || 1);
                          const arr = Array.from({ length: n }, (_, j) => z.front.sizes?.[j] ?? null);
                          arr[i] = v;
                          return { ...z, front: { ...z.front, sizes: arr } };
                        }, 'Fiókelő mérete')
                      }
                    />
                    <span className="opening-note">fiókelő</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {cover && (
          <div className="front-cover-note">
            <b>Közös front takarja:</b> ezt a részt a(z) „{zoneName(cab.root, cover.id)}” {COVER_NAME[cover.front.type] ?? 'frontja'} fedi.
            <span> Ha itt saját frontot választasz, a közös front megszűnik.</span>
            <button className="link-btn" onClick={() => selectZone(cab.id, cover.id)}>Közös front szerkesztése</button>
          </div>
        )}
        {!leaf && !stack && zone.front.type !== 'none' && (
          <p className="muted small">Ez a front a zóna összes részét egyben takarja (felosztáskor nem feleződik meg). Ha valamelyik részre saját ajtót vagy fiókot állítasz, ez a közös front megszűnik.</p>
        )}
        {childFronts && zone.front.type === 'none' && (
          <p className="muted small">A részeknek saját frontjuk van. Ha itt közös frontot választasz, azok megszűnnek.</p>
        )}
      </Section>

      <ZoneHardware key={zone.id} title={SEC.zoneHardware} tab="Vasalat" icon={<Icon.hinge />} cab={cab} zone={zone} hingeBlock={
(zone.front.type === 'door-left' || zone.front.type === 'door-right' || zone.front.type === 'door-double') &&
          (() => {
            const doors = geo.panels.filter((p) => p.role === 'door' && p.zoneId === zone.id && (p.hinge === 'left' || p.hinge === 'right'));
            if (!doors.length) return null;
            const rec = doors.map((d) => recommendedHinges(d.size[1], d.size[0], d.thickness)).reduce((a, b) => (b.n > a.n ? b : a));
            const manual = !!zone.front.hinges;
            const setHinges = (n?: number) => set((z) => ({ ...z, front: { ...z.front, hinges: n } }), 'Pántok száma');
            return (
              <div className="hinge-count">
                <span className="field-label">Pántok ajtónként</span>
                <Segmented<'auto' | 'manual'>
                  value={manual ? 'manual' : 'auto'}
                  onChange={(v) => setHinges(v === 'auto' ? undefined : rec.n)}
                  options={[
                    { value: 'auto', label: `Automatikus: ${rec.n} db` },
                    { value: 'manual', label: 'Kézzel' },
                  ]}
                />
                {manual && (
                  <div className="inline-field">
                    <span>Pántok száma</span>
                    <Stepper value={zone.front.hinges!} min={2} max={8} onChange={(v) => setHinges(v)} />
                  </div>
                )}
                <p className="muted small">
                  Blum ajánlás: {rec.n} pánt ({Math.round(doors[0].size[1])} mm magas, kb. {rec.kg.toLocaleString('hu-HU')} kg-os ajtó, a {rec.by} a döntő).
                  {manual && zone.front.hinges! < rec.n && <span className="warn-tag"> kevesebb az ajánlottnál</span>}
                </p>
              </div>
            );
          })()
} />
      </SectionTabs>
    </>
  );
}

type ChoiceKey = keyof Omit<HardwareChoice, 'extras'>;

/** A szekrény szintjén megjelenő vasalatok: a benne lévő elemekéi + összekötő, és láb, ha van. */
function cabinetHardwareKeys(cab: Cabinet): ChoiceKey[] {
  const keys: ChoiceKey[] = [...zoneHardwareKeys(cab.root), 'connector'];
  if (cab.construction.plinthType === 'legs' || cab.construction.plinthType === 'separate') keys.push('leg');
  return keys;
}

/** Mely vasalatok kellenek a zóna (és részei) elemeihez. */
function zoneHardwareKeys(zone: Zone): ChoiceKey[] {
  const keys = new Set<ChoiceKey>();
  const walk = (z: Zone) => {
    const t = z.front.type;
    if (t.startsWith('door') || t === 'flap') keys.add('hinge').add('handle').add('motion');
    if (t.startsWith('door')) keys.add('pocket');
    if (t === 'flap') keys.add('lift');
    if (t === 'drawers') keys.add('slide').add('insert').add('handle').add('motion');
    if (t === 'sliding') keys.add('handle');
    if (z.shelves > 0 && t !== 'drawers') keys.add('shelfSupport');
    z.split?.children.forEach(walk);
  };
  walk(zone);
  const order: ChoiceKey[] = ['hinge', 'lift', 'pocket', 'slide', 'insert', 'motion', 'handle', 'shelfSupport'];
  return order.filter((k) => keys.has(k));
}

/**
 * Szekrény szerkesztőben: a kijelölt zóna elemeihez tartozó vasalatok. A kapcsolóval választható,
 * hogy a módosítás az egész szekrényre vagy csak erre a rekeszre (és részeire) vonatkozzon.
 */
function ZoneHardware({ cab, zone, hingeBlock }: { cab: Cabinet; zone: Zone; hingeBlock?: ReactNode; title?: string; tab?: string; icon?: ReactNode }) {
  const setLibraryOpen = useStore((s) => s.setLibraryOpen);
  const keys = zoneHardwareKeys(zone);
  const own = Object.keys(zone.hardware ?? {}).length > 0;
  const [scope, setScope] = useState<'cabinet' | 'zone'>(own ? 'zone' : 'cabinet');
  return (
    <Section
      title={SEC.zoneHardware}
      icon={<Icon.hinge />}
      hint="pántok száma, eltérő vasalat ennél a rekesznél"
      roles={['door', 'drawer-front', 'drawer-side']}
      zoneId={zone.id}
      actions={
        <button className="link-btn" onClick={() => setLibraryOpen(true)}>
          Könyvtár
        </button>
      }
    >
      {hingeBlock}
      {keys.length ? (
        <>
          <div className="scope-toggle" role="radiogroup" aria-label="Hol érvényes a választás">
            <button className={scope === 'cabinet' ? 'on' : ''} onClick={() => setScope('cabinet')} title="A választás a szekrény minden rekeszére érvényes (ahol nincs egyedi beállítás).">
              <ScopeIco zone={false} /> Egész szekrény
            </button>
            <button className={scope === 'zone' ? 'on' : ''} onClick={() => setScope('zone')} title="A választás csak erre a rekeszre és a részeire érvényes.">
              <ScopeIco zone /> Csak ez a rekesz
            </button>
          </div>
          <HardwarePicker cab={cab} keys={keys} extras={false} zone={zone} scope={scope} />
          <p className="muted small">
            {scope === 'zone'
              ? 'A narancs jelölésű vasalat csak ennél a rekesznél tér el. A ↺ gombbal visszaállítható a szekrény választására.'
              : 'A választás a szekrény minden rekeszére érvényes, kivéve ahol egyedi (narancs) beállítás van. Egyedi tételek a Szekrény fülön.'}
          </p>
        </>
      ) : (
        <p className="muted small">Ebben a zónában nincs ajtó, fiók vagy állítható polc. Az összes vasalat a Szekrény fülön állítható.</p>
      )}
    </Section>
  );
}

/** Kis ábra a hatókör-kapcsolóhoz: a szekrény összes rekesze vagy csak az egyik kiemelve. */
function ScopeIco({ zone }: { zone: boolean }) {
  return (
    <svg width="22" height="18" viewBox="0 0 22 18" aria-hidden>
      <rect x="1" y="1" width="20" height="16" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <line x1="11" y1="1" x2="11" y2="17" stroke="currentColor" strokeWidth="1.1" />
      <line x1="11" y1="9" x2="21" y2="9" stroke="currentColor" strokeWidth="1.1" />
      {zone ? <rect x="12" y="10" width="8" height="6" fill="#c2410c" /> : <rect x="2" y="2" width="18" height="14" fill="#c2410c" opacity="0.35" />}
    </svg>
  );
}

/**
 * Vasalatválasztó gyorskeresővel. A pánthoz tartozó szerelőtalpat és a bukóajtó AVENTOS
 * készletét kiírja, ahogy a vasalatlista számolja.
 */
function HardwarePicker({ cab, keys, extras = true, zone, scope = 'cabinet' }: { cab: Cabinet; keys?: ChoiceKey[]; extras?: boolean; zone?: Zone; scope?: 'cabinet' | 'zone' }) {
  const hardware = useStore((s) => s.hardware);
  const materials = useStore((s) => s.materials);
  const update = useStore((s) => s.updateCabinet);
  const updateZone = useStore((s) => s.updateZone);
  const hw = cab.hardware;
  // Rekesznél a ténylegesen érvényes választás (a szekrényé, a felmenő és a saját felülírásokkal).
  const eff = zone ? effectiveChoice(cab, zone.id) : hw;
  const over = zone ? overriddenKeys(cab, zone.id) : new Set<ChoiceKey>();
  const ownKeys = new Set(Object.keys(zone?.hardware ?? {}) as ChoiceKey[]);
  const setHw = (patch: Partial<Cabinet['hardware']>) => update(cab.id, { hardware: { ...hw, ...patch } });
  const setChoice = (key: ChoiceKey, v: string | null) => {
    if (zone && scope === 'zone') updateZone(cab.id, zone.id, (z) => ({ ...z, hardware: { ...z.hardware, [key]: v } }), 'Rekesz vasalata');
    else setHw({ [key]: v } as Partial<Cabinet['hardware']>);
  };
  const resetChoice = (key: ChoiceKey) =>
    zone &&
    updateZone(
      cab.id,
      zone.id,
      (z) => {
        const rest = { ...z.hardware };
        delete rest[key];
        return { ...z, hardware: Object.keys(rest).length ? rest : undefined };
      },
      'Rekesz vasalata a szekrényé',
    );
  const catLabel = new Map(HARDWARE_CATEGORIES.map((c) => [c.value, c.label]));
  const hint = (h: (typeof hardware)[number], withCat = false) =>
    [withCat ? catLabel.get(h.category) : null, h.manufacturer, h.code].filter(Boolean).join(' · ') || undefined;
  const live = hardware.filter((h) => !h.orphan || Object.values(hw).includes(h.id));
  const extrasOptions = live.map((h) => ({ value: h.id, label: h.name, hint: hint(h, true) }));
  const cats = HARDWARE_CATEGORIES.filter((c) => c.choiceKey && (!keys || keys.includes(c.choiceKey)));
  if (keys) cats.sort((a, b) => keys.indexOf(a.choiceKey!) - keys.indexOf(b.choiceKey!));

  const [browse, setBrowse] = useState<{ key: ChoiceKey; label: string; none: string; items: Hardware[]; value: string | null } | null>(null);
  const [listOpen, setListOpen] = useState<Set<ChoiceKey>>(new Set());
  const hingeHw = eff.hinge ? hardware.find((h) => h.id === eff.hinge) : undefined;
  const plate = hingeHw?.plate ? hardware.find((h) => h.id === hingeHw.plate) : undefined;
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  // Van-e a bútoron olyan alkatrész, amelyre az adott választás ténylegesen érvényes (különben a
  // színválasztó csak zavarna, pl. felnyíló színe bukóajtó nélkül).
  // A fiókok helyén beférő legkisebb hossz (a választott fiókrendszerű fiókoknál; rekesz-hatókörben csak a rekeszé).
  const nlAvail = (id: string | null | undefined): number | null => {
    const ids = zone && scope === 'zone' ? new Set(collectZoneIds(zone)) : null;
    const av = geo.drawers.filter((d) => d.slideId === id && d.avail != null && (!ids || ids.has(d.zoneId))).map((d) => d.avail!);
    return av.length ? Math.min(...av) : null;
  };
  const usedFor = (key: ChoiceKey, id: string | null | undefined) =>
    !!id &&
    geo.panels.some((p) => {
      if (effectiveChoice(cab, p.zoneId)[key] !== id) return false;
      if (key === 'slide') return p.role === 'drawer-front';
      if (key === 'hinge') return p.role === 'door' && (p.hinge === 'left' || p.hinge === 'right' || p.hinge === 'top');
      if (key === 'lift') return p.role === 'door' && p.hinge === 'top';
      if (key === 'motion') return p.role === 'door' || p.role === 'drawer-front';
      return true;
    });
  // Szekrény szintjén: hány rekesz választ ettől eltérőt (pl. minden fióksor saját fiókrendszerrel).
  const zoneOwn = (key: ChoiceKey): string[] => {
    if (zone) return [];
    const out: string[] = [];
    const walk = (z: Zone) => {
      if (z.hardware && z.hardware[key] !== undefined && z.hardware[key] !== hw[key]) out.push(hardware.find((h) => h.id === z.hardware![key])?.name.replace(/^Blum /, '') ?? 'nincs');
      z.split?.children.forEach(walk);
    };
    walk(cab.root);
    return out;
  };

  return (
    <>
      {browse && (
        <HardwareBrowser
          title={browse.label}
          items={browse.items}
          value={browse.value}
          noneLabel={browse.none}
          onPick={(id) => setChoice(browse.key, id)}
          onClose={() => setBrowse(null)}
        />
      )}
      {!zone && <TierQuick cab={cab} />}
      {/* Egy kapcsoló az összes listás választóhoz (korábban minden kártya alatt külön link volt). */}
      <button className="link-btn hw-list-toggle" onClick={() => setListOpen(listOpen.size ? new Set() : new Set(cats.map((c) => c.choiceKey!)))}>
        {listOpen.size ? 'Listás választók elrejtése' : 'Gyors keresés listában (cikkszám, név)'}
      </button>
      <div className="hw-grid">
        {cats.map((c) => {
          const key = c.choiceKey!;
          const none =
            c.value === 'motion' ? 'Nincs (fogantyús)' : c.value === 'lift' ? 'Nincs (egyszerű pántos bukóajtó)' : c.value === 'pocket' ? 'Nincs (sima nyíló ajtó)' : c.value === 'insert' ? 'Nincs (üres fiók)' : 'Nincs';
          // Fiókbetétből csak a választott fiókrendszerhez illők (a már kiválasztott mindig marad).
          const fam = hardware.find((x) => x.id === eff.slide)?.drawer?.system;
          const fitsHere = (h: Hardware) => key !== 'insert' || !fam || !h.insert || h.insert.fits.includes(fam) || h.id === eff[key];
          const opts = [{ value: '', label: none }, ...live.filter((h) => h.category === c.value && fitsHere(h)).map((h) => ({ value: h.id, label: h.name, hint: hint(h) }))];
          // Szekrény-hatókörben egy felülírt kulcs választója a szekrény értékét mutatja és állítja.
          const shown = zone && scope === 'cabinet' ? hw[key] : eff[key];
          const shownChoice = zone && scope === 'cabinet' ? hw : eff;
          const sel = hardware.find((h) => h.id === shown);
          const own = zoneOwn(key);
          const rich = !!sel && (!!sel.drawer || !!sel.lift || !!sel.motion || !!sel.insert || !!sel.pocket || (sel.category === 'hinge' && sel.manufacturer === 'Blum'));
          const isOver = over.has(key);
          return (
            <div key={c.value} className={`hw-row ${rich ? 'rich' : ''} ${isOver ? 'zone-own' : ''}`}>
              {zone && isOver && (
                <div className="zone-own-tag">
                  {ownKeys.has(key) ? 'Csak ennél a rekesznél' : 'A szülő rekesztől'}
                  {ownKeys.has(key) && (
                    <button className="link-btn" title="Vissza a szekrény választására" onClick={() => resetChoice(key)}>
                      ↺ szekrényé
                    </button>
                  )}
                  {scope === 'cabinet' && <span className="muted"> · itt: {hardware.find((h) => h.id === eff[key])?.name ?? 'nincs'}</span>}
                </div>
              )}
              <HwChoiceCard label={c.label} h={sel} noneLabel={none} onClear={() => setChoice(key, null)} onOpen={() => setBrowse({ key, label: c.label, none, items: live.filter((h) => h.category === c.value && fitsHere(h)), value: shown ?? null })} />
              {listOpen.has(key) && <SearchSelect value={shown ?? ''} options={opts} onChange={(v) => setChoice(key, v || null)} />}
              {own.length > 0 && (
                <p className="hw-note zone-diff">
                  {own.length} rekesz saját választással: {[...new Set(own)].join(', ')}. Ezeket a rekesz kijelölésével lehet módosítani.
                </p>
              )}
              {(key === 'slide' || key === 'hinge' || key === 'lift' || key === 'motion') && sel && usedFor(key, shown) && (
                <HwColorChips h={sel} cat={key} choice={shownChoice} onPick={(code) => setChoice(COLOR_KEY[key], code)} />
              )}
              {key === 'slide' && sel && usedFor(key, shown) && <GalleryChips h={sel} choice={shownChoice} onPick={(id) => setChoice('gallery', id)} />}
              {key === 'slide' && sel && usedFor(key, shown) && <RaiseChips h={sel} onPick={(id) => setChoice('slide', id)} />}
              {key === 'slide' && sel?.drawer?.lengths.length && usedFor(key, shown) ? <NlChips h={sel} choice={shownChoice} avail={nlAvail(shown)} onPick={(v) => setChoice('slideNl', v)} /> : null}
              {key === 'handle' && shown && <HandlePlaceBlock cab={cab} zone={scope === 'zone' ? zone : undefined} handleId={shown} />}
              {key === 'hinge' && sel && usedFor(key, shown) && <HingePathPreview h={sel} />}
              {key === 'hinge' && plate && <p className="hw-note">Szerelőtalp: pántonként 1 db {plate.name.replace(/^Blum /, '')} – a vasalatlista automatikusan számolja.</p>}
              {rich && <HardwareInfo h={sel!} cab={cab} geo={geo} onPick={(id) => setChoice(key, id)} />}
            </div>
          );
        })}
      </div>
      {extras && hw.extras.length > 0 && (
        <div className="extras">
          <span className="field-label">Egyedi tételek</span>
          {hw.extras.map((e) => (
            <div key={e.id} className="extra-row">
              <SearchSelect value={e.hardwareId} options={extrasOptions} onChange={(v) => setHw({ extras: hw.extras.map((x) => (x.id === e.id ? { ...x, hardwareId: v } : x)) })} />
              <Stepper value={e.qty} min={1} max={999} onChange={(v) => setHw({ extras: hw.extras.map((x) => (x.id === e.id ? { ...x, qty: v } : x)) })} />
              <button className="icon-btn" title="Törlés" onClick={() => setHw({ extras: hw.extras.filter((x) => x.id !== e.id) })}>
                <Icon.x />
              </button>
            </div>
          ))}
        </div>
      )}
      {extras && hardware.length > 0 && (
        <button className="btn ghost" onClick={() => setHw({ extras: [...hw.extras, { id: uid('x'), hardwareId: hardware[0].id, qty: 1 }] })}>
          <Icon.plus /> Egyedi tétel
        </button>
      )}
    </>
  );
}

/** Semmi sincs kijelölve: a projekt és a helyiség adatai. */
function ProjectInspector() {
  const project = useStore((s) => s.project);
  const rename = useStore((s) => s.renameProject);
  const r = project.room;
  const enterRoom = useStore((s) => s.enterRoom);
  const materials = useStore((s) => s.materials);
  const selectCabinet = useStore((s) => s.selectCabinet);
  // Projekt-szintű ellenőrzés: minden korpusz figyelmeztetése egy helyen, ugrással.
  const issues = useMemo(
    () => project.cabinets.flatMap((c) => buildCabinet(c, materials).warnings.map((w) => ({ id: c.id, w }))),
    [project.cabinets, materials],
  );
  return (
    <>
      <SectionTabs id="project">
      <Section title="Projekt" icon={<Icon.folder />}>
        <TextField label="Név" value={project.name} onChange={rename} />
        {project.customer && <p className="muted small">Ügyfél: {project.customer.name}</p>}
      </Section>
      <Section title="Helyiség" icon={<Icon.room />} hint="falak, ablakok, ajtók">
        <button className="room-card" onClick={() => enterRoom()}>
          <RoomThumb room={r} />
          <span>
            <b>Helyiség szerkesztése</b>
            <small>
              {(r.walls ?? []).length} fal · {r.width}×{r.depth} mm · {r.height} mm belmagasság
            </small>
            <small>Falak rajzolása, ferde sarkok, ablak, ajtó, boltív, felső elem</small>
          </span>
        </button>
        <p className="muted small">A fal- és padlószín, a falak és nyílások a Helyiség szerkesztőben állíthatók; a falak elrejtése a nézetsávon.</p>
      </Section>
      <Section
        title="Ellenőrzés"
        icon={<Icon.ruler />}
        hint={issues.length ? `${issues.length} figyelmeztetés` : 'minden rendben'}
      >
        {issues.length === 0 ? (
          <p className="muted small">Nincs figyelmeztetés: minden korpusz és zóna mérete rendben van.</p>
        ) : (
          <ul className="warn-list">
            {issues.map((it, i) => (
              <li key={i}>
                <button className="link-btn" onClick={() => selectCabinet(it.id)} title="Ugrás a korpuszhoz">
                  {it.w}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Szekrények" icon={<Icon.cabinet />} hint="a terv korpuszai">
        <p className="muted small">
          {project.cabinets.length} szekrény. Újat az eszközszalag „+ Új” gombjával adhatsz hozzá; egy szekrényre kattintva a
          beállításai itt jelennek meg, dupla kattintással a szekrény szerkesztő nyílik.
        </p>
      </Section>
      </SectionTabs>
    </>
  );
}

/** Kis alaprajz a helyiség kártyájához. */
function RoomThumb({ room }: { room: Room }) {
  const walls = room.walls ?? [];
  const xs = walls.flatMap((w) => [w.x1, w.x2]);
  const zs = walls.flatMap((w) => [w.z1, w.z2]);
  const x0 = Math.min(0, ...xs);
  const z0 = Math.min(0, ...zs);
  const W = Math.max(500, ...xs) - x0;
  const D = Math.max(500, ...zs) - z0;
  const pad = Math.max(W, D) * 0.08;
  return (
    <svg viewBox={`${x0 - pad} ${z0 - pad} ${W + pad * 2} ${D + pad * 2}`} className="room-thumb">
      {walls.map((w) => (
        <line key={w.id} x1={w.x1} y1={w.z1} x2={w.x2} y2={w.z2} stroke="#4a443d" strokeWidth={Math.max(W, D) * 0.035} strokeLinecap="square" />
      ))}
      {walls.flatMap((w) =>
        w.openings
          .filter((o) => o.type !== 'header')
          .map((o) => {
            const L = Math.hypot(w.x2 - w.x1, w.z2 - w.z1) || 1;
            const dx = (w.x2 - w.x1) / L;
            const dz = (w.z2 - w.z1) / L;
            return (
              <line
                key={o.id}
                x1={w.x1 + dx * o.offset}
                y1={w.z1 + dz * o.offset}
                x2={w.x1 + dx * (o.offset + o.width)}
                y2={w.z1 + dz * (o.offset + o.width)}
                stroke={o.type === 'window' ? '#7fb2cc' : '#f4f3f0'}
                strokeWidth={Math.max(W, D) * 0.04}
              />
            );
          }),
      )}
    </svg>
  );
}

/** A kiválasztott katalógusos vasalat rajza, fő adatai és az élő számítás (NL, felnyíló-változat). */
/** A fiók teljes magassága (káva, hátfal vagy magasító közül a legmagasabb). */
function boxHeight(d: NonNullable<Hardware['drawer']>): number {
  return Math.round(Math.max(d.gallery?.height ?? 0, d.sideHeight ?? 0, d.backHeight ?? 0));
}

/**
 * Fiókmagasság-választó: ugyanannak a családnak a magasságai (N, M, K, C, D, korlátos, magasító
 * elemes) kis oldalnézeti ábrával; zöld, ami a legalacsonyabb fiókelő mögé befér. Kattintásra csere.
 */
function HeightPicker({ h, hardware, fronts, onPick }: { h: Hardware; hardware: Hardware[]; fronts: { size: number[] }[]; onPick?: (id: string) => void }) {
  const fam = h.drawer?.system;
  if (!fam) return null;
  const free = h.name.includes(' free ');
  const sibs = hardware
    .filter((x) => x.drawer?.kind === 'box' && x.drawer.system === fam && !x.orphan && (fam !== 'legrabox' || x.name.includes(' free ') === free || !!x.drawer.gallery))
    .sort((a, b) => boxHeight(a.drawer!) - boxHeight(b.drawer!));
  if (sibs.length < 2) return null;
  const fh = fronts.length ? Math.min(...fronts.map((f) => f.size[1])) : Infinity;
  // A fiókdoboz a fiókelő mögött: alul ~20 mm, felül ~10 mm hely kell.
  const fits = (x: Hardware) => boxHeight(x.drawer!) + 30 <= fh;
  const max = Math.max(...sibs.map((x) => boxHeight(x.drawer!)));
  return (
    <div className="height-picker">
      <span className="field-label">Fiókmagasság{Number.isFinite(fh) ? ` · fiókelő ${Math.round(fh)} mm` : ''}</span>
      <div className="hp-row">
        {sibs.map((x) => {
          const d = x.drawer!;
          const bh = boxHeight(d);
          const sh = d.sideHeight ?? bh;
          const on = x.id === h.id;
          const ok = fits(x);
          const H = 46;
          const k = H / max;
          return (
            <button key={x.id} className={`hp ${on ? 'on' : ''} ${ok ? 'ok' : 'no'}`} title={`${x.name}${ok ? '' : ' – nem fér a fiókelő mögé'}`} onClick={() => onPick?.(x.id)}>
              <svg width="34" height={H + 4} viewBox={`0 0 34 ${H + 4}`} aria-hidden>
                <rect x="3" y={H + 2 - sh * k} width="28" height={sh * k} rx="2" fill="#c9ccd0" stroke="#4a443c" />
                {d.gallery?.kind === 'panel' && <rect x="5" y={H + 2 - bh * k} width="24" height={(bh - sh) * k} fill="#cfe3e8" stroke="#7aa" />}
                {d.gallery?.kind === 'rail' &&
                  Array.from({ length: d.gallery.rails ?? 1 }, (_, i) => {
                    const n = d.gallery!.rails ?? 1;
                    const y = H + 2 - (n === 1 ? bh : sh + ((bh - sh) * (i + 1)) / n) * k;
                    return <line key={i} x1="3" x2="31" y1={y + 2} y2={y + 2} stroke="#4a443c" strokeWidth="2.5" strokeLinecap="round" />;
                  })}
              </svg>
              <b>{heightCode(x) ?? '?'}</b>
              <small>{bh} mm</small>
              {/* Azonos magasságú változatok megkülönböztetése (pl. LEGRABOX C: üveg / magas káva / korlát). */}
              <small className="hp-kind">{d.gallery?.kind === 'panel' ? 'magasító' : d.gallery?.kind === 'rail' ? ((d.gallery.rails ?? 1) > 1 ? '2 korlát' : 'korlát') : (d.sideHeight ?? 0) > 150 ? 'magas káva' : 'káva'}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HardwareInfo({ h, cab, geo, onPick }: { h: Hardware; cab: Cabinet; geo: ReturnType<typeof buildCabinet>; onPick?: (id: string) => void }) {
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  let live: React.ReactNode = null;
  if (h.drawer) {
    // Csak azok a fiókok, amelyekben ez a rendszer érvényes (rekeszenként eltérhet).
    const ds = geo.drawers.filter((d) => (d.slideId ?? cab.hardware.slide) === h.id);
    const sys = h.drawer;
    if (!ds.length) live = <span className="muted small">Nincs fiók ebben a szekrényben (rekesz → Front: Fiókok).</span>;
    else {
      const byNl = new Map<number, number>();
      ds.forEach((d) => byNl.set(d.nl, (byNl.get(d.nl) ?? 0) + 1));
      const zoneIds = new Set(ds.map((d) => d.zoneId));
      const lw = geo.panels.find((p) => p.role === 'drawer-bottom' && zoneIds.has(p.zoneId ?? ''));
      live = (
        <span className="small">
          {[...byNl].map(([nl, n]) => (
            <span key={nl} className="spec-chip strong">
              {n} × NL {nl} · {sys.lengths.find((l) => l.nl === nl)?.code}
            </span>
          ))}
          {sys.kind === 'box' && lw && (
            <span className="muted">
              {' '}
              · fenéklap {Math.round(lw.size[0])} × {Math.round(lw.size[2] ?? 0)} mm
            </span>
          )}
          {sys.kind === 'box' && (sys.backFixing || sys.frontFixing) && (
            <span className="muted">
              {' '}
              · fiókonként {[sys.backFixing && `hátfalrögzítő ${sys.backFixing}`, sys.frontFixing && `előlaprögzítő ${sys.frontFixing}`].filter(Boolean).join(', ')} (párban, a listában számolva)
            </span>
          )}
          {sys.kind === 'box' && <HeightPicker h={h} hardware={hardware} fronts={geo.panels.filter((p) => p.role === 'drawer-front' && zoneIds.has(p.zoneId ?? ''))} onPick={onPick} />}
        </span>
      );
    }
  } else if (h.lift) {
    const checks = liftChecks(cab, materials, hardware, geo);
    live = checks.length ? (
      <div className="gauges">
        {checks.map((c, i) => (
          <LiftGauge key={i} spec={h.lift!} check={c} />
        ))}
      </div>
    ) : (
      <span className="muted small">Nincs bukóajtó ebben a szekrényben (rekesz → Front: Bukóajtó).</span>
    );
  } else if (h.category === 'hinge') {
    const o = hingeInfo(h).overlay;
    const fm = cab.construction.frontMount;
    if (o === 'inset' && fm !== 'inset') live = <span className="warn-tag">közézáródó pánt, de a front ráütődő</span>;
    else if ((o === 'full' || o === 'half') && fm === 'inset') live = <span className="warn-tag">ráütődő pánt, de a front közézáródó</span>;
  } else if (h.insert) {
    // A fiókok belső osztója élőben: elemek cikkszámmal, a fiók belső szélessége és NL szerint.
    const bottoms = geo.panels.filter((p) => p.role === 'drawer-bottom' && effectiveChoice(cab, p.zoneId).insert === h.id);
    const b = bottoms[0];
    if (!b) live = <span className="muted small">Válassz fiókos rekeszt, és ott állítsd be a betétet (rekesz → Front: Fiókok).</span>;
    else {
      const sys = hardware.find((x) => x.id === effectiveChoice(cab, b.zoneId).slide)?.drawer;
      const lw = b.size[0] + (sys?.widthDeduct ?? 42);
      const nl = b.size[2] + (sys?.lengthDeduct ?? 10);
      const lay = insertLayout(h, lw, cab.width, nl);
      const fits = !sys?.system || h.insert.fits.includes(sys.system);
      live = (
        <span className="small">
          {lay.parts.map((pt) => (
            <span key={pt.code} className="spec-chip strong">
              {pt.qty} × {pt.name} · {pt.code}
            </span>
          ))}
          <span className="muted"> · fiókonként, {bottoms.length} fiók</span>
          {lay.warning && <span className="warn-tag">{lay.warning}</span>}
          {!fits && <span className="warn-tag">ez a betét {h.insert.fits.map((f) => f.toUpperCase()).join(' / ')} fiókhoz való</span>}
        </span>
      );
    }
  } else if (h.pocket) {
    const doors = geo.panels.filter((p) => p.role === 'door' && p.hinge !== 'slide' && p.hinge !== 'top' && effectiveChoice(cab, p.zoneId).pocket === h.id);
    const k = h.pocket;
    live = doors.length ? (
      <span className="small">
        {doors.map((d) => {
          const w = Math.round(d.size[0]);
          const hh = Math.round(d.size[1]);
          const ok = w >= k.frontWidthMin && w <= k.frontWidthMax && hh >= k.frontHeightMin && hh <= k.frontHeightMax;
          return (
            <span key={d.id} className={ok ? 'spec-chip strong' : 'warn-tag'}>
              {d.name}: {w} × {hh} mm {ok ? '✓' : `(megengedett ${k.frontWidthMin}–${k.frontWidthMax} × ${k.frontHeightMin}–${k.frontHeightMax})`}
            </span>
          );
        })}
      </span>
    ) : (
      <span className="muted small">Nincs nyíló ajtó ebben a rekeszben.</span>
    );
  } else if (h.motion?.handleless) {
    live = <span className="muted small">A nyitástámogatásos frontokra nem kerül fogantyú.</span>;
  }
  return (
    <div className="hw-info">
      <HardwareIcon h={h} size={52} />
      <div className="hw-info-body">
        <div className="spec-chips">
          {specChips(h).map((c) => (
            <span key={c} className="spec-chip">
              {c}
            </span>
          ))}
        </div>
        {live}
      </div>
    </div>
  );
}

/** Csukott szakasz fejléce: melyik korpuszlapok vannak benne. */
function interiorSummary(cab: Cabinet): string {
  let leaves = 0;
  let fronts = 0;
  const walk = (z: Zone) => {
    if (z.front.type !== 'none') fronts += 1;
    if (z.split) z.split.children.forEach(walk);
    else leaves += 1;
  };
  walk(cab.root);
  return `${leaves} rekesz · ${fronts} front`;
}

/** A szekrény elölnézete, a rekeszekre kattintva a rekesz beállításai nyílnak (Rekesz fül). */
function InteriorMap({ cab }: { cab: Cabinet }) {
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const selectZone = useStore((s) => s.selectZone);
  const selZone = useStore((s) => s.selectedZoneId);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  const leaves = geo.zones.filter((z) => {
    const zz = findZone(cab.root, z.zoneId);
    return zz && !zz.split;
  });
  return (
    <div className="interior-map">
      <FrontView geo={geo} fronts="ghost" pad={30}>
        {leaves.map((z) => (
          <rect
            key={z.zoneId}
            className={`im-cell ${selZone === z.zoneId ? 'on' : ''}`}
            x={z.x0}
            y={-z.y1}
            width={Math.max(1, z.x1 - z.x0)}
            height={Math.max(1, z.y1 - z.y0)}
            onClick={() => selectZone(cab.id, z.zoneId)}
          >
            <title>{`${zoneName(cab.root, z.zoneId)} – kattints a rekesz beállításaihoz`}</title>
          </rect>
        ))}
      </FrontView>
      <p className="muted small">Kattints egy rekeszre: a Rekesz fülön a felosztása, polcai, frontja és vasalata állítható.</p>
    </div>
  );
}

function partsSummary(cab: Cabinet): string {
  const off = (
    [
      ['top', 'tető'],
      ['bottom', 'fenék'],
      ['left', 'bal oldal'],
      ['right', 'jobb oldal'],
      ['back', 'hátlap'],
    ] as const
  )
    .filter(([k]) => !cab.parts[k])
    .map(([, l]) => l);
  return off.length ? `nincs: ${off.join(', ')}` : 'minden lap megvan';
}

/** Csukott „Szerkezet” fejléce: lábazat, hátlap, frontok röviden. */
function constructionSummary(cab: Cabinet): string {
  const c = cab.construction;
  const plinth = { sides: 'lábazat az oldalakkal', separate: 'lábak + takaró', legs: 'lábakon', none: 'láb nélkül' }[c.plinthType];
  const back = { overlay: 'ráfekvő hátlap', groove: 'hornyos hátlap', inset: 'betolt hátlap' }[c.back];
  const front = c.frontMount === 'inset' ? 'közézáródó front' : 'ráütődő front';
  return [plinth, back, front].join(' · ');
}

function materialName(materials: { id: string; name: string }[], id: string): string {
  return materials.find((m) => m.id === id)?.name ?? '–';
}
