// A menüből, eszköztárból és gyorsbillentyűkről egyaránt hívott műveletek.
import { buildCutList, cutListCsv, materialsCsv } from '../model/cutlist';
import { buildDrillList, buildHardwareList, drillListCsv } from '../model/hardware';
import { usedLibrary } from '../model/normalize';
import type { Project } from '../model/types';
import { splitZone, drawerStack, findZone, isCoveringFront, isDrawerStack, setInnerDrawers } from '../model/zones';
import type { FrontType } from '../model/types';
import { useStore } from '../store';

function download(name: string, data: BlobPart, type: string) {
  const blob = new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const fileName = () => useStore.getState().project.name || 'terv';

export function newProjectAction() {
  if (confirm('Új tervet kezdesz? A mostani a böngészőben felülíródik.')) useStore.getState().newProject();
}

export function saveToFile() {
  const { project, materials, hardware } = useStore.getState();
  const data = { ...project, serverId: null, library: usedLibrary(project, materials, hardware) };
  download(`${fileName()}.butorterv.json`, JSON.stringify(data, null, 2), 'application/json');
}

let fileInput: HTMLInputElement | null = null;
export function registerFileInput(el: HTMLInputElement | null) {
  fileInput = el;
}
export function openFromFile() {
  fileInput?.click();
}
export async function importProjectFile(file: File) {
  try {
    const p = JSON.parse(await file.text()) as Project;
    if (p.version !== 1 || !Array.isArray(p.cabinets)) throw new Error('format');
    useStore.getState().loadProject(p);
  } catch {
    alert('Ez a fájl nem olvasható be tervként.');
  }
}

export function screenshot() {
  const canvas = document.querySelector('.viewport canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `${fileName()}.png`;
  a.click();
}

export function exportCutListCsv() {
  const { project, materials, hardware } = useStore.getState();
  download(`${fileName()} - szabasjegyzek.csv`, cutListCsv(buildCutList(project, materials, hardware)), 'text/csv;charset=utf-8');
}

export function exportHardwareCsv() {
  const { project, materials, hardware } = useStore.getState();
  const hw = buildHardwareList(project, materials, hardware);
  const rows = [['Megnevezés', 'Cikkszám', 'Mennyiség', 'Egység', 'Egységár', 'Összesen'], ...hw.totals.map((t) => [t.name, t.code ?? '', t.qty, t.unit, t.price ?? '', Math.round(t.cost)])];
  const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  download(`${fileName()} - vasalatlista.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportDrillListCsv() {
  const { project, materials, hardware } = useStore.getState();
  download(`${fileName()} - furatlista.csv`, drillListCsv(buildDrillList(project, materials, hardware)), 'text/csv;charset=utf-8');
}

export function exportMaterialsCsv() {
  const { project, materials, hardware } = useStore.getState();
  download(`${fileName()} - anyagigeny.csv`, materialsCsv(buildCutList(project, materials, hardware)), 'text/csv;charset=utf-8');
}

export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

/** A szekrény szerkesztőben kijelölt zóna (ha nincs, a teljes belső tér). */
function target() {
  const st = useStore.getState();
  const cab = st.project.cabinets.find((c) => c.id === st.selectedCabinetId);
  if (!cab) return null;
  return { st, cab, zoneId: st.selectedZoneId ?? cab.root.id };
}

/** Osztóelemek hozzáadása: a kijelölt (levél)zóna felosztása n részre. */
export function addDividers(dir: 'v' | 'h', parts: number, divider = false) {
  const t = target();
  if (!t) return;
  t.st.updateZone(t.cab.id, t.zoneId, (z) => (z.split ? z : splitZone(z, dir, parts, divider)), 'Zóna felosztása');
}

export function setFront(type: FrontType, count = 0) {
  const t = target();
  if (!t) return;
  t.st.updateZoneFront(
    t.cab.id,
    t.zoneId,
    (z) => {
      // Fiókok: a rekesz egyből külön fiókokra oszlik (osztóelem nélkül), így egyenként szerkeszthetők.
      if (type === 'drawers' && (!z.split || isDrawerStack(z))) return drawerStack(z, Math.max(1, count || 3), false);
      // Fiókoszlopból más front: a részek egy rekesszé olvadnak.
      if (isDrawerStack(z)) return { ...z, split: undefined, front: { type, count: type === 'sliding' ? Math.max(2, count || 2) : 0 } };
      return { ...z, front: { type, count: type === 'drawers' ? Math.max(1, count || 3) : type === 'sliding' ? Math.max(2, count || 2) : 0 } };
    },
    'Front módosítása',
  );
}

/**
 * Belső fiókok (ajtó mögé): ajtós rekeszben az ajtó megmarad és alul belső fiókos rész lesz,
 * máshol a rekesz belső fiókoszlop lesz (a felette lévő közös ajtó megmarad).
 */
export function setInnerFront(count: number) {
  const t = target();
  if (!t) return;
  const z = findZone(t.cab.root, t.zoneId);
  if (!z) return;
  if (isCoveringFront(z.front) && z.front.type !== 'drawers') {
    t.st.updateZone(t.cab.id, t.zoneId, (x) => setInnerDrawers(x, count), 'Belső fiókok');
    return;
  }
  t.st.updateZoneFront(t.cab.id, t.zoneId, (x) => drawerStack(isDrawerStack(x) ? x : { ...x, split: undefined }, Math.max(1, count), true), 'Belső fiókok');
}

export function changeShelves(delta: number) {
  const t = target();
  if (!t) return;
  t.st.updateZone(t.cab.id, t.zoneId, (z) => (z.split ? z : { ...z, shelves: Math.max(0, Math.min(12, z.shelves + delta)) }), 'Polcok száma');
}

export function togglePlinth() {
  const t = target();
  if (!t) return;
  const none = t.cab.construction.plinthType === 'none';
  t.st.updateCabinet(
    t.cab.id,
    {
      plinth: none ? (t.cab.plinth > 0 ? t.cab.plinth : 100) : 0,
      construction: { ...t.cab.construction, plinthType: none ? 'sides' : 'none' },
    },
    'Láb / lábazat',
  );
}
