import type { TableId } from "../core/types";

/**
 * The city plan: downtown Memphis as it lies on the river, drawn half size, and Orange
 * Mound out east.
 *
 * The Mississippi is along the top (-Z), the way it is along the west side of downtown, so the
 * map is real Memphis turned a quarter so the river is up: +X is north, +Z is east, away from
 * the river. The streets that run beside the river (Riverside, Front, Main, 2nd, B.B. King, 4th,
 * Danny Thomas) are the ones at a fixed Z; the cross streets that run from the river inland
 * (Beale, Union, Madison, Poplar and the rest) are the ones at a fixed X, in their real order
 * from south to north.
 *
 * Everything that needs to agree on where a street or a door is reads it from here:
 * the builder, collision, traffic, the race, the minimap.
 */
/**
 * Measured from the US Census Bureau's street lines for Shelby County (TIGER/Line 2023, public
 * domain): each street's distance along the downtown grid, at one game unit to two metres. Three
 * stay where the game's designed blocks need them: Riverside is the riverfront promenade, Beale
 * is about twenty metres north of the real one, and Lamar and Park Avenue are Orange Mound's
 * streets brought in next to downtown.
 */
export const STREETS_X = [-392, -241, -140, -64, 0, 130, 185, 245, 360, 420, 535] as const;
export const STREETS_Z = [-140, -76, -12, 52, 116, 231, 399, 463, 527, 640] as const;
export const STREET_NAMES_X = [
  "Butler Ave",
  "Vance Ave",
  "MLK Ave",
  "Beale St",
  "Peabody Pl",
  "Union Ave",
  "Monroe Ave",
  "Madison Ave",
  "Jefferson Ave",
  "Adams Ave",
  "Poplar Ave",
] as const;
export const STREET_NAMES_Z = [
  "Riverside Dr",
  "Front St",
  "Main St",
  "2nd St",
  "B.B. King Blvd",
  "4th St",
  "Danny Thomas Blvd",
  "Lamar Ave",
  "Park Ave",
  "Mt Moriah Rd",
] as const;
/** Past Danny Thomas the cross streets are Orange Mound's own. */
export const STREET_NAMES_X_EAST = [
  "Hays Rd",
  "Semmes St",
  "Carnes Ave",
  "Spottswood Ave",
  "Saratoga Ave",
  "Marechal Ave",
  "Grand St",
  "Pendleton St",
  "Douglass Ave",
  "Airways Blvd",
  "Kimball Ave",
] as const;
/** Where Orange Mound starts, east of Danny Thomas. */
export const EAST_Z = 429;
/** The neighbourhood blocks were laid out nearer the river first. They moved this far east, to Orange Mound proper. */
export const OM = 411;
/** The first row of blocks that is Orange Mound (between Lamar and Park Ave and on). */
export const OM_ROW = 7;
/** Which street a cross street is called where it is. */
export const crossName = (i: number, z: number) =>
  z > EAST_Z ? STREET_NAMES_X_EAST[i]! : STREET_NAMES_X[i]!;

/** Asphalt half-width, sidewalk width, curb height. */
export const ROAD_HALF = 5.5;
export const WALK = 3.5;
export const CURB = 0.14;
export const EDGE = ROAD_HALF + WALK;
/** Lane centre offset from the street centreline. Right-hand traffic. */
export const LANE = 2.7;

/** The bank. Water is north of this. */
export const RIVER_Z = -200;
export const FAR_BANK_Z = -332;

/** Where Benji may stand. The river and the pier are handled by their own solids. */
export const WORLD = { minX: -418, maxX: 600, minZ: -230, maxZ: 936 };

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

export function rect(minX: number, maxX: number, minZ: number, maxZ: number): Rect {
  return { minX, maxX, minZ, maxZ };
}

export function inRect(r: Rect, x: number, z: number, pad = 0) {
  return x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad;
}

/** Lot inside the sidewalks of block (col, row). Columns run west to east, rows north to south. */
export function lot(col: number, row: number): Rect {
  return rect(
    STREETS_X[col]! + EDGE,
    STREETS_X[col + 1]! - EDGE,
    STREETS_Z[row]! + EDGE,
    STREETS_Z[row + 1]! - EDGE,
  );
}

/** Lot plus its ring of sidewalk: the raised slab. */
export function slab(col: number, row: number): Rect {
  return rect(
    STREETS_X[col]! + ROAD_HALF,
    STREETS_X[col + 1]! - ROAD_HALF,
    STREETS_Z[row]! + ROAD_HALF,
    STREETS_Z[row + 1]! - ROAD_HALF,
  );
}

/** SackReligious boutique on the riverfront plaza. The front faces south, the river is behind it. */
export const HQ = {
  ...rect(-30, -6, -190, -174),
  doorX: -20.4,
  frontZ: -174,
  height: 9.6,
};

export const PLAZA = rect(-40, 34, RIVER_Z, STREETS_Z[0] - ROAD_HALF);

/** 901 Court on the river. Runs north-south so the far hoop sits against the skyline. */
export const COURT = {
  cx: 62,
  cz: -177,
  halfW: 7.6,
  halfL: 14,
  rimY: 3.05,
  /** Rim centre distance in from each baseline. */
  rimIn: 1.6,
};

export const PIER = { x: -84, half: 2.1, z0: RIVER_Z, z1: -227 };
export const BAIT_SHOP = { x: -97, z: -187 };
export const TRUCKS = { x: 104, z: -158 };

/** 901 Bowl. Building in block (3, 2); the lanes are a separate room. */
export const BOWL = { ...rect(79, 113, 3, 31), doorX: 96, frontZ: 31 };
export const ARENA = { cx: 32, cz: 20, r: 19 };

/**
 * Celebration Station, off Mt. Moriah: the building on the road, the kart oval behind it, bumper boats and the
 * batting cages past that, and eight holes of golf at the back.
 */
export const STATION = {
  ...lot(6, 8),
  hall: rect(199.5, 231, 612.6, 626.6),
  door: { x: 215, z: 628.2 },
  karts: { cx: 215, cz: 598.6, halfX: 14.5, halfZ: 8.2, width: 5.2 },
  pond: rect(197.6, 214, 565.4, 581.4),
  cages: rect(217.4, 233, 565, 582),
  golf: rect(195.4, 234.6, 536.4, 561.6),
};
/** The video game lounge on the next block over: an old warehouse with a patio out back. */
export const LOUNGE = { ...lot(5, 8), hall: rect(141.5, 173.5, 600, 625.6), door: { x: 157.5, z: 627.2 } };

export const HOME = { x: -34, z: 74 + OM, w: 11, d: 8.5 };
/** The Fun House takes the whole block: the hall on Lamar, the kart track behind it. */
export const FUN = { ...rect(75, 117, 63 + OM, 84 + OM), doorX: 96, frontZ: 63 + OM };
export const KART_TRACK = { cx: 96, cz: 96 + OM, halfX: 19, halfZ: 8.2, width: 5.2 };

