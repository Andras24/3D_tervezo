import { buildCabinet } from './geometry';
import type { Cabinet, Hardware, Material, Panel, Project } from './types';

/**
 * Vasalatlista: a korpusz felépítéséből számolt darabszámok.
 * A szabályok egyszerűek és szándékosan átláthatók; a 4. lépésben a pontos
 * elhelyezés (furatok) is ezekből a tételekből indul.
 */

export interface HardwareLine {
  key: string;
  cabinetId: string;
  cabinet: string;
  hardwareId: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
  /** Miért ennyi (pl. „2 ajtó × 3 pánt”). */
  reason: string;
  missing?: boolean;
}

export interface HardwareSummary {
  lines: HardwareLine[];
  /** Tételenként összesítve a teljes tervre. */
  totals: { hardwareId: string; name: string; unit: string; qty: number; price: number; cost: number; missing?: boolean }[];
  cost: number;
}

/** Pántok száma az ajtó magassága szerint. */
export function hingeCount(doorHeight: number): number {
  if (doorHeight <= 900) return 2;
  if (doorHeight <= 1600) return 3;
  if (doorHeight <= 2000) return 4;
  return 5;
}

/** Összekötők száma egy illesztésnél a lap mélysége szerint. */
export function connectorsPerJoint(depth: number): number {
  if (depth <= 400) return 2;
  if (depth <= 700) return 3;
  return 4;
}

function countFor(cab: Cabinet, panels: Panel[], legCount: number) {
  const doors = panels.filter((p) => p.role === 'door');
  // Tolóajtóhoz nem kell pánt (a sínt egyedi tételként lehet felvenni).
  const hinges = doors.reduce((s, d) => s + (d.hinge === 'slide' ? 0 : d.hinge === 'top' ? 2 : hingeCount(d.size[1])), 0);
  const drawers = panels.filter((p) => p.role === 'drawer-front').length;
  const shelves = panels.filter((p) => p.role === 'shelf').length;
  // Illesztések: tető és fenék két vége, fix polcok és válaszfalak két vége.
  const jointPanels = panels.filter((p) => p.role === 'top' || p.role === 'rail' || p.role === 'bottom' || p.role === 'fixed-shelf' || p.role === 'divider');
  const connectors = jointPanels.reduce((s, p) => s + 2 * connectorsPerJoint(p.size[2]), 0);
  // Külön lábazatnál és csak lábaknál a geometria adja a lábakat; padlóig érő oldalaknál a régi becslés.
  const legs = legCount || (cab.plinth > 0 && cab.construction.plinthType === 'sides' ? (cab.width > 1000 ? 6 : 4) : 0);
  return {
    hinge: { qty: hinges, reason: hinges ? `${doors.filter((d) => d.hinge !== 'slide').length} ajtó, magasság szerint` : '' },
    slide: { qty: drawers, reason: drawers ? `${drawers} fiók` : '' },
    shelfSupport: { qty: shelves * 4, reason: shelves ? `${shelves} polc × 4` : '' },
    connector: { qty: connectors, reason: `${jointPanels.length} lap két vége` },
    handle: { qty: doors.length + drawers, reason: `${doors.length + drawers} front` },
    leg: { qty: legs, reason: legs ? (cab.width > 1000 ? `széles korpusz: ${legs}` : `${legs} sarok`) : '' },
  };
}

export function buildHardwareList(project: Project, mats: Material[], hardware: Hardware[]): HardwareSummary {
  const byId = new Map(hardware.map((h) => [h.id, h]));
  const lines: HardwareLine[] = [];
  for (const cab of project.cabinets) {
    const { panels, legs } = buildCabinet(cab, mats);
    const counts = countFor(cab, panels, legs.length);
    (Object.keys(counts) as (keyof typeof counts)[]).forEach((k) => {
      const c = counts[k];
      const id = cab.hardware[k];
      if (!c.qty || !id) return;
      const h = byId.get(id);
      lines.push({
        key: `${cab.id}:${k}`,
        cabinetId: cab.id,
        cabinet: cab.name,
        hardwareId: id,
        name: h?.name ?? 'Ismeretlen vasalat',
        unit: h?.unit ?? 'db',
        qty: c.qty,
        price: h?.price ?? 0,
        reason: c.reason,
        missing: !h,
      });
    });
    for (const e of cab.hardware.extras) {
      if (e.qty <= 0) continue;
      const h = byId.get(e.hardwareId);
      lines.push({
        key: `${cab.id}:x:${e.id}`,
        cabinetId: cab.id,
        cabinet: cab.name,
        hardwareId: e.hardwareId,
        name: h?.name ?? 'Ismeretlen vasalat',
        unit: h?.unit ?? 'db',
        qty: e.qty,
        price: h?.price ?? 0,
        reason: 'egyedi tétel',
        missing: !h,
      });
    }
  }
  const totals = new Map<string, HardwareSummary['totals'][number]>();
  for (const l of lines) {
    const t = totals.get(l.hardwareId) ?? { hardwareId: l.hardwareId, name: l.name, unit: l.unit, qty: 0, price: l.price, cost: 0, missing: l.missing };
    t.qty += l.qty;
    t.cost = t.qty * t.price;
    totals.set(l.hardwareId, t);
  }
  const list = [...totals.values()].sort((a, b) => a.name.localeCompare(b.name, 'hu'));
  return { lines, totals: list, cost: list.reduce((s, t) => s + t.cost, 0) };
}
