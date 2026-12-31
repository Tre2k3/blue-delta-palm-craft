import * as THREE from "three";
import { EVERYONE } from "../assets/cast";
import type { Solid } from "../core/types";
import { rng, wrapAngle } from "../core/util";
import { nameOf } from "../play/chatter";
import { HEY_BENJI, LIGHT, talk, type Line } from "../play/smalltalk";
import { pushCircle, pushOut } from "../world/collide";
import { BEALE_STAGE, BOWL, COURT, CYPHER, FUN, HQ, LANDMARKS, MEMPHIAN, NEW_DAISY, PARK, POIS, RACE_MEET, RINK, RIVER_Z, ROAD_HALF, STREETS_X, STREETS_Z, TRUCKS, districtAt, inRoad } from "../world/map";
import type { SignalState } from "../world/streets";
import { Card } from "./card";
import { stepClear, type Moving } from "./crowd";
import { Speech } from "./speech";

/**
 * People with minds of their own. Each one gets hungry, bored, lonely, tired and tired of their
 * clothes, at their own rate, and works out for themselves what to do about it: which place in
 * town would help most, weighed against the walk, the hour, the rain, how full it is and what
 * they like. They walk there by the sidewalks, wait for the light and look both ways, stop to
 * talk to people they run into (and say goodbye), take a friend along, run for a roof when it
 * rains, tell each other what they saw, and remember Benji.
 */
type Need = "hunger" | "fun" | "social" | "rest" | "style";
const NEEDS: Need[] = ["hunger", "fun", "social", "rest", "style"];
/** How fast each need comes back, a second. */
const RATE: Record<Need, number> = { hunger: 1 / 420, fun: 1 / 300, social: 1 / 200, rest: 1 / 480, style: 1 / 620 };

export type Part = "morning" | "day" | "sunset" | "night";
/** When a place is at its best. What is not here is good whenever. */
const BEST: Record<string, Partial<Record<Part, number>>> = {
  gibsons: { morning: 2.2, night: 0.7 },
  river: { morning: 1.4, sunset: 1.7 },
  tomlee: { morning: 1.9, day: 1.2, sunset: 1.3, night: 0.3 },
  park: { morning: 1.4, day: 1.4, night: 0.3 },
  trucks: { morning: 0.5, day: 1.6, sunset: 1.2 },
  hq: { morning: 0.7, day: 1.5, night: 0.5 },
  superd: { morning: 1.3, day: 1.2, night: 0.5 },
  museum: { morning: 1.3, day: 1.4, night: 0.2 },
  stax: { day: 1.4, night: 0.5 },
  sun: { day: 1.4, night: 0.6 },
  peabody: { day: 1.4, sunset: 1.4 },
  courts: { morning: 1.4, day: 1.2, night: 0.4 },
  court: { day: 1, sunset: 1.6 },
  cornhole: { day: 1.2, sunset: 1.4, night: 0.4 },
  ballpark: { sunset: 1.4 },
  race: { morning: 0.5, sunset: 1.2, night: 1.4 },
  cypher: { morning: 0.5, sunset: 1.3, night: 1.4 },
  stage: { morning: 0.2, day: 0.6, sunset: 1.4, night: 1.7 },
  daisy: { morning: 0.1, day: 0.4, sunset: 1.3, night: 1.8 },
  memphian: { morning: 0.1, day: 0.4, sunset: 1.2, night: 1.7 },
  rink: { morning: 0.3, day: 0.8, night: 1.6 },
  bowl: { morning: 0.5, night: 1.3 },
  fun: { morning: 0.5, day: 1.1, night: 1.2 },
};
const EVERY: Record<Part, string> = { morning: "every morning", day: "every afternoon", sunset: "every evening", night: "every night" };

type P = { x: number; z: number };
type Venue = {
  id: string;
  /** How people say it: "Headed to the food trucks." */
  name: string;
  x: number;
  z: number;
  fx: number;
  fz: number;
  /** What being there does for you. */
  gives: Partial<Record<Need, number>>;
  act: "watch" | "eat" | "dance" | "cheer" | "inside";
  stay: [number, number];
  /** What someone there says about it, and someone on the way. */
  here: string;
  why: string;
  gate: number;
  path: P[];
  slots: (P & { by: Citizen | null })[];
  room: number;
};
type Way = P & { node: number; cross: "ns" | "ew" | null; tight: boolean };
export type Citizen = {
  id: number;
  card: Card;
  name: string;
  x: number;
  z: number;
  /** Metres walked, all told. */
  s: number;
  home: P;
  /** Their day: where they like to be in the morning, the afternoon, at sunset and at night. */
  routine: Record<Part, Venue>;
  need: Record<Need, number>;
  /** How much each thing matters to them. */
  likes: Record<Need, number>;
  pace: number;
  lane: number;
  mode: "go" | "wait" | "stay" | "chat" | "inside";
  goal: Venue | null;
  slot: Venue["slots"][number] | null;
  route: Way[];
  prev: P;
  node: number;
  /** Seconds left of whatever they are stood doing. */
  left: number;
  since: number;
  rethink: boolean;
  last: Venue | null;
  news: { where: string; at: number } | null;
  /** Times Benji has stopped to talk to them. */
  met: number;
  hail: number;
  hop: number;
  dodging: number;
  held: number;
  checkT: number;
  check: P;
  ghost: number;
  chatted: number;
  greeted: number;
  bark: { text: string; left: number } | null;
  with: Citizen | null;
  /** What they have in their hand: lunch, or something from the shops. */
  prop: THREE.Sprite | null;
  /** The side they last went round something. */
  side: number;
  bag: number;
};
type Chat = { a: Citizen; b: Citizen; lines: Line[]; at: number; left: number; join: Venue | null; was: [Citizen["mode"], Citizen["mode"]] };
/** What the street is like at the moment. */
export type Town = { part: Part; rain: boolean; signals: SignalState; cars: { x: number; z: number; heading: number; speed: number }[] };

const SIDE = ROAD_HALF + 1.9;
const CELL = 12;
const _a = { x: 0, z: 0 };
const _m: Moving = { x: 0, z: 0, vx: 0, vz: 0, speed: 0 };

