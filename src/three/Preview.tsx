import { Edges, OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { materialById } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import { Legs } from './Legs';
import type { Cabinet, Material, PanelRole } from '../model/types';
import { useStore, type ViewPreset } from '../store';

const MM = 0.001;

const DIRS: Record<ViewPreset, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  iso: [0.8, 0.6, 1],
  'iso-left': [-0.8, 0.6, 1],
};

const FRONT_ROLES: PanelRole[] = ['door', 'drawer-front'];

// A three minden elveszett WebGL környezetre „THREE.WebGLRenderer: Context Lost.” sort ír a
// konzolra. Előnézet becsukásakor ez normális, mert a környezet azonnal felszabadul; csak ezt
// az egy üzenetet szűrjük ki, hogy a konzol tiszta maradjon és a környezet ne szivárogjon.
const CONTEXT_LOST_MSG = 'THREE.WebGLRenderer: Context Lost.';
let logFiltered = false;
function silenceContextLostLog() {
  if (logFiltered) return;
  logFiltered = true;
  const log = console.log.bind(console);
  console.log = (...args: unknown[]) => {
    if (args.length === 1 && args[0] === CONTEXT_LOST_MSG) return;
    log(...args);
  };
}

export interface PreviewProps {
  cabinets: Cabinet[];
  materials: Material[];
  view?: ViewPreset;
  /** Egérrel forgatható (3D előnézet). */
  orbit?: boolean;
  /** Ezek a lapok kiemelve, a többi halványan: így látszik, mire hat egy beállítás. */
  highlight?: PanelRole[];
  hideFronts?: boolean;
  /** A helyiség körvonala (alaprajzhoz). */
  room?: { width: number; depth: number };
  /** A szekrények a saját helyükön (projekt), vagy az origóban (egy szekrény előnézete). */
  placed?: boolean;
}

/**
 * Kis, önálló előnézet (Polyboard: 3D előnézet, szembőlnézet, oldalnézet ablakok és a
 * párbeszédablakok előnézete). Egyszerű, tiszta rajz: lapok színnel és élvonallal.
 */
export function Preview({ cabinets, materials, view = 'iso', orbit, highlight, hideFronts, room, placed }: PreviewProps) {
  return (
    // frameloop="demand": a kép csak változáskor rajzolódik újra, nem fut 60 képkockával
    // folyamatosan. Így a több előnézet nem terheli a gépet, és nem veszik el a WebGL környezet.
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ zoom: 100, position: [3, 2, 4], near: -100, far: 100 }}
      gl={{ antialias: true }}
      onCreated={() => {
        // Ha az előnézetet becsukjuk, a három (three) kényszerítetten eldobja a WebGL
        // környezetet. Ez kell: különben a környezetek gyűlni kezdenek, és a böngésző a
        // 16. után magától eldobja a legrégebbit. Csak a hozzá tartozó naplósort hallgatjuk el.
        silenceContextLostLog();
      }}
    >
      {/* Igény szerinti rajzolásnál a prop-változás (új méret, másik szekrény) magától nem
          indít képkockát, ezért itt kérünk újat. */}
      <Redraw deps={[cabinets, materials, view, highlight, hideFronts, room, placed]} />
      <color attach="background" args={['#fbfaf8']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 5, 4]} intensity={1.3} />
      <directionalLight position={[-4, 2, -2]} intensity={0.35} />
      {room && (
        <mesh position={[(room.width * MM) / 2, -0.002, (room.depth * MM) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[room.width * MM, room.depth * MM]} />
          <meshBasicMaterial color="#efebe4" />
          <Edges color="#b9b0a3" />
        </mesh>
      )}
      {cabinets.map((c) => (
        <PreviewCabinet key={c.id} cab={c} materials={materials} highlight={highlight} hideFronts={hideFronts} placed={placed} />
      ))}
      <Fit cabinets={cabinets} view={view} placed={placed} room={room} orbit={orbit} />
      {orbit && <OrbitControls makeDefault enablePan={false} />}
    </Canvas>
  );
}

