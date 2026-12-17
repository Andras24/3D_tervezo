import type { Cabinet, HardwareChoice, Zone } from './types';

/** A vasalatválasztás kulcsai (az egyedi tételek nélkül). */
export type ChoiceKey = Exclude<keyof HardwareChoice, 'extras'>;

export const CHOICE_KEYS: ChoiceKey[] = ['hinge', 'slide', 'lift', 'motion', 'insert', 'pocket', 'shelfSupport', 'connector', 'handle', 'leg', 'slideColor', 'hingeColor', 'liftColor', 'motionColor', 'gallery', 'slideNl'];

/** A zóna és felmenői (a gyökértől a zónáig), vagy null, ha a zóna nincs a szekrényben. */
function zonePathTo(root: Zone, id: string): Zone[] | null {
  if (root.id === id) return [root];
  for (const c of root.split?.children ?? []) {
    const p = zonePathTo(c, id);
    if (p) return [root, ...p];
  }
  return null;
}

/**
 * A rekeszben érvényes vasalatválasztás: a szekrény választása, amit a felmenő rekeszek és
 * maga a rekesz felülírhat (`Zone.hardware`). Zóna nélkül a szekrény választása.
 */
export function effectiveChoice(cab: Cabinet, zoneId?: string | null): HardwareChoice {
  const base = cab.hardware;
  if (!zoneId) return base;
  const path = zonePathTo(cab.root, zoneId);
  if (!path || !path.some((z) => z.hardware && Object.keys(z.hardware).length)) return base;
  const out: HardwareChoice = { ...base };
  for (const z of path) {
    if (!z.hardware) continue;
    for (const [k, v] of Object.entries(z.hardware) as [ChoiceKey, string | null | undefined][]) {
      if (v !== undefined) (out as unknown as Record<string, string | null>)[k] = v;
    }
  }
  return out;
}

/** Egy rekeszben felülírt kulcsok (a saját és a felmenők felülírásai). */
export function overriddenKeys(cab: Cabinet, zoneId: string): Set<ChoiceKey> {
  const path = zonePathTo(cab.root, zoneId) ?? [];
  const out = new Set<ChoiceKey>();
  for (const z of path) for (const k of Object.keys(z.hardware ?? {}) as ChoiceKey[]) out.add(k);
  return out;
}

/** A választás összehasonlító kulcsa (azonos kulcs = azonos vasalatok). */
export function choiceSignature(c: HardwareChoice): string {
  return CHOICE_KEYS.map((k) => c[k] ?? '').join('|');
}

/** Van-e a szekrényben rekeszenkénti felülírás. */
export function hasZoneOverrides(cab: Cabinet): boolean {
  const walk = (z: Zone): boolean => (!!z.hardware && Object.keys(z.hardware).length > 0) || (z.split?.children ?? []).some(walk);
  return walk(cab.root);
}
