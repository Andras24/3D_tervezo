import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Component, createContext, Suspense, useContext, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { BLUM3D, blum3dUrl, hasBlum3d } from '../model/blum3d';
import type { DrawerSystem } from '../model/types';
import { hingeAt, hingeCupFrame, type HingeMotion } from '../model/hingePath';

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
export function CadModel({ code, part, tint }: { code: string; part?: string; tint?: CadTint }) {
  const { scene } = useGLTF(blum3dUrl(code));
  const obj = useMemo(() => {
    const o = part ? scene.getObjectByName(part) : scene;
    return o ? tinted(o, tint) : null;
  }, [scene, part, tint?.hex, tint?.metal, tint?.mode]);
  if (!obj) return null;
  return <primitive object={obj} />;
}

/** Alapértelmezett csészeközép a pánt CAD keretében (x, mm), ha a cikkszámhoz nincs kinematikai adat. */
const CUP_X = -6.4;
/** Alapértelmezett ajtósík a pánt CAD keretében (z, mm). */
const DOOR_Z = 37;

/**
 * A nyíló ajtó pillanatnyi állása (a CabinetView Door komponense frissíti képkockánként): a pánt
 * csuklókarjai ebből veszik a saját helyzetüket a valós nyitási pálya táblázatából.
 */
export interface DoorSwingState {
  /** Az ajtó elfordulása (fok). */
  deg: number;
  motion: HingeMotion;
}
export const DoorSwing = createContext<RefObject<DoorSwingState> | null>(null);

/**
 * Egy csuklókar a valós pálya szerint, a csésze CAD keretében: a karnak a csészéhez viszonyított
 * helyzete (forgás a csésze közepe körül + eltolás) a táblázatból, az ajtó pillanatnyi szögénél.
 */
function LinkSwing({ index, cup, children }: { index: number; cup: [number, number]; children: ReactNode }) {
  const door = useContext(DoorSwing);
  const pos = useRef<THREE.Group>(null);
  const rot = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = door?.current;
    if (!s || !pos.current || !rot.current) return;
    const l = hingeAt(s.motion, s.deg).links[index];
    if (!l) return;
    pos.current.position.set((cup[0] + l[1]) * MM, 0, (cup[1] + l[2]) * MM);
    rot.current.rotation.y = l[0];
  });
  return (
    <group ref={pos} position={[cup[0] * MM, 0, cup[1] * MM]}>
      <group ref={rot}>
        <group position={[-cup[0] * MM, 0, -cup[1] * MM]}>{children}</group>
      </group>
    </group>
  );
}

/** A GLB csuklókar-csomópontjainak száma (link0, link1, …); régi modellnél 0 (egy közös 'link'). */
function useLinkCount(code: string): number {
  const { scene } = useGLTF(blum3dUrl(code));
  return useMemo(() => {
    let n = 0;
    while (scene.getObjectByName(`link${n}`)) n++;
    return n;
  }, [scene]);
}

/**
 * Egy pánt a CAD modellből, a csésze közepéhez (az ajtó belső síkján) igazítva, az ajtó helyi
 * koordinátáiban. Oldalsó pántnál `sign` az ajtó éle felé mutat; felső pántnál (lap) x↔y csere.
 * 'door': a csésze (az ajtóval mozog) és a csuklókarok (a valós pálya szerint), 'carcass': a kar
 * és a talp (a korpuszon marad). A csésze helyét és a szögpánt dőlését a kinematikai tábla adja.
 */
export function CadHinge({ code, plate, top, sign, part, tint }: { code: string; plate?: string; top: boolean; sign: number; part: 'door' | 'carcass' | 'all'; tint?: CadTint }) {
  const cf = hingeCupFrame(code) ?? { x: CUP_X, z: DOOR_Z, tilt: 0 };
  const m = useMemo(() => {
    // A csésze kerete: e az ajtó síkjában (a pánt felőli él felé), n az ajtóra merőlegesen előre.
    const a = (cf.tilt * Math.PI) / 180;
    const n = [Math.sin(a), Math.cos(a)];
    const e = [n[1], -n[0]];
    const ec = (e[0] * cf.x + e[1] * cf.z) * MM;
    const nc = (n[0] * cf.x + n[1] * cf.z) * MM;
    const t = new THREE.Matrix4();
    if (top) t.set(0, 1, 0, 0, e[0], 0, e[1], -ec, n[0], 0, n[1], -nc, 0, 0, 0, 1);
    else t.set(sign * e[0], 0, sign * e[1], -sign * ec, 0, 1, 0, 0, n[0], 0, n[1], -nc, 0, 0, 0, 1);
    return t;
  }, [top, sign, cf.x, cf.z, cf.tilt]);
  const links = useLinkCount(code);
  const swing = useContext(DoorSwing);
  const htint = tint ? { ...tint, mode: 'light' as const } : undefined;
  const frame = (children: ReactNode) => (
    <group matrix={m} matrixAutoUpdate={false}>
      {children}
    </group>
  );
  // A csuklókarok: az ajtóval mozgó részben a táblázat szerint; álló (csukott) pántnál a CAD helyzetben.
  const linkParts =
    links > 0
      ? Array.from({ length: links }, (_, i) =>
          part === 'door' && swing ? (
            <LinkSwing key={i} index={i} cup={[cf.x, cf.z]}>
              <CadModel code={code} part={`link${i}`} tint={htint} />
            </LinkSwing>
          ) : (
            <CadModel key={i} code={code} part={`link${i}`} tint={htint} />
          ),
        )
      : <CadModel code={code} part="link" tint={htint} />;
  return (
    <>
      {part !== 'carcass' && frame(<CadModel code={code} part="door" tint={htint} />)}
      {part !== 'carcass' && frame(<>{linkParts}</>)}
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
