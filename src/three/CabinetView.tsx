import { Edges, Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { materialById } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import type { Cabinet, Material, Panel } from '../model/types';
import { useStore } from '../store';
import { ResizeHandles, useMoveDrag } from './Interaction';
import { Legs } from './Legs';
import { panelTexture, useTextureImage } from './textures';

const MM = 0.001;
const OPEN_ANGLE = (100 * Math.PI) / 180;

interface Props {
  cab: Cabinet;
  materials: Material[];
}

export const CabinetView = memo(function CabinetView({ cab, materials }: Props) {
  const geo = useMemo(() => buildCabinet(cab, materials), [cab, materials]);
  const selected = useStore((s) => s.selectedCabinetId === cab.id);
  const selectedZoneId = useStore((s) => (s.selectedCabinetId === cab.id ? s.selectedZoneId : null));
  const viewMode = useStore((s) => s.viewMode);
  const frontsHidden = useStore((s) => s.frontsHidden);
  const doorsOpen = useStore((s) => s.doorsOpen);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const enterCabinet = useStore((s) => s.enterCabinet);
  const renderStyle = useStore((s) => s.renderStyle);
  const exploded = useStore((s) => s.exploded);
  const showDims = useStore((s) => s.showDims);
  const cabinetMode = useStore((s) => s.editorMode === 'cabinet');
  const edit = viewMode === 'edit';
  const style = edit ? renderStyle : 'solid';
  /** Robbantott nézet: minden lap a szekrény közepétől kifelé tolva. */
  const ex = (p: Panel): [number, number, number] =>
    exploded
      ? [(p.center[0] - cab.width / 2) * 0.45 * MM, (p.center[1] - cab.height / 2) * 0.45 * MM, (p.center[2] - cab.depth / 2) * 0.9 * MM]
      : [0, 0, 0];

  const moveDrag = useMoveDrag(cab);
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (!selected) selectCabinet(cab.id);
    moveDrag(e);
  };

  const onPanelClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return; // húzás vége, nem kattintás
    if (!selected) selectCabinet(cab.id);
    // Dupla kattintás egy szekrényre: belépés a szekrény szerkesztőbe (mint a Polyboard-ban).
    else if (e.detail >= 2 && !cabinetMode) enterCabinet(cab.id);
  };

  const fronts = geo.panels.filter((p) => p.role === 'door' || p.role === 'drawer-front');
  const body = geo.panels.filter((p) => p.role !== 'door' && p.role !== 'drawer-front');
  const ftMat = materialById(materials, cab.materials.front);

  return (
    <group position={[cab.x * MM, (cab.y ?? 0) * MM, cab.z * MM]} rotation={[0, (-cab.rotation * Math.PI) / 180, 0]} name={`cab-${cab.id}`} onPointerDown={onDown}>
      {body.map((p) => (
        <group key={p.id} position={ex(p)}>
          {p.role.startsWith('drawer-') ? (
            <Sliding open={doorsOpen} distance={zoneDrawerTravel(cab)}>
              <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={onPanelClick} />
            </Sliding>
          ) : (
            <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={onPanelClick} />
          )}
        </group>
      ))}
      {!exploded && <Legs legs={geo.legs} />}
      {!frontsHidden &&
        fronts.map((p) => (
          <group key={p.id} position={ex(p)}>
            {p.role === 'drawer-front' ? (
              <Sliding open={doorsOpen} distance={zoneDrawerTravel(cab)}>
                <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={onPanelClick} />
              </Sliding>
            ) : (
              p.hinge === 'slide' ? (
                <SlideX open={doorsOpen} distance={(p.slide ?? 0) * MM}>
                  <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={onPanelClick} />
                </SlideX>
              ) : (
                <Door panel={p} open={doorsOpen}>
                  <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={onPanelClick} local />
                </Door>
              )
            )}
          </group>
        ))}

      {edit && selected && !exploded && (
        <ZoneOverlay cab={cab} zones={geo.zones} selectedZoneId={selectedZoneId} frontZ={cab.depth + ftMat.thickness + 2} />
      )}

      {edit && (selected || showDims) && !exploded && <Dimensions cab={cab} />}
      {edit && selected && !exploded && <ResizeHandles cab={cab} frontZ={cab.depth + ftMat.thickness + 2} />}
      {edit && cabinetMode && showDims && !exploded && <ZoneDims zones={geo.zones} z={(cab.depth + ftMat.thickness + 4) * MM} />}
    </group>
  );
});

