import { useMemo, useState } from 'react';
import { ALL_PARTS, cloneConstruction, newCabinet } from '../model/defaults';
import { PRESETS } from '../model/presets';
import type { CabinetParts } from '../model/types';
import { Preview } from '../three/Preview';
import { useStore, type ViewPreset } from '../store';
import { NumberField, SelectField } from './controls';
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
  const rs = sets.find((r) => r.id === ruleSetId);

  const draft = useMemo(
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

  const create = (edit: boolean) => {
    const { id: _id, x: _x, z: _z, ...rest } = draft;
    void _id;
    void _x;
    void _z;
    addCabinet(rest);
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
            <span className="field-label">Lapok (jelen van)</span>
            <div className="part-toggles">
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
          <button className="btn primary" onClick={() => create(true)}>
            Hozzáadás és szerkesztés
          </button>
        </div>
      </div>
    </div>
  );
}