export class Citizens {
  readonly group = new THREE.Group();
  readonly speech = new Speech(4);
  readonly all: Citizen[] = [];
  readonly venues: Venue[] = [];
  readonly chats: Chat[] = [];
  /** Counts kept for the tests: how much living has gone on. */
  readonly tally = { arrived: 0, chats: 0, ended: 0, joined: 0, crossed: 0, waited: 0, sheltered: 0 };
  private nodes: P[] = [];
  private links: { to: number; d: number; cross: "ns" | "ew" | null }[][] = [];
  private hash = new Map<number, Solid[]>();
  private rand = rng(901268);
  private time = 0;
  private lit = { ns: 0, ew: 0 };
  private hushed = 0;
  private town: Town = { part: "day", rain: false, signals: { ns: "green", ew: "red" }, cars: [] };

  constructor(private count: number, private solids: Solid[], private reach: number) {
    this.group.add(this.speech.group);
  }

  /** Everything in the city is in its place: learn the way about and start the day. */
  settle(part: Part) {
    this.town.part = part;
    for (const s of this.solids)
      for (let i = Math.floor((s.minX - 1) / CELL); i <= Math.floor((s.maxX + 1) / CELL); i++)
        for (let j = Math.floor((s.minZ - 1) / CELL); j <= Math.floor((s.maxZ + 1) / CELL); j++) {
          const k = i * 4096 + j;
          const l = this.hash.get(k);
          if (l) l.push(s);
          else this.hash.set(k, [s]);
        }
    this.streets();
    this.places();
    this.people(this.count);
  }

  // ---------------------------------------------------------------- the way about

  private near(x: number, z: number) {
    return this.hash.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? [];
  }

  private free(x: number, z: number, r: number) {
    for (const s of this.near(x, z)) if (x > s.minX - r && x < s.maxX + r && z > s.minZ - r && z < s.maxZ + r) return false;
    return true;
  }

