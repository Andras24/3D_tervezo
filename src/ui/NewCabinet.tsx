import { useMemo, useState } from 'react';
import { ALL_PARTS, cloneConstruction, newCabinet } from '../model/defaults';
import { PRESETS } from '../model/presets';
import { fitsAt, footprint, freeSpot, placeNextTo, roomPolygons } from '../model/snap';
import { ORIENTS, boardDims, reorient, syncBoard } from '../model/board';
import { OrientThumb } from './BoardEditor';
import type { BoardOrient, Cabinet, CabinetParts, Room } from '../model/types';
import { Preview } from '../three/Preview';
import { useStore, type ViewPreset } from '../store';
import { NumberField, SearchSelect, SelectField } from './controls';
import { Icon } from './icons';
import { PresetThumb } from './PresetThumb';

const PART_LABELS: [keyof CabinetParts, string][] = [
  ['top', 'Tető'],
  ['bottom', 'Fenék'],
  ['left', 'Bal oldal'],
  ['right', 'Jobb oldal'],
  ['back', 'Hátlap'],
];

const VIEWS: [ViewPreset, string][] = [
  ['iso', 'Térhatású'],
  ['iso-left', 'Térhatású balról'],
  ['front', 'Szemből'],
  ['left', 'Oldalról'],
  ['top', 'Felülről'],
];

/**
 * Új szekrény (Polyboard: Új szekrény ablak): típus, szabálykészlet, méretek és a korpusz
 * lapjai, mellette élő előnézet, ami minden változtatásra azonnal frissül.
 */
