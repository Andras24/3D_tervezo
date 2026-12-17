import { effectiveChoice } from './hwChoice';
import type { Cabinet, Hardware, Zone } from './types';
import { innerKindRaw, isInnerFront, isInnerStack } from './zones';

/** Ha a fiókrendszernek nincs fém belső előlapja, erre vált a belső fiók (LEGRABOX M). */
export const METAL_FALLBACK = 'blum:legrabox-M';

/**
 * Új belső fióknál az elő alapból gyári fém: ha a belső fiók érvényes fiókrendszerének nincs fém
 * belső előlapja, a belső fiókos rész vasalata LEGRABOX M lesz (a külső fiók / ajtó nem változik).
 * `z` a szekrényben lévő rekesz új változata (még nem mentve).
 */
export function withInnerMetalDefault(cab: Cabinet, hardware: Hardware[], z: Zone): Zone {
  const fb = hardware.find((h) => h.id === METAL_FALLBACK);
  if (!fb) return z;
  const hasMetal = (id: string | null | undefined) => { const h = hardware.find((x) => x.id === id); return h?.drawer?.kind === 'box' && !!h.drawer.innerMetal; };
  const walk = (n: Zone, slide: string | null | undefined): Zone => {
    const own = n.hardware?.slide !== undefined ? n.hardware.slide : slide;
    const innerHere = isInnerStack(n) || (!n.split && isInnerFront(n.front));
    if (innerHere) {
      if (innerKindRaw(n) || hasMetal(own)) return n;
      return { ...n, hardware: { ...n.hardware, slide: fb.id } };
    }
    return n.split ? { ...n, split: { ...n.split, children: n.split.children.map((c) => walk(c, own)) } } : n;
  };
  // A rekesz felmenőinek választása (a rekesz saját felülírása nélkül).
  const parentSlide = effectiveChoice({ ...cab, root: stripOwn(cab.root, z.id) }, z.id).slide;
  return walk(z, parentSlide);
}

function stripOwn(root: Zone, id: string): Zone {
  if (root.id === id) return { ...root, hardware: undefined };
  return root.split ? { ...root, split: { ...root.split, children: root.split.children.map((c) => stripOwn(c, id)) } } : root;
}