  private open(a: P, b: P, r: number) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4);
    for (let i = 0; i <= n; i++) if (!this.free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r)) return false;
    return true;
  }

  /** Four corners at every junction, joined by the sidewalks between them and the crossings over the road. */
  private streets() {
    const nx = STREETS_X.length;
    const nz = STREETS_Z.length;
    const id = (i: number, j: number, sx: number, sz: number) => (j * nx + i) * 4 + sx + sz * 2;
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++)
        for (const sz of [0, 1]) for (const sx of [0, 1]) this.nodes[id(i, j, sx, sz)] = { x: STREETS_X[i]! + (sx ? SIDE : -SIDE), z: STREETS_Z[j]! + (sz ? SIDE : -SIDE) };
    this.links = this.nodes.map(() => []);
    const join = (a: number, b: number, cross: "ns" | "ew" | null) => {
      const p = this.nodes[a]!;
      const q = this.nodes[b]!;
      if (!this.open(p, q, 0.12)) return;
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      this.links[a]!.push({ to: b, d, cross });
      this.links[b]!.push({ to: a, d, cross });
    };
    // Outside the last streets there is no sidewalk, bar the river side of Riverside Drive.
    const inside = (i: number, sx: number) => !(i === 0 && !sx) && !(i === nx - 1 && sx);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++)
        for (const s of [0, 1]) {
          const south = j === nz - 1 && s === 1;
          if (i + 1 < nx && !south) join(id(i, j, 1, s), id(i + 1, j, 0, s), null);
          if (j + 1 < nz && inside(i, s)) join(id(i, j, s, 1), id(i, j + 1, s, 0), null);
          // Over the street that runs north-south, and over the one that runs east-west.
          if (inside(i, 0) && inside(i, 1) && !south) join(id(i, j, 0, s), id(i, j, 1, s), "ns");
          if (inside(i, s) && j < nz - 1) join(id(i, j, s, 0), id(i, j, s, 1), "ew");
        }
  }

  private closest(x: number, z: number) {
    let best = 0;
    let bd = 1e9;
    this.nodes.forEach((n, i) => {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd && this.links[i]!.length) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  /** Shortest way along the sidewalks between two corners. */
  private walk(from: number, to: number): Way[] | null {
    const dist = new Float64Array(this.nodes.length).fill(1e9);
    const back = new Int32Array(this.nodes.length).fill(-1);
    const how: ("ns" | "ew" | null)[] = [];
    const done = new Uint8Array(this.nodes.length);
    dist[from] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i]! < 1e9 && (u < 0 || dist[i]! < dist[u]!)) u = i;
      if (u < 0) return null;
      if (u === to) break;
      done[u] = 1;
      for (const l of this.links[u]!) {
        const d = dist[u]! + l.d + (l.cross ? 9 : 0);
        if (d < dist[l.to]!) {
          dist[l.to] = d;
          back[l.to] = u;
          how[l.to] = l.cross;
        }
      }
    }
    const out: Way[] = [];
    for (let i = to; i >= 0; i = back[i]!) out.push({ ...this.nodes[i]!, node: i, cross: i === from ? null : (how[i] ?? null), tight: false });
    return out.reverse();
  }

  /** A way over open ground round whatever is in it, off the road: from a corner to somebody's door. */
  private across(a: P, b: P): P[] | null {
    const C = 0.8;
    const pad = 16;
    const x0 = Math.min(a.x, b.x) - pad;
    const z0 = Math.min(a.z, b.z) - pad;
    const w = Math.ceil((Math.abs(a.x - b.x) + pad * 2) / C);
    const h = Math.ceil((Math.abs(a.z - b.z) + pad * 2) / C);
    if (w * h > 40000) return null;
    const at = (p: P) => Math.round((p.z - z0) / C) * w + Math.round((p.x - x0) / C);
    const px = (i: number) => ({ x: x0 + (i % w) * C, z: z0 + Math.floor(i / w) * C });
    const ok = new Int8Array(w * h);
    const can = (i: number) => {
      if (!ok[i]) {
        const p = px(i);
        ok[i] = this.free(p.x, p.z, 0.42) && !inRoad(p.x, p.z, 0.2) && p.z > RIVER_Z + 0.8 ? 1 : -1;
      }
      return ok[i]! > 0;
    };
    const from = at(a);
    const to = at(b);
    const back = new Int32Array(w * h).fill(-1);
    back[from] = from;
    let edge = [from];
    while (edge.length && back[to]! < 0) {
      const next: number[] = [];
      for (const i of edge) {
        const cx = i % w;
        const cz = Math.floor(i / w);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = cx + dx;
          const nz = cz + dz;
          const n = nz * w + nx;
          if (nx < 0 || nz < 0 || nx >= w || nz >= h || back[n]! >= 0 || (n !== to && !can(n))) continue;
          back[n] = i;
          next.push(n);
        }
      }
      edge = next;
    }
    if (!(back[to]! >= 0)) return null;
    const raw = [b];
    for (let i = to; i !== from; i = back[i]!) raw.push(px(i));
    raw.push(a);
    raw.reverse();
    // Pulled straight: keep only the corners it has to turn.
    const out = [raw[0]!];
    const clear = (p: P, q: P) => this.open(p, q, 0.4) && [0.25, 0.5, 0.75].every((t) => !inRoad(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t, 0.1));
    for (let i = 0; i < raw.length - 1; ) {
      let j = raw.length - 1;
      while (j > i + 1 && !clear(raw[i]!, raw[j]!)) j--;
      out.push(raw[j]!);
      i = j;
    }
    return out;
  }

  // ---------------------------------------------------------------- the places

  private places() {
    const poi = (id: string) => {
      const p = POIS.find((q) => q.id === id)!;
      return p.arrive ?? p;
    };
    const add = (id: string, name: string, at: P, look: P, act: Venue["act"], gives: Venue["gives"], stay: [number, number], why: string, here: string, room = 6) => {
      const c = { x: at.x, z: at.z };
      // Somewhere to stand, as near as there is.
      for (let d = 0, k = 0; !this.free(c.x, c.z, 0.45) && d < 9; k++) {
        if (k % 12 === 0) d += 0.7;
        c.x = at.x + Math.cos((k / 12) * Math.PI * 2) * d;
        c.z = at.z + Math.sin((k / 12) * Math.PI * 2) * d;
      }
      const corners = this.nodes
        .map((n, i) => ({ i, d: Math.hypot(n.x - c.x, n.z - c.z) }))
        .filter((n) => this.links[n.i]!.length && n.d < 130)
        .sort((p, q) => p.d - q.d)
        .slice(0, 6);
      for (const n of corners) {
        const path = this.across(this.nodes[n.i]!, c);
        if (!path) continue;
        const slots: Venue["slots"] = [];
        if (act === "inside") slots.push(...Array.from({ length: room }, () => ({ ...c, by: null })));
        else
          for (let k = 0; k < 90 && slots.length < room; k++) {
            const r = 1.5 + Math.sqrt(k) * 0.75;
            const a = k * 2.39996;
            const p = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, by: null };
            if (p.z > RIVER_Z + 1 && !inRoad(p.x, p.z, 0.6) && this.free(p.x, p.z, 0.45) && this.open(c, p, 0.35) && slots.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 1.25)) slots.push(p);
          }
        if (slots.length) this.venues.push({ id, name, ...c, fx: look.x, fz: look.z, gives, act, stay, here, why, gate: n.i, path, slots, room: slots.length });
        return;
      }
    };
    const door = (p: P, dx: number, dz: number) => ({ x: p.x + dx, z: p.z + dz });
    add("trucks", "the food trucks", { x: TRUCKS.x + 4, z: TRUCKS.z - 9 }, TRUCKS, "eat", { hunger: 1, social: 0.2 }, [22, 40], "I ain't ate since this morning. Going to the food trucks.", "Had to get me a plate. Best lunch in Memphis is right here.", 8);
    add("court", "the 901 Court", { x: COURT.cx + 13, z: COURT.cz + 2 }, { x: COURT.cx, z: COURT.cz }, "cheer", { fun: 0.8, social: 0.3 }, [20, 45], "Going to watch them hoop at the 901.", "Somebody always cooking on this court. I had to see it.", 6);
    add("hq", "the boutique", { x: HQ.doorX, z: HQ.frontZ + 1.4 }, HQ as unknown as P, "inside", { style: 1 }, [18, 34], "Going to see what K Blanco got on the racks.", "", 5);
    add("stage", "Handy Park", { x: BEALE_STAGE.x, z: BEALE_STAGE.z - 18 }, BEALE_STAGE, "dance", { fun: 0.9, social: 0.4 }, [26, 55], "Headed to Handy Park. The band is on.", "I came for the band. My feet did the rest.", 7);
    add("cypher", "the cypher", { x: CYPHER.x + 1, z: CYPHER.z + 6 }, CYPHER, "cheer", { fun: 0.9 }, [18, 36], "Going to catch them jookers in Handy Park.", "You ever see somebody float like that? I can't leave.", 5);
    add("daisy", "Tinyy's show", { x: NEW_DAISY.x - 1.3, z: NEW_DAISY.z - 3.4 }, NEW_DAISY, "inside", { fun: 1.1 }, [30, 55], "Going to see Tinyy at the New Daisy. Don't make me late.", "", 6);
    add("memphian", "the Memphian", door(MEMPHIAN, 2.6, 2), MEMPHIAN, "inside", { fun: 0.7, rest: 0.6 }, [28, 50], "Got a seat waiting at the Memphian. Blues tonight.", "", 5);
    add("bowl", "901 Bowl", { x: BOWL.doorX, z: BOWL.frontZ + 1.6 }, BOWL as unknown as P, "inside", { fun: 0.9, social: 0.4 }, [26, 48], "Got a lane at 901 Bowl. I'm feeling a strike.", "", 6);
    add("fun", "the Fun House", { x: FUN.doorX, z: FUN.frontZ - 1.6 }, FUN as unknown as P, "inside", { fun: 1 }, [26, 50], "Headed to the Fun House. Them tickets add up.", "", 8);
    add("park", "the park", { x: PARK.cx - 6, z: PARK.cz + 3 }, { x: PARK.cx, z: PARK.cz }, "watch", { rest: 1, social: 0.4 }, [26, 50], "Going to sit in the park a minute. I need some air.", "Just needed a minute in the shade.", 8);
    add("river", "the river", { x: 4, z: -192 }, { x: 4, z: -300 }, "watch", { rest: 1 }, [22, 44], "Going down to look at the river. Clears my head.", "Ain't nothing like watching this river go by.", 8);
    add("race", "the car meet", door(RACE_MEET, 6, 3), RACE_MEET, "watch", { fun: 0.6, style: 0.3 }, [16, 32], "Going to see what they brought to the car meet.", "Look at the paint on that one. That's money.", 5);
    add("tomlee", "Tom Lee Park", poi("tomlee"), { x: LANDMARKS.tomLee.x, z: RIVER_Z }, "watch", { rest: 0.9, fun: 0.2 }, [22, 40], "Headed to Tom Lee Park to stretch my legs.", "I come here to think. Best view in the city.", 6);
    add("museum", "the Civil Rights Museum", poi("museum"), { x: LANDMARKS.lorraine.x, z: LANDMARKS.lorraine.z }, "watch", { rest: 0.7 }, [18, 32], "Going by the Lorraine. I like to stop and remember.", "I bring everybody here who comes to visit.", 5);
    add("ballpark", "the ballpark", poi("ballpark"), LANDMARKS.ballpark, "cheer", { fun: 0.6, hunger: 0.4 }, [16, 30], "Going by the ballpark. A hot dog is calling me.", "Smell that? That's a ballpark hot dog.", 5);
    add("rink", "the Crystal Palace", { x: RINK.doorX, z: RINK.frontZ - 1.6 }, RINK as unknown as P, "inside", { fun: 1, social: 0.4 }, [28, 50], "It's skate night at the Crystal Palace.", "", 8);
    for (const [id, name, why, here, act, gives] of [
      ["sun", "Sun Studio", "Going past Sun Studio. Everybody need to see it once.", "Elvis, Johnny Cash, B.B. All in that one little room.", "watch", { rest: 0.4, fun: 0.4 }],
      ["stax", "Stax", "Headed to Stax. That's the real soul museum.", "Soulsville. That sound came from right here.", "watch", { fun: 0.6 }],
      ["peabody", "the Peabody", "Going to catch the ducks at the Peabody.", "I came for the ducks. Don't laugh.", "watch", { rest: 0.5, style: 0.4 }],
      ["cornhole", "the cornhole lawn", "Going to watch Mr. Willie take somebody's money at cornhole.", "Mr. Willie ain't missed yet.", "cheer", { fun: 0.7, social: 0.4 }],
      ["courts", "the tennis courts", "Going by the courts on Park Avenue.", "Coach Renee is running them ragged.", "watch", { fun: 0.6 }],
      ["superd", "Super D", "Got to run by Super D for Mama.", "In and out. That's what I said an hour ago.", "watch", { hunger: 0.3, style: 0.4 }],
      ["bigstar", "Big Star", "Going to Big Star before they run out of the good greens.", "Smokehouse had me in there an hour.", "watch", { hunger: 0.5 }],
      ["seessels", "Seessel's", "Running up to Seessel's for a caramel cake.", "They carried it to the car for me. That's service.", "watch", { hunger: 0.4, style: 0.2 }],
      ["gibsons", "Gibson's", "Going to Gibson's. The hot light is on.", "One donut. Alright, two.", "eat", { hunger: 1 }],
      ["fourway", "the Four Way", "Headed to the Four Way before the greens run out.", "Get the catfish. Don't argue with me, get the catfish.", "eat", { hunger: 1 }],
      ["churchpark", "Church Park", "Going to sit in Church Park a while.", "Mr. Church built this for us in 1899. Think about that.", "watch", { rest: 0.9, social: 0.3 }],
      ["clayborn", "Clayborn Temple", "Stopping by Clayborn Temple. My granddaddy marched from there.", "I Am a Man. Four words. Still true.", "watch", { rest: 0.6 }],
      ["crosstown", "Crosstown", "Going up to Crosstown. Something's always going on.", "I remember when this was all boarded up. Look at it now.", "watch", { fun: 0.6, style: 0.4 }],
      ["shoe", "the big shoe", "Meeting somebody by the big shoe on Lamar.", "Meet me at the shoe. Everybody knows where that is.", "watch", { social: 0.5, fun: 0.2 }],
    ] as const) {
      const p = POIS.find((q) => q.id === id);
      if (p) add(id, name, p.arrive ?? p, p, act, gives, [16, 32], why, here, 5);
    }
  }

  // ---------------------------------------------------------------- the people

  private people(count: number) {
    const r = this.rand;
    const used = this.nodes.map((_, i) => i).filter((i) => this.links[i]!.length > 1);
    for (let i = 0; i < count; i++) {
      // Most of them downtown, where the game is; the rest anywhere on the grid.
      const busy = r() < 0.7;
      const from = used.filter((n) => !busy || (this.nodes[n]!.x > -250 && this.nodes[n]!.x < 260 && this.nodes[n]!.z < 250));
      const node = from[Math.floor(r() * from.length)]!;
      const p = this.nodes[node]!;
      const kind = EVERYONE[i % EVERYONE.length]!;
      const card = new Card(kind.art, kind.height);
      this.group.add(card.group);
      const some = () => Object.fromEntries(NEEDS.map((n) => [n, r()])) as Record<Need, number>;
      const likes = some();
      for (const n of NEEDS) likes[n] = 0.55 + likes[n] * 0.9;
      const c: Citizen = { id: i, card, name: nameOf(`w${i}`, card.face.includes("female")), x: p.x, z: p.z, s: 0, home: { ...p }, routine: this.routine(p), need: some(), likes, pace: 1.15 + r() * 0.5, lane: 0.3 + r() * 0.75, mode: "stay", goal: null, slot: null, route: [], prev: { ...p }, node, left: 0, since: 0, rethink: false, last: null, news: null, met: 0, hail: 0, hop: 0, dodging: 0, held: 0, checkT: 0, check: { ...p }, ghost: 0, chatted: -r() * 60, greeted: -99, bark: null, with: null, prop: null, side: 1, bag: 0 };
      this.all.push(c);
      this.decide(c);
      // The day is already under way: they are somewhere along the road, or there.
      let skip = Math.floor(r() * (c.route.length + 1));
      while (skip-- > 0 && c.route.length > 1) {
        const w = c.route.shift()!;
        c.prev = w;
        c.x = w.x;
        c.z = w.z;
        if (w.node >= 0) c.node = w.node;
      }
      // And spread out between one corner and the next.
      const w = c.route[0];
      if (w && !w.cross) {
        const t = r();
        c.x += (w.x - c.x) * t;
        c.z += (w.z - c.z) * t;
      }
    }
  }

  /** A day of their own, out of the places that are good at each hour and not too far from home. */
  private routine(home: P) {
    const pick = (part: Part) => {
      let best = this.venues[0]!;
      let most = -9;
      for (const v of this.venues) {
        const w = (BEST[v.id]?.[part] ?? 1) + this.rand() * 1.1 - (Math.abs(v.x - home.x) + Math.abs(v.z - home.z)) / 260;
        if (w > most) {
          most = w;
          best = v;
        }
      }
      return best;
    };
    return { morning: pick("morning"), day: pick("day"), sunset: pick("sunset"), night: pick("night") };
  }

  /** What would do them the most good, given everything. */
  private worth(c: Citizen, v: Venue) {
    if (v === c.last || !v.slots.some((s) => !s.by)) return -1;
    const { part, rain } = this.town;
    let good = 0;
    for (const n of NEEDS) good += (v.gives[n] ?? 0) * c.need[n] ** 1.5 * c.likes[n];
    good *= BEST[v.id]?.[part] ?? 1;
    // A habit is a habit.
    if (c.routine[part] === v) good += 0.45;
    if (rain) good *= v.act === "inside" ? 2.2 : 0.35;
    if (c.news && this.time - c.news.at < 90 && c.news.where === v.name) good += 0.5;
    const from = c.x;
    const d = Math.abs(v.x - from) + Math.abs(v.z - c.z);
    // Nobody lives their whole life on one corner, but they do not cross the city for a sandwich.
    const roots = Math.abs(v.x - c.home.x) + Math.abs(v.z - c.home.z);
    return good - d / 260 - Math.max(0, roots - 260) / 420 - (1 - v.slots.filter((s) => !s.by).length / v.room) * 0.15;
  }

  private decide(c: Citizen) {
    c.rethink = false;
    let best: Venue | null = null;
    // Not worth moving for less than this: they take a turn round the neighbourhood instead.
    let most = 0.08;
    for (const v of this.venues) {
      const w = this.worth(c, v) + this.rand() * 0.12;
      if (w > most) {
        most = w;
        best = v;
      }
    }
    if (best && this.head(c, best)) return;
    // Nothing they need: a turn round the neighbourhood.
    for (let k = 0; k < 12; k++) {
      const n = Math.floor(this.rand() * this.nodes.length);
      const p = this.nodes[n]!;
      if (n === c.node || !this.links[n]!.length || Math.hypot(p.x - c.home.x, p.z - c.home.z) > 190) continue;
      const way = this.walk(c.node, n);
      if (!way) continue;
      this.vacate(c);
      c.goal = null;
      c.route = [...this.out(c), ...way];
      c.mode = "go";
      return;
    }
    // Nowhere at all: they stand a moment, and whatever they were off to is off.
    this.vacate(c);
    c.goal = null;
    c.route = [];
    c.mode = "stay";
    c.left = 6;
  }

  /** The way back to the corner from wherever they are stood. */
  private out(c: Citizen): Way[] {
    const v = c.last;
    if (!v || c.node !== v.gate || Math.hypot(v.x - c.x, v.z - c.z) > 9) return [];
    return v.path
      .slice(1)
      .reverse()
      .map((p) => ({ ...p, node: -1, cross: null, tight: true }));
  }

  private vacate(c: Citizen) {
    if (c.slot) c.slot.by = null;
    c.slot = null;
  }

  /** Off to a place: claims a spot there and works out the way. */
  private head(c: Citizen, v: Venue) {
    const slot = v.slots.find((s) => !s.by);
    if (!slot) return false;
    const way = this.walk(c.node, v.gate);
    if (!way) return false;
    this.vacate(c);
    slot.by = c;
    c.slot = slot;
    c.goal = v;
    c.route = [...this.out(c), ...way, ...v.path.slice(1).map((p) => ({ ...p, node: -1, cross: null, tight: true })), ...(v.act === "inside" ? [] : [{ x: slot.x, z: slot.z, node: -1, cross: null, tight: true }])];
    c.mode = "go";
    c.prev = { x: c.x, z: c.z };
    return true;
  }

  private arrive(c: Citizen) {
    const v = c.goal;
    if (!v) {
      c.mode = "stay";
      c.left = 2 + this.rand() * 5;
      return;
    }
    this.tally.arrived++;
    if (v.act === "inside" && this.town.rain) this.tally.sheltered++;
    c.node = v.gate;
    c.mode = v.act === "inside" ? "inside" : "stay";
    c.left = (v.stay[0] + this.rand() * (v.stay[1] - v.stay[0])) * 1.7;
    c.since = 0;
    c.last = v;
    // They come out of the shops with something, and carry it a good while.
    if (v.gives.style && v.gives.style >= 0.4 && v.act !== "cheer") c.bag = this.time + 240;
  }

  // ---------------------------------------------------------------- one another

  private meet(a: Citizen, b: Citizen) {
    const can = (c: Citizen) => (c.mode === "go" || (c.mode === "stay" && c.goal)) && c.hail <= 0 && c.dodging <= 0 && !c.route[0]?.cross && this.time - c.chatted > 55 && c.need.social > 0.3 && !inRoad(c.x, c.z, 0);
    if (!can(a) || !can(b)) return;
    const [one, two] = a.need.social > b.need.social ? [a, b] : [b, a];
    // Would the other one rather come along?
    const v = one.mode === "go" ? one.goal : null;
    const mine = two.goal && two.mode === "go" ? this.worth(two, two.goal) : 0;
    const join = v && v !== two.goal && v.slots.some((s) => !s.by) && this.worth(two, v) + two.likes.social * 0.25 > mine ? v : null;
    const news = one.news && !two.news && this.time - one.news.at < 240 ? one.news : null;
    const to = (c: Citizen) => (c.goal ? c.goal.name : "nowhere special");
    this.chats.push({ a: one, b: two, lines: talk(this.rand, [one.name, two.name], [to(one), to(two)], { last: one.last?.name ?? "", news: news?.where ?? "", rain: this.town.rain, join: !!join }), at: 0, left: 2.2, join, was: [one.mode, two.mode] });
    if (news) two.news = news;
    one.mode = two.mode = "chat";
    this.tally.chats++;
  }

  private converse(k: Chat, dt: number) {
    // Benji has one of them: the other waits.
    if (k.a.hail > 0 || k.b.hail > 0) return true;
    const far = Math.hypot(k.a.x - k.b.x, k.a.z - k.b.z) > 4.5;
    k.left -= dt;
    if (k.left <= 0) {
      k.at++;
      const l = k.lines[k.at];
      if (l) k.left = 1.5 + l.text.length * 0.035;
    }
    if (k.at < k.lines.length && !far) return true;
    // That was goodbye. Each gets back to what they were doing, or they go on together.
    this.tally.ended++;
    [k.a, k.b].forEach((c, i) => {
      c.mode = k.was[i]!;
      c.chatted = this.time;
      c.need.social = 0;
      c.held = 0;
    });
    if (k.join && !far) {
      k.b.with = k.a;
      k.b.rethink = true;
      if (k.b.mode === "stay") k.b.left = 0;
    }
    return false;
  }

  // ---------------------------------------------------------------- Benji

  /** He stops them: they hear him out for this long. */
  hail(c: Citizen, seconds: number) {
    if (c.hail <= 0) c.met++;
    c.hail = seconds;
  }

  /** That was goodbye: on their way again. */
  part(c: Citizen) {
    c.hail = Math.min(c.hail, 1.6);
    c.greeted = this.time;
    c.held = -6;
  }

  /** What this one is up to and what they know, for when Benji asks. */
  about(c: Citizen) {
    const v = c.goal;
    const there = c.last === v && v && c.mode !== "go";
    const usual = !!v && c.routine[this.town.part] === v;
    const plan = usual && c.met > 1 ? `You know me. I'm at ${v.name} ${EVERY[this.town.part]}.` : !v ? "Just out walking. Got nowhere to be and all day to get there." : there ? v.here || v.why : v.why;
    const news = c.news && this.time - c.news.at < 300 ? `You hear it over by ${c.news.where}? It was live.` : "";
    const bye = there ? "Alright, I'm going to get back to it. Be easy, Benji." : v ? `Alright, let me get to ${v.name}. See you around, Benji.` : "Alright, let me finish my walk. Be easy, Benji.";
    return { plan, news, bye, met: c.met };
  }

  /** Something worth seeing happened: whoever is near jumps, and remembers it. */
  cheer(x: number, z: number, r: number, seconds: number) {
    const where = [...this.venues].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    const name = where && Math.hypot(where.x - x, where.z - z) < 45 ? where.name : districtAt(x, z);
    for (const c of this.all) {
      if (c.mode === "inside" || Math.hypot(c.x - x, c.z - z) > r) continue;
      if (c.mode === "stay") c.hop = seconds;
      c.news = { where: name, at: this.time };
    }
  }

  // ---------------------------------------------------------------- the clock

  /** Whoever is out in the road, so the traffic can wait for them. */
  onRoad(near: P, r: number) {
    return this.all.filter((c) => c.mode === "go" && c.route[0]?.cross && inRoad(c.x, c.z, 0.2) && Math.hypot(c.x - near.x, c.z - near.z) < r).map((c) => ({ x: c.x, z: c.z, radius: 0.5, speed: 0 }));
  }

  /** The light is with them, there is time to get over, and nothing is about to come through. */
  private mayCross(c: Citizen, w: Way, car: Moving | null) {
    const axis = w.cross!;
    if (this.town.signals[axis] !== "red" || this.lit[axis] > 3.4) return false;
    const mx = (c.x + w.x) / 2;
    const mz = (c.z + w.z) / 2;
    const coming = (x: number, z: number, vx: number, vz: number) => {
      const dx = mx - x;
      const dz = mz - z;
      const d = Math.hypot(dx, dz);
      return d < 5 || (d < 22 && (dx * vx + dz * vz) / d > 2);
    };
    if (car && car.speed > 1 && coming(car.x, car.z, car.vx, car.vz)) return false;
    return !this.town.cars.some((k) => k.speed > 0.6 && coming(k.x, k.z, Math.sin(k.heading) * k.speed, Math.cos(k.heading) * k.speed));
  }

  update(dt: number, camera: THREE.Vector3, tint: THREE.Color, player: P, car: Moving | null, town: Town) {
    this.time += dt;
    for (const axis of ["ns", "ew"] as const) this.lit[axis] = town.signals[axis] === "red" ? this.lit[axis] + dt : 0;
    // The weather turning, or the evening coming on, changes everybody's plans.
    const turned = town.rain !== this.town.rain || town.part !== this.town.part;
    this.town = town;
    if (turned) for (const c of this.all) if (c.mode !== "inside" && this.rand() < 0.75) c.rethink = true;
    this.hushed -= dt;

    for (let i = this.chats.length - 1; i >= 0; i--) if (!this.converse(this.chats[i]!, dt)) this.chats.splice(i, 1);

    for (const c of this.all) {
      this.live(c, dt, player, car);
      this.draw(c, dt, camera, tint, player);
    }

    // Two people coming face to face.
    for (let i = 0; i < this.all.length; i++)
      for (let j = i + 1; j < this.all.length; j++) {
        const a = this.all[i]!;
        const b = this.all[j]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4 || a.mode === "inside" || b.mode === "inside") continue;
        const d = Math.hypot(dx, dz) || 0.01;
        const gap = a.mode === "chat" && b.mode === "chat" ? 1.05 : 0.62;
        if (d < gap) {
          const push = Math.min(gap - d, dt * 0.9) / 2;
          if (a.mode !== "stay") this.nudge(a, (-dx / d) * push, (-dz / d) * push);
          if (b.mode !== "stay") this.nudge(b, (dx / d) * push, (dz / d) * push);
        }
        this.meet(a, b);
      }

    this.speak(player);
  }

  private nudge(c: Citizen, dx: number, dz: number) {
    if (!this.free(c.x + dx, c.z + dz, 0.2)) return;
    c.x += dx;
    c.z += dz;
  }

  private live(c: Citizen, dt: number, player: P, car: Moving | null) {
    for (const n of NEEDS) c.need[n] = Math.min(1, c.need[n] + RATE[n] * c.likes[n] * dt);
    if (c.bark && (c.bark.left -= dt) <= 0) c.bark = null;
    c.card.speed = 0;
    if (c.mode === "inside") {
      this.enjoy(c, dt);
      return;
    }
    const pd = Math.hypot(player.x - c.x, player.z - c.z);
    // Nobody gets run over: out of the way first, everything else after.
    if (car && car.speed > 2.5 && stepClear(c, car, dt)) {
      c.dodging = 0.8;
      c.hop = Math.max(c.hop, 0.5);
      pushOut(c, 0.28, this.near(c.x, c.z));
    }
    // Out on a crossing and something is turning in: a quick step out of its way.
    if (c.mode === "go" && c.route[0]?.cross)
      for (const k of this.town.cars) {
        if (k.speed < 2 || Math.abs(k.x - c.x) > 8 || Math.abs(k.z - c.z) > 8) continue;
        _m.x = k.x;
        _m.z = k.z;
        _m.vx = Math.sin(k.heading) * k.speed;
        _m.vz = Math.cos(k.heading) * k.speed;
        _m.speed = k.speed;
        stepClear(c, _m, dt);
      }
    c.dodging = Math.max(0, c.dodging - dt);
    c.hail = pd < 5 ? Math.max(0, c.hail - dt) : 0;
    if (c.hail > 0 || c.dodging > 0.4) return;
    if (c.mode === "chat") return;
    if (c.mode === "stay") {
      const off = c.slot ? Math.hypot(c.slot.x - c.x, c.slot.z - c.z) : 0;
      if (off > 0.35 && c.slot) this.step(c, c.slot, dt, player, true, c.pace);
      this.enjoy(c, dt);
      return;
    }
    const w = c.route[0];
    if (!w) return this.arrive(c);
    if (c.mode === "wait") {
      if (this.mayCross(c, w, car)) {
        c.mode = "go";
        this.tally.crossed++;
      }
      return;
    }
    // Keeping to the right, so two people coming opposite ways pass.
    _a.x = w.x;
    _a.z = w.z;
    if (!w.tight) {
      const dx = w.x - c.prev.x;
      const dz = w.z - c.prev.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.5) {
        _a.x -= (dz / d) * (c.lane - 0.4);
        _a.z += (dx / d) * (c.lane - 0.4);
      }
    }
    const left = Math.hypot(_a.x - c.x, _a.z - c.z);
    if (left < 0.3) {
      c.prev = c.route.shift()!;
      if (w.node >= 0) {
        c.node = w.node;
        if (c.rethink) {
          const pal = c.with;
          c.with = null;
          c.last = null;
          if (pal?.goal && pal.mode !== "inside" && this.head(c, pal.goal)) this.tally.joined++;
          else this.decide(c);
          return;
        }
      }
      if (c.route[0]?.cross) {
        c.mode = "wait";
        this.tally.waited++;
        c.since = 0;
      }
      return;
    }
    // Quicker over the road, and quicker still in the rain.
    const pace = c.pace * (w.cross ? 1.75 : 1) * (this.town.rain ? 1.4 : 1);
    this.step(c, _a, dt, player, w.tight, pace);
  }

  private step(c: Citizen, to: P, dt: number, player: P, tight: boolean, pace: number) {
    let dx = to.x - c.x;
    let dz = to.z - c.z;
    const d = Math.hypot(dx, dz) || 1;
    // A tree or a lamp post up ahead: they bear off to whichever side is open, and stay on it.
    if (d > 0.5 && this.near(c.x, c.z).length) {
      const way = Math.atan2(dx, dz);
      const over = !!c.route[0]?.cross;
      const open = (a: number) =>
        [0.35, 0.8].every((r) => {
          const x = c.x + Math.sin(a) * Math.min(r, d);
          const z = c.z + Math.cos(a) * Math.min(r, d);
          return this.free(x, z, 0.24) && (over || !inRoad(x, z, 0));
        });
      if (!open(way)) {
        const turn = [0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.75, -1.75].map((a) => a * c.side).find((a) => open(way + a));
        if (turn !== undefined) {
          c.side = Math.sign(turn);
          dx = Math.sin(way + turn) * d;
          dz = Math.cos(way + turn) * d;
        }
      }
    }
    // Benji stood in the way: they pull up, give him a moment, then go round.
    const px = player.x - c.x;
    const pz = player.z - c.z;
    const pd = Math.hypot(px, pz);
    const ahead = pd < 1.7 && (px * dx + pz * dz) / (d * (pd || 1)) > 0.2;
    c.held = ahead ? c.held + dt : c.held < 0 ? Math.min(0, c.held + dt) : Math.max(0, c.held - dt * 0.5);
    if (c.held > 0 && c.held < 2.6 && ahead) return;
    const go = Math.min(d, pace * dt);
    const bx = c.x;
    const bz = c.z;
    c.x += (dx / d) * go;
    c.z += (dz / d) * go;
    c.ghost = Math.max(0, c.ghost - dt);
    if (c.ghost <= 0) {
      if (pushCircle(c, 0.3, player.x, player.z, 0.45)) {
        // Round him, not into him.
        c.x += (-dz / d) * go * 0.8;
        c.z += (dx / d) * go * 0.8;
      }
      pushOut(c, tight ? 0.28 : 0.16, this.near(c.x, c.z));
    }
    const moved = Math.hypot(c.x - bx, c.z - bz);
    c.s += moved;
    c.card.speed = dt > 0 ? moved / dt : 0;
    if (moved > 1e-4) c.card.heading += wrapAngle(Math.atan2(c.x - bx, c.z - bz) - c.card.heading) * Math.min(1, dt * 9);
    c.checkT += dt;
    if (c.checkT > 2.5) {
      if (Math.hypot(c.x - c.check.x, c.z - c.check.z) < 0.5) c.ghost = 2.5;
      c.checkT = 0;
      c.check.x = c.x;
      c.check.z = c.z;
    }
  }

  /** Being somewhere does them good, until it stops doing them good. */
  private enjoy(c: Citizen, dt: number) {
    c.left -= dt;
    c.since += dt;
    const v = c.goal;
    if (v) for (const n of NEEDS) c.need[n] = Math.max(0, c.need[n] - ((v.gives[n] ?? 0) / (v.stay[0] * 1.7)) * dt);
    // Out in the rain, or called away by a friend: sooner than they meant to.
    if (c.rethink && c.mode === "stay" && c.left > 3) c.left = 1 + this.rand() * 2;
    if (c.left > 0) return;
    const pal = c.with;
    c.with = null;
    if (pal?.goal && pal.mode !== "inside" && this.head(c, pal.goal)) this.tally.joined++;
    else this.decide(c);
  }

  private draw(c: Citizen, dt: number, camera: THREE.Vector3, tint: THREE.Color, player: P) {
    const k = c.card;
    const seen = c.mode !== "inside" && Math.abs(c.x - camera.x) + Math.abs(c.z - camera.z) < this.reach;
    k.visible = seen;
    if (!seen) {
      k.group.visible = false;
      return;
    }
    let face: number | null = null;
    k.groove = -1;
    k.pose = null;
    let lift = 0;
    const look = (p: P) => (face = Math.atan2(p.x - c.x, p.z - c.z));
    const pd = Math.hypot(player.x - c.x, player.z - c.z);
    if (c.hail > 0) look(player);
    else if (c.mode === "chat") {
      const talkers = this.chats.find((q) => q.a === c || q.b === c);
      if (talkers) {
        look(talkers.a === c ? talkers.b : talkers.a);
        if (talkers.lines[talkers.at]?.by === (talkers.a === c ? 0 : 1)) lift = Math.abs(Math.sin(this.time * 5.2)) * 0.018;
      }
    } else if (c.mode === "wait" && c.route[0]) look(c.route[0]);
    else if (c.mode === "stay" && k.speed === 0) {
      const v = c.goal;
      if (pd < 1.6) look(player);
      else if (v) look({ x: v.fx, z: v.fz });
      if (v?.act === "dance") k.groove = this.time + c.id;
      if (v?.act === "cheer" && Math.sin(this.time * 0.55 + c.id * 3) > 0.7) {
        lift = Math.abs(Math.sin((this.time + c.id) * 8)) * 0.15;
        if (k.has("cheer")) k.pose = "cheer";
      }
    } else if (c.held > 0.15 && k.speed === 0) look(player);
    if (face !== null) k.heading += wrapAngle(face - k.heading) * Math.min(1, dt * 7);
    if (c.hop > 0) {
      c.hop = Math.max(0, c.hop - dt);
      lift = Math.abs(Math.sin((c.hop + c.id) * 10)) * 0.22;
      if (c.mode === "stay" && k.has("cheer")) k.pose = "cheer";
    }
    k.lift = lift;
    k.place(c.x, c.z);
    k.update(dt, camera, tint);
    this.carry(c, camera, tint);
  }

  private carry(c: Citizen, camera: THREE.Vector3, tint: THREE.Color) {
    const eating = c.mode === "stay" && c.goal?.act === "eat" && c.card.speed === 0 && c.hop <= 0;
    const what = eating ? "food" : c.bag > this.time && c.mode !== "stay" ? "bag" : null;
    if (!what) {
      if (c.prop) c.prop.visible = false;
      return;
    }
    if (!c.prop) {
      c.prop = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.4 }));
      this.group.add(c.prop);
    }
    const g = c.card.group.position;
    const dx = camera.x - g.x;
    const dz = camera.z - g.z;
    const d = Math.hypot(dx, dz) || 1;
    // Seen from behind, whatever is held in front of them is out of sight.
    const front = Math.cos(c.card.heading - Math.atan2(dx, dz));
    c.prop.visible = what === "bag" || front > -0.2;
    const m = c.prop.material;
    m.map = picture(what);
    m.color.copy(tint);
    const side = what === "bag" ? 0.3 : 0.04;
    const bite = what === "food" ? Math.max(0, Math.sin(this.time * 1.4 + c.id)) ** 6 * 0.22 : Math.sin(c.s * 4.2) * 0.012;
    c.prop.scale.setScalar(what === "bag" ? 0.4 : 0.3);
    c.prop.position.set(g.x + (dx / d) * 0.14 + (dz / d) * side, g.y + c.card.height * (what === "bag" ? 0.3 : 0.5) + bite, g.z + (dz / d) * 0.14 - (dx / d) * side);
  }

  /** Words over the street, close enough to him to be read. */
  private speak(player: P) {
    const near = (c: Citizen, r: number) => c.card.visible && Math.hypot(c.x - player.x, c.z - player.z) < r;
    this.speech.begin();
    const over = (c: Citizen, text: string) => {
      const g = c.card.group.position;
      this.speech.show(text, g.x, g.y + c.card.height + 0.12, g.z);
    };
    for (const k of this.chats) {
      if (k.a.hail > 0 || k.b.hail > 0 || !near(k.a, 15)) continue;
      const l = k.lines[k.at];
      if (l && k.left > 0.15) over(l.by ? k.b : k.a, l.text);
    }
    // Now and then somebody who knows him calls out, or somebody at the kerb has had enough.
    if (this.hushed <= 0)
      for (const c of this.all) {
        if (c.hail > 0 || c.mode === "chat" || !near(c, 5.5) || this.time - c.greeted < 110) continue;
        const text = c.met > 0 || c.news ? HEY_BENJI[c.id % HEY_BENJI.length]! : c.mode === "wait" ? LIGHT[c.id % LIGHT.length]! : "";
        if (!text) continue;
        c.greeted = this.time;
        c.bark = { text, left: 2.6 };
        this.hushed = 9;
        break;
      }
    for (const c of this.all) if (c.bark && c.hail <= 0 && near(c, 15)) over(c, c.bark.text);
    this.speech.end();
  }

  /** How everybody is getting on, for the tests. */
  audit() {
    return this.all.map((c) => ({
      name: c.name,
      mode: c.mode,
      goal: c.goal?.id ?? "",
      x: Math.round(c.x * 10) / 10,
      z: Math.round(c.z * 10) / 10,
      s: c.s,
      road: c.mode !== "inside" && inRoad(c.x, c.z, -0.4) && !c.route[0]?.cross,
      stuck: c.mode !== "inside" && !this.free(c.x, c.z, 0),
    }));
  }
}

