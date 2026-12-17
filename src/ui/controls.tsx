import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { PanelRole } from '../model/types';
import { useStore } from '../store';

/** Számmező, ami Enterre vagy fókuszvesztéskor ment (nem minden billentyűre). */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = 'mm',
  placeholder,
  allowEmpty,
}: {
  label?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  placeholder?: string;
  allowEmpty?: boolean;
}) {
  const saved = value == null ? '' : String(value);
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  /** A mező aktuális szövegét menti (gyors Enter is a legfrissebbet kapja). */
  const commit = (raw: string) => {
    const t = raw.trim().replace(',', '.');
    if (t === '') {
      if (allowEmpty) onChange(null);
      else setText(saved);
      return;
    }
    let v = Number(t);
    if (!Number.isFinite(v)) {
      setText(saved);
      return;
    }
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    v = Math.round(v / step) * step;
    setText(String(v));
    if (v !== value) onChange(v);
  };
  return (
    <label className="field">
      {label && <span className="field-label">{label}</span>}
      <span className="input-wrap">
        <input
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            // Esc: vissza a mentett értékre. A fókuszvesztés ezt már nem írja felül.
            else if (e.key === 'Escape') setText(saved);
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
    </label>
  );
}

export function TextField({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="field">
      {label && <span className="field-label">{label}</span>}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() && text !== value && onChange(text.trim())}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
}

/**
 * Listás választó. Mindenhol kereshető (SearchSelect): gépelésre szűr, nyilakkal és Enterrel is
 * választható.
 */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string; hint?: string; swatch?: string }[];
  onChange: (v: T) => void;
}) {
  return <SearchSelect label={label} value={value} options={options} onChange={(v) => onChange(v as T)} />;
}

