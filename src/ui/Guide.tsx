import { useMemo, useState } from 'react';
import { buildCabinet } from '../model/geometry';
import { buildCutList, costTotals } from '../model/cutlist';
import { buildHardwareList } from '../model/hardware';
import { PRESETS } from '../model/presets';
import { LAYOUTS, TIERS, applyTier, currentLayout, currentTier, doorSide, setDoorSide, shelfCount, type LayoutKey } from '../model/simple';
import type { Cabinet, Material } from '../model/types';
import { useStore } from '../store';
import { openFromFile, saveToFile } from './actions';
import { SearchSelect, Stepper } from './controls';
import { Icon } from './icons';
import { PresetThumb } from './PresetThumb';
import { MiniPlan } from './NewCabinet';
import { BoardEditor } from './BoardEditor';
import { GalleryChips, HwColorChips } from './HwColorPicker';
import { COLOR_KEY } from '../model/blumColors';
import { newCabinet } from '../model/defaults';
import { fitsAt, freeSpot, placeNextTo } from '../model/snap';

/**
 * Egyszerű mód: vezetett tervezés lépésenként (bútor → méret → kialakítás → szín → vasalat →
 * összesítő). Minden lépés rövid magyarázatot és élő előnézetet ad (a 3D nézet azonnal frissül).
 */

