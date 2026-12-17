import { COLOR_KEY, colorOf, colorOptions } from '../model/blumColors';
import type { Hardware, HardwareChoice } from '../model/types';
import { galleryOptionId } from '../model/drawerGallery';

const CAT_LABEL: Record<keyof typeof COLOR_KEY, string> = {
  slide: 'Fiókkáva színe',
  hinge: 'Pánt színe',
  lift: 'Felnyíló takarósapka színe',
  motion: 'Nyitóegység színe',
};

/**
 * Színváltozat-választó egy Blum vasalathoz: a rendszerhez a katalógus szerint kapható színek,
 * nagy színmintával és névvel. A választás a 3D modellen azonnal látszik.
 */
export function HwColorChips({ h, cat, choice, onPick }: { h?: Hardware | null; cat: keyof typeof COLOR_KEY; choice: HardwareChoice; onPick: (code: string) => void }) {
  const opts = colorOptions(h);
  if (!opts.length) return null;
  const cur = colorOf(h, choice[COLOR_KEY[cat]]);
  return (
    <div className="hwc">
      <span className="hwc-label">
        {CAT_LABEL[cat]}: <b>{cur?.name}</b>
        {opts.length === 1 && <span className="muted"> (csak ebben a színben kapható)</span>}
      </span>
      <div className="hwc-row">
        {opts.map((o) => (
          <button key={o.code} type="button" className={`hwc-chip ${cur?.code === o.code ? 'on' : ''}`} title={`${o.name} (${o.code})`} onClick={() => onPick(o.code)}>
            <span
              className="hwc-sw"
              style={{
                background: o.metal ? `linear-gradient(135deg, #f4f6f8 0%, ${o.hex} 45%, #7e8489 100%)` : `linear-gradient(160deg, ${o.hex} 55%, rgba(0,0,0,0.18) 140%), ${o.hex}`,
              }}
            />
            <span className="hwc-name">{o.name.replace(/ \(.*\)$/, '')}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Kis rajz a magasítóról: káva + 1 / 2 korlát vagy üveg magasító elem. */
function GalleryThumb({ kind, rails }: { kind: 'rail' | 'panel'; rails: number }) {
  return (
    <svg viewBox="0 0 60 40" width="60" height="40" aria-hidden>
      <rect x="4" y="26" width="52" height="10" rx="2" fill="#6b7280" />
      <rect x="6" y="8" width="3" height="18" fill="#6b7280" />
      <rect x="51" y="8" width="3" height="18" fill="#6b7280" />
      {kind === 'panel' ? (
        <rect x="9" y="8" width="42" height="18" fill="#bfe3ec" stroke="#7fb6c4" strokeWidth="1" />
      ) : (
        Array.from({ length: rails }, (_, k) => <rect key={k} x="9" y={rails === 1 ? 8 : 8 + k * 8} width="42" height="3" rx="1.5" fill="#6b7280" />)
      )}
    </svg>
  );
}

/** Fiókmagasító választó (a katalógus szerinti változatok), ha a rendszernek több van. */
export function GalleryChips({ h, choice, onPick }: { h?: Hardware | null; choice: HardwareChoice; onPick: (id: string) => void }) {
  const opts = h?.drawer?.galleryOptions;
  if (!opts || opts.length < 2) return null;
  const cur = galleryOptionId(h ?? undefined, choice);
  return (
    <div className="hwc">
      <span className="hwc-label">
        Fiókmagasító: <b>{opts.find((o) => o.id === cur)?.label}</b>
      </span>
      <div className="hwc-row">
        {opts.map((o) => (
          <button key={o.id} type="button" className={`hwc-chip gal ${cur === o.id ? 'on' : ''}`} title={o.label} onClick={() => onPick(o.id)}>
            <GalleryThumb kind={o.gallery.kind} rails={o.gallery.rails ?? 1} />
            <span className="hwc-name">{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Kis rajz az oldalmagasításról: alacsony vagy magasított káva, fölötte a korlát. */
function RaiseThumb({ raised }: { raised?: boolean }) {
  const top = raised ? 14 : 24;
  return (
    <svg viewBox="0 0 60 40" width="60" height="40" aria-hidden>
      <rect x="6" y={top} width="48" height={36 - top} rx="2" fill="#6b7280" />
      <rect x="6" y="6" width="48" height="3" rx="1.5" fill="#6b7280" />
      <rect x="8" y="9" width="2" height={top - 9} fill="#9ca3af" />
      <rect x="50" y="9" width="2" height={top - 9} fill="#9ca3af" />
    </svg>
  );
}

/** Oldalmagasítás korlátos fióknál (ha a katalógusban van rokon, magasabb kávás változat). */
export function RaiseChips({ h, onPick }: { h?: Hardware | null; onPick: (hwId: string) => void }) {
  const opts = h?.drawer?.raiseVariants;
  if (!opts || opts.length < 2) return null;
  const cur = opts.find((o) => o.hw === h!.id);
  return (
    <div className="hwc">
      <span className="hwc-label">
        Oldalmagasítás: <b>{cur?.label}</b>
      </span>
      <div className="hwc-row">
        {opts.map((o) => (
          <button key={o.id} type="button" className={`hwc-chip gal ${cur?.id === o.id ? 'on' : ''}`} title={o.label} onClick={() => onPick(o.hw)}>
            <RaiseThumb raised={o.raised} />
            <span className="hwc-name">{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A fiók névleges hossza (NL): „auto” = a leghosszabb, ami befér, vagy kézzel a rendszer
 * (az adott kávamagasság) katalógusos hosszai közül. Ami a mostani helyre nem fér, nem választható.
 * A kis rajz oldalnézetben mutatja a fiók hosszát a szekrény mélységéhez képest.
 */
export function NlChips({ h, choice, avail, onPick }: { h?: Hardware | null; choice: HardwareChoice; avail: number | null; onPick: (nl: string | null) => void }) {
  const sys = h?.drawer;
  if (!sys || !sys.lengths.length) return null;
  const lens = [...new Set(sys.lengths.map((l) => l.nl))].sort((a, b) => a - b);
  const cur = Number(choice.slideNl) || 0;
  const fits = (nl: number) => avail == null || nl + 3 <= avail + 2;
  const auto = lens.filter(fits).pop();
  const max = Math.max(avail ?? 0, ...lens);
  const bar = (nl: number) => (
    <svg viewBox="0 0 44 14" width="44" height="14" aria-hidden>
      {avail != null && <rect x="1" y="2" width={(avail / max) * 42} height="10" rx="1.5" fill="none" stroke="#c9bfae" strokeDasharray="2 1.5" />}
      <rect x="1" y="4" width={(nl / max) * 42} height="6" rx="1" fill="#8b939c" />
    </svg>
  );
  return (
    <div className="hwc">
      <span className="hwc-label">
        Fiók hossza (NL): <b>{cur && lens.includes(cur) ? `${cur} mm` : `auto${auto ? ` – ${auto} mm` : ''}`}</b>
        {avail != null && <span className="muted"> · hely: {avail} mm</span>}
      </span>
      <div className="nl-chips">
        <button type="button" className={`nl-chip ${!cur || !lens.includes(cur) ? 'on' : ''}`} onClick={() => onPick(null)} title="A leghosszabb, ami a helyre befér">
          auto
        </button>
        {lens.map((nl) => (
          <button key={nl} type="button" className={`nl-chip ${cur === nl ? 'on' : ''}`} disabled={!fits(nl) && cur !== nl} onClick={() => onPick(String(nl))} title={fits(nl) ? `NL ${nl} mm` : `NL ${nl} mm – nem fér el (hely: ${avail} mm)`}>
            {bar(nl)} {nl}
          </button>
        ))}
      </div>
    </div>
  );
}
