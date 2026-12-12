import type { Cutout, Panel, PanelShape } from './types';

/**
 * Lapalak-szerkesztés: a lap síkja (U × V) és a 3D tengelyek kapcsolata, a körvonal
 * és a kivágások pontjai. Minden méret mm, az origó a lap bal-alsó sarka.
 *
 * A sík tengelyei a lap vastagsági tengelyétől függenek:
 *  - oldal / válaszfal (vastagság x): U = mélység (z), V = magasság (y)
 *  - tető, fenék, polc (vastagság y): U = szélesség (x), V = mélység (z)
 *  - ajtó, hátlap, front (vastagság z): U = szélesség (x), V = magasság (y)
 */
export interface PanelPlane {
  /** A vastagság tengelye (0 = x, 1 = y, 2 = z). */
  t: 0 | 1 | 2;
  u: 0 | 1 | 2;
  v: 0 | 1 | 2;
  U: number;
  V: number;
  T: number;
  /** Feliratok a szerkesztőhöz. */
  uLabel: string;
  vLabel: string;
}

const AXIS_NAME = ['szélesség', 'magasság', 'mélység'] as const;

export function panelPlane(size: [number, number, number]): PanelPlane {
  let t: 0 | 1 | 2 = 0;
  if (size[1] < size[t]) t = 1;
  if (size[2] < size[t]) t = 2;
  const [u, v] = (t === 0 ? [2, 1] : t === 1 ? [0, 2] : [0, 1]) as [0 | 1 | 2, 0 | 1 | 2];
  return { t, u, v, U: size[u], V: size[v], T: size[t], uLabel: AXIS_NAME[u], vLabel: AXIS_NAME[v] };
}

export function rectOutline(U: number, V: number): [number, number][] {
  return [
    [0, 0],
    [U, 0],
    [U, V],
    [0, V],
  ];
}

/** A tárolt kontúr az aktuális laphoz igazítva (méretváltozáskor arányosan nyúlik). */
export function outlineFor(shape: PanelShape | undefined, U: number, V: number): [number, number][] {
  if (!shape?.outline || shape.outline.length < 3) return rectOutline(U, V);
  const ku = shape.baseU > 0 ? U / shape.baseU : 1;
  const kv = shape.baseV > 0 ? V / shape.baseV : 1;
  return shape.outline.map(([x, y]) => [x * ku, y * kv]);
}

/** Egy kivágás körvonala (pontsor, az óramutatóval ellentétes irányban). */
export function cutoutPoints(c: Cutout, seg = 10): [number, number][] {
  if (c.type === 'circle') {
    const r = c.w / 2;
    const n = Math.max(24, seg * 4);
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r] as [number, number];
    });
  }
  const hw = c.w / 2;
  const hh = c.h / 2;
  if (c.type === 'rect' || c.r <= 0) {
    return [
      [c.x - hw, c.y - hh],
      [c.x + hw, c.y - hh],
      [c.x + hw, c.y + hh],
      [c.x - hw, c.y + hh],
    ];
  }
  const r = Math.min(c.r, hw, hh);
  const pts: [number, number][] = [];
  const corners: [number, number, number][] = [
    [c.x + hw - r, c.y - hh + r, -Math.PI / 2],
    [c.x + hw - r, c.y + hh - r, 0],
    [c.x - hw + r, c.y + hh - r, Math.PI / 2],
    [c.x - hw + r, c.y - hh + r, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

/** Előjeles terület (pozitív = óramutatóval ellentétes). */
export function signedArea(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export function pointInPolygon(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Egy kivágás területe (mm²). */
export function cutoutArea(c: Cutout): number {
  if (c.type === 'circle') return Math.PI * (c.w / 2) ** 2;
  const r = c.type === 'rrect' ? Math.min(c.r, c.w / 2, c.h / 2) : 0;
  if (r <= 0) return c.w * c.h;
  return c.w * c.h - (4 - Math.PI) * r * r;
}

/** A lap tényleges területe (mm²): a kontúr területe mínusz a kivágások. */
export function shapeArea(shape: PanelShape | undefined, U: number, V: number): number {
  let a = U * V;
  if (shape?.outline && shape.outline.length >= 3) a = Math.abs(signedArea(outlineFor(shape, U, V)));
  if (shape) for (const c of shape.cutouts) a -= cutoutArea(c);
  return Math.max(0, a);
}

/** Igaz, ha a lapnak van egyedi alakja (nem sima téglalap kivágás nélkül). */
export function isShaped(shape: PanelShape | undefined): boolean {
  return !!shape && ((shape.outline != null && shape.outline.length >= 3) || shape.cutouts.length > 0);
}

/** Figyelmeztetések: a kontúron kívül lógó vagy túl közel lévő kivágások. */
export function shapeWarnings(shape: PanelShape, U: number, V: number, minWeb = 8): string[] {
  const out = outlineFor(shape, U, V);
  const warn: string[] = [];
  shape.cutouts.forEach((c, i) => {
    const pts = cutoutPoints(c, 4);
    if (pts.some(([x, y]) => !pointInPolygon(x, y, out))) warn.push(`${i + 1}. kivágás kilóg a lapból.`);
    else {
      const hw = c.type === 'circle' ? c.w / 2 : c.w / 2;
      const hh = c.type === 'circle' ? c.w / 2 : c.h / 2;
      const edge = Math.min(c.x - hw, c.y - hh, U - (c.x + hw), V - (c.y + hh));
      if (!shape.outline && edge < minWeb) warn.push(`${i + 1}. kivágás ${Math.max(0, Math.round(edge))} mm-re van a lap szélétől (min. ${minWeb} mm).`);
    }
  });
  if (shape.outline && signedArea(shape.outline) === 0) warn.push('A körvonal nem zárt terület.');
  return warn;
}

/** A pontsor egy szakaszára legközelebbi pont: a beszúráshoz (index = a szakasz vége). */
export function nearestEdge(pts: [number, number][], x: number, y: number): { index: number; point: [number, number]; dist: number } {
  let best = { index: 1, point: pts[0], dist: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy || 1;
    const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
    const p: [number, number] = [a[0] + dx * k, a[1] + dy * k];
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best.dist) best = { index: i + 1, point: p, dist: d };
  }
  return best;
}

/** A Panel síkbeli adatai a szabásjegyzékhez / szerkesztőhöz. */
export function panelShapeInfo(p: Panel) {
  const plane = panelPlane(p.size);
  return { plane, shaped: isShaped(p.shape) };
}
