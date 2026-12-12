import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { materialById, uid } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import { cutoutPoints, isShaped, nearestEdge, outlineFor, panelPlane, rectOutline, shapeWarnings } from '../model/shape';
import type { Cutout, Panel, PanelShape } from '../model/types';
import { shapedPanelGeometry } from '../three/shapeGeometry';
import { useStore } from '../store';
import { Icon } from './icons';

type Sel = { kind: 'pt'; i: number } | { kind: 'cut'; id: string } | null;
type Drag = { kind: 'pt'; i: number } | { kind: 'cut'; id: string; dx: number; dy: number } | null;

const VIEW_W = 640;
const VIEW_H = 470;
const PAD = 46;

const CUT_LABEL: Record<Cutout['type'], string> = { rect: 'Kivágás', circle: 'Kör', rrect: 'Kivágás R' };

/**
 * Lapalak-szerkesztő: a lap körvonalának pontjai (hozzáadás, törlés, húzás) és kivágások
 * (szögletes, kör, lekerekített). Méretarányos rajz élő méretvonalakkal és 3D előnézettel.
 */
export function ShapeEditor() {
  const ed = useStore((s) => s.shapeEditor);
  const open = useStore((s) => s.openShapeEditor);
  const setPanelShape = useStore((s) => s.setPanelShape);
  const cab = useStore((s) => s.project.cabinets.find((c) => c.id === ed?.cabinetId));
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const panels = useMemo(() => (cab ? buildCabinet(cab, materials, hardware).panels : []), [cab, materials, hardware]);
  const key = ed?.key === '*' ? (panels.find((p) => p.role === 'door') ?? panels[0])?.key : ed?.key;
  const panel = panels.find((p) => p.key === key);
  if (!ed || !cab || !panel) return null;
  return (
    <ShapeEditorBody
      key={panel.key}
      panel={panel}
      panels={panels}
      color={materialById(materials, panel.materialId).color}
      onPick={(k) => open(cab.id, k)}
      onClose={() => open(cab.id, null)}
      onSave={(shape) => setPanelShape(cab.id, panel.key, shape)}
    />
  );
}

