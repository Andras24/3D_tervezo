import { handleLayout, handlePlaceFor } from './handle';
import { frontWeight, liftHingeCount, pickLift, type LiftPick } from './blumLift';
import { materialById } from './defaults';
import { buildCabinet, type CabinetGeometry } from './geometry';
import { choiceSignature, effectiveChoice } from './hwChoice';
import { choiceColor, type HwColor } from './blumColors';
import { drawerGallery, innerHolderCode } from './drawerGallery';
import { insertLayout } from './blumInsert';
import { panelPlane } from './shape';
import { findZone } from './zones';
import type { Cabinet, Hardware, HardwareChoice, LiftSystem, Material, MotionSystem, Panel, PocketSystem, Project } from './types';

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
  /** Figyelmeztetés a tételhez (pl. nincs a fronthoz illő felnyíló-változat). */
  warning?: string;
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
  /** Figyelmeztetések (felnyíló tartományon kívül stb.). */
  warnings: string[];
}

/** Pántok száma csak az ajtó magassága szerint (ha a súly nem ismert). */
export function hingeCount(doorHeight: number): number {
  if (doorHeight <= 900) return 2;
  if (doorHeight <= 1600) return 3;
  if (doorHeight <= 2000) return 4;
  if (doorHeight <= 2400) return 5;
  return 6;
}

/**
 * Blum ajánlás (katalógus „Kivetőpántok mennyisége”: az előlap magassága ÉS súlya szerint, 600 mm
 * széles előlapra): a magasság és a súly szerinti szám közül a nagyobb. Szélesebb előlapnál a súly
 * a szélesség arányában többet számít. A diagram értékei közelítők – a Blum konfigurátorban ellenőrizhető.
 */
export function recommendedHinges(heightMm: number, widthMm: number, thicknessMm: number): { n: number; kg: number; by: 'magasság' | 'súly' } {
  const kg = frontWeight(widthMm, heightMm, thicknessMm);
  const eff = kg * Math.max(1, widthMm / 600);
  const byH = hingeCount(heightMm);
  const byW = eff <= 6 ? 2 : eff <= 12 ? 3 : eff <= 17 ? 4 : eff <= 22 ? 5 : 6;
  return { n: Math.max(byH, byW), kg: Math.round(kg * 10) / 10, by: byW > byH ? 'súly' : 'magasság' };
}

/** Fogantyú középpontja a lap síkjában (U, V, mm; bal-alsó sarok = 0,0). */
/** Oldalra nyíló ajtón a rúdfogantyú függőleges (a furatkép 90°-kal elforgatva), fiókon és bukóajtón vízszintes. */
export function handleVertical(panel: Panel): boolean {
  return panel.role === 'door' && (panel.hinge === 'left' || panel.hinge === 'right');
}

export function handleCenter(panel: Panel): { u: number; v: number } {
  const [sx, sy] = panel.size;
  const isDrawer = panel.role === 'drawer-front';
  const hinge = panel.hinge;
  const fromHinge = hinge === 'right' ? 50 : sx - 50;
  const u = isDrawer ? sx / 2 : fromHinge;
  // Oldalra nyíló ajtón a függőleges fogantyú közepe 150 mm-re a felső éltől (ne lógjon ki).
  const v = isDrawer ? sy / 2 : hinge === 'top' ? 40 : Math.max(sy / 2, sy - 150);
  return { u, v };
}

/** Pántok helye a nyíló él hossza mentén (a középtől mérve, mm). */
export function hingePositions(len: number, n: number): number[] {
  const m = Math.min(100, len / 4);
  if (n <= 1) return [0];
  return Array.from({ length: n }, (_, i) => -len / 2 + m + ((len - 2 * m) * i) / (n - 1));
}

/**
 * Pántok helye egy ajtón úgy, hogy a tiltott sávokra (a belső fiókok sínje és távtartója) ne
 * kerüljön pánt: az ütköző pánt a legközelebbi szabad helyre csúszik (az ajtó végeitől min. 70 mm).
 */
