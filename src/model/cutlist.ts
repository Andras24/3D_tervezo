import { materialById } from './defaults';
import { buildCabinet } from './geometry';
import { isShaped, panelPlane, shapeArea } from './shape';
import type { Hardware, Material, Panel, PanelEdgeSide, Project } from './types';
import type { HardwareSummary } from './hardware';

export interface CutRow {
  key: string;
  cabinet: string;
  name: string;
  materialId: string;
  materialName: string;
  /** Anyagkód a rendeléshez (ha meg van adva). */
  materialCode?: string;
  supplier?: string;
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
  /** Mely fizikai élek kaptak élzárást (fizikai oldal szerint). */
  bandedSides: PanelEdgeSide[];
  edgeName: string;
  /** Tényleges terület (m²): alakos lapnál a kontúr mínusz kivágások. */
  area: number;
  /** A lap erezete számít (nem forgatható szabásnál). */
  grain: boolean;
  /** Egyedi alak rövid leírása (pl. „kontúr · 2 kivágás”), ha a lap nem sima téglalap. */
  shape?: string;
}

/** Az egyedi lapalak rövid leírása a szabásjegyzékhez. */
export function shapeNote(p: Panel): string | undefined {
  if (!isShaped(p.shape)) return undefined;
  const parts: string[] = [];
  if (p.shape!.outline) parts.push('egyedi kontúr');
  const n = p.shape!.cutouts.length;
  if (n) parts.push(`${n} kivágás`);
  return parts.join(' · ');
}

export interface MaterialUsage {
  materialId: string;
  name: string;
  code?: string;
  supplier?: string;
  /** Tényleges (alakos lapnál pontos) terület, m². */
  area: number;
  /** Befoglaló téglalapok területe, m² (összehasonlításhoz). */
  boundingArea: number;
  count: number;
  price: number;
  /** Költség: táblaigény alapján, ha ismert a táblaméret, egyébként hulladékkal. */
  cost: number;
  /** Szükséges táblák száma (becslés); null, ha nincs megadva táblaméret. */
  sheets: number | null;
  sheetArea: number;
  /** Tábla-kihasználtság % (0..100), ha van táblaigény. */
  yieldPct: number | null;
}

export interface CutSummary {
  rows: CutRow[];
  /** Anyagonként: m², darabszám, táblaigény, becsült ár. */
  byMaterial: MaterialUsage[];
  /** Élzárónként: folyóméter és becsült ár. */
  byEdge: { materialId: string; name: string; meters: number; price: number; cost: number }[];
  edgeMeters: number;
  panelCount: number;
  /** Összes szükséges tábla (becslés), csak a táblamérettel rendelkező anyagokra. */
  sheetCount: number;
  /** Szabási hulladék az anyagköltségből (Ft), a táblaigény és a tiszta terület különbsége. */
  sheetWasteCost: number;
}

/** Ráhagyás a költségbecsléshez, ha nincs táblaméret: lapanyagnál a szabási hulladék. */
export const BOARD_WASTE = 0.15;
export const EDGE_WASTE = 0.1;
/** Fűrészlap-rés a táblaigény becslésénél (mm). */
export const KERF = 4;

/** Az élek fizikai neve a feliratokhoz. */
export const EDGE_SIDE_LABEL: Record<PanelEdgeSide, string> = {
  front: 'elülső',
  back: 'hátsó',
  left: 'bal',
  right: 'jobb',
  top: 'felső',
  bottom: 'alsó',
};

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

interface Piece {
  length: number;
  width: number;
  canRotate: boolean;
}

interface PlacedSheet {
  shelves: { y: number; h: number; x: number }[];
  used: number;
}

/**
 * Táblaigény becslése egyszerű polcos (shelf) bepakolással: a lapokat a tábla hossza mentén
 * soroljuk, a szélességet polcmagasságként használva. Puha (nem erezett) lap forgatható.
 * Ez nem optimális bepakolás, de a valós táblaigényhez közelít.
 */
