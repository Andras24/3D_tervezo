import { useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { OpeningType, Room, Wall, WallOpening } from '../model/types';
import {
  addOpening,
  cornerAngle,
  flipWall,
  HEADER_DEFAULT,
  headerHeight,
  lShapeWalls,
  makeWall,
  nextWallNumber,
  OPENING_LABEL,
  openingTopPath,
  prevWall,
  rectWalls,
  resizeRoom,
  setCornerAngle,
  setWallAngle,
  setWallLength,
  splitWall,
  wallAngle,
  wallHeight,
  wallLength,
  wallOutline,
  wallsBox,
  wallWarnings,
} from '../model/walls';
import { useStore } from '../store';
import { ColorField, FLOOR_SWATCHES, JOINERY_SWATCHES, WALL_SWATCHES } from './ColorField';
import { NumberField, Section, TextField } from './controls';
import { Icon } from './icons';

const ACCENT = '#ea580c';

/** Tulajdonságok a helyiség szerkesztőben: helyiség, kijelölt fal, kijelölt nyílás. */
export function RoomInspector() {
  const room = useStore((s) => s.project.room);
  const wallId = useStore((s) => s.selectedWallId);
  const wall = (room.walls ?? []).find((w) => w.id === wallId) ?? null;
  return wall ? <WallInspector wall={wall} room={room} /> : <RoomProps room={room} />;
}

const OPENING_TYPES: { type: OpeningType; icon: ReactNode; hint: string }[] = [
  { type: 'window', icon: <Icon.window />, hint: 'Ablak parapet- és nyílásmagassággal' },
  { type: 'door', icon: <Icon.doorOpening />, hint: 'Ajtó nyitásiránnyal, vagy ajtólap nélküli átjáró' },
  { type: 'arch', icon: <Icon.arch />, hint: 'Boltíves átjáró, állítható ívmagassággal' },
  { type: 'header', icon: <Icon.header />, hint: 'Egyenes tetejű átjáró, fölötte állítható magasságú felső elem (szemöldök)' },
];

// ---------------------------------------------------------------------------
// Helyiség (nincs kijelölt fal)
// ---------------------------------------------------------------------------

function RoomProps({ room }: { room: Room }) {
  const commit = useStore((s) => s.commit);
  const setWalls = useStore((s) => s.setWalls);
  const selectWall = useStore((s) => s.selectWall);
  const setTool = useStore((s) => s.setRoomTool);
  const setRoom = (patch: Partial<Room>) => commit((p) => ({ ...p, room: { ...p.room, ...patch } }), 'Helyiség beállítása');
  const walls = room.walls ?? [];
  const b = wallsBox(walls);
  const W = b ? Math.round(b.x1 - Math.min(0, b.x0)) : room.width;
  const D = b ? Math.round(b.z1 - Math.min(0, b.z0)) : room.depth;
  const template = (kind: 'rect' | 'L') => {
    const ws = kind === 'rect' ? rectWalls(W, D) : lShapeWalls(W, D, Math.round(W * 0.4), Math.round(D * 0.4));
    if (walls.length && !confirmReplace()) return;
    setWalls(() => ws);
    selectWall(null);
  };
  return (
    <>
      <Section title="Helyiség">
        <div className="grid3">
          <NumberField label="Szélesség" value={W} min={500} max={30000} onChange={(v) => commit((p) => ({ ...p, room: resizeRoom(p.room, v!, D) }), 'Helyiség mérete')} />
          <NumberField label="Mélység" value={D} min={500} max={30000} onChange={(v) => commit((p) => ({ ...p, room: resizeRoom(p.room, W, v!) }), 'Helyiség mérete')} />
          <NumberField label="Belmagasság" value={room.height} min={1500} max={6000} onChange={(v) => setRoom({ height: v! })} />
        </div>
        <p className="muted small">
          A szélesség és mélység a jobb szélső és a szemközti falakat tolja el. A falmagasság alapból a belmagasság, falanként felülírható.
        </p>
      </Section>
      <Section title="Színek">
        <div className="grid2">
          <ColorField label="Falak" value={room.wall} swatches={WALL_SWATCHES} onChange={(v) => v && setRoom({ wall: v })} />
          <ColorField label="Padló" value={room.floor} swatches={FLOOR_SWATCHES} onChange={(v) => v && setRoom({ floor: v })} />
        </div>
        <label className="check">
          <input type="checkbox" checked={room.showWalls} onChange={(e) => setRoom({ showWalls: e.target.checked })} /> Falak megjelenítése a 3D nézetben
        </label>
      </Section>
      <Section title="Alaprajz">
        <div className="template-cards">
          <button className="tpl-card" onClick={() => template('rect')} title="Négy fal, a jelenlegi szélességgel és mélységgel">
            <svg viewBox="0 0 60 44">
              <rect x="6" y="6" width="48" height="32" fill="#f3efe8" stroke="#4a443d" strokeWidth="4" />
            </svg>
            <span>Téglalap</span>
          </button>
          <button className="tpl-card" onClick={() => template('L')} title="L alakú helyiség, a jobb első sarok kivágva">
            <svg viewBox="0 0 60 44">
              <path d="M6 6h48v19H36v13H6z" fill="#f3efe8" stroke="#4a443d" strokeWidth="4" />
            </svg>
            <span>L alakú</span>
          </button>
          <button className="tpl-card" onClick={() => setTool('draw')} title="Falak rajzolása az alaprajzon (W)">
            <svg viewBox="0 0 60 44">
              <path d="M8 36V10h22l14 12" fill="none" stroke={ACCENT} strokeWidth="4" strokeDasharray="6 4" />
              <circle cx="44" cy="22" r="4" fill={ACCENT} />
            </svg>
            <span>Rajzolás</span>
          </button>
        </div>
      </Section>
      <Section title={`Falak (${walls.length})`}>
        <div className="wall-list">
          {walls.map((w) => (
            <button key={w.id} className="wall-row" onClick={() => selectWall(w.id)}>
              <span className="wr-swatch" style={{ background: w.color ?? room.wall }} />
              <span className="wr-name">{w.name}</span>
              <span className="wr-meta">
                {Math.round(wallLength(w))} mm
                {w.openings.length > 0 && ` · ${w.openings.length} nyílás`}
              </span>
            </button>
          ))}
          {walls.length === 0 && <p className="muted small">Nincs fal. Rajzolj az alaprajzon, vagy válassz mintát fent.</p>}
        </div>
        <button
          className="btn ghost"
          onClick={() => {
            const n = nextWallNumber(walls);
            const bx = wallsBox(walls);
            const cx = bx ? (bx.x0 + bx.x1) / 2 : 2000;
            const cz = bx ? (bx.z0 + bx.z1) / 2 : 1500;
            const w = makeWall({ x: cx - 1000, z: cz }, { x: cx + 1000, z: cz }, n, 100);
            setWalls((ws) => [...ws, w]);
            selectWall(w.id);
          }}
        >
          <Icon.wallAdd /> Fal hozzáadása (2 m válaszfal)
        </button>
      </Section>
    </>
  );
}

function confirmReplace(): boolean {
  // A minta lecseréli a falakat; Ctrl+Z-vel visszavonható, ezért nem kérdezünk rá ablakkal.
  return true;
}

// ---------------------------------------------------------------------------
// Fal
// ---------------------------------------------------------------------------

function WallInspector({ wall, room }: { wall: Wall; room: Room }) {
  const setWalls = useStore((s) => s.setWalls);
  const selectWall = useStore((s) => s.selectWall);
  const openingId = useStore((s) => s.selectedOpeningId);
  const walls = room.walls ?? [];
  const L = Math.round(wallLength(wall));
  const H = wallHeight(wall, room);
  const ang = cornerAngle(walls, wall);
  const prev = prevWall(walls, wall);
  const opening = wall.openings.find((o) => o.id === openingId) ?? null;
  const warnings = wallWarnings(wall, room);
  const patch = (p: Partial<Wall>) => setWalls((ws) => ws.map((w) => (w.id === wall.id ? { ...w, ...p } : w)));

  const add = (type: OpeningType) => {
    const r = addOpening(wall, type, H);
    setWalls((ws) => ws.map((w) => (w.id === wall.id ? r.wall : w)));
    selectWall(wall.id, r.id);
  };

  return (
    <>
      <div className="inspector-head">
        <button className="icon-btn" title="Vissza a helyiséghez" onClick={() => selectWall(null)}>
          <Icon.back />
        </button>
        <TextField value={wall.name} onChange={(name) => patch({ name })} />
        <div className="row-actions">
          <button
            className="icon-btn danger"
            title="Fal törlése (Del)"
            onClick={() => {
              setWalls((ws) => ws.filter((w) => w.id !== wall.id));
              selectWall(null);
            }}
          >
            <Icon.trash />
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="warning">
          {warnings.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}

      <Section title="Falnézet (a helyiségből)">
        <WallElevation wall={wall} room={room} selectedId={opening?.id ?? null} />
        <p className="muted small">Kattints egy nyílásra a kijelöléshez, húzd a mozgatáshoz. A méretek élőben frissülnek.</p>
      </Section>

      {opening ? (
        <OpeningEditor wall={wall} room={room} o={opening} />
      ) : (
        <>
          <Section title="Nyílás vagy elem hozzáadása">
            <div className="opening-cards">
              {OPENING_TYPES.map((t) => (
                <button key={t.type} className="op-card" title={t.hint} onClick={() => add(t.type)}>
                  <OpeningThumb type={t.type} />
                  <span>{OPENING_LABEL[t.type]}</span>
                </button>
              ))}
            </div>
            {wall.openings.length > 0 && (
              <div className="wall-list">
                {wall.openings.map((o) => (
                  <button key={o.id} className="wall-row" onClick={() => selectWall(wall.id, o.id)}>
                    <span className="wr-icon">{OPENING_TYPES.find((t) => t.type === o.type)?.icon}</span>
                    <span className="wr-name">{OPENING_LABEL[o.type]}</span>
                    <span className="wr-meta">
                      {o.type === 'header' ? `${o.width}×${o.height} · felső ${headerHeight(o, wallHeight(wall, room))}` : `${o.width}×${o.height}`}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Section>

          <Section title="Méretek">
            <div className="grid3">
              <NumberField label="Hossz" value={L} min={50} max={30000} onChange={(v) => setWalls((ws) => setWallLength(ws, wall.id, v!))} />
              <NumberField label="Vastagság" value={wall.thickness} min={20} max={1000} onChange={(v) => patch({ thickness: v! })} />
              <NumberField
                label="Magasság"
                value={wall.height}
                allowEmpty
                placeholder={`${room.height}`}
                min={100}
                max={8000}
                onChange={(v) => patch({ height: v == null || v === room.height ? null : v })}
              />
            </div>
            <p className="muted small">
              {wall.height == null ? `A magasság a helyiség belmagassága (${room.height} mm). Írj be mást, ha ez a fal eltér.` : 'Egyedi falmagasság. Töröld a mezőt, és újra a belmagasságot követi.'}
            </p>
          </Section>

          <Section title={ang != null ? 'Sarokszög' : 'Irány'}>
            {ang != null ? (
              <AngleEditor
                value={ang}
                prevName={prev?.name ?? ''}
                onChange={(v) => setWalls((ws) => setCornerAngle(ws, wall.id, v))}
              />
            ) : (
              <>
                <NumberField label="Irány az alaprajzon" unit="°" step={0.1} value={Math.round(wallAngle(wall) * 10) / 10} min={0} max={359.9} onChange={(v) => setWalls((ws) => setWallAngle(ws, wall.id, v!))} />
                <p className="muted small">0° = jobbra, 90° = a néző felé. A fal kezdőpontja szabad, ezért itt az irányát adod meg.</p>
              </>
            )}
          </Section>

          <Section title="Szín">
            <ColorField value={wall.color} allowDefault defaultLabel="A helyiség falszíne" defaultValue={room.wall} swatches={WALL_SWATCHES} onChange={(v) => patch({ color: v })} />
          </Section>

          <Section title="Fal műveletek">
            <div className="btn-row wrap">
              <button
                className="btn ghost"
                title="A fal két falra bontása a közepén (pl. sarok vagy kiugrás kialakításához)"
                onClick={() => {
                  let nid = '';
                  setWalls((ws) => {
                    const r = splitWall(ws, wall.id);
                    nid = r.newId;
                    return r.walls;
                  });
                  if (nid) selectWall(nid);
                }}
              >
                <Icon.split /> Felosztás
              </button>
              <button className="btn ghost" title="A fal belső és külső oldalának cseréje" onClick={() => setWalls((ws) => ws.map((w) => (w.id === wall.id ? flipWall(w) : w)))}>
                <Icon.flip /> Oldalcsere
              </button>
            </div>
          </Section>
        </>
      )}
    </>
  );
}

/** Sarokszög megadása: szám, gyors gombok és egy kis rajz, ami mutatja a sarkot. */
function AngleEditor({ value, prevName, onChange }: { value: number; prevName: string; onChange: (v: number) => void }) {
  const quick = [88, 89, 89.5, 90, 90.5, 91, 92];
  const show = Math.max(30, Math.min(330, value));
  // Rajz: az előző fal vízszintesen balra fut, ez a fal a sarokból indul.
  const r = (show * Math.PI) / 180;
  const cx = 70;
  const cy = 62;
  const len = 52;
  const ex = cx + Math.cos(Math.PI - r) * len;
  const ey = cy - Math.sin(Math.PI - r) * len;
  const arcR = 18;
  const ax = cx + Math.cos(Math.PI - r) * arcR;
  const ay = cy - Math.sin(Math.PI - r) * arcR;
  const odd = Math.abs(value - 90) > 0.05;
  return (
    <div className="angle-editor">
      <svg viewBox="0 0 140 76" className="angle-svg">
        <line x1={cx} y1={cy} x2={cx - 62} y2={cy} stroke="#8d857a" strokeWidth="6" strokeLinecap="round" />
        <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={ACCENT} strokeWidth="6" strokeLinecap="round" />
        {odd && <line x1={cx} y1={cy} x2={cx} y2={cy - len} stroke="#b9b1a5" strokeWidth="1.5" strokeDasharray="3 3" />}
        <path d={`M ${cx - arcR} ${cy} A ${arcR} ${arcR} 0 ${show > 180 ? 1 : 0} 1 ${ax} ${ay}`} fill="none" stroke={ACCENT} strokeWidth="2" />
        <text x={cx + 8} y={cy - 26} fontSize="13" fill={odd ? ACCENT : '#3b352f'} fontWeight="700">
          {String(value).replace('.', ',')}°
        </text>
        <text x={4} y={cy + 12} fontSize="9" fill="#7d766c">
          {prevName}
        </text>
      </svg>
      <NumberField label={`Szög a(z) ${prevName} és e fal között`} unit="°" step={0.1} value={value} min={10} max={350} onChange={(v) => onChange(v!)} />
      <div className="quick-row">
        {quick.map((q) => (
          <button key={q} className={`chip ${Math.abs(value - q) < 0.05 ? 'on' : ''}`} onClick={() => onChange(q)}>
            {String(q).replace('.', ',')}°
          </button>
        ))}
      </div>
      <p className="muted small">
        Helyszíni felmérésnél: ha a fal szétnyílik, 90°-nál nagyobb, ha szűkül, kisebb. A fal a sarokpont körül fordul, a hossza megmarad, a következő fal követi.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Nyílás
// ---------------------------------------------------------------------------

function OpeningEditor({ wall, room, o }: { wall: Wall; room: Room; o: WallOpening }) {
  const setWalls = useStore((s) => s.setWalls);
  const selectWall = useStore((s) => s.selectWall);
  const L = Math.round(wallLength(wall));
  const H = wallHeight(wall, room);
  const patch = (p: Partial<WallOpening>) =>
    setWalls((ws) => ws.map((w) => (w.id === wall.id ? { ...w, openings: w.openings.map((x) => (x.id === o.id ? { ...x, ...p } : x)) } : w)));
  const remove = () => {
    setWalls((ws) => ws.map((w) => (w.id === wall.id ? { ...w, openings: w.openings.filter((x) => x.id !== o.id) } : w)));
    selectWall(wall.id);
  };
  const right = L - o.offset - o.width;

  return (
    <>
      <div className="opening-head">
        <span className="oh-icon">{OPENING_TYPES.find((t) => t.type === o.type)?.icon}</span>
        <b>{OPENING_LABEL[o.type]}</b>
        <span className="muted small">{wall.name}</span>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={() => selectWall(wall.id)}>
          Kész
        </button>
        <button className="icon-btn danger" title="Törlés (Del)" onClick={remove}>
          <Icon.trash />
        </button>
      </div>

      <Section title="Típus">
        <div className="opening-cards compact">
          {OPENING_TYPES.map((t) => (
            <button
              key={t.type}
              className={`op-card ${o.type === t.type ? 'on' : ''}`}
              title={t.hint}
              onClick={() => {
                if (t.type === o.type) return;
                const base = { window: { bottom: 900, height: 1200 }, door: { bottom: 0, height: 2100, leaf: true, hinge: 'left' as const, swing: 'in' as const }, arch: { bottom: 0, height: 2300, rise: 300 }, header: { bottom: 0, height: Math.max(500, H - HEADER_DEFAULT) } }[t.type];
                patch({ type: t.type, ...base });
              }}
            >
              <OpeningThumb type={t.type} />
              <span>{OPENING_LABEL[t.type]}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Helyzet a falon">
        <div className="grid3">
          <NumberField label="Balról" value={o.offset} min={0} max={Math.max(0, L - o.width)} onChange={(v) => patch({ offset: v! })} />
          <NumberField label="Szélesség" value={o.width} min={100} max={L} onChange={(v) => patch({ width: v!, offset: Math.min(o.offset, Math.max(0, L - v!)) })} />
          <NumberField label="Jobbról" value={right} min={0} max={Math.max(0, L - o.width)} onChange={(v) => patch({ offset: Math.max(0, L - o.width - v!) })} />
        </div>
        <div className="btn-row">
          <button className="btn ghost sm" onClick={() => patch({ offset: Math.round((L - o.width) / 2) })}>
            Középre
          </button>
          <button className="btn ghost sm" onClick={() => patch({ offset: 0 })}>
            Bal sarokhoz
          </button>
          <button className="btn ghost sm" onClick={() => patch({ offset: L - o.width })}>
            Jobb sarokhoz
          </button>
        </div>
      </Section>

      {o.type === 'window' && (
        <Section title="Magasság">
          <div className="grid2">
            <NumberField label="Parapet (alsó él)" value={o.bottom} min={0} max={H - 100} onChange={(v) => patch({ bottom: v! })} />
            <NumberField label="Ablak magassága" value={o.height} min={100} max={H} onChange={(v) => patch({ height: v! })} />
          </div>
          <p className="muted small">Felső él: {o.bottom + o.height} mm, a plafontól {H - o.bottom - o.height} mm.</p>
          <div className="quick-row">
            {[
              ['Konyhai', 1050, 1000],
              ['Szabványos', 900, 1200],
              ['Erkélyajtó', 0, 2200],
            ].map(([l, b, h]) => (
              <button key={l as string} className="chip" onClick={() => patch({ bottom: b as number, height: h as number })}>
                {l} ({b}/{h})
              </button>
            ))}
          </div>
        </Section>
      )}

      {o.type === 'door' && (
        <Section title="Ajtó">
          <div className="grid2">
            <NumberField label="Magasság" value={o.height} min={500} max={H} onChange={(v) => patch({ height: v! })} />
            <NumberField label="Küszöb / alsó él" value={o.bottom} min={0} max={500} onChange={(v) => patch({ bottom: v! })} />
          </div>
          <div className="quick-row">
            {[750, 800, 900, 1000].map((w) => (
              <button key={w} className={`chip ${o.width === w ? 'on' : ''}`} onClick={() => patch({ width: w, offset: Math.min(o.offset, Math.max(0, L - w)) })}>
                {w}
              </button>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={o.leaf !== false} onChange={(e) => patch({ leaf: e.target.checked })} /> Van ajtólap (kikapcsolva: átjáró)
          </label>
          {o.leaf !== false && (
            <>
              <span className="field-label">Nyitás (felülnézetből)</span>
              <div className="swing-cards">
                {(
                  [
                    ['left', 'in', 'Bal pánt, befelé'],
                    ['right', 'in', 'Jobb pánt, befelé'],
                    ['left', 'out', 'Bal pánt, kifelé'],
                    ['right', 'out', 'Jobb pánt, kifelé'],
                  ] as const
                ).map(([h, s, l]) => (
                  <button key={l} className={`swing-card ${(o.hinge ?? 'left') === h && (o.swing ?? 'in') === s ? 'on' : ''}`} onClick={() => patch({ hinge: h, swing: s })}>
                    <SwingThumb hinge={h} swing={s} />
                    <span>{l}</span>
                  </button>
                ))}
              </div>
              <ColorField label="Ajtólap színe" value={o.color ?? null} allowDefault defaultLabel="Fehér" defaultValue="#f7f5f0" swatches={JOINERY_SWATCHES} onChange={(v) => patch({ color: v })} />
            </>
          )}
        </Section>
      )}

      {o.type === 'arch' && (
        <Section title="Boltív">
          <div className="grid3">
            <NumberField label="Magasság (ív teteje)" value={o.height} min={500} max={H} onChange={(v) => patch({ height: v! })} />
            <NumberField label="Ívmagasság" value={o.rise ?? 0} min={0} max={Math.min(o.width / 2, o.height)} onChange={(v) => patch({ rise: v! })} />
            <NumberField label="Alsó él" value={o.bottom} min={0} max={H - 200} onChange={(v) => patch({ bottom: v! })} />
          </div>
          <div className="quick-row">
            <button className="chip" onClick={() => patch({ rise: Math.round(o.width / 2) })}>
              Félkörív
            </button>
            <button className="chip" onClick={() => patch({ rise: Math.round(o.width / 4) })}>
              Kosárív
            </button>
            <button className="chip" onClick={() => patch({ rise: Math.round(o.width / 8) })}>
              Lapos ív
            </button>
            <button className="chip" onClick={() => patch({ rise: 0 })}>
              Egyenes
            </button>
          </div>
          <p className="muted small">Vállmagasság (ahol az ív indul): {o.bottom + o.height - (o.rise ?? 0)} mm.</p>
        </Section>
      )}

      {o.type === 'header' && (
        <Section title="Felső elem (szemöldök)">
          <div className="grid3">
            <NumberField label="Felső elem magassága" value={headerHeight(o, H)} min={10} max={H - o.bottom - 500} onChange={(v) => patch({ height: Math.max(500, H - o.bottom - v!) })} />
            <NumberField label="Átjáró magassága" value={o.height} min={500} max={H - o.bottom - 10} onChange={(v) => patch({ height: v! })} />
            <NumberField label="Alsó él" value={o.bottom} min={0} max={H - o.height - 10} onChange={(v) => patch({ bottom: v! })} />
          </div>
          <div className="quick-row">
            {[100, 200, 300, 400, 500].filter((h) => H - o.bottom - h >= 500).map((h) => (
              <button key={h} className={`chip ${headerHeight(o, H) === h ? 'on' : ''}`} onClick={() => patch({ height: H - o.bottom - h })}>
                {h} mm
              </button>
            ))}
            <button className="chip" onClick={() => patch({ width: L, offset: 0 })}>
              Teljes falhosszon
            </button>
          </div>
          <p className="muted small">
            Egyenes tetejű átjáró a falban; fölötte a plafonig {headerHeight(o, H)} mm magas falsáv a felső elem.
          </p>
        </Section>
      )}

      {o.type === 'window' && (
        <Section title="Keret színe">
          <ColorField value={o.color ?? null} allowDefault defaultLabel="Fehér" defaultValue="#ffffff" swatches={JOINERY_SWATCHES} onChange={(v) => patch({ color: v })} />
        </Section>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Rajzok
// ---------------------------------------------------------------------------

/**
 * A fal nézete a helyiségből, méretarányosan: nyílások méretvonalakkal. A nyílások
 * kijelölhetők és húzhatók (vízszintesen a falon, ablaknál függőlegesen is).
 */
function WallElevation({ wall, room, selectedId }: { wall: Wall; room: Room; selectedId: string | null }) {
  const selectWall = useStore((s) => s.selectWall);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; sx: number; sy: number; off0: number; bot0: number; moved: boolean } | null>(null);
  const L = wallLength(wall);
  const H = wallHeight(wall, room);
  const padL = Math.max(L, H) * 0.09;
  const padB = Math.max(L, H) * 0.16;
  const vbW = L + padL * 2;
  const vbH = H + padB * 1.6;
  const px = vbW / 300; // kb. 1 képpont
  const Y = (v: number) => H - v; // a padló lent
  const { outer, holes } = wallOutline(wall, room);
  const path = (pts: { x: number; z: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${Y(p.z)}`).join(' ') + ' Z';
  const sel = wall.openings.find((o) => o.id === selectedId) ?? null;

  const scale = () => {
    const r = svgRef.current!.getBoundingClientRect();
    return vbW / r.width;
  };
  const onDown = (o: WallOpening) => (e: RPointerEvent) => {
    e.stopPropagation();
    selectWall(wall.id, o.id);
    svgRef.current?.setPointerCapture?.(e.pointerId);
    setDrag({ id: o.id, sx: e.clientX, sy: e.clientY, off0: o.offset, bot0: o.bottom, moved: false });
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    const st = useStore.getState();
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return;
      st.beginLive('Nyílás mozgatása');
      setDrag({ ...drag, moved: true });
    }
    const k = scale();
    const free = e.altKey || !st.magnet;
    const q = (v: number) => (free ? Math.round(v) : Math.round(v / 10) * 10);
    st.liveWalls((ws) =>
      ws.map((w) =>
        w.id !== wall.id
          ? w
          : {
              ...w,
              openings: w.openings.map((x) => {
                if (x.id !== drag.id) return x;
                const offset = Math.max(0, Math.min(L - x.width, q(drag.off0 + (e.clientX - drag.sx) * k)));
                const canV = x.type === 'window';
                const maxB = H - x.height;
                const bottom = canV ? Math.max(0, Math.min(maxB, q(drag.bot0 - (e.clientY - drag.sy) * k))) : x.bottom;
                return { ...x, offset, bottom };
              }),
            },
      ),
    );
  };
  const onUp = () => {
    if (drag?.moved) useStore.getState().endLive();
    setDrag(null);
  };

  const dimH = (x0: number, x1: number, y: number, label: string, color = '#7d766c') => (
    <g>
      <line x1={x0} y1={y} x2={x1} y2={y} stroke={color} strokeWidth={px} />
      <line x1={x0} y1={y - 4 * px} x2={x0} y2={y + 4 * px} stroke={color} strokeWidth={px} />
      <line x1={x1} y1={y - 4 * px} x2={x1} y2={y + 4 * px} stroke={color} strokeWidth={px} />
      {x1 - x0 > 18 * px && (
        <text x={(x0 + x1) / 2} y={y - 3 * px} fontSize={9 * px} fill={color} textAnchor="middle" fontWeight={600}>
          {label}
        </text>
      )}
    </g>
  );
  const dimV = (x: number, y0: number, y1: number, label: string, color = '#7d766c') => (
    <g>
      <line x1={x} y1={y0} x2={x} y2={y1} stroke={color} strokeWidth={px} />
      <line x1={x - 4 * px} y1={y0} x2={x + 4 * px} y2={y0} stroke={color} strokeWidth={px} />
      <line x1={x - 4 * px} y1={y1} x2={x + 4 * px} y2={y1} stroke={color} strokeWidth={px} />
      {Math.abs(y1 - y0) > 14 * px && (
        <text x={x + 4 * px} y={(y0 + y1) / 2} fontSize={9 * px} fill={color} dominantBaseline="middle" fontWeight={600}>
          {label}
        </text>
      )}
    </g>
  );

  return (
    <svg
      ref={svgRef}
      className="elevation"
      viewBox={`${-padL} ${-padB * 0.5} ${vbW} ${vbH}`}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerDown={() => selectWall(wall.id)}
    >
      <rect x={-padL} y={Y(0)} width={vbW} height={padB} fill="#efe9df" />
      <path d={path(outer) + ' ' + holes.map((h) => path(h)).join(' ')} fill={wall.color ?? room.wall} fillRule="evenodd" stroke="#4a443d" strokeWidth={1.5 * px} />
      {/* Felső elemek: a nyílás fölötti falsáv kiemelve */}
      {wall.openings
        .filter((o) => o.type === 'header' && headerHeight(o, H) > 0)
        .map((o) => {
          const on = o.id === selectedId;
          const top = o.bottom + o.height;
          return (
            <g key={o.id} onPointerDown={onDown(o)} style={{ cursor: 'ew-resize' }}>
              <rect x={o.offset} y={Y(H)} width={o.width} height={H - top} fill={ACCENT} fillOpacity={on ? 0.28 : 0.14} stroke={on ? ACCENT : '#6d665c'} strokeWidth={(on ? 2 : 1) * px} strokeDasharray={`${5 * px} ${3 * px}`} />
              {H - top > 12 * px && (
                <text x={o.offset + o.width / 2} y={Y((top + H) / 2)} fontSize={8 * px} textAnchor="middle" dominantBaseline="middle" fill={on ? ACCENT : '#6d665c'} fontWeight={600}>
                  Felső elem
                </text>
              )}
            </g>
          );
        })}
      {/* Nyílások (kattintható felület) */}
      {wall.openings.map((o) => {
          const top = Math.min(o.bottom + o.height, H);
          const on = o.id === selectedId;
          const pts = [{ x: o.offset, z: o.bottom }, ...openingTopPath(o, top, true), { x: o.offset + o.width, z: o.bottom }];
          return (
            <g key={o.id} onPointerDown={onDown(o)} style={{ cursor: o.type === 'window' ? 'move' : 'ew-resize' }}>
              <path d={path(pts)} fill={o.type === 'window' ? '#dbe9f0' : '#fbfaf8'} stroke={on ? ACCENT : '#6d665c'} strokeWidth={(on ? 2.5 : 1) * px} />
              {o.type === 'window' && (
                <>
                  <line x1={o.offset + o.width / 2} y1={Y(o.bottom)} x2={o.offset + o.width / 2} y2={Y(top)} stroke="#9fb5c0" strokeWidth={px} />
                  <line x1={o.offset} y1={Y(o.bottom)} x2={o.offset + o.width} y2={Y(o.bottom)} stroke="#6d665c" strokeWidth={3 * px} />
                </>
              )}
              {o.type === 'door' && o.leaf !== false && (
                <path
                  d={
                    o.hinge === 'right'
                      ? `M ${o.offset + o.width} ${Y(o.bottom)} L ${o.offset} ${Y((o.bottom + top) / 2)} L ${o.offset + o.width} ${Y(top)}`
                      : `M ${o.offset} ${Y(o.bottom)} L ${o.offset + o.width} ${Y((o.bottom + top) / 2)} L ${o.offset} ${Y(top)}`
                  }
                  fill="none"
                  stroke="#9a9186"
                  strokeWidth={px}
                  strokeDasharray={o.swing === 'out' ? `${4 * px} ${3 * px}` : undefined}
                />
              )}
              <text x={o.offset + o.width / 2} y={Y((o.bottom + top) / 2)} fontSize={9 * px} textAnchor="middle" dominantBaseline="middle" fill={on ? ACCENT : '#7d766c'} fontWeight={600}>
                {o.type === 'header' ? 'Átjáró' : OPENING_LABEL[o.type]}
              </text>
            </g>
          );
        })}

      {/* Méretek: falhossz alul, magasság balra */}
      {dimH(0, L, Y(0) + padB * 0.75, `${Math.round(L)}`)}
      {dimV(-padL * 0.55, Y(0), Y(H), `${H}`)}
      {/* A kijelölt nyílás méretei */}
      {sel && (
        <g>
          {sel.offset > 0 && dimH(0, sel.offset, Y(0) + padB * 0.35, `${Math.round(sel.offset)}`, ACCENT)}
          {dimH(sel.offset, sel.offset + sel.width, Y(0) + padB * 0.35, `${sel.width}`, ACCENT)}
          {L - sel.offset - sel.width > 1 && dimH(sel.offset + sel.width, L, Y(0) + padB * 0.35, `${Math.round(L - sel.offset - sel.width)}`, ACCENT)}
          {sel.bottom > 0 && dimV(sel.offset + sel.width + 10 * px, Y(0), Y(sel.bottom), `${sel.bottom}`, ACCENT)}
          {dimV(sel.offset + sel.width + 10 * px, Y(sel.bottom), Y(Math.min(H, sel.bottom + sel.height)), `${sel.height}`, ACCENT)}
          {sel.type === 'header' && headerHeight(sel, H) > 0 && dimV(sel.offset + sel.width + 10 * px, Y(sel.bottom + sel.height), Y(H), `${headerHeight(sel, H)}`, ACCENT)}
        </g>
      )}
    </svg>
  );
}

/** Kis rajz a nyílástípushoz (kártyákon). */
function OpeningThumb({ type }: { type: OpeningType }) {
  return (
    <svg viewBox="0 0 64 48" className="op-thumb">
      <rect x="2" y="4" width="60" height="40" fill="#efe9df" stroke="#8d857a" strokeWidth="1.5" />
      {type === 'window' && (
        <>
          <rect x="18" y="12" width="28" height="18" fill="#dbe9f0" stroke="#4a443d" strokeWidth="2" />
          <path d="M32 12v18" stroke="#4a443d" strokeWidth="1.5" />
          <path d="M16 31h32" stroke="#4a443d" strokeWidth="2.5" />
        </>
      )}
      {type === 'door' && (
        <>
          <rect x="22" y="12" width="20" height="32" fill="#fbfaf8" stroke="#4a443d" strokeWidth="2" />
          <circle cx="38" cy="29" r="1.6" fill="#4a443d" />
        </>
      )}
      {type === 'arch' && <path d="M20 44V24a12 12 0 0 1 24 0v20" fill="#fbfaf8" stroke="#4a443d" strokeWidth="2" />}
      {type === 'header' && (
        <>
          <rect x="18" y="4" width="28" height="10" fill={ACCENT} fillOpacity="0.35" />
          <path d="M18 44V14h28v30" fill="#fbfaf8" stroke="#4a443d" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

/** Ajtónyitás felülnézetből: fal (középen), pánt, ajtólap, nyílásív; a helyiség lent van. */
function SwingThumb({ hinge, swing }: { hinge: 'left' | 'right'; swing: 'in' | 'out' }) {
  const hx = hinge === 'left' ? 14 : 50;
  const fx = hinge === 'left' ? 50 : 14;
  const inward = swing === 'in';
  const base = inward ? 44 : 36;
  const leafY = inward ? base + 36 : base - 36;
  const sweep = (hinge === 'right') === inward ? 1 : 0;
  return (
    <svg viewBox="0 0 64 80" className="op-thumb">
      <rect x="0" y="36" width="14" height="8" fill="#7a7268" />
      <rect x="50" y="36" width="14" height="8" fill="#7a7268" />
      <text x={hinge === 'left' ? 48 : 16} y="66" fontSize="8" textAnchor="middle" fill="#b0a89c">
        szoba
      </text>
      <line x1={hx} y1={base} x2={hx} y2={leafY} stroke={ACCENT} strokeWidth="3" />
      <path d={`M ${hx} ${leafY} A 36 36 0 0 ${sweep} ${fx} ${base}`} fill="none" stroke={ACCENT} strokeWidth="1.2" strokeDasharray="3 2" />
    </svg>
  );
}

