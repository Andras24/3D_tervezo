import * as THREE from 'three';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function load(f: string): Promise<THREE.Object3D> {
  return new Promise((res, rej) => new ColladaLoader().load(`./cadsel/${f}.dae`, (c) => res(c.scene), undefined, rej));
}
// Egy DAE → { groups: név → (szín → összevont geometria) }, világ-koordinátában (méter), a CAD keretben.
async function convert(code: string, mode: string) {
  const sc = await load(code);
  sc.updateMatrixWorld(true);
  const parts: Record<string, Record<string, THREE.BufferGeometry[]>> = {};
  const box = new THREE.Box3();
  const meshes: { o: any; mb: THREE.Box3; n: number }[] = [];
  sc.traverse((o: any) => {
    if (!o.isMesh) return;
    const mb = new THREE.Box3().setFromObject(o);
    box.union(mb);
    meshes.push({ o, mb, n: o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count });
  });
  // Pántnál: a csésze (az ajtón lévő legnagyobb rész) 'door', a többi ajtó felőli rész 'link', a kar 'carcass'.
  const doorish = meshes.filter((m) => (m.mb.min.z + m.mb.max.z) / 2 > 0.025);
  const cup = doorish.slice().sort((a, b) => b.n - a.n)[0];
  for (const { o, mb } of meshes) {
    const part = mode === 'hinge' ? (o === cup?.o ? 'door' : doorish.some((d) => d.o === o) ? 'link' : 'carcass') : 'main';
    void mb;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const g0 = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const groups = g0.groups.length ? g0.groups : [{ start: 0, count: g0.index ? g0.index.count : g0.attributes.position.count, materialIndex: 0 }];
    const base = g0.index ? g0.toNonIndexed() : g0;
    for (const gr of groups) {
      const m = mats[gr.materialIndex ?? 0];
      const key = m.color.getHexString();
      const g = new THREE.BufferGeometry();
      for (const a of ['position', 'normal']) {
        const src = base.attributes[a];
        if (!src) continue;
        // a csoportok a nem indexelt változatban is ugyanazok a tartományok (indexelt → csúcs-sorrend)
        g.setAttribute(a, new THREE.BufferAttribute((src.array as Float32Array).slice(gr.start * 3, (gr.start + gr.count) * 3), 3));
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      ((parts[part] ??= {})[key] ??= []).push(g);
    }
  }
  const root = new THREE.Group();
  root.name = code;
  let tris = 0;
  for (const [pn, byCol] of Object.entries(parts)) {
    const grp = new THREE.Group();
    grp.name = pn;
    for (const [col, gs] of Object.entries(byCol)) {
      let g = mergeGeometries(gs, false)!;
      g = mergeVertices(g, 1e-6);
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      const c = new THREE.Color('#' + col);
      const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      const mat = new THREE.MeshStandardMaterial({ color: c, metalness: lum > 0.55 ? 0.55 : 0.15, roughness: lum > 0.55 ? 0.32 : 0.5 });
      mat.name = col;
      const mesh = new THREE.Mesh(g, mat);
      grp.add(mesh);
    }
    root.add(grp);
  }
  const glb = (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer;
  const u8 = new Uint8Array(glb);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  const r = (v: THREE.Vector3) => v.toArray().map((x) => +(x * 1000).toFixed(1));
  return { b64: btoa(s), bbox: [r(box.min), r(box.max)], tris };
}
(window as any).convert = convert;
(window as any).ready = true;
