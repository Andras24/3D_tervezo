import { Html, Line } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { insideRoom, keepInside, snapMove } from '../model/snap';
import { thicknessKey } from '../model/board';
import type { Cabinet } from '../model/types';
import { useStore } from '../store';

const MM = 0.001;
/** Ennyi képpont elmozdulás után indul a húzás (alatta kattintásnak számít). */
const DRAG_START_PX = 4;
const ACCENT = '#ea580c';

type Controls = { enabled: boolean } | null;

/** Egérpozícióból sugár a jelenetbe. */
export function useRay() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  return (clientX: number, clientY: number) => {
    const r = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, camera);
    return { ray: rc.ray, camera };
  };
}

/**
 * Szabad mozgatás: a szekrényt megfogva a padló síkjában húzható bármely irányba (nem
 * tengelyenként). Bekapcsolt mágnesnél a közeli szekrény vagy fal élére ugrik, és
 * vezetővonal mutatja az illesztést.
 */
export function useMoveDrag(cab: Cabinet) {
  const getRay = useRay();
  const controls = useThree((s) => s.controls) as unknown as Controls;
  return (e: ThreeEvent<PointerEvent>) => {
    const st = useStore.getState();
    if (st.editorMode !== 'project' || st.viewMode !== 'edit' || e.button !== 0 || st.exploded) return;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit0 = getRay(e.clientX, e.clientY).ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const start = { x: cab.x, z: cab.z };
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_START_PX) return;
        dragging = true;
        if (controls) controls.enabled = false;
        useStore.getState().beginLive('Szekrény mozgatása');
        document.body.classList.add('dragging');
      }
      const hit = getRay(ev.clientX, ev.clientY).ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit) return;
      const s2 = useStore.getState();
      const cur = s2.project.cabinets.find((c) => c.id === cab.id);
      if (!cur) return;
      let x = start.x + (hit.x - hit0.x) / MM;
      let z = start.z + (hit.z - hit0.z) / MM;
      let label: string;
      const off = ev.altKey || !s2.magnet;
      if (!off) {
        const r = snapMove(cur, x, z, s2.project.cabinets, s2.project.room);
        x = r.x;
        z = r.z;
        label = r.hits.length ? `Illesztve: ${r.hits.join(', ')}` : '';
        s2.setGuides({ x: r.guides.x, z: r.guides.z, label: `X ${x} · faltól ${z}${label ? ` · ${label}` : ''}`, at: [x + cur.width / 2, (cur.y ?? 0) + cur.height + 120, z] });
      } else {
        x = Math.round(x);
        z = Math.round(z);
        s2.setGuides({ x: [], z: [], label: `X ${x} · faltól ${z} · mágnes ki`, at: [x + cur.width / 2, (cur.y ?? 0) + cur.height + 120, z] });
      }
      // A falakon túlra (a helyiségen kívülre) nem tehető: a fal mentén megáll / csúszik.
      const k = keepInside(cur, x, z, { x: cur.x, z: cur.z }, s2.project.room);
      if (k.clamped) {
        x = k.x;
        z = k.z;
        const g = useStore.getState().guides;
        s2.setGuides({ x: g?.x ?? [], z: g?.z ?? [], label: `${g?.label ? `${g.label} · ` : ''}a falnál megáll`, at: g?.at });
      }
      s2.live((p) => ({ ...p, cabinets: p.cabinets.map((c) => (c.id === cab.id ? { ...c, x, z } : c)) }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (dragging) {
        if (controls) controls.enabled = true;
        useStore.getState().endLive();
        document.body.classList.remove('dragging');
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
}

type Axis = 'width' | 'height' | 'depth';
const AXIS_LABEL: Record<Axis, string> = { width: 'Szélesség', height: 'Magasság', depth: 'Mélység' };
const LIMITS: Record<Axis, [number, number]> = { width: [100, 3000], height: [100, 3000], depth: [100, 1200] };

/**
 * Méretezés húzással: a kijelölt szekrényen három fogantyú (jobb oldal = szélesség,
 * teteje = magasság, eleje = mélység). Húzás közben a méret élőben látszik; bekapcsolt
 * mágnesnél 10 mm-es lépésben, Alt-tal milliméterre.
 */
export function ResizeHandles({ cab, frontZ }: { cab: Cabinet; frontZ: number }) {
  const getRay = useRay();
  const controls = useThree((s) => s.controls) as unknown as Controls;
  const groupRef = useRef<THREE.Group>(null);
  const [active, setActive] = useState<Axis | null>(null);
  const [hover, setHover] = useState<Axis | null>(null);
  const W = cab.width;
  const H = cab.height;
  const D = cab.depth;
  const handles: { axis: Axis; pos: [number, number, number]; dir: [number, number, number] }[] = [
    { axis: 'width', pos: [W + 80, H * 0.35, D / 2], dir: [1, 0, 0] },
    { axis: 'height', pos: [W * 0.3, H + 80, D * 0.35], dir: [0, 1, 0] },
    { axis: 'depth', pos: [W * 0.72, H + 25, frontZ + 80], dir: [0, 0, 1] },
  ].filter((h) => !cab.board || h.axis !== thicknessKey(cab.board.orient)) as { axis: Axis; pos: [number, number, number]; dir: [number, number, number] }[];
  const handleRefs = useRef<Partial<Record<Axis, THREE.Group | null>>>({});
  // A kamera felé (vagy tőle el) mutató fogantyú ortho nézetben egy pontba esik és nem húzható:
  // ilyenkor elrejtjük (pl. szembőlnézetben a mélység, oldalnézetben a szélesség).
  useFrame(({ camera }) => {
    const g = groupRef.current;
    if (!g) return;
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    for (const h of handles) {
      const obj = handleRefs.current[h.axis];
      if (!obj) continue;
      const axisW = new THREE.Vector3(...h.dir).transformDirection(g.matrixWorld);
      const hide = Math.abs(axisW.dot(camDir)) > 0.97;
      obj.visible = !hide;
      obj.scale.setScalar(hide ? 1e-6 : 1);
    }
  });

  const onDown = (axis: Axis, dirLocal: [number, number, number]) => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const g = groupRef.current;
    if (!g) return;
    g.updateWorldMatrix(true, false);
    const axisW = new THREE.Vector3(...dirLocal).transformDirection(g.matrixWorld).normalize();
    const p0 = e.point.clone();
    const { camera } = getRay(e.clientX, e.clientY);
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    // A húzás síkja tartalmazza a tengelyt és a lehető legjobban a kamera felé néz.
    const n = camDir.clone().sub(axisW.clone().multiplyScalar(camDir.dot(axisW)));
    if (n.lengthSq() < 1e-6) return;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), p0);
    const startVal = cab[axis];
    const wasInside = insideRoom(cab, cab.x, cab.z, useStore.getState().project.room);
    if (controls) controls.enabled = false;
    useStore.getState().beginLive(`${AXIS_LABEL[axis]} húzása`);
    setActive(axis);
    document.body.classList.add('dragging');
    const move = (ev: PointerEvent) => {
      const hit = getRay(ev.clientX, ev.clientY).ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit) return;
      const delta = hit.sub(p0).dot(axisW) / MM;
      const s2 = useStore.getState();
      const step = s2.magnet && !ev.altKey ? 10 : 1;
      const [lo, hi] = LIMITS[axis];
      const v = Math.min(hi, Math.max(lo, Math.round((startVal + delta) / step) * step));
      // Szélesség / mélység húzásakor sem nyúlhat át a falon.
      const cur = s2.project.cabinets.find((c) => c.id === cab.id);
      if (cur && wasInside && axis !== 'height' && !insideRoom({ ...cur, [axis]: v }, cur.x, cur.z, s2.project.room)) return;
      s2.live((p) => ({ ...p, cabinets: p.cabinets.map((c) => (c.id === cab.id ? { ...c, [axis]: v } : c)) }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (controls) controls.enabled = true;
      useStore.getState().endLive();
      setActive(null);
      document.body.classList.remove('dragging');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <group ref={groupRef}>
      {handles.map((h) => {
        const on = active === h.axis || hover === h.axis;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...h.dir));
        return (
          <ScreenSize key={h.axis} position={[h.pos[0] * MM, h.pos[1] * MM, h.pos[2] * MM]}>
            <group ref={(o) => void (handleRefs.current[h.axis] = o)}>
            <mesh
              quaternion={q}
              onPointerDown={onDown(h.axis, h.dir)}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(h.axis);
                document.body.style.cursor = 'grab';
              }}
              onPointerOut={() => {
                setHover((v) => (v === h.axis ? null : v));
                document.body.style.cursor = '';
              }}
              renderOrder={10}
            >
              <coneGeometry args={[0.028, 0.075, 24]} />
              <meshBasicMaterial color={on ? '#c2410c' : ACCENT} depthTest={false} transparent opacity={on ? 1 : 0.85} />
            </mesh>
            <mesh renderOrder={9} raycast={() => null}>
              <sphereGeometry args={[on ? 0.026 : 0.02, 20, 14]} />
              <meshBasicMaterial color="#ffffff" depthTest={false} transparent opacity={0.85} />
            </mesh>
            {(active === h.axis || (hover === h.axis && !active)) && (
              <Html center position={[0, 0.1, 0]} style={{ pointerEvents: 'none' }}>
                <div className="drag-label">
                  {AXIS_LABEL[h.axis]} <b>{cab[h.axis]} mm</b>
                  {!active && <small>húzd a méretezéshez</small>}
                </div>
              </Html>
            )}
            </group>
          </ScreenSize>
        );
      })}
    </group>
  );
}

