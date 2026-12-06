import type { Leg } from '../model/geometry';

const MM = 0.001;

/** Állítható szekrénylábak: henger egy szélesebb talppal. Kiemelve narancs (szabály előnézet). */
export function Legs({ legs, hot, dim }: { legs: Leg[]; hot?: boolean; dim?: boolean }) {
  const color = hot ? '#f08a4b' : '#3f3f46';
  return (
    <group>
      {legs.map((l, i) => (
        <group key={i} position={[l.x * MM, 0, l.z * MM]}>
          <mesh position={[0, (l.h / 2) * MM, 0]} castShadow>
            <cylinderGeometry args={[14 * MM, 16 * MM, l.h * MM, 20]} />
            <meshStandardMaterial color={color} roughness={0.5} metalness={0.3} transparent={dim} opacity={dim ? 0.2 : 1} depthWrite={!dim} />
          </mesh>
          <mesh position={[0, 4 * MM, 0]}>
            <cylinderGeometry args={[24 * MM, 26 * MM, 8 * MM, 24]} />
            <meshStandardMaterial color={color} roughness={0.6} transparent={dim} opacity={dim ? 0.2 : 1} depthWrite={!dim} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
