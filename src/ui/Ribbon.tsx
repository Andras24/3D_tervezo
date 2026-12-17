import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PRESETS } from '../model/presets';
import { findZone, mergeZone } from '../model/zones';
import { useSelectedCabinet, useStore } from '../store';
import { addDividers, changeShelves, setFront, setInnerFront } from './actions';
import { SEC, openSection } from './settingsMap';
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
  return (
    <div className="ribbon" onMouseLeave={() => setTip(null)}>
      {mode === 'cabinet' ? <CabinetTools /> : mode === 'room' ? <RoomTools /> : <ProjectTools />}
      <RibbonTip />
    </div>
  );
}

// ── Buborék-súgó: a kompakt, csak ikonos gombokhoz azonnal megjelenő felirat ──
type TipState = { title: string; body?: string; x: number; y: number } | null;
let tipListener: ((t: TipState) => void) | null = null;
const setTip = (t: TipState) => tipListener?.(t);
function RibbonTip() {
  const [tip, set] = useState<TipState>(null);
  useEffect(() => {
    tipListener = set;
    return () => {
      tipListener = null;
    };
  }, []);
  if (!tip) return null;
  const left = Math.max(8, Math.min(window.innerWidth - 268, tip.x - 130));
  return (
    <div className="rb-tooltip" style={{ left, top: tip.y }}>
      <b>{tip.title}</b>
      {tip.body && tip.body !== tip.title && <span>{tip.body}</span>}
    </div>
  );
}
const tipHandlers = (title: string, body?: string) => ({
  onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ title, body, x: r.left + r.width / 2, y: r.bottom + 6 });
  },
  onMouseLeave: () => setTip(null),
});

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rb-group" role="group" aria-label={label}>
      {children}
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
  text,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  on?: boolean;
  title?: string;
  /** Rövid felirat az ikon mellett (csak a legfontosabb gomboknál). */
  text?: string;
  big?: boolean;
}) {
  return (
    // A letiltott gomb nem kap egeret, ezért a súgó a körülvevő elemen van.
    <span className="rb-tip" {...tipHandlers(label, title)}>
      <button className={`rb-tool ${text ? 'wide' : ''} ${on ? 'on' : ''}`} onClick={onClick} disabled={disabled} aria-label={label}>
        {icon}
        {text && <span>{text}</span>}
      </button>
    </span>
  );
}

/** „Új” lenyíló: varázsló + a gyors sablonok kis képpel (Polyboard: Fájl → Új szekrény). */
function NewMenu() {
  const addCabinet = useStore((s) => s.addCabinet);
  const openNew = useStore((s) => s.setNewCabinetOpen);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pos) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setPos(null);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPos(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [pos]);
  return (
    <div className="rb-new" ref={ref}>
      <button
        className={`rb-tool wide primary ${pos ? 'on' : ''}`}
        onClick={(e) => {
          setTip(null);
          const r = e.currentTarget.getBoundingClientRect();
          setPos(pos ? null : { x: r.left, y: r.bottom + 4 });
        }}
        {...tipHandlers('Új szekrény vagy bútorlap', 'Sablonból egy kattintással, vagy a varázslóval (N)')}
      >
        <Icon.plus />
        <span>Új</span>
        <Icon.chevronDown />
      </button>
      {pos && (
        <div className="new-pop" style={{ left: pos.x, top: pos.y }}>
          <button
            className="new-wizard"
            onClick={() => {
              setPos(null);
              openNew(true);
            }}
          >
            <Icon.sparkle />
            <span>
              <b>Új szekrény varázslóval…</b>
              <small>típus, méretek, szabálykészlet élő előnézettel · N</small>
            </span>
          </button>
          <button
            className="new-wizard"
            onClick={() => {
              setPos(null);
              useStore.getState().openSketch(null);
            }}
          >
            <Icon.drawShelf />
            <span>
              <b>Rajzold meg elölnézetből…</b>
              <small>polcok, válaszfalak húzással, ajtó és fiók kattintással · D</small>
            </span>
          </button>
          <button
            className="new-wizard"
            onClick={() => {
              setPos(null);
              useStore.getState().setGalleryOpen(true);
            }}
          >
            <Icon.cabinet />
            <span>
              <b>Sablontár…</b>
              <small>kész bútorok kategóriánként, saját sablonok · K</small>
            </span>
          </button>
          <div className="new-title">Gyors sablonok</div>
          <div className="new-grid">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                className="new-item"
                title={p.hint}
                onClick={() => {
                  setPos(null);
                  addCabinet(p.make());
                }}
              >
                <PresetThumb k={p.key} />
                <span>{p.label}</span>
                <small>{p.hint}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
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
  extra,
}: {
  icon: ReactNode;
  label: string;
  title: string;
  disabled?: boolean;
  counts: number[];
  unit: string;
  onPick: (n: number) => void;
  /** További beállítás a felugró választóban (pl. osztóelemmel vagy anélkül). */
  extra?: ReactNode;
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
          {extra}
        </div>
      )}
    </div>
  );
}

