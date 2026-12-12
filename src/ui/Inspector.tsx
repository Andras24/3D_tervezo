import { useMemo, useState } from 'react';
import { HARDWARE_CATEGORIES, newZone, uid } from '../model/defaults';
import { buildCabinet, childSizes, zoneFrontHeights } from '../model/geometry';
import { aventosFor, usesAventos } from '../model/hardware';
import type { Cabinet, FrontType, HardwareChoice, Room, Zone } from '../model/types';
import { collectZoneIds, countShapesForZones, findZone, mapZone, mergeZone, mergeZoneParts, moveZonePart, splitZone, transferShapesForMerge, transferShapesForSplit, zonePath } from '../model/zones';
import { useSelectedCabinet, useStore } from '../store';
import { Icon } from './icons';
import { NumberField, SearchSelect, Section, SelectField, Stepper, SubGroup, TextField } from './controls';
import { CabinetConstruction } from './Construction';
import { ColorField, FLOOR_SWATCHES, WALL_SWATCHES } from './ColorField';
import { RoomInspector } from './RoomInspector';

const FRONT_OPTIONS: { value: FrontType; label: string }[] = [
  { value: 'none', label: 'Nincs front (nyitott)' },
  { value: 'door-left', label: 'Ajtó, bal pántos' },
  { value: 'door-right', label: 'Ajtó, jobb pántos' },
  { value: 'door-double', label: 'Kétszárnyú ajtó' },
  { value: 'flap', label: 'Bukóajtó (felfelé nyíló)' },
  { value: 'drawers', label: 'Fiókok' },
  { value: 'sliding', label: 'Tolóajtó' },
];

export function Inspector() {
  const cab = useSelectedCabinet();
  const selectedZoneId = useStore((s) => s.selectedZoneId);
  const mode = useStore((s) => s.editorMode);
  const [tab, setTab] = useState<'zone' | 'cabinet'>('zone');
  let body;
  if (mode === 'room') body = <RoomInspector />;
  else if (!cab) body = <ProjectInspector />;
  else if (mode === 'cabinet' && selectedZoneId) {
    // Szekrény szerkesztőben két fül: a kijelölt zóna és a teljes szekrény tulajdonságai.
    body = (
      <>
        <div className="dock-tabs">
          <button className={tab === 'zone' ? 'on' : ''} onClick={() => setTab('zone')}>
            Zóna
          </button>
          <button className={tab === 'cabinet' ? 'on' : ''} onClick={() => setTab('cabinet')}>
            Szekrény
          </button>
        </div>
        {tab === 'zone' ? <ZoneInspector cab={cab} zoneId={selectedZoneId} /> : <CabinetInspector cab={cab} />}
      </>
    );
  } else body = selectedZoneId ? <ZoneInspector cab={cab} zoneId={selectedZoneId} /> : <CabinetInspector cab={cab} />;
  return (
    <aside className="dock right inspector">
      <div className="dock-head">
        <h3>Tulajdonságok</h3>
      </div>
      <div className="dock-body">{body}</div>
    </aside>
  );
}

