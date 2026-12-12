/** Polc / válaszfal berajzolásakor a lerakás helye (mm) és a két új rész mérete. */
export function placement(z: { x0: number; x1: number; y0: number; y1: number }, dir: 'h' | 'v', at: number, t: number) {
  const lo = dir === 'h' ? z.y0 : z.x0;
  const hi = dir === 'h' ? z.y1 : z.x1;
  const min = Math.min(40, (hi - lo - t) / 2);
  let c = Math.round(at);
  const mid = (lo + hi) / 2;
  // Középre ugrik, ha közel van (egyenlő felosztás).
  const centered = Math.abs(c - mid) < Math.max(8, (hi - lo) * 0.03);
  if (centered) c = mid;
  c = Math.max(lo + min + t / 2, Math.min(hi - min - t / 2, c));
  const first = Math.round(c - t / 2 - lo);
  const second = Math.round(hi - (c + t / 2));
  return { c, first, second, centered };
}

