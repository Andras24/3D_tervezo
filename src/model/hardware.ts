import { buildCabinet } from './geometry';
import { panelPlane } from './shape';
import type { Cabinet, Hardware, Material, Panel, Project } from './types';

/**
 * Vasalatlista: a korpusz felépítéséből számolt darabszámok, valamint a furatlista
 * (a könyvtárban megadott furatképekből) a CNC-előkészítéshez.
 */

export interface HardwareLine {
  key: string;
  cabinetId: string;
  cabinet: string;
  hardwareId: string;
  name: string;
  code?: string;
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
  totals: { hardwareId: string; name: string; code?: string; unit: string; qty: number; price: number; cost: number; missing?: boolean }[];
  cost: number;
}

/** Pántok száma az ajtó magassága szerint. */
export function hingeCount(doorHeight: number): number {
  if (doorHeight <= 900) return 2;
  if (doorHeight <= 1600) return 3;
  if (doorHeight <= 2000) return 4;
  return 5;
}

/** Fogantyú középpontja a lap síkjában (U, V, mm; bal-alsó sarok = 0,0). */
export function handleCenter(panel: Panel): { u: number; v: number } {
  const [sx, sy] = panel.size;
  const isDrawer = panel.role === 'drawer-front';
  const hinge = panel.hinge;
  const fromHinge = hinge === 'right' ? 50 : sx - 50;
  const u = isDrawer ? sx / 2 : fromHinge;
  const v = isDrawer ? sy / 2 : (hinge === 'top' ? 40 : sy - 60);
  return { u, v };
}

/** Pántok helye a nyíló él hossza mentén (a középtől mérve, mm). */
export function hingePositions(len: number, n: number): number[] {
  const m = Math.min(100, len / 4);
  if (n <= 1) return [0];
  return Array.from({ length: n }, (_, i) => -len / 2 + m + ((len - 2 * m) * i) / (n - 1));
}

/** Összekötők száma egy illesztésnél a lap mélysége szerint. */
export function connectorsPerJoint(depth: number): number {
  if (depth <= 400) return 2;
  if (depth <= 700) return 3;
  return 4;
}

/** Blum pántnál a bukóajtó AVENTOS felnyílót kap pántok helyett. */
export function usesAventos(hingeHw: Hardware | undefined): boolean {
  return hingeHw?.manufacturer === 'Blum';
}

/** Előlap sűrűsége a súlybecsléshez (forgácslap / MDF, kg/m³) és egy fogantyú becsült súlya (kg). */
export const FRONT_DENSITY = 700;
export const HANDLE_WEIGHT = 0.15;

export interface AventosChoice {
  /** Korpuszmagasság helyett a bukóajtó magassága (mm). */
  kh: number;
  /** Előlapsúly a kétszeres fogantyúsúllyal (kg). */
  fg: number;
  /** Teljesítményfaktor: KH × FG. */
  lf: number;
  /** Erőhordozó készlet. */
  kit?: Hardware;
  /** Emelőkar készlet (HL top). */
  arm?: Hardware;
  /** Ha nincs illő készlet: miért. */
  problem?: string;
}

/** Illik-e a készlet a megadott korpuszmagassághoz, előlapsúlyhoz és teljesítményfaktorhoz. */
function liftFits(h: Hardware, kh: number, fg: number, lf: number): boolean {
  const l = h.lift!;
  return (
    kh >= l.khMin && kh <= l.khMax &&
    (l.lfMin == null || (lf >= l.lfMin && lf <= (l.lfMax ?? Infinity))) &&
    (l.fgMin == null || (fg >= l.fgMin && fg <= (l.fgMax ?? Infinity)))
  );
}

/**
 * Bukóajtóhoz illő AVENTOS készlet a katalógus szerint. Elsőként a HK top (LF = KH × FG szerint),
 * ha az nem jó (pl. 600 mm-nél magasabb ajtó), a HL top, majd a HS top a korpuszmagasság és az
 * előlapsúly szerint. Egy rendszeren belül átfedésnél az erősebb készlet (a Blum ajánlása);
 * ha a rendszerhez emelőkar is tartozik (HL top), az is magasság és súly szerint választódik.
 */