const pictures = new Map<string, THREE.Texture>();
/** A tray of wings, and a shopping bag, drawn in the outline everything else has. */
function picture(what: "food" | "bag") {
  let t = pictures.get(what);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.lineWidth = 6;
  g.lineJoin = g.lineCap = "round";
  g.strokeStyle = "#15110f";
  const shape = (fill: string, draw: () => void) => {
    g.fillStyle = fill;
    g.beginPath();
    draw();
    g.fill();
    g.stroke();
  };
  if (what === "food") {
    for (const [x, y, r] of [[40, 58, 17], [66, 50, 19], [90, 60, 16]] as const) shape("#b8581c", () => g.ellipse(x, y, r, r * 0.8, 0.3, 0, Math.PI * 2));
    shape("#f4efe2", () => {
      g.moveTo(12, 66);
      g.lineTo(116, 66);
      g.lineTo(100, 104);
      g.lineTo(28, 104);
      g.closePath();
    });
    g.fillStyle = "#d8362a";
    for (let i = 0; i < 4; i++) g.fillRect(32 + i * 18, 72, 9, 26);
  } else {
    g.beginPath();
    g.arc(64, 40, 18, Math.PI, 0);
    g.stroke();
    shape("#17171b", () => g.roundRect(22, 40, 84, 82, 6));
    g.fillStyle = "#39ff14";
    g.font = '400 58px "Bebas Neue", Impact, sans-serif';
    g.textAlign = "center";
    g.fillText("SR", 64, 101);
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  pictures.set(what, t);
  return t;
}