/** Orange Mound Park, between Lamar and Park Avenue, a block from Benji's house. */
export const PARK = { minX: -119, maxX: -73, minZ: 61 + OM, maxZ: 107 + OM, cx: -96, cz: 84 + OM };
/**
 * The playground in the park's south-west corner. The swing Benji rides hangs from `top` on
 * chains `len` long and swings north and south; the slide's chute runs south off the deck.
 * What is built and what is played both read these.
 */
export const SWING = { x: -112.95, z: 93 + OM, top: 2.72, len: 2.08 };
export const SLIDE = {
  x: -105.5,
  z: 97.5 + OM,
  deck: 1.6,
  top: { z: 0.614, y: 1.578 },
  foot: { z: 3.586, y: 0.142 },
};
/** The paved corner with the game tables, north-east of the fountain. */
export const PARK_TERRACE = { minX: -93.5, maxX: -75, minZ: 63 + OM, maxZ: 81 + OM };
/** One table per game. The regular has the north seat; Benji walks up from the south. */
export const PARK_TABLES: {
  id: TableId;
  name: string;
  x: number;
  z: number;
  seats: 2 | 4;
  color: string;
}[] = [
  { id: "chess", name: "Chess", x: -90, z: 68 + OM, seats: 2, color: "#f4f1ea" },
  { id: "checkers", name: "Checkers", x: -84, z: 68 + OM, seats: 2, color: "#ff5a4a" },
  { id: "connect4", name: "Four in a Row", x: -78, z: 68 + OM, seats: 2, color: "#ffd166" },
  { id: "dominoes", name: "Dominoes", x: -90, z: 75.5 + OM, seats: 2, color: "#f4f1ea" },
  { id: "spades", name: "Spades", x: -84, z: 75.5 + OM, seats: 4, color: "#39ff14" },
  { id: "tictactoe", name: "Tic-Tac-Toe", x: -78, z: 75.5 + OM, seats: 2, color: "#5ac8ff" },
];

/** Interiors live far from the city so they never show through a wall. */
export const ROOM = {
  hq: { x: 0, z: 1000 },
  home: { x: 200, z: 1000 },
  bowl: { x: 400, z: 1000 },
  fun: { x: 600, z: 1000 },
  laser: { x: 800, z: 1000 },
  club: { x: 1000, z: 1000 },
  rink: { x: 1200, z: 1000 },
  mall: { x: 1400, z: 1000 },
  tower: { x: 1600, z: 1000 },
  pyramid: { x: 1800, z: 1000 },
  palace: { x: 2000, z: 1000 },
  cinema: { x: 2200, z: 1000 },
  shop: { x: 2400, z: 1000 },
  forum: { x: 2600, z: 1000 },
  lounge: { x: 2800, z: 1000 },
  station: { x: 3000, z: 1000 },
};

/** Street circuit. Clockwise from the grid on Riverside Drive. */
export const RACE_LOOP: { x: number; z: number }[] = [
  { x: -112, z: -140 },
  { x: 0, z: -140 },
  { x: 157, z: -140 },
  { x: 185, z: -112 },
  { x: 185, z: -76 },
  { x: 185, z: -40 },
  { x: 157, z: -12 },
  { x: 0, z: -12 },
  { x: -112, z: -12 },
  { x: -140, z: -40 },
  { x: -140, z: -76 },
  { x: -140, z: -112 },
];
export const RACE_MEET = { x: -104, z: -151 };

/** `arrive` is where a ride lets Benji out and which way he faces, when the spot itself is not the place to stand. */
/** The Memphian's doors on Main Street, a block up from the Orpheum: the front of the old picture house faces Main. */
export const MEMPHIAN = { x: -40, z: -21 };
/** W.C. Handy Park, on Beale between 2nd and B.B. King. */
export const HANDY = { col: 3, row: 3 };
/** The stage in Handy Park: the middle of its boards, how big they are and how high. It faces 2nd Street, up the square. */
export const BEALE_STAGE = { x: -32, z: 101, w: 16, d: 8, top: CURB + 1 };

/** The New Daisy's doors on Beale, the last front before 4th, where Tinyy is playing. The front faces the street. */
export const NEW_DAISY = { x: -55, z: 212.45 };

/**
 * The cypher in Handy Park: a sheet of lino taped down inside the Beale Street arch, a speaker,
 * and whoever is jookin on it. `r` is how far the lino reaches from its middle.
 */
export const CYPHER = { x: -41.5, z: 72.5, r: 2.7 };

/**
 * Memphis landmarks, each in its real block: FedExForum south of Beale between B.B. King and
 * 4th; the Peabody on Union between 2nd and B.B. King; AutoZone Park on Union between B.B. King
 * and 4th; the Orpheum on the corner of Main and Beale; the Lorraine Motel, now the National
 * Civil Rights Museum, by Mulberry and Butler; Court Square between Madison and Jefferson; the
 * Cotton Exchange on Front; the Pyramid on the river at the north end; Tom Lee Park on the river
 * south of Beale; Mud Island across the harbour. Middles of the buildings, on the ground.
 */
export const LANDMARKS = {
  fedex: { x: -102, z: 173 },
  peabody: { x: 105, z: 84 },
  ballpark: { x: 157, z: 173 },
  orpheum: { x: -84, z: -36 },
  lorraine: { x: -372, z: 8 },
  courtSquare: { x: 302, z: 20 },
  cotton: { x: 157, z: -44 },
  /** Past the north end of the walkable riverfront, on the water north of the I-40 bridge. */
  pyramid: { x: 710, z: -178, base: 92, height: 60 },
  tomLee: { x: -270, z: -176 },
  /** Across the Wolf River Harbor, from about Adams up to the bridge. */
  mudIsland: { minX: 360, maxX: 610, minZ: -272, maxZ: -228 },
} as const;

/**
 * Out on Mt. Moriah Road: Halle Stadium, its track round the football field, and the outdoor
 * courts beside it. The courts are full size, like the 901 Court; the north one is where a game
 * is played.
 */
export const HALLE = {
  track: { cx: -203, cz: 583.5, halfStraight: 21, radius: 23, lanes: 6, laneW: 1.22 },
  stand: rect(-232, -227.5, 552, 615),
  courts: [
    { cx: -164, cz: 560, halfW: 7.6, halfL: 14, rimY: 3.05, rimIn: 1.6 },
    { cx: -164, cz: 607, halfW: 7.6, halfL: 14, rimY: 3.05, rimIn: 1.6 },
  ],
} as const;
export const MORIAH_COURT = HALLE.courts[0];

/**
 * The Crystal Palace, the roller rink on South Third where South Memphis meets Whitehaven
 * (1981 to 2017). The hall faces Third Street with its sign up on the roof; the lot is beside it.
 */
export const RINK = { ...rect(-372, -318, 130, 166), doorX: -345, frontZ: 130, height: 8.5 };

/**
 * Adventure River, the water park out by I-40 (1985 to 1998): the wave pool, the lazy river round
 * the beach, and the slide tower with Geronimo. The water stands half a metre deep over the pool floors.
 */
