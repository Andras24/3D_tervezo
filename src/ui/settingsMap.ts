import { useStore } from '../store';

/**
 * A beállítások egyetlen térképe. Minden beállításnak EGY otthona van:
 * - a Tulajdonságok panel egy szakasza (szekrény, rekesz, projekt),
 * - a nézetsáv (csak megjelenítés),
 * - vagy egy saját ablak (Helyiség szerkesztő, Könyvtár, Szabályok).
 * Az eszközszalag és a 3D kattintás ide ugrik (`goToSetting` / `focusSection`), nem saját szerkesztőt nyit.
 */

/** Szekrény szakaszai – ugyanebben a sorrendben, az egyszerű mód lépései is így hívódnak. */
export const SEC = {
  size: 'Méret és hely',
  build: 'Felépítés',
  material: 'Anyag és szín',
  edges: 'Élzárás',
  hardware: 'Vasalatok',
  interior: 'Belső kialakítás',
  // Rekesz
  split: 'Felosztás',
  parts: 'Részek',
  shelves: 'Polcok',
  front: 'Front',
  zoneHardware: 'Rekesz vasalatai',
} as const;

/** Ezek a szakaszok a „Szekrény” fülön vannak (a többi a „Rekesz” fülön). */
export const CABINET_SECTIONS = new Set<string>([SEC.size, SEC.build, SEC.material, SEC.edges, SEC.hardware, SEC.interior]);

export type SettingHome =
  | { kind: 'cabinet'; section: string }
  | { kind: 'zone'; section: string }
  | { kind: 'project'; section: string }
  | { kind: 'room' }
  | { kind: 'view'; run: () => void; state?: () => boolean }
  | { kind: 'dialog'; open: () => void };

export interface SettingEntry {
  label: string;
  /** Kereséshez: szinonimák, kisbetűvel. */
  keys: string;
  home: SettingHome;
  /** Rövid útvonal a találati listában, pl. „Szekrény › Felépítés”. */
  where: string;
}

const s = () => useStore.getState();

const cab = (label: string, section: string, keys = ''): SettingEntry => ({ label, keys, home: { kind: 'cabinet', section }, where: `Szekrény › ${section}` });
const zone = (label: string, section: string, keys = ''): SettingEntry => ({ label, keys, home: { kind: 'zone', section }, where: `Rekesz › ${section}` });
const view = (label: string, run: () => void, state: () => boolean, keys = ''): SettingEntry => ({ label, keys, home: { kind: 'view', run, state }, where: 'Nézetsáv (a 3D nézet alján)' });

