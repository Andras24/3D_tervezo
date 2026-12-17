import { forwardRef, type ReactNode } from 'react';
import type { CabinetGeometry } from '../model/geometry';
import type { Panel } from '../model/types';

/**
 * A szekrény elölnézeti rajza (SVG, mm-ben): korpuszlapok, polcok, válaszfalak és a frontok
 * műszaki jelöléssel (ajtónál a nyitás háromszöge, fióknál fogantyú). A rajzoló és a sablontár
 * bélyegképei is ezt használják. A rajz y tengelye felfelé nő, mint a modellé: (x, -y).
 */

const BODY = new Set(['side', 'top', 'bottom', 'divider', 'fixed-shelf', 'shelf', 'rail', 'plinth', 'board']);

export interface Bounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function geoBounds(geo: CabinetGeometry): Bounds {
  const ps = geo.panels.filter((p) => BODY.has(p.role) || p.role === 'door' || p.role === 'drawer-front');
  if (!ps.length) return { x0: 0, x1: 1, y0: 0, y1: 1 };
  return {
    x0: Math.min(...ps.map((p) => p.center[0] - p.size[0] / 2)),
    x1: Math.max(...ps.map((p) => p.center[0] + p.size[0] / 2)),
    y0: Math.min(...ps.map((p) => p.center[1] - p.size[1] / 2)),
    y1: Math.max(...ps.map((p) => p.center[1] + p.size[1] / 2)),
  };
}

const rectOf = (p: Panel) => ({ x: p.center[0] - p.size[0] / 2, y: -(p.center[1] + p.size[1] / 2), w: p.size[0], h: p.size[1] });

export interface FrontViewProps {
  geo: CabinetGeometry;
  /** full = teli frontok, ghost = áttetsző frontok (látszik mögöttük a belső), none = frontok nélkül. */
  fronts?: 'full' | 'ghost' | 'none';
  /** Margó a rajz körül (mm), a méretvonalaknak. */
  pad?: number;
  className?: string;
  children?: ReactNode;
  onPointerDown?: React.PointerEventHandler<SVGSVGElement>;
  onPointerMove?: React.PointerEventHandler<SVGSVGElement>;
  onPointerUp?: React.PointerEventHandler<SVGSVGElement>;
  onPointerLeave?: React.PointerEventHandler<SVGSVGElement>;
  style?: React.CSSProperties;
}

export const FrontView = forwardRef<SVGSVGElement, FrontViewProps>(function FrontView({ geo, fronts = 'full', pad = 40, className, children, style, ...handlers }, ref) {
  const b = geoBounds(geo);
  const vb = `${b.x0 - pad} ${-b.y1 - pad} ${b.x1 - b.x0 + 2 * pad} ${b.y1 - b.y0 + 2 * pad}`;
  const body = geo.panels.filter((p) => BODY.has(p.role));
  // Hátulról előre: a polcok a oldalak mögött, a frontok mindenek előtt.
  body.sort((a, c) => a.center[2] - c.center[2]);
  // A belső fiókok elője az ajtó mögött van: az ajtók után, szaggatott vonallal rajzoljuk („mögötte”).
  const fr = geo.panels.filter((p) => p.role === 'door' || (p.role === 'drawer-front' && !p.inner));
  const inner = geo.panels.filter((p) => p.role === 'drawer-front' && p.inner);
  const spacers = geo.panels.filter((p) => p.role === 'spacer');
  const sw = Math.max(1.5, (b.x1 - b.x0) / 300);
  return (
    <svg ref={ref} className={`front-view ${className ?? ''}`} viewBox={vb} preserveAspectRatio="xMidYMid meet" style={style} {...handlers}>
      {body.map((p) => {
        const r = rectOf(p);
        return <rect key={p.id} x={r.x} y={r.y} width={r.w} height={r.h} className={`fv-body fv-${p.role}`} strokeWidth={sw} />;
      })}
      {fronts !== 'none' &&
        fr.map((p) => {
          const r = rectOf(p);
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          let sym = '';
          if (p.role === 'door') {
            // Műszaki jelölés: a háromszög csúcsa a pántos oldalon van.
            if (p.hinge === 'left') sym = `M${r.x + r.w} ${r.y} L${r.x} ${cy} L${r.x + r.w} ${r.y + r.h}`;
            else if (p.hinge === 'right') sym = `M${r.x} ${r.y} L${r.x + r.w} ${cy} L${r.x} ${r.y + r.h}`;
            else if (p.hinge === 'top') sym = `M${r.x} ${r.y + r.h} L${cx} ${r.y} L${r.x + r.w} ${r.y + r.h}`;
            else if (p.hinge === 'slide') sym = `M${r.x + r.w * 0.3} ${cy} h${r.w * 0.4} m-${r.w * 0.08} -${r.w * 0.06} l${r.w * 0.08} ${r.w * 0.06} l-${r.w * 0.08} ${r.w * 0.06}`;
          }
          const hw = Math.min(r.w * 0.35, 160);
          return (
            <g key={p.id} className={`fv-front ${fronts}`}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} strokeWidth={sw} />
              {sym && <path d={sym} strokeWidth={sw * 0.8} fill="none" />}
              {p.role === 'drawer-front' && <path d={`M${cx - hw / 2} ${r.y + Math.min(40, r.h * 0.25)} h${hw}`} strokeWidth={sw * 2.2} strokeLinecap="round" className="fv-handle" />}
            </g>
          );
        })}
      {spacers.map((p) => {
        const r = rectOf(p);
        return <rect key={p.id} x={r.x} y={r.y} width={r.w} height={r.h} className="fv-spacer" strokeWidth={sw * 0.7} />;
      })}
      {inner.map((p) => {
        const r = rectOf(p);
        return (
          <g key={p.id} className={`fv-inner ${fronts}`}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} strokeWidth={sw} strokeDasharray={`${sw * 4} ${sw * 3}`} />
          </g>
        );
      })}
      {children}
    </svg>
  );
});
