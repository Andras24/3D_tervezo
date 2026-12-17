import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { footprint } from '../model/snap';
import type { Wall, WallOpening } from '../model/types';
import {
  cornerAngle,
  cornerFillers,
  endOf,
  makeWall,
  moveVertex,
  nextWallNumber,
  OPENING_LABEL,
  orientLoops,
  samePt,
  startOf,
  wallDir,
  wallInward,
  wallLength,
  wallLoops,
  wallsBox,
  type Pt,
} from '../model/walls';
import { useStore } from '../store';
import { Icon } from './icons';

const ACCENT = '#ea580c';
const SNAP_PX = 12;

interface View {
  cx: number;
  cz: number;
  /** képpont / mm */
  k: number;
}

type Drag =
  | { kind: 'pan'; sx: number; sy: number; v0: View }
  | { kind: 'vertex'; from: Pt; cur: Pt; sx: number; sy: number; moved: boolean }
  | { kind: 'wall'; id: string; p0: Pt; sx: number; sy: number; moved: boolean; base: Wall[] }
  | { kind: 'opening'; wallId: string; id: string; p0: Pt; off0: number; sx: number; sy: number; moved: boolean };

const fmt = (v: number) => String(Math.round(v));

/**
 * 2D alaprajz-szerkesztő: falak rajzolása, sarokpontok és falak húzása, nyílások
 * mozgatása a falon. Minden változás azonnal látszik a mellette lévő 3D nézetben is.
 */
