import type { ReactNode } from 'react';
import { LIFT_LABEL } from '../model/blumLift';
import type { LiftCheck } from '../model/hardware';
import type { AccessoryModel, DrawerSystem, Hardware, InsertSystem, LiftSystem, MotionSystem, PocketSystem } from '../model/types';

/** Pánt adatai a megnevezésből (a katalógustételek neve tartalmazza a szöget és a ráütődést). */
export function hingeInfo(h: Hardware): { angle: number; overlay: 'full' | 'half' | 'inset' | null; blumotion: boolean; tilt: number } {
  const n = h.name.toLowerCase();
  // A szögpántok „+30°” / „−15°” jelölése a korpuszoldal dőlése, nem a nyitásszög.
  const angle = Number(/(?<![+\u2212\u2013-])\b(\d{2,3})°/.exec(h.name)?.[1] ?? 110);
  const t = /([+\u2212\u2013-])(\d{1,2})°/.exec(h.name);
  const tilt = t ? (t[1] === '+' ? 1 : -1) * Number(t[2]) : 0;
  const overlay = n.includes('félráütődő') || n.includes('félig ráütődő') ? 'half' : n.includes('közézáródó') ? 'inset' : n.includes('ráütődő') ? 'full' : null;
  return { angle, overlay, blumotion: n.includes('blumotion'), tilt };
}

