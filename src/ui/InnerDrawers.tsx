import { useMemo } from 'react';
import { buildCabinet, isZeroProtrusionHinge } from '../model/geometry';
import { effectiveChoice } from '../model/hwChoice';
import { drawerGallery, innerHolderCode } from '../model/drawerGallery';
import type { Cabinet, Construction, Hardware, Zone } from '../model/types';
import { coveringZone, drawerStack, innerDrawerCount, innerKindRaw, innerStackOf, isCoveringFront, isDrawerStack, isInnerFront, isInnerHost, isInnerStack, setInnerDrawers, setInnerKind, zoneName } from '../model/zones';
import { useStore } from '../store';
import { Segmented } from './controls';
import { FrontView } from './FrontView';
import { SEC } from './settingsMap';
import { METAL_FALLBACK, withInnerMetalDefault } from '../model/innerMetal';
export { withInnerMetalDefault };

/**
 * Belső fiók (ajtó mögötti fiók) – a felület elemei:
 * - InnerTopView: felülnézeti magyarázó rajz a pánt oldaláról (pánt, nyitott ajtó, távtartó, fiók);
 * - InnerDrawerCard: a Front fülön, ajtós rekesznél (darabszám, élő elölnézet, felülnézet, tipp);
 * - InnerInfoCard: a belső fiók saját Front fülén (melyik ajtó mögött, fogantyú).
 */

const SWING = new Set(['door-left', 'door-right', 'door-double']);

/** Beugrás nélküli pánt a jelenlegi rögzítési módhoz (csavaros / INSERTA / bepréselős). */
export function zeroHingeFor(hardware: Hardware[], current?: Hardware): Hardware | undefined {
  const zero = hardware.filter((h) => h.category === 'hinge' && isZeroProtrusionHinge(h) && /ráütődő/.test(h.name) && !/félráütődő/.test(h.name));
  const mount = /INSERTA|bepréselős|csavaros/.exec(current?.name ?? '')?.[0];
  return zero.find((h) => mount && h.name.includes(mount)) ?? zero[0];
}

/** A pánt és a távtartó a kiválasztott beállítás szerint (a felülnézethez és a szövegekhez). */
export function innerSpacerInfo(c: Construction, zero: boolean, carcassT: number): { spacer: number; why: string } {
  const d = c.drawer;
  const mode = d.innerSpacer ?? 'auto';
  const t = d.innerSpacerThickness && d.innerSpacerThickness > 0 ? d.innerSpacerThickness : carcassT;
  if (mode === 'none') return { spacer: 0, why: 'Távtartó kikapcsolva: a sín közvetlenül a korpuszoldalon.' };
  if (mode === 'auto' && zero) return { spacer: 0, why: 'Beugrás nélküli pánt: a fiók távtartó nélkül is elfér az ajtó mellett.' };
  return { spacer: t, why: `${t} mm-es távtartó léc a pánt oldalán: a fiók elfér a pánt és a nyitott ajtó mellett.` };
}

/**
 * Felülnézet a pánt oldaláról (az ajtó 90°-ra nyitva): korpuszoldal, pánt, távtartó léc, a belső
 * fiók kávája és elője. Ütközésnél piros jelölés.
 */