export function hingePositionsAvoiding(len: number, n: number, avoid?: [number, number][]): number[] {
  const base = hingePositions(len, n);
  if (!avoid?.length) return base;
  const lo = -len / 2 + 70;
  const hi = len / 2 - 70;
  const blocked = (v: number) => avoid.some(([a, b]) => v > a && v < b);
  const out: number[] = [];
  for (const p of base) {
    if (!blocked(p)) {
      out.push(p);
      continue;
    }
    const cands = avoid.flatMap(([a, b]) => [a, b]).filter((v) => v >= lo && v <= hi && !blocked(v) && out.every((o) => Math.abs(o - v) > 60));
    cands.sort((a, b) => Math.abs(a - p) - Math.abs(b - p));
    out.push(cands[0] ?? p);
  }
  return out.sort((a, b) => a - b);
}

/** Egy ajtó pántjainak helye a nyíló él mentén (a belső fiókok sínjét kikerülve). */
export function doorHingePositions(p: Panel, len: number, n: number): number[] {
  return p.hinge === 'left' || p.hinge === 'right' ? hingePositionsAvoiding(len, n, p.hingeAvoid) : hingePositions(len, n);
}

/** Ütközik-e egy pánt a belső fiókok sínjével (nincs szabad hely az ajtón). */
export function hingeClash(p: Panel, n: number): boolean {
  if (!p.hingeAvoid?.length || (p.hinge !== 'left' && p.hinge !== 'right')) return false;
  const pos = doorHingePositions(p, p.size[1], n);
  return pos.some((v) => p.hingeAvoid!.some(([a, b]) => v > a && v < b));
}

/** Összekötők száma egy illesztésnél a lap mélysége szerint. */
export function connectorsPerJoint(depth: number): number {
  if (depth <= 400) return 2;
  if (depth <= 700) return 3;
  return 4;
}

/** Hány pánt kell egy ajtóra: oldalra nyílónál a magasság, bukóajtónál a felnyíló szerint. */
export function doorHingeCount(d: Panel, lift?: LiftSystem, pocket?: PocketSystem): number {
  if (d.hinge === 'slide') return 0;
  // REVEGO: a pocket-készlet a saját pántjait tartalmazza.
  if (pocket && (d.hinge === 'left' || d.hinge === 'right')) return 0;
  if (d.hinge !== 'top') return d.hinges && d.hinges > 0 ? d.hinges : recommendedHinges(d.size[1], d.size[0], d.thickness).n;
  // HF/HS/HL: a felnyíló tartja a frontot, pánt nem kell (HF-nél a középső pántok a felnyíló tételei).
  if (lift && !lift.needsHinges) return 0;
  if (d.lift === 'hf-lower') return 0;
  return lift ? liftHingeCount(d.size[0]) : 2;
}

/** Kér-e fogantyút a belső fiók (a rekesz Front beállítása). */
export function innerHandleOf(cab: Cabinet, p: Panel): boolean {
  if (!p.inner || !p.zoneId || p.metal) return false;
  return !!findZone(cab.root, p.zoneId)?.front.innerHandle;
}

function findHw(hardware: Hardware[], id: string | null | undefined): Hardware | undefined {
  return id ? hardware.find((h) => h.id === id) : undefined;
}

export function liftSystem(cab: Cabinet, hardware: Hardware[]): LiftSystem | undefined {
  return findHw(hardware, cab.hardware.lift)?.lift;
}

export function motionSystem(cab: Cabinet, hardware: Hardware[]): MotionSystem | undefined {
  return findHw(hardware, cab.hardware.motion)?.motion;
}

/** Egy felnyíló front (HF-nél a két fél együtt) és a hozzá választott AVENTOS változat. */
export interface LiftCheck {
  panels: Panel[];
  width: number;
  /** A front teljes magassága (≈ korpuszmagasság, KH). */
  kh: number;
  /** Frontsúly (kg), a fogantyúval együtt. */
  fg: number;
  pick: LiftPick;
}