/** Fiókkihúzás mértéke (m): a fiók mélységének kb. kétharmada. */
function zoneDrawerTravel(cab: Cabinet): number {
  return Math.min(0.4, cab.depth * MM * 0.65);
}

function Sliding({ open, distance, children }: { open: boolean; distance: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const target = open ? distance : 0;
    ref.current.position.z = THREE.MathUtils.damp(ref.current.position.z, target, 8, dt);
  });
  return <group ref={ref}>{children}</group>;
}

/** Tolóajtó: nyitáskor oldalra csúszik. */
function SlideX({ open, distance, children }: { open: boolean; distance: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, open ? distance : 0, 6, dt);
  });
  return <group ref={ref}>{children}</group>;
}

/** Ajtó a pántja körül forgatva. A gyerek PanelMesh 'local' módban a forgáspont körül rajzol. */
function Door({ panel, open, children }: { panel: Panel; open: boolean; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const [cx, cy, cz] = panel.center;
  const [sx, sy, sz] = panel.size;
  let pivot: [number, number, number];
  let offset: [number, number, number];
  if (panel.hinge === 'right') {
    pivot = [cx + sx / 2, cy, cz - sz / 2];
    offset = [-sx / 2, 0, sz / 2];
  } else if (panel.hinge === 'top') {
    pivot = [cx, cy + sy / 2, cz - sz / 2];
    offset = [0, -sy / 2, sz / 2];
  } else {
    pivot = [cx - sx / 2, cy, cz - sz / 2];
    offset = [sx / 2, 0, sz / 2];
  }
  useFrame((_, dt) => {
    if (!ref.current) return;
    const target = open ? OPEN_ANGLE * (panel.hinge === 'top' ? 0.75 : 1) : 0;
    if (panel.hinge === 'top') {
      ref.current.rotation.x = THREE.MathUtils.damp(ref.current.rotation.x, -target, 7, dt);
    } else {
      const sign = panel.hinge === 'right' ? 1 : -1;
      ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, sign * target, 7, dt);
    }
  });
  return (
    <group ref={ref} position={[pivot[0] * MM, pivot[1] * MM, pivot[2] * MM]}>
      <group position={[offset[0] * MM, offset[1] * MM, offset[2] * MM]}>{children}</group>
    </group>
  );
}

const PanelMesh = memo(function PanelMesh({
  panel,
  materials,
  edit,
  style,
  highlight,
  onClick,
  local,
}: {
  panel: Panel;
  materials: Material[];
  edit: boolean;
  style: 'solid' | 'xray' | 'wire';
  highlight: boolean;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
  local?: boolean;
}) {
  const m = materialById(materials, panel.materialId);
  const [sx, sy, sz] = panel.size;
  const image = useTextureImage(m.texture === 'photo' ? m.textureUrl : null);
  const map = useMemo(() => panelTexture(m, panel.size, panel.id, image), [m, sx, sy, sz, panel.id, image]); // eslint-disable-line react-hooks/exhaustive-deps
  const pos: [number, number, number] = local ? [0, 0, 0] : [panel.center[0] * MM, panel.center[1] * MM, panel.center[2] * MM];
  return (
    <mesh position={pos} castShadow receiveShadow onClick={onClick}>
      <boxGeometry args={[sx * MM, sy * MM, sz * MM]} />
      <meshStandardMaterial
        key={style}
        map={style === 'wire' ? null : map}
        color={style === 'wire' ? '#ffffff' : undefined}
        transparent={style !== 'solid'}
        opacity={style === 'solid' ? 1 : style === 'xray' ? 0.35 : 0.04}
        depthWrite={style === 'solid'}
        roughness={m.texture === 'wood' ? 0.62 : 0.5}
        metalness={0}
      />
      {edit ? (
        <Edges
          key={`${highlight ? 'sel' : 'edit'}-${style}`}
          threshold={20}
          color={highlight ? '#c2410c' : style === 'wire' ? '#2f3a48' : '#3a3530'}
          lineWidth={highlight ? 1.4 : 1}
        />
      ) : (
        // Látványtervben finom sötét él, hogy a fugák és lapélek kirajzolódjanak.
        <Edges key="render" threshold={20} color="#2a2118" transparent opacity={0.4} />
      )}
    </mesh>
  );
});

