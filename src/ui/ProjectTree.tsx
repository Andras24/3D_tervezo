import { isDrawerStack, isInnerHost, partNumber, visualOrder, isInnerStack } from '../model/zones';
import { useState } from 'react';
import type { Cabinet, Zone } from '../model/types';
import { zoneLabel } from '../model/zones';
import { OPENING_LABEL } from '../model/walls';
import { useStore } from '../store';
import { Icon } from './icons';

/**
 * Bal oldali fa: projekt → szekrények → zónák. Kattintás kijelöl, dupla kattintás
 * egy szekrényen megnyitja a szekrény szerkesztőt.
 */
export function ProjectTree() {
  const project = useStore((s) => s.project);
  const mode = useStore((s) => s.editorMode);
  const selectedId = useStore((s) => s.selectedCabinetId);
  const cabinets = mode === 'cabinet' ? project.cabinets.filter((c) => c.id === selectedId) : mode === 'room' ? [] : project.cabinets;
  const [view, setView] = useState<'tree' | 'list'>('tree');

  return (
    <aside className="dock left">
      <div className="dock-head">
        <h3>{mode === 'cabinet' ? 'Szekrény felépítése' : mode === 'room' ? 'Helyiség' : 'Projekt'}</h3>
        {mode === 'project' ? (
          <div className="mini-seg">
            <button className={view === 'tree' ? 'on' : ''} onClick={() => setView('tree')}>
              Fa
            </button>
            <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')} title="Szekrénylista: azonos szekrények összevonva">
              Lista
            </button>
          </div>
        ) : null}
      </div>
      {mode === 'project' && view === 'list' ? (
        <CabinetList />
      ) : (
      <div className="tree">
        {mode !== 'cabinet' && <RoomNode />}
        {cabinets.map((c) => (
          <CabinetNode key={c.id} cab={c} expanded={mode === 'cabinet' || c.id === selectedId} />
        ))}
        {mode === 'project' && project.cabinets.length === 0 && <p className="muted small pad">Még nincs szekrény. Válassz egy mintát az eszközszalagon.</p>}
      </div>
      )}
      <div className="dock-foot muted small">
        {mode === 'cabinet' ? 'Kattints egy zónára a fában vagy a 3D nézetben.' : mode === 'room' ? 'Kattints egy falra vagy nyílásra. Esc: vissza a projekthez.' : 'Dupla kattintás: szekrény vagy helyiség szerkesztése'}
      </div>
    </aside>
  );
}

function CabinetNode({ cab, expanded }: { cab: Cabinet; expanded: boolean }) {
  const selected = useStore((s) => s.selectedCabinetId === cab.id);
  const zoneSelected = useStore((s) => s.selectedCabinetId === cab.id && !!s.selectedZoneId);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const enter = useStore((s) => s.enterCabinet);
  const mode = useStore((s) => s.editorMode);
  return (
    <div className="tree-node">
      <button
        className={`tree-row cab ${selected && !zoneSelected ? 'on' : selected ? 'path' : ''}`}
        onClick={() => selectCabinet(cab.id)}
        onDoubleClick={() => mode === 'project' && enter(cab.id)}
      >
        {cab.board ? <Icon.sheets /> : <Icon.cabinet />}
        <span className="t-name">{cab.name}</span>
        <span className="t-meta">
          {cab.width}×{cab.height}×{cab.depth}
        </span>
      </button>
      {expanded && !cab.board && (
        <div className="tree-children">
          <ZoneNode cab={cab} zone={cab.root} label="Belső tér" depth={1} num="" />
        </div>
      )}
    </div>
  );
}