const STEPS = [
  // Ugyanazok a nevek, mint a szakértő mód Tulajdonságok paneljén (settingsMap SEC).
  { key: 'size', label: 'Méret', hint: 'Mekkora legyen?' },
  { key: 'layout', label: 'Belső kialakítás', hint: 'Ajtó, fiók, polc' },
  { key: 'color', label: 'Anyag és szín', hint: 'Korpusz és front' },
  { key: 'hardware', label: 'Vasalatok', hint: 'Minőségi szint' },
  { key: 'summary', label: 'Összesítő', hint: 'Ár és ellenőrzés' },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

const ft = (v: number) => `${Math.round(v).toLocaleString('hu-HU')} Ft`;

export function Guide() {
  const project = useStore((s) => s.project);
  const selId = useStore((s) => s.selectedCabinetId);
  const cab = project.cabinets.find((c) => c.id === selId);
  const [step, setStep] = useState<StepKey>('size');
  const [adding, setAdding] = useState(false);

  if (!cab || adding) return <AddFurniture onDone={() => { setAdding(false); setStep('size'); }} onCancel={cab ? () => setAdding(false) : undefined} />;
  // Bútorlapnál nincs kialakítás és vasalat: méret / lap, szín, összesítő.
  const steps = cab.board ? STEPS.filter((s) => s.key !== 'layout' && s.key !== 'hardware').map((s) => (s.key === 'size' ? { ...s, label: 'Lap', hint: 'Fajta, méret, élzárás' } : s)) : STEPS;
  const idx = Math.max(0, steps.findIndex((s) => s.key === step));
  const cur = steps[idx].key;
  return (
    <aside className="guide">
      <div className="guide-head">
        <div>
          <small className="muted">Kiválasztott bútor</small>
          <h2>{cab.name}</h2>
          <span className="muted small">
            {cab.width} × {cab.height} × {cab.depth} mm
          </span>
        </div>
        <button className="btn ghost" onClick={() => setAdding(true)}>
          <Icon.plus /> Új bútor
        </button>
      </div>
      <ol className="guide-steps">
        {steps.map((s, i) => (
          <li key={s.key} className={`${s.key === cur ? 'on' : ''} ${i < idx ? 'done' : ''}`}>
            <button onClick={() => setStep(s.key)}>
              <span className="gs-num">{i < idx ? '✓' : i + 1}</span>
              <span>
                <b>{s.label}</b>
                <small>{s.hint}</small>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="guide-body">
        {cur === 'size' && (cab.board ? <BoardEditor cab={cab} /> : <SizeStep cab={cab} />)}
        {cur === 'layout' && <LayoutStep cab={cab} />}
        {cur === 'color' && <ColorStep cab={cab} />}
        {cur === 'hardware' && <HardwareStep cab={cab} />}
        {cur === 'summary' && <SummaryStep cab={cab} />}
      </div>
      <div className="guide-nav">
        <button className="btn" disabled={idx === 0} onClick={() => setStep(steps[idx - 1].key)}>
          ‹ Vissza
        </button>
        {idx < steps.length - 1 ? (
          <button className="btn primary" onClick={() => setStep(steps[idx + 1].key)}>
            Tovább: {steps[idx + 1].label} ›
          </button>
        ) : (
          <button className="btn primary" onClick={() => setAdding(true)}>
            <Icon.plus /> Újabb bútor
          </button>
        )}
      </div>
    </aside>
  );
}

/** Új bútor: nagy, rajzos típuskártyák. */
function AddFurniture({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const addCabinet = useStore((s) => s.addCabinet);
  const hardware = useStore((s) => s.hardware);
  const list = PRESETS.filter((p) => p.key !== 'empty');
  const project = useStore((s) => s.project);
  const selId = useStore((s) => s.selectedCabinetId);
  const [place, setPlace] = useState<string>(selId && project.cabinets.some((c) => c.id === selId) ? `${selId}:right` : 'auto');
  const [hover, setHover] = useState(list[0]?.key);
  // Hova kerüljön: a kiválasztott bútor mellé (jobbra / balra), vagy az első szabad helyre a falakon belül.
  const spotFor = (c: Cabinet) => {
    const [tid, side] = place.split(':');
    const t = project.cabinets.find((x) => x.id === tid);
    const p = t ? placeNextTo(t, side === 'left' ? 'left' : 'right', c.width) : freeSpot(c, project.cabinets, project.room);
    return { ...p, ok: fitsAt({ ...c, ...p }, p.x, p.z, project.cabinets, project.room) };
  };
  const preview = useMemo(() => {
    const c = newCabinet((list.find((p) => p.key === hover) ?? list[0]).make());
    const s = spotFor(c);
    return { c: { ...c, x: s.x, z: s.z, rotation: s.rotation }, ok: s.ok };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover, place, project]);
  return (
    <aside className="guide">
      <div className="guide-head">
        <div>
          <h2>Milyen bútort tervezel?</h2>
          <span className="muted small">Válassz egy kiindulót, a méretet és a kialakítást utána szabadon állíthatod.</span>
        </div>
        {onCancel && (
          <button className="icon-btn" onClick={onCancel} title="Mégse">
            <Icon.x />
          </button>
        )}
      </div>
      {project.cabinets.length > 0 && (
        <div className="place-pick">
          <span className="field-label">Hova kerüljön?</span>
          <SearchSelect
            value={place}
            onChange={setPlace}
            options={[{ value: 'auto', label: 'Automatikusan: az első szabad helyre' }, ...project.cabinets.flatMap((c) => [{ value: `${c.id}:right`, label: `„${c.name}” mellé, jobbra` }, { value: `${c.id}:left`, label: `„${c.name}” mellé, balra` }])]}
          />
          <MiniPlan cabinets={project.cabinets} room={project.room} draft={preview.c} target={place.split(':')[0]} />
          {!preview.ok && <p className="warn-tag">Ide nem fér el (kilógna a falon vagy egy másik bútorba): az első szabad helyre kerül.</p>}
        </div>
      )}
      <div className="guide-alt">
        <button className="guide-draw" onClick={() => useStore.getState().openSketch(null)}>
          <Icon.drawShelf />
          <span>
            <b>Rajzold meg</b>
            <small>elölnézetben, polcokkal, ajtókkal</small>
          </span>
        </button>
        <button className="guide-draw" onClick={() => useStore.getState().setGalleryOpen(true)}>
          <Icon.cabinet />
          <span>
            <b>Több kész bútor</b>
            <small>sablontár, saját sablonok</small>
          </span>
        </button>
      </div>
      <div className="type-cards">
        {list.map((p) => (
          <button
            key={p.key}
            className="type-card"
            onMouseEnter={() => setHover(p.key)}
            onClick={() => {
              const made = p.make();
              const s = spotFor(newCabinet(made));
              addCabinet(s.ok ? { ...made, x: s.x, z: s.z, rotation: s.rotation } : made);
              // Új bútor az alap vasalatszinttel indul.
              const st = useStore.getState();
              const c = st.project.cabinets.find((x) => x.id === st.selectedCabinetId);
              if (c) st.updateCabinet(c.id, applyTier(c, 'alap', hardware), 'Vasalat: Alap');
              useStore.getState().requestFit();
              onDone();
            }}
          >
            <PresetThumb k={p.key} />
            <b>{p.label}</b>
            <small>{p.hint}</small>
          </button>
        ))}
      </div>
    </aside>
  );
}

/** Méret: csúszka + szám, gyakori méretek gombként, és egy kis méretábra. */
function SizeStep({ cab }: { cab: Cabinet }) {
  const update = useStore((s) => s.updateCabinet);
  const wall = (cab.y ?? 0) > 0;
  const rows: { key: 'width' | 'height' | 'depth'; label: string; min: number; max: number; common: number[]; help: string }[] = [
    { key: 'width', label: 'Szélesség', min: 150, max: 1200, common: wall ? [400, 600, 800, 900] : [300, 400, 450, 600, 800, 900], help: 'Balról jobbra, a korpusz külső mérete.' },
    {
      key: 'height',
      label: 'Magasság',
      min: 200,
      max: 2600,
      common: wall ? [360, 720, 900] : cab.height > 1300 ? [2000, 2100, 2300, 2400] : [720, 800, 900],
      help: cab.plinth > 0 ? `A lábazattal (${cab.plinth} mm) együtt.` : 'A korpusz teljes magassága.',
    },
    { key: 'depth', label: 'Mélység', min: 150, max: 800, common: wall ? [300, 320, 350] : [350, 450, 560, 600], help: 'Elölről hátra, a front nélkül.' },
  ];
  return (
    <>
      <p className="guide-lead">Add meg a bútor külső méreteit. A 3D nézet azonnal mutatja; a kijelölt bútor narancs nyilaival ott is húzhatod.</p>
      <SizeFigure cab={cab} />
      {rows.map((r) => (
        <div key={r.key} className="size-row">
          <div className="size-top">
            <b>{r.label}</b>
            <span className="size-input">
              <input
                type="number"
                min={r.min}
                max={r.max}
                value={cab[r.key]}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value));
                  if (v >= r.min && v <= r.max) update(cab.id, { [r.key]: v }, `${r.label} módosítása`);
                }}
              />
              mm
            </span>
          </div>
          <input type="range" min={r.min} max={r.max} step={10} value={cab[r.key]} onChange={(e) => update(cab.id, { [r.key]: Number(e.target.value) }, `${r.label} módosítása`)} />
          <div className="size-chips">
            {r.common.map((v) => (
              <button key={v} className={`chip ${cab[r.key] === v ? 'on' : ''}`} onClick={() => update(cab.id, { [r.key]: v }, `${r.label} módosítása`)}>
                {v}
              </button>
            ))}
            <small className="muted">{r.help}</small>
          </div>
        </div>
      ))}
    </>
  );
}

/** Kis axonometrikus ábra a három mérettel (aránytartó). */
function SizeFigure({ cab }: { cab: Cabinet }) {
  const k = 110 / Math.max(cab.width, cab.height, cab.depth * 1.3);
  const w = cab.width * k;
  const h = cab.height * k;
  const d = cab.depth * k * 0.45;
  const x0 = 30;
  const y0 = 130;
  return (
    <svg className="size-figure" viewBox="0 0 220 150" aria-hidden>
      <path d={`M${x0} ${y0} h${w} v${-h} h${-w} Z`} fill="#f3ede6" stroke="#4a443c" strokeWidth="1.4" />
      <path d={`M${x0} ${y0 - h} l${d} ${-d} h${w} l${-d} ${d}`} fill="#e9e1d6" stroke="#4a443c" strokeWidth="1.2" />
      <path d={`M${x0 + w} ${y0} l${d} ${-d} v${-h} l${-d} ${d}`} fill="#ddd3c6" stroke="#4a443c" strokeWidth="1.2" />
      <text x={x0 + w / 2} y={y0 + 14} textAnchor="middle" fontSize="11" fill="#c2410c" fontWeight="700">
        {cab.width}
      </text>
      <text x={x0 - 6} y={y0 - h / 2} textAnchor="end" fontSize="11" fill="#c2410c" fontWeight="700">
        {cab.height}
      </text>
      <text x={x0 + w + d / 2 + 6} y={y0 - d / 2 + 4} fontSize="11" fill="#c2410c" fontWeight="700">
        {cab.depth}
      </text>
    </svg>
  );
}

/** Kialakítás: rajzos minták, polcok száma, nyitási irány. */
function LayoutStep({ cab }: { cab: Cabinet }) {
  const update = useStore((s) => s.updateCabinet);
  const cur = currentLayout(cab);
  const shelves = shelfCount(cab.root);
  const side = doorSide(cab.root);
  const apply = (k: LayoutKey, s = shelves) => {
    const l = LAYOUTS.find((x) => x.key === k)!;
    update(cab.id, { root: l.make(s, cab.width) }, `Kialakítás: ${l.label}`);
  };
  const fitting = LAYOUTS.filter((l) => l.fits(cab) || l.key === cur);
  return (
    <>
      <p className="guide-lead">Válaszd ki, mi legyen a bútorban. Később a szakértő módban rekeszenként is finomítható.</p>
      <button className="guide-draw" onClick={() => useStore.getState().openSketch(cab.id)}>
        <Icon.drawShelf />
        <span>
          <b>Rajzold meg magad</b>
          <small>Húzd be a polcokat és válaszfalakat elölnézetben, és válassz ajtót, fiókot rekeszenként.</small>
        </span>
      </button>
      <div className="layout-cards">
        {fitting.map((l) => (
          <button key={l.key} className={`layout-card ${cur === l.key ? 'on' : ''}`} onClick={() => apply(l.key)}>
            <LayoutThumb k={l.key} />
            <span>{l.label}</span>
          </button>
        ))}
      </div>
      {cur && cur !== 'drawers2' && cur !== 'drawers3' && cur !== 'drawers4' && (
        <div className="guide-field">
          <span>
            <b>Polcok száma</b>
            <small className="muted"> állítható polcok, polctartó csapokkal</small>
          </span>
          <Stepper value={shelves} min={cur === 'open' ? 1 : 0} max={8} onChange={(v) => apply(cur, v)} />
        </div>
      )}
      {side && (
        <div className="guide-field">
          <span>
            <b>Ajtó nyílik</b>
          </span>
          <div className="seg">
            {(['left', 'right'] as const).map((s) => (
              <button key={s} className={side === s ? 'on' : ''} onClick={() => update(cab.id, { root: setDoorSide(cab.root, s) }, 'Nyitási irány')}>
                {s === 'left' ? '◧ balra' : 'jobbra ◨'}
              </button>
            ))}
          </div>
        </div>
      )}
      {!cur && <p className="muted small">Ezt a bútort a szakértő módban egyedileg alakították ki; egy minta választása felülírja.</p>}
    </>
  );
}

function LayoutThumb({ k }: { k: LayoutKey }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 } as const;
  const body = <rect x="6" y="4" width="36" height="40" rx="1.5" {...s} />;
  const parts: Record<LayoutKey, React.ReactNode> = {
    door1: <circle cx="37" cy="24" r="1.4" fill="currentColor" />,
    door2: <path d="M24 4v40M21 24h0M27 24h0" {...s} strokeLinecap="round" strokeWidth="2.5" />,
    drawers2: <path d="M6 24h36M21 14h6M21 34h6" {...s} />,
    drawers3: <path d="M6 17h36M6 30h36M21 10h6M21 23h6M21 37h6" {...s} />,
    drawers4: <path d="M6 14h36M6 24h36M6 34h36M21 9h6M21 19h6M21 29h6M21 39h6" {...s} />,
    'drawer-door': <path d="M6 14h36M24 14v30M21 9h6" {...s} />,
    flap: <path d="M6 4l6 -2h24l6 2M21 40h6" {...s} />,
    open: <path d="M6 17h36M6 30h36" {...s} strokeDasharray="2 2" />,
    tall: <path d="M6 30h36M6 37h36M24 4v26M21 33h6M21 40h6" {...s} />,
    wardrobe: <path d="M24 4v40M10 12h10M28 14h10M28 20h0" {...s} />,
    'door-inner': <path d="M10 30h28v6H10zM10 37h28v5H10z M37 22v4" {...s} strokeDasharray="2.5 1.5" />,
    'wardrobe-inner': <path d="M24 4v40M9 33h13v4H9zM9 38h13v4H9zM9 28h13v4H9zM28 14h10" {...s} strokeDasharray="2.5 1.5" />,
  };
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
      {body}
      {parts[k]}
    </svg>
  );
}