/** Magasság-betű a fiókrendszer nevéből (pl. „LEGRABOX pure M” → M). */
export function heightCode(h: Hardware): string | undefined {
  if (/D \(K kávával\)/.test(h.name)) return 'D·K';
  return /\b(N|M|K|C|F|D|D-K)\s*\(káva/.exec(h.name)?.[1] ?? /\b(C|D)\s*\(/.exec(h.name)?.[1] ?? /,\s*(C|D)\b/.exec(h.name)?.[1];
}

/*
 * Vasalatok rajzos bemutatása (SVG): minden tételhez egy önmagát magyarázó kis ábra – fiók
 * oldalnézetben a magasság-betűvel, pánt a nyitási szöggel, felnyíló a front mozgáspályájával.
 */

const STROKE = '#4a443c';
const ACCENT = '#c2410c';
const SOFT = '#f3ede6';

function Frame({ size, children, title }: { size: number; children: ReactNode; title?: string }) {
  return (
    <svg className="hw-ico" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

/** Fiók oldalnézetből: korpuszoldal, fiókoldal a magassággal, sín, kihúzás iránya. */
function DrawerIco({ s, code }: { s: DrawerSystem; code?: string }) {
  const metal = s.kind === 'box';
  const h = metal ? Math.min(60, Math.max(18, ((s.sideHeight ?? 90) / 241) * 60)) : 34;
  const y1 = 78;
  const y0 = y1 - h;
  return (
    <>
      <rect x="8" y="14" width="84" height="72" rx="3" fill={SOFT} stroke="#d8d0c4" />
      {/* fiókelő */}
      <rect x="76" y={y0 - 6} width="8" height={h + 12} rx="1.5" fill="#e6dccf" stroke={STROKE} strokeWidth="1.2" />
      {/* fiókoldal */}
      <rect x="18" y={y0} width="58" height={h} rx={metal ? 3 : 1.5} fill={metal ? '#c9ccd0' : '#e9dcc8'} stroke={STROKE} strokeWidth="1.2" />
      {/* sín */}
      <rect x="16" y={y1 + 1} width="62" height="3" rx="1" fill={ACCENT} />
      <path d="M58 92 h22 m-5 -4 l5 4 l-5 4" stroke={ACCENT} strokeWidth="2" fill="none" />
      {metal && code && (
        <text x="47" y={y0 + h / 2 + 5} textAnchor="middle" fontSize="16" fontWeight="700" fill={STROKE}>
          {code}
        </text>
      )}
      {!metal && (
        <text x="47" y={y0 + h / 2 + 4} textAnchor="middle" fontSize="10" fill={STROKE}>
          fa fiók
        </text>
      )}
    </>
  );
}

/** Pánt felülnézetből: korpuszoldal, ajtó, és a nyitási szög íve. */
function HingeIco({ s }: { s: { angle: number } }) {
  const a = (Math.min(s.angle, 170) * Math.PI) / 180;
  const cx = 30;
  const cy = 70;
  const r = 52;
  // Az ajtó a csukott helyzetből (jobbra vízszintes) a szög szerint nyílik.
  const ox = cx + r * Math.cos(a);
  const oy = cy - r * Math.sin(a);
  const large = s.angle > 180 ? 1 : 0;
  return (
    <>
      <rect x="18" y="72" width="10" height="22" fill={SOFT} stroke={STROKE} strokeWidth="1.2" />
      <line x1={cx} y1={cy} x2={cx + r} y2={cy} stroke="#c9c2b8" strokeWidth="5" strokeDasharray="3 3" />
      <path d={`M ${cx + r * 0.6} ${cy} A ${r * 0.6} ${r * 0.6} 0 ${large} 0 ${cx + r * 0.6 * Math.cos(a)} ${cy - r * 0.6 * Math.sin(a)}`} fill="none" stroke={ACCENT} strokeWidth="2" />
      <line x1={cx} y1={cy} x2={ox} y2={oy} stroke={STROKE} strokeWidth="6" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="5" fill={ACCENT} />
      <text x="66" y="92" textAnchor="middle" fontSize="15" fontWeight="700" fill={STROKE}>
        {s.angle}°
      </text>
    </>
  );
}

/** Felnyíló oldalnézetből: korpusz, a front csukott és nyitott helyzete, mozgáspálya. */
function LiftIco({ s }: { s: LiftSystem }) {
  const cab = <rect x="20" y="40" width="50" height="50" fill={SOFT} stroke="#d8d0c4" />;
  const closed = <line x1="72" y1="40" x2="72" y2="90" stroke="#c9c2b8" strokeWidth="4" strokeDasharray="3 3" />;
  let open: ReactNode;
  let path: ReactNode;
  switch (s.system) {
    case 'hf':
      open = <path d="M72 40 L92 30 L74 22" fill="none" stroke={STROKE} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />;
      path = <path d="M74 88 C 90 70, 92 45, 80 26" fill="none" stroke={ACCENT} strokeWidth="1.8" strokeDasharray="4 3" />;
      break;
    case 'hs':
      open = <line x1="58" y1="34" x2="64" y2="6" stroke={STROKE} strokeWidth="4" strokeLinecap="round" />;
      path = <path d="M76 70 C 90 50, 82 20, 66 16" fill="none" stroke={ACCENT} strokeWidth="1.8" strokeDasharray="4 3" />;
      break;
    case 'hl':
      open = <line x1="74" y1="34" x2="74" y2="-6" stroke={STROKE} strokeWidth="4" strokeLinecap="round" />;
      path = <path d="M84 84 L84 20 m-4 6 l4 -6 l4 6" fill="none" stroke={ACCENT} strokeWidth="1.8" />;
      break;
    default:
      open = <line x1="72" y1="40" x2="96" y2="18" stroke={STROKE} strokeWidth="4" strokeLinecap="round" />;
      path = <path d="M74 88 A 48 48 0 0 0 96 24" fill="none" stroke={ACCENT} strokeWidth="1.8" strokeDasharray="4 3" />;
  }
  return (
    <>
      {cab}
      {closed}
      {path}
      {open}
      <rect x="22" y="44" width="10" height="16" rx="2" fill="#3d4248" />
      <text x="45" y="80" textAnchor="middle" fontSize="12" fontWeight="700" fill={STROKE}>
        {s.system.toUpperCase()}
      </text>
    </>
  );
}

function MotionIco({ s }: { s: MotionSystem }) {
  if (s.system === 'servo-drive')
    return (
      <>
        <rect x="14" y="30" width="62" height="44" rx="4" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
        <path d="M52 22 L38 54 H50 L42 82 L66 44 H53 L60 22 Z" fill={ACCENT} />
      </>
    );
  return (
    <>
      <rect x="14" y="26" width="40" height="54" rx="3" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
      <rect x="56" y="26" width="6" height="54" rx="2" fill="#e6dccf" stroke={STROKE} strokeWidth="1.2" />
      <circle cx="82" cy="53" r="9" fill="none" stroke={ACCENT} strokeWidth="2" />
      <circle cx="82" cy="53" r="3" fill={ACCENT} />
      <path d="M74 53 H66 m4 -4 l-4 4 l4 4" stroke={ACCENT} strokeWidth="2" fill="none" />
      {s.system === 'tip-on-blumotion' && (
        <text x="34" y="58" textAnchor="middle" fontSize="9" fill={STROKE}>
          + csill.
        </text>
      )}
    </>
  );
}

function GenericIco({ category }: { category: Hardware['category'] }) {
  const label: Record<string, string> = { 'shelf-support': 'Ø', connector: '⊥', handle: '⌐', leg: '▮', other: '•', hinge: '⌒', slide: '⇥', lift: '↥', motion: '⟳' };
  return (
    <>
      <rect x="12" y="12" width="76" height="76" rx="14" fill={SOFT} stroke="#d8d0c4" />
      <text x="50" y="62" textAnchor="middle" fontSize="34" fill={STROKE}>
        {label[category] ?? '•'}
      </text>
    </>
  );
}

export function HardwareIcon({ h, size = 40 }: { h: Hardware; size?: number }) {
  return (
    <Frame size={size} title={h.name}>
      {h.drawer ? (
        <DrawerIco s={h.drawer} code={heightCode(h)} />
      ) : h.category === 'hinge' ? (
        <HingeIco s={hingeInfo(h)} />
      ) : h.lift ? (
        <LiftIco s={h.lift} />
      ) : h.motion ? (
        <MotionIco s={h.motion} />
      ) : h.insert ? (
        <InsertIco s={h.insert} />
      ) : h.pocket ? (
        <PocketIco s={h.pocket} />
      ) : h.model ? (
        <AccessoryIco m={h.model} />
      ) : (
        <GenericIco category={h.category} />
      )}
    </Frame>
  );
}

/** Fiókbetét felülnézetből: keretek / tálcák a fiókban. */
function InsertIco({ s }: { s: InsertSystem }) {
  const fill = s.design === 'wood' ? '#d9b48a' : s.design === 'plastic' ? '#e4e7ea' : '#8c939a';
  return (
    <>
      <rect x="10" y="12" width="80" height="76" rx="4" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
      <rect x="16" y="18" width="30" height="64" rx="2" fill={fill} stroke={STROKE} />
      {[24, 31, 38].map((x) => (
        <line key={x} x1={x} y1="24" x2={x} y2="76" stroke={STROKE} strokeWidth="1" />
      ))}
      <rect x="49" y="18" width="22" height="64" rx="2" fill={fill} stroke={STROKE} />
      <rect x="74" y="18" width="10" height="64" rx="2" fill={fill} stroke={STROKE} />
      <path d="M50 94 v-6" stroke={ACCENT} strokeWidth="2" />
    </>
  );
}

/** REVEGO: felülnézet, az ajtó 90°-ra nyílik és hátracsúszik a pocketbe. */
function PocketIco({ s }: { s: PocketSystem }) {
  const sides = s.system === 'duo' ? [0, 1] : [0];
  return (
    <>
      <rect x="10" y="20" width="80" height="62" rx="2" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
      {sides.map((i) => {
        const x = i ? 78 : 22;
        return (
          <g key={i}>
            <line x1={x} y1="24" x2={x} y2="80" stroke="#b9b0a3" strokeWidth="1.5" strokeDasharray="3 2" />
            <rect x={i ? x + 2 : x - 9} y="30" width="5" height="46" rx="1" fill="#e6dccf" stroke={STROKE} />
            <path d={i ? `M${x + 5} 84 v-44` : `M${x - 6} 84 v-44`} stroke={ACCENT} strokeWidth="2" fill="none" />
            <path d={i ? `M${x + 1} 44 l4 -5 l4 5` : `M${x - 10} 44 l4 -5 l4 5`} stroke={ACCENT} strokeWidth="2" fill="none" />
          </g>
        );
      })}
    </>
  );
}

function AccessoryIco({ m }: { m: AccessoryModel }) {
  if (m === 'hanger')
    return (
      <>
        <rect x="14" y="10" width="8" height="80" fill="#d8d0c4" />
        <rect x="30" y="26" width="52" height="58" rx="2" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
        <rect x="32" y="28" width="16" height="16" rx="2" fill="#5b636c" />
        <path d="M22 34 h10" stroke={ACCENT} strokeWidth="3" />
      </>
    );
  if (m === 'cabloxx')
    return (
      <>
        <rect x="18" y="12" width="64" height="76" rx="2" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
        {[20, 42, 64].map((y) => (
          <rect key={y} x="22" y={y} width="56" height="18" rx="1.5" fill="#e6dccf" stroke={STROKE} />
        ))}
        <rect x="70" y="16" width="5" height="68" fill="#5b636c" />
        <circle cx="72.5" cy="16" r="5" fill={ACCENT} />
      </>
    );
  if (m === 'space-step')
    return (
      <>
        <rect x="14" y="10" width="72" height="62" rx="2" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
        <rect x="10" y="74" width="62" height="14" rx="2" fill="#4a4f55" />
        <path d="M74 81 h16 m-5 -4 l5 4 l-5 4" stroke={ACCENT} strokeWidth="2" fill="none" />
      </>
    );
  return (
    <>
      <rect x="8" y="14" width="40" height="72" rx="2" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
      <rect x="52" y="14" width="40" height="72" rx="2" fill={SOFT} stroke={STROKE} strokeWidth="1.4" />
      <circle cx="50" cy="34" r="6" fill={ACCENT} />
      <circle cx="50" cy="66" r="6" fill={ACCENT} />
    </>
  );
}

/** A tétel fő adatai rövid címkékben. */
export function specChips(h: Hardware): string[] {
  if (h.drawer) {
    const d = h.drawer;
    const nls = d.lengths.map((l) => l.nl);
    return [
      d.kind === 'box' ? `káva ${String(d.sideHeight ?? '').replace('.', ',')} mm` : 'fa fiókhoz',
      d.kind === 'box' ? `fenék LW−${d.widthDeduct} × NL−${d.lengthDeduct}` : `fiók LW−${d.widthDeduct} × NL−${d.lengthDeduct}`,
      `NL ${Math.min(...nls)}–${Math.max(...nls)}`,
    ];
  }
  if (h.category === 'hinge' && h.manufacturer === 'Blum') {
    const i = hingeInfo(h);
    return [i.tilt ? `szögpánt ${i.tilt > 0 ? '+' : '−'}${Math.abs(i.tilt)}°` : `${i.angle}°`, i.overlay ? { full: 'ráütődő', half: 'félig ráütődő', inset: 'közézáródó' }[i.overlay] : '', i.blumotion ? 'BLUMOTION' : ''].filter(Boolean);
  }
  if (h.insert) {
    const i = h.insert;
    return [i.system === 'ambia-line' ? 'AMBIA-LINE' : 'ORGA-LINE', { steel: 'acél', wood: 'fa', plastic: 'műanyag' }[i.design], `${i.height} mm magas`, i.fits.map((f) => f.toUpperCase()).join(' / ')];
  }
  if (h.pocket) {
    const k = h.pocket;
    return [k.system === 'duo' ? '2 ajtó' : '1 ajtó', `front ${k.frontHeightMin}–${k.frontHeightMax} mm magas`, `max. ${k.maxWeight} kg`, `pocket ${k.pocketWidth} mm`];
  }
  if (h.model) return [{ hanger: 'felső szekrényhez', cabloxx: 'központi zár', 'space-step': 'lábazati fellépő', connector: 'korpuszösszekötő', 'blumotion-door': 'ajtócsillapító' }[h.model], '3D-ben látható'];
  if (h.lift) return [LIFT_LABEL[h.lift.system], `KH ${h.lift.khMin}–${h.lift.khMax} mm`, h.lift.needsHinges ? '+ pántok' : 'pánt nélkül'];
  if (h.motion) {
    const m = h.motion;
    return [m.system === 'servo-drive' ? 'elektromos' : 'mechanikus', m.handleless ? 'fogantyú nélkül' : '', ...m.appliesTo.map((a) => ({ door: 'ajtó', drawer: 'fiók', lift: 'felnyíló' })[a])].filter(Boolean);
  }
  return [];
}

/**
 * Erőtényező-skála: a változatok tartományai sávként, rajta a front számolt LF-je (vagy
 * HS/HL-nél a frontsúly). Élőben frissül, ahogy a front mérete / anyaga változik.
 */
export function LiftGauge({ spec, check }: { spec: LiftSystem; check: LiftCheck }) {
  const usesLf = spec.variants.some((v) => v.lfMin !== undefined);
  const lo = usesLf ? Math.min(...spec.variants.map((v) => v.lfMin!)) : 0;
  const hi = usesLf ? Math.max(...spec.variants.map((v) => v.lfMax!)) : Math.max(...spec.variants.map((v) => v.fgMax ?? 0));
  const val = usesLf ? check.pick.lf : check.fg;
  // Erőtényezőnél logaritmikus skála (a változatok tartománya nagyságrendekben nő), súlynál lineáris.
  const f = (v: number) => (usesLf ? Math.log(Math.max(1, v)) : v);
  const span = f(hi) - f(lo) || 1;
  const pct = (v: number) => Math.max(0, Math.min(100, ((f(v) - f(lo)) / span) * 100));
  const rows = usesLf ? spec.variants : spec.variants.filter((v) => check.kh >= (v.khMin ?? 0) && check.kh <= (v.khMax ?? Infinity));
  return (
    <div className={`lift-gauge ${check.pick.ok ? 'ok' : 'bad'}`}>
      <div className="lg-head">
        <span>
          {usesLf ? (
            <>
              LF = {check.kh} mm × {check.fg.toLocaleString('hu-HU')} kg = <b>{check.pick.lf}</b>
            </>
          ) : (
            <>
              KH {check.kh} mm · front <b>{check.fg.toLocaleString('hu-HU')} kg</b>
            </>
          )}
        </span>
        <span className="lg-code">{check.pick.code ?? '—'}</span>
      </div>
      <div className="lg-track">
        {rows.map((v) => {
          const a = usesLf ? v.lfMin! : v.fgMin ?? 0;
          const b = usesLf ? v.lfMax! : v.fgMax ?? 0;
          const on = v.code === check.pick.code;
          return (
            <div key={v.code} className={`lg-band ${on ? 'on' : ''}`} style={{ left: `${pct(a)}%`, width: `${Math.max(2, pct(b) - pct(a))}%` }} title={`${v.code}: ${a}–${b}`}>
              <span>{v.code.split(' ')[0]}</span>
            </div>
          );
        })}
        <div className="lg-marker" style={{ left: `${pct(val)}%` }} />
      </div>
      {!check.pick.ok && <div className="lg-msg">{check.pick.message}</div>}
    </div>
  );
}
