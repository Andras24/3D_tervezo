import { innerHandleOf } from '../model/hardware';
import { useMemo, useRef, useState } from 'react';
import { buildCabinet } from '../model/geometry';
import { collectZoneIds, findZone } from '../model/zones';
import { defaultHandlePlace, frontKind, HANDLE_SPACINGS, HANDLE_WIDTH, handleLayout, handlePlaceFor } from '../model/handle';
import type { Cabinet, HandlePlace, Panel, Zone } from '../model/types';
import { useStore } from '../store';
import { NumberField, Segmented } from './controls';

/**
 * Fogantyú elhelyezése, nagyon vizuálisan: a front méretarányos rajza a fogantyúval, ami egérrel
 * húzható (középre, élekhez tapad), a mért távolság méretvonallal; alatta irány, mérési pont, méret.
 * Szekrény szinten ajtókra és fiókokra külön, rekesz szinten saját felülírásként.
 */
export function HandlePlaceBlock({ cab, zone, handleId }: { cab: Cabinet; zone?: Zone; handleId: string | null }) {
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const update = useStore((s) => s.updateCabinet);
  const updateZone = useStore((s) => s.updateZone);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  const ids = zone ? new Set(collectZoneIds(zone)) : null;
  const fronts = geo.panels.filter((p) => (p.role === 'door' || p.role === 'drawer-front') && p.hinge !== 'top' && (!p.inner || innerHandleOf(cab, p)) && (!ids || (p.zoneId && ids.has(p.zoneId))));
  const kinds = [...new Set(fronts.map(frontKind))];
  const [kindSel, setKind] = useState<'door' | 'drawer'>(kinds[0] ?? 'door');
  const kind = kinds.includes(kindSel) ? kindSel : kinds[0];
  const drilling = hardware.find((h) => h.id === handleId)?.drilling;
  if (!handleId || !kind) return null;
  const sample = fronts.find((p) => frontKind(p) === kind)!;

  // Rekesz: saját beállítás vagy a szekrényé.
  const own = zone?.front.handlePlace;
  const place = zone ? (own ?? handlePlaceFor(cab, sample)) : (cab.handlePlace?.[kind] ?? defaultHandlePlace(kind));
  const set = (next: HandlePlace | null) => {
    if (zone) updateZone(cab.id, zone.id, (z) => ({ ...z, front: { ...z.front, handlePlace: next ?? undefined } }), 'Fogantyú helye');
    else update(cab.id, { handlePlace: { ...cab.handlePlace, [kind]: next ?? undefined } }, 'Fogantyú helye');
  };
  const patch = (p: Partial<HandlePlace>) => set({ ...place, ...p });
  const isDefault = zone ? !own : !cab.handlePlace?.[kind];
  const zoneOverrides = !zone
    ? fronts.filter((p) => frontKind(p) === kind && p.zoneId && findZone(cab.root, p.zoneId)?.front.handlePlace).length
    : 0;

  return (
    <div className="hpl-block">
      <div className="hpl-head">
        <span className="field-label">Fogantyú helye és mérete</span>
        {kinds.length > 1 && (
          <Segmented<'door' | 'drawer'>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'door', label: 'Ajtók' },
              { value: 'drawer', label: 'Fiókok' },
            ]}
          />
        )}
      </div>
      {zone && (
        <Segmented<'cab' | 'own'>
          value={own ? 'own' : 'cab'}
          onChange={(v) => set(v === 'own' ? { ...place } : null)}
          options={[
            { value: 'cab', label: 'Szekrény szerint' },
            { value: 'own', label: 'Saját ebben a rekeszben' },
          ]}
        />
      )}
      <HandleSketch panel={sample} place={place} drilling={drilling} onChange={zone && !own ? undefined : patch} />
      {(!zone || own) && <HandleControls panel={sample} place={place} drilling={drilling} onPatch={patch} />}
      <div className="hpl-foot">
        {!isDefault && (
          <button className="link-btn" onClick={() => set(null)}>
            ↺ {zone ? 'vissza a szekrény beállítására' : 'alapra (középen)'}
          </button>
        )}
        {zoneOverrides > 0 && <span className="muted small">{zoneOverrides} front saját elhelyezéssel (rekeszben állítva)</span>}
      </div>
    </div>
  );
}