function ZoneOverlay({
  cab,
  zones,
  selectedZoneId,
  frontZ,
}: {
  cab: Cabinet;
  zones: ReturnType<typeof buildCabinet>['zones'];
  selectedZoneId: string | null;
  frontZ: number;
}) {
  const selectZone = useStore((s) => s.selectZone);
  const [hover, setHover] = useState<string | null>(null);
  const leaves = zones.filter((z) => z.leaf);
  const sel = zones.find((z) => z.zoneId === selectedZoneId);
  return (
    <group>
      {leaves.map((z) => {
        const w = z.x1 - z.x0;
        const h = z.y1 - z.y0;
        if (w <= 0 || h <= 0) return null;
        const active = hover === z.zoneId;
        return (
          <mesh
            key={z.zoneId}
            position={[((z.x0 + z.x1) / 2) * MM, ((z.y0 + z.y1) / 2) * MM, frontZ * MM]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(z.zoneId);
            }}
            onPointerOut={() => setHover((h0) => (h0 === z.zoneId ? null : h0))}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 4) return;
              selectZone(cab.id, z.zoneId);
            }}
          >
            <planeGeometry args={[w * MM, h * MM]} />
            <meshBasicMaterial color="#f97316" transparent opacity={active ? 0.18 : 0.0001} depthWrite={false} />
          </mesh>
        );
      })}
      {sel && (
        <mesh position={[((sel.x0 + sel.x1) / 2) * MM, ((sel.y0 + sel.y1) / 2) * MM, (frontZ + 1) * MM]} raycast={() => null}>
          <planeGeometry args={[(sel.x1 - sel.x0) * MM, (sel.y1 - sel.y0) * MM]} />
          <meshBasicMaterial color="#f97316" transparent opacity={0.28} depthWrite={false} />
          <Edges color="#c2410c" />
        </mesh>
      )}
    </group>
  );
}

function Dimensions({ cab }: { cab: Cabinet }) {
  const style: React.CSSProperties = { pointerEvents: 'none' };
  return (
    <>
      <Html position={[(cab.width / 2) * MM, (cab.height + 60) * MM, cab.depth * MM]} center style={style}>
        <div className="dim-label">{cab.width}</div>
      </Html>
      <Html position={[(cab.width + 70) * MM, (cab.height / 2) * MM, cab.depth * MM]} center style={style}>
        <div className="dim-label">{cab.height}</div>
      </Html>
      <Html position={[(cab.width + 70) * MM, 20 * MM, (cab.depth / 2) * MM]} center style={style}>
        <div className="dim-label muted">{cab.depth}</div>
      </Html>
    </>
  );
}

/** Szekrény szerkesztőben a levélzónák belméretei a front előtt. */
function ZoneDims({ zones, z }: { zones: ReturnType<typeof buildCabinet>['zones']; z: number }) {
  return (
    <>
      {zones
        .filter((zn) => zn.leaf && zn.x1 - zn.x0 > 60 && zn.y1 - zn.y0 > 40)
        .map((zn) => (
          <Html key={zn.zoneId} position={[((zn.x0 + zn.x1) / 2) * MM, ((zn.y0 + zn.y1) / 2) * MM, z]} center style={{ pointerEvents: 'none' }}>
            <div className="zone-dim">
              {Math.round(zn.x1 - zn.x0)} × {Math.round(zn.y1 - zn.y0)}
            </div>
          </Html>
        ))}
    </>
  );
}
