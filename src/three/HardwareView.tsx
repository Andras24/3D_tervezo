import { cabinetDrills, handleCenter, hingeCount, hingePositions } from '../model/hardware';
import { panelPlane } from '../model/shape';
import type { Cabinet, DrawerSystem, Hardware, Material, Panel } from '../model/types';

const MM = 0.001;
const METAL = { color: '#a3acb6', metalness: 0.75, roughness: 0.32 } as const;
const DARK = { color: '#5b636c', metalness: 0.6, roughness: 0.4 } as const;

export { hingePositions };

/** Fogantyúk a frontokon (ajtó/fiókelő külső oldalán). */
export function Handle({ panel, handleId, drilling }: { panel: Panel; handleId: string | null; drilling?: { x: number; y: number }[] }) {
  if (!handleId) return null;
  const [sx, sy, sz] = panel.size;
  const { u, v } = handleCenter(panel);
  const zOut = sz / 2 + 12;
  const fixings = drilling && drilling.length ? drilling : [{ x: -30, y: 0 }, { x: 30, y: 0 }];
  return (
    <group position={[0, 0, zOut * MM]}>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[(u - sx / 2) * MM, (v - sy / 2) * MM, 0]}>
        <cylinderGeometry args={[4 * MM, 4 * MM, 80 * MM, 12]} />
        <meshStandardMaterial color="#c0c6ce" metalness={0.8} roughness={0.25} />
      </mesh>
      {fixings.map((h, i) => (
        <mesh key={i} position={[(u - sx / 2 + h.x) * MM, (v - sy / 2 + h.y) * MM, -4 * MM]}>
          <boxGeometry args={[8 * MM, 8 * MM, 8 * MM]} />
          <meshStandardMaterial color="#8a939e" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Az ajtó pántjai az ajtó saját (helyi) koordinátáiban: a 35 mm-es pántfészek a belső
 * oldalon és a pántkar, ami a korpusz oldalához megy. Az ajtóval együtt nyílik.
 */
export function DoorHinges({ panel, hingeId }: { panel: Panel; hingeId: string | null }) {
  if (!hingeId || panel.hinge === 'slide') return null;
  const [sx, sy, sz] = panel.size;
  const zIn = -sz / 2;
  const top = panel.hinge === 'top';
  const n = top ? 2 : hingeCount(sy);
  const along = hingePositions(top ? sx : sy, n);
  const sign = panel.hinge === 'right' ? 1 : -1;
  return (
    <group>
      {along.map((s, i) => {
        // A fészek közepe 22,5 mm-re a pántoldali éltől.
        const cx = top ? s : sign * (sx / 2 - 22.5);
        const cy = top ? sy / 2 - 22.5 : s;
        return (
          <group key={i} position={[cx * MM, cy * MM, zIn * MM]}>
            {/* pántfészek (csésze) */}
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -1.5 * MM]}>
              <cylinderGeometry args={[17.5 * MM, 17.5 * MM, 3 * MM, 24]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
            {/* pántkar a korpusz felé */}
            <mesh position={[top ? 0 : sign * 4 * MM, top ? 4 * MM : 0, -22 * MM]}>
              <boxGeometry args={[top ? 14 * MM : 12 * MM, top ? 12 * MM : 14 * MM, 40 * MM]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
            {/* szerelőtalp */}
            <mesh position={[top ? 0 : sign * 8 * MM, top ? 8 * MM : 0, -44 * MM]}>
              <boxGeometry args={[top ? 36 * MM : 4 * MM, top ? 4 * MM : 36 * MM, 20 * MM]} />
              <meshStandardMaterial {...DARK} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Polctartó csapok az állítható polcok négy sarka alatt. */
export function ShelfSupports({ panels, supportId }: { panels: Panel[]; supportId: string | null }) {
  if (!supportId) return null;
  return (
    <group>
      {panels
        .filter((p) => p.role === 'shelf')
        .flatMap((p) => {
          const [cx, cy, cz] = p.center;
          const [sx, sy, sz] = p.size;
          const y = cy - sy / 2 - 3;
          const zs = [cz - sz / 2 + Math.min(40, sz / 4), cz + sz / 2 - Math.min(40, sz / 4)];
          return [-1, 1].flatMap((side) =>
            zs.map((z, j) => (
              <mesh key={`${p.id}-${side}-${j}`} position={[(cx + side * (sx / 2 - 3)) * MM, y * MM, z * MM]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[2.5 * MM, 2.5 * MM, 14 * MM, 10]} />
                <meshStandardMaterial {...METAL} />
              </mesh>
            )),
          );
        })}
    </group>
  );
}

/**
 * Furatjelölés a látható lapokon: a könyvtárban megadott furatképek helyei kis korongként,
 * hogy a pántok, fogantyúk és polctartók fúrásai a 3D-ben is ellenőrizhetők legyenek.
 */
export function DrillMarks({ cab, panels, hardware, mats }: { cab: Cabinet; panels: Panel[]; hardware: Hardware[]; mats: Material[] }) {
  const rows = cabinetDrills(cab, mats, hardware);
  return (
    <group>
      {rows.map((r, i) => {
        const p = panels.find((q) => q.key === r.panelKey);
        if (!p) return null;
        const plane = panelPlane(p.size);
        const pos: [number, number, number] = [p.center[0], p.center[1], p.center[2]];
        pos[plane.u] = p.center[plane.u] - plane.U / 2 + r.x;
        pos[plane.v] = p.center[plane.v] - plane.V / 2 + r.y;
        pos[plane.t] = p.center[plane.t] + (r.face === 'külső' ? 1 : -1) * (plane.T / 2 + 0.6);
        const radius = Math.max(1.5, r.diameter / 2) * MM;
        return (
          <mesh key={`${r.key}-${i}`} position={[pos[0] * MM, pos[1] * MM, pos[2] * MM]} rotation={plane.t === 0 ? [0, 0, Math.PI / 2] : plane.t === 1 ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
            <cylinderGeometry args={[radius, radius, 0.8 * MM, 14]} />
            <meshStandardMaterial color="#2e2a25" metalness={0.2} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Fióksínek a fiókoldalak külső oldalán (a fiókkal együtt mozognak). */
export function DrawerRunners({ panels, cab, slideId }: { panels: Panel[]; cab: Cabinet; slideId: string | null }) {
  if (!slideId) return null;
  return (
    <group>
      {panels
        .filter((p) => p.role === 'drawer-side')
        .map((p) => {
          const [cx, cy, cz] = p.center;
          const [sx, sy, sz] = p.size;
          const out = cx < cab.width / 2 ? -1 : 1;
          return (
            <group key={p.id}>
              {/* alsó sínpár */}
              <mesh position={[(cx + out * (sx / 2 + 6)) * MM, (cy - sy / 2 + 14) * MM, cz * MM]}>
                <boxGeometry args={[10 * MM, 8 * MM, sz * 0.96 * MM]} />
                <meshStandardMaterial {...DARK} />
              </mesh>
              {/* felső sínpár */}
              <mesh position={[(cx + out * (sx / 2 + 6)) * MM, (cy + sy / 2 - 14) * MM, cz * MM]}>
                <boxGeometry args={[10 * MM, 8 * MM, sz * 0.96 * MM]} />
                <meshStandardMaterial {...DARK} />
              </mesh>
              {/* görgő */}
              <mesh position={[(cx + out * (sx / 2 + 6)) * MM, (cy - sy / 2 + 22) * MM, (cz - sz / 2 + 20) * MM]}>
                <sphereGeometry args={[4 * MM, 12, 12]} />
                <meshStandardMaterial {...METAL} />
              </mesh>
            </group>
          );
        })}
    </group>
  );
}

/**
 * Fém kávás fiókrendszer (pl. TANDEMBOX antaro, LEGRABOX) kávái a fiókfenék két oldalán,
 * a katalógus szerinti magassággal és a teljes névleges hosszon.
 */
export function DrawerBoxSides({ panels, sys }: { panels: Panel[]; sys: DrawerSystem }) {
  const h = sys.sideHeight ?? 80;
  const t = sys.sideThickness ?? 15;
  return (
    <group>
      {panels
        .filter((p) => p.role === 'drawer-bottom')
        .map((p) => {
          const [cx, cy, cz] = p.center;
          const [sx, sy, sz] = p.size;
          const nl = sz + sys.lengthDeduct;
          const y = cy - sy / 2 - 2 + h / 2;
          const z = cz + sz / 2 - nl / 2;
          return [-1, 1].map((dir) => (
            <group key={`${p.id}:${dir}`} position={[(cx + dir * (sx / 2 + t / 2 - 3)) * MM, y * MM, z * MM]}>
              <mesh>
                <boxGeometry args={[t * MM, h * MM, nl * MM]} />
                <meshStandardMaterial color="#e4e6e8" metalness={0.35} roughness={0.45} />
              </mesh>
              {/* takarósapka elöl */}
              <mesh position={[0, 0, (nl / 2 - 3) * MM]}>
                <boxGeometry args={[(t + 0.6) * MM, (h + 0.6) * MM, 6 * MM]} />
                <meshStandardMaterial {...DARK} />
              </mesh>
            </group>
          ));
        })}
    </group>
  );
}
