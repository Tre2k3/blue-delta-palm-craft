import { riderTint } from "./world/riders";
import * as THREE from "three";
import { Card } from "./actors/card";
import { StageBand } from "./actors/stageband";
import { Troupe, type Act, type Stop, type Talker } from "./actors/crowd";
import { Doings } from "./actors/doings";
import { People } from "./actors/people";
import { Traffic } from "./actors/traffic";
import { CarModel, Driver, STREET, type DriveTune } from "./actors/vehicle";
import { Puffs } from "./gfx/puffs";
import { Fireworks } from "./gfx/fx";
import { Rain } from "./gfx/rain";
import {
  BALLERS,
  BAND,
  CAST,
  COACH,
  JOOKERS,
  EVERYONE,
  PEDS,
  RESIDENTS,
  OUTFITS,
  BENJI_HEIGHT,
  SITTERS,
  SHOPPERS,
  BAGGED,
  TAGGERS,
  type CastId,
  type OutfitId,
  VENDORS,
} from "./assets/cast";
import { Sound } from "./core/audio";
import { SAVE_KEY } from "./core/keys";
import { SONGS, TUNES } from "./core/band";
import { Input, type Nav } from "./core/input";
import type {
  AlbumHud,
  HoopsKind,
  Dialogue,
  HudState,
  Live,
  Mode,
  Overlay,
  Place,
  Results,
  Reveal,
  MarkerCard,
  Save,
  Solid,
} from "./core/types";
import { TAU, clamp, damp, dampAngle, pick, wrapAngle } from "./core/util";
import { lean } from "./gfx/tex";
import { makeStage, pickQuality, qualityIsChosen, smallTouch, tooMuch, wasTooMuch, type Quality, type Stage } from "./gfx/render";
import { Lite } from "./gfx/lite";
import { Sacks } from "./play/sacks";
import { PHASES, Sky, type Phase } from "./gfx/sky";
import { Bowling } from "./play/bowling";
import { CATALOG, COLLECTION_BONUS, productById } from "./play/catalog";
import { Cornhole } from "./play/cornhole";
import { Jook } from "./play/jook";
import { FISH, Fishing } from "./play/fishing";
import { Putt } from "./play/putt";
import { BOARD, BoatRide } from "./play/boat";
import { Slide, Swing } from "./play/playground";
import { Tennis } from "./play/tennis";
import { BallPit, Bounce, KartRace } from "./play/fun";
import { BLASTERS, LaserTag, RANKS as TAG_RANKS } from "./play/lasertag";
import { CABINETS, FOOD, MOVIE_CABINETS, FOOD_TRUCKS, PRIZES, type TruckId } from "./play/goods";
import { Hoops } from "./play/hoops";
import { ClawMachine } from "./play/claw";
import { CarMeet } from "./play/carmeet";
import { Things } from "./play/things";
import { Trolleys } from "./play/trolley";
import { Streetball } from "./play/streetball";
import { raise, type Skill } from "./play/ratings";
import { bladePair } from "./play/boots";
import { RinkCrowd, Skate } from "./play/skate";
import { Floaters, Geronimo, HighDive, LazyRiver, RaftRide, Twister } from "./play/waterslide";
import { Pickup, type PickupCourt } from "./play/pickup";
import {
  BullRide,
  BumperCars,
  EatingContest,
  FairRide,
  HighStriker,
  PigRace,
  PRICE,
  TalentShow,
  type RideKind,
} from "./play/fair";
import { LibertyDay, littleRides } from "./play/liberty";
import { HISTORY, readSpot } from "./world/markers";
import { FunDay } from "./play/station";
import { LoungeNight } from "./play/bigscreen";
import { buildForumRoom, type ForumRoom } from "./world/forumroom";
import { LOUNGE_STOPS, SEAT_Y, buildLoungeRoom, type LoungeRoom } from "./world/lounge";
import { STATION_STOPS, buildStationRoom, type StationRoom } from "./world/station";
import { buildPalaceRoom, type PalaceRoom } from "./world/palaceroom";
import { PARK_STOPS } from "./world/parks";
import { GROUND_EPSILON, standHeight } from "./world/ground";
import { EXHIBITS } from "./world/zoo";
import { Doorways, waysIn } from "./world/doorways";
import { Autopilot, kerbside } from "./play/autopilot";
import { Pointer } from "./play/pointer";
import { Roam } from "./play/roam";
import { Steps } from "./play/steps";
import { Rides, onWater, overWater, underglow } from "./play/rides";
import { PinballTable, PrizeWheel, SkeeLane } from "./play/floor";
import {
  POSTCARDS,
  dailyFor,
  dailyPay,
  dayBefore,
  dayKey,
  meets,
  postcardImg,
} from "./play/extras";
import { TableGames } from "./play/tables";
import { Account } from "./net/account";
import { Crew } from "./net/crew";
import { ALL_LINES, TALK, again, castLine, chat, goodbye, nameOf } from "./play/chatter";
import { RIDES, rideById } from "./play/garage";
import { AirHockey, BagToss, BottleBash, ClownToss } from "./play/midway";
import { PopShot, Whack } from "./play/machines";
import { StreetRace } from "./play/race";
import {
  BOUNTIES,
  CHAPTERS,
  RANKS,
  RANK_PAY,
  STORE_REWARD,
  STORY,
  chapterOf,
  rankBadge,
  rankOf,
} from "./play/story";
import { buildCity, type City } from "./world/city";
import { buildSkyShow, type SkyShow } from "./world/skyshow";
import { pushCircle, pushOut, sight } from "./world/collide";
import { OPEN_SPOTS } from "./world/openspots";
import { buildClubRoom, type ClubRoom } from "./world/club";
import { buildRinkRoom, type RinkRoom } from "./world/rink";
import { buildMallRoom, type MallRoom } from "./world/mallroom";
import { DRIVEIN_STAND, FOURWAY_DOOR, CROSSTOWN_DOOR, buildDriveScreen } from "./world/heart";
import { CINEMA_DOORS, GIBSONS_DOOR, MALL_DOOR, PALETTES, paintPiece } from "./world/lost";
import { SkatePark } from "./play/skatepark";
import { buildFunRoom, buildLaserRoom, type FunRoom, type LaserRoom } from "./world/funhouse";
import { CORNHOLE, HOLES, PUTT_PAR, PUTT_STAND, TENNIS_GATE } from "./world/rec-map";
import {
  BEALE_STAGE,
  FAIR,
  ZOO,
  WATERPARK,
  BOWL,
  COURT,
  CYPHER,
  HALLE,
  RINK,
  FUN,
  HQ,
  MEMPHIAN,
  NEW_DAISY,
  OM,
  PARK,
  PARK_TABLES,
  POIS,
  RACE_MEET,
  RIVER_Z,
  ROAD_HALF,
  ROOM,
  SLIDE,
  STREETS_X,
  STREETS_Z,
  SWING,
  TRUCKS,
  WALK,
  districtAt,
  nearestStreet,
  SITES,
  SITE_LIST,
  CAMPUS,
  CAMPUS_TOM,
  FORUM_DOOR,
  TIGERS,
  SKATE_PLAZA,
  DECKS,
  PYRAMID_DOOR,
  PALACE_DOOR,
  SHELL,
  SHELBY,
  TOWER_DOOR,
  TOWER_STAGE,
  deckAt,
  type Deck,
  TOWER_YARD,
  plaqueSpot,
  siteFrame,
  sitePoint,
  type Site,
} from "./world/map";
import { Lift } from "./play/lift";
import { deckSolids } from "./world/ascend";
import { buildPyramidRoom, type PyramidRoom } from "./world/pyramidroom";
import { buildTowerRoom, type TowerRoom } from "./world/towerroom";
import {
  LANE,
  buildBowlRoom,
  buildHomeRoom,
  buildHqRoom,
  type BowlRoom,
  type HomeRoom,
  type HqRoom,
  type Room,
} from "./world/rooms";

export type Spot = {
  place: Place;
  x: number;
  z: number;
  r: number;
  label: () => string;
  act: () => void;
  when?: () => boolean;
};

/** A thing that takes over the controls and the camera until it ends. */
export interface Activity {
  hints: [string, string][];
  update(dt: number): void;
  hud(h: HudState): void;
  /** Player backed out. */
  quit(): void;
  /** A click or tap on the scene, in normalised device coordinates. */
  tap?(nx: number, ny: number): void;
  /** Benji playing it by himself: works the controls for this frame. */
  solo?(dt: number): void;
}

type Npc = { id: CastId; card: Card; place: Place; x: number; z: number; home: number };

/** The DJ's table on the Tower's stage: two decks and a mixer. */
function djTable(x: number, y: number, z: number) {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, px: number, py: number, c: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
    m.position.set(px, py, 0);
    g.add(m);
  };
  box(3, 0.95, 0.9, 0, 0.48, 0x2a1a3a);
  box(2.9, 0.06, 0.02, 0, 0.8, 0xffd23a);
  box(0.42, 0.12, 0.6, 0, 1.0, 0xb8bcc4);
  for (const s of [-0.85, 0.85]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.3 }));
    d.position.set(s, 0.99, 0);
    g.add(d);
  }
  g.position.set(x, y, z);
  return g;
}

/** Longest stretch of game time played in one go. */
const STEP = 1 / 30;

/** Who each Drop Day job belongs to. The later jobs name their own giver. */
const DROP_DAY_WHO: Record<string, CastId> = {
  meet: "kBlanco",
  deliver: "courtOg",
  hoops: "courtOg",
  fish: "uncJ",
  eat: "mamaDee",
  bowl: "strike",
  race: "nitro",
  buy: "kBlanco",
  fit: "kBlanco",
};
/** What they say about it when Benji comes up to them while it is open. */
const DROP_DAY_LINES: Record<string, string> = {
  hoops: "Package is in. Now earn the court: ten in a shootout. Sign-up table is right here.",
  fish: "Bait's at the shack, rod's on the rail. Catch me one off this pier, nephew.",
  eat: "You look hungry, baby. Order you a plate at the window.",
  bowl: "Lanes are open. Grab a ball off the rack and bowl a game.",
  race: "Three laps of Riverside Drive. Get in your car and pull up to the line when you're ready.",
};

/** Graphics from richest to lightest. The frame rate walks down this list, resolution before effects. */
const RUNGS: { quality: Quality; scale: number }[] = [
  { quality: "high", scale: 1 },
  { quality: "medium", scale: 1 },
  { quality: "medium", scale: 0.8 },
  { quality: "low", scale: 1 },
  { quality: "low", scale: 0.8 },
  { quality: "low", scale: 0.66 },
  { quality: "low", scale: 0.55 },
];
const RUNG_KEY = "sack-v2-auto-3";
/** How long a level that was too slow is left alone before it gets another chance. */
const GRUDGE = 3 * 864e5;

function loadRung() {
  try {
    const v = JSON.parse(localStorage.getItem(RUNG_KEY) ?? "null") as {
      rung?: number;
      tooSlow?: number;
      at?: number;
    } | null;
    if (v && Number.isInteger(v.rung) && v.rung! >= 0 && v.rung! < RUNGS.length)
      return { rung: v.rung!, tooSlow: Number.isInteger(v.tooSlow) && Date.now() - (v.at ?? 0) < GRUDGE ? v.tooSlow! : -1 };
  } catch {
    /* private mode */
  }
  return { rung: 1, tooSlow: -1 };
}

function saveRung(rung: number, tooSlow: number) {
  try {
    localStorage.setItem(RUNG_KEY, JSON.stringify({ rung, tooSlow, at: Date.now() }));
  } catch {
    /* private mode */
  }
}

const START = { x: -13.4, z: -160.5, heading: 0 };
/**
 * The views the lens can be put on, with its own button: how long the boom behind Benji is and how
 * high it rides, and what the chase behind a car is multiplied by.
 */
export const VIEWS = [
  { name: "Standard", boom: 6.4, up: 1.25, back: 1, rise: 1 },
  { name: "Close", boom: 4, up: 0.8, back: 0.7, rise: 0.74 },
  { name: "Wide", boom: 10, up: 2.6, back: 1.5, rise: 1.6 },
  { name: "First person", boom: 6.4, up: 1.25, back: 1, rise: 1 },
] as const;

/** The view through his own eyes. */
const EYES = 3;

const CAR_START = { x: 8, z: -151.6, heading: Math.PI / 2 };

function freshSave(): Save {
  return {
    v: 4,
    dollars: 120,
    respect: 0,
    tickets: 0,
    owned: ["sr-starter-tee"],
    outfits: ["starter"],
    wearing: "starter",
    designs: [],
    step: 0,
    flags: {},
    best: {},
    bait: 5,
    cooler: [],
    x: START.x,
    z: START.z,
    heading: START.heading,
    car: { ...CAR_START },
    ride: "coupe",
    rides: ["coupe"],
    daily: { day: "", done: false, streak: 0, last: "" },
    bounty: 0,
    played: 0,
    count: 0,
  };
}

function loadSave(): Save | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Save;
    if (s.v !== 4 || typeof s.dollars !== "number") return null;
    const out = { ...freshSave(), ...s };
    // The FRESH jersey in the store is the black 38127: anyone who already bought it has it.
    if (out.owned.includes("sr-fresh-jersey") && !out.outfits.includes("fresh_black"))
      out.outfits.push("fresh_black");
    out.outfits = out.outfits.filter((o) => o in OUTFITS);
    if (!(out.wearing in OUTFITS)) out.wearing = "starter";
    out.designs = (Array.isArray(out.designs) ? out.designs : []).slice(0, MAX_DESIGNS).map(cleanDesign);
    out.rides = out.rides.filter((id) => RIDES.some((r) => r.id === id));
    if (!out.rides.includes("coupe")) out.rides.unshift("coupe");
    if (!out.rides.includes(out.ride)) out.ride = "coupe";
    return out;
  } catch {
    return null;
  }
}

/** What the announcer calls out, by what comes up on screen. The first that fits wins. */
const CALLS: [RegExp, string][] = [
  [/ON FIRE/, "call-on-fire"],
  [/^STRIKE!/, "call-strike"],
  [/^SPARE!/, "call-spare"],
  [/^Gutter ball/, "call-gutter"],
  [/^PERFECT (RELEASE|BOOST|LAUNCH)/, "call-perfect"],
  [/^SWISH/, "call-swish"],
  [/^(BUCKET|OFF THE GLASS)/, "call-bucket"],
  [/^GO!$/, "call-go"],
  [/^FISH ON/, "call-fish-on"],
  [/New record/, "call-new-record"],
  [/(BASE IS DOWN|TOOK THEIR BASE)/, "call-base-down"],
  [/^(TAGGED|VEST DOWN)/, "call-tagged"],
  [/^YOU LEAD/, "call-you-lead"],
];

const TINT: Record<Phase, THREE.Color> = {
  golden: new THREE.Color(1, 0.9, 0.79),
  dusk: new THREE.Color(0.86, 0.79, 0.9),
  night: new THREE.Color(0.7, 0.74, 0.92),
  day: new THREE.Color(1, 1, 1),
};
const INDOOR_TINT = new THREE.Color(0.96, 0.94, 0.9);
const _v = new THREE.Vector3();
const _look = new THREE.Vector3();
const _shade = new THREE.Color();

/** The courts a game can be picked up on. "moriah" is the north court at Halle. */
import { Paths } from "./world/paths";
import { SNACK, TICKET, type Film } from "./play/films";
import { Donuts } from "./play/donuts";
import { holdSnack, snackSprite, type Snack } from "./actors/snack";
import { Projector } from "./core/projector";
import { Theater } from "./play/theater";
import { CarRadio } from "./core/radio";
import { cleanDesign, FIRST_DESIGN, MAX_DESIGNS, type Design } from "./play/design";
import { buildCinemaRoom, type CinemaRoom } from "./world/cinema";
import { buildShopRoom, type ShopRoom } from "./world/shoproom";
import { Headset } from "./xr/headset";
import { Shopping } from "./play/shopping";

export type CourtKey = "river" | "moriah" | "halle2" | "tomlee";

/** The opening flight, in seconds, and in how many steps it is made ready. */
const FLIGHT = 10.4;
const WARM = 18;
/** Under way from the first frame, and slowing all the way into the landing. */
const glide = (u: number) => 0.6 * u * (1 - u) * (1 - u) + u * u * (3 - 2 * u);

export class Game {
  readonly input = new Input();
  readonly sound = new Sound();
  readonly radio = new CarRadio(() => this.push());
  /** The film on the big screen at the picture house. */
  readonly show = new Projector(
    () => {
      const shape = this.show.showing ? this.show.shape : null;
      this.rooms.cinema.run(this.outdoors ? null : shape);
      this.lot.run(this.outdoors ? shape : null);
      this.push();
    },
    () => this.open("cinema"),
  );
  /** The screen at the drive-in, and whether that is where the film is. */
  readonly lot = buildDriveScreen();
  private outdoors = false;
  theater!: Theater;
  donuts!: Donuts;
  /** What he has from the counter at the picture house, and the picture of it in his hands. */
  private snack: Snack | null = null;
  private held: THREE.Sprite | null = null;
  /** Benji again, on the far side of the dress-up room's glass. */
  private twin!: Card;
  /** What he has on in the dress-up room that is not his yet. */
  private trying: OutfitId | null = null;
  /** Which picture house he walked into, to let him out of the same one. */
  private house: "appletree" | "lamar" = "appletree";
  readonly city: City;
  readonly scene: THREE.Scene;
  readonly stage: Stage;
  readonly camera: THREE.PerspectiveCamera;
  readonly sky: Sky;
  readonly rooms: {
    hq: HqRoom;
    home: HomeRoom;
    bowl: BowlRoom;
    fun: FunRoom;
    laser: LaserRoom;
    club: ClubRoom;
    rink: RinkRoom;
    mall: MallRoom;
    tower: TowerRoom;
    pyramid: PyramidRoom;
    palace: PalaceRoom;
    cinema: CinemaRoom;
    shop: ShopRoom;
    forum: ForumRoom;
    station: StationRoom;
    lounge: LoungeRoom;
  };
  readonly live: Live = {
    fp: {
      on: false,
      gun: 0,
      ads: 0,
      bob: 0,
      move: 0,
      kick: 0,
      flash: 0,
      reload: -1,
      sprint: 0,
      gap: 0,
      target: 0,
      hit: 0,
      hitKind: 0,
      hurt: 0,
      hurtAngle: 0,
      swayX: 0,
      swayY: 0,
      down: 0,
      fov: 72,
    },
    meter: 0,
    sweetLo: 0,
    sweetHi: 0,
    aim: 0,
    tension: 0,
    speed: 0,
    drift: 0,
    nitro: 0,
    fade: 1,
    radar: new Array<number>(48).fill(0),
    radarN: 0,
    cue: 999,
    turn: -1,
    jook: new Array<number>(72).fill(0),
    jookN: 0,
    jookTap: [0, 0, 0, 0, 0],
    jookWord: 0,
    jookWordAge: 9,
    jookBeat: 0,
    markX: 0.5,
    markY: 0.5,
    markOn: false,
    markDist: 0,
    x: 0,
    z: 0,
    heading: 0,
    camYaw: 0,
    party: 0,
    partyLevel: 0,
  };
  readonly benji: Card;
  car: CarModel;
  readonly driver = new Driver();
  readonly traffic: Traffic;
  readonly people: People;
  readonly tint = new THREE.Color(1, 1, 1);

  save: Save;
  hasSave: boolean;
  mode: Mode = "title";
  overlay: Overlay = null;
  place: Place = "street";
  room: Room | null = null;
  activity: Activity | null = null;
  /** The art tables, where tools and tests can read them. */
  readonly tables = {
    OUTFITS,
    PEDS,
    RESIDENTS,
    BALLERS,
    CAST,
    VENDORS,
    STORY,
    CHAPTERS,
    RIDES,
    POSTCARDS,
    POIS,
    HOLES,
    PUTT_PAR,
    CHATTER: ALL_LINES,
    TAGGERS,
    COACH,
    BAND,
    BLASTERS,
    TAG_RANKS,
    TUNES,
    SONGS,
    BEALE_STAGE,
    MEMPHIAN,
    CYPHER,
    JOOKERS,
    OPEN_SPOTS,
  };
  pos = { x: START.x, z: START.z };
  vel = { x: 0, z: 0 };
  heading = 0;
  camYaw = Math.PI;
  time = 0;
  /** Tickets won since walking into the Fun House. */
  visitTickets = 0;
  fishTrip = 0;
  shopFocus: string | null = null;
  cabinet: string | null = null;
  /** What somebody who wants to be in the game is asking about: set by the sign they walked up to. */
  partnerKind: "billboard" | "truck" | "store" | "music" | "other" = "billboard";
  foodAt: TruckId | "pizza" = "catch";
  /** The video on the big screen at Veli's Wings. Made the first time Benji gets near the lot. */
  private veli: { video: HTMLVideoElement; tex: THREE.VideoTexture } | null = null;
  private veliVol = 0;
  /** The band on the stage in Handy Park and the one inside the Memphian, the crowd in front of the first, and which song the second is on. */
  private bealeBand!: StageBand;
  private clubBand!: StageBand;
  private gig!: Troupe;
  private song = 0;
  private tipped = -999;
  results: Results | null = null;
  /** The HUD's handler for pad presses while a menu is up. */
  onNav: ((n: Nav) => void) | null = null;

  spots: Spot[] = [];
  private carSpot: Spot | null = null;
  private npcs: Npc[] = [];
  private beam: THREE.Mesh;
  private raf = 0;
  private last = 0;
  private dead = false;
  private hudClock = 0;
  private saveClock = 0;
  private stepClock = 0;
  private boom = 6.2;
  pitch = 0;
  private fadeTo = 0;
  private afterFade: (() => void) | null = null;
  /** The curtain over the opening moves slower than the one at a door. */
  private slowFade = false;
  /** Seconds the curtain may still stay down for the opening flight to be made ready. */
  private behind = 0;
  private dialogue: (Dialogue & { left: number; voice: string; from?: Talker })[] = [];
  private toastText = "";
  private toastLeft = 0;
  private revealNow: Reveal | null = null;
  private revealLeft = 0;
  /** The marker he is reading, and where he stood when he started. */
  private reading: { card: MarkerCard; x: number; z: number } | null = null;
  /** Seconds his fist stays up after something worth it. */
  private fistLeft = 0;
  /** Photo mode: he holds the pose until the lens is put away. */
  private posing = false;
  private fedUntil = 0;
  private lookIdle = 9;
  private onAgain: (() => void) | null = null;
  private onResultsClose: (() => void) | null = null;
  prompt = "";
  private drivePrompt = "";
  /** People with nothing to say who make a room feel used: shoppers, bowlers, kids at the cabinets. */
  /** Everyone indoors, by room, and the people on the street who have somewhere to be. */
  troupes: Partial<Record<Exclude<Place, "street">, Troupe>> = {};
  private street!: Troupe;
  /** Balls other people have sent down their lanes at the bowl, the pins at the end, which are down and how long since. */
  private laneBalls: { mesh: THREE.Mesh; z: number; end: number; live: boolean; rack: THREE.Group; down: number[]; since: number }[] = [];
  /** The bike, the skateboard and the hoverboard. */
  rides!: Rides;
  readonly autopilot = new Autopilot();
  /** The car up off the road: whether he asked for it, and how high it is this moment. */
  aloft = false;
  /** Walking himself somewhere, what the mouse is on, and Benji left to his own devices. */
  readonly steps = new Steps(this);
  readonly roam = new Roam(this);
  pointer!: Pointer;
  doorways!: Doorways;
  /** Free Roam: no story, his own money, and nothing written over the saved game. */
  free = false;
  private carGlow!: THREE.Mesh;
  private skyRoads: Solid[] = [];
  private rolling = { x: 0, z: 0, vx: 0, vz: 0, speed: 0 };
  private nearSpot: Spot | null = null;
  /** How many times each person on the street has been spoken to, so they say something new. */
  private talks = new Map<string, number>();
  /** The talk he is having: with whom, how much has been said, and when it was last picked up. */
  private talking = { key: "", said: 0, at: -99 };
  /** Who has said goodbye, and when they have time for him again. */
  private parted = new Map<string, number>();
  private camPos = new THREE.Vector3();
  /** The point the lens keeps in frame: it trails Benji a little, so he moves and the world does not jerk. */
  private focus = new THREE.Vector3();
  readonly puffs = new Puffs();
  /**
   * His jump. `buffer` remembers a press made just before landing, `coyote` one made just after
   * running off an edge, and `chain` counts quick jumps in a row at a run: the third goes highest.
   */
  private hop = { air: false, vy: 0, buffer: 0, coyote: 0, chain: 0, since: 9, held: false, give: 0, turn: 0 };
  private titleSpin = 0;
  /** The loading picture is still up over the title. */
  covered = false;
  /** How much of the opening flight has been made ready, and the lens it is done through. */
  private warmed = { at: 0, wait: 0, quality: "", line: null as null | { path: THREE.CatmullRomCurve3; aim: THREE.CatmullRomCurve3 }, lens: new THREE.PerspectiveCamera(46, 1, 0.3, 1400) };
  /** The opening shot: seconds in, the path of the lens and the path of what it looks at. */
  intro: {
    t: number;
    path: THREE.CatmullRomCurve3;
    aim: THREE.CatmullRomCurve3;
    card: number;
  } | null = null;
  private cinema: { title: string; sub: string } | null = null;
  /** Real seconds of slow motion left, and how slow. */
  private slowLeft = 0;
  private slowDeep = 1;
  private partyAt = -10;
  private lastCall = "";
  /** A rank just earned, held a beat so it lands after whatever paid for it. */
  private rankUp: { name: string; left: number } | null = null;
  /** Photo mode: which way the lens sits from Benji, how high, how far. */
  private photo = { yaw: 0, pitch: 0.14, dist: 5.2 };
  private fireworks = new Fireworks();
  private rain = new Rain(RIVER_Z);
  /** How hard it is raining now and is going to, how wet the ground is, and when the sky next turns. */
  private weather = {
    rain: 0,
    want: 0,
    wet: 0,
    next: 210 + Math.random() * 150,
    left: 0,
    pinned: false,
    flash: 0,
    thunder: 9,
  };
  /** Phones buzz on hits and wins unless this is off. */
  buzzOn = true;
  /** Which of `VIEWS` the lens is on. */
  view = 0;
  /** Going in to the shops, diners, studios and churches. */
  shopping!: Shopping;
  private skip = 0;
  private padWas = false;
  /** A game is running inside a cabinet's browser. */
  private webOn = false;
  private lite = new Lite();
  /** Coins all over town. */
  private coins!: Sacks;
  private coinRun = 0;
  private coinRunLeft = 0;
  /** Graphics follow the frame rate unless the player picked a level. */
  auto = true;
  /** VR and AR. */
  headset!: Headset;
  private rung = 1;
  /** Deepest rung that proved too slow here: never climb back to it. */
  private tooSlow = -1;
  private gClock = 0;
  private gFrames = 0;
  private gHold = 3;
  private gSlow = 0;
  private gFast = 0;
  private gBefore = 0;
  private gStuck = 0;
  /** The level before the last step down, and the one before the first step down that bought nothing. */
  private gWas = 0;
  private gFrom = 0;
  private gLocked = false;
  /** Frame rate before the last climb, and how many seconds are left to match it. */
  private gProbe = 0;
  private gProbeLeft = 0;
  private gRate = 60;
  private hoops: Hoops;
  /** Live one-on-one and two-on-two. */
  streetball: Streetball;
  /** The streetcars on Main, and everything else on the street with a use to it. */
  trolleys: Trolleys;
  private things: Things;
  private meet: CarMeet;
  /** The Crystal Palace: a session on the floor, and the regulars going round it. */
  readonly skate: Skate;
  private rinkCrowd: RinkCrowd;
  /** The Ice Chalet, inside the Mall of Memphis: the same session, on ice. */
  readonly ice: Skate;
  private iceCrowd: RinkCrowd;
  /** The skate plaza at the Tower on Lamar. */
  readonly park: SkatePark;
  /** Adventure River: the big slide and the lazy river. */
  readonly geronimo: Geronimo;
  readonly lazy: LazyRiver;
  readonly dive: HighDive;
  readonly twister: Twister;
  readonly raft: RaftRide;
  /** Everybody else in a tube or a raft. */
  private floaters!: Floaters;
  /** The Mid-South Fair: the rides, and the games and shows. */
  readonly fairRide: FairRide;
  /** Libertyland's own rides, the stalls, and the rest of a day at the fair. */
  readonly libertyDay: LibertyDay;
  /** Celebration Station, and the video game lounge. */
  readonly funDay: FunDay;
  readonly loungeNight: LoungeNight;
  readonly bumper: BumperCars;
  readonly bull: BullRide;
  readonly pigRace: PigRace;
  readonly krystal: EatingContest;
  readonly striker: HighStriker;
  readonly talent: TalentShow;
  private fairFolk!: Troupe;
  private zooFolk!: Troupe;
  private parkFolk!: Troupe;
  private campusFolk!: Troupe;
  /** At Celebration Station and on the lounge patio. */
  private funFolk!: Troupe;
  /** People in the middle of something: bikes, dogs, ropes, kites, a grill. */
  doings!: Doings;
  private shellBand!: StageBand;
  /** A lap of Hyde Lake: the next gate, and the clock. */
  private lap = { next: -1, t: 0 };
  /** Seconds left of his own set at the Shell. */
  private setLeft = 0;
  /** Out past downtown: Halle, Adventure River, the new riverfront. Swimmers, fans and loungers. */
  private outskirts!: Troupe;
  /** Which court the basketball menu was opened at. "moriah" is the north court at Halle. */
  courtAt: CourtKey = "river";
  /** Every court in the city, by name: where a game is played when Benji picks one up there. */
  private courts!: Record<CourtKey, PickupCourt>;
  /** The pickup games already going on each court. */
  private pickups: { key: CourtKey; game: Pickup }[] = [];
  private bowling: Bowling;
  private fishing: Fishing;
  /** The blimp and the searchlights. */
  readonly skyShow: SkyShow;
  private cornhole: Cornhole;
  private jook: Jook;
  private putt: Putt;
  private tennis: Tennis;
  /** The playground in the park, and the speedboat at the pier. */
  private swings: Swing;
  private slide: Slide;
  private boat: BoatRide;
  private race: StreetRace;
  private kart: KartRace;
  private laser: LaserTag;
  private bounce: Bounce;
  private pit: BallPit;
  private whack: Whack;
  /** The game tables in the park. */
  readonly board: TableGames;
  /** Friends on other devices, walking round the same city. */
  readonly crew: Crew;
  /** Signing in, and progress kept on the account as well as on the device. */
  readonly account: Account;
  /** The account's progress has just been put on this device and the page is starting again: leave it be. */
  adopted = false;
  private popshot: PopShot;
  private pinball: PinballTable;
  private skee: SkeeLane;
  private wheel: PrizeWheel;
  private claw: ClawMachine;
  private hockey: AirHockey;
  private bottles: BottleBash;
  private clowns: ClownToss;
  private bags: BagToss;
  /** Nothing happens on its own: no daily drop, no fireworks at nightfall, no rainbow. For tests, with `?calm=1`. */
  calm =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("calm") === "1";
  /** The slide he is in: points so far, and how long since the tyres last let go. */
  private drift = { pts: 0, hold: 0 };
  /** Fireworks over the river on the first night of a session and every night after: seconds left, and the next shell. */
  private nightShow = { left: 0, next: 0, was: "" };
  /** A rainbow after daytime rain: seconds left, and the arc itself. */
  private rainbow = { left: 0, span: 80, heavy: false, mesh: null as THREE.Mesh | null };
  /** How the car he is in handles on the street. */
  private tune: DriveTune = { ...STREET };

