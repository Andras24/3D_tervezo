// A tervező adatmodellje. Minden méret milliméterben értendő.
// A felépítés a Polyboard logikáját követi: a korpusz belső terét zónákra
// osztjuk (függőleges válaszfalakkal vagy vízszintes fix polcokkal), és a
// zónákba kerülnek a tartalmak (állítható polcok, fiókok) és a frontok (ajtók).

export type MaterialKind = 'board' | 'back' | 'edge';
export type TextureKind = 'wood' | 'solid' | 'stone' | 'photo';

export interface Material {
  id: string;
  name: string;
  kind: MaterialKind;
  /** Lapnál a lapvastagság, élzárónál az élzáró vastagsága (mm). */
  thickness: number;
  color: string;
  texture: TextureKind;
  /** Erezet iránya számít-e (szabáskor nem forgatható). */
  grain: boolean;
  code?: string;
  /** Ár: lapnál Ft/m², élzárónál Ft/folyóméter. */
  price?: number;
  /** Táblaméret (lapanyagnál). */
  sheetLength?: number;
  sheetWidth?: number;
  /** Élzáró szélessége. */
  width?: number;
  /** Saját fotó-textúra (URL vagy data URL) és a kép szélessége valós méretben (mm). */
  textureUrl?: string | null;
  textureSize?: number;
  supplier?: string;
  note?: string;
  /** Csak a megnyitott tervből ismert (a könyvtárban már nincs benne). */
  orphan?: boolean;
}

export type HardwareCategory = 'hinge' | 'slide' | 'shelf-support' | 'connector' | 'handle' | 'leg' | 'other';

/** Egy furat a vasalat saját koordinátarendszerében (mm). */
export interface Hole {
  x: number;
  y: number;
  d: number;
  depth: number;
}

/**
 * Fiókrendszer a gyártói katalógus szerint (LW = belső korpuszszélesség, NL = névleges hossz).
 * 'box': fém kávás doboz, fából csak a fenéklap és a hátfal készül;
 * 'runner': fa fiók rejtett vezetősínnel (belső fiókszélesség és fiókhossz a képlet szerint).
 */
export interface DrawerSystem {
  kind: 'box' | 'runner';
  /** Kapható névleges hosszak a sín (és doboznál a káva-készlet) cikkszámával. */
  lengths: { nl: number; code: string; sideCode?: string }[];
  /** Doboz: fenéklap szélessége = LW − widthDeduct. Vezetősín: belső fiókszélesség = LW − widthDeduct. */
  widthDeduct: number;
  /** Doboz: fenéklap hossza = NL − lengthDeduct. Vezetősín: fiókhossz = NL − lengthDeduct. */
  lengthDeduct: number;
  /** Doboz: fahátfal szélessége = LW − backWidthDeduct. */
  backWidthDeduct?: number;
  /** Doboz: fahátfal magassága (mm). */
  backHeight?: number;
  /** Doboz: káva magassága (mm). */
  sideHeight?: number;
  /** Doboz: káva vastagsága (mm, a 3D nézethez). */
  sideThickness?: number;
}

/**
 * Felnyíló (AVENTOS) erőhordozó vagy emelőkar készlet. KH = korpuszmagasság (mm), FG = előlapsúly
 * a kétszeres fogantyúsúllyal (kg), LF (teljesítményfaktor) = KH × FG. Amelyik tartomány meg van adva,
 * annak teljesülnie kell. Az extras tételek készletenként egyszer kellenek (takarósapka, előlaprögzítő…).
 */
export interface LiftKit {
  system: string;
  /** Rendszerek sorrendje a választásnál: a kisebb az elsődleges (HK top 1, HL top 2, HS top 3). */
  rank: number;
  /** 'arm': emelőkar készlet, a rendszer erőhordozója mellé választjuk. */
  part?: 'arm';
  khMin: number;
  khMax: number;
  lfMin?: number;
  lfMax?: number;
  fgMin?: number;
  fgMax?: number;
  extras?: string[];
}

export interface Hardware {
  id: string;
  name: string;
  category: HardwareCategory;
  code?: string;
  manufacturer?: string;
  /** Ár egységenként (Ft). */
  price?: number;
  unit: string;
  /** Ebben a kategóriában ez az alapértelmezett az új korpuszoknál. */
  isDefault?: boolean;
  /** Fiókcsúszónál a csúszó hossza (mm). */
  length?: number;
  /** Furatkép (a 4. lépésben a CNC-furatokhoz). */
  drilling?: Hole[];
  /** Fiókrendszer / vezetősín katalógusadatai: ebből számoljuk a fiók lapjait. */
  drawer?: DrawerSystem;
  /** Pántnál: a pántonként szükséges szerelőtalp (vasalat-azonosító). */
  plate?: string;
  /** Felnyíló erőhordozó készlet (AVENTOS): a teljesítményfaktor és a korpuszmagasság tartománya. */
  lift?: LiftKit;
  note?: string;
  orphan?: boolean;
}

