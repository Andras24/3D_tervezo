import { handlePlaceFor } from '../model/handle';
import { SEC } from '../ui/settingsMap';
import { Edges, Html } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { materialById } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import type { Cabinet, Material, Panel } from '../model/types';
import { useStore } from '../store';
import { isShaped } from '../model/shape';
import { placement } from '../model/placement';
import { collectZoneIds, findZone, splitZone } from '../model/zones';
import { DimLine } from './DimLine';
import { doorHingeCount, frontHasHandle, innerHandleOf } from '../model/hardware';
import { effectiveChoice } from '../model/hwChoice';
import { DrawerRunners, DrillMarks, Handle, LiftArm, LiftFront, LiftHousings, ShelfSupports, TipOnUnits } from './HardwareView';
import { AccessoryModels, DrawerInserts, DrawerSides, drawerMetalMaterial, HingeSet, MotionUnits, PocketDoor, PocketHousings, UnderRails, type HingePart } from './BlumParts';
import { DoorSwing, type DoorSwingState } from './BlumCad';
import { CUP_FROM_EDGE, hingeAt, hingeClearAngle, hingeMotion, type HingeMotion } from '../model/hingePath';
import { choiceColor } from '../model/blumColors';
import { doorMaxAngle, drawerMaxTravel } from '../model/swing';
import { drawerGallery } from '../model/drawerGallery';
import type { AccessoryModel, Hardware, HardwareChoice } from '../model/types';
import { MoveHandle, ResizeHandles, useMoveDrag, useRay } from './Interaction';
import { listShelves, MIN_GAP, moveShelf, sameShelf, type ShelfItem, type ShelfRef } from '../model/shelfEdit';
import { shapedPanelGeometry } from './shapeGeometry';
import { Legs } from './Legs';
import { panelTexture, useTextureImage } from './textures';

