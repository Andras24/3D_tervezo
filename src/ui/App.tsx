import { deleteSelectedShelf } from './shelfActions';
import { useEffect, useState } from 'react';
import { restoreLocalBackup, useStore } from '../store';
import { Scene } from '../three/Scene';
import { importProjectFile, openFromFile, registerFileInput, saveToFile, toggleFullscreen } from './actions';
import { ConstructionDialog } from './Construction';
import { CutList } from './CutList';
import { Icon } from './icons';
import { Inspector } from './Inspector';
import { LibraryDialog } from './Library';
import { MenuBar } from './MenuBar';
import { NewCabinetDialog } from './NewCabinet';
import { ShapeEditor } from './ShapeEditor';
import { ViewDocks } from './ViewDocks';
import { ProjectTree } from './ProjectTree';
import { Ribbon } from './Ribbon';
import { FloorPlan } from './FloorPlan';
import { ServerProjects } from './ServerProjects';
import { StatusBar, ViewBar } from './ViewBar';
import { TextField } from './controls';
import { Guide, SimpleList } from './Guide';
import { SketchEditor } from './SketchEditor';
import { StartScreen, TemplateGallery } from './StartScreen';

/**
 * Elrendezés a Polyboard munkafolyamata szerint: menüsor, eszközszalag, bal oldalon a
 * projekt/szekrény fa, középen a 3D nézet, jobbra a tulajdonságok, alul a listák és a státuszsor.
 */