function ProjectTools() {
  const cab = useSelectedCabinet();
  const enter = useStore((s) => s.enterCabinet);
  const duplicate = useStore((s) => s.duplicateCabinet);
  const remove = useStore((s) => s.removeCabinet);
  const mirror = useStore((s) => s.mirrorCabinet);
  const rotate = useStore((s) => s.rotateCabinet);
  const hasCabinets = useStore((s) => s.project.cabinets.length > 0);
  const openRules = useStore((s) => s.setConstructionOpen);
  const enterRoom = useStore((s) => s.enterRoom);
  return (
    <>
      <Group label="Új">
        <NewMenu />
      </Group>
      <Group label="Kijelölt szekrény">
        <span className={`rb-sel ${cab ? '' : 'none'}`}>{cab ? cab.name : 'Nincs kijelölés'}</span>
        <Tool icon={<Icon.cabinet />} label={cab ? `${cab.name} szerkesztése` : 'Szekrény szerkesztése'} title="Szekrény szerkesztő: osztók, polcok, frontok (dupla kattintás, Enter)" disabled={!hasCabinets} onClick={() => enter(cab?.id)} />
        <Tool icon={<Icon.copy />} label="Duplikálás" title="A kijelölt szekrény másolata mellé" disabled={!cab} onClick={() => cab && duplicate(cab.id)} />
        <Tool icon={<Icon.mirror />} label="Tükrözés" title="A kijelölt szekrény tükrözése (bal ↔ jobb)" disabled={!cab} onClick={() => cab && mirror(cab.id)} />
        <Tool icon={<Icon.rotate />} label="Forgatás" title="Forgatás 90°-kal (R)" disabled={!cab} onClick={() => cab && rotate(cab.id, 90)} />
        <Tool icon={<Icon.trash />} label="Törlés" title="A kijelölt szekrény törlése (Del)" disabled={!cab} onClick={() => cab && remove(cab.id)} />
      </Group>
      <Group label="Szabályok">
        <Tool icon={<Icon.rails />} label="Szabályok…" title="Szabálykészletek: az új szekrények alapértelmezett felépítése (a kijelölt szekrényé a Tulajdonságok › Felépítés alatt)" onClick={() => openRules(true)} />
      </Group>
      <Group label="Helyiség">
        <Tool icon={<Icon.room />} label="Helyiség szerkesztése" title="Helyiség szerkesztő: falak, ferde sarkok, ablakok, ajtók, boltívek, felső elemek" onClick={() => enterRoom()} />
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
  const placeTool = useStore((s) => s.placeTool);
  const setPlaceTool = useStore((s) => s.setPlaceTool);
  const openShapeEditor = useStore((s) => s.openShapeEditor);
  const withPanel = useStore((s) => s.splitWithPanel);
  const setWithPanel = useStore((s) => s.setSplitWithPanel);
  if (!cab) return null;
  const zone = findZone(cab.root, zoneId ?? cab.root.id) ?? cab.root;
  const panelToggle = (dir: 'v' | 'h') => (
    <label className="count-extra">
      <input type="checkbox" checked={withPanel} onChange={(e) => setWithPanel(e.target.checked)} />
      {dir === 'v' ? 'válaszfallal' : 'fix polccal'} a részek között
    </label>
  );
  const leaf = !zone.split;
  const f = zone.front.type;
  return (
    <>
      <div className="rb-group back">
        <button className="rb-back" onClick={exit} {...tipHandlers('Vissza a projekthez', 'Esc')}>
          <Icon.back />
          <span>Projekt</span>
        </button>
        <span className="rb-context">
          <Icon.cabinet /> {cab.name}
        </span>
      </div>
      <Group label="Osztóelemek">
        <CountTool
          icon={<Icon.dividerV />}
          label="Felosztás egymás mellé"
          title={leaf ? 'Felosztás egymás mellé: hány részre? (alapból lap nélkül)' : 'Előbb jelölj ki egy tovább nem osztott rekeszt (a fában vagy a 3D nézetben)'}
          unit="rész egymás mellett"
          disabled={!leaf}
          counts={[2, 3, 4, 5, 6]}
          onPick={(n) => addDividers('v', n, withPanel)}
          extra={panelToggle('v')}
        />
        <CountTool
          icon={<Icon.dividerH />}
          label="Felosztás egymás fölé"
          title={leaf ? 'Felosztás egymás fölé: hány részre? (alapból lap nélkül)' : 'Előbb jelölj ki egy tovább nem osztott rekeszt (a fában vagy a 3D nézetben)'}
          unit="rész egymás fölött"
          disabled={!leaf}
          counts={[2, 3, 4, 5, 6]}
          onPick={(n) => addDividers('h', n, withPanel)}
          extra={panelToggle('h')}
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
        <CountTool
          icon={<Icon.innerDrawer />}
          label="Belső fiók"
          title="Belső fiókok az ajtó mögé (az ajtó megmarad): hány darab?"
          unit="belső fiók az ajtó mögött"
          counts={[1, 2, 3, 4]}
          onPick={(n) => setInnerFront(n)}
        />
      </Group>
      <Group label="Lapok">
        <Tool
          icon={<Icon.shapeEdit />}
          label="Lapalak"
          title="Lapalak-szerkesztő: körvonal pontjai és kivágások (tipp: dupla kattintás egy lapra)"
          onClick={() => openShapeEditor(cab.id, '*')}
        />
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
      <Group label="Szekrény beállításai">
        {/* Nem saját szerkesztő: a Tulajdonságok panel megfelelő szakaszára ugrik (egy beállítás = egy hely). */}
        <Tool icon={<Icon.ruler />} label={SEC.size} title={`Méretek és láb magassága (jobbra, a Tulajdonságoknál)`} onClick={() => openSection(SEC.size)} />
        <Tool icon={<Icon.plinth />} label={SEC.build} title={`Lábazat, tető/merevítőléc, hátlap, ráütődő/közézáródó (jobbra, a Tulajdonságoknál)`} onClick={() => openSection(SEC.build)} />
        <Tool icon={<Icon.sheets />} label={SEC.material} title={`Korpusz, front, hátlap (jobbra, a Tulajdonságoknál)`} onClick={() => openSection(SEC.material)} />
        <Tool icon={<Icon.edgeBand />} label={SEC.edges} title={`Anyag és laponkénti élek (jobbra, a Tulajdonságoknál)`} onClick={() => openSection(SEC.edges)} />
        <Tool icon={<Icon.hinge />} label={SEC.hardware} title={`Pánt, fiók, felnyíló, fogantyú (jobbra, a Tulajdonságoknál)`} onClick={() => openSection(SEC.hardware)} />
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
        <button className="rb-back" onClick={exit} {...tipHandlers('Vissza a projekthez', 'Esc')}>
          <Icon.back />
          <span>Projekt</span>
        </button>
        <span className="rb-context">
          <Icon.room /> Helyiség
        </span>
      </div>
      <Group label="Falak">
        <Tool icon={<Icon.wallDraw />} label="Fal rajzolása" title="Falak rajzolása az alaprajzon, pontról pontra (W)" on={tool === 'draw'} onClick={() => setTool(tool === 'draw' ? 'select' : 'draw')} />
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
    </>
  );
}