/**
 * Mozgató fogantyú a kijelölt szekrény előtt a padlón (✥): csak ezt húzva (vagy Shift + húzással
 * a szekrényen) mozdul a szekrény, így a nézet forgatásakor nem csúszik el véletlenül.
 */
export function MoveHandle({ cab, frontZ }: { cab: Cabinet; frontZ: number }) {
  const moveDrag = useMoveDrag(cab);
  const [hover, setHover] = useState(false);
  return (
    <ScreenSize position={[(cab.width / 2) * MM, 2 * MM, (frontZ + 160) * MM]}>
      <group>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            moveDrag(e);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(true);
            document.body.style.cursor = 'move';
          }}
          onPointerOut={() => {
            setHover(false);
            document.body.style.cursor = '';
          }}
          renderOrder={10}
        >
          <circleGeometry args={[0.085, 32]} />
          <meshBasicMaterial color={hover ? '#9a3412' : ACCENT} depthTest={false} transparent opacity={0.92} />
        </mesh>
        <Html center position={[0, 0.003, 0]} style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          <div className="move-glyph">✥</div>
        </Html>
        {hover && (
          <Html center position={[0, 0.12, 0]} style={{ pointerEvents: 'none' }}>
            <div className="drag-label">
              Mozgatás <small>húzd ide-oda (vagy Shift + húzás a szekrényen)</small>
            </div>
          </Html>
        )}
      </group>
    </ScreenSize>
  );
}

