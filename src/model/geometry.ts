import { cloneConstruction, materialById } from './defaults';
import type { Cabinet, Construction, DrawerSystem, Hardware, Material, Panel, PanelEdgeSide, PanelRole, Zone, ZoneBox } from './types';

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
};

export const DRAWER_SLIDE_CLEARANCE = 13;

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
  drawers: { zoneId: string; nl: number }[];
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
  drawers: CabinetGeometry['drawers'];
}

/** A leghosszabb névleges hossz, amely a rendelkezésre álló mélységbe fér (a katalógus szerint NL + 3 mm kell). */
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
  opts: { zoneId?: string; name?: string; banded?: 'front' | 'all' | 'top' | 'none'; hinge?: Panel['hinge']; slide?: number; edgeId?: string } = {},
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
  const banded = opts.banded ?? 'none';
  const visible = banded === 'all' ? [...alongLength, ...alongWidth] : banded === 'front' ? ['front' as const] : banded === 'top' ? ['top' as const] : [];
  let bandedEdges = visible.filter((s) => alongLength.includes(s) || alongWidth.includes(s));
  let edgesL = bandedEdges.filter((s) => alongLength.includes(s)).length;
  let edgesW = bandedEdges.filter((s) => alongWidth.includes(s)).length;

  // Ha a korpuszhoz nincs élzáró választva, nincs élzárás.
  const edgeId = edgesL + edgesW > 0 ? (opts.edgeId ?? (banded === 'all' ? ctx.cab.materials.frontEdge : ctx.cab.materials.edge)) : '';
  if (!edgeId) {
    edgesL = 0;
    edgesW = 0;
    bandedEdges = [];
  }

  const zk = opts.zoneId ?? 'body';
  const nth = ctx.panels.filter((q) => (q.zoneId ?? 'body') === zk && q.role === role).length;
  const key = `${zk}:${role}:${nth}`;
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
    hinge: opts.hinge,
    slide: opts.slide,
  });
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** A gyerekzónák belső méreteinek kiszámítása egy adott rendelkezésre álló hosszra. */
export function childSizes(zone: Zone, available: number, t: number): number[] {
  if (!zone.split) return [];
  const n = zone.split.children.length;
  const free = available - (n - 1) * t;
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
    const sizes = childSizes(zone, dir === 'v' ? w : h, t);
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
          },
          level + 1,
        );
        pos += s;
        if (!last) {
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
          },
          level + 1,
        );
        pos += s;
        if (!last) {
          addPanel(ctx, 'fixed-shelf', cab.materials.carcass, box.x0, box.x1, pos, pos + t, ctx.zb, frontLimit(ctx) - ctx.c.setbacks.fixed, { zoneId: zone.id, banded: 'front' });
          pos += t;
        }
      }
    });
  }

  // Állítható polcok (csak levélzónában és ha nincs fiók); a hely a nyílásokból jön.
  if (leaf && zone.shelves > 0 && zone.front.type !== 'drawers') {
    const opens = openings ?? zoneOpenings(zone, box.y0, box.y1, t);
    for (let i = 0; i < zone.shelves; i++) {
      const y0 = opens[Math.min(i, opens.length - 1)].y1;
      addPanel(ctx, 'shelf', cab.materials.carcass, box.x0 + 1, box.x1 - 1, y0, y0 + t, ctx.zb + 5, frontLimit(ctx) - ctx.c.setbacks.shelf, { zoneId: zone.id, banded: 'front' });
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
  return {
    x0: box.x0 - (box.outer.left ? ctx.leftT - g.sides : t / 2 - half),
    x1: box.x1 + (box.outer.right ? ctx.rightT - g.sides : t / 2 - half),
    y0: box.y0 - (box.outer.bottom ? ctx.bottomT - g.bottom : t / 2 - half),
    y1: box.y1 + (box.outer.top ? ctx.topT - g.top : t / 2 - half),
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

  if (type === 'door-left' || type === 'door-right') {
    addPanel(ctx, 'door', fm, r.x0, r.x1, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: type === 'door-left' ? 'left' : 'right' });
  } else if (type === 'flap') {
    addPanel(ctx, 'door', fm, r.x0, r.x1, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'top', name: 'Bukóajtó' });
  } else if (type === 'door-double') {
    const mid = (r.x0 + r.x1) / 2;
    addPanel(ctx, 'door', fm, r.x0, mid - gb / 2, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'left', name: 'Ajtó (bal)' });
    addPanel(ctx, 'door', fm, mid + gb / 2, r.x1, r.y0, r.y1, z0, z1, { zoneId: zone.id, banded: 'all', hinge: 'right', name: 'Ajtó (jobb)' });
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
    // A fiókelők kész magassága: kézi méretek + a maradék egyenlően.
    const heights = distributeSizes(r.y1 - r.y0, zone.front.sizes, n, (n - 1) * gb);
    if (heights.some((v) => v < 60)) ctx.warnings.push(`„${cab.name}”: túl alacsony fiókelő (${Math.round(Math.min(...heights))} mm).`);
    const innerH = (box.y1 - box.y0) / n;
    const dm = materialById(ctx.mats, cab.materials.drawer);
    const dt = dm.thickness;
    const dr = c.drawer;
    const sys = ctx.drawerSystem;
    const lw = box.x1 - box.x0;
    const frontZ = frontLimit(ctx);
    const bz1 = frontZ - 2;
    const avail = bz1 - ctx.zb;
    // Hátsó referencia: katalógusos rendszernél a leghosszabb beférő NL; egyébként
    // csúszóhosszra kerekítve (50 mm-es lépés), a zóna hátuljáig, vagy fix mélység.
    let depth: number;
    let nl: number | null = null;
    if (sys) {
      nl = pickNominalLength(sys, avail);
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
    if (bw < 150) ctx.warnings.push(`„${cab.name}”: a fiók túl keskeny (${Math.round(bw)} mm).`);
    if (avail < 250) ctx.warnings.push(`„${cab.name}”: a korpusz túl sekély a fiókhoz.`);
    let fy = r.y0;
    for (let i = 0; i < n; i++) {
      const fh = heights[i];
      const fy0 = fy;
      fy = fy0 + fh + gb;
      addPanel(ctx, 'drawer-front', fm, r.x0, r.x1, fy0, fy0 + fh, z0, z1, { zoneId: zone.id, banded: 'all', name: `Fiókelő ${i + 1}` });
      if (nl != null) ctx.drawers.push({ zoneId: zone.id, nl });
      // Fiókdoboz az elő mögött, a fiók szabály szerint.
      const slotY0 = box.y0 + i * innerH;
      const by0 = slotY0 + dr.bottomGap;
      const bz0 = bz1 - depth;
      if (sys?.kind === 'box') {
        // Fém kávás doboz: fából csak a fenéklap (LW − x × NL − y) és a fahátfal készül; a kávát a 3D nézet rajzolja.
        const sideH = sys.sideHeight ?? 80;
        if (by0 + sideH > slotY0 + innerH + 0.5) ctx.warnings.push(`„${cab.name}”: a ${sideH} mm-es káva nem fér a fiók helyére.`);
        const fw = lw - sys.widthDeduct;
        const fx0 = box.x0 + (lw - fw) / 2;
        addPanel(ctx, 'drawer-bottom', cab.materials.drawer, fx0, fx0 + fw, by0, by0 + dt, bz0, bz1, { zoneId: zone.id, name: 'Fiókfenék' });
        const bkw = lw - (sys.backWidthDeduct ?? sys.widthDeduct);
        const kx0 = box.x0 + (lw - bkw) / 2;
        addPanel(ctx, 'drawer-back', cab.materials.drawer, kx0, kx0 + bkw, by0 + dt, by0 + dt + (sys.backHeight ?? 80), bz0, bz0 + dt, { zoneId: zone.id, banded: 'top' });
        continue;
      }
      const bb = ctx.bt;
      let total: number;
      if (dr.topRef === 'height') total = dr.height;
      else {
        total = innerH - dr.bottomGap - dr.topGap;
        if (dr.maxHeight > 0) total = Math.min(total, dr.maxHeight);
      }
      if (by0 + total > slotY0 + innerH + 0.5) ctx.warnings.push(`„${cab.name}”: a fiókdoboz magasabb, mint a fiók helye.`);
      const bh = Math.max(40, total - bb);
      const bx0 = box.x0 + (lw - bw) / 2;
      const bx1 = bx0 + bw;
      addPanel(ctx, 'drawer-bottom', cab.materials.back, bx0, bx1, by0, by0 + bb, bz0, bz1, { zoneId: zone.id });
      addPanel(ctx, 'drawer-side', cab.materials.drawer, bx0, bx0 + dt, by0 + bb, by0 + bb + bh, bz0, bz1, { zoneId: zone.id, banded: 'top' });
      addPanel(ctx, 'drawer-side', cab.materials.drawer, bx1 - dt, bx1, by0 + bb, by0 + bb + bh, bz0, bz1, { zoneId: zone.id, banded: 'top' });
      addPanel(ctx, 'drawer-back', cab.materials.drawer, bx0 + dt, bx1 - dt, by0 + bb, by0 + bb + bh - 12, bz0, bz0 + dt, { zoneId: zone.id, banded: 'top' });
      addPanel(ctx, 'drawer-front-inner', cab.materials.drawer, bx0 + dt, bx1 - dt, by0 + bb, by0 + bb + bh - 12, bz1 - dt, bz1, { zoneId: zone.id, banded: 'top' });
    }
  }
}

export function buildCabinet(cab: Cabinet, mats: Material[], hardware?: Hardware[]): CabinetGeometry {
  const t = materialById(mats, cab.materials.carcass).thickness;
  const bt = materialById(mats, cab.materials.back).thickness;
  const tf = materialById(mats, cab.materials.front).thickness;
  const c = cloneConstruction(cab.construction);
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
  const ctx: Ctx = { cab, mats, t, bt, tf, c, zb, zc, topT: t, bottomT: t, leftT: lt, rightT: rt, panels: [], zones: [], warnings: [], drawerSystem, drawers: [] };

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