export function aventosFor(door: Panel, hardware: Hardware[], withHandle: boolean): AventosChoice {
  const { U: u, V: v } = panelPlane(door.size);
  const kh = Math.round(v);
  const fg = Math.round(((u * v * door.thickness) / 1e9) * FRONT_DENSITY * 100 + (withHandle ? 2 * HANDLE_WEIGHT * 100 : 0)) / 100;
  const lf = Math.round(kh * fg);
  const all = hardware.filter((h) => h.lift && !h.orphan);
  const kits = all.filter((h) => h.lift!.part !== 'arm');
  const strength = (h: Hardware) => h.lift!.lfMin ?? h.lift!.fgMin ?? h.lift!.khMin;
  const ranks = [...new Set(kits.map((h) => h.lift!.rank))].sort((a, b) => a - b);
  for (const rank of ranks) {
    const fit = kits.filter((h) => h.lift!.rank === rank && liftFits(h, kh, fg, lf)).sort((a, b) => strength(a) - strength(b) || a.lift!.khMin - b.lift!.khMin);
    if (!fit.length) continue;
    const kit = fit[fit.length - 1];
    const arms = all.filter((h) => h.lift!.part === 'arm' && h.lift!.system === kit.lift!.system);
    if (!arms.length) return { kh, fg, lf, kit };
    const arm = arms.filter((h) => liftFits(h, kh, fg, lf)).sort((a, b) => a.lift!.khMin - b.lift!.khMin).pop();
    if (arm) return { kh, fg, lf, kit, arm };
  }
  const maxKh = Math.max(0, ...kits.map((h) => h.lift!.khMax));
  const problem = !kits.length
    ? 'nincs AVENTOS készlet a könyvtárban'
    : kh > maxKh
      ? `${kh} mm magas bukóajtóhoz nincs egyrészes AVENTOS (max. ${maxKh} mm): két előlappal HF top kell, egyedi tételként`
      : `nincs illő készlet (KH ${kh} mm, FG ${fg} kg, LF ${lf})`;
  return { kh, fg, lf, problem };
}

function countFor(cab: Cabinet, panels: Panel[], legCount: number, aventos: boolean) {
  const doors = panels.filter((p) => p.role === 'door');
  // Tolóajtóhoz nem kell pánt (a sínt egyedi tételként lehet felvenni); AVENTOS-os bukóajtóhoz sem.
  const hinged = doors.filter((d) => d.hinge !== 'slide' && !(aventos && d.hinge === 'top'));
  const hinges = hinged.reduce((s, d) => s + (d.hinge === 'top' ? 2 : hingeCount(d.size[1])), 0);
  const drawers = panels.filter((p) => p.role === 'drawer-front').length;
  const shelves = panels.filter((p) => p.role === 'shelf').length;
  // Illesztések: tető és fenék két vége, fix polcok és válaszfalak két vége.
  const jointPanels = panels.filter((p) => p.role === 'top' || p.role === 'rail' || p.role === 'bottom' || p.role === 'fixed-shelf' || p.role === 'divider');
  const connectors = jointPanels.reduce((s, p) => s + 2 * connectorsPerJoint(p.size[2]), 0);
  // Külön lábazatnál és csak lábaknál a geometria adja a lábakat; padlóig érő oldalaknál a régi becslés.
  const legs = legCount || (cab.plinth > 0 && cab.construction.plinthType === 'sides' ? (cab.width > 1000 ? 6 : 4) : 0);
  return {
    hinge: { qty: hinges, reason: hinges ? `${hinged.length} ajtó, magasság szerint` : '' },
    slide: { qty: drawers, reason: drawers ? `${drawers} fiók` : '' },
    shelfSupport: { qty: shelves * 4, reason: shelves ? `${shelves} polc × 4` : '' },
    connector: { qty: connectors, reason: `${jointPanels.length} lap két vége` },
    handle: { qty: doors.length + drawers, reason: `${doors.length + drawers} front` },
    leg: { qty: legs, reason: legs ? (cab.width > 1000 ? `széles korpusz: ${legs}` : `${legs} sarok`) : '' },
  };
}

/**
 * Katalógusos fiókrendszer sorai: NL-enként a korpuszsín (vezetősín), doboznál a káva-készlet is,
 * a választott névleges hossz cikkszámával.
 */
function drawerSystemLines(cab: Cabinet, h: Hardware, drawers: { nl: number }[]): HardwareLine[] {
  const sys = h.drawer!;
  const byNl = new Map<number, number>();
  for (const d of drawers) byNl.set(d.nl, (byNl.get(d.nl) ?? 0) + 1);
  const out: HardwareLine[] = [];
  for (const [nl, qty] of [...byNl].sort((a, b) => a[0] - b[0])) {
    const len = sys.lengths.find((l) => l.nl === nl);
    const base = { cabinetId: cab.id, cabinet: cab.name, hardwareId: h.id, unit: 'pár', qty, price: h.price ?? 0, reason: `${qty} fiók, NL ${nl}` };
    out.push({ ...base, key: `${cab.id}:slide:${nl}`, name: `${h.name} – ${sys.kind === 'box' ? 'korpuszsín' : 'vezetősín'} NL ${nl}`, code: len?.code });
    if (sys.kind === 'box' && len?.sideCode) {
      out.push({ ...base, key: `${cab.id}:side:${nl}`, name: `${h.name} – káva-készlet NL ${nl}`, code: len.sideCode, price: 0 });
    }
  }
  return out;
}

