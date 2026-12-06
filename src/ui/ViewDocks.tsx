import type { ReactNode } from 'react';
import { Preview } from '../three/Preview';
import { useSelectedCabinet, useStore, type Docks, type ViewPreset } from '../store';
import { Icon } from './icons';

/**
 * Kis nézetablakok a bal oldalon, a Polyboard dokkolható nézeteinek mintájára:
 * szekrény szerkesztőben 3D előnézet és oldalnézet (a fő nézet a 2D szembőlnézet),
 * projektben az alaprajz. A Nézet → Ablakok menüben ki-be kapcsolhatók.
 */
export function ViewDocks() {
  const mode = useStore((s) => s.editorMode);
  const docks = useStore((s) => s.docks);
  const project = useStore((s) => s.project);
  const materials = useStore((s) => s.materials);
  const cab = useSelectedCabinet();
  const setView = useStore((s) => s.setView);
  const setProjection = useStore((s) => s.setProjection);
  const toggleDock = useStore((s) => s.toggleDock);

  const toMain = (preset: ViewPreset, persp: boolean) => {
    setProjection(persp ? 'persp' : 'ortho');
    setView(preset);
  };

  if (mode === 'cabinet' && cab) {
    return (
      <>
        {docks.preview && (
          <MiniDock title="3D előnézet" k="preview" onClose={toggleDock} onMain={() => toMain('iso', true)} hint="Forgasd egérrel">
            <Preview cabinets={[cab]} materials={materials} view="iso" orbit />
          </MiniDock>
        )}
        {docks.side && (
          <MiniDock title="Oldalnézet (balról)" k="side" onClose={toggleDock} onMain={() => toMain('left', false)}>
            <Preview cabinets={[cab]} materials={materials} view="left" />
          </MiniDock>
        )}
      </>
    );
  }
  if (mode === 'room' || !docks.preview || !project.cabinets.length) return null;
  return (
    <MiniDock title="Alaprajz" k="preview" onClose={toggleDock} onMain={() => toMain('top', false)}>
      <Preview cabinets={project.cabinets} materials={materials} view="top" placed room={project.room} />
    </MiniDock>
  );
}

function MiniDock({ title, k, onClose, onMain, hint, children }: { title: string; k: keyof Docks; onClose: (k: keyof Docks) => void; onMain: () => void; hint?: string; children: ReactNode }) {
  return (
    <section className="mini-dock">
      <div className="mini-head">
        <span>{title}</span>
        {hint && <small>{hint}</small>}
        <button className="icon-btn sm" title="Megnyitás a fő nézetben" onClick={onMain}>
          <Icon.expand />
        </button>
        <button className="icon-btn sm" title="Ablak bezárása (Nézet → Ablakok)" onClick={() => onClose(k)}>
          <Icon.x />
        </button>
      </div>
      <div className="mini-body">
        {children}
      </div>
    </section>
  );
}
