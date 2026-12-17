import { useMemo, useState, type ReactNode } from 'react';
import { cloneConstruction, DEFAULT_CONSTRUCTION, newCabinet, newZone, sameConstruction, uid } from '../model/defaults';
import type { Cabinet, Construction, PanelRole, RuleSet, Zone } from '../model/types';
import { setInnerDrawers } from '../model/zones';
import { InnerTopView } from './InnerDrawers';
import { Preview } from '../three/Preview';
import { useStore, type ViewPreset } from '../store';
import { NumberField, SelectField, SubTabs } from './controls';
import { Icon } from './icons';

/**
 * Rész szabályok (Polyboard: Szabályok → Rész szabályok). Mindegyikhez tartozik egy
 * kiemelés: az előnézetben azok a lapok világítanak, amikre a szabály hat.
 */
export type RulePart = 'carcass' | 'back' | 'interior' | 'fronts' | 'drawer' | 'inner' | 'edges';

export const RULE_PARTS: { key: RulePart; label: string; hint: string; roles: PanelRole[]; hideFronts?: boolean; view?: ViewPreset }[] = [
  { key: 'carcass', label: 'Szekrény korpusz', hint: 'tető, fenék, lábazat: közé, alá, ráfekvő', roles: ['side', 'top', 'bottom', 'rail', 'plinth'], hideFronts: true },
  { key: 'back', label: 'Hátlap', hint: 'ráfekvő, horonyba vagy befelé tolva', roles: ['back'], hideFronts: true, view: 'iso-left' },
  { key: 'interior', label: 'Polcok és osztóelemek', hint: 'visszaállás a front síkjától', roles: ['shelf', 'fixed-shelf', 'divider'], hideFronts: true },
  { key: 'fronts', label: 'Ajtók és hézagok', hint: 'ráütődő / közézáródó, hézagok', roles: ['door', 'drawer-front'] },
  { key: 'drawer', label: 'Fiókok', hint: 'fiókdoboz a zónához képest', roles: ['drawer-side', 'drawer-back', 'drawer-front-inner', 'drawer-bottom'], hideFronts: true },
  { key: 'inner', label: 'Belső fiók', hint: 'ajtó mögötti fiók: behúzás, távtartó a pánt mellett', roles: ['drawer-front', 'spacer'], hideFronts: true, view: 'front' },
  { key: 'edges', label: 'Élzárási stílus', hint: 'mely élek kapnak élzárót', roles: ['side', 'top', 'bottom', 'fixed-shelf', 'divider', 'shelf'], hideFronts: true },
];

/** Mintaszekrény a szabályok szemléltetéséhez: bal oldalt fiókok, jobb oldalt polcok fix polccal és ajtóval. */
export function sampleCabinet(c: Construction, base?: Cabinet): Cabinet {
  const drawers = { ...newZone(), front: { type: 'drawers' as const, count: 3 } };
  // Az alsó ajtó mögött egy belső fiók (a „Belső fiók” szabályhoz).
  const lower = setInnerDrawers({ ...newZone(), shelves: 1, front: { type: 'door-right' as const, count: 0 } }, 1, 150);
  const upper = { ...newZone(), shelves: 0, front: { type: 'door-right' as const, count: 0 } };
  const right = { ...newZone(), split: { dir: 'h' as const, children: [lower, upper], sizes: [null, null] } };
  return newCabinet({
    id: 'sample',
    width: 900,
    height: 860,
    depth: 560,
    plinth: 100,
    ...(base ? { materials: base.materials } : {}),
    construction: c,
    root: { ...newZone(), split: { dir: 'v', children: [drawers, right], sizes: [null, null] } },
  });
}

