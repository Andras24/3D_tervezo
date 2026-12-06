import { useMemo, useState } from 'react';
import { HARDWARE_CATEGORIES, newZone, uid } from '../model/defaults';
import { buildCabinet, childSizes } from '../model/geometry';
import type { Cabinet, FrontType, Room, Zone } from '../model/types';
import { findZone, mergeZone, splitZone, zonePath } from '../model/zones';
import { useSelectedCabinet, useStore } from '../store';
import { Icon } from './icons';
import { NumberField, Section, SelectField, Stepper, TextField } from './controls';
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
  const warnings = useMemo(() => buildCabinet(cab, materials).warnings, [cab, materials]);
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

      <Section title="Méretek">
        <div className="grid3">
          <NumberField label="Szélesség" value={cab.width} min={100} max={3000} onChange={(v) => set({ width: v! })} />
          <NumberField label="Magasság" value={cab.height} min={100} max={3000} onChange={(v) => set({ height: v! })} />
          <NumberField label="Mélység" value={cab.depth} min={100} max={1200} onChange={(v) => set({ depth: v! })} />
        </div>
        <div className="grid2">
          <NumberField label={cab.construction.plinthType === 'legs' ? 'Láb magassága' : 'Lábazat'} value={cab.plinth} min={0} max={300} onChange={(v) => set({ plinth: v! })} />
          <NumberField label={cab.construction.plinthType === 'legs' ? 'Lábak hátrahúzása' : 'Láb. hátrahúzás'} value={cab.plinthSetback} min={0} max={200} onChange={(v) => set({ plinthSetback: v! })} />

        </div>
      </Section>

      <Section title="Lapok (jelen van)">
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

      <Section title="Szerkezet">
        <CabinetConstruction cab={cab} onChange={(construction) => set({ construction })} />
      </Section>

      <Section title="Anyagok">
        <SelectField label="Korpusz" value={cab.materials.carcass} options={boards} onChange={(v) => set({ materials: { ...cab.materials, carcass: v } })} />
        <SelectField label="Front" value={cab.materials.front} options={boards} onChange={(v) => set({ materials: { ...cab.materials, front: v } })} />
        <div className="grid2">
          <SelectField label="Hátlap" value={cab.materials.back} options={backs} onChange={(v) => set({ materials: { ...cab.materials, back: v } })} />
          <SelectField label="Fiókdoboz" value={cab.materials.drawer} options={boards} onChange={(v) => set({ materials: { ...cab.materials, drawer: v } })} />
        </div>
        <div className="grid2">
          <SelectField label="Élzáró (korpusz)" value={cab.materials.edge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, edge: v } })} />
          <SelectField label="Élzáró (front)" value={cab.materials.frontEdge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, frontEdge: v } })} />
        </div>
      </Section>

      <Section
        title="Vasalatok"
        actions={
          <button className="link-btn" onClick={() => setLibraryOpen(true)}>
            Könyvtár
          </button>
        }
      >
        <HardwarePicker cab={cab} />
      </Section>

      <Section title="Elhelyezés">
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

      {mode !== 'cabinet' && (
        <Section title="Belső kialakítás">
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
  const selectCabinet = useStore((s) => s.selectCabinet);
  const materials = useStore((s) => s.materials);
  const [count, setCount] = useState(2);
  const zone = findZone(cab.root, zoneId);
  const geo = useMemo(() => buildCabinet(cab, materials), [cab, materials]);
  if (!zone) return null;
  const path = zonePath(cab.root, zoneId);
  const box = geo.zones.find((z) => z.zoneId === zoneId);
  const t = materials.find((m) => m.id === cab.materials.carcass)?.thickness ?? 18;
  const set = (fn: (z: Zone) => Zone) => updateZone(cab.id, zoneId, fn);
  const leaf = !zone.split;

  return (
    <>
      <div className="inspector-head">
        <div>
          <div className="eyebrow">{cab.name}</div>
          <h2>{path.length === 1 ? 'Teljes belső tér' : `Zóna (${path.length - 1}. szint)`}</h2>
        </div>
        {useStore.getState().editorMode !== 'cabinet' && (
          <button className="icon-btn" title="Vissza a korpuszhoz" onClick={() => selectCabinet(cab.id)}>
            <Icon.x />
          </button>
        )}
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

      {leaf ? (
        <Section title="Felosztás">
          <div className="split-row">
            <Stepper value={count} min={2} max={10} onChange={setCount} />
            <button className="btn" onClick={() => set((z) => splitZone(z, 'v', count))} title="Függőleges válaszfalakkal">
              <Icon.splitV /> Egymás mellé
            </button>
            <button className="btn" onClick={() => set((z) => splitZone(z, 'h', count))} title="Vízszintes fix polcokkal">
              <Icon.splitH /> Egymás fölé
            </button>
          </div>
        </Section>
      ) : (
        <Section
          title={zone.split!.dir === 'v' ? 'Részek balról jobbra' : 'Részek alulról felfelé'}
          actions={
            <button className="link-btn" onClick={() => set(mergeZone)}>
              Felosztás megszüntetése
            </button>
          }
        >
          <p className="muted small">Üres mező = automatikus méret (a maradék egyenlően oszlik).</p>
          <div className="sizes">
            {zone.split!.children.map((c, i) => {
              const auto = box ? childSizes(zone, zone.split!.dir === 'v' ? box.x1 - box.x0 : box.y1 - box.y0, t)[i] : 0;
              return (
                <div key={c.id} className="size-row">
                  <button className="chip" onClick={() => selectZone(cab.id, c.id)} title="Rész kijelölése">
                    {i + 1}.
                  </button>
                  <NumberField
                    value={zone.split!.sizes[i]}
                    allowEmpty
                    placeholder={`auto (${Math.round(auto)})`}
                    min={20}
                    onChange={(v) =>
                      set((z) => ({ ...z, split: { ...z.split!, sizes: z.split!.sizes.map((s, j) => (j === i ? v : s)) } }))
                    }
                  />
                  <button
                    className="icon-btn"
                    title="Rész törlése"
                    disabled={zone.split!.children.length <= 2}
                    onClick={() =>
                      set((z) => ({
                        ...z,
                        split: {
                          ...z.split!,
                          children: z.split!.children.filter((_, j) => j !== i),
                          sizes: z.split!.sizes.filter((_, j) => j !== i),
                        },
                      }))
                    }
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
              set((z) => ({ ...z, split: { ...z.split!, children: [...z.split!.children, newZone()], sizes: [...z.split!.sizes, null] } }))
            }
          >
            <Icon.plus /> Új rész
          </button>
        </Section>
      )}

      {leaf && zone.front.type !== 'drawers' && (
        <Section title="Állítható polcok">
          <Stepper value={zone.shelves} max={12} onChange={(v) => set((z) => ({ ...z, shelves: v }))} />
        </Section>
      )}

      <Section title="Front">
        <SelectField
          value={zone.front.type}
          options={FRONT_OPTIONS}
          onChange={(v) =>
            set((z) => ({ ...z, front: { type: v, count: v === 'drawers' ? Math.max(1, z.front.count || 3) : v === 'sliding' ? Math.min(4, Math.max(2, z.front.count || 2)) : z.front.count } }))
          }
        />
        {zone.front.type === 'sliding' && (
          <div className="inline-field">
            <span>Szárnyak száma</span>
            <Stepper value={zone.front.count} min={2} max={4} onChange={(v) => set((z) => ({ ...z, front: { ...z.front, count: v } }))} />
          </div>
        )}
        {zone.front.type === 'drawers' && (
          <div className="inline-field">
            <span>Fiókok száma</span>
            <Stepper value={zone.front.count} min={1} max={8} onChange={(v) => set((z) => ({ ...z, front: { ...z.front, count: v } }))} />
          </div>
        )}
        {!leaf && zone.front.type !== 'none' && <p className="muted small">Ez a front a zóna összes részét takarja.</p>}
      </Section>
    </>
  );
}

function HardwarePicker({ cab }: { cab: Cabinet }) {
  const hardware = useStore((s) => s.hardware);
  const update = useStore((s) => s.updateCabinet);
  const hw = cab.hardware;
  const setHw = (patch: Partial<Cabinet['hardware']>) => update(cab.id, { hardware: { ...hw, ...patch } });
  const extrasOptions = hardware.map((h) => ({ value: h.id, label: h.name }));
  return (
    <>
      <div className="grid2">
        {HARDWARE_CATEGORIES.filter((c) => c.choiceKey).map((c) => {
          const key = c.choiceKey!;
          const opts = [{ value: '', label: 'Nincs' }, ...hardware.filter((h) => h.category === c.value).map((h) => ({ value: h.id, label: h.name }))];
          return (
            <SelectField
              key={c.value}
              label={c.label}
              value={hw[key] ?? ''}
              options={opts}
              onChange={(v) => setHw({ [key]: v || null } as Partial<Cabinet['hardware']>)}
            />
          );
        })}
      </div>
      {hw.extras.length > 0 && (
        <div className="extras">
          <span className="field-label">Egyedi tételek</span>
          {hw.extras.map((e) => (
            <div key={e.id} className="extra-row">
              <SelectField
                value={e.hardwareId}
                options={extrasOptions}
                onChange={(v) => setHw({ extras: hw.extras.map((x) => (x.id === e.id ? { ...x, hardwareId: v } : x)) })}
              />
              <Stepper value={e.qty} min={1} max={999} onChange={(v) => setHw({ extras: hw.extras.map((x) => (x.id === e.id ? { ...x, qty: v } : x)) })} />
              <button className="icon-btn" title="Törlés" onClick={() => setHw({ extras: hw.extras.filter((x) => x.id !== e.id) })}>
                <Icon.x />
              </button>
            </div>
          ))}
        </div>
      )}
      {hardware.length > 0 && (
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
  const setRoom = (patch: Partial<Room>) => commit((p) => ({ ...p, room: { ...p.room, ...patch } }));
  const r = project.room;
  const enterRoom = useStore((s) => s.enterRoom);
  return (
    <>
      <Section title="Projekt">
        <TextField label="Név" value={project.name} onChange={rename} />
        {project.customer && <p className="muted small">Ügyfél: {project.customer.name}</p>}
      </Section>
      <Section title="Helyiség">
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
      <Section title="Szekrények">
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