export const WATERPARK = {
  lot: rect(429, 526, 536, 631),
  gate: { x: 477.5, z: 538 },
  wave: rect(436, 474, 548, 596),
  river: { cx: 500, cz: 582, halfX: 18, halfZ: 30, width: 5 },
  tower: { x: 443, z: 618, top: 16 },
  pool: rect(454, 478, 602, 628),
  waterY: 0.5,
};

/**
 * The Mid-South Fair on the old Fairgrounds, past Mt. Moriah Road: the gate and the midway down
 * the middle, Libertyland on the west side (the Zippin Pippin, the Grand Carousel, the log
 * flume, the Liberty Bell), the big rides on the east (the Ferris wheel, bumper cars, teacups,
 * the swings, the drop tower), and at the back the rodeo arena, the barns and the stage.
 */
export const FAIR = {
  ...rect(-130, 250, 656, 832),
  gate: { x: 60, z: 657 },
  midway: rect(50, 70, 660, 830),
  bell: { x: 26, z: 672 },
  carousel: { x: 4, z: 694, r: 9 },
  pippin: { station: { x: -48, z: 706 }, area: rect(-128, -40, 698, 828) },
  flume: rect(-32, 34, 752, 828),
  ferris: { x: 112, z: 702, r: 16, hub: 19 },
  bumper: rect(132, 172, 668, 700),
  teacups: { x: 198, z: 686, r: 8 },
  swings: { x: 230, z: 692, r: 9 },
  drop: { x: 232, z: 734, h: 40 },
  kiddie: { x: 100, z: 742 },
  stage: { x: 224, z: 768, w: 16, d: 9 },
  pigs: { x: 132, z: 756, halfX: 11, halfZ: 5.5 },
  rodeo: rect(92, 162, 782, 828),
  barns: rect(176, 246, 802, 828),
  zoo: rect(176, 202, 784, 798),
  food: [
    { id: "turkey", name: "Smoked Turkey Legs", price: 6, z: 682 },
    { id: "pronto", name: "Pronto Pups", price: 4, z: 698 },
    { id: "funnel", name: "Funnel Cakes", price: 5, z: 714 },
    { id: "cotton", name: "Cotton Candy", price: 3, z: 730 },
    { id: "apple", name: "Candied Apples", price: 3, z: 746 },
    { id: "lemon", name: "Fresh-Squeezed Lemonade", price: 3, z: 762 },
  ],
  striker: { x: 78, z: 684 },
  /** The show ring: the stunt dogs, with the clowns and the magic and puppet booth beside it. */
  shows: { x: 182, z: 730, r: 8 },
  krystal: { x: 80, z: 722 },
} as const;

/**
 * The back of Libertyland, on past the end of the midway: the promenade across the front, a row of
 * rides along it, a second row behind, the Revolution at the west end and Casey's Cannonball
 * steaming round the lot of it. Behind the campus and the gardens either side there is nothing.
 */
export const LIBERTY = { ...rect(-130, 250, 832, 934), cx: 60, walk: rect(-122, 242, 845, 857), back: rect(-36, 242, 886, 893) } as const;
/** What else there is to eat, along the promenade. */
export const LIBERTY_FOOD = [
  { id: "corn", name: "Roasted Corn", price: 4, x: -92 },
  { id: "oreo", name: "Deep-Fried Oreos", price: 5, x: -81 },
  { id: "nachos", name: "BBQ Nachos", price: 6, x: -70 },
  { id: "snow", name: "Snow Cones", price: 2, x: -59 },
  { id: "pickle", name: "Fried Pickles", price: 4, x: 86 },
  { id: "kettle", name: "Kettle Corn", price: 4, x: 97 },
  { id: "chop", name: "Pork Chop on a Stick", price: 6, x: 168 },
  { id: "custard", name: "Frozen Custard", price: 3, x: 179 },
] as const;
/** The land past the old edge of the map that is only Libertyland's. */
export const OLD_EDGE = 852;

/**
 * The Memphis Zoo in Overton Park, out north-east of downtown (up and to the right with the river
 * at the top). The Egyptian temple front looks down Jefferson; inside, a plaza, with Cat Country
 * just to the left, the way it is.
 */
export const ZOO = {
  ...rect(263, 459, 650, 834),
  gate: { x: 360, z: 675.5 },
} as const;

/**
 * Out past the zoo: Clarence Saunders's Pink Palace, looking back down the street at the city, and
 * the Memphis Botanic Garden behind it.
 */
export const PALACE = { ...rect(463, 599, 650, 742), cx: 535 } as const;
export const PALACE_DOOR = { x: 535, z: 703.6 };
export const GARDEN = { ...rect(463, 599, 742, 850), cx: 535, pond: { x: 535, z: 821 } } as const;
/** The University of Memphis, on the open ground past Mt. Moriah. */
export const CAMPUS = { ...rect(-409, -150, 650, 850), cx: -275, fountain: { x: -275, z: 716 } } as const;
/** The big bronze tiger outside the University Center, and the painted ones down the mall. */
export const CAMPUS_TOM = { x: -340, z: 732 };
export const TIGERS = (
  [
    ["Tiger Blue", "Blue with grey stripes, the school colors. Students rub the nose before finals. It has not been proven to help."],
    ["Night on the River", "The bridge with its lights on, painted right round the ribs."],
    ["Blues Tiger", "Piano keys down both sides. If you growl low enough it is in B flat."],
    ["Iris", "The Tennessee state flower, about two dozen of them."],
    ["Quilt Tiger", "A star in every block, like the ones on somebody's grandmother's bed."],
    ["Hardwood", "Painted like the floor of a gym, free-throw line and all."],
    ["Mississippi", "The river from one bank to the other. It took a lot of blue."],
    ["The Centennial Tiger", "1912 to 2012. The painted tigers were put out for the school's hundredth birthday, each one for a year of its history."],
  ] as const
).map(([name, say], i) => ({ name, say, x: -275 + (i % 2 ? 12 : -12), z: [664, 680, 742, 756][Math.floor(i / 2)]!, yaw: Math.PI }));
/** The Overton Park Shell, across the street from the zoo. */
export const SHELL = { ...lot(8, 8), cx: 390, stageZ: 617, w: 17, top: 1.25 } as const;
/** Shelby Farms: the bison range up by the river side, Hyde Lake below it. */
const FARM = lot(9, 5);
export const SHELBY = {
  ...FARM,
  cx: (FARM.minX + FARM.maxX) / 2,
  range: rect(FARM.minX + 2, FARM.maxX - 2, FARM.minZ + 2, FARM.minZ + 35),
  wheel: { x: FARM.maxX - 14, z: FARM.maxZ - 6.5 },
} as const;
export const HYDE = { x: SHELBY.cx, z: FARM.minZ + 88, rx: 33, rz: 27 } as const;

