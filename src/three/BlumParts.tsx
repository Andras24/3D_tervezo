import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { doorHingePositions, hingeCount } from '../model/hardware';
import { insertLayout } from '../model/blumInsert';
import { BLUM3D, hasBlum3d } from '../model/blum3d';
import type { HwColor } from '../model/blumColors';
import { drawerGallery } from '../model/drawerGallery';
import { backBehindBottom } from '../model/geometry';
import { CadDrawerSide, CadHinge, CadModel, CadRunner, CadSafe, drawerCad } from './BlumCad';
import type { AccessoryModel, Cabinet, DrawerSystem, Hardware, MotionSystem, Panel, PocketSystem } from '../model/types';

/**
 * Blum szerelvények egyszerűsített, méretarányos 3D-modelljei (saját, procedurális modellek a
 * katalógus méretei alapján). Minden komponens mm-ben számol, a jelenetben méterben rajzol.
 */

const MM = 0.001;
const METAL = { color: '#a3acb6', metalness: 0.75, roughness: 0.32 } as const;
const DARK = { color: '#5b636c', metalness: 0.6, roughness: 0.4 } as const;
const HOUSING = { color: '#3d4248', metalness: 0.35, roughness: 0.45 } as const;
const HOUSING0 = HOUSING;
const BLUMOTION_GREY = { color: '#7d858d', metalness: 0.4, roughness: 0.4 } as const;
const BLUMOTION_GREY0 = BLUMOTION_GREY;
/** Nikkelezett acél (pántcsésze, pántkar, szerelőtalp). */
const NICKEL = { color: '#c9ced4', metalness: 0.55, roughness: 0.3 } as const;
/** Műanyag takarósapka, előlaprögzítő ház. */
const CAP = { color: '#2f3337', metalness: 0.1, roughness: 0.55 } as const;

/** Tömb mm-es sarokpontokkal. */
export function Block({ x0, x1, y0, y1, z0, z1, mat }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; mat: object }) {
  return (
    <mesh position={[((x0 + x1) / 2) * MM, ((y0 + y1) / 2) * MM, ((z0 + z1) / 2) * MM]} castShadow>
      <boxGeometry args={[Math.max(0.5, x1 - x0) * MM, Math.max(0.5, y1 - y0) * MM, Math.max(0.5, z1 - z0) * MM]} />
      <meshStandardMaterial {...mat} />
    </mesh>
  );
}

// ───────────────────────────── Pántok ─────────────────────────────

export type HingeStyle = 'standard' | 'wide' | 'modul' | 'pillar' | 'glass' | 'angled' | 'expando' | 'bifold';

/** A pánt 3D-stílusa a katalógustétel nevéből és cikkszámából. */
export function hingeStyle(h?: Hardware): { style: HingeStyle; tilt: number; blumotion: boolean } {
  if (!h) return { style: 'standard', tilt: 0, blumotion: false };
  const n = h.name.toLowerCase();
  const t = /([+−–-])(\d{1,2})°/.exec(h.name);
  const tilt = t ? (t[1] === '+' ? 1 : -1) * Number(t[2]) : 0;
  const blumotion = n.includes('blumotion');
  let style: HingeStyle = 'standard';
  if (n.includes('harmonika')) style = 'bifold';
  else if (n.includes('üveg')) style = 'glass';
  else if (tilt) style = 'angled';
  else if (n.includes('oszlopos')) style = 'pillar';
  else if (n.includes('expando t')) style = 'expando';
  else if (n.includes('modul')) style = 'modul';
  else if (/1[57]\d°/.test(h.name)) style = 'wide';
  return { style, tilt, blumotion };
}

/**
 * Az ajtó pántjai az ajtó helyi koordinátáiban, típusonként eltérő formával: normál CLIP top,
 * nagy nyitásszögű (155° / 170°, kettős csuklóval), MODUL (szögletes kar), oszlopos, üvegajtó
 * (szorítólap, fészek nélkül), szögpánt (a kar a korpuszoldal dőlésével elfordítva), EXPANDO T.
 * BLUMOTION-nál a karon látszik a csillapító henger.
 */