function ZoneNode({ cab, zone, label, depth, num }: { cab: Cabinet; zone: Zone; label: string; depth: number; num: string }) {
  const [open, setOpen] = useState(true);
  const selected = useStore((s) => s.selectedCabinetId === cab.id && s.selectedZoneId === zone.id);
  const selectZone = useStore((s) => s.selectZone);
  const enter = useStore((s) => s.enterCabinet);
  const mode = useStore((s) => s.editorMode);
  const kids = zone.split?.children ?? [];
  // A rész sorszáma a szülő sorszámával együtt: 1., 2., majd 2.1, 2.2 – így két ágon sem ismétlődik.
  // Egymás fölötti részek felülről lefelé, mint a 3D-ben.
  const partNum = (i: number) => (num ? `${num}.${partNumber(zone, i)}` : `${partNumber(zone, i)}`);
  const stack = isDrawerStack(zone);
  const host = isInnerHost(zone);
  const partName = (i: number) => (host ? `${partNum(i)}. ${isInnerStack(kids[i]) ? (isDrawerStack(kids[i]) ? 'belső fiókok' : 'belső fiók') : 'a fiók doboza'}` : stack ? `${partNum(i)}. ${isInnerStack(zone) ? 'belső fiók' : 'fiók'} felülről` : `${partNum(i)}. rész ${zone.split?.dir === 'v' ? 'balról' : 'felülről'}`);
  return (
    <div className="tree-node">
      <div className="tree-line" style={{ paddingLeft: depth * 12 }}>
        {kids.length ? (
          <button className={`twisty ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-label="Kinyit/becsuk">
            <Icon.chevron />
          </button>
        ) : (
          <span className="twisty" />
        )}
        <button
          className={`tree-row zone ${selected ? 'on' : ''}`}
          onClick={() => selectZone(cab.id, zone.id)}
          onDoubleClick={() => mode === 'project' && enter(cab.id)}
        >
          {stack ? <Icon.drawer /> : zone.split ? zone.split.dir === 'v' ? <Icon.dividerV /> : <Icon.dividerH /> : <Icon.zone />}
          <span className="t-name">{label}</span>
          <span className="t-meta">{zoneLabel(zone)}</span>
        </button>
      </div>
      {open &&
        visualOrder(kids, zone.split?.dir === 'h').map(({ item: k, index: i }) => <ZoneNode key={k.id} cab={cab} zone={k} label={partName(i)} depth={depth + 1} num={partNum(i)} />)}
    </div>
  );
}

/** Szekrénylista (Polyboard: Szekrény lista): azonos nevű és méretű szekrények egy sorban, darabszámmal. */
function CabinetList() {
  const cabinets = useStore((s) => s.project.cabinets);
  const selectedId = useStore((s) => s.selectedCabinetId);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const enter = useStore((s) => s.enterCabinet);
  const groups = new Map<string, Cabinet[]>();
  for (const c of cabinets) {
    const k = `${c.name}|${c.width}|${c.height}|${c.depth}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  return (
    <div className="cab-list">
      <table>
        <thead>
          <tr>
            <th>Db</th>
            <th>Név</th>
            <th>M</th>
            <th>Sz</th>
            <th>Mé</th>
          </tr>
        </thead>
        <tbody>
          {[...groups.values()].map((g) => {
            const c = g[0];
            const on = g.some((x) => x.id === selectedId);
            return (
              <tr key={c.id} className={on ? 'on' : ''} onClick={() => selectCabinet(c.id)} onDoubleClick={() => enter(c.id)}>
                <td>{g.length}</td>
                <td className="nm">{c.name}</td>
                <td>{c.height}</td>
                <td>{c.width}</td>
                <td>{c.depth}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const OPENING_ICON = { window: Icon.window, door: Icon.doorOpening, arch: Icon.arch, header: Icon.header } as const;

/** A helyiség a fában: falak és a rajtuk lévő nyílások. Kattintás a helyiség szerkesztőbe visz. */
function RoomNode() {
  const room = useStore((s) => s.project.room);
  const mode = useStore((s) => s.editorMode);
  const selectedCab = useStore((s) => s.selectedCabinetId);
  const wallId = useStore((s) => s.selectedWallId);
  const openingId = useStore((s) => s.selectedOpeningId);
  const enterRoom = useStore((s) => s.enterRoom);
  const selectWall = useStore((s) => s.selectWall);
  const selectCabinet = useStore((s) => s.selectCabinet);
  const [open, setOpen] = useState(false);
  const walls = room.walls ?? [];
  const inRoom = mode === 'room';
  const expanded = inRoom || open;
  const pick = (w: string | null, o: string | null = null) => (inRoom ? selectWall(w, o) : enterRoom(w, o));
  return (
    <div className="tree-node">
      <div className="tree-line">
        <button className={`twisty ${expanded ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-label="Kinyit/becsuk">
          <Icon.chevron />
        </button>
        <button
          className={`tree-row root ${(inRoom && !wallId) || (!inRoom && !selectedCab) ? 'on' : ''}`}
          onClick={() => (inRoom ? selectWall(null) : selectCabinet(null))}
          onDoubleClick={() => !inRoom && enterRoom()}
          title="Dupla kattintás: helyiség szerkesztő"
        >
          <Icon.room />
          <span className="t-name">Helyiség</span>
          <span className="t-meta">
            {room.width / 1000} × {room.depth / 1000} m
          </span>
        </button>
      </div>
      {expanded && (
        <div className="tree-children">
          {walls.map((w) => (
            <div key={w.id}>
              <div className="tree-line" style={{ paddingLeft: 12 }}>
                <span className="twisty" />
                <button className={`tree-row zone ${inRoom && wallId === w.id && !openingId ? 'on' : ''}`} onClick={() => pick(w.id)}>
                  <Icon.wallAdd />
                  <span className="t-name">{w.name}</span>
                  <span className="t-meta">{Math.round(Math.hypot(w.x2 - w.x1, w.z2 - w.z1))}</span>
                </button>
              </div>
              {w.openings.map((o) => {
                const I = OPENING_ICON[o.type];
                return (
                  <div key={o.id} className="tree-line" style={{ paddingLeft: 30 }}>
                    <span className="twisty" />
                    <button className={`tree-row zone ${inRoom && openingId === o.id ? 'on' : ''}`} onClick={() => pick(w.id, o.id)}>
                      <I />
                      <span className="t-name">{OPENING_LABEL[o.type]}</span>
                      <span className="t-meta">{o.width}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          {!inRoom && (
            <div className="tree-line" style={{ paddingLeft: 12 }}>
              <span className="twisty" />
              <button className="tree-row zone add" onClick={() => enterRoom()}>
                <Icon.wallDraw />
                <span className="t-name">Helyiség szerkesztése…</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
