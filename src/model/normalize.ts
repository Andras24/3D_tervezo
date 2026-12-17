import { ALL_PARTS, cloneConstruction, defaultHardwareChoice, defaultRuleSets, isRemovedHardware, sameConstruction } from './defaults';
import type { Cabinet, Hardware, Material, Project, Room, Zone } from './types';
import { migrateHeader, rectWalls, syncRoomBox } from './walls';

/**
 * Régebbi (1. lépésben készült) tervek kiegészítése az új mezőkkel, és a
 * hiányzó anyag/vasalat hivatkozások pótlása az alapértelmezettekkel.
 */
export function normalizeProject(p: Project, materials: Material[], hardwareIn: Hardware[]): Project {
  // A megszűnt (becsült / CRM-ből átvett) tételekre mutató választás helyett a Blum alapértelmezett.
  const hardware = hardwareIn.filter((h) => !isRemovedHardware(h));
  const firstEdge = materials.find((m) => m.kind === 'edge')?.id ?? '';
  const defaults = defaultHardwareChoice(hardware);
  const known = new Set(hardware.map((h) => h.id));
  const removedIds = new Set(hardwareIn.filter((h) => isRemovedHardware(h)).map((h) => h.id));
  /** Megszűnt (pl. a régi, becsült Blum) tételre mutató választás helyett az alapértelmezett. */
  const live = (id: string | null | undefined, fallback: string | null | undefined): string | null => (id === undefined ? (fallback ?? null) : id && !known.has(id) ? (fallback ?? null) : id);
  const hasFlap = (z: Cabinet['root']): boolean => z.front?.type === 'flap' || (z.split?.children ?? []).some(hasFlap);
  // Szabálykészletek: régi tervben a projekt alapértelmezett szabályaiból lesz az „Alapértelmezett”.
  const ruleSets = (p.ruleSets?.length ? p.ruleSets : defaultRuleSets(p.construction ? cloneConstruction(p.construction) : undefined)).map((r) => ({
    ...r,
    construction: cloneConstruction(r.construction),
  }));
  const defaultRuleSetId = ruleSets.some((r) => r.id === p.defaultRuleSetId) ? p.defaultRuleSetId! : ruleSets[0].id;
  const cabinets = p.cabinets.map((c): Cabinet => {
    const mats = (c.materials ?? {}) as Partial<Cabinet['materials']>;
    const hw = (c.hardware ?? {}) as Partial<Cabinet['hardware']>;
    // Régi tervekben nincs szerkezeti szabály: az alapértelmezett, a régi fugából számolt hézagokkal.
    const con = (c.construction ?? {}) as Partial<Cabinet['construction']>;
    const gap = c.gap ?? 3;
    const construction = cloneConstruction({
      ...cloneConstruction(),
      ...con,
      gaps: { ...(con.gaps ?? { top: gap / 2, bottom: gap / 2, sides: gap / 2, between: gap }) },
    } as Cabinet['construction']);
    let ruleSetId = c.ruleSetId;
    if (ruleSetId === undefined) ruleSetId = ruleSets.find((r) => sameConstruction(r.construction, construction))?.id ?? null;
    else if (ruleSetId && !ruleSets.some((r) => r.id === ruleSetId)) ruleSetId = null;
    return {
      ...c,
      root: c.root ? cleanZoneHardware(c.root, (id) => !!id && !known.has(id)) : c.root,
      construction,
      ruleSetId,
      parts: { ...ALL_PARTS, ...(c.parts ?? {}) },
      y: c.y ?? 0,
      materials: {
        carcass: mats.carcass ?? 'lap-feher-18',
        front: mats.front ?? 'lap-feher-18',
        back: mats.back ?? 'hdf-feher-3',
        drawer: mats.drawer ?? 'lap-feher-16',
        edge: mats.edge ?? firstEdge,
        frontEdge: mats.frontEdge ?? mats.edge ?? firstEdge,
      },
      hardware: {
        hinge: live(hw.hinge, defaults.hinge),
        slide: live(hw.slide, defaults.slide),
        // Régebbi tervben nem volt felnyíló: ha van bukóajtó, az alapértelmezett AVENTOS-t kapja.
        lift: live(hw.lift, c.root && hasFlap(c.root) ? defaults.lift : null),
        motion: hw.motion !== undefined ? hw.motion : null,
        insert: hw.insert !== undefined ? hw.insert : null,
        pocket: hw.pocket !== undefined ? hw.pocket : null,
        shelfSupport: hw.shelfSupport !== undefined ? hw.shelfSupport : defaults.shelfSupport,
        connector: hw.connector !== undefined ? hw.connector : defaults.connector,
        handle: hw.handle !== undefined ? hw.handle : defaults.handle,
        leg: hw.leg !== undefined ? hw.leg : defaults.leg,
        extras: Array.isArray(hw.extras) ? hw.extras.filter((e) => known.has(e.hardwareId) || !removedIds.has(e.hardwareId)) : [],
      },
    };
  });
  return {
    ...p,
    construction: undefined,
    ruleSets,
    defaultRuleSetId,
    cabinets,
    room: normalizeRoom(p.room),
    costSettings: { labourPercent: p.costSettings?.labourPercent ?? 0, rounding: p.costSettings?.rounding ?? 0 },
  };
}