/** A szekrény felnyíló frontjai és a hozzájuk illő AVENTOS változat (LF = KH × frontsúly). */
export function liftChecks(cab: Cabinet, mats: Material[], hardware: Hardware[], geo?: CabinetGeometry): LiftCheck[] {
  const g = geo ?? buildCabinet(cab, mats, hardware);
  // A felnyíló rekeszenként eltérhet: minden bukóajtóhoz a saját rekeszének választása.
  const specOf = (p: Panel) => {
    const id = effectiveChoice(cab, p.zoneId).lift;
    return id ? findHw(hardware, id)?.lift : undefined;
  };
  const flaps = g.panels.filter((p) => p.role === 'door' && p.hinge === 'top' && specOf(p));
  const groups: Panel[][] = [];
  for (const p of flaps) {
    if (p.lift === 'hf-lower') continue;
    if (p.lift === 'hf-upper') groups.push([p, ...flaps.filter((q) => q.lift === 'hf-lower' && q.zoneId === p.zoneId)]);
    else groups.push([p]);
  }
  const t = materialById(mats, cab.materials.front).thickness;
  return groups.map((ps) => {
    const ch = effectiveChoice(cab, ps[0].zoneId);
    const spec = specOf(ps[0])!;
    const handle = !!ch.handle && !(ch.motion ? findHw(hardware, ch.motion)?.motion?.handleless : false);
    const width = Math.max(...ps.map((p) => p.size[0]));
    const top = Math.max(...ps.map((p) => p.center[1] + p.size[1] / 2));
    const bottom = Math.min(...ps.map((p) => p.center[1] - p.size[1] / 2));
    const kh = Math.round(top - bottom);
    // A fogantyú súlya a Blum szerint kétszeresen számít (kb. 0,25 kg-os fogantyúval).
    const fg = ps.reduce((s, p) => s + frontWeight(p.size[0], p.size[1], t), 0) + (handle ? 2 * 0.25 : 0);
    return { panels: ps, width, kh, fg: Math.round(fg * 10) / 10, pick: pickLift(spec, kh, fg, width) };
  });
}

/** Kap-e fogantyút a front (HF alsó fele nem, nyitástámogatásos front sem). */
export function frontHasHandle(p: Panel, lift?: LiftSystem, motion?: MotionSystem, pocket?: PocketSystem, innerHandle?: boolean): boolean {
  // Belső fiók: alapból fogantyú nélkül (a belső elő alá / fölé nyúlva nyitható).
  if (p.inner) return !!innerHandle;
  if (p.lift === 'hf-upper') return false;
  // REVEGO: beépített TIP-ON, fogantyú nélkül.
  if (pocket && (p.hinge === 'left' || p.hinge === 'right')) return false;
  if (!motion?.handleless) return true;
  const a = motion.appliesTo;
  if (p.role === 'drawer-front') return !a.includes('drawer');
  if (p.hinge === 'top') return !(lift && a.includes('lift'));
  if (p.hinge === 'left' || p.hinge === 'right') return !a.includes('door');
  return true;
}