export function HingeSet({ panel, hinge, count, part = 'all', color }: { panel: Panel; hinge?: Hardware; count?: number; part?: HingePart; color?: HwColor }) {
  if (!hinge || panel.hinge === 'slide') return null;
  const { style, tilt, blumotion } = hingeStyle(hinge);
  const [sx, sy, sz] = panel.size;
  const zIn = -sz / 2;
  const top = panel.hinge === 'top';
  const n = count ?? (top ? 2 : hingeCount(sy));
  if (n <= 0) return null;
  const along = doorHingePositions(panel, top ? sx : sy, n);
  const sign = panel.hinge === 'right' ? 1 : -1;
  // A Blum hivatalos CAD modellje, ha van hozzá (különben a saját modell).
  const cad = hasBlum3d(hinge.code) ? hinge.code : undefined;
  const plate = hinge.plate?.replace(/^blum:/, '');
  const proc = <ClipTopHinge top={top} sign={sign} style={style} tilt={tilt} blumotion={blumotion} doorT={sz} part={part} />;
  return (
    <group>
      {along.map((s, i) => {
        // A csésze középpontja 22,5 mm-re az ajtó élétől (TB 5 mm + Ø35/2), az ajtó belső síkján.
        const cx = top ? s : sign * (sx / 2 - 22.5);
        const cy = top ? sy / 2 - 22.5 : s;
        return (
          <group key={i} position={[cx * MM, cy * MM, zIn * MM]}>
            {cad ? (
              <CadSafe fallback={proc}>
                <CadHinge code={cad} plate={plate} top={top} sign={sign} part={part} tint={color ? { hex: color.hex, metal: color.metal } : undefined} pivot={top ? [0, 22.5, 0] : [sign * 22.5, 0, 0]} />
              </CadSafe>
            ) : (
              proc
            )}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Egy CLIP top kivetőpánt a katalógus méretrajza alapján (110°, ráütődő, szerelőtalp 0 mm), a
 * csésze középpontjából mérve, helyi tengelyekkel:
 *   X′ – az ajtó éle (a korpuszoldal) felé, Y′ – az él mentén, Z′ – az ajtóból a korpusz belseje felé.
 * Csésze Ø35, 11,5 mm mély fészekben; a csészeperem 57 × 40; a kar 66,5 mm-ig nyúlik az ajtó
 * belső síkjától; a keresztalakú szerelőtalp a korpuszoldalon, 37 mm-es rendszervonalon.
 */
/** Melyik rész: az ajtón lévő csésze (az ajtóval együtt nyílik), a korpuszon lévő kar és talp, vagy mind. */
export type HingePart = 'door' | 'carcass' | 'all';

function ClipTopHinge({ top, sign, style, tilt, blumotion, doorT, part }: { top: boolean; sign: number; style: HingeStyle; tilt: number; blumotion: boolean; doorT: number; part: HingePart }) {
  const onDoor = part !== 'carcass';
  const onCarcass = part !== 'door';
  // Helyi (X′, Y′, Z′) → ajtó koordináták.
  const P = (x: number, y: number, z: number): [number, number, number] => (top ? [y * MM, x * MM, -z * MM] : [sign * x * MM, y * MM, -z * MM]);
  const S = (dx: number, dy: number, dz: number): [number, number, number] => (top ? [dy * MM, dx * MM, dz * MM] : [dx * MM, dy * MM, dz * MM]);
  const axisRot = (a: 'x' | 'y' | 'z'): [number, number, number] =>
    a === 'z' ? [Math.PI / 2, 0, 0] : a === 'y' ? (top ? [0, 0, Math.PI / 2] : [0, 0, 0]) : top ? [0, 0, 0] : [0, 0, Math.PI / 2];
  const Box = ({ x0, x1, y0, y1, z0, z1, r = 1.2, mat = NICKEL }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; r?: number; mat?: object }) => (
    <RoundedBox args={S(x1 - x0, y1 - y0, z1 - z0)} radius={Math.min(r, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2) * MM} smoothness={3} position={P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)} castShadow>
      <meshStandardMaterial {...mat} />
    </RoundedBox>
  );
  const Cyl = ({ x, y, z, r, len, axis, mat = NICKEL, seg = 28 }: { x: number; y: number; z: number; r: number; len: number; axis: 'x' | 'y' | 'z'; mat?: object; seg?: number }) => (
    <mesh position={P(x, y, z)} rotation={axisRot(axis)} castShadow>
      <cylinderGeometry args={[r * MM, r * MM, len * MM, seg]} />
      <meshStandardMaterial {...mat} />
    </mesh>
  );

  if (style === 'glass') {
    // Üvegajtó: szorítólap az üveg két oldalán, fészek nélkül; a kar a szokásos.
    return (
      <>
        {onDoor && <Box x0={-13} x1={13} y0={-24} y1={24} z0={0} z1={4} />}
        {onDoor && <Box x0={-13} x1={13} y0={-24} y1={24} z0={-doorT - 3} z1={-doorT} />}
        {onCarcass && <Arm />}
      </>
    );
  }

  const cupR = style === 'expando' ? 13 : 17.5;
  const armMat = style === 'modul' ? DARK : NICKEL;
  // Szögpántnál a kar a korpuszoldal dőlésével elfordul (Y′ körül).
  const tiltRot: [number, number, number] = tilt && !top ? [0, (sign * -tilt * Math.PI) / 180, 0] : [0, 0, 0];

  function Arm() {
    const len = style === 'pillar' ? 40 : 66.5;
    return (
      <group rotation={tiltRot}>
        {/* csukló: a csészéből a kar felé emelkedő tömb a tengelycsappal */}
        <Box x0={-13} x1={2} y0={-12} y1={12} z0={0.5} z1={16} r={2.5} mat={armMat} />
        <Cyl x={-6} y={0} z={9} r={3} len={style === 'wide' ? 30 : 26} axis="y" mat={DARK} seg={16} />
        {style === 'wide' && (
          // 155° / 170°: kettős csukló, hosszabb csuklókar
          <>
            <Box x0={-15} x1={-3} y0={-13} y1={13} z0={12} z1={24} r={2.5} mat={DARK} />
            <Cyl x={-9} y={0} z={20} r={3} len={30} axis="y" mat={DARK} seg={16} />
          </>
        )}
        {/* pántkar: préselt acél csatorna a szerelőtalpon */}
        <Box x0={-12.5} x1={-5.5} y0={-11} y1={11} z0={style === 'wide' ? 22 : 13} z1={30} r={2} mat={armMat} />
        <Box x0={-12.5} x1={-5.5} y0={-15} y1={15} z0={28} z1={len} r={2.2} mat={armMat} />
        <Box x0={-13.6} x1={-12} y0={-6} y1={6} z0={20} z1={len - 4} r={0.6} mat={armMat} />
        {/* két állítócsavar a kar tetején (mélység, oldal) */}
        <Cyl x={-12.6} y={0} z={len - 12} r={3.4} len={1.4} axis="x" mat={DARK} seg={16} />
        <Cyl x={-12.6} y={0} z={len - 28} r={3.4} len={1.4} axis="x" mat={DARK} seg={16} />
        {blumotion && <Cyl x={-9} y={0} z={(len + 14) / 2} r={4.2} len={len - 26} axis="z" mat={BLUMOTION_GREY} seg={16} />}
        {style !== 'bifold' && (
          // keresztalakú szerelőtalp (175H3100): törzs 40 × 18, szárnyak 49 × 14, a korpuszoldalon
          <>
            <Box x0={-5.5} x1={4.5} y0={-9} y1={9} z0={17} z1={57} r={1.5} mat={NICKEL} />
            <Box x0={1.5} x1={4.5} y0={-24.5} y1={24.5} z0={30} z1={44} r={1} mat={NICKEL} />
            <Cyl x={3} y={-19} z={37} r={2.6} len={3.2} axis="x" mat={METAL} seg={12} />
            <Cyl x={3} y={19} z={37} r={2.6} len={3.2} axis="x" mat={METAL} seg={12} />
          </>
        )}
      </group>
    );
  }

  if (!onDoor) return <Arm />;
  return (
    <>
      {/* pántcsésze a fészekben (az ajtóba süllyesztve) és a pereme az ajtó belső síkján */}
      <Cyl x={0} y={0} z={-5.6} r={cupR} len={11.5} axis="z" seg={32} />
      <Cyl x={0} y={0} z={1} r={cupR + 1} len={2} axis="z" seg={32} />
      {style !== 'expando' && <Box x0={-17} x1={11} y0={-28.5} y1={28.5} z0={0} z1={1.2} r={0.5} />}
      {style !== 'expando' && (
        <>
          <Cyl x={-3} y={-22.5} z={1.6} r={2.8} len={1.2} axis="z" mat={DARK} seg={12} />
          <Cyl x={-3} y={22.5} z={1.6} r={2.8} len={1.2} axis="z" mat={DARK} seg={12} />
        </>
      )}
      {onCarcass && <Arm />}
    </>
  );
}

// ───────────────────────────── Fiókrendszerek ─────────────────────────────

/**
 * A káva keresztmetszete (x: 0 = belső oldal → kifelé, y: 0 = a káva alsó éle → felfelé), mm-ben,
 * a Blum katalógus rajzai alapján egyszerűsítve:
 *  – LEGRABOX: 12,8 mm, kívül-belül egyenes, alig lekerekített felső él, belül fenéktartó perem;
 *  – TANDEMBOX antaro: 16 mm kettős falú, félkör felső él, kívül alul a sínház (láb);
 *  – MERIVOBOX: 14 mm egyenes fal, letört felső élek, belül fenékperem;
 *  – METABOX: 1,5 mm-es acéllemez, felül befelé hajlított perem, alul a fenéket tartó perem és a futócsatorna.
 */
function sideProfile(kind: string, t: number, h: number): THREE.Shape {
  const sh = new THREE.Shape();
  if (kind === 'metabox') {
    const w = 1.5;
    sh.moveTo(0, 12);
    sh.lineTo(-13, 12);
    sh.lineTo(-13, 12 + w);
    sh.lineTo(t - w, 12 + w);
    sh.lineTo(t - w, h - w);
    sh.lineTo(-8, h - w);
    sh.lineTo(-8, h);
    sh.lineTo(t, h);
    sh.lineTo(t, 0);
    sh.lineTo(t + 6, 0);
    sh.lineTo(t + 6, 10);
    sh.lineTo(t + 6 + w, 10);
    sh.lineTo(t + 6 + w, -w);
    sh.lineTo(0, -w);
    sh.lineTo(0, 12);
    return sh;
  }
  const ledge = kind === 'legrabox' ? 8 : 6;
  const ly = 8; // a fenéklap alsó síkja a káva alsó éle fölött
  if (kind === 'tandembox') {
    const r = t / 2;
    sh.moveTo(0, ly);
    sh.lineTo(-ledge, ly);
    sh.lineTo(-ledge, ly - 2);
    sh.lineTo(0, ly - 2);
    sh.lineTo(0, 0);
    sh.lineTo(t + 3, 0);
    sh.lineTo(t + 3, 22);
    sh.lineTo(t, 26);
    sh.lineTo(t, h - r);
    sh.absarc(r, h - r, r, 0, Math.PI, false);
    sh.lineTo(0, ly);
    return sh;
  }
  const c = kind === 'legrabox' ? 1.2 : 2.5;
  sh.moveTo(0, ly);
  sh.lineTo(-ledge, ly);
  sh.lineTo(-ledge, ly - 2.5);
  sh.lineTo(0, ly - 2.5);
  sh.lineTo(0, 0);
  sh.lineTo(t, 0);
  sh.lineTo(t, h - c);
  sh.lineTo(t - c, h);
  sh.lineTo(c, h);
  sh.lineTo(0, h - c);
  sh.lineTo(0, ly);
  return sh;
}

/** A CAD káva belső síkja a korpusz belső síkjától (LW/2) befelé, mm (a GLB-k hátsó metszetéből mérve). */
const SIDE_INNER: Record<string, number> = { tandembox: 24, legrabox: 19, merivobox: 22, metabox: 15.5 };
/**
 * A Blum CAD hátfalrögzítők hátsó lemeze (a hátfalat hátulról fogó perem) vastagsága, mm: a modell
 * saját z-keretében a perem a legkisebb z-n van, a hátfal hátsó síkja a perem elején kezdődik.
 * (Korábban a perem a hátfal síkjába került, ezért a rögzítő a hátfalba „csúszott”.)
 */
const BACK_FIX_FLANGE: Record<string, number> = { tandembox: 2.2, legrabox: 1, merivobox: 2.2 };
/** A CAD káva tetejének közepe a korpusz belső síkjától (LW/2) befelé, mm – ide kerül a korlát / magasító. */
const SIDE_TOP_C: Record<string, number> = { tandembox: 19, legrabox: 16, merivobox: 23, metabox: 14.7 };

const SIDE_COLORS: Record<string, { color: string; metalness: number; roughness: number }> = {
  legrabox: { color: '#5d6166', metalness: 0.55, roughness: 0.32 }, // orion szürke
  tandembox: { color: '#d9dadb', metalness: 0.25, roughness: 0.45 }, // selyemfehér / szürke
  merivobox: { color: '#e8e8e6', metalness: 0.2, roughness: 0.5 },
  metabox: { color: '#eef0f2', metalness: 0.35, roughness: 0.4 },
};

/** Fém kávás rendszer alapszíne (a káva és a gyári fém belső előlap anyaga). */
export function drawerMetalMaterial(sys: DrawerSystem | undefined, color?: HwColor | null): { color: string; metalness: number; roughness: number } {
  if (color) return { color: color.hex, metalness: color.metal ? 0.6 : 0.15, roughness: color.metal ? 0.3 : 0.5 };
  return SIDE_COLORS[sys?.system ?? 'tandembox'] ?? SIDE_COLORS.tandembox;
}

/**
 * Fém kávás fiók kávái a valódi keresztmetszettel, a teljes NL hosszon. A káva belső síkja a
 * fahátfal élével egy síkban, a hátsó vége a fenék és a hátfal hátsó síkjával egyezik.
 * `part`: 'side' a fiókkal együtt mozgó káva, 'runner' a korpuszon maradó sín (a nyitás-animációhoz
 * külön rajzolva), 'both' mindkettő. `color`: a választott színváltozat.
 */
export function DrawerSides({ panels, sys, color, part = 'both', gallery, holder }: { panels: Panel[]; sys: DrawerSystem; color?: HwColor; part?: 'side' | 'runner' | 'both'; gallery?: DrawerSystem['gallery']; holder?: string }) {
  // Fém belső előlapnál az előlaptartó (Blum CAD) a csavaros előlaprögzítő helyén.
  const frontFix = holder ?? sys.frontFixing;
  const h = sys.sideHeight ?? 80;
  const t = sys.sideThickness ?? 15;
  const kind = sys.system ?? 'tandembox';
  const sideMat = color ? { color: color.hex, metalness: color.metal ? 0.6 : 0.15, roughness: color.metal ? 0.3 : 0.5 } : (SIDE_COLORS[kind] ?? SIDE_COLORS.tandembox);
  const tint = color ? { hex: color.hex, metal: color.metal } : undefined;
  const gal = gallery ?? drawerGallery(sys);
  const showSide = part !== 'runner';
  const showRunner = part !== 'side';
  return (
    <group>
      {panels
        .filter((p) => p.role === 'drawer-bottom')
        .map((p) => {
          const [cx, cy, cz] = p.center;
          const [sx, sy, sz] = p.size;
          const nl = sz + sys.lengthDeduct;
          const behind = backBehindBottom(sys);
          // A káva keretének hátulja: a fenék eleje (= a káva eleje, a front hátsó síkja) − NL.
          const zr = cz + sz / 2 - nl;
          // A fahátfal hátsó síkja a káva keretében (a hátfal a fenék végénél: mögötte vagy rajta).
          const backZ = cz - sz / 2 - (behind ? sy : 0) - zr;
          // A hátfal szélessége a katalógus szerint (fenék + levonások különbsége); a 3D keret x = 0 síkja az éle.
          const backW = sx + sys.widthDeduct - (sys.backWidthDeduct ?? sys.widthDeduct);
          const under = cy - sy / 2; // a fenéklap alsó síkja
          const backH = sys.backHeight ?? 80;
          const backY0 = behind ? under : under + sy;
          const cad = drawerCad(sys, nl);
          const cadH = cad.side ? BLUM3D[cad.side].b[4] - BLUM3D[cad.side].b[1] : 0;
          // A káva alsó éle: a fenék 8 mm-rel fölötte ül; ha a hátfal így kilógna a káva fölé
          // (magasító nélkül), a kávát feljebb visszük, hogy a hátfal teteje a káva teteje alatt maradjon.
          const sideH = cad.side ? cadH : h;
          const highGallery = !!gal && gal.height > h;
          const yb = highGallery ? under - 8 : Math.max(under - 8, backY0 + backH + 0.5 - sideH);
          // Hátfalrögzítő (bal/jobb): a hátfal belső oldalán, az élénél, a káva belső síkjáig ér
          // (TANDEMBOX-nál ~20 mm rést hidal át). Szín: a káva színe. METABOX-nál a kávába épített.
          const face0 = (sx + sys.widthDeduct - backW) / 2;
          const gap = cad.side ? Math.max(0, face0 - (SIDE_INNER[kind] ?? face0)) : 0;
          const bracketH = Math.min(56, backH * 0.6);
          const bracket = !!sys.backFixing && (
            <group position={[0, (backY0 - yb + backH / 2) * MM, (backZ + sy + 5) * MM]}>
              <mesh position={[((gap - 14) / 2) * MM, 0, 0]}>
                <boxGeometry args={[(gap + 14) * MM, bracketH * MM, 10 * MM]} />
                <meshStandardMaterial {...sideMat} />
              </mesh>
              {/* két rögzítőcsavar a hátfalba */}
              {[-1, 1].map((k) => (
                <mesh key={k} position={[-7 * MM, (k * bracketH * 0.28) * MM, 5.2 * MM]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[2.6 * MM, 2.6 * MM, 1 * MM, 12]} />
                  <meshStandardMaterial {...DARK} />
                </mesh>
              ))}
            </group>
          );
          const procSide = (
            <>
              {showSide && (
                <>
                  <SideMesh kind={kind} t={t} h={h} nl={nl} mat={sideMat} />
                  {/* hátsó takarósapka (a káva végét zárja) */}
                  <mesh position={[(t / 2) * MM, (h / 2) * MM, 1 * MM]}>
                    <boxGeometry args={[(t - 1) * MM, (h - 6) * MM, 2.4 * MM]} />
                    <meshStandardMaterial {...CAP} />
                  </mesh>
                  {/* takarósapka Blum-logóval a káva belső oldalán, elöl (katalógus 2b) */}
                  {kind !== 'metabox' && (
                    <mesh position={[-0.4 * MM, (h - 22) * MM, (nl - 38) * MM]}>
                      <boxGeometry args={[0.8 * MM, 16 * MM, 44 * MM]} />
                      <meshStandardMaterial {...CAP} />
                    </mesh>
                  )}
                  {/* előlaprögzítő: a káva elején, belül (a front mögött) */}
                  <mesh position={[-4 * MM, (h / 2) * MM, (nl - 6) * MM]}>
                    <boxGeometry args={[8 * MM, Math.min(50, h - 20) * MM, 10 * MM]} />
                    <meshStandardMaterial {...CAP} />
                  </mesh>
                  {gal && gal.height > h && <Gallery gal={gal} h={h} t={t} nl={nl} z0={backZ} sideMat={sideMat} square={kind === 'tandembox'} />}
                  {bracket}
                </>
              )}
              {showRunner && (
                // korpuszsín a káva alatt
                <mesh position={[(t / 2 + 2) * MM, -6 * MM, (nl / 2 + 5) * MM]}>
                  <boxGeometry args={[(t + 4) * MM, 12 * MM, (nl - 20) * MM]} />
                  <meshStandardMaterial {...DARK} />
                </mesh>
              )}
            </>
          );
          return [-1, 1].map((dir) => {
            const xi = cx + (dir * backW) / 2;
            return (
              <group key={`${p.id}:${dir}`} position={[xi * MM, yb * MM, zr * MM]} scale={[dir, 1, 1]}>
                {cad.side ? (
                  <CadSafe fallback={procSide}>
                    <CadDrawerSide side={cad.side} runner={cad.runner} face={face0} nl={nl} tint={tint} show={part} />
                    {showSide && (hasBlum3d(sys.backFixing) || hasBlum3d(frontFix)) ? (
                      // Blum CAD rögzítők: a káva keretében (x, y); az előlaprögzítő a káva elejéhez, a
                      // hátfalrögzítő a hátfal hátsó síkjától előre (a saját z-keretéből áthelyezve).
                      <group position={[face0 * MM, -BLUM3D[cad.side].b[1] * MM, 0]}>
                        {hasBlum3d(sys.backFixing) && (
                          <group position={[0, 0, (backZ - BLUM3D[sys.backFixing].b[2] - (BACK_FIX_FLANGE[kind] ?? 0)) * MM]}>
                            <CadModel code={sys.backFixing} tint={tint} />
                          </group>
                        )}
                        {hasBlum3d(frontFix) && (
                          <group position={[0, 0, (nl - BLUM3D[cad.side].b[5]) * MM]}>
                            <CadModel code={frontFix} tint={holder ? tint : undefined} />
                          </group>
                        )}
                      </group>
                    ) : null}
                    {showSide && !hasBlum3d(sys.backFixing) && bracket}
                    {showSide && gal && gal.height > h && cadH < gal.height - 15 && (
                      // A korlát a CAD káva tetejének vonalában, a teteje a hátfal tetejével egy magasságban.
                      <Gallery gal={gal} h={cadH} t={t} nl={nl} z0={backZ} sideMat={sideMat} square={kind === 'tandembox'} x={face0 - (SIDE_TOP_C[kind] ?? face0 - t / 2)} top={gal.kind === 'rail' ? backY0 - yb + backH : gal.height} />
                    )}
                  </CadSafe>
                ) : (
                  procSide
                )}
              </group>
            );
          });
        })}
    </group>
  );
}

/** Egy káva a profil kihúzásával, finoman lekerekített élekkel (a lekerekítés a hossztól független). */
function SideMesh({ kind, t, h, nl, mat }: { kind: string; t: number; h: number; nl: number; mat: object }) {
  const geom = useMemo(() => {
    const b = 0.6;
    const g = new THREE.ExtrudeGeometry(sideProfile(kind, t, h), { depth: Math.max(1, nl - 2 * b), bevelEnabled: kind !== 'metabox', bevelThickness: b, bevelSize: b * 0.7, bevelSegments: 2, curveSegments: 12 });
    g.translate(0, 0, b);
    g.scale(MM, MM, MM);
    return g;
  }, [kind, t, h, nl]);
  return (
    <mesh geometry={geom} castShadow receiveShadow>
      <meshStandardMaterial {...mat} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Magasító a káva fölött (a káva helyi koordinátáiban: x 0…t, y a káva alsó élétől, z a hátuljától). */
function Gallery({ gal, h, t, nl, z0: zBack = 0, sideMat, square, x, top: topIn }: { gal: NonNullable<DrawerSystem['gallery']>; h: number; t: number; nl: number; z0?: number; sideMat: object; square?: boolean; x?: number; top?: number }) {
  const top = topIn ?? gal.height;
  const cx = x ?? t / 2;
  if (gal.kind === 'panel') {
    return (
      <group>
        <mesh position={[cx * MM, ((h + top) / 2) * MM, ((zBack + nl) / 2) * MM]}>
          <boxGeometry args={[6 * MM, (top - h) * MM, Math.max(10, nl - zBack - 20) * MM]} />
          <meshStandardMaterial color="#cfe3e8" metalness={0.1} roughness={0.05} transparent opacity={0.45} />
        </mesh>
        {/* a két tartóoszlop: hátul a hátfalnál, elöl a front hátsó síkjáig */}
        {[zBack + 6, nl - 6].map((z) => (
          <mesh key={z} position={[cx * MM, ((h + top) / 2) * MM, z * MM]}>
            <boxGeometry args={[t * MM, (top - h) * MM, 12 * MM]} />
            <meshStandardMaterial {...sideMat} />
          </mesh>
        ))}
      </group>
    );
  }
  const n = Math.max(1, gal.rails ?? 1);
  // A korlát a hátfal hátsó síkjától (a hátfalrögzítő tartójából) a front hátsó síkjáig tart.
  const z0 = zBack;
  return (
    <group>
      {Array.from({ length: n }, (_, k) => {
        const y = n === 1 ? top - 6 : h + ((top - 6 - h) * (k + 1)) / n;
        return (
          // A korlát a káva színében; TANDEMBOX antaro: szögletes korlát (katalógus).
          square ? (
            // A korlát a hátfal elejétől a front hátsó síkjáig (a front oldali tartó a frontba fog).
            <mesh key={k} position={[cx * MM, y * MM, ((z0 + nl) / 2) * MM]}>
              <boxGeometry args={[8 * MM, 12 * MM, (nl - z0) * MM]} />
              <meshStandardMaterial {...sideMat} />
            </mesh>
          ) : (
            <mesh key={k} position={[cx * MM, y * MM, ((z0 + nl) / 2) * MM]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[5 * MM, 5 * MM, (nl - z0) * MM, 14]} />
              <meshStandardMaterial {...sideMat} />
            </mesh>
          )
        );
      })}
    </group>
  );
}

/**
 * Fa fiók vezetősínje: MOVENTO / TANDEM rejtett, a fiókfenék alatt futó sín (kuplunggal elöl).
 */
export function UnderRails({ panels, sys }: { panels: Panel[]; sys: DrawerSystem }) {
  const movento = sys.system === 'movento';
  const sides = panels.filter((p) => p.role === 'drawer-side');
  const midX = sides.reduce((a, p) => a + p.center[0], 0) / (sides.length || 1);
  return (
    <group>
      {sides.map((p) => {
          const [cx, cy, cz] = p.center;
          const [sx, sy, sz] = p.size;
          const y = cy - sy / 2 - 9;
          const runner = drawerCad(sys, sz + sys.lengthDeduct).runner;
          if (runner) {
            // CAD sín: x = 0 a korpuszoldal belső síkja (a fa káva külső síkjától 5 mm-re).
            const dir = cx >= midX ? 1 : -1;
            return <CadSafe key={p.id} fallback={null}><CadRunner code={runner} x={cx + dir * (sx / 2 + 5)} y={cy - sy / 2} z={cz + sz / 2} dir={dir} /></CadSafe>;
          }
          return (
            <group key={p.id}>
              {/* korpuszsín és kihúzó tag */}
              <Block x0={cx - sx / 2 - 2} x1={cx + sx / 2 + 2} y0={y - 9} y1={y + 6} z0={cz - sz / 2 + 4} z1={cz + sz / 2 - 6} mat={DARK} />
              <Block x0={cx - sx / 2 + 2} x1={cx + sx / 2 - 2} y0={y - 14} y1={y - 9} z0={cz - sz / 2 + 10} z1={cz + sz / 2 - 30} mat={METAL} />
              {/* kuplung elöl (MOVENTO: kétszínű, magasság-állítóval) */}
              <Block x0={cx - 16} x1={cx + 16} y0={y - 2} y1={y + 8} z0={cz + sz / 2 - 46} z1={cz + sz / 2 - 6} mat={movento ? HOUSING : BLUMOTION_GREY} />
            </group>
          );
        })}
    </group>
  );
}

// ───────────────────────────── CAD illesztés befoglaló doboz szerint ─────────────────────────────

type Anchor = 'min' | 'mid' | 'max';
/**
 * Blum CAD modell elhelyezése a befoglaló doboza szerint: tengelyenként a doboz alja / közepe /
 * teteje kerül a megadott pontra (mm). `mirror`: x tükrözése (bal oldali elem a jobb oldaliból).
 * Olyan alkatrészeknél, ahol a Blum keret és a tervező keret kapcsolata nem rögzített (fiókbetét,
 * felnyíló ház, nyitástámogató egység).
 */
export function CadFit({ code, at, anchor, mirror = false, tint, rotY = 0 }: { code: string; at: [number, number, number]; anchor: [Anchor, Anchor, Anchor]; mirror?: boolean; tint?: { hex: string; metal?: boolean }; rotY?: number }) {
  const b = BLUM3D[code].b;
  const pick = (i: number, a: Anchor) => (a === 'min' ? b[i] : a === 'max' ? b[i + 3] : (b[i] + b[i + 3]) / 2);
  const off = [pick(0, anchor[0]), pick(1, anchor[1]), pick(2, anchor[2])];
  return (
    <group position={[at[0] * MM, at[1] * MM, at[2] * MM]} rotation={[0, rotY, 0]} scale={[mirror ? -1 : 1, 1, 1]}>
      <group position={[-off[0] * MM, -off[1] * MM, -off[2] * MM]}>
        <CadModel code={code} tint={tint} />
      </group>
    </group>
  );
}

// ───────────────────────────── Fiókbetétek ─────────────────────────────

/**
 * Belső osztó a fiókban (AMBIA-LINE keretek / evőeszköztartó, ORGA-LINE tálcák), a
 * `insertLayout` szerinti darabszámmal és szélességgel, a fiókkal együtt mozog.
 */
export function DrawerInserts({ panels, insert, sys, kb }: { panels: Panel[]; insert: Hardware; sys?: DrawerSystem; kb: number }) {
  const spec = insert.insert;
  if (!spec) return null;
  const mat =
    spec.design === 'wood'
      ? { color: '#b78a5a', metalness: 0.05, roughness: 0.7 }
      : spec.design === 'plastic'
        ? { color: '#d7dade', metalness: 0.05, roughness: 0.6 }
        : { color: '#5f666d', metalness: 0.6, roughness: 0.35 };
  const wall = spec.design === 'wood' ? 8 : 3;
  return (
    <group>
      {panels
        .filter((p) => p.role === 'drawer-bottom')
        .map((p) => {
          const [cx, cy, cz] = p.center;
          const [sx, sy, sz] = p.size;
          const lw = sx + (sys?.widthDeduct ?? 42);
          const nl = sz + (sys?.lengthDeduct ?? 10);
          const { parts } = insertLayout(insert, lw, kb, nl);
          const pieces = parts.flatMap((pt) => Array.from({ length: pt.qty }, () => pt));
          const used = pieces.reduce((s, pt) => s + pt.width, 0);
          const scale = used > sx - 6 ? (sx - 6) / used : 1;
          let x = cx - sx / 2 + 3;
          const y0 = cy + sy / 2;
          const y1 = y0 + spec.height;
          const z0 = cz - sz / 2 + 8;
          const z1 = cz + sz / 2 - 12;
          return (
            <group key={p.id}>
              {pieces.map((pt, i) => {
                const w = pt.width * scale;
                const a = x;
                x += w;
                const b = a + w - 2;
                const walls = [
                  <Block key="l" x0={a} x1={a + wall} y0={y0} y1={y1} z0={z0} z1={z1} mat={mat} />,
                  <Block key="r" x0={b - wall} x1={b} y0={y0} y1={y1} z0={z0} z1={z1} mat={mat} />,
                  <Block key="f" x0={a} x1={b} y0={y0} y1={y1} z0={z1 - wall} z1={z1} mat={mat} />,
                  <Block key="k" x0={a} x1={b} y0={y0} y1={y1} z0={z0} z1={z0 + wall} mat={mat} />,
                ];
                // Tálca / evőeszköztartó: alj és hosszanti osztók.
                const inner = pt.divided ? Math.max(1, Math.round(w / 75) - 1) : 0;
                // Blum CAD betét, ha van modell és a mérete illik a helyhez (szélesség ±15 mm, hossz a fiókhoz).
                const cb = hasBlum3d(pt.code) && scale === 1 ? BLUM3D[pt.code].b : null;
                if (cb && Math.abs(cb[3] - cb[0] - pt.width) < 15 && cb[5] - cb[2] <= z1 - z0 + 30 && cb[5] - cb[2] >= z1 - z0 - 90) {
                  const proc = (
                    <group>
                      {walls}
                    </group>
                  );
                  return (
                    <CadSafe key={i} fallback={proc}>
                      <CadFit code={pt.code} at={[(a + b) / 2, y0, (z0 + z1) / 2]} anchor={['mid', 'min', 'mid']} />
                    </CadSafe>
                  );
                }
                return (
                  <group key={i}>
                    {walls}
                    {spec.design === 'plastic' && <Block x0={a} x1={b} y0={y0} y1={y0 + 2} z0={z0} z1={z1} mat={mat} />}
                    {Array.from({ length: inner }, (_, k) => {
                      const xi = a + ((k + 1) * (b - a)) / (inner + 1);
                      return <Block key={`d${k}`} x0={xi - wall / 2} x1={xi + wall / 2} y0={y0} y1={y1 - 8} z0={z0 + 30} z1={z1} mat={mat} />;
                    })}
                  </group>
                );
              })}
            </group>
          );
        })}
    </group>
  );
}

// ───────────────────────────── Nyitástámogatás ─────────────────────────────

/**
 * Nyitástámogató egységek a korpuszon: BLUMOTION ajtócsillapító (a pánt mellett), TIP-ON
 * BLUMOTION egység a fiók mögött, SERVO-DRIVE meghajtó (fiók mögött / felnyíló fölött).
 */
export function MotionUnits({ cab, motion, doors, drawerBottoms, flaps, t, color, code }: { cab: Cabinet; motion: MotionSystem; doors: Panel[]; drawerBottoms: Panel[]; flaps: Panel[]; t: number; color?: string; /** A választott egység cikkszáma (Blum CAD modellhez). */ code?: string }) {
  const out: React.ReactNode[] = [];
  // Az egységek háza a választott színben (a fém rudak maradnak).
  const HOUSING = color ? { ...HOUSING0, color } : HOUSING0;
  const BLUMOTION_GREY = color ? { ...BLUMOTION_GREY0, color } : BLUMOTION_GREY0;
  if (motion.system === 'blumotion') {
    for (const d of doors) {
      const [cx, cy, cz] = d.center;
      const [sx, sy, sz] = d.size;
      const x = d.hinge === 'right' ? cx + sx / 2 - t - 6 : cx - sx / 2 + t + 6;
      const y = cy + sy / 2 - 260;
      if (hasBlum3d(code)) {
        // Blum CAD (973A…): a pánt keretében – x = 0 a korpuszoldal belső síkja (+x az oldalba), z = 37 az ajtó belső síkja.
        const face = d.hinge === 'right' ? cx + sx / 2 - t : cx - sx / 2 + t;
        const fallback = (
          <mesh position={[x * MM, y * MM, (cz - sz / 2 - 40) * MM]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[7 * MM, 7 * MM, 60 * MM, 14]} />
            <meshStandardMaterial {...BLUMOTION_GREY} />
          </mesh>
        );
        out.push(
          <CadSafe key={`bm-${d.id}`} fallback={fallback}>
            <group position={[face * MM, y * MM, (cz - sz / 2 - 37) * MM]} scale={[d.hinge === 'right' ? 1 : -1, 1, 1]}>
              <CadModel code={code} tint={color ? { hex: color } : undefined} />
            </group>
          </CadSafe>,
        );
        continue;
      }
      out.push(
        <mesh key={`bm-${d.id}`} position={[x * MM, y * MM, (cz - sz / 2 - 40) * MM]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[7 * MM, 7 * MM, 60 * MM, 14]} />
          <meshStandardMaterial {...BLUMOTION_GREY} />
        </mesh>,
      );
    }
  }
  if (motion.appliesTo.includes('drawer') && motion.system !== 'blumotion') {
    for (const b of drawerBottoms) {
      const [cx, cy, cz] = b.center;
      const [, sy, sz] = b.size;
      const zb = cz - sz / 2 - 12;
      if (motion.system === 'servo-drive') {
        // SERVO-DRIVE: meghajtó a korpusz hátfalánál, a fiók mögött, teljes szélességben a szinkronrúd.
        out.push(<Block key={`sv-${b.id}`} x0={cx - 60} x1={cx + 60} y0={cy - sy / 2 - 8} y1={cy - sy / 2 + 32} z0={zb - 40} z1={zb} mat={HOUSING} />);
        out.push(<Block key={`svr-${b.id}`} x0={t + 4} x1={cab.width - t - 4} y0={cy - sy / 2 + 2} y1={cy - sy / 2 + 10} z0={zb - 24} z1={zb - 16} mat={METAL} />);
      } else {
        // TIP-ON BLUMOTION: a korpuszsín végén lévő egység mindkét oldalon + szinkronrúd.
        for (const s of [-1, 1]) {
          const x = s < 0 ? t + 2 : cab.width - t - 2;
          out.push(<Block key={`tb-${b.id}-${s}`} x0={x - 14} x1={x + 14} y0={cy - sy / 2 - 10} y1={cy - sy / 2 + 16} z0={zb - 80} z1={zb} mat={BLUMOTION_GREY} />);
        }
        out.push(<Block key={`tbr-${b.id}`} x0={t + 16} x1={cab.width - t - 16} y0={cy - sy / 2 - 2} y1={cy - sy / 2 + 6} z0={zb - 50} z1={zb - 42} mat={METAL} />);
      }
    }
  }
  if (motion.system === 'servo-drive' && motion.appliesTo.includes('lift')) {
    for (const f of flaps.filter((p) => p.lift !== 'hf-lower')) {
      const top = f.center[1] + f.size[1] / 2;
      const y = Math.min(cab.height - t - 2, top - 10);
      out.push(<Block key={`sva-${f.id}`} x0={cab.width / 2 - 140} x1={cab.width / 2 + 140} y0={y - 40} y1={y} z0={cab.depth - 140} z1={cab.depth - 60} mat={HOUSING} />);
    }
  }
  return <group>{out}</group>;
}

// ───────────────────────────── REVEGO ─────────────────────────────

/** REVEGO pocket: a két (duo) vagy egy (uno) oldali pocketfal és a felső/alsó vezetősín. */
export function PocketHousings({ cab, pocket, doors, t }: { cab: Cabinet; pocket: PocketSystem; doors: Panel[]; t: number }) {
  if (!doors.length) return null;
  const y0 = Math.min(...doors.map((d) => d.center[1] - d.size[1] / 2));
  const y1 = Math.max(...doors.map((d) => d.center[1] + d.size[1] / 2));
  const yb = Math.max(t, y0);
  const yt = Math.min(cab.height - t, y1);
  const sides = pocket.system === 'duo' ? [-1, 1] : [doors[0].hinge === 'right' ? 1 : -1];
  const zf = cab.depth - 4;
  const zb = 40;
  return (
    <group>
      {sides.map((s) => {
        const xw = s < 0 ? t + pocket.pocketWidth : cab.width - t - pocket.pocketWidth;
        return (
          <group key={s}>
            {/* a pocketfal bútorlap: a geometria rajzolja (szabásjegyzékben is szerepel) */}
            {/* felső és alsó vezetősín a pocketben */}
            {[yt - 14, yb + 2].map((y) => (
              <Block key={y} x0={s < 0 ? t : xw + 8} x1={s < 0 ? xw - 8 : cab.width - t} y0={y} y1={y + 12} z0={zb} z1={zf} mat={DARK} />
            ))}
            {/* függőleges szinkronrúd */}
            <Block x0={s < 0 ? t + 20 : cab.width - t - 26} x1={s < 0 ? t + 26 : cab.width - t - 20} y0={yb + 14} y1={yt - 14} z0={zf - 26} z1={zf - 20} mat={METAL} />
          </group>
        );
      })}
    </group>
  );
}

/**
 * REVEGO ajtó: nyitáskor 90°-ra kinyílik, majd hátracsúszik a pocketbe. A gyerek a front
 * helyi koordinátáiban rajzol (mint a `Door`-nál).
 */
export function PocketDoor({ panel, open, travel, shift = 18, children }: { panel: Panel; open: boolean; travel: number; /** A forgáspont befelé tolása 90° után (a pocket közepéig), mm. */ shift?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const f = useRef(0);
  const [cx, cy, cz] = panel.center;
  const [sx, , sz] = panel.size;
  const right = panel.hinge === 'right';
  const pivot: [number, number, number] = [right ? cx + sx / 2 : cx - sx / 2, cy, cz - sz / 2];
  const offset: [number, number, number] = [right ? -sx / 2 : sx / 2, 0, sz / 2];
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    f.current = THREE.MathUtils.damp(f.current, open ? 1 : 0, 3.5, dt);
    const k = f.current;
    const a = Math.min(1, k * 2);
    const s = Math.max(0, k * 2 - 1);
    const sign = right ? 1 : -1;
    g.rotation.y = sign * (Math.PI / 2) * a;
    // Kinyitás után a forgáspont a pocket felé (befelé és hátra) csúszik.
    g.position.set((pivot[0] - sign * shift * a) * MM, pivot[1] * MM, (pivot[2] - 24 * a - travel * s) * MM);
  });
  return (
    <group ref={ref} position={[pivot[0] * MM, pivot[1] * MM, pivot[2] * MM]}>
      <group position={[offset[0] * MM, offset[1] * MM, offset[2] * MM]}>{children}</group>
    </group>
  );
}

// ───────────────────────────── Tartozékok ─────────────────────────────

/** Egyedi tartozékok 3D-modellje: szekrényfelfüggesztő, CABLOXX, SPACE STEP, korpuszösszekötő. */
export function AccessoryModels({ cab, models, t, open, drawerFronts }: { cab: Cabinet; models: AccessoryModel[]; t: number; open: boolean; drawerFronts: Panel[] }) {
  const set = new Set(models);
  return (
    <group>
      {set.has('hanger') &&
        [t, cab.width - t - 52].map((x) => (
          <group key={x}>
            {/* felfüggesztő ház a felső hátsó sarokban + falsín */}
            <Block x0={x} x1={x + 52} y0={cab.height - t - 60} y1={cab.height - t} z0={0} z1={28} mat={HOUSING} />
            <Block x0={x + 14} x1={x + 38} y0={cab.height - t - 50} y1={cab.height - t - 38} z0={-6} z1={0} mat={METAL} />
          </group>
        ))}
      {set.has('hanger') && <Block x0={t} x1={cab.width - t} y0={cab.height - t - 30} y1={cab.height - t - 12} z0={-14} z1={-6} mat={METAL} />}
      {set.has('cabloxx') && drawerFronts.length > 0 && (
        <group>
          {/* függőleges zárórúd a jobb oldalon, reteszek fiókonként */}
          <Block x0={cab.width - t - 14} x1={cab.width - t - 4} y0={Math.min(...drawerFronts.map((d) => d.center[1] - d.size[1] / 2))} y1={Math.max(...drawerFronts.map((d) => d.center[1] + d.size[1] / 2)) - 20} z0={cab.depth - 60} z1={cab.depth - 48} mat={DARK} />
          {drawerFronts.map((d) => (
            <Block key={d.id} x0={cab.width - t - 30} x1={cab.width - t - 4} y0={d.center[1] - 12} y1={d.center[1] + 12} z0={cab.depth - 70} z1={cab.depth - 40} mat={HOUSING} />
          ))}
        </group>
      )}
      {set.has('space-step') && <SpaceStep cab={cab} open={open} />}
      {set.has('connector') &&
        [cab.height * 0.25, cab.height * 0.75].flatMap((y) =>
          [-1, 1].map((s) => (
            <mesh key={`${y}-${s}`} position={[(s < 0 ? -1 : cab.width + 1) * MM, y * MM, (cab.depth - 37) * MM]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[6 * MM, 6 * MM, 3 * MM, 16]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
          )),
        )}
    </group>
  );
}

/** SPACE STEP: kihúzható fellépő a lábazatban (az ajtók nyitásakor kicsúszik). */
function SpaceStep({ cab, open }: { cab: Cabinet; open: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.position.z = THREE.MathUtils.damp(ref.current.position.z, open ? 0.3 : 0, 6, dt);
  });
  // A lábazat a korpusz alján (0 … plinth), a front síkjától `plinthSetback`-kel hátrébb.
  const ph = cab.plinth > 0 ? cab.plinth : 150;
  const zf = cab.depth - Math.max(0, cab.plinthSetback) - 4;
  const y0 = 8;
  const y1 = Math.max(y0 + 40, ph - 18);
  return (
    <group ref={ref}>
      {/* fellépő doboz és a csúszásgátló bordák a tetején */}
      <Block x0={30} x1={cab.width - 30} y0={y0} y1={y1} z0={zf - 410} z1={zf} mat={{ color: '#4a4f55', metalness: 0.3, roughness: 0.7 }} />
      {Array.from({ length: 5 }, (_, i) => (
        <Block key={i} x0={40} x1={cab.width - 40} y0={y1} y1={y1 + 3} z0={zf - 390 + i * 80} z1={zf - 370 + i * 80} mat={METAL} />
      ))}
    </group>
  );
}
