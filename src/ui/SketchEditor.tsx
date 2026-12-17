import { useEffect, useMemo, useRef, useState } from 'react';
import { materialById, newCabinet, newZone } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import { PRESETS } from '../model/presets';
import { canDeleteShelf, deleteShelf, listShelves, moveShelf, sameShelf, type ShelfItem, type ShelfRef } from '../model/shelfEdit';
import {
  SKETCH_MIN,
  applyFront,
  cellAt,
  cellFront,
  cellIdsUnder,
  drawBoard,
  mergeCells,
  previewBoard,
  setCellShelves,
  sketchCells,
  type SketchCell,
  type SketchFront,
} from '../model/sketch';
import { findZone } from '../model/zones';
import type { Cabinet, Zone } from '../model/types';
import { Preview } from '../three/Preview';
import { useStore } from '../store';
import { NumberField, Stepper } from './controls';
import { FrontView, geoBounds } from './FrontView';
import { Icon } from './icons';

/**
 * „Rajzold meg elölnézetből”: a szekrény belsejét egy elölnézeti rajzon tervezed meg.
 * - Rajzolás (D): egy rekeszen vízszintesen áthúzva polc, függőlegesen válaszfal lesz, élő méretekkel.
 * - Kijelölés (V): rekeszekre kattintva (Shift: több) jobbra egy kattintással ajtó, bukó vagy fiók tehető rájuk;
 *   egy lapra kattintva az mozgatható, mm-ben állítható vagy törölhető.
 * Jobbra élő 3D előnézet. A „Kész” egyetlen visszavonható lépésként írja be a változást.
 */

type Tool = 'pen' | 'pick' | 'erase';
type Drag =
  | { kind: 'pen'; cell: SketchCell | null; sx: number; sy: number; cx: number; cy: number; px0: number; py0: number; moved: boolean; shift: boolean; dir?: 'h' | 'v' }
  | { kind: 'box'; sx: number; sy: number; cx: number; cy: number; px0: number; py0: number; moved: boolean; shift: boolean }
  | { kind: 'board'; item: ShelfItem; base: Cabinet; moved: boolean };

const FRONTS: { kind: SketchFront; label: string; hint: string }[] = [
  { kind: 'none', label: 'Nyitott', hint: 'front nélkül, polcokkal' },
  { kind: 'door-left', label: 'Ajtó balra', hint: 'a pánt a bal oldalon' },
  { kind: 'door-right', label: 'Ajtó jobbra', hint: 'a pánt a jobb oldalon' },
  { kind: 'door-double', label: 'Két ajtó', hint: 'középen nyílik' },
  { kind: 'flap', label: 'Bukóajtó', hint: 'felfelé nyílik' },
  { kind: 'drawers', label: 'Fiókok', hint: 'egymás fölött' },
  { kind: 'inner-drawers', label: 'Belső fiók', hint: 'ajtó mögött: a közös ajtó megmarad előtte' },
];

/** Kis ikon a front típusához (ugyanaz a jelölés, mint a rajzon). */
function FrontIcon({ kind }: { kind: SketchFront }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' as const };
  return (
    <svg width="34" height="34" viewBox="0 0 34 34">
      <rect x="5" y="4" width="24" height="26" {...s} />
      {kind === 'none' && <path d="M5 13h24M5 21h24" {...s} strokeDasharray="2 2" />}
      {kind === 'door-left' && <path d="M29 4 5 17l24 13" {...s} />}
      {kind === 'door-right' && <path d="M5 4l24 13L5 30" {...s} />}
      {kind === 'door-double' && <path d="M17 4v26M17 4 5 17l12 13M17 4l12 13-12 13" {...s} />}
      {kind === 'flap' && <path d="M5 30 17 4l12 26" {...s} />}
      {kind === 'drawers' && <path d="M5 13h24M5 21.5h24M13 8.5h8M13 17h8M13 25.5h8" {...s} />}
      {kind === 'inner-drawers' && (
        <>
          <path d="M29 4 5 17l24 13" {...s} strokeWidth={1} opacity={0.45} />
          <rect x="9" y="16" width="16" height="6" {...s} strokeDasharray="2 1.5" />
          <rect x="9" y="23.5" width="16" height="5" {...s} strokeDasharray="2 1.5" />
        </>
      )}
    </svg>
  );
}