export function NewCabinetDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const addCabinet = useStore((s) => s.addCabinet);
  const enter = useStore((s) => s.enterCabinet);
  const sets = project.ruleSets ?? [];
  const [presetKey, setPresetKey] = useState(PRESETS[0].key);
  const preset = PRESETS.find((p) => p.key === presetKey)!;
  const base = useMemo(() => newCabinet(preset.make()), [preset]);
  const [ruleSetId, setRuleSetId] = useState(project.defaultRuleSetId ?? sets[0]?.id ?? '');
  const [dims, setDims] = useState<{ width?: number; height?: number; depth?: number; plinth?: number; y?: number }>({});
  const [parts, setParts] = useState<CabinetParts>({ ...ALL_PARTS });
  const [view, setView] = useState<ViewPreset>('iso');
  const [name, setName] = useState('');
  const selId = useStore((s) => s.selectedCabinetId);
  const [place, setPlace] = useState<string>(selId && project.cabinets.some((c) => c.id === selId) ? `${selId}:right` : 'auto');
  const rs = sets.find((r) => r.id === ruleSetId);
  const [orient, setOrient] = useState<BoardOrient | null>(null);

  const draft0 = useMemo(
    () => ({
      ...base,
      ...Object.fromEntries(Object.entries(dims).filter(([, v]) => v != null)),
      name: name || base.name,
      parts,
      ruleSetId: rs?.id ?? null,
      construction: cloneConstruction(rs?.construction ?? base.construction),
    }),
    [base, dims, parts, rs, name],
  );
  // Bútorlapnál az irányváltás átfordítja a méreteket, a vastagság az anyagból jön.
  const draft = useMemo(
    () => (draft0.board ? syncBoard({ ...draft0, board: { ...draft0.board, orient: orient ?? draft0.board.orient } }, materials) : draft0),
    [draft0, orient, materials],
  );

  // Hova kerüljön: a kiválasztott szekrény mellé (jobbra / balra), vagy az első szabad helyre.
  const spot = useMemo(() => {
    const [tid, side] = place.split(':');
    const t = project.cabinets.find((c) => c.id === tid);
    const p = t ? placeNextTo(t, side === 'left' ? 'left' : 'right', draft.width) : freeSpot(draft, project.cabinets, project.room);
    const c = { ...draft, ...p };
    return { ...p, ok: fitsAt(c, p.x, p.z, project.cabinets, project.room) };
  }, [place, draft, project]);

  const create = (edit: boolean) => {
    const { id: _id, ...rest } = draft;
    void _id;
    addCabinet({ ...rest, x: spot.x, z: spot.z, rotation: spot.rotation });
    onClose();
    if (edit) enter(useStore.getState().selectedCabinetId);
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal newcab-modal" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>Új szekrény</h2>
          <button className="icon-btn" onClick={onClose}>
            <Icon.x />
          </button>
        </header>
        <div className="newcab-grid">
          <section className="newcab-types">
            <span className="field-label">Szekrény típusa</span>
            <ul>
              {PRESETS.map((p) => (
                <li key={p.key}>
                  <button
                    className={p.key === presetKey ? 'on' : ''}
                    onClick={() => {
                      setPresetKey(p.key);
                      setDims({});
                      setOrient(null);
                    }}
                  >
                    <PresetThumb k={p.key} />
                    <span>
                      <b>{p.label}</b>
                      <small>{p.hint}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="newcab-props">
            <label className="field">
              <span className="field-label">Név</span>
              <input value={name} placeholder={base.name} onChange={(e) => setName(e.target.value)} />
            </label>
            {draft.board ? (
              <>
                <span className="field-label">Irány</span>
                <div className="orient-cards">
                  {ORIENTS.map((o) => (
                    <button key={o.key} className={`orient-card ${draft.board!.orient === o.key ? 'on' : ''}`} onClick={() => {
                        const r = reorient(draft, o.key, materials);
                        setDims({ ...dims, width: r.width, height: r.height, depth: r.depth });
                        setOrient(o.key);
                      }}>
                      <OrientThumb o={o.key} />
                      <b>{o.label}</b>
                      <small>{o.hint}</small>
                    </button>
                  ))}
                </div>
                <span className="field-label">Méretek (mm) – a vastagságot a lap anyaga adja</span>
                <div className="grid3">
                  {boardDims(draft.board.orient).map((d) => (
                    <NumberField key={d.key} label={d.label} value={draft[d.key]} min={20} max={3000} onChange={(v) => setDims({ ...dims, [d.key]: v! })} />
                  ))}
                  <NumberField label="Padlótól" value={draft.y} min={0} max={3000} onChange={(v) => setDims({ ...dims, y: v! })} />
                </div>
              </>
            ) : (
              <>
              <SelectField label="Szabálykészlet" value={ruleSetId} options={sets.map((r) => ({ value: r.id, label: r.name }))} onChange={setRuleSetId} />
              <span className="field-label">Méretek (mm)</span>
              <div className="grid3">
                <NumberField label="Magasság" value={draft.height} min={100} max={3000} onChange={(v) => setDims({ ...dims, height: v! })} />
                <NumberField label="Szélesség" value={draft.width} min={100} max={3000} onChange={(v) => setDims({ ...dims, width: v! })} />
                <NumberField label="Mélység" value={draft.depth} min={100} max={1200} onChange={(v) => setDims({ ...dims, depth: v! })} />
              </div>
              <div className="grid2">
                <NumberField label={draft.construction.plinthType === 'legs' ? 'Láb magassága' : 'Lábazat'} value={draft.plinth} min={0} max={300} onChange={(v) => setDims({ ...dims, plinth: v! })} />
                <NumberField label="Padlótól" value={draft.y} min={0} max={3000} onChange={(v) => setDims({ ...dims, y: v! })} />
              </div>
              </>
            )}
            <span className="field-label">Hova kerüljön?</span>
            <div className="place-pick">
              <SearchSelect
                value={place}
                onChange={setPlace}
                options={[{ value: 'auto', label: 'Automatikusan: az első szabad helyre' }, ...project.cabinets.flatMap((c) => [{ value: `${c.id}:right`, label: `„${c.name}” mellé, jobbra` }, { value: `${c.id}:left`, label: `„${c.name}” mellé, balra` }])]}
              />
              <MiniPlan cabinets={project.cabinets} room={project.room} draft={{ ...draft, x: spot.x, z: spot.z, rotation: spot.rotation }} target={place.split(':')[0]} />
              {!spot.ok && <p className="warn-tag">Itt nem fér el (kilógna a falon vagy egy másik szekrénybe). Válassz másik helyet, vagy utána tedd odébb.</p>}
            </div>
            {!draft.board && <span className="field-label">Lapok (jelen van)</span>}
            <div className="part-toggles" hidden={!!draft.board}>
              {PART_LABELS.map(([k, l]) => (
                <label key={k} className={`chip ${parts[k] ? 'on' : ''}`}>
                  <input type="checkbox" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} />
                  {l}
                </label>
              ))}
            </div>
          </section>

          <section className="newcab-preview">
            <div className="view-chips">
              {VIEWS.map(([v, l]) => (
                <button key={v} className={`chip ${view === v ? 'on' : ''}`} onClick={() => setView(v)}>
                  {l}
                </button>
              ))}
            </div>
            <div className="newcab-canvas">
              <Preview cabinets={[draft]} materials={materials} view={view} orbit />
            </div>
            <p className="muted small">
              {draft.width} × {draft.height} × {draft.depth} mm · {rs?.name ?? 'egyedi szabályok'} · forgasd egérrel
            </p>
          </section>
        </div>
        <div className="form-actions">
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Mégse
          </button>
          <button className="btn" onClick={() => create(false)}>
            Hozzáadás
          </button>
          {!draft.board && (
            <button className="btn primary" onClick={() => create(true)}>
              Hozzáadás és szerkesztés
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Kis alaprajz: a helyiség, a meglévő szekrények és narancssárgán az új szekrény helye. */
export function MiniPlan({ cabinets, room, draft, target }: { cabinets: Cabinet[]; room: Room; draft: Cabinet; target: string }) {
  const polys = roomPolygons(room);
  const rect = (c: Cabinet) => {
    const f = footprint(c);
    return { x: c.x + f.x0, z: c.z + f.z0, w: f.x1 - f.x0, d: f.z1 - f.z0 };
  };
  const all = [...polys.flat(), ...[...cabinets, draft].flatMap((c) => { const r = rect(c); return [{ x: r.x, z: r.z }, { x: r.x + r.w, z: r.z + r.d }]; })];
  const x0 = Math.min(...all.map((p) => p.x)) - 100;
  const z0 = Math.min(...all.map((p) => p.z)) - 100;
  const x1 = Math.max(...all.map((p) => p.x)) + 100;
  const z1 = Math.max(...all.map((p) => p.z)) + 100;
  const nd = rect(draft);
  return (
    <svg className="mini-plan" viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} preserveAspectRatio="xMidYMid meet">
      {polys.map((p, i) => (
        <polygon key={i} points={p.map((q) => `${q.x},${q.z}`).join(' ')} fill="#f8f7f5" stroke="#4a443c" strokeWidth={(x1 - x0) / 120} />
      ))}
      {cabinets.map((c) => {
        const r = rect(c);
        return <rect key={c.id} x={r.x} y={r.z} width={r.w} height={r.d} fill={c.id === target ? '#fde3d2' : '#ddd6cc'} stroke="#7d766c" strokeWidth={(x1 - x0) / 250} />;
      })}
      <rect x={nd.x} y={nd.z} width={nd.w} height={nd.d} fill="#ea580c" opacity={0.85} />
    </svg>
  );
}
