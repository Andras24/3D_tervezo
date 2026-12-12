import { libraryApi } from './api';
import { isRetiredBlumId } from './model/blumCatalog';
import { DEFAULT_HARDWARE, DEFAULT_MATERIALS } from './model/defaults';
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
  const hardware = lib.hardware
    .filter((h) => !isRetiredBlumId(h.id))
    .map((h) => {
      const c = catalog.get(h.id);
      return c ? { ...c, price: h.price ?? c.price, isDefault: h.isDefault } : h;
    });
  const hwIds = new Set(hardware.map((h) => h.id));
  return {
    materials: [...lib.materials, ...DEFAULT_MATERIALS.filter((m) => !matIds.has(m.id))],
    hardware: [...hardware, ...DEFAULT_HARDWARE.filter((h) => !hwIds.has(h.id))],
  };
}

/** Helyi könyvtár (bejelentkezés nélkül): a böngészőben tárolva. */
export function loadLocalLibrary(): Library {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const lib = JSON.parse(raw) as Library;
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
