import type { DrawerSystem, Hardware, HardwareChoice } from './types';

/** A fiókrendszer érvényes magasítója a választás szerint (vagy a rendszer alapértelmezése). */
export function drawerGallery(sys: DrawerSystem | undefined, choice?: Pick<HardwareChoice, 'gallery'> | null): DrawerSystem['gallery'] {
  if (!sys) return undefined;
  const opt = sys.galleryOptions?.find((o) => o.id === choice?.gallery);
  if (opt) return opt.gallery;
  if (sys.gallery) return sys.gallery;
  if (sys.railing) return { kind: 'rail', height: sys.backHeight ?? (sys.sideHeight ?? 80) + 60, rails: (sys.backHeight ?? 0) > 180 ? 2 : 1 };
  return undefined;
}

/** A kiválasztott magasító-opció azonosítója (a megjelenítéshez). */
export function galleryOptionId(h: Hardware | undefined, choice: Pick<HardwareChoice, 'gallery'>): string | undefined {
  const opts = h?.drawer?.galleryOptions;
  if (!opts?.length) return undefined;
  if (opts.some((o) => o.id === choice.gallery)) return choice.gallery!;
  const g = h!.drawer!.gallery;
  return opts.find((o) => g && o.gallery.kind === g.kind && (o.gallery.rails ?? 1) === (g.rails ?? 1))?.id ?? opts[0].id;
}

/** A fém belső előlap előlaptartó készletének cikkszáma (a magasító változata szerint, ha eltér). */
export function innerHolderCode(sys: DrawerSystem | undefined, choice?: Pick<HardwareChoice, 'gallery'> | null): string | undefined {
  const im = sys?.innerMetal;
  if (!im) return undefined;
  const gid = choice?.gallery ?? sys?.galleryOptions?.[0]?.id;
  return (gid && im.holderByGallery?.[gid]) || im.holder;
}
