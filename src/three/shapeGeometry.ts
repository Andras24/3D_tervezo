import * as THREE from 'three';
import { cutoutPoints, outlineFor, panelPlane, signedArea } from '../model/shape';
import type { Panel } from '../model/types';

const MM = 0.001;

/**
 * Egyedi alakú lap térbeli teste: a körvonal és a kivágások kihúzva a lap vastagságával,
 * a lap középpontjához igazítva (ugyanúgy, mint a téglatest boxGeometry-je).
 */
export function shapedPanelGeometry(panel: Panel): THREE.BufferGeometry {
  const pl = panelPlane(panel.size);
  const outline = outlineFor(panel.shape, pl.U, pl.V);
  const ccw = (pts: [number, number][]) => (signedArea(pts) < 0 ? [...pts].reverse() : pts);
  const cw = (pts: [number, number][]) => (signedArea(pts) > 0 ? [...pts].reverse() : pts);
  const shape = new THREE.Shape(ccw(outline).map(([x, y]) => new THREE.Vector2(x, y)));
  for (const c of panel.shape?.cutouts ?? []) {
    shape.holes.push(new THREE.Path(cw(cutoutPoints(c)).map(([x, y]) => new THREE.Vector2(x, y))));
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: pl.T, bevelEnabled: false, curveSegments: 16 });
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const v = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const s = pos.getX(i);
    const t = pos.getY(i);
    const e = pos.getZ(i);
    v[pl.u] = (s - pl.U / 2) * MM;
    v[pl.v] = (t - pl.V / 2) * MM;
    v[pl.t] = (e - pl.T / 2) * MM;
    pos.setXYZ(i, v[0], v[1], v[2]);
    uv[i * 2] = pl.U ? s / pl.U : 0;
    uv[i * 2 + 1] = pl.V ? t / pl.V : 0;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // A tengelycsere tükrözhet: ilyenkor a háromszögek körüljárását is meg kell fordítani.
  const basis = new THREE.Matrix3();
  const ax = (i: number) => new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
  basis.set(...([ax(pl.u), ax(pl.v), ax(pl.t)].flatMap((a) => [a.x, a.y, a.z]) as [number, number, number, number, number, number, number, number, number]));
  if (basis.determinant() < 0) {
    const idx = g.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, a);
      }
    } else {
      const arrs = Object.values(g.attributes) as THREE.BufferAttribute[];
      for (const at of arrs) {
        const n = at.itemSize;
        for (let i = 0; i < at.count; i += 3) {
          for (let k = 0; k < n; k++) {
            const a = at.array[(i + 1) * n + k];
            (at.array as Float32Array)[(i + 1) * n + k] = at.array[(i + 2) * n + k];
            (at.array as Float32Array)[(i + 2) * n + k] = a;
          }
        }
      }
    }
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
