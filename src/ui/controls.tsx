import { useEffect, useRef, useState, type ReactNode } from 'react';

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

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="field">
      {label && <span className="field-label">{label}</span>}
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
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
    <label className="field search-select">
      {label && <span className="field-label">{label}</span>}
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
              <span>{o.label}</span>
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
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  hint?: string;
}) {
  const [open, setOpen] = useState(() => !collapsed.has(title));
  return (
    <section className={`panel-section ${open ? '' : 'closed'}`}>
      <header>
        <button
          className="sec-toggle"
          aria-expanded={open}
          onClick={() => {
            if (open) collapsed.add(title);
            else collapsed.delete(title);
            setOpen(!open);
          }}
        >
          {icon && <span className="sec-icon">{icon}</span>}
          <span className="sec-titles">
            <h3>{title}</h3>
            {hint && <small>{hint}</small>}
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
const collapsed = new Set<string>();