/** Illesztési vezetővonalak és a húzás közbeni felirat (projekt nézetben). */
export function SnapGuides() {
  const guides = useStore((s) => s.guides);
  const room = useStore((s) => s.project.room);
  if (!guides) return null;
  const y = 0.004;
  return (
    <group>
      {guides.x.map((x) => (
        <Line key={`x${x}`} points={[[x * MM, y, -0.2], [x * MM, y, (room.depth + 200) * MM]]} color={ACCENT} lineWidth={2} dashed dashSize={0.06} gapSize={0.03} />
      ))}
      {guides.x.map((x) => (
        <Line key={`xv${x}`} points={[[x * MM, 0, 0], [x * MM, room.height * MM, 0]]} color={ACCENT} lineWidth={1.5} transparent opacity={0.6} />
      ))}
      {guides.z.map((z) => (
        <Line key={`z${z}`} points={[[-0.2, y, z * MM], [(room.width + 200) * MM, y, z * MM]]} color={ACCENT} lineWidth={2} dashed dashSize={0.06} gapSize={0.03} />
      ))}
      {guides.label && guides.at && (
        <Html position={[guides.at[0] * MM, guides.at[1] * MM, guides.at[2] * MM]} center style={{ pointerEvents: 'none' }}>
          <div className="drag-label">{guides.label}</div>
        </Html>
      )}
    </group>
  );
}

/** A fogantyúk a képernyőn mindig kb. azonos méretűek, bármilyen messze is van a kamera. */
function ScreenSize({ position, children, px = 20 }: { position: [number, number, number]; children: ReactNode; px?: number }) {
  const ref = useRef<THREE.Group>(null);
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    const g = ref.current;
    if (!g) return;
    let perPx: number;
    if (camera instanceof THREE.OrthographicCamera) perPx = (camera.top - camera.bottom) / camera.zoom / size.height;
    else {
      const d = camera.position.distanceTo(g.getWorldPosition(v.current));
      perPx = (2 * d * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height;
    }
    g.scale.setScalar((perPx * px) / 0.075);
  });
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  );
}
