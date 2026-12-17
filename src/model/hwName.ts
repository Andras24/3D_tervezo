/**
 * Hosszú vasalatnév szétbontása megjelenítéshez: rövid cím + részletek.
 * Pl. „Blum LEGRABOX pure M (káva 90.5 mm) – káva-készlet NL 550 – Orionszürke matt (OG-M)”
 *  → cím „LEGRABOX pure M”, részletek [„káva-készlet NL 550”, „káva 90.5 mm”, „Orionszürke matt (OG-M)”].
 * A névben ismételt cikkszám („(71B3550)”) elmarad, mert külön oszlopban látszik.
 */
export function splitHwName(name: string, code?: string): { title: string; details: string[] } {
  let s = name.trim().replace(/^Blum\s+/, '');
  const parts = s.split(/\s+–\s+/);
  s = parts.shift() ?? '';
  const details: string[] = [];
  const extra: string[] = [];
  // a cím végén álló cikkszám
  if (code) s = s.replace(new RegExp(`\\s*\\(${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`), '');
  // „(káva 90.5 mm)” és hasonló zárójeles kiegészítők a címből a részletekbe
  s = s.replace(/\s*\((káva|magasság|NL)[^)]*\)/g, (m) => {
    extra.push(m.trim().slice(1, -1));
    return '';
  });
  // „CLIP top 110°, ráütődő” → cím + részlet
  const comma = s.indexOf(', ');
  if (comma > 0) {
    extra.push(s.slice(comma + 2));
    s = s.slice(0, comma);
  }
  details.push(...parts, ...extra);
  return { title: s.trim() || name, details: details.filter(Boolean) };
}
