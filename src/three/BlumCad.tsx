import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Component, createContext, Suspense, useContext, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { BLUM3D, blum3dUrl, hasBlum3d } from '../model/blum3d';
import type { DrawerSystem } from '../model/types';

/**
 * A Blum hivatalos CAD modelljei (GLB, public/blum3d) a tervezőben. Ha egy cikkszámhoz nincs
 * modell, a fájl nem töltődik be, vagy még töltődik, a saját (procedurális) modell látszik helyette.
 */

const MM = 0.001;

class CadBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

/** CAD modell tartalékkal: töltés közben és hiba esetén a `fallback` látszik. */
export function CadSafe({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <CadBoundary fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </CadBoundary>
  );
}

/** Átszínezés: a fő rész (a legtöbb háromszögű anyag) vagy pántnál minden világos (nikkelezett) rész. */
export interface CadTint {
  hex: string;
  metal?: boolean;
  mode?: 'primary' | 'light';
}

function tinted(obj: THREE.Object3D, tint?: CadTint): THREE.Object3D {
  const c = obj.clone(true);
  if (!tint) return c;
  // Anyagonként a látható felület nagysága (nem a háromszögek száma: a káva nagy, sima lapja
  // kevés háromszög, a kis műanyag részek sok).
  const mats = new Map<THREE.Material, number>();
  c.updateMatrixWorld(true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    const idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    let area = 0;
    for (let i = 0; i + 2 < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld).sub(a);
      d.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld).sub(a);
      area += b.cross(d).length() / 2;
    }
    const list = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of list) mats.set(mt, (mats.get(mt) ?? 0) + area / list.length);
  });
  const pick = new Set<THREE.Material>();
  if (tint.mode === 'light') {
    for (const mt of mats.keys()) {
      const col = (mt as THREE.MeshStandardMaterial).color;
      if (col && col.r * 0.3 + col.g * 0.59 + col.b * 0.11 > 0.35) pick.add(mt);
    }
  } else {
    const top = [...mats.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) pick.add(top[0]);
  }
  const repl = new Map<THREE.Material, THREE.Material>();
  for (const mt of pick) {
    const nm = (mt as THREE.MeshStandardMaterial).clone();
    nm.color = new THREE.Color(tint.hex);
    nm.metalness = tint.metal ? 0.6 : 0.12;
    nm.roughness = tint.metal ? 0.3 : 0.55;
    repl.set(mt, nm);
  }
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.material = Array.isArray(m.material) ? m.material.map((x) => repl.get(x) ?? x) : (repl.get(m.material) ?? m.material);
    m.castShadow = true;
  });
  return c;
}

/** Egy cikkszám modellje a Blum keretében (méterben); `part`: a pántnál 'door' (csésze), 'link' (csuklókarok) vagy 'carcass' (kar). */
export function CadModel({ code, part, tint }: { code: string; part?: 'door' | 'link' | 'carcass'; tint?: CadTint }) {
  const { scene } = useGLTF(blum3dUrl(code));
  const obj = useMemo(() => {
    const o = part ? scene.getObjectByName(part) : scene;
    return o ? tinted(o, tint) : null;
  }, [scene, part, tint?.hex, tint?.metal, tint?.mode]);
  if (!obj) return null;
  return <primitive object={obj} />;
}

/** A pánt CAD keretében a csésze közepe (x, mm): a korpuszoldal belső síkjától befelé 6,4 mm. */
const CUP_X = -6.4;
/** Az ajtó belső síkja a pánt CAD keretében (z, mm): a talp közepétől 37 mm-re előre. */
const DOOR_Z = 37;

/**
 * A nyíló ajtó forgó csoportja (a CabinetView Door komponense adja): a pánt csuklókarjai ebből
 * számolják a saját, félszögű állásukat.
 */
export const DoorSwing = createContext<RefObject<THREE.Group | null> | null>(null);

/**
 * A csuklókarok az ajtó szögének felével fordulnak (a kar a korpuszon áll, a csésze az ajtóval
 * fordul, a kettőt összekötő karok köztes állásban vannak). `pivot`: az ajtó forgástengelye a
 * pánt csoportjában (mm), `axis`: y (oldalsó pánt) vagy x (felső pánt).
 */
