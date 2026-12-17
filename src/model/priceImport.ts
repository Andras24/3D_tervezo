import type { Hardware } from './types';

export interface PriceImportResult {
  /** Az árakkal frissített könyvtár. */
  hardware: Hardware[];
  /** Hány hardvertétel (vagy fiókrendszer cikkszám) kapott árat. */
  matched: number;
  /** Hány tétel ára változott. */
  changed: number;
  /** A CSV-ben szereplő, de a könyvtárban nem talált cikkszámok. */
  unmatched: string[];
}

/** Kis- és nagybetű, valamint ékezet nélküli alak a cikkszám-összevetéshez. */
function key(s: string): string {
  return s.trim().toLowerCase();
}

/** Számérték olvasása: szóközök, valutajelek és ezreselválasztók eltávolítása, decimális vessző. */
function parsePrice(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/[^\d,.\-]/g, '');
  if (!cleaned) return null;
  // Ha mind vessző, mind pont van, az utolsó a tizedesjel.
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = cleaned.replace(/,/g, '');
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** CSV sorokra bontása, idézőjelek kezelésével. */
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuote = !inQuote;
      }
    } else if (ch === sep && !inQuote) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Fejléc sora alapján oszlopindexek megállapítása; ha nincs fejléc, null. */
function detectHeader(row: string[]): { code: number; price: number } | null {
  const lowered = row.map((c) => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const codeIdx = lowered.findIndex((c) => /cikksz|code|artikel|termek|megnevez/.test(c));
  const priceIdx = lowered.findIndex((c) => /ar|price|netto|koltseg|ertek/.test(c));
  if (codeIdx >= 0 && priceIdx >= 0 && codeIdx !== priceIdx) return { code: codeIdx, price: priceIdx };
  return null;
}

/** CSV szöveg elemzése cikkszám → ár leképezéssé. */
export function parsePriceCsv(text: string): Map<string, number> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return new Map();
  const sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows = lines.map((l) => splitCsvLine(l, sep));
  const header = detectHeader(rows[0]);
  const codeIdx = header?.code ?? 0;
  const priceIdx = header?.price ?? 1;
  const start = header ? 1 : 0;
  const map = new Map<string, number>();
  for (let i = start; i < rows.length; i++) {
    const row = rows[i];
    if (row.length <= Math.max(codeIdx, priceIdx)) continue;
    const code = row[codeIdx].replace(/^["']|["']$/g, '').trim();
    const price = parsePrice(row[priceIdx]);
    if (!code || price === null) continue;
    map.set(key(code), price);
  }
  return map;
}

/** Az árlistát alkalmazza a hardverkatalógusra (beleértve a fiókrendszer cikkszámait). */
export function applyPriceCsv(hardware: Hardware[], text: string): PriceImportResult {
  const prices = parsePriceCsv(text);
  let matched = 0;
  let changed = 0;
  const unmatched = [...prices.keys()];
  const found = new Set<string>();
  const next = hardware.map((h) => {
    let updated = false;
    const clone: Hardware = { ...h };
    // Közvetlen cikkszám.
    if (h.code && prices.has(key(h.code))) {
      const p = prices.get(key(h.code))!;
      if (h.price !== p) changed++;
      clone.price = p;
      updated = true;
      found.add(key(h.code));
    }
    // Fiókrendszer: sín- és káva-cikkszámok.
    if (h.drawer) {
      const lengths = h.drawer.lengths.map((l) => {
        const entry = { ...l };
        if (prices.has(key(l.code))) {
          const p = prices.get(key(l.code))!;
          if (l.price !== p) changed++;
          entry.price = p;
          updated = true;
          found.add(key(l.code));
        }
        if (l.sideCode && prices.has(key(l.sideCode))) {
          const p = prices.get(key(l.sideCode))!;
          if (l.sidePrice !== p) changed++;
          entry.sidePrice = p;
          updated = true;
          found.add(key(l.sideCode));
        }
        return entry;
      });
      clone.drawer = { ...h.drawer, lengths };
      // Hátfal- és előlaprögzítő (párban).
      for (const [codeKey, priceKey] of [['backFixing', 'backFixingPrice'], ['frontFixing', 'frontFixingPrice']] as const) {
        const c = h.drawer[codeKey];
        if (c && prices.has(key(c))) {
          const p = prices.get(key(c))!;
          if (h.drawer[priceKey] !== p) changed++;
          clone.drawer[priceKey] = p;
          updated = true;
          found.add(key(c));
        }
      }
    }
    if (updated) matched++;
    return clone;
  });
  for (const code of found) {
    const i = unmatched.indexOf(code);
    if (i >= 0) unmatched.splice(i, 1);
  }
  return { hardware: next, matched, changed, unmatched };
}