const SW = 270;
const SH = 190;
const PAD = 26;

/** Méretarányos front-rajz a fogantyúval; húzással mozgatható, a távolság méretvonallal. */
function HandleSketch({ panel, place, drilling, onChange }: { panel: Panel; place: HandlePlace; drilling?: Parameters<typeof handleLayout>[2]; onChange?: (p: Partial<HandlePlace>) => void }) {
  const [W, H] = panel.size;
  const k = Math.min((SW - 2 * PAD) / W, (SH - 2 * PAD) / H);
  const ox = (SW - W * k) / 2;
  const oy = (SH - H * k) / 2;
  const X = (u: number) => ox + u * k;
  const Y = (v: number) => oy + (H - v) * k;
  const lay = handleLayout(panel, place, drilling);
  const eu = lay.vertical ? HANDLE_WIDTH : lay.length;
  const ev = lay.vertical ? lay.length : HANDLE_WIDTH;
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState(false);
  const hingeSide = panel.hinge === 'left' ? 'left' : panel.hinge === 'right' ? 'right' : null;
  const openSide = hingeSide === 'left' ? 'right' : hingeSide === 'right' ? 'left' : null;

  const toMm = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * SW;
    const sy = ((e.clientY - r.top) / r.height) * SH;
    return { u: (sx - ox) / k, v: H - (sy - oy) / k };
  };
  const move = (e: React.PointerEvent) => {
    if (!drag || !onChange) return;
    const { u, v } = toMm(e);
    const snap = 12 / k; // ~12 px tapadás középre
    // vízszintes
    let hFrom: HandlePlace['hFrom'];
    let hDist = 0;
    if (Math.abs(u - W / 2) < snap) hFrom = 'center';
    else {
      const side = u < W / 2 ? 'left' : 'right';
      hFrom = side === openSide ? 'open' : side;
      const c = side === 'left' ? u : W - u;
      hDist = Math.max(0, Math.round(c - (place.hRef === 'edge' ? eu / 2 : 0)));
    }
    let vFrom: HandlePlace['vFrom'];
    let vDist = 0;
    if (Math.abs(v - H / 2) < snap) vFrom = 'center';
    else {
      vFrom = v > H / 2 ? 'top' : 'bottom';
      const c = vFrom === 'top' ? H - v : v;
      vDist = Math.max(0, Math.round(c - (place.vRef === 'edge' ? ev / 2 : 0)));
    }
    onChange({ hFrom, hDist, vFrom, vDist });
  };

  // Méretvonalak a mért élektől.
  const hEdge = place.hFrom === 'open' ? openSide : place.hFrom === 'left' || place.hFrom === 'right' ? place.hFrom : null;
  const hTarget = place.hRef === 'edge' ? (hEdge === 'left' ? lay.u - eu / 2 : lay.u + eu / 2) : lay.u;
  const vTarget = place.vRef === 'edge' ? (place.vFrom === 'top' ? lay.v + ev / 2 : lay.v - ev / 2) : lay.v;
  return (
    <svg
      ref={svg}
      className={`hpl-sketch ${onChange ? 'live' : ''}`}
      viewBox={`0 0 ${SW} ${SH}`}
      onPointerMove={move}
      onPointerUp={() => setDrag(false)}
      onPointerLeave={() => setDrag(false)}
    >
      <rect x={X(0)} y={Y(H)} width={W * k} height={H * k} className="hpl-front" />
      {/* középvonalak */}
      <line x1={X(W / 2)} y1={Y(H)} x2={X(W / 2)} y2={Y(0)} className="hpl-center" />
      <line x1={X(0)} y1={Y(H / 2)} x2={X(W)} y2={Y(H / 2)} className="hpl-center" />
      {/* pántoldal jelölése */}
      {hingeSide && <line x1={X(hingeSide === 'left' ? 0 : W)} y1={Y(H) + 6} x2={X(hingeSide === 'left' ? 0 : W)} y2={Y(0) - 6} className="hpl-hinge" />}
      {hingeSide && (
        <text x={X(hingeSide === 'left' ? 0 : W) + (hingeSide === 'left' ? 4 : -4)} y={Y(0) - 6} className="hpl-note" textAnchor={hingeSide === 'left' ? 'start' : 'end'}>
          pánt
        </text>
      )}
      {/* fogantyú */}
      <g
        className={`hpl-handle ${drag ? 'drag' : ''}`}
        onPointerDown={(e) => {
          if (!onChange) return;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDrag(true);
        }}
      >
        <rect x={X(lay.u - eu / 2) - 2} y={Y(lay.v + ev / 2) - 2} width={eu * k + 4} height={ev * k + 4} rx={4} className="hpl-hit" />
        <rect x={X(lay.u - eu / 2)} y={Y(lay.v + ev / 2)} width={Math.max(3, eu * k)} height={Math.max(3, ev * k)} rx={Math.min(eu, ev) * k * 0.5} className="hpl-bar" />
        {lay.holes.map((h, i) => (
          <circle key={i} cx={X(h.u)} cy={Y(h.v)} r={2} className="hpl-hole" />
        ))}
      </g>
      {/* méretvonal vízszintesen */}
      {hEdge && (
        <Dim x1={X(hEdge === 'left' ? 0 : W)} y1={Y(lay.v) + (lay.vertical ? 0 : 14)} x2={X(hTarget)} y2={Y(lay.v) + (lay.vertical ? 0 : 14)} label={`${Math.round(place.hDist)}`} onEdit={onChange ? (hDist) => onChange({ hDist }) : undefined} />
      )}
      {place.vFrom !== 'center' && (
        <Dim x1={X(lay.u) + (lay.vertical ? 14 : 0)} y1={Y(place.vFrom === 'top' ? H : 0)} x2={X(lay.u) + (lay.vertical ? 14 : 0)} y2={Y(vTarget)} label={`${Math.round(place.vDist)}`} vertical onEdit={onChange ? (vDist) => onChange({ vDist }) : undefined} />
      )}
      <text x={SW / 2} y={SH - 6} className="hpl-note" textAnchor="middle">
        {Math.round(W)} × {Math.round(H)} mm{onChange ? ' · húzd a fogantyút' : ''}
      </text>
    </svg>
  );
}