/** A beállítás szöveges magyarázata az előnézet alá. */
function explain(part: RulePart, c: Construction): string {
  switch (part) {
    case 'carcass':
      return [
        c.topType === 'rails' ? 'Tető helyett két merevítőléc (munkalap alá).' : c.topJoint === 'over' ? 'A tető az oldalakon fekszik, végigfut.' : 'A tető az oldalak között van, az oldalak futnak végig.',
        c.bottomJoint === 'under' ? 'Az oldalak a fenékre állnak.' : 'A fenék az oldalak között van.',
        c.plinthType === 'none'
          ? 'Nincs láb és lábazat: az oldalak és a front a padlóig érnek, a korpusz közvetlenül a padlón áll.'
          : c.plinthType === 'legs'
            ? 'A korpusz lábakon áll, lábazati takaró nincs; az oldalak csak a láb magasságáig érnek le.'
            : c.plinthType === 'separate'
            ? 'A korpusz lábakon áll, elöl lábazati takaró.'
            : 'Az oldalak a padlóig érnek, közöttük a lábazati lap.',
      ].join(' ');
    case 'back':
      return c.back === 'overlay'
        ? 'A hátlap a korpusz hátuljára kerül, teljes méretben.'
        : c.back === 'groove'
          ? `A hátlap ${c.backInset} mm-re a hátsó éltől, ${c.grooveDepth} mm mély horonyba csúszik.`
          : `A hátlap ${c.backInset} mm-rel beljebb, a belső méretre szabva, csavarozva.`;
    case 'interior':
      return `Az állítható polcok ${c.setbacks.shelf} mm-rel, a fix polcok és válaszfalak ${c.setbacks.fixed} mm-rel maradnak a front síkja mögött.`;
    case 'fronts':
      return `${c.frontMount === 'inset' ? 'Közézáródó: a frontok a korpusz nyílásába kerülnek.' : 'Ráütődő: a frontok a korpusz elé kerülnek és takarják az éleket.'} Hézag felül ${c.gaps.top}, alul ${c.gaps.bottom}, oldalt ${c.gaps.sides}, frontok között ${c.gaps.between} mm.`;
    case 'drawer': {
      const d = c.drawer;
      const top = d.topRef === 'height' ? `${d.height} mm magas` : `a fiók helyének tetejétől ${d.topGap} mm-re ér${d.maxHeight ? ` (legfeljebb ${d.maxHeight} mm)` : ''}`;
      const back = d.backRef === 'auto' ? 'a mélység a csúszóhosszra kerekítve (50 mm-es lépés)' : d.backRef === 'zone' ? `a zóna hátuljától ${d.backGap} mm-re ér` : `${d.depth} mm mély`;
      return `A fiókdoboz oldalanként ${d.sideGap} mm-rel keskenyebb (csúszó), alul ${d.bottomGap} mm hézaggal, ${top}; ${back}.`;
    }
    case 'inner': {
      const d = c.drawer;
      const sp = d.innerSpacer ?? 'auto';
      const spt = d.innerSpacerThickness ? `${d.innerSpacerThickness} mm-es` : 'korpuszvastag';
      const spText =
        sp === 'none'
          ? 'Távtartó nincs.'
          : sp === 'both'
            ? `Mindkét oldalon ${spt} távtartó léc.`
            : sp === 'hinge'
              ? `A pánt oldalán ${spt} távtartó léc.`
              : `A pánt oldalán ${spt} távtartó léc (beugrás nélküli pántnál nem kell).`;
      return `A belső fiók elője ${d.innerSetback ?? 3} mm-rel a korpusz elülső éle mögött, oldalanként ${d.innerSideGap ?? 2} mm hézaggal. ${spText} A pántok automatikusan kikerülik a belső fiókok sínjét.`;
    }
    case 'edges':
      return c.carcassEdges === 'all' ? 'A korpuszlapok minden élét élzáró fedi.' : 'A korpuszlapoknak csak az elülső (látható) éle kap élzárót.';
  }
}

/** Élő előnézet egy szabályhoz: a mintaszekrény (vagy a valódi szekrény) a szabály lapjait kiemelve. */
export function RulePreview({ value, part, cab, height = 260 }: { value: Construction; part: RulePart; cab?: Cabinet; height?: number }) {
  const materials = useStore((s) => s.materials);
  const info = RULE_PARTS.find((p) => p.key === part)!;
  const sample = useMemo(() => (cab ? { ...cab, x: 0, y: 0, z: 0, rotation: 0, construction: value } : sampleCabinet(value)), [cab, value]);
  return (
    <figure className="rule-preview">
      <div className="rp-canvas" style={{ height }}>
        <Preview cabinets={[sample]} materials={materials} view={info.view ?? 'iso'} highlight={info.roles} hideFronts={info.hideFronts} />
        <span className="rp-tag">{info.label}</span>
      </div>
      <figcaption>{explain(part, value)}</figcaption>
    </figure>
  );
}