function ShapeEditorBody({
  panel,
  panels,
  color,
  onPick,
  onClose,
  onSave,
}: {
  panel: Panel;
  panels: Panel[];
  color: string;
  onPick: (key: string) => void;
  onClose: () => void;
  onSave: (s: PanelShape | null) => void;
}) {
  const pl = panelPlane(panel.size);
  const { U, V } = pl;
  const [outline, setOutline] = useState<[number, number][]>(() => outlineFor(panel.shape, U, V));
  const [custom, setCustom] = useState(!!panel.shape?.outline);
  const [cuts, setCuts] = useState<Cutout[]>(() => panel.shape?.cutouts.map((c) => ({ ...c })) ?? []);
  const [sel, setSel] = useState<Sel>(null);
  const [addMode, setAddMode] = useState(false);
  const [ghost, setGhost] = useState<[number, number] | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const k = Math.min((VIEW_W - 2 * PAD) / U, (VIEW_H - 2 * PAD) / V);
  const ox = (VIEW_W - U * k) / 2;
  const oy = (VIEW_H - V * k) / 2;
  const sx = (u: number) => ox + u * k;
  const sy = (v: number) => oy + (V - v) * k;

  const draft: PanelShape = { baseU: U, baseV: V, outline: custom ? outline : null, cutouts: cuts };
  const warnings = shapeWarnings(draft, U, V);
  const dirty = JSON.stringify(draft) !== JSON.stringify(panel.shape ?? { baseU: U, baseV: V, outline: null, cutouts: [] });

  const toMM = (e: { clientX: number; clientY: number }): [number, number] => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return [(p.x - ox) / k, V - (p.y - oy) / k];
  };
  const snap = (v: number, fine: boolean) => (fine ? Math.round(v) : Math.round(v / 5) * 5);

  const selCut = sel?.kind === 'cut' ? cuts.find((c) => c.id === sel.id) : undefined;
  const selPt = sel?.kind === 'pt' ? outline[sel.i] : undefined;

  const addPoint = (at?: [number, number]) => {
    const target = at ?? (() => {
      // Gombnyomásra: a kijelölt pont utáni (vagy a leghosszabb) szakasz felezőpontja.
      let i = sel?.kind === 'pt' ? sel.i : -1;
      if (i < 0) {
        let best = 0;
        outline.forEach((p, j) => {
          const q = outline[(j + 1) % outline.length];
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l > best) {
            best = l;
            i = j;
          }
        });
      }
      const a = outline[i];
      const b = outline[(i + 1) % outline.length];
      return [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)] as [number, number];
    })();
    const ne = nearestEdge(outline, target[0], target[1]);
    const next = [...outline];
    next.splice(ne.index, 0, [Math.round(ne.point[0]), Math.round(ne.point[1])]);
    setOutline(next);
    setCustom(true);
    setSel({ kind: 'pt', i: ne.index });
  };
  const deletePoint = () => {
    if (sel?.kind !== 'pt' || outline.length <= 3) return;
    setOutline(outline.filter((_, j) => j !== sel.i));
    setCustom(true);
    setSel(null);
  };
  const addCut = (type: Cutout['type']) => {
    const w = type === 'circle' ? Math.min(60, U / 3, V / 3) : Math.min(120, U / 2);
    const h = type === 'circle' ? w : Math.min(60, V / 3);
    const c: Cutout = { id: uid(), type, x: Math.round(U / 2), y: Math.round(V / 2), w: Math.round(w), h: Math.round(h), r: type === 'rrect' ? 10 : 0 };
    setCuts([...cuts, c]);
    setSel({ kind: 'cut', id: c.id });
    setAddMode(false);
  };
  const patchCut = (id: string, patch: Partial<Cutout>) => setCuts(cuts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const removeSel = () => {
    if (sel?.kind === 'cut') {
      setCuts(cuts.filter((c) => c.id !== sel.id));
      setSel(null);
    } else deletePoint();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT') return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (addMode) setAddMode(false);
        else onClose();
      }
      if (e.key === 'Delete' || e.key === 'Backspace') removeSel();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const onMove = (e: React.PointerEvent) => {
    const [u, v] = toMM(e);
    if (drag?.kind === 'pt') {
      const nx = Math.max(0, Math.min(U, snap(u, !e.shiftKey)));
      const ny = Math.max(0, Math.min(V, snap(v, !e.shiftKey)));
      setOutline(outline.map((p, j) => (j === drag.i ? [nx, ny] : p)));
      setCustom(true);
    } else if (drag?.kind === 'cut') {
      patchCut(drag.id, { x: snap(u - drag.dx, !e.shiftKey), y: snap(v - drag.dy, !e.shiftKey) });
    } else if (addMode) {
      const ne = nearestEdge(outline, u, v);
      setGhost(ne.dist * k < 30 ? ne.point : null);
    }
  };
  const onBgDown = (e: React.PointerEvent) => {
    if (addMode && ghost) {
      addPoint(ghost);
      setGhost(null);
      return;
    }
    if (e.target === svgRef.current) setSel(null);
  };

  const previewPanel: Panel = useMemo(() => ({ ...panel, shape: draft }), [panel, JSON.stringify(draft)]); // eslint-disable-line react-hooks/exhaustive-deps

  const previewGeo = useMemo(() => shapedPanelGeometry(previewPanel), [previewPanel]);

  // Kijelölt kivágás: távolság a lap széleitől (méretvonalak).
  const cutDims = selCut
    ? (() => {
        const hw = selCut.w / 2;
        const hh = (selCut.type === 'circle' ? selCut.w : selCut.h) / 2;
        return { l: selCut.x - hw, r: U - selCut.x - hw, b: selCut.y - hh, t: V - selCut.y - hh, hw, hh };
      })()
    : null;

  const groups = useMemo(() => {
    const seen = new Set<string>();
    return panels.filter((p) => {
      const id = `${p.name}|${Math.round(p.length)}|${Math.round(p.width)}|${p.key.split(':')[1]}`;
      if (seen.has(id) && !isShaped(p.shape)) return false;
      seen.add(id);
      return true;
    });
  }, [panels]);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal shape-modal" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>
            Lapalak-szerkesztő <span className="muted">· {panel.name}</span>
          </h2>
          <span className="shape-size">
            {Math.round(U)} × {Math.round(V)} × {Math.round(pl.T)} mm
          </span>
          <button className="icon-btn" onClick={onClose}>
            <Icon.x />
          </button>
        </header>

        <div className="shape-grid">
          <aside className="shape-list">
            <span className="field-label">A szekrény lapjai</span>
            <ul>
              {groups.map((p) => (
                <li key={p.key}>
                  <button className={p.key === panel.key ? 'on' : ''} onClick={() => onPick(p.key)}>
                    <b>{p.name}</b>
                    <small>
                      {Math.round(p.length)} × {Math.round(p.width)}
                      {isShaped(p.shape) && <span className="shape-badge">alakos</span>}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <section className="shape-main">
            <div className="shape-toolbar">
              <button className={`btn ${addMode ? 'primary' : ''}`} onClick={() => setAddMode(!addMode)} title="Kattints a körvonal egy pontjára az új pont beszúrásához">
                <Icon.plus /> Pont hozzáadása
              </button>
              <button className="btn" disabled={sel?.kind !== 'pt' || outline.length <= 3} onClick={deletePoint} title="A kijelölt pont törlése (Delete)">
                − Pont törlése
              </button>
              <span className="tb-sep" />
              <button className="btn" onClick={() => addCut('rect')} title="Szögletes kivágás">
                <svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="4" width="12" height="8" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg> Kivágás
              </button>
              <button className="btn" onClick={() => addCut('circle')} title="Kör alakú kivágás / furat">
                <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg> Kör
              </button>
              <button className="btn" onClick={() => addCut('rrect')} title="Lekerekített sarkú kivágás">
                <svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg> Kivágás R
              </button>
              <span className="spacer" />
              <button
                className="btn ghost"
                disabled={!custom && cuts.length === 0}
                onClick={() => {
                  setOutline(rectOutline(U, V));
                  setCustom(false);
                  setCuts([]);
                  setSel(null);
                }}
                title="Vissza a sima téglalapra"
              >
                <Icon.eraser /> Alaphelyzet
              </button>
            </div>

            <svg
              ref={svgRef}
              className={`shape-canvas ${addMode ? 'adding' : ''}`}
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              onPointerMove={onMove}
              onPointerUp={() => setDrag(null)}
              onPointerLeave={() => {
                setDrag(null);
                setGhost(null);
              }}
              onPointerDown={onBgDown}
            >
              <defs>
                <pattern id="shape-grid" width={Math.max(6, 50 * k)} height={Math.max(6, 50 * k)} patternUnits="userSpaceOnUse" x={ox} y={oy + V * k}>
                  <path d={`M ${Math.max(6, 50 * k)} 0 L 0 0 0 ${Math.max(6, 50 * k)}`} fill="none" stroke="#ece7df" strokeWidth="1" />
                </pattern>
              </defs>
              <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#shape-grid)" pointerEvents="none" />
              {/* eredeti téglalap halványan */}
              <rect x={sx(0)} y={sy(V)} width={U * k} height={V * k} fill="none" stroke="#cbd5e1" strokeDasharray="4 4" pointerEvents="none" />
              {/* a lap, kivágásokkal (evenodd) */}
              <path
                d={
                  'M' +
                  outline.map(([u, v]) => `${sx(u)},${sy(v)}`).join('L') +
                  'Z' +
                  cuts.map((c) => 'M' + cutoutPoints(c).map(([u, v]) => `${sx(u)},${sy(v)}`).join('L') + 'Z').join('')
                }
                fillRule="evenodd"
                fill={color}
                fillOpacity={0.55}
                stroke="#1f1b17"
                strokeWidth={1.5}
                pointerEvents="none"
              />
              {/* befoglaló méretek */}
              <Dim x1={sx(0)} y1={sy(0) + 22} x2={sx(U)} y2={sy(0) + 22} label={`${Math.round(U)} · ${pl.uLabel}`} />
              <Dim x1={sx(0) - 22} y1={sy(0)} x2={sx(0) - 22} y2={sy(V)} label={`${Math.round(V)}`} vertical />

              {/* kivágások: húzható */}
              {cuts.map((c) => {
                const on = sel?.kind === 'cut' && sel.id === c.id;
                return (
                  <path
                    key={c.id}
                    d={'M' + cutoutPoints(c).map(([u, v]) => `${sx(u)},${sy(v)}`).join('L') + 'Z'}
                    fill={on ? 'rgba(249,115,22,0.18)' : 'rgba(255,255,255,0.001)'}
                    stroke={on ? '#c2410c' : '#1f1b17'}
                    strokeWidth={on ? 2.2 : 1.4}
                    style={{ cursor: 'move' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const [u, v] = toMM(e);
                      setSel({ kind: 'cut', id: c.id });
                      setDrag({ kind: 'cut', id: c.id, dx: u - c.x, dy: v - c.y });
                      (e.target as Element).setPointerCapture?.(e.pointerId);
                    }}
                  />
                );
              })}

              {/* kijelölt kivágás távolságai a lap széleitől */}
              {selCut && cutDims && (
                <g pointerEvents="none">
                  <Dim x1={sx(0)} y1={sy(selCut.y)} x2={sx(selCut.x - cutDims.hw)} y2={sy(selCut.y)} label={`${Math.round(cutDims.l)}`} accent />
                  <Dim x1={sx(selCut.x + cutDims.hw)} y1={sy(selCut.y)} x2={sx(U)} y2={sy(selCut.y)} label={`${Math.round(cutDims.r)}`} accent />
                  <Dim x1={sx(selCut.x)} y1={sy(0)} x2={sx(selCut.x)} y2={sy(selCut.y - cutDims.hh)} label={`${Math.round(cutDims.b)}`} vertical accent />
                  <Dim x1={sx(selCut.x)} y1={sy(selCut.y + cutDims.hh)} x2={sx(selCut.x)} y2={sy(V)} label={`${Math.round(cutDims.t)}`} vertical accent />
                </g>
              )}

              {/* körvonal pontjai */}
              {outline.map(([u, v], i) => {
                const on = sel?.kind === 'pt' && sel.i === i;
                return (
                  <g key={i}>
                    <circle
                      cx={sx(u)}
                      cy={sy(v)}
                      r={on ? 7 : 5.5}
                      fill={on ? '#c2410c' : '#fff'}
                      stroke="#c2410c"
                      strokeWidth={2}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSel({ kind: 'pt', i });
                        setDrag({ kind: 'pt', i });
                        (e.target as Element).setPointerCapture?.(e.pointerId);
                      }}
                    />
                    {on && (
                      <text x={sx(u) + 10} y={sy(v) - 10} className="shape-pt-label">
                        {Math.round(u)} ; {Math.round(v)}
                      </text>
                    )}
                  </g>
                );
              })}
              {addMode && ghost && <circle cx={sx(ghost[0])} cy={sy(ghost[1])} r={6} fill="#16a34a" fillOpacity={0.8} pointerEvents="none" />}
            </svg>
            <p className="muted small shape-help">
              {addMode
                ? 'Pont hozzáadása: vidd az egeret a körvonalhoz (zöld pont), majd kattints. Esc: kilépés.'
                : 'Húzd a pontokat és a kivágásokat; 1 mm-es lépés, Shift-tel 5 mm. Delete: a kijelölt elem törlése.'}
            </p>
          </section>

          <aside className="shape-side">
            <div className="shape-3d">
              <Canvas orthographic dpr={[1, 2]} camera={{ zoom: 190000 / Math.max(U, V, 1), position: [1.5, 1.2, 2.5], near: -100, far: 100 }}>
                <ambientLight intensity={0.8} />
                <directionalLight position={[2, 3, 4]} intensity={1.4} />
                <mesh geometry={previewGeo}>
                  <meshStandardMaterial color={color} roughness={0.6} />
                </mesh>
                <OrbitControls makeDefault enablePan={false} />
              </Canvas>
              <span className="shape-3d-label">Élő 3D előnézet · forgasd egérrel</span>
            </div>

            {selCut && (
              <div className="shape-props">
                <span className="field-label">{CUT_LABEL[selCut.type]}</span>
                <div className="grid2">
                  <Num label="Közép X" value={selCut.x} onChange={(v) => patchCut(selCut.id, { x: v })} />
                  <Num label="Közép Y" value={selCut.y} onChange={(v) => patchCut(selCut.id, { y: v })} />
                  <Num label={selCut.type === 'circle' ? 'Átmérő' : 'Szélesség'} value={selCut.w} min={1} onChange={(v) => patchCut(selCut.id, { w: v })} />
                  {selCut.type !== 'circle' && <Num label="Magasság" value={selCut.h} min={1} onChange={(v) => patchCut(selCut.id, { h: v })} />}
                  {selCut.type === 'rrect' && <Num label="Sugár (R)" value={selCut.r} min={0} onChange={(v) => patchCut(selCut.id, { r: v })} />}
                </div>
                <button className="btn danger-ghost" onClick={removeSel}>
                  <Icon.trash /> Kivágás törlése
                </button>
              </div>
            )}
            {selPt && sel?.kind === 'pt' && (
              <div className="shape-props">
                <span className="field-label">{sel.i + 1}. pont</span>
                <div className="grid2">
                  <Num label={`${pl.uLabel} (X)`} value={selPt[0]} onChange={(v) => { setOutline(outline.map((p, j) => (j === sel.i ? [Math.max(0, Math.min(U, v)), p[1]] : p))); setCustom(true); }} />
                  <Num label={`${pl.vLabel} (Y)`} value={selPt[1]} onChange={(v) => { setOutline(outline.map((p, j) => (j === sel.i ? [p[0], Math.max(0, Math.min(V, v))] : p))); setCustom(true); }} />
                </div>
              </div>
            )}
            {!selCut && !selPt && (
              <p className="muted small">Jelölj ki egy pontot vagy kivágást a pontos méretek megadásához.</p>
            )}
            {warnings.length > 0 && (
              <ul className="shape-warn">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </aside>
        </div>

        <div className="form-actions">
          <span className="muted small">A szabásjegyzékben a befoglaló téglalap a szabási méret, a lap „alakos” jelölést kap.</span>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Mégse
          </button>
          <button
            className="btn primary"
            disabled={!dirty}
            onClick={() => {
              onSave(custom || cuts.length ? draft : null);
              onClose();
            }}
          >
            Mentés
          </button>
        </div>
      </div>
    </div>
  );
}

function Dim({ x1, y1, x2, y2, label, vertical, accent }: { x1: number; y1: number; x2: number; y2: number; label: string; vertical?: boolean; accent?: boolean }) {
  if (Math.hypot(x2 - x1, y2 - y1) < 2) return null;
  const c = accent ? '#c2410c' : '#64748b';
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const tk = 5;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={1.2} strokeDasharray={accent ? '4 3' : undefined} />
      {vertical ? (
        <>
          <line x1={x1 - tk} y1={y1} x2={x1 + tk} y2={y1} stroke={c} />
          <line x1={x2 - tk} y1={y2} x2={x2 + tk} y2={y2} stroke={c} />
        </>
      ) : (
        <>
          <line x1={x1} y1={y1 - tk} x2={x1} y2={y1 + tk} stroke={c} />
          <line x1={x2} y1={y2 - tk} x2={x2} y2={y2 + tk} stroke={c} />
        </>
      )}
      <g transform={`translate(${mx},${my}) ${vertical ? 'rotate(-90)' : ''}`}>
        <rect x={-label.length * 3.6 - 6} y={-9} width={label.length * 7.2 + 12} height={18} rx={5} fill={accent ? '#c2410c' : '#1f1b17'} />
        <text x={0} y={4} textAnchor="middle" className="shape-dim-text">
          {label}
        </text>
      </g>
    </g>
  );
}

function Num({ label, value, onChange, min }: { label: string; value: number; onChange: (v: number) => void; min?: number }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        type="number"
        value={Math.round(value * 10) / 10}
        min={min}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(min != null ? Math.max(min, v) : v);
        }}
      />
    </label>
  );
}