export function InnerTopView({ spacer, zero, setback, sideGap, doorT = 19, carcassT = 18 }: { spacer: number; zero: boolean; setback: number; sideGap: number; doorT?: number; carcassT?: number }) {
  const k = 1.6; // px / mm
  const W = 340;
  const X0 = 20; // a korpuszoldal külső síkja
  const sideW = carcassT * k;
  const inner = X0 + sideW; // korpuszoldal belső síkja
  const front = 140; // korpusz elülső éle (y)
  const intrude = zero ? 0 : 5 * k; // ajtóbeugrás 90°-nál
  const hingeW = 13 * k;
  const sp = spacer * k;
  const drawerX = inner + sp + sideGap * k;
  const clash = drawerX < inner + hingeW - 0.5;
  const innerFrontY = front - Math.max(setback * k, 1);
  const doorW = doorT * k;
  return (
    <svg className="inner-top" viewBox={`0 0 ${W} 215`} role="img" aria-label="Felülnézet: pánt, távtartó léc és belső fiók">
      <defs>
        <pattern id="itv-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#e8a37c" strokeWidth="2" />
        </pattern>
      </defs>
      <text x={W / 2} y={12} className="itv-cap" textAnchor="middle">Felülnézet a pánt oldaláról, nyitott ajtóval</text>
      {/* korpuszoldal */}
      <rect x={X0} y={20} width={sideW} height={front - 20} className="itv-side" />
      <text x={X0 + sideW / 2} y={60} className="itv-lbl" textAnchor="middle" transform={`rotate(-90 ${X0 + sideW / 2} 60)`}>korpuszoldal</text>
      {/* távtartó léc */}
      {sp > 0 && (
        <>
          <rect x={inner} y={26} width={sp} height={innerFrontY - 26} className="itv-spacer" fill="url(#itv-hatch)" />
          <text x={inner + sp / 2} y={62} className="itv-lbl acc" textAnchor="middle" transform={`rotate(-90 ${inner + sp / 2} 62)`}>távtartó {spacer} mm</text>
        </>
      )}
      {/* belső fiók: káva + elő */}
      <rect x={drawerX} y={30} width={W - 10 - drawerX} height={innerFrontY - 30 - 5} className={`itv-drawer ${clash ? 'clash' : ''}`} />
      <rect x={drawerX} y={innerFrontY - 5} width={W - 10 - drawerX} height={5} className={`itv-ifront ${clash ? 'clash' : ''}`} />
      <text x={(drawerX + W - 10) / 2} y={70} className="itv-lbl big" textAnchor="middle">belső fiók</text>
      <text x={drawerX + 6} y={innerFrontY - 12} className={`itv-lbl ${clash ? 'bad' : 'ok'}`}>{clash ? 'ütközik a pánttal!' : 'elfér a pánt mellett ✓'}</text>
      {setback > 0 && <text x={W - 14} y={innerFrontY - 12} className="itv-lbl" textAnchor="end">elő {setback} mm-rel beljebb</text>}
      {/* pánt (kar + szerelőtalp) a korpuszoldalon, elöl */}
      <rect x={inner} y={front - 34} width={hingeW} height={30} rx={3} className="itv-hinge" />
      {/* korpusz elülső éle */}
      <line x1={X0} x2={W - 10} y1={front} y2={front} className="itv-edge" />
      <text x={W - 10} y={front + 12} className="itv-lbl" textAnchor="end">korpusz elülső éle</text>
      {/* nyitott ajtó (90°): a pánt oldalán előre áll */}
      <rect x={X0 - 2 + intrude} y={front + 2} width={doorW} height={66} className="itv-door" />
      {/* feliratok vezetővonallal */}
      <path d={`M${inner + hingeW} ${front - 19} L${118} ${front + 26}`} className="itv-lead" />
      <text x={121} y={front + 29} className="itv-lbl">pánt</text>
      <path d={`M${X0 - 2 + intrude + doorW} ${front + 48} L${118} ${front + 48}`} className="itv-lead" />
      <text x={121} y={front + 51} className="itv-lbl">nyitott ajtó{zero ? ' (beugrás nélküli pánt)' : ''}</text>
      {/* kihúzás iránya */}
      <path d={`M${W - 60} ${front + 22} v34 m-5 -8 l5 8 l5 -8`} className="itv-arrow" />
      <text x={W - 50} y={front + 46} className="itv-lbl acc">kihúzás</text>
    </svg>
  );
}

/** A szekrény elölnézete (ajtó + szaggatottan a mögötte lévő belső fiókok). */
function MiniFront({ cab }: { cab: Cabinet }) {
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  return (
    <div className="inner-front-mini">
      <FrontView geo={geo} pad={30} />
    </div>
  );
}