/** Új képkockát kér, ha az előnézet bemenete megváltozott. */
function Redraw({ deps }: { deps: unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function PreviewCabinet({ cab, materials, highlight, hideFronts, placed }: { cab: Cabinet; materials: Material[]; highlight?: PanelRole[]; hideFronts?: boolean; placed?: boolean }) {
  const hardware = useStore((s) => s.hardware);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  const panels = hideFronts ? geo.panels.filter((p) => p.inner || !FRONT_ROLES.includes(p.role)) : geo.panels;
  const pos: [number, number, number] = placed ? [cab.x * MM, (cab.y ?? 0) * MM, cab.z * MM] : [0, 0, 0];
  return (
    <group position={pos} rotation={[0, placed ? (-cab.rotation * Math.PI) / 180 : 0, 0]}>
      <Legs legs={geo.legs} hot={highlight?.includes('plinth')} dim={!!highlight && !highlight.includes('plinth')} />
      {panels.map((p) => {
        const hot = highlight?.includes(p.role);
        const dim = highlight && !hot;
        const mat = materialById(materials, p.materialId);
        const color = hot ? '#f08a4b' : mat.color;
        return (
          <mesh key={p.id} position={[p.center[0] * MM, p.center[1] * MM, p.center[2] * MM]}>
            <boxGeometry args={[p.size[0] * MM, p.size[1] * MM, p.size[2] * MM]} />
            <meshStandardMaterial color={color} transparent={dim} opacity={dim ? 0.16 : FRONT_ROLES.includes(p.role) ? 0.9 : 1} depthWrite={!dim} roughness={0.8} />
            <Edges color={hot ? '#b4410e' : dim ? '#c9c2b8' : '#5b544b'} />
          </mesh>
        );
      })}
    </group>
  );
}

/** A kamera a nézőpont irányából, a teljes tartalomra igazítva. */
function Fit({ cabinets, view, placed, room, orbit }: { cabinets: Cabinet[]; view: ViewPreset; placed?: boolean; room?: { width: number; depth: number }; orbit?: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const invalidate = useThree((s) => s.invalidate);
  const key = cabinets.map((c) => `${c.id}:${c.x}:${c.y}:${c.z}:${c.width}:${c.height}:${c.depth}:${c.rotation}`).join('|');

  useEffect(() => {
    const box = new THREE.Box3();
    for (const c of cabinets) {
      const rot = placed ? (-c.rotation * Math.PI) / 180 : 0;
      const ox = placed ? c.x : 0;
      const oy = placed ? (c.y ?? 0) : 0;
      const oz = placed ? c.z : 0;
      for (const [x, z] of [
        [0, 0],
        [c.width, 0],
        [0, c.depth + 25],
        [c.width, c.depth + 25],
      ]) {
        const rx = x * Math.cos(rot) + z * Math.sin(rot);
        const rz = -x * Math.sin(rot) + z * Math.cos(rot);
        box.expandByPoint(new THREE.Vector3((ox + rx) * MM, oy * MM, (oz + rz) * MM));
        box.expandByPoint(new THREE.Vector3((ox + rx) * MM, (oy + c.height) * MM, (oz + rz) * MM));
      }
    }
    if (room) {
      box.expandByPoint(new THREE.Vector3(0, 0, 0));
      box.expandByPoint(new THREE.Vector3(room.width * MM, 0, room.depth * MM));
    }
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3(...DIRS[view]).normalize();
    camera.position.copy(center.clone().add(dir.multiplyScalar(10)));
    camera.up.set(0, 1, 0);
    if (view === 'top') camera.up.set(0, 0, -1);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    // A befoglaló doboz sarkainak kiterjedése a kép síkjában.
    const inv = camera.matrixWorldInverse;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const v = new THREE.Vector3(x, y, z).applyMatrix4(inv);
          minX = Math.min(minX, v.x);
          maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
        }
    camera.zoom = Math.max(5, Math.min(size.width / Math.max(0.01, maxX - minX), size.height / Math.max(0.01, maxY - minY)) * 0.84);
    camera.updateProjectionMatrix();
    if (orbit && controls) {
      controls.target.copy(center);
      controls.update();
    }
    // Igény szerinti rajzolásnál a kameraállítás után kérni kell egy új képkockát.
    invalidate();
  }, [key, view, size.width, size.height, controls]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
