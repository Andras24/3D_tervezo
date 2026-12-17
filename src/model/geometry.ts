import { cloneConstruction, materialById } from './defaults';
import { effectiveChoice } from './hwChoice';
import type { Cabinet, Construction, DrawerSystem, Hardware, LiftSystem, Material, Panel, PanelEdgeSide, PanelRole, Zone, ZoneBox } from './types';
import { hostBoxPart, isInnerHost } from './zones';
import { innerHolderCode } from './drawerGallery';

/**
 * A korpusz koordinátarendszere (mm): x jobbra (0..szélesség), y fel (0..magasság),
 * z előre (0 = hátlap külső síkja, depth = korpusz elülső éle). A frontok depth előtt ülnek.
 */

const ROLE_NAMES: Record<PanelRole, string> = {
  side: 'Oldal',
  top: 'Tető',
  bottom: 'Fenék',
  back: 'Hátlap',
  plinth: 'Lábazat',
  rail: 'Merevítőléc',
  divider: 'Válaszfal',
  'fixed-shelf': 'Fix polc',
  shelf: 'Polc',
  door: 'Ajtó',
  'drawer-front': 'Fiókelő',
  'drawer-side': 'Fiókoldal',
  'drawer-back': 'Fiók hátfal',
  'drawer-front-inner': 'Fiók belső elő',
  'drawer-bottom': 'Fiókfenék',
  spacer: 'Távtartó léc',
  board: 'Bútorlap',
};

export const DRAWER_SLIDE_CLEARANCE = 13;
/** A gyári fém belső előlap mélysége a 3D-hez és a fiók helyéhez (mm, közelítő). */
export const METAL_FRONT_DEPTH = 16;

/** Szekrényláb (nem lap, csak a 3D-hez és a vasalatlistához): talppont középpontja és magassága (mm). */
export interface Leg {
  x: number;
  z: number;
  h: number;
}

/** Lábak helye: a sarkoktól 50 mm-re befelé, elöl a lábazat hátrahúzásával; 1000 mm felett középen is. */
export function legPositions(W: number, D: number, h: number, setback: number, back = 0): Leg[] {
  if (h <= 0) return [];
  const ins = 50;
  const zf = Math.max(back + ins, D - Math.max(setback, ins));
  const zr = Math.min(zf, back + ins);
  const xs = W > 1000 ? [ins, W / 2, W - ins] : [ins, W - ins];
  return xs.flatMap((x) => [
    { x, z: zf, h },
    { x, z: zr, h },
  ]);
}

export interface CabinetGeometry {
  panels: Panel[];
  /** Lábak ('legs' és 'separate' lábazatnál). */
  legs: Leg[];
  zones: ZoneBox[];
  /** Hibák/figyelmeztetések (pl. túl kicsi zóna). */
  warnings: string[];
  /** Fiókonként a választott névleges hossz (NL, mm), ha a fiókcsúszó katalógusos fiókrendszer. */
  drawers: { zoneId: string; nl: number; slideId?: string | null; inner?: boolean; /** Fém belső előlapnál a profil vágott hossza (mm). */ metal?: number; /** A fiók helyén beférő legnagyobb hossz (mm). */ avail?: number }[];
}

/** A belső fiókokat takaró ajtó adatai (a felosztott rekesz frontjából). */
interface Cover {
  zoneId: string;
  box: Box;
  /** Pánt a bal / jobb oldalon. */
  left: boolean;
  right: boolean;
  /** Beugrás nélküli pánt (pl. CLIP top 155°): a fiók távtartó nélkül is elfér. */
  zero: boolean;
}

interface Ctx {
  cab: Cabinet;
  mats: Material[];
  t: number;
  bt: number;
  tf: number;
  /** Szerkezeti szabályok. */
  c: Construction;
  /** A belső tér hátsó síkja (a hátlap elülső felülete), z-ben. */
  zb: number;
  /** A korpuszlapok hátsó éle z-ben (ráfekvő hátlapnál a hátlap előtt, egyébként 0). */
  zc: number;
  /** A külső lapok vastagsága felül és alul (a ráütődő front takarásához). */
  topT: number;
  bottomT: number;
  leftT: number;
  rightT: number;
  panels: Panel[];
  zones: ZoneBox[];
  warnings: string[];
  /** A kiválasztott fiókcsúszó katalógusadatai (ha vannak). */
  drawerSystem?: DrawerSystem;
  liftSystem?: LiftSystem;
  /** A vasalatkönyvtár (a rekeszenként eltérő fiókrendszer / felnyíló kereséséhez). */
  hardware: Hardware[];
  drawers: CabinetGeometry['drawers'];
  /** Az éppen bejárt rekeszt takaró ajtó (belső fiókokhoz). */
  cover: Cover | null;
  /** Belső fiókok sínjének sávja a pánt oldalán: ide nem kerülhet pánt. */
  innerRails: { cover: string; side: 'l' | 'r'; y0: number; y1: number }[];
}

/** Beugrás nélküli pánt-e (a belső fiók távtartó nélkül is elfér mellette). */
export function isZeroProtrusionHinge(h: Hardware | undefined): boolean {
  return !!h && /beugrás nélkül/i.test(h.name);
}

/** A leghosszabb névleges hossz, amely a rendelkezésre álló mélységbe fér (a katalógus szerint NL + 3 mm kell). */
/** A fahátfal a fenéklap mögött áll (TANDEMBOX, MERIVOBOX), nem a fenéklapon (LEGRABOX, METABOX). */
export function backBehindBottom(sys: DrawerSystem): boolean {
  return sys.system === 'tandembox' || sys.system === 'merivobox';
}

export function pickNominalLength(sys: DrawerSystem, avail: number): number | null {
  const fit = sys.lengths.map((l) => l.nl).filter((nl) => nl + 3 <= avail + 2);
  return fit.length ? Math.max(...fit) : null;
}