/** Beale Street Landing, at the foot of Beale on the river, with a riverboat tied up beside it. */
// South of the MEMPHIS letters and the bait shop at the foot of Beale, so the sign stands clear;
// the riverboat moors downstream of it, away from the fishing pier.
export const LANDING = {
  x: -116,
  z0: RIVER_Z,
  z1: -222,
  w: 18,
  boat: { x: -140, z: -238, len: 44 },
};
/** The Big River Crossing: the walk and bike path on the Harahan Bridge, just north of the I-55 bridge. */
export const CROSSING = { x: WORLD.minX - 34 };


/**
 * Lost Memphis: places that are gone (and a few old ones still standing), put back on blocks that
 * were ordinary houses or offices. Each is built in a frame that faces its street: local +Z is
 * the street, local -Z runs back into the lot, local X runs along the frontage. `north` means the
 * front looks toward the river side of the block (-Z), `south` the other way.
 */
export type SiteId =
  | "shoe"
  | "cherokee"
  | "superd"
  | "seessels"
  | "bigstar"
  | "imperial"
  | "appletree"
  | "mall"
  | "gibsons"
  | "lamar"
  | "tower"
  | "mendenhall"
  | "crosstown"
  | "clayborn"
  | "churchpark"
  | "mason"
  | "fourway"
  | "drivein"
  | "graceland"
  | "victorian"
  | "slavehaven"
  | "elmwood"
  | "wells";
export type Site = {
  id: SiteId;
  name: string;
  /** The line over the plaque. */
  kicker: string;
  text: string;
  col: number;
  row: number;
  face: "north" | "south";
  /** Where the plaque stands, in the site's frame. */
  plaque: { lx: number; lz: number };
  color: string;
};
export const SITES: Record<SiteId, Site> = {
  shoe: {
    id: "shoe",
    name: "The Enchanted Shoe",
    kicker: "LOST MEMPHIS",
    text: "From 1965 to about 1996 a walk-in shoe stood at 2995 Lamar Avenue: cream-white concrete over wire forms, with a steep dark roof, a crooked chimney, a little balcony over the laces, and a door on either side of the heel.",
    col: 8,
    row: 7,
    face: "north",
    plaque: { lx: 14, lz: -0.9 },
    color: "#f3e8d6",
  },
  cherokee: {
    id: "cherokee",
    name: "Cherokee Lanes",
    kicker: "LOST MEMPHIS",
    text: "Cherokee Lanes on Lamar had 50 lanes, the most in Memphis, and was the sister house to Imperial Lanes. The arrow out front promised a snack bar, a coffee shop and special rates after midnight.",
    col: 7,
    row: 7,
    face: "north",
    plaque: { lx: -18, lz: -0.9 },
    color: "#7fa8a2",
  },
  superd: {
    id: "superd",
    name: "Super D & Ike's",
    kicker: "LOST MEMPHIS",
    text: "Super D Drugs and its sister brand, Ike's Deep Discount Drug, were Memphis's own discount drugstore chains.",
    col: 9,
    row: 7,
    face: "north",
    plaque: { lx: 0, lz: -0.9 },
    color: "#e0262a",
  },
  seessels: {
    id: "seessels",
    name: "Seessel's",
    kicker: "LOST MEMPHIS",
    text: "Seessel's was Memphis's own independent grocery from 1858 to 2002: a hundred and forty-four years of feeding the city.",
    col: 7,
    row: 6,
    face: "south",
    plaque: { lx: 40, lz: -0.9 },
    color: "#c4355f",
  },
  bigstar: {
    id: "bigstar",
    name: "Big Star",
    kicker: "LOST MEMPHIS",
    text: "Big Star was a Southern supermarket chain that began in 1937. The Memphis band Big Star took its name from the one by the recording studio. In 1995 every Big Star in Memphis became a Super-Lo or a Piggly Wiggly.",
    col: 1,
    row: 7,
    face: "north",
    plaque: { lx: 26, lz: -0.9 },
    color: "#1a6fb0",
  },
  imperial: {
    id: "imperial",
    name: "Imperial Lanes",
    kicker: "LOST MEMPHIS · 4700 SUMMER AVE",
    text: "Imperial Lanes opened at 4700 Summer Avenue, near Stratford, in December 1958. It had 48 lanes, hosted the first PBA national championship in 1960, kept score by hand to the end, and closed in 2009.",
    col: 7,
    row: 8,
    face: "south",
    plaque: { lx: -20, lz: -0.9 },
    color: "#c9d2dc",
  },
  appletree: {
    id: "appletree",
    name: "Appletree Cinema",
    kicker: "LOST MEMPHIS",
    text: "Malco's Appletree Cinema opened in December 1991 in the Apple Tree Shopping Center at Mt. Moriah and Hickory Hill: twelve screens and no frills. It closed in November 2000.",
    col: 2,
    row: 8,
    face: "south",
    plaque: { lx: 20, lz: -0.9 },
    color: "#e0453a",
  },
  mall: {
    id: "mall",
    name: "Mall of Memphis",
    kicker: "LOST MEMPHIS",
    text: "The Mall of Memphis opened on American Way near Perkins in October 1981: two floors round the Ice Chalet rink, with the food court upstairs looking down on the ice. Teal after its 1991 remodel, it closed on December 24, 2003, and came down in 2004.",
    col: 4,
    row: 8,
    face: "north",
    plaque: { lx: 30, lz: -0.9 },
    color: "#2ab3b0",
  },
  gibsons: {
    id: "gibsons",
    name: "Gibson's Donuts",
    kicker: "STILL HERE",
    text: "Gibson's Donuts on Mt. Moriah: the donut shop Memphis drives across town for, the red neon DONUTS sign lit day and night.",
    col: 3,
    row: 8,
    face: "south",
    plaque: { lx: 14, lz: -0.9 },
    color: "#ff8a3c",
  },
  lamar: {
    id: "lamar",
    name: "The Lamar Theatre",
    kicker: "STILL STANDING",
    text: "The Lamar Theatre was a neighbourhood movie house on Lamar Avenue. The real screen went dark long ago. In this Memphis the show is back on: go in under the marquee and pick a movie.",
    col: 6,
    row: 7,
    face: "north",
    plaque: { lx: -4, lz: -0.9 },
    color: "#5fd07a",
  },
  tower: {
    id: "tower",
    name: "The Tower on Lamar",
    kicker: "UNITED EQUIPMENT · AN ARTS TOWER",
    text: "This is the old United Equipment tower. James Dukes's community plan turns it into an arts tower, floor by floor: Live, Studio, Gather, Gallery, Teach, Chill, Celebrate, and a roof deck on top.",
    col: 0,
    row: 7,
    face: "north",
    plaque: { lx: 30, lz: -0.9 },
    color: "#e0a24a",
  },
  mendenhall: {
    id: "mendenhall",
    name: "The South Mendenhall House",
    kicker: "MEMPHIS MODERN",
    text: "The house on South Mendenhall that makes people slow down: one grey shingled wall runs up to a point like a sail, the roofs swoop to the ground on both sides of it, and a wall of glass bends round the corner behind.",
    col: 0,
    row: 8,
    face: "south",
    plaque: { lx: 9.5, lz: -0.9 },
    color: "#9aa7b4",
  },
  crosstown: {
    id: "crosstown",
    name: "Crosstown Concourse",
    kicker: "BACK FROM THE DEAD",
    text: "Sears opened this giant in 1927, a store and a mail-order house under one tower. It sat empty for years. In 2017 it came back as Crosstown Concourse: apartments, clinics, galleries, a theater and WYXR radio, round a red spiral stair.",
    col: 9,
    row: 6,
    face: "south",
    plaque: { lx: 14, lz: -0.9 },
    color: "#ff4a3a",
  },
  clayborn: {
    id: "clayborn",
    name: "Clayborn Temple",
    kicker: "1968 · I AM A MAN",
    text: "The striking sanitation workers met here in 1968 and marched from its doors, and the I AM A MAN signs were carried from here. A fire on April 28, 2025 gutted the real building. In this Memphis it stands whole.",
    col: 1,
    row: 4,
    face: "north",
    plaque: { lx: 0, lz: -0.9 },
    color: "#e6d9bc",
  },
  churchpark: {
    id: "churchpark",
    name: "Church Park",
    kicker: "BEALE AND 4TH · 1899",
    text: "Robert R. Church Sr. built this park and its auditorium in 1899, when Black Memphians were shut out of the city's own. The first NAACP branch in Tennessee was organized here in 1917.",
    col: 2,
    row: 5,
    face: "north",
    plaque: { lx: 10, lz: -0.9 },
    color: "#7ddc6a",
  },
  mason: {
    id: "mason",
    name: "Mason Temple",
    kicker: "APRIL 3, 1968",
    text: "Mason Temple is the home of the Church of God in Christ. Dr. Martin Luther King Jr. gave his last speech here, I've Been to the Mountaintop, on the stormy night of April 3, 1968.",
    col: 0,
    row: 6,
    face: "south",
    plaque: { lx: 16, lz: -0.9 },
    color: "#f2d08a",
  },
  fourway: {
    id: "fourway",
    name: "The Four Way & Royal Studios",
    kicker: "SOULSVILLE",
    text: "Irene and Clint Cleaves opened the Four Way in 1946, and everybody from Dr. King to Isaac Hayes sat down to eat. Royal Studios, in an old picture house, is where Willie Mitchell cut the records that made Al Green a star.",
    col: 1,
    row: 6,
    face: "south",
    plaque: { lx: 0, lz: -0.9 },
    color: "#ffb03a",
  },
  drivein: {
    id: "drivein",
    name: "Summer Avenue Drive-In",
    kicker: "SUMMER AVENUE",
    text: "Kemmons Wilson opened a drive-in on Summer Avenue in 1948. Four years later, up the same road, he opened the very first Holiday Inn. Tonight the lot is yours: every movie is two dollars.",
    col: 9,
    row: 4,
    face: "south",
    plaque: { lx: 0, lz: -0.9 },
    color: "#5ae0ff",
  },
  graceland: {
    id: "graceland",
    name: "Graceland",
    kicker: "WHITEHAVEN",
    text: "Built in 1939 for Dr. Thomas Moore and Ruth Moore, on land named for her aunt, Grace Toof. Elvis Presley was twenty-two when he bought it in 1957, for about a hundred thousand dollars, and put up the music gates that spring. It opened to visitors in 1982.",
    col: 0,
    row: 3,
    face: "south",
    plaque: { lx: 9, lz: -0.3 },
    color: "#f2a8bc",
  },
  victorian: {
    id: "victorian",
    name: "Victorian Village",
    kicker: "MILLIONAIRES' ROW",
    text: "Adams Avenue, when cotton money built on it. The Woodruff-Fontaine House went up in the early 1870s for a carriage maker, Amos Woodruff. The Mallory-Neely House beside it is older, from about 1852, and has twenty-five rooms.",
    col: 8,
    row: 5,
    face: "north",
    plaque: { lx: -12, lz: -0.6 },
    color: "#d8b0c8",
  },
  slavehaven: {
    id: "slavehaven",
    name: "Slave Haven",
    kicker: "BURKLE ESTATE",
    text: "Jacob Burkle, a German immigrant who ran the stockyards, lived here on North Second. By tradition, handed down more than written down, people escaping slavery hid in the cellar until they could get to the river. It has been a museum since 1997.",
    col: 9,
    row: 2,
    face: "south",
    plaque: { lx: 6, lz: -0.3 },
    color: "#c8923a",
  },
  elmwood: {
    id: "elmwood",
    name: "Elmwood Cemetery",
    kicker: "SINCE 1852",
    text: "Fifty citizens bought forty acres to make a garden of it. About 2,500 of the yellow fever dead are here, many in the open ground called No Man's Land. So are Robert Church, Shelby Foote, Maxine Smith and the photographer Ernest Withers.",
    col: 1,
    row: 5,
    face: "north",
    plaque: { lx: 9, lz: -0.4 },
    color: "#c8ccc0",
  },
  wells: {
    id: "wells",
    name: "Ida B. Wells Plaza",
    kicker: "BEALE AND FOURTH",
    text: "She was born enslaved in Mississippi in 1862, taught school in Memphis, and owned a share of a newspaper here, the Free Speech. She used it to print the truth about lynching. In 2020 she was given a Pulitzer Prize, eighty-nine years after her death.",
    col: 3,
    row: 5,
    face: "north",
    plaque: { lx: 8, lz: -0.6 },
    color: "#8a6038",
  },
};
export const SITE_LIST = Object.values(SITES);