export function estimateSheets(pieces: Piece[], sheetL: number, sheetW: number, kerf = KERF): { sheets: number; used: number; capacity: number } {
  if (!pieces.length || sheetL <= 0 || sheetW <= 0) return { sheets: 0, used: 0, capacity: 0 };
  const L = Math.max(sheetL, sheetW);
  const W = Math.min(sheetL, sheetW);
  const items = [...pieces].sort((a, b) => Math.max(b.length, b.width) - Math.max(a.length, a.width));
  const sheets: PlacedSheet[] = [];
  for (const p of items) {
    let placed = false;
    const orientations: { l: number; h: number }[] = [{ l: p.length, h: p.width }];
    if (p.canRotate) orientations.push({ l: p.width, h: p.length });
    for (const s of sheets) {
      for (const o of orientations) {
        for (const sh of s.shelves) {
          if (sh.h + 0.01 < o.h) continue;
          if (sh.x + o.l + kerf - 0.01 > L) continue;
          sh.x += o.l + kerf;
          s.used += p.length * p.width;
          placed = true;
          break;
        }
        if (placed) break;
      }
      if (placed) break;
      // Új polc a táblán, ha még befér.
      const nextY = s.shelves.reduce((m, sh) => m + sh.h + kerf, 0);
      const fits = orientations.filter((o) => o.l <= L && o.h <= W && nextY + o.h <= W);
      if (fits.length) {
        const o = fits.sort((a, b) => a.h - b.h)[0];
        s.shelves.push({ y: nextY, h: o.h, x: o.l + kerf });
        s.used += p.length * p.width;
        placed = true;
        break;
      }
    }
    if (!placed) {
      const fits = orientations.filter((o) => o.l <= L && o.h <= W);
      if (!fits.length) continue; // a lap nem fér a táblára: a táblaigényt nem növeljük
      const o = fits.sort((a, b) => a.h - b.h)[0];
      const s: PlacedSheet = { shelves: [{ y: 0, h: o.h, x: o.l + kerf }], used: p.length * p.width };
      sheets.push(s);
    }
  }
  const capacity = sheets.length * L * W;
  return { sheets: sheets.length, used: sheets.reduce((s, x) => s + x.used, 0), capacity };
}

