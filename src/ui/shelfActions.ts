import { materialById } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import { deleteShelf, listShelves, moveShelf, sameShelf, type ShelfItem } from '../model/shelfEdit';
import type { Cabinet } from '../model/types';
import { useStore } from '../store';

/** A kijelölt polc a szekrény aktuális geometriájával (vagy null, ha már nincs meg). */
export function selectedShelfItem(): { cab: Cabinet; item: ShelfItem; t: number } | null {
  const st = useStore.getState();
  const sel = st.selectedShelf;
  if (!sel) return null;
  const cab = st.project.cabinets.find((c) => c.id === sel.cabinetId);
  if (!cab) return null;
  const t = materialById(st.materials, cab.materials.carcass).thickness;
  const geo = buildCabinet(cab, st.materials, st.hardware);
  const item = listShelves(cab.root, geo.zones, t).find((s) => sameShelf(s.ref, sel));
  return item ? { cab, item, t } : null;
}

function boxOf(cab: Cabinet, zoneId: string) {
  const st = useStore.getState();
  return buildCabinet(cab, st.materials, st.hardware).zones.find((z) => z.zoneId === zoneId);
}

/** A kijelölt polc új helye: `before` = alatta (balra) lévő szabad méret, mm. */
export function moveSelectedShelf(before: number) {
  const s = selectedShelfItem();
  if (!s) return;
  const box = boxOf(s.cab, s.item.ref.zoneId);
  if (!box) return;
  useStore.getState().updateCabinet(s.cab.id, { root: moveShelf(s.cab.root, s.item, before, box, s.t) }, `${s.item.label} helye`);
}

/** A kijelölt polc / válaszfal törlése. Igaz, ha sikerült. */
export function deleteSelectedShelf(): boolean {
  const s = selectedShelfItem();
  if (!s) return false;
  const box = boxOf(s.cab, s.item.ref.zoneId);
  if (!box) return false;
  const root = deleteShelf(s.cab.root, s.item, box, s.t);
  if (root === s.cab.root) return false;
  const st = useStore.getState();
  st.updateCabinet(s.cab.id, { root }, `${s.item.label} törlése`);
  st.selectZone(s.cab.id, s.item.ref.zoneId);
  return true;
}