/** A beállítás magyarázó felülnézete a szekrény adataival. */
export function InnerTopFor({ cab, doorZoneId }: { cab: Cabinet; doorZoneId?: string | null }) {
  const materials = useStore((s) => s.materials);
  const hardware = useStore((s) => s.hardware);
  const t = materials.find((m) => m.id === cab.materials.carcass)?.thickness ?? 18;
  const tf = materials.find((m) => m.id === cab.materials.front)?.thickness ?? 19;
  const hid = effectiveChoice(cab, doorZoneId ?? undefined).hinge;
  const zero = isZeroProtrusionHinge(hardware.find((h) => h.id === hid));
  const info = innerSpacerInfo(cab.construction, zero, t);
  const d = cab.construction.drawer;
  return (
    <>
      <InnerTopView spacer={info.spacer} zero={zero} setback={d.innerSetback ?? 3} sideGap={d.innerSideGap ?? 2} doorT={tf} carcassT={t} />
      <p className="muted small">{info.why}</p>
    </>
  );
}

/**
 * Több fiókos rekesz (fiókoszlop) Front fülén: melyik fiók mögé kerüljön belső fiók. A választott
 * fiók elője marad, a doboza alacsonyabb lesz, fölötte a front mögött a belső fiók.
 */
export function DrawerGroupInnerCard({ cab, zone }: { cab: Cabinet; zone: Zone }) {
  const updateZone = useStore((s) => s.updateZone);
  const selectZone = useStore((s) => s.selectZone);
  const hardware = useStore((s) => s.hardware);
  const stack = isDrawerStack(zone) ? zone : drawerStack(zone, Math.max(1, zone.front.count), false);
  const kids = stack.split?.children ?? [];
  if (kids.length < 2) return null;
  const pick = (idx: number) => {
    const target = kids[idx];
    const next: Zone = { ...stack, split: { ...stack.split!, children: kids.map((c, i) => (i === idx ? setInnerDrawers(c, 1, 150) : c)) } };
    const withMetal = withInnerMetalDefault(cab, hardware, next);
    updateZone(cab.id, zone.id, () => withMetal, 'Belső fiók a fiók mögé');
    selectZone(cab.id, target.id);
  };
  return (
    <div className="inner-card">
      <div className="inner-card-head">
        <b>Belső fiók egy fiókelő mögé</b>
        <span className="muted small">Válaszd ki, melyik fiók mögé kerüljön. A fiókelő mérete marad, a fiók doboza alacsonyabb lesz, fölötte a front mögött belső fiók.</span>
      </div>
      <div className="inner-count">
        {kids
          .map((c, i) => ({ c, i }))
          .reverse()
          .map(({ c, i }, vi) => {
            const has = isInnerHost(c);
            return (
              <button key={c.id} className={`inner-chip wide ${has ? 'on' : ''}`} onClick={() => (has ? selectZone(cab.id, c.id) : pick(i))} title={has ? 'Már van mögötte belső fiók – kattints a beállításához' : undefined}>
                <svg viewBox="0 0 30 40" aria-hidden>
                  {kids.map((_, j) => {
                    const vj = kids.length - 1 - j;
                    const hh = 38 / kids.length;
                    return <rect key={j} x="1" y={1 + vj * hh} width="28" height={hh - 1.5} rx="1.5" className="ic-door" />;
                  })}
                  <rect x="6" y={1 + (kids.length - 1 - i) * (38 / kids.length) + 3} width="18" height={Math.max(3, 38 / kids.length / 2 - 3)} className="ic-x-inner" />
                </svg>
                <span>{vi + 1}. fiók {vi === 0 ? '(felső)' : vi === kids.length - 1 ? '(alsó)' : ''}</span>
              </button>
            );
          })}
      </div>
    </div>
  );
}

/**
 * Ajtós rekesz Front fülén: belső fiókok az ajtó mögé. A darabszám választásával a rekesz alja
 * belső fiókos rész lesz (az ajtó megmarad), 0-val a belső fiókok megszűnnek.
 */
