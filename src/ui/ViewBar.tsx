import { useMemo, type ReactNode } from 'react';
import { buildCutList } from '../model/cutlist';
import { buildHardwareList } from '../model/hardware';
import { costTotals } from '../model/cutlist';
import { findZone, zonePath } from '../model/zones';
import { useStore, type ViewPreset } from '../store';
import { screenshot } from './actions';
import { Icon } from './icons';

function VBtn({ on, title, onClick, children }: { on?: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`vb-btn ${on ? 'on' : ''}`} title={title} onClick={onClick}>
      {children}
    </button>
  );
}

/** A 3D nézet lebegő eszköztárai: nézőpontok, megjelenítés, nyitás, méretek. */
export function ViewBar() {
  const s = useStore();
  const views: { p: ViewPreset; title: string; icon: ReactNode; text?: string }[] = [
    { p: 'front', title: 'Szemből (1)', icon: <Icon.viewFront /> },
    { p: 'top', title: 'Felülről (5)', icon: <Icon.viewTop /> },
    { p: 'left', title: 'Balról (3)', icon: <Icon.viewSide />, text: 'B' },
    { p: 'right', title: 'Jobbról (4)', icon: <Icon.viewSide />, text: 'J' },
    { p: 'iso', title: 'Térhatású nézet (0)', icon: <Icon.cube /> },
  ];
  return (
    <>
      <div className="viewbar top-left">
        <div className="vb-group">
          {views.map((v) => (
            <VBtn key={v.p} title={v.title} on={s.view.preset === v.p} onClick={() => s.setView(v.p)}>
              {v.icon}
              {v.text && <i className="vb-tag">{v.text}</i>}
            </VBtn>
          ))}
          <VBtn title="Igazítás a képernyőre (F)" onClick={s.requestFit}>
            <Icon.fit />
          </VBtn>
        </div>
        <div className="vb-group">
          <VBtn title="Tömör" on={s.renderStyle === 'solid'} onClick={() => s.setRenderStyle('solid')}>
            <Icon.solid />
          </VBtn>
          <VBtn title="Átlátszó, takart élekkel" on={s.renderStyle === 'xray'} onClick={() => s.setRenderStyle('xray')}>
            <Icon.xray />
          </VBtn>
          <VBtn title="Drótváz" on={s.renderStyle === 'wire'} onClick={() => s.setRenderStyle('wire')}>
            <Icon.wire />
          </VBtn>
        </div>
        <div className="vb-group">
          <VBtn title="Perspektivikus" on={s.projection === 'persp'} onClick={() => s.setProjection('persp')}>
            <Icon.persp />
          </VBtn>
          <VBtn title="Ortogonális (méretarányos)" on={s.projection === 'ortho'} onClick={() => s.setProjection('ortho')}>
            <Icon.ortho />
          </VBtn>
        </div>
      </div>
      <div className="viewbar top-right">
        <div className="vb-group">
          <VBtn title="Ajtók és fiókok nyitása (T)" on={s.doorsOpen} onClick={s.toggleDoors}>
            <Icon.door />
          </VBtn>
          <VBtn title="Frontok elrejtése" on={s.frontsHidden} onClick={s.toggleFronts}>
            <Icon.eye />
          </VBtn>
          <VBtn title="Méretek (M)" on={s.showDims} onClick={s.toggleDims}>
            <Icon.ruler />
          </VBtn>
          <VBtn title="Robbantott nézet (E)" on={s.exploded} onClick={s.toggleExploded}>
            <Icon.explode />
          </VBtn>
        </div>
        <div className="vb-group">
          <VBtn title={`Mágneses illesztés (G): ${s.magnet ? 'be' : 'ki'}. Húzás közben az Alt ideiglenesen kikapcsolja.`} on={s.magnet} onClick={s.toggleMagnet}>
            <Icon.magnet />
          </VBtn>
        </div>
        <div className="vb-group">
          <VBtn title="Látványterv" on={s.viewMode === 'render'} onClick={() => s.setViewMode(s.viewMode === 'render' ? 'edit' : 'render')}>
            <Icon.sparkle />
          </VBtn>
          <VBtn title="Kép mentése" onClick={screenshot}>
            <Icon.camera />
          </VBtn>
        </div>
      </div>
    </>
  );
}

/** Alsó státuszsor: szerkesztő, kijelölés, összesítők. */
export function StatusBar() {
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const mode = useStore((s) => s.editorMode);
  const selId = useStore((s) => s.selectedCabinetId);
  const zoneId = useStore((s) => s.selectedZoneId);
  const bottomTab = useStore((s) => s.bottomTab);
  const setTab = useStore((s) => s.setBottomTab);
  // Szekrény szerkesztőben csak a kijelölt szekrény összesítői a hasznosak.
  const scopeProject = useMemo(() => {
    if (mode === 'cabinet' && selId) {
      const cab = project.cabinets.find((c) => c.id === selId);
      if (cab) return { ...project, cabinets: [cab] };
    }
    return project;
  }, [mode, selId, project]);
  const cut = useMemo(() => buildCutList(scopeProject, materials, hardware), [scopeProject, materials, hardware]);
  const hw = useMemo(() => buildHardwareList(scopeProject, materials, hardware), [scopeProject, materials, hardware]);
  // Ugyanaz a szám, mint a Költség fülön: anyag + élzáró + vasalat + munkadíj, kerekítve.
  const cost = costTotals(cut, hw, project.costSettings);
  const ft = (v: number) => `${Math.round(v).toLocaleString('hu-HU')} Ft`;
  const costTitle = [
    `Anyag ${ft(cost.boards + cost.edges)}`,
    `vasalat ${ft(cost.hardware)}`,
    cost.labour > 0 ? `munkadíj ${ft(cost.labour)}` : '',
    (project.costSettings?.rounding ?? 0) > 0 ? `összesen ${ft(cost.total)}, kerekítve` : '',
  ]
    .filter(Boolean)
    .join(' + ')
    .replace(' + összesen', ' = összesen');
  const area = cut.byMaterial.reduce((a, m) => a + m.area, 0);
  const cab = project.cabinets.find((c) => c.id === selId);
  let sel = 'Nincs kijelölés';
  if (cab) {
    sel = cab.name;
    if (zoneId && findZone(cab.root, zoneId)) {
      const depth = zonePath(cab.root, zoneId).length - 1;
      sel += depth === 0 ? ' › belső tér' : ` › zóna (${depth}. szint)`;
    }
  }
  return (
    <footer className="statusbar">
      <span className="sb-mode">{mode === 'cabinet' ? 'Szekrény szerkesztő' : mode === 'room' ? 'Helyiség' : 'Projekt'}</span>
      <span>{sel}</span>
      <span className="spacer" />
      <span>{scopeProject.cabinets.length} szekrény</span>
      <span>{cut.panelCount} lap</span>
      <span>{area.toLocaleString('hu-HU', { maximumFractionDigits: 2 })} m²</span>
      <span>{Math.round(cut.edgeMeters * 10) / 10} fm élzáró</span>
      {cost.rounded > 0 && (
        <span className="strong" title={costTitle}>
          ≈ {ft(cost.rounded)}
        </span>
      )}
      <button className={`sb-btn ${bottomTab !== 'none' ? 'on' : ''}`} onClick={() => setTab(bottomTab === 'none' ? 'cutlist' : 'none')}>
        <Icon.list /> Listák
      </button>
    </footer>
  );
}