export function buildHardwareList(project: Project, mats: Material[], hardware: Hardware[]): HardwareSummary {
  const byId = new Map(hardware.map((h) => [h.id, h]));
  const lines: HardwareLine[] = [];
  for (const cab of project.cabinets) {
    const { panels, legs, drawers } = buildCabinet(cab, mats, hardware);
    const hingeHw = cab.hardware.hinge ? byId.get(cab.hardware.hinge) : undefined;
    const aventos = usesAventos(hingeHw);
    const counts = countFor(cab, panels, legs.length, aventos);
    const line = (key: string, id: string, qty: number, reason: string, missing = false): HardwareLine => {
      const h = byId.get(id);
      return { key: `${cab.id}:${key}`, cabinetId: cab.id, cabinet: cab.name, hardwareId: id, name: h?.name ?? 'Ismeretlen vasalat', code: h?.code, unit: h?.unit ?? 'db', qty, price: h?.price ?? 0, reason, missing: missing || !h };
    };
    // Szerelőtalp: pántonként egy, a pánthoz megadott típusból.
    if (hingeHw?.plate && counts.hinge.qty) lines.push(line('plate', hingeHw.plate, counts.hinge.qty, `${counts.hinge.qty} pánt × 1`));
    // Bukóajtó Blum pánttal: AVENTOS HK top készlet a teljesítményfaktor szerint, tartozékokkal.
    if (aventos) {
      panels
        .filter((p) => p.role === 'door' && p.hinge === 'top')
        .forEach((p, i) => {
          const a = aventosFor(p, hardware, !!cab.hardware.handle);
          const why = `${p.name}: KH ${a.kh} × FG ${a.fg} kg = LF ${a.lf}`;
          if (!a.kit) {
            lines.push({ ...line(`lift:${i}`, 'aventos', 1, `${why} – ${a.problem}`, true), name: 'AVENTOS felnyíló – kézi választás kell', unit: 'készlet' });
            return;
          }
          lines.push(line(`lift:${i}`, a.kit.id, 1, why));
          if (a.arm) lines.push(line(`lift:${i}:arm`, a.arm.id, 1, `${a.kit.name.replace(/^Blum /, '')} emelőkarja`));
          a.kit.lift!.extras?.forEach((x) => lines.push(line(`lift:${i}:${x}`, x, 1, `${a.kit!.name.replace(/^Blum /, '')} tartozéka`)));
        });
    }
    (Object.keys(counts) as (keyof typeof counts)[]).forEach((k) => {
      const c = counts[k];
      const id = cab.hardware[k];
      if (!c.qty || !id) return;
      const h = byId.get(id);
      if (k === 'slide' && h?.drawer && drawers.length) {
        lines.push(...drawerSystemLines(cab, h, drawers));
        return;
      }
      lines.push({
        key: `${cab.id}:${k}`,
        cabinetId: cab.id,
        cabinet: cab.name,
        hardwareId: id,
        name: h?.name ?? 'Ismeretlen vasalat',
        code: h?.code,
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
        code: h?.code,
        unit: h?.unit ?? 'db',
        qty: e.qty,
        price: h?.price ?? 0,
        reason: 'egyedi tétel',
        missing: !h,
      });
    }
  }
  // Összesítés tételenként; fiókrendszernél cikkszámonként (eltérő NL = eltérő tétel).
  const totals = new Map<string, HardwareSummary['totals'][number]>();
  for (const l of lines) {
    const k = `${l.hardwareId}|${l.code ?? ''}|${l.name}`;
    const t = totals.get(k) ?? { hardwareId: l.hardwareId, name: l.name, code: l.code, unit: l.unit, qty: 0, price: l.price, cost: 0, missing: l.missing };
    t.qty += l.qty;
    t.cost = t.qty * t.price;
    totals.set(k, t);
  }
  const list = [...totals.values()].sort((a, b) => a.name.localeCompare(b.name, 'hu'));
  return { lines, totals: list, cost: list.reduce((s, t) => s + t.cost, 0) };
}

/** Egy furat a furatlistában (a lap síkjában, a bal-alsó saroktól mérve, mm). */
export interface DrillRow {
  key: string;
  cabinet: string;
  panel: string;
  panelKey: string;
  hardware: string;
  /** Melyik oldalra fúrunk: a lap belső vagy külső felére. */
  face: 'belső' | 'külső';
  /** Vízszintes hely a lap síkjában (U). */
  x: number;
  /** Függőleges hely a lap síkjában (V). */
  y: number;
  diameter: number;
  depth: number;
  qty: number;
}

export interface DrillSummary {
  rows: DrillRow[];
  /** Furatok száma összesen. */
  holes: number;
  /** Hány lapot érint. */
  panels: number;
}

/**
 * Furatlista: a könyvtárban megadott furatképek alapján a pántok, fogantyúk és
 * polctartók helye. A koordináták a lap síkjában értendők (bal-alsó sarok = 0,0).
 */
/** Egy korpusz furatai (a furatlista és a 3D furatjelölés közös forrása). */
export function cabinetDrills(cab: Cabinet, mats: Material[], hardware: Hardware[]): DrillRow[] {
  const byId = new Map(hardware.map((h) => [h.id, h]));
  const out: DrillRow[] = [];
  const add = (r: Omit<DrillRow, 'key' | 'qty'>) => {
    const key = [r.cabinet, r.panelKey, r.hardware, r.face, r.x, r.y, r.diameter, r.depth].join('|');
    out.push({ ...r, key, qty: 1 });
  };
  {
    const { panels } = buildCabinet(cab, mats, hardware);
    const hingeHw = cab.hardware.hinge ? byId.get(cab.hardware.hinge) : undefined;
    const handleHw = cab.hardware.handle ? byId.get(cab.hardware.handle) : undefined;
    const supportHw = cab.hardware.shelfSupport ? byId.get(cab.hardware.shelfSupport) : undefined;

    for (const p of panels) {
      const plane = panelPlane(p.size);
      const U = plane.U;
      const V = plane.V;

      // Pántok: a fészek és a rögzítő furatok az ajtó belső felén.
      if (p.role === 'door' && p.hinge && p.hinge !== 'slide' && !(p.hinge === 'top' && usesAventos(hingeHw)) && hingeHw?.drilling?.length) {
        const top = p.hinge === 'top';
        const n = top ? 2 : hingeCount(V);
        const along = hingePositions(top ? U : V, n);
        for (const s of along) {
          for (const h of hingeHw.drilling) {
            const x = top ? U / 2 + s + h.y : p.hinge === 'right' ? U - h.x : h.x;
            const y = top ? V - h.x : V / 2 + s + h.y;
            add({
              cabinet: cab.name,
              panel: `${p.name}`,
              panelKey: p.key,
              hardware: hingeHw.name,
              face: 'belső',
              x: round1(x),
              y: round1(y),
              diameter: h.d,
              depth: h.depth,
            });
          }
        }
      }

      // Fogantyú: az ajtó/fiókelő külső felén, a nyitó élnél.
      if ((p.role === 'door' || p.role === 'drawer-front') && handleHw?.drilling?.length) {
        const { u: u0, v: v0 } = handleCenter(p);
        for (const h of handleHw.drilling) {
          add({
            cabinet: cab.name,
            panel: p.name,
            panelKey: p.key,
            hardware: handleHw.name,
            face: 'külső',
            x: round1(u0 + h.x),
            y: round1(v0 + h.y),
            diameter: h.d,
            depth: h.depth,
          });
        }
      }

      // Polctartók: a polc négy sarka alatt, az oldallapok felé.
      if (p.role === 'shelf' && supportHw?.drilling?.length) {
        const inset = 37;
        const corners: [number, number][] = [
          [inset, inset],
          [U - inset, inset],
          [inset, V - inset],
          [U - inset, V - inset],
        ];
        for (const [x, y] of corners) {
          for (const h of supportHw.drilling) {
            add({
              cabinet: cab.name,
              panel: p.name,
              panelKey: p.key,
              hardware: supportHw.name,
              face: 'külső',
              x: round1(x + h.x),
              y: round1(y + h.y),
              diameter: h.d,
              depth: h.depth,
            });
          }
        }
      }
    }
  }
  return out;
}

export function buildDrillList(project: Project, mats: Material[], hardware: Hardware[]): DrillSummary {
  const rows = new Map<string, DrillRow>();
  const touched = new Set<string>();
  let holes = 0;
  for (const cab of project.cabinets) {
    for (const r of cabinetDrills(cab, mats, hardware)) {
      const ex = rows.get(r.key);
      if (ex) ex.qty += 1;
      else rows.set(r.key, r);
      holes += 1;
      touched.add(`${r.cabinet}|${r.panelKey}`);
    }
  }
  return { rows: [...rows.values()], holes, panels: touched.size };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Furatlista CSV (a lapokhoz kötött fúrások, CNC-előkészítéshez). */
export function drillListCsv(summary: DrillSummary): string {
  const lines: (string | number)[][] = [
    ['Korpusz', 'Lap', 'Vasalat', 'Oldal', 'X (mm)', 'Y (mm)', 'Átmérő (mm)', 'Mélység (mm)', 'Db'],
    ...summary.rows.map((r) => [r.cabinet, r.panel, r.hardware, r.face, r.x, r.y, r.diameter, r.depth, r.qty]),
  ];
  const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return '﻿' + lines.map((l) => l.map((c) => cell(typeof c === 'number' ? String(c).replace('.', ',') : c)).join(';')).join('\r\n');
}
