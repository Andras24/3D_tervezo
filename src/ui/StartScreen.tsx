import { useMemo, useState } from 'react';
import { DEFAULT_MATERIALS, newCabinet } from '../model/defaults';
import { buildCabinet } from '../model/geometry';
import { fitsAt, placeNextTo } from '../model/snap';
import { BUILTIN_TEMPLATES, CATEGORIES, deleteOwnTemplate, loadOwnTemplates, matchTemplate, ownAsTemplate, saveOwnTemplate, type Template } from '../model/templates';
import type { Cabinet } from '../model/types';
import { useStore } from '../store';
import { FrontView } from './FrontView';
import { Icon } from './icons';

/** Sablon lerakása: a kijelölt bútor mellé jobbra (ha ott nincs hely, balra), különben az első szabad helyre. */
export function placeTemplate(t: Template) {
  const st = useStore.getState();
  const preset = t.make();
  const sel = st.project.cabinets.find((c) => c.id === st.selectedCabinetId);
  if (sel) {
    const probe = newCabinet(preset);
    for (const side of ['right', 'left'] as const) {
      const p = placeNextTo(sel, side, probe.width);
      if (fitsAt({ ...probe, ...p }, p.x, p.z, st.project.cabinets, st.project.room)) {
        // felső szekrény a saját magasságán marad
        st.addCabinet({ ...preset, x: p.x, z: p.z, rotation: p.rotation });
        return;
      }
    }
  }
  st.addCabinet(preset);
}

/** Kis elölnézeti kép egy sablonról (a valódi geometriából). */
function TemplateThumb({ t }: { t: Template }) {
  const materials = useStore((s) => s.materials);
  const geo = useMemo(() => {
    try {
      return buildCabinet(newCabinet(t.make()), materials.length ? materials : DEFAULT_MATERIALS);
    } catch {
      return null;
    }
  }, [t, materials]);
  if (!geo) return <div className="tpl-thumb" />;
  return <FrontView geo={geo} fronts="full" pad={30} className="tpl-thumb" />;
}

/**
 * Sablontár: kész bútorok kategóriánként, kereső, saját sablonok. Egy kattintás lerakja a
 * bútort (a kijelölt mellé), utána minden mérete és kialakítása szabadon állítható.
 */
export function TemplateGallery() {
  const open = useStore((s) => s.galleryOpen);
  if (!open) return null;
  return <GalleryDialog />;
}

