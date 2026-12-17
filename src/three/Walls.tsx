import { Edges } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Room, Wall, WallOpening } from '../model/types';
import { cornerFillers, openingTopPath, wallHeight, wallInward, wallLength, wallLoops, wallOutline, wallsBox } from '../model/walls';
import { useStore } from '../store';
import { footprint } from '../model/snap';

const MM = 0.001;
const ACCENT = '#ea580c';
const FRAME = 60;

/**
 * A helyiség 3D-ben: padló a falak alaprajzából, falak a nyílásokkal, nyílászárók és
 * felső elemek. A kamera felőli falak elhalványulnak (babaház-nézet), hogy a helyiség
 * belseje mindig látsszon.
 */
export function RoomView({ room, render }: { room: Room; render: boolean }) {
  const walls = room.walls ?? [];
  const roomMode = useStore((s) => s.editorMode === 'room');
  const selWall = useStore((s) => s.selectedWallId);
  const selOpening = useStore((s) => s.selectedOpeningId);
  const loops = wallLoops(walls);
  const box = wallsBox(walls) ?? { x0: 0, z0: 0, x1: room.width, z1: room.depth };
  const fillers = useMemo(() => cornerFillers(walls), [walls]);

  const floorGeo = useMemo(() => {
    const shapes = loops.length
      ? loops.map((l) => new THREE.Shape(l.pts.map((p) => new THREE.Vector2(p.x * MM, -p.z * MM))))
      : [
          new THREE.Shape([
            new THREE.Vector2(box.x0 * MM, -box.z0 * MM),
            new THREE.Vector2(box.x1 * MM, -box.z0 * MM),
            new THREE.Vector2(box.x1 * MM, -box.z1 * MM),
            new THREE.Vector2(box.x0 * MM, -box.z1 * MM),
          ]),
        ];
    const g = new THREE.ShapeGeometry(shapes);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [loops.map((l) => l.pts.map((p) => `${p.x},${p.z}`).join(';')).join('|'), box.x0, box.x1, box.z0, box.z1]); // eslint-disable-line react-hooks/exhaustive-deps

  const w = (box.x1 - box.x0) * MM;
  const d = (box.z1 - box.z0) * MM;

  return (
    <group>
      <mesh geometry={floorGeo} receiveShadow>
        <meshStandardMaterial color={room.floor} roughness={0.85} />
      </mesh>
      {!render && (
        <gridHelper
          args={[Math.max(w, d) + 2, Math.round(Math.max(w, d) + 2) * 10, '#b3aa9c', '#d6cfc4']}
          position={[(box.x0 * MM + box.x1 * MM) / 2, -0.002, (box.z0 * MM + box.z1 * MM) / 2]}
        />
      )}
      {room.showWalls &&
        walls.map((wall) => (
          <WallMesh key={wall.id} wall={wall} room={room} selected={roomMode && wall.id === selWall} selOpening={roomMode && wall.id === selWall ? selOpening : null} roomMode={roomMode} />
        ))}
      {room.showWalls &&
        fillers.map((f, i) => <CornerFiller key={i} pts={f.pts} height={f.height(room)} color={room.wall} ids={f.ids} />)}
    </group>
  );
}

const NO_RAYCAST = () => {};
const tmpBox = new THREE.Box3();
const tmpRay = new THREE.Ray();
const tmpHit = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpInv = new THREE.Matrix4();

/** A szekrények mintapontjai (m): közép és a négy alaprajzi sarok fél magasságban, plusz a teteje. */
let ptsCache: { cabs: unknown; pts: THREE.Vector3[] } | null = null;
function cabinetPoints(): THREE.Vector3[] {
  const cabs = useStore.getState().project.cabinets;
  if (ptsCache?.cabs === cabs) return ptsCache.pts;
  const pts: THREE.Vector3[] = [];
  ptsCache = { cabs, pts };
  for (const c of cabs) {
    const f = footprint(c);
    const y0 = c.y ?? 0;
    const ym = (y0 + c.height / 2) * MM;
    const yt = (y0 + c.height - 20) * MM;
    const xs = [c.x + f.x0 + 20, c.x + f.x1 - 20];
    const zs = [c.z + f.z0 + 20, c.z + f.z1 - 20];
    const cx = (xs[0] + xs[1]) / 2;
    const cz = (zs[0] + zs[1]) / 2;
    pts.push(new THREE.Vector3(cx * MM, ym, cz * MM), new THREE.Vector3(cx * MM, yt, cz * MM));
    for (const x of xs) for (const z of zs) pts.push(new THREE.Vector3(x * MM, ym, z * MM), new THREE.Vector3(x * MM, yt, z * MM));
  }
  return pts;
}

/**
 * A fal elrejtése, ha a kamera a fal külső oldalán van, vagy ha a fal a kamera és
 * bármelyik szekrény közé esik: a falak sosem takarják a szekrényeket (szerkesztésben
 * és látványtervben sem). A helyiség szerkesztőben a kijelölt fal ilyenkor halványan látszik.
 */
function useCutaway(ref: React.RefObject<THREE.Group | null>, mid: THREE.Vector3, inward: THREE.Vector3, ghostIfHidden = false) {
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g) return;
    const toCam = camera.position.clone().sub(mid);
    // Felülnézetben (közel függőleges kamera) a falak nem takarnak.
    const flat = Math.hypot(toCam.x, toCam.z);
    let hide = flat > 0.25 * Math.abs(toCam.y) && toCam.dot(inward) < -0.02;
    if (!hide && flat > 0.25 * Math.abs(toCam.y)) {
      // Minden elem saját (elforgatott) befoglaló dobozával: a sugár a háló saját koordinátáiban.
      g.updateWorldMatrix(true, true);
      const meshes: THREE.Mesh[] = [];
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry) meshes.push(m);
      });
      const pts = cabinetPoints();
      outer: for (const mesh of meshes) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        tmpBox.copy(mesh.geometry.boundingBox!);
        tmpInv.copy(mesh.matrixWorld).invert();
        for (const p of pts) {
          tmpP.copy(p).sub(camera.position);
          const dist = tmpP.length();
          tmpRay.set(camera.position, tmpP.normalize()).applyMatrix4(tmpInv);
          if (tmpRay.intersectBox(tmpBox, tmpHit)) {
            tmpHit.applyMatrix4(mesh.matrixWorld);
            if (tmpHit.distanceTo(camera.position) < dist - 0.03) {
              hide = true;
              break outer;
            }
          }
        }
      }
    }
    const ghost = hide && ghostIfHidden;
    const state = ghost ? 'ghost' : hide ? 'hide' : 'show';
    if (g.userData.cut === state) return;
    g.userData.cut = state;
    g.visible = state !== 'hide';
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.userData.raycast0) mesh.userData.raycast0 = mesh.raycast;
      mesh.raycast = state === 'hide' ? NO_RAYCAST : mesh.userData.raycast0;
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!m || Array.isArray(m)) return;
      const base = (m.userData.baseOpacity as number | undefined) ?? m.opacity;
      m.userData.baseOpacity = base;
      m.transparent = ghost || base < 1;
      m.opacity = ghost ? Math.min(base, 0.15) : base;
      m.depthWrite = !ghost && base >= 1;
      m.needsUpdate = true;
      o.castShadow = state === 'show';
    });
  });
}