export function FloorPlan() {
  const room = useStore((s) => s.project.room);
  const cabinets = useStore((s) => s.project.cabinets);
  const tool = useStore((s) => s.roomTool);
  const setTool = useStore((s) => s.setRoomTool);
  const selWall = useStore((s) => s.selectedWallId);
  const selOpening = useStore((s) => s.selectedOpeningId);
  const selectWall = useStore((s) => s.selectWall);
  const magnet = useStore((s) => s.magnet);
  const walls = useMemo(() => room.walls ?? [], [room.walls]);

  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ cx: 2000, cz: 1600, k: 0.12 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hoverPt, setHoverPt] = useState<Pt | null>(null);
  /** Rajzolás: a lerakott pontok, a kurzor helye és a begépelt hossz. */
  const [draw, setDraw] = useState<{ pts: Pt[]; typed: string }>({ pts: [], typed: '' });
  /** Kézzel nagyított / eltolt nézet: ilyenkor az ablakméretezés nem igazít újra. */
  const userMoved = useRef(false);
  const fitTick = useStore((s) => s.fitTick);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    const b = wallsBox(walls) ?? { x0: 0, z0: 0, x1: room.width, z1: room.depth };
    const pad = 700;
    const w = b.x1 - b.x0 + pad * 2;
    const h = b.z1 - b.z0 + pad * 2;
    setView({ cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, k: Math.max(0.02, Math.min(size.w / w, size.h / h)) });
  }, [walls, room.width, room.depth, size.w, size.h]);

  // Alapból mindig a képernyőhöz igazít: megnyitáskor, ablakméretezéskor (amíg nem nagyítottál
  // vagy toltad el kézzel), és az Igazítás (F) kérésre.
  useEffect(() => {
    if (size.w > 50 && size.h > 50 && !userMoved.current) fit();
  }, [size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!fitTick) return;
    userMoved.current = false;
    fit();
  }, [fitTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Eszközváltáskor a félbehagyott rajzolás elvész.
  useEffect(() => setDraw({ pts: [], typed: '' }), [tool]);

  const toWorld = useCallback(
    (clientX: number, clientY: number): Pt => {
      const r = svgRef.current!.getBoundingClientRect();
      return { x: view.cx + (clientX - r.left - size.w / 2) / view.k, z: view.cz + (clientY - r.top - size.h / 2) / view.k };
    },
    [view, size],
  );

  // Egérgörgő: nagyítás a kurzor körül.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      userMoved.current = true;
      const r = el.getBoundingClientRect();
      setView((v) => {
        const k = Math.max(0.015, Math.min(2, v.k * Math.exp(-e.deltaY * 0.0015)));
        const mx = e.clientX - r.left - r.width / 2;
        const my = e.clientY - r.top - r.height / 2;
        const wx = v.cx + mx / v.k;
        const wz = v.cz + my / v.k;
        return { k, cx: wx - mx / k, cz: wz - my / k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const vertices = useMemo(() => {
    const out: Pt[] = [];
    for (const w of walls) for (const p of [startOf(w), endOf(w)]) if (!out.some((q) => samePt(p, q))) out.push(p);
    return out;
  }, [walls]);

  /** Illesztés: meglévő sarokpontra, a kiindulóponthoz képest 15°-os irányokra, 10 mm-es rácsra. */
  const snap = useCallback(
    (raw: Pt, from: Pt | null, free: boolean, exclude?: Pt): { p: Pt; hit: 'vertex' | 'angle' | null } => {
      if (free) return { p: { x: Math.round(raw.x), z: Math.round(raw.z) }, hit: null };
      const tol = SNAP_PX / view.k;
      let best: Pt | null = null;
      let bd = tol;
      for (const v of [...vertices, ...draw.pts]) {
        if (exclude && samePt(v, exclude)) continue;
        const d = Math.hypot(v.x - raw.x, v.z - raw.z);
        if (d < bd) {
          bd = d;
          best = v;
        }
      }
      if (best) return { p: best, hit: 'vertex' };
      if (from) {
        const dx = raw.x - from.x;
        const dz = raw.z - from.z;
        const len = Math.round(Math.hypot(dx, dz) / 10) * 10;
        const ang = (Math.atan2(dz, dx) * 180) / Math.PI;
        const snapA = Math.round(ang / 15) * 15;
        if (Math.abs(ang - snapA) < 4) {
          const r = (snapA * Math.PI) / 180;
          return { p: { x: Math.round(from.x + Math.cos(r) * len), z: Math.round(from.z + Math.sin(r) * len) }, hit: 'angle' };
        }
      }
      return { p: { x: Math.round(raw.x / 10) * 10, z: Math.round(raw.z / 10) * 10 }, hit: null };
    },
    [vertices, draw.pts, view.k],
  );

  // ---------- Rajzolás ----------
  /**
   * A lerakott szakaszok azonnal a tervbe kerülnek (minden kattintás = kész fal), így egy
   * félrekattintás vagy a lánc lezárása nem tüntetheti el a már megrajzolt falakat.
   */
  const commitSegments = useCallback((pairs: [Pt, Pt][]) => {
    const st = useStore.getState();
    const made: Wall[] = [];
    let n = nextWallNumber(st.project.room.walls ?? []);
    for (const [a, b] of pairs) {
      if (samePt(a, b)) continue;
      made.push(makeWall(a, b, n++));
    }
    if (!made.length) return;
    st.setWalls((ws) => orientLoops([...ws, ...made]));
    st.selectWall(made[made.length - 1].id);
  }, []);

  /** A rajzolási lánc lezárása: a falak már elkészültek, csak a félig kész vonal tűnik el. */
  const endDraw = useCallback(() => setDraw({ pts: [], typed: '' }), []);

  const placeTyped = useCallback(() => {
    const len = Number(draw.typed.replace(',', '.'));
    const pts = draw.pts;
    if (!pts.length || !hoverPt || !Number.isFinite(len) || len <= 0) return;
    const a = pts[pts.length - 1];
    const dx = hoverPt.x - a.x;
    const dz = hoverPt.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    const p = { x: Math.round(a.x + (dx / l) * len), z: Math.round(a.z + (dz / l) * len) };
    commitSegments([[a, p]]);
    setDraw({ pts: [...pts, p], typed: '' });
  }, [draw, hoverPt, commitSegments]);

  // Billentyűk rajzolás közben: számok = pontos hossz, Enter = lerakás/befejezés, Esc = befejezés.
  useEffect(() => {
    if (tool !== 'draw') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (/^[0-9]$/.test(e.key) || e.key === ',' || e.key === '.') {
        if (!draw.pts.length) return;
        setDraw((d) => ({ ...d, typed: d.typed + e.key }));
      } else if (e.key === 'Backspace' && draw.typed) {
        setDraw((d) => ({ ...d, typed: d.typed.slice(0, -1) }));
      } else if (e.key === 'Enter') {
        if (draw.typed) placeTyped();
        else endDraw();
      } else if (e.key === 'Escape') {
        if (draw.pts.length) endDraw();
        else setTool('select');
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tool, draw, placeTyped, endDraw, setTool]);

  // ---------- Egér ----------
  const onBgDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && tool === 'select')) {
      svgRef.current?.setPointerCapture?.(e.pointerId);
      setDrag({ kind: 'pan', sx: e.clientX, sy: e.clientY, v0: view });
      return;
    }
    if (e.button !== 0 || tool !== 'draw') return;
    const from = draw.pts[draw.pts.length - 1] ?? null;
    const { p } = snap(toWorld(e.clientX, e.clientY), from, e.altKey || !magnet);
    // Első pont: innen indul a lánc (meglévő sarokpont is jó kiindulás).
    if (!from) {
      setDraw({ pts: [p], typed: '' });
      return;
    }
    // Ugyanarra a pontra kattintás: itt véget ér a lánc.
    if (samePt(p, from, 1)) return endDraw();
    // Az első pontra kattintva a helyiség körbe zárul.
    if (draw.pts.length >= 3 && samePt(p, draw.pts[0], 1)) {
      commitSegments([[from, draw.pts[0]]]);
      return endDraw();
    }
    // A szakasz azonnal elkészül: egy későbbi félrekattintás már nem tüntetheti el.
    commitSegments([[from, p]]);
    // Meglévő falvégre kattintva a lánc ott véget ér, onnan folytatható.
    if (vertices.some((v) => samePt(v, p, 1))) return endDraw();
    setDraw({ pts: [...draw.pts, p], typed: '' });
  };

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const raw = toWorld(e.clientX, e.clientY);
    const free = e.altKey || !magnet;
    if (!drag) {
      if (tool === 'draw') setHoverPt(snap(raw, draw.pts[draw.pts.length - 1] ?? null, free).p);
      return;
    }
    const st = useStore.getState();
    if (drag.kind === 'pan') {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 3) userMoved.current = true;
      setView({ ...drag.v0, cx: drag.v0.cx - (e.clientX - drag.sx) / drag.v0.k, cz: drag.v0.cz - (e.clientY - drag.sy) / drag.v0.k });
      return;
    }
    const far = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 3;
    if (!drag.moved && !far) return;
    if (!drag.moved) {
      st.beginLive(drag.kind === 'vertex' ? 'Sarokpont mozgatása' : drag.kind === 'wall' ? 'Fal mozgatása' : 'Nyílás mozgatása');
      setDrag({ ...drag, moved: true });
    }
    if (drag.kind === 'vertex') {
      const { p } = snap(raw, null, free, drag.from);
      st.liveWalls((ws) => moveVertex(ws, drag.cur, p));
      setDrag({ ...drag, moved: true, cur: p });
    } else if (drag.kind === 'wall') {
      // A fal a saját normálisa mentén tolható (kitolás/behúzás), a szomszédos falak követik.
      const w = drag.base.find((x) => x.id === drag.id);
      if (!w) return;
      const n = wallInward(w);
      let d = (raw.x - drag.p0.x) * n.x + (raw.z - drag.p0.z) * n.z;
      d = free ? Math.round(d) : Math.round(d / 10) * 10;
      const a = startOf(w);
      const b = endOf(w);
      let ws = moveVertex(drag.base, a, { x: a.x + n.x * d, z: a.z + n.z * d });
      ws = moveVertex(ws, b, { x: b.x + n.x * d, z: b.z + n.z * d });
      st.liveWalls(() => ws);
    } else if (drag.kind === 'opening') {
      const w = (st.project.room.walls ?? []).find((x) => x.id === drag.wallId);
      if (!w) return;
      const dir = wallDir(w);
      const L = wallLength(w);
      const o = w.openings.find((x) => x.id === drag.id);
      if (!o) return;
      let off = drag.off0 + (raw.x - drag.p0.x) * dir.x + (raw.z - drag.p0.z) * dir.z;
      off = free ? Math.round(off) : Math.round(off / 10) * 10;
      off = Math.max(0, Math.min(L - o.width, off));
      st.liveWalls((ws) =>
        ws.map((x) => (x.id === w.id ? { ...x, openings: x.openings.map((y) => (y.id === o.id ? { ...y, offset: off } : y)) } : x)),
      );
    }
  };

  const onUp = (e: RPointerEvent<SVGSVGElement>) => {
    if (drag && drag.kind !== 'pan' && drag.moved) useStore.getState().endLive();
    // Üres területre kattintás (mozgatás nélkül): a kijelölés megszűnik.
    if (drag?.kind === 'pan' && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4 && e.button === 0) selectWall(null);
    setDrag(null);
  };
  const capture = (e: RPointerEvent) => svgRef.current?.setPointerCapture?.(e.pointerId);

  const startVertex = (p: Pt) => (e: RPointerEvent) => {
    if (e.button !== 0 || tool !== 'select') return;
    e.stopPropagation();
    capture(e);
    setDrag({ kind: 'vertex', from: p, cur: p, sx: e.clientX, sy: e.clientY, moved: false });
  };
  const startWall = (w: Wall) => (e: RPointerEvent) => {
    if (e.button !== 0 || tool !== 'select') return;
    e.stopPropagation();
    capture(e);
    selectWall(w.id);
    setDrag({ kind: 'wall', id: w.id, p0: toWorld(e.clientX, e.clientY), sx: e.clientX, sy: e.clientY, moved: false, base: walls });
  };
  const startOpening = (w: Wall, o: WallOpening) => (e: RPointerEvent) => {
    if (e.button !== 0 || tool !== 'select') return;
    e.stopPropagation();
    capture(e);
    selectWall(w.id, o.id);
    setDrag({ kind: 'opening', wallId: w.id, id: o.id, p0: toWorld(e.clientX, e.clientY), off0: o.offset, sx: e.clientX, sy: e.clientY, moved: false });
  };

  // ---------- Kirajzolás ----------
  const vb = `${view.cx - size.w / 2 / view.k} ${view.cz - size.h / 2 / view.k} ${size.w / view.k} ${size.h / view.k}`;
  const px = 1 / view.k; // 1 képpont mm-ben
  const loops = wallLoops(walls);
  const box = wallsBox(walls);
  const fillers = cornerFillers(walls);
  const fontS = 11 * px;
  const last = draw.pts[draw.pts.length - 1];

  return (
    <div className={`floorplan tool-${tool}`} ref={boxRef}>
      <svg
        ref={svgRef}
        viewBox={vb}
        width={size.w}
        height={size.h}
        onPointerDown={onBgDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => setHoverPt(null)}
        onDoubleClick={() => tool === 'draw' && draw.pts.length > 0 && endDraw()}
      >
        <defs>
          <pattern id="fp-grid-s" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#e5e0d8" strokeWidth={px} />
          </pattern>
          <pattern id="fp-grid" width="1000" height="1000" patternUnits="userSpaceOnUse">
            <rect width="1000" height="1000" fill="url(#fp-grid-s)" />
            <path d="M 1000 0 L 0 0 0 1000" fill="none" stroke="#cfc7bb" strokeWidth={px * 1.2} />
          </pattern>
          <pattern id="fp-hatch" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="60" height="60" fill="#7a7268" />
            <path d="M0 0 V60" stroke="#8d857a" strokeWidth="18" />
          </pattern>
        </defs>
        <rect
          x={view.cx - size.w / 2 / view.k}
          y={view.cz - size.h / 2 / view.k}
          width={size.w / view.k}
          height={size.h / view.k}
          fill="url(#fp-grid)"
        />

        {/* Padló */}
        {loops.length
          ? loops.map((l, i) => <polygon key={i} points={l.pts.map((p) => `${p.x},${p.z}`).join(' ')} fill={room.floor} fillOpacity={0.55} pointerEvents="none" />)
          : box && <rect x={box.x0} y={box.z0} width={box.x1 - box.x0} height={box.z1 - box.z0} fill={room.floor} fillOpacity={0.3} pointerEvents="none" />}

        {/* Szekrények (tájékoztatásul) */}
        {cabinets.map((c) => {
          const f = footprint(c);
          return (
            <g key={c.id} pointerEvents="none">
              <rect x={c.x + f.x0} y={c.z + f.z0} width={f.x1 - f.x0} height={f.z1 - f.z0} fill="#fff" fillOpacity={0.75} stroke="#a59c90" strokeWidth={px} strokeDasharray={`${4 * px} ${3 * px}`} />
              {(f.x1 - f.x0) * view.k > 50 && (
                <text x={c.x + (f.x0 + f.x1) / 2} y={c.z + (f.z0 + f.z1) / 2} fontSize={fontS * 0.9} textAnchor="middle" dominantBaseline="middle" fill="#8a8176">
                  {c.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Sarokkitöltések */}
        {fillers.map((f, i) => (
          <polygon key={i} points={f.pts.map((p) => `${p.x},${p.z}`).join(' ')} fill="url(#fp-hatch)" pointerEvents="none" />
        ))}

        {/* Falak */}
        {walls.map((w) => (
          <WallShape key={w.id} w={w} walls={walls} px={px} selected={w.id === selWall} selOpening={selOpening} onWallDown={startWall(w)} onOpeningDown={(o) => startOpening(w, o)} interactive={tool === 'select'} />
        ))}

        {/* Méretek és sarokszögek */}
        {walls.map((w) => (
          <WallLabels key={`l${w.id}`} w={w} walls={walls} px={px} selected={w.id === selWall} />
        ))}

        {/* Sarokpontok */}
        {tool === 'select' &&
          vertices.map((v, i) => (
            <circle
              key={i}
              cx={v.x}
              cy={v.z}
              r={6 * px}
              className="fp-vertex"
              strokeWidth={2 * px}
              onPointerDown={startVertex(v)}
            >
              <title>Sarokpont: húzd az áthelyezéshez (a csatlakozó falak követik)</title>
            </circle>
          ))}

        {/* Rajzolás */}
        {tool === 'draw' && (
          <g pointerEvents="none">
            {draw.pts.length > 1 && <polyline points={draw.pts.map((p) => `${p.x},${p.z}`).join(' ')} fill="none" stroke={ACCENT} strokeWidth={4 * px} />}
            {draw.pts.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.z} r={(i === 0 && draw.pts.length >= 3 ? 8 : 5) * px} fill={i === 0 ? '#fff' : ACCENT} stroke={ACCENT} strokeWidth={2 * px} />
            ))}
            {last && hoverPt && <RubberBand a={last} b={hoverPt} typed={draw.typed} px={px} />}
            {hoverPt && (
              <g>
                <line x1={hoverPt.x - 10 * px} y1={hoverPt.z} x2={hoverPt.x + 10 * px} y2={hoverPt.z} stroke={ACCENT} strokeWidth={1.5 * px} />
                <line x1={hoverPt.x} y1={hoverPt.z - 10 * px} x2={hoverPt.x} y2={hoverPt.z + 10 * px} stroke={ACCENT} strokeWidth={1.5 * px} />
              </g>
            )}
          </g>
        )}
      </svg>

      <div className="fp-toolbar">
        <button className={`fp-btn ${tool === 'select' ? 'on' : ''}`} onClick={() => setTool('select')} title="Kijelölés és húzás">
          <Icon.cursor /> Kijelölés
        </button>
        <button className={`fp-btn ${tool === 'draw' ? 'on' : ''}`} onClick={() => setTool(tool === 'draw' ? 'select' : 'draw')} title="Falak rajzolása (W)">
          <Icon.wallDraw /> Fal rajzolása
        </button>
        <span className="fp-sep" />
        <button className="fp-btn icon" onClick={() => { userMoved.current = false; fit(); }} title="Igazítás az ablakhoz">
          <Icon.fit />
        </button>
      </div>

      <div className="fp-hint">
        {tool === 'draw'
          ? draw.pts.length === 0
            ? 'Kattints a fal kezdőpontjára. Meglévő sarokpontra is kezdhetsz.'
            : `Kattints a következő sarokra, vagy írd be a hosszt mm-ben és nyomj Entert${draw.typed ? ` (${draw.typed} mm)` : ''}. Minden kattintás után a fal azonnal elkészül. Az első pontra kattintva bezárul, Esc / dupla kattintás: a lánc vége.`
          : 'Falra kattintás: kijelölés · fal húzása: kitolás · sarokpont húzása: áthelyezés · nyílás húzása: mozgatás a falon · üres terület: mozgatás, görgő: nagyítás'}
        {!magnet && <b> · Mágnes ki</b>}
      </div>
    </div>
  );
}

function RubberBand({ a, b, typed, px }: { a: Pt; b: Pt; typed: string; px: number }) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  let ang = (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
  ang = Math.round(((ang % 360) + 360) % 360);
  const mx = (a.x + b.x) / 2;
  const mz = (a.z + b.z) / 2;
  return (
    <g>
      <line x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke={ACCENT} strokeWidth={3 * px} strokeDasharray={`${8 * px} ${5 * px}`} />
      <g transform={`translate(${mx},${mz})`}>
        <rect x={-48 * px} y={-30 * px} width={96 * px} height={22 * px} rx={6 * px} fill={ACCENT} />
        <text y={-15 * px} fontSize={12 * px} fill="#fff" textAnchor="middle" fontWeight={600}>
          {typed ? `${typed}▌ mm` : `${fmt(len)} mm · ${ang}°`}
        </text>
      </g>
    </g>
  );
}

function WallShape({
  w,
  walls,
  px,
  selected,
  selOpening,
  onWallDown,
  onOpeningDown,
  interactive,
}: {
  w: Wall;
  walls: Wall[];
  px: number;
  selected: boolean;
  selOpening: string | null;
  onWallDown: (e: RPointerEvent) => void;
  onOpeningDown: (o: WallOpening) => (e: RPointerEvent) => void;
  interactive: boolean;
}) {
  void walls;
  const d = wallDir(w);
  const n = wallInward(w);
  const t = w.thickness;
  const L = wallLength(w);
  const P = (u: number, v: number) => ({ x: w.x1 + d.x * u + n.x * v, z: w.z1 + d.z * u + n.z * v });
  const poly = (pts: Pt[]) => pts.map((p) => `${p.x},${p.z}`).join(' ');
  const body = [P(0, 0), P(L, 0), P(L, -t), P(0, -t)];
  return (
    <g className={`fp-wall ${selected ? 'sel' : ''}`}>
      <polygon points={poly(body)} fill={selected ? '#f97316' : 'url(#fp-hatch)'} stroke={selected ? ACCENT : '#4a443d'} strokeWidth={1.2 * px} onPointerDown={interactive ? onWallDown : undefined} style={{ cursor: interactive ? 'move' : undefined }}>
        <title>{`${w.name}: ${fmt(L)} mm – húzd a kitoláshoz`}</title>
      </polygon>
      {w.openings.map((o) => {
        const on = o.id === selOpening;
        const stroke = on ? ACCENT : '#3b352f';
        const a = o.offset;
        const b = o.offset + o.width;
        const gap = [P(a, 0.5), P(b, 0.5), P(b, -t - 0.5), P(a, -t - 0.5)];
        return (
          <g key={o.id} onPointerDown={interactive ? onOpeningDown(o) : undefined} style={{ cursor: interactive ? 'ew-resize' : undefined }}>
            <polygon points={poly(gap)} fill={on ? '#fff3e8' : '#fff'} stroke={stroke} strokeWidth={1.2 * px} />
            {o.type === 'window' && (
              <>
                <line x1={P(a, -t * 0.4).x} y1={P(a, -t * 0.4).z} x2={P(b, -t * 0.4).x} y2={P(b, -t * 0.4).z} stroke={stroke} strokeWidth={1.2 * px} />
                <line x1={P(a, -t * 0.6).x} y1={P(a, -t * 0.6).z} x2={P(b, -t * 0.6).x} y2={P(b, -t * 0.6).z} stroke={stroke} strokeWidth={1.2 * px} />
              </>
            )}
            {o.type === 'header' && (
              <>
                <line x1={P(a, 0).x} y1={P(a, 0).z} x2={P(b, 0).x} y2={P(b, 0).z} stroke={stroke} strokeWidth={1.2 * px} strokeDasharray={`${6 * px} ${4 * px}`} />
                <line x1={P(a, -t).x} y1={P(a, -t).z} x2={P(b, -t).x} y2={P(b, -t).z} stroke={stroke} strokeWidth={1.2 * px} strokeDasharray={`${6 * px} ${4 * px}`} />
              </>
            )}
            {o.type === 'arch' && <line x1={P(a, -t / 2).x} y1={P(a, -t / 2).z} x2={P(b, -t / 2).x} y2={P(b, -t / 2).z} stroke={stroke} strokeWidth={1.2 * px} strokeDasharray={`${6 * px} ${4 * px}`} />}
            {o.type === 'door' && o.leaf !== false && <DoorSwing P={P} o={o} t={t} stroke={stroke} px={px} />}
            <title>{`${OPENING_LABEL[o.type]} ${o.width} mm – húzd a falon a mozgatáshoz`}</title>
          </g>
        );
      })}
    </g>
  );
}

function DoorSwing({ P, o, t, stroke, px }: { P: (u: number, v: number) => Pt; o: WallOpening; t: number; stroke: string; px: number }) {
  const inward = o.swing !== 'out';
  const s = inward ? 1 : -1;
  const base = inward ? 0 : -t;
  const hingeU = o.hinge === 'right' ? o.offset + o.width : o.offset;
  const freeU = o.hinge === 'right' ? o.offset : o.offset + o.width;
  const h = P(hingeU, base);
  const open = P(hingeU, base + s * o.width);
  const closed = P(freeU, base);
  // Ív a nyitott lap végétől a csukott helyzetig.
  const sweep = (o.hinge === 'right') === inward ? 1 : 0;
  return (
    <g pointerEvents="none">
      <line x1={h.x} y1={h.z} x2={open.x} y2={open.z} stroke={stroke} strokeWidth={2.5 * px} />
      <path d={`M ${open.x} ${open.z} A ${o.width} ${o.width} 0 0 ${sweep} ${closed.x} ${closed.z}`} fill="none" stroke={stroke} strokeWidth={1 * px} strokeDasharray={`${5 * px} ${4 * px}`} />
    </g>
  );
}

function WallLabels({ w, walls, px, selected }: { w: Wall; walls: Wall[]; px: number; selected: boolean }) {
  const d = wallDir(w);
  const n = wallInward(w);
  const L = wallLength(w);
  const mid = { x: (w.x1 + w.x2) / 2 + n.x * 22 * px, z: (w.z1 + w.z2) / 2 + n.z * 22 * px };
  let rot = (Math.atan2(d.z, d.x) * 180) / Math.PI;
  if (rot > 90 || rot < -90) rot += 180;
  const ang = cornerAngle(walls, w);
  const odd = ang != null && Math.abs(ang - 90) > 0.05 && Math.abs(ang - 270) > 0.05 && Math.abs(ang - 180) > 0.05;
  const showAng = ang != null && (odd || selected);
  const corner = { x: w.x1 + (n.x + d.x) * 26 * px, z: w.z1 + (n.z + d.z) * 26 * px };
  return (
    <g pointerEvents="none">
      <g transform={`translate(${mid.x},${mid.z}) rotate(${rot})`}>
        <rect x={-26 * px} y={-9 * px} width={52 * px} height={17 * px} rx={4 * px} fill={selected ? ACCENT : '#fff'} stroke={selected ? ACCENT : '#d8d1c6'} strokeWidth={px} />
        <text fontSize={11 * px} textAnchor="middle" dominantBaseline="central" fill={selected ? '#fff' : '#3b352f'} fontWeight={600}>
          {fmt(L)}
        </text>
      </g>
      {showAng && (
        <g transform={`translate(${corner.x},${corner.z})`}>
          <rect x={-22 * px} y={-8 * px} width={44 * px} height={16 * px} rx={8 * px} fill={odd ? '#fff1e8' : '#f4f3f0'} stroke={odd ? ACCENT : '#d8d1c6'} strokeWidth={px} />
          <text fontSize={10 * px} textAnchor="middle" dominantBaseline="central" fill={odd ? ACCENT : '#7d766c'} fontWeight={600}>
            {String(ang).replace('.', ',')}°
          </text>
        </g>
      )}
    </g>
  );
}