function Group({ part, focus, title, children }: { part: RulePart; focus?: (p: RulePart) => void; title?: string; children: ReactNode }) {
  return (
    <div className="con-group" onPointerDown={() => focus?.(part)} onFocusCapture={() => focus?.(part)}>
      {title && <span className="con-title">{title}</span>}
      {children}
    </div>
  );
}

/** Szerkezeti szabályok szerkesztője. `only` esetén csak egy rész szabályt mutat (a Szabályok ablakban). */
/** Mi van a szekrényben: ami nincs benne, annak a beállítása nem jelenik meg (pl. tolóajtó átfedés ajtónál). */
export interface CabFeatures {
  doors: boolean;
  sliding: boolean;
  drawers: boolean;
  /** Van belső (ajtó mögötti) fiók. */
  innerDrawers: boolean;
  shelves: boolean;
  fixed: boolean;
  /** A hátlap anyagának saját vastagsága (mm). */
  backMatT: number;
  hasBack: boolean;
}

export function cabFeatures(cab: Cabinet, backMatT: number): CabFeatures {
  const f: CabFeatures = { doors: false, sliding: false, drawers: false, innerDrawers: false, shelves: false, fixed: false, backMatT, hasBack: cab.parts.back };
  const walk = (z: Zone) => {
    const t = z.front.type;
    if (t.startsWith('door') || t === 'flap') f.doors = true;
    if (t === 'sliding') f.sliding = true;
    if (t === 'drawers') f.drawers = true;
    if (t === 'drawers' && z.front.inner) f.innerDrawers = true;
    if (z.shelves > 0) f.shelves = true;
    if (z.split && z.split.divider !== false) f.fixed = true;
    z.split?.children.forEach(walk);
  };
  walk(cab.root);
  return f;
}

const BACK_THICKNESSES = [3, 4, 6, 8, 10, 12, 16, 18];