function WallMesh({ wall, room, selected, selOpening, roomMode }: { wall: Wall; room: Room; selected: boolean; selOpening: string | null; roomMode: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const selectWall = useStore((s) => s.selectWall);
  const L = wallLength(wall);
  const H = wallHeight(wall, room);
  const n = wallInward(wall);
  const angle = -Math.atan2(wall.z2 - wall.z1, wall.x2 - wall.x1);
  const mid = useMemo(() => new THREE.Vector3(((wall.x1 + wall.x2) / 2) * MM, (H / 2) * MM, ((wall.z1 + wall.z2) / 2) * MM), [wall.x1, wall.x2, wall.z1, wall.z2, H]);
  const inward = useMemo(() => new THREE.Vector3(n.x, 0, n.z), [n.x, n.z]);
  useCutaway(ref, mid, inward, selected);

  const geo = useMemo(() => {
    const { outer, holes } = wallOutline(wall, room);
    const shape = new THREE.Shape(outer.map((p) => new THREE.Vector2(p.x * MM, p.z * MM)));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x * MM, p.z * MM))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: wall.thickness * MM, bevelEnabled: false, curveSegments: 24 });
    g.translate(0, 0, -wall.thickness * MM);
    return g;
  }, [wall, room]);

  const color = wall.color ?? room.wall;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    // Tervezés közben a falra / nyílászáróra kattintás megszünteti a szekrény kijelölését.
    if (!roomMode) return useStore.getState().selectCabinet(null);
    selectWall(wall.id);
  };

  return (
    <group ref={ref} position={[wall.x1 * MM, 0, wall.z1 * MM]} rotation={[0, angle, 0]}>
      <mesh geometry={geo} castShadow receiveShadow onClick={onClick}>
        <meshStandardMaterial color={color} roughness={0.95} emissive={selected ? ACCENT : '#000'} emissiveIntensity={selected ? 0.18 : 0} />
        {selected && <Edges color={ACCENT} threshold={20} />}
      </mesh>
      {wall.openings.map((o) => (
        <OpeningMesh key={o.id} o={o} wall={wall} room={room} H={H} L={L} selected={o.id === selOpening} roomMode={roomMode} />
      ))}
    </group>
  );
}