function CabinetInspector({ cab }: { cab: Cabinet }) {
  const update = useStore((s) => s.updateCabinet);
  const materials = useStore((s) => s.materials);
  const selectZone = useStore((s) => s.selectZone);
  const duplicate = useStore((s) => s.duplicateCabinet);
  const remove = useStore((s) => s.removeCabinet);
  const set = (patch: Partial<Cabinet>) => update(cab.id, patch);
  const boards = materials.filter((m) => m.kind === 'board').map((m) => ({ value: m.id, label: m.name }));
  const backs = materials.filter((m) => m.kind === 'back' || m.kind === 'board').map((m) => ({ value: m.id, label: m.name }));
  const edges = [{ value: '', label: 'Nincs élzárás' }, ...materials.filter((m) => m.kind === 'edge').map((m) => ({ value: m.id, label: m.name }))];
  const setLibraryOpen = useStore((s) => s.setLibraryOpen);
  const hardware = useStore((s) => s.hardware);
  const warnings = useMemo(() => buildCabinet(cab, materials, hardware).warnings, [cab, materials, hardware]);
  const mode = useStore((s) => s.editorMode);
  const enter = useStore((s) => s.enterCabinet);

  return (
    <>
      <div className="inspector-head">
        <TextField value={cab.name} onChange={(name) => set({ name })} />
        <div className="row-actions">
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

      <Section title="Méretek" icon={<Icon.ruler />} hint="korpusz és lábazat">
        <SubGroup title="Korpusz (mm)">
          <div className="grid3">
            <NumberField label="Szélesség" value={cab.width} min={100} max={3000} onChange={(v) => set({ width: v! })} />
            <NumberField label="Magasság" value={cab.height} min={100} max={3000} onChange={(v) => set({ height: v! })} />
            <NumberField label="Mélység" value={cab.depth} min={100} max={1200} onChange={(v) => set({ depth: v! })} />
          </div>
        </SubGroup>
        <SubGroup title={cab.construction.plinthType === 'legs' ? 'Lábak' : 'Láb / lábazat'}>
          {cab.construction.plinthType === 'none' ? (
            <p className="muted small">Nincs láb és lábazat: a korpusz az oldalaival és a fronttal a padlóra áll. A Szerkezet → Szekrény korpusz alatt bármikor visszakapcsolható.</p>
          ) : (
            <div className="grid2">
              <NumberField label={cab.construction.plinthType === 'legs' ? 'Láb magassága' : 'Lábazat'} value={cab.plinth} min={0} max={300} onChange={(v) => set({ plinth: v! })} />
              <NumberField label={cab.construction.plinthType === 'legs' ? 'Lábak hátrahúzása' : 'Láb. hátrahúzás'} value={cab.plinthSetback} min={0} max={200} onChange={(v) => set({ plinthSetback: v! })} />
            </div>
          )}
        </SubGroup>
      </Section>

      <Section title="Lapok" icon={<Icon.openBox />} hint="mi kerüljön a szabásjegyzékbe">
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
      </Section>

      <Section title="Szerkezet" icon={<Icon.cube />} hint="kötések, hátlap, frontok">
        <CabinetConstruction cab={cab} onChange={(construction) => set({ construction })} />
      </Section>

      <Section title="Anyagok" icon={<Icon.sheets />} hint="korpusz, front, élzáró">
        <SubGroup title="Lapanyagok">
          <SelectField label="Korpusz" value={cab.materials.carcass} options={boards} onChange={(v) => set({ materials: { ...cab.materials, carcass: v } })} />
          <SelectField label="Front" value={cab.materials.front} options={boards} onChange={(v) => set({ materials: { ...cab.materials, front: v } })} />
          <div className="grid2">
            <SelectField label="Hátlap" value={cab.materials.back} options={backs} onChange={(v) => set({ materials: { ...cab.materials, back: v } })} />
            <SelectField label="Fiókdoboz" value={cab.materials.drawer} options={boards} onChange={(v) => set({ materials: { ...cab.materials, drawer: v } })} />
          </div>
        </SubGroup>
        <SubGroup title="Élzáró">
          <div className="grid2">
            <SelectField label="Korpusz" value={cab.materials.edge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, edge: v } })} />
            <SelectField label="Front" value={cab.materials.frontEdge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, frontEdge: v } })} />
          </div>
        </SubGroup>
      </Section>

      <Section
        title="Vasalatok"
        icon={<Icon.hinge />}
        hint="pánt, csúszó, fogantyú"
        actions={
          <button className="link-btn" onClick={() => setLibraryOpen(true)}>
            Könyvtár
          </button>
        }
      >
        <HardwarePicker cab={cab} />
      </Section>

      {/* A szekrény szerkesztőben a szobabeli hely nem számít: ott ez a rész nem látszik. */}
      {mode !== 'cabinet' && (
        <Section title="Elhelyezés" icon={<Icon.move />} hint="a szobában">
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
        </Section>
      )}

      {mode !== 'cabinet' && (
        <Section title="Belső kialakítás" icon={<Icon.cabinet />} hint="zónák, polcok, ajtók">
          <p className="muted small">A szekrény szerkesztőben osztóelemek, polcok, ajtók és fiókok tehetők a zónákba. Dupla kattintás a szekrényre is megnyitja.</p>
          <button className="btn primary" onClick={() => enter(cab.id)}>
            <Icon.cabinet /> Szekrény szerkesztő
          </button>
          <button className="btn ghost" onClick={() => selectZone(cab.id, cab.root.id)}>
            Zóna tulajdonságai itt
          </button>
        </Section>
      )}
    </>
  );
}

