import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_WASTE,
  buildCutList,
  csvCell,
  cutListCsv,
  EDGE_SIDE_LABEL,
  EDGE_WASTE,
  materialsCsv,
  type CutSummary,
  costTotals,
  type CostTotals,
} from '../model/cutlist';
import { buildDrillList, buildHardwareList, drillListCsv, type HardwareSummary } from '../model/hardware';
import { splitHwName } from '../model/hwName';
import { useStore, type BottomTab } from '../store';
import { NumberField, Segmented } from './controls';
import { Icon } from './icons';

/** Alsó panel: szabásjegyzék, vasalatlista, furatlista és költségbecslés. */
export function CutList() {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const mode = useStore((s) => s.editorMode);
  const selId = useStore((s) => s.selectedCabinetId);
  const tab = useStore((s) => s.bottomTab);
  const setTab = useStore((s) => s.setBottomTab);
  const setCostSettings = useStore((s) => s.setCostSettings);
  // Kijelölt szekrénynél alapból csak annak a listái látszanak; egy kapcsolóval a teljes terv is.
  const [scope, setScope] = useState<'sel' | 'all'>('sel');
  const selCab = selId ? project.cabinets.find((c) => c.id === selId) : undefined;
  const scopeProject = useMemo(() => {
    if (selCab && (scope === 'sel' || mode === 'cabinet') && project.cabinets.length > 1) return { ...project, cabinets: [selCab] };
    return project;
  }, [mode, selCab, scope, project]);
  const cut = useMemo(() => buildCutList(scopeProject, materials, hardware), [scopeProject, materials, hardware]);
  const hw = useMemo(() => buildHardwareList(scopeProject, materials, hardware), [scopeProject, materials, hardware]);
  const drill = useMemo(() => buildDrillList(scopeProject, materials, hardware), [scopeProject, materials, hardware]);
  const filtered = scopeProject !== project;

  const download = () => {
    const table: Record<string, [string, string]> = {
      cutlist: [cutListCsv(cut), 'szabasjegyzek'],
      hardware: [hardwareCsv(hw), 'vasalatlista'],
      drill: [drillListCsv(drill), 'furatlista'],
      cost: [materialsCsv(cut), 'anyagigény'],
    };
    const [data, name] = table[tab] ?? table.cutlist;
    const blob = new Blob([data], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name || 'terv'}${filtered && selCab ? ` - ${selCab.name}` : ''} - ${name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const cost = costTotals(cut, hw, project.costSettings);
  const { height, startResize } = useResizableHeight();

  return (
    <div className="cutlist" style={{ ['--cl-h' as string]: height ? `${height}px` : undefined }}>
      <div className="cl-resize" onPointerDown={startResize} title="Húzd a lista magasságának állításához" />
      <header>
        {selCab && project.cabinets.length > 1 && mode !== 'cabinet' && (
          <Segmented<'sel' | 'all'>
            value={scope}
            onChange={setScope}
            options={[
              { value: 'sel', label: `Csak: ${selCab.name}` },
              { value: 'all', label: `Teljes terv (${project.cabinets.length})` },
            ]}
          />
        )}
        {filtered && mode === 'cabinet' && <span className="muted small">Csak: {selCab?.name}</span>}
        <Segmented<Exclude<BottomTab, 'none'>>
          value={tab === 'none' ? 'cutlist' : tab}
          onChange={setTab}
          options={[
            { value: 'cutlist', label: 'Szabásjegyzék' },
            { value: 'hardware', label: 'Vasalatok' },
            { value: 'drill', label: 'Fúrás' },
            { value: 'cost', label: 'Költség' },
          ]}
        />
        <div className="row-actions">
          <button className="btn" onClick={download} title={tab === 'cost' ? 'Anyagigény CSV' : 'CSV letöltése'}>
            <Icon.download /> <span className="cl-csv-label">CSV</span>
          </button>
          <button className="icon-btn" title="Bezárás" onClick={() => setTab('none')}>
            <Icon.x />
          </button>
        </div>
      </header>
        <div className="stats" title="Összesítés">
          {tab === 'cutlist' && (
            <>
              <span>
                <b>{cut.panelCount}</b> lap
              </span>
              {cut.sheetCount > 0 && (
                <span>
                  Táblaigény: <b>{cut.sheetCount} db</b>
                </span>
              )}
              {cut.byMaterial.map((m) => (
                <span key={m.materialId}>
                  {m.name}: <b>{num(m.area, 2)} m²</b>
                  {m.sheets != null && <span className="muted"> ({m.sheets} tábla)</span>}
                </span>
              ))}
              <span>
                Élzáró: <b>{num(cut.edgeMeters, 1)} fm</b>
              </span>
            </>
          )}
          {tab === 'hardware' && (
            <span>
              <b>{hw.totals.length}</b> féle tétel, összesen <b>{ft(hw.cost)}</b>
            </span>
          )}
          {tab === 'drill' && (
            <span>
              <b>{drill.holes}</b> furat, <b>{drill.panels}</b> lapon, {drill.rows.length} féle
            </span>
          )}
          {tab === 'cost' && (
            <span>
              Becsült anyagköltség: <b>{ft(cut.byMaterial.reduce((s, m) => s + m.cost, 0) + cut.byEdge.reduce((s, m) => s + m.cost, 0) + hw.cost)}</b>
              {cost.labour > 0 && <span className="muted"> · munkadíjjal {ft(cost.total)}</span>}
            </span>
          )}
        </div>
      <div className="table-wrap">
        {tab === 'cutlist' && <CutTable cut={cut} showCab={scopeProject.cabinets.length > 1} onAll={filtered && mode !== 'cabinet' ? () => setScope('all') : undefined} />}
        {tab === 'hardware' && <HardwareTable hw={hw} grouped={scopeProject.cabinets.length > 1} />}
        {tab === 'drill' && <DrillTable drill={drill} />}
        {tab === 'cost' && (
          <CostTable
            cut={cut}
            hw={hw}
            cost={cost}
            labourPercent={project.costSettings?.labourPercent ?? 0}
            rounding={project.costSettings?.rounding ?? 0}
            onCost={setCostSettings}
          />
        )}
      </div>
    </div>
  );
}

function CutTable({ cut, onAll, showCab }: { cut: CutSummary; onAll?: () => void; showCab: boolean }) {
  if (!cut.rows.length)
    return (
      <p className="muted pad">
        Ebben nincs szabandó bútorlap.{' '}
        {onAll && (
          <button className="btn" onClick={onAll}>
            Teljes terv mutatása
          </button>
        )}
      </p>
    );
  return (
    <table className="cut-table">
      <thead>
        <tr>
          {showCab && <th>Korpusz</th>}
          <th>Megnevezés</th>
          <th>Anyag</th>
          <th className="num">Kész méret</th>
          <th className="num">Szabási méret</th>
          <th className="num">Vast.</th>
          <th className="num">Db</th>
          <th>Élzárás</th>
          <th className="num">Terület</th>
        </tr>
      </thead>
      <tbody>
        {cut.rows.map((r) => (
          <tr key={r.key}>
            {showCab && (
              <td className="nowrap clip" title={r.cabinet}>
                {r.cabinet}
              </td>
            )}
            <td>
              {r.name}
              {r.shape && <span className="shape-badge" title="Egyedi lapalak: a szabási méret a befoglaló téglalap">{r.shape}</span>}
            </td>
            <td className="mat-cell">
              <div className="nowrap">{r.materialName}</div>
              {(r.materialCode || r.supplier) && <div className="muted small nowrap">{[r.materialCode, r.supplier].filter(Boolean).join(' · ')}</div>}
            </td>
            <td className="num">
              {fmt(r.length)} × {fmt(r.width)}
            </td>
            <td className="num strong">
              {fmt(r.cutLength)} × {fmt(r.cutWidth)}
            </td>
            <td className="num">{fmt(r.thickness)}</td>
            <td className="num">{r.qty}</td>
            <td>
              <EdgeMarks l={r.edgesL} w={r.edgesW} sides={r.bandedSides} name={r.edgeName} />
            </td>
            <td className="num">
              {num(r.area, 3)}
              {r.grain && <span className="grain-tag" title="Erezet: a lap nem forgatható">E</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HwName({ name, code, children }: { name: string; code?: string; children?: React.ReactNode }) {
  const { title, details } = splitHwName(name, code);
  return (
    <div className="hw-name" title={name + (code ? ` · ${code}` : '')}>
      <div className="hw-title">
        <span>{title}</span>
        {code && <code className="hw-code">{code}</code>}
        {children}
      </div>
      {details.length > 0 && (
        <div className="hw-details">
          {details.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function HardwareTable({ hw, grouped }: { hw: HardwareSummary; grouped: boolean }) {
  if (!hw.lines.length) return <p className="muted pad">Itt nincs vasalat. A korpusz tulajdonságainál választhatsz.</p>;
  // korpuszonként csoportosítva, hogy a korpusz neve ne ismétlődjön minden sorban
  const groups: { id: string; name: string; lines: HardwareSummary['lines'] }[] = [];
  for (const l of hw.lines) {
    const g = groups.find((x) => x.id === l.cabinetId);
    if (g) g.lines.push(l);
    else groups.push({ id: l.cabinetId, name: l.cabinet, lines: [l] });
  }
  return (
    <>
    {hw.warnings.length > 0 && (
      <div className="hw-warnings">
        {hw.warnings.map((w) => (
          <div key={w} className="warn-tag">
            {w}
          </div>
        ))}
      </div>
    )}
    <div className="split-tables hw-tables">
      <table>
        <thead>
          <tr>
            <th>Összesítve</th>
            <th className="num">Menny.</th>
            <th className="num">Egységár</th>
            <th className="num">Összesen</th>
          </tr>
        </thead>
        <tbody>
          {hw.totals.map((t) => (
            <tr key={`${t.hardwareId}|${t.code ?? ''}|${t.name}`}>
              <td>
                <HwName name={t.name} code={t.code}>
                  {t.missing && <span className="warn-tag">nincs a könyvtárban</span>}
                </HwName>
              </td>
              <td className="num nowrap">
                {t.qty} {t.unit}
              </td>
              <td className="num nowrap">{t.price ? ft(t.price) : '–'}</td>
              <td className="num nowrap strong">{t.price ? ft(t.cost) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th>Korpuszonként</th>
            <th className="num">Menny.</th>
            <th>Számítás</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <GroupRows key={g.id} name={grouped ? g.name : undefined}>
              {g.lines.map((l) => (
                <tr key={l.key}>
                  <td>
                    <HwName name={l.name} code={l.code}>
                      {l.warning && <span className="warn-tag">{l.warning}</span>}
                    </HwName>
                  </td>
                  <td className="num nowrap">
                    {l.qty} {l.unit}
                  </td>
                  <td className="muted small">{l.reason}</td>
                </tr>
              ))}
            </GroupRows>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

function GroupRows({ name, children }: { name?: string; children: React.ReactNode }) {
  return (
    <>
      {name && (
        <tr className="group-row">
          <td colSpan={3}>{name}</td>
        </tr>
      )}
      {children}
    </>
  );
}

/** A lista magassága egérrel állítható (a felső szélét húzva), és megmarad. */
function useResizableHeight() {
  const [height, setHeight] = useState<number | null>(() => {
    const v = Number(localStorage.getItem('cutlistHeight'));
    return v > 0 ? v : null;
  });
  const drag = useRef<{ y: number; h: number } | null>(null);
  useEffect(() => {
    if (height) localStorage.setItem('cutlistHeight', String(Math.round(height)));
  }, [height]);
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    drag.current = { y: e.clientY, h: box.height };
    const move = (ev: PointerEvent) => {
      if (!drag.current) return;
      const max = window.innerHeight - 160;
      setHeight(Math.max(180, Math.min(max, drag.current.h + drag.current.y - ev.clientY)));
    };
    const up = () => {
      drag.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { height, startResize };
}

function DrillTable({ drill }: { drill: ReturnType<typeof buildDrillList> }) {
  if (!drill.rows.length) {
    return (
      <p className="muted pad">
        Nincs furatlista: a vasalatoknál válassz pántot, fogantyút vagy polctartót, és a Könyvtárban add meg a furatképet
        (Ø, mélység). A furatok a 3D nézetben is látszanak, ha a vasalatok megjelenítése be van kapcsolva.
      </p>
    );
  }
  return (
    <table>
      <thead>
        <tr>
          <th>Korpusz</th>
          <th>Lap</th>
          <th>Vasalat</th>
          <th>Oldal</th>
          <th className="num">X</th>
          <th className="num">Y</th>
          <th className="num">Ø</th>
          <th className="num">Mélység</th>
          <th className="num">Db</th>
        </tr>
      </thead>
      <tbody>
        {drill.rows.map((r) => (
          <tr key={r.key}>
            <td>{r.cabinet}</td>
            <td>{r.panel}</td>
            <td>{r.hardware}</td>
            <td>{r.face}</td>
            <td className="num">{fmt(r.x)}</td>
            <td className="num">{fmt(r.y)}</td>
            <td className="num">{fmt(r.diameter)}</td>
            <td className="num">{fmt(r.depth)}</td>
            <td className="num">{r.qty}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}


function CostTable({
  cut,
  hw,
  cost,
  labourPercent,
  rounding,
  onCost,
}: {
  cut: CutSummary;
  hw: HardwareSummary;
  cost: CostTotals;
  labourPercent: number;
  rounding: number;
  onCost: (patch: { labourPercent?: number; rounding?: number }) => void;
}) {
  const missingPrice = [...cut.byMaterial.filter((m) => !m.price), ...cut.byEdge.filter((e) => !e.price), ...hw.totals.filter((t) => !t.price)];
  return (
    <div className="cost">
      <table>
        <thead>
          <tr>
            <th>Tétel</th>
            <th className="num">Mennyiség</th>
            <th className="num">Táblák</th>
            <th className="num">Kihasználtság</th>
            <th className="num">Egységár</th>
            <th className="num">Összesen</th>
          </tr>
        </thead>
        <tbody>
          <tr className="group">
            <td colSpan={6}>Lapanyagok (táblaigény szerint{cut.sheetCount === 0 ? `, +${Math.round(BOARD_WASTE * 100)}% hulladék` : ''})</td>
          </tr>
          {cut.byMaterial.map((m) => (
            <tr key={m.materialId}>
              <td>
                {m.name}
                {m.code && <span className="muted small"> · {m.code}</span>}
                {m.supplier && <span className="muted small"> · {m.supplier}</span>}
              </td>
              <td className="num">{num(m.sheetArea, 2)} m²</td>
              <td className="num">{m.sheets ?? '–'}</td>
              <td className="num">{m.yieldPct != null ? `${num(m.yieldPct, 1)}%` : '–'}</td>
              <td className="num">{m.price ? `${ft(m.price)}/m²` : '–'}</td>
              <td className="num">{ft(m.cost)}</td>
            </tr>
          ))}
          <tr className="group">
            <td colSpan={6}>Élzárók (+{Math.round(EDGE_WASTE * 100)}%)</td>
          </tr>
          {cut.byEdge.map((e) => (
            <tr key={e.materialId || 'none'}>
              <td>{e.name}</td>
              <td className="num">{num(e.meters, 1)} fm</td>
              <td colSpan={2} />
              <td className="num">{e.price ? `${ft(e.price)}/fm` : '–'}</td>
              <td className="num">{ft(e.cost)}</td>
            </tr>
          ))}
          <tr className="group">
            <td colSpan={6}>Vasalatok</td>
          </tr>
          <tr>
            <td>{hw.totals.length} féle tétel (részletek a Vasalatok fülön)</td>
            <td colSpan={4} />
            <td className="num">{ft(hw.cost)}</td>
          </tr>
          {labourPercent > 0 && (
            <tr>
              <td>Munkadíj ({num(labourPercent, 0)}%)</td>
              <td colSpan={4} />
              <td className="num">{ft(cost.labour)}</td>
            </tr>
          )}
          <tr className="total">
            <td colSpan={5}>Becsült ár (munkadíjjal{rounding > 0 ? `, ${rounding} Ft-ra kerekítve` : ''})</td>
            <td className="num">{ft(cost.rounded)}</td>
          </tr>
        </tbody>
      </table>
      <div className="cost-settings">
        <NumberField label="Munkadíj" unit="%" value={labourPercent} min={0} max={200} onChange={(v) => onCost({ labourPercent: v ?? 0 })} />
        <NumberField label="Kerekítés" value={rounding} min={0} max={10000} step={10} onChange={(v) => onCost({ rounding: v ?? 0 })} />
        <p className="muted small">
          A lapanyag-költség a táblák számából jön (a táblaméret a Könyvtárban állítható), így a szabási hulladék is benne van
          {cut.sheetWasteCost > 0 ? ` (${ft(cut.sheetWasteCost)} hulladék)` : ''}.
        </p>
      </div>
      {missingPrice.length > 0 && (
        <p className="muted small pad">
          Ár nélküli tételek: {missingPrice.map((m) => m.name).join(', ')}. Az árakat a Könyvtárban lehet megadni.
        </p>
      )}
    </div>
  );
}

function hardwareCsv(hw: HardwareSummary): string {
  const lines: (string | number)[][] = [
    ['Tétel', 'Kód', 'Mennyiség', 'Egység', 'Egységár', 'Összesen'],
    ...hw.totals.map((t) => [t.name, t.code ?? '', t.qty, t.unit, t.price, Math.round(t.cost)]),
  ];
  return '﻿' + lines.map((l) => l.map((c) => csvCell(String(c))).join(';')).join('\r\n');
}

function fmt(v: number): string {
  return String(v).replace('.', ',');
}
function num(v: number, d: number): string {
  return v.toFixed(d).replace('.', ',');
}
function ft(v: number): string {
  return `${Math.round(v).toLocaleString('hu-HU')} Ft`;
}

/** Kis rajz: a lap négy éle, a zártak vastagon. */
function EdgeMarks({ l, w, sides, name }: { l: number; w: number; sides: string[]; name: string }) {
  if (!l && !w) return <span className="muted">–</span>;
  const labels = sides.map((s) => EDGE_SIDE_LABEL[s as keyof typeof EDGE_SIDE_LABEL]).join(', ');
  return (
    <span className="edge-marks" title={`${name}: ${labels || 'élzárás'} (hossz mentén ${l}, szélesség mentén ${w})`}>
      <svg width="34" height="20" viewBox="0 0 34 20">
        <rect x="3" y="3" width="28" height="14" fill="none" stroke="currentColor" strokeOpacity=".25" />
        {l >= 1 && <line x1="3" y1="17" x2="31" y2="17" stroke="currentColor" strokeWidth="3" />}
        {l >= 2 && <line x1="3" y1="3" x2="31" y2="3" stroke="currentColor" strokeWidth="3" />}
        {w >= 1 && <line x1="3" y1="3" x2="3" y2="17" stroke="currentColor" strokeWidth="3" />}
        {w >= 2 && <line x1="31" y1="3" x2="31" y2="17" stroke="currentColor" strokeWidth="3" />}
      </svg>
      <small>{labels || name}</small>
    </span>
  );
}