function Dim({ x1, y1, x2, y2, label, vertical, onEdit }: { x1: number; y1: number; x2: number; y2: number; label: string; vertical?: boolean; onEdit?: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  if (Math.abs(x2 - x1) + Math.abs(y2 - y1) < 2 && !onEdit) return null;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const bw = 40;
  const bh = 16;
  const bx = vertical ? mx + 4 : mx - bw / 2;
  const by = vertical ? my - bh / 2 : my + 3;
  const commit = () => {
    if (text != null && onEdit) {
      const v = Number(text.replace(',', '.'));
      if (Number.isFinite(v) && v >= 0) onEdit(Math.round(v * 10) / 10);
    }
    setText(null);
  };
  return (
    <g className="hpl-dim">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {vertical ? (
        <>
          <line x1={x1 - 4} y1={y1} x2={x1 + 4} y2={y1} />
          <line x1={x2 - 4} y1={y2} x2={x2 + 4} y2={y2} />
        </>
      ) : (
        <>
          <line x1={x1} y1={y1 - 4} x2={x1} y2={y1 + 4} />
          <line x1={x2} y1={y2 - 4} x2={x2} y2={y2 + 4} />
        </>
      )}
      {onEdit ? (
        // Beírható méret: kattints a narancs számra, írd be, Enter.
        <foreignObject x={bx} y={by} width={bw} height={bh}>
          <input
            className="hpl-dim-input"
            inputMode="decimal"
            title="Írd be a távolságot (mm), majd Enter"
            value={text ?? label}
            onFocus={(e) => {
              setText(label);
              e.currentTarget.select();
            }}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') {
                setText(null);
                (e.target as HTMLInputElement).blur();
              }
              e.stopPropagation();
            }}
            onPointerDown={(e) => e.stopPropagation()}
          />
        </foreignObject>
      ) : (
        <>
          <rect x={bx} y={by} width={bw} height={bh} rx={3} className="hpl-dim-bg" />
          <text x={bx + bw / 2} y={by + 11.5} textAnchor="middle">
            {label}
          </text>
        </>
      )}
    </g>
  );
}

