import { BOARD_KINDS, ORIENTS, boardDims, reorient } from '../model/board';
import { materialById } from '../model/defaults';
import type { BoardOrient, BoardSpec, Cabinet } from '../model/types';
import { useStore } from '../store';
import { NumberField, Section, SelectField, SubGroup, TextField } from './controls';
import { Icon } from './icons';

/** Kis ábra: a lap iránya a falhoz képest (a fal szürke, a lap narancs). */
export function OrientThumb({ o, size = 44 }: { o: BoardOrient | string; size?: number }) {
  const wall = <path d="M6 8 L22 2 L38 8 L22 14 Z" fill="#e5e7eb" stroke="#9ca3af" strokeWidth="0.8" />;
  const shapes: Record<string, React.ReactNode> = {
    flat: <path d="M12 22 L26 17 L34 21 L20 26 Z" fill="#f97316" stroke="#9a3412" strokeWidth="0.8" />,
    upright: <path d="M20 12 L28 16 L28 34 L20 30 Z" fill="#f97316" stroke="#9a3412" strokeWidth="0.8" />,
    wall: <path d="M10 12 L26 6 L26 24 L10 30 Z" fill="#f97316" stroke="#9a3412" strokeWidth="0.8" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 44 40" aria-hidden>
      <path d="M2 30 L22 22 L42 30 L22 38 Z" fill="#f3f4f6" stroke="#d1d5db" strokeWidth="0.6" />
      {o !== 'flat' && wall}
      {shapes[o] ?? shapes.flat}
    </svg>
  );
}

/** Élzárás ábra: melyik él kap élzárót (narancs). */
function EdgeThumb({ b }: { b: BoardSpec['banded'] }) {
  return (
    <svg width="40" height="26" viewBox="0 0 40 26" aria-hidden>
      <rect x="4" y="4" width="32" height="18" fill="#f5efe6" stroke="#d1d5db" />
      {b === 'all' && <rect x="4" y="4" width="32" height="18" fill="none" stroke="#f97316" strokeWidth="2.5" />}
      {b === 'front' && <path d="M4 22 H36" stroke="#f97316" strokeWidth="2.5" />}
    </svg>
  );
}

/** A lap fajtája, iránya, méretei, magassága és élzárása: egyszerű és szakértő módban is ez látszik. */
export function BoardEditor({ cab }: { cab: Cabinet }) {
  const update = useStore((s) => s.updateCabinet);
  const materials = useStore((s) => s.materials);
  const b = cab.board!;
  const t = materialById(materials, cab.materials.carcass).thickness;
  const dims = boardDims(b.orient);
  return (
    <div className="board-editor">
      <span className="field-label">Mire kell?</span>
      <div className="board-kinds">
        {BOARD_KINDS.map((k) => {
          const p = k.make();
          return (
            <button
              key={k.key}
              className="board-kind"
              title={k.hint}
              onClick={() => update(cab.id, { name: p.name, width: p.width, height: p.height, depth: p.depth, y: p.y, board: p.board }, `Bútorlap: ${k.label}`)}
            >
              <OrientThumb o={p.board!.orient} size={34} />
              <span>
                <b>{k.label}</b>
                <small>{k.hint}</small>
              </span>
            </button>
          );
        })}
      </div>

      <span className="field-label">Irány</span>
      <div className="orient-cards">
        {ORIENTS.map((o) => (
          <button key={o.key} className={`orient-card ${b.orient === o.key ? 'on' : ''}`} onClick={() => update(cab.id, reorient(cab, o.key, materials), 'Bútorlap iránya')}>
            <OrientThumb o={o.key} />
            <b>{o.label}</b>
            <small>{o.hint}</small>
          </button>
        ))}
      </div>

      <span className="field-label">Méret (mm)</span>
      <div className="grid3">
        {dims.map((d) => (
          <NumberField key={d.key} label={d.label} value={cab[d.key]} min={20} max={3000} onChange={(v) => update(cab.id, { [d.key]: v! }, `${d.label} módosítása`)} />
        ))}
        <label className="field">
          <span className="field-label">Vastagság</span>
          <span className="readonly-val" title="A lap anyagából">
            {t} mm
          </span>
        </label>
      </div>
      <NumberField label="Padlótól (alsó éle)" value={cab.y ?? 0} min={0} max={3000} onChange={(v) => update(cab.id, { y: v! }, 'Magasság a padlótól')} />

      <span className="field-label">Élzárás</span>
      <div className="edge-cards">
        {(
          [
            ['none', 'Nincs'],
            ['front', b.orient === 'wall' ? 'Felső él' : 'Elülső él'],
            ['all', 'Körbe'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} className={`orient-card ${b.banded === v ? 'on' : ''}`} onClick={() => update(cab.id, { board: { ...b, banded: v } }, 'Élzárás')}>
            <EdgeThumb b={v} />
            <b>{l}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Szakértő mód Tulajdonságok panel egy kijelölt bútorlapra. */
export function BoardInspector({ cab }: { cab: Cabinet }) {
  const update = useStore((s) => s.updateCabinet);
  const materials = useStore((s) => s.materials);
  const duplicate = useStore((s) => s.duplicateCabinet);
  const remove = useStore((s) => s.removeCabinet);
  const set = (patch: Partial<Cabinet>) => update(cab.id, patch);
  const boards = materials.filter((m) => m.kind === 'board').map((m) => ({ value: m.id, label: m.name }));
  const edges = [{ value: '', label: 'Nincs élzárás' }, ...materials.filter((m) => m.kind === 'edge').map((m) => ({ value: m.id, label: m.name }))];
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
      <Section title="Bútorlap" icon={<Icon.sheets />} hint="fajta, irány, méret, élzárás">
        <BoardEditor cab={cab} />
      </Section>
      <Section title="Anyag és szín" icon={<Icon.sheets />} hint="lapanyag és élzáró">
        <SubGroup title="Lapanyag">
          <SelectField label="Lap" value={cab.materials.carcass} options={boards} onChange={(v) => set({ materials: { ...cab.materials, carcass: v, front: v } })} />
          <SelectField label="Élzáró" value={cab.materials.edge} options={edges} onChange={(v) => set({ materials: { ...cab.materials, edge: v, frontEdge: v } })} />
        </SubGroup>
      </Section>
      <Section title="Hely a szobában" icon={<Icon.move />} hint="pozíció, forgatás">
        <div className="grid3">
          <NumberField label="X" value={cab.x} onChange={(v) => set({ x: v! })} />
          <NumberField label="Padlótól" value={cab.y ?? 0} min={0} max={3000} onChange={(v) => set({ y: v! })} />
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
    </>
  );
}