function countFor(cab: Cabinet, panels: Panel[], legCount: number, lift?: LiftSystem, motion?: MotionSystem, body = true, pocket?: PocketSystem) {
  const doors = panels.filter((p) => p.role === 'door');
  // Tolóajtóhoz nem kell pánt (a sínt egyedi tételként lehet felvenni).
  const hinges = doors.reduce((s, d) => s + doorHingeCount(d, lift, pocket), 0);
  const drawers = panels.filter((p) => p.role === 'drawer-front').length;
  // Belső fiók fogantyúja csak, ha a rekeszben kérték.
  const innerNoHandle = motion?.handleless && motion.appliesTo.includes('drawer') ? 0 : panels.filter((p) => p.role === 'drawer-front' && p.inner && !innerHandleOf(cab, p)).length;
  const swing = doors.filter((d) => d.hinge === 'left' || d.hinge === 'right').length;
  const flaps = doors.filter((d) => d.hinge === 'top' && d.lift !== 'hf-lower').length;
  const fronts = doors.filter((d) => d.lift !== 'hf-lower').length + drawers;
  const a = motion?.appliesTo ?? [];
  const handleFree = pocket ? swing + (motion?.handleless ? (a.includes('drawer') ? drawers : 0) + (a.includes('lift') && lift ? flaps : 0) : 0)
    : motion?.handleless ? (a.includes('door') ? swing : 0) + (a.includes('drawer') ? drawers : 0) + (a.includes('lift') && lift ? flaps : 0) : 0;
  const handles = Math.max(0, fronts - handleFree - innerNoHandle);
  const shelves = panels.filter((p) => p.role === 'shelf').length;
  // Illesztések: tető és fenék két vége, fix polcok és válaszfalak két vége.
  const jointPanels = panels.filter((p) => p.role === 'top' || p.role === 'rail' || p.role === 'bottom' || p.role === 'fixed-shelf' || p.role === 'divider');
  const connectors = jointPanels.reduce((s, p) => s + 2 * connectorsPerJoint(p.size[2]), 0);
  // Külön lábazatnál és csak lábaknál a geometria adja a lábakat; padlóig érő oldalaknál a régi becslés.
  const legs = !body ? 0 : legCount || (cab.plinth > 0 && cab.construction.plinthType === 'sides' ? (cab.width > 1000 ? 6 : 4) : 0);
  return {
    hinge: { qty: hinges, reason: hinges ? `${doors.filter((d) => doorHingeCount(d, lift, pocket) > 0).length} ajtó, ${doors.some((d) => d.hinges) ? 'részben kézi pántszám' : 'magasság és súly szerint'}` : '' },
    slide: { qty: drawers, reason: drawers ? `${drawers} fiók` : '' },
    shelfSupport: { qty: shelves * 4, reason: shelves ? `${shelves} polc × 4` : '' },
    connector: { qty: connectors, reason: `${jointPanels.length} lap két vége` },
    handle: { qty: handles, reason: `${handles} front${handleFree ? ` (${handleFree} fogantyú nélkül)` : ''}` },
    leg: { qty: legs, reason: legs ? (cab.width > 1000 ? `széles korpusz: ${legs}` : `${legs} sarok`) : '' },
  };
}

/**
 * Katalógusos fiókrendszer sorai: NL-enként a korpuszsín (vezetősín), doboznál a káva-készlet is,
 * a választott névleges hossz cikkszámával.
 */
/** A színváltozat a tétel nevében, a Blum színkóddal (rendeléskor a cikkszám után írandó, pl. 770M5002S OG-M). */
const colorSuffix = (c?: HwColor) => (c ? ` – ${c.name} (${c.code})` : '');

