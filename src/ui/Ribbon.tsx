import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PRESETS } from '../model/presets';
import { findZone, mergeZone } from '../model/zones';
import { useSelectedCabinet, useStore } from '../store';
import { addDividers, changeShelves, setFront, togglePlinth } from './actions';
import { Icon } from './icons';
import { PresetThumb } from './PresetThumb';
import type { OpeningType } from '../model/types';
import { addOpening, flipWall, lShapeWalls, rectWalls, splitWall } from '../model/walls';

/**
 * Eszközszalag a menüsor alatt. Tartalma a szerkesztőtől függ, ahogy a Polyboard-ban is:
 * projektben szekrények hozzáadása és kezelése, szekrény szerkesztőben a szekrényelemek
 * (osztóelemek, polcok, ajtók, fiókok) a kijelölt zónába.
 */
export function Ribbon() {
  const mode = useStore((s) => s.editorMode);
  return <div className="ribbon">{mode === 'cabinet' ? <CabinetTools /> : mode === 'room' ? <RoomTools /> : <ProjectTools />}</div>;
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rb-group">
      <div className="rb-items">{children}</div>
      <div className="rb-label">{label}</div>
    </div>
  );
}

function Tool({
  icon,
  label,
  onClick,
  disabled,
  on,
  title,
  big,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  on?: boolean;
  title?: string;
  big?: boolean;
}) {
  const btn = (
    <button className={`rb-tool ${big ? 'big' : ''} ${on ? 'on' : ''}`} onClick={onClick} disabled={disabled} title={disabled ? undefined : title ?? label}>
      {icon}
      <span>{label}</span>
    </button>
  );
  // A letiltott gomb nem kap egeret, ezért a magyarázat a körülvevő elemen látszik.
  return disabled ? (
    <span className="rb-tip" title={title ?? label}>
      {btn}
    </span>
  ) : (
    btn
  );
}

