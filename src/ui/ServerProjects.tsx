import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type ApiUser, type ServerProject } from '../api';
import { useStore } from '../store';
import { usedLibrary } from '../model/normalize';
import { Icon } from './icons';

type Status = { kind: 'loading' } | { kind: 'offline' } | { kind: 'anon' } | { kind: 'user'; user: ApiUser };

/** Szerveres mentés: bejelentkezés a CRM felhasználóval, tervek listája, ügyfélhez rendelés. */
export function ServerProjects() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [dialog, setDialog] = useState<'none' | 'login' | 'list'>('none');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const lastSaved = useRef<string>('');

  useEffect(() => {
    api
      .me()
      .then((r) => {
        setStatus(r.user ? { kind: 'user', user: r.user } : { kind: 'anon' });
        if (r.user) switchToServerLibrary();
      })
      .catch(() => setStatus({ kind: 'offline' }));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const switchToServerLibrary = () =>
    useStore
      .getState()
      .useServerLibrary()
      .catch((e) => setToast(e instanceof ApiError ? `Könyvtár: ${e.message}` : 'A könyvtár nem tölthető be.'));

  const save = async () => {
    const st = useStore.getState();
    const p = { ...st.project, library: usedLibrary(st.project, st.materials, st.hardware) };
    setSaving(true);
    try {
      const r = await api.save(p.serverId ?? null, p, p.serverUpdatedAt ?? null);
      lastSaved.current = p.updatedAt;
      useStore.setState((s) => ({ project: { ...s.project, serverId: r.id, serverUpdatedAt: r.updated_at ?? s.project.serverUpdatedAt } }));
      setToast('Mentve a szerverre');
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : 'Nem sikerült menteni.');
      if (e instanceof ApiError && e.status === 401) setStatus({ kind: 'anon' });
    } finally {
      setSaving(false);
    }
  };

  // Automatikus mentés a szerverre 3 percenként, ha van már mentett példány és változott a terv.
  useEffect(() => {
    if (status.kind !== 'user') return;
    const t = setInterval(async () => {
      const st = useStore.getState();
      if (!st.project.serverId || st.project.updatedAt === lastSaved.current) return;
      const p = { ...st.project, library: usedLibrary(st.project, st.materials, st.hardware) };
      try {
        const r = await api.save(p.serverId ?? null, p, p.serverUpdatedAt ?? null);
        lastSaved.current = p.updatedAt;
        useStore.setState((s) => ({ project: { ...s.project, serverUpdatedAt: r.updated_at ?? s.project.serverUpdatedAt } }));
        setToast('Automatikusan mentve a szerverre');
      } catch {
        /* a következő körben újra próbáljuk; a kézi mentés hibaüzenetet ad */
      }
    }, 180_000);
    return () => clearInterval(t);
  }, [status.kind]);

  if (status.kind === 'loading') return null;
  if (status.kind === 'offline') {
    return (
      <span className="pill" title="A szerveres mentés a feltöltött változatban működik. Addig a terv a böngészőben és fájlban menthető.">
        Helyi mód
      </span>
    );
  }

  return (
    <>
      {status.kind === 'anon' ? (
        <button className="btn" onClick={() => setDialog('login')}>
          Bejelentkezés
        </button>
      ) : (
        <div className="tb-group">
          <CustomerPicker />
          <button className="btn" onClick={() => setDialog('list')}>
            Tervek
          </button>
          <button className="btn primary" onClick={save} disabled={saving}>
            <Icon.save /> {saving ? 'Mentés…' : 'Mentés'}
          </button>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
      {dialog === 'login' && (
        <LoginDialog
          onClose={() => setDialog('none')}
          onDone={(user) => {
            setStatus({ kind: 'user', user });
            setDialog('none');
            switchToServerLibrary();
          }}
        />
      )}
      {dialog === 'list' && status.kind === 'user' && (
        <ProjectsDialog
          user={status.user}
          onClose={() => setDialog('none')}
          onLogout={async () => {
            await api.logout().catch(() => undefined);
            setStatus({ kind: 'anon' });
            useStore.getState().useLocalLibrary();
            setDialog('none');
          }}
        />
      )}
    </>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Bezárás">
            <Icon.x />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function LoginDialog({ onClose, onDone }: { onClose: () => void; onDone: (u: ApiUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Bejelentkezés" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            onDone((await api.login(email, password)).user);
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Nem sikerült.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="muted small">A CRM-es e-mail címeddel és jelszavaddal.</p>
        <label className="field">
          <span className="field-label">E-mail</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Jelszó</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="warning">{error}</div>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Belépés…' : 'Belépés'}
        </button>
      </form>
    </Modal>
  );
}

function ProjectsDialog({ user, onClose, onLogout }: { user: ApiUser; onClose: () => void; onLogout: () => void }) {
  const [items, setItems] = useState<ServerProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const currentId = useStore((s) => s.project.serverId);
  const load = (query = '') =>
    api
      .list(query)
      .then((r) => setItems(r.projects))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Nem sikerült betölteni.'));
  useEffect(() => {
    load();
  }, []);
  // Keresés gépelés közben (rövid késleltetéssel).
  useEffect(() => {
    const t = setTimeout(() => load(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const open = async (id: number) => {
    try {
      const r = await api.get(id);
      useStore.getState().loadProject({ ...r.project.data, serverId: r.project.id, serverUpdatedAt: r.project.updated_at });
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Nem sikerült megnyitni.');
    }
  };

  return (
    <Modal title="Mentett tervek" onClose={onClose}>
      <div className="modal-sub">
        <span className="muted small">Bejelentkezve: {user.name}</span>
        <button className="link-btn" onClick={onLogout}>
          Kijelentkezés
        </button>
      </div>
      <input
        className="list-search"
        placeholder="Keresés név vagy ügyfél szerint…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {error && <div className="warning">{error}</div>}
      {!items && !error && <p className="muted">Betöltés…</p>}
      {items && items.length === 0 && <p className="muted">Még nincs mentett terv.</p>}
      {items && items.length > 0 && (
        <ul className="project-list">
          {items.map((p) => (
            <li key={p.id} className={p.id === currentId ? 'on' : ''}>
              <button className="open" onClick={() => open(p.id)}>
                <MiniPlan room={p.room} />
                <span className="pl-text">
                  <b>{p.name}</b>
                  <span className="muted small">
                    {p.customer_name ? `${p.customer_name} · ` : ''}
                    {p.updated_at}
                    {p.updated_by ? ` · ${p.updated_by}` : ''}
                  </span>
                  {p.room?.width && p.room?.depth ? (
                    <span className="muted small">
                      {Math.round(p.room.width)}×{Math.round(p.room.depth)} mm helyiség
                    </span>
                  ) : null}
                </span>
              </button>
              <button
                className="icon-btn danger"
                title={p.can_edit === false ? 'Ezt a tervet más hozta létre, ezért nem törölheted' : 'Törlés'}
                disabled={p.can_edit === false}
                onClick={async () => {
                  if (!confirm(`Törlöd a(z) „${p.name}” tervet?`)) return;
                  await api.remove(p.id).catch(() => undefined);
                  if (p.id === currentId) useStore.setState((s) => ({ project: { ...s.project, serverId: null } }));
                  load();
                }}
              >
                <Icon.trash />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** Kis alaprajz-előnézet a tervlistához (a mentett helyiség falaiból). */
function MiniPlan({ room }: { room?: Partial<import('../model/types').Room> | null }) {
  const walls = room?.walls ?? [];
  if (!walls.length) return <span className="mini-plan empty" aria-hidden />;
  const xs = walls.flatMap((w) => [w.x1, w.x2]);
  const zs = walls.flatMap((w) => [w.z1, w.z2]);
  const x0 = Math.min(...xs);
  const z0 = Math.min(...zs);
  const W = Math.max(1, Math.max(...xs) - x0);
  const D = Math.max(1, Math.max(...zs) - z0);
  const pad = Math.max(W, D) * 0.08;
  return (
    <svg className="mini-plan" viewBox={`${x0 - pad} ${z0 - pad} ${W + pad * 2} ${D + pad * 2}`} aria-hidden>
      {walls.map((w) => (
        <line key={w.id} x1={w.x1} y1={w.z1} x2={w.x2} y2={w.z2} stroke="#6b6259" strokeWidth={Math.max(W, D) * 0.04} />
      ))}
    </svg>
  );
}

function CustomerPicker() {
  const customer = useStore((s) => s.project.customer);
  const commit = useStore((s) => s.commit);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [list, setList] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api
        .customers(q)
        .then((r) => setList(r.customers))
        .catch(() => setList([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, open]);
  return (
    <div className="picker">
      <button className="btn ghost" onClick={() => setOpen(!open)} title="Ügyfélhez rendelés">
        {customer ? customer.name : 'Ügyfél…'}
      </button>
      {open && (
        <div className="picker-pop">
          <input autoFocus placeholder="Ügyfél keresése" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul>
            {customer && (
              <li>
                <button
                  onClick={() => {
                    commit((p) => ({ ...p, customer: null }), 'Ügyfél törlése');
                    setOpen(false);
                  }}
                >
                  <i>Nincs ügyfél</i>
                </button>
              </li>
            )}
            {list.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => {
                    commit((p) => ({ ...p, customer: c }), 'Ügyfél kiválasztása');
                    setOpen(false);
                  }}
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