/** Where a site's frame stands: the middle of its frontage, and which way it looks. */
export function siteFrame(s: Site) {
  const L = lot(s.col, s.row);
  return {
    ox: (L.minX + L.maxX) / 2,
    oz: s.face === "north" ? L.minZ : L.maxZ,
    yaw: s.face === "north" ? Math.PI : 0,
  };
}
/** A point given in a site's frame, in the world. */
export function sitePoint(s: Site, lx: number, lz: number) {
  const f = siteFrame(s);
  const c = Math.round(Math.cos(f.yaw));
  const sn = Math.round(Math.sin(f.yaw));
  return { x: f.ox + lx * c + lz * sn, z: f.oz - lx * sn + lz * c };
}
/** Where Benji reads a site's plaque from: the walk in front of it. */
export function plaqueSpot(s: Site) {
  return sitePoint(s, s.plaque.lx, s.plaque.lz + 1.2);
}

/**
 * The Tower on Lamar's yard, in its site's frame: the tower and its sheds at one end, the stage
 * and its lawn in the middle, the skate plaza and the mural wall at the other end.
 */
export const TOWER_YARD = {
  tower: { lx: 50, lz: -16, half: 6.5, height: 42 },
  stage: { lx: 4, lz: -39, w: 18, d: 9, top: 1.1 },
  /** Skate plaza: local rect. */
  plaza: { lx0: -63, lx1: -15, lz0: -40, lz1: -5 },
  /** The mural wall along the back of the plaza: panels side by side, painted from the front. */
  wall: { lx0: -62, lx1: -16, lz: -44, h: 4.2, panels: 6 },
};
const towerSite = SITES.tower;
/** The Tower's front doors, under the painted sign. */
export const TOWER_DOOR = sitePoint(SITES.tower, TOWER_YARD.tower.lx, TOWER_YARD.tower.lz + TOWER_YARD.tower.half + 1.3);

