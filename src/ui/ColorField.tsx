import { useEffect, useMemo, useRef, useState } from 'react';
import { RAL_CLASSIC } from '../model/ral';

export interface Swatch {
  hex: string;
  name: string;
}

/** Alapszínek falhoz: festett falak leggyakoribb árnyalatai és néhány RAL. */
export const WALL_SWATCHES: Swatch[] = [
  { hex: '#ffffff', name: 'Fehér' },
  { hex: '#f3f1ed', name: 'Törtfehér' },
  { hex: '#efe6d2', name: 'Krém' },
  { hex: '#e3d5bd', name: 'Bézs' },
  { hex: '#cfc6b8', name: 'Greige' },
  { hex: '#dcdcd8', name: 'Világosszürke' },
  { hex: '#b9bbb6', name: 'Galambszürke' },
  { hex: '#b7c2ad', name: 'Zsályazöld' },
  { hex: '#c5d3dd', name: 'Púderkék' },
  { hex: '#e4c9b8', name: 'Púder' },
  { hex: '#c97b5a', name: 'Terrakotta' },
  { hex: '#3f4448', name: 'Antracit' },
];

/** Alapszínek padlóhoz: fa, csempe, kő. */
export const FLOOR_SWATCHES: Swatch[] = [
  { hex: '#d9cfc1', name: 'Homok' },
  { hex: '#e2cfae', name: 'Világos tölgy' },
  { hex: '#c19a6b', name: 'Natúr tölgy' },
  { hex: '#a0703f', name: 'Füstölt tölgy' },
  { hex: '#7a5537', name: 'Dió' },
  { hex: '#a39b8f', name: 'Szürke tölgy' },
  { hex: '#ecebe8', name: 'Fehér csempe' },
  { hex: '#b8b4ad', name: 'Beton' },
  { hex: '#9e9e9a', name: 'Szürke csempe' },
  { hex: '#4a4c4e', name: 'Antracit kő' },
  { hex: '#b86b4b', name: 'Terrakotta' },
  { hex: '#2f2b28', name: 'Sötét kő' },
];

/** Nyílászárók (ajtólap, ablakkeret). */
export const JOINERY_SWATCHES: Swatch[] = [
  { hex: '#ffffff', name: 'Fehér' },
  { hex: '#f7fbf5', name: 'RAL 9016' },
  { hex: '#efe9dc', name: 'Krémfehér' },
  { hex: '#c9cbc6', name: 'Világosszürke' },
  { hex: '#373f43', name: 'RAL 7016 antracit' },
  { hex: '#1d1d1d', name: 'Fekete' },
  { hex: '#c19a6b', name: 'Tölgy' },
  { hex: '#7a5537', name: 'Dió' },
];

/** A leggyakrabban kért RAL kódok gyors gombokhoz. */
const POPULAR_RAL = ['9010', '9016', '9001', '1013', '1015', '7035', '7044', '7016', '9005'];

const RAL_MAP = new Map(RAL_CLASSIC.map(([c, h, n]) => [c, { hex: h, name: n }]));
const RAL_BY_HEX = new Map(RAL_CLASSIC.map(([c, h, n]) => [h, { code: c, name: n }]));

/** RAL kód keresése: „9010”, „RAL 9010”, „ral9010” mind jó. */
export function findRal(input: string): { code: string; hex: string; name: string } | null {
  const m = input.replace(/\s+/g, '').toUpperCase().match(/^(?:RAL)?(\d{4})$/);
  if (!m) return null;
  const r = RAL_MAP.get(m[1]);
  return r ? { code: m[1], ...r } : null;
}

/** HEX kód értelmezése (#abc, abc, #aabbcc, aabbcc). */
export function parseHex(input: string): string | null {
  const t = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(t)) return `#${t[0]}${t[0]}${t[1]}${t[1]}${t[2]}${t[2]}`;
  if (/^[0-9a-f]{6}$/.test(t)) return `#${t}`;
  return null;
}

/** A szín neve, ha az alappalettában vagy a RAL táblában szerepel. */
export function colorName(hex: string, swatches: Swatch[] = []): string | null {
  const h = hex.toLowerCase();
  const sw = swatches.find((s) => s.hex === h);
  if (sw) return sw.name;
  const r = RAL_BY_HEX.get(h);
  return r ? `RAL ${r.code}` : null;
}

function textOn(hex: string): string {
  const v = parseInt(hex.slice(1), 16);
  const l = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return l > 150 ? '#24211d' : '#fff';
}

/**
 * Színválasztó: alapszínek egy kattintással, mellette HEX és RAL kód megadása.
 * A teljes színválasztó csak végső lehetőségként, külön gombon érhető el.
 */