const MM = 0.001;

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
  const openParts = useStore((s) => s.openParts);
  const focusFront = useStore((s) => (s.focusFront?.startsWith(cab.id + '|') ? s.focusFront : null));
  const toggleOpenPart = useStore((s) => s.toggleOpenPart);
  const setFocusFront = useStore((s) => s.setFocusFront);
  const room = useStore((s) => s.project.room);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const enterCabinet = useStore((s) => s.enterCabinet);
  const renderStyle = useStore((s) => s.renderStyle);
  const exploded = useStore((s) => s.exploded);
  const showDims = useStore((s) => s.showDims);
  const cabinetMode = useStore((s) => s.editorMode === 'cabinet');
  const showHardware = useStore((s) => s.showHardware);
  const placeTool = useStore((s) => s.placeTool);
  const openShapeEditor = useStore((s) => s.openShapeEditor);
  const edgeHover = useStore((s) => (s.edgeHover?.cabinetId === cab.id ? s.edgeHover.keys : null));
  const roleHover = useStore((s) => (s.roleHover?.cabinetId === cab.id ? s.roleHover : null));
  const roleHits = useMemo(() => {
    if (!roleHover) return [];
    const zone = roleHover.zoneId ? findZone(cab.root, roleHover.zoneId) : null;
    const ids = zone ? new Set(collectZoneIds(zone)) : null;
    return geo.panels.filter((p) => roleHover.roles.includes(p.role) && (!ids || (p.zoneId && ids.has(p.zoneId))));
  }, [roleHover, geo, cab.root]);
  const edit = viewMode === 'edit';
  const style = edit ? renderStyle : 'solid';
  const hwXray = useStore((s) => s.hwXray);
  // Áttetsző frontok: a pántok, felnyílók, fiókok csukott ajtónál is látszanak (kijelölt szekrénynél vagy mindnél).
  const frontStyle = edit && showHardware && style === 'solid' && (hwXray === 'all' || (hwXray === 'selected' && selected)) ? 'xray' : style;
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
    // Mozgatás csak Shift-tel (vagy a ✥ fogantyúval): a nézet forgatása ne tolja el a szekrényt.
    if (e.shiftKey) moveDrag(e);
  };

  const onPanelClick = (e: ThreeEvent<MouseEvent>, p?: Panel) => {
    e.stopPropagation();
    if (e.delta > 4) return; // húzás vége, nem kattintás
    // Frontra kattintva azon megjelenik a nyitógomb.
    if (p && (p.role === 'door' || p.role === 'drawer-front') && e.detail < 2) setFocusFront(`${cab.id}|${partKey(p)}`);
    if (!selected) selectCabinet(cab.id);
    else if (p && e.detail < 2) {
      // Már kijelölt szekrény lapjára kattintva a hozzá tartozó beállítás kinyílik a tulajdonságoknál.
      const t = sectionForRole(p.role, cabinetMode);
      if (t) useStore.getState().focusSection(t);
    }
    // Szekrény szerkesztőben dupla kattintás egy lapra: lapalak-szerkesztő.
    else if (e.detail >= 2 && cabinetMode && p) openShapeEditor(cab.id, p.key);
    // Dupla kattintás egy szekrényre: belépés a szekrény szerkesztőbe (mint a Polyboard-ban).
    else if (e.detail >= 2 && !cabinetMode && useStore.getState().uiMode === 'expert') enterCabinet(cab.id);
  };

  const fronts = geo.panels.filter((p) => p.role === 'door' || p.role === 'drawer-front');
  const body = geo.panels.filter((p) => p.role !== 'door' && p.role !== 'drawer-front');
  const ftMat = materialById(materials, cab.materials.front);
  const byId = useMemo(() => new Map(hardware.map((h) => [h.id, h])), [hardware]);
  const hw = (id: string | null | undefined): Hardware | undefined => (id ? byId.get(id) : undefined);
  // Rekeszenként eltérő vasalat: minden lap a saját rekeszében érvényes választást kapja.
  const choiceCache = new Map<string, HardwareChoice>();
  const chOf = (p: Panel): HardwareChoice => {
    const k = p.zoneId ?? '';
    if (!choiceCache.has(k)) choiceCache.set(k, effectiveChoice(cab, p.zoneId));
    return choiceCache.get(k)!;
  };
  /** Lapok csoportosítva a rekeszben érvényes választás egy kulcsa szerint. */
  const groupBy = (ps: Panel[], key: keyof Omit<HardwareChoice, 'extras'>) => {
    const m = new Map<string, Panel[]>();
    for (const p of ps) {
      const id = chOf(p)[key];
      if (!id) continue;
      m.set(id, [...(m.get(id) ?? []), p]);
    }
    return [...m.entries()].map(([id, list]) => ({ id, h: hw(id), panels: list }));
  };
  const liftOf = (p: Panel) => hw(chOf(p).lift)?.lift;
  const motionOf = (p: Panel) => hw(chOf(p).motion)?.motion;
  const pocketOf = (p: Panel) => hw(chOf(p).pocket)?.pocket;
  const flaps = fronts.filter((p) => p.role === 'door' && p.hinge === 'top');
  const tCarcass = materialById(materials, cab.materials.carcass).thickness;
  const drawerParts = body.filter((p) => p.role.startsWith('drawer-'));
  const drawerGroups = groupBy(drawerParts, 'slide');
  const insertGroups = groupBy(drawerParts.filter((p) => p.role === 'drawer-bottom'), 'insert');
  const liftGroups = groupBy(flaps, 'lift');
  const swingDoors = fronts.filter((p) => p.role === 'door' && p.hinge !== 'slide' && p.hinge !== 'top');
  const pocketGroups = groupBy(swingDoors, 'pocket');
  const motionGroups = groupBy([...fronts, ...drawerParts.filter((p) => p.role === 'drawer-bottom')], 'motion');
  // TIP-ON egység a korpuszon: az ajtók nyitó oldalán, felnyílónál a front alsó élénél.
  const tipDoors = fronts.filter((p) => {
    const m = motionOf(p);
    if (m?.system !== 'tip-on' || p.role !== 'door' || p.lift === 'hf-upper') return false;
    return p.hinge === 'top' ? !!liftOf(p) && m.appliesTo.includes('lift') : p.hinge !== 'slide' && m.appliesTo.includes('door') && !pocketOf(p);
  });
  // A pánt valós nyitási pályája (CAD-ből), a névleges nyitásszöggel (pl. 110°, 155°, 170°).
  const hingeMotionOf = (p: Panel) => hingeMotion(hw(chOf(p).hinge) ?? { code: '', name: 'Pánt 110°' });
  // A nézet legfeljebb addig nyit, amíg az ajtó nem ér a korpuszoldalba (110°-os pánt, vastag ajtó).
  const doorOpenAngle = (p: Panel) => {
    const m = hingeMotionOf(p);
    const clear = hingeClearAngle(m, tCarcass, p.size[2], cab.construction.frontMount === 'inset');
    return clear >= m.max * 0.8 ? clear : m.max;
  };
  const handleOf = (p: Panel) => {
    const ch = chOf(p);
    if (!showHardware || !ch.handle || !frontHasHandle(p, liftOf(p), motionOf(p), pocketOf(p), innerHandleOf(cab, p))) return null;
    return <Handle panel={p} handleId={ch.handle} drilling={hw(ch.handle)?.drilling} place={handlePlaceFor(cab, p)} />;
  };
  const hingesOf = (p: Panel, part: HingePart = 'door') => {
    const id = chOf(p).hinge;
    if (!showHardware || !id) return null;
    // Ha a választott pánt már nincs a könyvtárban (régi terv), egy általános pántot rajzolunk.
    const h = hw(id) ?? { id, name: 'Pánt 110°', category: 'hinge' as const, unit: 'db' };
    return <HingeSet panel={p} hinge={h} count={doorHingeCount(p, liftOf(p), pocketOf(p))} part={part} color={choiceColor(hw(id), chOf(p), 'hinge')} />;
  };
  // Egyenkénti nyitás: ajtónál a lap, fióknál a fiók közös kulcsa, HF felnyílónál a rekesz.
  const isOpenSelf = (p: Panel) => doorsOpen || openParts.includes(`${cab.id}|${partKey(p)}`);
  // Belső fiók: az ajtó (bukó-, tolóajtó) mögött; ha egyedül nyitjuk ki, az ajtaja is kinyílik.
  const innerFronts = fronts.filter((f) => f.inner);
  const covers = (door: Panel, f: Panel) =>
    (door.role === 'door' || (door.role === 'drawer-front' && !door.inner)) && Math.abs(f.center[0] - door.center[0]) < door.size[0] / 2 && Math.abs(f.center[1] - door.center[1]) < door.size[1] / 2 && door.center[2] > f.center[2];
  const innerBehind = (door: Panel) => innerFronts.filter((f) => covers(door, f));
  // A takaró front: ajtónál maga a lap, külső fióknál a fiók elője (a doboz lapjai a közös kulccsal).
  const coverOf = (p: Panel): Panel | undefined =>
    p.role === 'door' ? p : p.inner ? undefined : p.role === 'drawer-front' ? p : p.drawer ? fronts.find((f) => f.role === 'drawer-front' && !f.inner && f.drawer === p.drawer) : undefined;
  const isOpen = (p: Panel) => {
    if (isOpenSelf(p)) return true;
    const c = coverOf(p);
    return !!c && (isOpenSelf(c) || innerBehind(c).some((f) => openParts.includes(`${cab.id}|${partKey(f)}`)));
  };
  /** Belső fiók csak az ajtó (fiók) után indul, csukáskor az ajtó / a külső fiók vár rá (s). */
  const slideDelay = (p: Panel) => (p.inner ? INNER_DELAY : 0);
  const doorCloseDelay = (p: Panel) => (innerBehind(p).length ? INNER_DELAY : 0);
  const slideCloseDelay = (p: Panel) => {
    const c = coverOf(p);
    return c && c.role === 'drawer-front' && innerBehind(c).length ? INNER_DELAY : 0;
  };
  // Fiókonként a kihúzás a falig (a fiókelő nem mehet át a falon).
  const travelBy = new Map<string, number>();
  const travelOf = (p: Panel) => {
    const k = p.drawer ?? '';
    if (!travelBy.has(k)) {
      const front = fronts.find((f) => f.role === 'drawer-front' && f.drawer === p.drawer);
      travelBy.set(k, front ? drawerMaxTravel(cab, front, travel / MM, room) * MM : travel);
    }
    return travelBy.get(k)!;
  };
  /** Csoport fiókonként (egyenkénti nyitáshoz). */
  const byDrawer = (list: Panel[]) => {
    const m = new Map<string, Panel[]>();
    for (const p of list) m.set(p.drawer ?? p.id, [...(m.get(p.drawer ?? p.id) ?? []), p]);
    return [...m.entries()];
  };
  const accessoryModels = cab.hardware.extras.map((e) => hw(e.hardwareId)?.model).filter((m): m is AccessoryModel => !!m);
  const travel = zoneDrawerTravel(cab);

  return (
    <group position={[cab.x * MM, (cab.y ?? 0) * MM, cab.z * MM]} rotation={[0, (-cab.rotation * Math.PI) / 180, 0]} name={`cab-${cab.id}`} onPointerDown={onDown}>
      {body.map((p) => (
        <group key={p.id} position={ex(p)}>
          {p.role.startsWith('drawer-') ? (
            <Sliding open={isOpen(p)} distance={travelOf(p)} delay={slideDelay(p)} closeDelay={slideCloseDelay(p)}>
              <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
            </Sliding>
          ) : (
            <PanelMesh panel={p} materials={materials} edit={edit} style={style} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
          )}
        </group>
      ))}
      {!exploded &&
        drawerGroups.map((g) =>
          g.h?.drawer ? (
            g.h.drawer.kind === 'box' ? (
              <group key={`ds-${g.id}`}>
                {/* A korpuszsín a korpuszban marad, csak a káva (a fiókkal) húzódik ki. */}
                {byDrawer(g.panels).map(([k, ps]) => (
                  <Sliding key={k} open={isOpen(ps[0])} distance={travelOf(ps[0])} delay={slideDelay(ps[0])} closeDelay={slideCloseDelay(ps[0])}>
                    <DrawerSides panels={ps} sys={g.h!.drawer!} color={choiceColor(g.h, chOf(ps[0]), 'slide')} gallery={drawerGallery(g.h!.drawer, chOf(ps[0]))} part="side" holder={fronts.find((f) => f.metal && f.drawer === k)?.metal?.holder} />
                  </Sliding>
                ))}
                <DrawerSides panels={g.panels} sys={g.h.drawer} part="runner" />
              </group>
            ) : (
              showHardware && <UnderRails key={`ds-${g.id}`} panels={g.panels} sys={g.h.drawer} />
            )
          ) : null,
        )}
      {!exploded &&
        insertGroups.map((g) =>
          g.h?.insert ? (
            <group key={`in-${g.id}`}>
              {byDrawer(g.panels).map(([k, ps]) => (
                <Sliding key={k} open={isOpen(ps[0])} distance={travelOf(ps[0])} delay={slideDelay(ps[0])} closeDelay={slideCloseDelay(ps[0])}>
                  <DrawerInserts panels={ps} insert={g.h!} sys={hw(chOf(ps[0]).slide)?.drawer} kb={cab.width} />
                </Sliding>
              ))}
            </group>
          ) : null,
        )}
      {!exploded && <Legs legs={geo.legs} />}
      {showHardware && !exploded && <ShelfSupports panels={body} supportId={cab.hardware.shelfSupport} />}
      {showHardware &&
        !exploded &&
        liftGroups.map((g) =>
          g.h?.lift ? <LiftHousings key={`lh-${g.id}`} cab={cab} flaps={g.panels} spec={g.h.lift} color={choiceColor(g.h, chOf(g.panels[0]), 'lift')?.hex} t={tCarcass} frontZ={cab.construction.frontMount === 'inset' ? cab.depth - ftMat.thickness : cab.depth} /> : null,
        )}
      {showHardware &&
        !exploded &&
        motionGroups.map((g) =>
          g.h?.motion ? (
            <MotionUnits
              key={`mu-${g.id}`}
              cab={cab}
              motion={g.h.motion}
              code={g.h.code}
              color={choiceColor(g.h, chOf(g.panels[0]), 'motion')?.hex}
              doors={g.panels.filter((p) => p.role === 'door' && p.hinge !== 'slide' && p.hinge !== 'top')}
              drawerBottoms={g.panels.filter((p) => p.role === 'drawer-bottom')}
              flaps={g.panels.filter((p) => p.role === 'door' && p.hinge === 'top')}
              t={tCarcass}
            />
          ) : null,
        )}
      {!exploded && pocketGroups.map((g) => (g.h?.pocket ? <PocketHousings key={`pk-${g.id}`} cab={cab} pocket={g.h.pocket} doors={g.panels} t={tCarcass} /> : null))}
      {showHardware && !exploded && accessoryModels.length > 0 && (
        <AccessoryModels cab={cab} models={accessoryModels} t={tCarcass} open={doorsOpen} drawerFronts={fronts.filter((p) => p.role === 'drawer-front')} />
      )}
      {showHardware && !exploded && tipDoors.length > 0 && <TipOnUnits doors={tipDoors} t={tCarcass} color={choiceColor(hw(chOf(tipDoors[0]).motion), chOf(tipDoors[0]), 'motion')?.hex} code={hw(chOf(tipDoors[0]).motion)?.code} />}
      {showHardware && !exploded && <DrillMarks cab={cab} panels={geo.panels} hardware={hardware} mats={materials} />}
      {showHardware &&
        !exploded &&
        drawerGroups
          .filter((g) => !g.h?.drawer)
          .map((g) => (
            <group key={`dr-${g.id}`}>
              {byDrawer(g.panels).map(([k, ps]) => (
                <Sliding key={k} open={isOpen(ps[0])} distance={travelOf(ps[0])} delay={slideDelay(ps[0])} closeDelay={slideCloseDelay(ps[0])}>
                  <DrawerRunners panels={ps} cab={cab} slideId={g.id} />
                </Sliding>
              ))}
            </group>
          ))}
      {fronts
        // A belső fiók elője a korpuszon belül van: elrejtett frontoknál is látszik.
        .filter((p) => !frontsHidden || p.inner)
        .map((p) => (
          <group key={p.id} position={ex(p)}>
            {p.role === 'drawer-front' ? (
              <Sliding open={isOpen(p)} distance={travelOf(p)} delay={slideDelay(p)} closeDelay={slideCloseDelay(p)}>
                <PanelMesh panel={p} materials={materials} edit={edit} style={p.inner ? style : frontStyle} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} metal={p.metal ? drawerMetalMaterial(hw(chOf(p).slide)?.drawer, choiceColor(hw(chOf(p).slide), chOf(p), 'slide')) : undefined} />
                <group position={[p.center[0] * MM, p.center[1] * MM, p.center[2] * MM]}>{handleOf(p)}</group>
              </Sliding>
            ) : (
              p.hinge === 'slide' ? (
                <SlideX open={isOpen(p)} distance={(p.slide ?? 0) * MM} closeDelay={doorCloseDelay(p)}>
                  <PanelMesh panel={p} materials={materials} edit={edit} style={frontStyle} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} />
                  <group position={[p.center[0] * MM, p.center[1] * MM, p.center[2] * MM]}>{handleOf(p)}</group>
                </SlideX>
              ) : p.hinge === 'top' ? (
                <DelayedLift
                  panel={p}
                  open={isOpen(p)}
                  closeDelay={doorCloseDelay(p)}
                  angle={liftOf(p)?.angle || 75}
                  motion={chOf(p).hinge && doorHingeCount(p, liftOf(p), pocketOf(p)) > 0 ? hingeMotionOf(p) : undefined}
                  upper={p.lift === 'hf-lower' ? flaps.find((q) => q.lift === 'hf-upper' && q.zoneId === p.zoneId) : undefined}
                >
                  <PanelMesh panel={p} materials={materials} edit={edit} style={frontStyle} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} local />
                  {showHardware && liftOf(p) && <LiftArm panel={p} spec={liftOf(p)!} cab={cab} t={tCarcass} frontZ={cab.construction.frontMount === 'inset' ? cab.depth - ftMat.thickness : cab.depth} />}
                  {hingesOf(p, 'all')}
                  {handleOf(p)}
                </DelayedLift>
              ) : (
                pocketOf(p) ? (
                  <PocketDoor panel={p} open={isOpen(p)} travel={Math.max(0, cab.depth - 90)} shift={(pocketOf(p)?.pocketWidth ?? 100) / 2 + (cab.construction.frontMount === 'inset' ? 0 : tCarcass)}>
                    <PanelMesh panel={p} materials={materials} edit={edit} style={frontStyle} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} local />
                    {handleOf(p)}
                  </PocketDoor>
                ) : (
                  <>
                  {/* A pántkar és a szerelőtalp a korpuszon marad, a csésze az ajtóval nyílik. */}
                  <group position={[p.center[0] * MM, p.center[1] * MM, p.center[2] * MM]}>{hingesOf(p, 'carcass')}</group>
                  <Door panel={p} open={isOpen(p)} closeDelay={doorCloseDelay(p)} angle={doorMaxAngle(cab, p, doorOpenAngle(p), room, hingeMotionOf(p))} motion={hingeMotionOf(p)}>
                    <PanelMesh panel={p} materials={materials} edit={edit} style={frontStyle} highlight={selected && !cabinetMode} onClick={(e) => onPanelClick(e, p)} local />
                    {hingesOf(p)}
                    {handleOf(p)}
                  </Door>
                  </>
                )
              )
            )}
          </group>
        ))}

      {selected && !exploded && !frontsHidden && focusFront && !doorsOpen && (() => {
        // Nyitógomb a rákattintott fronton: csak ezt az ajtót / fiókot nyitja vagy csukja.
        const f = fronts.find((q) => `${cab.id}|${partKey(q)}` === focusFront);
        if (!f || f.hinge === 'slide' && !f.slide) return null;
        const open = isOpen(f);
        const what = f.role === 'drawer-front' ? (f.inner ? 'belső fiók' : 'fiók') : f.hinge === 'top' ? 'felnyíló' : 'ajtó';
        return (
          <Html position={[f.center[0] * MM, f.center[1] * MM, (f.center[2] + f.size[2] / 2 + 15) * MM]} center zIndexRange={[20, 0]}>
            <button
              className={`open-btn ${open ? 'on' : ''}`}
              title={open ? `A ${what} becsukása` : `Csak ez a ${what} nyíljon ki`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                // Ajtó (fiók) csukása: a mögötte nyitva hagyott belső fiókok is becsukódnak.
                if (open && (f.role === 'door' || (f.role === 'drawer-front' && !f.inner && innerBehind(f).length))) {
                  for (const q of innerBehind(f)) {
                    const k = `${cab.id}|${partKey(q)}`;
                    if (openParts.includes(k)) toggleOpenPart(k);
                  }
                  if (openParts.includes(focusFront)) toggleOpenPart(focusFront);
                  return;
                }
                toggleOpenPart(focusFront);
              }}
            >
              {open ? '⤺ Becsuk' : f.role === 'drawer-front' ? '⇲ Kihúz' : '⤻ Kinyit'}
            </button>
          </Html>
        );
      })()}
      {edit && selected && !exploded && (
        <ZoneOverlay
          cab={cab}
          zones={geo.zones}
          selectedZoneId={selectedZoneId}
          frontZ={cab.depth + ftMat.thickness + 2}
          t={materialById(materials, cab.materials.carcass).thickness}
          onZoneDblClick={openZoneShape}
          onPick={(x, y) => {
            // Először a látható frontok; a belső fiók csak akkor, ha az ajtaja nyitva van.
            const hit = (q: Panel) => Math.abs(x - q.center[0]) <= q.size[0] / 2 && Math.abs(y - q.center[1]) <= q.size[1] / 2;
            const openDoorOver = (q: Panel) => fronts.some((d) => covers(d, q) && isOpen(d));
            const f = fronts.find((q) => hit(q) && q.inner && openDoorOver(q)) ?? fronts.find((q) => hit(q) && !q.inner) ?? fronts.find((q) => hit(q));
            setFocusFront(f ? `${cab.id}|${partKey(f)}` : null);
            // A frontra kattintva a tulajdonságoknál a „Front” beállítás nyílik ki és villan fel.
            if (f) useStore.getState().focusSection(SEC.front);
          }}
        />
      )}

      {edit && (selected || showDims) && !exploded && <Dimensions cab={cab} />}
      {edit && selected && !exploded && <ResizeHandles cab={cab} frontZ={cab.depth + ftMat.thickness + 2} />}
      {edit && selected && !exploded && !cabinetMode && <MoveHandle cab={cab} frontZ={cab.depth + ftMat.thickness + 2} />}
      {edit && cabinetMode && showDims && !exploded && !placeTool && <ZoneDims zones={geo.zones} z={(cab.depth + ftMat.thickness + 4) * MM} />}
      {roleHits.map((p) => (
        <RoleHighlight key={`rh-${p.id}`} panel={p} offset={ex(p)} />
      ))}
      {edgeHover &&
        geo.panels
          .filter((p) => edgeHover.includes(p.key))
          .map((p) => <EdgeHighlight key={`eh-${p.id}`} panel={p} offset={ex(p)} />)}
    </group>
  );
});