function Box({ x0, x1, y0, y1, z0, z1, color, opacity = 1, onClick, edges }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; color: string; opacity?: number; onClick?: (e: ThreeEvent<MouseEvent>) => void; edges?: string }) {
  return (
    <mesh position={[((x0 + x1) / 2) * MM, ((y0 + y1) / 2) * MM, ((z0 + z1) / 2) * MM]} castShadow receiveShadow onClick={onClick}>
      <boxGeometry args={[Math.max(0.5, x1 - x0) * MM, Math.max(0.5, y1 - y0) * MM, Math.max(0.5, z1 - z0) * MM]} />
      <meshStandardMaterial color={color} roughness={opacity < 1 ? 0.05 : 0.6} metalness={opacity < 1 ? 0.1 : 0} transparent={opacity < 1} opacity={opacity} />
      {edges && <Edges color={edges} />}
    </mesh>
  );
}

function OpeningMesh({ o, wall, room, H, L, selected, roomMode }: { o: WallOpening; wall: Wall; room: Room; H: number; L: number; selected: boolean; roomMode: boolean }) {
  const selectWall = useStore((s) => s.selectWall);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    // Tervezés közben a falra / nyílászáróra kattintás megszünteti a szekrény kijelölését.
    if (!roomMode) return useStore.getState().selectCabinet(null);
    selectWall(wall.id, o.id);
  };
  const t = wall.thickness;
  const a = Math.max(0, o.offset);
  const b = Math.min(L, o.offset + o.width);
  const edge = selected ? ACCENT : undefined;
  void room;

  if (o.type === 'header') {
    const dep = Math.max(1, o.depth ?? 0);
    const bottom = Math.min(o.bottom, H - 1);
    return <Box x0={a} x1={b} y0={bottom} y1={H} z0={0} z1={dep} color={o.color ?? wall.color ?? room.wall} onClick={onClick} edges={edge} />;
  }
  const top = Math.min(o.bottom + o.height, H - 1);
  if (o.type === 'window') {
    const fc = o.color ?? '#ffffff';
    const zc = -t / 2;
    return (
      <group>
        <Box x0={a} x1={b} y0={o.bottom} y1={o.bottom + FRAME} z0={zc - 40} z1={zc + 40} color={fc} onClick={onClick} edges={edge} />
        <Box x0={a} x1={b} y0={top - FRAME} y1={top} z0={zc - 40} z1={zc + 40} color={fc} onClick={onClick} edges={edge} />
        <Box x0={a} x1={a + FRAME} y0={o.bottom} y1={top} z0={zc - 40} z1={zc + 40} color={fc} onClick={onClick} edges={edge} />
        <Box x0={b - FRAME} x1={b} y0={o.bottom} y1={top} z0={zc - 40} z1={zc + 40} color={fc} onClick={onClick} edges={edge} />
        {o.width > 900 && <Box x0={(a + b) / 2 - FRAME / 2} x1={(a + b) / 2 + FRAME / 2} y0={o.bottom} y1={top} z0={zc - 35} z1={zc + 35} color={fc} onClick={onClick} />}
        <Box x0={a + FRAME} x1={b - FRAME} y0={o.bottom + FRAME} y1={top - FRAME} z0={zc - 3} z1={zc + 3} color="#a9c7d6" opacity={0.35} onClick={onClick} />
        {/* Belső párkány */}
        <Box x0={a - 30} x1={b + 30} y0={o.bottom - 20} y1={o.bottom} z0={zc} z1={30} color={fc} onClick={onClick} />
      </group>
    );
  }
  if (o.type === 'door') {
    const fc = o.color ?? '#f7f5f0';
    const jamb = 40;
    const casing = [
      <Box key="l" x0={a} x1={a + jamb} y0={0} y1={top} z0={-t - 5} z1={5} color="#ffffff" onClick={onClick} edges={edge} />,
      <Box key="r" x0={b - jamb} x1={b} y0={0} y1={top} z0={-t - 5} z1={5} color="#ffffff" onClick={onClick} edges={edge} />,
      <Box key="t" x0={a} x1={b} y0={top - jamb} y1={top} z0={-t - 5} z1={5} color="#ffffff" onClick={onClick} edges={edge} />,
    ];
    if (o.leaf === false) return <group>{casing}</group>;
    const inward = o.swing !== 'out';
    const z0 = inward ? -45 : -t + 5;
    const handleX = o.hinge === 'right' ? a + jamb + 70 : b - jamb - 70;
    return (
      <group>
        {casing}
        <Box x0={a + jamb} x1={b - jamb} y0={8} y1={top - jamb} z0={z0} z1={z0 + 40} color={fc} onClick={onClick} edges={edge} />
        <Box x0={handleX - 60} x1={handleX + 60} y0={1030} y1={1050} z0={inward ? 0 : -t - 40} z1={inward ? 45 : -t + 5} color="#8a8f94" onClick={onClick} />
      </group>
    );
  }
  // Boltív: a fal nyílása elég, kijelöléskor körvonal.
  if (selected) {
    const pts = openingTopPath(o, top, true);
    const line = [new THREE.Vector3(a * MM, 0, 0), ...pts.map((p) => new THREE.Vector3(p.x * MM, p.z * MM, 0)), new THREE.Vector3(b * MM, 0, 0)];
    return <ArchOutline pts={line} />;
  }
  return null;
}