export function ConstructionEditor({ value, onChange, only, hide, onFocusPart, ctx }: { value: Construction; onChange: (c: Construction) => void; only?: RulePart; hide?: RulePart[]; onFocusPart?: (p: RulePart) => void; ctx?: CabFeatures }) {
  const set = (patch: Partial<Construction>) => onChange({ ...value, ...patch });
  const gap = (k: keyof Construction['gaps'], v: number) => onChange({ ...value, gaps: { ...value.gaps, [k]: v } });
  const dr = (patch: Partial<Construction['drawer']>) => onChange({ ...value, drawer: { ...value.drawer, ...patch } });
  const show = (p: RulePart) => (!only || only === p) && !hide?.includes(p);
  const titled = !only;
  return (
    <div className="construction">
      {show('carcass') && (
        <Group part="carcass" focus={onFocusPart} title={titled ? 'Szekrény korpusz' : undefined}>
          <SelectField
            label="Tető"
            value={`${value.topType}:${value.topJoint}`}
            options={[
              { value: 'panel:between', label: 'Teljes tető az oldalak között' },
              { value: 'panel:over', label: 'Teljes tető az oldalakon (felfekvő)' },
              { value: 'rails:between', label: 'Merevítőlécek az oldalak között' },
              { value: 'rails:over', label: 'Merevítőlécek az oldalakon' },
            ]}
            onChange={(v) => {
              const [topType, topJoint] = v.split(':') as [Construction['topType'], Construction['topJoint']];
              set({ topType, topJoint });
            }}
          />
          {value.topType === 'rails' && <NumberField label="Merevítőléc szélessége" value={value.railWidth} min={40} max={200} onChange={(v) => set({ railWidth: v! })} />}
          <SelectField
            label="Fenék"
            value={value.bottomJoint}
            options={[
              { value: 'between', label: 'Az oldalak között' },
              { value: 'under', label: 'Az oldalak alatt (az oldalak ráállnak)' },
            ]}
            onChange={(bottomJoint) => set({ bottomJoint })}
          />
          <span className="field-label">Lábazat</span>
          <div className="choice-cards plinth">
            {(
              [
                ['sides', 'Padlóig érő oldalak', 'közöttük lábazati lap'],
                ['separate', 'Lábak + takaró', 'elöl lábazati takaró'],
                ['legs', 'Csak lábak', 'takaró nélkül'],
                ['none', 'Láb nélkül', 'korpusz a padlón'],
              ] as const
            ).map(([v, l, h]) => (
              <button key={v} className={value.plinthType === v ? 'on' : ''} onClick={() => set({ plinthType: v })}>
                <PlinthIcon kind={v} />
                <b>{l}</b>
                <small>{h}</small>
              </button>
            ))}
          </div>
          {value.plinthType === 'none' ? (
            <p className="muted small">Nincs láb és lábazat: az oldalak és a front a padlóig érnek, mint egy felső szekrénynél. A lábazat magassága ilyenkor nem számít.</p>
          ) : value.plinthType !== 'sides' ? (
            <p className="muted small">A láb (lábazat) magassága levonódik a korpusz magasságából: a teljes magasság marad, az oldalak csak a láb tetejéig érnek le.</p>
          ) : null}
        </Group>
      )}

      {show('back') && (
        <Group part="back" focus={onFocusPart} title={titled ? 'Hátlap' : undefined}>
          <div className="choice-cards">
            {(
              [
                ['overlay', 'Ráfekvő', 'hátulra szegelve'],
                ['groove', 'Horonyba', 'nútba tolva'],
                ['inset', 'Befelé tolva', 'csavarozva'],
              ] as const
            ).map(([v, l, h]) => (
              <button key={v} className={value.back === v ? 'on' : ''} onClick={() => set({ back: v })}>
                <BackIcon kind={v} />
                <b>{l}</b>
                <small>{h}</small>
              </button>
            ))}
          </div>
          {value.back !== 'overlay' && (
            <div className="grid2">
              <NumberField label="Hátsó éltől" value={value.backInset} min={0} max={100} onChange={(v) => set({ backInset: v! })} />
              {value.back === 'groove' && <NumberField label="Horonymélység" value={value.grooveDepth} min={3} max={15} onChange={(v) => set({ grooveDepth: v! })} />}
            </div>
          )}
          <span className="field-label">Hátlap vastagsága</span>
          <div className="thick-chips">
            <button className={!value.backThickness ? 'on' : ''} onClick={() => set({ backThickness: undefined })} title="A kiválasztott hátlap-anyag saját vastagsága">
              Anyag szerint{ctx ? ` (${ctx.backMatT} mm)` : ''}
            </button>
            {BACK_THICKNESSES.map((t) => (
              <button key={t} className={value.backThickness === t ? 'on' : ''} onClick={() => set({ backThickness: t })}>
                {t} mm
              </button>
            ))}
          </div>
          {value.back === 'groove' && (value.backThickness ?? ctx?.backMatT ?? 0) > 10 && (
            <p className="warn-tag">Vastag hátlap horonyba: a horony szélessége ehhez igazodik, ellenőrizd a megmunkálást.</p>
          )}
        </Group>
      )}

      {show('interior') && (
        <Group part="interior" focus={onFocusPart} title={titled ? 'Polcok és osztóelemek' : undefined}>
          <div className="grid2">
            {(!ctx || ctx.shelves) && <NumberField label="Áll. polc visszaállás" value={value.setbacks.shelf} min={0} max={100} onChange={(v) => set({ setbacks: { ...value.setbacks, shelf: v! } })} />}
            {(!ctx || ctx.fixed) && <NumberField label="Fix polc / válaszfal" value={value.setbacks.fixed} min={0} max={100} onChange={(v) => set({ setbacks: { ...value.setbacks, fixed: v! } })} />}
          </div>
        </Group>
      )}

      {show('fronts') && (
        <Group part="fronts" focus={onFocusPart} title={titled ? 'Ajtók és hézagok' : undefined}>
          <div className="seg-row">
            <button className={value.frontMount === 'overlay' ? 'on' : ''} onClick={() => set({ frontMount: 'overlay' })}>
              Ráütődő
            </button>
            <button className={value.frontMount === 'inset' ? 'on' : ''} onClick={() => set({ frontMount: 'inset' })}>
              Közézáródó
            </button>
          </div>
          <div className="grid2">
            <NumberField label="Felső hézag" value={value.gaps.top} min={0} max={20} step={0.5} onChange={(v) => gap('top', v!)} />
            <NumberField label="Alsó hézag" value={value.gaps.bottom} min={0} max={20} step={0.5} onChange={(v) => gap('bottom', v!)} />
            <NumberField label="Oldalsó hézag" value={value.gaps.sides} min={0} max={20} step={0.5} onChange={(v) => gap('sides', v!)} />
            <NumberField label="Frontok között" value={value.gaps.between} min={0} max={20} step={0.5} onChange={(v) => gap('between', v!)} />
          </div>
          {(!ctx || ctx.sliding) && <NumberField label="Tolóajtó átfedés" value={value.slidingOverlap} min={0} max={100} onChange={(v) => set({ slidingOverlap: v! })} />}
        </Group>
      )}

      {show('drawer') && (
        <Group part="drawer" focus={onFocusPart} title={titled ? 'Fiókok' : undefined}>
          <div className="grid2">
            <NumberField label="Oldalhézag (csúszó)" value={value.drawer.sideGap} min={0} max={40} step={0.5} onChange={(v) => dr({ sideGap: v! })} />
            <NumberField label="Alsó hézag" value={value.drawer.bottomGap} min={0} max={100} onChange={(v) => dr({ bottomGap: v! })} />
          </div>
          <SelectField
            label="Felső referencia"
            value={value.drawer.topRef}
            options={[
              { value: 'zone', label: 'A fiók helyének teteje (hézaggal)' },
              { value: 'height', label: 'Fix dobozmagasság' },
            ]}
            onChange={(topRef) => dr({ topRef })}
          />
          <div className="grid2">
            {value.drawer.topRef === 'zone' ? (
              <>
                <NumberField label="Felső hézag" value={value.drawer.topGap} min={0} max={200} onChange={(v) => dr({ topGap: v! })} />
                <NumberField label="Legfeljebb (0 = nincs)" value={value.drawer.maxHeight} min={0} max={600} onChange={(v) => dr({ maxHeight: v! })} />
              </>
            ) : (
              <NumberField label="Dobozmagasság" value={value.drawer.height} min={40} max={600} onChange={(v) => dr({ height: v! })} />
            )}
          </div>
          <SelectField
            label="Hátsó referencia"
            value={value.drawer.backRef}
            options={[
              { value: 'auto', label: 'Csúszóhosszra kerekítve (50 mm)' },
              { value: 'zone', label: 'A zóna hátulja (hézaggal)' },
              { value: 'depth', label: 'Fix mélység' },
            ]}
            onChange={(backRef) => dr({ backRef })}
          />
          {value.drawer.backRef === 'zone' && <NumberField label="Hátsó hézag" value={value.drawer.backGap} min={0} max={200} onChange={(v) => dr({ backGap: v! })} />}
          {value.drawer.backRef === 'depth' && <NumberField label="Mélység" value={value.drawer.depth} min={150} max={800} onChange={(v) => dr({ depth: v! })} />}
        </Group>
      )}

      {show('inner') && (!ctx || ctx.innerDrawers || !!only) && (
        <Group part="inner" focus={onFocusPart} title={titled ? 'Belső fiók' : undefined}>
          <InnerTopView
            spacer={(value.drawer.innerSpacer ?? 'auto') === 'none' ? 0 : value.drawer.innerSpacerThickness || 18}
            zero={false}
            setback={value.drawer.innerSetback ?? 3}
            sideGap={value.drawer.innerSideGap ?? 2}
          />
          <span className="field-label">Távtartó léc a sín alatt</span>
          <div className="inner-spacer-pick">
            {(
              [
                ['auto', 'Automatikus', 'a pánt oldalán; beugrás nélküli (155°) pántnál nem kell'],
                ['hinge', 'Mindig a pánt oldalán', 'akkor is, ha beugrás nélküli a pánt'],
                ['both', 'Mindkét oldalon', 'szimmetrikus fiók'],
                ['none', 'Nincs', 'csak beugrás nélküli pánttal javasolt'],
              ] as const
            ).map(([v, l, h]) => (
              <button key={v} className={`chip ${(value.drawer.innerSpacer ?? 'auto') === v ? 'on' : ''}`} title={h} onClick={() => dr({ innerSpacer: v })}>
                {l}
              </button>
            ))}
          </div>
          <div className="grid2">
            <NumberField label="Léc vastagsága (0 = korpusz)" value={value.drawer.innerSpacerThickness ?? 0} min={0} max={40} onChange={(v) => dr({ innerSpacerThickness: v ?? 0 })} />
            <NumberField label="Léc magassága" value={value.drawer.innerSpacerHeight ?? 60} min={30} max={200} onChange={(v) => dr({ innerSpacerHeight: v ?? 60 })} />
          </div>
          <div className="grid2">
            <NumberField label="Elő behúzása a korpusz élétől" value={value.drawer.innerSetback ?? 3} min={0} max={60} onChange={(v) => dr({ innerSetback: v ?? 0 })} />
            <NumberField label="Oldalhézag (elő)" value={value.drawer.innerSideGap ?? 2} min={0} max={20} step={0.5} onChange={(v) => dr({ innerSideGap: v ?? 0 })} />
          </div>
        </Group>
      )}

      {show('edges') && (
        <Group part="edges" focus={onFocusPart} title={titled ? 'Élzárási stílus' : undefined}>
          <SelectField
            label="Korpuszlapok"
            value={value.carcassEdges}
            options={[
              { value: 'front', label: 'Csak az elülső él' },
              { value: 'all', label: 'Minden él' },
            ]}
            onChange={(carcassEdges) => set({ carcassEdges })}
          />
          <p className="muted small">A frontok minden éle élzárót kap. Egy-egy lap éleit a szekrény Élzárás szakaszában külön is átállíthatod.</p>
        </Group>
      )}
    </div>
  );
}