function drawerSystemLines(cab: Cabinet, h: Hardware, drawers: { nl: number; inner?: boolean; metal?: number; zoneId?: string }[]): HardwareLine[] {
  const sys = h.drawer!;
  const col = choiceColor(h, cab.hardware, 'slide');
  const byNl = new Map<number, number>();
  for (const d of drawers) byNl.set(d.nl, (byNl.get(d.nl) ?? 0) + 1);
  const out: HardwareLine[] = [];
  for (const [nl, qty] of [...byNl].sort((a, b) => a[0] - b[0])) {
    const len = sys.lengths.find((l) => l.nl === nl);
    const railPrice = len?.price ?? h.price ?? 0;
    const sidePrice = len?.sidePrice ?? 0;
    const base = { cabinetId: cab.id, cabinet: cab.name, hardwareId: h.id, unit: 'pár', qty, price: railPrice, reason: `${qty} fiók, NL ${nl}` };
    out.push({ ...base, key: `${cab.id}:slide:${nl}`, name: `${h.name} – ${sys.kind === 'box' ? 'korpuszsín' : 'vezetősín'} NL ${nl}`, code: len?.code, price: railPrice });
    if (sys.kind === 'box' && len?.sideCode) {
      out.push({ ...base, key: `${cab.id}:side:${nl}`, name: `${h.name} – káva-készlet NL ${nl}${colorSuffix(col)}`, code: len.sideCode, price: sidePrice });
    }
    // Hátfalrögzítő fa hátfalhoz (bal/jobb): fiókonként 1 pár, külön rendelendő (METABOX-nál a kávába épített).
    if (sys.kind === 'box' && sys.backFixing) {
      out.push({ ...base, key: `${cab.id}:backfix:${nl}`, name: `${h.name.replace(/ \(káva[^)]*\)/, '')} – hátfalrögzítő fa hátfalhoz bal/jobb${colorSuffix(col)}`, code: sys.backFixing, price: sys.backFixingPrice ?? 0, reason: `${qty} fiók` });
    }
    // Előlaprögzítő (csavaros változat; bepréselős / INSERTA / EXPANDO a katalógusban): fiókonként 1 pár.
    // Belső fióknál a rendszer saját belső előlaprögzítője, ha van (METABOX), különben a szokásos.
    // A gyári fém belső előlaphoz saját előlaptartó készlet jár: ezeknél nincs külön előlaprögzítő.
    const nMetal = drawers.filter((d) => d.nl === nl && d.metal).length;
    const nInner = drawers.filter((d) => d.nl === nl && d.inner && !d.metal).length;
    const nOuter = qty - nInner - nMetal;
    const sysName = h.name.replace(/ \(káva[^)]*\)/, '');
    if (sys.kind === 'box' && sys.frontFixing && (nOuter || (nInner && !sys.innerFrontFixing))) {
      const n = sys.innerFrontFixing ? nOuter : nOuter + nInner;
      out.push({ ...base, key: `${cab.id}:frontfix:${nl}`, name: `${sysName} – előlaprögzítő bal/jobb (csavaros)`, code: sys.frontFixing, qty: n, price: sys.frontFixingPrice ?? 0, reason: nInner && !sys.innerFrontFixing ? `${n} fiók (ebből ${nInner} belső)` : `${n} fiók` });
    }
    if (sys.kind === 'box' && sys.innerFrontFixing && nInner) {
      out.push({ ...base, key: `${cab.id}:innerfix:${nl}`, name: `${sysName} – előlaprögzítő belső fiókhoz bal/jobb`, code: sys.innerFrontFixing, qty: nInner, unit: 'pár', price: 0, reason: `${nInner} belső fiók` });
    }
    if (sys.kind === 'box' && sys.innerMetal && nMetal) {
      const im = sys.innerMetal;
      const holders = new Map<string, number>();
      for (const d of drawers.filter((x) => x.nl === nl && x.metal)) {
        const code = innerHolderCode(sys, d.zoneId ? effectiveChoice(cab, d.zoneId) : cab.hardware) ?? im.holder;
        holders.set(code, (holders.get(code) ?? 0) + 1);
      }
      for (const [code, n] of holders) {
        out.push({ ...base, key: `${cab.id}:innerholder:${nl}:${code}`, name: `${sysName} – előlaptartó készlet belső fiókhoz${colorSuffix(col)}`, code, qty: n, unit: 'készlet', price: 0, reason: `${n} fém elős belső fiók` });
      }
      const cuts = drawers.filter((x) => x.nl === nl && x.metal).map((x) => x.metal!);
      const cutTxt = [...new Set(cuts)].map((c) => `${c} mm`).join(', ');
      out.push({ ...base, key: `${cab.id}:innermetal:${nl}`, name: `${sysName} – fém belső előlap (nút nélkül, ${im.stock} mm, méretre vágva)${colorSuffix(col)}`, code: im.code, qty: nMetal, unit: 'db', price: 0, reason: `${nMetal} belső fiók, vágás: ${cutTxt} (LW − ${im.deduct})` });
    }
    // Fiókmagasító a választott változat szerint: hosszanti korlát (bal/jobb) vagy oldalsó magasító elem.
    const gal = sys.kind === 'box' ? drawerGallery(sys, cab.hardware) : undefined;
    if (gal) {
      const rails = gal.kind === 'rail' ? Math.max(1, gal.rails ?? 1) : 0;
      out.push({
        ...base,
        key: `${cab.id}:gallery:${nl}`,
        name: `${h.name} – ${gal.kind === 'rail' ? 'hosszanti magasító korlát bal/jobb' : 'fiókoldal magasító elem bal/jobb'} NL ${nl}${colorSuffix(col)}`,
        code: undefined,
        qty: qty * (rails || 1),
        price: 0,
        reason: rails > 1 ? `${qty} fiók × ${rails} korlát` : `${qty} fiók`,
      });
    }
  }
  return out;
}