/** Eszköz, ami előbb rákérdez a darabszámra (kis felugró választóval). */
function CountTool({
  icon,
  label,
  title,
  disabled,
  counts,
  unit,
  onPick,
}: {
  icon: ReactNode;
  label: string;
  title: string;
  disabled?: boolean;
  counts: number[];
  unit: string;
  onPick: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="rb-count" ref={ref}>
      <Tool icon={icon} label={label} title={title} disabled={disabled} on={open} onClick={() => setOpen(!open)} />
      {open && (
        <div className="count-pop">
          <div className="count-title">{title}</div>
          <div className="count-row">
            {counts.map((n) => (
              <button
                key={n}
                onClick={() => {
                  setOpen(false);
                  onPick(n);
                }}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="count-unit">{unit}</div>
        </div>
      )}
    </div>
  );
}

function ProjectTools() {
  const addCabinet = useStore((s) => s.addCabinet);
  const cab = useSelectedCabinet();
  const enter = useStore((s) => s.enterCabinet);
  const duplicate = useStore((s) => s.duplicateCabinet);
  const remove = useStore((s) => s.removeCabinet);
  const mirror = useStore((s) => s.mirrorCabinet);
  const rotate = useStore((s) => s.rotateCabinet);
  const showWalls = useStore((s) => s.project.room.showWalls);
  const commit = useStore((s) => s.commit);
  const hasCabinets = useStore((s) => s.project.cabinets.length > 0);
  const openNew = useStore((s) => s.setNewCabinetOpen);
  const openRules = useStore((s) => s.setConstructionOpen);
  const enterRoom = useStore((s) => s.enterRoom);
  return (
    <>
      <Group label="Új szekrény">
        <Tool big icon={<Icon.plus />} label="Új szekrény…" title="Típus, méretek, szabálykészlet élő előnézettel (N)" onClick={() => openNew(true)} />
        {PRESETS.map((p) => (
          <button key={p.key} className="rb-tool preset" onClick={() => addCabinet(p.make())} title={p.hint}>
            <PresetThumb k={p.key} />
            <span>{p.label}</span>
          </button>
        ))}
      </Group>
      <Group label="Kijelölt szekrény">
        <Tool big icon={<Icon.cabinet />} label="Szerkesztés" title="Szekrény szerkesztő (dupla kattintás, Enter)" disabled={!hasCabinets} onClick={() => enter(cab?.id)} />
        <Tool icon={<Icon.copy />} label="Duplikálás" disabled={!cab} onClick={() => cab && duplicate(cab.id)} />
        <Tool icon={<Icon.mirror />} label="Tükrözés" disabled={!cab} onClick={() => cab && mirror(cab.id)} />
        <Tool icon={<Icon.rotate />} label="Forgatás" title="Forgatás 90°-kal (R)" disabled={!cab} onClick={() => cab && rotate(cab.id, 90)} />
        <Tool icon={<Icon.trash />} label="Törlés" disabled={!cab} onClick={() => cab && remove(cab.id)} />
      </Group>
      <Group label="Szabályok">
        <Tool icon={<Icon.rails />} label="Szabályok…" title="Szabálykészletek: korpusz, hátlap, frontok, fiókok, élzárás" onClick={() => openRules(true)} />
      </Group>
      <Group label="Helyiség">
        <Tool big icon={<Icon.room />} label="Szerkesztés" title="Helyiség szerkesztő: falak, ferde sarkok, ablakok, ajtók, boltívek, felső elemek" onClick={() => enterRoom()} />
        <Tool
          icon={<Icon.eye />}
          label={showWalls ? 'Falak be' : 'Falak ki'}
          on={showWalls}
          onClick={() => commit((p) => ({ ...p, room: { ...p.room, showWalls: !p.room.showWalls } }), 'Falak megjelenítése')}
        />
      </Group>
    </>
  );
}

function CabinetTools() {
  const cab = useSelectedCabinet();
  const zoneId = useStore((s) => s.selectedZoneId);
  const exit = useStore((s) => s.exitCabinet);
  const copyZone = useStore((s) => s.copyZone);
  const pasteZone = useStore((s) => s.pasteZone);
  const clearZone = useStore((s) => s.clearZone);
  const clip = useStore((s) => s.zoneClipboard);
  const updateZone = useStore((s) => s.updateZone);
  const mirror = useStore((s) => s.mirrorCabinet);
  const updateCabinet = useStore((s) => s.updateCabinet);
  const placeTool = useStore((s) => s.placeTool);
  const setPlaceTool = useStore((s) => s.setPlaceTool);
  const openShapeEditor = useStore((s) => s.openShapeEditor);
  const showHardware = useStore((s) => s.showHardware);
  const toggleHardware = useStore((s) => s.toggleHardware);
  if (!cab) return null;
  const zone = findZone(cab.root, zoneId ?? cab.root.id) ?? cab.root;
  const leaf = !zone.split;
  const f = zone.front.type;
  return (
    <>
      <div className="rb-group back">
        <button className="rb-back" onClick={exit} title="Vissza a projekthez (Esc)">
          <Icon.back />
          <span>
            Projekt
            <small>{cab.name}</small>
          </span>
        </button>
      </div>
      <Group label="Osztóelemek">
        <CountTool
          icon={<Icon.dividerV />}
          label="Függőleges"
          title={leaf ? 'Függőleges osztóelem (válaszfal): hány részre?' : 'Előbb jelölj ki egy tovább nem osztott rekeszt (a fában vagy a 3D nézetben)'}
          unit="rész egymás mellett"
          disabled={!leaf}
          counts={[2, 3, 4, 5, 6]}
          onPick={(n) => addDividers('v', n)}
        />
        <CountTool
          icon={<Icon.dividerH />}
          label="Vízszintes"
          title={leaf ? 'Vízszintes osztóelem (fix polc): hány részre?' : 'Előbb jelölj ki egy tovább nem osztott rekeszt (a fában vagy a 3D nézetben)'}
          unit="rész egymás fölött"
          disabled={!leaf}
          counts={[2, 3, 4, 5, 6]}
          onPick={(n) => addDividers('h', n)}
        />
        <Tool
          icon={<Icon.drawShelf />}
          label="Polc rajzolása"
          title="Fix polc berajzolása: vidd az egeret egy rekesz fölé, a méretek élőben látszanak, kattints a lerakáshoz (Esc: kilépés)"
          on={placeTool === 'h'}
          onClick={() => setPlaceTool(placeTool === 'h' ? null : 'h')}
        />
        <Tool
          icon={<Icon.drawDivider />}
          label="Válaszfal rajzolása"
          title="Válaszfal berajzolása: vidd az egeret egy rekesz fölé, a méretek élőben látszanak, kattints a lerakáshoz (Esc: kilépés)"
          on={placeTool === 'v'}
          onClick={() => setPlaceTool(placeTool === 'v' ? null : 'v')}
        />
        <Tool
          icon={<Icon.x />}
          label="Megszüntetés"
          title={leaf ? 'A kijelölt rekesz nincs felosztva' : 'A kijelölt zóna felosztásának megszüntetése: a válaszfalak eltűnnek'}
          disabled={leaf}
          onClick={() => updateZone(cab.id, zone.id, mergeZone)}
        />
      </Group>
      <Group label="Polcok">
        <Tool
          icon={<Icon.shelf />}
          label="Polc +"
          title={!leaf ? 'Előbb jelölj ki egy tovább nem osztott rekeszt' : f === 'drawers' ? 'Fiókos rekeszben nincs állítható polc' : 'Állítható polc hozzáadása'}
          disabled={!leaf || f === 'drawers'}
          onClick={() => changeShelves(1)}
        />
        <Tool
          icon={<Icon.shelf />}
          label="Polc −"
          title={!leaf ? 'Előbb jelölj ki egy tovább nem osztott rekeszt' : zone.shelves === 0 ? 'Ebben a rekeszben nincs polc' : 'Állítható polc elvétele'}
          disabled={!leaf || zone.shelves === 0}
          onClick={() => changeShelves(-1)}
        />
      </Group>
      <Group label="Frontok">
        <Tool icon={<Icon.openBox />} label="Nyitott" title="Nincs front: a rekesz nyitott" on={f === 'none'} onClick={() => setFront('none')} />
        <Tool icon={<Icon.doorL />} label="Ajtó bal" title="Egyszárnyú ajtó, bal oldali pánttal" on={f === 'door-left'} onClick={() => setFront('door-left')} />
        <Tool icon={<Icon.doorR />} label="Ajtó jobb" title="Egyszárnyú ajtó, jobb oldali pánttal" on={f === 'door-right'} onClick={() => setFront('door-right')} />
        <Tool icon={<Icon.doorDouble />} label="Kétszárnyú" on={f === 'door-double'} onClick={() => setFront('door-double')} />
        <Tool icon={<Icon.flap />} label="Bukóajtó" title="Felfelé nyíló bukóajtó" on={f === 'flap'} onClick={() => setFront('flap')} />
        <CountTool
          icon={<Icon.sliding />}
          label="Tolóajtó"
          title="Tolóajtó a zóna előtt: hány szárny?"
          unit="szárny, két sínen"
          counts={[2, 3, 4]}
          onPick={(n) => setFront('sliding', n)}
        />
        <CountTool
          icon={<Icon.drawer />}
          label="Fiókok"
          title="Fiókok a zónában: hány darab?"
          unit="fiók egymás fölött"
          counts={[1, 2, 3, 4, 5, 6]}
          onPick={(n) => setFront('drawers', n)}
        />
      </Group>
      <Group label="Lapok">
        <Tool
          icon={<Icon.shapeEdit />}
          label="Lapalak"
          title="Lapalak-szerkesztő: körvonal pontjai és kivágások (tipp: dupla kattintás egy lapra)"
          onClick={() => openShapeEditor(cab.id, '*')}
        />
        <Tool icon={<Icon.hinge />} label="Vasalatok" title="Pántok, polctartók és fióksínek mutatása 3D-ben" on={showHardware} onClick={toggleHardware} />
      </Group>
      <Group label="Zóna">
        <Tool icon={<Icon.copy />} label="Másolás" title="Zóna másolása (Ctrl+C)" onClick={copyZone} />
        <Tool
          icon={<Icon.paste />}
          label="Beillesztés"
          title={clip ? 'Zóna beillesztése (Ctrl+V)' : 'Előbb másolj ki egy zónát (Ctrl+C)'}
          disabled={!clip}
          onClick={pasteZone}
        />
        <Tool icon={<Icon.eraser />} label="Kiürítés" title="Zóna kiürítése" onClick={clearZone} />
      </Group>
      <Group label="Szekrény">
        <Tool
          icon={<Icon.plinth />}
          label="Láb / lábazat"
          title="Láb és lábazat be- vagy kikapcsolása (kikapcsolva a korpusz a padlóra áll)"
          on={cab.construction.plinthType !== 'none' && cab.plinth > 0}
          onClick={togglePlinth}
        />
        <Tool
          icon={<Icon.rails />}
          label="Merevítőléc"
          title="Tető helyett két merevítőléc (munkalap alá)"
          on={cab.construction.topType === 'rails'}
          onClick={() =>
            updateCabinet(cab.id, { construction: { ...cab.construction, topType: cab.construction.topType === 'rails' ? 'panel' : 'rails' } })
          }
        />
        <Tool
          icon={<Icon.inset />}
          label={cab.construction.frontMount === 'inset' ? 'Közézáródó' : 'Ráütődő'}
          title="Frontok: ráütődő vagy közézáródó"
          on={cab.construction.frontMount === 'inset'}
          onClick={() =>
            updateCabinet(cab.id, { construction: { ...cab.construction, frontMount: cab.construction.frontMount === 'inset' ? 'overlay' : 'inset' } })
          }
        />
        <Tool icon={<Icon.mirror />} label="Tükrözés" onClick={() => mirror(cab.id)} />
      </Group>
    </>
  );
}

function RoomTools() {
  const exit = useStore((s) => s.exitRoom);
  const tool = useStore((s) => s.roomTool);
  const setTool = useStore((s) => s.setRoomTool);
  const room = useStore((s) => s.project.room);
  const wallId = useStore((s) => s.selectedWallId);
  const openingId = useStore((s) => s.selectedOpeningId);
  const setWalls = useStore((s) => s.setWalls);
  const selectWall = useStore((s) => s.selectWall);
  const commit = useStore((s) => s.commit);
  const wall = (room.walls ?? []).find((w) => w.id === wallId) ?? null;
  const add = (type: OpeningType) => {
    if (!wall) return;
    const r = addOpening(wall, type, wall.height ?? room.height);
    setWalls((ws) => ws.map((w) => (w.id === wall.id ? r.wall : w)));
    selectWall(wall.id, r.id);
  };
  const del = () => {
    if (!wall) return;
    if (openingId) {
      setWalls((ws) => ws.map((w) => (w.id === wall.id ? { ...w, openings: w.openings.filter((o) => o.id !== openingId) } : w)));
      selectWall(wall.id);
    } else {
      setWalls((ws) => ws.filter((w) => w.id !== wall.id));
      selectWall(null);
    }
  };
  const noWall = !wall;
  const needWall = 'Előbb jelölj ki egy falat az alaprajzon vagy a 3D nézetben';
  return (
    <>
      <div className="rb-group back">
        <button className="rb-back" onClick={exit} title="Vissza a projekthez (Esc)">
          <Icon.back />
          <span>
            Projekt
            <small>Helyiség</small>
          </span>
        </button>
      </div>
      <Group label="Falak">
        <Tool big icon={<Icon.wallDraw />} label="Fal rajzolása" title="Falak rajzolása az alaprajzon, pontról pontra (W)" on={tool === 'draw'} onClick={() => setTool(tool === 'draw' ? 'select' : 'draw')} />
        <Tool
          icon={<Icon.split />}
          label="Felosztás"
          title={noWall ? needWall : 'A kijelölt fal két falra bontása a közepén'}
          disabled={noWall}
          onClick={() => {
            if (!wall) return;
            let nid = '';
            setWalls((ws) => {
              const r = splitWall(ws, wall.id);
              nid = r.newId;
              return r.walls;
            });
            if (nid) selectWall(nid);
          }}
        />
        <Tool icon={<Icon.flip />} label="Oldalcsere" title={noWall ? needWall : 'A fal belső és külső oldalának cseréje'} disabled={noWall} onClick={() => wall && setWalls((ws) => ws.map((w) => (w.id === wall.id ? flipWall(w) : w)))} />
        <Tool icon={<Icon.trash />} label="Törlés" title={openingId ? 'A kijelölt nyílás törlése (Del)' : 'A kijelölt fal törlése (Del)'} disabled={noWall} onClick={del} />
      </Group>
      <Group label="Nyílások és elemek a kijelölt falra">
        <Tool icon={<Icon.window />} label="Ablak" title={noWall ? needWall : 'Ablak a fal közepére (utána húzható)'} disabled={noWall} onClick={() => add('window')} />
        <Tool icon={<Icon.doorOpening />} label="Ajtó" title={noWall ? needWall : 'Ajtó vagy átjáró'} disabled={noWall} onClick={() => add('door')} />
        <Tool icon={<Icon.arch />} label="Boltív" title={noWall ? needWall : 'Boltíves átjáró'} disabled={noWall} onClick={() => add('arch')} />
        <Tool icon={<Icon.header />} label="Felső elem" title={noWall ? needWall : 'Egyenes tetejű átjáró, fölötte állítható magasságú felső elem (szemöldök)'} disabled={noWall} onClick={() => add('header')} />
      </Group>
      <Group label="Alaprajz minta">
        <Tool icon={<Icon.rectRoom />} label="Téglalap" title="Négy fal a jelenlegi befoglaló mérettel (Ctrl+Z-vel visszavonható)" onClick={() => {
          setWalls(() => rectWalls(room.width, room.depth));
          selectWall(null);
        }} />
        <Tool icon={<Icon.lRoom />} label="L alakú" title="L alakú helyiség (Ctrl+Z-vel visszavonható)" onClick={() => {
          setWalls(() => lShapeWalls(room.width, room.depth, Math.round(room.width * 0.4), Math.round(room.depth * 0.4)));
          selectWall(null);
        }} />
      </Group>
      <Group label="Megjelenítés">
        <Tool
          icon={<Icon.eye />}
          label={room.showWalls ? 'Falak be' : 'Falak ki'}
          on={room.showWalls}
          onClick={() => commit((p) => ({ ...p, room: { ...p.room, showWalls: !p.room.showWalls } }), 'Falak megjelenítése')}
        />
      </Group>
    </>
  );
}