function PlinthIcon({ kind }: { kind: Construction['plinthType'] }) {
  // Szemből: korpusz, oldalak és a lábazat/lábak.
  const sideY1 = kind === 'sides' || kind === 'none' ? 31 : 24;
  return (
    <svg width="54" height="34" viewBox="0 0 54 34">
      <rect x="8" y="3" width="38" height="21" fill="currentColor" opacity="0.12" />
      {kind === 'none' && <rect x="12" y="3" width="30" height="28" fill="currentColor" opacity="0.2" />}
      <rect x="8" y="3" width="4" height={sideY1 - 3} fill="currentColor" opacity="0.4" />
      <rect x="42" y="3" width="4" height={sideY1 - 3} fill="currentColor" opacity="0.4" />
      {kind === 'sides' && <rect x="12" y="25" width="30" height="6" fill="#e0782f" />}
      {kind === 'separate' && <rect x="8" y="25" width="38" height="6" fill="#e0782f" />}
      {kind === 'legs' && (
        <>
          <rect x="11" y="24" width="3" height="7" fill="#e0782f" />
          <rect x="40" y="24" width="3" height="7" fill="#e0782f" />
        </>
      )}
      <line x1="2" y1="31.5" x2="52" y2="31.5" stroke="currentColor" opacity="0.5" />
    </svg>
  );
}

