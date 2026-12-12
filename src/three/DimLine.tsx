import { Html, Line } from '@react-three/drei';

const MM = 0.001;

/**
 * Méretvonal két pont között (mm, a szülő csoport koordinátáiban): vonal, két végén
 * merőleges jelölővel, középen a méret feliratával. A `tick` a jelölők iránya.
 */
export function DimLine({
  a,
  b,
  tick,
  label,
  color = '#c2410c',
  strong,
}: {
  a: [number, number, number];
  b: [number, number, number];
  tick: [number, number, number];
  label?: string;
  color?: string;
  strong?: boolean;
}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (len < 1) return null;
  const m = (p: [number, number, number]): [number, number, number] => [p[0] * MM, p[1] * MM, p[2] * MM];
  const t = (p: [number, number, number], k: number): [number, number, number] => [p[0] + tick[0] * k, p[1] + tick[1] * k, p[2] + tick[2] * k];
  const mid: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return (
    <group>
      <Line points={[m(a), m(b)]} color={color} lineWidth={strong ? 2 : 1.4} dashed={false} depthTest={false} renderOrder={10} />
      <Line points={[m(t(a, -12)), m(t(a, 12))]} color={color} lineWidth={1.4} depthTest={false} renderOrder={10} />
      <Line points={[m(t(b, -12)), m(t(b, 12))]} color={color} lineWidth={1.4} depthTest={false} renderOrder={10} />
      <Html position={m(mid)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]}>
        <div className={`dim-chip ${strong ? 'strong' : ''}`}>{label ?? Math.round(len)}</div>
      </Html>
    </group>
  );
}
