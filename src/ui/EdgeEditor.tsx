import { useMemo } from 'react';
import { buildCabinet } from '../model/geometry';
import { materialById } from '../model/defaults';
import type { Cabinet, Panel, PanelEdgeSide } from '../model/types';
import { useStore } from '../store';

/** A lap négy éle a rajzon: felső/alsó = hossz menti élek, bal/jobb = szélesség menti élek. */
type Pos = 'l0' | 'l1' | 'w0' | 'w1';
const POS: Pos[] = ['l1', 'w1', 'l0', 'w0'];
const SIDE_HU: Record<PanelEdgeSide, string> = { front: 'elöl', back: 'hátul', left: 'bal', right: 'jobb', top: 'felül', bottom: 'alul' };

const sideAt = (p: Panel, pos: Pos): PanelEdgeSide | undefined => {
  const es = p.edgeSides;
  if (!es) return undefined;
  return pos === 'l0' ? es.l[0] : pos === 'l1' ? es.l[1] : pos === 'w0' ? es.w[0] : es.w[1];
};

interface Group {
  id: string;
  name: string;
  panels: Panel[];
  length: number;
  width: number;
}

/**
 * Élzárás laponként: minden lap kis, méretarányos rajza, az élekre kattintva ki-be kapcsolható az élzárás.
 * Az azonos lapok (név + méret) egy sorban vannak, a kattintás mindegyikre érvényes.
 */