export function buildHardwareList(project: Project, mats: Material[], hardware: Hardware[]): HardwareSummary {
  const byId = new Map(hardware.map((h) => [h.id, h]));
  const lines: HardwareLine[] = [];
  const warnings: string[] = [];
  for (const realCab of project.cabinets) {
    const geoAll = buildCabinet(realCab, mats, hardware);
    // Rekeszenként eltérő vasalat: a lapokat a bennük érvényes választás szerint csoportosítjuk,
    // és csoportonként számolunk (a szekrény saját választása az első csoport).
    const groups = new Map<string, { choice: HardwareChoice; panels: Panel[]; drawers: CabinetGeometry['drawers'] }>();
    const cabSig = choiceSignature(realCab.hardware);
    groups.set(cabSig, { choice: realCab.hardware, panels: [], drawers: [] });
    const groupOf = (zoneId?: string) => {
      const ch = zoneId ? effectiveChoice(realCab, zoneId) : realCab.hardware;
      const sig = choiceSignature(ch);
      if (!groups.has(sig)) groups.set(sig, { choice: ch, panels: [], drawers: [] });
      return groups.get(sig)!;
    };
    for (const p of geoAll.panels) groupOf(p.zoneId).panels.push(p);
    for (const d of geoAll.drawers) groupOf(d.zoneId).drawers.push(d);
    let gi = 0;
    for (const [sig, g] of groups) {
    const isBody = sig === cabSig;
    if (!isBody && !g.panels.length) continue;
    const cab: Cabinet = isBody ? realCab : { ...realCab, hardware: { ...g.choice, extras: [] } };
    const kp = isBody ? realCab.id : `${realCab.id}~${++gi}`;
    const geo: CabinetGeometry = { ...geoAll, panels: g.panels, drawers: g.drawers, legs: isBody ? geoAll.legs : [] };
    const { panels, legs, drawers } = geo;
    const pocketH = findHw(hardware, cab.hardware.pocket);
    const pocket = pocketH?.pocket;
    const liftH = findHw(hardware, cab.hardware.lift);
    const lift = liftH?.lift;
    const motionH = findHw(hardware, cab.hardware.motion);
    const motion = motionH?.motion;
    const counts = countFor(cab, panels, legs.length, lift, motion, isBody, pocket);
    for (const d of panels) {
      if (d.role === 'door' && hingeClash(d, doorHingeCount(d, lift, pocket))) {
        warnings.push(`„${cab.name}”: a(z) „${d.name}” egyik pántja a belső fiók sínjére esne. Tedd másképp a belső fiókokat, vagy vegyél ki egy pántot.`);
      }
    }
    const hingeHw = cab.hardware.hinge ? byId.get(cab.hardware.hinge) : undefined;
    // Szerelőtalp: pántonként egy, a pánthoz megadott típusból.
    if (hingeHw?.plate && counts.hinge.qty) {
      const plate = byId.get(hingeHw.plate);
      lines.push({ key: `${kp}:plate`, cabinetId: cab.id, cabinet: cab.name, hardwareId: hingeHw.plate, name: plate?.name ?? 'Ismeretlen vasalat', code: plate?.code, unit: plate?.unit ?? 'db', qty: counts.hinge.qty, price: plate?.price ?? 0, reason: `${counts.hinge.qty} pánt × 1`, missing: !plate });
    }
    (Object.keys(counts) as (keyof typeof counts)[]).forEach((k) => {
      const c = counts[k];
      const id = cab.hardware[k as Exclude<keyof Cabinet['hardware'], 'extras'>];
      if (!c.qty || !id) return;
      const h = byId.get(id);
      if (k === 'slide' && h?.drawer && drawers.length) {
        lines.push(...drawerSystemLines(cab, h, drawers).map((l) => ({ ...l, key: l.key.replace(cab.id, kp) })));
        return;
      }
      lines.push({
        key: `${kp}:${k}`,
        cabinetId: cab.id,
        cabinet: cab.name,
        hardwareId: id,
        name: (h?.name ?? 'Ismeretlen vasalat') + (k === 'hinge' ? colorSuffix(choiceColor(h, cab.hardware, 'hinge')) : ''),
        code: h?.code,
        unit: h?.unit ?? 'db',
        qty: c.qty,
        price: h?.price ?? 0,
        reason: c.reason,
        missing: !h,
      });
    });
    const base = { cabinetId: cab.id, cabinet: cab.name, price: 0, unit: 'db' };
    // Felnyíló: frontonként egy garnitúra, a front súlyához illő erőhordozóval.
    const flapCount = panels.filter((p) => p.role === 'door' && p.hinge === 'top' && p.lift !== 'hf-lower').length;
    if (liftH && lift && flapCount) {
      const checks = liftChecks(cab, mats, hardware, geo);
      const byCode = new Map<string, LiftCheck[]>();
      for (const c of checks) byCode.set(c.pick.code ?? '?', [...(byCode.get(c.pick.code ?? '?') ?? []), c]);
      for (const [code, cs] of byCode) {
        const c = cs[0];
        const warn = c.pick.ok ? undefined : c.pick.message;
        if (warn) warnings.push(`„${cab.name}”: ${warn}`);
        lines.push({
          ...base,
          key: `${kp}:lift:${code}`,
          hardwareId: liftH.id,
          name: `${liftH.name}${c.pick.code ? '' : ' (nincs illő változat)'}${colorSuffix(choiceColor(liftH, cab.hardware, 'lift'))}`,
          code: c.pick.code ?? undefined,
          unit: liftH.unit,
          qty: cs.length,
          price: liftH.price ?? 0,
          reason: `KH ${c.kh} mm × ${c.fg.toLocaleString('hu-HU')} kg = LF ${c.pick.lf}`,
          warning: warn,
        });
      }
      for (const e of lift.extras ?? []) {
        lines.push({ ...base, key: `${kp}:lift-x:${e.code}`, hardwareId: liftH.id, name: e.name, code: e.code, qty: e.qty * checks.length, reason: `${checks.length} felnyíló` });
      }
    }
    // Nyitástámogatás: ajtónként / fiókonként / felnyílónként.
    if (motionH && motion) {
      const a = motion.appliesTo;
      const swing = panels.filter((p) => p.role === 'door' && (p.hinge === 'left' || p.hinge === 'right'));
      const nDrawerFronts = panels.filter((p) => p.role === 'drawer-front').length;
      const flaps = lift ? flapCount : 0;
      const nDoors = a.includes('door') ? swing.reduce((s, d) => s + (motion.perDoor ?? 1) * (motion.system === 'tip-on' && d.size[1] > 1300 ? 2 : 1), 0) : 0;
      const nDrawers = a.includes('drawer') ? nDrawerFronts * (motion.perDrawer ?? 1) : 0;
      const nLifts = a.includes('lift') ? flaps * (motion.perLift ?? 1) : 0;
      const parts = [nDoors ? `${swing.length} ajtó` : '', nDrawers ? `${nDrawerFronts} fiók` : '', nLifts ? `${flaps} felnyíló` : ''].filter(Boolean);
      if (nDoors + nDrawers + nLifts > 0) {
        lines.push({ ...base, key: `${kp}:motion`, hardwareId: motionH.id, name: motionH.name + colorSuffix(choiceColor(motionH, cab.hardware, 'motion')), code: motionH.code, unit: motionH.unit, qty: nDoors + nDrawers + nLifts, price: motionH.price ?? 0, reason: parts.join(' + ') });
      }
    }
    // Belső osztó (AMBIA-LINE, ORGA-LINE): fiókonként a fiók NL-je és belső szélessége szerint.
    const insertH = findHw(hardware, cab.hardware.insert);
    if (insertH?.insert && drawers.length) {
      const byCode = new Map<string, { name: string; qty: number; n: number }>();
      for (const d of drawers) {
        const z = geoAll.zones.find((x) => x.zoneId === d.zoneId);
        const lw = z ? z.x1 - z.x0 : cab.width - 36;
        const lay = insertLayout(insertH, lw, cab.width, d.nl);
        if (lay.warning) warnings.push(`„${cab.name}”: ${lay.warning}`);
        for (const piece of lay.parts) {
          const e = byCode.get(piece.code) ?? { name: piece.name, qty: 0, n: 0 };
          e.qty += piece.qty;
          e.n++;
          byCode.set(piece.code, e);
        }
      }
      for (const [code, e] of byCode) {
        lines.push({ ...base, key: `${kp}:insert:${code}`, hardwareId: insertH.id, name: `${insertH.name.replace(/^Blum /, 'Blum ')} – ${e.name}`, code, qty: e.qty, price: insertH.price ?? 0, reason: `${drawers.length} fiók` });
      }
    }
    // Pocketrendszer (REVEGO): ajtónként uno, kétszárnyú ajtónál duo készlet.
    if (pocketH && pocket) {
      const swing = panels.filter((p) => p.role === 'door' && (p.hinge === 'left' || p.hinge === 'right'));
      const zonesWithDoors = new Map<string, Panel[]>();
      for (const d of swing) zonesWithDoors.set(d.zoneId ?? '', [...(zonesWithDoors.get(d.zoneId ?? '') ?? []), d]);
      let sets = 0;
      for (const ds of zonesWithDoors.values()) {
        sets += pocket.system === 'duo' ? Math.ceil(ds.length / 2) : ds.length;
        for (const d of ds) {
          const [w, h] = d.size;
          if (h < pocket.frontHeightMin || h > pocket.frontHeightMax || w < pocket.frontWidthMin || w > pocket.frontWidthMax) {
            warnings.push(`„${cab.name}”: a REVEGO ${pocket.system} előlapmérete ${pocket.frontWidthMin}–${pocket.frontWidthMax} × ${pocket.frontHeightMin}–${pocket.frontHeightMax} mm, ez az ajtó ${Math.round(w)} × ${Math.round(h)} mm.`);
          }
        }
      }
      if (sets) lines.push({ ...base, key: `${kp}:pocket`, hardwareId: pocketH.id, name: pocketH.name, code: pocketH.code, unit: pocketH.unit, qty: sets, price: pocketH.price ?? 0, reason: `${swing.length} ajtó` });
    }
    for (const e of cab.hardware.extras) {
      if (e.qty <= 0) continue;
      const h = byId.get(e.hardwareId);
      lines.push({
        key: `${kp}:x:${e.id}`,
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
  return { lines, totals: list, cost: list.reduce((s, t) => s + t.cost, 0), warnings };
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
    for (const p of panels) {
      // A rekeszben érvényes választás (rekeszenként felülírható).
      const ch = effectiveChoice(cab, p.zoneId);
      const hingeHw = ch.hinge ? byId.get(ch.hinge) : undefined;
      const handleHw = ch.handle ? byId.get(ch.handle) : undefined;
      const supportHw = ch.shelfSupport ? byId.get(ch.shelfSupport) : undefined;
      const lift = ch.lift ? byId.get(ch.lift)?.lift : undefined;
      const motion = ch.motion ? byId.get(ch.motion)?.motion : undefined;
      const pocket = ch.pocket ? byId.get(ch.pocket)?.pocket : undefined;
      const plane = panelPlane(p.size);
      const U = plane.U;
      const V = plane.V;

      // Pántok: a fészek és a rögzítő furatok az ajtó belső felén.
      if (p.role === 'door' && p.hinge && p.hinge !== 'slide' && hingeHw?.drilling?.length) {
        const top = p.hinge === 'top';
        const n = doorHingeCount(p, lift, pocket);
        const along = n > 0 ? doorHingePositions(p, top ? U : V, n) : [];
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
      if ((p.role === 'door' || p.role === 'drawer-front') && handleHw?.drilling?.length && frontHasHandle(p, lift, motion, pocket, innerHandleOf(cab, p))) {
        const lay = handleLayout(p, handlePlaceFor(cab, p), handleHw.drilling);
        for (const h of lay.holes) {
          add({
            cabinet: cab.name,
            panel: p.name,
            panelKey: p.key,
            hardware: handleHw.name,
            face: 'külső',
            x: round1(h.u),
            y: round1(h.v),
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
