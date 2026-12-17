import { libraryApi } from './api';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS, isRemovedHardware, STRUCTURAL_HARDWARE_IDS } from './model/defaults';
import type { Hardware, Material } from './model/types';

export interface Library {
  materials: Material[];
  hardware: Hardware[];
}

const KEY = 'butortervezo.library.v1';

/**
 * A tárolt könyvtár kiegészítése az alap könyvtár új tételeivel. A katalógustételek (blum:…)
 * adatai mindig a katalógusból jönnek (csak a beállított ár és alapértelmezés marad meg),
 * a korábbi, nem katalógusból származó „Blum” tételek pedig kimaradnak.
 */
function mergeDefaults(lib: Library): Library {
  const matIds = new Set(lib.materials.map((m) => m.id));
  const catalog = new Map(DEFAULT_HARDWARE.filter((h) => h.id.startsWith('blum:')).map((h) => [h.id, h]));
  // Kimarad: a régi, nem katalógusból származó „Blum” tétel, a CRM szerelvénytárából korábban
  // átvett tétel (kézzel bevitt, nem valós adat) és a megszűnt becsült pánt / fiókcsúszó.
  const kept = lib.hardware.filter((h) => !isRemovedHardware(h));
  // Kategóriánként van-e a felhasználó által megjelölt alapértelmezett; ha nincs, a katalógusé él.
  const ownDefault = new Set(kept.filter((h) => h.isDefault).map((h) => h.category));
  const hardware = kept
    .map((h) => {
      const c = catalog.get(h.id);
      const c2 = c;
      if (!c2) return h;
      const merged: Hardware = { ...c2, price: h.price ?? c2.price, isDefault: h.isDefault ?? (ownDefault.has(c2.category) ? undefined : c2.isDefault) };
      if (c2.drawer && h.drawer) {
        const priceByCode = new Map(h.drawer.lengths.map((l) => [l.code, l.price]));
        const sidePriceByCode = new Map(h.drawer.lengths.map((l) => [l.sideCode ?? '', l.sidePrice]));
        merged.drawer = {
          ...c2.drawer,
          backFixingPrice: h.drawer.backFixingPrice ?? c2.drawer.backFixingPrice,
          frontFixingPrice: h.drawer.frontFixingPrice ?? c2.drawer.frontFixingPrice,
          lengths: c2.drawer.lengths.map((l) => ({
            ...l,
            price: priceByCode.get(l.code) ?? l.price,
            sidePrice: sidePriceByCode.get(l.sideCode ?? '') ?? l.sidePrice,
          })),
        };
      }
      return merged;
    });
  const hwIds = new Set(hardware.map((h) => h.id));
  return {
    materials: [...lib.materials, ...DEFAULT_MATERIALS.filter((m) => !matIds.has(m.id))],
    hardware: [...hardware, ...DEFAULT_HARDWARE.filter((h) => !hwIds.has(h.id))],
  };
}

/** Egyszeri tisztítás jelzője: a 2026-12-17-i „teszt vasalatok törlése” lefutott-e a böngészőben. */
const CLEANUP_KEY = 'butortervezo.library.tisztitas-2026-12-17';

/**
 * Egyszeri tisztítás (a 006-os SQL megfelelője a böngészőben tárolt könyvtárra): minden olyan
 * vasalat kikerül, ami nem a Blum katalógusból jön és nem az általános szerkezeti tételek egyike
 * (tesztként felvett, CRM-ből átvett tételek). Utána felvett saját tételek megmaradnak.
 */
function cleanupOnce(lib: Library): Library {
  if (localStorage.getItem(CLEANUP_KEY)) return lib;
  const clean = { ...lib, hardware: lib.hardware.filter((h) => h.id.startsWith('blum:') || STRUCTURAL_HARDWARE_IDS.has(h.id)) };
  saveLocalLibrary(clean);
  localStorage.setItem(CLEANUP_KEY, '1');
  return clean;
}

/** Helyi könyvtár (bejelentkezés nélkül): a böngészőben tárolva. */
export function loadLocalLibrary(): Library {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const lib = cleanupOnce(JSON.parse(raw) as Library);
      if (Array.isArray(lib.materials) && Array.isArray(lib.hardware) && lib.materials.length) {
        return mergeDefaults(lib);
      }
    }
  } catch {
    /* üres vagy sérült: alap könyvtár */
  }
  return { materials: DEFAULT_MATERIALS, hardware: DEFAULT_HARDWARE };
}

export function saveLocalLibrary(lib: Library): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ materials: lib.materials.filter((m) => !m.orphan), hardware: lib.hardware.filter((h) => !h.orphan) }),
    );
  } catch {
    /* tele a tároló (pl. sok nagy textúra): nem kritikus */
  }
}

/**
 * Szerveres könyvtár. Ha még üres, feltöltjük a helyi könyvtárral (ami elsőre az alap lista),
 * így a böngészőben addig felvett tételek sem vesznek el.
 */
export async function loadServerLibrary(): Promise<Library> {
  const lib = await libraryApi.load();
  if (lib.materials.length || lib.hardware.length) return mergeDefaults(lib);
  const local = loadLocalLibrary();
  // A helyben tárolt (data URL) textúrák túl nagyok a szervernek: azokat ki kell hagyni.
  const materials = local.materials.map((m) => (m.textureUrl?.startsWith('data:') ? { ...m, textureUrl: null, texture: 'solid' as const } : m));
  await libraryApi.seed(materials, local.hardware);
  return libraryApi.load();
}

/** Kép kicsinyítése textúrának (max. 1024 px, JPEG). */
export async function prepareTextureImage(file: File): Promise<{ blob: Blob; dataUrl: string; aspect: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('A kép nem olvasható.'));
      i.src = url;
    });
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.86));
    return { blob, dataUrl, aspect: h / w };
  } finally {
    URL.revokeObjectURL(url);
  }
}