export function ColorField({
  label,
  value,
  onChange,
  swatches = WALL_SWATCHES,
  allowDefault,
  defaultLabel = 'Alapértelmezett',
  defaultValue,
}: {
  label?: string;
  value: string | null;
  onChange: (hex: string | null) => void;
  swatches?: Swatch[];
  /** Van-e „alapértelmezett” (örökölt) választás (pl. a fal a helyiség színét kapja). */
  allowDefault?: boolean;
  defaultLabel?: string;
  /** Az örökölt szín (a mintához). */
  defaultValue?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (!open) {
      // A lebegő panel a gomb alá (ha nem fér, fölé) kerül, a görgethető oldalsávon kívül.
      const r = ref.current!.querySelector('.color-btn')!.getBoundingClientRect();
      const W = 296;
      const H = 470;
      const top = r.bottom + H + 8 > window.innerHeight ? Math.max(8, r.top - H - 6) : r.bottom + 6;
      const left = Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8));
      setPos({ top, left });
    }
    setOpen(!open);
  };
  const shown = value ?? defaultValue ?? '#ffffff';
  const name = value == null ? defaultLabel : colorName(value, swatches) ?? value.toUpperCase();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const scroll = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    window.addEventListener('scroll', scroll, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open]);

  return (
    <div className="field color-field" ref={ref}>
      {label && <span className="field-label">{label}</span>}
      <button type="button" className={`color-btn ${open ? 'on' : ''}`} onClick={toggle}>
        <span className="color-dot" style={{ background: shown }} />
        <span className="color-name">{name}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ColorPopover
          pos={pos}
          value={value}
          swatches={swatches}
          allowDefault={allowDefault}
          defaultLabel={defaultLabel}
          defaultValue={defaultValue}
          onPick={(v, close) => {
            onChange(v);
            if (close) setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function ColorPopover({
  pos,
  value,
  swatches,
  allowDefault,
  defaultLabel,
  defaultValue,
  onPick,
}: {
  pos: { top: number; left: number };
  value: string | null;
  swatches: Swatch[];
  allowDefault?: boolean;
  defaultLabel: string;
  defaultValue?: string;
  onPick: (v: string | null, close: boolean) => void;
}) {
  const [hex, setHex] = useState(value?.toUpperCase() ?? '');
  const [ral, setRal] = useState(() => (value ? RAL_BY_HEX.get(value.toLowerCase())?.code ?? '' : ''));
  const ralHit = useMemo(() => findRal(ral), [ral]);
  const hexHit = parseHex(hex);
  const ralSuggest = useMemo(() => {
    const q = ral.replace(/\D/g, '');
    if (!q || q.length >= 4) return [];
    return RAL_CLASSIC.filter(([c]) => c.startsWith(q)).slice(0, 8);
  }, [ral]);
  const cur = value?.toLowerCase();

  return (
    <div className="color-pop" style={{ top: pos.top, left: pos.left }} onMouseDown={(e) => e.stopPropagation()}>
      <div className="cp-title">Alapszínek</div>
      <div className="cp-grid">
        {allowDefault && (
          <button type="button" className={`cp-sw default ${value == null ? 'on' : ''}`} title={defaultLabel} onClick={() => onPick(null, true)}>
            <span style={{ background: defaultValue }} />
            <i>Alap</i>
          </button>
        )}
        {swatches.map((s) => (
          <button key={s.hex + s.name} type="button" className={`cp-sw ${cur === s.hex ? 'on' : ''}`} title={`${s.name} (${s.hex.toUpperCase()})`} onClick={() => onPick(s.hex, true)}>
            <span style={{ background: s.hex }} />
            <i>{s.name}</i>
          </button>
        ))}
      </div>

      <div className="cp-title">Népszerű RAL színek</div>
      <div className="cp-ral-row">
        {POPULAR_RAL.map((c) => {
          const r = RAL_MAP.get(c)!;
          return (
            <button
              key={c}
              type="button"
              className={`cp-ral ${cur === r.hex ? 'on' : ''}`}
              style={{ background: r.hex, color: textOn(r.hex) }}
              title={`RAL ${c} – ${r.name}`}
              onClick={() => onPick(r.hex, true)}
            >
              {c}
            </button>
          );
        })}
      </div>

      <div className="cp-codes">
        <label className="cp-code">
          <span>RAL kód</span>
          <div className="cp-input">
            <b>RAL</b>
            <input
              value={ral}
              placeholder="pl. 9010"
              inputMode="numeric"
              maxLength={8}
              onChange={(e) => setRal(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && ralHit && onPick(ralHit.hex, true)}
            />
            {ralHit && <span className="cp-prev" style={{ background: ralHit.hex }} />}
          </div>
          <small className={ralHit ? '' : 'muted'}>{ralHit ? ralHit.name : ral.replace(/\D/g, '').length >= 4 ? 'Nincs ilyen RAL Classic kód' : '4 számjegy'}</small>
          {ralHit && (
            <button type="button" className="btn primary sm" onClick={() => onPick(ralHit.hex, true)}>
              Alkalmaz
            </button>
          )}
          {ralSuggest.length > 0 && (
            <div className="cp-suggest">
              {ralSuggest.map(([c, h, n]) => (
                <button key={c} type="button" title={n} onClick={() => setRal(c)}>
                  <span style={{ background: h }} />
                  {c}
                </button>
              ))}
            </div>
          )}
        </label>
        <label className="cp-code">
          <span>HEX kód</span>
          <div className="cp-input">
            <b>#</b>
            <input
              value={hex.replace(/^#/, '')}
              placeholder="F3F1ED"
              maxLength={7}
              onChange={(e) => setHex(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && hexHit && onPick(hexHit, true)}
            />
            {hexHit && <span className="cp-prev" style={{ background: hexHit }} />}
          </div>
          <small className="muted">{hexHit ? colorName(hexHit) ?? 'Egyedi szín' : '6 jegyű kód'}</small>
          {hexHit && (
            <button type="button" className="btn primary sm" onClick={() => onPick(hexHit, true)}>
              Alkalmaz
            </button>
          )}
        </label>
      </div>

      <details className="cp-more">
        <summary>Egyéni szín színkeverővel…</summary>
        <input type="color" value={value ?? defaultValue ?? '#ffffff'} onChange={(e) => onPick(e.target.value, false)} />
      </details>
      <p className="cp-note">A képernyőn látott RAL szín tájékoztató jellegű; a valós árnyalatot a színkártyán ellenőrizd.</p>
    </div>
  );
}
