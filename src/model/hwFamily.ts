import type { Hardware } from './types';

/**
 * Vasalatok csoportosítása a képes választóhoz: gyártó → család (termékcsalád) → változat (méret,
 * kivitel). A katalógus neveiből dolgozik, így a Könyvtárban felvett saját tételek is besorolódnak.
 */

export function makerOf(h: Hardware): string {
  return h.manufacturer?.trim() || 'Saját tételek';
}

const strip = (h: Hardware) => {
  let n = h.name.trim();
  const m = h.manufacturer?.trim();
  if (m && n.toLowerCase().startsWith(m.toLowerCase() + ' ')) n = n.slice(m.length + 1);
  // a cikkszám a név végén zárójelben
  if (h.code) n = n.replace(new RegExp(`\\s*\\(${h.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`), '');
  return n.trim();
};


export interface HwSplit {
  family: string;
  variant: string;
}

export function splitHardware(h: Hardware): HwSplit {
  const n = strip(h);
  if (h.category === 'hinge') {
    // Család: sorozat + nyitásszög (pl. „CLIP top BLUMOTION 110°”), vagy különleges pántfajta.
    const special: [RegExp, string][] = [
      [/szögpánt/i, 'szögpánt'],
      [/oszlopos/i, 'oszlopos pánt'],
      [/harmonika/i, 'harmonikaajtó'],
      [/üveg/i, 'üveg- / tükörajtó'],
      [/EXPANDO T/i, 'EXPANDO T (vékony ajtó)'],
      [/vastag ajtó|profilajtó/i, 'vastag / profilajtó'],
    ];
    const sp = special.find(([re]) => re.test(n));
    const series = n.match(/^(CLIP top BLUMOTION|CLIP top|CLIP|MODUL)\b/)?.[1];
    let family: string;
    let rest: string;
    if (sp) {
      family = `${series ? `${series.replace(/ BLUMOTION$/, '')} ` : ''}${sp[1]}`;
      rest = n;
    } else {
      const m = n.match(/^(.*?\d+°)\s*(.*)$/);
      family = m ? m[1] : n;
      rest = m ? m[2] : n;
    }
    const variant = rest
      .replace(/^(CLIP top BLUMOTION|CLIP top|CLIP|MODUL)\s*/, '')
      .replace(/^,\s*/, '')
      .trim();
    return { family, variant: variant || n };
  }
  if (h.drawer) {
    // „LEGRABOX pure M (káva 90.5 mm)” → család „LEGRABOX pure”, változat „M (káva 90.5 mm)”.
    const m = n.match(/^(.*?)\s+([NMKCDFH])\b(.*)$/);
    if (m && m[1].length > 2) return { family: m[1], variant: `${m[2]}${m[3]}`.trim() };
    const w = n.replace(/,/g, '').split(/\s+/);
    return { family: w[0], variant: n.slice(n.indexOf(' ') + 1) || n };
  }
  if (h.lift || h.motion || h.insert || h.pocket) {
    // Első szó (vagy két szó, ha a második is nagybetűs márkanév): AVENTOS, TIP-ON BLUMOTION, AMBIA-LINE…
    const w = n.split(/\s+/);
    const two = w.length > 2 && /^[A-ZÁÉ0-9-]{3,}$/.test(w[1]) && !/^H[A-Z]/.test(w[1]) && w[1] !== 'AVENTOS';
    const fam = two ? `${w[0]} ${w[1]}` : w[0];
    const rest = n.slice(fam.length).replace(/^\s*[–-]?\s*/, '').trim();
    return { family: fam, variant: rest || n };
  }
  // Egyéb: első szó a család (pl. „Konfirmát”, „Fogantyú”), a többi a változat.
  const w = n.replace(/,/g, '').split(/\s+/);
  return { family: w[0], variant: w.length > 1 ? n.slice(n.indexOf(' ') + 1) : n };
}

export interface HwTree {
  maker: string;
  families: { name: string; items: Hardware[] }[];
}

export function hardwareTree(list: Hardware[]): HwTree[] {
  const seen = new Set<string>();
  const out: HwTree[] = [];
  for (const h of list) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    const mk = makerOf(h);
    let t = out.find((x) => x.maker === mk);
    if (!t) out.push((t = { maker: mk, families: [] }));
    const fam = splitHardware(h).family;
    let f = t.families.find((x) => x.name === fam);
    if (!f) t.families.push((f = { name: fam, items: [] }));
    f.items.push(h);
  }
  return out;
}