export function App() {
  const bottomTab = useStore((s) => s.bottomTab);
  const [help, setHelp] = useState(false);
  const constructionOpen = useStore((s) => s.constructionOpen);
  const setConstructionOpen = useStore((s) => s.setConstructionOpen);
  const newCabinetOpen = useStore((s) => s.newCabinetOpen);
  const setNewCabinetOpen = useStore((s) => s.setNewCabinetOpen);
  const docks = useStore((s) => s.docks);
  const mode = useStore((s) => s.editorMode);
  const [roomLayout, setRoomLayout] = useState<'plan' | 'split' | '3d'>('split');
  const simple = useStore((s) => s.uiMode === 'simple');
  useShortcuts(() => setHelp(true));
  const pane = usePaneSizes(simple);
  const showRight = docks.inspector || simple;
  return (
    <div className={`app ${simple ? 'simple-mode' : ''}`}>
      <TopBar onHelp={() => setHelp(true)} />
      {!simple && <Ribbon />}
      <div
        className={`workspace ${showRight ? '' : 'no-right'} ${simple ? 'simple' : ''}`}
        style={{ gridTemplateColumns: `${pane.left.collapsed ? 30 : pane.left.w}px minmax(0, 1fr)${showRight ? ` ${pane.right.collapsed ? 30 : pane.right.w}px` : ''}` }}
      >
        {!pane.left.collapsed && <Splitter side="left" x={pane.left.w} onDrag={pane.setLeft} onCollapse={() => pane.collapse('left', true)} />}
        {showRight && !pane.right.collapsed && <Splitter side="right" x={pane.right.w} onDrag={pane.setRight} onCollapse={() => pane.collapse('right', true)} />}
        <div className="left-col">
          {pane.left.collapsed ? (
            <CollapsedRail side="left" label={simple ? 'Bútorok' : 'Projekt fa'} onOpen={() => pane.collapse('left', false)} />
          ) : simple ? (
            <SimpleList />
          ) : (
            <>
              {docks.tree && <ProjectTree />}
              <ViewDocks />
            </>
          )}
        </div>
        <div className="center">
          {/*
            A fő 3D nézet mindig ugyanazon a helyen van a fában: így helyiség és projekt mód
            között váltva nem jön létre újra a WebGL környezet (ez okozta a „Context Lost”
            üzeneteket és a lassulást). Helyiség módban csak elrejtjük, ha az alaprajz tölti ki
            a teret.
          */}
          <div className={`center-stage ${mode === 'room' ? `room-split layout-${roomLayout}` : ''}`}>
            {mode === 'room' && roomLayout !== '3d' && <FloorPlan />}
            <main className="viewport" style={mode === 'room' && roomLayout === 'plan' ? { display: 'none' } : undefined}>
              <Scene />
              <ViewBar />
              <StartScreen />
            </main>
            {mode === 'room' && (
              <div className="layout-switch">
                {(
                  [
                    ['plan', 'Alaprajz'],
                    ['split', 'Mindkettő'],
                    ['3d', '3D'],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} className={roomLayout === k ? 'on' : ''} onClick={() => setRoomLayout(k)}>
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!simple && bottomTab !== 'none' && <CutList />}
        </div>
        {showRight && pane.right.collapsed ? (
          <CollapsedRail side="right" label={simple ? 'Lépések' : 'Tulajdonságok'} onOpen={() => pane.collapse('right', false)} />
        ) : simple ? (
          <Guide />
        ) : (
          docks.inspector && <Inspector />
        )}
      </div>
      <StatusBar />
      <StorageBanner />
      <LibraryDialog />
      {newCabinetOpen && <NewCabinetDialog onClose={() => setNewCabinetOpen(false)} />}
      {constructionOpen && <ConstructionDialog onClose={() => setConstructionOpen(false)} />}
      <ShapeEditor />
      <SketchEditor />
      <TemplateGallery />
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      <input
        ref={registerFileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importProjectFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

type PaneState = { w: number; collapsed: boolean };
const PANE_KEY = 'butortervezo.panelek';
const PANE_LIMITS = { left: [180, 520], right: [280, 640] } as const;

/** Bal (fa) és jobb (Tulajdonságok) panel szélessége és összecsukása, a böngészőben megjegyezve. */
function usePaneSizes(simple: boolean) {
  const key = `${PANE_KEY}.${simple ? 'egyszeru' : 'szakerto'}`;
  const def = { left: { w: simple ? 220 : 260, collapsed: false }, right: { w: simple ? 380 : 340, collapsed: false } };
  const read = (): { left: PaneState; right: PaneState } => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null');
      return v?.left && v?.right ? v : def;
    } catch {
      return def;
    }
  };
  const [st, setSt] = useState(read);
  useEffect(() => setSt(read()), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (n: { left: PaneState; right: PaneState }) => {
    setSt(n);
    localStorage.setItem(key, JSON.stringify(n));
    // A 3D nézet a méretváltozást a resize eseményből veszi át.
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  const clamp = (side: 'left' | 'right', w: number) => Math.round(Math.min(PANE_LIMITS[side][1], Math.max(PANE_LIMITS[side][0], w)));
  return {
    left: st.left,
    right: st.right,
    setLeft: (w: number) => save({ ...st, left: { ...st.left, w: clamp('left', w) } }),
    setRight: (w: number) => save({ ...st, right: { ...st.right, w: clamp('right', w) } }),
    collapse: (side: 'left' | 'right', collapsed: boolean) => save({ ...st, [side]: { ...st[side], collapsed } }),
  };
}

/** Húzható elválasztó a panel szélén; dupla kattintás: összecsukás. */
function Splitter({ side, x, onDrag, onCollapse }: { side: 'left' | 'right'; x: number; onDrag: (w: number) => void; onCollapse: () => void }) {
  const [drag, setDrag] = useState(false);
  return (
    <div
      className={`pane-splitter ${side} ${drag ? 'on' : ''}`}
      style={side === 'left' ? { left: x - 4 } : { right: x - 4 }}
      title="Húzd a szélesség állításához · dupla kattintás: összecsukás"
      onDoubleClick={onCollapse}
      onPointerDown={(e) => {
        e.preventDefault();
        const start = e.clientX;
        const w0 = x;
        setDrag(true);
        const move = (ev: PointerEvent) => onDrag(side === 'left' ? w0 + (ev.clientX - start) : w0 - (ev.clientX - start));
        const up = () => {
          setDrag(false);
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      }}
    >
      <button
        className="pane-collapse"
        title="Panel összecsukása"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onCollapse}
      >
        {side === 'left' ? '‹' : '›'}
      </button>
    </div>
  );
}

/** Összecsukott panel: keskeny sáv függőleges felirattal, kattintásra kinyílik. */
function CollapsedRail({ side, label, onOpen }: { side: 'left' | 'right'; label: string; onOpen: () => void }) {
  return (
    <button className={`collapsed-rail ${side}`} onClick={onOpen} title={`${label} kinyitása`}>
      <span className="cr-arrow">{side === 'left' ? '›' : '‹'}</span>
      <span className="cr-label">{label}</span>
    </button>
  );
}

function useShortcuts(onHelp: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const s = useStore.getState();
      if (s.shapeEditor || s.sketch || s.galleryOpen) return; // a saját ablakok saját billentyűket kezelnek
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod) {
        if (k === 'z') s[e.shiftKey ? 'redo' : 'undo']();
        else if (k === 'y') s.redo();
        else if (k === 's') saveToFile();
        else if (k === 'o') openFromFile();
        else if (k === 'd' && s.selectedCabinetId) s.duplicateCabinet(s.selectedCabinetId);
        else if (k === 'c' && s.selectedZoneId) s.copyZone();
        else if (k === 'v' && s.selectedZoneId) s.pasteZone();
        else return;
        e.preventDefault();
        return;
      }
      if (e.altKey) return;
      if (s.editorMode === 'room') {
        if (k === 'w') s.setRoomTool(s.roomTool === 'draw' ? 'select' : 'draw');
        else if (k === 'g') s.toggleMagnet();
        else if (k === 'f') s.requestFit();
        else if (e.key === 'Delete' || e.key === 'Backspace') {
          const wId = s.selectedWallId;
          if (!wId) return;
          if (s.selectedOpeningId) {
            const oid = s.selectedOpeningId;
            s.setWalls((ws) => ws.map((w) => (w.id === wId ? { ...w, openings: w.openings.filter((o) => o.id !== oid) } : w)));
            s.selectWall(wId);
          } else {
            s.setWalls((ws) => ws.filter((w) => w.id !== wId));
            s.selectWall(null);
          }
        } else if (e.key === 'Escape') {
          if (s.roomTool === 'draw') s.setRoomTool('select');
          else if (s.selectedOpeningId) s.selectWall(s.selectedWallId);
          else if (s.selectedWallId) s.selectWall(null);
          else s.exitRoom();
        } else if (e.key === '?') onHelp();
        else {
          const v: Record<string, Parameters<typeof s.setView>[0]> = { '1': 'front', '2': 'back', '3': 'left', '4': 'right', '5': 'top', '0': 'iso' };
          if (v[e.key]) s.setView(v[e.key]);
          else return;
        }
        e.preventDefault();
        return;
      }
      const views: Record<string, Parameters<typeof s.setView>[0]> = { '1': 'front', '2': 'back', '3': 'left', '4': 'right', '5': 'top', '0': 'iso' };
      if (views[e.key]) s.setView(views[e.key]);
      else if (k === 'f') s.requestFit();
      else if (k === 'n' && s.editorMode === 'project' && s.uiMode === 'expert') s.setNewCabinetOpen(true);
      else if (k === 'k') s.setGalleryOpen(true);
      else if (k === 'd') {
        const sel = s.project.cabinets.find((c) => c.id === s.selectedCabinetId);
        s.openSketch(sel && !sel.board ? sel.id : null);
      }
      else if (k === 'g') s.toggleMagnet();
      else if (k === 't') s.toggleDoors();
      else if (k === 'm') s.toggleDims();
      else if (k === 'e') s.toggleExploded();
      else if (k === 'r' && s.selectedCabinetId && s.editorMode === 'project') s.rotateCabinet(s.selectedCabinetId, 90);
      else if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === '?') onHelp();
      else if (e.key === 'Enter' && s.editorMode === 'project' && s.selectedCabinetId && s.uiMode === 'expert') s.enterCabinet(s.selectedCabinetId);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedShelf) {
        deleteSelectedShelf();
      } else if (e.key === 'Escape' && s.selectedShelf) {
        s.selectShelf(s.selectedShelf.cabinetId, null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedCabinetId && s.editorMode === 'project' && !s.selectedZoneId) {
        s.removeCabinet(s.selectedCabinetId);
      } else if (e.key === 'Escape') {
        const cab = s.project.cabinets.find((c) => c.id === s.selectedCabinetId);
        if (s.placeTool) s.setPlaceTool(null);
        else if (s.editorMode === 'cabinet') {
          // Előbb a zónafában lépünk feljebb, a belső térről pedig vissza a projekthez.
          if (cab && s.selectedZoneId && s.selectedZoneId !== cab.root.id) s.selectParentZone();
          else s.exitCabinet();
        } else if (s.selectedZoneId) s.selectParentZone();
        else s.selectCabinet(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onHelp]);
}

function TopBar({ onHelp }: { onHelp: () => void }) {
  const project = useStore((s) => s.project);
  const rename = useStore((s) => s.renameProject);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const undoLabel = useStore((s) => s.pastLabels[s.pastLabels.length - 1]);
  const redoLabel = useStore((s) => s.futureLabels[0]);
  const setLibraryOpen = useStore((s) => s.setLibraryOpen);
  const uiMode = useStore((s) => s.uiMode);
  const setUiMode = useStore((s) => s.setUiMode);

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo">
          <Icon.cube />
        </span>
      </div>
      {uiMode === 'expert' && <MenuBar onHelp={onHelp} />}
      <div className="tb-group">
        <button className="icon-btn" onClick={undo} disabled={!canUndo} title={`Visszavonás${undoLabel ? `: ${undoLabel}` : ''} (Ctrl+Z)`}>
          <Icon.undo />
        </button>
        <button className="icon-btn" onClick={redo} disabled={!canRedo} title={`Újra${redoLabel ? `: ${redoLabel}` : ''} (Ctrl+Y)`}>
          <Icon.redo />
        </button>
      </div>
      <div className="project-name">
        <TextField value={project.name} onChange={rename} />
      </div>
      <div className="spacer" />
      <div className="mode-switch" role="radiogroup" aria-label="Felület">
        <button className={uiMode === 'simple' ? 'on' : ''} onClick={() => setUiMode('simple')} title="Vezetett tervezés lépésenként, kezdőknek és ügyfeleknek">
          Egyszerű
        </button>
        <button className={uiMode === 'expert' ? 'on' : ''} onClick={() => setUiMode('expert')} title="Teljes, Polyboard-szerű szerkesztő: rekeszek, szerkezet, listák">
          Szakértő
        </button>
      </div>
      {uiMode === 'expert' && (
        <button className="btn ghost" onClick={() => setLibraryOpen(true)} title="Anyagok, élzárók, vasalatok">
          <Icon.list /> Könyvtár
        </button>
      )}
      <ServerProjects />
    </header>
  );
}

/** Ha a böngésző tárolója betelt, itt látszik: fájlba mentés vagy az utolsó jó állapot. */
function StorageBanner() {
  const error = useStore((s) => s.storageError);
  if (!error) return null;
  return (
    <div className="storage-banner" role="alert">
      <span>{error}</span>
      <button className="btn" onClick={saveToFile}>
        <Icon.download /> Mentés fájlba
      </button>
      <button
        className="btn ghost"
        title="A legutóbbi sikeres böngészős mentés visszaállítása"
        onClick={() => {
          if (confirm('Visszaállítod az utolsó jó böngészős mentést? A mostani nem mentett módosítások elvesznek.')) restoreLocalBackup();
        }}
      >
        Utolsó jó állapot
      </button>
    </div>
  );
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['Dupla kattintás / Enter', 'Szekrény szerkesztő megnyitása'],
    ['Esc', 'Feljebb a zónafában, végül vissza a projekthez'],
    ['1 / 2 / 3 / 4 / 5 / 0', 'Szemből / hátulról / balról / jobbról / felülről / térhatású'],
    ['Hol állítom? (Tulajdonságok teteje)', 'Beállítás keresése: írd be pl. „lábazat”, „pánt”, „élzáró”, és odavisz'],
    ['N', 'Új szekrény (típus, méretek, előnézet)'],
    ['K', 'Sablontár: kész bútorok és saját sablonok'],
    ['D', 'Rajzold meg elölnézetből (kijelölt szekrény, vagy új bútor)'],
    ['Dupla kattintás a Helyiségre', 'Helyiség szerkesztő: falak, sarokszögek, nyílások'],
    ['W (helyiségben)', 'Fal rajzolása; közben szám + Enter = pontos hossz, Esc = kész'],
    ['Del (helyiségben)', 'Kijelölt fal vagy nyílás törlése'],
    ['✥ fogantyú húzása / Shift + húzás', 'Szekrény mozgatása (mágneses illesztés; a falakon túl nem tehető)'],
    ['Narancs nyilak', 'Szélesség, magasság, mélység húzással'],
    ['G / Alt húzás közben', 'Mágnes be/ki / ideiglenesen ki'],
    ['F', 'Igazítás a képernyőre'],
    ['T', 'Ajtók és fiókok nyitása'],
    ['M', 'Méretek be/ki'],
    ['Vasalatok megjelenítése', 'Pántok, polctartók, sínek és fúrási pontok a 3D nézetben'],
    ['E', 'Robbantott nézet'],
    ['R', 'Kijelölt szekrény forgatása 90°-kal'],
    ['Ctrl+C / Ctrl+V', 'Zóna másolása / beillesztése'],
    ['Ctrl+D', 'Szekrény duplikálása'],
    ['Del', 'Szekrény törlése (projektben)'],
    ['Ctrl+Z / Ctrl+Y', 'Visszavonás / újra'],
    ['Ctrl+S / Ctrl+O', 'Mentés fájlba / megnyitás fájlból'],
  ];
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal help" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>Használat</h2>
          <button className="icon-btn" onClick={onClose}>
            <Icon.x />
          </button>
        </header>
        <p className="muted small">
          A munka két szerkesztőben folyik. <b>Projektben</b> a szekrényeket helyezed el a helyiségben. Egy szekrényre duplán
          kattintva a <b>szekrény szerkesztő</b> nyílik: itt a kijelölt zónába osztóelemeket, polcokat, ajtókat és fiókokat teszel
          az eszközszalagról. Minden beállítás egy helyen van: jobbra, a Tulajdonságoknál (Szekrény és Rekesz fül); a nézetsáv
          csak a megjelenítést kapcsolja (falak, vasalatok, méretek).
        </p>
        <table className="keys">
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <td>
                  <kbd>{k}</kbd>
                </td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
