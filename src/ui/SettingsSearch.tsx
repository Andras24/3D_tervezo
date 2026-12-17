import { useEffect, useRef, useState } from 'react';
import { goToSetting, searchSettings, type SettingEntry } from './settingsMap';
import { useStore } from '../store';

/**
 * „Hol állítom?” – beírsz egy szót (pl. lábazat, pánt, élzáró), és a kereső megmutatja, hol van
 * az a beállítás, kattintásra pedig oda is visz: kinyitja a szakaszt és felvillantja.
 */
export function SettingsSearch() {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useStore((s) => s.showHardware); // a kapcsolók állapota frissüljön a listában
  useStore((s) => s.project.room.showWalls);
  const hits = searchSettings(q).slice(0, 8);
  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 3500);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setQ('');
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);
  const pick = (e: SettingEntry) => {
    const err = goToSetting(e);
    setNote(err);
    if (e.home.kind !== 'view') setQ('');
  };
  return (
    <div className="settings-search" ref={ref}>
      <svg className="ss-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={q}
        placeholder="Hol állítom? pl. lábazat, pánt, élzáró…"
        aria-label="Beállítás keresése"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setIdx((i) => Math.min(hits.length - 1, i + 1));
          else if (e.key === 'ArrowUp') setIdx((i) => Math.max(0, i - 1));
          else if (e.key === 'Enter' && hits[idx]) pick(hits[idx]);
          else if (e.key === 'Escape') setQ('');
          else return;
          e.preventDefault();
        }}
      />
      {q && (
        <div className="ss-pop" role="listbox">
          {hits.length === 0 && <div className="ss-empty">Nincs ilyen beállítás. Próbáld másképp: pl. „ajtó”, „polc”, „szín”.</div>}
          {hits.map((h, i) => {
            const st = h.home.kind === 'view' && h.home.state ? h.home.state() : null;
            return (
              <button key={h.label} className={`ss-item ${i === idx ? 'on' : ''}`} onMouseEnter={() => setIdx(i)} onClick={() => pick(h)} role="option" aria-selected={i === idx}>
                <b>{h.label}</b>
                <small>
                  {h.where}
                  {st !== null && <span className={`ss-state ${st ? 'on' : ''}`}>{st ? 'bekapcsolva' : 'kikapcsolva'} · kattints a váltáshoz</span>}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {note && <div className="ss-note">{note}</div>}
    </div>
  );
}
