import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PRESETS } from '../model/presets';
import { useStore } from '../store';
import {
  exportCutListCsv,
  exportDrillListCsv,
  exportHardwareCsv,
  exportMaterialsCsv,
  newProjectAction,
  openFromFile,
  saveToFile,
  screenshot,
  toggleFullscreen,
} from './actions';

export type MenuItem =
  | { kind?: 'item'; label: string; shortcut?: string; action: () => void; disabled?: boolean; checked?: boolean }
  | { kind: 'sep' }
  | { kind: 'sub'; label: string; items: MenuItem[] };

interface Menu {
  label: string;
  items: () => MenuItem[];
}

/** A Polyboard menüszerkezetét követő, de egyszerűsített menüsor. */
export function MenuBar({ onHelp }: { onHelp: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open == null) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const st = useStore;
  const menus: Menu[] = [
    {
      label: 'Fájl',
      items: () => [
        { label: 'Új projekt', action: newProjectAction },
        { label: 'Megnyitás fájlból…', shortcut: 'Ctrl+O', action: openFromFile },
        { label: 'Mentés fájlba', shortcut: 'Ctrl+S', action: saveToFile },
        { kind: 'sep' },
        { label: 'Kép mentése (PNG)', action: screenshot },
        { label: 'Szabásjegyzék exportálása (CSV)', action: exportCutListCsv },
        { label: 'Anyagigény (táblák) exportálása (CSV)', action: exportMaterialsCsv },
        { label: 'Vasalatlista exportálása (CSV)', action: exportHardwareCsv },
        { label: 'Furatlista exportálása (CSV)', action: exportDrillListCsv },
      ],
    },
    {
      label: 'Szerkesztés',
      items: () => {
        const s = st.getState();
        const sel = s.selectedCabinetId;
        return [
          { label: `Visszavonás${s.pastLabels.length ? `: ${s.pastLabels[s.pastLabels.length - 1]}` : ''}`, shortcut: 'Ctrl+Z', action: s.undo, disabled: !s.past.length },
          { label: `Újra${s.futureLabels.length ? `: ${s.futureLabels[0]}` : ''}`, shortcut: 'Ctrl+Y', action: s.redo, disabled: !s.future.length },
          { kind: 'sep' },
          { label: 'Zóna másolása', shortcut: 'Ctrl+C', action: s.copyZone, disabled: !s.selectedZoneId },
          { label: 'Zóna beillesztése', shortcut: 'Ctrl+V', action: s.pasteZone, disabled: !s.selectedZoneId || !s.zoneClipboard },
          { label: 'Zóna kiürítése', action: s.clearZone, disabled: !s.selectedZoneId },
          { kind: 'sep' },
          { label: 'Szekrény duplikálása', shortcut: 'Ctrl+D', action: () => sel && s.duplicateCabinet(sel), disabled: !sel },
          { label: 'Szekrény törlése', shortcut: 'Del', action: () => sel && s.removeCabinet(sel), disabled: !sel },
        ];
      },
    },
    {
      label: 'Nézet',
      items: () => {
        const s = st.getState();
        return [
          { label: 'Szemből', shortcut: '1', action: () => s.setView('front') },
          { label: 'Hátulról', shortcut: '2', action: () => s.setView('back') },
          { label: 'Balról', shortcut: '3', action: () => s.setView('left') },
          { label: 'Jobbról', shortcut: '4', action: () => s.setView('right') },
          { label: 'Felülről', shortcut: '5', action: () => s.setView('top') },
          { label: 'Térhatású (jobbról)', shortcut: '0', action: () => s.setView('iso') },
          { label: 'Térhatású (balról)', action: () => s.setView('iso-left') },
          { label: 'Igazítás a képernyőre', shortcut: 'F', action: s.requestFit },
          { kind: 'sep' },
          { label: 'Tömör', action: () => s.setRenderStyle('solid'), checked: s.renderStyle === 'solid' },
          { label: 'Átlátszó (takart élek)', action: () => s.setRenderStyle('xray'), checked: s.renderStyle === 'xray' },
          { label: 'Drótváz', action: () => s.setRenderStyle('wire'), checked: s.renderStyle === 'wire' },
          { kind: 'sep' },
          { label: 'Perspektivikus', action: () => s.setProjection('persp'), checked: s.projection === 'persp' },
          { label: 'Ortogonális', action: () => s.setProjection('ortho'), checked: s.projection === 'ortho' },
          { kind: 'sep' },
          { label: 'Ajtók és fiókok nyitva', shortcut: 'T', action: s.toggleDoors, checked: s.doorsOpen },
          { label: 'Frontok elrejtése', action: s.toggleFronts, checked: s.frontsHidden },
          { label: 'Méretek', shortcut: 'M', action: s.toggleDims, checked: s.showDims },
          { label: 'Vasalatok 3D-ben', action: s.toggleHardware, checked: s.showHardware },
          { label: 'Átlátszó frontok', action: () => s.setHwXray(s.showHardware && s.hwXray === 'all' ? 'off' : 'all'), checked: s.showHardware && s.hwXray === 'all' },
          { label: 'Robbantott nézet', shortcut: 'E', action: s.toggleExploded, checked: s.exploded },
          { label: 'Mágneses illesztés', shortcut: 'G', action: s.toggleMagnet, checked: s.magnet },
          {
            label: 'Falak megjelenítése',
            action: () => s.commit((p) => ({ ...p, room: { ...p.room, showWalls: !p.room.showWalls } }), 'Falak megjelenítése'),
            checked: s.project.room.showWalls,
          },
          { kind: 'sep' },
          {
            kind: 'sub',
            label: 'Panelek',
            items: [
              { label: 'Projekt / szekrény fa', action: () => s.toggleDock('tree'), checked: s.docks.tree },
              { label: 'Tulajdonságok', action: () => s.toggleDock('inspector'), checked: s.docks.inspector },
              { label: s.editorMode === 'cabinet' ? '3D előnézet' : 'Alaprajz', action: () => s.toggleDock('preview'), checked: s.docks.preview },
              { label: 'Oldalnézet (szekrény szerkesztőben)', action: () => s.toggleDock('side'), checked: s.docks.side },
              { kind: 'sep' },
              { label: 'Ablakelrendezés alaphelyzetbe', action: s.resetDocks },
            ],
          },
          { label: 'Látványterv', action: () => s.setViewMode(s.viewMode === 'render' ? 'edit' : 'render'), checked: s.viewMode === 'render' },
          { label: 'Teljes képernyő', shortcut: 'F11', action: toggleFullscreen },
        ];
      },
    },
    {
      label: 'Szekrény',
      items: () => {
        const s = st.getState();
        const sel = s.selectedCabinetId;
        return [
          { label: 'Új szekrény…', shortcut: 'N', action: () => s.setNewCabinetOpen(true) },
          { kind: 'sub', label: 'Gyors minta', items: PRESETS.map((p) => ({ label: p.label, action: () => s.addCabinet(p.make()) })) },
          { kind: 'sep' },
          { label: 'Szekrény szerkesztése', shortcut: 'Enter', action: () => s.enterCabinet(sel), disabled: !s.project.cabinets.length || s.editorMode === 'cabinet' },
          { label: 'Vissza a projekthez', shortcut: 'Esc', action: s.exitCabinet, disabled: s.editorMode !== 'cabinet' },
          { kind: 'sep' },
          { label: 'Tükrözés', action: () => sel && s.mirrorCabinet(sel), disabled: !sel },
          { label: 'Forgatás 90°-kal', shortcut: 'R', action: () => sel && s.rotateCabinet(sel, 90), disabled: !sel },
        ];
      },
    },
    {
      label: 'Listák',
      items: () => {
        const s = st.getState();
        return [
          { label: 'Szabásjegyzék', action: () => s.setBottomTab('cutlist'), checked: s.bottomTab === 'cutlist' },
          { label: 'Vasalatlista', action: () => s.setBottomTab('hardware'), checked: s.bottomTab === 'hardware' },
          { label: 'Költségbecslés', action: () => s.setBottomTab('cost'), checked: s.bottomTab === 'cost' },
          ...(s.bottomTab === 'none'
            ? []
            : [{ label: 'Listák elrejtése', action: () => s.setBottomTab('none'), disabled: false }]),
        ];
      },
    },
    {
      label: 'Beállítások',
      items: () => {
        const s = st.getState();
        return [
          { label: 'Anyag- és vasalatkönyvtár…', action: () => s.setLibraryOpen(true) },
          { label: 'Szabályok: alapértelmezések új szekrényekhez…', action: () => s.setConstructionOpen(true) },
          { label: 'Helyiség és projekt adatai', action: () => (s.exitCabinet(), s.selectCabinet(null)) },
          { label: 'Helyiség szerkesztése (falak, nyílások)…', action: () => s.enterRoom() },
        ];
      },
    },
    {
      label: 'Súgó',
      items: () => [{ label: 'Gyorsbillentyűk és használat', shortcut: '?', action: onHelp }],
    },
  ];

  return (
    <div className="menubar" ref={ref} role="menubar">
      {menus.map((m, i) => (
        <div key={m.label} className="menu-root">
          <button
            className={open === i ? 'on' : ''}
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen(open === i ? null : i);
            }}
            onMouseEnter={() => open != null && setOpen(i)}
          >
            {m.label}
          </button>
          {open === i && <MenuList items={m.items()} onDone={() => setOpen(null)} />}
        </div>
      ))}
    </div>
  );
}

export function MenuList({ items, onDone, sub }: { items: MenuItem[]; onDone: () => void; sub?: boolean }) {
  return (
    <ul className={`menu-pop ${sub ? 'sub' : ''}`} role="menu">
      {items.map((it, i) => {
        if (it.kind === 'sep') return <li key={i} className="menu-sep" />;
        if (it.kind === 'sub') return <SubMenu key={i} label={it.label} items={it.items} onDone={onDone} />;
        return (
          <li key={i}>
            <button
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                onDone();
                it.action();
              }}
            >
              <span className="check">{it.checked ? '✓' : ''}</span>
              <span className="label">{it.label}</span>
              {it.shortcut && <kbd>{it.shortcut}</kbd>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SubMenu({ label, items, onDone }: { label: string; items: MenuItem[]; onDone: () => void }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <li className="has-sub" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button onClick={() => setOpen(true)}>
        <span className="check" />
        <span className="label">{label}</span>
        <span className="sub-arrow">›</span>
      </button>
      {open && <MenuList items={items} onDone={onDone} sub />}
    </li>
  );
}