  constructor(
    canvas: HTMLCanvasElement,
    private onHud: (h: HudState) => void,
  ) {
    const saved = loadSave();
    this.hasSave = !!saved;
    this.save = saved ?? freshSave();
    // Before anything is painted: a phone, or a machine set to low, keeps its big pictures small.
    lean.on =
      pickQuality() === "low" ||
      smallTouch();
    lean.tight = wasTooMuch();
    this.city = buildCity();
    this.skyShow = buildSkyShow();
    this.city.exterior.add(this.skyShow.group);
    this.scene = this.city.scene;
    this.auto = !qualityIsChosen();
    this.stage = makeStage(canvas, this.scene, pickQuality());
    this.camera = this.stage.camera;
    this.sky = new Sky(this.scene, this.stage.renderer);
    if (this.auto) {
      const r = loadRung();
      this.rung = r.rung;
      this.tooSlow = r.tooSlow;
      this.stage.setQuality(RUNGS[this.rung]!.quality);
      this.stage.setScale(RUNGS[this.rung]!.scale);
    }
    this.fitQuality();
    this.rooms = {
      hq: buildHqRoom(),
      home: buildHomeRoom(),
      bowl: buildBowlRoom(),
      fun: buildFunRoom(),
      laser: buildLaserRoom(),
      club: buildClubRoom(),
      rink: buildRinkRoom(),
      mall: buildMallRoom(),
      tower: buildTowerRoom(),
      pyramid: buildPyramidRoom(),
      palace: buildPalaceRoom(),
      cinema: buildCinemaRoom(),
      shop: buildShopRoom(),
      forum: buildForumRoom(),
      station: buildStationRoom(),
      lounge: buildLoungeRoom(),
    };
    for (const r of Object.values(this.rooms)) this.scene.add(r.group);

    this.benji = new Card(OUTFITS[this.save.wearing]?.art ?? OUTFITS.starter.art, BENJI_HEIGHT);
    this.scene.add(this.benji.group);
    this.city.exterior.add(this.lot.group);
    this.twin = new Card(OUTFITS[this.save.wearing]?.art ?? OUTFITS.starter.art, BENJI_HEIGHT);
    this.twin.visible = false;
    this.rooms.hq.group.add(this.twin.group);
    this.rooms.hq.wings.design.set(this.save.designs[0] ?? FIRST_DESIGN);
    this.car = this.buildCar(this.save.ride);
    // Enough on the grid that there is something coming on every street: about a car to every block of lane.
    // Only the ones near him are drawn, and on the lighter settings "near" is nearer.
    this.traffic = new Traffic(
      this.stage.quality === "high" ? 110 : this.stage.quality === "medium" ? 84 : 48,
    );
    this.traffic.reach =
      this.stage.quality === "high" ? 190 : this.stage.quality === "medium" ? 165 : 135;
    this.city.exterior.add(this.traffic.group);
    this.coins = new Sacks(this.save.flags, this.city.solids);
    this.city.exterior.add(this.coins.mesh);
    this.people = new People(this.stage.quality === "low" ? 40 : 64, this.stage.quality !== "low", this.city.solids);
    this.city.exterior.add(this.people.group);

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 70, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x39ff14,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
      }),
    );
    this.beam.position.y = 35;
    this.beam.renderOrder = 4;
    this.city.exterior.add(this.beam);
    this.city.exterior.add(this.fireworks.points);
    this.scene.add(this.rain.group);
    this.fireworks.onBurst = () => this.sound.boom();
    try {
      this.buzzOn = localStorage.getItem("sack-v2-buzz") !== "0";
      this.view = clamp(
        Math.floor(Number(localStorage.getItem("sack-v2-view")) || 0),
        0,
        VIEWS.length - 1,
      );
    } catch {
      // Private windows have no storage: the default stands.
    }

    this.hoops = new Hoops(this);
    this.streetball = new Streetball(this);
    this.trolleys = new Trolleys(this);
    this.skate = new Skate(this, this.rooms.rink.floor, this.rooms.rink.group);
    this.ice = new Skate(this, this.rooms.mall.floor, this.rooms.mall.group, {
      name: "Ice Chalet",
      sub: "Ice Chalet · Mall of Memphis",
      again: "Skate again · $6",
      best: "ice",
      roll: 0.07,
      turn: 1.9,
      pair: () => bladePair(0xf4f1ea, 0x1cd8d0),
      rent: (g) => g.rentIce(),
    });
    this.park = new SkatePark(this, this.scene);
    this.rides = new Rides(this, this.scene);
    this.carGlow = underglow(5.4);
    this.carGlow.visible = false;
    this.scene.add(this.carGlow);
    this.skyRoads = overWater(this.city.carSolids);
    this.geronimo = new Geronimo(this, this.city.waterpark);
    this.lazy = new LazyRiver(this, this.city.waterpark);
    this.dive = new HighDive(this, this.city.waterpark);
    this.twister = new Twister(this, this.city.waterpark);
    this.raft = new RaftRide(this, this.city.waterpark);
    const fairWorld = this.city.fair;
    this.fairRide = new FairRide(this, fairWorld);
    this.libertyDay = new LibertyDay(this, this.city.liberty, fairWorld.group, littleRides(fairWorld), {
      hold: (id) => {
        for (const k of ["cups", "swing", "kiddie"] as const) if (k !== id) fairWorld.power[k] = null;
      },
    });
    const funLot = new THREE.Group();
    this.city.exterior.add(funLot);
    this.funDay = new FunDay(this, funLot, this.rooms.station);
    this.loungeNight = new LoungeNight(this, this.rooms.lounge);
    this.bumper = new BumperCars(this, fairWorld);
    this.bull = new BullRide(this, fairWorld);
    this.pigRace = new PigRace(this, fairWorld);
    this.krystal = new EatingContest(this, fairWorld);
    this.striker = new HighStriker(this, fairWorld);
    this.talent = new TalentShow(this, fairWorld);
    this.rinkCrowd = new RinkCrowd(
      this.rooms.rink.group,
      this.rooms.rink.floor,
      this.stage.quality === "low" ? 7 : 12,
    );
    this.iceCrowd = new RinkCrowd(
      this.rooms.mall.group,
      this.rooms.mall.floor,
      this.stage.quality === "low" ? 6 : 10,
      bladePair,
    );
    this.bowling = new Bowling(this);
    this.fishing = new Fishing(this);
    this.cornhole = new Cornhole(this);
    this.jook = new Jook(this);
    this.putt = new Putt(this);
    this.tennis = new Tennis(this);
    this.swings = new Swing(this);
    this.slide = new Slide(this);
    this.boat = new BoatRide(this);
    this.race = new StreetRace(this);
    this.kart = new KartRace(this);
    this.laser = new LaserTag(this);
    this.bounce = new Bounce(this);
    this.pit = new BallPit(this);
    this.whack = new Whack(this);
    this.board = new TableGames(this);
    this.theater = new Theater(this);
    this.donuts = new Donuts(this);
    this.crew = new Crew(this);
    this.account = new Account(this);
    this.crew.onTable = (from, msg) => this.board.onNet(from, msg);
    this.crew.onGone = (id) => this.board.gone(id);
    this.popshot = new PopShot(this);
    this.pinball = new PinballTable(this);
    this.skee = new SkeeLane(this);
    this.wheel = new PrizeWheel(this);
    this.claw = new ClawMachine(this);
    this.hockey = new AirHockey(this);
    this.bottles = new BottleBash(this);
    this.clowns = new ClownToss(this);
    this.bags = new BagToss(this);

    this.cast();
    this.wire();
    this.things = new Things(this);
    this.doorways = new Doorways(this.city.exterior, { glow: this.city.glow, solids: this.city.solids }, waysIn(this.city.anchors));
    this.shopping = new Shopping(this);
    this.pointer = new Pointer(this);
    this.headset = new Headset(this);
    this.meet = new CarMeet(this);
    this.pos.x = START.x;
    this.pos.z = START.z;
    this.heading = START.heading;
    this.driver.reset(this.save.car.x, this.save.car.z, this.save.car.heading);
    this.placeCar();
    this.benji.place(this.pos.x, this.pos.z);
    this.benji.heading = this.heading;
    (window as unknown as { __GAME__?: Game }).__GAME__ = this;
    this.scene.add(this.puffs.points);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- setup

  private cast() {
    const a = this.city.anchors;
    const put = (id: CastId, place: Place, x: number, z: number, heading: number, rise = 0) => {
      const c = CAST[id];
      const card = new Card(c.art, c.height);
      card.lift = rise;
      card.place(x, z);
      card.heading = heading;
      (place === "street" ? this.city.exterior : this.rooms[place].group).add(card.group);
      this.npcs.push({ id, card, place, x, z, home: heading });
    };
    put(
      "kBlanco",
      "hq",
      this.rooms.hq.kSpot.x,
      this.rooms.hq.kSpot.z,
      this.rooms.hq.kSpot.heading,
      this.rooms.hq.kSpot.lift,
    );
    put("courtOg", "street", a.ogStand.x, a.ogStand.z, 0);
    put("uncJ", "street", a.uncStand.x, a.uncStand.z, a.uncStand.heading);
    put(
      "mamaDee",
      "street",
      a.trucks.windows.catch.x - 2.6,
      a.trucks.windows.catch.z + 0.6,
      Math.PI,
    );
    put("nitro", "street", RACE_MEET.x, RACE_MEET.z, 0);
    put(
      "strike",
      "bowl",
      this.rooms.bowl.strikeSpot.x,
      this.rooms.bowl.strikeSpot.z,
      this.rooms.bowl.strikeSpot.heading,
    );
    this.populate();
    this.doings = new Doings(this.city.exterior, this.city.solids, this.stage.quality === "low");
    this.doings.serve = (x, z, seconds) => void this.street.serveAt(x, z, seconds);
    this.people.citizens.settle(this.sky.part);
  }

  /**
   * Everyone else. Nobody is parked: each person has a round of things to do, and the few who
   * stay put are working (a cook at a window) or playing (a kid on a trampoline).
   */
  private populate() {
    let k = 0;
    const who = () => EVERYONE[(k++ * 5 + 2) % EVERYONE.length]!;
    const at = (
      x: number,
      z: number,
      fx: number,
      fz: number,
      act: Act,
      more: Partial<Stop> = {},
    ): Stop => ({ x, z, fx, fz, act, ...more });
    const hand = (name: string): { art: { front: string }; height: number } => ({
      art: { front: `/game/people/${name}.webp` },
      height: 1.76,
    });
    const few = this.stage.quality === "low";

    // ---- Fun House: play, eat, watch, queue for laser tag and the karts.
    const fun = this.rooms.fun;
    const F = ROOM.fun;
    const ft = (this.troupes.fun = new Troupe(fun.group, fun.solids, fun.floorY + 0.03, 11));
    const funStops: Stop[] = [];
    for (const c of fun.cabinets) {
      const cab = CABINETS.find((q) => q.id === c.id);
      if (cab && !cab.machine) funStops.push(at(c.x + 0.62, c.z + 0.3, c.x + 0.3, c.z - 2, "play"));
    }
    funStops.push(
      at(
        fun.pinball.x + 1.5,
        fun.pinball.stand.z + 0.1,
        fun.pinball.x + 1.5,
        fun.pinball.z + 2,
        "play",
      ),
      at(fun.skee.x + 1.25, fun.skee.stand.z, fun.skee.x + 1.25, fun.skee.zRamp, "play"),
      at(fun.wheel.x - 2.3, fun.wheel.z + 3.3, fun.wheel.x, fun.wheel.z, "cheer"),
      at(fun.wheel.x + 2.7, fun.wheel.z + 3.6, fun.wheel.x, fun.wheel.z, "cheer"),
      at(fun.hockey.x + 1.5, fun.hockey.z + 0.3, fun.hockey.x, fun.hockey.z, "cheer"),
      at(
        fun.midway.bottles.stand.x - 0.95,
        fun.midway.bottles.stand.z + 0.5,
        fun.midway.bottles.x,
        fun.midway.bottles.z,
        "cheer",
      ),
      at(
        fun.midway.bags.stand.x + 0.9,
        fun.midway.bags.stand.z + 0.7,
        fun.midway.clowns.x,
        fun.midway.clowns.z,
        "watch",
      ),
      at(fun.pizza.x - 0.3, fun.pizza.z + 1.2, fun.pizza.x + 3, fun.pizza.z + 1.2, "watch", {
        stay: [3, 6],
      }),
      at(fun.prizes.x - 0.3, fun.prizes.z - 1.5, fun.prizes.x + 3, fun.prizes.z - 1.5, "watch"),
      at(
        fun.pitEdge.x + 1.7,
        fun.pitEdge.z + 1.3,
        (fun.pit.minX + fun.pit.maxX) / 2,
        (fun.pit.minZ + fun.pit.maxZ) / 2,
        "cheer",
      ),
      at(fun.trampEdge.x + 0.7, fun.trampEdge.z - 2.1, fun.tramp.x, fun.tramp.z, "cheer"),
      at(fun.trampEdge.x + 0.9, fun.trampEdge.z + 2.2, fun.tramp.x, fun.tramp.z, "watch"),
      at(
        fun.laserDoor.x + 1,
        fun.laserDoor.z - 0.5,
        fun.laserDoor.x,
        fun.laserDoor.z - 3,
        "inside",
        { stay: [14, 24] },
      ),
      at(fun.kartDoor.x + 1.2, fun.kartDoor.z + 0.4, fun.kartDoor.x, fun.kartDoor.z + 3, "inside", {
        stay: [14, 24],
      }),
      at(fun.exit.x - 1.3, fun.exit.z + 0.1, fun.exit.x, fun.exit.z + 3, "inside", {
        stay: [6, 12],
      }),
    );
    for (const [tx, tz] of [
      [7.5, -3.6],
      [11, 0.4],
      [7.5, 3.6],
    ] as const) {
      funStops.push(
        at(F.x + tx + 0.25, F.z + tz + 1.3, F.x + tx, F.z + tz, "eat"),
        at(F.x + tx - 0.25, F.z + tz - 1.3, F.x + tx, F.z + tz, "eat"),
      );
    }
    ft.stops(funStops);
    for (let i = 0; i < (few ? 7 : 11); i++) {
      const w = who();
      ft.roam(w.art, w.height, funStops);
    }
    // Two kids on the small trampolines, one up to the waist in the ball pit, and the staff.
    // PEDS 2, 5 and 7 are the youngest three: they get the trampolines and the pit.
    for (const [bx, bz, h, kid] of [
      [-17.9, 1.2, 1.5, 2],
      [-11.2, 10.2, 1.42, 7],
    ] as const) {
      ft.post(PEDS[kid]!.art, h, at(F.x + bx, F.z + bz, F.x, F.z + 2, "bounce", { lift: 0.42 }));
    }
    const wader = PEDS[5]!;
    ft.post(
      wader.art,
      1.5,
      at(fun.pit.minX + 2.6, fun.pit.minZ + 2.4, fun.pit.maxX, fun.pit.maxZ, "wade", {
        lift: -0.42,
        sink: 0.97,
      }),
    );
    const cook = PEDS[6]!;
    ft.post(cook.art, cook.height, at(F.x + 18.5, F.z - 5.1, F.x + 14, F.z - 5.1, "serve"));
    // Whoever has the far end of the air hockey table, and the man who runs the midway.
    const puck = PEDS[4]!;
    ft.post(
      puck.art,
      puck.height,
      at(fun.hockey.far.x, fun.hockey.far.z, fun.hockey.x, fun.hockey.z, "play"),
    );
    const barker = PEDS[0]!;
    ft.post(
      barker.art,
      barker.height,
      at(
        fun.midway.keeper.x,
        fun.midway.keeper.z,
        fun.midway.keeper.x - 2,
        fun.midway.keeper.z + 3,
        "serve",
      ),
    );
    const clerk = PEDS[1]!;
    ft.post(clerk.art, clerk.height, at(F.x + 18.85, F.z + 8, F.x + 14, F.z + 8, "serve"));

    // ---- HQ: shoppers work their way round the displays, try things on, come and go.
    const hq = this.rooms.hq;
    const H = ROOM.hq;
    const ht = (this.troupes.hq = new Troupe(hq.group, hq.solids, hq.floorY + 0.03, 5));
    const wings = hq.wings;
    const hqStops: Stop[] = hq.stands.map((st, i) =>
      at(
        st.x + (i % 2 ? 0.75 : -0.75),
        st.z,
        st.x + (st.x - H.x) * 2,
        st.z + (st.z - H.z) * 2,
        i % 3 === 2 ? "browse" : "watch",
        { stay: [5, 11], gives: i % 3 === 2 ? "stack" : undefined },
      ),
    );
    for (const l of wings.looks)
      hqStops.push(
        at(l.x, l.z, l.fx, l.fz, l.what === "rail" || l.what === "mirror" ? "browse" : "watch", {
          stay: l.what === "rail" ? [6, 13] : [5, 11],
          gives: l.what === "rail" || l.what === "shelf" ? "stack" : undefined,
        }),
      );
    hqStops.push(
      at(hq.counter.x - 1.9, hq.counter.z + 0.3, hq.kSpot.x, hq.kSpot.z, "watch", { stay: [6, 10], gives: "bag" }),
      at(hq.counter.x + 2.4, hq.counter.z + 0.5, hq.kSpot.x, hq.kSpot.z, "watch", { stay: [6, 10], gives: "bag" }),
      at(wings.stall.x, wings.stall.z, wings.stall.x - 3, wings.stall.z, "inside", { stay: [8, 14] }),
      at(hq.exit.x + 0.8, hq.exit.z - 0.4, hq.exit.x, hq.exit.z + 3, "inside", { stay: [6, 12], gives: "plain" }),
    );
    ht.paths = new Paths(hq.bounds, hq.solids);
    ht.stops(hqStops);
    for (const s of few ? SHOPPERS.slice(0, 3) : SHOPPERS) ht.shop(s, hqStops);
    for (const b of few ? BAGGED.slice(0, 1) : BAGGED) ht.roam(b.art, b.height, hqStops);
    const shopper = hand("fan");
    ht.roam(shopper.art, 1.7, hqStops);
    for (let i = 0; i < (few ? 1 : 3); i++) {
      const w = who();
      ht.roam(w.art, w.height, hqStops);
    }
    // The coffee bar, two tables in the lounge, and somebody at the cages either side of his.
    const pour = PEDS[9]!;
    ht.post(pour.art, pour.height, at(wings.coffee.keepX, wings.coffee.keepZ, wings.coffee.x, wings.coffee.z, "serve"));
    wings.tables.forEach((t, i) => {
      for (const side of few ? [-1] : [-1, 1]) {
        const w = SITTERS[(i * 2 + (side > 0 ? 1 : 0)) % SITTERS.length]!;
        ht.post(w.art, w.height, at(t.x + side * 0.85, t.z + 0.1, t.x, t.z, "sit"));
      }
    });
    wings.shooters.forEach((p, i) => {
      const w = PEDS[[0, 4][i]!]!;
      if (!few || !i) ht.post(w.art, w.height, at(p.x, p.z, p.x, p.z - 3, "play"));
    });

    // ---- The picture house: an audience in the seats, a line for popcorn.
    const cine = this.rooms.cinema;
    const nt = (this.troupes.cinema = new Troupe(cine.group, cine.solids, cine.floorY + 0.03, 57));
    nt.paths = new Paths(cine.bounds, cine.solids);
    cine.seats.forEach((p, i) => {
      if (few && i % 2) return;
      const w = SITTERS[(i * 3 + 2) % SITTERS.length]!;
      const card = nt.post(w.art, w.height, at(p.x, p.z, cine.screen.x, cine.screen.z, "sit", { lift: p.y }));
      if (i % 5 < 3) nt.treat(card, (["popcorn", "drink", "both"] as const)[i % 3]!);
    });
    const usher = PEDS[5]!;
    nt.post(usher.art, usher.height, at(cine.snacks.keepX, cine.snacks.keepZ, cine.snacks.x, cine.snacks.z, "serve"));
    const foyer = nt.stops([
      ...cine.lobby.map((p) => at(p.x, p.z, p.fx, p.fz, "watch", { stay: [7, 16] })),
      // They play the machines, and buy at the counter like he does.
      ...cine.cabinets.slice(1).map((c) => at(c.x + 0.5, c.z + 0.35, c.fx + 0.2, c.fz, "play")),
      at(cine.till.popcorn.x, cine.till.popcorn.z + 0.7, cine.snacks.keepX, cine.till.popcorn.z, "watch", { stay: [4, 8], snack: "popcorn" }),
      at(cine.till.drink.x, cine.till.drink.z - 0.7, cine.snacks.keepX, cine.till.drink.z, "watch", { stay: [4, 8], snack: "drink" }),
    ]);
    for (let i = 0; i < (few ? 3 : 7); i++) {
      const w = who();
      nt.roam(w.art, w.height, foyer);
    }

    // ---- 901 Bowl: two lanes in play beside yours, people behind the seats, a line at the desk.
    const bowl = this.rooms.bowl;
    const B = ROOM.bowl;
    const bt = (this.troupes.bowl = new Troupe(bowl.group, bowl.solids, bowl.floorY + 0.03, 9));
    const pitch = LANE.width + LANE.gutter * 2 + 0.5;
    const ballGeo = new THREE.SphereGeometry(0.109, 16, 12);
    const pinGeo = new THREE.CylinderGeometry(0.035, 0.057, 0.38, 8).translate(0, 0.19, 0);
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.3 });
    for (const [lane, color] of [
      [-1, 0xa3261c],
      [2, 0x1f4a8a],
    ] as const) {
      const lx = B.x + lane * pitch;
      const mesh = new THREE.Mesh(
        ballGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.3 }),
      );
      mesh.visible = false;
      mesh.position.set(lx, 0.19, B.z);
      bowl.group.add(mesh);
      const rack = new THREE.Group();
      rack.position.set(lx, 0, B.z + LANE.pinZ);
      for (let r = 0; r < 4; r++)
        for (let c = 0; c <= r; c++) {
          const pin = new THREE.Mesh(pinGeo, pinMat);
          pin.position.set((c - r / 2) * LANE.colX, 0.08, -r * LANE.rowZ);
          rack.add(pin);
        }
      bowl.group.add(rack);
      const ball = { mesh, z: 0, end: B.z + LANE.pinZ, live: false, rack, down: [] as number[], since: 99 };
      this.laneBalls.push(ball);
      const w = who();
      bt.roam(
        w.art,
        w.height,
        [
          at(lx + 0.45, B.z + 3.5, lx, B.z - 10, "watch", { stay: [4, 9] }),
          at(lx, B.z + 0.75, lx, B.z - 10, "throw", {
            on: () => {
              ball.live = true;
              ball.z = B.z - 0.2;
              if (this.place === "bowl") this.sound.roll();
            },
          }),
        ],
        true,
      );
    }
    const bowlStops: Stop[] = [-5.4, -2.6, 2.6].map((sx) =>
      at(B.x + sx, B.z + 7.4, B.x + sx, B.z - 8, "cheer"),
    );
    bowlStops.push(
      at(bowl.desk.x - 1.5, bowl.desk.z + 0.2, bowl.strikeSpot.x, bowl.strikeSpot.z, "watch"),
      at(bowl.exit.x - 1.4, bowl.exit.z - 0.1, bowl.exit.x, bowl.exit.z + 3, "inside", {
        stay: [6, 12],
      }),
    );
    bt.stops(bowlStops);
    for (let i = 0; i < 3; i++) {
      const w = who();
      bt.roam(w.art, w.height, bowlStops);
    }

    // ---- The street: the truck lot, the plaza, the river rail, the doors on Lamar and Union.
    const st = (this.street = new Troupe(this.city.exterior, this.city.solids, null, 23));
    const lot: Stop[] = [];
    const offs = { catch: -13, velis: -1, brothers: 13 } as const;
    for (const id of ["catch", "velis", "brothers"] as const) {
      const wx = TRUCKS.x + offs[id] + 1.2;
      // Whoever runs the truck is in the window: Veli's, the two brothers, the Catch.
      // The crew stand on the truck floor, high enough that the order they hold out clears the counter.
      const crew: [{ art: { front: string }; height: number }, number, number][] =
        id === "velis"
          ? [[VENDORS.veli, 0, 1.1]]
          : id === "brothers"
            ? [
                [VENDORS.brotherRed, -0.78, 1.1],
                [VENDORS.brotherBlue, 0.78, 1.1],
              ]
            : [[VENDORS.catch, 0, 1.02]];
      for (const [v, dx, floor] of crew)
        st.post(
          v.art,
          v.height,
          at(wx + dx, TRUCKS.z - 1.5, wx + dx, TRUCKS.z - 8, "serve", { lift: floor }),
          id,
        );
    }
    // The two tables in the middle belong to the lunch rush: see Doings.lunch.
    for (const tx of [-14, 16])
      lot.push(
        at(TRUCKS.x + tx - 1.75, TRUCKS.z - 9.5, TRUCKS.x + tx, TRUCKS.z - 9.5, "eat"),
        at(TRUCKS.x + tx + 1.75, TRUCKS.z - 9.5, TRUCKS.x + tx, TRUCKS.z - 9.5, "eat"),
      );
    for (const [vx, vz] of [
      [4, -5.6],
      [5.8, -6.8],
      [7.4, -5.5],
    ] as const)
      lot.push(at(TRUCKS.x + vx, TRUCKS.z + vz, TRUCKS.x + 5.6, TRUCKS.z, "dance"));
    st.stops(lot);
    for (let i = 0; i < (few ? 3 : 5); i++) {
      const w = who();
      st.roam(w.art, w.height, lot);
    }
    const plaza: Stop[] = [
      [-24, -168.5],
      [-16.5, -167],
      [-11, -169.5],
      [-28, -165],
      [-3, -166],
      [8, -168],
    ].map(([px, pz]) => at(px!, pz!, HQ.doorX, HQ.frontZ, "watch"));
    plaza.push(
      at(HQ.doorX + 1.1, HQ.frontZ + 1.1, HQ.doorX, HQ.frontZ - 3, "inside", { stay: [10, 20] }),
      at(HQ.doorX - 1.2, HQ.frontZ + 1.2, HQ.doorX, HQ.frontZ - 3, "inside", { stay: [10, 20] }),
    );
    st.stops(plaza);
    for (let i = 0; i < (few ? 3 : 5); i++) {
      const w = who();
      st.roam(w.art, w.height, plaza);
    }
    const rail: Stop[] = [];
    for (let x = -66; x <= 46; x += 14)
      rail.push(at(x, RIVER_Z + 2.4, x, RIVER_Z - 30, "watch", { stay: [5, 11] }));
    st.stops(rail);
    for (let i = 0; i < (few ? 2 : 4); i++) {
      const w = who();
      st.roam(w.art, w.height, rail);
    }
    // Beale Street, from 2nd to 4th: every block has its regulars, working along the storefronts and dancing outside the clubs.
    const beale = STREETS_X[3];
    for (let row = 3; row < 5; row++) {
      for (const side of [-1, 1]) {
        const z0 = STREETS_Z[row]! + ROAD_HALF + WALK + 3;
        const z1 = STREETS_Z[row + 1]! - ROAD_HALF - WALK - 3;
        const x = beale + side * (ROAD_HALF + 1.7);
        const block: Stop[] = [0.1, 0.36, 0.64, 0.9].map((t, i) => {
          const z = z0 + (z1 - z0) * t;
          // Odd stops look across the street, even ones at the windows behind them.
          return at(
            x,
            z,
            i % 2 ? beale : x + side * 8,
            z + (i % 2 ? 1.5 : -1.5),
            (i + row) % 3 === 1 ? "dance" : "watch",
            { stay: [4, 10] },
          );
        });
        st.stops(block);
        for (let i = 0; i < (few ? 1 : 2); i++) {
          const w = who();
          st.roam(w.art, w.height, block);
        }
      }
    }
    for (const d of [
      { x: FUN.doorX, z: FUN.frontZ, out: -1, spots: [-6, -4.4, -2.6, 3, 4.6, 6.4] },
      { x: BOWL.doorX, z: BOWL.frontZ, out: 1, spots: [-4.5, -2.8, 3.4, 5] },
    ]) {
      const door: Stop[] = d.spots.map((dx) => at(d.x + dx, d.z + d.out * 2.3, d.x, d.z, "watch"));
      door.push(
        at(d.x + 0.9, d.z + d.out * 0.9, d.x, d.z - d.out * 3, "inside", { stay: [12, 22] }),
        at(d.x - 0.9, d.z + d.out * 0.9, d.x, d.z - d.out * 3, "inside", { stay: [12, 22] }),
      );
      st.stops(door);
      for (let i = 0; i < 3; i++) {
        const w = who();
        st.roam(w.art, w.height, door);
      }
    }

    // ---- Live music. The band on the stage in Handy Park, and the people who came out for it.
    const S = BEALE_STAGE;
    this.bealeBand = new StageBand(
      this.city.exterior,
      S.x,
      S.z - 0.5,
      Math.PI,
      S.top + 0.03,
      S.w - 4.2,
      S.d - 2.2,
      1.16,
    );
    const gig = (this.gig = new Troupe(this.city.exterior, this.city.solids, null, 37));
    const lip = S.z - S.d / 2;
    const pit: Stop[] = [
      ...[-5, -2.6, -0.4, 2, 4.4].map((dx, i) =>
        at(S.x + dx, lip - 2.4 - (i % 2) * 1.3, S.x + dx * 0.4, S.z, "dance", { stay: [20, 44] }),
      ),
      ...[-6.5, -3.4, 0.8, 3.6, 6.8].map((dx, i) =>
        at(S.x + dx, lip - 5.6 - (i % 2) * 1.1, S.x, S.z, i % 2 ? "cheer" : "watch", {
          stay: [16, 34],
        }),
      ),
      ...[-8, -1.5, 5.5].map((dx) => at(S.x + dx, lip - 9, S.x, S.z, "watch", { stay: [10, 22] })),
    ];
    gig.stops(pit);
    for (let i = 0; i < (few ? 5 : 9); i++) {
      const w = who();
      gig.roam(w.art, w.height, pit);
    }

    // ---- The Memphian: the house band, somebody at every table, a bar and a floor that never empties.
    const club = this.rooms.club;
    this.clubBand = new StageBand(
      club.group,
      club.stage.x,
      club.stage.z,
      club.stage.heading,
      club.stage.top,
      club.stage.w,
      club.stage.d,
      1.06,
    );
    const ct = (this.troupes.club = new Troupe(club.group, club.solids, club.floorY + 0.03, 41));
    let chair = 0;
    for (const t of club.tables) {
      for (const seat of few ? t.seats.slice(0, 1) : t.seats) {
        // Sat at the table, turned to the stage.
        const w = SITTERS[(chair++ * 3 + 1) % SITTERS.length]!;
        ct.post(w.art, w.height, at(seat.x, seat.z, seat.x, club.stage.z, "sit"));
      }
    }
    const keep = PEDS[9 % PEDS.length]!;
    ct.post(
      keep.art,
      keep.height,
      at(club.barkeep.x, club.barkeep.z, club.bar.x, club.bar.z, "serve"),
    );
    const dance = club.floor;
    const house: Stop[] = [
      ...[-2.9, -1.1, 0.8, 2.8].map((dx, i) =>
        at(dance.x + dx, dance.z - 0.9 + (i % 2) * 1.5, club.stage.x, club.stage.z, "dance", {
          stay: [12, 26],
        }),
      ),
      ...[-2, 1.9].map((dx) =>
        at(dance.x + dx, dance.z + 1.7, club.stage.x, club.stage.z, "dance", { stay: [10, 20] }),
      ),
      ...club.rail.map((r, i) =>
        at(
          r.x,
          r.z,
          i < club.rail.length - 2 ? club.barkeep.x : club.stage.x,
          i < club.rail.length - 2 ? r.z : club.stage.z,
          i < club.rail.length - 2 ? "watch" : "cheer",
          { stay: [8, 18] },
        ),
      ),
      at(club.exit.x + 1.5, club.exit.z - 0.4, club.exit.x, club.exit.z + 3, "inside", {
        stay: [8, 16],
      }),
    ];
    ct.stops(house);

    // ---- The Crystal Palace: whoever hands out the skates, the snack bar, the DJ, and the benches.
    const rink = this.rooms.rink;
    const rt = (this.troupes.rink = new Troupe(rink.group, rink.solids, rink.floorY + 0.03, 81));
    rink.staff.forEach((p, i) => {
      const w = PEDS[(i * 4 + 3) % PEDS.length]!;
      rt.post(
        w.art,
        w.height,
        at(
          p.x,
          p.z,
          p.x + Math.sin(p.heading),
          p.z + Math.cos(p.heading),
          i === 2 ? "dance" : "serve",
        ),
      );
    });
    rt.stops(
      rink.benches.map((b, i) =>
        at(b.x, b.z, b.fx, b.fz, i % 3 === 0 ? "cheer" : "watch", { stay: [8, 20] }),
      ),
    );

    // ---- The Mall of Memphis: the rental window, shoppers at the boards and the shop windows.
    const mall = this.rooms.mall;
    const mt = (this.troupes.mall = new Troupe(mall.group, mall.solids, mall.floorY + 0.03, 83));
    mall.staff.forEach((p, i) => {
      const w = PEDS[(i * 5 + 6) % PEDS.length]!;
      mt.post(w.art, w.height, at(p.x, p.z, p.x + Math.sin(p.heading), p.z + Math.cos(p.heading), "serve"));
    });
    const mallStops = mall.stops.map((st, i) =>
      at(st.x, st.z, st.fx, st.fz, i < 4 ? (i % 2 ? "cheer" : "watch") : "watch", { stay: [8, 22] }),
    );
    mt.stops(mallStops);
    for (let i = 0; i < (few ? 4 : 8); i++) {
      const w = PEDS[(i * 3 + 4) % PEDS.length]!;
      mt.roam(w.art, w.height, mallStops);
    }

    // ---- The Tower's hall: two acts sharing one stage, a floor full of people, somebody at each counter.
    const hall = this.rooms.tower;
    const tt = (this.troupes.tower = new Troupe(hall.group, hall.solids, hall.floorY + 0.03, 91));
    hall.staff.forEach((p, i) => {
      const w = PEDS[(i * 7 + 2) % PEDS.length]!;
      tt.post(w.art, w.height, at(p.x, p.z, p.x, p.z - 3, "serve"));
    });
    const S9 = hall.stage;
    hall.pit.forEach((p, i) => {
      if (few && i % 2) return;
      const w = PEDS[(i * 5 + 1) % PEDS.length]!;
      tt.post(w.art, w.height, at(p.x, p.z, S9.x + (p.x - S9.x) * 0.3, S9.z, i % 4 === 1 ? "cheer" : "dance"));
    });
    const milling = [
      ...hall.art.map((p) => at(p.x, p.z, p.fx, p.fz, "watch", { stay: [10, 22] })),
      at(hall.merch.x - 1.6, hall.merch.z, hall.merch.x, hall.merch.z + 3, "watch", { stay: [8, 18] }),
      at(hall.bar.x + 1.6, hall.bar.z, hall.bar.x, hall.bar.z + 3, "watch", { stay: [8, 18] }),
      at(hall.desk.x + 3.4, hall.desk.z - 1, S9.x, S9.z, "dance", { stay: [10, 22] }),
    ];
    tt.stops(milling);
    for (let i = 0; i < (few ? 2 : 4); i++) {
      const w = PEDS[(i * 9 + 6) % PEDS.length]!;
      tt.roam(w.art, w.height, milling);
    }
    this.hallBand = new StageBand(hall.group, S9.x, S9.z, 0, S9.top, S9.w, S9.d, 1.12);
    this.rapSet = new THREE.Group();
    hall.group.add(this.rapSet);
    this.rappers = new Troupe(this.rapSet, [], hall.floorY + 0.03, 97);
    for (const [dx, dz, act, n] of [
      [-2.4, 1.1, "cheer", 4],
      [2.2, 1.3, "dance", 13],
      [0, -1.5, "dance", 8],
    ] as const) {
      const w = PEDS[n % PEDS.length]!;
      this.rappers.post(w.art, w.height * 1.06, at(S9.x + dx, S9.z + dz, S9.x + dx * 0.5, S9.z + 12, act, { lift: S9.top }));
    }
    this.rapSet.add(djTable(S9.x, S9.top, S9.z - 0.6));

    // ---- The Pyramid: the two counters, shoppers at the ponds, the tank, the boats.
    const pyr = this.rooms.pyramid;
    const pt = (this.troupes.pyramid = new Troupe(pyr.group, pyr.solids, pyr.floorY + 0.03, 103));
    pyr.staff.forEach((p, i) => {
      const w = PEDS[(i * 11 + 3) % PEDS.length]!;
      pt.post(w.art, w.height, at(p.x, p.z, p.x + Math.sin(p.heading), p.z, "serve"));
    });
    const aisles = pt.stops(pyr.stops.map((p) => at(p.x, p.z, p.fx, p.fz, "watch", { stay: [8, 20] })));
    for (let i = 0; i < (few ? 5 : 9); i++) {
      const w = PEDS[(i * 3 + 7) % PEDS.length]!;
      pt.roam(w.art, w.height, aisles);
    }

    // ---- And a few people up on each lookout, at the rail.
    const lookouts = (["tower", "pyramid"] as const).map((id, n) => {
      const d = DECKS[id];
      const t = new Troupe(this.city.exterior, this.deckWalls[id].all, d.y + 0.03, 109 + n);
      const e = d.half - 0.95;
      const rail: Stop[] = [
        [e, 0.35],
        [e, -0.45],
        [-0.4, e],
        [0.45, -e],
        [-e, id === "tower" ? 0.5 : 0.3],
        [-0.5, -e],
      ].map(([a, b]) => {
        const x = Math.abs(a!) > 1 ? a! : a! * d.half;
        const z = Math.abs(b!) > 1 ? b! : b! * d.half;
        return at(d.x + x, d.z + z, d.x + x * 9, d.z + z * 9, "watch");
      });
      rail.slice(0, few ? 3 : 5).forEach((s, i) => {
        const w = PEDS[(i * 7 + n * 4 + 2) % PEDS.length]!;
        t.post(w.art, w.height, s);
      });
      return t;
    });
    this.deckFolk = { tower: lookouts[0]!, pyramid: lookouts[1]! };

    // ---- Out past downtown: the stand at Halle, the courts, Adventure River's pools and loungers.
    const ot = (this.outskirts = new Troupe(this.city.exterior, this.city.solids, null, 59));
    const halle = this.city.halle;
    let nOut = 0;
    const pick = () => EVERYONE[(nOut++ * 5 + 5) % EVERYONE.length]!;
    for (const seat of halle.seats.filter((_, i) => i % (few ? 3 : 2) === 0)) {
      const w = pick();
      ot.post(
        w.art,
        w.height,
        at(seat.x, seat.z, HALLE.track.cx, seat.z, nOut % 4 === 0 ? "cheer" : "watch", {
          lift: seat.y,
        }),
      );
    }
    const side: Stop[] = halle.trackside.map((p, i) =>
      at(p.x, p.z, p.lookX, p.lookZ, i % 2 ? "cheer" : "watch", { stay: [10, 24] }),
    );
    const south = HALLE.courts[1];
    side.push(
      at(south.cx - 3, south.cz + 4, south.cx, south.cz - south.halfL, "play", { stay: [12, 30] }),
      at(south.cx + 2.5, south.cz - 2, south.cx, south.cz - south.halfL, "play", {
        stay: [12, 30],
      }),
    );
    ot.stops(side);
    for (let i = 0; i < (few ? 3 : 6); i++) {
      const w = pick();
      ot.roam(w.art, w.height, side);
    }
    const river: Stop[] = this.city.riverside.stops.map((p) =>
      at(p.x, p.z, p.fx, p.fz, p.act, { stay: [10, 26] }),
    );
    ot.stops(river);
    for (let i = 0; i < (few ? 6 : 12); i++) {
      const w = pick();
      ot.roam(w.art, w.height, river);
    }
    // The fair: folks in every booth, a crowd at every ride, the stands at the rodeo, a lawn in front of the stage.
    const ff = (this.fairFolk = new Troupe(this.city.exterior, this.city.solids, null, 61));
    const fairStops: Stop[] = [];
    for (const st of [...this.city.fair.stops, ...this.city.liberty.stops]) {
      const stop = at(
        st.x,
        st.z,
        st.fx,
        st.fz,
        st.act,
        st.lift ? { lift: st.lift } : { stay: [10, 28] },
      );
      if (st.act === "serve") {
        const w = pick();
        ff.post(w.art, w.height, stop);
      } else fairStops.push(stop);
    }
    ff.stops(fairStops);
    for (let i = 0; i < (few ? 26 : 74); i++) {
      const w = pick();
      ff.roam(w.art, w.height, fairStops);
    }
    // The zoo: people at every rail, and more wandering between.
    const zf = (this.zooFolk = new Troupe(this.city.exterior, this.city.solids, null, 131));
    const zooStops = zf.stops(this.city.zoo.stops.map((st) => at(st.x, st.z, st.fx, st.fz, st.act, { stay: [8, 24] })));
    for (let i = 0; i < (few ? 8 : 18); i++) {
      const w = pick();
      zf.roam(w.art, w.height, zooStops);
    }
    // The parks: people looking at things, the Shell's band, and whoever is on its lawn.
    const pf = (this.parkFolk = new Troupe(this.city.exterior, this.city.solids, null, 151));
    const parkStops = this.city.parks.stops.map((st) => at(st.x, st.z, st.fx, st.fz, st.act, { stay: [9, 26] }));
    // Each keeps to the park he is in: nobody walks from Shelby Farms to the garden.
    const farm = pf.stops(parkStops.filter((st) => st.z < 420));
    const mansion = pf.stops(parkStops.filter((st) => st.z > 640 && st.z < 742));
    const flowers = pf.stops(parkStops.filter((st) => st.z >= 742));
    for (const [list, n] of [[farm, few ? 3 : 6], [mansion, few ? 2 : 4], [flowers, few ? 4 : 8]] as const)
      for (let i = 0; i < n; i++) {
        const w = pick();
        pf.roam(w.art, w.height, list);
      }
    const lawn = pf.stops(
      [[-3.4, 7], [3.6, 7.5], [-6, 9.5], [6.4, 9], [0.6, 8.6], [-9, 24], [8, 25], [-4, 28], [4.6, 31], [10, 33], [-11, 34], [0, 24]].map(([dx, dz], i) =>
        at(SHELL.cx + dx!, SHELL.stageZ - dz!, SHELL.cx, SHELL.stageZ, i < 5 ? "dance" : i % 3 ? "watch" : "cheer", { stay: [16, 40] }),
      ),
    );
    for (let i = 0; i < (few ? 5 : 10); i++) {
      const w = pick();
      pf.roam(w.art, w.height, lawn);
    }
    // The Forum: courtside, the benches, the lobby and whoever is behind the counter.
    const arena = this.rooms.forum;
    const fr = (this.troupes.forum = new Troupe(arena.group, arena.solids, 0.02, 181));
    arena.sat.forEach((p, i) => {
      if (few && i % 2) return;
      const w = SITTERS[(i * 3 + 1) % SITTERS.length]!;
      fr.post(w.art, w.height, at(p.x, p.z, p.x, ROOM.forum.z, "sit"));
    });
    fr.post(PEDS[9]!.art, PEDS[9]!.height, at(arena.keeper.x, arena.keeper.z, arena.stand.x, arena.stand.z, "serve"));
    const lobby = fr.stops(arena.lobby.map((p) => at(p.x, p.z, p.fx, p.fz, "watch", { stay: [10, 26] })));
    for (let i = 0; i < (few ? 2 : 4); i++) {
      const w = pick();
      fr.roam(w.art, w.height, lobby);
    }
    // Celebration Station: watchers round the karts, the boats and the cages, and somebody in every hut.
    const xf = (this.funFolk = new Troupe(this.city.exterior, this.city.solids, null, 191));
    for (const [list, n] of [[STATION_STOPS, few ? 6 : 14], [LOUNGE_STOPS, few ? 3 : 7]] as const) {
      const open: Stop[] = [];
      for (const st of list) {
        const stop = at(st.x, st.z, st.fx, st.fz, st.act, st.act === "serve" ? {} : { stay: [9, 24] });
        if (st.act !== "serve") open.push(stop);
        else {
          const w = pick();
          xf.post(w.art, w.height, stop);
        }
      }
      xf.stops(open);
      for (let i = 0; i < n; i++) {
        const w = pick();
        xf.roam(w.art, w.height, open);
      }
    }
    const hallway = this.rooms.station;
    const hf = (this.troupes.station = new Troupe(hallway.group, hallway.solids, hallway.floorY + 0.03, 193));
    hf.paths = new Paths(hallway.bounds, hallway.solids);
    hallway.staff.forEach((p, i) => hf.post(PEDS[(7 + i * 4) % PEDS.length]!.art, PEDS[(7 + i * 4) % PEDS.length]!.height, at(p.x, p.z, p.fx, p.fz, "serve")));
    const party = hf.stops(hallway.stops.map((p) => at(p.x, p.z, p.fx, p.fz, p.act, { stay: [8, 20] })));
    for (let i = 0; i < (few ? 6 : 13); i++) {
      const w = pick();
      hf.roam(w.art, w.height, party);
    }
    // The lounge: somebody on every couch with room for one more, a crowd behind them, a line at the bar.
    const den = this.rooms.lounge;
    const lf = (this.troupes.lounge = new Troupe(den.group, den.solids, den.floorY + 0.03, 197));
    lf.paths = new Paths(den.bounds, den.solids);
    lf.post(PEDS[3]!.art, PEDS[3]!.height, at(den.bar.keepX, den.bar.keepZ, den.bar.x, den.bar.z, "serve"));
    den.bays.forEach((b, i) => {
      const w = SITTERS[(i * 4 + 1) % SITTERS.length]!;
      lf.post(w.art, w.height, at(b.mate.x, b.mate.z, b.screen.x, b.screen.z, "sit", { lift: SEAT_Y }));
    });
    const den2 = lf.stops(den.stops.map((p) => at(p.x, p.z, p.fx, p.fz, p.act, { stay: [10, 26] })));
    for (let i = 0; i < (few ? 6 : 12); i++) {
      const w = pick();
      lf.roam(w.art, w.height, den2);
    }
    // The university: students between classes.
    const cf = (this.campusFolk = new Troupe(this.city.exterior, this.city.solids, null, 171));
    const quad = cf.stops(this.city.campus.stops.map((st) => at(st.x, st.z, st.fx, st.fz, st.act, { stay: [7, 22] })));
    for (let i = 0; i < (few ? 6 : 16); i++) {
      const w = pick();
      cf.roam(w.art, w.height, quad);
    }
    this.shellBand = new StageBand(this.city.exterior, SHELL.cx, SHELL.stageZ + 4.6, Math.PI, SHELL.top + 0.03, SHELL.w - 5, 6, 1.12);
    const pal = this.rooms.palace;
    const pr = (this.troupes.palace = new Troupe(pal.group, pal.solids, pal.floorY + 0.03, 163));
    const halls = pr.stops(pal.stops.map((st) => at(st.x, st.z, st.fx, st.fz, "watch", { stay: [8, 24] })));
    for (let i = 0; i < (few ? 3 : 6); i++) {
      const w = pick();
      pr.roam(w.art, w.height, halls);
    }
    const wpk = this.city.waterpark;
    const pool: Stop[] = [
      ...wpk.swim.map((p) =>
        at(p.x, p.z, p.x, p.z - 3, "wade", { stay: [14, 30], lift: -0.55, sink: 1.05 }),
      ),
      ...wpk.lounge.map((p) => at(p.x, p.z, p.fx, p.fz, "watch", { stay: [10, 26] })),
    ];
    ot.stops(pool);
    // The wave pool, the splash pool and the lazy river: in the water, people are in the water.
    {
      const W = WATERPARK.wave;
      const S = WATERPARK.pool;
      const R = WATERPARK.river;
      const hs = R.halfZ - R.halfX;
      ot.wet = (x, z) => {
        if (x > W.minX && x < W.maxX && z > W.minZ + 4 && z < W.maxZ) return true;
        if (x > S.minX && x < S.maxX && z > S.minZ && z < S.maxZ) return true;
        // Round the river's loop: within the channel's width of its middle line.
        const dz = Math.max(0, Math.abs(z - R.cz) - hs);
        const d = Math.hypot(x - R.cx, dz);
        return d > R.halfX - R.width && d < R.halfX;
      };
    }
    // Whoever is in a tube or on a raft is one of the people with a seated drawing, so they sit in it.
    this.floaters = new Floaters(
      wpk,
      Array.from(
        { length: few ? 12 : 23 },
        (_, i) => (pick(), SITTERS[(i * 5 + 3) % SITTERS.length]!),
      ),
    );
    for (let i = 0; i < (few ? 6 : 12); i++) {
      const w = pick();
      ot.roam(w.art, w.height, pool);
    }
    // The Tower on Lamar: whoever is on the stage, the lawn in front of it, the rail at the plaza.
    {
      let tw = 0;
      const pick = () => PEDS[(tw++ * 5 + 3) % PEDS.length]!;
      const S = TOWER_YARD.stage;
      const T = SITES.tower;
      const crowd = sitePoint(T, S.lx, -18);
      for (const [lx, act] of [
        [-3, "dance"],
        [2.5, "cheer"],
      ] as const) {
        const p = sitePoint(T, S.lx + lx, S.lz + 1);
        const w = pick();
        ot.post(w.art, w.height, at(p.x, p.z, crowd.x, crowd.z, act, { lift: S.top }));
      }
      const dj = sitePoint(T, S.lx, S.lz - 2.7);
      const spinner = pick();
      ot.post(spinner.art, spinner.height, at(dj.x, dj.z, crowd.x, crowd.z, "dance", { lift: S.top }));
      const stage = sitePoint(T, S.lx, S.lz);
      const lawn: Stop[] = [];
      for (let i = 0; i < 8; i++) {
        const p = sitePoint(T, S.lx - 9 + (i % 4) * 6, -27 + Math.floor(i / 4) * 5);
        lawn.push(at(p.x, p.z, stage.x, stage.z, i % 3 === 0 ? "cheer" : "dance", { stay: [12, 30] }));
      }
      const PZ = SKATE_PLAZA;
      for (let i = 0; i < 3; i++)
        lawn.push(at(PZ.minX + 10 + i * 12, PZ.minZ - 0.8, (PZ.minX + PZ.maxX) / 2, (PZ.minZ + PZ.maxZ) / 2, "watch", { stay: [10, 24] }));
      ot.stops(lawn);
      for (let i = 0; i < (few ? 4 : 8); i++) {
        const w = pick();
        ot.roam(w.art, w.height, lawn);
      }
    }
    for (let i = 0; i < (few ? 4 : 7); i++) {
      const w = who();
      ct.roam(w.art, w.height, house);
    }

    // ---- The park. A regular at every table, people watching the games, walking the paths and sat by the fountain.
    let seat = 0;
    const sitter = () => SITTERS[(seat++ * 3 + 6) % SITTERS.length]!;
    for (const t of PARK_TABLES) {
      const w = sitter();
      // Sat on a stool at the table: the stool is in the drawing of them.
      st.post(w.art, w.height, at(t.x, t.z - 1.02, t.x, t.z, "sit"));
      if (t.seats === 4) {
        for (const dx of [-1.02, 1.02]) {
          const o = sitter();
          st.post(o.art, o.height, at(t.x + dx, t.z, t.x, t.z, "sit"));
        }
      }
    }
    const park: Stop[] = [
      ...PARK_TABLES.map((t, i) =>
        at(t.x + (i % 2 ? 1.5 : -1.5), t.z + 0.4, t.x, t.z, "watch", { stay: [6, 14] }),
      ),
      at(PARK.cx - 4.6, PARK.cz + 4.6, PARK.cx, PARK.cz, "watch", { stay: [5, 12] }),
      at(PARK.cx + 4.8, PARK.cz - 4.4, PARK.cx, PARK.cz, "watch", { stay: [5, 12] }),
      at(PARK.cx, PARK.minZ + 4, PARK.cx, PARK.cz, "watch", { stay: [3, 6] }),
      at(PARK.cx, PARK.maxZ - 4, PARK.cx, PARK.cz, "watch", { stay: [3, 6] }),
      at(PARK.minX + 4, PARK.cz, PARK.cx, PARK.cz, "watch", { stay: [3, 6] }),
      at(PARK.maxX - 4, PARK.cz, PARK.cx, PARK.cz, "watch", { stay: [3, 6] }),
      at(-104.5, 76.2 + OM, -108, 71.5 + OM, "dance", { stay: [6, 12] }),
      at(-108.5, 92.4 + OM, -112, 96 + OM, "cheer", { stay: [5, 10] }),
      at(-87.6, 92 + OM, -86, 93.5 + OM, "eat", { stay: [8, 16] }),
    ];
    st.stops(park);
    for (let i = 0; i < (few ? 4 : 8); i++) {
      const w = who();
      st.roam(w.art, w.height, park);
    }
  }

  /** Everyone near a point jumps for a moment: the crowd outside, or whoever is in the room. */
  cheer(x: number, z: number, r: number, seconds = 1.3) {
    if (this.place === "street") {
      this.people.cheer(x, z, r, seconds);
      this.street.cheer(x, z, r, seconds);
    } else this.troupes[this.place]?.cheer(x, z, r, seconds);
  }

  /** The same, for the things on the street that look after themselves. */
  addSpot(place: Place, x: number, z: number, r: number, label: string | (() => string), act: () => void, when?: () => boolean) {
    return this.spot(place, x, z, r, label, act, when);
  }

  /** Something in his stomach: paid a little better for as long as it lasts. */
  feed(seconds: number) {
    this.fedUntil = Math.max(this.fedUntil, this.time + seconds);
    this.push();
  }

  /** Whoever is behind the counter in this room hands it over. */
  serve(x: number, z: number) {
    if (this.place !== "street") this.troupes[this.place]?.serveAt(x, z);
  }

  playCabinet(id: string) {
    this.cabinet = id;
    this.open("arcade");
  }

  private spot(
    place: Place,
    x: number,
    z: number,
    r: number,
    label: string | (() => string),
    act: () => void,
    when?: () => boolean,
  ) {
    const s: Spot = {
      place,
      x,
      z,
      r,
      label: typeof label === "string" ? () => label : label,
      act,
      when,
    };
    this.spots.push(s);
    return s;
  }

  private wire() {
    const a = this.city.anchors;
    const { hq, home, bowl, fun } = this.rooms;

    // Doors.
    this.spot("street", a.hqDoor.x, a.hqDoor.z, 2.2, "Enter SackReligious HQ", () =>
      this.enter("hq"),
    );
    this.spot("hq", hq.exit.x, hq.exit.z, 1.5, "Step outside", () =>
      this.leave(a.hqDoor.x, a.hqDoor.z + 1.2, 0),
    );
    this.spot("street", a.homeDoor.x, a.homeDoor.z, 1.9, "Go inside", () => this.enter("home"));
    this.spot("home", home.exit.x, home.exit.z, 1.3, "Head out", () =>
      this.leave(a.homeWalk.x, a.homeWalk.z, Math.PI),
    );
    this.spot("street", a.bowlDoor.x, a.bowlDoor.z, 2.2, "Enter 901 Bowl", () =>
      this.enter("bowl"),
    );
    this.spot("bowl", bowl.exit.x, bowl.exit.z, 1.5, "Step outside", () =>
      this.leave(a.bowlDoor.x, a.bowlDoor.z + 1.4, 0),
    );
    this.spot("street", FUN.doorX, FUN.frontZ - 1.3, 2.4, "Enter the Fun House", () => {
      this.visitTickets = 0;
      this.enter("fun");
    });
    this.spot("fun", fun.exit.x, fun.exit.z, 1.6, "Step outside", () =>
      this.leave(FUN.doorX, FUN.frontZ - 2.6, Math.PI),
    );

    // Live music: the old picture house on Main, and the stage in Handy Park on Beale.
    const club = this.rooms.club;
    this.spot("street", MEMPHIAN.x, MEMPHIAN.z + 1.3, 2.4, "Enter The Memphian", () =>
      this.enter("club"),
    );
    this.spot("club", club.exit.x, club.exit.z, 1.5, "Step outside", () =>
      this.leave(MEMPHIAN.x, MEMPHIAN.z + 2.4, 0),
    );
    this.spot("club", club.request.x, club.request.z, 1.8, "Request a song · $5", () =>
      this.requestSong(),
    );
    this.spot("club", club.bar.x, club.bar.z, 1.5, "Sweet tea at the bar · $4", () =>
      this.barTea(),
    );

    // Tinyy at the New Daisy, the last front on Beale.
    this.spot("street", NEW_DAISY.x - 1.3, NEW_DAISY.z, 2.4, "Watch Tinyy live · @diaryoftinyy", () => this.seeTinyy());

    // The Crystal Palace on South Third.
    const rink = this.rooms.rink;
    this.spot("street", RINK.doorX, RINK.frontZ - 1.4, 2.4, "Enter the Crystal Palace", () =>
      this.enter("rink"),
    );
    this.spot("rink", rink.exit.x, rink.exit.z, 1.5, "Back out to Third Street", () =>
      this.leave(RINK.doorX, RINK.frontZ - 2.6, Math.PI),
    );
    this.spot("rink", rink.rental.x, rink.rental.z, 2, "Rent skates and hit the floor · $5", () =>
      this.rentSkates(),
    );
    this.spot("rink", rink.snack.x, rink.snack.z, 2, "Nachos and a slushie · $4", () =>
      this.snackBar(),
    );

    // Lost Memphis: a plaque at each, and the Mall of Memphis open again, ice and all.
    this.lostSpots();

    // The Mid-South Fair.
    const fs = this.city.fair.spots;
    const rides: [RideKind, string][] = [
      ["pippin", "Ride the Zippin Pippin"],
      ["flume", "Ride the Old Hickory log flume"],
      ["ferris", "Ride the Ferris wheel"],
      ["carousel", "Ride the Grand Carousel"],
      ["drop", "Ride the Rebellion"],
    ];
    for (const [k, label] of rides)
      this.spot("street", fs[k]!.x, fs[k]!.z, 2.4, () => `${label} · ${this.libertyDay.price(PRICE[k])}`, () =>
        this.rideFair(k),
      );
    this.libertyDay.spots();
    this.funDay.spots();
    this.loungeNight.spots();
    this.spot("street", fs.bumper!.x, fs.bumper!.z, 2.6, "Bumper cars · $3", () =>
      this.playFair("bumper"),
    );
    this.spot("street", fs.rodeo!.x, fs.rodeo!.z, 2.6, "Ride the bull at the rodeo · $5", () =>
      this.playFair("bull"),
    );
    this.spot("street", fs.pigs!.x, fs.pigs!.z, 2.6, "Bet on the pig races", () =>
      this.playFair("pigs"),
    );
    this.spot(
      "street",
      fs.krystal!.x,
      fs.krystal!.z,
      2.4,
      "Enter the Krystal eating contest · $4",
      () => this.playFair("krystal"),
    );
    this.spot("street", fs.striker!.x, fs.striker!.z, 2, "Test your strength · $2", () =>
      this.playFair("striker"),
    );
    for (const show of this.doings.shows)
      this.spot("street", show.x, show.z, 1.5, "Put $2 in the hat", () => {
        if (!this.spend(2)) return;
        show.tip();
        this.sound.cash();
        this.sound.cheer();
        const first = !this.save.flags.tippedShow;
        if (first) {
          this.save.flags.tippedShow = true;
          this.earn(0, 1, { quiet: true });
          this.persist();
        }
        this.toast(first ? "The whole crowd claps for you. +1 Respect" : "\"'Preciate you!\"", 3);
        this.push();
      });
    this.spot("street", fs.stage!.x, fs.stage!.z, 2.6, "Perform in the Youth Talent Contest", () =>
      this.playFair("talent"),
    );
    this.spot("street", fs.dogs!.x, fs.dogs!.z, 2.6, "Watch the stunt dog show", () => {
      this.city.fair.showtime();
      this.cheer(FAIR.shows.x, FAIR.shows.z, 16, 3);
      this.toast(
        "Showtime! Over the bars, through the hoop, over the ramp. The clown's juggling for the crowd.",
        4,
      );
    });
    this.spot("street", fs.bell!.x, fs.bell!.z, 2.2, "Ring the Liberty Bell", () => {
      this.sound.board();
      this.buzz(40);
      this.toast("BONG. The whole of Libertyland turns round.", 3);
    });
    for (const f of FAIR.food) {
      const stand = fs[`food-${f.id}`]!;
      this.spot("street", stand.x, stand.z, 2, `${f.name} · $${f.price}`, () => this.eatFair(f.id));
    }

    this.zooSpots();
    this.parkSpots();
    this.historySpots();
    this.campusSpots();
    this.forumSpots();

    // Adventure River.
    const wp = this.city.waterpark;
    this.spot("street", wp.stairs.x, wp.stairs.z, 2.2, "Climb the tower and ride Geronimo", () =>
      this.rideGeronimo(),
    );
    this.spot("street", wp.dive.x, wp.dive.z, 1.8, "Climb the high dive", () =>
      this.transition(() => {
        this.begin(this.dive, "whack");
        this.dive.start();
      }),
    );
    this.spot(
      "street",
      wp.twisterStart.x,
      wp.twisterStart.z,
      2,
      "Climb up and ride the Twister",
      () => this.rideTwister(),
    );
    this.spot("street", wp.beach.x, wp.beach.z, 3, "Grab a raft: ride the wave pool", () =>
      this.transition(() => {
        this.begin(this.raft, "whack");
        this.raft.start();
      }),
    );
    this.spot("street", wp.tubes.x, wp.tubes.z, 2.2, "Grab a tube: float the lazy river", () =>
      this.transition(() => {
        this.begin(this.lazy, "whack");
        this.lazy.start();
      }),
    );
    this.spot(
      "street",
      BEALE_STAGE.x,
      BEALE_STAGE.z - BEALE_STAGE.d / 2 - 1.3,
      2,
      "Tip the band · $5",
      () => this.tipBand(),
    );
    // The cypher: anywhere on the lino or at the open side of the ring.
    this.spot("street", CYPHER.x, CYPHER.z + 1.2, CYPHER.r + 1.1, "Jump in the cypher", () => {
      this.begin(this.jook, "whack");
      this.jook.start();
    });

    // The spots that are open to a real business: each sign takes whoever walks up to the asking screen.
    this.spot(
      "street",
      OPEN_SPOTS.truck.stand.x,
      OPEN_SPOTS.truck.stand.z,
      OPEN_SPOTS.truck.r,
      "Put your truck in the game",
      () => this.openPartners("truck"),
    );
    this.spot(
      "street",
      OPEN_SPOTS.billboard.stand.x,
      OPEN_SPOTS.billboard.stand.z,
      OPEN_SPOTS.billboard.r,
      "Advertise here",
      () => this.openPartners("billboard"),
    );
    this.spot(
      "street",
      OPEN_SPOTS.music.stand.x,
      OPEN_SPOTS.music.stand.z,
      OPEN_SPOTS.music.r,
      "Get your music in the game",
      () => this.openPartners("music"),
    );

    // The coupe.
    this.carSpot = this.spot(
      "street",
      0,
      0,
      3.1,
      () => `Drive the ${rideById(this.save.ride).name}`,
      () => this.drive(),
      () => this.mode === "walk",
    );

    // HQ.
    this.spot(
      "hq",
      hq.counter.x,
      hq.counter.z,
      2.3,
      () => (this.stepId() === "meet" ? "Talk to K Blanco" : "Shop the line with K Blanco"),
      () => this.talkK(),
    );
    for (const s of hq.stands) {
      const p = productById(s.productId);
      if (!p) continue;
      this.spot("hq", s.x, s.z, 1.7, `Look at the ${p.name}`, () => this.openShop(p.id));
    }
    const wg = hq.wings;
    this.spot("hq", wg.dress.x, wg.dress.z, 1.9, "Try on a fit", () => this.open("wardrobe"));
    this.spot("hq", wg.lab.x, wg.lab.z, 2, "Custom Lab: design your own piece", () => this.open("lab"));
    this.spot("hq", wg.tv.x, wg.tv.z, 1.7, "Watch the music video", () => this.open("video"));
    this.spot("hq", wg.coffee.x, wg.coffee.z, 1.7, "House coffee · $2", () => {
      if (!this.spend(2)) return;
      this.fedUntil = Math.max(this.fedUntil, this.time + 90);
      this.toast("Hot, sweet, and in a cup with the moneybag on it.", 3.5);
      this.push();
    });
    this.spot("hq", wg.popshot.x, wg.popshot.z + 0.1, 1.5, "Play Sack Hoops", () => {
      this.begin(this.popshot, "hoops");
      this.popshot.start("hq");
    });

    // The picture houses.
    const cine = this.rooms.cinema;
    for (const id of ["appletree", "lamar"] as const) {
      const site = SITES[id];
      const d = sitePoint(site, CINEMA_DOORS[id].lx, CINEMA_DOORS[id].lz);
      this.spot("street", d.x, d.z, 2.6, `Go in to the ${site.name.replace(/^The /, "")}: movies on now`, () => {
        this.house = id;
        this.enter("cinema");
      });
    }
    this.spot("cinema", cine.exit.x, cine.exit.z, 1.9, () => `Back out to the ${SITES[this.house].name.replace(/^The /, "")} lot`, () => {
      const site = SITES[this.house];
      const d = sitePoint(site, CINEMA_DOORS[this.house].lx, CINEMA_DOORS[this.house].lz + 2.4);
      this.leave(d.x, d.z, siteFrame(site).yaw);
    });
    cine.rows.forEach((p, i) => {
      const row = `Row ${"ABCDEFGH"[i]}`;
      this.spot("cinema", p.x, p.z, i ? 0.72 : 2.2, () => (this.show.film ? `${row}: sit down and watch` : `${row}: take a seat and pick a movie · $${TICKET}`), () => this.sitDown(i));
    });
    for (const p of cine.posters) this.spot("cinema", p.x, p.z, 1.9, "See what's showing", () => this.open("cinema"));
    this.spot("cinema", cine.till.popcorn.x, cine.till.popcorn.z, 1.5, `Buy popcorn · $${SNACK}`, () => this.buySnack("popcorn"));
    this.spot("cinema", cine.till.drink.x, cine.till.drink.z, 1.5, `Buy a cold drink · $${SNACK}`, () => this.buySnack("drink"));
    for (const c of cine.cabinets) {
      const cab = MOVIE_CABINETS.find((k) => k.id === c.id)!;
      this.spot("cinema", c.x, c.z, 1, `Play ${cab.name}`, () => {
        this.cabinet = cab.id;
        this.open("arcade");
      });
    }

    // Home.
    this.spot("home", home.wardrobe.x, home.wardrobe.z, 1.5, "Open the closet", () =>
      this.open("wardrobe"),
    );
    this.spot("home", home.bed.x, home.bed.z, 1.6, "Rest a while", () => {
      this.transition(() => {
        this.sky.next();
        this.sky.setPhase(this.sky.phase, true);
        this.toast(
          this.sky.phase === "night"
            ? "You slept till dark."
            : this.sky.phase === "day"
              ? "Good morning, Memphis."
              : "Sun's going down.",
        );
      });
    });

    // Court.
    this.spot(
      "street",
      a.ogSpot.x,
      a.ogSpot.z + 1.5,
      2.4,
      () =>
        this.save.flags.carrying
          ? "Hand Court OG the drop"
          : "Play ball: 1-on-1, 2-on-2, or a shootout",
      () => {
        if (this.save.flags.carrying) return this.handOff();
        this.courtAt = "river";
        this.open("court");
      },
    );

    // The courts at Halle Stadium on Mt. Moriah and the half court in Tom Lee Park: the same
    // games, a different crowd. Every court has somebody already running a game on it.
    const halle = this.city.halle;
    const tomLee = this.city.riverside.court;
    this.courts = {
      river: { shape: COURT, hoops: this.city.hoops, nets: this.city.nets },
      moriah: halle.courts[0]!,
      halle2: halle.courts[1]!,
      tomlee: tomLee,
    };
    const baller = (i: number) => ({ art: BALLERS[i]!, height: [1.78, 1.82, 1.84, 1.8][i]! });
    // Two-on-two on the river; one-on-one everywhere else, nobody on two courts in sight of each other.
    const lineups: [CourtKey, number[]][] = [
      ["river", [0, 1, 2, 3]],
      ["moriah", [2, 3]],
      ["halle2", [0, 1]],
      ["tomlee", [1, 3]],
    ];
    lineups.forEach(([key, who], k) => {
      const game = new Pickup(this.courts[key], who.map(baller), 101 + k * 37);
      this.city.exterior.add(game.group);
      this.pickups.push({ key, game });
    });
    const courtSpots: [CourtKey, { x: number; z: number }, string][] = [
      ["moriah", halle.gate, "Hoop at Halle: 1-on-1, 2-on-2, or a shootout"],
      ["halle2", halle.courts[1]!.gate, "Hoop at Halle: 1-on-1, 2-on-2, or a shootout"],
      ["tomlee", tomLee.gate, "Hoop in Tom Lee Park: 1-on-1, 2-on-2, or a shootout"],
    ];
    for (const [key, at, label] of courtSpots)
      this.spot("street", at.x, at.z, 2.4, label, () => {
        this.courtAt = key;
        this.open("court");
      });

    // River.
    this.spot(
      "street",
      a.baitCounter.x,
      a.baitCounter.z,
      2.2,
      () => {
        const n = this.save.cooler.length;
        if (n) return `Sell ${n} fish for $${this.save.cooler.reduce((s, f) => s + f.pay, 0)}`;
        return "Buy 5 bait ($10)";
      },
      () => this.baitShop(),
    );
    a.castSpots.forEach((c) =>
      this.spot("street", c.x, c.z, 1.5, "Cast a line", () => {
        if (this.save.bait <= 0) {
          this.say(
            "Unc J",
            "No bait, no fish. The shack's right there, nephew.",
            null,
            "unc-no-bait",
          );
          this.sound.bad();
          return;
        }
        this.begin(this.fishing, "fish");
        this.fishing.start(c);
      }),
    );

    // Food, bowling, the strip.
    for (const truck of FOOD_TRUCKS) {
      const w = a.trucks.windows[truck.id];
      this.spot("street", w.x, w.z, 2.4, `Order at ${truck.name}`, () => {
        this.foodAt = truck.id;
        this.open("food");
      });
    }
    this.spot(
      "street",
      a.trucks.screen.x,
      a.trucks.screen.z,
      2.6,
      "Watch the video: Yung Veli, Go Girl",
      () => this.open("video"),
    );
    // Pay at the desk or just step up to the lane: either starts a game.
    for (const [bx, bz, r] of [
      [bowl.desk.x, bowl.desk.z, 2.2],
      [bowl.lane.x, bowl.lane.z + 2.7, 2.1],
    ] as const) {
      this.spot("bowl", bx, bz, r, "Bowl a game ($5)", () => {
        if (!this.spend(5)) return;
        this.begin(this.bowling, "bowl");
        this.bowling.start();
      });
    }
    this.spot(
      "street",
      RACE_MEET.x,
      RACE_MEET.z + 1.6,
      2.6,
      "Race Nitro: 3 laps of downtown",
      () => {
        this.begin(this.race, "race");
        this.race.start();
      },
    );

    // Fun House.
    for (const c of fun.cabinets) {
      const cab = CABINETS.find((k) => k.id === c.id);
      if (!cab) continue;
      this.spot(
        "fun",
        c.x,
        c.z,
        1.25,
        cab.link ? `${cab.name}: play it for real` : `Play ${cab.name}`,
        () => {
          if (cab.id === "whack") {
            this.begin(this.whack, "whack");
            this.whack.start();
          } else if (cab.id === "hoopfever") {
            this.begin(this.popshot, "hoops");
            this.popshot.start("fun");
          } else {
            this.cabinet = cab.id;
            this.open("arcade");
          }
        },
      );
    }
    this.spot("fun", fun.pinball.stand.x, fun.pinball.stand.z, 1.3, "Play Sack Pinball", () => {
      this.begin(this.pinball, "whack");
      this.pinball.start();
    });
    this.spot("fun", fun.skee.stand.x, fun.skee.stand.z, 1.3, "Roll Skee-Ball", () => {
      this.begin(this.skee, "whack");
      this.skee.start();
    });
    this.spot("fun", fun.wheel.stand.x, fun.wheel.stand.z, 1.6, "Pull the Spin-N-Win lever", () => {
      this.begin(this.wheel, "whack");
      this.wheel.start();
    });
    this.spot("fun", fun.claw.stand.x, fun.claw.stand.z, 1.2, "Play the claw machine", () => {
      this.begin(this.claw, "whack");
      this.claw.start();
    });
    this.spot("fun", fun.hockey.stand.x, fun.hockey.stand.z, 1.2, "Play air hockey", () => {
      this.begin(this.hockey, "whack");
      this.hockey.start();
    });
    for (const [stall, label] of [
      [this.bottles, "Throw at the bottles"],
      [this.clowns, "Feed the clowns"],
      [this.bags, "Toss the bean bags"],
    ] as const) {
      const st =
        stall === this.bottles
          ? fun.midway.bottles.stand
          : stall === this.clowns
            ? fun.midway.clowns.stand
            : fun.midway.bags.stand;
      this.spot("fun", st.x, st.z, 0.95, label, () => {
        this.begin(stall, "whack");
        stall.start();
      });
    }
    this.spot("fun", fun.pizza.x, fun.pizza.z, 2, "Order pizza", () => {
      this.foodAt = "pizza";
      this.open("food");
    });
    this.spot("fun", fun.prizes.x, fun.prizes.z, 2, "Prize counter", () => this.open("prizes"));
    this.spot("fun", fun.pitEdge.x, fun.pitEdge.z, 1.8, "Jump in the ball pit", () => {
      this.begin(this.pit, "pit");
      this.pit.start();
    });
    this.spot("fun", fun.trampEdge.x, fun.trampEdge.z, 1.8, "Get on the trampoline", () => {
      this.begin(this.bounce, "bounce");
      this.bounce.start();
    });
    // The arena door: his rank, his record and the choice of blaster, then in.
    this.spot("fun", fun.laserDoor.x, fun.laserDoor.z, 1.8, "Laser tag: green against pink", () =>
      this.open("loadout"),
    );
    // The park: walk up to the open seat at any table.
    for (const t of PARK_TABLES)
      this.spot("street", t.x, t.z + 1.2, 1.25, `Sit down: ${t.name}`, () => this.board.sit(t.id));
    // The rec grounds on Park Avenue.
    this.spot("street", PUTT_STAND.x, PUTT_STAND.z, 2, "Putt-putt: nine holes", () => {
      this.transition(() => {
        this.begin(this.putt, "whack");
        this.putt.start();
      });
    });
    this.spot("street", TENNIS_GATE.x, TENNIS_GATE.z, 2, "Tennis: first to three games", () => {
      this.transition(() => {
        this.begin(this.tennis, "whack");
        this.tennis.start();
      });
    });
    // Cornhole can be started from anywhere on its lawn: by the sign and Mr. Willie, down the lane, or at the far board.
    for (const [cx, cz, cr] of [
      [CORNHOLE.x - 0.4, CORNHOLE.nearZ + 1.6, 2.6],
      [CORNHOLE.x, (CORNHOLE.nearZ + CORNHOLE.farZ) / 2, 2.5],
      [CORNHOLE.x, CORNHOLE.farZ - 0.8, 2.3],
    ] as const)
      this.spot("street", cx, cz, cr, "Cornhole: first to 21", () => {
        this.transition(() => {
          this.begin(this.cornhole, "whack");
          this.cornhole.start();
        });
      });
    // The playground: the swing he can ride, and the slide.
    this.spot("street", SWING.x, SWING.z, 1.15, "Get on the swing", () => {
      this.begin(this.swings, "whack");
      this.swings.start();
    });
    this.spot("street", SLIDE.x, SLIDE.z - 1.7, 1.2, "Go down the slide", () => {
      this.begin(this.slide, "whack");
      this.slide.start();
    });
    // The speedboat tied up at the pier.
    this.spot("street", BOARD.x, BOARD.z, 1.5, "Take the boat out", () => {
      this.transition(() => {
        this.begin(this.boat, "kart");
        this.boat.start();
      });
    });

    this.spot("fun", fun.kartDoor.x, fun.kartDoor.z, 1.8, "Go-karts: 5 laps", () => {
      this.transition(() => {
        this.setPlace("street");
        this.begin(this.kart, "kart");
        this.kart.start();
      });
    });
  }

  // ---------------------------------------------------------------- flow

  /** Whether the opening is ready to be seen, start to finish, without a stop. */
  get openingReady() {
    return this.warmed.at >= WARM || this.mode !== "title";
  }

  /** Something is changing behind a dark screen: nothing he does counts till it is up again. */
  get busy() {
    return !!this.afterFade || this.fadeTo > 0 || !!this.intro;
  }

  /** How long the sign he is holding is, in letters. */
  get reads() {
    return this.reading?.card.text.length ?? 0;
  }

  deckOf(p: { x: number; z: number }) {
    return deckAt(p.x, p.z);
  }

  /** The named cast stood about where he is, to be walked round. */
  bodies() {
    return this.npcs.filter((n) => n.place === this.place);
  }

  /** Uses a thing the way pressing the button by it does. */
  use(s: Spot) {
    if (this.busy) return;
    this.dialogue.length = 0;
    s.act();
  }

  /** What to call somebody. */
  callHim(who: Talker) {
    return who.doing === "cast" ? CAST[who.key as CastId].name : nameOf(who.key, who.card.face.includes("female"));
  }

  /** Has a word with whoever is by him, or by a place he was sent to. Says who it was. */
  speakTo(x: number, z: number) {
    const who = this.someone() ?? this.someone(x, z, 3);
    if (!who || Math.hypot(who.x - this.pos.x, who.z - this.pos.z) > 4.5) return "";
    const name = this.callHim(who);
    this.heading = Math.atan2(who.x - this.pos.x, who.z - this.pos.z);
    const job = who.doing === "cast" ? this.errand(who.key as CastId) : null;
    if (job && !this.roam.on) job.act();
    else this.talkTo(who, name);
    return name;
  }

  /** Somebody close by to go and speak to. */
  crowdNear(r: number) {
    const a = Math.random() * TAU;
    return this.someone(this.pos.x + Math.sin(a) * r * 0.5, this.pos.z + Math.cos(a) * r * 0.5, r * 0.5);
  }

  /** In Free Roam he is never short. */
  pocketMoney() {
    if (this.free && this.save.dollars < 100) this.save.dollars = 1000;
  }

  /** His car, brought round to the kerb if it was left a long way off. */
  bringCar() {
    const d = this.driver;
    if (Math.hypot(d.x - this.pos.x, d.z - this.pos.z) < 60) return;
    const at = kerbside(this.pos);
    d.reset(at.x, at.z, at.heading);
    this.placeCar();
  }

  /** The car takes itself to wherever was clicked. */
  driveTo(x: number, z: number) {
    this.autopilot.start(this.driver, { x, z }, "where you clicked");
    this.push();
  }

  /** Lets Benji get on with his day, or takes him back. */
  watch(on = !this.roam.on) {
    if (!this.free || this.mode === "title") return;
    if (this.overlay) this.close();
    if (on) this.roam.start();
    else this.roam.stop();
  }

  /** Where a link may set somebody down. */
  get places() {
    return POIS.map((p) => p.id);
  }

  /** Into Free Roam from the title: at one of the places on the map, to play or to watch. */
  freeRoam(poi: string, watch: boolean) {
    if (this.mode !== "title" || this.afterFade) return;
    this.sound.unlock();
    this.sound.ui();
    this.curtain(() => {
      this.overlay = null;
      this.input.locked = false;
      this.free = true;
      const s = loadSave() ?? freshSave();
      this.save = { ...s, step: STORY.length, count: 0, flags: { ...s.flags, carrying: false, seenFun: true }, dollars: Math.max(s.dollars, 2500), bait: Math.max(s.bait, 20) };
      const p = POIS.find((q) => q.id === poi);
      this.mode = "walk";
      this.setPlace("street");
      this.warp(p?.arrive?.x ?? START.x, p?.arrive?.z ?? START.z, p?.arrive?.heading ?? START.heading);
      pushOut(this.pos, 0.5, this.city.solids);
      this.input.clear();
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
      this.snapCamera();
      this.crew.resume();
      if (watch) this.roam.start();
      else this.toast("Free Roam. The whole city is yours.", 4);
      this.push();
    });
  }

  /** Title screen button: the title goes down behind a curtain and the day comes up from it. */
  raiseCurtain(fresh: boolean) {
    if (this.mode !== "title" || this.afterFade) return;
    this.sound.unlock();
    this.sound.ui();
    this.curtain(() => {
      this.behind = 6;
      this.play(fresh);
    });
  }

  private curtain(swap: () => void) {
    this.slowFade = true;
    this.fadeTo = 1;
    this.afterFade = swap;
  }

  play(fresh: boolean) {
    this.sound.unlock();
    if (fresh) {
      this.save = freshSave();
      this.hasSave = false;
      this.coins.reset(this.save.flags);
      this.benji.setArt(OUTFITS.starter.art);
      this.driver.reset(CAR_START.x, CAR_START.z, CAR_START.heading);
      this.car = this.buildCar(this.save.ride);
      this.placeCar();
    }
    const s = this.save;
    this.rollDaily();
    const resume = !fresh && this.hasSave && s.step > 0;
    this.pos.x = resume ? s.x : START.x;
    this.pos.z = resume ? s.z : START.z;
    this.heading = resume ? s.heading : START.heading;
    this.camYaw = resume ? s.heading : Math.PI;
    this.mode = "walk";
    this.setPlace("street");
    this.snapCamera();
    if (!resume) this.startIntro();
    // A link from a friend, or a crew a refresh cut off: straight back in.
    this.crew.resume();
    this.push();
  }

  /**
   * The opening: the lens comes in low over the river, through the M bridge, swings past the
   * Pyramid and round the boutique, and lands behind Benji where the day is played from.
   */
  private startIntro() {
    if (
      typeof location !== "undefined" &&
      new URLSearchParams(location.search).get("intro") === "0"
    )
      return this.endIntro();
    this.intro = { t: 0, ...this.flight(this.camera.position.clone()), card: -1 };
    this.cinema = { title: "", sub: "" };
    this.input.locked = true;
    this.runIntro(0);
  }

  /** The line the opening flies, and what it looks at on the way. */
  private flight(end: THREE.Vector3) {
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    const eye = new THREE.Vector3(
      this.pos.x + fx * 1.5,
      this.benji.group.position.y + 1.5,
      this.pos.z + fz * 1.5,
    );
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
        return {
      path: new THREE.CatmullRomCurve3(
        [
          V(590, 32, -212),
          V(450, 30, -222),
          V(260, 26, -220),
          V(100, 18, -198),
          V(20, 10, -170),
          V(-6, 4.6, -152),
          end,
        ],
        false,
        "centripetal",
      ),
      aim: new THREE.CatmullRomCurve3(
        [
          V(740, 30, -176),
          V(710, 26, -178),
          V(320, 16, -150),
          V(40, 10, -168),
          V(-12, 6, -162),
          V(this.pos.x, 2, this.pos.z - 0.5),
          eye,
        ],
        false,
        "centripetal",
      ),
    };
  }

  /** A phone, or a machine set to low. */
  get light() {
    return lean.on;
  }

  /**
   * While the title is up, everything along the opening flight is put on the graphics card a
   * piece at a time. Left until the lens got there, it stopped the flight dead in mid-air.
   */
  private warmFlight(real: number) {
    const w = this.warmed;
    if (w.quality !== this.stage.quality) {
      w.quality = this.stage.quality;
      w.at = 0;
      w.wait = 0.25;
    }
    if (w.at >= WARM || this.room || this.stage.eye || (this.mode !== "title" && !this.intro)) return;
    if ((w.wait -= real) > 0) return;
    // Nobody is looking at the title yet, or the curtain is down: no need to go gently.
    w.wait = this.covered || this.behind > 0 ? 0 : 0.05;
    const line = this.intro ?? (w.line ??= this.flight(new THREE.Vector3(START.x, 3, START.z + 6)));
    // Whatever is already behind the lens has been drawn.
    if (this.intro) w.at = Math.max(w.at, Math.ceil(glide(clamp(this.intro.t / FLIGHT, 0, 1)) * WARM));
    const e = Math.min(1, w.at++ / (WARM - 1));
    const c = w.lens;
    line.path.getPoint(e, c.position);
    line.aim.getPoint(e, _look);
    c.lookAt(_look);
    c.fov = 46;
    c.aspect = this.camera.aspect;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.city.show(c.position);
    this.stage.ready(c);
    this.city.show(this.camera.position);
  }

  private runIntro(dt: number) {
    const it = this.intro;
    if (!it) return;
    const T = FLIGHT;
    if (this.behind <= 0) it.t += dt;
    const input = this.input;
    if (
      it.t >= T ||
      (it.t > 0.6 &&
        (input.hitRaw("interact") ||
          input.hitRaw("action") ||
          input.hitRaw("pause") ||
          input.hitRaw("back")))
    )
      return it.t >= T ? this.endIntro() : this.cutIntro();
    const u = clamp(it.t / T, 0, 1);
    const e = glide(u);
    it.path.getPoint(e, this.camera.position);
    it.aim.getPoint(e, _look);
    this.camera.lookAt(_look);
    const fov = 40 + 6 * e;
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const card = it.t > 0.3 && it.t < 3.9 ? 0 : it.t > 4.5 && it.t < 8.8 ? 1 : -1;
    if (card !== it.card) {
      it.card = card;
      if (card === 0) this.sound.voice("call-welcome");
      this.cinema =
        card === 0
          ? { title: "MEMPHIS", sub: "TENNESSEE · THE 901" }
          : card === 1
            ? { title: "SACKRELIGIOUS", sub: "DROP DAY" }
            : { title: "", sub: "" };
      this.push();
    }
  }

  /** Cut short: down and up again behind the curtain rather than a jump across the city. */
  private cutIntro() {
    if (this.afterFade) return;
    this.curtain(() => {
      if (this.intro) this.endIntro();
    });
  }

  /** Any button or a tap lands the lens straight away. */
  skipIntro() {
    if (this.intro) this.endIntro();
  }

  endIntro() {
    this.intro = null;
    this.cinema = null;
    this.input.locked = false;
    this.input.clear();
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.snapCamera();
    this.say(
      "K Blanco",
      "Benji! It's Drop Day. Come inside, I got something for you.",
      CAST.kBlanco.portrait,
      "k-drop-day",
    );
    this.push();
  }

  /**
   * Something worth a roar: 1 a strike or a big fish, 2 a win, 3 a win the whole river hears.
   * The picture slows for a beat, paper flies, and outdoors the big ones light the sky.
   */
  moment(level: 1 | 2 | 3) {
    this.slowLeft = level === 1 ? 0.5 : level === 2 ? 0.9 : 1.15;
    this.slowDeep = level === 1 ? 0.45 : 0.3;
    this.party(level);
    this.sound.cheer();
    // On his own feet with nothing else in his hands, the fist goes up.
    if (!this.activity && this.mode === "walk") this.fistLeft = level === 1 ? 1.5 : 2.4;
    if (level >= 2) {
      this.sound.fanfare();
      this.crew.celebrate(level);
    }
    this.buzz(level === 1 ? 45 : [45, 60, 140]);
    if (level === 3 && !this.room) {
      this.camera.getWorldDirection(_v);
      this.fireworks.show(this.camera.position, _v, this.stage.quality === "low" ? 4 : 7);
    }
  }

  /** The picture slows for `seconds` and nothing else happens: a shot that could win it, in the air. */
  hold(seconds: number, depth: number) {
    if (this.slowLeft > seconds) return;
    this.slowLeft = seconds;
    this.slowDeep = depth;
  }

  /** Photo mode: the day stops and the lens comes round in front of him. */
  openPhoto() {
    this.photo.yaw = this.camYaw + Math.PI + 0.55;
    this.photo.pitch = 0.14;
    this.photo.dist = this.room ? 3.6 : this.mode === "drive" ? 7.5 : 5.2;
    this.open("photo");
  }

  /** Photo mode: fist up for the picture, or back down. */
  photoPose() {
    if (!this.benji.has("cheer")) return;
    this.posing = !this.posing;
    this.sound.ui();
    this.push();
  }

  photoOrbit(dx: number, dy: number) {
    this.photo.yaw -= dx;
    this.photo.pitch = clamp(this.photo.pitch + dy, -0.1, 1.25);
  }

  photoZoom(d: number) {
    this.photo.dist = clamp(this.photo.dist + d, 1.6, this.room ? 7 : 18);
  }

  private photoCamera() {
    const ph = this.photo;
    const car = this.mode === "drive";
    const tx = car ? this.driver.x : this.pos.x;
    const tz = car ? this.driver.z : this.pos.z;
    const room = this.room;
    const y0 = (room ? this.floorAt(this.pos.x, this.pos.z) : this.benji.group.position.y) + (car ? 0.8 : 1.0);
    const flat = Math.cos(ph.pitch);
    const fx = Math.sin(ph.yaw) * flat;
    const fz = Math.cos(ph.yaw) * flat;
    // This side of any wall, and inside the room when there is one.
    const d =
      ph.dist *
      clamp(sight(tx, tz, tx + fx * ph.dist, tz + fz * ph.dist, this.solids, 0.35), 0.25, 1);
    let x = tx + fx * d;
    let z = tz + fz * d;
    if (room) {
      x = clamp(x, room.bounds.minX + 0.4, room.bounds.maxX - 0.4);
      z = clamp(z, room.bounds.minZ + 0.4, room.bounds.maxZ - 0.4);
    }
    this.camera.position.set(x, y0 + 0.2 + Math.sin(ph.pitch) * d, z);
    _look.set(tx, y0, tz);
    this.camera.lookAt(_look);
    if (this.camera.fov !== 42) {
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Draws the scene as the lens has it now and hands the canvas back, to be copied at once. */
  shoot() {
    this.stage.render();
    return this.stage.renderer.domElement;
  }

  /** A picture was taken in photo mode. */
  photoTaken() {
    this.emit("photo");
    if (this.room) return;
    const flags = this.save.flags;
    const card = POSTCARDS.find(
      (c) => !flags[`card_${c.id}`] && Math.hypot(this.pos.x - c.x, this.pos.z - c.z) < c.r,
    );
    if (!card) return;
    flags[`card_${card.id}`] = true;
    const got = POSTCARDS.filter((c) => flags[`card_${c.id}`]).length;
    if (got === POSTCARDS.length) {
      const paid = this.earn(300, 20, { quiet: true });
      this.moment(3);
      this.reveal(
        {
          img: postcardImg(card.id),
          kicker: `All ${got} postcards`,
          title: card.name,
          sub: `Memphis is yours.  +$${paid.dollars}`,
          round: false,
        },
        7,
      );
    } else {
      const paid = this.earn(40, 4, { quiet: true });
      this.sound.cash();
      this.reveal(
        {
          img: postcardImg(card.id),
          kicker: `Postcard ${got} of ${POSTCARDS.length}`,
          title: card.name,
          sub: `+$${paid.dollars}  ·  it is in your album`,
          round: false,
        },
        5.5,
      );
    }
    this.persist();
    this.push();
  }

  /** Confetti, and nothing else. */
  party(level: 1 | 2 | 3) {
    this.partyAt = this.time;
    this.live.partyLevel = level;
    this.live.party += 1;
  }

  /** A buzz in the hand, on phones that have one. */
  buzz(pattern: number | number[]) {
    if (this.buzzOn && this.headset.on) this.headset.buzz(typeof pattern === "number" ? pattern : (pattern[0] ?? 30));
    if (!this.buzzOn || typeof navigator === "undefined" || typeof navigator.vibrate !== "function")
      return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Some browsers refuse until the page has been touched.
    }
  }

  /**
   * The next view: on foot, at the wheel, in a race, on the boat. It has its own key and its own
   * button on a pad and on a touch screen, and stays chosen from one day to the next.
   */
  nextView() {
    if (this.headset.on) return this.headset.recentre();
    if (this.activity === this.fairRide && !this.overlay) return this.fairRide.flip();
    if (this.activity === this.libertyDay.thrill && !this.overlay) return this.libertyDay.thrill.flip();
    if (this.activity === this.loungeNight.screen && !this.overlay) return this.loungeNight.screen.flip();
    // Games that put the lens where the game needs it (a shot, a lane, a first-person arena) keep it there.
    const follows =
      !this.activity || this.mode === "race" || this.mode === "kart" || this.activity === this.boat;
    if (!follows || this.mode === "title" || this.intro || this.overlay) return;
    this.view = (this.view + 1) % VIEWS.length;
    try {
      localStorage.setItem("sack-v2-view", String(this.view));
    } catch {
      /* private window: the choice lasts as long as the page does */
    }
    this.sound.ui();
    this.toast(`View: ${VIEWS[this.view]!.name}`, 1.6);
    this.push();
  }

  setBuzz(on: boolean) {
    this.buzzOn = on;
    try {
      localStorage.setItem("sack-v2-buzz", on ? "1" : "0");
    } catch {
      // Not saved; it still holds for this visit.
    }
    if (on) this.buzz(40);
    this.push();
  }

  begin(activity: Activity, mode: Mode) {
    this.steps.stop();
    this.input.letGo();
    this.rides.off(true);
    this.setDown();
    this.landNow();
    this.activity = activity;
    this.mode = mode;
    this.vel.x = 0;
    this.vel.z = 0;
    this.benji.speed = 0;
    this.push();
  }

  /** Take a blaster off the rack at the arena door. */
  pickBlaster(id: string) {
    if (this.laser.choose(id)) this.sound.ui();
    else this.sound.bad();
    this.persist();
    this.push();
  }

  /** The screen where a business, a food truck or an artist asks to be put in the game. */
  openPartners(kind: Game["partnerKind"] = "billboard") {
    this.partnerKind = kind;
    this.open("partners");
  }

  /** Choose how the arena is laid out for the next match. */
  pickArena(id: string) {
    if (this.laser.chooseMap(id)) this.sound.ui();
    else this.sound.bad();
    this.persist();
    this.push();
  }

  /** Whether the blaster fires by itself on a touch screen. */
  toggleAutoFire() {
    this.laser.toggleAuto();
    this.sound.ui();
    this.persist();
    this.push();
  }

  /** Through the arena door and into a match. */
  deploy() {
    if (this.overlay === "loadout") this.close();
    this.transition(() => {
      this.setPlace("laser");
      this.begin(this.laser, "laser");
      this.laser.start();
    });
  }

  /** Activity is over: hand the controls back. */
  end(mode: Mode = "walk") {
    this.input.letGo();
    this.activity = null;
    this.mode = mode;
    this.live.meter = 0;
    this.live.tension = 0;
    this.live.cue = 999;
    this.live.turn = -1;
    this.benji.pose = null;
    this.benji.lift = 0;
    this.benji.tilt = 0;
    this.benji.sink = 0;
    this.benji.side = false;
    this.benji.visible = mode !== "drive";
    this.stage.setPunch(0);
    this.sound.duck(false);
    this.snapCamera();
    this.persist();
    this.push();
  }

  showResults(r: Results, again: (() => void) | null, close: () => void) {
    this.results = r;
    this.onAgain = again;
    this.onResultsClose = close;
    this.overlay = "results";
    this.input.locked = true;
    // A win or a record comes up under confetti, unless the moment itself just threw some.
    if ((r.win || r.record) && this.time - this.partyAt > 2.5) {
      this.party(2);
      this.buzz([45, 60, 140]);
    }
    if (r.win) this.sound.voice("call-win");
    else if (r.record) this.sound.voice("call-new-record");
    this.push();
    if (this.input.pad) setTimeout(() => this.onNav?.("init"), 60);
  }

  resultsAgain() {
    const f = this.onAgain;
    this.overlay = null;
    this.results = null;
    this.input.locked = false;
    this.input.clear();
    this.sound.ui();
    f?.();
    this.push();
  }

  open(o: Overlay) {
    this.overlay = o;
    this.input.locked = o !== null;
    this.input.clear();
    this.sound.ui();
    this.sound.duck(o === "arcade");
    this.sound.hush(o === "video");
    this.push();
    if (this.input.pad) setTimeout(() => this.onNav?.("init"), 60);
  }

  /**
   * Somebody in the crew has just won something in their Memphis. This one hears about it:
   * a call-out, the people round them jump if they are in sight, and the biggest wins put
   * a few shells up over this river too.
   */
  crewWin(name: string, level: 2 | 3, near: { x: number; z: number } | null) {
    this.toast(level === 3 ? `${name} just won big` : `${name} just got a win`, 3.2);
    this.sound.cheer();
    if (near) this.cheer(near.x, near.z, 14, 1.6);
    if (level === 3 && !this.room && this.mode !== "title") {
      this.camera.getWorldDirection(_v);
      this.fireworks.show(this.camera.position, _v, this.stage.quality === "low" ? 2 : 3);
    }
  }

  /** They have said goodbye and not much time has gone by. */
  private done = (key: string) => (this.parted.get(key) ?? -1) > this.time;

  /** Whoever is close enough to speak to: on the street, or in the room he is in. */
  someone(x = this.pos.x, z = this.pos.z, r = 1.9): Talker | null {
    const done = this.done;
    // One of the named cast, standing where no errand of theirs is in reach.
    for (const n of this.npcs)
      if (n.place === this.place && Math.hypot(n.x - x, n.z - z) < Math.min(2.2, r + 0.3) && (!done(n.id) || this.errand(n.id)))
        return { key: n.id, card: n.card, x: n.x, z: n.z, doing: "cast" };
    if (this.place !== "street")
      return this.troupes[this.place]?.nearest(x, z, r, `${this.place}-`, done) ?? null;
    const up = this.deck;
    if (up) return this.deckFolk[up.id].nearest(x, z, r, `deck-${up.id}-`, done);
    const a = this.people.nearest(x, z, r, done);
    const b = this.street.nearest(x, z, r, "t", done) ?? this.zooFolk.nearest(x, z, r, "zoo-", done) ?? this.fairFolk.nearest(x, z, r, "fair-", done) ?? this.parkFolk.nearest(x, z, r, "park-", done) ?? this.campusFolk.nearest(x, z, r, "campus-", done) ?? this.doings.nearest(x, z, r + 0.5, done);
    if (a && b) return Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b;
    return a ?? b;
  }

  /**
   * They stop, turn to him and say their piece: something new each time he asks, up to a point.
   * A few lines in they say goodbye, go back to what they were doing, and leave him be for a while.
   */
  private talkTo(who: Talker, name: string) {
    const t = this.talking;
    if (t.key !== who.key || this.time - t.at > 25) {
      t.key = who.key;
      t.said = 0;
    }
    t.at = this.time;
    const cast = who.doing === "cast" ? CAST[who.key as CastId] : null;
    const face = cast?.portrait ?? who.card.face;
    const turn = this.talks.get(who.key) ?? 0;
    const citizen = who.key[0] === "w" ? this.people.walkers[Number(who.key.slice(1))] : undefined;
    const over = t.said >= (cast ? 2 : TALK);
    const about = citizen ? this.people.citizens.about(citizen) : null;
    let text: string;
    if (over) text = about?.bye ?? goodbye(who.key, turn);
    else if (cast) text = castLine(who.key, turn);
    else if (about && t.said === 0) text = about.met > 0 ? again(who.key, about.met) : about.plan;
    else if (about && t.said === 1 && (about.news || about.met > 1)) text = about.news || about.plan;
    else {
      const rank = rankOf(this.save.respect);
      text = chat(
        who.key,
        {
          doing: who.doing,
          district: districtAt(this.pos.x, this.pos.z),
          place: this.place,
          phase: this.sky.phase === "dusk" ? "golden" : this.sky.phase,
          rain: this.weather.want > 0,
          rank: rank.name,
          rankIndex: rank.index,
          fit: OUTFITS[this.save.wearing].name.split(" · ")[0]!,
          ride: rideById(this.save.ride).name,
        },
        turn,
      );
    }
    const stay = over ? 2.4 : 6;
    if (who.key[0] === "w" || who.key[0] === "s") this.people.hail(who.key, stay);
    else if (who.key.startsWith("do-")) this.doings.hail(who.key, stay);
    else if (who.key[0] === "t") this.street.hail(who.key, "t", stay);
    else if (this.place !== "street") this.troupes[this.place]?.hail(who.key, `${this.place}-`, stay);
    if (over) {
      t.key = "";
      this.parted.set(who.key, this.time + 40);
      if (citizen) this.people.citizens.part(citizen);
    } else {
      t.said++;
      this.talks.set(who.key, turn + 1);
    }
    this.dialogue.length = 0;
    this.say(cast?.name ?? name, text, face);
    this.dialogue[0]!.from = who;
    this.sound.ui();
  }

  /** His fist in the air for a moment, if he is standing about on foot. */
  fistUp(seconds: number) {
    if (!this.activity && this.mode === "walk") this.fistLeft = Math.max(this.fistLeft, seconds);
  }

  /** Court OG's table: which game to run. */
  playBall(kind: HoopsKind) {
    this.close();
    this.transition(() => {
      const c = this.courts[this.courtAt];
      this.hoops.useCourt(c.shape, c.hoops, c.nets);
      this.begin(this.hoops, "hoops");
      this.hoops.start(kind);
    });
  }

  /** A live game on the court he is at: `size` a side. */
  playLive(size: 1 | 2) {
    this.close();
    this.transition(() => {
      const c = this.courts[this.courtAt];
      this.streetball.useCourt(c.shape, c.hoops, c.nets);
      this.begin(this.streetball, "hoops");
      this.streetball.start(size);
    });
  }

  courtShape(key: CourtKey) {
    return this.courts[key].shape;
  }

  /** Put a skill point into his game. */
  raiseSkill(s: Skill) {
    if (raise(this.save.best, s)) this.sound.cash();
    else this.sound.bad();
    this.persist();
    this.push();
  }

  /** A game inside a cabinet's browser takes the pad and the speakers, and gives them back. */
  webPlay(on: boolean) {
    this.webOn = on;
    this.input.padOff = on;
    this.sound.hush(on);
  }

  /** He picks a film: into a seat, lights down, and it runs on the big screen. */
  runFilm(f: Film) {
    // The one already on is paid for.
    const again = this.show.film?.id === f.id;
    if (!again && !this.spend(TICKET)) return;
    this.close();
    if (!again && this.show.film) this.show.stop();
    this.outdoors = this.place === "street";
    this.vel.x = this.vel.z = 0;
    this.benji.speed = 0;
    if (again) this.show.sit(true);
    else this.show.start(f);
    this.theater.settle();
  }

  /** Whether the film he has on, or is picking, is out at the drive-in. */
  get atLot() {
    return this.outdoors;
  }

  /** Down in a seat with a film already on, or with the bill in hand. `row` is the one he is stood at. */
  sitDown(row?: number) {
    if (row !== undefined) {
      const c = this.rooms.cinema;
      const free = c.house.filter((h) => h.row === row && !h.taken).sort((a, b) => Math.abs(a.x - c.screen.x) - Math.abs(b.x - c.screen.x))[0];
      if (free && this.theater.seat.row !== row) this.theater.seat = free;
    }
    if (!this.show.film) return this.open("cinema");
    this.show.sit(true);
    this.theater.settle();
  }

  /** The people near a point get up and clap with him. */
  audience(x: number, z: number) {
    this.troupes[this.place === "street" ? "cinema" : this.place]?.cheer(x, z, 9, 1.6);
  }

  /** How high the floor is where he is, or anywhere else in the room. */
  floorAt(x: number, z: number) {
    return this.room ? this.room.floorY + (this.room.rise?.(x, z) ?? 0) : standHeight(x, z);
  }

  /** Something small in the air has got to somebody's head. They have a word to say about it. */
  bopped(x: number, y: number, z: number) {
    if (this.place !== "cinema") return false;
    for (const h of this.rooms.cinema.seats) {
      if (Math.abs(h.x - x) > 0.3 || Math.abs(h.z - z) > 0.3 || Math.abs(h.y + 1.25 - y) > 0.3) continue;
      if (this.time > this.shushed) {
        this.shushed = this.time + 2;
        this.troupes.cinema?.cheer(h.x, h.z, 0.4, 0.5);
        this.say(`Row ${h.id[0]}`, pick(Math.random, ["Hey! I'm trying to watch this.", "Who threw that?", "Boy, that's two dollars of popcorn.", "Shhh!", "Do it again and see."]), null);
      }
      return true;
    }
    return false;
  }
  private shushed = 0;

  /** He has got to the bottom of the tub, or the cup. */
  snackGone(what: "popcorn" | "drink") {
    this.snack = this.snack === "both" ? (what === "popcorn" ? "drink" : "popcorn") : null;
    this.push();
  }

  /** Up out of the seat. The film goes on behind him. */
  leaveSeat() {
    this.show.sit(false);
    if (this.place === "cinema") {
      // Out along the row to the steps.
      this.pos.x = this.rooms.cinema.screen.x;
      this.pos.z = this.theater.seat.z;
    }
    this.chase(0, true);
  }

  /** Off the counter in the lobby, or brought to his seat. */
  buySnack(what: "popcorn" | "drink") {
    if (!this.spend(SNACK)) return;
    this.snack = this.snack && this.snack !== what ? "both" : what;
    this.theater.fill(what);
    this.fedUntil = Math.max(this.fedUntil, this.time) + (what === "popcorn" ? 90 : 60);
    const till = this.rooms.cinema.till[what];
    if (this.place === "cinema") this.troupes.cinema?.serveAt(till.x, till.z);
    this.toast(this.snack === "both" ? "Popcorn and a drink. Now it's a movie." : what === "popcorn" ? "Extra butter. Go find a seat." : "Ice cold, lid on, straw in.", 3);
    this.push();
  }

  /** From his seat: the whole picture, as big as this screen can show it. */
  private seatCam(dt: number) {
    const p = this.outdoors ? this.lot.picture : { ...this.rooms.cinema.picture, x: this.rooms.cinema.screen.x };
    const film = this.show.showing;
    const w = film ? Math.min(p.w, p.h * this.show.shape) : p.w * 0.72;
    const h = film ? w / this.show.shape : p.h;
    const { aspect } = this.camera;
    const fov = 46;
    const k = Math.tan((fov * Math.PI) / 360);
    // Far enough back for the picture and a little of the room round it, but still in the house.
    const far = Math.min(this.outdoors ? 60 : 22, Math.max((h * 0.66) / k, (w * 0.52) / (k * aspect)));
    const tall = Math.max(h * 0.66, (w * 0.52) / aspect);
    const open = (Math.atan(tall / far) * 360) / Math.PI;
    _v.set(p.x, p.y - 0.45, p.z + far);
    const near = this.camera.position.distanceTo(_v) < 14 && dt > 0;
    if (near) this.camera.position.lerp(_v, damp(2.6, dt));
    else this.camera.position.copy(_v);
    this.camera.lookAt(p.x, p.y - 0.45, p.z);
    if (Math.abs(this.camera.fov - open) > 0.05) {
      this.camera.fov = near ? this.camera.fov + (open - this.camera.fov) * damp(3, dt) : open;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Take a seat for Tinyy's sets. The show has the screen, the speakers and the pad until he leaves. */
  seeTinyy() {
    const first = !this.save.flags.sawTinyy;
    if (first) {
      this.save.flags.sawTinyy = true;
      this.earn(0, 2, { quiet: true });
      this.persist();
    }
    this.open("tinyy");
    this.webPlay(true);
  }

  /** Another tab in the cabinet's browser. */
  swapCabinet(id: string) {
    if (this.overlay !== "arcade" || !CABINETS.some((c) => c.id === id && c.link)) return;
    this.cabinet = id;
    this.sound.ui();
    this.push();
  }

  close() {
    const was = this.overlay;
    this.webPlay(false);
    this.overlay = null;
    this.input.locked = false;
    this.input.clear();
    this.sound.duck(false);
    if (was === "photo") {
      this.posing = false;
      this.camera.fov = this.room ? 52 : 46;
      this.camera.updateProjectionMatrix();
      this.snapCamera();
    }
    if (was === "table") this.board.leave();
    if (was === "results") {
      const f = this.onResultsClose;
      this.results = null;
      this.onAgain = null;
      this.onResultsClose = null;
      f?.();
    }
    this.cabinet = null;
    this.push();
  }

  private openShop(focus: string | null) {
    this.shopFocus = focus;
    this.open("shop");
  }

  /** Fade to black, run `swap`, fade back. */
  transition(swap: () => void) {
    this.landNow();
    if (this.afterFade) return;
    this.fadeTo = 1;
    this.afterFade = swap;
    this.sound.door();
  }

  enter(place: Exclude<Place, "street" | "laser">) {
    this.transition(() => {
      if (place === "shop") this.shopping.open();
      this.setPlace(place);
      const r = this.rooms[place];
      this.pos.x = r.spawn.x;
      this.pos.z = r.spawn.z;
      this.heading = r.spawn.heading;
      this.camYaw = r.spawn.heading;
      this.vel.x = this.vel.z = 0;
      this.snapCamera();
      if (place === "hq") this.emit("entered_hq");
      if (place === "fun" && !this.save.flags.seenFun) {
        this.save.flags.seenFun = true;
        this.toast("Win tickets at any game, then cash them at the prize counter.", 5);
      }
    });
  }

  leave(x: number, z: number, heading: number) {
    this.transition(() => {
      this.setPlace("street");
      this.pos.x = x;
      this.pos.z = z;
      this.heading = heading;
      this.camYaw = heading;
      this.vel.x = this.vel.z = 0;
      this.snapCamera();
    });
  }

  setPlace(place: Place) {
    this.steps.stop();
    for (const r of Object.values(this.rooms)) r.group.visible = false;
    if (place !== "hq") this.untry();
    if (place !== "shop" && this.place === "shop") this.shopping.left();
    if (place !== "cinema") {
      this.snack = null;
      this.theater.empty();
    }
    if (this.show.film && place !== (this.outdoors ? "street" : "cinema")) {
      this.show.stop();
      this.rooms.cinema.run(null);
      this.lot.run(null);
    }
    this.place = place;
    this.room = place === "street" ? null : this.rooms[place];
    if (this.room) this.room.group.visible = true;
    const out = !this.room;
    this.city.exterior.visible = out;
    this.sky.sun.visible = out;
    this.sky.dome.visible = out;
    this.push();
  }

  /** Put Benji somewhere in the current place. */
  warp(x: number, z: number, heading: number) {
    this.steps.stop();
    this.pos.x = x;
    this.pos.z = z;
    this.heading = heading;
    this.camYaw = heading;
    this.vel.x = this.vel.z = 0;
    this.benji.place(x, z);
    this.benji.heading = heading;
    this.snapCamera();
  }

  get solids(): Solid[] {
    if (this.room) return this.room.solids;
    const up = this.deck;
    return up ? this.deckWalls[up.id].all : this.rides?.kind === "hover" ? this.rides.walls : this.city.solids;
  }

  private deckWalls = { tower: deckSolids(DECKS.tower), pyramid: deckSolids(DECKS.pyramid) };

  /** The lookout he is up on, if he is on one. */
  get deck(): Deck | null {
    return this.room ? null : deckAt(this.pos.x, this.pos.z);
  }

  get floorY(): number | null {
    return this.room ? this.floorAt(this.pos.x, this.pos.z) + 0.03 : null;
  }

  // ---------------------------------------------------------------- economy and story

  stepId() {
    return STORY[this.save.step]?.id ?? "";
  }

  wearing(id: OutfitId) {
    return this.save.wearing === id;
  }

  /** Pay out with every bonus applied. Returns what was actually paid. */
  earn(dollars: number, respect: number, opts: { quiet?: boolean; race?: boolean } = {}) {
    const was = rankOf(this.save.respect);
    let d =
      dollars * (1 + (this.save.owned.length - 1) * COLLECTION_BONUS) * (1 + was.index * RANK_PAY);
    if (this.time < this.fedUntil) d *= 1.1;
    if (opts.race && this.wearing("tour_black")) d *= 1.1;
    let r = respect;
    if (this.wearing("tour_white")) r *= 1.1;
    const dd = Math.round(d);
    const rr = Math.round(r);
    this.save.dollars += dd;
    this.save.respect += rr;
    if (dd > 0 && !opts.quiet) this.sound.cash();
    // A new name in the city's mouth.
    const now = rankOf(this.save.respect);
    if (now.index > was.index) {
      this.rankUp = { name: now.name, left: 0.9 };
    }
    return { dollars: dd, respect: rr };
  }

  spend(cost: number) {
    if (this.save.dollars < cost) {
      this.toast(`You need $${cost}. Hoops, fish and races all pay.`);
      this.sound.bad();
      return false;
    }
    this.save.dollars -= cost;
    if (cost > 0) this.sound.cash();
    this.push();
    return true;
  }

  winTickets(n: number) {
    const won = Math.round(n * (this.wearing("doll") ? 1.25 : 1));
    this.save.tickets += won;
    this.visitTickets += won;
    this.emit("tickets", this.visitTickets);
    return won;
  }

  /** A new day brings a new drop; a day missed ends the run. */
  private rollDaily() {
    const d = this.save.daily;
    const today = dayKey();
    if (d.day !== today) {
      d.day = today;
      d.done = false;
    }
    if (d.last !== today && d.last !== dayBefore(today)) d.streak = 0;
    return dailyFor(today);
  }

  private checkDaily(kind: string, n: number, extra: number) {
    if (this.free) return;
    const d = this.save.daily;
    const job = this.rollDaily();
    if (this.calm || d.done || !meets(job.goal, kind, n, extra)) return;
    d.done = true;
    d.streak += 1;
    d.last = d.day;
    const got = this.earn(dailyPay(d.streak), 6, { quiet: true });
    this.moment(2);
    this.toast(
      `Today's drop done: ${job.title}  +$${got.dollars}${d.streak > 1 ? `  ·  ${d.streak} days running` : ""}`,
      5,
    );
    this.persist();
  }

  /** Something happened. Moves the story and the bounty board along. */
  emit(kind: string, n = 0, extra = 0) {
    if (this.free) return this.push();
    this.checkDaily(kind, n, extra);
    const step = STORY[this.save.step];
    const want = step?.done;
    const hit =
      (want === "entered_hq" && kind === "entered_hq") ||
      (want === "met_k" && kind === "met_k") ||
      (want === "delivered" && kind === "delivered") ||
      (want === "hoops_10" && kind === "hoops" && n >= 10) ||
      (want === "fish_1" && kind === "fish") ||
      (want === "ate" && kind === "ate") ||
      (want === "bowled" && kind === "bowl") ||
      (want === "raced" && kind === "race" && n === 1) ||
      (want === "fun_tickets" && kind === "tickets" && n >= 40) ||
      (want === "bought" && kind === "bought") ||
      (want === "wore" && kind === "wore");
    // After the Drop Day a step names what has to happen, how big, and how many times.
    const goal = step?.goal;
    let met = false;
    if (
      goal &&
      kind === goal.kind &&
      n >= (goal.n ?? -Infinity) &&
      n <= (goal.max ?? Infinity) &&
      extra >= (goal.extra ?? -Infinity)
    ) {
      this.save.count += 1;
      met = this.save.count >= (goal.times ?? 1);
    }
    // Nothing left on the streets to pick up: the errand is done.
    if (goal?.kind === "coin" && kind === "coin" && this.coins.left === 0) met = true;
    if (step && (hit || met)) {
      const got = this.earn(step.pay, step.respect, { quiet: true });
      const from = chapterOf(this.save.step);
      this.save.step++;
      this.save.count = 0;
      this.sound.cheer();
      const next = STORY[this.save.step];
      const to = chapterOf(this.save.step);
      this.toast(
        `${step.title}: done${got.dollars ? `  +$${got.dollars}` : ""}  +${got.respect} Respect`,
        4,
      );
      if (!next) {
        this.moment(3);
        this.say(
          "K Blanco",
          "Look at you. Drop Day was the audition. This city has your name on it now.",
          CAST.kBlanco.portrait,
          "k-finale",
        );
        this.say(
          "K Blanco",
          STORE_REWARD.code
            ? `One more thing. ${STORE_REWARD.note || "Take this to the real store."}  Code: ${STORE_REWARD.code}`
            : "The board is yours from here. There is always work in Memphis.",
          CAST.kBlanco.portrait,
          STORE_REWARD.code ? "" : "k-board-is-yours",
        );
      } else {
        if (to && from && to.name !== from.name) {
          // A chapter closed.
          this.moment(3);
          this.say(
            "K Blanco",
            from.name === "THE DROP DAY"
              ? "You ran the whole Drop Day. Now the city knows your face. Keep your phone on."
              : "Half of Memphis is wearing the brand because of you. The other half is about to.",
            CAST.kBlanco.portrait,
            from.name === "THE DROP DAY" ? "k-chapter-one" : "k-chapter-two",
          );
        }
        if (next.who && next.line)
          this.say(
            next.who,
            next.line,
            next.who === "K Blanco" ? CAST.kBlanco.portrait : null,
            `step-${next.id}`,
          );
        if (next.done === "bought" && this.save.owned.length > 1) this.emit("bought");
        else if (next.done === "wore" && this.save.wearing !== "starter") this.emit("wore");
      }
      this.persist();
    } else if (!step) {
      const b = BOUNTIES[this.save.bounty % BOUNTIES.length]!;
      const done =
        (b.id === "hoops_20" && kind === "hoops" && n >= 20) ||
        (b.id === "hoops_fire" && kind === "hoops" && extra >= 5) ||
        (b.id === "fish_big" && kind === "fish" && n >= 8) ||
        (b.id === "fish_5" && kind === "fish" && extra >= 5) ||
        (b.id === "bowl_120" && kind === "bowl" && n >= 120) ||
        (b.id === "strike_3" && kind === "bowl" && extra >= 3) ||
        (b.id === "race_win" && kind === "race" && n === 1) ||
        (b.id === "tickets_80" && kind === "tickets" && n >= 80);
      if (done) {
        const got = this.earn(b.pay, b.respect, { quiet: true });
        this.save.bounty++;
        this.sound.cheer();
        this.toast(`Bounty paid: ${b.title}  +$${got.dollars}  +${got.respect} Respect`, 4);
        this.persist();
      }
    }
    this.push();
  }

  /** The box from K Blanco goes to Court OG: at the sign-up table or wherever he is spoken to. */
  private handOff() {
    if (!this.save.flags.carrying) return;
    this.save.flags.carrying = false;
    this.dialogue.length = 0;
    this.say(
      "Court OG",
      "That's the new drop? Lil' man came through. Now let me see that jumper.",
      null,
      "og-new-drop",
    );
    this.emit("delivered");
  }

  /**
   * What one of the named cast has to do with the job in hand, if anything. Whoever the job is
   * for answers about the job, whatever way Benji comes up to them: never with small talk while it
   * is open, and never two things at once.
   */
  private errand(id: CastId): { label: string; act: () => void } | null {
    const step = STORY[this.save.step];
    if (!step) return null;
    const owner = step.who
      ? (Object.keys(CAST) as CastId[]).find((k) => CAST[k].name === step.who)
      : DROP_DAY_WHO[step.id];
    if (owner !== id) return null;
    const c = CAST[id];
    if (step.id === "deliver")
      return this.save.flags.carrying
        ? { label: "Hand Court OG the drop", act: () => this.handOff() }
        : null;
    if (id === "kBlanco")
      return {
        label: this.stepId() === "meet" ? "Talk to K Blanco" : `K Blanco: ${step.title}`,
        act: () => this.talkK(),
      };
    const line = step.line ?? DROP_DAY_LINES[step.id] ?? step.detail;
    return {
      label: `${c.name}: ${step.title}`,
      act: () => {
        // Already told him: that is the end of it, till he asks again.
        if (this.dialogue[0]?.text === line) return this.nextLine();
        this.dialogue.length = 0;
        this.say(c.name, line, c.portrait ?? null);
        this.toast(step.detail);
        this.sound.ui();
      },
    };
  }

  private talkK() {
    if (this.stepId() === "crown") {
      if (this.wearing("sackrow_11")) return this.emit("crown");
      this.say(
        "K Blanco",
        "Where is the eleven? The dress-up room is right up front. I'll wait.",
        CAST.kBlanco.portrait,
        "k-where-is-the-eleven",
      );
      return;
    }
    if (this.stepId() === "meet") {
      this.save.flags.carrying = true;
      this.say(
        "K Blanco",
        "Fresh off the press. Run this box to Court OG at the 901 Court, up the riverfront.",
        CAST.kBlanco.portrait,
        "k-fresh-off-the-press",
      );
      this.say(
        "K Blanco",
        "And Benji, everything on these walls is real. Pick a piece, wear it out.",
        CAST.kBlanco.portrait,
        "k-on-these-walls",
      );
      this.emit("met_k");
      return;
    }
    this.openShop(null);
  }

  private baitShop() {
    const s = this.save;
    if (s.cooler.length) {
      const total = s.cooler.reduce((sum, f) => sum + f.pay, 0);
      const got = this.earn(total, Math.min(6, s.cooler.length));
      this.toast(`Sold ${s.cooler.length} fish  +$${got.dollars}`);
      s.cooler = [];
      this.persist();
      this.push();
      return;
    }
    if (!this.spend(10)) return;
    s.bait += 5;
    this.toast("5 bait. Go get 'em.");
    this.push();
  }

  // ---------------------------------------------------------------- UI calls

  buy(id: string) {
    const p = productById(id);
    if (!p || this.save.owned.includes(id)) return;
    if (!this.spend(p.cost)) return;
    this.save.owned.push(id);
    if (p.wear && !this.save.outfits.includes(p.wear)) this.save.outfits.push(p.wear);
    this.toast(
      p.wear
        ? `${p.name} is yours. Put it on in the dress-up room.`
        : `${p.name} is yours. Every piece raises your payouts.`,
      4,
    );
    this.emit("bought");
    this.persist();
    this.push();
  }

  /** A fit earned by doing something, not bought. */
  award(id: OutfitId) {
    if (this.save.outfits.includes(id)) return false;
    this.save.outfits.push(id);
    this.toast(`${OUTFITS[id].name} unlocked. It's in your closet at the HQ.`, 5);
    this.sound.cash();
    this.persist();
    this.push();
    return true;
  }

  /** In front of the glass at the HQ he can put on anything the shop sells. It goes back when he leaves. */
  tryOn(id: OutfitId) {
    if (this.place !== "hq" || !(id in OUTFITS)) return;
    if (this.save.outfits.includes(id)) return this.wear(id);
    this.trying = id;
    this.dressTwin(id);
    this.sound.ui();
    this.toast(`${OUTFITS[id].name}. Look in the glass, then see K if you want it.`, 4.5);
    this.push();
  }

  private dressTwin(id: OutfitId) {
    this.benji.setArt(OUTFITS[id].art);
    this.twin.setArt(OUTFITS[id].art);
  }

  private untry() {
    if (!this.trying) return;
    this.trying = null;
    this.dressTwin(this.save.wearing);
  }

  /** A piece off the press in the custom lab: on the screen, on the wall, and kept with his things. */
  saveDesign(d: Design, over = -1) {
    const list = this.save.designs;
    const one = cleanDesign(d);
    if (over >= 0 && over < list.length) list.splice(over, 1);
    const first = !list.length && !this.save.flags.madePiece;
    list.unshift(one);
    list.length = Math.min(list.length, MAX_DESIGNS);
    this.rooms.hq.wings.design.set(one);
    if (first) {
      this.save.flags.madePiece = true;
      this.earn(25, 3, { quiet: true });
    }
    this.sound.cash();
    this.toast(first ? "Off the press. It's up on the lab wall. +$25" : "Off the press. It's up on the lab wall.", 4);
    this.persist();
    this.push();
  }

  dropDesign(i: number) {
    this.save.designs.splice(i, 1);
    this.rooms.hq.wings.design.set(this.save.designs[0] ?? FIRST_DESIGN);
    this.persist();
    this.push();
  }

  wear(id: OutfitId) {
    if (!this.save.outfits.includes(id)) return;
    this.trying = null;
    this.twin.setArt(OUTFITS[id].art);
    this.save.wearing = id;
    this.benji.setArt(OUTFITS[id].art);
    this.sound.ui();
    if (id !== "starter") this.emit("wore");
    this.persist();
    this.push();
  }

  order(id: string) {
    const f = FOOD.find((x) => x.id === id);
    if (!f) return;
    let plate = f.name;
    if (f.fish) {
      // The house truck cooks what you caught: the best fish in the cooler goes on the grill.
      const cooler = this.save.cooler;
      if (!cooler.length) {
        this.sound.bad();
        this.toast("Nothing in the cooler. Catch something off the pier and bring it back.", 4);
        return;
      }
      if (!this.spend(f.cost)) return;
      const best = cooler.reduce((a, b) => (b.pay > a.pay ? b : a));
      cooler.splice(cooler.indexOf(best), 1);
      plate = `Blackened ${best.name}`;
    } else if (!this.spend(f.cost)) return;
    this.fedUntil = this.time + f.seconds;
    // Whoever is in the window hands it over.
    if (this.place === "street") this.street.serveAt(this.pos.x, this.pos.z);
    else this.troupes[this.place]?.serveAt(this.pos.x, this.pos.z);
    if (f.respect) this.earn(0, f.respect, { quiet: true });
    this.toast(`${plate}. ${f.line}`, 4);
    this.emit("ate");
    this.close();
  }

  /** Coins: bank the ones Benji runs or drives through. A quick string of them pays a little more each. */
  private updateCoins(dt: number, paused: boolean) {
    if (this.room || this.mode === "title") return;
    const riding = this.mode === "drive" || this.mode === "race";
    const free = !paused && (this.mode === "walk" || riding);
    const got = this.coins.update(
      this.time,
      riding ? this.driver.x : this.pos.x,
      riding ? this.driver.z : this.pos.z,
      free ? (riding ? 2.6 : 1.35) : 0,
      this.save.flags,
    );
    this.coinRunLeft -= dt;
    if (this.coinRunLeft <= 0) this.coinRun = 0;
    if (!got) return;
    for (let i = 0; i < got; i++) {
      this.coinRun++;
      this.earn((5 + Math.min(10, this.coinRun - 1)) * (this.wearing("fresh_blue") ? 2 : 1), 0, {
        quiet: true,
      });
      if (STORY[this.save.step]?.goal?.kind === "coin") this.emit("coin", 1);
    }
    this.coinRunLeft = 4;
    this.sound.cash();
    const have = this.coins.total - this.coins.left;
    if (have >= 100) this.award("fresh_blue");
    if (this.coins.left === 0) {
      // Every coin in Memphis: a real payout, and they all come back.
      const bonus = this.earn(500, 25);
      this.coins.reset(this.save.flags);
      this.toast(`Every coin in Memphis. +$${bonus.dollars} and they're back out.`, 5);
    } else if (have % 25 === 0) {
      const bonus = this.earn(60, 3, { quiet: true });
      this.toast(
        `${have} coins banked  +$${bonus.dollars} bonus  ·  ${this.coins.left} still out there`,
        3.5,
      );
    } else
      this.toast(
        this.coinRun > 1
          ? `Coin x${this.coinRun}  +$${5 + Math.min(10, this.coinRun - 1)}   ${have}/${this.coins.total}`
          : `Coin  +$5   ${have}/${this.coins.total}`,
        1.6,
      );
  }

  /**
   * Veli's screen. The video runs whenever Benji is on the lot and its sound comes up as he
   * walks toward it, with the city's own music stepping back so the track is the one you hear.
   */
  private updateVeli(dt: number) {
    const scr = this.city.anchors.trucks.screen;
    const out = !this.room && this.mode !== "title";
    const px = this.mode === "drive" || this.mode === "race" ? this.driver.x : this.pos.x;
    const pz = this.mode === "drive" || this.mode === "race" ? this.driver.z : this.pos.z;
    const d = out ? Math.hypot(px - scr.x, pz - scr.z) : 999;
    if (!this.veli && d < 80 && typeof document !== "undefined") {
      const video = document.createElement("video");
      video.src = FOOD_TRUCKS.find((t) => t.video)!.video!.src;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("playsinline", "true");
      const tex = new THREE.VideoTexture(video);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.veli = { video, tex };
      video.addEventListener("playing", () => {
        if (scr.mat.map !== tex) {
          scr.mat.map = tex;
          scr.mat.needsUpdate = true;
        }
      });
    }
    const v = this.veli;
    if (!v) return;
    // Watching it full size, in a menu, or far away: the screen on the lot rests.
    const on = d < 70 && this.overlay !== "video";
    let want = 0;
    if (on) {
      if (v.video.paused) void v.video.play().catch(() => undefined);
      want = this.sound.musicOn && this.overlay === null ? clamp(1 - (d - 5) / 30, 0, 1) : 0;
    } else if (!v.video.paused) v.video.pause();
    this.veliVol += clamp(want - this.veliVol, -dt * 1.6, dt * 1.2);
    v.video.muted = this.veliVol < 0.01;
    v.video.volume = clamp(this.veliVol * 0.9, 0, 1);
    this.sound.bed(1 - this.veliVol);
    // Benji and whoever is standing around catch the beat.
    this.benji.groove = this.veliVol > 0.25 ? v.video.currentTime : -1;
    for (const n of this.npcs)
      if (n.id === "mamaDee") n.card.groove = this.veliVol > 0.25 ? v.video.currentTime + 0.3 : -1;
  }

  redeem(id: string) {
    const p = PRIZES.find((x) => x.id === id);
    if (!p) return;
    if (p.outfit && this.save.outfits.includes(p.outfit)) return;
    if (this.save.tickets < p.tickets) {
      this.sound.bad();
      this.toast(`${p.tickets - this.save.tickets} more tickets for the ${p.name}.`);
      return;
    }
    this.save.tickets -= p.tickets;
    if (p.outfit) this.save.outfits.push(p.outfit);
    if (p.bait) this.save.bait += p.bait;
    if (p.dollars) this.save.dollars += p.dollars;
    this.sound.cash();
    this.toast(p.outfit ? `${p.name} unlocked. It's in your closet.` : `${p.name} claimed.`, 4);
    this.persist();
    this.push();
  }

  /** A cabinet game ended with this many tickets. */
  arcadeWin(tickets: number) {
    if (tickets <= 0) return 0;
    const won = this.winTickets(tickets);
    this.sound.cash();
    this.persist();
    this.push();
    return won;
  }

  taxi(poiId: string) {
    const p = POIS.find((x) => x.id === poiId);
    if (!p || this.mode !== "walk" || this.place !== "street") return;
    if (!this.spend(10)) return;
    this.close();
    this.transition(() => {
      this.pos.x = p.arrive?.x ?? p.x;
      this.pos.z = p.arrive?.z ?? p.z + 2;
      if (p.arrive) {
        this.heading = p.arrive.heading;
        this.camYaw = p.arrive.heading;
      }
      pushOut(this.pos, 0.5, this.city.solids);
      this.vel.x = this.vel.z = 0;
      this.snapCamera();
    });
  }

  /** The pause menu's graphics switch. "auto" hands the choice back to the frame rate. */
  setQuality(q: Quality | "auto") {
    tooMuch(false);
    this.auto = q === "auto";
    try {
      if (q === "auto") localStorage.removeItem("sack-v2-quality");
      else localStorage.setItem("sack-v2-quality", q);
    } catch {
      /* private mode */
    }
    if (q === "auto") {
      this.gLocked = false;
      this.gSlow = this.gFast = this.gStuck = 0;
      this.gHold = 2;
      this.setRung(this.rung);
    } else {
      this.stage.setScale(1);
      this.stage.setQuality(q);
      this.fitQuality();
    }
    this.push();
  }

  /** Everything outside the renderer that depends on the graphics level. */
  private fitQuality() {
    const q = this.stage.quality;
    this.sky.reflect = q !== "low";
    this.city.reach = q === "high" ? 1 : q === "medium" ? 0.75 : 0.5;
    if (this.lite.on !== (q === "low")) this.lite.apply(this.scene, q === "low");
    const size = q === "high" ? 2048 : 1024;
    const shadow = this.sky.sun.shadow;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    // Shadows and reflections are compiled into every surface: have them rebuilt.
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const one of Array.isArray(m) ? m : [m]) one.needsUpdate = true;
    });
  }

  private setRung(i: number) {
    this.rung = clamp(i, 0, RUNGS.length - 1);
    const r = RUNGS[this.rung]!;
    const changed = r.quality !== this.stage.quality;
    this.stage.setQuality(r.quality);
    this.stage.setScale(r.scale);
    if (changed) this.fitQuality();
    saveRung(this.rung, this.tooSlow);
    this.push();
  }

  /**
   * Watches the frame rate a second at a time. Two slow seconds in a row drop one rung
   * (resolution first, then effects); a long smooth run tries one rung up, once. If dropping
   * does not make it any faster the screen is what sets the pace, so it climbs back and stops.
   */
  private govern(real: number) {
    if (!this.auto || this.gLocked) return;
    // The opening is no time to rebuild the picture, nor is getting it ready a fair test.
    if (this.intro || (this.mode === "title" && this.warmed.at < WARM)) {
      this.gClock = this.gFrames = 0;
      return;
    }
    // A tab coming back, a level loading, a menu or a fade tell nothing about the device.
    const steady = real < 1.5 && this.live.fade < 0.05 && this.overlay === null;
    if (!steady) {
      this.gClock = this.gFrames = 0;
      this.gHold = Math.max(this.gHold, 1);
      return;
    }
    if (this.gHold > 0) {
      this.gHold -= real;
      return;
    }
    this.gClock += real;
    this.gFrames++;
    if (this.gClock < 1) return;
    const fps = this.gFrames / this.gClock;
    this.gClock = this.gFrames = 0;

    if (this.gBefore > 0) {
      // First full second after a drop: did it buy anything?
      const no = fps < this.gBefore * 1.12;
      if (no && !this.gStuck) this.gFrom = this.gWas;
      this.gStuck = no ? this.gStuck + 1 : 0;
      this.gBefore = 0;
      if (this.gStuck >= 2) {
        this.gLocked = true;
        this.tooSlow = -1;
        // A blurrier picture that is no faster is no use: back to where that began.
        this.setRung(this.gFrom);
        return;
      }
    }
    if (this.gProbeLeft > 0) {
      // Just climbed a rung: it has to hold the pace it had before, or it goes straight back.
      this.gProbeLeft--;
      if (fps < this.gProbe * 0.9) {
        this.gProbeLeft = 0;
        this.tooSlow = Math.max(this.tooSlow, this.rung);
        this.gHold = 1.2;
        this.gSlow = this.gFast = 0;
        this.setRung(this.rung + 1);
        return;
      }
    }
    this.gRate += (fps - this.gRate) * 0.3;
    if (fps < 42) {
      this.gSlow++;
      this.gFast = 0;
    } else if (fps > 56) {
      this.gFast++;
      this.gSlow = 0;
    } else this.gSlow = this.gFast = 0;

    if (this.gSlow >= 2 && this.rung < RUNGS.length - 1) {
      this.tooSlow = Math.max(this.tooSlow, this.rung);
      this.gBefore = fps;
      this.gWas = this.rung;
      this.gSlow = 0;
      this.gHold = 1.2;
      // Far off the pace: take two steps at once.
      this.setRung(this.rung + (fps < 22 ? 2 : 1));
    } else if (this.gFast >= 10 && this.rung - 1 > this.tooSlow) {
      this.gFast = 0;
      this.gHold = 2;
      this.gProbe = this.gRate;
      this.gProbeLeft = 4;
      this.setRung(this.rung - 1);
    }
  }

  /** Rain on, rain off, or back to whatever the sky decides. */
  setRain(on: boolean | "auto") {
    const w = this.weather;
    w.pinned = on !== "auto";
    if (on === true) w.want = 1;
    else if (on === false) w.want = 0;
    this.push();
  }

  /** Asked for in photo mode: it rains, or stops, as if the sky had decided to. */
  orderRain(on: boolean) {
    const w = this.weather;
    if (w.pinned) return this.setRain(on);
    w.want = on ? 1 : 0;
    w.left = 80;
    w.next = 300;
    this.push();
  }

  /** Fireworks over the river when night falls, and a rainbow when daytime rain clears. */
  private runSkyShows(dt: number, paused: boolean) {
    const ns = this.nightShow;
    const phase = this.sky.phase;
    const about =
      !this.calm && !this.room && !this.intro && (this.mode === "walk" || this.mode === "drive");
    if (phase !== ns.was) {
      if (phase === "night" && ns.was !== "" && about && this.weather.rain < 0.2) {
        ns.left = 15;
        ns.next = 1.5;
        this.toast("Fireworks over the river tonight.", 4);
      }
      ns.was = phase;
    }
    if (ns.left > 0 && !paused) {
      ns.left -= dt;
      ns.next -= dt;
      if (ns.next <= 0 && !this.room) {
        ns.next = 0.9 + Math.random() * 0.7;
        // Out over the water, wherever on the bank he is standing.
        _v.set(
          -70 + Math.random() * 190 - this.camera.position.x,
          0,
          -300 - this.camera.position.z,
        ).normalize();
        this.fireworks.show(this.camera.position, _v, this.stage.quality === "low" ? 1 : 2);
      }
    }
    // The rainbow: only after real rain, only by day, and gone in a minute or so.
    const rb = this.rainbow;
    const w = this.weather;
    if (w.rain > 0.5) rb.heavy = true;
    else if (rb.heavy && w.rain < 0.1) {
      rb.heavy = false;
      if (phase !== "night" && !this.room && !this.calm) {
        rb.left = rb.span;
        this.toast("Rainbow over the river.", 4);
      }
    }
    if (rb.left > 0 || rb.mesh?.visible) {
      rb.left = Math.max(0, rb.left - dt);
      if (!rb.mesh) {
        // A flat arc standing over the far bank, red on the outside.
        const inner = 150;
        const outer = 172;
        const geo = new THREE.RingGeometry(inner, outer, 72, 1, 0, Math.PI);
        const pos = geo.attributes.position!;
        const uv = geo.attributes.uv!;
        for (let i = 0; i < pos.count; i++)
          uv.setXY(i, 0.5, (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (outer - inner));
        const bands = document.createElement("canvas");
        bands.width = 4;
        bands.height = 64;
        const c = bands.getContext("2d")!;
        const grad = c.createLinearGradient(0, 64, 0, 0);
        const cols = [
          "rgba(150,60,220,0)",
          "rgba(150,60,220,1)",
          "rgba(60,90,255,1)",
          "rgba(40,200,120,1)",
          "rgba(250,230,60,1)",
          "rgba(255,140,40,1)",
          "rgba(255,50,50,1)",
          "rgba(255,50,50,0)",
        ];
        cols.forEach((col, i) => grad.addColorStop(i / (cols.length - 1), col));
        c.fillStyle = grad;
        c.fillRect(0, 0, 4, 64);
        const map = new THREE.CanvasTexture(bands);
        map.colorSpace = THREE.SRGBColorSpace;
        rb.mesh = new THREE.Mesh(
          geo,
          new THREE.MeshBasicMaterial({
            map,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            fog: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          }),
        );
        rb.mesh.position.set(30, -12, -430);
        rb.mesh.renderOrder = -5;
        this.city.exterior.add(rb.mesh);
      }
      const k = Math.min(1, rb.left / 8, (rb.span - rb.left) / 6);
      const mat = rb.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, k) * 0.42 * (1 - this.sky.look.lights * 0.8) * (1 - w.rain);
      rb.mesh.visible = mat.opacity > 0.004;
    }
  }

  /** The weather has its own clock: a shower now and then, and streets that stay wet after it. */
  private runWeather(dt: number, paused: boolean) {
    const w = this.weather;
    if (!w.pinned && !paused && this.mode !== "title" && !this.intro) {
      if (w.want > 0) {
        w.left -= dt;
        if (w.left <= 0) {
          w.want = 0;
          w.next = 260 + Math.random() * 240;
        }
      } else {
        w.next -= dt;
        if (w.next <= 0) {
          w.want = 0.6 + Math.random() * 0.4;
          w.left = 70 + Math.random() * 50;
          if (!this.room && !this.activity) this.toast("Rain coming in off the river.", 3.5);
        }
      }
    }
    w.rain += clamp(w.want - w.rain, -dt / 9, dt / 6);
    w.wet += clamp((w.rain > 0.06 ? 1 : 0) - w.wet, -dt / 80, dt / 9);
    w.flash = Math.max(0, w.flash - dt * 2.4);
    if (w.rain > 0.55 && !paused) {
      w.thunder -= dt;
      if (w.thunder <= 0) {
        w.thunder = 24 + Math.random() * 30;
        w.flash = 1;
        this.sound.thunder();
      }
    }
  }

  setPhase(p: Phase | "auto") {
    if (p === "auto") this.sky.auto = true;
    else {
      this.sky.auto = false;
      this.sky.setPhase(p);
    }
    this.push();
  }

  setMusic(on: boolean) {
    this.sound.setMusic(on);
    this.push();
  }

  setSfx(on: boolean) {
    this.sound.setSfx(on);
    this.push();
  }

  /** Stuck somewhere: back to the plaza. */
  unstick() {
    if (this.activity) this.activity.quit();
    if (this.mode === "drive") this.exitCar(true);
    this.close();
    this.transition(() => {
      this.setPlace("street");
      this.warp(START.x, START.z, Math.PI);
    });
  }

  /** Pointer went down on the scene. */
  tap(nx: number, ny: number) {
    if (this.intro) {
      if (this.intro.t > 0.6) this.cutIntro();
      return;
    }
    if (!this.overlay) this.activity?.tap?.(nx, ny);
  }

  /** The song the house band at the Memphian is on. */
  get clubSong() {
    return SONGS[this.song % SONGS.length]!;
  }

  /** Beats into a tune: the band's own count while that is the tune sounding, the clock's if not (sound off, or not yet begun). */
  private beatOf(id: string) {
    const b = this.sound.beat(id);
    return b >= 0 ? b : (this.time * (TUNES[id]?.bpm ?? 100)) / 60;
  }

  /** Whose turn it is to take the tune: the band knows while it is sounding; without it they go round, twelve bars each. */
  private leadOf(id: string, beat: number) {
    if (this.sound.beat(id) >= 0) return this.sound.soloist;
    const leads = TUNES[id]?.leads ?? ["none"];
    return leads[Math.floor(beat / 48) % leads.length]!;
  }

  /** Five in the jar and the band plays the next one on its list. */
  requestSong() {
    if (!this.spend(5)) return;
    this.song = (this.song + 1) % SONGS.length;
    this.troupes.club?.cheer(this.pos.x, this.pos.z, 14, 1.6);
    this.sound.cheer();
    this.earn(0, 1, { quiet: true });
    this.toast(`Five in the jar. The band counts off "${this.clubSong.name}".`, 4.5);
    this.push();
  }

  /** A ticket for a ride at the fair, and on. */
  rideFair(kind: RideKind) {
    if (!this.libertyDay.ticket(PRICE[kind])) return;
    this.transition(() => {
      this.begin(this.fairRide, "whack");
      this.fairRide.start(kind);
    });
  }

  /** The games and shows at the fair. */
  playFair(what: "bumper" | "bull" | "pigs" | "krystal" | "striker" | "talent") {
    const cost = { bumper: 3, bull: 5, pigs: 0, krystal: 4, striker: 2, talent: 0 }[what];
    if (!this.spend(cost)) return;
    const act = {
      bumper: this.bumper,
      bull: this.bull,
      pigs: this.pigRace,
      krystal: this.krystal,
      striker: this.striker,
      talent: this.talent,
    }[what];
    this.transition(() => {
      this.begin(act, "whack");
      act.start();
    });
  }

  /** The Pink Palace, the Botanic Garden, the Shell and Shelby Farms: a passport to stamp, and what there is to do. */
  private parkSpots() {
    const P = this.city.parks;
    const s = P.spots;
    for (const e of PARK_STOPS) {
      const flag = `park_${e.id}`;
      this.spot("street", e.x, e.z, 2, () => (this.save.flags[flag] ? `Read about: ${e.name}` : `Stamp the park passport: ${e.name}`), () => {
        this.say(e.name, e.say);
        if (this.save.flags[flag]) return;
        this.save.flags[flag] = true;
        const got = PARK_STOPS.filter((x) => this.save.flags[`park_${x.id}`]).length;
        if (got === PARK_STOPS.length) {
          const paid = this.earn(150, 12, { quiet: true });
          this.moment(3);
          this.sound.fanfare();
          this.toast(`Park passport full! All ${got} stamps · +$${paid.dollars}`, 6);
        } else {
          this.earn(5, 1, { quiet: true });
          this.sound.ui();
          this.toast(`Park passport · ${got} of ${PARK_STOPS.length} stamped`, 3.5);
        }
        this.persist();
      });
    }
    // The house.
    const R = this.rooms.palace;
    this.spot("street", s.palace!.x, s.palace!.z, 2.6, "Go in to the Pink Palace", () => this.enter("palace"));
    this.spot("palace", R.exit.x, R.exit.z, 2, "Back out to Central Avenue", () => this.leave(PALACE_DOOR.x, PALACE_DOOR.z - 4, Math.PI));
    this.spot("palace", R.store.x, R.store.z, 2.4, "The first Piggly Wiggly", () =>
      this.say("Piggly Wiggly, 1916", "Before this store you handed a clerk your list and waited. Clarence Saunders put in a turnstile and let folks pick for themselves. Every grocery you ever walked through started on Jefferson Avenue in Memphis."),
    );
    this.spot("palace", R.circus.x, R.circus.z, 2.2, "Watch the miniature circus", () => {
      this.sound.cheer();
      this.say("The miniature circus", "Elephants, big cats, wagons and three tents, all of it small enough for a tabletop. Every Memphis kid pressed their nose to this glass on a field trip.");
    });
    this.spot("palace", R.sky.x, R.sky.z, 2.4, "Planetarium: start the star show", () => {
      if (R.stars()) return;
      this.sound.whoosh();
      this.toast("Lights down. Look up.", 3);
      if (this.once("palace_stars")) this.earn(10, 2, { quiet: true });
    });
    this.spot("palace", R.portrait.x, R.portrait.z, 2, "Read about Clarence Saunders", () =>
      this.say("Clarence Saunders", "He made a fortune on groceries, bet it against Wall Street on his own stock, and lost it all in 1923 with this house half built. Then he opened another grocery chain and got rich again."),
    );
    // The garden.
    this.spot("street", s.koi!.x, s.koi!.z, 3, "Feed the koi off the red bridge · $1", () => {
      if (!this.spend(1)) return;
      P.feedKoi();
      this.sound.splash(0.4);
      this.toast("Here they come.", 2);
    });
    this.spot("street", s.rake!.x, s.rake!.z, 2.2, "Stand still a minute", () => {
      this.toast("Raked gravel, three stones, no phone. You needed that.", 4);
      if (this.once("garden_calm")) this.earn(0, 2, { quiet: true });
    });
    this.spot("street", s.sundial!.x, s.sundial!.z, 1.8, "Read the sundial", () =>
      this.toast(this.sky.phase === "night" ? "It only counts the sunny hours." : `By the shadow, about ${this.sky.watch()}.`, 3),
    );
    // The Shell.
    this.spot("street", s.stage!.x, s.stage!.z, 2.6, () => (this.setLeft > 0 ? "They are still clapping" : "Get up and do a number at the Shell"), () => {
      if (this.setLeft > 0) return;
      this.setLeft = 22;
      P.showLights(true);
      this.fistLeft = 5;
      this.sound.cheer();
      this.parkFolk.cheer(SHELL.cx, SHELL.stageZ - 12, 30, 8);
      this.moment(2);
      if (this.once("shell_set")) {
        this.earn(35, 6, { quiet: true });
        this.toast("Your first paid show at the Overton Park Shell. Same as Elvis. +$35", 5);
      } else this.toast("The lawn is on its feet.", 3);
    });
    // Shelby Farms.
    this.spot("street", s.wheel!.x, s.wheel!.z, 3, "Wheel House: take a bike out, no charge", () => {
      this.landNow();
      this.rides.on("bike");
      this.toast("Ride through the lit hoop to start the clock on the lake loop.", 4);
    });
  }

  /** First time only. */
  private once(flag: string) {
    if (this.save.flags[flag]) return false;
    this.save.flags[flag] = true;
    this.persist();
    return true;
  }

  /** Round Hyde Lake against the clock, on anything with wheels or without. */
  private hydeLap(dt: number) {
    const P = this.city.parks;
    const on = this.mode === "walk" && !this.room && !!this.rides.kind;
    const lap = this.lap;
    const by = Math.hypot(this.pos.x - SHELBY.cx, this.pos.z - 320) < 90;
    if (!on || !by) {
      if (lap.next >= 0) {
        lap.next = -1;
        P.lightGate(-1);
      }
      return;
    }
    const through = (i: number) => Math.hypot(this.pos.x - P.gates[i]!.x, this.pos.z - P.gates[i]!.z) < 2.7;
    if (lap.next < 0) {
      P.lightGate(0);
      if (!through(0)) return;
      lap.next = 1;
      lap.t = 0;
      P.lightGate(1);
      this.sound.ui();
      this.toast("GO! Six hoops round Hyde Lake.", 2);
      return;
    }
    lap.t += dt;
    if (!through(lap.next)) return;
    if (lap.next !== 0) {
      lap.next = (lap.next + 1) % P.gates.length;
      P.lightGate(lap.next);
      this.sound.ui();
      this.toast(`${lap.t.toFixed(1)}`, 1);
      return;
    }
    const key = `hyde_${this.rides.kind}`;
    const was = this.save.best[key] ?? 0;
    const best = !was || lap.t < was;
    if (best) this.save.best[key] = Math.round(lap.t * 10) / 10;
    const paid = this.earn(best ? 15 : 5, best ? 2 : 0, { quiet: true });
    if (best) this.sound.fanfare();
    else this.sound.cash();
    this.toast(`Hyde Lake in ${lap.t.toFixed(1)} seconds${best ? "  ·  your best" : `  ·  best ${was}`}  ·  +$${paid.dollars}`, 5);
    lap.next = -1;
    P.lightGate(-1);
    this.persist();
  }

  /** The zoo: a card to fill in, one stamp an exhibit, and the things to do there. */
  private zooSpots() {
    const zoo = this.city.zoo;
    const s = zoo.spots;
    for (const e of EXHIBITS) {
      const flag = `zoo_${e.id}`;
      this.spot(
        "street",
        s[e.id]!.x,
        s[e.id]!.z,
        1.8,
        () => (this.save.flags[flag] ? `Read about: ${e.name}` : `Stamp the safari card: ${e.name}`),
        () => {
          this.say(e.name, e.say);
          if (e.id === "lions") this.sound.roar();
          if (this.save.flags[flag]) return;
          this.save.flags[flag] = true;
          const got = EXHIBITS.filter((x) => this.save.flags[`zoo_${x.id}`]).length;
          if (got === EXHIBITS.length) {
            const paid = this.earn(200, 15, { quiet: true });
            this.moment(3);
            this.sound.fanfare();
            this.toast(`Safari card full! All ${got} at the Memphis Zoo · +$${paid}`, 6);
          } else {
            this.earn(5, 1, { quiet: true });
            this.sound.ui();
            this.toast(`Safari card · ${got} of ${EXHIBITS.length} stamped`, 3.5);
          }
          this.persist();
        },
      );
    }
    this.spot("street", s.giraffe!.x, s.giraffe!.z, 1.9, "Feed the giraffe · $5", () => {
      if (!this.spend(5)) return;
      this.earn(0, 1, { quiet: true });
      this.buzz([20, 30, 20]);
      this.toast("One long purple tongue, and the lettuce is gone.", 3.5);
      this.push();
    });
    this.spot("street", s.show!.x, s.show!.z, 3, "Start the sea lion show", () => {
      if (zoo.showtime()) return;
      this.sound.bark();
      this.sound.cheer();
      this.zooFolk.cheer(s.show!.x, s.show!.z, 16, 3);
      this.toast("Showtime! Up out of the tank and through the hoop.", 3.5);
    });
    this.spot(
      "street",
      s.geyser!.x,
      s.geyser!.z,
      2.6,
      () => {
        const t = zoo.geyserIn();
        return t ? `Old Faithful goes up in ${t}` : "There she goes!";
      },
      () => this.say("Old Faithful", "A stand-in for the real one out in Yellowstone. It goes up twenty-five feet, and it is a lot more punctual."),
    );
    this.spot("street", s.natch!.x, s.natch!.z, 2, "Read about Natch", () =>
      this.say("Natch", "A black bear, and a Memphis ball club's mascot till he got too big for it. They kept him on a chain in Overton Park, folks felt sorry for him, and in 1906 the city built him a proper home. That was the start of the zoo."),
    );
    this.spot("street", s.cafe!.x, s.cafe!.z, 2.2, "Burger and a frozen lemonade at the Cathouse Cafe · $8", () => {
      if (!this.spend(8)) return;
      this.feed(200);
      this.toast("Eat it here. The birds have a plan for your fries.", 4);
      this.push();
    });
  }

  private zooCall = 12;
  private wasUp = false;
  /** The lion, now and then, and the rush of the geyser. */
  private zooSounds(dt: number) {
    const near = !this.room && Math.hypot(this.pos.x - ZOO.gate.x, this.pos.z - 740) < 120;
    const up = this.city.zoo.geyserIn() === 0;
    const g = this.city.zoo.spots.geyser!;
    if (near && up && !this.wasUp && Math.hypot(this.pos.x - g.x, this.pos.z - g.z) < 45) this.sound.splash(1);
    this.wasUp = up;
    if (!near) return;
    this.zooCall -= dt;
    if (this.zooCall > 0) return;
    this.zooCall = 35 + Math.random() * 30;
    this.sound.roar();
  }

  /** Fair food: paid for, eaten, and good for a while. */
  /** Whoever is behind the nearest counter hands it over. */
  serveFair() {
    this.fairFolk.serveAt(this.pos.x, this.pos.z);
  }

  /** Three rockets, wherever he is looking. */
  sky3() {
    if (this.room) return;
    this.camera.getWorldDirection(_v);
    this.fireworks.show(this.camera.position, _v, this.stage.quality === "low" ? 2 : 3);
  }

  eatFair(id: string) {
    const f = FAIR.food.find((q) => q.id === id);
    if (!f || !this.spend(f.price)) return;
    this.fedUntil = Math.max(this.fedUntil, this.time + 150);
    this.fairFolk.serveAt(this.pos.x, this.pos.z);
    const lines: Record<string, string> = {
      turkey: "A smoked turkey leg the size of your forearm. Caveman rules.",
      pronto: "A Pronto Pup, mustard down the side. Not a corn dog. A Pronto Pup.",
      funnel: "A funnel cake under a snowdrift of powdered sugar. It's on your shirt now.",
      cotton: "Pink cotton candy, gone the second it hits your tongue.",
      apple: "A candied apple. Crack the shell, mind your teeth.",
      lemon: "Fresh-squeezed lemonade, shaken in front of you. Ice cold.",
    };
    this.toast(lines[id] ?? `${f.name}.`, 4);
    this.push();
  }

  /** Up the tower and off the top of Geronimo. */
  /** Up the tower and into a tube at the top of the Twister. */
  rideTwister() {
    this.transition(() => {
      this.begin(this.twister, "whack");
      this.twister.start();
    });
  }

  rideGeronimo() {
    this.transition(() => {
      this.begin(this.geronimo, "whack");
      this.geronimo.start();
    });
  }

  /** Five dollars at the rental counter, laced up, and out on the floor. */
  rentSkates() {
    if (!this.spend(5)) return;
    this.troupes.rink?.serveAt(this.pos.x, this.pos.z);
    this.transition(() => {
      this.begin(this.skate, "whack");
      this.skate.start();
    });
  }

  rentIce() {
    if (!this.spend(6)) return;
    this.troupes.mall?.serveAt(this.pos.x, this.pos.z);
    this.transition(() => {
      this.begin(this.ice, "whack");
      this.ice.start();
    });
  }

  /** A run at the skate plaza by the Tower on Lamar. Free: it is a public plaza. */
  skatePlaza() {
    this.transition(() => {
      this.begin(this.park, "whack");
      this.park.start();
    });
  }

  /** The art wall at the Tower: which colours the next piece goes up in. */
  private sprayPalette = 0;

  private lift = new Lift(this);
  private hallBand!: StageBand;
  private rapSet!: THREE.Group;
  private rappers!: Troupe;
  private deckFolk!: Record<"tower" | "pyramid", Troupe>;

  private lostSpots() {
    const read = (site: Site) => {
      const flag = `lost_${site.id}`;
      const first = !this.save.flags[flag];
      this.say(site.name, site.text);
      if (first) {
        this.save.flags[flag] = true;
        const seen = SITE_LIST.filter((s) => this.save.flags[`lost_${s.id}`]).length;
        this.earn(0, 2, { quiet: true });
        this.toast(`Lost Memphis · ${seen} of ${SITE_LIST.length} found`, 3.5);
        this.persist();
      }
    };
    for (const site of SITE_LIST) {
      const p = plaqueSpot(site);
      this.spot("street", p.x, p.z, 1.7, `${site.kicker.startsWith("LOST") ? "Lost Memphis: " : "Read about "}${site.name}`, () => read(site));
    }
    // The mall's doors, and the way back out.
    const md = sitePoint(SITES.mall, MALL_DOOR.lx, MALL_DOOR.lz);
    const mallOut = sitePoint(SITES.mall, MALL_DOOR.lx, MALL_DOOR.lz + 2.2);
    const mall = this.rooms.mall;
    this.spot("street", md.x, md.z, 2.6, "Go in to the Mall of Memphis", () => this.enter("mall"));
    this.spot("mall", mall.exit.x, mall.exit.z, 1.8, "Back out to the parking lot", () =>
      this.leave(mallOut.x, mallOut.z, siteFrame(SITES.mall).yaw),
    );
    this.spot("mall", mall.rental.x, mall.rental.z, 2.2, "Rent skates at the Ice Chalet · $6", () =>
      this.rentIce(),
    );
    this.spot("mall", mall.food.x, mall.food.z, 2.2, "Up to the food court · $5", () => {
      if (!this.spend(5)) return;
      this.fedUntil = Math.max(this.fedUntil, this.time + 150);
      this.toast("A slice and a lemonade at the rail, watching the skaters go round.", 4);
      this.push();
    });
    this.highPlaces();
    // Crosstown: the booth under the stair.
    const ct = sitePoint(SITES.crosstown, CROSSTOWN_DOOR.lx, CROSSTOWN_DOOR.lz + 2.4);
    this.spot("street", ct.x, ct.z, 2.6, "A song on the air at Crosstown", () => {
      const first = !this.save.flags.onair;
      this.save.flags.onair = true;
      if (first) this.earn(0, 3, { quiet: true });
      this.say("Crosstown Concourse", "You're looking up the red stair when somebody leans out of the radio booth. \"You're Benji, right? Say what up to the whole city.\" So you do.");
      this.persist();
    });
    // The drive-in: a post to pick a film at, and the stand.
    this.spot("street", this.lot.seat.x, this.lot.seat.z, 2.6, () => (this.show.film ? "Sit back and watch" : `Pick a movie at the drive-in · $${TICKET}`), () => this.sitDown());
    for (const [what, dx] of [["popcorn", -2.4], ["drink", 2.4]] as const) {
      const p = sitePoint(SITES.drivein, DRIVEIN_STAND.lx + dx, DRIVEIN_STAND.lz - 0.6);
      this.spot("street", p.x, p.z, 1.6, what === "popcorn" ? `Buy popcorn · $${SNACK}` : `Buy a cold drink · $${SNACK}`, () => this.buySnack(what));
    }
    // The Tower: the skate plaza, and the wall anybody can paint.
    const P = SKATE_PLAZA;
    this.spot("street", P.minX + 5, P.minZ + 2, 2.2, "Skate the plaza", () => this.skatePlaza());
    const W = TOWER_YARD.wall;
    for (let i = 0; i < W.panels; i++) {
      const lx = W.lx0 + ((i + 0.5) * (W.lx1 - W.lx0)) / W.panels;
      const p = sitePoint(SITES.tower, lx, W.lz + 1.6);
      this.spot("street", p.x, p.z, 1.6, "Spray a piece on the wall", () => this.spray(i));
    }
    const cp = sitePoint(SITES.tower, W.lx0 - 1.5, W.lz + 2.5);
    this.spot("street", cp.x, cp.z, 1.6, "Pick your colours", () => {
      this.sprayPalette = (this.sprayPalette + 1) % PALETTES.length;
      this.toast(`Cans out: ${PALETTES[this.sprayPalette]!.name}`, 2.5);
      this.push();
    });
    // The pieces already up stay up.
    for (let i = 0; i < W.panels; i++) {
      const v = this.save.best[`wall${i}`];
      if (v) paintPiece(i, Math.floor(v / 100), v % 100);
    }
  }

  /** Who is on at the Tower: 0 rap night, 1 the soul revue. */
  bill = 0;

  private towerBeat() {
    return this.bill ? this.beatOf("club-soul") : (this.time * 88) / 60;
  }

  /** Up in the elevator to a lookout, or back down from it. */
  ride(id: "tower" | "pyramid", up: boolean) {
    const room = this.rooms[id];
    const deck = DECKS[id];
    this.transition(() => {
      this.setPlace(id);
      this.begin(this.lift, "whack");
      this.lift.start(room.shaft, up, () =>
        this.transition(() => {
          const to = up ? deck.out : room.lift;
          this.setPlace(up ? "street" : id);
          room.shaft.cab.position.y = room.shaft.y0;
          // Down at the bottom he has already walked a few steps out of the doors.
          const step = up ? 0 : 4;
          this.pos.x = to.x + Math.sin(to.heading) * step;
          this.pos.z = to.z + Math.cos(to.heading) * step;
          this.heading = this.camYaw = to.heading;
          this.end("walk");
          if (up && !this.save.flags[`deck_${id}`]) {
            this.save.flags[`deck_${id}`] = true;
            this.earn(0, 3, { quiet: true });
            this.toast(id === "tower" ? "All of Memphis from Lamar. Find the landmarks through the viewfinders." : "The Lookout. River one way, the whole city the other.", 5);
          }
        }),
      );
    });
  }

  /** The Tower's hall and the Pyramid's store, and the lookouts over both. */
  private highPlaces() {
    const T = this.rooms.tower;
    this.spot("street", TOWER_DOOR.x, TOWER_DOOR.z, 2.6, "Go in: live music at the Tower", () => this.enter("tower"));
    this.spot("tower", T.exit.x, T.exit.z, 1.9, "Back out to Lamar", () => this.leave(TOWER_DOOR.x, TOWER_DOOR.z - 5, Math.PI));
    this.spot("tower", T.lift.x, T.lift.z, 2.1, "Elevator to the roof deck", () => this.ride("tower", true));
    this.spot("tower", T.desk.x, T.desk.z, 2, () => (this.bill ? "Bring on rap night" : "Bring on the soul revue"), () => {
      this.bill = 1 - this.bill;
      this.troupes.tower?.cheer(T.stage.x, T.stage.z, 30, 2);
      this.sound.cheer();
      this.toast(this.bill ? "The house band walks out. Soul revue!" : "The DJ drops it. Rap night!", 3.5);
      this.push();
    });
    this.spot("tower", T.merch.x, T.merch.z, 2.1, "SackReligious at the merch table", () => {
      this.troupes.tower?.serveAt(this.pos.x, this.pos.z);
      this.openShop(null);
    });
    this.spot("tower", T.bar.x, T.bar.z, 2.1, "A cold lemonade · $4", () => {
      if (!this.spend(4)) return;
      this.troupes.tower?.serveAt(this.pos.x, this.pos.z);
      this.feed(120);
      this.toast("Cold, and just in time for the next song.", 3.5);
      this.push();
    });
    const P = this.rooms.pyramid;
    this.spot("street", PYRAMID_DOOR.x, PYRAMID_DOOR.z, 4.2, "Go in to the Pyramid", () => this.enter("pyramid"));
    this.spot("pyramid", P.exit.x, P.exit.z, 2, "Back out to the riverfront", () => this.leave(PYRAMID_DOOR.x - 7, PYRAMID_DOOR.z, -Math.PI / 2));
    this.spot("pyramid", P.lift.x, P.lift.z, 2.4, "Elevator to the Lookout", () => this.ride("pyramid", true));
    this.spot(
      "pyramid",
      P.tackle.x,
      P.tackle.z,
      2.2,
      () => (this.save.flags.riverLure ? "Talk fishing at the tackle counter" : "Buy the River King lure · $60"),
      () => {
        if (this.save.flags.riverLure) {
          this.troupes.pyramid?.serveAt(this.pos.x, this.pos.z);
          this.toast("Fish the end of the pier after dark, and let them run.", 4);
          return this.push();
        }
        if (!this.spend(60)) return;
        this.troupes.pyramid?.serveAt(this.pos.x, this.pos.z);
        this.save.flags.riverLure = true;
        this.toast("River King lure tied on. Every fish off the pier sells for 20% more.", 5);
        this.persist();
        this.push();
      },
    );
    this.spot("pyramid", P.gators.x, P.gators.z, 2, "Feed the alligators · $3", () => {
      if (!this.spend(3)) return;
      P.snap();
      this.sound.splash(0.9);
      this.buzz([20, 40, 20]);
      this.toast("Gone in one bite.", 2.5);
      this.push();
    });
    this.spot("pyramid", P.grill.x, P.grill.z, 2.2, "Catfish plate at the Lodge Grill · $9", () => {
      if (!this.spend(9)) return;
      this.troupes.pyramid?.serveAt(this.pos.x, this.pos.z);
      this.feed(240);
      this.toast("Catfish, hushpuppies, slaw. That will hold you.", 4);
      this.push();
    });
    for (const d of [DECKS.tower, DECKS.pyramid]) {
      this.spot("street", d.door.x, d.door.z, 1.7, "Take the elevator down", () => this.ride(d.id, false));
      for (const s of d.scopes) {
        const k = 1 - 0.9 / Math.hypot(s.x - d.x, s.z - d.z);
        this.spot("street", d.x + (s.x - d.x) * k, d.z + (s.z - d.z) * k, 1.5, "Look through the viewfinder", () => this.things.scope.start(s.x, s.z, d));
      }
    }
  }

  /** Puts a piece up on one panel of the art wall, in the colours picked; it stays. */
  spray(panel: number) {
    const seed = 1 + Math.floor(Math.random() * 9000);
    paintPiece(panel, seed, this.sprayPalette);
    this.save.best[`wall${panel}`] = seed * 100 + this.sprayPalette;
    this.sound.whoosh();
    const first = !this.save.flags.sprayedWall;
    if (first) {
      this.save.flags.sprayedWall = true;
      this.earn(0, 1, { quiet: true });
    }
    this.toast(first ? "Your first piece on the wall at the Tower. It stays up." : "Fresh piece up. It stays.", 3);
    this.persist();
    this.push();
  }

  snackBar() {
    if (!this.spend(4)) return;
    this.fedUntil = Math.max(this.fedUntil, this.time + 150);
    this.troupes.rink?.serveAt(this.pos.x, this.pos.z);
    this.toast("Nachos with the cheese pump and a blue slushie. Rink food.", 4);
    this.push();
  }

  barTea() {
    if (!this.spend(4)) return;
    this.fedUntil = Math.max(this.fedUntil, this.time + 150);
    this.troupes.club?.serveAt(this.pos.x, this.pos.z);
    this.toast("Sweet tea, extra lemon, slid the length of the bar.", 4);
    this.push();
  }

  tipBand() {
    if (!this.spend(5)) return;
    this.gig.cheer(BEALE_STAGE.x, BEALE_STAGE.z - 8, 16, 1.6);
    this.sound.cheer();
    // The first tip of the set gets him pointed out from the stage.
    const first = this.time - this.tipped > 240;
    this.tipped = this.time;
    if (first) this.earn(0, 2, { quiet: true });
    this.toast(
      first
        ? 'The singer points Benji out to the whole square: "That\'s SackReligious right there!"'
        : "The guitar man tips his hat.",
      4.5,
    );
    this.push();
  }

  /** How far he is from the stage in Handy Park. */
  private toTower() {
    return Math.hypot(this.pos.x - TOWER_STAGE.x, this.pos.z - TOWER_STAGE.z);
  }

  private toStage() {
    return Math.hypot(this.pos.x - BEALE_STAGE.x, this.pos.z - BEALE_STAGE.z);
  }

  /** How far he is from the middle of the lino the jookers dance on. */
  private toCypher() {
    return Math.hypot(this.pos.x - CYPHER.x, this.pos.z - CYPHER.z);
  }

  /** The music for where he is, most wanted first: whichever of these has been recorded plays. */
  private tracks(): string[] {
    const city =
      this.sky.phase === "night" || this.sky.phase === "dusk" ? ["city-night", "city-day"] : ["city-day", "city-night"];
    if (this.mode === "title" || this.intro) return ["title", ...city];
    if (this.mode === "race") return ["race", "radio", ...city];
    if (this.mode === "hoops") return ["court", ...city];
    if (this.mode === "bowl" || this.place === "bowl") return ["bowl", ...city];
    if (this.place === "fun" || this.place === "laser") return ["funhouse", ...city];
    if (this.place === "hq") return ["hq", ...city];
    if (this.place === "club") return [this.clubSong.id, "club", ...city];
    if (this.place === "rink") return ["jook", ...city];
    if (this.place === "mall") return ["club-soul", ...city];
    if (this.place === "tower") return this.bill ? ["revue", "club-soul", ...city] : ["tower", "radio", ...city];
    if (this.place === "pyramid" || this.deck?.id === "pyramid") return ["river", ...city];
    if (this.mode === "fish") return ["river", ...city];
    if (this.mode === "drive") return ["radio", ...city];
    // The stage at the Tower on Lamar: Memphis rap, as loud as the lawn in front of it.
    if (!this.room && this.toTower() < 45) return ["tower", "radio", ...city];
    // By the cypher its speaker is all anybody hears.
    if (!this.room && this.toCypher() < 14) return ["jook", "beale", ...city];
    // On Beale, and anywhere the band in Handy Park can be heard.
    if (
      !this.room &&
      (districtAt(this.pos.x, this.pos.z) === "Beale Street" || this.toStage() < 52 || Math.hypot(this.pos.x - SHELL.cx, this.pos.z - SHELL.stageZ) < 70)
    )
      return ["beale", ...city];
    return city;
  }

  private nextLine() {
    this.dialogue.shift();
    const d = this.dialogue[0];
    if (d?.voice) this.sound.voice(d.voice);
    this.push();
  }

  /** A line of dialogue. `voice` is the id of its recording, which plays as the line comes up. */
  say(who: string, text: string, portrait: string | null = null, voice = "") {
    this.dialogue.push({ who, text, portrait, left: 2.6 + text.length * 0.05, voice });
    if (this.dialogue.length === 1 && voice) this.sound.voice(voice);
    this.push();
  }

  toast(text: string, seconds = 3) {
    this.toastText = text;
    this.toastLeft = seconds;
    this.push();
  }

  /** Holds a picture up over everything for a few seconds. */
  reveal(r: Reveal, seconds = 5) {
    this.revealNow = r;
    this.revealLeft = seconds;
    this.push();
  }

  /** Hold a marker up to read, or put it down again if it is up already. */
  readMarker(m: Omit<MarkerCard, "tint">, tint = "#d8b45a") {
    if (this.reading?.card.id === m.id) return this.closeMarker();
    this.sound.ui();
    this.reading = { card: { id: m.id, kind: m.kind, title: m.title, text: m.text, foot: m.foot, tint }, x: this.pos.x, z: this.pos.z };
    this.push();
  }

  closeMarker() {
    if (!this.reading) return;
    this.reading = null;
    this.push();
  }

  /** Game night at the Forum: find a seat, get something to eat, make some noise. */
  private forumSpots() {
    const F = this.rooms.forum;
    this.spot("street", FORUM_DOOR.x, FORUM_DOOR.z, 2.6, "Go in to the Grizzlies game", () => this.enter("forum"));
    this.spot("forum", F.exit.x, F.exit.z, 1.6, "Back out to Beale Street", () => this.leave(FORUM_DOOR.x + 1.6, FORUM_DOOR.z, Math.PI / 2));
    for (const s of F.seats)
      this.spot("forum", s.x, s.z, 1.3, s.label, () => {
        this.shopping.rest = { ...s.at };
        this.camYaw = s.look;
        this.pitch = s.at.y > 2 ? -0.2 : -0.02;
        this.sound.ui();
        this.toast("Look around as long as you like. Walk to get up.", 3.5);
        if (this.once("forum_seat")) this.earn(0, 3, { quiet: true });
      });
    this.spot("forum", F.noise.x, F.noise.z, 1.7, "Make some noise!", () => {
      F.game.shout();
      this.sound.cheer();
      this.troupes.forum?.cheer(F.noise.x, F.noise.z, 40, 2.4);
      if (F.game.noise > 0.95 && this.once("forum_loud")) {
        this.earn(40, 8, { quiet: true });
        this.toast("You got the whole building up! +$40", 4);
      }
    });
    this.spot("forum", F.stand.x, F.stand.z, 1.7, "Nachos and a soda · $4", () => {
      if (!this.spend(4)) return;
      this.feed(120);
      this.troupes.forum?.serveAt(F.stand.x, F.stand.z);
      this.toast("Extra cheese. Now go find a seat.", 3);
    });
    const near = () => this.place === "forum";
    F.onEvent = (e) => {
      if (!near()) return;
      const S = this.sound;
      if (e === "bounce") S.bounce(0.3);
      else if (e === "rim") S.rim();
      else if (e === "swish") S.swish();
      else if (e === "whistle" || e === "tip") S.whistle();
      else if (e === "score" || e === "dunk") {
        if (e === "dunk") S.rim();
        if (e === "dunk" || F.game.noise > 0.5) S.cheer();
        this.troupes.forum?.cheer(F.noise.x, F.noise.z, 40, 1.6);
      } else if (e === "buzzer") {
        S.buzzer();
        const [us, them] = F.game.score;
        const over = F.game.quarter === 4;
        this.toast(over ? (us > them ? `Grizzlies win, ${us} to ${them}!` : `Final: ${them} to ${us}. We'll get them next time.`) : `End of the ${["first", "second", "third"][F.game.quarter - 1]} quarter · Grizzlies ${us}, Visitors ${them}`, 5);
        if (over && us > them) {
          S.fanfare();
          if (this.once("forum_win")) this.earn(50, 10, { quiet: true });
        }
      }
    };
  }

  /** The painted tigers, each to be found, and the bronze one to have a word with. */
  private campusSpots() {
    TIGERS.forEach((t, i) => {
      const side = t.x < CAMPUS.cx ? 1 : -1;
      this.spot("street", t.x + side * 2.1, t.z, 1.7, `Look at the tiger: ${t.name}`, () => {
        this.say(t.name, t.say, null);
        if (!this.once(`tiger_${i}`)) return;
        const got = TIGERS.filter((_, k) => this.save.flags[`tiger_${k}`]).length;
        this.earn(0, 2, { quiet: true });
        if (got === TIGERS.length) {
          const paid = this.earn(150, 10, { quiet: true });
          this.toast(`All ${got} painted tigers found · +$${paid.dollars}`, 5);
          this.sound.cheer();
        } else this.toast(`Painted tigers · ${got} of ${TIGERS.length}`, 3);
        this.persist();
      });
    });
    this.spot("street", CAMPUS_TOM.x, CAMPUS_TOM.z - 5, 2.4, "Rub TOM's paw for luck", () => {
      this.say("TOM", this.once("tom_paw") ? "Bronze, and warm from the sun. The paw is worn shiny where everybody rubs it. Go Tigers go." : "Go Tigers go.", null);
      this.campusFolk.cheer(CAMPUS_TOM.x, CAMPUS_TOM.z, 16, 4);
      this.sound.roar();
      this.earn(0, 1, { quiet: true });
      this.persist();
    });
  }

  /** Every marker and board there is to read, each set with its own count. */
  private historySpots() {
    const SETS = {
      city: { name: "Memphis history", tint: "#d8b45a", pay: 400 },
      campus: { name: "Campus history", tint: "#1c4a9a", pay: 100 },
      zoo: { name: "Zoo boards", tint: "#2e6a3a", pay: 60 },
      garden: { name: "Garden boards", tint: "#4a3a7a", pay: 40 },
      palace: { name: "Museum boards", tint: "#8a3a48", pay: 40 },
      forum: { name: "Arena boards", tint: "#14264f", pay: 20 },
    } as const;
    for (const m of HISTORY) {
      const at = readSpot(m);
      const set = SETS[m.set];
      const flag = `read_${m.id}`;
      this.spot(m.set === "palace" || m.set === "forum" ? m.set : "street", at.x, at.z, 1.5, () => (this.reading?.card.id === m.id ? "Done reading" : `Read the ${m.kind === "board" ? "board" : "marker"}: ${m.title}`), () => {
        const opening = this.reading?.card.id !== m.id;
        this.readMarker(m, set.tint);
        if (!opening) return;
        // Turned to it.
        this.heading = this.camYaw = m.yaw + Math.PI;
        if (this.save.flags[flag]) return;
        this.save.flags[flag] = true;
        const all = HISTORY.filter((q) => q.set === m.set);
        const got = all.filter((q) => this.save.flags[`read_${q.id}`]).length;
        this.earn(0, 2, { quiet: true });
        if (got === all.length) {
          const paid = this.earn(set.pay, 15, { quiet: true });
          this.toast(`${set.name}: all ${got} read · +$${paid.dollars}`, 5);
        } else this.toast(`${set.name} · ${got} of ${all.length} read`, 3);
        this.persist();
      });
    }
  }

  /** The album: postcards, the fish book and the names he has earned. */
  openAlbum() {
    this.open("album");
  }

  private albumHud(): AlbumHud {
    const s = this.save;
    const rung = rankOf(s.respect).index;
    return {
      postcards: POSTCARDS.map((c) => ({
        id: c.id,
        name: c.name,
        hint: c.hint,
        img: postcardImg(c.id),
        got: !!s.flags[`card_${c.id}`],
      })),
      fish: FISH.map((f) => ({ ...f, best: s.best[`fish_${f.id}`] ?? 0 })),
      ranks: RANKS.map((r, i) => ({ name: r.name, at: r.at, badge: rankBadge(i), got: i <= rung })),
    };
  }

  persist() {
    if (this.adopted || this.free) return;
    const s = this.save;
    if (this.mode === "walk" && this.place === "street" && !this.rides.wet()) {
      s.x = this.pos.x;
      s.z = this.pos.z;
      s.heading = this.heading;
    }
    if ((this.mode === "walk" || this.mode === "drive") && !onWater(this.driver.z))
      s.car = { x: this.driver.x, z: this.driver.z, heading: this.driver.heading };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(s));
      this.hasSave = true;
      this.account.touch();
    } catch {
      /* private mode */
    }
  }

  // ---------------------------------------------------------------- driving

  /** Builds the car he drives and stands it where the last one was. */
  private buildCar(id: string) {
    const ride = rideById(id);
    const old = this.car as CarModel | undefined;
    const car = new CarModel(ride.kind, ride.paint, ride.wrap);
    this.city.exterior.add(car.group);
    if (old) {
      car.group.position.copy(old.group.position);
      car.group.rotation.copy(old.group.rotation);
      this.city.exterior.remove(old.group);
    }
    if (this.lite.on) this.lite.apply(car.group, true);
    this.tune = {
      top: STREET.top * ride.top,
      accel: STREET.accel * ride.accel,
      boostTop: STREET.boostTop * ride.top,
      grip: STREET.grip * ride.grip,
    };
    return car;
  }

  /** The garage: every ride, which are his, and which he is in. */
  openGarage() {
    if (this.mode !== "walk" && this.mode !== "drive") return;
    this.open("garage");
  }

  /** Take a ride he owns, or pay for one he does not and take it. */
  pickRide(id: string) {
    const ride = rideById(id);
    const s = this.save;
    if (!s.rides.includes(ride.id)) {
      if (!this.spend(ride.price)) return;
      s.rides.push(ride.id);
      this.toast(`${ride.name}: yours. It is parked where the last one was.`, 4);
    }
    if (s.ride !== ride.id) {
      s.ride = ride.id;
      this.car = this.buildCar(ride.id);
      this.sound.door();
    }
    this.persist();
    this.push();
  }

  private placeCar() {
    this.car.place(this.driver.x, this.driver.y, this.driver.z, this.driver.heading);
  }

  drive() {
    this.rides.off(true);
    this.landNow();
    this.mode = "drive";
    this.benji.visible = false;
    this.camYaw = this.driver.heading;
    this.sound.door();
    this.push();
  }

  /** Wheels down, engine note back to normal, nobody else at the wheel. */
  private setDown() {
    this.aloft = false;
    this.driver.alt = 0;
    this.autopilot.stop();
    this.carGlow.visible = false;
    this.car.fold(0);
    this.placeCar();
  }

  /** The car takes itself to a place on the map. With no place named, to the one he is being sent to. */
  sendCar(id?: string) {
    if (this.mode !== "drive") return;
    const p = id ? POIS.find((x) => x.id === id) : this.target();
    if (!p) return void (this.free && !id && this.open("map"));
    this.autopilot.start(this.driver, p.arrive ?? p, p.name);
    if (this.overlay) this.close();
    this.sound.ui();
    this.toast(`Autopilot on. Next stop: ${p.name}.`, 3);
    this.push();
  }

  /** On foot: the next ride. In the car: the autopilot. */
  rideKey() {
    if (this.overlay || this.activity || this.intro || this.afterFade) return;
    if (this.mode === "drive") {
      if (this.autopilot.on) {
        this.autopilot.stop();
        this.toast("Autopilot off. You have the wheel.", 2);
        this.push();
      } else this.sendCar();
    } else if (this.mode === "walk") {
      if (this.room || this.deck) this.toast("Bikes and boards are for outside.", 2);
      else {
        this.landNow();
        this.rides.cycle();
      }
    }
  }

  /** Height of whatever he is stood over. */
  standing() {
    return standHeight(this.pos.x, this.pos.z) + GROUND_EPSILON;
  }

  /** Keep him out of the walls, his parked car and the traffic. */
  shove(solids: Solid[] = this.solids) {
    pushOut(this.pos, 0.36, solids);
    if (!this.room) {
      const d = this.driver;
      const hx = Math.sin(d.heading);
      const hz = Math.cos(d.heading);
      pushCircle(this.pos, 0.36, d.x + hx * 1.1, d.z + hz * 1.1, 1.05);
      pushCircle(this.pos, 0.36, d.x - hx * 1.1, d.z - hz * 1.1, 1.05);
      for (const c of this.traffic.list()) pushCircle(this.pos, 0.36, c.x, c.z, 1.5);
    }
    for (const n of this.npcs) if (n.place === this.place) pushCircle(this.pos, 0.36, n.x, n.z, 0.4);
  }

  /** Seconds since he last turned the view by hand. */
  lookFree() {
    return this.lookIdle;
  }

  exitCar(force = false) {
    this.drift.pts = 0;
    this.live.drift = 0;
    if (!force && this.driver.speed > 3) {
      this.toast("Stop the car first.");
      return;
    }
    const d = this.driver;
    if (this.aloft || d.alt > 0.3) {
      if (onWater(d.z)) {
        this.toast("That is the Mississippi down there. Bring it back over land.", 2.5);
        return;
      }
      this.setDown();
    }
    this.autopilot.stop();
    d.vx = d.vz = 0;
    // Driver's side first, then the other, then behind.
    const lx = Math.cos(d.heading);
    const lz = -Math.sin(d.heading);
    const tries = [
      [lx * 2, lz * 2],
      [-lx * 2, -lz * 2],
      [-Math.sin(d.heading) * 3.4, -Math.cos(d.heading) * 3.4],
    ] as const;
    let out = { x: d.x + tries[0][0], z: d.z + tries[0][1] };
    for (const [ox, oz] of tries) {
      const p = { x: d.x + ox, z: d.z + oz };
      if (!pushOut({ ...p }, 0.4, this.city.solids)) {
        out = p;
        break;
      }
    }
    this.pos.x = out.x;
    this.pos.z = out.z;
    this.heading = d.heading;
    this.benji.visible = true;
    this.mode = "walk";
    this.sound.setEngine(false);
    this.sound.door();
    this.persist();
    this.push();
  }

  private updateDrive(dt: number) {
    const m = this.input.move();
    let gas = this.input.throttle();
    let steer = m.x;
    const d = this.driver;
    const pilot = this.autopilot;
    if (this.input.hit("run")) {
      if (!this.aloft) {
        this.aloft = true;
        this.sound.whoosh();
        this.toast("Hover mode. Over the traffic, and over the river.", 3);
      } else if (onWater(d.z)) this.toast("Not over the river.", 2);
      else {
        this.aloft = false;
        this.sound.whoosh();
      }
      this.push();
    }
    d.alt += ((this.aloft ? 3.4 : 0) - d.alt) * damp(this.aloft ? 2.2 : 3, dt);
    if (!this.aloft && d.alt < 0.03) d.alt = 0;
    const high = this.aloft && d.alt > 2.4;
    if (pilot.on) {
      // A hand on the wheel or a foot on the brake takes it back.
      if (Math.abs(steer) > 0.3 || gas < -0.3 || this.input.hit("action")) {
        pilot.stop();
        this.toast("You have the wheel.", 1.8);
        this.push();
      } else {
        const go = pilot.drive(dt, d, this.city.signals, this.traffic.list(), high);
        if (go) {
          gas = go.throttle;
          steer = go.steer;
        } else {
          d.vx = d.vz = 0;
          this.sound.fanfare();
          this.toast(`You're here: ${pilot.name}. E to get out.`, 4);
          this.push();
        }
      }
    }
    d.step(
      dt,
      {
        throttle: gas,
        steer,
        handbrake: this.input.down("action"),
        boost: false,
        slide: true,
      },
      this.aloft ? { ...this.tune, top: this.tune.top * 1.25, grip: 3.2 } : this.tune,
      d.alt > 0.6 ? this.skyRoads : this.city.carSolids,
    );
    if (!high) for (const c of this.traffic.list()) {
      const hit = d.bump(c.x, c.z, c.radius);
      if (hit > 2.5) {
        this.sound.crash(Math.min(1, hit / 14));
        this.input.rumble(Math.min(1, hit / 10), 160);
      }
    }
    if (d.hit > 3) {
      this.sound.crash(Math.min(1, d.hit / 16));
      this.input.rumble(Math.min(1, d.hit / 12), 180);
    }
    if (d.slip > 5 && d.speed > 8 && d.alt < 0.1) this.sound.skid(Math.min(1, d.slip / 12));
    // A long slide is worth something, as long as it does not end in a wall.
    const dr = this.drift;
    if (d.hit > 3) {
      if (dr.pts > 40) this.toast("Drift lost: you hit something.", 1.6);
      dr.pts = 0;
    } else if (d.slip > 3 && d.speed > 8 && d.alt < 0.1) {
      dr.pts += d.slip * d.speed * dt * 1.2;
      dr.hold = 0.8;
    } else if (dr.pts > 0) {
      dr.hold -= dt;
      if (dr.hold <= 0) {
        if (dr.pts >= 60) {
          const pts = Math.round(dr.pts);
          const best = this.save.best.drift ?? 0;
          if (pts > best) this.save.best.drift = pts;
          const paid = this.earn(Math.min(40, Math.round(pts / 25)), pts >= 400 ? 1 : 0, {
            quiet: true,
          });
          this.sound.cash();
          this.buzz(25);
          this.toast(
            `DRIFT ${pts}${pts > best && best > 0 ? "  ·  your longest" : ""}  +$${paid.dollars}`,
            2.4,
          );
        }
        dr.pts = 0;
      }
    }
    this.live.drift = dr.pts >= 20 ? dr.pts : 0;
    const up = d.alt / 3.4;
    this.car.place(d.x, d.y + d.alt + up * Math.sin(this.time * 1.7) * 0.07, d.z, d.heading);
    this.car.roll(d.forward * dt * (1 - up), d.steer * 0.5);
    this.car.fold(clamp(up * 1.25, 0, 1));
    this.car.lean(-d.steer * Math.min(1, d.speed / 20) * (0.05 + up * 0.2), 0);
    this.carGlow.visible = d.alt > 0.15;
    if (this.carGlow.visible) {
      this.carGlow.position.set(d.x, onWater(d.z) ? -0.4 : d.y + 0.07, d.z);
      (this.carGlow.material as THREE.MeshBasicMaterial).opacity = up * 0.6;
    }
    this.car.lamps(this.sky.look.lights > 0.4 ? 3 : 0.2, gas < 0 && d.forward > 1 ? 3 : 0.5);
    this.sound.setEngine(true, d.speed / this.tune.top);
    if (this.input.hit("horn")) {
      this.sound.horn();
      // Everybody in earshot jumps.
      this.cheer(this.driver.x, this.driver.z, 11, 0.7);
    }
    this.pos.x = d.x;
    this.pos.z = d.z;
    this.heading = d.heading;
    this.live.speed = d.speed * 2.237;
    // Pull up by Nitro on the strip and the race starts from the driver's seat.
    const raceNear = Math.hypot(d.x - RACE_MEET.x, d.z - RACE_MEET.z) < 18 && d.speed < 15;
    const label = pilot.on ? "" : raceNear ? "Race Nitro: 3 laps of downtown" : "";
    if (label !== this.drivePrompt) {
      this.drivePrompt = label;
      this.push();
    }
    if (this.input.hit("interact")) {
      if (raceNear && !pilot.on) {
        this.drivePrompt = "";
        this.begin(this.race, "race");
        this.race.start();
        return;
      }
      this.exitCar();
    }
    this.chaseCar(dt, d, 8.4, 3.1);
  }

  /** Chase camera behind a car. Shared with the races. */
  chaseCar(
    dt: number,
    d: Driver,
    back: number,
    up: number,
    snap = false,
    solids: Solid[] = this.city.carSolids,
  ) {
    this.camYaw = snap ? d.heading : dampAngle(this.camYaw, d.heading, damp(4.2, dt));
    this.camYaw = wrapAngle(this.camYaw - this.input.takeLook() * 0.6);
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    const v = VIEWS[this.view]!;
    if (this.view === EYES) {
      // Over the wheel: low, close, and tight to the road.
      const nose = 0.95;
      const y = d.y + d.alt + 1.18;
      this.camera.position.set(d.x + fx * nose, y, d.z + fz * nose);
      this.camera.lookAt(d.x + fx * 12, y - 0.55, d.z + fz * 12);
      const fov = 62 + Math.min(14, d.speed * 0.32);
      this.camera.fov += (fov - this.camera.fov) * (snap ? 1 : damp(4, dt));
      this.camera.updateProjectionMatrix();
      return;
    }
    back *= v.back;
    up *= v.rise;
    const dist = back + d.speed * 0.045;
    let t = sight(d.x, d.z, d.x - fx * dist, d.z - fz * dist, solids, 0.5);
    t = Math.max(0.4, t);
    _v.set(d.x - fx * dist * t, d.y + d.alt + up + (1 - t) * 2.2, d.z - fz * dist * t);
    if (snap) this.camera.position.copy(_v);
    else this.camera.position.lerp(_v, damp(9, dt));
    _look.set(d.x + fx * 4, d.y + d.alt + 1.1, d.z + fz * 4);
    this.camera.lookAt(_look);
    const fov = 46 + Math.min(16, d.speed * 0.36);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * damp(4, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  /** He is looking out of his own eyes: on foot, or sat at the pictures. */
  get eyes() {
    if (this.headset?.on === "ar") return false;
    return this.theater.eyes || !!this.shopping?.rest || this.fairRide.seeing || this.libertyDay.thrill.seeing || (this.view === EYES && this.mode === "walk" && !this.activity && !this.intro && !this.rides.kind && !this.show.watching && this.overlay !== "photo");
  }

  /** Strapped in to something, and looking out of it. */
  get seated() {
    return (this.fairRide.seeing && this.activity === this.fairRide) || (this.libertyDay.thrill.seeing && this.activity === this.libertyDay.thrill);
  }

  /** On foot, through his own eyes. */
  private eyeCam(dt: number, snap: boolean) {
    const ground = this.room ? this.floorAt(this.pos.x, this.pos.z) : this.benji.group.position.y;
    this.focus.set(this.pos.x, snap ? ground : this.focus.y + (ground - this.focus.y) * damp(14, dt), this.pos.z);
    this.boom = 0;
    const pace = clamp(Math.hypot(this.vel.x, this.vel.z) / 7, 0, 1.4);
    const y = this.focus.y + BENJI_HEIGHT * 0.9 + this.benji.lift + (this.headset.on ? 0 : Math.sin(this.stepClock * TAU) * 0.028 * pace);
    const { camYaw, pitch } = this;
    // A step ahead of the middle of him, so a wall he leans on is not in the lens.
    this.camera.position.set(this.pos.x, y, this.pos.z);
    // Sat down, his eyes are where the seat puts them.
    const sat = this.shopping.rest;
    if (sat) this.camera.position.set(sat.x, sat.y, sat.z);
    const p = this.camera.position;
    this.camera.lookAt(p.x + Math.sin(camYaw) * Math.cos(pitch), p.y + Math.sin(pitch), p.z + Math.cos(camYaw) * Math.cos(pitch));
    if (pace < 0.05) this.heading = dampAngle(this.heading, camYaw, snap ? 1 : damp(8, dt));
    const fov = this.camera.aspect < 1 ? 78 : 66;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ---------------------------------------------------------------- walking

  private updateWalk(dt: number) {
    const m = this.input.move();
    if (Math.hypot(m.x, m.y) > 0.15) this.steps.stop();
    const auto = this.busy ? null : this.steps.step(dt);
    if (auto && this.rides.kind) Object.assign(m, this.steps.bars(auto));
    if (this.show.watching) {
      if (Math.hypot(m.x, m.y) < 0.3 && !this.afterFade) {
        this.benji.speed = 0;
        this.nearSpot = null;
        if (this.input.hit("interact")) return this.open("cinema");
        this.theater.update(dt);
        if (this.theater.view === "wide") this.seatCam(dt);
        return;
      }
      // Up out of the seat: the film goes on behind him.
      this.leaveSeat();
    }
    if (this.shopping.sitting(Math.hypot(m.x, m.y) > 0.3 || !!auto)) {
      this.benji.speed = 0;
      this.vel.x = this.vel.z = 0;
      this.nearSpot = null;
      if (this.prompt !== "Stand up") {
        this.prompt = "Stand up";
        this.push();
      }
      return this.chase(dt, true);
    }
    const talking = this.fadeTo > 0;
    const run = this.input.down("run");
    const inside = !!this.room;
    const top = (run ? (inside ? 7.4 : 11.2) : inside ? 5 : 7) * (this.wearing("blue_901") ? 1.12 : 1);
    const look = this.input.takeLook();
    const tip = this.input.takeLookY();
    this.pitch = this.eyes ? clamp(this.pitch - tip, -1.25, 1.2) : 0;
    if (look !== 0) {
      this.camYaw = wrapAngle(this.camYaw - look);
      this.lookIdle = 0;
    } else this.lookIdle += dt;
    if (this.rides.kind) {
      if (this.room || this.deck) this.rides.off(true);
      else this.rides.step(dt, m, talking);
    }
    if (!this.rides.kind) {
    // A and D swing the camera as well as strafing, so holding one walks an arc that way.
    if (!talking && !this.eyes && m.y > -0.3 && Math.abs(m.x) > 0.1)
      this.camYaw = wrapAngle(this.camYaw - m.x * 1.45 * dt);
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    const legs = auto ? this.steps.speed(top, auto.left) : 0;
    const wx = talking ? 0 : auto ? auto.x * legs : (fx * m.y - fz * m.x) * top;
    const wz = talking ? 0 : auto ? auto.z * legs : (fz * m.y + fx * m.x) * top;
    // The lens comes round behind him as he goes, unless somebody has just turned it.
    if (auto && auto.left > 1.5 && this.lookIdle > 1.2) this.camYaw = dampAngle(this.camYaw, Math.atan2(auto.x, auto.z), damp(1.5, dt));
    const hop = this.hop;
    const pace = Math.hypot(this.vel.x, this.vel.z);
    const want = Math.hypot(wx, wz);
    // Thrown into reverse at a run he plants a foot and digs in before he goes the other way.
    const against = pace > 5 && want > 1 && (this.vel.x * wx + this.vel.z * wz) / (pace * want) < -0.25;
    hop.turn -= dt;
    if (against && !hop.air && hop.turn <= 0) {
      hop.turn = 0.35;
      this.sound.skid(0.35);
      this.puffs.kick(this.pos.x, this.benji.group.position.y, this.pos.z, 7, 1.5, this.vel.x / pace, this.vel.z / pace);
    }
    // Quick off the mark, quicker to stop; in the air he can lean but not turn on a coin.
    const k = damp(hop.air ? 5 : against ? 15 : want > pace ? 13 : 17, dt);
    this.vel.x += (wx - this.vel.x) * k;
    this.vel.z += (wz - this.vel.z) * k;
    this.runHop(dt, talking, pace);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.shove();
    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (speed > 0.4)
      this.heading = dampAngle(this.heading, Math.atan2(this.vel.x, this.vel.z), damp(20, dt));
    this.benji.speed = speed;
    if (speed > 1 && !hop.air) {
      this.stepClock += (speed * dt) / (speed > 8 ? 1.5 : 1.05);
      if (this.stepClock >= 1) {
        this.stepClock -= 1;
        this.sound.step();
        if (speed > 9) this.puffs.kick(this.pos.x, this.benji.group.position.y, this.pos.z, 2, 0.5, -this.vel.x / speed, -this.vel.z / speed);
      }
    }
    }
    this.live.speed = 0;

    // What is in reach.
    let best: Spot | null = null;
    let bestD = 1e9;
    const up = this.deck;
    for (const s of this.spots) {
      if (s.place !== this.place) continue;
      // On a roof, only what is up there with him; on the street, only what is down here.
      if (!this.room && deckAt(s.x, s.z) !== up) continue;
      if (s.when && !s.when()) continue;
      const d = Math.hypot(s.x - this.pos.x, s.z - this.pos.z);
      if (d < s.r && d < bestD) {
        best = s;
        bestD = d;
      }
    }
    this.nearSpot = best;
    // No door or counter in reach: is there somebody to speak to?
    const who = best || this.rides.kind ? null : this.someone();
    const name = !who
      ? ""
      : who.doing === "cast"
        ? CAST[who.key as CastId].name
        : nameOf(who.key, who.card.face.includes("female"));
    const job = who && who.doing === "cast" ? this.errand(who.key as CastId) : null;
    const label = best ? best.label() : job ? job.label : who ? `Talk to ${name}` : "";
    if (label !== this.prompt) {
      this.prompt = label;
      this.push();
    }
    if (this.input.hit("interact")) {
      // A door or a counter in reach wins over skipping a line of talk.
      if (best && !this.afterFade) {
        this.dialogue.length = 0;
        best.act();
      } else if (job && !this.afterFade) job.act();
      else if (who && !this.afterFade && (!this.dialogue.length || this.dialogue[0]!.who === name))
        this.talkTo(who, name);
      else if (this.dialogue.length) this.nextLine();
      else this.rides.off();
    } else if (this.rides.kind && this.input.hit("back")) this.rides.off();
    this.chase(dt);
  }

  /** Space, or X on a pad: hold for a full jump, tap for a hop. Three in a row at a run and the last one flies. */
  private runHop(dt: number, talking: boolean, pace: number) {
    const hop = this.hop;
    const b = this.benji;
    const down = this.input.down("action");
    hop.buffer = this.input.hit("action") && !talking ? 0.13 : hop.buffer - dt;
    hop.since += dt;
    if (!hop.air) hop.coyote = 0.1;
    else hop.coyote -= dt;
    if (hop.buffer > 0 && hop.coyote > 0) {
      hop.chain = hop.since < 0.24 && pace > 5 ? (hop.chain % 3) + 1 : 1;
      hop.vy = [7.6, 7.6, 8.7, 10.4][hop.chain]!;
      hop.air = true;
      hop.held = true;
      hop.buffer = hop.coyote = 0;
      hop.give = -0.14;
      this.sound.whoosh();
      this.puffs.kick(this.pos.x, b.group.position.y, this.pos.z, 5, 0.9);
      if (hop.chain === 3) {
        // The big one: an arm up at the top of it, where he has a drawing for that.
        this.sound.cheer();
        this.cheer(this.pos.x, this.pos.z, 9, 1);
      }
    }
    if (hop.air) {
      if (!down) hop.held = false;
      const g = hop.vy > 0 ? (hop.held ? 21 : 40) : 31;
      hop.vy -= g * dt;
      b.lift += hop.vy * dt;
      if (b.lift <= 0) {
        const hard = Math.min(1, -hop.vy / 12);
        b.lift = 0;
        hop.air = false;
        hop.vy = 0;
        hop.since = 0;
        hop.give = 0.1 + hard * 0.12;
        this.sound.step();
        this.input.rumble(0.18 * hard, 60);
        this.puffs.kick(this.pos.x, b.group.position.y, this.pos.z, 8, 1 + hard);
      }
    }
    if (hop.chain === 3 && hop.air && b.has("dunk")) b.pose = "dunk";
    else if (b.pose === "dunk") b.pose = null;
    hop.give += (0 - hop.give) * damp(11, dt);
    b.squash = hop.give;
    b.airborne = hop.air;
  }

  /** Back on his feet, whatever he was in the middle of. */
  private landNow() {
    const hop = this.hop;
    hop.air = false;
    hop.vy = hop.buffer = hop.give = 0;
    hop.chain = 0;
    this.benji.lift = 0;
    this.benji.squash = 0;
    this.benji.airborne = false;
    if (this.benji.pose === "dunk") this.benji.pose = null;
  }

  /** Third-person camera on foot. Shortens its boom rather than look through a wall. */
  chase(dt: number, snap = false) {
    if (this.eyes) return this.eyeCam(dt, snap);
    const room = this.room;
    const v = VIEWS[this.view]!;
    // Indoors the walls decide how far back the lens can go; the close view still comes in.
    const up = this.deck;
    const want = room ? room.boom * Math.min(1, v.boom / 6.4) : up ? Math.min(5.2, v.boom) : v.boom;
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    // The lens looks at a point that trails him slightly and leads him slightly: he has room to move
    // in the frame, and it settles instead of stopping dead.
    const lead = room ? 0 : 0.11;
    const gx = this.pos.x + this.vel.x * lead;
    const gz = this.pos.z + this.vel.z * lead;
    const ground = room ? this.floorAt(this.pos.x, this.pos.z) : this.benji.group.position.y;
    if (snap || Math.hypot(this.focus.x - this.pos.x, this.focus.z - this.pos.z) > 4) this.focus.set(this.pos.x, ground, this.pos.z);
    else {
      this.focus.x += (gx - this.focus.x) * damp(13, dt);
      this.focus.z += (gz - this.focus.z) * damp(13, dt);
      // Up a curb smoothly, and only part of the way up with a jump.
      this.focus.y += (ground + this.benji.lift * 0.42 - this.focus.y) * damp(9, dt);
    }
    const tx = this.focus.x;
    const tz = this.focus.z;
    let t = sight(tx, tz, tx - fx * want, tz - fz * want, this.deck ? this.deckWalls[this.deck.id].lens : this.solids, 0.35);
    if (room) {
      // Keep the lens inside the room.
      const b = room.bounds;
      const cx = tx - fx * want;
      const cz = tz - fz * want;
      if (fx !== 0)
        t = Math.min(
          t,
          cx < b.minX + 0.4
            ? (tx - b.minX - 0.4) / (fx * want)
            : cx > b.maxX - 0.4
              ? (tx - b.maxX + 0.4) / (fx * want)
              : 1,
        );
      if (fz !== 0)
        t = Math.min(
          t,
          cz < b.minZ + 0.4
            ? (tz - b.minZ - 0.4) / (fz * want)
            : cz > b.maxZ - 0.4
              ? (tz - b.maxZ + 0.4) / (fz * want)
              : 1,
        );
    }
    // Inner walls are thin, and the lens must never end up on the far side of one.
    const inner = room?.partitions ? sight(tx, tz, tx - fx * want, tz - fz * want, room.partitions, 0.25, true) : 1;
    const goal = want * Math.min(clamp(t, 0.3, 1), Math.max(0.08, inner));
    this.boom = snap || goal < this.boom ? goal : this.boom + (goal - this.boom) * damp(3, dt);
    // Squeezed against a wall: go up and look down instead of sitting in his hair.
    const near = up ? 0 : 1 - this.boom / want;
    const y0 = this.focus.y + 1.25;
    _v.set(
      tx - fx * this.boom,
      y0 + (room || up ? Math.min(0.95, v.up) : v.up) + near * (room ? 1.3 : 1.7),
      tz - fz * this.boom,
    );
    if (snap) this.camera.position.copy(_v);
    else this.camera.position.lerp(_v, damp(18, dt));
    // Indoors the lens looks more level, so the walls are in the picture and not just the floor.
    _look.set(tx + fx * 1.5, y0 + (up ? 0.62 : room ? 0.5 : 0.25), tz + fz * 1.5);
    this.camera.lookAt(_look);
    // The frame opens up a little when he runs.
    const fov = room ? 52 : 46 + clamp(((this.rides.kind ? this.rides.speed * 0.8 : this.benji.speed) - 6) * 1.25, 0, 9);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * damp(5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  /** Whoever stands at the glass stands on the other side of it too, turned the other way. */
  private reflect(dt: number, cam: THREE.Vector3) {
    const d = this.rooms.hq.wings.dress;
    const { x, z } = this.pos;
    const off = z - d.glassZ;
    const t = this.twin;
    t.visible = this.benji.visible && off > 0 && off < 3.7 && x > d.minX - 2.5 && x < d.maxX + 2.5;
    t.group.visible = t.visible;
    if (!t.visible) return;
    t.place(x, d.glassZ - off);
    t.heading = Math.PI - this.benji.heading;
    t.speed = this.benji.speed;
    t.lift = this.benji.lift;
    t.pose = this.benji.pose;
    _shade.copy(this.tint).multiplyScalar(0.8);
    t.update(dt, cam, _shade, 0.03);
  }

  snapCamera() {
    this.benji.place(this.pos.x, this.pos.z);
    this.benji.heading = this.heading;
    this.benji.update(0, this.camera.position, this.tint, this.floorY);
    if (this.mode === "drive") this.chaseCar(0, this.driver, 8.4, 3.1, true);
    else if (!this.activity) this.chase(0, true);
  }

  // ---------------------------------------------------------------- frame

  /** While a headset is on it says when to draw, not the page. */
  inHeadset(on: boolean) {
    cancelAnimationFrame(this.raf);
    this.stage.eye = on ? this.headset.eye : null;
    if (on) return;
    this.stage.resize();
    this.camera.updateProjectionMatrix();
    if (this.dead) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  headsetFrame(dt: number) {
    if (!this.dead) this.run(dt);
  }

  /** Where a headset's hand points the blaster. */
  aimAt(yaw: number, pitch: number) {
    this.laser.aim(yaw, pitch);
  }

  /** The big screen with a film on it, wherever he is watching. */
  get reelNow() {
    return this.show.showing && this.overlay !== "photo" ? (this.outdoors ? this.lot.reel : this.rooms.cinema.reel) : null;
  }

  private loop = (now: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const real = Math.max(0.001, (now - this.last) / 1000);
    this.last = now;
    this.govern(real);
    this.run(real);
  };

  private run(real: number) {
    // The game always runs at its true speed. A slow frame is played as several short steps
    // and only the last is drawn, so a weak machine gets a choppier picture, never slow motion.
    const span = Math.min(0.5, real);
    // A big moment plays slow for a beat, then eases back up to speed.
    let k = 1;
    if (this.slowLeft > 0) {
      k = this.slowLeft > 0.3 ? this.slowDeep : 1 + (this.slowDeep - 1) * (this.slowLeft / 0.3);
      this.slowLeft -= real;
    }
    const steps = Math.ceil(span / STEP);
    for (let i = 1; i <= steps; i++) this.tick((span * k) / steps, i === steps);
  }

  private tick(dt: number, draw = true) {
    const input = this.input;
    input.driving = this.mode === "drive" || this.mode === "race" || this.mode === "kart";
    input.fps = this.mode === "laser";
    input.eyes = this.eyes;
    input.actionOnA = !!this.activity && this.activity !== this.streetball && !input.driving && !input.fps;
    input.begin();
    if (this.headset.on) this.headset.before();
    this.roam.update(dt);
    this.stage.resize();
    this.time += dt;

    // A pad drives the menus through the HUD: d-pad to move, A to press.
    const nav = input.takeNav();
    if (this.mode === "title" || this.overlay) {
      for (const n of nav) this.onNav?.(n);
      if (this.mode === "title" && input.pad && input.hitRaw("pause")) this.onNav?.("accept");
    }
    if (input.pad !== this.padWas) {
      this.padWas = input.pad;
      this.push();
    }

    // Keys that work everywhere.
    if (this.mode !== "title" && !this.intro) {
      if (input.hitRaw("pause")) {
        if (this.overlay) this.close();
        else this.open("pause");
      } else if (input.hitRaw("map") && (this.overlay === null || this.overlay === "map")) {
        if (this.overlay) this.close();
        else if (this.mode === "walk" || this.mode === "drive") this.open("map");
      } else if (input.hitRaw("back") && this.overlay) this.close();
      if (input.hit("camera")) this.nextView();
      if (input.hitRaw("watch") && this.free && !this.overlay) this.watch();
      if (input.hit("ride")) this.rideKey();
      if (input.hit("radio") && this.mode === "drive") this.open("radio");
      if (input.hit("time") && !this.room) {
        this.sky.auto = false;
        this.sky.setPhase(PHASES[(PHASES.indexOf(this.sky.phase) + 1) % PHASES.length]!);
        this.push();
      }
    }

    // The regulars at a park table take their turns while the rest of the city waits.
    if (this.overlay === "table") this.board.update(dt);
    this.board.idle(dt);

    const paused = this.overlay !== null;
    if (this.fadeTo === 1 && this.live.fade >= 1 && this.afterFade) {
      const f = this.afterFade;
      this.afterFade = null;
      f();
      this.fadeTo = 0;
    }
    // Pressed before the flight was ready: the rest is done here, out of sight.
    if (this.behind > 0) this.behind = this.intro && this.warmed.at < WARM ? this.behind - dt : 0;
    const pace = this.slowFade ? 0.5 : 1;
    if (this.behind <= 0) this.live.fade += clamp(this.fadeTo - this.live.fade, -dt * 3.2 * pace, dt * 4.5 * pace);
    if (this.live.fade <= 0) this.slowFade = false;

    this.fireworks.update(dt);
    this.runWeather(dt, paused && this.overlay !== "photo");
    this.runSkyShows(dt, paused);
    if (this.rankUp && !this.overlay) {
      this.rankUp.left -= dt;
      if (this.rankUp.left <= 0) {
        const name = this.rankUp.name;
        this.rankUp = null;
        this.moment(2);
        this.sound.voice("call-rank-up");
        this.reveal(
          {
            img: rankBadge(RANKS.findIndex((r) => r.name === name)),
            kicker: "New name in Memphis",
            title: name,
            sub: "Every job pays more.",
            round: true,
          },
          5.5,
        );
      }
    }
    if (this.overlay === "photo") this.photoCamera();
    if (this.mode === "title") this.titleCamera(dt);
    else if (this.intro) this.runIntro(dt);
    else if (!paused) {
      if (this.activity) {
        this.activity.update(dt);
        if (input.hit("back") && this.activity) this.activity.quit();
      } else if (this.mode === "drive") this.updateDrive(dt);
      else this.updateWalk(dt);
      this.save.played += dt;
    }

    if (this.headset.on) this.headset.lens();

    // People.
    const cam = this.camera.position;
    const out = !this.room;
    const target = out ? TINT[this.sky.phase] : INDOOR_TINT;
    this.tint.lerp(target, damp(2, dt));
    riderTint.copy(this.tint);
    // His fist: held for the camera, or up for a moment after a win while he is standing about.
    if (this.fistLeft > 0) this.fistLeft -= dt;
    if (!this.activity) {
      const fist =
        this.overlay === "photo"
          ? this.posing
          : this.fistLeft > 0 && this.mode === "walk" && this.benji.speed < 0.6;
      if (fist) this.benji.pose = "cheer";
      else if (this.benji.pose === "cheer") this.benji.pose = null;
    }
    this.benji.place(this.pos.x, this.pos.z);
    this.benji.heading = this.heading;
    if (this.mode !== "walk" && (this.hop.air || this.benji.squash !== 0)) {
      this.hop.air = false;
      this.hop.give = 0;
      this.benji.squash = 0;
      this.benji.airborne = false;
    }
    this.benji.update(paused ? 0 : dt, cam, this.tint, this.floorY);
    if (this.benji.glide !== null) (this.activity === this.ice ? this.ice : this.skate).lace();
    // Through his own eyes, he is not in the picture.
    if (this.eyes) this.benji.group.visible = false;
    this.puffs.update(paused ? 0 : dt, this.tint, this.stage.renderer.domElement.height);
    // On foot outdoors, whatever comes between the lens and Benji close up (a lamp post, a branch,
    // somebody's back) is cut away instead of filling the screen.
    const nearCut = this.mode === "walk" && !this.room && !this.activity && !this.intro && this.overlay !== "photo" ? (this.eyes ? 0.12 : clamp(this.boom * 0.36, 0.3, 2.3)) : this.eyes ? 0.12 : 0.3;
    if (Math.abs(this.camera.near - nearCut) > 0.02) {
      this.camera.near = nearCut;
      this.camera.updateProjectionMatrix();
    }
    const speaker = this.dialogue[0]?.who;
    // The regulars on the rec grounds, and the paddle wheel on the sixth, whether or not anyone is playing.
    if (!this.room) {
      if (this.activity !== this.cornhole) this.cornhole.idle(dt);
      if (this.activity !== this.jook) this.jook.idle(paused ? 0 : dt);
      if (this.activity !== this.tennis) this.tennis.idle(dt);
      if (this.activity !== this.putt) this.putt.idle(paused ? 0 : dt);
      if (this.activity !== this.swings) this.swings.idle(paused ? 0 : dt);
      if (this.activity !== this.boat) this.boat.idle(paused ? 0 : dt);
    }
    for (const n of this.npcs) {
      if (n.place !== this.place) continue;
      const d = Math.hypot(this.pos.x - n.x, this.pos.z - n.z);
      const want = d < 7 ? Math.atan2(this.pos.x - n.x, this.pos.z - n.z) : n.home;
      // Whoever has the floor is drawn mid-sentence.
      n.card.pose = speaker === CAST[n.id].name ? "talk" : null;
      n.card.heading = dampAngle(n.card.heading, want, damp(5, dt));
      n.card.update(
        dt,
        cam,
        this.tint,
        n.place === "street" ? null : this.rooms[n.place].floorY + 0.03,
      );
    }
    // The car radio: only in the car, and only while the car is his to drive.
    this.radio.update(this.mode === "drive", this.sound.musicOn ? this.sound.stationLevel : 0);
    this.show.update(this.sound.filmLevel, this.overlay !== null && this.overlay !== "cinema");
    this.sound.tuner(this.radio.on || this.show.showing);
    // Friends keep moving whatever is open on this screen.
    this.crew.update(dt);
    this.account.update(dt);

    // Benji only counts as someone to walk round and talk to while he is on foot.
    const afoot = this.mode === "walk" ? this.pos : null;
    if (!this.room) {
      this.lot.pulse(this.time);
      // Off the lot: the film stops, and the popcorn is finished.
      const { seat } = this.lot;
      if ((this.show.film || this.snack) && Math.hypot(this.pos.x - seat.x, this.pos.z - seat.z) > 85) {
        this.show.stop();
        this.lot.run(null);
        this.snack = null;
        this.push();
      }
    }
    if (!this.held && this.snack) this.scene.add((this.held = snackSprite()));
    this.donuts.update(paused ? 0 : dt);
    this.theater.draw(paused ? 0 : dt);
    if (this.held) holdSnack(this.held, this.show.watching || this.mode !== "walk" ? null : this.snack, this.benji, cam, this.tint, this.time);
    if (this.place !== "street") {
      // In the Memphian everybody moves to the band, and the stage lights go with it.
      const live = this.place === "club";
      const cb = live ? this.beatOf(this.clubSong.id) : -1;
      this.troupes[this.place]?.update(dt, cam, this.tint, afoot, this.time, live ? cb / 1.58 : this.place === "tower" ? this.towerBeat() / 1.58 : -1);
      if (live) {
        this.clubBand.update(dt, cam, this.tint, cb, this.leadOf(this.clubSong.id, cb));
        this.rooms.club.pulse(cb);
      }
      if (this.place === "rink") {
        this.rinkCrowd.update(dt, cam, this.tint);
        this.rooms.rink.pulse(this.sound.beat(), this.time);
      }
      if (this.place === "tower") {
        const tb = this.towerBeat();
        this.rapSet.visible = this.bill === 0;
        this.rappers.update(dt, cam, this.tint, null, this.time, tb / 1.58);
        this.hallBand.update(dt, cam, this.tint, tb, this.leadOf("club-soul", tb), this.bill === 1);
        this.rooms.tower.pulse(tb, this.bill);
      }
      if (this.place === "pyramid") this.rooms.pyramid.pulse(this.time, dt);
      if (this.place === "palace") this.rooms.palace.pulse(this.time, dt);
      if (this.place === "cinema") {
        this.rooms.cinema.pulse(this.time, dt);
      }
      if (this.place === "shop") this.shopping.update(dt);
      if (this.place === "forum") this.rooms.forum.pulse(dt, this.time);
      if (this.place === "lounge") this.loungeNight.update(dt);
      if (this.place === "hq") this.reflect(dt, cam);
      if (this.place === "mall") {
        this.iceCrowd.update(dt, cam, this.tint);
        this.rooms.mall.pulse(this.time);
      }
      if (this.place === "bowl") {
        for (const b of this.laneBalls) {
          // Down they go; four seconds on, the sweep has been and a fresh rack comes down.
          b.since += dt;
          b.rack.children.forEach((p, i) => {
            const fell = b.since < 4 ? (b.down[i] ?? 0) : 0;
            p.rotation.x = fell ? -Math.min(1.5, b.since * 7) : 0;
            p.rotation.z = fell ? -p.rotation.x * (fell - 1.5) : 0;
            p.position.y = 0.08 + (b.since < 4 ? 0 : Math.max(0, 1 - (b.since - 4) * 1.2) * 1.3);
          });
          if (!b.live) continue;
          b.z -= 7.6 * dt;
          b.mesh.visible = true;
          b.mesh.position.z = b.z;
          b.mesh.rotation.x -= dt * 30;
          if (b.z < b.end) {
            b.live = false;
            b.mesh.visible = false;
            b.since = 0;
            b.down = b.rack.children.map(() => (Math.random() < 0.78 ? 1 + Math.random() : 0));
            this.sound.pins(b.down.filter((k) => k > 0).length);
          }
        }
      }
    }

    // The city.
    const look = this.sky.look;
    const wx = this.weather;
    this.sky.rain = out ? wx.rain : 0;
    this.sky.flash = out ? wx.flash : 0;
    _v.set(this.pos.x, 0, this.pos.z);
    this.sky.update(paused ? dt * 0.2 : dt, _v, this.camera);
    const up = this.deck;
    if (up && out) {
      // From up there the whole city is in the picture: the haze stands further back.
      const fog = this.scene.fog as THREE.Fog;
      fog.near = fog.near * 2 + 60;
      fog.far = Math.min(1380, fog.far * 1.5);
    }
    this.rain.update(
      dt,
      this.camera,
      out ? wx.rain : 0,
      this.stage.quality === "high" ? 1 : this.stage.quality === "medium" ? 0.65 : 0.36,
      look.lights,
      this.stage.renderer.domElement.width,
      this.stage.renderer.domElement.height,
    );
    this.sound.setRain(this.mode === "title" ? 0 : wx.rain, !out);
    if (out) {
      this.city.update(dt, this.time, this.camera.position);
      this.skyShow.update(paused ? 0 : dt, this.time, look.lights);
      if (!paused) {
        const blockers =
          this.mode === "walk" ? [{ x: this.pos.x, z: this.pos.z, radius: 0.5, speed: 0 }] : [];
        if (this.driver.alt < 1) blockers.push({
          x: this.driver.x,
          z: this.driver.z,
          radius: 1.4,
          speed: this.driver.speed,
        });
        // The cars see whoever is on a crossing.
        blockers.push(...this.people.citizens.onRoad(cam, 140));
        this.traffic.update(dt, this.city.signals, blockers, cam);
        this.traffic.setLights(look.lights > 0.4 ? 3 : 0.2);
        const beat = this.veliVol > 0.25 && this.veli ? this.veli.video.currentTime : -1;
        // Whatever Benji is driving, people get out of its way.
        const riding = this.mode === "walk" && !!this.rides.kind;
        const wheels = (this.mode === "drive" && this.driver.alt < 1) || this.mode === "race" || riding ? this.rolling : null;
        if (wheels && riding) {
          wheels.x = this.pos.x;
          wheels.z = this.pos.z;
          wheels.vx = this.vel.x;
          wheels.vz = this.vel.z;
          wheels.speed = Math.abs(this.rides.speed);
        } else if (wheels) {
          wheels.x = this.driver.x;
          wheels.z = this.driver.z;
          wheels.vx = this.driver.vx;
          wheels.vz = this.driver.vz;
          wheels.speed = this.driver.speed;
        }
        this.people.update(
          dt,
          cam,
          this.tint,
          this.pos,
          beat,
          this.city.anchors.trucks.screen.x,
          this.city.anchors.trucks.screen.z,
          wheels,
          {
            part: this.sky.part,
            rain: this.weather.want > 0.1,
            signals: this.city.signals,
            cars: this.traffic.hidden ? [] : this.traffic.cars,
          },
        );
        // The song only reaches the lot, so only the lot moves to it.
        const reach = this.stage.quality === "low" ? 115 : 150;
        this.street.update(
          dt,
          cam,
          this.tint,
          afoot,
          this.time,
          Math.hypot(this.pos.x - TRUCKS.x, this.pos.z - TRUCKS.z) < 40 ? beat : -1,
          reach,
          wheels,
        );
        this.outskirts.update(dt, cam, this.tint, afoot, this.time, -1, reach, wheels);
        const wpk = this.city.waterpark;
        const nearPark = Math.hypot(cam.x - wpk.gate.x, cam.z - (wpk.gate.z + 45)) < 160;
        this.floaters.update(
          dt,
          cam,
          this.tint,
          this.time,
          nearPark,
          this.activity === this.lazy ? this.pos : null,
        );
        this.trolleys.tick(dt, cam);
        this.things.update(dt, cam);
        this.doorways.update(dt, this.time, this.mode === "drive" ? this.driver : this.pos, !this.activity && !this.deck && this.mode !== "title");
        // Pickup on every court; the regulars step off the one Benji is playing on.
        for (const p of this.pickups) {
          p.game.benched = (this.activity === this.hoops || this.activity === this.streetball) && this.courtAt === p.key;
          p.game.update(dt, this.time, cam, this.tint);
        }
        // The wave horn: everyone at the park hears it.
        if (wpk.horn && nearPark) {
          this.sound.horn();
          if (this.mode === "walk")
            this.toast("WAVE HORN! Big waves in the wave pool for ten seconds.", 3);
        }
        this.fairFolk.update(dt, cam, this.tint, afoot, this.time, -1, reach, wheels);
        this.libertyDay.update(dt);
        this.funFolk.update(dt, cam, this.tint, afoot, this.time, -1, reach, wheels);
        this.funDay.update(dt, cam);
        this.zooFolk.update(dt, cam, this.tint, afoot, this.time, -1, reach, wheels);
        this.zooSounds(dt);
        this.parkFolk.update(dt, cam, this.tint, afoot, this.time, -1, reach, wheels);
        this.campusFolk.update(dt, cam, this.tint, afoot, this.time, -1, reach, wheels);
        this.doings.when = this.sky.part === "morning" ? "day" : this.sky.part;
        this.doings.update(dt, cam, this.tint, this.pos, reach, wheels);
        const atShell = Math.hypot(cam.x - SHELL.cx, cam.z - SHELL.stageZ) < reach;
        const sb = this.beatOf("beale");
        this.shellBand.update(dt, cam, this.tint, sb, this.leadOf("beale", sb), atShell);
        this.hydeLap(dt);
        if (this.setLeft > 0) {
          this.setLeft -= dt;
          if (this.setLeft <= 0) this.city.parks.showLights(false);
        }
        // The band in Handy Park, and everyone who came out for it.
        const gb = this.beatOf("beale");
        this.bealeBand.update(
          dt,
          cam,
          this.tint,
          gb,
          this.leadOf("beale", gb),
          Math.abs(cam.x - BEALE_STAGE.x) + Math.abs(cam.z - BEALE_STAGE.z) < reach,
        );
        this.gig.update(dt, cam, this.tint, afoot, this.time, gb / 1.58, reach, wheels);
        this.meet.update(dt, cam, this.tint, look.lights, afoot, reach);
        for (const id of ["tower", "pyramid"] as const) this.deckFolk[id].update(dt, cam, this.tint, up?.id === id ? afoot : null, this.time, -1, reach);
      }
      this.city.glow.apply(look.lights, look.roadRough * (1 - 0.66 * wx.wet), wx.wet);
      this.city.glow.tick(this.time, look.lights);
      this.city.bridge.update(dt, look.lights);
      this.city.water.bridge.copy(this.city.bridge.glow);
      this.city.water.strip.set(this.city.bridge.strip);
      this.city.water.rain = wx.rain;
      this.city.water.update(dt, look);
      if (this.mode !== "drive" && this.mode !== "race") this.car.lamps(0.1, 0.3);
      this.stage.renderer.toneMappingExposure = look.exposure;
      this.stage.setBloom(look.bloom + wx.wet * 0.1);
      const wet = Math.min(1.2, look.wet + wx.wet * 0.7);
      this.stage.setWet(wet);
      // Where the mirror pass already shows the lamps, their streaks only fill in the ones off screen.
      this.city.streaks.update(look.lights, wet, this.stage.quality === "low" ? 1 : 0.45);
    } else {
      const r = this.room!;
      this.sky.hemi.color.setHex(r.ambient.sky);
      this.sky.hemi.groundColor.setHex(r.ambient.ground);
      this.sky.hemi.intensity = r.ambient.power;
      const fog = this.scene.fog as THREE.Fog;
      fog.color.setHex(0x050507);
      fog.near = 60;
      fog.far = 220;
      this.stage.renderer.toneMappingExposure = 1;
      this.stage.setBloom(0.34);
      this.stage.setWet(0.8);
    }

    if (this.carSpot) {
      this.carSpot.x = this.driver.x;
      this.carSpot.z = this.driver.z;
    }

    this.updateVeli(dt);
    // Stood in front of a band it is louder, and Benji cannot keep still.
    const heard = this.tracks()[0]!;
    const near =
      this.place === "club" || this.place === "tower"
        ? 1
        : heard === "jook"
          ? clamp(1 - (this.toCypher() - 5) / 9, 0.25, 1)
          : heard === "beale"
            ? clamp(1 - (this.toStage() - 12) / 40, 0, 1)
            : heard === "tower"
              ? clamp(1 - (this.toTower() - 10) / 35, 0, 1)
              : 0;
    this.sound.live(near);
    if (near > 0.55 && this.mode === "walk") this.benji.groove = this.beatOf(heard) / 1.58;
    else if (this.veliVol <= 0.25) this.benji.groove = -1;
    this.updateCoins(dt, paused);
    this.mark();
    this.pointer.update(dt);

    // Talk and toasts run on the clock even in menus.
    if (this.dialogue.length) {
      const d = this.dialogue[0]!;
      d.left -= dt;
      // Walked off in the middle of a chat: it is over.
      if (d.from && Math.hypot(d.from.x - this.pos.x, d.from.z - this.pos.z) > 7) d.left = 0;
      if (d.left <= 0) this.nextLine();
    }
    if (this.toastLeft > 0) {
      this.toastLeft -= dt;
      if (this.toastLeft <= 0) {
        this.toastText = "";
        this.push();
      }
    }
    // Walked away from a marker: it is put down.
    if (this.reading && Math.hypot(this.pos.x - this.reading.x, this.pos.z - this.reading.z) > 1.6) this.closeMarker();
    if (this.revealLeft > 0) {
      this.revealLeft -= dt;
      if (this.revealLeft <= 0) {
        this.revealNow = null;
        this.push();
      }
    }

    this.live.x = this.pos.x;
    this.live.z = this.pos.z;
    this.live.heading = this.heading;
    this.live.camYaw = this.camYaw;
    // A cabinet game covers the screen: draw the room behind it only now and then.
    if (draw) this.skip = this.overlay === "arcade" ? (this.skip + 1) % 12 : 0;
    if (this.skip === 0 && draw && !this.webOn) {
      this.lite.sync(
        this.sky.look.hemiSky,
        this.room ? 0.06 : 0.13 * this.sky.look.hemiPower + 0.03,
      );
      // The film lies under the game's picture, seen through an opening the shape of the screen.
      const reel = this.headset.on ? null : this.reelNow;
      if (this.headset.on) this.headset.after(dt);
      this.stage.opening = reel;
      this.show.place(reel, this.camera, this.stage.renderer.domElement);
      this.warmFlight(dt);
      this.stage.render();
    }

    this.hudClock -= dt;
    if (this.hudClock <= 0) this.push();
    this.saveClock += dt;
    if (this.saveClock > 6 && !this.activity && this.mode !== "title") {
      this.saveClock = 0;
      this.persist();
    }
  }

  private titleCamera(dt: number) {
    this.titleSpin += dt;
    const sway = Math.sin(this.titleSpin * 0.22);
    this.camera.position.set(
      -11.9 + sway * 0.5,
      1.12 + Math.sin(this.titleSpin * 0.31) * 0.06,
      -156.6,
    );
    // Held upright, the words take the bottom half: open the lens and tip it down, so the sign
    // and Benji both sit above them.
    const tall = this.camera.aspect < 0.8;
    _look.set((tall ? -20.4 : -19.2) + sway * 0.3, tall ? -2.2 : 3.5, HQ.frontZ);
    this.camera.lookAt(_look);
    const fov = tall ? 72 : 50;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  target() {
    if (this.free) return null;
    const step = STORY[this.save.step];
    const poi = step ? step.poi : BOUNTIES[this.save.bounty % BOUNTIES.length]!.poi;
    return POIS.find((p) => p.id === poi) ?? null;
  }

  private mark() {
    const t = this.target();
    const show = !!t && !this.room && (this.mode === "walk" || this.mode === "drive");
    this.beam.visible = show;
    if (!show || !t) {
      this.live.markOn = false;
      return;
    }
    const dist = Math.hypot(t.x - this.pos.x, t.z - this.pos.z);
    this.beam.position.x = t.x;
    this.beam.position.z = t.z;
    (this.beam.material as THREE.MeshBasicMaterial).opacity =
      (0.05 + 0.13 * clamp(dist / 80, 0, 1) + Math.sin(this.time * 3) * 0.02) *
      clamp((dist - 10) / 14, 0, 1);
    _v.set(t.x, 3.4, t.z).project(this.camera);
    let x = _v.x;
    let y = _v.y;
    if (_v.z > 1) {
      // Behind the lens: flip and pin it to the edge.
      x = -x;
      y = -1;
    }
    const m = Math.max(Math.abs(x), Math.abs(y));
    if (m > 0.9 || _v.z > 1) {
      const s = 0.9 / Math.max(m, 1e-4);
      x *= s;
      y *= s;
    }
    this.live.markX = (x + 1) / 2;
    this.live.markY = (1 - y) / 2;
    this.live.markOn = dist > 7;
    this.live.markDist = dist;
  }

  push() {
    this.hudClock = 0.1;
    const s = this.save;
    const step = STORY[s.step];
    const bounty = BOUNTIES[s.bounty % BOUNTIES.length]!;
    const chapter = chapterOf(s.step);
    const today = dailyFor(s.daily.day || dayKey());
    const nextCard = POSTCARDS.find((c) => !s.flags[`card_${c.id}`]);
    const t = this.target();
    const d = this.dialogue[0];
    const hints: [string, string][] =
      this.activity?.hints ??
      (this.mode === "drive"
        ? [
            ["W S", "Gas, brake"],
            ["A D", "Steer"],
            ["Space", "Handbrake"],
            ["T", "Radio"],
            ["B", this.autopilot.on ? "Take the wheel" : "Autopilot"],
            ["Shift", this.aloft ? "Back on the road" : "Hover mode"],
            ["H", "Horn"],
            ["C", "Change view"],
            ["E", "Get out"],
          ]
        : this.rides?.kind
          ? this.rides.hints
          : [
            ...(this.free ? [["V", this.roam.on ? "Take over" : "Watch Benji"] as [string, string]] : []),
            ["Mouse", "Click to walk there"],
            ["W A S D", "Move"],
            ["Shift", "Run"],
            ["Space", "Jump: three quick ones at a run"],
            ["E", "Interact"],
            ["B", "Bike, board, hoverboard"],
            ["M", "Map"],
            ["C", "Change view"],
            ["N", "Time of day"],
          ]);
    const h: HudState = {
      mode: this.mode,
      overlay: this.overlay,
      place: this.place,
      dollars: s.dollars,
      respect: s.respect,
      tickets: s.tickets,
      district: this.room
        ? {
            hq: "SackReligious HQ",
            home: "Home",
            bowl: "901 Bowl",
            fun: "The Fun House",
            laser: "Laser Arena",
            club: "The Memphian",
            rink: "Crystal Palace",
            mall: "Mall of Memphis",
            tower: "The Tower on Lamar",
            pyramid: "The Pyramid",
            palace: "Pink Palace Mansion",
            cinema: SITES[this.house].name,
            shop: this.shopping.at.name,
            forum: "FedExForum",
            station: "Celebration Station",
            lounge: "Player Two Lounge",
          }[this.room.id as Exclude<Place, "street">]
        : districtAt(this.pos.x, this.pos.z),
      street: this.room || this.deck ? "" : nearestStreet(this.pos.x, this.pos.z),
      phase: this.sky.phase,
      clock: this.sky.watch(),
      rain: this.weather.want > 0,
      ride: s.ride,
      rides: s.rides,
      daily: {
        title: today.title,
        detail: today.detail,
        done: s.daily.done,
        streak: s.daily.streak,
        pay: dailyPay(s.daily.streak + (s.daily.done ? 0 : 1)),
      },
      table: this.overlay === "table" ? this.board.hud() : null,
      crew: this.crew.hud(),
      account: this.account.hud(),
      invite: this.board.inviteHud(),
      postcards: {
        got: POSTCARDS.filter((c) => s.flags[`card_${c.id}`]).length,
        total: POSTCARDS.length,
        next: nextCard ? `${nextCard.name}, ${nextCard.hint}` : "",
      },
      rank: rankOf(s.respect),
      free: this.free,
      roam: this.roam.on ? this.roam.doing : null,
      mission: this.free ? null : step
        ? {
            chapter: chapter?.name ?? "",
            index: chapter?.index ?? 1,
            total: chapter?.total ?? 1,
            title: step.title,
            detail: step.goal?.times
              ? `${step.detail}  ${Math.min(s.count, step.goal.times)}/${step.goal.times}`
              : step.detail,
          }
        : {
            chapter: "BOUNTY BOARD",
            index: (s.bounty % BOUNTIES.length) + 1,
            total: BOUNTIES.length,
            title: bounty.title,
            detail: `${bounty.detail}  $${bounty.pay}`,
          },
      prompt: this.overlay
        ? ""
        : this.mode === "walk"
          ? this.prompt
          : this.mode === "drive"
            ? this.drivePrompt
            : "",
      hints,
      dialogue: d ? { who: d.who, text: d.text, portrait: d.portrait } : null,
      toast: this.toastText,
      reveal: this.revealNow,
      marker: this.reading?.card ?? null,
      pose: { can: this.benji.has("cheer"), on: this.posing },
      album: this.overlay === "album" ? this.albumHud() : null,
      buff:
        this.time < this.fedUntil
          ? `Well fed  +10% pay  ${Math.ceil((this.fedUntil - this.time) / 60)}m`
          : "",
      wearing: s.wearing,
      trying: this.trying,
      designs: [...s.designs],
      radio: this.mode === "drive" ? this.radio.hud() : null,
      film: this.show.hud(),
      headset: this.headset?.hud() ?? null,
      eyes: this.eyes,
      seated: this.show.watching ? { view: this.theater.view, corn: this.theater.corn, drink: this.theater.drink, id: this.theater.seat.id, lot: this.outdoors } : null,
      snack: this.snack,
      donut: this.donuts.hud(),
      outfits: [...s.outfits],
      owned: [...s.owned],
      bait: s.bait,
      cooler: [...s.cooler],
      best: { ...s.best },
      target: t ? { id: t.id, x: t.x, z: t.z } : null,
      car: { x: this.driver.x, z: this.driver.z },
      hoops: null,
      ball: null,
      bowl: null,
      fish: null,
      race: null,
      laser: null,
      loadout: this.overlay === "loadout" ? this.laser.loadout() : null,
      bounce: null,
      pit: null,
      whack: null,
      machine: null,
      jook: null,
      riding: this.mode === "walk" ? this.rides?.kind ?? null : null,
      auto: this.mode === "drive" && this.autopilot.on ? this.autopilot.name : null,
      driving: this.mode === "drive",
      results: this.results,
      shopFocus: this.shopFocus,
      cabinet: this.cabinet,
      foodAt: this.foodAt,
      settings: {
        quality: this.stage.quality,
        auto: this.auto,
        music: this.sound.musicOn,
        sfx: this.sound.sfxOn,
        clock: this.sky.auto,
        buzz: this.buzzOn,
        view: VIEWS[this.view]!.name,
      },
      shop: this.shopping.hud(),
      cinema: this.cinema,
      hasSave: this.hasSave && s.step > 0,
      storyDone: !step,
      touch: this.input.touch,
      pad: this.input.pad,
    };
    this.activity?.hud(h);
    // The announcer reads the big calls out as they come up.
    const call =
      h.hoops?.call ||
      h.ball?.call ||
      h.bowl?.call ||
      h.fish?.call ||
      h.race?.call ||
      h.laser?.call ||
      h.machine?.call ||
      "";
    if (call !== this.lastCall) {
      this.lastCall = call;
      const hit = call ? CALLS.find(([re]) => re.test(call)) : undefined;
      if (hit) this.sound.voice(hit[1]);
    }
    this.sound.setTrack(this.tracks());
    this.onHud(h);
  }

  /** Reach of the catalogue for the shop screen. */
  catalog() {
    return CATALOG;
  }

  dispose() {
    this.dead = true;
    this.headset.dispose();
    cancelAnimationFrame(this.raf);
    if (this.veli) {
      this.veli.video.pause();
      this.veli.video.removeAttribute("src");
      this.veli.video.load();
      this.veli.tex.dispose();
      this.veli = null;
    }
    this.persist();
    this.radio.dispose();
    this.show.stop();
    this.crew.shutdown();
    this.input.dispose();
    this.sound.dispose();
    this.stage.dispose();
  }
}