/** Szín: korpusz és front dekor mintakártyákkal. */
function ColorStep({ cab }: { cab: Cabinet }) {
  const materials = useStore((s) => s.materials);
  const update = useStore((s) => s.updateCabinet);
  const boards = materials.filter((m) => m.kind === 'board' && !m.orphan);
  const set = (key: 'carcass' | 'front', id: string) => update(cab.id, { materials: { ...cab.materials, [key]: id } }, key === 'front' ? 'Front színe' : 'Korpusz színe');
  if (cab.board)
    return (
      <>
        <p className="guide-lead">Válaszd ki a lap színét / dekorját.</p>
        <Swatches title="Lap" list={boards} value={cab.materials.carcass} onPick={(id) => update(cab.id, { materials: { ...cab.materials, carcass: id, front: id } }, 'Lap színe')} />
      </>
    );
  return (
    <>
      <p className="guide-lead">Válaszd ki a színeket. A front a bútor látható eleje (ajtók, fiókelők), a korpusz a doboz.</p>
      <Swatches title="Front (ajtók, fiókelők)" list={boards} value={cab.materials.front} onPick={(id) => set('front', id)} />
      <Swatches title="Korpusz (oldalak, polcok)" list={boards} value={cab.materials.carcass} onPick={(id) => set('carcass', id)} />
      <button className="link-btn" onClick={() => set('carcass', cab.materials.front)}>
        Korpusz is legyen ugyanilyen
      </button>
    </>
  );
}

