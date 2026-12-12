import { Edges, Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { materialById } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import type { Cabinet, Material, Panel } from '../model/types';
import { useStore } from '../store';
import { isShaped } from '../model/shape';
import { placement } from '../model/placement';
import { splitZone } from '../model/zones';
import { DimLine } from './DimLine';
import { usesAventos } from '../model/hardware';
import { DoorHinges, DrawerBoxSides, DrawerRunners, DrillMarks, Handle, ShelfSupports } from './HardwareView';
import { ResizeHandles, useMoveDrag } from './Interaction';
import { shapedPanelGeometry } from './shapeGeometry';
import { Legs } from './Legs';
import { panelTexture, useTextureImage } from './textures';

const MM = 0.001;
const OPEN_ANGLE = (100 * Math.PI) / 180;

interface Props {
  cab: Cabinet;
  materials: Material[];
}

export const CabinetView = memo(function CabinetView({ cab, materials }: Props) {
  const hardware = useStore((s) => s.hardware);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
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
  const showHardware = useStore((s) => s.showHardware);
  const placeTool = useStore((s) => s.placeTool);
  const openShapeEditor = useStore((s) => s.openShapeEditor);
  const edit = viewMode === 'edit';
  const style = edit ? renderStyle : 'solid';
  /** Robbantott nézet: minden lap a szekrény közepétől kifelé tolva. */
  const ex = (p: Panel): [number, number, number] =>
    exploded
      ? [(p.center[0] - cab.width / 2) * 0.45 * MM, (p.center[1] - cab.height / 2) * 0.45 * MM, (p.center[2] - cab.depth / 2) * 0.9 * MM]
      : [0, 0, 0];

  const moveDrag = useMoveDrag(cab);
  /** Dupla kattintás egy rekeszre: a rekesz frontjának (vagy első lapjának) lapalak-szerkesztője. */
  const openZoneShape = (zoneId: string) => {
    const p =
      geo.panels.find((x) => x.zoneId === zoneId && (x.role === 'door' || x.role === 'drawer-front')) ??
      geo.panels.find((x) => x.zoneId === zoneId);
    if (p) openShapeEditor(cab.id, p.key);
  };
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (!selected) selectCabinet(cab.id);
    moveDrag(e);
  };

  const onPanelClick = (e: ThreeEvent<MouseEvent>, p?: Panel) => {
    e.stopPropagation();
    if (e.delta > 4) return; // húzás vége, nem kattintás
    if (!selected) selectCabinet(cab.id);
    // Szekrény szerkesztőben dupla kattintás egy lapra: lapalak-szerkesztő.
    else if (e.detail >= 2 && cabinetMode && p) openShapeEditor(cab.id, p.key);
    // Dupla kattintás egy szekrényre: belépés a szekrény szerkesztőbe (mint a Polyboard-ban).
    else if (e.detail >= 2 && !cabinetMode) enterCabinet(cab.id);
  };

  const fronts = geo.panels.filter((p) => p.role === 'door' || p.role === 'drawer-front');
  const body = geo.panels.filter((p) => p.role !== 'door' && p.role !== 'drawer-front');
  const ftMat = materialById(materials, cab.materials.front);
  const aventos = usesAventos(hardware.find((h) => h.id === cab.hardware.hinge));
  const drawerSys = cab.hardware.slide ? hardware.find((h) => h.id === cab.hardware.slide)?.drawer : undefined;

  return (
    <group position={[cab.x * MM, (cab.y ?? 0) * MM, cab.z * MM]} rotation={[0, (-cab.rotation * Math.PI) / 180, 0]} name={`cab-${cab.id}`} onPointerDown={onDown}>
      {body.map((p) => (
        <group key={p.id} position={ex(p)}>
          {p.role.startsWith('drawer-') ? (
            <Sliding open={doorsOpen} distance={zoneDrawerTravel(cab)}>
              <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
            </Sliding>
          ) : (
            <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
          )}
        </group>
      ))}
      {drawerSys?.kind === 'box' && !exploded && (
        <Sliding open={doorsOpen} distance={zoneDrawerTravel(cab)}>
          <DrawerBoxSides panels={body} sys={drawerSys} />
        </Sliding>
      )}
      {!exploded && <Legs legs={geo.legs} />}
      {showHardware && !exploded && <ShelfSupports panels={body} supportId={cab.hardware.shelfSupport} />}
      {showHardware && !exploded && <DrillMarks cab={cab} panels={geo.panels} hardware={hardware} mats={materials} />}
      {showHardware && !exploded && cab.hardware.slide && (
        <Sliding open={doorsOpen} distance={zoneDrawerTravel(cab)}>
          <DrawerRunners panels={body} cab={cab} slideId={cab.hardware.slide} />
        </Sliding>
      )}
      {!frontsHidden &&
        fronts.map((p) => (
          <group key={p.id} position={ex(p)}>
            {p.role === 'drawer-front' ? (
              <Sliding open={doorsOpen} distance={zoneDrawerTravel(cab)}>
                <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
                {showHardware && cab.hardware.handle && <Handle panel={p} handleId={cab.hardware.handle} drilling={hardware.find((h) => h.id === cab.hardware.handle)?.drilling?.map((d) => ({ x: d.x, y: d.y }))} />}
              </Sliding>
            ) : (
              p.hinge === 'slide' ? (
                <SlideX open={doorsOpen} distance={(p.slide ?? 0) * MM}>
                  <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
                  {showHardware && cab.hardware.handle && <Handle panel={p} handleId={cab.hardware.handle} drilling={hardware.find((h) => h.id === cab.hardware.handle)?.drilling?.map((d) => ({ x: d.x, y: d.y }))} />}
                </SlideX>
              ) : (
                <Door panel={p} open={doorsOpen}>
                  <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} local />
                  {showHardware && cab.hardware.hinge && !(p.hinge === 'top' && aventos) && <DoorHinges panel={p} hingeId={cab.hardware.hinge} />}
                  {showHardware && cab.hardware.handle && <Handle panel={p} handleId={cab.hardware.handle} drilling={hardware.find((h) => h.id === cab.hardware.handle)?.drilling?.map((d) => ({ x: d.x, y: d.y }))} />}
                </Door>
              )
            )}
          </group>
        ))}

      {edit && selected && !exploded && (
        <ZoneOverlay
          cab={cab}
          zones={geo.zones}
          selectedZoneId={selectedZoneId}
          frontZ={cab.depth + ftMat.thickness + 2}
          t={materialById(materials, cab.materials.carcass).thickness}
          onZoneDblClick={openZoneShape}
        />
      )}

      {edit && (selected || showDims) && !exploded && <Dimensions cab={cab} />}
      {edit && selected && !exploded && <ResizeHandles cab={cab} frontZ={cab.depth + ftMat.thickness + 2} />}
      {edit && cabinetMode && showDims && !exploded && !placeTool && <ZoneDims zones={geo.zones} z={(cab.depth + ftMat.thickness + 4) * MM} />}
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
  const shaped = isShaped(panel.shape);
  const shapedGeo = useMemo(() => (shaped ? shapedPanelGeometry(panel) : null), [shaped, panel.shape, sx, sy, sz]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh position={pos} castShadow receiveShadow onClick={onClick} geometry={shapedGeo ?? undefined}>
      {!shapedGeo && <boxGeometry args={[sx * MM, sy * MM, sz * MM]} />}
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

type ZoneBoxes = ReturnType<typeof buildCabinet>['zones'];

function ZoneOverlay({
  cab,
  zones,
  selectedZoneId,
  frontZ,
  t,
  onZoneDblClick,
}: {
  cab: Cabinet;
  zones: ZoneBoxes;
  selectedZoneId: string | null;
  frontZ: number;
  t: number;
  onZoneDblClick?: (zoneId: string) => void;
}) {
  const selectZone = useStore((s) => s.selectZone);
  const updateZone = useStore((s) => s.updateZone);
  const placeTool = useStore((s) => s.placeTool);
  const cabinetMode = useStore((s) => s.editorMode === 'cabinet');
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const leaves = zones.filter((z) => z.leaf);
  const sel = zones.find((z) => z.zoneId === selectedZoneId);
  const hz = hover ? leaves.find((z) => z.zoneId === hover.id) : undefined;
  const tool = cabinetMode ? placeTool : null;
  const fz = frontZ + 3;

  const place = (z: ZoneBoxes[number], x: number, y: number) => {
    if (!tool) return;
    const pl = placement(z, tool, tool === 'h' ? y : x, t);
    updateZone(cab.id, z.zoneId, (zn) => {
      const sp = splitZone(zn, tool, 2);
      return { ...sp, split: { ...sp.split!, sizes: [pl.first, null] } };
    });
    selectZone(cab.id, z.zoneId);
  };

  return (
    <group>
      {leaves.map((z) => {
        const w = z.x1 - z.x0;
        const h = z.y1 - z.y0;
        if (w <= 0 || h <= 0) return null;
        const active = hover?.id === z.zoneId;
        const track = (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          const p = e.object.worldToLocal(e.point.clone());
          setHover({ id: z.zoneId, x: (z.x0 + z.x1) / 2 + p.x / MM, y: (z.y0 + z.y1) / 2 + p.y / MM });
        };
        return (
          <mesh
            key={z.zoneId}
            position={[((z.x0 + z.x1) / 2) * MM, ((z.y0 + z.y1) / 2) * MM, frontZ * MM]}
            onPointerOver={track}
            onPointerMove={track}
            onPointerOut={() => setHover((h0) => (h0?.id === z.zoneId ? null : h0))}
            onPointerDown={(e) => {
              if (tool) e.stopPropagation(); // berajzoláskor ne induljon mozgatás
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 4) return;
              if (tool) {
                const p = e.object.worldToLocal(e.point.clone());
                place(z, (z.x0 + z.x1) / 2 + p.x / MM, (z.y0 + z.y1) / 2 + p.y / MM);
              } else if (e.detail >= 2 && cabinetMode && onZoneDblClick) {
                // A rekesz fölötti sík fogja a kattintást, ezért itt nyitjuk a lapalak-szerkesztőt.
                onZoneDblClick(z.zoneId);
              } else selectZone(cab.id, z.zoneId);
            }}
          >
            <planeGeometry args={[w * MM, h * MM]} />
            <meshBasicMaterial color="#f97316" transparent opacity={active ? 0.22 : 0.0001} depthWrite={false} />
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
      {hz && hover && <HoverDims z={hz} tool={tool} at={tool === 'h' ? hover.y : hover.x} t={t} fz={fz} />}
    </group>
  );
}

/**
 * A rekesz fölé vitt egérnél a rekesz belméretei méretvonalakkal; polc/válaszfal
 * berajzolásakor a szellem-lap és a két új rész élőben frissülő mérete.
 */
function HoverDims({ z, tool, at, t, fz }: { z: ZoneBoxes[number]; tool: 'h' | 'v' | null; at: number; t: number; fz: number }) {
  const w = z.x1 - z.x0;
  const h = z.y1 - z.y0;
  const inset = Math.min(30, w / 6, h / 6);
  if (!tool) {
    return (
      <group>
        <DimLine a={[z.x0, z.y0 + inset, fz]} b={[z.x1, z.y0 + inset, fz]} tick={[0, 1, 0]} label={`${Math.round(w)}`} strong />
        <DimLine a={[z.x0 + inset, z.y0, fz]} b={[z.x0 + inset, z.y1, fz]} tick={[1, 0, 0]} label={`${Math.round(h)}`} strong />
        <Html position={[((z.x0 + z.x1) / 2) * MM, (z.y1 - inset) * MM, fz * MM]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]}>
          <div className="dim-hint">mélység {Math.round(z.depth)}</div>
        </Html>
      </group>
    );
  }
  const pl = placement(z, tool, at, t);
  const ghostColor = pl.centered ? '#16a34a' : '#c2410c';
  if (tool === 'h') {
    const x = z.x0 + Math.min(60, w / 4);
    return (
      <group>
        <mesh position={[((z.x0 + z.x1) / 2) * MM, pl.c * MM, (fz - z.depth / 2) * MM]} raycast={() => null}>
          <boxGeometry args={[w * MM, t * MM, z.depth * MM]} />
          <meshBasicMaterial color={ghostColor} transparent opacity={0.45} depthWrite={false} />
        </mesh>
        <DimLine a={[x, z.y0, fz]} b={[x, pl.c - t / 2, fz]} tick={[1, 0, 0]} label={`${pl.first}`} strong />
        <DimLine a={[x, pl.c + t / 2, fz]} b={[x, z.y1, fz]} tick={[1, 0, 0]} label={`${pl.second}`} strong />
        <DimLine a={[z.x0, pl.c + t / 2 + 25, fz]} b={[z.x1, pl.c + t / 2 + 25, fz]} tick={[0, 1, 0]} label={`${Math.round(w)}`} color="#64748b" />
        <Html position={[(z.x1 - 10) * MM, pl.c * MM, fz * MM]} style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]}>
          <div className="place-hint">{pl.centered ? 'Középre · ' : ''}Kattints: fix polc ide</div>
        </Html>
      </group>
    );
  }
  const y = z.y0 + Math.min(60, h / 4);
  return (
    <group>
      <mesh position={[pl.c * MM, ((z.y0 + z.y1) / 2) * MM, (fz - z.depth / 2) * MM]} raycast={() => null}>
        <boxGeometry args={[t * MM, h * MM, z.depth * MM]} />
        <meshBasicMaterial color={ghostColor} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <DimLine a={[z.x0, y, fz]} b={[pl.c - t / 2, y, fz]} tick={[0, 1, 0]} label={`${pl.first}`} strong />
      <DimLine a={[pl.c + t / 2, y, fz]} b={[z.x1, y, fz]} tick={[0, 1, 0]} label={`${pl.second}`} strong />
      <DimLine a={[pl.c + t / 2 + 25, z.y0, fz]} b={[pl.c + t / 2 + 25, z.y1, fz]} tick={[1, 0, 0]} label={`${Math.round(h)}`} color="#64748b" />
      <Html position={[pl.c * MM, (z.y1 - 10) * MM, fz * MM]} style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]}>
        <div className="place-hint">{pl.centered ? 'Középre · ' : ''}Kattints: válaszfal ide</div>
      </Html>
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

/**
 * Szekrény szerkesztőben a levélzónák belméretei a front előtt, és a polcok közötti
 * nettó (hasznos) belmagasságok – a bútorlapok vastagsága nélkül.
 */
function ZoneDims({ zones, z }: { zones: ReturnType<typeof buildCabinet>['zones']; z: number }) {
  return (
    <>
      {zones
        .filter((zn) => zn.leaf && zn.x1 - zn.x0 > 60 && zn.y1 - zn.y0 > 40)
        .map((zn) => {
          const cx = ((zn.x0 + zn.x1) / 2) * MM;
          const openings = zn.openings ?? [];
          return (
            <group key={zn.zoneId}>
              <Html position={[cx, (zn.y0 + 14) * MM, z]} center style={{ pointerEvents: 'none' }}>
                <div className="zone-dim">
                  {Math.round(zn.x1 - zn.x0)} × {Math.round(zn.y1 - zn.y0)}
                </div>
              </Html>
              {openings.length > 1 &&
                openings.map((o, i) => {
                  const clear = o.y1 - o.y0;
                  if (clear < 46 || zn.x1 - zn.x0 < 90) return null;
                  return (
                    <Html key={i} position={[cx, ((o.y0 + o.y1) / 2) * MM, z]} center style={{ pointerEvents: 'none' }}>
                      <div className="clear-dim" title="Nettó hasznos belmagasság a lapok között">
                        <b>{Math.round(clear)}</b>
                        <span>nettó</span>
                      </div>
                    </Html>
                  );
                })}
            </group>
          );
        })}
    </>
  );
}