function HandleControls({ panel, place, drilling, onPatch }: { panel: Panel; place: HandlePlace; drilling?: Parameters<typeof handleLayout>[2]; onPatch: (p: Partial<HandlePlace>) => void }) {
  const lay = handleLayout(panel, place, drilling);
  const sideDoor = panel.role === 'door' && (panel.hinge === 'left' || panel.hinge === 'right');
  const spacings = [...new Set([...HANDLE_SPACINGS, Math.round(lay.spacing)])].sort((a, b) => a - b);
  return (
    <div className="hpl-controls">
      <div className="hpl-row">
        <span className="hpl-lbl">Irány</span>
        <Segmented<HandlePlace['orient']>
          value={place.orient}
          onChange={(orient) => onPatch({ orient })}
          options={[
            { value: 'auto', label: 'Auto', title: 'Oldalra nyíló ajtón függőleges, máshol vízszintes' },
            { value: 'h', label: '━ Vízszintes' },
            { value: 'v', label: '┃ Függőleges' },
          ]}
        />
      </div>
      <div className="hpl-row">
        <span className="hpl-lbl">Magasság</span>
        <Segmented<HandlePlace['vFrom']>
          value={place.vFrom}
          onChange={(vFrom) => onPatch({ vFrom, vDist: vFrom === 'center' ? 0 : place.vDist || 60 })}
          options={[
            { value: 'center', label: 'Középen' },
            { value: 'top', label: 'Felülről' },
            { value: 'bottom', label: 'Alulról' },
          ]}
        />
      </div>
      {place.vFrom !== 'center' && (
        <div className="hpl-row sub">
          <NumberField value={place.vDist} min={0} onChange={(v) => onPatch({ vDist: v ?? 0 })} />
          <Segmented<HandlePlace['vRef']>
            value={place.vRef}
            onChange={(vRef) => onPatch({ vRef })}
            options={[
              { value: 'center', label: 'a fogantyú közepéig' },
              { value: 'edge', label: 'a széléig' },
            ]}
          />
        </div>
      )}
      <div className="hpl-row">
        <span className="hpl-lbl">Oldalt</span>
        <Segmented<HandlePlace['hFrom']>
          value={place.hFrom}
          onChange={(hFrom) => onPatch({ hFrom, hDist: hFrom === 'center' ? 0 : place.hDist || 50 })}
          options={[
            { value: 'center', label: 'Középen' },
            ...(sideDoor ? [{ value: 'open' as const, label: 'Nyitó oldaltól', title: 'A pánttal szemközti éltől (tükrözéskor is jó helyen marad)' }] : []),
            { value: 'left', label: 'Balról' },
            { value: 'right', label: 'Jobbról' },
          ]}
        />
      </div>
      {place.hFrom !== 'center' && (
        <div className="hpl-row sub">
          <NumberField value={place.hDist} min={0} onChange={(v) => onPatch({ hDist: v ?? 0 })} />
          <Segmented<HandlePlace['hRef']>
            value={place.hRef}
            onChange={(hRef) => onPatch({ hRef })}
            options={[
              { value: 'center', label: 'a fogantyú közepéig' },
              { value: 'edge', label: 'a széléig' },
            ]}
          />
        </div>
      )}
      <div className="hpl-row">
        <span className="hpl-lbl">Furattáv</span>
        <div className="hpl-chips">
          {spacings.map((s) => (
            <button key={s} className={`chip ${Math.round(lay.spacing) === s ? 'on' : ''}`} onClick={() => onPatch({ spacing: s, length: undefined })}>
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="hpl-row">
        <span className="hpl-lbl">Teljes hossz</span>
        <NumberField value={place.length ?? null} placeholder={`${Math.round(lay.length)} (auto)`} allowEmpty min={lay.spacing + 10} onChange={(v) => onPatch({ length: v ?? undefined })} />
      </div>
    </div>
  );
}