function GalleryDialog() {
  const close = () => useStore.getState().setGalleryOpen(false);
  const selected = useStore((s) => s.project.cabinets.find((c) => c.id === s.selectedCabinetId));
  const [own, setOwn] = useState(loadOwnTemplates);
  const [cat, setCat] = useState<string>('Mind');
  const [q, setQ] = useState('');
  const [name, setName] = useState(selected?.name ?? '');
  const [saved, setSaved] = useState<string | null>(null);
  const all: Template[] = [...BUILTIN_TEMPLATES, ...own.map(ownAsTemplate)];
  const list = all.filter((t) => (cat === 'Mind' || t.category === cat) && matchTemplate(t, q));
  const count = (c: string) => all.filter((t) => t.category === c).length;
  const groups = (cat === 'Mind' ? CATEGORIES : [cat]).map((c) => ({ c, items: list.filter((t) => t.category === c) })).filter((g) => g.items.length);

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="modal gallery" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>
            <Icon.cabinet /> Sablontár
          </h2>
          <input className="gal-search" autoFocus placeholder="Keresés: pl. fiók, gardrób, 800…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (q ? setQ('') : close())} />
          <button className="icon-btn" onClick={close} title="Bezárás">
            <Icon.x />
          </button>
        </header>
        <div className="gal-body">
          <nav className="gal-cats">
            {['Mind', ...CATEGORIES].map((c) => (
              <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
                {c}
                <small>{c === 'Mind' ? all.length : count(c)}</small>
              </button>
            ))}
            <button
              className="gal-sketch"
              onClick={() => {
                close();
                useStore.getState().openSketch(null);
              }}
            >
              <Icon.drawShelf /> Inkább megrajzolom
            </button>
          </nav>
          <div className="gal-main">
            {selected && (
              <div className="gal-save">
                <span>
                  <b>Saját sablon</b> a kijelölt bútorból („{selected.name}”):
                </span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="A sablon neve" />
                <button
                  className="btn"
                  onClick={() => {
                    const t = saveOwnTemplate(selected as Cabinet, name || selected.name);
                    setOwn(loadOwnTemplates());
                    setSaved(t.name);
                    setCat('Saját sablonok');
                  }}
                >
                  <Icon.save /> Mentés sablonként
                </button>
                {saved && <span className="ok-tag">Elmentve: {saved}</span>}
              </div>
            )}
            {groups.length === 0 && <p className="muted">Nincs találat. {cat === 'Saját sablonok' && 'Saját sablont egy kijelölt bútorból menthetsz, fent.'}</p>}
            {groups.map((g) => (
              <section key={g.c}>
                <h4>{g.c}</h4>
                <div className="gal-grid">
                  {g.items.map((t) => (
                    <div key={t.key} className="gal-card">
                      <button
                        className="gal-pick"
                        title="Lerakás a tervbe"
                        onClick={() => {
                          placeTemplate(t);
                          close();
                        }}
                      >
                        <TemplateThumb t={t} />
                        <b>{t.label}</b>
                        <small>{t.hint}</small>
                      </button>
                      {t.own && (
                        <button
                          className="icon-btn danger gal-del"
                          title="Saját sablon törlése"
                          onClick={() => {
                            if (!confirm(`Törlöd a(z) „${t.label}” sablont?`)) return;
                            deleteOwnTemplate(t.key);
                            setOwn(loadOwnTemplates());
                          }}
                        >
                          <Icon.trash />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
        <footer>
          <span className="muted small">{selected ? `Az új bútor a(z) „${selected.name}” mellé kerül.` : 'Az új bútor az első szabad helyre kerül a helyiségben.'} Utána minden mérete és kialakítása állítható.</span>
        </footer>
      </div>
    </div>
  );
}

/** Üres tervnél a 3D nézet közepén: három nagy kezdőkártya. */
export function StartScreen() {
  const empty = useStore((s) => s.project.cabinets.length === 0 && s.editorMode === 'project');
  const simple = useStore((s) => s.uiMode === 'simple');
  if (!empty) return null;
  const st = () => useStore.getState();
  return (
    <div className="start-screen">
      <div className="start-box">
        <h2>Mivel kezdjük?</h2>
        <p className="muted">Válassz egy módot. Bármelyikkel kezdesz, utána minden méret és részlet szabadon állítható.</p>
        <div className="start-cards">
          <button className="start-card" onClick={() => st().setGalleryOpen(true)}>
            <StartPic kind="tpl" />
            <b>Kész bútorból</b>
            <small>Alsó, felső, gardrób, polc, komód. Egy kattintással a tervben van.</small>
          </button>
          <button className="start-card primary" onClick={() => st().openSketch(null)}>
            <StartPic kind="draw" />
            <b>Rajzold meg</b>
            <small>Elölnézetben húzd be a polcokat és válaszfalakat, aztán tegyél rá ajtót, fiókot.</small>
          </button>
          <button
            className="start-card"
            onClick={() => {
              if (simple) st().addCabinet({ name: 'Szekrény' });
              else st().setNewCabinetOpen(true);
            }}
          >
            <StartPic kind="empty" />
            <b>Üres szekrény</b>
            <small>Egy egyszerű korpusz, amit lépésről lépésre alakítasz ki.</small>
          </button>
        </div>
        <button className="link-btn" onClick={() => st().enterRoom()}>
          <Icon.room /> Előbb megadom a helyiséget (falak, ablak, ajtó)
        </button>
      </div>
    </div>
  );
}

function StartPic({ kind }: { kind: 'tpl' | 'draw' | 'empty' }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg width="96" height="72" viewBox="0 0 96 72" aria-hidden>
      {kind === 'tpl' && (
        <>
          <rect x="6" y="10" width="24" height="52" {...s} />
          <path d="M6 28h24M6 45h24" {...s} />
          <rect x="36" y="10" width="24" height="52" {...s} />
          <path d="M60 10 36 36l24 26" {...s} />
          <rect x="66" y="30" width="24" height="32" {...s} />
          <path d="M66 41h24M66 51h24M74 35.5h8M74 46h8M74 56.5h8" {...s} />
        </>
      )}
      {kind === 'draw' && (
        <>
          <rect x="18" y="6" width="44" height="60" {...s} />
          <path d="M40 6v60" {...s} strokeDasharray="4 3" />
          <path d="M18 30h22" {...s} />
          <path d="m66 44 14-14 6 6-14 14-8 2z" {...s} />
        </>
      )}
      {kind === 'empty' && (
        <>
          <path d="M24 18 44 8l30 10v40L54 66 24 58z" {...s} />
          <path d="M24 18l30 8 20-8M54 26v40" {...s} />
        </>
      )}
    </svg>
  );
}