/** A szabásjegyzék: azonos korpuszon belül azonos méretű/anyagú/nevű lapok összevonva. */
export function buildCutList(project: Project, mats: Material[], hardware?: Hardware[]): CutSummary {
  const rows = new Map<string, CutRow>();
  const pieces = new Map<string, Piece[]>();
  const byMat = new Map<string, MaterialUsage>();
  const byEdge = new Map<string, CutSummary['byEdge'][number]>();
  let edgeTotal = 0;
  let count = 0;
  for (const cab of project.cabinets) {
    const { panels } = buildCabinet(cab, mats, hardware);
    for (const p of panels) {
      if (p.metal) continue; // gyári fém belső előlap: vasalat, nem lap
      const name = baseName(p);
      const m = materialById(mats, p.materialId);
      const edge = p.edgeId ? mats.find((x) => x.id === p.edgeId) ?? null : null;
      const { cutLength, cutWidth } = cutSize(p, edge);
      const shape = shapeNote(p);
      const sideKey = (p.bandedEdges ?? []).join(',');
      const key = [cab.id, name, p.materialId, p.length, p.width, p.thickness, p.edgesL, p.edgesW, p.edgeId ?? '', sideKey, shape ? p.key : ''].join('|');
      const plane = panelPlane(p.size);
      const area = shapeArea(p.shape, plane.U, plane.V) / 1e6;
      const existing = rows.get(key);
      if (existing) existing.qty += 1;
      else
        rows.set(key, {
          key,
          cabinet: cab.name,
          name,
          materialId: p.materialId,
          materialName: m.name,
          materialCode: m.code,
          supplier: m.supplier,
          length: p.length,
          width: p.width,
          thickness: p.thickness,
          cutLength,
          cutWidth,
          qty: 1,
          shape,
          edgesL: p.edgesL,
          edgesW: p.edgesW,
          bandedSides: p.bandedEdges ?? [],
          edgeName: edge?.name ?? '',
          area,
          grain: !!m.grain,
        });

      const list = pieces.get(m.id) ?? [];
      list.push({ length: cutLength, width: cutWidth, canRotate: !m.grain });
      pieces.set(m.id, list);

      const bm =
        byMat.get(m.id) ??
        ({
          materialId: m.id,
          name: m.name,
          code: m.code,
          supplier: m.supplier,
          area: 0,
          boundingArea: 0,
          count: 0,
          price: m.price ?? 0,
          cost: 0,
          sheets: null,
          sheetArea: 0,
          yieldPct: null,
        } satisfies MaterialUsage);
      bm.area += area;
      bm.boundingArea += (p.length * p.width) / 1e6;
      bm.count += 1;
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

  // Táblaigény anyagonként, majd a költség ebből (ha van táblaméret).
  let sheetCount = 0;
  let sheetWasteCost = 0;
  for (const bm of byMat.values()) {
    const m = materialById(mats, bm.materialId);
    const boardPieces = pieces.get(bm.materialId) ?? [];
    if (m.kind !== 'edge' && m.sheetLength && m.sheetWidth) {
      const est = estimateSheets(boardPieces, m.sheetLength, m.sheetWidth);
      bm.sheets = est.sheets;
      bm.sheetArea = (est.sheets * m.sheetLength * m.sheetWidth) / 1e6;
      bm.yieldPct = est.capacity > 0 ? Math.round((est.used / est.capacity) * 1000) / 10 : null;
      bm.cost = bm.sheetArea * bm.price;
      const wasteArea = Math.max(0, bm.sheetArea - bm.area);
      sheetWasteCost += wasteArea * bm.price;
      sheetCount += est.sheets;
    } else {
      bm.sheets = null;
      bm.sheetArea = bm.area * (1 + BOARD_WASTE);
      bm.cost = bm.sheetArea * bm.price;
    }
  }

  return {
    rows: [...rows.values()],
    byMaterial: [...byMat.values()].sort((a, b) => b.area - a.area),
    byEdge: [...byEdge.values()].sort((a, b) => b.meters - a.meters),
    edgeMeters: edgeTotal,
    panelCount: count,
    sheetCount,
    sheetWasteCost,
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
    'Anyagkód',
    'Beszállító',
    'Kész hossz',
    'Kész szél.',
    'Vastagság',
    'Szabási hossz',
    'Szabási szél.',
    'Db',
    'Élzárás hossz',
    'Élzárás szél.',
    'Élzárt oldalak',
    'Élzáró',
    'Erezet',
    'Terület (m²)',
    'Alak',
  ];
  const lines: (string | number)[][] = [
    head,
    ...summary.rows.map((r) => [
      r.cabinet,
      r.name,
      r.materialName,
      r.materialCode ?? '',
      r.supplier ?? '',
      r.length,
      r.width,
      r.thickness,
      r.cutLength,
      r.cutWidth,
      r.qty,
      r.edgesL,
      r.edgesW,
      r.bandedSides.map((s) => EDGE_SIDE_LABEL[s]).join(', '),
      r.edgeName,
      r.grain ? 'igen' : '',
      r.area,
      r.shape ?? '',
    ]),
  ];
  return '﻿' + lines.map((l) => l.map((c) => csvCell(typeof c === 'number' ? String(c).replace('.', ',') : c)).join(';')).join('\r\n');
}

/** Anyagonkénti összesítő (táblaigény, kihasználtság) külön CSV-hez. */
export function materialsCsv(summary: CutSummary): string {
  const lines: (string | number)[][] = [
    ['Anyag', 'Kód', 'Beszállító', 'Terület (m²)', 'Tábla db', 'Tábla terület (m²)', 'Kihasználtság %', 'Egységár', 'Összesen'],
    ...summary.byMaterial.map((m) => [
      m.name,
      m.code ?? '',
      m.supplier ?? '',
      m.area.toFixed(3).replace('.', ','),
      m.sheets ?? '',
      m.sheetArea.toFixed(3).replace('.', ','),
      m.yieldPct ?? '',
      m.price,
      Math.round(m.cost),
    ]),
  ];
  return '﻿' + lines.map((l) => l.map((c) => csvCell(String(c))).join(';')).join('\r\n');
}

export interface CostTotals {
  boards: number;
  edges: number;
  hardware: number;
  labour: number;
  total: number;
  rounded: number;
}

/** Anyag, élzáró, vasalat + munkadíj és kerekítés együtt. A státuszsor is ezt használja. */
export function costTotals(cut: CutSummary, hw: HardwareSummary, settings: { labourPercent?: number; rounding?: number } | undefined): CostTotals {
  const boards = cut.byMaterial.reduce((s, m) => s + m.cost, 0);
  const edges = cut.byEdge.reduce((s, m) => s + m.cost, 0);
  const hardware = hw.cost;
  const labour = ((boards + edges + hardware) * (settings?.labourPercent ?? 0)) / 100;
  const total = boards + edges + hardware + labour;
  const r = settings?.rounding ?? 0;
  const rounded = r > 0 ? Math.round(total / r) * r : total;
  return { boards, edges, hardware, labour, total, rounded };
}

export function csvCell(s: string): string {
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