function ZoneInspector({ cab, zoneId }: { cab: Cabinet; zoneId: string }) {
  const updateZone = useStore((s) => s.updateZone);
  const selectZone = useStore((s) => s.selectZone);
  const openShapeEditor = useStore((s) => s.openShapeEditor);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const materials = useStore((s) => s.materials);
  const [count, setCount] = useState(2);
  const mergeSelection = useStore((s) => s.mergeSelection);
  const setMergeSelection = useStore((s) => s.setMergeSelection);
  const zone = findZone(cab.root, zoneId);
  const dirV = zone?.split?.dir === 'v';
  const hardware = useStore((s) => s.hardware);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  const updateCab = useStore((s) => s.updateCabinet);
  if (!zone) return null;
  const path = zonePath(cab.root, zoneId);
  const box = geo.zones.find((z) => z.zoneId === zoneId);
  const zoneShapeCount = Object.keys(cab.shapes ?? {}).filter((k) => k.startsWith(`${zoneId}:`)).length;
  const t = materials.find((m) => m.id === cab.materials.carcass)?.thickness ?? 18;
  const set = (fn: (z: Zone) => Zone, label?: string) => updateZone(cab.id, zoneId, fn, label);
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
    const next = splitZone(zone, dir, count);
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
          <h2>{path.length === 1 ? 'Teljes belső tér' : `Zóna (${path.length - 1}. szint)`}</h2>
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
          {useStore.getState().editorMode !== 'cabinet' && (
            <button className="icon-btn" title="Vissza a korpuszhoz" onClick={() => selectCabinet(cab.id)}>
              <Icon.x />
            </button>
          )}
        </div>
      </div>

      <nav className="breadcrumb">
        {path.map((z, i) => (
          <button key={z.id} className={z.id === zoneId ? 'on' : ''} onClick={() => selectZone(cab.id, z.id)}>
            {i === 0 ? 'Belső tér' : `${i}. szint`}
          </button>
        ))}
      </nav>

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

      {leaf ? (
        <Section title="Felosztás" icon={<Icon.splitV />} hint="válaszfal vagy fix polc">
                      <div className="split-row">
            <Stepper value={count} min={2} max={10} onChange={setCount} />
            <button className="btn" onClick={() => split('v')} title="Függőleges válaszfalakkal">
              <Icon.splitV /> Egymás mellé
            </button>
            <button className="btn" onClick={() => split('h')} title="Vízszintes fix polcokkal">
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
          title={zone.split!.dir === 'v' ? 'Részek balról jobbra' : 'Részek alulról felfelé'}
          icon={<Icon.split />}
          hint="méretek, törlés és egybevonás"
          actions={
            <button className="link-btn" onClick={() => set(mergeZone, 'Felosztás megszüntetése')}>
              Felosztás megszüntetése
            </button>
          }
        >
          <p className="muted small">
            Üres mező = automatikus méret (a maradék egyenlően oszlik). A nyilakkal a rész a szomszédjával helyet cserél.
          </p>
          <div className="sizes">
            {zone.split!.children.map((c, i) => {
              const auto = box ? childSizes(zone, zone.split!.dir === 'v' ? box.x1 - box.x0 : box.y1 - box.y0, t)[i] : 0;
              return (
                <div key={c.id} className="size-row">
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
                    {i + 1}.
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
                (z) => ({ ...z, split: { ...z.split!, children: [...z.split!.children, newZone()], sizes: [...z.split!.sizes, null] } }),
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
                const targetId = kids[selIdx[0]]?.id;
                const { shapes, moved } = targetId
                  ? transferShapesForMerge(cab.shapes, mergeIds, targetId)
                  : { shapes: cab.shapes ?? {}, moved: 0 };
                const root = mergeZoneParts(cab.root, mergeIds, t);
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
        <Section title="Állítható polcok" icon={<Icon.shelf />} hint="magasságok, nettó nyílások">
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
              <p className="muted small">A polcok alatti/feletti szabad magasság. Üres mező = automatikus (a maradék egyenlően oszlik).</p>
              <div className="opening-list">
                {openings.map((o, i) => (
                  <div className="opening-row" key={i}>
                    <span className="opening-idx">{i + 1}.</span>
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

      <Section title="Front" icon={<Icon.door />} hint="ajtó, fiók, tolóajtó">
        <SelectField
          value={zone.front.type}
          options={FRONT_OPTIONS}
          onChange={(v) =>
            set(
              (z) => ({ ...z, front: { type: v, count: v === 'drawers' ? Math.max(1, z.front.count || 3) : v === 'sliding' ? Math.min(4, Math.max(2, z.front.count || 2)) : z.front.count } }),
              'Front módosítása',
            )
          }
        />
        {zone.front.type === 'sliding' && (
          <div className="inline-field">
            <span>Szárnyak száma</span>
            <Stepper value={zone.front.count} min={2} max={4} onChange={(v) => set((z) => ({ ...z, front: { ...z.front, count: v } }), 'Front módosítása')} />
          </div>
        )}
        {zone.front.type === 'drawers' && (
          <>
            <div className="inline-field">
              <span>Fiókok száma</span>
              <Stepper
                value={zone.front.count}
                min={1}
                max={8}
                onChange={(v) => set((z) => ({ ...z, front: { ...z.front, count: v, sizes: undefined } }), 'Front módosítása')}
              />
            </div>
            {box && (
              <div className="opening-list">
                {zoneFrontHeights(box, zone, cab.construction).map((h, i) => (
                  <div className="opening-row" key={i}>
                    <span className="opening-idx">{i + 1}.</span>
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
        {!leaf && zone.front.type !== 'none' && <p className="muted small">Ez a front a zóna összes részét takarja.</p>}
      </Section>

      <ZoneHardware cab={cab} zone={zone} />
    </>
  );
}

type ChoiceKey = keyof Omit<HardwareChoice, 'extras'>;

/** Mely vasalatok kellenek a zóna (és részei) elemeihez. */
function zoneHardwareKeys(zone: Zone): ChoiceKey[] {
  const keys = new Set<ChoiceKey>();
  const walk = (z: Zone) => {
    const t = z.front.type;
    if (t.startsWith('door') || t === 'flap') keys.add('hinge').add('handle');
    if (t === 'drawers') keys.add('slide').add('handle');
    if (t === 'sliding') keys.add('handle');
    if (z.shelves > 0 && t !== 'drawers') keys.add('shelfSupport');
    z.split?.children.forEach(walk);
  };
  walk(zone);
  const order: ChoiceKey[] = ['hinge', 'slide', 'handle', 'shelfSupport'];
  return order.filter((k) => keys.has(k));
}

/** Szekrény szerkesztőben: a kijelölt zóna elemeihez tartozó vasalatok választása. */
function ZoneHardware({ cab, zone }: { cab: Cabinet; zone: Zone }) {
  const setLibraryOpen = useStore((s) => s.setLibraryOpen);
  const keys = zoneHardwareKeys(zone);
  return (
    <Section
      title="Vasalatok"
      icon={<Icon.hinge />}
      hint="ehhez a zónához"
      actions={
        <button className="link-btn" onClick={() => setLibraryOpen(true)}>
          Könyvtár
        </button>
      }
    >
      {keys.length ? (
        <>
          <HardwarePicker cab={cab} keys={keys} extras={false} />
          <p className="muted small">A választás az egész szekrényre érvényes. Az összes vasalat és az egyedi tételek a Szekrény fülön.</p>
        </>
      ) : (
        <p className="muted small">Ebben a zónában nincs ajtó, fiók vagy állítható polc. Az összes vasalat a Szekrény fülön állítható.</p>
      )}
    </Section>
  );
}

/**
 * Vasalatválasztó gyorskeresővel. A pánthoz tartozó szerelőtalpat és a bukóajtó AVENTOS
 * készletét kiírja, ahogy a vasalatlista számolja.
 */
function HardwarePicker({ cab, keys, extras = true }: { cab: Cabinet; keys?: ChoiceKey[]; extras?: boolean }) {
  const hardware = useStore((s) => s.hardware);
  const materials = useStore((s) => s.materials);
  const update = useStore((s) => s.updateCabinet);
  const hw = cab.hardware;
  const setHw = (patch: Partial<Cabinet['hardware']>) => update(cab.id, { hardware: { ...hw, ...patch } });
  const catLabel = new Map(HARDWARE_CATEGORIES.map((c) => [c.value, c.label]));
  const hint = (h: (typeof hardware)[number], withCat = false) =>
    [withCat ? catLabel.get(h.category) : null, h.manufacturer, h.code].filter(Boolean).join(' · ') || undefined;
  const live = hardware.filter((h) => !h.orphan || Object.values(hw).includes(h.id));
  const extrasOptions = live.map((h) => ({ value: h.id, label: h.name, hint: hint(h, true) }));
  const cats = HARDWARE_CATEGORIES.filter((c) => c.choiceKey && (!keys || keys.includes(c.choiceKey)));
  if (keys) cats.sort((a, b) => keys.indexOf(a.choiceKey!) - keys.indexOf(b.choiceKey!));

  const hingeHw = hw.hinge ? hardware.find((h) => h.id === hw.hinge) : undefined;
  const plate = hingeHw?.plate ? hardware.find((h) => h.id === hingeHw.plate) : undefined;
  const showHinge = !keys || keys.includes('hinge');
  const flaps = useMemo(() => {
    if (!showHinge || !usesAventos(hingeHw)) return [];
    return buildCabinet(cab, materials, hardware)
      .panels.filter((p) => p.role === 'door' && p.hinge === 'top')
      .map((p) => ({ panel: p, a: aventosFor(p, hardware, !!hw.handle) }));
  }, [cab, materials, hardware, hingeHw, hw.handle, showHinge]);

  return (
    <>
      <div className="hw-grid">
        {cats.map((c) => {
          const key = c.choiceKey!;
          const opts = [{ value: '', label: 'Nincs' }, ...live.filter((h) => h.category === c.value).map((h) => ({ value: h.id, label: h.name, hint: hint(h) }))];
          return (
            <div key={c.value}>
              <SearchSelect label={c.label} value={hw[key] ?? ''} options={opts} onChange={(v) => setHw({ [key]: v || null } as Partial<Cabinet['hardware']>)} />
              {key === 'hinge' && plate && <p className="hw-note">Szerelőtalp: pántonként 1 db {plate.name.replace(/^Blum /, '')} – a vasalatlista automatikusan számolja.</p>}
              {key === 'hinge' &&
                flaps.map(({ panel, a }) => (
                  <p key={panel.id} className={`hw-note ${a.kit ? '' : 'warn'}`}>
                    {panel.name}: {a.kit ? a.kit.name.replace(/^Blum /, '') : `AVENTOS – ${a.problem}`}
                    {a.arm && (
                      <>
                        <br />+ {a.arm.name.replace(/^Blum /, '')}
                      </>
                    )}
                    <br />
                    <span className="muted">
                      LF = KH {a.kh} mm × FG {a.fg.toLocaleString('hu-HU')} kg = {a.lf}
                      {a.kit ? ' · pántok helyett, a tartozékokkal együtt (lásd vasalatlista)' : ''}
                    </span>
                  </p>
                ))}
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
  const commit = useStore((s) => s.commit);
  const setRoom = (patch: Partial<Room>) => commit((p) => ({ ...p, room: { ...p.room, ...patch } }), 'Helyiség beállítása');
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
        <div className="grid2">
          <ColorField label="Falak színe" value={r.wall} swatches={WALL_SWATCHES} onChange={(v) => v && setRoom({ wall: v })} />
          <ColorField label="Padló színe" value={r.floor} swatches={FLOOR_SWATCHES} onChange={(v) => v && setRoom({ floor: v })} />
        </div>
        <label className="check">
          <input type="checkbox" checked={r.showWalls} onChange={(e) => setRoom({ showWalls: e.target.checked })} /> Falak megjelenítése
        </label>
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
          {project.cabinets.length} szekrény. Újat az eszközszalag „Új szekrény” csoportjából adhatsz hozzá; dupla kattintással
          nyílik a szekrény szerkesztő.
        </p>
      </Section>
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