/**
 * Rekeszenkénti vasalat-felülírás megszűnt (törölt / régi Blum) tételre: a kulcs kikerül, így a
 * rekesz a szekrény vasalatát kapja (különben pl. a bukóajtó felnyíló nélkül, pánt nélkül maradna).
 */
function cleanZoneHardware(z: Zone, gone: (id: string | null | undefined) => boolean): Zone {
  let hardware = z.hardware;
  if (hardware && Object.values(hardware).some((v) => gone(v))) {
    hardware = Object.fromEntries(Object.entries(hardware).filter(([, v]) => !gone(v)));
  }
  const children = z.split?.children;
  const nextChildren = children?.map((ch) => cleanZoneHardware(ch, gone));
  const changedChildren = !!children && nextChildren!.some((ch, i) => ch !== children[i]);
  if (hardware === z.hardware && !changedChildren) return z;
  return { ...z, hardware, ...(changedChildren ? { split: { ...z.split!, children: nextChildren! } } : {}) };
}

/** Régi tervben a helyiség csak méret volt: ebből négy fal lesz (téglalap alaprajz). */
export function normalizeRoom(r: Room | undefined): Room {
  const room: Room = {
    width: r?.width ?? 4000,
    depth: r?.depth ?? 3200,
    height: r?.height ?? 2600,
    floor: r?.floor ?? '#d9cfc1',
    wall: r?.wall ?? '#f3f1ed',
    showWalls: r?.showWalls ?? true,
    walls: r?.walls,
  };
  if (!Array.isArray(room.walls)) room.walls = rectWalls(room.width, room.depth);
  room.walls = room.walls.map((w) => ({
    ...w,
    thickness: w.thickness ?? 120,
    height: w.height ?? null,
    color: w.color ?? null,
    openings: Array.isArray(w.openings) ? w.openings.map(migrateHeader) : [],
  }));
  return syncRoomBox(room);
}

/** A könyvtár kiegészítése a terv pillanatképéből azokkal a tételekkel, amik a könyvtárban már nincsenek. */
export function mergeOrphans<T extends { id: string; orphan?: boolean }>(library: T[], snapshot: T[] | undefined): T[] {
  const base = library.filter((x) => !x.orphan);
  if (!snapshot?.length) return base;
  const ids = new Set(base.map((x) => x.id));
  return [...base, ...snapshot.filter((x) => !ids.has(x.id)).map((x) => ({ ...x, orphan: true }))];
}

/** A tervben ténylegesen használt anyagok és vasalatok (mentéskor a tervbe kerülnek). */
export function usedLibrary(p: Project, materials: Material[], hardware: Hardware[]): NonNullable<Project['library']> {
  const mIds = new Set<string>();
  const hIds = new Set<string>();
  for (const c of p.cabinets) {
    Object.values(c.materials).forEach((id) => mIds.add(id));
    const { extras, ...rest } = c.hardware;
    Object.values(rest).forEach((id) => id && hIds.add(id));
    extras.forEach((e) => hIds.add(e.hardwareId));
  }
  const strip = <T extends { orphan?: boolean }>(x: T): T => {
    const { orphan: _o, ...r } = x;
    void _o;
    return r as T;
  };
  return {
    materials: materials.filter((m) => mIds.has(m.id)).map(strip),
    hardware: hardware.filter((h) => hIds.has(h.id)).map(strip),
  };
}
