// A menüből, eszköztárból és gyorsbillentyűkről egyaránt hívott műveletek.
import { buildCutList, cutListCsv } from '../model/cutlist';
import { buildHardwareList } from '../model/hardware';
import { usedLibrary } from '../model/normalize';
import type { Project } from '../model/types';
import { splitZone } from '../model/zones';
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
  const { project, materials } = useStore.getState();
  download(`${fileName()} - szabasjegyzek.csv`, cutListCsv(buildCutList(project, materials)), 'text/csv;charset=utf-8');
}

export function exportHardwareCsv() {
  const { project, materials, hardware } = useStore.getState();
  const hw = buildHardwareList(project, materials, hardware);
  const rows = [['Megnevezés', 'Mennyiség', 'Egység', 'Egységár', 'Összesen'], ...hw.totals.map((t) => [t.name, t.qty, t.unit, t.price ?? '', Math.round(t.cost)])];
  const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  download(`${fileName()} - vasalatlista.csv`, csv, 'text/csv;charset=utf-8');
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
export function addDividers(dir: 'v' | 'h', parts: number) {
  const t = target();
  if (!t) return;
  t.st.updateZone(t.cab.id, t.zoneId, (z) => (z.split ? z : splitZone(z, dir, parts)));
}

export function setFront(type: FrontType, count = 0) {
  const t = target();
  if (!t) return;
  t.st.updateZone(t.cab.id, t.zoneId, (z) => ({ ...z, front: { type, count: type === 'drawers' ? Math.max(1, count || 3) : type === 'sliding' ? Math.max(2, count || 2) : 0 } }));
}

export function changeShelves(delta: number) {
  const t = target();
  if (!t) return;
  t.st.updateZone(t.cab.id, t.zoneId, (z) => (z.split ? z : { ...z, shelves: Math.max(0, Math.min(12, z.shelves + delta)) }));
}

export function togglePlinth() {
  const t = target();
  if (!t) return;
  t.st.updateCabinet(t.cab.id, { plinth: t.cab.plinth > 0 ? 0 : 100 });
}
