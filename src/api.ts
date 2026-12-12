import type { Hardware, Material, Project, Room } from './model/types';

// Az API a build mellett, az api/ mappában fut (ugyanazon az aldomainen).
const BASE = './api/';

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface ServerProject {
  id: number;
  name: string;
  customer_id: number | null;
  customer_name: string | null;
  updated_at: string;
  updated_by: string | null;
  /** Ki hozta létre (null = régi, gazdátlan terv). */
  created_by?: number | null;
  /** Szerkesztheti-e a bejelentkezett felhasználó. */
  can_edit?: boolean;
  /** Előnézethez a terv helyiségének adatai. */
  room?: Partial<Room> | null;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      credentials: 'same-origin',
      headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
      ...init,
    });
  } catch {
    throw new ApiError(0, 'A szerver nem érhető el.');
  }
  const ct = res.headers.get('content-type') ?? '';
  if (!ct.includes('application/json')) throw new ApiError(0, 'A szerver nem érhető el.');
  const data = await res.json();
  if (!res.ok) throw new ApiError(res.status, data.message ?? 'Hiba történt.');
  return data as T;
}

export const api = {
  me: () => call<{ user: ApiUser | null }>('auth.php?action=me'),
  login: (email: string, password: string) =>
    call<{ user: ApiUser }>('auth.php?action=login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => call<{ ok: true }>('auth.php?action=logout', { method: 'POST', body: '{}' }),
  list: (q = '') => call<{ projects: ServerProject[] }>(`projects.php${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  get: (id: number) =>
    call<{ project: { id: number; name: string; customer_id: number | null; updated_at: string; can_edit?: boolean; data: Project } }>(`projects.php?id=${id}`),
  save: (id: number | null, project: Project, expectedUpdatedAt?: string | null) =>
    call<{ id: number; updated_at?: string }>(id ? `projects.php?id=${id}` : 'projects.php', {
      method: 'POST',
      body: JSON.stringify({
        name: project.name,
        customer_id: project.customer?.id ?? null,
        data: project,
        expected_updated_at: expectedUpdatedAt ?? null,
      }),
    }),
  remove: (id: number) => call<{ ok: true }>(`projects.php?id=${id}`, { method: 'DELETE' }),
  customers: (q: string) => call<{ customers: { id: number; name: string }[] }>(`customers.php?q=${encodeURIComponent(q)}`),
};

export interface CrmFitting {
  id: number;
  name: string;
  unit: string;
  type_name: string;
}

export const libraryApi = {
  load: () => call<{ materials: Material[]; hardware: Hardware[] }>('library.php'),
  seed: (materials: Material[], hardware: Hardware[]) =>
    call<{ ok: true; seeded: boolean }>('library.php?action=seed', { method: 'POST', body: JSON.stringify({ materials, hardware }) }),
  saveMaterial: (m: Material) => call<{ ok: true }>('library.php?type=material', { method: 'POST', body: JSON.stringify(m) }),
  saveHardware: (h: Hardware) => call<{ ok: true }>('library.php?type=hardware', { method: 'POST', body: JSON.stringify(h) }),
  remove: (type: 'material' | 'hardware', id: string) =>
    call<{ ok: true }>(`library.php?type=${type}&id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
  crmFittings: () => call<{ fittings: CrmFitting[] }>('crm_fittings.php'),
  uploadTexture: async (blob: Blob): Promise<string> => {
    const fd = new FormData();
    fd.append('file', blob, 'texture.jpg');
    let res: Response;
    try {
      res = await fetch(BASE + 'texture.php', { method: 'POST', body: fd, credentials: 'same-origin' });
    } catch {
      throw new ApiError(0, 'A szerver nem érhető el.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.message ?? 'A feltöltés nem sikerült.');
    return data.url as string;
  },
};