export function SketchEditor() {
  const sketch = useStore((s) => s.sketch);
  if (!sketch) return null;
  return <SketchDialog key={sketch.cabinetId ?? 'new'} cabinetId={sketch.cabinetId} />;
}

function SketchDialog({ cabinetId }: { cabinetId: string | null }) {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const close = () => useStore.getState().openSketch(false);
  const source = cabinetId ? project.cabinets.find((c) => c.id === cabinetId) : undefined;
  const [draft, setDraftRaw] = useState<Cabinet>(() => source ?? newCabinet({ name: 'Rajzolt bútor', width: 1000, height: 2000, depth: 580, root: newZone() }));
  const [history, setHistory] = useState<Cabinet[]>([]);
  const [future, setFuture] = useState<Cabinet[]>([]);
  const setDraft = (next: Cabinet) => {
    if (next === draft) return;
    setHistory((h) => [...h.slice(-60), draft]);
    setFuture([]);
    setDraftRaw(next);
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setFuture((f) => [draft, ...f]);
    setHistory((h) => h.slice(0, -1));
    setDraftRaw(prev);
  };
  const redo = () => {
    const nxt = future[0];
    if (!nxt) return;
    setHistory((h) => [...h, draft]);
    setFuture((f) => f.slice(1));
    setDraftRaw(nxt);
  };
  const changed = history.length > 0;

  const [tool, setTool] = useState<Tool>('pen');
  const [picked, setPicked] = useState<string[]>([]);
  const [board, setBoard] = useState<ShelfRef | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hideFronts, setHideFronts] = useState(false);
  const [big3d, setBig3d] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const geo = useMemo(() => buildCabinet(draft, materials, hardware), [draft, materials, hardware]);
  const t = materialById(materials, draft.materials.carcass).thickness;
  const cells = useMemo(() => sketchCells(draft.root, geo.zones), [draft.root, geo.zones]);
  const boards = useMemo(() => listShelves(draft.root, geo.zones, t).filter((b) => b.ref.kind === 'seam'), [draft.root, geo.zones, t]);
  const b = geoBounds(geo);
  const scale = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 600; // mm képernyőpixelenként, nagyjából
  const fs = Math.max(22, scale * 13);

  // Ha a fa megváltozik, a kijelölésből kiesnek a már nem létező cellák.
  const validPicked = picked.filter((id) => cells.some((c) => c.zoneId === id));
  const boardItem = board ? boards.find((x) => sameShelf(x.ref, board)) : undefined;

  const toMm = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: -p.y };
  };

  const pick = (ids: string[], add: boolean) => {
    setBoard(null);
    setNotice(null);
    if (!add) return setPicked(ids);
    const s = new Set(validPicked);
    const allIn = ids.every((id) => s.has(id));
    ids.forEach((id) => (allIn ? s.delete(id) : s.add(id)));
    setPicked([...s]);
  };

  // Rajz közbeni előnézet: a vonal iránya a húzás irányából, a helye a kurzorból.
  const penPreview = (() => {
    if (!drag || drag.kind !== 'pen' || !drag.moved || !drag.dir || !drag.cell) return null;
    // Az irányt a húzás eleje dönti el (és utána nem vált): vízszintes húzás = polc.
    const dir = drag.dir;
    // A polc a húzás kezdő magasságában (a válaszfal a kezdő helyén) jön létre, finomítás a kurzorral.
    const at = dir === 'h' ? drag.cy : drag.cx;
    return { dir, at, cell: drag.cell, res: previewBoard(drag.cell, dir, at, t) };
  })();

  /** A húzás vonala által elsőként keresztezett rekesz (a kezdőponthoz legközelebbi). */
  function crossedCell(cs: SketchCell[], dir: 'h' | 'v', sx: number, sy: number, cx: number, cy: number): SketchCell | null {
    const along0 = dir === 'h' ? sx : sy;
    const along1 = dir === 'h' ? cx : cy;
    const across = dir === 'h' ? sy : sx;
    const lo = Math.min(along0, along1);
    const hi = Math.max(along0, along1);
    let best: SketchCell | null = null;
    let bestD = Infinity;
    for (const c of cs) {
      const b = c.box;
      const [a0, a1, c0, c1] = dir === 'h' ? [b.x0, b.x1, b.y0, b.y1] : [b.y0, b.y1, b.x0, b.x1];
      if (across < c0 || across > c1 || a1 < lo || a0 > hi) continue;
      const d = Math.max(0, a0 - along0, along0 - a1);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const p = toMm(e);
    const cell = cellAt(cells, p.x, p.y);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (tool === 'pen') setDrag({ kind: 'pen', cell: cell ?? null, sx: p.x, sy: p.y, cx: p.x, cy: p.y, px0: e.clientX, py0: e.clientY, moved: false, shift: e.shiftKey });
    else setDrag({ kind: 'box', sx: p.x, sy: p.y, cx: p.x, cy: p.y, px0: e.clientX, py0: e.clientY, moved: false, shift: e.shiftKey });
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = toMm(e);
    setHover(p);
    if (!drag) return;
    if (drag.kind === 'board') {
      const it = drag.item;
      const baseGeo = buildCabinet(drag.base, materials, hardware);
      const bItem = listShelves(drag.base.root, baseGeo.zones, t).find((x) => sameShelf(x.ref, it.ref));
      const bBox = baseGeo.zones.find((z) => z.zoneId === it.ref.zoneId);
      if (!bItem || !bBox) return;
      const lo = it.dir === 'h' ? bItem.y0 - bItem.before : bItem.x0 - bItem.before;
      const pos = it.dir === 'h' ? p.y : p.x;
      let before = Math.round(pos - lo - t / 2);
      // mágnes középre
      if (Math.abs(before - (bItem.span - 0) / 2) < Math.max(10, bItem.span * 0.03)) before = Math.round(bItem.span / 2);
      before = Math.max(SKETCH_MIN, Math.min(bItem.span - SKETCH_MIN, before));
      setDraftRaw({ ...drag.base, root: moveShelf(drag.base.root, bItem, before, bBox, t) });
      if (!drag.moved) setDrag({ ...drag, moved: true });
      return;
    }
    const dxs = e.clientX - drag.px0;
    const dys = e.clientY - drag.py0;
    const moved = drag.moved || Math.hypot(dxs, dys) > 6;
    if (drag.kind === 'pen') {
      // irány rögzítése, amint egyértelmű (képernyőpixelben mérve)
      const dir = drag.dir ?? (Math.hypot(dxs, dys) > 8 ? (Math.abs(dxs) >= Math.abs(dys) ? 'h' : 'v') : undefined);
      // A szekrényen kívülről indított húzás is működjön: az első rekesz, amelyet a vonal keresztez.
      const cell = drag.cell ?? (dir ? crossedCell(cells, dir, drag.sx, drag.sy, p.x, p.y) : null);
      setDrag({ ...drag, cx: p.x, cy: p.y, moved, dir, cell });
      return;
    }
    setDrag({ ...drag, cx: p.x, cy: p.y, moved });
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (d.kind === 'board') {
      if (d.moved) {
        setHistory((h) => [...h.slice(-60), d.base]);
        setFuture([]);
      }
      return;
    }
    if (d.kind === 'pen') {
      if (!d.moved) {
        if (d.cell) pick([d.cell.zoneId], d.shift || e.shiftKey);
        else {
          setPicked([]);
          setBoard(null);
        }
        return;
      }
      if (penPreview?.res.ok) {
        setDraft({ ...draft, root: drawBoard(draft.root, penPreview.cell, penPreview.dir, penPreview.at, t) });
        setPicked([]);
      }
      return;
    }
    // box (kijelölés): kattintás = egy cella, húzás = minden érintett cella
    if (!d.moved) {
      const c = cellAt(cells, d.sx, d.sy);
      if (c) pick([c.zoneId], d.shift || e.shiftKey);
      else {
        setPicked([]);
        setBoard(null);
      }
      return;
    }
    const x0 = Math.min(d.sx, d.cx);
    const x1 = Math.max(d.sx, d.cx);
    const y0 = Math.min(d.sy, d.cy);
    const y1 = Math.max(d.sy, d.cy);
    const hit = cells.filter((c) => c.box.x0 < x1 && c.box.x1 > x0 && c.box.y0 < y1 && c.box.y1 > y0).map((c) => c.zoneId);
    pick(hit, d.shift || e.shiftKey);
  };

  const applyKind = (kind: SketchFront, n?: number) => {
    if (!validPicked.length) return;
    const cur = cellFront(draft.root, validPicked[0]);
    const count = n ?? (cur.kind === 'drawers' || cur.kind === 'inner-drawers' ? cur.drawers : kind === 'inner-drawers' ? 2 : 3);
    const root = applyFront(draft.root, validPicked, kind, count);
    setDraft({ ...draft, root });
    // fiókoszlopnál a cella azonosítója marad; ajtó közös zónára kerülhet: a kijelölés marad
  };
  /** Radírral csak az a lap törölhető, amelynek mindkét oldalán egy-egy sima rekesz van: azok egybeolvadnak. */
  function canEraseBoard(root: Zone, ref: ShelfRef): boolean {
    if (!canDeleteShelf(root, ref)) return false;
    if (ref.kind !== 'seam') return true;
    const z = findZone(root, ref.zoneId);
    const kids = z?.split?.children ?? [];
    return !!kids[ref.index] && !!kids[ref.index + 1] && !kids[ref.index].split && !kids[ref.index + 1].split;
  }
  /** Radír: a lap törlésével a két szomszédos rekesz egybeolvad. */
  const eraseBoard = (it: ShelfItem) => {
    const box = geo.zones.find((z) => z.zoneId === it.ref.zoneId);
    if (!box) return;
    if (!canEraseBoard(draft.root, it.ref)) {
      setNotice('Ez a lap nem radírozható, mert az egyik oldala tovább van osztva. Jelöld ki a rekeszeket (V) és nyomd meg az „Összevonás egy rekesszé” gombot.');
      return;
    }
    setDraft({ ...draft, root: deleteShelf(draft.root, it, box, t) });
    setBoard(null);
    setNotice(null);
  };
  const mergePicked = () => {
    const r = mergeCells(draft.root, validPicked, t);
    if (!r.id) {
      setNotice(r.reason ?? 'Ezek a rekeszek nem vonhatók össze.');
      return;
    }
    setDraft({ ...draft, root: r.root });
    setPicked([r.id]);
    setNotice(null);
  };
  const removeBoard = () => {
    if (!boardItem) return;
    const box = geo.zones.find((z) => z.zoneId === boardItem.ref.zoneId);
    if (!box || !canDeleteShelf(draft.root, boardItem.ref)) return;
    setDraft({ ...draft, root: deleteShelf(draft.root, boardItem, box, t) });
    setBoard(null);
  };
  const setBoardBefore = (before: number) => {
    if (!boardItem) return;
    const box = geo.zones.find((z) => z.zoneId === boardItem.ref.zoneId);
    if (!box) return;
    const v = Math.max(SKETCH_MIN, Math.min(boardItem.span - SKETCH_MIN, before));
    setDraft({ ...draft, root: moveShelf(draft.root, boardItem, v, box, t) });
  };

  const commit = () => {
    const st = useStore.getState();
    if (source) {
      st.updateCabinet(source.id, { width: draft.width, height: draft.height, depth: draft.depth, root: draft.root }, 'Rajzolás elölnézetből');
    } else {
      const { id: _id, x: _x, z: _z, ...rest } = draft;
      st.addCabinet({ ...rest });
    }
    close();
  };
  const cancel = () => {
    if (changed && !confirm('Elveted a rajzot? A változások nem kerülnek a tervbe.')) return;
    close();
  };

  // Billentyűk: D / V eszköz, Del lap törlése, Ctrl+Z / Ctrl+Y, Ctrl+Enter kész, Esc.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && k === 'enter') commit();
      else if (mod && k === 'z') (e.shiftKey ? redo : undo)();
      else if (mod && k === 'y') redo();
      else if (mod) return;
      else if (k === 'd') setTool('pen');
      else if (k === 'v') setTool('pick');
      else if (k === 'e') setTool('erase');
      else if (k === 'm' && validPicked.length > 1) mergePicked();
      else if ((e.key === 'Delete' || e.key === 'Backspace') && boardItem) removeBoard();
      else if (e.key === 'Escape') {
        if (drag) setDrag(null);
        else if (validPicked.length || board) {
          setPicked([]);
          setBoard(null);
        } else cancel();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const hoverCell = hover && !drag ? cellAt(cells, hover.x, hover.y) : undefined;
  const pickedSet = new Set(validPicked);
  const fronts = validPicked.map((id) => cellFront(draft.root, id));
  const sameKind = fronts.length > 0 && fronts.every((f) => f.kind === fronts[0].kind) ? fronts[0].kind : null;
  const coverId = fronts.length > 0 && fronts.every((f) => f.coveredBy && f.coveredBy === fronts[0].coveredBy) ? fronts[0].coveredBy : null;
  const coverCount = coverId ? cellIdsUnder(findZone(draft.root, coverId)!).length : 0;
  const one = validPicked.length === 1 ? cells.find((c) => c.zoneId === validPicked[0]) : undefined;
  const shelvesOf = (id: string) => findZone(draft.root, id)?.shelves ?? 0;

  const hint =
    tool === 'pen'
      ? penPreview
        ? penPreview.res.ok
          ? `${penPreview.dir === 'h' ? 'Polc' : 'Válaszfal'}: ${penPreview.res.first} + ${penPreview.res.second} mm${penPreview.res.centered ? ' · középen, egyenlő részek' : ''}. Engedd el a lerakáshoz.`
          : (penPreview.res.reason ?? '')
        : 'Húzz vízszintesen egy rekeszen: polc lesz. Függőlegesen húzva: válaszfal. Kattintás: a rekesz kijelölése.'
      : tool === 'erase'
        ? 'Kattints egy polcra vagy válaszfalra: eltűnik, és a két rekesz egybeolvad.'
        : 'Kattints egy rekeszre (Shift: több), vagy húzz keretet. Jobbra választhatsz rá ajtót, fiókot, vagy összevonhatod őket. Lapra kattintva azt mozgathatod.';

  return (
    <div className="modal-backdrop sketch-backdrop">
      <div className={`modal sketch ${big3d ? 'big3d' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>
            <Icon.drawShelf /> Rajzold meg elölnézetből{source ? `: ${source.name}` : ''}
          </h2>
          <div className="sk-undo">
            <button className="icon-btn" disabled={!history.length} onClick={undo} title="Visszavonás (Ctrl+Z)">
              <Icon.undo />
            </button>
            <button className="icon-btn" disabled={!future.length} onClick={redo} title="Újra (Ctrl+Y)">
              <Icon.redo />
            </button>
          </div>
          <button className="icon-btn" onClick={cancel} title="Bezárás (Esc)">
            <Icon.x />
          </button>
        </header>

        <div className="sk-top">
          <div className="seg sk-tools">
            <button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')} title="Polc és válaszfal rajzolása (D)">
              <Icon.drawShelf /> Rajzolás <kbd>D</kbd>
            </button>
            <button className={tool === 'pick' ? 'on' : ''} onClick={() => setTool('pick')} title="Rekeszek és lapok kijelölése (V)">
              <Icon.cursor /> Kijelölés <kbd>V</kbd>
            </button>
            <button className={tool === 'erase' ? 'on' : ''} onClick={() => setTool('erase')} title="Lapra kattintva törli, a két rekesz egybeolvad (E)">
              <Icon.eraser /> Összevonás <kbd>E</kbd>
            </button>
          </div>
          <div className="sk-dims">
            <NumberField label="Szélesség" value={draft.width} min={200} max={3000} onChange={(v) => setDraft({ ...draft, width: v! })} />
            <NumberField label="Magasság" value={draft.height} min={150} max={3000} onChange={(v) => setDraft({ ...draft, height: v! })} />
            <NumberField label="Mélység" value={draft.depth} min={100} max={1200} onChange={(v) => setDraft({ ...draft, depth: v! })} />
          </div>
          {!source && (
            <div className="sk-start">
              <span className="field-label">Kiindulás</span>
              <div className="sk-chips">
                <button
                  className="chip"
                  onClick={() => {
                    setDraft({ ...draft, root: newZone() });
                    setPicked([]);
                  }}
                >
                  Üres
                </button>
                {PRESETS.filter((p) => p.key !== 'board' && p.key !== 'empty').map((p) => (
                  <button
                    key={p.key}
                    className="chip"
                    title={p.hint}
                    onClick={() => {
                      setDraft(newCabinet({ ...p.make() }));
                      setPicked([]);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="sk-body">
          <div className={`sk-canvas tool-${tool}`}>
            <FrontView
              ref={svgRef}
              geo={geo}
              fronts={hideFronts ? 'none' : 'ghost'}
              pad={Math.max(70, scale * 42)}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerLeave={() => setHover(null)}
            >
              {/* külső méretek */}
              <g className="sk-dim">
                <path d={`M${b.x0} ${-b.y1 - fs * 1.2} H${b.x1}`} />
                <text x={(b.x0 + b.x1) / 2} y={-b.y1 - fs * 1.6} fontSize={fs}>
                  {draft.width} mm
                </text>
                <path d={`M${b.x0 - fs * 1.2} ${-b.y0} V${-b.y1}`} />
                <text x={b.x0 - fs * 1.6} y={-(b.y0 + b.y1) / 2} fontSize={fs} transform={`rotate(-90 ${b.x0 - fs * 1.6} ${-(b.y0 + b.y1) / 2})`}>
                  {draft.height} mm
                </text>
              </g>
              {cells.map((c) => {
                const w = c.box.x1 - c.box.x0;
                const h = c.box.y1 - c.box.y0;
                const small = w < SKETCH_MIN || h < SKETCH_MIN;
                const on = pickedSet.has(c.zoneId);
                const hov = hoverCell?.zoneId === c.zoneId;
                return (
                  <g key={c.zoneId} className={`sk-cell ${on ? 'on' : ''} ${hov ? 'hover' : ''} ${small ? 'bad' : ''}`}>
                    <rect x={c.box.x0} y={-c.box.y1} width={w} height={h} />
                    {w > fs * 3 && h > fs * 1.4 && (
                      <text x={c.box.x0 + w / 2} y={-c.box.y1 + h / 2} fontSize={Math.min(fs, h / 3)}>
                        {Math.round(w)} × {Math.round(h)}
                      </text>
                    )}
                  </g>
                );
              })}
              {(tool === 'pick' || tool === 'erase') &&
                boards.map((it) => {
                  const on = sameShelf(it.ref, board);
                  const padHit = Math.max(scale * 6, 10);
                  return (
                    <rect
                      key={`${it.ref.zoneId}-${it.ref.index}`}
                      className={`sk-board ${on ? 'on' : ''} ${tool === 'erase' ? (canEraseBoard(draft.root, it.ref) ? 'erase' : 'erase-no') : ''}`}
                      x={it.x0 - (it.dir === 'v' ? padHit : 0)}
                      y={-it.y1 - (it.dir === 'h' ? padHit : 0)}
                      width={it.x1 - it.x0 + (it.dir === 'v' ? 2 * padHit : 0)}
                      height={it.y1 - it.y0 + (it.dir === 'h' ? 2 * padHit : 0)}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (tool === 'erase') {
                          eraseBoard(it);
                          return;
                        }
                        (e.target as Element).setPointerCapture?.(e.pointerId);
                        setBoard(it.ref);
                        setPicked([]);
                        setDrag({ kind: 'board', item: it, base: draft, moved: false });
                      }}
                    />
                  );
                })}
              {tool === 'pen' && !drag && hoverCell && hover && !hoverCell.drawerStack && (
                <g className="sk-guide">
                  <path d={`M${hoverCell.box.x0} ${-hover.y} H${hoverCell.box.x1}`} />
                  <path d={`M${hover.x} ${-hoverCell.box.y1} V${-hoverCell.box.y0}`} />
                </g>
              )}
              {boardItem && <BoardDims item={boardItem} fs={fs} />}
              {penPreview && <PenLine p={penPreview} t={t} fs={fs} />}
              {drag?.kind === 'box' && drag.moved && (
                <rect className="sk-marquee" x={Math.min(drag.sx, drag.cx)} y={-Math.max(drag.sy, drag.cy)} width={Math.abs(drag.cx - drag.sx)} height={Math.abs(drag.cy - drag.sy)} />
              )}
            </FrontView>
            <div className={`sk-hint ${(penPreview && !penPreview.res.ok) || notice ? 'bad' : ''}`}>{notice ?? hint}</div>
          </div>

          <aside className="sk-side">
            <div className="sk-3d">
              <Preview cabinets={[draft]} materials={materials} orbit view="iso" hideFronts={hideFronts} />
              <div className="sk-3d-bar">
                <label className="chip-check">
                  <input type="checkbox" checked={hideFronts} onChange={(e) => setHideFronts(e.target.checked)} /> Frontok nélkül
                </label>
                <button className="link-btn" onClick={() => setBig3d(!big3d)}>
                  {big3d ? 'Kisebb 3D' : 'Nagyobb 3D'}
                </button>
              </div>
            </div>

            {boardItem ? (
              <div className="sk-panel">
                <h4>{boardItem.label}</h4>
                <p className="muted small">Húzd a rajzon, vagy írd be a szabad méretet. Csak a két szomszédos rekesz változik.</p>
                <div className="grid2">
                  <NumberField label={boardItem.dir === 'h' ? 'Alatta' : 'Balra'} value={Math.round(boardItem.before)} min={SKETCH_MIN} max={Math.round(boardItem.span - SKETCH_MIN)} onChange={(v) => setBoardBefore(v!)} />
                  <NumberField label={boardItem.dir === 'h' ? 'Felette' : 'Jobbra'} value={Math.round(boardItem.after)} min={SKETCH_MIN} max={Math.round(boardItem.span - SKETCH_MIN)} onChange={(v) => setBoardBefore(boardItem.span - v!)} />
                </div>
                <div className="btn-row">
                  <button className="btn" onClick={() => setBoardBefore(boardItem.span / 2)}>
                    Középre
                  </button>
                  <button className="btn danger" disabled={!canDeleteShelf(draft.root, boardItem.ref)} onClick={removeBoard} title="Del">
                    <Icon.merge /> Törlés, rekeszek összevonása
                  </button>
                </div>
              </div>
            ) : validPicked.length ? (
              <div className="sk-panel">
                <h4>
                  {validPicked.length === 1 ? 'Kijelölt rekesz' : `${validPicked.length} rekesz kijelölve`}
                  {one && (
                    <small className="muted">
                      {' '}
                      · belméret {Math.round(one.box.x1 - one.box.x0)} × {Math.round(one.box.y1 - one.box.y0)} mm
                    </small>
                  )}
                </h4>
                <div className="sk-fronts">
                  {FRONTS.map((f) => (
                    <button key={f.kind} className={`sk-front ${sameKind === f.kind ? 'on' : ''}`} title={f.hint} onClick={() => applyKind(f.kind)}>
                      <FrontIcon kind={f.kind} />
                      <span>{f.label}</span>
                    </button>
                  ))}
                </div>
                {validPicked.length > 1 && (
                  <button className="btn sk-merge" onClick={mergePicked} title="A köztük lévő lapok eltűnnek, egy rekesz lesz (M)">
                    <Icon.merge /> Összevonás egy rekesszé
                  </button>
                )}
                {coverId && validPicked.length > 0 && (
                  <p className="info-tag">
                    {coverCount > 1 ? `Egy közös front takarja (${coverCount} rekeszt).` : 'Front takarja.'} Ha itt mást választasz, a közös front megszűnik – kivéve a belső fiókot: az ajtó mögé kerül.
                  </p>
                )}
                {validPicked.length > 1 && sameKind !== 'drawers' && <p className="muted small">Ajtó választásakor, ha a rekeszek együtt egy téglalapot adnak, egy közös ajtó kerül rájuk.</p>}
                {sameKind === 'drawers' || sameKind === 'inner-drawers' ? (
                  <div className="guide-field">
                    <span>
                      <b>{sameKind === 'inner-drawers' ? 'Belső fiókok száma' : 'Fiókok száma'}</b>
                      <small className="muted"> rekeszenként</small>
                    </span>
                    <Stepper value={fronts[0].drawers} min={1} max={6} onChange={(v) => applyKind(sameKind, v)} />
                  </div>
                ) : (
                  validPicked.every((id) => !cells.find((c) => c.zoneId === id)?.drawerStack) && (
                    <div className="guide-field">
                      <span>
                        <b>Állítható polcok</b>
                        <small className="muted"> polctartó csapokkal</small>
                      </span>
                      <Stepper value={shelvesOf(validPicked[0])} min={0} max={10} onChange={(v) => setDraft({ ...draft, root: setCellShelves(draft.root, validPicked, v) })} />
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="sk-panel sk-help">
                <h4>Így működik</h4>
                <ol>
                  <li>
                    <b>Rajzolás (D):</b> húzz egy rekeszen át. Vízszintesen polc, függőlegesen válaszfal lesz. Középen zöld: egyenlő részek.
                  </li>
                  <li>
                    <b>Kijelölés (V):</b> kattints a rekeszekre, és itt válassz ajtót, bukót vagy fiókot.
                  </li>
                  <li>
                    <b>Lapot</b> kijelölve húzással mozgathatod.
                  </li>
                  <li>
                    <b>Összevonás (E):</b> egy lapra kattintva a két rekesz egybeolvad. Több kijelölt rekesz is összevonható egy gombbal.
                  </li>
                </ol>
                <p className="muted small">A piros rekesz túl kicsi (40 mm alatt). Minden változás azonnal látszik a 3D-ben.</p>
              </div>
            )}
          </aside>
        </div>

        <footer>
          {geo.warnings.length > 0 && <span className="warn-tag">{geo.warnings[0]}</span>}
          <span className="spacer" />
          <button className="btn" onClick={cancel}>
            Mégse
          </button>
          <button className="btn primary" onClick={commit} title="Ctrl+Enter">
            <Icon.save /> {source ? 'Kész' : 'Bútor létrehozása'}
          </button>
        </footer>
      </div>
    </div>
  );
}

function PenLine({ p, t, fs }: { p: { dir: 'h' | 'v'; at: number; cell: SketchCell; res: ReturnType<typeof previewBoard> }; t: number; fs: number }) {
  const b = p.cell.box;
  const c = p.res.ok ? p.res.c : p.at;
  const cls = `sk-pen ${p.res.ok ? (p.res.centered ? 'mid' : '') : 'bad'}`;
  if (p.dir === 'h') {
    return (
      <g className={cls}>
        <rect x={b.x0} y={-(c + t / 2)} width={b.x1 - b.x0} height={t} />
        {p.res.ok && (
          <>
            <text x={b.x0 + fs * 0.6} y={-(c - t / 2) + fs * 1.3} fontSize={fs} textAnchor="start">
              ↓ {p.res.first}
            </text>
            <text x={b.x0 + fs * 0.6} y={-(c + t / 2) - fs * 0.5} fontSize={fs} textAnchor="start">
              ↑ {p.res.second}
            </text>
          </>
        )}
      </g>
    );
  }
  return (
    <g className={cls}>
      <rect x={c - t / 2} y={-b.y1} width={t} height={b.y1 - b.y0} />
      {p.res.ok && (
        <>
          <text x={c - t / 2 - fs * 0.4} y={-b.y1 + fs * 1.6} fontSize={fs} textAnchor="end">
            ← {p.res.first}
          </text>
          <text x={c + t / 2 + fs * 0.4} y={-b.y1 + fs * 1.6} fontSize={fs} textAnchor="start">
            {p.res.second} →
          </text>
        </>
      )}
    </g>
  );
}

function BoardDims({ item, fs }: { item: ShelfItem; fs: number }) {
  if (item.dir === 'h') {
    const x = (item.x0 + item.x1) / 2;
    return (
      <g className="sk-bdim">
        <text x={x} y={-item.y0 + fs * 1.3} fontSize={fs}>
          ↓ {Math.round(item.before)}
        </text>
        <text x={x} y={-item.y1 - fs * 0.5} fontSize={fs}>
          ↑ {Math.round(item.after)}
        </text>
      </g>
    );
  }
  const y = -(item.y0 + item.y1) / 2;
  return (
    <g className="sk-bdim">
      <text x={item.x0 - fs * 0.4} y={y} fontSize={fs} textAnchor="end">
        ← {Math.round(item.before)}
      </text>
      <text x={item.x1 + fs * 0.4} y={y} fontSize={fs} textAnchor="start">
        {Math.round(item.after)} →
      </text>
    </g>
  );
}
