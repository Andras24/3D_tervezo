import { useMemo } from 'react';
import { BOARD_WASTE, buildCutList, csvCell, cutListCsv, EDGE_WASTE, type CutSummary } from '../model/cutlist';
import { buildHardwareList, type HardwareSummary } from '../model/hardware';
import { useStore, type BottomTab } from '../store';
import { Segmented } from './controls';
import { Icon } from './icons';

/** Alsó panel: szabásjegyzék, vasalatlista és költségbecslés. */
export function CutList() {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const tab = useStore((s) => s.bottomTab);
  const setTab = useStore((s) => s.setBottomTab);
  const cut = useMemo(() => buildCutList(project, materials), [project, materials]);
  const hw = useMemo(() => buildHardwareList(project, materials, hardware), [project, materials, hardware]);

  const download = () => {
    const csv = tab === 'hardware' ? hardwareCsv(hw) : cutListCsv(cut);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name || 'terv'} - ${tab === 'hardware' ? 'vasalatlista' : 'szabasjegyzek'}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="cutlist">
      <header>
        <Segmented<Exclude<BottomTab, 'none'>>
          value={tab === 'none' ? 'cutlist' : tab}
          onChange={setTab}
          options={[
            { value: 'cutlist', label: 'Szabásjegyzék' },
            { value: 'hardware', label: 'Vasalatok' },
            { value: 'cost', label: 'Költség' },
          ]}
        />
        <div className="stats">
          {tab === 'cutlist' && (
            <>
              <span>
                <b>{cut.panelCount}</b> lap
              </span>
              {cut.byMaterial.map((m) => (
                <span key={m.materialId}>
                  {m.name}: <b>{num(m.area, 2)} m²</b>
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
          {tab === 'cost' && (
            <span>
              Becsült anyagköltség: <b>{ft(totalCost(cut, hw))}</b>
            </span>
          )}
        </div>
        <div className="row-actions">
          {tab !== 'cost' && (
            <button className="btn" onClick={download}>
              <Icon.download /> CSV
            </button>
          )}
          <button className="icon-btn" title="Bezárás" onClick={() => setTab('none')}>
            <Icon.x />
          </button>
        </div>
      </header>
      <div className="table-wrap">
        {tab === 'cutlist' && <CutTable cut={cut} />}
        {tab === 'hardware' && <HardwareTable hw={hw} />}
        {tab === 'cost' && <CostTable cut={cut} hw={hw} />}
      </div>
    </div>
  );
}

function CutTable({ cut }: { cut: CutSummary }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Korpusz</th>
          <th>Megnevezés</th>
          <th>Anyag</th>
          <th className="num">Kész méret</th>
          <th className="num">Szabási méret</th>
          <th className="num">Vast.</th>
          <th className="num">Db</th>
          <th>Élzárás</th>
        </tr>
      </thead>
      <tbody>
        {cut.rows.map((r) => (
          <tr key={r.key}>
            <td>{r.cabinet}</td>
            <td>{r.name}</td>
            <td>{r.materialName}</td>
            <td className="num">
              {fmt(r.length)} × {fmt(r.width)}
            </td>
            <td className="num strong">
              {fmt(r.cutLength)} × {fmt(r.cutWidth)}
            </td>
            <td className="num">{fmt(r.thickness)}</td>
            <td className="num">{r.qty}</td>
            <td>
              <EdgeMarks l={r.edgesL} w={r.edgesW} name={r.edgeName} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HardwareTable({ hw }: { hw: HardwareSummary }) {
  if (!hw.lines.length) return <p className="muted pad">A tervben nincs vasalat. A korpusz tulajdonságainál választhatsz.</p>;
  return (
    <div className="split-tables">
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
            <tr key={t.hardwareId}>
              <td>
                {t.name}
                {t.missing && <span className="warn-tag">nincs a könyvtárban</span>}
              </td>
              <td className="num">
                {t.qty} {t.unit}
              </td>
              <td className="num">{t.price ? ft(t.price) : '–'}</td>
              <td className="num strong">{t.price ? ft(t.cost) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th>Korpusz</th>
            <th>Tétel</th>
            <th className="num">Menny.</th>
            <th>Számítás</th>
          </tr>
        </thead>
        <tbody>
          {hw.lines.map((l) => (
            <tr key={l.key}>
              <td>{l.cabinet}</td>
              <td>{l.name}</td>
              <td className="num">
                {l.qty} {l.unit}
              </td>
              <td className="muted">{l.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CostTable({ cut, hw }: { cut: CutSummary; hw: HardwareSummary }) {
  const boards = cut.byMaterial.reduce((s, m) => s + m.cost, 0);
  const edges = cut.byEdge.reduce((s, m) => s + m.cost, 0);
  const missingPrice = [...cut.byMaterial.filter((m) => !m.price), ...cut.byEdge.filter((e) => !e.price), ...hw.totals.filter((t) => !t.price)];
  return (
    <div className="cost">
      <table>
        <thead>
          <tr>
            <th>Tétel</th>
            <th className="num">Mennyiség</th>
            <th className="num">Ráhagyással</th>
            <th className="num">Egységár</th>
            <th className="num">Összesen</th>
          </tr>
        </thead>
        <tbody>
          <tr className="group">
            <td colSpan={5}>Lapanyagok (+{Math.round(BOARD_WASTE * 100)}% szabási hulladék)</td>
          </tr>
          {cut.byMaterial.map((m) => (
            <tr key={m.materialId}>
              <td>{m.name}</td>
              <td className="num">{num(m.area, 2)} m²</td>
              <td className="num">{num(m.area * (1 + BOARD_WASTE), 2)} m²</td>
              <td className="num">{m.price ? `${ft(m.price)}/m²` : '–'}</td>
              <td className="num">{ft(m.cost)}</td>
            </tr>
          ))}
          <tr className="group">
            <td colSpan={5}>Élzárók (+{Math.round(EDGE_WASTE * 100)}%)</td>
          </tr>
          {cut.byEdge.map((e) => (
            <tr key={e.materialId || 'none'}>
              <td>{e.name}</td>
              <td className="num">{num(e.meters, 1)} fm</td>
              <td className="num">{num(e.meters * (1 + EDGE_WASTE), 1)} fm</td>
              <td className="num">{e.price ? `${ft(e.price)}/fm` : '–'}</td>
              <td className="num">{ft(e.cost)}</td>
            </tr>
          ))}
          <tr className="group">
            <td colSpan={5}>Vasalatok</td>
          </tr>
          <tr>
            <td>{hw.totals.length} féle tétel (részletek a Vasalatok fülön)</td>
            <td colSpan={3} />
            <td className="num">{ft(hw.cost)}</td>
          </tr>
          <tr className="total">
            <td colSpan={4}>Becsült anyagköltség (munkadíj és szabás nélkül)</td>
            <td className="num">{ft(boards + edges + hw.cost)}</td>
          </tr>
        </tbody>
      </table>
      {missingPrice.length > 0 && (
        <p className="muted small pad">
          Ár nélküli tételek: {missingPrice.map((m) => m.name).join(', ')}. Az árakat a Könyvtárban lehet megadni.
        </p>
      )}
    </div>
  );
}

function totalCost(cut: CutSummary, hw: HardwareSummary): number {
  return cut.byMaterial.reduce((s, m) => s + m.cost, 0) + cut.byEdge.reduce((s, m) => s + m.cost, 0) + hw.cost;
}

function hardwareCsv(hw: HardwareSummary): string {
  const lines: (string | number)[][] = [
    ['Tétel', 'Mennyiség', 'Egység', 'Egységár', 'Összesen'],
    ...hw.totals.map((t) => [t.name, t.qty, t.unit, t.price, Math.round(t.cost)]),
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
function EdgeMarks({ l, w, name }: { l: number; w: number; name: string }) {
  if (!l && !w) return <span className="muted">–</span>;
  return (
    <span className="edge-marks" title={`${name}: hossz mentén ${l}, szélesség mentén ${w}`}>
      <svg width="34" height="20" viewBox="0 0 34 20">
        <rect x="3" y="3" width="28" height="14" fill="none" stroke="currentColor" strokeOpacity=".25" />
        {l >= 1 && <line x1="3" y1="17" x2="31" y2="17" stroke="currentColor" strokeWidth="3" />}
        {l >= 2 && <line x1="3" y1="3" x2="31" y2="3" stroke="currentColor" strokeWidth="3" />}
        {w >= 1 && <line x1="3" y1="3" x2="3" y2="17" stroke="currentColor" strokeWidth="3" />}
        {w >= 2 && <line x1="31" y1="3" x2="31" y2="17" stroke="currentColor" strokeWidth="3" />}
      </svg>
      <small>{name}</small>
    </span>
  );
}
