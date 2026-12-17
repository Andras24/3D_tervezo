import { handleLayout } from '../model/handle';
import { cabinetDrills, doorHingePositions, hingeCount, hingePositions } from '../model/hardware';
import { panelPlane } from '../model/shape';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { CUP_FROM_EDGE, hingeAt, type HingeMotion } from '../model/hingePath';
import type { HandlePlace, Cabinet, DrawerSystem, Hardware, LiftSystem, Material, Panel } from '../model/types';
import { BLUM3D, hasBlum3d } from '../model/blum3d';
import { CadSafe } from './BlumCad';
import { CadFit } from './BlumParts';

const MM = 0.001;
const METAL = { color: '#a3acb6', metalness: 0.75, roughness: 0.32 } as const;
const DARK = { color: '#5b636c', metalness: 0.6, roughness: 0.4 } as const;
const HOUSING = { color: '#3d4248', metalness: 0.35, roughness: 0.45 } as const;
const COVER = { color: '#d9dcdf', metalness: 0.1, roughness: 0.55 } as const;

export { hingePositions };

/** Fogantyúk a frontokon (ajtó/fiókelő külső oldalán). */
export function Handle({ panel, handleId, drilling, place }: { panel: Panel; handleId: string | null; drilling?: { x: number; y: number; d: number; depth: number }[]; place: HandlePlace }) {
  if (!handleId) return null;
  const [sx, sy, sz] = panel.size;
  const lay = handleLayout(panel, place, drilling);
  const zOut = sz / 2 + 12;
  return (
    <group position={[0, 0, zOut * MM]}>
      <mesh rotation={[0, 0, lay.vertical ? 0 : Math.PI / 2]} position={[(lay.u - sx / 2) * MM, (lay.v - sy / 2) * MM, 0]}>
        <cylinderGeometry args={[5 * MM, 5 * MM, lay.length * MM, 16]} />
        <meshStandardMaterial color="#c0c6ce" metalness={0.8} roughness={0.25} />
      </mesh>
      {lay.holes.map((h, i) => (
        <mesh key={i} position={[(h.u - sx / 2) * MM, (h.v - sy / 2) * MM, -6 * MM]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[4 * MM, 4 * MM, 12 * MM, 12]} />
          <meshStandardMaterial color="#a9b0b8" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Az ajtó pántjai az ajtó saját (helyi) koordinátáiban: a 35 mm-es pántfészek a belső
 * oldalon és a pántkar, ami a korpusz oldalához megy. Az ajtóval együtt nyílik.
 */
export function DoorHinges({ panel, hingeId, count }: { panel: Panel; hingeId: string | null; count?: number }) {
  if (!hingeId || panel.hinge === 'slide') return null;
  const [sx, sy, sz] = panel.size;
  const zIn = -sz / 2;
  const top = panel.hinge === 'top';
  const n = count ?? (top ? 2 : hingeCount(sy));
  if (n <= 0) return null;
  const along = doorHingePositions(panel, top ? sx : sy, n);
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
        // A frontok furatai (fogantyú, pántfészek) a frontokkal együtt mozgó vasalaton látszanak.
        if (!p || p.role === 'door' || p.role === 'drawer-front') return null;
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
  const railing = !!sys.railing;
  // Korlát (railing): vékony vízszintes rúd a káva tetején (ZRG…), nem tölti ki a hátfal magasságát.
  const railH = railing ? 12 : 0;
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
              {/* korlát (railing) a káva tetején */}
              {railing && (
                <group position={[0, (h / 2 + railH / 2 + 1) * MM, 0]}>
                  <mesh>
                    <boxGeometry args={[(t + 2) * MM, railH * MM, nl * MM]} />
                    <meshStandardMaterial color="#c8cdd3" metalness={0.55} roughness={0.35} transparent opacity={0.85} />
                  </mesh>
                  {/* korlát végek (rögzítők) */}
                  <mesh position={[0, 0, (nl / 2 - 4) * MM]}>
                    <boxGeometry args={[(t + 4) * MM, (railH + 2) * MM, 8 * MM]} />
                    <meshStandardMaterial {...DARK} />
                  </mesh>
                  <mesh position={[0, 0, (-nl / 2 + 4) * MM]}>
                    <boxGeometry args={[(t + 4) * MM, (railH + 2) * MM, 8 * MM]} />
                    <meshStandardMaterial {...DARK} />
                  </mesh>
                </group>
              )}
            </group>
          ));
        })}
    </group>
  );
}