function HalfSwing({ pivot, axis, children }: { pivot: [number, number, number]; axis: 'x' | 'y'; children: ReactNode }) {
  const door = useContext(DoorSwing);
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current || !door?.current) return;
    ref.current.rotation[axis] = -door.current.rotation[axis] / 2;
  });
  return (
    <group position={[pivot[0] * MM, pivot[1] * MM, pivot[2] * MM]}>
      <group ref={ref}>
        <group position={[-pivot[0] * MM, -pivot[1] * MM, -pivot[2] * MM]}>{children}</group>
      </group>
    </group>
  );
}

/**
 * Egy pánt a CAD modellből, a csésze közepéhez (az ajtó belső síkján) igazítva, az ajtó helyi
 * koordinátáiban. Oldalsó pántnál `sign` az ajtó éle felé mutat; felső pántnál (lap) x↔y csere.
 * 'door': a csésze (az ajtóval fordul) és a csuklókarok (félszögben), 'carcass': a kar és a talp.
 */
export function CadHinge({ code, plate, top, sign, part, tint, pivot }: { code: string; plate?: string; top: boolean; sign: number; part: 'door' | 'carcass' | 'all'; tint?: CadTint; pivot?: [number, number, number] }) {
  const m = useMemo(() => {
    const t = new THREE.Matrix4();
    if (top) t.set(0, 1, 0, 0, 1, 0, 0, -CUP_X * MM, 0, 0, 1, -DOOR_Z * MM, 0, 0, 0, 1);
    else t.set(sign, 0, 0, -sign * CUP_X * MM, 0, 1, 0, 0, 0, 0, 1, -DOOR_Z * MM, 0, 0, 0, 1);
    return t;
  }, [top, sign]);
  const htint = tint ? { ...tint, mode: 'light' as const } : undefined;
  const frame = (children: ReactNode) => (
    <group matrix={m} matrixAutoUpdate={false}>
      {children}
    </group>
  );
  return (
    <>
      {part !== 'carcass' && frame(<CadModel code={code} part="door" tint={htint} />)}
      {part !== 'carcass' &&
        (part === 'door' && pivot ? <HalfSwing pivot={pivot} axis={top ? 'x' : 'y'}>{frame(<CadModel code={code} part="link" tint={htint} />)}</HalfSwing> : frame(<CadModel code={code} part="link" tint={htint} />))}
      {part !== 'door' &&
        frame(
          <>
            <CadModel code={code} part="carcass" tint={htint} />
            {plate && hasBlum3d(plate) && <CadModel code={plate} tint={htint} />}
          </>,
        )}
    </>
  );
}

/** A fiókrendszer adott NL-hez tartozó káva- és sín-cikkszáma (ha van CAD modell hozzá). */
export function drawerCad(sys: DrawerSystem, nl: number): { side?: string; runner?: string } {
  if (!sys.lengths.length) return {};
  const e = sys.lengths.reduce((a, b) => (Math.abs(b.nl - nl) < Math.abs(a.nl - nl) ? b : a));
  const codes = [e.sideCode, e.code].filter(hasBlum3d);
  return { side: codes.find((c) => BLUM3D[c].m === 's'), runner: codes.find((c) => BLUM3D[c].m === 'r') };
}

/**
 * Fém kávás fiók egyik kávája a sínnel, a DrawerSides helyi keretében (x: 0 = a káva belső síkja,
 * +x kifelé; y: 0 = a káva alsó éle; z: 0 = a fiók hátulja, nl = eleje). A CAD-ben a jobb oldali
 * elem van (+x kifelé), így a bal oldalt a szülő tükrözése adja. `face`: a korpuszoldal belső síkja
 * (LW/2) ebben a keretben, mm – a CAD x = 0 síkja ide kerül.
 */
export function CadDrawerSide({ side, runner, face, nl, tint, show = 'both' }: { side: string; runner?: string; face: number; nl: number; tint?: CadTint; show?: 'side' | 'runner' | 'both' }) {
  const b = BLUM3D[side].b;
  return (
    <group position={[face * MM, -b[1] * MM, (nl - b[5]) * MM]}>
      {show !== 'runner' && <CadModel code={side} tint={tint} />}
      {show !== 'side' && runner && <CadModel code={runner} />}
    </group>
  );
}

/** Fa fiók alatti sín (MOVENTO / TANDEM) a CAD-ből: x = 0 a korpuszoldal belső síkja. */
export function CadRunner({ code, x, y, z, dir }: { code: string; x: number; y: number; z: number; dir: number }) {
  const b = BLUM3D[code].b;
  return (
    <group position={[x * MM, (y - b[4]) * MM, (z - b[5]) * MM]} scale={[dir, 1, 1]}>
      <CadModel code={code} />
    </group>
  );
}