function addPanel(
  ctx: Ctx,
  role: PanelRole,
  materialId: string,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  opts: { zoneId?: string; name?: string; banded?: 'front' | 'all' | 'top' | 'none'; hinge?: Panel['hinge']; lift?: Panel['lift']; slide?: number; edgeId?: string; drawer?: string; hinges?: number; inner?: boolean; hingeAvoid?: [number, number][]; metal?: Panel['metal'] } = {},
): void {
  const sx = Math.max(0, x1 - x0);
  const sy = Math.max(0, y1 - y0);
  const sz = Math.max(0, z1 - z0);
  if (sx < 0.5 || sy < 0.5 || sz < 0.5) return;
  const mat = materialById(ctx.mats, materialId);

  // A vastagság a legkisebb kiterjedés; a másik kettőből lesz hossz és szélesség.
  const dims: { axis: 'x' | 'y' | 'z'; v: number }[] = [
    { axis: 'x', v: sx },
    { axis: 'y', v: sy },
    { axis: 'z', v: sz },
  ];
  dims.sort((a, b) => a.v - b.v);
  const thickAxis = dims[0].axis;
  const face = dims.slice(1);
  // Erezetes anyagnál: függőleges lapon az erezet függőleges, vízszintesen az x mentén fut.
  let lenAxis: 'x' | 'y' | 'z';
  if (mat.grain) {
    lenAxis = face.some((d) => d.axis === 'y') ? 'y' : face.some((d) => d.axis === 'x') ? 'x' : face[1].axis;
  } else {
    lenAxis = face[1].axis;
  }
  const lenDim = face.find((d) => d.axis === lenAxis)!;
  const widDim = face.find((d) => d.axis !== lenAxis)!;

  // Az élek fizikai oldala: a hossz mentén futó élek a szélesség két szélén,
  // a szélesség mentén futók a hossz két végén vannak.
  const widAxis = face.find((d) => d.axis !== lenAxis)!.axis;
  const sideOf = (axis: 'x' | 'y' | 'z', max: boolean): PanelEdgeSide =>
    axis === 'x' ? (max ? 'right' : 'left') : axis === 'y' ? (max ? 'top' : 'bottom') : max ? 'front' : 'back';
  const alongLength = [sideOf(widAxis, false), sideOf(widAxis, true)];
  const alongWidth = [sideOf(lenAxis, false), sideOf(lenAxis, true)];
  const zk = opts.zoneId ?? 'body';
  const nth = ctx.panels.filter((q) => (q.zoneId ?? 'body') === zk && q.role === role).length;
  const key = `${zk}:${role}:${nth}`;
  const banded = opts.banded ?? 'none';
  const custom = ctx.cab.edges?.[key];
  const visible = banded === 'all' ? [...alongLength, ...alongWidth] : banded === 'front' ? ['front' as const] : banded === 'top' ? ['top' as const] : [];
  let bandedEdges = (custom ?? visible).filter((s) => alongLength.includes(s) || alongWidth.includes(s));
  let edgesL = bandedEdges.filter((s) => alongLength.includes(s)).length;
  let edgesW = bandedEdges.filter((s) => alongWidth.includes(s)).length;

  // Ha a korpuszhoz nincs élzáró választva, nincs élzárás.
  const isFront = banded === 'all' || role === 'door' || role === 'drawer-front';
  const edgeId =
    edgesL + edgesW > 0
      ? (opts.edgeId ??
        (custom
          ? (isFront ? ctx.cab.materials.frontEdge : ctx.cab.materials.edge) || ctx.cab.materials.edge || ctx.cab.materials.frontEdge
          : banded === 'all'
            ? ctx.cab.materials.frontEdge
            : ctx.cab.materials.edge))
      : '';
  if (!edgeId) {
    edgesL = 0;
    edgesW = 0;
    bandedEdges = [];
  }

  ctx.panels.push({
    id: `${ctx.cab.id}:${ctx.panels.length}`,
    key,
    shape: ctx.cab.shapes?.[key],
    cabinetId: ctx.cab.id,
    zoneId: opts.zoneId,
    role,
    name: opts.name ?? ROLE_NAMES[role],
    materialId: mat.id,
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    size: [sx, sy, sz],
    length: round1(lenDim.v),
    width: round1(widDim.v),
    thickness: round1(thickAxis === 'x' ? sx : thickAxis === 'y' ? sy : sz),
    edgesL,
    edgesW,
    edgeId: edgeId || undefined,
    bandedEdges: bandedEdges.length ? bandedEdges : undefined,
    edgeSides: { l: alongLength as [PanelEdgeSide, PanelEdgeSide], w: alongWidth as [PanelEdgeSide, PanelEdgeSide] },
    ...(custom ? { edgesCustom: true } : {}),
    hinge: opts.hinge,
    ...(opts.lift ? { lift: opts.lift } : {}),
    ...(opts.hinges ? { hinges: opts.hinges } : {}),
    slide: opts.slide,
    ...(opts.drawer ? { drawer: opts.drawer } : {}),
    ...(opts.inner ? { inner: true } : {}),
    ...(opts.metal ? { metal: opts.metal, edgesL: 0, edgesW: 0, bandedEdges: undefined, edgeId: undefined, edgesCustom: undefined } : {}),
    ...(opts.hingeAvoid?.length ? { hingeAvoid: opts.hingeAvoid } : {}),
  });
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** A gyerekzónák belső méreteinek kiszámítása egy adott rendelkezésre álló hosszra. */
export function childSizes(zone: Zone, available: number, t: number): number[] {
  if (!zone.split) return [];
  const n = zone.split.children.length;
  // Nyitott felosztásnál (osztóelem nélkül) a részek közvetlenül érintkeznek.
  const tt = zone.split.divider === false ? 0 : t;
  const free = available - (n - 1) * tt;
  const fixed = zone.split.sizes.reduce<number>((s, v) => s + (v ?? 0), 0);
  const autoCount = zone.split.sizes.filter((v) => v == null).length;
  const auto = autoCount > 0 ? (free - fixed) / autoCount : 0;
  const out = zone.split.sizes.map((v) => (v == null ? auto : v));
  if (autoCount === 0 && n > 0) {
    // Ha minden méret fix, az eltérést az utolsó zóna veszi fel.
    out[n - 1] += free - fixed;
  }
  return out;
}

/**
 * Osztás kiosztása: a megadott méretek közül a fix értékek maradnak, a többiek (null) a
 * maradékot egyenlően kapják; ha minden fix, az eltérést az utolsó veszi fel.
 * `consumed` a fixen foglalt hely (pl. lapvastagságok), ezt előbb levonjuk.
 */
export function distributeSizes(total: number, wanted: (number | null)[] | undefined, count: number, consumed = 0): number[] {
  const n = Math.max(1, Math.floor(count));
  const free = total - consumed;
  const arr: (number | null)[] = Array.from({ length: n }, (_, i) => wanted?.[i] ?? null);
  const fixed = arr.reduce<number>((s, v) => s + (v ?? 0), 0);
  const autoCount = arr.filter((v) => v == null).length;
  const auto = autoCount > 0 ? (free - fixed) / autoCount : 0;
  const out = arr.map((v) => (v == null ? auto : v));
  if (autoCount === 0) out[n - 1] += free - fixed;
  return out.map((v) => Math.max(0, v));
}

/**
 * A rekesz nettó (hasznos) belmagasságai alulról felfelé: a fenék, a polcok és a tető
 * közötti szabad távolság, a bútorlapok vastagsága nélkül. A `shelfPositions` adja a
 * kézi nyílásméreteket, az üres helyek automatikusan oszlanak.
 */
export function zoneOpenings(zone: Zone, y0: number, y1: number, t: number): { y0: number; y1: number }[] {
  const h = y1 - y0;
  const n = zone.front.type === 'drawers' ? 0 : Math.max(0, zone.shelves);
  if (n === 0) return [{ y0, y1 }];
  const sizes = distributeSizes(h, zone.shelfPositions, n + 1, n * t);
  const out: { y0: number; y1: number }[] = [];
  let y = y0;
  for (const s of sizes) {
    const top = Math.min(y1, y + s);
    out.push({ y0: y, y1: top });
    y = top + t;
  }
  return out;
}

function layoutZone(ctx: Ctx, zone: Zone, box: Omit<ZoneBox, 'zoneId' | 'leaf' | 'level' | 'openings'>, level: number): void {
  const { cab, t } = ctx;
  const leaf = !zone.split || zone.split.children.length === 0;
  const openings = leaf ? zoneOpenings(zone, box.y0, box.y1, t) : undefined;
  ctx.zones.push({ ...box, zoneId: zone.id, leaf, level, openings });
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  if (w < 1 || h < 1) {
    ctx.warnings.push(`„${cab.name}”: egy zóna túl kicsi (${Math.round(w)} × ${Math.round(h)} mm).`);
  }

  if (!leaf && zone.split) {
    const { dir, children } = zone.split;
    // A belső fiók nem takaró front: ajtó mögött a helye.
    const covering = (f: Zone['front']) => f.type !== 'none' && !(f.type === 'drawers' && f.inner);
    if (zone.front.type === 'drawers' && !zone.front.inner && !isInnerHost(zone)) {
      ctx.warnings.push(`„${cab.name}”: a fiókelő több részt takar – egy fiók mögött csak belső fiók lehet. Vond össze a részeket, vagy adj a felső részre belső fiókot.`);
    }
    const kidFront = (z: Zone): boolean => covering(z.front) || !!z.split?.children.some(kidFront);
    if (covering(zone.front) && children.some(kidFront)) {
      ctx.warnings.push(`„${cab.name}”: két front kerül egymásra (a közös front mögötti részeknek is van frontja). Állítsd újra valamelyik frontot.`);
    }
    const sizes = childSizes(zone, dir === 'v' ? w : h, t);
    const panel = zone.split.divider !== false;
    // Ajtós rekesz részei: a belső fiókok tudják, melyik oldalon van a pánt.
    const prevCover = ctx.cover;
    const ft = zone.front.type;
    if (ft === 'drawers' && !zone.front.inner) {
      // Fiókelő mögötti belső fiók: nincs pánt, távtartó csak kérésre.
      ctx.cover = { zoneId: zone.id, box, left: false, right: false, zero: false };
    } else if (ft === 'door-left' || ft === 'door-right' || ft === 'door-double' || ft === 'flap' || ft === 'sliding') {
      const hid = effectiveChoice(cab, zone.id).hinge;
      const swing = ft !== 'flap' && ft !== 'sliding';
      ctx.cover = {
        zoneId: zone.id,
        box,
        left: swing && ft !== 'door-right',
        right: swing && ft !== 'door-left',
        zero: isZeroProtrusionHinge(hid ? ctx.hardware.find((x) => x.id === hid) : undefined),
      };
    }
    const sm = box.seam ?? {};
    let pos = dir === 'v' ? box.x0 : box.y0;
    children.forEach((child, i) => {
      const s = sizes[i];
      if (s < 0) ctx.warnings.push(`„${cab.name}”: a zónaméretek nem férnek el (${Math.round(s)} mm).`);
      const last = i === children.length - 1;
      if (dir === 'v') {
        layoutZone(
          ctx,
          child,
          {
            x0: pos,
            x1: pos + s,
            y0: box.y0,
            y1: box.y1,
            depth: box.depth,
            outer: { left: i === 0 && box.outer.left, right: last && box.outer.right, bottom: box.outer.bottom, top: box.outer.top },
            seam: { left: i === 0 ? sm.left : !panel, right: last ? sm.right : !panel, bottom: sm.bottom, top: sm.top },
          },
          level + 1,
        );
        pos += s;
        if (!last && panel) {
          addPanel(ctx, 'divider', cab.materials.carcass, pos, pos + t, box.y0, box.y1, ctx.zb, frontLimit(ctx) - ctx.c.setbacks.fixed, { zoneId: zone.id, banded: 'front' });
          pos += t;
        }
      } else {
        layoutZone(
          ctx,
          child,
          {
            x0: box.x0,
            x1: box.x1,
            y0: pos,
            y1: pos + s,
            depth: box.depth,
            outer: { left: box.outer.left, right: box.outer.right, bottom: i === 0 && box.outer.bottom, top: last && box.outer.top },
            seam: { left: sm.left, right: sm.right, bottom: i === 0 ? sm.bottom : !panel, top: last ? sm.top : !panel },
          },
          level + 1,
        );
        pos += s;
        if (!last && panel) {
          addPanel(ctx, 'fixed-shelf', cab.materials.carcass, box.x0, box.x1, pos, pos + t, ctx.zb, frontLimit(ctx) - ctx.c.setbacks.fixed, { zoneId: zone.id, banded: 'front' });
          pos += t;
        }
      }
    });
    ctx.cover = prevCover;
  }

  // REVEGO: a pocketfal (bútorlap) a korpuszoldal mellett; a polcok a pocketfalak között.
  let sx0 = box.x0;
  let sx1 = box.x1;
  if (leaf && zone.front.type.startsWith('door')) {
    const pid = effectiveChoice(cab, zone.id).pocket;
    const pk = pid ? ctx.hardware.find((h) => h.id === pid)?.pocket : undefined;
    if (pk) {
      const sides: ('l' | 'r')[] = pk.system === 'duo' || zone.front.type === 'door-double' ? ['l', 'r'] : zone.front.type === 'door-right' ? ['r'] : ['l'];
      const z0 = ctx.zb;
      const z1 = frontLimit(ctx) - 40;
      for (const sd of sides) {
        const x = sd === 'l' ? box.x0 + pk.pocketWidth : box.x1 - pk.pocketWidth - t;
        addPanel(ctx, 'divider', cab.materials.carcass, x, x + t, box.y0, box.y1, z0, z1, { zoneId: zone.id, banded: 'front', name: 'REVEGO pocketfal' });
        if (sd === 'l') sx0 = x + t;
        else sx1 = x;
      }
      if (sx1 - sx0 < 200) ctx.warnings.push(`„${cab.name}”: a REVEGO pocketfalak között túl kevés hely marad (${Math.round(sx1 - sx0)} mm).`);
    }
  }

  // Állítható polcok (csak levélzónában és ha nincs fiók); a hely a nyílásokból jön.
  if (leaf && zone.shelves > 0 && zone.front.type !== 'drawers') {
    const opens = openings ?? zoneOpenings(zone, box.y0, box.y1, t);
    for (let i = 0; i < zone.shelves; i++) {
      const y0 = opens[Math.min(i, opens.length - 1)].y1;
      addPanel(ctx, 'shelf', cab.materials.carcass, sx0 + 1, sx1 - 1, y0, y0 + t, ctx.zb + 5, frontLimit(ctx) - ctx.c.setbacks.shelf, { zoneId: zone.id, banded: 'front' });
      if (Math.round(opens[Math.min(i, opens.length - 1)].y1 - opens[Math.min(i, opens.length - 1)].y0) < 60) {
        ctx.warnings.push(`„${cab.name}”: túl alacsony nyílás a polc alatt (${Math.round(opens[i]?.y1 - opens[i]?.y0)} mm).`);
      }
    }
  }

  if (zone.front.type !== 'none') addFronts(ctx, zone, box);
}

/**
 * Fiókelők kész magassága egy zónára (előnézethez): a kézi méretek + a maradék egyenlően,
 * a front hézagai levonva.
 */
export function zoneFrontHeights(box: ZoneBox, zone: Zone, c: Construction): number[] {
  const g = c.gaps;
  const top = box.outer.top ? g.top : g.between / 2;
  const bottom = box.outer.bottom ? g.bottom : g.between / 2;
  const n = Math.max(1, zone.front.count || 1);
  return distributeSizes(box.y1 - box.y0 - top - bottom, zone.front.sizes, n, (n - 1) * g.between);
}

/** A belső elemek elülső síkja: közézáródó frontnál a front mögött. */
function frontLimit(ctx: Ctx): number {
  return ctx.c.frontMount === 'inset' ? ctx.cab.depth - ctx.tf : ctx.cab.depth;
}

type Box = Omit<ZoneBox, 'zoneId' | 'leaf' | 'level'>;

/**
 * A front külső mérete. Ráütődőnél a front a korpusz elé kerül és a szomszéd lap feléig
 * (külső lapnál teljesen) takar; közézáródónál a nyílásba kerül. A külső éleknél a
 * felső/alsó/oldalsó hézag, két front között a középső hézag fele marad.
 */
function frontRect(ctx: Ctx, box: Box) {
  const { t, c } = ctx;
  const g = c.gaps;
  const half = g.between / 2;
  if (c.frontMount === 'inset') {
    return {
      x0: box.x0 + (box.outer.left ? g.sides : half),
      x1: box.x1 - (box.outer.right ? g.sides : half),
      y0: box.y0 + (box.outer.bottom ? g.bottom : half),
      y1: box.y1 - (box.outer.top ? g.top : half),
    };
  }
  // Nyitott felosztás határán nincs lap: ott a front csak a hézag felével marad el a határtól.
  const sm = box.seam ?? {};
  return {
    x0: box.x0 - (box.outer.left ? ctx.leftT - g.sides : sm.left ? -half : t / 2 - half),
    x1: box.x1 + (box.outer.right ? ctx.rightT - g.sides : sm.right ? -half : t / 2 - half),
    y0: box.y0 - (box.outer.bottom ? ctx.bottomT - g.bottom : sm.bottom ? -half : t / 2 - half),
    y1: box.y1 + (box.outer.top ? ctx.topT - g.top : sm.top ? -half : t / 2 - half),
  };
}

function addFronts(ctx: Ctx, zone: Zone, box: Box): void {
  const { cab, tf, c } = ctx;
  const r = frontRect(ctx, box);
  const inset = c.frontMount === 'inset';
  const z0 = inset ? cab.depth - tf : cab.depth;
  const z1 = z0 + tf;
  const fm = cab.materials.front;
  const type = zone.front.type;
  const gb = c.gaps.between;
  // A belső fiókok sínje mellé nem kerülhet pánt: a szerelőtalp (±27 mm) + 5 mm ráhagyás.
  const avoid = (side: 'l' | 'r'): [number, number][] => {
    const cy = (r.y0 + r.y1) / 2;
    return ctx.innerRails.filter((q) => q.cover === zone.id && q.side === side).map((q) => [q.y0 - cy - 32, q.y1 - cy + 32]);
  };

  if (type === 'door-left' || type === 'door-right') {
    addPanel(ctx, 'door', fm, r.x0, r.x1, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: type === 'door-left' ? 'left' : 'right', hinges: zone.front.hinges, hingeAvoid: avoid(type === 'door-left' ? 'l' : 'r') });
  } else if (type === 'flap') {
    const liftId = effectiveChoice(cab, zone.id).lift;
    const ls = liftId ? ctx.hardware.find((h) => h.id === liftId)?.lift : undefined;
    if (ls?.system === 'hf') {
      // AVENTOS HF: összecsukódó, két egyforma magas frontrész, köztük pántokkal.
      const mid = (r.y0 + r.y1) / 2;
      addPanel(ctx, 'door', fm, r.x0, r.x1, mid + gb / 2, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'top', lift: 'hf-upper', name: 'Bukóajtó (felső)' });
      addPanel(ctx, 'door', fm, r.x0, r.x1, r.y0, mid - gb / 2, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'top', lift: 'hf-lower', name: 'Bukóajtó (alsó)' });
    } else {
      addPanel(ctx, 'door', fm, r.x0, r.x1, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'top', lift: ls?.system, name: 'Bukóajtó' });
    }
  } else if (type === 'door-double') {
    const mid = (r.x0 + r.x1) / 2;
    addPanel(ctx, 'door', fm, r.x0, mid - gb / 2, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'left', name: 'Ajtó (bal)', hinges: zone.front.hinges, hingeAvoid: avoid('l') });
    addPanel(ctx, 'door', fm, mid + gb / 2, r.x1, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'right', name: 'Ajtó (jobb)', hinges: zone.front.hinges, hingeAvoid: avoid('r') });
  } else if (type === 'sliding') {
    // Tolóajtó: a szárnyak két sínen, felváltva elöl és hátul, a szomszédot átfedve.
    const n = Math.max(2, Math.min(4, zone.front.count || 2));
    const o = c.slidingOverlap;
    const pw = (r.x1 - r.x0 + (n - 1) * o) / n;
    const zs = cab.depth + 4;
    for (let i = 0; i < n; i++) {
      const x0 = r.x0 + i * (pw - o);
      const front = i % 2 === 0;
      const sz0 = front ? zs + tf + 6 : zs;
      // Nyitáskor a hátsó sínen lévő szárnyak a bal szomszéd mögé csúsznak (a legelső jobbra).
      const slide = front ? 0 : -(pw - o);
      addPanel(ctx, 'door', fm, x0, x0 + pw, r.y0, r.y1, sz0, sz0 + tf, { zoneId: zone.id, banded: 'all', hinge: 'slide', slide, name: `Tolóajtó ${i + 1}` });
    }
    if (inset) ctx.warnings.push(`„${cab.name}”: a tolóajtó mindig a korpusz elé kerül (ráütődő).`);
  } else if (type === 'drawers') {
    const n = Math.max(1, zone.front.count || 1);
    const dm = materialById(ctx.mats, cab.materials.drawer);
    const dt = dm.thickness;
    const dr = c.drawer;
    const slideId = effectiveChoice(cab, zone.id).slide;
    const sys = slideId ? ctx.hardware.find((h) => h.id === slideId)?.drawer : undefined;
    // Belső fiók: ajtó mögött, a korpuszon belül. A pánt oldalán távtartó léc viszi beljebb a sínt,
    // hogy a fiók elférjen a pánt és a nyitott ajtó mellett.
    const inner = !!zone.front.inner;
    const cov = inner ? ctx.cover : null;
    const hingeL = !!cov?.left && Math.abs(box.x0 - cov.box.x0) < 1;
    const hingeR = !!cov?.right && Math.abs(box.x1 - cov.box.x1) < 1;
    const mode = dr.innerSpacer ?? 'auto';
    const needL = inner && (mode === 'both' || ((mode === 'hinge' || (mode === 'auto' && !cov?.zero)) && hingeL));
    const needR = inner && (mode === 'both' || ((mode === 'hinge' || (mode === 'auto' && !cov?.zero)) && hingeR));
    const st = dr.innerSpacerThickness && dr.innerSpacerThickness > 0 ? dr.innerSpacerThickness : ctx.t;
    const sL = needL ? st : 0;
    const sR = needR ? st : 0;
    const ix0 = box.x0 + sL;
    const ix1 = box.x1 - sR;
    const innerMat = cab.materials.innerFront || cab.materials.carcass;
    // Gyári fém belső előlap (Blum „Előlap nút nélkül”): csak fém kávás doboznál, ha a rendszernek van.
    // Alapból gyári fém, ha a rendszernek van; kifejezett 'metal' választásnál figyelmeztet, ha nincs.
    const wantMetal = inner && zone.front.innerKind !== 'wood';
    const metal = wantMetal && sys?.kind === 'box' && sys.innerMetal ? sys.innerMetal : undefined;
    if (inner && zone.front.innerKind === 'metal' && !metal) ctx.warnings.push(`„${cab.name}”: a választott fiókrendszerhez nincs gyári fém belső előlap – lapból készül a belső elő.`);
    const tfi = metal ? metal.depth : inner ? materialById(ctx.mats, innerMat).thickness : tf;
    // A belső elő síkja: a korpusz elülső éle (közézáródónál az ajtó) mögött.
    const iz1 = frontLimit(ctx) - (dr.innerSetback ?? 3);
    const iz0 = iz1 - tfi;
    const ig = dr.innerSideGap ?? 2;
    const half = Math.max(1, gb / 2);
    const fr = inner ? { x0: ix0 + ig, x1: ix1 - ig, y0: box.y0 + half, y1: box.y1 - half } : r;
    // A fiókelők kész magassága: kézi méretek + a maradék egyenlően.
    const heights = distributeSizes(fr.y1 - fr.y0, zone.front.sizes, n, (n - 1) * gb);
    if (heights.some((v) => v < 60)) ctx.warnings.push(`„${cab.name}”: túl alacsony ${inner ? 'belső ' : ''}fiókelő (${Math.round(Math.min(...heights))} mm).`);
    // Belső fiókot tartó fióknál a külső doboz csak a saját részében (a belső fiók alatt) van.
    const boxPart = hostBoxPart(zone);
    const hb = boxPart ? ctx.zones.find((q) => q.zoneId === boxPart.id) : undefined;
    const slotBase = hb ? hb.y0 : box.y0;
    const innerH = hb ? hb.y1 - hb.y0 : (box.y1 - box.y0) / n;
    const lw = ix1 - ix0;
    const frontZ = inner ? iz0 : frontLimit(ctx);
    // Fém belső előlapnál a káva vége a profil mögött (a CAD szerint a profil ~1,5 mm-rel előrébb áll).
    // A doboz eleje (káva / fa doboz elő) a front hátsó síkjáig ér: a Blum előlaprögzítő ott fogja a frontot.
    const bz1 = metal ? iz1 - metal.ahead : frontZ;
    // A beférő hossz számításában a 2 mm-es szerelési tűrés marad (a választott NL nem változik).
    const avail = (metal ? bz1 : frontZ - 2) - ctx.zb;
    // Hátsó referencia: katalógusos rendszernél a leghosszabb beférő NL; egyébként
    // csúszóhosszra kerekítve (50 mm-es lépés), a zóna hátuljáig, vagy fix mélység.
    let depth: number;
    let nl: number | null = null;
    if (sys) {
      nl = pickNominalLength(sys, avail);
      // Kézzel választott névleges hossz (NL), ha a rendszerben van és befér.
      const want = Number(effectiveChoice(cab, zone.id).slideNl) || 0;
      if (want && sys.lengths.some((l) => l.nl === want)) {
        if (want + 3 <= avail + 2) nl = want;
        else ctx.warnings.push(`„${cab.name}”: a választott NL ${want} mm-es fiók nem fér a ${Math.round(avail)} mm mély helyre – a leghosszabb beférő készül.`);
      }
      if (nl == null) {
        nl = Math.min(...sys.lengths.map((l) => l.nl));
        ctx.warnings.push(`„${cab.name}”: a legrövidebb fiókrendszer (NL ${nl} mm) sem fér a ${Math.round(avail)} mm mély zónába.`);
      }
      depth = nl - sys.lengthDeduct;
    } else if (dr.backRef === 'zone') depth = avail - dr.backGap;
    else if (dr.backRef === 'depth') depth = dr.depth;
    else depth = Math.max(250, Math.min(600, Math.floor((avail - 8) / 50) * 50));
    if (!sys && depth > avail + 0.5) ctx.warnings.push(`„${cab.name}”: a fiókdoboz (${Math.round(depth)} mm) mélyebb, mint a zóna (${Math.round(avail)} mm).`);
    // Fa fiók külső szélessége: vezetősínnél a katalógus belső szélességéből (LW − levonás + 2 oldal).
    const bw = sys?.kind === 'runner' ? lw - sys.widthDeduct + 2 * dt : lw - 2 * dr.sideGap;
    if (bw < 150) ctx.warnings.push(`„${cab.name}”: a ${inner ? 'belső ' : ''}fiók túl keskeny (${Math.round(bw)} mm).`);
    if (avail < 250) ctx.warnings.push(`„${cab.name}”: a korpusz túl sekély a ${inner ? 'belső ' : ''}fiókhoz.`);
    // A sínt lapra kell csavarozni: osztóelem nélküli (nyitott) felosztás határán nincs mire.
    if (box.seam?.left || box.seam?.right) ctx.warnings.push(`„${cab.name}”: a(z) ${inner ? 'belső ' : ''}fiók mellett nincs lap, amire a sín felfogatható – tegyél válaszfalat a részek közé.`);
    let fy = fr.y0;
    for (let i = 0; i < n; i++) {
      const fh = heights[i];
      // A fiók minden lapja közös kulccsal: így egy fiók külön is kinyitható.
      const dk = `${zone.id}#${i}`;
      const fy0 = fy;
      fy = fy0 + fh + gb;
      if (metal) {
        // A fém előt lent, a káva méretével rajzoljuk (a dobozhoz igazítva).
      } else if (inner) {
        // Belső elő: a korpusz anyagából (vagy a megadott anyagból), a korpusz élzárójával.
        const edgeId = innerMat === cab.materials.front ? cab.materials.frontEdge : cab.materials.edge;
        addPanel(ctx, 'drawer-front', innerMat, fr.x0, fr.x1, fy0, fy0 + fh, iz0, iz1, { zoneId: zone.id, banded: 'all', name: `Belső fiókelő ${i + 1}`, drawer: dk, inner: true, edgeId });
      } else {
        addPanel(ctx, 'drawer-front', fm, fr.x0, fr.x1, fy0, fy0 + fh, z0, z1, { zoneId: zone.id, banded: 'all', name: `Fiókelő ${i + 1}`, drawer: dk });
      }
      if (nl != null) ctx.drawers.push({ zoneId: zone.id, nl, slideId, ...(inner ? { inner: true } : {}), ...(metal ? { metal: Math.round(lw - metal.deduct) } : {}), avail: Math.round(avail) });
      // Fiókdoboz az elő mögött, a fiók szabály szerint.
      const slotY0 = slotBase + i * innerH;
      const by0 = slotY0 + dr.bottomGap;
      const bz0 = bz1 - depth;
      if (inner) {
        // Távtartó léc a sín alá (a pánt oldalán), a fiók helyének aljától; a sín sávja pántmentes.
        const sh = Math.min(innerH, Math.max(30, dr.innerSpacerHeight ?? 60));
        const sz0 = ctx.zb;
        if (sL) addPanel(ctx, 'spacer', cab.materials.carcass, box.x0, ix0, slotY0, slotY0 + sh, sz0, iz1, { zoneId: zone.id, banded: 'front', name: 'Távtartó léc (bal)' });
        if (sR) addPanel(ctx, 'spacer', cab.materials.carcass, ix1, box.x1, slotY0, slotY0 + sh, sz0, iz1, { zoneId: zone.id, banded: 'front', name: 'Távtartó léc (jobb)' });
        if (cov && hingeL) ctx.innerRails.push({ cover: cov.zoneId, side: 'l', y0: slotY0, y1: slotY0 + sh });
        if (cov && hingeR) ctx.innerRails.push({ cover: cov.zoneId, side: 'r', y0: slotY0, y1: slotY0 + sh });
      }
      if (sys?.kind === 'box') {
        // A káva NL hosszú, eleje a front hátsó síkján. A fenéklap (NL − levonás) elöl a fronttól indul,
        // a fahátfal a fenék végénél áll (TANDEMBOX / MERIVOBOX: mögötte, LEGRABOX / METABOX: rajta), így a
        // hátfal a káva vége előtt van (pl. TANDEMBOX antaro: 8 mm) – ott fogja a Blum hátfalrögzítő.
        // (Korábban a doboz hátulról épült: a fenék 8–10 mm-re a fronttól maradt, a hátfal a káva végébe csúszott.)
        // Fém kávás doboz: fából csak a fenéklap (LW − x × NL − y) és a fahátfal készül; a kávát a 3D nézet rajzolja.
        const sideH = sys.sideHeight ?? 80;
        if (by0 + sideH > slotY0 + innerH + 0.5) ctx.warnings.push(`„${cab.name}”: a ${sideH} mm-es káva nem fér a fiók helyére.`);
        const fw = lw - sys.widthDeduct;
        const fx0 = ix0 + (lw - fw) / 2;
        // TANDEMBOX / MERIVOBOX: a fahátfal a fenéklap MÖGÖTT áll (a fenék alsó síkjától), a fenék előtte;
        // LEGRABOX / METABOX: a hátfal a fenéklapon ül.
        const behind = backBehindBottom(sys);
        const fz0 = bz1 - depth;
        const bzr = behind ? fz0 - dt : fz0;
        if (metal) {
          // Fém belső előlap a két káva között (a profil LW − levonás hosszú, a két végén az előlaptartó),
          // a káva magasságában; a 3D fémként rajzolja, a szabáslistába nem kerül.
          // A profil a CAD szerint: LW − levonás hosszú, középen; a két végén az előlaptartó (3D: CAD modell).
          const cx = ix0 + lw / 2;
          const cut = Math.round(lw - metal.deduct);
          const yb = by0 - 8;
          const holder = innerHolderCode(sys, effectiveChoice(cab, zone.id));
          addPanel(ctx, 'drawer-front', cab.materials.carcass, cx - cut / 2, cx + cut / 2, yb + metal.py[0], yb + metal.py[1], iz1 - metal.depth, iz1, { zoneId: zone.id, banded: 'none', name: `Fém belső előlap ${i + 1}`, drawer: dk, inner: true, metal: { code: metal.code, cut, ...(holder ? { holder } : {}) } });
          if (cut > metal.stock) ctx.warnings.push(`„${cab.name}”: a fém belső előlap (${cut} mm) hosszabb a gyári ${metal.stock} mm-es szálnál.`);
        }
        addPanel(ctx, 'drawer-bottom', cab.materials.drawer, fx0, fx0 + fw, by0, by0 + dt, fz0, fz0 + depth, { zoneId: zone.id, name: 'Fiókfenék', drawer: dk, inner });
        const bkw = lw - (sys.backWidthDeduct ?? sys.widthDeduct);
        const kx0 = ix0 + (lw - bkw) / 2;
        const ky0 = behind ? by0 : by0 + dt;
        addPanel(ctx, 'drawer-back', cab.materials.drawer, kx0, kx0 + bkw, ky0, ky0 + (sys.backHeight ?? 80), bzr, bzr + dt, { zoneId: zone.id, banded: 'top', drawer: dk, inner, ...(sys.backFixing ? { name: `Fiók hátfal (hátfalrögzítő ${sys.backFixing})` } : {}) });
        continue;
      }
      const bb = materialById(ctx.mats, ctx.cab.materials.back).thickness; // a fiókfenék az anyag vastagságával (a hátlap egyedi vastagsága nem érinti)
      let total: number;
      if (dr.topRef === 'height') total = dr.height;
      else {
        total = innerH - dr.bottomGap - dr.topGap;
        if (dr.maxHeight > 0) total = Math.min(total, dr.maxHeight);
      }
      if (by0 + total > slotY0 + innerH + 0.5) ctx.warnings.push(`„${cab.name}”: a fiókdoboz magasabb, mint a fiók helye.`);
      const bh = Math.max(40, total - bb);
      const bx0 = ix0 + (lw - bw) / 2;
      const bx1 = bx0 + bw;
      addPanel(ctx, 'drawer-bottom', cab.materials.back, bx0, bx1, by0, by0 + bb, bz0, bz1, { zoneId: zone.id, drawer: dk, inner });
      addPanel(ctx, 'drawer-side', cab.materials.drawer, bx0, bx0 + dt, by0 + bb, by0 + bb + bh, bz0, bz1, { zoneId: zone.id, banded: 'top', drawer: dk, inner });
      addPanel(ctx, 'drawer-side', cab.materials.drawer, bx1 - dt, bx1, by0 + bb, by0 + bb + bh, bz0, bz1, { zoneId: zone.id, banded: 'top', drawer: dk, inner });
      addPanel(ctx, 'drawer-back', cab.materials.drawer, bx0 + dt, bx1 - dt, by0 + bb, by0 + bb + bh - 12, bz0, bz0 + dt, { zoneId: zone.id, banded: 'top', drawer: dk, inner });
      addPanel(ctx, 'drawer-front-inner', cab.materials.drawer, bx0 + dt, bx1 - dt, by0 + bb, by0 + bb + bh - 12, bz1 - dt, bz1, { zoneId: zone.id, banded: 'top', drawer: dk, inner });
    }
  }
}