/** The glass corner of FedExForum on Beale: the way in to the game. */
export const FORUM_DOOR = { x: -72.2, z: 131.4 };

/** The way in at the Pyramid: the walk runs under the bridge to the doors in its south face. */
export const PYRAMID_WALK = { minX: WORLD.maxX, maxX: 661, minZ: RIVER_Z + 0.6, maxZ: -134 };
export const PYRAMID_DOOR = { x: 654.4, z: LANDMARKS.pyramid.z };

/**
 * The two places to look out over Memphis from: the roof of the Tower on Lamar, and the Lookout
 * round the tip of the Pyramid. They stand at their true height in the real city. Nothing on the
 * ground can be walked to inside these squares, so being inside one means being up on it.
 */
export type Deck = {
  id: "tower" | "pyramid";
  name: string;
  x: number;
  z: number;
  half: number;
  y: number;
  /** What stands in the middle: the elevator house, or the glass tip. */
  core: Rect;
  /** The elevator doors, then where he steps out to and the first thing he sees. */
  door: { x: number; z: number };
  out: { x: number; z: number; heading: number };
  scopes: { x: number; z: number }[];
};
const roof = sitePoint(SITES.tower, TOWER_YARD.tower.lx, TOWER_YARD.tower.lz);
export const DECKS: Record<"tower" | "pyramid", Deck> = {
  tower: {
    id: "tower",
    name: "Roof Deck at the Tower",
    ...roof,
    half: 6.5,
    y: CURB + TOWER_YARD.tower.height + 0.6,
    core: rect(roof.x - 4, roof.x, roof.z, roof.z + 4),
    door: { x: roof.x - 2, z: roof.z - 1.6 },
    out: { x: roof.x + 1.8, z: roof.z - 2.9, heading: 1.72 },
    scopes: [
      { x: roof.x + 5.3, z: roof.z - 5.3 },
      { x: roof.x + 5.3, z: roof.z + 5.3 },
    ],
  },
  pyramid: {
    id: "pyramid",
    name: "The Lookout",
    x: LANDMARKS.pyramid.x,
    z: LANDMARKS.pyramid.z,
    half: 12.4,
    y: 50,
    core: rect(LANDMARKS.pyramid.x - 8, LANDMARKS.pyramid.x + 8, LANDMARKS.pyramid.z - 8, LANDMARKS.pyramid.z + 8),
    door: { x: LANDMARKS.pyramid.x - 9.6, z: LANDMARKS.pyramid.z },
    out: { x: LANDMARKS.pyramid.x - 10.4, z: LANDMARKS.pyramid.z + 2.6, heading: -0.26 },
    scopes: [
      { x: LANDMARKS.pyramid.x - 11.3, z: LANDMARKS.pyramid.z + 6 },
      { x: LANDMARKS.pyramid.x - 11.3, z: LANDMARKS.pyramid.z - 6 },
    ],
  },
};
/** The deck this point is up on, if it is on one. */
export function deckAt(x: number, z: number): Deck | null {
  for (const d of [DECKS.tower, DECKS.pyramid])
    if (Math.abs(x - d.x) < d.half && Math.abs(z - d.z) < d.half) return d;
  return null;
}
export const TOWER_STAGE = sitePoint(towerSite, TOWER_YARD.stage.lx, TOWER_YARD.stage.lz);
/** The skate plaza in the world. */
export const SKATE_PLAZA = (() => {
  const a = sitePoint(towerSite, TOWER_YARD.plaza.lx0, TOWER_YARD.plaza.lz0);
  const b = sitePoint(towerSite, TOWER_YARD.plaza.lx1, TOWER_YARD.plaza.lz1);
  return rect(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z));
})();

export type Poi = {
  id: string;
  name: string;
  x: number;
  z: number;
  color: string;
  arrive?: { x: number; z: number; heading: number };
  /** Lost Memphis and the other old places put back: grouped together on the map and in the ride list. */
  lost?: boolean;
};