function Swatches({ title, list, value, onPick }: { title: string; list: Material[]; value: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const shown = list.filter((m) => !q || `${m.name} ${m.code ?? ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 48);
  const cur = list.find((m) => m.id === value);
  return (
    <div className="swatch-block">
      <div className="swatch-head">
        <b>{title}</b>
        <span className="muted small">{cur?.name}</span>
      </div>
      {list.length > 9 && <input className="swatch-search" placeholder="Keresés (pl. tölgy, fehér, kód)…" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="decor-cards">
        {shown.map((m) => (
          <button key={m.id} className={`decor-card ${m.id === value ? 'on' : ''}`} title={`${m.name}${m.code ? ` (${m.code})` : ''} · ${m.thickness} mm`} onClick={() => onPick(m.id)}>
            <span className="decor-img" style={{ background: m.textureUrl ? `center / cover url("${m.textureUrl}")` : m.color }} />
            <span className="decor-name">{m.name}</span>
            {m.code && <span className="decor-code">{m.code}</span>}
          </button>
        ))}
        {shown.length === 0 && <span className="muted small">Nincs találat.</span>}
      </div>
    </div>
  );
}

/** Vasalat: három szint, cikkszámok nélkül. */
function HardwareStep({ cab }: { cab: Cabinet }) {
  const hardware = useStore((s) => s.hardware);
  const materials = useStore((s) => s.materials);
  const update = useStore((s) => s.updateCabinet);
  const cur = currentTier(cab);
  // Csak annak a vasalatnak a színe, ami ténylegesen van a bútoron.
  const used = useMemo(() => {
    const ps = buildCabinet(cab, materials, hardware).panels;
    return {
      slide: ps.some((p) => p.role === 'drawer-bottom'),
      hinge: ps.some((p) => p.role === 'door' && (p.hinge === 'left' || p.hinge === 'right' || p.hinge === 'top')),
      lift: ps.some((p) => p.role === 'door' && p.hinge === 'top'),
      motion: true,
    };
  }, [cab, materials, hardware]);
  return (
    <>
      <p className="guide-lead">Válassz minőségi szintet. A pontos Blum alkatrészeket a tervező választja ki a méretekhez.</p>
      <div className="tier-cards">
        {TIERS.map((t) => (
          <button
            key={t.key}
            className={`tier-card ${cur === t.key ? 'on' : ''}`}
            onClick={() => {
              const next = applyTier(cab, t.key, hardware);
              update(cab.id, { hardware: next.hardware, root: next.root }, `Vasalat: ${t.label}`);
            }}
          >
            <b>{t.label}</b>
            <span>{t.desc}</span>
            <ul>
              {t.bullets.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </button>
        ))}
      </div>
      {!cur && <p className="muted small">Egyedi vasalatválasztás (szakértő módban beállítva).</p>}
      {(['slide', 'hinge', 'lift', 'motion'] as const).map((k) => {
        const h = used[k] ? hardware.find((x) => x.id === cab.hardware[k]) : undefined;
        return h ? (
          <div key={k}>
            <HwColorChips h={h} cat={k} choice={cab.hardware} onPick={(code) => update(cab.id, { hardware: { ...cab.hardware, [COLOR_KEY[k]]: code } }, 'Vasalat színe')} />
            {k === 'slide' && <GalleryChips h={h} choice={cab.hardware} onPick={(id) => update(cab.id, { hardware: { ...cab.hardware, gallery: id } }, 'Fiókmagasító')} />}
          </div>
        ) : null;
      })}
      <p className="muted small">Tipp: a T billentyűvel vagy a nézet jobb oldali gombjával kinyithatod az ajtókat és fiókokat.</p>
    </>
  );
}

/** Összesítő: ár, gyárthatósági figyelmeztetések, mentés. */
function SummaryStep({ cab }: { cab: Cabinet }) {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const one = useMemo(() => ({ ...project, cabinets: [cab] }), [project, cab]);
  const cut = useMemo(() => buildCutList(one, materials, hardware), [one, materials, hardware]);
  const hw = useMemo(() => buildHardwareList(one, materials, hardware), [one, materials, hardware]);
  const all = useMemo(() => costTotals(buildCutList(project, materials, hardware), buildHardwareList(project, materials, hardware), project.costSettings), [project, materials, hardware]);
  const cost = costTotals(cut, hw, project.costSettings);
  const warnings = [...buildCabinet(cab, materials, hardware).warnings, ...hw.warnings];
  const missingPrice = hw.lines.some((l) => !l.price) || cut.byMaterial.some((m) => !m.cost);
  return (
    <>
      <div className={`check-box ${warnings.length ? 'bad' : 'ok'}`}>
        {warnings.length ? (
          <>
            <b>Ellenőrizendő ({warnings.length})</b>
            <ul>
              {warnings.map((w) => (
                <li key={w}>{w.replace(/^„[^”]*”: /, '')}</li>
              ))}
            </ul>
          </>
        ) : (
          <b>✓ A bútor legyártható, nincs hiba.</b>
        )}
      </div>
      <div className="price-box">
        <div>
          <small className="muted">Ez a bútor</small>
          <strong>{cost.rounded > 0 ? ft(cost.rounded) : '–'}</strong>
        </div>
        {project.cabinets.length > 1 && (
          <div>
            <small className="muted">Mind a {project.cabinets.length} bútor</small>
            <strong>{all.rounded > 0 ? ft(all.rounded) : '–'}</strong>
          </div>
        )}
      </div>
      <ul className="sum-list">
        <li>
          <span>Bútorlap</span>
          <b>{ft(cost.boards)}</b>
        </li>
        <li>
          <span>Élzárás</span>
          <b>{ft(cost.edges)}</b>
        </li>
        <li>
          <span>Vasalat</span>
          <b>{ft(cost.hardware)}</b>
        </li>
        {cost.labour > 0 && (
          <li>
            <span>Szabás, élzárás, fúrás</span>
            <b>{ft(cost.labour)}</b>
          </li>
        )}
        <li className="muted">
          <span>
            {cut.panelCount} lap · {cut.byMaterial.reduce((a, m) => a + m.area, 0).toLocaleString('hu-HU', { maximumFractionDigits: 2 })} m² · {Math.round(cut.edgeMeters)} fm élzáró ·{' '}
            {hw.lines.reduce((a, l) => a + l.qty, 0)} vasalat
          </span>
        </li>
      </ul>
      {missingPrice && <p className="muted small">Az ár tájékoztató: néhány tételnek még nincs ára a könyvtárban.</p>}
      <div className="sum-actions">
        <button className="btn primary big" disabled title="Hamarosan: a terv beküldése gyártásra">
          Ajánlatkérés gyártásra (hamarosan)
        </button>
        <button className="btn" onClick={saveToFile}>
          <Icon.download /> Terv mentése fájlba
        </button>
      </div>
    </>
  );
}

/** Egyszerű mód bal oldala: a bútorok listája nagy kártyákkal. */
export function SimpleList() {
  const project = useStore((s) => s.project);
  const selId = useStore((s) => s.selectedCabinetId);
  const select = useStore((s) => s.selectCabinet);
  const remove = useStore((s) => s.removeCabinet);
  const duplicate = useStore((s) => s.duplicateCabinet);
  return (
    <div className="simple-list">
      <div className="sl-head">
        <b>Bútoraim</b>
        <span className="muted small">{project.cabinets.length} db</span>
      </div>
      <div className="sl-file">
        <button className="btn ghost" onClick={openFromFile} title="Korábban mentett terv megnyitása">
          Megnyitás
        </button>
        <button className="btn ghost" onClick={saveToFile} title="A terv mentése fájlba">
          <Icon.download /> Mentés
        </button>
      </div>
      {project.cabinets.length === 0 && <p className="muted small">Még nincs bútor. Jobb oldalt válassz egy típust.</p>}
      {project.cabinets.map((c) => (
        <div key={c.id} className={`sl-item ${c.id === selId ? 'on' : ''}`} onClick={() => select(c.id)}>
          <span>
            <b>{c.name}</b>
            <small className="muted">
              {c.width} × {c.height} × {c.depth}
            </small>
          </span>
          <span className="sl-actions">
            <button className="icon-btn" title="Másolat" onClick={(e) => (e.stopPropagation(), duplicate(c.id))}>
              <Icon.copy />
            </button>
            <button className="icon-btn" title="Törlés" onClick={(e) => (e.stopPropagation(), remove(c.id))}>
              <Icon.trash />
            </button>
          </span>
        </div>
      ))}
      <div className="sl-tip muted small">
        <b>Tipp</b>
        <br />A kijelölt bútort a 3D nézetben az alatta lévő narancs ✥ fogantyúval (vagy Shift + húzással) helyezheted el, a narancs nyilakkal méretezheted. Egérrel forgathatod, görgővel nagyíthatod a nézetet.
      </div>
    </div>
  );
}