/** Fiókkihúzás mértéke (m): a fiók mélységének kb. kétharmada. */
/** Az egyenkénti nyitás kulcsa: fióknál a fiók, HF felnyílónál a rekesz, egyébként a lap. */
function partKey(p: Panel): string {
  return p.drawer ?? (p.lift === 'hf-upper' || p.lift === 'hf-lower' ? `hf:${p.zoneId}` : p.id);
}

function zoneDrawerTravel(cab: Cabinet): number {
  return Math.min(0.4, cab.depth * MM * 0.65);
}

/** Belső fióknál ennyi idő (s) a késleltetés: nyitáskor előbb az ajtó, csukáskor előbb a fiók. */
const INNER_DELAY = 0.35;

/** Késleltetett érték: nyitáskor `onDelay`, csukáskor `offDelay` másodperc múlva vált. */
function useDelayed(v: boolean, onDelay: number, offDelay: number): boolean {
  const [d, setD] = useState(v);
  useEffect(() => {
    const ms = (v ? onDelay : offDelay) * 1000;
    if (ms <= 0) {
      setD(v);
      return;
    }
    const tm = setTimeout(() => setD(v), ms);
    return () => clearTimeout(tm);
  }, [v, onDelay, offDelay]);
  return d;
}

/** Felnyíló, amely csukáskor megvárja a mögötte lévő belső fiókot. */
function DelayedLift({ open, closeDelay, ...rest }: React.ComponentProps<typeof LiftFront> & { closeDelay: number }) {
  return <LiftFront {...rest} open={useDelayed(open, 0, closeDelay)} />;
}