function Box({ x0, x1, y0, y1, z0, z1, mat }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; mat: object }) {
  return (
    <mesh position={[((x0 + x1) / 2) * MM, ((y0 + y1) / 2) * MM, ((z0 + z1) / 2) * MM]} castShadow>
      <boxGeometry args={[Math.max(0.5, x1 - x0) * MM, Math.max(0.5, y1 - y0) * MM, Math.max(0.5, z1 - z0) * MM]} />
      <meshStandardMaterial {...mat} />
    </mesh>
  );
}



/** Az AVENTOS szerkezet háza a korpusz oldalán (méretarányos, típusonként eltérő). */
export const LIFT_HOUSING: Record<LiftSystem['system'], { l: number; h: number; w: number }> = {
  hf: { l: 250, h: 210, w: 26 },
  hs: { l: 270, h: 235, w: 26 },
  hl: { l: 255, h: 215, w: 26 },
  hk: { l: 180, h: 115, w: 32 },
  'hk-s': { l: 150, h: 95, w: 28 },
  'hk-xs': { l: 95, h: 70, w: 22 },
  hki: { l: 210, h: 120, w: 2 },
};

/**
 * Felnyíló szerkezetek a korpusz két oldalán, a felső elülső sarokban. A front oldali karokat a
 * `LiftArm` rajzolja (az a fronttal együtt mozog).
 */
export function LiftHousings({ cab, flaps, spec, t, frontZ, color }: { cab: Cabinet; flaps: Panel[]; spec: LiftSystem; t: number; frontZ: number; color?: string }) {
  const g = LIFT_HOUSING[spec.system];
  // A takarósapka a választott színben.
  const cover = color ? { ...COVER, color } : COVER;
  // Blum CAD ház: a változatok háza egyforma, az első cikkszám modelljét használjuk.
  // HK-XS-nél a CAD keret más (a szerkezet a karral együtt), ott a saját modell marad.
  const cadHousing = spec.system !== 'hk-xs' ? spec.variants.flatMap((v) => v.code.split(/\s*\+\s*/)).find((c) => hasBlum3d(c) && BLUM3D[c].m === 'l') : undefined;
  // HKi: a szerkezet az oldalfalba marva – a CAD x = 0 síkja az oldallap közepe.
  const inSide = spec.system === 'hki';
  return (
    <group>
      {flaps
        .filter((p) => p.lift !== 'hf-lower')
        .map((p) => {
          const top = p.center[1] + p.size[1] / 2;
          const yTop = Math.min(cab.height - t - 2, top - 10);
          const xl = Math.max(t, p.center[0] - p.size[0] / 2);
          const xr = Math.min(cab.width - t, p.center[0] + p.size[0] / 2);
          const z1 = frontZ - 22;
          return [
            [xl, xl + g.w],
            [xr - g.w, xr],
          ].map(([x0, x1], i) => {
            const proc = (
              <group>
                <Box x0={x0} x1={x1} y0={yTop - g.h} y1={yTop} z0={z1 - g.l} z1={z1} mat={spec.system === 'hki' ? DARK : HOUSING} />
                {spec.system !== 'hki' && <Box x0={i ? x0 - 1 : x1} x1={i ? x0 : x1 + 1} y0={yTop - g.h + 6} y1={yTop - 6} z0={z1 - g.l + 6} z1={z1 - 6} mat={cover} />}
              </group>
            );
            // Blum CAD ház (HF / HS / HL / HK top, HK-S, HKi): a jobb oldali elem a korpuszoldal belső síkjánál, a bal tükrözve;
            // felül a ház teteje, elöl a ház eleje a saját modell helyén (a kar továbbra is a saját modell).
            return cadHousing ? (
              <CadSafe key={`${p.id}-${i}`} fallback={proc}>
                <CadFit code={cadHousing} at={[inSide ? (i ? xr + t / 2 : xl - t / 2) : i ? xr : xl, yTop, z1]} anchor={[inSide ? 'mid' : 'max', 'max', 'max']} mirror={!i} tint={color ? { hex: color } : undefined} />
              </CadSafe>
            ) : (
              <group key={`${p.id}-${i}`}>{proc}</group>
            );
          });
        })}
    </group>
  );
}