export function InnerDrawerCard({ cab, zone }: { cab: Cabinet; zone: Zone }) {
  const hardware = useStore((s) => s.hardware);
  const materials = useStore((s) => s.materials);
  const updateZone = useStore((s) => s.updateZone);
  const updateZoneFront = useStore((s) => s.updateZoneFront);
  const selectZone = useStore((s) => s.selectZone);
  const geo = useMemo(() => buildCabinet(cab, materials, hardware), [cab, materials, hardware]);
  const box = geo.zones.find((z) => z.zoneId === zone.id);
  const own = isCoveringFront(zone.front);
  const drawerHost = own && zone.front.type === 'drawers';
  const n = own ? innerDrawerCount(zone) : isInnerStack(zone) ? innerDrawerCount(zone) : 0;
  const h = box ? box.y1 - box.y0 : 0;
  // Fiókonként legfeljebb 180 mm, a maradék tér legalább 120 mm (polcnak).
  // Fiókelő mögött: a külső fiók dobozának legalább ~110 mm marad alul, belső fiókonként max. 150 mm.
  const reserve = drawerHost ? 110 : own ? 120 : 0;
  const cap = drawerHost ? 150 : 180;
  const per = (k: number) => Math.max(90, Math.min(cap, Math.floor((h - reserve) / Math.max(1, k))));
  const fits = (k: number) => k === 0 || per(k) * k <= h - (drawerHost ? 100 : own ? 60 : 0);
  const setCount = (k: number) => {
    if (own) updateZone(cab.id, zone.id, (z) => withInnerMetalDefault(cab, hardware, setInnerDrawers(z, k, per(k))), 'Belső fiókok');
    else if (k === 0) updateZoneFront(cab.id, zone.id, (z) => ({ ...z, split: undefined, front: { type: 'none', count: 0 } }), 'Belső fiókok');
    else updateZoneFront(cab.id, zone.id, (z) => withInnerMetalDefault(cab, hardware, drawerStack(isInnerStack(z) ? z : { ...z, split: undefined }, k, true)), 'Belső fiókok');
  };
  const swing = SWING.has(zone.front.type) || (!own && !!coveringZone(cab.root, zone.id) && SWING.has(coveringZone(cab.root, zone.id)!.front.type));
  const doorZoneId = own ? zone.id : coveringZone(cab.root, zone.id)?.id;
  const hid = effectiveChoice(cab, doorZoneId).hinge;
  const curHinge = hardware.find((x) => x.id === hid);
  const zero = isZeroProtrusionHinge(curHinge);
  const zeroPick = !zero && swing && doorZoneId ? zeroHingeFor(hardware, curHinge) : undefined;
  const innerStack = own && zone.split?.children.find((c) => isInnerStack(c));
  return (
    <div className="inner-card">
      <div className="inner-card-head">
        <b>Belső fiókok {own ? (drawerHost ? 'a fiókelő mögött' : 'az ajtó mögött') : 'ebben a részben'}</b>
        <span className="muted small">
          {drawerHost
            ? 'A fiókelő mérete marad; a külső fiók doboza alul, fölötte a front mögött belső fiók. Nyitáskor előbb a nagy fiók jön ki, aztán a belső.'
            : own
              ? 'Az ajtó megmarad, mögötte a korpuszon belül fiókok.'
              : 'A fiók elője a korpusz elülső éle mögött van, a közös ajtó takarja.'}
        </span>
      </div>
      <div className="inner-count" role="radiogroup" aria-label="Belső fiókok száma">
        {[0, 1, 2, 3, 4].map((k) => (
          <button key={k} className={`inner-chip ${n === k ? 'on' : ''}`} disabled={!fits(k)} title={fits(k) ? undefined : 'Ennyi belső fiók nem fér el ebben a rekeszben'} onClick={() => setCount(k)}>
            <svg viewBox="0 0 30 40" aria-hidden>
              <rect x="1" y="1" width="28" height="38" rx="2" className="ic-door" />
              {k === 0 ? (
                <path d="M9 14 l12 12 M21 14 l-12 12" className="ic-x" />
              ) : (
                Array.from({ length: k }, (_, i) => <rect key={i} x="5" y={34 - (i + 1) * (26 / 4) + 1} width="20" height={26 / 4 - 2} className="ic-drawer" />)
              )}
            </svg>
            <span>{k === 0 ? 'Nincs' : `${k} db`}</span>
          </button>
        ))}
      </div>
      {n > 0 && (
        <>
          <MiniFront cab={cab} />
          <InnerKindPicker cab={cab} zone={zone} />
          {innerStack && (
            <button className="link-btn" onClick={() => selectZone(cab.id, innerStack.id)}>
              Belső fiókok magassága, vasalata →
            </button>
          )}
          {swing && <InnerTopFor cab={cab} doorZoneId={doorZoneId} />}
          {zeroPick && doorZoneId && (
            <div className="inner-tip">
              <b>Tipp:</b> beugrás nélküli pánttal ({zeroPick.code}) nem kell távtartó léc, és szélesebb lehet a fiók.
              <button
                className="btn ghost small"
                onClick={() => updateZone(cab.id, doorZoneId, (z) => ({ ...z, hardware: { ...z.hardware, hinge: zeroPick.id } }), 'Beugrás nélküli pánt')}
              >
                Ennél az ajtónál átállítom
              </button>
            </div>
          )}
          <p className="muted small">
            Távtartó, behúzás, hézag:{' '}
            <button className="link-btn" onClick={() => useStore.getState().focusSection(SEC.build)}>
              {SEC.build} › Belső fiók
            </button>
          </p>
        </>
      )}
    </div>
  );
}