function BackIcon({ kind }: { kind: Construction['back'] }) {
  // Felülnézet: két oldallap és a hátlap helyzete.
  return (
    <svg width="54" height="34" viewBox="0 0 54 34">
      <rect x="4" y="4" width="6" height="26" fill="currentColor" opacity="0.35" />
      <rect x="44" y="4" width="6" height="26" fill="currentColor" opacity="0.35" />
      {kind === 'overlay' && <rect x="4" y="30" width="46" height="3" fill="#e0782f" />}
      {kind === 'groove' && <rect x="8" y="24" width="38" height="3" fill="#e0782f" />}
      {kind === 'inset' && <rect x="10" y="22" width="34" height="3" fill="#e0782f" />}
      <text x="27" y="12" fontSize="7" textAnchor="middle" fill="currentColor" opacity="0.6">
        elöl
      </text>
    </svg>
  );
}

/** A szekrény szabálykészlete a tulajdonságoknál: választás, eltérés jelzése, visszaállítás vagy mentés a készletbe. */
export function RuleSetPicker({ cab }: { cab: Cabinet }) {
  const sets = useStore((s) => s.project.ruleSets ?? []);
  const defaultId = useStore((s) => s.project.defaultRuleSetId ?? '');
  const setRuleSet = useStore((s) => s.setCabinetRuleSet);
  const saveRuleSets = useStore((s) => s.saveRuleSets);
  const openRules = useStore((s) => s.setConstructionOpen);
  const rs = sets.find((r) => r.id === cab.ruleSetId);
  const modified = rs ? !sameConstruction(rs.construction, cab.construction) : false;
  return (
    <div className="ruleset-pick">
      <div className="rs-row">
        <SelectField
          label="Szabálykészlet"
          value={cab.ruleSetId ?? ''}
          options={[...sets.map((r) => ({ value: r.id, label: r.name })), { value: '', label: 'Egyedi (nem készletből)' }]}
          onChange={(v) => setRuleSet(cab.id, v || null)}
        />
        <button className="link-btn" onClick={() => openRules(true)}>
          Szabályok…
        </button>
      </div>
      {modified && rs && (
        <div className="rs-mod">
          <span className="badge warn">módosítva</span>
          <button className="link-btn" onClick={() => setRuleSet(cab.id, rs.id)}>
            Visszaállítás
          </button>
          <button
            className="link-btn"
            onClick={() =>
              saveRuleSets(
                sets.map((r) => (r.id === rs.id ? { ...r, construction: cloneConstruction(cab.construction) } : r)),
                defaultId,
                [rs.id],
              )
            }
            title="A készlet felveszi ezt a beállítást, és minden azt használó szekrény frissül"
          >
            Mentés a készletbe
          </button>
        </div>
      )}
    </div>
  );
}