export function EdgeEditor({ cab }: { cab: Cabinet }) {
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const setPanelEdges = useStore((s) => s.setPanelEdges);
  const setHover = useStore((s) => s.setEdgeHover);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);

  const groups = useMemo(() => {
    const out: Group[] = [];
    for (const p of geo.panels) {
      if (!p.edgeSides || p.thickness < 8 || p.metal) continue; // vékony hátlap (HDF) nem élzárható
      const id = [p.name, p.role, p.length, p.width, p.thickness, p.materialId].join('|');
      const g = out.find((x) => x.id === id);
      if (g) g.panels.push(p);
      else out.push({ id, name: p.name, panels: [p], length: p.length, width: p.width });
    }
    return out;
  }, [geo.panels]);

  const edgeName = (id?: string) => (id ? materialById(materials, id).name : '');
  const noEdge = !cab.materials.edge && !cab.materials.frontEdge;

  const isOn = (p: Panel, pos: Pos) => {
    const s = sideAt(p, pos);
    return !!s && (p.bandedEdges ?? []).includes(s);
  };
  const apply = (g: Group, f: (p: Panel) => PanelEdgeSide[] | null, label: string) => {
    const edges: Record<string, PanelEdgeSide[] | null> = {};
    for (const p of g.panels) edges[p.key] = f(p);
    setPanelEdges(cab.id, edges, label);
  };
  const toggle = (g: Group, pos: Pos) => {
    const on = isOn(g.panels[0], pos);
    apply(
      g,
      (p) => {
        const cur = new Set(p.bandedEdges ?? []);
        const s = sideAt(p, pos)!;
        if (on) cur.delete(s);
        else cur.add(s);
        return [...cur];
      },
      'Élzárás egy élen',
    );
  };
  const preset = (g: Group, kind: 'all' | 'front' | 'none' | 'reset') =>
    apply(
      g,
      (p) => {
        if (kind === 'reset') return null;
        if (kind === 'none') return [];
        const all = POS.map((x) => sideAt(p, x)!).filter(Boolean);
        if (kind === 'all') return all;
        return all.filter((s) => s === 'front');
      },
      kind === 'reset' ? 'Élzárás alapra' : 'Élzárás',
    );
  const customCount = Object.keys(cab.edges ?? {}).length;

  return (
    <div className="edge-editor">
      <p className="muted small">
        Kattints a lap élére: <span className="ee-key on" /> élzárt, <span className="ee-key" /> nincs élzárva. A narancs pötty a lap elülső éle.
      </p>
      {noEdge && <p className="warn-tag">Ehhez a szekrényhez nincs élzáró anyag választva (Anyagok → Élzáró), ezért nem számol élzárást.</p>}
      {customCount > 0 && (
        <button className="btn" onClick={() => setPanelEdges(cab.id, Object.fromEntries(Object.keys(cab.edges ?? {}).map((k) => [k, null])), 'Élzárás alapra')}>
          Minden lap vissza az alap szabályra ({customCount})
        </button>
      )}
      <div className="ee-list">
        {groups.map((g) => {
          const p = g.panels[0];
          const custom = g.panels.some((x) => x.edgesCustom);
          return (
            <div
              key={g.id}
              className={`ee-row ${custom ? 'custom' : ''}`}
              onMouseEnter={() => setHover({ cabinetId: cab.id, keys: g.panels.map((x) => x.key) })}
              onMouseLeave={() => setHover(null)}
            >
              <EdgeSketch panel={p} isOn={(pos) => isOn(p, pos)} onToggle={(pos) => toggle(g, pos)} />
              <div className="ee-info">
                <div className="ee-name">
                  {g.name}
                  {g.panels.length > 1 && <span className="muted"> × {g.panels.length}</span>}
                  {custom && <span className="ee-badge">kézi</span>}
                </div>
                <div className="muted small">
                  {g.length} × {g.width} mm{p.edgeId && (p.bandedEdges?.length ?? 0) > 0 ? ` · ${edgeName(p.edgeId)}` : ''}
                </div>
                <div className="ee-presets">
                  <button className="mini" onClick={() => preset(g, 'all')} title="Mind a 4 él">
                    Körbe
                  </button>
                  <button className="mini" onClick={() => preset(g, 'front')} title="Csak az elülső él" disabled={!POS.some((x) => sideAt(p, x) === 'front')}>
                    Elöl
                  </button>
                  <button className="mini" onClick={() => preset(g, 'none')} title="Nincs élzárás">
                    Nincs
                  </button>
                  {custom && (
                    <button className="mini" onClick={() => preset(g, 'reset')} title="Vissza a szekrény alap szabályára">
                      Alap
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Méretarányos lap-rajz négy kattintható éllel. */
function EdgeSketch({ panel, isOn, onToggle }: { panel: Panel; isOn: (p: Pos) => boolean; onToggle: (p: Pos) => void }) {
  const W = 112;
  const H = 72;
  const pad = 12;
  const k = Math.min((W - 2 * pad) / panel.length, (H - 2 * pad) / panel.width);
  const w = Math.max(18, panel.length * k);
  const h = Math.max(10, panel.width * k);
  const x0 = (W - w) / 2;
  const y0 = (H - h) / 2;
  const lines: Record<Pos, [number, number, number, number]> = {
    l1: [x0, y0, x0 + w, y0],
    l0: [x0, y0 + h, x0 + w, y0 + h],
    w0: [x0, y0, x0, y0 + h],
    w1: [x0 + w, y0, x0 + w, y0 + h],
  };
  const frontPos = POS.find((p) => sideAt(panel, p) === 'front');
  return (
    <svg className="ee-sketch" viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
      <rect x={x0} y={y0} width={w} height={h} className="ee-face" />
      {POS.map((pos) => {
        const [a, b, c, d] = lines[pos];
        const on = isOn(pos);
        const side = sideAt(panel, pos);
        return (
          <g key={pos} className={`ee-edge ${on ? 'on' : ''}`} onClick={() => onToggle(pos)}>
            <title>{`${side ? SIDE_HU[side] : ''} él – ${on ? 'élzárt (kattints a levételhez)' : 'nincs élzárva (kattints az élzáráshoz)'}`}</title>
            <line x1={a} y1={b} x2={c} y2={d} className="ee-hit" />
            <line x1={a} y1={b} x2={c} y2={d} className="ee-line" />
          </g>
        );
      })}
      {frontPos && (() => {
        const [a, b, c, d] = lines[frontPos];
        const mx = (a + c) / 2;
        const my = (b + d) / 2;
        const dx = frontPos === 'w0' ? -7 : frontPos === 'w1' ? 7 : 0;
        const dy = frontPos === 'l1' ? -7 : frontPos === 'l0' ? 7 : 0;
        return <circle cx={mx + dx} cy={my + dy} r={2.6} className="ee-front" />;
      })()}
    </svg>
  );
}