/** A belső fiók elejének tényleges fajtája (alapból gyári fém, ha a fiókrendszernek van). */
export function effectiveInnerKind(cab: Cabinet, hardware: Hardware[], zone: Zone): 'wood' | 'metal' {
  const raw = innerKindRaw(zone);
  if (raw) return raw;
  const leaf = firstInnerLeaf(zone);
  const h = leaf ? hardware.find((x) => x.id === effectiveChoice(cab, leaf.id).slide) : undefined;
  return h?.drawer?.kind === 'box' && h.drawer.innerMetal ? 'metal' : 'wood';
}

/** Ha a fiókrendszernek nincs fém belső előlapja, erre vált a belső fiók (gyári fém az alap). */

/** A magasság betűjele a névből (M, K, C, D…). */
/** A káva (és a magasító) teteje mm-ben. */
function topOf(h: Hardware): number {
  return Math.max(h.drawer?.sideHeight ?? 0, drawerGallery(h.drawer)?.height ?? 0);
}

function heightLetter(h: Hardware): string {
  return / ([NMKCDFH](?:-K)?)\b/.exec(h.name.replace(/^Blum /, ''))?.[1] ?? h.name;
}

/** Az első belső fiók rekesze a zónán belül (a fiókrendszer ehhez tartozik). */
function firstInnerLeaf(z: Zone): Zone | null {
  if (!z.split) return isInnerFront(z.front) ? z : null;
  for (const c of z.split.children) {
    const f = firstInnerLeaf(c);
    if (f) return f;
  }
  return null;
}

/**
 * A belső fiók elejének fajtája képpel: lapból (bútorlap) vagy a fiókrendszer gyári fém belső
 * előlapja (Blum „Előlap nút nélkül” + előlaptartó). Csak fém kávás Blum doboznál választható.
 */