/**
 * A felnyíló karja: a front belső oldalán lévő előlaprögzítőtől a korpuszon álló szerkezet
 * forgáspontjáig. A front helyi koordinátáiban van (a fronttal mozog), de a kar minden képkockán a
 * szerkezet felé fordul és nyúlik, így nyitott frontnál sem lóg a levegőben.
 * `cab`, `t`, `frontZ`: a szerkezet helyéhez (ugyanaz, mint a LiftHousings-nál).
 */
export function LiftArm({ panel, spec, cab, t, frontZ }: { panel: Panel; spec: LiftSystem; cab?: Cabinet; t?: number; frontZ?: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const tmp = useRef({ a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), z: new THREE.Vector3(0, 0, 1) });
  const g = LIFT_HOUSING[spec.system];
  const [sx, sy, sz] = panel.size;
  const [cx, cy, cz] = panel.center;
  const tc = t ?? 18;
  // A szerkezet (ház) két oldalon, a korpusz belső oldalán – mint a LiftHousings-ban.
  const top = cy + sy / 2;
  const yTop = Math.min((cab?.height ?? top + 10) - tc - 2, top - 10);
  const xl = Math.max(tc, cx - sx / 2);
  const xr = Math.min((cab?.width ?? cx + sx / 2) - tc, cx + sx / 2);
  const z1 = (frontZ ?? cz - sz / 2) - 22;
  // A kar forgáspontja a ház elülső felső részén (korpusz koordináták, mm).
  const pivots: [number, number, number][] = [
    [xl + g.w / 2, yTop - Math.min(40, g.h * 0.3), z1 - Math.min(40, g.l * 0.2)],
    [xr - g.w / 2, yTop - Math.min(40, g.h * 0.3), z1 - Math.min(40, g.l * 0.2)],
  ];
  // Rögzítési pont a front belső oldalán (front helyi koordináták, mm).
  const attach = (i: number): [number, number, number] => [pivots[i][0] - cx, sy / 2 - 45, -sz / 2 - 6];
  useFrame(() => {
    const T = tmp.current;
    refs.current.forEach((mesh, i) => {
      if (!mesh || !mesh.parent) return;
      // A korpusz csoportja (név: cab-…) – ebben a keretben van a szerkezet.
      let root: THREE.Object3D | null = mesh.parent;
      while (root && !root.name.startsWith('cab-')) root = root.parent;
      if (!root) return;
      const p = pivots[i];
      T.b.set(p[0] * MM, p[1] * MM, p[2] * MM).applyMatrix4(root.matrixWorld);
      T.m.copy(mesh.parent.matrixWorld).invert();
      T.b.applyMatrix4(T.m); // a forgáspont a front helyi keretében
      const at = attach(i);
      T.a.set(at[0] * MM, at[1] * MM, at[2] * MM);
      const len = T.b.distanceTo(T.a);
      mesh.position.copy(T.a).add(T.b).multiplyScalar(0.5);
      T.q.setFromUnitVectors(T.z, T.b.clone().sub(T.a).normalize());
      mesh.quaternion.copy(T.q);
      mesh.scale.set(1, 1, Math.max(0.001, len / MM));
    });
  });
  if (panel.lift === 'hf-lower') return null;
  return (
    <group>
      {[0, 1].map((i) => {
        const at = attach(i);
        return (
          <group key={i}>
            {/* előlaprögzítő a front belső oldalán */}
            <mesh position={[at[0] * MM, at[1] * MM, (-sz / 2 - 5) * MM]}>
              <boxGeometry args={[30 * MM, 60 * MM, 10 * MM]} />
              <meshStandardMaterial {...DARK} />
            </mesh>
            {/* kar a szerkezet forgáspontjáig (hossza és iránya képkockánként) */}
            <mesh ref={(m) => { refs.current[i] = m; }} position={[at[0] * MM, at[1] * MM, at[2] * MM]}>
              <boxGeometry args={[10 * MM, 16 * MM, 1 * MM]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** TIP-ON egység az ajtó nyitó oldalán (a korpuszon, nem mozog). */
export function TipOnUnits({ doors, t, color = '#9da3a9', code }: { doors: Panel[]; t: number; color?: string; /** TIP-ON cikkszám (Blum CAD modellhez, pl. 956.1004). */ code?: string }) {
  return (
    <group>
      {doors.map((d) => {
        const [cx, cy, cz] = d.center;
        const [sx, sy, sz] = d.size;
        const z = cz - sz / 2 - 40;
        let x: number;
        let y: number;
        if (d.hinge === 'top') {
          x = cx;
          y = cy - sy / 2 + t + 25;
        } else {
          x = d.hinge === 'left' ? cx + sx / 2 - t - 12 : cx - sx / 2 + t + 12;
          y = cy + sy / 2 - t - 40;
        }
        const proc = (
          <mesh key={d.id} position={[x * MM, y * MM, z * MM]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[10 * MM, 10 * MM, 76 * MM, 16]} />
            <meshStandardMaterial color={color} metalness={0.2} roughness={0.5} />
          </mesh>
        );
        if (!hasBlum3d(code)) return proc;
        // Blum CAD: a nyomócsap a front belső síkja előtt 1 mm-rel, a tengely a front felé (+z).
        return (
          <CadSafe key={d.id} fallback={proc}>
            <CadFit code={code} at={[x, y, cz - sz / 2 - 1]} anchor={['mid', 'mid', 'max']} tint={{ hex: color }} />
          </CadSafe>
        );
      })}
    </group>
  );
}

/**
 * Felnyíló front mozgása. Típusonként:
 *  – HK / HK-S / HK-XS / HKi és sima bukóajtó: a felső él körül felbillen;
 *  – HL: párhuzamosan felfelé emelkedik;
 *  – HS: felfelé és a korpusz fölé mozog, enyhén hátradőlve;
 *  – HF: a felső front a felső él körül fordul, az alsó középen visszahajlik (összecsukódik).
 * A gyerek a front helyi (középpont körüli) koordinátáiban rajzol.
 */
export function LiftFront({
  panel,
  upper,
  open,
  angle,
  motion,
  children,
}: {
  panel: Panel;
  /** HF alsó frontnál a felső front (a csukló helyéhez). */
  upper?: Panel;
  open: boolean;
  /** Nyitási szög fokban (billenő típusnál). */
  angle: number;
  /** Pántos billenő frontnál a pánt valós nyitási pályája (függőleges síkban). */
  motion?: HingeMotion;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const f = useRef(0);
  const [cx, cy, cz] = panel.center;
  const [, sy, sz] = panel.size;
  const kind = panel.lift;
  // Forgáspont: a front felső éle, a belső síkon.
  const px = cx;
  const py = cy + sy / 2;
  const pz = cz - sz / 2;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    f.current = THREE.MathUtils.damp(f.current, open ? 1 : 0, 6, dt);
    const k = f.current;
    let y = py;
    let z = pz;
    let rx = 0;
    if (kind === 'hl') {
      y += (sy + 40) * k;
      z += 12 * k;
    } else if (kind === 'hs') {
      y += (sy + 25) * k;
      z += 20 * k - Math.sin(k * Math.PI) * 30;
      rx = -0.22 * k;
    } else if (kind === 'hf-upper') {
      rx = -THREE.MathUtils.degToRad(82) * k;
    } else if (kind === 'hf-lower' && upper) {
      const a = THREE.MathUtils.degToRad(82) * k;
      const up = upper.center[1] + upper.size[1] / 2;
      const lu = up - py;
      // A csukló (a felső front alsó éle) a felső él körüli forgás után; az alsó front visszahajlik.
      y = up - lu * Math.cos(a);
      z = pz + lu * Math.sin(a);
      rx = a;
    } else if (motion) {
      // A pánt pályája a csésze közepe körül (22,5 mm-re a felső éltől), a csuklókarok eltolásával.
      const pose = hingeAt(motion, Math.min(angle, motion.max) * k);
      rx = -THREE.MathUtils.degToRad(pose.theta);
      y = py - CUP_FROM_EDGE + pose.du + CUP_FROM_EDGE * Math.cos(rx);
      z = pz + pose.dw + CUP_FROM_EDGE * Math.sin(rx);
    } else {
      rx = -THREE.MathUtils.degToRad(angle) * k;
    }
    g.position.set(px * MM, y * MM, z * MM);
    g.rotation.set(rx, 0, 0);
  });
  return (
    <group ref={ref} position={[px * MM, py * MM, pz * MM]}>
      <group position={[0, (-sy / 2) * MM, (sz / 2) * MM]}>{children}</group>
    </group>
  );
}
