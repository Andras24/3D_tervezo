import { canDeleteShelf, listShelves, sameShelf, type ShelfItem } from '../model/shelfEdit';
import type { Cabinet, ZoneBox } from '../model/types';
import { useStore } from '../store';
import { NumberField } from './controls';
import { deleteSelectedShelf, moveSelectedShelf } from './shelfActions';

/**
 * A 3D-ben (vagy a polcok listájában) kijelölt polc / válaszfal: a helye a két oldali szabad
 * mérettel állítható, középre tehető vagy törölhető. Egy kis rajz mutatja, mi mit jelent.
 */
export function ShelfCard({ cab, zones, t }: { cab: Cabinet; zones: ZoneBox[]; t: number }) {
  const sel = useStore((s) => s.selectedShelf);
  const selectShelf = useStore((s) => s.selectShelf);
  if (!sel || sel.cabinetId !== cab.id) return null;
  const item = listShelves(cab.root, zones, t).find((s) => sameShelf(s.ref, sel));
  if (!item) return null;
  const h = item.dir === 'h';
  const can = canDeleteShelf(cab.root, item.ref);
  const [aName, bName] = h ? ['Alatta', 'Felette'] : ['Balra', 'Jobbra'];
  return (
    <div className="shelf-card">
      <div className="shelf-card-head">
        <b>Kijelölt {item.label.toLowerCase()}</b>
        <button className="icon-btn" title="Kijelölés megszüntetése" aria-label="Kijelölés megszüntetése" onClick={() => selectShelf(cab.id, null)}>
          ×
        </button>
      </div>
      <div className="shelf-card-body">
        <ShelfSketch item={item} />
        <div className="shelf-card-fields">
          <NumberField label={`${aName} (szabad)`} value={Math.round(item.before)} min={20} max={Math.round(item.span - 20)} onChange={(v) => v != null && moveSelectedShelf(v)} />
          <NumberField label={`${bName} (szabad)`} value={Math.round(item.after)} min={20} max={Math.round(item.span - 20)} onChange={(v) => v != null && moveSelectedShelf(item.span - v)} />
          <div className="shelf-card-btns">
            <button className="btn ghost" onClick={() => moveSelectedShelf(item.span / 2)}>
              Középre
            </button>
            <button className="btn ghost danger" disabled={!can} onClick={() => deleteSelectedShelf()} title={can ? 'Törlés (Delete)' : ''}>
              {h ? 'Polc törlése' : 'Válaszfal törlése'}
            </button>
          </div>
        </div>
      </div>
      {!can && <p className="muted small">Ez a lap tovább osztott részek között van: előbb a szomszédos részek felosztását szüntesd meg, utána törölhető.</p>}
      <p className="muted small">Tipp: a 3D-ben megfogva is elhúzható (Alt = mágnes nélkül), a Delete gomb törli.</p>
    </div>
  );
}

function ShelfSketch({ item }: { item: ShelfItem }) {
  const h = item.dir === 'h';
  const W = 92;
  const H = 120;
  const pad = 8;
  const len = (h ? H : W) - pad * 2;
  const k = len / Math.max(1, item.span + 18);
  const a = item.before * k;
  const th = Math.max(4, 18 * k);
  const box = { x: pad, y: pad, w: W - pad * 2, h: H - pad * 2 };
  return (
    <svg className="shelf-sketch" viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} className="ss-box" />
      {h ? (
        <>
          <rect x={box.x} y={box.y + box.h - a - th} width={box.w} height={th} className="ss-shelf" />
          <text x={W / 2} y={box.y + box.h - a / 2 + 4} className="ss-t">{Math.round(item.before)}</text>
          <text x={W / 2} y={box.y + (box.h - a - th) / 2 + 4} className="ss-t">{Math.round(item.after)}</text>
        </>
      ) : (
        <>
          <rect x={box.x + a} y={box.y} width={th} height={box.h} className="ss-shelf" />
          <text x={box.x + a / 2} y={H / 2} className="ss-t">{Math.round(item.before)}</text>
          <text x={box.x + a + th + (box.w - a - th) / 2} y={H / 2} className="ss-t">{Math.round(item.after)}</text>
        </>
      )}
    </svg>
  );
}
