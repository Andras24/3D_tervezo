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
  useShortcuts(() => setHelp(true));
  return (
    <div className="app">
      <TopBar onHelp={() => setHelp(true)} />
      <Ribbon />
      <div className={`workspace ${docks.inspector ? '' : 'no-right'}`}>
        <div className="left-col">
          {docks.tree && <ProjectTree />}
          <ViewDocks />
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
          {bottomTab !== 'none' && <CutList />}
        </div>
        {docks.inspector && <Inspector />}
      </div>
      <StatusBar />
      <StorageBanner />
      <LibraryDialog />
      {newCabinetOpen && <NewCabinetDialog onClose={() => setNewCabinetOpen(false)} />}
      {constructionOpen && <ConstructionDialog onClose={() => setConstructionOpen(false)} />}
      <ShapeEditor />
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

function useShortcuts(onHelp: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const s = useStore.getState();
      if (s.shapeEditor) return; // a lapalak-szerkesztő saját billentyűket kezel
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
      else if (k === 'n' && s.editorMode === 'project') s.setNewCabinetOpen(true);
      else if (k === 'g') s.toggleMagnet();
      else if (k === 't') s.toggleDoors();
      else if (k === 'm') s.toggleDims();
      else if (k === 'e') s.toggleExploded();
      else if (k === 'r' && s.selectedCabinetId && s.editorMode === 'project') s.rotateCabinet(s.selectedCabinetId, 90);
      else if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === '?') onHelp();
      else if (e.key === 'Enter' && s.editorMode === 'project' && s.selectedCabinetId) s.enterCabinet(s.selectedCabinetId);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedCabinetId && s.editorMode === 'project' && !s.selectedZoneId) {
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

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo">
          <Icon.cube />
        </span>
      </div>
      <MenuBar onHelp={onHelp} />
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
      <button className="btn ghost" onClick={() => setLibraryOpen(true)} title="Anyagok, élzárók, vasalatok">
        <Icon.list /> Könyvtár
      </button>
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
    ['N', 'Új szekrény (típus, méretek, előnézet)'],
    ['Dupla kattintás a Helyiségre', 'Helyiség szerkesztő: falak, sarokszögek, nyílások'],
    ['W (helyiségben)', 'Fal rajzolása; közben szám + Enter = pontos hossz, Esc = kész'],
    ['Del (helyiségben)', 'Kijelölt fal vagy nyílás törlése'],
    ['Húzás a szekrényen', 'Szabad mozgatás a padlón (mágneses illesztés a szekrényekhez, falakhoz)'],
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
          az eszközszalagról, a részleteket jobbra a tulajdonságoknál állítod.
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