export interface HardwareChoice {
  hinge: string | null;
  slide: string | null;
  shelfSupport: string | null;
  connector: string | null;
  handle: string | null;
  leg: string | null;
  /** Egyedi tételek kézi darabszámmal. */
  extras: { id: string; hardwareId: string; qty: number }[];
}

export type SplitDir = 'v' | 'h';

export type FrontType = 'none' | 'door-left' | 'door-right' | 'door-double' | 'drawers' | 'flap' | 'sliding';

export interface Front {
  type: FrontType;
  /** Fiókok száma ('drawers'), illetve tolóajtó szárnyainak száma ('sliding'). */
  count: number;
  /**
   * Fiókelők kész magassága alulról felfelé (mm); null = automatikus (a maradék egyenlően oszlik).
   * Csak fiókoknál használt.
   */
  sizes?: (number | null)[];
}

/**
 * Szerkezeti szabályok (a Polyboard „rész szabályai” alapján): hogyan kapcsolódnak a
 * korpusz lapjai, hova kerül a hátlap, milyenek a frontok és a hézagok.
 */
export interface Construction {
  /** Tető: az oldalak között, vagy az oldalakra fektetve (teljes szélességben). */
  topJoint: 'between' | 'over';
  /** Tető helyett két merevítőléc (alsó szekrényeknél, munkalap alá). */
  topType: 'panel' | 'rails';
  railWidth: number;
  /** Fenék: az oldalak között, vagy alattuk (az oldalak a fenékre állnak). */
  bottomJoint: 'between' | 'under';
  /**
   * Lábazat: az oldalak a padlóig érnek és közéjük kerül a lábazati lap ('sides'), a korpusz
   * lábakon áll és elöl lábazati takaró van ('separate'), vagy csak lábakon áll takaró nélkül ('legs').
   * Az utóbbi kettőnél a láb magassága levonódik a korpusz magasságából.
   * 'none': nincs láb és lábazat, a korpusz az oldalaival és a fronttal a padlóra áll
   * (mint a felső szekrény); a `plinth` értéke ilyenkor nem számít.
   */
  plinthType: 'sides' | 'separate' | 'legs' | 'none';
  /** Hátlap: hátulra felszegelve, horonyba tolva, vagy befelé tolva csavarozva. */
  back: 'overlay' | 'groove' | 'inset';
  /** A horony / befelé tolt hátlap távolsága a korpusz hátsó élétől. */
  backInset: number;
  /** Horonymélység (csak horonyba tolt hátlapnál). */
  grooveDepth: number;
  /** Frontok: ráütődő (a korpusz elé) vagy közézáródó (a korpuszba). */
  frontMount: 'overlay' | 'inset';
  gaps: { top: number; bottom: number; sides: number; between: number };
  /** Tolóajtók átfedése (mm). */
  slidingOverlap: number;
  /** Korpuszlapok élzárása: csak az elülső él, vagy minden látható él. */
  carcassEdges: 'front' | 'all';
  /** Visszaállások a front síkjától (mm): állítható polc, fix polc / válaszfal. */
  setbacks: { shelf: number; fixed: number };
  /** Fiókdoboz kialakítása a zónához képest (Polyboard: Fiók kialakítás). */
  drawer: DrawerRule;
}

export interface DrawerRule {
  /** Oldalhézag a fiókcsúszónak, oldalanként. */
  sideGap: number;
  /** Felső referencia: a zóna teteje (hézaggal) vagy fix dobozmagasság. */
  topRef: 'zone' | 'height';
  topGap: number;
  height: number;
  /** Zónához igazított doboz legnagyobb magassága (0 = nincs korlát). */
  maxHeight: number;
  /** Alsó hézag a zóna aljától. */
  bottomGap: number;
  /** Hátsó referencia: csúszóhosszra kerekítve, a zóna hátuljáig (hézaggal) vagy fix mélység. */
  backRef: 'auto' | 'zone' | 'depth';
  backGap: number;
  depth: number;
}

/** Elnevezett szabálykészlet (Polyboard: Szabályok), amit a szekrények használnak. */
export interface RuleSet {
  id: string;
  name: string;
  construction: Construction;
}