function ArchOutline({ pts }: { pts: THREE.Vector3[] }) {
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(pts), [pts]);
  return (
    <lineSegments geometry={new THREE.EdgesGeometry(geo)}>
      <lineBasicMaterial color={ACCENT} />
    </lineSegments>
  );
}

function CornerFiller({ pts, height, color, ids }: { pts: { x: number; z: number }[]; height: number; color: string; ids: [string, string] }) {
  const ref = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x * MM, -p.z * MM)));
    const g = new THREE.ExtrudeGeometry(s, { depth: height * MM, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [pts, height]);
  // A sarok a két fal közül azzal halványul, amelyik a kamera felé néz.
  const walls = useStore((s) => s.project.room.walls ?? []);
  const a = walls.find((w) => w.id === ids[0]);
  const b = walls.find((w) => w.id === ids[1]);
  const na = a ? wallInward(a) : { x: 0, z: 0 };
  const nb = b ? wallInward(b) : { x: 0, z: 0 };
  const mid = useMemo(() => new THREE.Vector3(pts[0].x * MM, (height / 2) * MM, pts[0].z * MM), [pts, height]);
  const inward = useMemo(() => new THREE.Vector3(na.x + nb.x, 0, na.z + nb.z).normalize(), [na.x, na.z, nb.x, nb.z]);
  useCutaway(ref, mid, inward);
  return (
    <group ref={ref}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </group>
  );
}
