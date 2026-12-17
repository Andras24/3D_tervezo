import { useEffect, useMemo, useState } from 'react';
import { HINGE_KIN_CODE } from '../model/hingeKinematics';
import { CUP_FROM_EDGE, doorPointAt, hingeAt, hingeMotion } from '../model/hingePath';
import type { Hardware } from '../model/types';

/**
 * A pánt valós nyitási pályája felülnézetből (élő előnézet a pántválasztóban): a korpuszoldal, az
 * ajtó 30°-onként halványan, a mozgó ajtó, és az ajtóél útja. Látszik, miért tolja el a 170°-os
 * pánt messze az ajtót a korpusztól, míg a 110°-os közel tartja.
 */
const T = 18;
const TD = 19;
const W = 80;

type P = [number, number];

export function HingePathPreview({ h }: { h: Hardware }) {
  const m = useMemo(() => hingeMotion(h), [h]);
  const c = HINGE_KIN_CODE[m.ref];
  const inset = /közézáródó/.test(h.name);
  const cup: P = [c.x, c.z];
  const edge = c.x + CUP_FROM_EDGE;
  const front = inset ? c.z + TD : c.z;
  const door = (deg: number): P[] => {
    const pose = hingeAt(m, deg);
    return ([[edge, c.z], [edge, c.z + TD], [edge - W, c.z + TD], [edge - W, c.z]] as P[]).map((q) => doorPointAt(pose, 1, cup, q));
  };
  const gapAt = (deg: number) => Math.max(0, Math.min(...door(deg).slice(0, 2).map((p) => p[1])) - front);
  // Animáció: 0 → max → 0, ismétlődve.
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = ((now - t0) / 4000) % 1;
      setT(k < 0.5 ? k * 2 : 2 - k * 2);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const ease = (x: number) => x * x * (3 - 2 * x);
  const deg = ease(t) * m.max;
  const ghosts: number[] = [];
  for (let d = 30; d < m.max; d += 30) ghosts.push(d);
  ghosts.push(m.max);
  // Az ajtó pánt felőli külső sarkának útja.
  const path: P[] = [];
  for (let d = 0; d <= m.max; d += 2) path.push(door(d)[1]);
  const pts = (ps: P[]) => ps.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const x0 = edge - W - 10;
  const x1 = Math.max(T, edge) + W + 10;
  const z0 = front - 70;
  const z1 = c.z + W + 35;
  const g90 = m.max >= 90 ? gapAt(90) : undefined;
  return (
    <div className="hinge-path">
      <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} role="img" aria-label="A pánt nyitási pályája felülnézetből">
        {/* korpusz: oldal és belső tér */}
        <rect x={x0} y={z0} width={-x0} height={front - z0} fill="#f4efe8" />
        <rect x={0} y={z0} width={T} height={front - z0} fill="#d9cbb8" stroke="#8a7a66" strokeWidth={0.8} />
        <text x={T / 2} y={z0 + 14} fontSize={9} textAnchor="middle" fill="#6b5d4c">
          oldal
        </text>
        <line x1={x0} x2={x1} y1={front} y2={front} stroke="#b9ab98" strokeDasharray="3 3" strokeWidth={0.6} />
        {/* ajtó 30°-onként */}
        {ghosts.map((d) => (
          <polygon key={d} points={pts(door(d))} fill="none" stroke="#c9b9a6" strokeWidth={0.7} />
        ))}
        {/* az ajtóél útja */}
        <polyline points={pts(path)} fill="none" stroke="#c2410c" strokeWidth={1} strokeDasharray="2 2" />
        {/* a csukott és a mozgó ajtó */}
        <polygon points={pts(door(0))} fill="none" stroke="#a89a88" strokeWidth={0.6} strokeDasharray="1.5 1.5" />
        <polygon points={pts(door(deg))} fill="rgba(194,65,12,0.18)" stroke="#c2410c" strokeWidth={1.2} />
        <text x={x1 - 4} y={z1 - 8} fontSize={11} textAnchor="end" fill="#4a443c" fontWeight={600}>
          {Math.round(deg)}°
        </text>
      </svg>
      <div className="hinge-path-info">
        <b>{m.max}°</b> nyitás
        {g90 !== undefined && (
          <>
            {' · '}hézag 90°-nál <b>{g90.toFixed(0)} mm</b>
          </>
        )}
        {' · '}teljes nyitásnál <b>{gapAt(m.max).toFixed(0)} mm</b>
        <span className="muted">{m.src === 'cad' ? ' · a Blum CAD modellből' : ` · a(z) ${m.ref} pályája szerint`}</span>
      </div>
    </div>
  );
}