/** A korpusz lapjai: jelen vannak-e (Polyboard: Lapanyagok → Jelen van). */
export interface CabinetParts {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
  back: boolean;
}

export interface Zone {
  id: string;
  /** Ha a zóna fel van osztva: 'v' = egymás mellett (válaszfal), 'h' = egymás fölött (fix polc). */
  split?: {
    dir: SplitDir;
    children: Zone[];
    /** A gyerekzónák belső mérete mm-ben; null = automatikus (a maradék egyenlően oszlik). */
    sizes: (number | null)[];
  };
  /** Állítható polcok száma (csak levélzónában). */
  shelves: number;
  /**
   * A polcok közötti nettó nyílások alulról felfelé (mm); null = automatikus.
   * Hossza `shelves + 1`; ha rövidebb vagy hiányzik, a maradék egyenlően oszlik.
   */
  shelfPositions?: (number | null)[];
  front: Front;
}

export interface Cabinet {
  id: string;
  name: string;
  /** Elhelyezés a szobában: a korpusz bal-hátsó-alsó sarka (mm). */
  x: number;
  z: number;
  /** Magasság a padlótól (pl. felső szekrénynél), mm. */
  y: number;
  /** Elforgatás a függőleges tengely körül, fokban (0, 90, 180, 270). */
  rotation: number;
  width: number;
  height: number;
  depth: number;
  /** Lábazat magassága (0 = nincs). */
  plinth: number;
  /** Lábazat hátrahúzása a front síkjától. */
  plinthSetback: number;
  /** Frontok közötti fuga. */
  gap: number;
  materials: {
    carcass: string;
    front: string;
    back: string;
    drawer: string;
    /** Élzáró a korpuszlapok látható éleire. */
    edge: string;
    /** Élzáró a frontokra. */
    frontEdge: string;
  };
  hardware: HardwareChoice;
  construction: Construction;
  /** A használt szabálykészlet (null = egyedi). */
  ruleSetId?: string | null;
  parts: CabinetParts;
  root: Zone;
  /** Egyedi lapalakok (kontúr, kivágások) a lap stabil kulcsa szerint (Panel.key). */
  shapes?: Record<string, PanelShape>;
}

/** Kivágás egy lapban (a lap síkjában, mm, a bal-alsó saroktól mérve a középpontig). */
export interface Cutout {
  id: string;
  /** rect = szögletes, rrect = lekerekített sarkú, circle = kör (átmérő = w). */
  type: 'rect' | 'rrect' | 'circle';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Saroklekerekítés sugara (rrect). */
  r: number;
}

/** Egy lap egyedi alakja: saját körvonal és kivágások. */
export interface PanelShape {
  /** A lap síkbeli mérete a szerkesztéskor (U × V); méretváltozáskor a kontúr ehhez arányosan igazodik. */
  baseU: number;
  baseV: number;
  /** Körvonal pontjai (U, V) mm-ben, null = téglalap. */
  outline: [number, number][] | null;
  cutouts: Cutout[];
}

/** Falnyílás / falra tett elem típusa. */
export type OpeningType = 'window' | 'door' | 'arch' | 'header';

/**
 * Nyílás vagy elem egy falon. A helyzet a fal belső síkján mérve: `offset` a fal
 * kezdőpontjától (a helyiségből nézve a fal bal végétől) a nyílás bal széléig.
 */
export interface WallOpening {
  id: string;
  type: OpeningType;
  offset: number;
  width: number;
  /**
   * Alsó él a padlótól: ablaknál a parapet (mellvéd) magassága, ajtónál, boltívnél és
   * felső elemnél általában 0.
   */
  bottom: number;
  /**
   * A nyílás magassága (ablak, ajtó; boltívnél az ív tetejéig). Felső elemnél az egyenes
   * tetejű átjáró magassága: fölötte a plafonig a fal maga a felső elem (szemöldök).
   */
  height: number;
  /** Boltív: az ív magassága (a nyílás tetején; szélesség/2 = félkörív). */
  rise?: number;
  /** Ajtó: melyik oldalon van a pánt (a helyiségből nézve), és befelé vagy kifelé nyílik. */
  hinge?: 'left' | 'right';
  swing?: 'in' | 'out';
  /** Ajtó: van-e ajtólap (hamis = csak nyílás, átjáró). */
  leaf?: boolean;
  /** Régi, falból kinyúló felső elem mélysége; betöltéskor átjáróvá alakul, már nem használt. */
  depth?: number;
  /** Ajtólap / ablakkeret színe (null = alapértelmezett). */
  color?: string | null;
}