export const SETTINGS: SettingEntry[] = [
  cab('Szélesség, magasság, mélység', SEC.size, 'méret szélesség magasság mélység korpusz'),
  cab('Láb / lábazat magassága', SEC.size, 'láb lábazat magasság hátrahúzás talp'),
  cab('Hely a szobában, forgatás', SEC.size, 'elhelyezés pozíció x falmagasság faltól forgatás szög'),
  cab('Szabálykészlet', SEC.build, 'szabály készlet szabályok sablon konyha gardrób'),
  cab('Lábazat típusa (lábak, takaró, padlóig érő oldal)', SEC.build, 'láb lábazat lábazati takaró padló lábak'),
  cab('Tető: teljes lap vagy merevítőléc', SEC.build, 'tető merevítőléc léc munkalap felfekvő'),
  cab('Fenék', SEC.build, 'fenék alj'),
  cab('Hátlap (ráfekvő, horonyba, befelé)', SEC.build, 'hátlap horony nút'),
  cab('Hátlap vastagsága', SEC.build, 'hátlap vastagság mm hdf'),
  cab('Mely lapok legyenek (tető, fenék, oldalak, hátlap)', SEC.build, 'lapok oldal kikapcsol közös oldal hátlap nélkül'),
  cab('Ráütődő / közézáródó frontok', SEC.build, 'ráütődő közézáródó front rögzítés inset'),
  cab('Front hézagok, tolóajtó átfedés', SEC.build, 'hézag rés front ajtó átfedés'),
  cab('Polc visszaállás', SEC.build, 'polc visszaállás behúzás'),
  cab('Fiókdoboz méretezése (hézagok, mélység)', SEC.build, 'fiók doboz hézag mélység magasság'),
  cab('Belső fiók: távtartó léc, elő behúzása, hézag', SEC.build, 'belső fiók távtartó léc pánt beugrás behúzás ajtó mögött belső elő'),
  cab('Belső fiókelő anyaga', SEC.material, 'belső fiók elő anyag szín'),
  cab('Korpusz, front, hátlap, fiók anyaga és színe', SEC.material, 'anyag szín dekor egger korpusz front hátlap fiókdoboz'),
  cab('Élzáró anyaga', SEC.edges, 'élzáró él abs anyag szín'),
  cab('Élzárás laponként', SEC.edges, 'élzárás él lap oldal'),
  cab('Élzárás alapszabálya (csak elöl / minden él)', SEC.edges, 'élzárás stílus minden él elülső'),
  cab('Pánt, fiókrendszer, felnyíló, fogantyú', SEC.hardware, 'vasalat pánt fiók sín felnyíló aventos fogantyú tip-on blum'),
  cab('Fogantyú helye', SEC.hardware, 'fogantyú helye pozíció közép'),
  cab('Egyedi vasalat tétel', SEC.hardware, 'egyedi tétel vasalat extra'),
  cab('Rekeszek áttekintése', SEC.interior, 'belső kialakítás rekesz zóna'),
  zone('Felosztás egymás mellé / fölé', SEC.split, 'felosztás oszt válaszfal fix polc rész'),
  zone('Részek mérete, összevonás', SEC.parts, 'rész méret összevon egybevon szélesség'),
  zone('Állítható polcok száma és magassága', SEC.shelves, 'polc állítható magasság nettó'),
  zone('Front: ajtó, fiók, bukó, tolóajtó', SEC.front, 'front ajtó fiók bukó tolóajtó nyitott fiókelő'),
  zone('Fiókok száma és magassága', SEC.front, 'fiók darab magasság fiókelő'),
  zone('Belső fiók az ajtó mögé', SEC.front, 'belső fiók ajtó mögött rejtett fiók innen kihúzható gardrób'),
  zone('Belső fiók fogantyúja', SEC.front, 'belső fiók fogantyú'),
  zone('Belső fiók eleje: lapból vagy gyári fém (Blum)', SEC.front, 'belső fiók fém előlap blum legrabox merivobox antaro előlap nút nélkül előlaptartó profil'),
  zone('Belső fiók kávamagassága (amihez van fém előlaptartó)', SEC.front, 'belső fiók káva magasság oldal méret előlaptartó rögzítő M K C D'),
  cab('Fiók hossza (NL, névleges hossz)', SEC.hardware, 'fiók hossz mélység nl névleges hossz sín hossza'),
  zone('Pántok száma', SEC.zoneHardware, 'pánt darab szám'),
  zone('Csak ennek a rekesznek a vasalata', SEC.zoneHardware, 'rekesz vasalat eltérő'),
  { label: 'Falak, ablakok, ajtók, fal- és padlószín', keys: 'helyiség fal ablak ajtó boltív szín padló sarok', home: { kind: 'room' }, where: 'Helyiség szerkesztő' },
  { label: 'Anyagok, élzárók, vasalatok listája, árak', keys: 'könyvtár anyag élzáró vasalat ár import', home: { kind: 'dialog', open: () => s().setLibraryOpen(true) }, where: 'Könyvtár ablak' },
  { label: 'Alapértelmezések új szekrényekhez', keys: 'szabály szabálykészlet alapértelmezés új', home: { kind: 'dialog', open: () => s().setConstructionOpen(true) }, where: 'Beállítások › Szabályok' },
  view('Falak megjelenítése', () => s().commit((p) => ({ ...p, room: { ...p.room, showWalls: !p.room.showWalls } }), 'Falak megjelenítése'), () => s().project.room.showWalls, 'fal látszik elrejt'),
  view('Vasalatok mutatása 3D-ben', () => s().toggleHardware(), () => s().showHardware, 'vasalat pánt 3d mutat'),
  view('Méretek', () => s().toggleDims(), () => s().showDims, 'méret méretvonal'),
  view('Ajtók és fiókok nyitása', () => s().toggleDoors(), () => s().doorsOpen, 'nyit ajtó fiók'),
  view('Mágneses illesztés', () => s().toggleMagnet(), () => s().magnet, 'mágnes illesztés'),
];

/** Egyszerű, ékezet-érzéketlen keresés. */
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function searchSettings(q: string): SettingEntry[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return SETTINGS.filter((e) => {
    const hay = norm(`${e.label} ${e.keys} ${e.where}`);
    return words.every((w) => hay.includes(w));
  });
}

/**
 * Odaugrás egy beállítás otthonához: kijelölés, a megfelelő fül, a szakasz kinyílik és felvillan.
 * Ha nincs kijelölt szekrény, az első szekrényt jelöli ki. Visszaadja, sikerült-e.
 */
export function goToSetting(e: SettingEntry): string | null {
  const st = s();
  const h = e.home;
  if (h.kind === 'view') {
    h.run();
    return null;
  }
  if (h.kind === 'dialog') {
    h.open();
    return null;
  }
  if (h.kind === 'room') {
    st.enterRoom();
    return null;
  }
  if (h.kind === 'project') {
    if (st.editorMode === 'cabinet') st.exitCabinet();
    st.selectCabinet(null);
    openSection(h.section);
    return null;
  }
  if (st.editorMode === 'room') st.exitRoom();
  const st2 = s();
  const c = st2.project.cabinets.find((x) => x.id === st2.selectedCabinetId) ?? st2.project.cabinets.find((x) => !x.board);
  if (!c) return 'Ehhez előbb tegyél be egy szekrényt.';
  if (c.board) return 'Ez a beállítás szekrényhez tartozik, a kijelölt elem egy bútorlap.';
  if (h.kind === 'zone') {
    if (!st2.selectedZoneId || st2.selectedCabinetId !== c.id) st2.selectZone(c.id, c.root.id);
    s().setInspectorTab('zone');
  } else {
    if (st2.selectedCabinetId !== c.id) st2.selectCabinet(c.id);
    s().setInspectorTab('cabinet');
  }
  openSection(h.section);
  return null;
}

/** Egy Tulajdonságok-szakasz megnyitása (a panelt is bekapcsolja, ha el volt rejtve). */
export function openSection(title: string) {
  const st = s();
  if (!st.docks.inspector && st.uiMode === 'expert') st.toggleDock('inspector');
  st.focusSection(title);
}