export function InnerKindPicker({ cab, zone }: { cab: Cabinet; zone: Zone }) {
  const hardware = useStore((s) => s.hardware);
  const updateZone = useStore((s) => s.updateZone);
  const leaf = firstInnerLeaf(zone);
  if (!leaf) return null;
  const sysHw = hardware.find((h) => h.id === effectiveChoice(cab, leaf.id).slide);
  const im = sysHw?.drawer?.kind === 'box' ? sysHw.drawer.innerMetal : undefined;
  const raw = innerKindRaw(zone);
  // Alapból gyári fém, ha a fiókrendszernek van; különben (és kifejezett választásnál) lapból.
  const kind: 'wood' | 'metal' = raw === 'wood' ? 'wood' : raw === 'metal' || im ? 'metal' : 'wood';
  // Ha a mostani fiókrendszernek nincs fém belső előlapja, a belső fiókok LEGRABOX M-re váltanak
  // (csak a belső fiókos rész vasalata: a külső fiók és az ajtó nem változik).
  const fallback = im ? undefined : hardware.find((h) => h.id === METAL_FALLBACK);
  const stackZ = innerStackOf(zone) ?? zone;
  const set = (k: 'wood' | 'metal') => {
    updateZone(cab.id, zone.id, (z) => setInnerKind(z, k), k === 'metal' ? 'Fém belső előlap' : 'Belső elő lapból');
    if (k === 'metal' && fallback) updateZone(cab.id, stackZ.id, (z) => ({ ...z, hardware: { ...z.hardware, slide: fallback.id } }), 'Fém belső előlap');
  };
  // Kávamagasság: a rendszer azon változatai, amelyekhez a katalógusban van fém belső előlap és előlaptartó.
  const family = sysHw?.drawer?.system;
  const free = !!sysHw?.name.includes(' free ');
  const variants = kind === 'metal' && im && family
    ? hardware
        .filter((h) => h.drawer?.kind === 'box' && h.drawer.system === family && !!h.drawer.innerMetal && !h.orphan && (family !== 'legrabox' || h.name.includes(' free ') === free))
        .sort((a, b) => topOf(a) - topOf(b) || (drawerGallery(a.drawer) ? 1 : 0) - (drawerGallery(b.drawer) ? 1 : 0))
    : [];
  const setHeight = (id: string) => updateZone(cab.id, stackZ.id, (z) => ({ ...z, hardware: { ...z.hardware, slide: id } }), 'Belső fiók kávamagassága');
  const sysName = sysHw ? sysHw.name.replace(/^Blum /, '').replace(/ \(káva[^)]*\)/, '') : 'nincs fiókrendszer';
  return (
    <div className="inner-kind">
      <span className="inner-kind-title">A belső fiók eleje</span>
      <div className="inner-kind-row" role="radiogroup" aria-label="A belső fiók eleje">
        <button className={`inner-kind-opt ${kind === 'wood' ? 'on' : ''}`} onClick={() => set('wood')} role="radio" aria-checked={kind === 'wood'}>
          <svg viewBox="0 0 120 56" aria-hidden>
            <rect x="8" y="22" width="104" height="30" rx="2" className="ik-box" />
            <rect x="4" y="12" width="112" height="40" rx="2" className="ik-wood" />
            <path d="M14 22 q20 -4 40 0 t44 0 M14 34 q24 -5 46 0 t40 0 M14 44 q20 -3 42 0 t42 0" className="ik-grain" />
          </svg>
          <b>Lapból</b>
          <span>bútorlap elő, élzárva – a szabáslistában</span>
        </button>
        <button
          className={`inner-kind-opt ${kind === 'metal' ? 'on' : ''}`}
          onClick={() => set('metal')}
          disabled={!im && !fallback && kind !== 'metal'}
          role="radio"
          aria-checked={kind === 'metal'}
          title={im ? undefined : 'Csak fém kávás Blum fióknál van (LEGRABOX, MERIVOBOX, TANDEMBOX antaro M/K/C/D)'}
        >
          <svg viewBox="0 0 120 56" aria-hidden>
            <rect x="8" y="22" width="104" height="30" rx="2" className="ik-box" />
            <rect x="4" y="20" width="14" height="32" rx="2" className="ik-holder" />
            <rect x="102" y="20" width="14" height="32" rx="2" className="ik-holder" />
            <rect x="18" y="20" width="84" height="32" className="ik-metal" />
            <path d="M18 24 h84" className="ik-shine" />
          </svg>
          <b>Gyári fém (Blum)</b>
          <span>{im ? `${im.code} + előlaptartó – nem kell vágni, élzárni` : fallback ? 'a belső fiókok LEGRABOX M fiókra váltanak' : 'ehhez a fiókrendszerhez nincs'}</span>
        </button>
      </div>
      {variants.length > 1 && (
        <div className="inner-heights">
          <span className="inner-kind-title">Kávamagasság (amihez van fém előlaptartó)</span>
          <div className="inner-height-row">
            {variants.map((v) => {
              const d = v.drawer!;
              const gal = drawerGallery(d);
              const sh = d.sideHeight ?? 80;
              const top = Math.max(sh, gal?.height ?? 0);
              const k = 40 / 260;
              const on = v.id === sysHw?.id;
              const holder = innerHolderCode(d);
              return (
                <button key={v.id} className={`inner-height ${on ? 'on' : ''}`} onClick={() => setHeight(v.id)} title={`${v.name} – előlaptartó ${holder}`}>
                  <svg viewBox="0 0 40 46" aria-hidden>
                    <rect x="6" y={44 - sh * k} width="28" height={sh * k} rx="1.5" className="ih-side" />
                    {gal?.kind === 'rail' && <line x1="6" x2="34" y1={44 - top * k} y2={44 - top * k} className="ih-rail" />}
                    {gal?.kind === 'panel' && <rect x="8" y={44 - top * k} width="24" height={(top - sh) * k} className="ih-glass" />}
                    <rect x="4" y={44 - (d.innerMetal!.py[1] - d.innerMetal!.py[0]) * k} width="32" height={(d.innerMetal!.py[1] - d.innerMetal!.py[0]) * k} className="ih-front" />
                  </svg>
                  <b>{heightLetter(v)}{gal?.kind === 'rail' ? ' + korlát' : gal?.kind === 'panel' ? ' + magasító' : ''}</b>
                  <small>{Math.round(top)} mm</small>
                  <small className="muted">{holder}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {kind === 'metal' && im && (
        <p className="muted small">
          {sysName}: „Előlap nút nélkül” {im.code} ({im.stock} mm-es szál, méretre vágva: LW − {im.deduct} mm) és fiókonként 1 előlaptartó készlet. A vasalatlistában szerepel, a szabáslistában nem. Fogantyú nem kerül rá.
        </p>
      )}
      {kind === 'metal' && !im && <p className="warn-tag">A mostani fiókrendszerhez ({sysName}) nincs gyári fém belső előlap: lapból készül.</p>}
    </div>
  );
}

/** A belső fiók (vagy belső fiókoszlop) saját Front fülén: mi takarja, kap-e fogantyút. */
export function InnerInfoCard({ cab, zone, onHandle }: { cab: Cabinet; zone: Zone; onHandle: (v: boolean) => void }) {
  const hardware = useStore((s) => s.hardware);
  const cover = coveringZone(cab.root, zone.id);
  const first = zone.split ? zone.split.children[0] : zone;
  const handle = !!first.front.innerHandle;
  return (
    <div className="inner-card">
      <div className="inner-card-head">
        <b>Belső fiók</b>
        {cover ? (
          <span className="muted small">A(z) „{zoneName(cab.root, cover.id)}” frontja takarja; nyitáskor előbb az ajtó nyílik, aztán a fiók.</span>
        ) : (
          <span className="warn-tag">Nincs előtte ajtó: a belső fiók szabadon látszik. Tegyél ajtót a szülő rekeszre, vagy válassz sima fiókot.</span>
        )}
      </div>
      <InnerKindPicker cab={cab} zone={zone} />
      {effectiveInnerKind(cab, hardware, zone) !== 'metal' && <div className="inline-field">
        <span>Fogantyú a belső elején</span>
        <Segmented<'no' | 'yes'>
          value={handle ? 'yes' : 'no'}
          onChange={(v) => onHandle(v === 'yes')}
          options={[
            { value: 'no', label: 'Nincs (alul nyúlva)' },
            { value: 'yes', label: 'Van' },
          ]}
        />
      </div>}
      {cover && SWING.has(cover.front.type) && <InnerTopFor cab={cab} doorZoneId={cover.id} />}
    </div>
  );
}
