import { useEffect, useMemo, useState } from 'react';
import { ColorField, JOINERY_SWATCHES } from './ColorField';
import { ApiError, libraryApi, type CrmFitting } from '../api';
import { prepareTextureImage } from '../library';
import { HARDWARE_CATEGORIES, uid } from '../model/defaults';
import type { Hardware, HardwareCategory, Hole, Material, MaterialKind, TextureKind } from '../model/types';
import { useStore } from '../store';
import { baseTexture } from '../three/textures';
import { NumberField, Segmented, SelectField } from './controls';
import { Icon } from './icons';

type Tab = 'boards' | 'edges' | 'hardware';

export function LibraryDialog() {
  const open = useStore((s) => s.libraryOpen);
  const setOpen = useStore((s) => s.setLibraryOpen);
  const source = useStore((s) => s.librarySource);
  const [tab, setTab] = useState<Tab>('boards');
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="modal library" role="dialog" aria-label="Könyvtár">
        <header>
          <div className="lib-title">
            <h2>Könyvtár</h2>
            <span className="pill" title={source === 'server' ? 'A tételek a szerveren vannak, minden belépett felhasználó látja.' : 'Bejelentkezés nélkül a tételek ebben a böngészőben tárolódnak.'}>
              {source === 'server' ? 'Szerveren tárolva' : 'Ebben a böngészőben'}
            </span>
          </div>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'boards', label: 'Lapanyagok' },
              { value: 'edges', label: 'Élzárók' },
              { value: 'hardware', label: 'Vasalatok' },
            ]}
          />
          <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Bezárás">
            <Icon.x />
          </button>
        </header>
        {tab === 'hardware' ? <HardwareTab /> : <MaterialTab kinds={tab === 'boards' ? ['board', 'back'] : ['edge']} key={tab} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Anyagok                                                            */
/* ------------------------------------------------------------------ */

function useUsage() {
  const project = useStore((s) => s.project);
  return useMemo(() => {
    const m = new Map<string, number>();
    const bump = (id: string | null | undefined) => id && m.set(id, (m.get(id) ?? 0) + 1);
    for (const c of project.cabinets) {
      new Set(Object.values(c.materials)).forEach(bump);
      const { extras, ...rest } = c.hardware;
      new Set([...Object.values(rest), ...extras.map((e) => e.hardwareId)]).forEach(bump);
    }
    return m;
  }, [project]);
}

function MaterialTab({ kinds }: { kinds: MaterialKind[] }) {
  const materials = useStore((s) => s.materials);
  const save = useStore((s) => s.saveMaterial);
  const remove = useStore((s) => s.deleteMaterial);
  const usage = useUsage();
  const [q, setQ] = useState('');
  const list = materials.filter((m) => kinds.includes(m.kind) && !m.orphan && m.name.toLowerCase().includes(q.toLowerCase()));
  const [selId, setSelId] = useState<string | null>(list[0]?.id ?? null);
  const [draft, setDraft] = useState<Material | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (selId === null) return; // új tétel: a vázlatot a create() állítja be
    const m = materials.find((x) => x.id === selId);
    setDraft(m ? { ...m } : null);
    setError(null);
  }, [selId]); // eslint-disable-line react-hooks/exhaustive-deps

  const isEdge = kinds.includes('edge');
  const create = () => {
    const m: Material = isEdge
      ? { id: uid('el'), name: 'Új élzáró', kind: 'edge', thickness: 2, width: 22, color: '#f2f1ee', texture: 'solid', grain: false, price: 0 }
      : { id: uid('lap'), name: 'Új lapanyag', kind: 'board', thickness: 18, color: '#e8e2d8', texture: 'solid', grain: false, price: 0, sheetLength: 2800, sheetWidth: 2070 };
    setSelId(null);
    setDraft(m);
    setError(null);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Hiba történt.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lib-body">
      <div className="lib-list">
        <div className="lib-list-head">
          <input placeholder="Keresés" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={create}>
            <Icon.plus /> Új
          </button>
        </div>
        <ul>
          {list.map((m) => (
            <li key={m.id}>
              <button className={m.id === (draft?.id ?? selId) ? 'on' : ''} onClick={() => setSelId(m.id)}>
                <Swatch m={m} />
                <span className="lib-item-text">
                  <span>{m.name}</span>
                  <small className="muted">
                    {m.thickness} mm{m.price ? ` · ${fmtFt(m.price)}/${isEdge ? 'fm' : 'm²'}` : ''}
                    {usage.get(m.id) ? ` · ${usage.get(m.id)} korpusz` : ''}
                  </small>
                </span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="muted small pad">Nincs találat.</li>}
        </ul>
      </div>
      <div className="lib-form">
        {draft ? (
          <MaterialForm
            draft={draft}
            onChange={setDraft}
            isEdge={isEdge}
            usage={usage.get(draft.id) ?? 0}
            busy={busy}
            error={error}
            setError={setError}
            onSave={() =>
              run(async () => {
                await save(draft);
                setSelId(draft.id);
              })
            }
            onDelete={() =>
              run(async () => {
                const n = usage.get(draft.id) ?? 0;
                if (!confirm(n ? `Ezt az anyagot ${n} korpusz használja a megnyitott tervben. Biztosan törlöd a könyvtárból?` : `Törlöd: ${draft.name}?`)) return;
                await remove(draft.id);
                setSelId(null);
                setDraft(null);
              })
            }
          />
        ) : (
          <p className="muted pad">Válassz egy tételt, vagy vegyél fel újat.</p>
        )}
      </div>
    </div>
  );
}

function MaterialForm({
  draft,
  onChange,
  isEdge,
  usage,
  busy,
  error,
  setError,
  onSave,
  onDelete,
}: {
  draft: Material;
  onChange: (m: Material) => void;
  isEdge: boolean;
  usage: number;
  busy: boolean;
  error: string | null;
  setError: (e: string | null) => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const source = useStore((s) => s.librarySource);
  const exists = useStore((s) => s.materials.some((m) => m.id === draft.id));
  const set = (patch: Partial<Material>) => onChange({ ...draft, ...patch });
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const img = await prepareTextureImage(file);
      const url = source === 'server' ? await libraryApi.uploadTexture(img.blob) : img.dataUrl;
      set({ texture: 'photo', textureUrl: url, textureSize: draft.textureSize || 600 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'A kép feltöltése nem sikerült.');
    } finally {
      setUploading(false);
    }
  };

  const textureOptions: { value: TextureKind; label: string }[] = [
    { value: 'solid', label: 'Egyszínű' },
    { value: 'wood', label: 'Fa' },
    ...(isEdge ? [] : [{ value: 'stone' as TextureKind, label: 'Kő/beton' }, { value: 'photo' as TextureKind, label: 'Fotó' }]),
  ];

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="lib-form-head">
        <Swatch m={draft} large />
        <div className="grow">
          <label className="field">
            <span className="field-label">Megnevezés</span>
            <input value={draft.name} onChange={(e) => set({ name: e.target.value })} required />
          </label>
        </div>
      </div>
      <div className="grid3">
        <label className="field">
          <span className="field-label">Cikkszám</span>
          <input value={draft.code ?? ''} onChange={(e) => set({ code: e.target.value })} />
        </label>
        {!isEdge && (
          <SelectField<MaterialKind>
            label="Típus"
            value={draft.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { value: 'board', label: 'Lapanyag' },
              { value: 'back', label: 'Hátfal (HDF)' },
            ]}
          />
        )}
        <NumberField label="Vastagság" value={draft.thickness} min={0.1} max={100} step={0.1} onChange={(v) => set({ thickness: v! })} />
        {isEdge && <NumberField label="Szélesség" value={draft.width ?? 22} min={5} max={100} onChange={(v) => set({ width: v! })} />}
      </div>
      <div className="grid3">
        <NumberField label={isEdge ? 'Ár (Ft/fm)' : 'Ár (Ft/m²)'} unit="Ft" value={draft.price ?? 0} min={0} onChange={(v) => set({ price: v ?? 0 })} />
        {!isEdge && (
          <>
            <NumberField label="Tábla hossza" value={draft.sheetLength ?? 2800} min={100} onChange={(v) => set({ sheetLength: v! })} />
            <NumberField label="Tábla szélessége" value={draft.sheetWidth ?? 2070} min={100} onChange={(v) => set({ sheetWidth: v! })} />
          </>
        )}
      </div>

      <div className="field">
        <span className="field-label">Megjelenés</span>
        <div className="appearance">
          <div style={{ width: 190 }}>
            <ColorField value={draft.color} swatches={JOINERY_SWATCHES} onChange={(v) => v && set({ color: v })} />
          </div>
          <Segmented value={draft.texture} onChange={(texture) => set({ texture })} options={textureOptions} />
        </div>
      </div>
      {draft.texture === 'photo' && (
        <div className="grid2">
          <label className="field">
            <span className="field-label">Textúrakép</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = '';
              }}
            />
          </label>
          <NumberField label="A kép szélessége a valóságban" value={draft.textureSize ?? 600} min={50} max={5000} onChange={(v) => set({ textureSize: v! })} />
          {uploading && <span className="muted small">Feltöltés…</span>}
          {!draft.textureUrl && !uploading && <span className="muted small">Tölts fel egy fotót a lapról (pl. a gyártó mintaképét).</span>}
        </div>
      )}
      {!isEdge && (
        <label className="check">
          <input type="checkbox" checked={draft.grain} onChange={(e) => set({ grain: e.target.checked })} />
          <span>Erezetes (szabáskor nem forgatható)</span>
        </label>
      )}
      <div className="grid2">
        <label className="field">
          <span className="field-label">Beszállító</span>
          <input value={draft.supplier ?? ''} onChange={(e) => set({ supplier: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">Megjegyzés</span>
          <input value={draft.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
        </label>
      </div>
      {error && <div className="warning">{error}</div>}
      <div className="form-actions">
        {exists && (
          <button type="button" className="btn ghost danger-text" onClick={onDelete} disabled={busy}>
            <Icon.trash /> Törlés
          </button>
        )}
        {usage > 0 && <span className="muted small">{usage} korpusz használja</span>}
        <span className="grow" />
        <button className="btn primary" disabled={busy || uploading}>
          {busy ? 'Mentés…' : 'Mentés'}
        </button>
      </div>
    </form>
  );
}

const swatchCache = new Map<string, string>();
function Swatch({ m, large }: { m: Material; large?: boolean }) {
  let bg: string;
  if (m.texture === 'photo' && m.textureUrl) {
    bg = `url("${m.textureUrl}") center/cover`;
  } else {
    const key = `${m.id}|${m.color}|${m.texture}`;
    let url = swatchCache.get(key);
    if (!url) {
      const canvas = baseTexture(m).image as HTMLCanvasElement;
      url = canvas.toDataURL('image/jpeg', 0.7);
      swatchCache.set(key, url);
    }
    bg = `url("${url}") center/cover`;
  }
  return <span className={`swatch ${large ? 'large' : ''} ${m.kind === 'edge' ? 'edge' : ''}`} style={{ background: bg }} />;
}

function fmtFt(v: number): string {
  return `${Math.round(v).toLocaleString('hu-HU')} Ft`;
}

/* ------------------------------------------------------------------ */
/* Vasalatok                                                          */
/* ------------------------------------------------------------------ */

function HardwareTab() {
  const hardware = useStore((s) => s.hardware);
  const save = useStore((s) => s.saveHardware);
  const remove = useStore((s) => s.deleteHardware);
  const source = useStore((s) => s.librarySource);
  const usage = useUsage();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<HardwareCategory | 'all'>('all');
  const [selId, setSelId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Hardware | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  const list = hardware.filter(
    (h) => !h.orphan && (cat === 'all' || h.category === cat) && h.name.toLowerCase().includes(q.toLowerCase()),
  );

  useEffect(() => {
    if (selId === null) return;
    const h = hardware.find((x) => x.id === selId);
    setDraft(h ? { ...h, drilling: h.drilling ? h.drilling.map((d) => ({ ...d })) : [] } : null);
    setError(null);
  }, [selId]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Hiba történt.');
    } finally {
      setBusy(false);
    }
  };

  if (importing) return <CrmImport onDone={() => setImporting(false)} />;

  return (
    <div className="lib-body">
      <div className="lib-list">
        <div className="lib-list-head">
          <input placeholder="Keresés" value={q} onChange={(e) => setQ(e.target.value)} />
          <button
            className="btn"
            onClick={() => {
              setSelId(null);
              setDraft({ id: uid('hw'), name: 'Új vasalat', category: cat === 'all' ? 'other' : cat, unit: 'db', price: 0, drilling: [] });
            }}
          >
            <Icon.plus /> Új
          </button>
        </div>
        <div className="cat-filter">
          <button className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>
            Mind
          </button>
          {HARDWARE_CATEGORIES.map((c) => (
            <button key={c.value} className={cat === c.value ? 'on' : ''} onClick={() => setCat(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
        <ul>
          {list.map((h) => (
            <li key={h.id}>
              <button className={h.id === (draft?.id ?? selId) ? 'on' : ''} onClick={() => setSelId(h.id)}>
                <span className="hw-badge">{HARDWARE_CATEGORIES.find((c) => c.value === h.category)?.label}</span>
                <span className="lib-item-text">
                  <span>
                    {h.name} {h.isDefault && <small className="default-tag">alap</small>}
                  </span>
                  <small className="muted">
                    {h.price ? `${fmtFt(h.price)}/${h.unit}` : h.unit}
                    {usage.get(h.id) ? ` · ${usage.get(h.id)} korpusz` : ''}
                  </small>
                </span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="muted small pad">Nincs találat.</li>}
        </ul>
        {source === 'server' && (
          <button className="btn ghost full" onClick={() => setImporting(true)}>
            <Icon.download /> Átvétel a CRM szerelvénytárából
          </button>
        )}
      </div>
      <div className="lib-form">
        {draft ? (
          <HardwareForm
            draft={draft}
            onChange={setDraft}
            usage={usage.get(draft.id) ?? 0}
            busy={busy}
            error={error}
            onSave={() =>
              run(async () => {
                await save(draft);
                setSelId(draft.id);
              })
            }
            onDelete={() =>
              run(async () => {
                const n = usage.get(draft.id) ?? 0;
                if (!confirm(n ? `Ezt a vasalatot ${n} korpusz használja a megnyitott tervben. Biztosan törlöd?` : `Törlöd: ${draft.name}?`)) return;
                await remove(draft.id);
                setSelId(null);
                setDraft(null);
              })
            }
          />
        ) : (
          <p className="muted pad">Válassz egy vasalatot, vagy vegyél fel újat.</p>
        )}
      </div>
    </div>
  );
}

function HardwareForm({
  draft,
  onChange,
  usage,
  busy,
  error,
  onSave,
  onDelete,
}: {
  draft: Hardware;
  onChange: (h: Hardware) => void;
  usage: number;
  busy: boolean;
  error: string | null;
  onSave: () => void;
  onDelete: () => void;
}) {
  const exists = useStore((s) => s.hardware.some((h) => h.id === draft.id));
  const set = (patch: Partial<Hardware>) => onChange({ ...draft, ...patch });
  const holes = draft.drilling ?? [];
  const setHole = (i: number, patch: Partial<Hole>) => set({ drilling: holes.map((h, j) => (j === i ? { ...h, ...patch } : h)) });
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <label className="field">
        <span className="field-label">Megnevezés</span>
        <input value={draft.name} onChange={(e) => set({ name: e.target.value })} required />
      </label>
      <div className="grid3">
        <SelectField<HardwareCategory>
          label="Kategória"
          value={draft.category}
          onChange={(category) => set({ category })}
          options={HARDWARE_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
        />
        <label className="field">
          <span className="field-label">Cikkszám</span>
          <input value={draft.code ?? ''} onChange={(e) => set({ code: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">Gyártó</span>
          <input value={draft.manufacturer ?? ''} onChange={(e) => set({ manufacturer: e.target.value })} />
        </label>
      </div>
      <div className="grid3">
        <NumberField label="Ár" unit="Ft" value={draft.price ?? 0} min={0} onChange={(v) => set({ price: v ?? 0 })} />
        <label className="field">
          <span className="field-label">Egység</span>
          <input value={draft.unit} onChange={(e) => set({ unit: e.target.value })} />
        </label>
        {draft.category === 'slide' && <NumberField label="Csúszó hossza" value={draft.length ?? 500} min={150} max={900} onChange={(v) => set({ length: v! })} />}
      </div>
      {draft.category !== 'other' && (
        <label className="check">
          <input type="checkbox" checked={!!draft.isDefault} onChange={(e) => set({ isDefault: e.target.checked })} />
          <span>Alapértelmezett az új korpuszoknál ({HARDWARE_CATEGORIES.find((c) => c.value === draft.category)?.label.toLowerCase()})</span>
        </label>
      )}

      <div className="field">
        <span className="field-label">Furatkép (a CNC-kimenethez, a vasalat saját nullpontjától)</span>
        <div className="drilling">
          <div className="holes">
            {holes.length > 0 && (
              <div className="hole-row head">
                <span>X</span>
                <span>Y</span>
                <span>Ø</span>
                <span>Mélység</span>
                <span />
              </div>
            )}
            {holes.map((h, i) => (
              <div className="hole-row" key={i}>
                <NumberField value={h.x} step={0.1} unit="" onChange={(v) => setHole(i, { x: v ?? 0 })} />
                <NumberField value={h.y} step={0.1} unit="" onChange={(v) => setHole(i, { y: v ?? 0 })} />
                <NumberField value={h.d} min={1} step={0.1} unit="" onChange={(v) => setHole(i, { d: v! })} />
                <NumberField value={h.depth} min={0.5} step={0.1} unit="" onChange={(v) => setHole(i, { depth: v! })} />
                <button type="button" className="icon-btn" onClick={() => set({ drilling: holes.filter((_, j) => j !== i) })} aria-label="Furat törlése">
                  <Icon.x />
                </button>
              </div>
            ))}
            <button type="button" className="btn ghost" onClick={() => set({ drilling: [...holes, { x: 0, y: 0, d: 5, depth: 10 }] })}>
              <Icon.plus /> Furat
            </button>
          </div>
          <DrillPreview holes={holes} />
        </div>
      </div>

      <label className="field">
        <span className="field-label">Megjegyzés</span>
        <input value={draft.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
      </label>
      {draft.crmFittingId ? <p className="muted small">A CRM szerelvénytárából átvéve (#{draft.crmFittingId}).</p> : null}
      {error && <div className="warning">{error}</div>}
      <div className="form-actions">
        {exists && (
          <button type="button" className="btn ghost danger-text" onClick={onDelete} disabled={busy}>
            <Icon.trash /> Törlés
          </button>
        )}
        {usage > 0 && <span className="muted small">{usage} korpusz használja</span>}
        <span className="grow" />
        <button className="btn primary" disabled={busy}>
          {busy ? 'Mentés…' : 'Mentés'}
        </button>
      </div>
    </form>
  );
}

/** A furatkép rajza, méretarányosan. */
function DrillPreview({ holes }: { holes: Hole[] }) {
  if (!holes.length) return <div className="drill-preview empty muted small">Nincs furat</div>;
  const xs = holes.flatMap((h) => [h.x - h.d / 2, h.x + h.d / 2]);
  const ys = holes.flatMap((h) => [h.y - h.d / 2, h.y + h.d / 2]);
  const minX = Math.min(0, ...xs) - 8;
  const maxX = Math.max(0, ...xs) + 8;
  const minY = Math.min(0, ...ys) - 8;
  const maxY = Math.max(0, ...ys) + 8;
  const w = maxX - minX;
  const h = maxY - minY;
  return (
    <svg className="drill-preview" viewBox={`${minX} ${-maxY} ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
      <line x1={minX} y1={0} x2={maxX} y2={0} className="axis" />
      <line x1={0} y1={-maxY} x2={0} y2={-minY} className="axis" />
      {holes.map((o, i) => (
        <g key={i}>
          <circle cx={o.x} cy={-o.y} r={o.d / 2} className="hole" />
          <circle cx={o.x} cy={-o.y} r={Math.min(0.8, o.d / 4)} className="hole-center" />
        </g>
      ))}
    </svg>
  );
}

/** A CRM szerelvénytárának tételei: a kijelöltek bekerülnek a könyvtárba. */
function CrmImport({ onDone }: { onDone: () => void }) {
  const hardware = useStore((s) => s.hardware);
  const save = useStore((s) => s.saveHardware);
  const [items, setItems] = useState<CrmFitting[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const imported = new Set(hardware.map((h) => h.crmFittingId).filter(Boolean) as number[]);

  useEffect(() => {
    libraryApi
      .crmFittings()
      .then((r) => setItems(r.fittings))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Nem sikerült lekérni.'));
  }, []);

  const doImport = async () => {
    if (!items) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of items.filter((x) => checked.has(x.id))) {
        await save({ id: uid('hw'), name: f.name, unit: f.unit || 'db', category: guessCategory(`${f.type_name} ${f.name}`), price: 0, crmFittingId: f.id, drilling: [] });
      }
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Az átvétel nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="crm-import">
      <p className="muted small">
        A kijelölt tételek bekerülnek a tervező könyvtárába (a CRM-ben nem változik semmi). Utána érdemes beírni az árat és a furatképet.
      </p>
      {error && <div className="warning">{error}</div>}
      {!items && !error && <p className="muted">Betöltés…</p>}
      {items && (
        <ul className="crm-list">
          {items.map((f) => (
            <li key={f.id}>
              <label className={imported.has(f.id) ? 'muted' : ''}>
                <input
                  type="checkbox"
                  disabled={imported.has(f.id)}
                  checked={checked.has(f.id) || imported.has(f.id)}
                  onChange={(e) => {
                    const n = new Set(checked);
                    if (e.target.checked) n.add(f.id);
                    else n.delete(f.id);
                    setChecked(n);
                  }}
                />
                <span>{f.name}</span>
                <small className="muted">
                  {f.type_name}
                  {imported.has(f.id) ? ' · már a könyvtárban' : ''}
                </small>
              </label>
            </li>
          ))}
          {items.length === 0 && <li className="muted">A CRM szerelvénytára üres.</li>}
        </ul>
      )}
      <div className="form-actions">
        <button className="btn ghost" onClick={onDone}>
          Mégse
        </button>
        <span className="grow" />
        <button className="btn primary" disabled={busy || checked.size === 0} onClick={doImport}>
          {busy ? 'Átvétel…' : `${checked.size} tétel átvétele`}
        </button>
      </div>
    </div>
  );
}

export function guessCategory(text: string): HardwareCategory {
  const t = text.toLowerCase();
  if (/pánt|zsanér/.test(t)) return 'hinge';
  if (/csúszó|sín|fiókrendszer|tandem|tandembox|legrabox/.test(t)) return 'slide';
  if (/polctartó/.test(t)) return 'shelf-support';
  if (/fogantyú|fogó|gomb/.test(t)) return 'handle';
  if (/láb\b|lábazat|szintező/.test(t)) return 'leg';
  if (/excenter|konfirmát|tipli|összekötő|csavar|minifix/.test(t)) return 'connector';
  return 'other';
}