function Sliding({ open: want, distance, delay = 0, closeDelay = 0, children }: { open: boolean; distance: number; delay?: number; closeDelay?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const open = useDelayed(want, delay, closeDelay);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const target = open ? distance : 0;
    ref.current.position.z = THREE.MathUtils.damp(ref.current.position.z, target, 8, dt);
  });
  return <group ref={ref}>{children}</group>;
}

/** Tolóajtó: nyitáskor oldalra csúszik. */
function SlideX({ open: want, distance, closeDelay = 0, children }: { open: boolean; distance: number; closeDelay?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const open = useDelayed(want, 0, closeDelay);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, open ? distance : 0, 6, dt);
  });
  return <group ref={ref}>{children}</group>;
}

/**
 * Nyíló ajtó a pánt valós nyitási pályáján (hingePath): a rejtett pánt csuklókarjai miatt az ajtó
 * nem egy tengely körül fordul, hanem közben el is mozdul – 110°-nál alig, 155° / 170°-nál messze
 * előre. Egy paraméter (0 → 1) csillapítva fut, az ajtó helyzete a táblázatból jön. A gyerekek az
 * ajtó középpontja körüli helyi koordinátákban rajzolnak.
 */
function Door({ panel, open: want, angle = 100, motion, closeDelay = 0, children }: { panel: Panel; open: boolean; angle?: number; motion: HingeMotion; closeDelay?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const open = useDelayed(want, 0, closeDelay);
  const t = useRef(0);
  const state = useRef<DoorSwingState>({ deg: 0, motion });
  state.current.motion = motion;
  const [cx, cy, cz] = panel.center;
  const [sx, sy, sz] = panel.size;
  const top = panel.hinge === 'top';
  const sign = panel.hinge === 'right' ? 1 : -1;
  // A csésze közepe (az ajtó belső síkján) az ajtó középpontjához képest: a pálya referenciapontja.
  const K: [number, number, number] = top ? [0, sy / 2 - CUP_FROM_EDGE, -sz / 2] : [sign * (sx / 2 - CUP_FROM_EDGE), 0, -sz / 2];
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    t.current = THREE.MathUtils.damp(t.current, open ? 1 : 0, 7, dt);
    if (t.current < 1e-4) t.current = 0;
    const pose = hingeAt(motion, t.current * Math.min(angle, motion.max));
    state.current.deg = pose.theta;
    const th = THREE.MathUtils.degToRad(pose.theta);
    if (top) {
      g.position.set((cx + K[0]) * MM, (cy + K[1] + pose.du) * MM, (cz + K[2] + pose.dw) * MM);
      g.rotation.set(-th, 0, 0);
    } else {
      g.position.set((cx + K[0] + sign * pose.du) * MM, (cy + K[1]) * MM, (cz + K[2] + pose.dw) * MM);
      g.rotation.set(0, sign * th, 0);
    }
  });
  return (
    <DoorSwing.Provider value={state}>
      <group ref={ref} position={[(cx + K[0]) * MM, (cy + K[1]) * MM, (cz + K[2]) * MM]}>
        <group position={[-K[0] * MM, -K[1] * MM, -K[2] * MM]}>{children}</group>
      </group>
    </DoorSwing.Provider>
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
  metal,
}: {
  metal?: { color: string; metalness: number; roughness: number };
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
        map={style === 'wire' || metal ? null : map}
        color={style === 'wire' ? '#ffffff' : metal ? metal.color : undefined}
        transparent={style !== 'solid'}
        opacity={style === 'solid' ? 1 : style === 'xray' ? 0.35 : 0.04}
        depthWrite={style === 'solid'}
        roughness={metal ? metal.roughness : m.texture === 'wood' ? 0.62 : 0.5}
        metalness={metal ? metal.metalness : 0}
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
  onPick,
}: {
  cab: Cabinet;
  zones: ZoneBoxes;
  selectedZoneId: string | null;
  frontZ: number;
  t: number;
  onZoneDblClick?: (zoneId: string) => void;
  /** Sima kattintás a rekesz fölötti síkon (szekrény-helyi x, y mm): az ott lévő front kijelöléséhez. */
  onPick?: (x: number, y: number) => void;
}) {
  const selectZone = useStore((s) => s.selectZone);
  const updateZone = useStore((s) => s.updateZone);
  const placeTool = useStore((s) => s.placeTool);
  const cabinetMode = useStore((s) => s.editorMode === 'cabinet');
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const leaves = zones.filter((z) => z.leaf);
  const shelfSel = useStore((s) => s.selectedShelf);
  const sel = shelfSel ? undefined : zones.find((z) => z.zoneId === selectedZoneId);
  const hz = hover ? leaves.find((z) => z.zoneId === hover.id) : undefined;
  const tool = cabinetMode ? placeTool : null;
  const fz = frontZ + 3;

  const place = (z: ZoneBoxes[number], x: number, y: number) => {
    if (!tool) return;
    const pl = placement(z, tool, tool === 'h' ? y : x, t);
    updateZone(cab.id, z.zoneId, (zn) => {
      const sp = splitZone(zn, tool, 2, true);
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
              } else {
                selectZone(cab.id, z.zoneId);
                // A sík eltakarja a frontot: a kattintás helyén lévő ajtón / fiókon jelenjen meg a nyitógomb.
                const p = e.object.worldToLocal(e.point.clone());
                onPick?.((z.x0 + z.x1) / 2 + p.x / MM, (z.y0 + z.y1) / 2 + p.y / MM);
              }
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
      {!tool && <ShelfPickers cab={cab} zones={zones} t={t} fz={fz} />}
    </group>
  );
}

/**
 * Lerakott polcok és válaszfalak utólag: rávíve kiemelődnek, kattintva kijelölhetők, és
 * megfogva elhúzhatók – közben élőben látszik a lap alatti és feletti (bal/jobb) szabad méret.
 */
function ShelfPickers({ cab, zones, t, fz }: { cab: Cabinet; zones: ZoneBoxes; t: number; fz: number }) {
  const sel = useStore((s) => s.selectedShelf);
  const selectShelf = useStore((s) => s.selectShelf);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const getRay = useRay();
  const [hover, setHover] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const items = useMemo(() => listShelves(cab.root, zones, t), [cab.root, zones, t]);
  const keyOf = (r: ShelfRef) => `${r.kind}:${r.zoneId}:${r.index}`;
  const z = fz + 2;

  const down = (e: ThreeEvent<PointerEvent>, it: ShelfItem) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    selectShelf(cab.id, it.ref);
    const obj = e.object;
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, obj.getWorldPosition(new THREE.Vector3()));
    const local = (cx: number, cy: number) => {
      const hit = getRay(cx, cy).ray.intersectPlane(plane, new THREE.Vector3());
      return hit ? obj.worldToLocal(hit) : null;
    };
    const p0 = local(e.clientX, e.clientY);
    if (!p0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const box = zones.find((b) => b.zoneId === it.ref.zoneId);
    if (!box) return;
    const start = it.before;
    let dragging = false;
    // A polcot megfogva a nézet ne forogjon el.
    if (controls) controls.enabled = false;
    const move = (ev: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        dragging = true;
        useStore.getState().beginLive(`${it.label} mozgatása`);
        document.body.classList.add('dragging');
        setDrag(keyOf(it.ref));
      }
      const p = local(ev.clientX, ev.clientY);
      if (!p) return;
      const d = (it.dir === 'h' ? p.y - p0.y : p.x - p0.x) / MM;
      let before = Math.round(start + d);
      // Mágnes: a két tér közepére ugrik (Alt = szabadon).
      const mid = it.span / 2;
      if (!ev.altKey && useStore.getState().magnet && Math.abs(before - mid) < 8) before = Math.round(mid * 10) / 10;
      before = Math.min(it.span - MIN_GAP, Math.max(MIN_GAP, before));
      useStore.getState().live((pr) => ({
        ...pr,
        cabinets: pr.cabinets.map((c) => (c.id === cab.id ? { ...c, root: moveShelf(c.root, it, before, box, t) } : c)),
      }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (controls) controls.enabled = true;
      if (dragging) {
        useStore.getState().endLive();
        document.body.classList.remove('dragging');
        setDrag(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <group>
      {items.map((it) => {
        const k = keyOf(it.ref);
        const isSel = sel?.cabinetId === cab.id && sameShelf(sel, it.ref);
        const on = isSel || hover === k || drag === k;
        const w = it.x1 - it.x0;
        const h = it.y1 - it.y0;
        const pickW = it.dir === 'v' ? Math.max(w, 18) : w;
        const pickH = it.dir === 'h' ? Math.max(h, 18) : h;
        const cx = (it.x0 + it.x1) / 2;
        const cy = (it.y0 + it.y1) / 2;
        return (
          <group key={k}>
            <mesh
              position={[cx * MM, cy * MM, z * MM]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(k);
                document.body.style.cursor = it.dir === 'h' ? 'ns-resize' : 'ew-resize';
              }}
              onPointerOut={() => {
                setHover((h0) => (h0 === k ? null : h0));
                document.body.style.cursor = '';
              }}
              onPointerDown={(e) => down(e, it)}
              onClick={(e) => e.stopPropagation()}
            >
              <planeGeometry args={[pickW * MM, pickH * MM]} />
              <meshBasicMaterial color={isSel ? '#ea580c' : '#f97316'} transparent opacity={on ? (isSel ? 0.75 : 0.45) : 0.0001} depthWrite={false} />
            </mesh>
            {on &&
              (it.dir === 'h' ? (
                <>
                  <DimLine a={[cx, it.y0 - it.before, z]} b={[cx, it.y0, z]} tick={[1, 0, 0]} label={`${Math.round(it.before)}`} strong />
                  <DimLine a={[cx, it.y1, z]} b={[cx, it.y1 + it.after, z]} tick={[1, 0, 0]} label={`${Math.round(it.after)}`} strong />
                </>
              ) : (
                <>
                  <DimLine a={[it.x0 - it.before, cy, z]} b={[it.x0, cy, z]} tick={[0, 1, 0]} label={`${Math.round(it.before)}`} strong />
                  <DimLine a={[it.x1, cy, z]} b={[it.x1 + it.after, cy, z]} tick={[0, 1, 0]} label={`${Math.round(it.after)}`} strong />
                </>
              ))}
            {(hover === k || drag === k) && (
              <Html position={[(it.dir === 'h' ? it.x1 - 10 : cx) * MM, (it.dir === 'h' ? cy : it.y1 - 10) * MM, z * MM]} style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]}>
                <div className="place-hint">{drag === k ? `${it.label}: húzd a helyére` : `${it.label} · húzd vagy kattints`}</div>
              </Html>
            )}
          </group>
        );
      })}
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

/** Élzárás-szerkesztő kiemelése: a lap narancs körvonallal, az élzárt élek vastag narancs sávval. */
/** Melyik tulajdonság-szakasz tartozik a laphoz (3D-ben lapra kattintva ez nyílik ki). */
function sectionForRole(role: Panel['role'], cabinetMode: boolean): string | null {
  // Ugyanazok a szakaszcímek, mint a Tulajdonságok panelen (ui/settingsMap.ts SEC).
  if (role === 'door' || role === 'drawer-front' || role.startsWith('drawer-')) return cabinetMode ? SEC.front : SEC.hardware;
  if (role === 'shelf') return cabinetMode ? SEC.shelves : SEC.interior;
  if (role === 'divider' || role === 'fixed-shelf') return cabinetMode ? SEC.parts : SEC.interior;
  if (role === 'plinth' || role === 'side' || role === 'top' || role === 'bottom' || role === 'back' || role === 'rail' || role === 'spacer') return SEC.build;
  return null;
}

/** Egy beállítás fölé vitt egér: az érintett lap narancs színnel, a többi elé rajzolva. */
function RoleHighlight({ panel, offset }: { panel: Panel; offset: [number, number, number] }) {
  const [cx, cy, cz] = panel.center;
  const [sx, sy, sz] = panel.size;
  return (
    <group position={offset} renderOrder={11}>
      <mesh position={[cx * MM, cy * MM, cz * MM]} renderOrder={11}>
        <boxGeometry args={[(sx + 3) * MM, (sy + 3) * MM, (sz + 3) * MM]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.2} depthTest={false} depthWrite={false} />
        <Edges color="#ea580c" lineWidth={2.2} renderOrder={12}>
          <lineBasicMaterial color="#ea580c" depthTest={false} transparent opacity={0.95} />
        </Edges>
      </mesh>
    </group>
  );
}

function EdgeHighlight({ panel, offset }: { panel: Panel; offset: [number, number, number] }) {
  const [cx, cy, cz] = panel.center;
  const [sx, sy, sz] = panel.size;
  const T = 4;
  const slab = (side: string): { pos: [number, number, number]; size: [number, number, number] } => {
    switch (side) {
      case 'front':
        return { pos: [cx, cy, cz + sz / 2 + T / 2], size: [sx + 1, sy + 1, T] };
      case 'back':
        return { pos: [cx, cy, cz - sz / 2 - T / 2], size: [sx + 1, sy + 1, T] };
      case 'left':
        return { pos: [cx - sx / 2 - T / 2, cy, cz], size: [T, sy + 1, sz + 1] };
      case 'right':
        return { pos: [cx + sx / 2 + T / 2, cy, cz], size: [T, sy + 1, sz + 1] };
      case 'top':
        return { pos: [cx, cy + sy / 2 + T / 2, cz], size: [sx + 1, T, sz + 1] };
      default:
        return { pos: [cx, cy - sy / 2 - T / 2, cz], size: [sx + 1, T, sz + 1] };
    }
  };
  return (
    <group position={offset} renderOrder={10}>
      <mesh position={[cx * MM, cy * MM, cz * MM]}>
        <boxGeometry args={[(sx + 2) * MM, (sy + 2) * MM, (sz + 2) * MM]} />
        <meshBasicMaterial color="#2563eb" transparent opacity={0.3} depthTest={false} />
      </mesh>
      {(panel.bandedEdges ?? []).map((side) => {
        const b = slab(side);
        return (
          <mesh key={side} position={[b.pos[0] * MM, b.pos[1] * MM, b.pos[2] * MM]}>
            <boxGeometry args={[b.size[0] * MM, b.size[1] * MM, b.size[2] * MM]} />
            <meshBasicMaterial color="#ea580c" depthTest={false} transparent opacity={1} />
          </mesh>
        );
      })}
    </group>
  );
}