/** Kis- és nagybetű, valamint ékezet nélküli alak a kereséshez („Pánt” → „pant”). */
export function searchKey(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Minden beírt szó szerepel-e a szövegben (sorrendtől függetlenül, ékezet nélkül). */
export function matchesQuery(text: string, query: string): boolean {
  const t = searchKey(text);
  return searchKey(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}

export interface SearchOption {
  value: string;
  label: string;
  /** Halvány kiegészítő szöveg (pl. cikkszám, kategória); a keresés ebben is talál. */
  hint?: string;
  /** Színminta (CSS háttér: szín vagy textúra), pl. anyagoknál. */
  swatch?: string;
}

/**
 * Választómező gyorskeresővel: gépelésre azonnal szűri a listát (név és kiegészítő szöveg szerint),
 * nyilakkal és Enterrel is választható, Esc visszaállítja.
 */
export function SearchSelect({
  label,
  value,
  options,
  onChange,
  placeholder = 'Kezdd el gépelni…',
}: {
  label?: string;
  value: string;
  options: SearchOption[];
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value);
  const open = query !== null;
  const list = open ? options.filter((o) => matchesQuery(`${o.label} ${o.hint ?? ''}`, query)) : [];
  const shown = list.slice(0, 80);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (o: SearchOption | undefined) => {
    if (o) onChange(o.value);
    setQuery(null);
  };

  return (
    <label className={`field search-select ${selected?.swatch ? 'has-sw' : ''}`}>
      {label && <span className="field-label">{label}</span>}
      {selected?.swatch && !open && <span className="ss-sw ss-sw-in" style={{ background: selected.swatch }} />}
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        value={open ? query : selected?.label ?? ''}
        placeholder={open ? selected?.label || placeholder : placeholder}
        title={selected?.label}
        onFocus={() => {
          setQuery('');
          setActive(Math.max(0, options.findIndex((o) => o.value === value)));
        }}
        onBlur={() => setQuery(null)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(shown.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(shown[active]);
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            setQuery(null);
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      {open && (
        <ul className="search-select-list" role="listbox" ref={listRef}>
          {shown.length === 0 && <li className="empty">Nincs találat</li>}
          {shown.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={`${i === active ? 'active' : ''} ${o.value === value ? 'selected' : ''}`}
              // mousedown: a mező még nem veszíti el a fókuszt, így a kattintás biztosan választ.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
                (document.activeElement as HTMLElement | null)?.blur();
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>
                {o.swatch && <span className="ss-sw" style={{ background: o.swatch }} />}
                {o.label}
              </span>
              {o.hint && <small>{o.hint}</small>}
            </li>
          ))}
          {list.length > shown.length && <li className="empty">… és még {list.length - shown.length} találat, gépelj tovább</li>}
        </ul>
      )}
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 20 }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Kevesebb">
        −
      </button>
      <span>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Több">
        +
      </button>
    </div>
  );
}

/**
 * Összecsukható tulajdonságcsoport (a Polyboard tulajdonságrácsának kategóriái).
 * Minden csoport külön kártya: ikon, cím és rövid magyarázat mutatja, mi tartozik ide.
 */
export function Section({
  title,
  children,
  actions,
  icon,
  hint,
  summary,
  roles,
  zoneId,
}: {
  title: string;
  /** Fülként (SectionTabs) a rövid felirat; alapból a cím. */
  tab?: string;
  children: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  hint?: string;
  /** Becsukott szakasz fejlécében: a jelenlegi érték röviden (pl. „Ráütődő · 3 mm”). */
  summary?: string;
  /** Ezek a lapok kiemelődnek a 3D-ben, amíg az egér a szakasz fölött van. */
  roles?: PanelRole[];
  /** A kiemelés csak ebben a rekeszben (és részeiben). */
  zoneId?: string | null;
}) {
  const [open, setOpen] = useState(() => opened.has(title));
  const [flash, setFlash] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const focus = useStore((s) => (s.sectionFocus?.title === title ? s.sectionFocus.tick : 0));
  // 3D-ben lapra kattintva: a szakasz kinyílik, odagördül és felvillan.
  useEffect(() => {
    if (!focus || (handledFocus.get(title) ?? 0) >= focus) return;
    handledFocus.set(title, focus);
    opened.add(title);
    setOpen(true);
    setFlash(true);
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    const tm = setTimeout(() => setFlash(false), 1200);
    return () => clearTimeout(tm);
  }, [focus, title]);
  const hoverProps = useRoleHover(roles, zoneId);
  const tabbed = useContext(TabsCtx);
  if (tabbed) {
    // Fülön belül: nincs összecsukás, a szakasz mindig nyitva, fejlécében a cím és a rövid leírás.
    return (
      <section ref={ref} className={`panel-section tabbed ${flash ? 'flash' : ''}`} {...hoverProps}>
        <header>
          <span className="sec-titles">
            <h3>{title}</h3>
            {hint && <small>{hint}</small>}
          </span>
          {actions}
        </header>
        <div className="sec-body">{children}</div>
      </section>
    );
  }
  return (
    <section ref={ref} className={`panel-section ${open ? '' : 'closed'} ${flash ? 'flash' : ''}`} {...hoverProps}>
      <header>
        <button
          className="sec-toggle"
          aria-expanded={open}
          onClick={() => {
            if (open) opened.delete(title);
            else opened.add(title);
            setOpen(!open);
          }}
        >
          {icon && <span className="sec-icon">{icon}</span>}
          <span className="sec-titles">
            <h3>{title}</h3>
            {!open && summary ? <small className="sec-summary">{summary}</small> : hint && <small>{hint}</small>}
          </span>
          <span className="sec-chev">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>
        {open && actions}
      </header>
      {open && <div className="sec-body">{children}</div>}
    </section>
  );
}

/**
 * Egér a beállítás fölött → a kiválasztott szekrény érintett lapjai kiemelődnek a 3D-ben.
 * A legbelső (legpontosabb) elem nyer: a belső elem a saját lapjait mutatja, kilépéskor a külsőét.
 */
export function useRoleHover(roles?: PanelRole[], zoneId?: string | null) {
  if (!roles?.length) return {};
  const set = (on: boolean) => () => {
    const st = useStore.getState();
    const cab = st.selectedCabinetId;
    if (!cab) return;
    if (on) st.setRoleHover({ cabinetId: cab, roles, zoneId });
    else st.setRoleHover(null);
  };
  return {
    onMouseOver: (e: React.MouseEvent) => {
      // csak a legbelső kiemelő elem állítson
      if ((e.target as HTMLElement).closest('[data-hl]') !== e.currentTarget) return;
      set(true)();
    },
    onMouseLeave: set(false),
    'data-hl': '1',
  };
}

/** Kiemelő burok egy-egy mezőhöz vagy mezőcsoporthoz (pl. „Front” anyag → a frontok világítanak). */
export function HoverRoles({ roles, zoneId, children, className }: { roles: PanelRole[]; zoneId?: string | null; children: ReactNode; className?: string }) {
  const p = useRoleHover(roles, zoneId);
  return (
    <div className={`hl-wrap ${className ?? ''}`} {...p}>
      {children}
    </div>
  );
}

/** Alcím a tulajdonságcsoporton belül: összetartozó mezők kis egysége. */
export function SubGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="sub-group">
      <span className="sub-title">{title}</span>
      {children}
    </div>
  );
}
/** A becsukott csoportok a munkamenet alatt megmaradnak (kijelölés váltásakor is). */
/** Alapból minden fül csukva; amit a felhasználó kinyit, az a munkamenet alatt nyitva marad. */
const opened = new Set<string>();
/** Melyik fókuszkérést kezelte már a szakasz (újracsatoláskor ne villanjon fel újra). */
const handledFocus = new Map<string, number>();