/** Szerkezet a szekrény tulajdonságai között: élő kiemelés a valódi szekrényen. */
export function CabinetConstruction({ cab, onChange, hide, extra }: { cab: Cabinet; onChange: (c: Construction) => void; hide?: RulePart[]; extra?: { label: string; hint?: string; node: ReactNode } }) {
  const materials = useStore((s) => s.materials);
  const backMatT = materials.find((m) => m.id === cab.materials.back)?.thickness ?? 0;
  const ctx = cabFeatures(cab, backMatT);
  // Csak az a rész-szabály jelenik meg, ami ebben a szekrényben számít.
  const parts: { value: RulePart | 'extra'; label: string; hint?: string }[] = [
    { value: 'carcass' as const, label: 'Korpusz', hint: 'tető, fenék, lábazat' },
    ...(ctx.hasBack ? [{ value: 'back' as const, label: 'Hátlap', hint: 'rögzítés és vastagság' }] : []),
    ...(ctx.shelves || ctx.fixed ? [{ value: 'interior' as const, label: 'Polcok', hint: 'visszaállás a front síkjától' }] : []),
    ...(ctx.doors || ctx.drawers || ctx.sliding ? [{ value: 'fronts' as const, label: 'Frontok', hint: 'ráütődő/közézáródó, hézagok' }] : []),
    ...(ctx.drawers ? [{ value: 'drawer' as const, label: 'Fiókdoboz', hint: 'hézagok, magasság, mélység' }] : []),
    ...(ctx.innerDrawers ? [{ value: 'inner' as const, label: 'Belső fiók', hint: 'behúzás, távtartó a pánt mellett' }] : []),
    ...(extra ? [{ value: 'extra' as const, label: extra.label, hint: extra.hint }] : []),
  ].filter((p) => p.value === 'extra' || !hide?.includes(p.value as RulePart));
  const [sel, setSel] = useState<RulePart | 'extra'>('carcass');
  const cur = parts.some((p) => p.value === sel) ? sel : 'carcass';
  return (
    <>
      <RuleSetPicker cab={cab} />
      <SubTabs value={cur} onChange={setSel} options={parts} />
      {cur === 'extra' ? (
        extra!.node
      ) : (
        <>
          <RulePreview value={cab.construction} part={cur} cab={cab} height={170} />
          <ConstructionEditor value={cab.construction} onChange={onChange} only={cur} ctx={ctx} />
        </>
      )}
    </>
  );
}

/**
 * Beállítások → Szabályok: elnevezett szabálykészletek (bal), rész szabályok (közép),
 * a kiválasztott rész beállításai élő előnézettel (jobb). Mentéskor az adott készletet
 * használó szekrények frissülnek.
 */