export function buildCabinet(cab: Cabinet, mats: Material[], hardware?: Hardware[]): CabinetGeometry {
  const t = materialById(mats, cab.materials.carcass).thickness;
  const tf = materialById(mats, cab.materials.front).thickness;
  const c = cloneConstruction(cab.construction);
  // Hátlap vastagsága: a Felépítés › Hátlap alatt külön választható; ha nincs megadva, az anyagé.
  const bt = c.backThickness && c.backThickness > 0 ? c.backThickness : materialById(mats, cab.materials.back).thickness;
  const { width: W, height: H, depth: D } = cab;
  // Láb és lábazat nélkül a korpusz a padlóra áll, a lábazat magassága nem számít.
  const P = c.plinthType === 'none' ? 0 : Math.max(0, cab.plinth);
  const m = cab.materials.carcass;
  const band = c.carcassEdges === 'all' ? 'all' : 'front';
  const edge = cab.materials.edge;

  // Hátlap helye: ráfekvőnél a korpusz mögött, egyébként a korpuszon belül a hátsó éltől beljebb.
  const overlayBack = c.back === 'overlay';
  const zc = overlayBack ? bt : 0;
  const zb = overlayBack ? bt : c.backInset + bt;
  const parts = cab.parts ?? { top: true, bottom: true, left: true, right: true, back: true };
  const lt = parts.left ? t : 0;
  const rt = parts.right ? t : 0;
  const drawerSystem = cab.hardware.slide ? hardware?.find((h) => h.id === cab.hardware.slide)?.drawer : undefined;
  const liftSystem = cab.hardware.lift ? hardware?.find((h) => h.id === cab.hardware.lift)?.lift : undefined;
  const ctx: Ctx = { cab, mats, t, bt, tf, c, zb, zc, topT: t, bottomT: t, leftT: lt, rightT: rt, panels: [], zones: [], warnings: [], drawerSystem, liftSystem, hardware: hardware ?? [], drawers: [], cover: null, innerRails: [] };

  // Önálló bútorlap: egyetlen lap, a vastagság az anyagból.
  if (cab.board) {
    const o = cab.board.orient;
    const bx = o === 'upright' ? t : W;
    const by = o === 'flat' ? t : H;
    const bz = o === 'wall' ? t : D;
    addPanel(ctx, 'board', m, 0, bx, 0, by, 0, bz, { name: cab.name || 'Bútorlap', banded: cab.board.banded === 'front' && o === 'wall' ? 'top' : cab.board.banded, edgeId: edge });
    return { panels: ctx.panels, legs: [], zones: [], warnings: ctx.warnings, drawers: [] };
  }

  // Függőleges rend: a korpusz alja (külön lábazatnál a lábazat fölött), a fenék és a tető helye.
  const separate = (c.plinthType === 'separate' || c.plinthType === 'legs') && P > 0;
  const legsOnly = c.plinthType === 'legs' && P > 0;
  const base = separate ? P : 0;
  const bottomUnder = parts.bottom && c.bottomJoint === 'under' && (separate || P === 0);
  if (parts.bottom && c.bottomJoint === 'under' && !bottomUnder) {
    ctx.warnings.push(`„${cab.name}”: padlóig érő oldalaknál a fenék az oldalak közé kerül.`);
  }
  const hasTop = parts.top;
  const topOver = hasTop && c.topJoint === 'over';
  const tt = hasTop ? t : 0;
  const bT = parts.bottom ? t : 0;
  const sideY0 = bottomUnder ? base + t : base;
  const sideY1 = topOver ? H - t : H;
  const bottomY0 = bottomUnder ? base : Math.max(P, base);

  if (parts.left) addPanel(ctx, 'side', m, 0, t, sideY0, sideY1, zc, D, { name: 'Oldal (bal)', banded: band, edgeId: edge });
  if (parts.right) addPanel(ctx, 'side', m, W - t, W, sideY0, sideY1, zc, D, { name: 'Oldal (jobb)', banded: band, edgeId: edge });

  const tx0 = topOver ? 0 : lt;
  const tx1 = topOver ? W : W - rt;
  if (!hasTop) {
    /* nincs tető */
  } else if (c.topType === 'rails') {
    const rw = Math.min(c.railWidth, (D - zb) / 2);
    addPanel(ctx, 'rail', m, tx0, tx1, H - t, H, D - rw, D, { name: 'Merevítőléc (elöl)', banded: 'front', edgeId: edge });
    addPanel(ctx, 'rail', m, tx0, tx1, H - t, H, zb, zb + rw, { name: 'Merevítőléc (hátul)' });
  } else {
    addPanel(ctx, 'top', m, tx0, tx1, H - t, H, zc, D, { banded: band, edgeId: edge });
  }
  const bx0 = bottomUnder ? 0 : lt;
  const bx1 = bottomUnder ? W : W - rt;
  if (parts.bottom) addPanel(ctx, 'bottom', m, bx0, bx1, bottomY0, bottomY0 + t, zc, D, { banded: band, edgeId: edge });

  if (P > 0 && !legsOnly) {
    const pz1 = D - cab.plinthSetback;
    if (separate) addPanel(ctx, 'plinth', m, 0, W, 0, P, pz1 - t, pz1, { name: 'Lábazat (takaró)' });
    else addPanel(ctx, 'plinth', m, lt, W - rt, 0, P, pz1 - t, pz1);
  }

  // Belső tér.
  const iy0 = bottomY0 + bT;
  const iy1 = H - tt;
  if (!parts.back) {
    /* nincs hátlap */
  } else if (overlayBack) {
    addPanel(ctx, 'back', cab.materials.back, 0, W, base === 0 ? P : base, H, 0, bt);
  } else {
    // Horonynál a hátlap a horonyba nyúlik (mélység − 1 mm hézag), befelé tolva a belső méretre készül.
    const e = c.back === 'groove' ? Math.max(0, c.grooveDepth - 1) : 0;
    const name = c.back === 'groove' ? 'Hátlap (horonyba)' : 'Hátlap (befelé tolva)';
    const topEdge = c.topType === 'rails' || !hasTop ? iy1 : iy1 + e;
    addPanel(ctx, 'back', cab.materials.back, lt - (parts.left ? e : 0), W - rt + (parts.right ? e : 0), iy0 - (parts.bottom ? e : 0), topEdge, c.backInset, c.backInset + bt, { name });
    if (c.backInset < 0 || c.backInset > D / 3) ctx.warnings.push(`„${cab.name}”: a hátlap beljebb tolása szokatlan (${c.backInset} mm).`);
  }

  ctx.topT = H - iy1;
  ctx.bottomT = bT;
  layoutZone(ctx, cab.root, { x0: lt, x1: W - rt, y0: iy0, y1: iy1, depth: D - zb, outer: { left: true, right: true, bottom: true, top: true } }, 0);
  return { panels: ctx.panels, legs: separate ? legPositions(W, D, P, legsOnly ? cab.plinthSetback : cab.plinthSetback + t + 40, zc) : [], zones: ctx.zones, warnings: ctx.warnings, drawers: ctx.drawers };
}
