import { ContactShadows, Environment, Lightformer, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Project } from '../model/types';
import { useStore, type ViewPreset } from '../store';
import { CabinetView } from './CabinetView';
import { SnapGuides } from './Interaction';
import { RoomView } from './Walls';
import { wallsBox } from '../model/walls';

const MM = 0.001;

export function Scene() {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const viewMode = useStore((s) => s.viewMode);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const editorMode = useStore((s) => s.editorMode);
  const selectedId = useStore((s) => s.selectedCabinetId);
  const projection = useStore((s) => s.projection);
  const render = viewMode === 'render';
  const target = useMemo(() => sceneCenter(project), []); // eslint-disable-line react-hooks/exhaustive-deps
  const cabinetMode = editorMode === 'cabinet';
  const visible = cabinetMode ? project.cabinets.filter((c) => c.id === selectedId) : project.cabinets;

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }}
      onPointerMissed={(e) => (editorMode === 'room' ? e.button === 0 && useStore.getState().selectWall(null) : selectCabinet(null))}
    >
      {projection === 'ortho' ? (
        <OrthographicCamera makeDefault position={[target[0] + 1.6, 1.9, 4.2]} zoom={180} near={-50} far={100} />
      ) : (
        <PerspectiveCamera makeDefault position={[target[0] + 1.6, 1.9, 4.2]} fov={40} near={0.05} far={100} />
      )}
      <color attach="background" args={[render ? '#e9e5df' : cabinetMode ? '#f1f2f4' : '#eef0f3']} />
      <ambientLight intensity={render ? 0.25 : 0.55} />
      <hemisphereLight args={['#ffffff', '#b9b1a5', render ? 0.35 : 0.6]} />
      <directionalLight
        position={[target[0] + 2.5, 4.5, 4]}
        intensity={render ? 2.2 : 1.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0004}
      />
      <Environment resolution={256} environmentIntensity={render ? 0.9 : 0.5}>
        <Lightformer form="rect" intensity={2.5} position={[0, 4, 3]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-5, 2, 1]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1} position={[5, 2, 2]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} />
      </Environment>

      {!cabinetMode && <RoomView room={project.room} render={render} />}

      {visible.map((c) => (
        <CabinetView key={c.id} cab={c} materials={materials} />
      ))}

      {!render && !cabinetMode && <SnapGuides />}
      <CameraRig />
      {(render || cabinetMode) && <ContactShadows position={[0, 0.001, 0]} opacity={0.45} scale={20} blur={2.4} far={3} />}

      <OrbitControls makeDefault target={target} maxPolarAngle={cabinetMode ? Math.PI : Math.PI / 2 - 0.02} minDistance={0.3} maxDistance={30} />
    </Canvas>
  );
}

function sceneCenter(p: Project): [number, number, number] {
  if (!p.cabinets.length) return [1, 0.8, 0.5];
  const minX = Math.min(...p.cabinets.map((c) => c.x));
  const maxX = Math.max(...p.cabinets.map((c) => c.x + c.width));
  return [((minX + maxX) / 2) * MM, 0.8, 0.4];
}

const PRESET_DIRS: Record<ViewPreset, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  iso: [0.75, 0.55, 1],
  'iso-left': [-0.75, 0.55, 1],
};

/** A látható szekrények befoglaló doboza (m). */
function visibleBox(): THREE.Box3 | null {
  const st = useStore.getState();
  const cabs = st.editorMode === 'cabinet' ? st.project.cabinets.filter((c) => c.id === st.selectedCabinetId) : st.project.cabinets;
  const box = new THREE.Box3();
  // Helyiség szerkesztőben (vagy szekrények nélkül) a falakra igazít.
  const wb = st.editorMode !== 'cabinet' ? wallsBox(st.project.room.walls ?? []) : null;
  if (wb && (st.editorMode === 'room' || !cabs.length)) {
    box.expandByPoint(new THREE.Vector3(wb.x0 * MM, 0, wb.z0 * MM));
    box.expandByPoint(new THREE.Vector3(wb.x1 * MM, st.project.room.height * MM * 0.6, wb.z1 * MM));
    return box;
  }
  if (!cabs.length) return null;
  for (const c of cabs) {
    const rot = (-c.rotation * Math.PI) / 180;
    for (const [x, z] of [
      [0, 0],
      [c.width, 0],
      [0, c.depth],
      [c.width, c.depth],
    ]) {
      const rx = x * Math.cos(rot) + z * Math.sin(rot);
      const rz = -x * Math.sin(rot) + z * Math.cos(rot);
      box.expandByPoint(new THREE.Vector3((c.x + rx) * MM, (c.y ?? 0) * MM, (c.z + rz) * MM));
      box.expandByPoint(new THREE.Vector3((c.x + rx) * MM, ((c.y ?? 0) + c.height) * MM, (c.z + rz) * MM));
    }
  }
  return box;
}

/**
 * Kamera: igazítás a látható tervre (a nézés iránya marad), vagy beállás egy
 * nézőpontra (szemből, felülről, oldalról, izometrikus). Ortogonális kameránál a nagyítást állítja.
 */
function CameraRig() {
  const fitTick = useStore((s) => s.fitTick);
  const view = useStore((s) => s.view);
  const projection = useStore((s) => s.projection);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;

  const apply = (dirOverride: THREE.Vector3 | null) => {
    if (!controls) return;
    const box = visibleBox();
    if (!box) return;
    const center = box.getCenter(new THREE.Vector3());
    const diag = box.getSize(new THREE.Vector3()).length();
    const dir = dirOverride ?? camera.position.clone().sub(controls.target).normalize();
    if (camera instanceof THREE.OrthographicCamera) {
      camera.position.copy(center.clone().add(dir.clone().multiplyScalar(diag * 2 + 5)));
      camera.zoom = Math.max(20, (Math.min(size.width, size.height) / diag) * 0.78);
      camera.updateProjectionMatrix();
    } else {
      const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
      const aspect = size.width / Math.max(1, size.height);
      const fit = diag / 2 / Math.tan(fov / 2) / Math.min(1, aspect);
      camera.position.copy(center.clone().add(dir.clone().multiplyScalar(Math.max(1, fit * 1.18))));
    }
    controls.target.copy(center);
    controls.update();
  };

  useEffect(() => {
    if (fitTick) apply(null);
  }, [fitTick, projection, controls]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!view.tick) return;
    const st = useStore.getState();
    const d = new THREE.Vector3(...PRESET_DIRS[view.preset]).normalize();
    // Szekrény szerkesztőben a nézőpont a szekrény saját elejéhez igazodik.
    const cab = st.editorMode === 'cabinet' ? st.project.cabinets.find((c) => c.id === st.selectedCabinetId) : null;
    if (cab) d.applyAxisAngle(new THREE.Vector3(0, 1, 0), (-cab.rotation * Math.PI) / 180);
    apply(d);
  }, [view.tick, controls]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