export function ConstructionDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const saveRuleSets = useStore((s) => s.saveRuleSets);
  const [sets, setSets] = useState<RuleSet[]>(() => (project.ruleSets ?? []).map((r) => ({ ...r, construction: cloneConstruction(r.construction) })));
  const [defaultId, setDefaultId] = useState(project.defaultRuleSetId ?? sets[0]?.id ?? '');
  const [selId, setSelId] = useState(defaultId || sets[0]?.id);
  const [part, setPart] = useState<RulePart>('carcass');
  const [apply, setApply] = useState(true);
  const sel = sets.find((r) => r.id === selId) ?? sets[0];
  const users = (id: string) => project.cabinets.filter((c) => c.ruleSetId === id).length;

  const update = (patch: Partial<RuleSet>) => setSets(sets.map((r) => (r.id === sel.id ? { ...r, ...patch } : r)));
  const add = (from?: RuleSet) => {
    const r: RuleSet = { id: uid('rs'), name: from ? `${from.name} másolat` : 'Új szabálykészlet', construction: cloneConstruction(from?.construction ?? DEFAULT_CONSTRUCTION) };
    setSets([...sets, r]);
    setSelId(r.id);
  };
  const remove = () => {
    if (sets.length < 2) return;
    const rest = sets.filter((r) => r.id !== sel.id);
    setSets(rest);
    if (defaultId === sel.id) setDefaultId(rest[0].id);
    setSelId(rest[0].id);
  };
  const changed = sets.filter((r) => {
    const old = project.ruleSets?.find((o) => o.id === r.id);
    return old && !sameConstruction(old.construction, r.construction);
  });
  const affected = changed.reduce((n, r) => n + users(r.id), 0);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal rules-modal" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>Szabályok <small className="muted">– alapértelmezések új szekrényekhez</small></h2>
          <button className="icon-btn" onClick={onClose}>
            <Icon.x />
          </button>
        </header>
        <div className="rules-grid">
          <section className="rules-sets">
            <div className="rules-toolbar">
              <button className="icon-btn sm" title="Új készlet" onClick={() => add()}>
                <Icon.plus />
              </button>
              <button className="icon-btn sm" title="Másolat" onClick={() => add(sel)}>
                <Icon.copy />
              </button>
              <button className="icon-btn sm danger" title="Törlés" disabled={sets.length < 2} onClick={remove}>
                <Icon.trash />
              </button>
            </div>
            <ul>
              {sets.map((r) => (
                <li key={r.id}>
                  <button className={r.id === sel?.id ? 'on' : ''} onClick={() => setSelId(r.id)}>
                    <span>{r.name}</span>
                    {r.id === defaultId && <span className="badge">alap</span>}
                    <small>{users(r.id)} szekr.</small>
                  </button>
                </li>
              ))}
            </ul>
            <p className="muted small">Az „alap” készletet kapja minden új szekrény.</p>
          </section>

          {sel && (
            <section className="rules-parts">
              <label className="field">
                <span className="field-label">Készlet neve</span>
                <input value={sel.name} onChange={(e) => update({ name: e.target.value })} />
              </label>
              <label className="check">
                <input type="checkbox" checked={sel.id === defaultId} onChange={() => setDefaultId(sel.id)} /> Alapértelmezett az új szekrényekhez
              </label>
              <span className="field-label">Rész szabályok</span>
              <ul>
                {RULE_PARTS.map((p) => (
                  <li key={p.key}>
                    <button className={p.key === part ? 'on' : ''} onClick={() => setPart(p.key)}>
                      <b>{p.label}</b>
                      <small>{p.hint}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {sel && (
            <section className="rules-edit">
              <RulePreview value={sel.construction} part={part} height={250} />
              <ConstructionEditor value={sel.construction} onChange={(construction) => update({ construction })} only={part} />
            </section>
          )}
        </div>
        <div className="form-actions">
          <button className="btn ghost" onClick={() => sel && update({ construction: cloneConstruction(DEFAULT_CONSTRUCTION) })}>
            Gyári értékek
          </button>
          <span className="spacer" />
          {affected > 0 && (
            <label className="check small">
              <input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} /> {affected} szekrény frissítése
            </label>
          )}
          <button className="btn" onClick={onClose}>
            Mégse
          </button>
          <button
            className="btn primary"
            onClick={() => {
              saveRuleSets(sets, defaultId, apply ? changed.map((r) => r.id) : []);
              onClose();
            }}
          >
            Mentés
          </button>
        </div>
      </div>
    </div>
  );
}