export const POIS: Poi[] = [
  {
    id: "hq",
    name: "SackReligious HQ",
    x: HQ.doorX,
    z: HQ.frontZ + 2,
    color: "#39ff14",
    arrive: { x: HQ.doorX, z: HQ.frontZ + 4.5, heading: Math.PI },
  },
  // Outside the fence at Court OG's table, turned to it: that is where a game is picked up, not out on the floor.
  {
    id: "court",
    name: "901 Court",
    x: COURT.cx,
    z: COURT.cz,
    color: "#ff8a3c",
    arrive: { x: COURT.cx + 4.6, z: COURT.cz + COURT.halfL + 5.5, heading: Math.PI },
  },
  {
    id: "pier",
    name: "Riverside Pier",
    x: PIER.x,
    z: -206,
    color: "#5ac8ff",
    arrive: { x: PIER.x, z: -203, heading: Math.PI },
  },
  // The windows are on the river side of the trucks: a ride lets him out in front of them, facing the counters.
  {
    id: "trucks",
    name: "Food Trucks",
    x: TRUCKS.x,
    z: TRUCKS.z,
    color: "#ffd166",
    arrive: { x: TRUCKS.x + 0.2, z: TRUCKS.z - 7, heading: 0 },
  },
  {
    id: "bowl",
    name: "901 Bowl",
    x: BOWL.doorX,
    z: BOWL.frontZ + 2,
    color: "#ff5ad1",
    arrive: { x: BOWL.doorX, z: BOWL.frontZ + 3.4, heading: Math.PI },
  },
  // Beside Nitro, turned to him, not on top of him.
  {
    id: "race",
    name: "Street Race & Car Meet",
    x: RACE_MEET.x,
    z: RACE_MEET.z,
    color: "#ff3b3b",
    arrive: { x: RACE_MEET.x + 2.6, z: RACE_MEET.z + 1.2, heading: -Math.PI / 2 - 0.4 },
  },
  // Out on the front lawn and at the Fun House doors, turned to them.
  {
    id: "home",
    name: "Home",
    x: HOME.x,
    z: HOME.z - HOME.d / 2 - 3,
    color: "#e0b33a",
    arrive: { x: HOME.x, z: HOME.z - HOME.d / 2 - 4.25, heading: 0 },
  },
  {
    id: "fun",
    name: "The Fun House",
    x: FUN.doorX,
    z: FUN.frontZ - 2,
    color: "#b48cff",
    arrive: { x: FUN.doorX, z: FUN.frontZ - 5, heading: 0 },
  },
  // Let out on the terrace, facing the tables.
  {
    id: "park",
    name: "Orange Mound Park",
    x: PARK.cx,
    z: PARK.cz,
    color: "#7ddc6a",
    arrive: { x: -84, z: 79.6 + OM, heading: Math.PI },
  },
  // The rec grounds on Park Avenue: let out at the hut, and at the gate between the court and the cornhole boards.
  {
    id: "putt",
    name: "Sack Putt",
    x: -32,
    z: 96 + OM,
    color: "#39ff14",
    arrive: { x: -32, z: 105.8 + OM, heading: Math.PI },
  },
  {
    id: "courts",
    name: "Park Avenue Courts",
    x: 32,
    z: 96 + OM,
    color: "#5ac8ff",
    arrive: { x: 17.9, z: 104.6 + OM, heading: Math.PI },
  },
  {
    id: "cornhole",
    name: "Cornhole Lawn",
    x: 14,
    z: 97.5 + OM,
    color: "#f3e9c8",
    arrive: { x: 14.6, z: 104.4 + OM, heading: Math.PI },
  },
  // The old picture house on Main, and the stage in Handy Park on Beale: live music at both.
  {
    id: "memphian",
    name: "The Memphian Blues Club",
    x: MEMPHIAN.x,
    z: MEMPHIAN.z + 2,
    color: "#ffb400",
    arrive: { x: MEMPHIAN.x, z: MEMPHIAN.z + 2.5, heading: Math.PI },
  },
  {
    id: "bealestage",
    name: "Live on Beale",
    x: BEALE_STAGE.x,
    z: BEALE_STAGE.z - 8,
    color: "#ff4fd8",
    arrive: { x: BEALE_STAGE.x, z: BEALE_STAGE.z - 12, heading: 0 },
  },
  {
    id: "tinyy",
    name: "Tinyy Live on Beale",
    x: NEW_DAISY.x - 1.6,
    z: NEW_DAISY.z,
    color: "#ff5f88",
    arrive: { x: NEW_DAISY.x - 3, z: NEW_DAISY.z, heading: Math.PI / 2 },
  },
  // Memphis itself: places to see, on the map and a ride away.
  {
    id: "fedex",
    name: "FedExForum",
    x: LANDMARKS.fedex.x,
    z: LANDMARKS.fedex.z,
    color: "#5a8cff",
    // By the glass corner on Beale, a few steps from the way in.
    arrive: { x: FORUM_DOOR.x + 1.8, z: FORUM_DOOR.z + 5, heading: -2.8 },
  },
  {
    id: "pyramid",
    name: "The Pyramid",
    x: LANDMARKS.pyramid.x,
    z: LANDMARKS.pyramid.z,
    color: "#bfe0ff",
    // Down the riverside road, the Pyramid standing up past the I-40 bridge.
    arrive: { x: 610, z: LANDMARKS.pyramid.z - 13, heading: 1.29 },
  },
  {
    id: "museum",
    name: "Civil Rights Museum",
    x: LANDMARKS.lorraine.x,
    z: LANDMARKS.lorraine.z,
    color: "#e8d9b0",
    arrive: { x: LANDMARKS.lorraine.x, z: LANDMARKS.lorraine.z - 14, heading: 0 },
  },
  {
    id: "ballpark",
    name: "AutoZone Park",
    x: LANDMARKS.ballpark.x,
    z: LANDMARKS.ballpark.z,
    color: "#ff8a3c",
    arrive: {
      x: STREETS_X[5] - ROAD_HALF - 3,
      z: LANDMARKS.ballpark.z + 3,
      heading: -Math.PI / 2 + Math.PI,
    },
  },
  {
    id: "tomlee",
    name: "Tom Lee Park",
    x: LANDMARKS.tomLee.x,
    z: LANDMARKS.tomLee.z,
    color: "#7ddc6a",
    arrive: { x: LANDMARKS.tomLee.x, z: LANDMARKS.tomLee.z + 6, heading: Math.PI },
  },
  // Let out on the open side of the ring, turned to the dancers.
  {
    id: "cypher",
    name: "Jookin Cypher",
    x: CYPHER.x,
    z: CYPHER.z,
    color: "#ff3b3b",
    arrive: { x: CYPHER.x + 0.6, z: CYPHER.z + 6.2, heading: Math.PI },
  },
  // Out past downtown and along the river: the places added with the real map.
  {
    id: "halle",
    name: "Halle Stadium",
    x: HALLE.track.cx,
    z: HALLE.track.cz,
    color: "#f2c230",
    arrive: {
      x: HALLE.courts[0].cx,
      z: HALLE.courts[0].cz - HALLE.courts[0].halfL - 4.2,
      heading: 0,
    },
  },
  {
    id: "rink",
    name: "Crystal Palace",
    x: RINK.doorX,
    z: RINK.frontZ - 2,
    color: "#5ae0ff",
    arrive: { x: RINK.doorX, z: RINK.frontZ - 4.2, heading: 0 },
  },
  {
    id: "waterpark",
    name: "Adventure River",
    x: WATERPARK.gate.x,
    z: WATERPARK.gate.z,
    color: "#2a8aff",
    arrive: { x: WATERPARK.gate.x, z: WATERPARK.lot.minZ - 2.4, heading: 0 },
  },
  {
    id: "zoo",
    name: "Memphis Zoo",
    x: ZOO.gate.x,
    z: ZOO.gate.z,
    color: "#e8b04a",
    arrive: { x: ZOO.gate.x, z: 651.5, heading: 0 },
  },
  {
    id: "palace",
    name: "Pink Palace",
    x: PALACE_DOOR.x,
    z: PALACE_DOOR.z,
    color: "#f2a0ac",
    arrive: { x: PALACE.cx, z: 654, heading: 0 },
  },
  {
    id: "garden",
    name: "Memphis Botanic Garden",
    x: GARDEN.cx,
    z: 752,
    color: "#7ad06a",
    arrive: { x: GARDEN.cx, z: 740.5, heading: 0 },
  },
  {
    id: "shell",
    name: "Overton Park Shell",
    x: SHELL.cx,
    z: SHELL.stageZ - 8,
    color: "#f0d8a0",
    arrive: { x: SHELL.cx, z: SHELL.minZ + 3, heading: 0 },
  },
  {
    id: "shelby",
    name: "Shelby Farms Park",
    x: SHELBY.cx,
    z: SHELBY.minZ + 39,
    color: "#8ac46a",
    arrive: { x: SHELBY.cx, z: SHELBY.minZ + 45, heading: 0 },
  },
  {
    id: "landing",
    name: "Beale Street Landing",
    x: LANDING.x,
    z: -186,
    color: "#5ac8ff",
    arrive: { x: LANDING.x + 10, z: -176, heading: Math.PI },
  },
  {
    id: "crossing",
    name: "Big River Crossing",
    x: CROSSING.x,
    z: RIVER_Z - 30,
    color: "#ff4fd8",
    arrive: { x: WORLD.minX + 6, z: -190, heading: -Math.PI / 2 },
  },
  {
    id: "playground",
    name: "Swings and Slide",
    x: -109,
    z: 96 + OM,
    color: "#ff8a5c",
    arrive: { x: -109.5, z: 90.4 + OM, heading: 0 },
  },
  // The rest of the real city: music, history, breakfast and ducks.
  {
    id: "peabody",
    name: "The Peabody Ducks",
    x: 122,
    z: LANDMARKS.peabody.z,
    color: "#ffd23a",
    arrive: { x: 123, z: LANDMARKS.peabody.z - 8, heading: 0 },
  },
  {
    id: "sun",
    name: "Sun Studio",
    x: 139,
    z: 419,
    color: "#ffd23a",
    arrive: { x: 136.8, z: 416.6, heading: Math.PI / 2 },
  },
  {
    id: "stax",
    name: "Stax · Soulsville",
    x: -316,
    z: 239,
    color: "#ff5a36",
    arrive: { x: -313, z: 237.4, heading: 0 },
  },
  {
    id: "stjude",
    name: "St. Jude",
    x: 578,
    z: 318,
    color: "#e0ae3c",
    arrive: { x: 552, z: 318, heading: Math.PI / 2 },
  },
  {
    id: "arcade",
    name: "The Arcade & Central Station",
    x: -399,
    z: 14,
    color: "#ff5a7a",
    arrive: { x: -398.6, z: 20.6, heading: -Math.PI / 2 },
  },
  {
    id: "trolley",
    name: "Main Street Trolley",
    x: -92,
    z: STREETS_Z[2] + 7,
    color: "#c2453a",
    arrive: { x: -95.4, z: STREETS_Z[2] + 7.6, heading: Math.PI },
  },
  {
    id: "campus",
    name: "University of Memphis",
    x: CAMPUS.cx,
    z: CAMPUS.minZ + 6,
    color: "#5a8cff",
    arrive: { x: CAMPUS.cx, z: CAMPUS.minZ + 1.4, heading: 0 },
  },
  {
    id: "armypark",
    name: "Army Park · 1866 Marker",
    x: STREETS_X[0] - 8,
    z: 66,
    color: "#e8e6de",
    arrive: { x: STREETS_X[0] - 7, z: 74, heading: -2.5 },
  },
  {
    id: "libertyland",
    name: "Libertyland",
    x: LIBERTY.cx,
    z: LIBERTY.walk.minZ + 6,
    color: "#ff5a5a",
    arrive: { x: LIBERTY.cx, z: LIBERTY.walk.minZ + 7, heading: 0 },
  },
  {
    id: "station",
    name: "Celebration Station",
    x: STATION.door.x,
    z: STATION.door.z,
    color: "#ffd23a",
    arrive: { x: STATION.door.x + 2.4, z: STATION.door.z + 2.6, heading: Math.PI },
  },
  {
    id: "lounge",
    name: "Player Two Lounge",
    x: LOUNGE.door.x,
    z: LOUNGE.door.z,
    color: "#b48cff",
    arrive: { x: LOUNGE.door.x + 2.2, z: LOUNGE.door.z + 3, heading: Math.PI },
  },
  ...SITE_LIST.map((s): Poi => {
    const at = plaqueSpot(s);
    const look = siteFrame(s).yaw + Math.PI;
    const p = sitePoint(s, s.plaque.lx, 2.4);
    return { id: s.id, name: s.name, x: at.x, z: at.z, color: s.color, lost: true, arrive: { x: p.x, z: p.z, heading: look } };
  }),
  {
    id: "skateplaza",
    name: "Skate Plaza at the Tower",
    x: (SKATE_PLAZA.minX + SKATE_PLAZA.maxX) / 2,
    z: SKATE_PLAZA.minZ - 2,
    color: "#ffd23a",
    lost: true,
    arrive: { x: (SKATE_PLAZA.minX + SKATE_PLAZA.maxX) / 2, z: STREETS_Z[7] + ROAD_HALF + 1.6, heading: 0 },
  },
];