const TabsCtx = createContext(false);
/** Melyik fül volt nyitva csoportonként (a kijelölés váltásakor is megmarad). */
const activeTabs = new Map<string, string>();

type SecProps = { title: string; tab?: string; icon?: ReactNode; summary?: string; hint?: string };

/**
 * A Tulajdonságok szakaszai fülekként: felül ikonos fülsor, alatta csak a kiválasztott szakasz.
 * A gyerek <Section>-ök címe a fül azonosítója; a `focusSection(cím)` a megfelelő fülre vált.
 */
export function SectionTabs({ id, children, prefer, preferKey }: { id: string; children: ReactNode; /** Erre a fülre vált, amikor a `preferKey` (pl. a kijelölt rekesz) megváltozik. */ prefer?: string; preferKey?: string }) {
  const items = Children.toArray(children).filter((c): c is ReactElement<SecProps> => isValidElement(c) && typeof (c.props as SecProps).title === 'string');
  const titles = items.map((i) => i.props.title);
  const [active, setActive] = useState(() => (prefer && titles.includes(prefer) ? prefer : (activeTabs.get(id) ?? titles[0])));
  const focus = useStore((s) => s.sectionFocus);
  // Okos fül: másik rekesz kijelölésekor a hozzá illő fül nyílik (a kifejezett ugrás – 3D kattintás, kereső – felülírja).
  const [seenKey, setSeenKey] = useState<string | undefined>(undefined);
  if (preferKey !== seenKey) {
    setSeenKey(preferKey);
    if (prefer && titles.includes(prefer)) {
      setActive(prefer);
      activeTabs.set(id, prefer);
    }
  }
  useEffect(() => {
    if (focus && titles.includes(focus.title)) {
      setActive(focus.title);
      activeTabs.set(id, focus.title);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.tick]);
  const cur = titles.includes(active) ? active : titles[0];
  const pick = (t: string) => {
    setActive(t);
    activeTabs.set(id, t);
  };
  return (
    <div className="section-tabs">
      <div className="st-strip" role="tablist">
        {items.map((it) => {
          const p = it.props;
          return (
            <button
              key={p.title}
              role="tab"
              aria-selected={p.title === cur}
              className={p.title === cur ? 'on' : ''}
              onClick={() => pick(p.title)}
              title={`${p.title}${p.summary ? `: ${p.summary}` : p.hint ? `: ${p.hint}` : ''}`}
            >
              {p.icon && <span className="st-ico">{p.icon}</span>}
              <span className="st-label">{p.tab ?? p.title}</span>
            </button>
          );
        })}
      </div>
      <TabsCtx.Provider value={true}>{items.find((i) => i.props.title === cur)}</TabsCtx.Provider>
    </div>
  );
}

/** Kis, szegmentált alfülek egy szakaszon belül (pl. Felépítés: Korpusz, Hátlap, Frontok…). */
export function SubTabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; hint?: string }[] }) {
  return (
    <div className="sub-tabs" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} className={o.value === value ? 'on' : ''} title={o.hint} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
