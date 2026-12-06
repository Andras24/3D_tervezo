import { materialById } from './defaults';
import { buildCabinet } from './geometry';
import type { Material, Panel, Project } from './types';

export interface CutRow {
  key: string;
  cabinet: string;
  name: string;
  materialId: string;
  materialName: string;
  /** Kész méret (élzárással együtt). */
  length: number;
  width: number;
  thickness: number;
  /** Szabási méret: a kész méretből levonva a zárt élek élzáróvastagsága. */
  cutLength: number;
  cutWidth: number;
  qty: number;
  edgesL: number;
  edgesW: number;
  edgeName: string;
}

export interface CutSummary {
  rows: CutRow[];
  /** Anyagonként: m², darabszám, becsült ár. */
  byMaterial: { materialId: string; name: string; area: number; count: number; price: number; cost: number }[];
  /** Élzárónként: folyóméter és becsült ár. */
  byEdge: { materialId: string; name: string; meters: number; price: number; cost: number }[];
  edgeMeters: number;
  panelCount: number;
}

/** Ráhagyás a költségbecsléshez: lapanyagnál a szabási hulladék, élzárónál a végek. */
export const BOARD_WASTE = 0.15;
export const EDGE_WASTE = 0.1;

export function cutSize(p: Panel, edge: Material | null): { cutLength: number; cutWidth: number } {
  const t = edge?.kind === 'edge' ? edge.thickness : 0;
  return {
    cutLength: round1(p.length - p.edgesW * t),
    cutWidth: round1(p.width - p.edgesL * t),
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** A szabásjegyzék: azonos korpuszon belül azonos méretű/anyagú/nevű lapok összevonva. */
export function buildCutList(project: Project, mats: Material[]): CutSummary {
  const rows = new Map<string, CutRow>();
  const byMat = new Map<string, CutSummary['byMaterial'][number]>();
  const byEdge = new Map<string, CutSummary['byEdge'][number]>();
  let edgeTotal = 0;
  let count = 0;
  for (const cab of project.cabinets) {
    const { panels } = buildCabinet(cab, mats);
    for (const p of panels) {
      const name = baseName(p);
      const m = materialById(mats, p.materialId);
      const edge = p.edgeId ? mats.find((x) => x.id === p.edgeId) ?? null : null;
      const { cutLength, cutWidth } = cutSize(p, edge);
      const key = [cab.id, name, p.materialId, p.length, p.width, p.thickness, p.edgesL, p.edgesW, p.edgeId ?? ''].join('|');
      const existing = rows.get(key);
      if (existing) existing.qty += 1;
      else
        rows.set(key, {
          key,
          cabinet: cab.name,
          name,
          materialId: p.materialId,
          materialName: m.name,
          length: p.length,
          width: p.width,
          thickness: p.thickness,
          cutLength,
          cutWidth,
          qty: 1,
          edgesL: p.edgesL,
          edgesW: p.edgesW,
          edgeName: edge?.name ?? '',
        });

      const area = (p.length * p.width) / 1e6;
      const bm = byMat.get(m.id) ?? { materialId: m.id, name: m.name, area: 0, count: 0, price: m.price ?? 0, cost: 0 };
      bm.area += area;
      bm.count += 1;
      bm.cost = bm.area * (1 + BOARD_WASTE) * bm.price;
      byMat.set(m.id, bm);

      const meters = (p.edgesL * p.length + p.edgesW * p.width) / 1000;
      if (meters > 0) {
        const eid = edge?.id ?? '';
        const be = byEdge.get(eid) ?? { materialId: eid, name: edge?.name ?? 'Élzáró (nincs megadva)', meters: 0, price: edge?.price ?? 0, cost: 0 };
        be.meters += meters;
        be.cost = be.meters * (1 + EDGE_WASTE) * be.price;
        byEdge.set(eid, be);
      }
      edgeTotal += meters;
      count += 1;
    }
  }
  return {
    rows: [...rows.values()],
    byMaterial: [...byMat.values()].sort((a, b) => b.area - a.area),
    byEdge: [...byEdge.values()].sort((a, b) => b.meters - a.meters),
    edgeMeters: edgeTotal,
    panelCount: count,
  };
}

function baseName(p: Panel): string {
  // „Fiókelő 2” → „Fiókelő”, „Oldal (bal)” → „Oldal”, hogy az azonos lapok összevonhatók legyenek.
  return p.name.replace(/ \d+$/, '').replace(/ \((bal|jobb)\)$/, '');
}

export function cutListCsv(summary: CutSummary): string {
  const head = [
    'Korpusz',
    'Megnevezés',
    'Anyag',
    'Kész hossz',
    'Kész szél.',
    'Vastagság',
    'Szabási hossz',
    'Szabási szél.',
    'Db',
    'Élzárás hossz',
    'Élzárás szél.',
    'Élzáró',
  ];
  const lines: (string | number)[][] = [
    head,
    ...summary.rows.map((r) => [
      r.cabinet,
      r.name,
      r.materialName,
      r.length,
      r.width,
      r.thickness,
      r.cutLength,
      r.cutWidth,
      r.qty,
      r.edgesL,
      r.edgesW,
      r.edgeName,
    ]),
  ];
  return '﻿' + lines.map((l) => l.map((c) => csvCell(typeof c === 'number' ? String(c).replace('.', ',') : c)).join(';')).join('\r\n');
}

export function csvCell(s: string): string {
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