/** Out in the street, or within `pad` of it. */
export const inRoad = (x: number, z: number, pad: number) => {
  const w = ROAD_HALF + pad;
  if (z < STREETS_Z[0] - w || z > STREETS_Z[STREETS_Z.length - 1]! + w) return false;
  return STREETS_Z.some((s) => Math.abs(z - s) < w) || STREETS_X.some((s) => Math.abs(x - s) < w);
};

/** Blocks that go by their own name. */
const NAMED: [number, number, string][] = [
  [0, 3, "Whitehaven"],
  [8, 5, "Victorian Village"],
  [1, 5, "Elmwood"],
];

export function districtAt(x: number, z: number) {
  const up = deckAt(x, z);
  if (up) return up.name;
  if (z < RIVER_Z + 1) return "On the River";
  if (inRect(WATERPARK.lot, x, z, 2)) return "Adventure River";
  if (x < STREETS_X[1] && z > STREETS_Z[5] - 8 && z < STREETS_Z[6]) return "Soulsville";
  if (x > STREETS_X[10] + 4 && z > STREETS_Z[5] - 6 && z < STREETS_Z[6]) return "St. Jude";
  if (inRect(CAMPUS, x, z, 2)) return "University of Memphis";
  if (inRect(PALACE, x, z)) return "Pink Palace";
  for (const [c, r, name] of NAMED) if (inRect(lot(c, r), x, z, 9)) return name;
  if (inRect(GARDEN, x, z)) return "Memphis Botanic Garden";
  if (inRect(SHELL, x, z, 1)) return "Overton Park";
  if (inRect(SHELBY, x, z, 1)) return "Shelby Farms";
  if (inRect(ZOO, x, z, 1)) return "Memphis Zoo · Overton Park";
  if (inRect(LIBERTY, x, z, 1)) return "Libertyland";
  if (inRect(STATION, x, z, 2)) return "Celebration Station";
  if (inRect(FAIR, x, z, 1)) return x < 40 ? "Libertyland" : "Mid-South Fair";
  if (z > STREETS_Z[8] + ROAD_HALF && x < STREETS_X[3]) return "Mt. Moriah";
  if (x < STREETS_X[1] && z > STREETS_Z[3] && z < STREETS_Z[6]) return "South Memphis";
  if (z < STREETS_Z[0] - ROAD_HALF)
    return x < -100 ? "Tom Lee Park" : x > 400 ? "The Pyramid" : "Riverfront";
  if (z > EAST_Z) return "Orange Mound";
  if (z > STREETS_Z[5] + ROAD_HALF) return "Medical District";
  if (Math.abs(x - STREETS_X[3]) < 22 && z > STREETS_Z[2] && z < STREETS_Z[5] + 12)
    return "Beale Street";
  if (x < STREETS_X[3] - 22) return "South Main";
  if (x > STREETS_X[7]) return "Uptown";
  return "Downtown";
}

export function nearestStreet(x: number, z: number) {
  let best = "";
  let bestD = 1e9;
  STREETS_X.forEach((sx, i) => {
    const d = Math.abs(x - sx);
    if (d < bestD) {
      bestD = d;
      best = crossName(i, z);
    }
  });
  STREETS_Z.forEach((sz, i) => {
    const d = Math.abs(z - sz);
    if (d < bestD) {
      bestD = d;
      best = STREET_NAMES_Z[i]!;
    }
  });
  return best;
}