/**
 * Egy fal alaprajzon: a belső (helyiség felőli) síkja a kezdőponttól a végpontig fut,
 * a vastagsága kifelé, a haladási iránytól balra esik. A helyiség a jobb oldalon van.
 */
export interface Wall {
  id: string;
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
  /** null = a helyiség magassága. */
  height: number | null;
  /** null = a helyiség falszíne. */
  color: string | null;
  openings: WallOpening[];
}

export interface Room {
  /** A falak befoglaló mérete (a régi tervekben ebből készül a négy fal). */
  width: number;
  depth: number;
  height: number;
  floor: string;
  wall: string;
  showWalls: boolean;
  walls?: Wall[];
}

/** Költségbecslés beállításai a Költség fülhöz. */
export interface CostSettings {
  /** Munkadíj az anyagköltség százalékában. */
  labourPercent: number;
  /** Kerekítés a végösszegen (Ft, 0 = nincs). */
  rounding: number;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  customer?: { id: number; name: string } | null;
  /** A szerveren tárolt példány azonosítója (ha már mentve lett). */
  serverId?: number | null;
  /** A szerveren utoljára mentett változat ideje (ütközésvédelemhez). */
  serverUpdatedAt?: string | null;
  room: Room;
  /** Alapértelmezett szerkezeti szabályok az új szekrényekhez. */
  construction?: Construction;
  /** Elnevezett szabálykészletek; az első az alapértelmezett, ha nincs külön megadva. */
  ruleSets?: RuleSet[];
  defaultRuleSetId?: string;
  cabinets: Cabinet[];
  /** Költségbecslés beállításai (munkadíj, kerekítés). */
  costSettings?: CostSettings;
  /** A tervben használt anyagok és vasalatok pillanatképe (hogy a terv a könyvtár változása után is megnyitható legyen). */
  library?: { materials: Material[]; hardware: Hardware[] };
  updatedAt: string;
}

/** Egy lap éle a korpusz koordinátarendszerében (az élzárás szempontjából). */
export type PanelEdgeSide = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export type PanelRole =
  | 'side'
  | 'top'
  | 'bottom'
  | 'back'
  | 'plinth'
  | 'rail'
  | 'divider'
  | 'fixed-shelf'
  | 'shelf'
  | 'door'
  | 'drawer-front'
  | 'drawer-side'
  | 'drawer-back'
  | 'drawer-front-inner'
  | 'drawer-bottom';

/** Egy legyártandó lap. Helyzet és méret a korpusz koordinátarendszerében (mm). */
export interface Panel {
  id: string;
  cabinetId: string;
  zoneId?: string;
  role: PanelRole;
  name: string;
  materialId: string;
  /** Középpont: x jobbra, y fel, z előre (a front felé). */
  center: [number, number, number];
  /** Kiterjedés a három tengely mentén. */
  size: [number, number, number];
  /** Szabásjegyzék szerinti hossz (erezettel párhuzamos) és szélesség. */
  length: number;
  width: number;
  thickness: number;
  /** Élzárt élek száma a hossz (L) és szélesség (W) mentén: 0..2. */
  edgesL: number;
  edgesW: number;
  /** Az élzárt élek élzárója. */
  edgeId?: string;
  /** Mely fizikai élek kaptak élzárást (a szabásjegyzék feliratához). */
  bandedEdges?: PanelEdgeSide[];
  /** Ajtók: melyik oldalon van a pánt (a 3D nyitáshoz). */
  hinge?: 'left' | 'right' | 'top' | 'slide';
  /** Tolóajtónál: mennyit csúszik nyitáskor (mm, előjeles). */
  slide?: number;
  /** Stabil kulcs (zóna + szerep + sorszám): ehhez kötődik az egyedi lapalak. */
  key: string;
  /** Egyedi alak, ha van. */
  shape?: PanelShape;
}

/** Egy zóna kiszámolt helyzete a korpuszon belül. */
export interface ZoneBox {
  zoneId: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Melyik oldalon határolja a korpusz külső lapja (és nem belső válaszfal/polc). */
  outer: { left: boolean; right: boolean; bottom: boolean; top: boolean };
  depth: number;
  leaf: boolean;
  level: number;
  /**
   * Levélzóna nettó (hasznos) nyílásai alulról felfelé: a fenék/tető és a polcok közötti
   * szabad magasság, a bútorlapok vastagsága nélkül.
   */
  openings?: { y0: number; y1: number }[];
}
