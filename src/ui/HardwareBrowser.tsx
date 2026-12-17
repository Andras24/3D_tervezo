import { useEffect, useMemo, useState } from 'react';
import { hardwareTree, makerOf, splitHardware } from '../model/hwFamily';
import type { Hardware } from '../model/types';
import { HardwareIcon } from './HardwareVisual';
import { Icon } from './icons';

/**
 * Képes vasalatválasztó: először a gyártó, aztán a termékcsalád, végül a változat (méret, kivitel)
 * rácsos kártyákon. Ahol csak egy lehetőség van, azt a lépést átugorja. Felül keresés mindenben.
 */
export function HardwareBrowser({
  title,
  items,
  value,
  noneLabel,
  onPick,
  onClose,
}: {
  title: string;
  items: Hardware[];
  value: string | null;
  noneLabel: string;
  onPick: (id: string | null) => void;
  onClose: () => void;
}) {
  const tree = useMemo(() => hardwareTree(items), [items]);
  const cur = items.find((h) => h.id === value);
  const [maker, setMaker] = useState<string | null>(() => (cur ? makerOf(cur) : tree.length === 1 ? tree[0].maker : null));
  const [family, setFamily] = useState<string | null>(() => (cur ? splitHardware(cur).family : null));
  const [q, setQ] = useState('');
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const mk = tree.find((t) => t.maker === maker) ?? (tree.length === 1 ? tree[0] : undefined);
  const fam = mk?.families.find((f) => f.name === family) ?? (mk && mk.families.length === 1 ? mk.families[0] : undefined);
  // A már kiválasztott kártyára újra kattintva a választás törlődik („Nincs”).
  const pick = (id: string | null) => {
    onPick(id !== null && id === value ? null : id);
    onClose();
  };
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const found = q.trim() ? items.filter((h) => norm(`${h.name} ${h.code ?? ''} ${h.manufacturer ?? ''}`).includes(norm(q.trim()))) : null;

  const step = found ? 'search' : !mk ? 'maker' : !fam ? 'family' : 'variant';
  const priceOf = (h: Hardware) => (h.price ? `${Math.round(h.price).toLocaleString('hu-HU')} Ft/${h.unit || 'db'}` : '');

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal hw-browser" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title} választása</h2>
          <button className="icon-btn" onClick={onClose} title="Bezárás (Esc)">
            <Icon.x />
          </button>
        </header>
        <div className="hb-bar">
          <nav className="hb-crumbs">
            <button className={step === 'maker' ? 'on' : ''} onClick={() => (setMaker(null), setFamily(null), setQ(''))} disabled={tree.length === 1 && !found}>
              Gyártó
            </button>
            {mk && (
              <>
                <span>›</span>
                <button className={step === 'family' ? 'on' : ''} onClick={() => (setFamily(null), setQ(''))} disabled={mk.families.length === 1 && !found}>
                  {mk.maker}
                </button>
              </>
            )}
            {mk && fam && (
              <>
                <span>›</span>
                <button className={step === 'variant' ? 'on' : ''} onClick={() => setQ('')}>
                  {fam.name}
                </button>
              </>
            )}
          </nav>
          <input className="hb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés név vagy cikkszám szerint…" autoFocus />
        </div>
        <div className="hb-grid">
          {step !== 'search' && <Tile on={!value} onClick={() => pick(null)} title={noneLabel} sub="nincs vasalat" />}
          {step === 'maker' && (
            <>
              {tree.map((t) => (
                <Tile
                  key={t.maker}
                  on={!!cur && makerOf(cur) === t.maker}
                  icon={<HardwareIcon h={t.families[0].items[0]} size={64} />}
                  title={t.maker}
                  sub={`${t.families.length} termékcsalád · ${t.families.reduce((n, f) => n + f.items.length, 0)} tétel`}
                  onClick={() => (setMaker(t.maker), setFamily(null))}
                />
              ))}
            </>
          )}
          {step === 'family' &&
            mk!.families.map((f) => (
              <Tile
                key={f.name}
                on={!!cur && f.items.some((h) => h.id === cur.id)}
                icon={<HardwareIcon h={f.items[0]} size={64} />}
                title={f.name}
                sub={f.items.length === 1 ? splitHardware(f.items[0]).variant : `${f.items.length} változat`}
                onClick={() => (f.items.length === 1 ? pick(f.items[0].id) : setFamily(f.name))}
              />
            ))}
          {step === 'variant' &&
            fam!.items.map((h) => (
              <Tile key={h.id} on={h.id === value} icon={<HardwareIcon h={h} size={64} />} title={splitHardware(h).variant} sub={[h.code, priceOf(h)].filter(Boolean).join(' · ')} onClick={() => pick(h.id)} />
            ))}
          {step === 'search' &&
            (found!.length ? (
              found!.map((h) => (
                <Tile key={h.id} on={h.id === value} icon={<HardwareIcon h={h} size={64} />} title={h.name.replace(/^Blum /, '')} sub={[makerOf(h), h.code].filter(Boolean).join(' · ')} onClick={() => pick(h.id)} />
              ))
            ) : (
              <p className="muted">Nincs találat.</p>
            ))}
        </div>
        <footer className="hb-foot muted small">
          {cur ? (
            <>
              Most: <b>{cur.name}</b>
            </>
          ) : (
            <>Most: {noneLabel}</>
          )}
          <span> · A kiválasztott kártyára újra kattintva törlöd a választást. Új tételt a Könyvtárban vehetsz fel.</span>
        </footer>
      </div>
    </div>
  );
}

function Tile({ icon, title, sub, on, onClick }: { icon?: React.ReactNode; title: string; sub?: string; on?: boolean; onClick: () => void }) {
  return (
    <button className={`hb-tile ${on ? 'on' : ''}`} onClick={onClick} title={title}>
      <span className="hb-ico">{icon ?? <span className="hb-none">∅</span>}</span>
      <b>{title}</b>
      {sub && <small>{sub}</small>}
      {on && <span className="hb-check">✓</span>}
    </button>
  );
}

/** Kártya a jelenlegi választással: kattintva nyílik a képes választó. */
export function HwChoiceCard({ label, h, noneLabel, onOpen, onClear }: { label: string; h?: Hardware; noneLabel: string; onOpen: () => void; onClear?: () => void }) {
  return (
    <div className="hw-card-wrap">
      <button className="hw-card" onClick={onOpen} title={`${label}: kattints a választáshoz (gyártó → család → változat)`}>
        <span className="hw-card-ico">{h ? <HardwareIcon h={h} size={40} /> : <span className="hb-none">∅</span>}</span>
        <span className="hw-card-txt">
          <small>{label}</small>
          <b>{h ? h.name.replace(/^Blum /, '') : noneLabel}</b>
          {h && (h.manufacturer || h.code) && <small>{[h.manufacturer, h.code].filter(Boolean).join(' · ')}</small>}
        </span>
        <span className="hw-card-go">Választás ›</span>
      </button>
      {h && onClear && (
        <button className="hw-card-clear" onClick={onClear} title={`${label} törlése: ${noneLabel}`} aria-label={`${label} törlése`}>
          <Icon.x />
        </button>
      )}
    </div>
  );
}
