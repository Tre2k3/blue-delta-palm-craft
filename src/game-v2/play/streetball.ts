import * as THREE from "three";
import { Card } from "../actors/card";
import { BALLERS, BENJI_HEIGHT } from "../assets/cast";
import type { Hoop, HudState } from "../core/types";
import { clamp, damp, lerp } from "../core/util";
import type { Activity, Game } from "../game";
import { basketballTex } from "../gfx/tex";
import { CURB } from "../world/map";
import type { CourtShape } from "./hoops";
import { POINTS, REGULARS, benjiRatings, overall, sharper, type Ratings } from "./ratings";

const G = 9.81;
const R = 0.12;
const TUBE = 0.02;
const FLOOR = CURB;
const ARC = 6;
/** First side to this many, by twos and threes. */
export const TARGET = 15;
const CLOCK = 14;
/** Where in the meter the ball is meant to leave his hand, and how long the whole meter takes. */
const SWEET = 0.8;
const JUMPER = 0.78;
const LAYUP = 0.62;
const MOVE_TIME = 0.32;
/** How close two bodies get. */
const BODY = 0.4;

type Phase = "check" | "live" | "pass" | "air" | "loose" | "dead" | "over";
type Shot = "jumper" | "fade" | "layup" | "dunk";
type MoveKind = "cross" | "legs" | "back" | "hesi" | "step";
type Stats = { pts: number; fgm: number; fga: number; tpm: number; reb: number; ast: number; stl: number; blk: number };

type Player = {
  id: number;
  team: 0 | 1;
  name: string;
  human: boolean;
  card: Card;
  h: number;
  r: Ratings;
  x: number;
  z: number;
  vx: number;
  vz: number;
  face: number;
  /** 1 fresh, 0 spent. */
  gas: number;
  sprint: boolean;
  /** A leap: what for, how far in, how long and how high. */
  leap: { why: "" | "shot" | "block" | "board" | "fake"; t: number; dur: number; high: number };
  shot: { kind: "" | Shot; t: number; release: number; e: number; fx: number; fz: number; tx: number; tz: number; contact: boolean; done: boolean };
  move: { kind: "" | MoveKind; t: number; from: 1 | -1 };
  side: 1 | -1;
  bounce: number;
  /** Off his feet, or off balance, for this long; `floored` when he actually sat down. */
  stumble: number;
  floored: boolean;
  reach: number;
  reachCool: number;
  row: number;
  /** Seconds since he caught a pass, and since his last move; how many moves in a row. */
  caught: number;
  combo: number;
  sinceMove: number;
  /** Where he has been, for a defender who is always a beat behind. */
  past: { x: number; z: number }[];
  ai: { think: number; tx: number; tz: number; run: boolean; wait: number; plan: "" | "drive" | "shoot" | "probe"; charge: number };
  s: Stats;
};

const blank = (): Stats => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, reb: 0, ast: 0, stl: 0, blk: 0 });

export type BallHud = {
  size: 1 | 2;
  us: number;
  them: number;
  to: number;
  names: [string, string];
  /** 0 our ball, 1 theirs, -1 nobody's. */
  poss: -1 | 0 | 1;
  clock: number;
  gas: number;
  call: string;
  /** What the last shot was: the timing, the look, and how it should read. */
  grade: { timing: string; look: string; tone: string } | null;
  clear: boolean;
  takeover: boolean;
  ovr: number;
  line: string;
  /** What the buttons do this second. */
  acts: { shoot: string; pass: string };
};

/**
 * Live streetball on the half court, one-on-one or two-on-two, to fifteen by twos and threes.
 *
 * Everybody moves at once. The man on the ball is guarded, bodied and reached at; a shot is good
 * or bad by when it leaves the hand, how close the nearest hand is, how far out it is, how tired
 * he is and how good he is at it. What the ball does after that is physics: the rim and the glass
 * decide, and whoever gets to the rebound has it. A board or a steal has to go back past the arc.
 */
export class Streetball implements Activity {
  hints: [string, string][] = [
    ["W A S D", "Move"],
    ["Shift", "Sprint"],
    ["F", "Dribble move (with a direction)"],
    ["Hold Space", "Shoot: let go in the green"],
    ["Tap Space", "Pump fake"],
    ["Space on the move", "Layup or dunk"],
    ["E", "Pass  ·  on D: steal"],
    ["Space on D", "Contest, block, rebound"],
    ["Q", "Leave"],
  ];
  size: 1 | 2 = 1;
  private court!: CourtShape;
  private hoop!: Hoop;
  private net!: THREE.Mesh;
  private group = new THREE.Group();
  private ball: THREE.Mesh;
  private ballMat: THREE.MeshStandardMaterial;
  private rings: THREE.Mesh[] = [];
  private gasRing: THREE.Mesh;
  private meter = new THREE.Group();
  private meterFill: THREE.Mesh;
  private meterGreen: THREE.Mesh;
  private meterFillMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthTest: false, transparent: true });
  private trail: THREE.Line;
  private trailPos = new Float32Array(26 * 3);
  private cards: Card[] = [];
  private men: Player[] = [];
  private me!: Player;

  private phase: Phase = "check";
  private t = 0;
  private holder: Player | null = null;
  private poss: 0 | 1 = 0;
  private cleared = true;
  private clock = CLOCK;
  private score: [number, number] = [0, 0];
  /** The ball when nobody has it. */
  private p = new THREE.Vector3();
  private v = new THREE.Vector3();
  private spin = 0;
  private lastRim = 0;
  private flight = { by: null as Player | null, pts: 2, scored: false, touched: false, rim: false, glass: false, blocked: false, kind: "jumper" as Shot };
  private passing = { from: null as Player | null, to: null as Player | null, t: 0, dur: 1, sx: 0, sy: 0, sz: 0 };
  private lastPass = { from: null as Player | null, to: null as Player | null, at: -9 };
  private netKick = 0;
  private reaches = 0;
  private takeover = 0;
  private armed = false;
  private pressAt = 0;
  private call = "";
  private callLeft = 0;
  private grade: BallHud["grade"] = null;
  private gradeLeft = 0;
  private focus = new THREE.Vector3();
  private camAt = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private shake = 0;
  private pushIn = 0;
  private finished = false;
  private now = 0;
  private pushed = "";
  /** Dice, so a test can load them. */
  rand: () => number = Math.random;

  constructor(private g: Game) {
    this.ballMat = new THREE.MeshStandardMaterial({ map: basketballTex(), roughness: 0.75, emissive: 0xa84a16, emissiveIntensity: 0.8 });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), this.ballMat);
    this.ball.castShadow = true;
    this.group.add(this.ball);
    const flat = (inner: number, outer: number, color: number, opacity: number) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 40),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      this.group.add(m);
      return m;
    };
    for (let i = 0; i < 4; i++) this.rings.push(flat(0.4, 0.47, i % 2 ? 0xff4a4a : 0x39ff14, 0.75));
    this.gasRing = flat(0.52, 0.6, 0xffd23a, 0.95);

    // The shot meter stands beside him, where his eyes already are.
    const bar = (w: number, h: number, color: number, opacity: number, order: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthTest: false }));
      m.renderOrder = order;
      this.meter.add(m);
      return m;
    };
    bar(0.19, 1.26, 0x050608, 0.82, 20);
    this.meterGreen = bar(0.13, 1, 0x39ff14, 1, 21);
    this.meterFill = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 1), this.meterFillMat);
    this.meterFill.renderOrder = 22;
    this.meter.add(this.meterFill);
    this.meter.visible = false;
    this.group.add(this.meter);

    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.35), transparent: true, opacity: 0.85, toneMapped: false }));
    this.trail.frustumCulled = false;
    this.group.add(this.trail);
    this.group.visible = false;
    g.city.exterior.add(this.group);
  }

  useCourt(court: CourtShape, hoops: Hoop[], nets: THREE.Mesh[]) {
    const i = hoops.length > 1 && hoops[1]!.z < hoops[0]!.z ? 1 : 0;
    this.court = court;
    this.hoop = hoops[i]!;
    this.net = nets[i]!;
  }

  // ------------------------------------------------------------------ setting up

  start(size: 1 | 2 = this.size) {
    const g = this.g;
    this.size = size;
    const wins = g.save.best[`live_${size}`] ?? 0;
    const mine = benjiRatings(g.save.best);
    if (g.wearing("sackrow_11")) mine.three = Math.min(99, mine.three + 6);
    // One-on-one works up the list; two-on-two brings the next two and leaves him the best of the rest.
    const tier = Math.min(REGULARS.length - 1, wins);
    const extra = Math.min(14, Math.max(0, wins - (REGULARS.length - 1)) * 3);
    let foes: number[];
    let mate = -1;
    if (size === 1) foes = [tier];
    else {
      const pairs: [number, number, number][] = [
        [0, 1, 2],
        [0, 2, 3],
        [1, 3, 2],
        [2, 3, 1],
      ];
      const pick = pairs[Math.min(3, wins)]!;
      foes = [pick[0], pick[1]];
      mate = pick[2];
    }
    for (const c of this.cards) if (c) c.visible = c.group.visible = false;
    this.men = [];
    const make = (team: 0 | 1, name: string, card: Card, h: number, r: Ratings, human: boolean): Player => ({
      id: this.men.length,
      team,
      name,
      human,
      card,
      h,
      r,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      face: Math.PI,
      gas: 1,
      sprint: false,
      leap: { why: "", t: 0, dur: 0.6, high: 0.5 },
      shot: { kind: "", t: 0, release: -1, e: 0, fx: 0, fz: 0, tx: 0, tz: 0, contact: false, done: false },
      move: { kind: "", t: 0, from: 1 },
      side: 1,
      bounce: 0,
      stumble: 0,
      floored: false,
      reach: 0,
      reachCool: 0,
      row: 0,
      caught: 9,
      combo: 0,
      sinceMove: 9,
      past: [],
      ai: { think: 0, tx: 0, tz: 0, run: false, wait: 0, plan: "", charge: 0 },
      s: blank(),
    });
    this.me = make(0, "Benji", g.benji, BENJI_HEIGHT, mine, true);
    this.men.push(this.me);
    const regular = (i: number, team: 0 | 1, sharp: number) => {
      const who = REGULARS[i]!;
      let c = this.cards[i];
      if (!c) {
        c = this.cards[i] = new Card(BALLERS[i]!, who.height);
        g.city.exterior.add(c.group);
      }
      c.height = who.height;
      c.visible = true;
      this.men.push(make(team, who.name, c, who.height, sharper(who.r, sharp), false));
    };
    if (mate >= 0) regular(mate, 0, 0);
    for (const f of foes) regular(f, 1, extra);

    g.benji.visible = true;
    this.group.visible = true;
    this.rings.forEach((r, i) => {
      const m = this.men[i];
      r.visible = !!m;
      if (m) (r.material as THREE.MeshBasicMaterial).color.set(m.human ? 0x39ff14 : m.team ? 0xff4a4a : 0x5ac8ff);
    });
    this.score = [0, 0];
    this.takeover = 0;
    this.finished = false;
    this.grade = null;
    this.call = "";
    this.pushed = "";
    this.check(0, true);
    const lead = this.men.find((m) => m.team === 1)!;
    const line = REGULARS.find((q) => q.name === lead.name)!.line;
    this.say(size === 1 ? `${lead.name}: "${line}"  First to ${TARGET}.` : `You and ${this.men[1]!.name} against ${foes.map((f) => REGULARS[f]!.name).join(" and ")}. First to ${TARGET}.`, 3.4);
    this.aim(0, true);
  }

  /** Ball up top, everybody back to his man. */
  private check(team: 0 | 1, snap = false) {
    this.phase = "check";
    this.t = 0;
    this.poss = team;
    this.cleared = true;
    this.clock = CLOCK;
    this.reaches = 0;
    this.flight.by = null;
    this.lastPass.from = null;
    const h = this.hoop;
    const off = this.men.filter((m) => m.team === team);
    const def = this.men.filter((m) => m.team !== team);
    off.forEach((m, i) => {
      m.ai.tx = h.x + (i ? (this.rand() < 0.5 ? -5 : 5) : 0);
      m.ai.tz = h.z + (i ? 4.4 : 7.4);
    });
    def.forEach((m, i) => {
      const man = off[i] ?? off[0]!;
      const dx = h.x - man.ai.tx;
      const dz = h.z - man.ai.tz;
      const d = Math.hypot(dx, dz) || 1;
      m.ai.tx = man.ai.tx + (dx / d) * 1.7;
      m.ai.tz = man.ai.tz + (dz / d) * 1.7;
    });
    for (const m of this.men) {
      m.shot.kind = "";
      m.move.kind = "";
      m.leap.why = "";
      m.stumble = 0;
      m.floored = false;
      m.combo = 0;
      m.ai.plan = "";
      m.ai.think = 0.3;
      m.ai.charge = 0;
      m.past.length = 0;
      if (snap) {
        m.x = m.ai.tx;
        m.z = m.ai.tz;
        m.vx = m.vz = 0;
      }
    }
    this.holder = off[0]!;
    this.armed = false;
  }

  private say(text: string, seconds = 1.5) {
    this.call = text;
    this.callLeft = seconds;
  }

  // ------------------------------------------------------------------ reading the floor

  private toHoop(m: { x: number; z: number }) {
    return Math.hypot(this.hoop.x - m.x, this.hoop.z - m.z);
  }

  private foes(m: Player) {
    return this.men.filter((q) => q.team !== m.team);
  }

  private mateOf(m: Player) {
    return this.men.find((q) => q.team === m.team && q !== m) ?? null;
  }

  /** The man guarding `m`: his opposite number, unless somebody else is nearer to it. */
  private guardOf(m: Player) {
    let best: Player | null = null;
    let bd = 1e9;
    for (const q of this.foes(m)) {
      const d = Math.hypot(q.x - m.x, q.z - m.z);
      if (d < bd) [bd, best] = [d, q];
    }
    return { who: best, d: bd };
  }

  /** How well covered he is right now, 0 alone to 1 smothered. */
  coverage(m: Player) {
    const hx = this.hoop.x - m.x;
    const hz = this.hoop.z - m.z;
    const hd = Math.hypot(hx, hz) || 1;
    let worst = 0;
    for (const q of this.foes(m)) {
      if (q.stumble > 0.25) continue;
      const dx = q.x - m.x;
      const dz = q.z - m.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const near = clamp((2.25 - d) / 1.55, 0, 1);
      // A hand between him and the rim counts for all of it; one behind him for not much.
      const front = 0.42 + 0.58 * clamp((dx * hx + dz * hz) / (d * hd) + 0.25, 0, 1);
      const up = q.leap.why === "block" && q.card.lift > 0.12 ? 1.15 : q.leap.why === "fake" ? 0.3 : 0.7;
      worst = Math.max(worst, near * front * up * lerp(0.82, 1.12, q.r.defense / 99));
    }
    return clamp(worst, 0, 1);
  }

  private inAct(m: Player) {
    return m.shot.kind !== "" || m.leap.why !== "" || m.stumble > 0;
  }

  /** Is there a road to the rim: nobody standing in it. */
  private laneOpen(m: Player, wide = 0.85) {
    const hx = this.hoop.x - m.x;
    const hz = this.hoop.z - m.z;
    const d = Math.hypot(hx, hz) || 1;
    for (const q of this.foes(m)) {
      if (q.stumble > 0.3) continue;
      const u = clamp(((q.x - m.x) * hx + (q.z - m.z) * hz) / (d * d), 0, 1);
      if (u <= 0.02) continue;
      if (Math.hypot(q.x - (m.x + hx * u), q.z - (m.z + hz * u)) < wide) return false;
    }
    return true;
  }

  /** Half the width of the green for a shot taken now. */
  private window(m: Player, kind: Shot) {
    const d = this.toHoop(m);
    const cover = this.coverage(m);
    const skill = kind === "layup" ? m.r.rim : d > ARC ? m.r.three : m.r.mid;
    let half = kind === "layup" ? 0.13 : lerp(0.105, 0.058, clamp((d - 2) / 7, 0, 1));
    half *= lerp(0.55, 1.25, clamp((skill - 45) / 54, 0, 1));
    half *= 1 - cover * (kind === "layup" ? 0.55 : 0.78);
    if (kind === "fade") half *= 0.8;
    if (m.gas < 0.25) half *= 0.72;
    if (m.caught < 1) half *= 1.18;
    if (m.human && this.takeover > 0) half *= 1.4;
    else if (m.row >= 2) half *= 1.12;
    // Nobody hits from past half court on purpose.
    if (d > 9.2) half *= 0.45;
    return clamp(half, 0.012, 0.17);
  }

  // ------------------------------------------------------------------ one tick

  update(dt: number) {
    const g = this.g;
    this.now += dt;
    this.t += dt;
    if (this.callLeft > 0 && (this.callLeft -= dt) <= 0) this.call = "";
    if (this.gradeLeft > 0 && (this.gradeLeft -= dt) <= 0) this.grade = null;
    this.takeover = Math.max(0, this.takeover - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.pushIn = Math.max(0, this.pushIn - dt * 0.8);

    if (this.phase === "check") this.settle(dt);
    else if (this.phase !== "over") {
      if (this.phase === "live") {
        this.clock -= dt;
        if (this.clock <= 0 && !this.holder?.shot.kind) {
          this.say("SHOT CLOCK", 1.3);
          g.sound.bad();
          this.dead((1 - this.poss) as 0 | 1, 0.9);
        }
      }
      // Left to himself he plays with the same head as everybody else out here.
      this.me.human = !g.roam.on;
      if (this.me.human) this.play(dt);
      for (const m of this.men) if (!m.human) this.think(m, dt);
    }
    if (this.phase === "dead" && this.t > this.deadFor) {
      if (Math.max(this.score[0], this.score[1]) >= TARGET) this.finish();
      else this.check(this.nextPoss);
    }
    for (const m of this.men) this.body(m, dt);
    this.crowd();
    for (const m of this.men) this.act(m, dt);
    this.fly(dt);
    this.draw(dt);
    this.aim(dt, false);
    const key = `${this.call}|${this.phase}|${this.score}|${Math.ceil(this.clock)}|${this.poss}|${this.cleared}|${this.grade?.timing}|${this.takeover > 0}|${Math.round(this.me.gas * 12)}|${this.holder?.id}`;
    if (key !== this.pushed) {
      this.pushed = key;
      g.push();
    }
  }

  /**
   * What everybody has picked up about how Benji plays, a little at a time and kept between games:
   * which way he likes to go (-1 to 1), what he goes up for, how often he leaves his feet or
   * reaches on defence, and how many of his fakes have worked lately.
   */
  private read = { way: 0, three: 0, mid: 0, rim: 0, jumps: 0.3, reaches: 0.3, fooled: 0 };

  /** How well a player thinks the game, 0.15 to 1: the ones who are better at everything see more too. */
  private iq(m: Player) {
    return clamp((overall(m.r) - 56) / 30, 0.15, 1);
  }

  private deadFor = 1;
  private nextPoss: 0 | 1 = 0;
  private dead(next: 0 | 1, seconds: number) {
    this.phase = "dead";
    this.t = 0;
    this.deadFor = seconds;
    this.nextPoss = next;
  }

  /** Between plays: they jog to their places, the ball is checked, and it is live. */
  private settle(dt: number) {
    let ready = true;
    for (const m of this.men) {
      const dx = m.ai.tx - m.x;
      const dz = m.ai.tz - m.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.25) {
        ready = false;
        const s = Math.min(6.4, 2 + d * 2.4);
        this.steer(m, (dx / d) * s, (dz / d) * s, dt, 14);
      } else this.steer(m, 0, 0, dt, 16);
      m.gas = Math.min(1, m.gas + dt * 0.3);
    }
    if ((ready && this.t > 0.7) || this.t > 2.6) {
      this.phase = "live";
      this.t = 0;
      this.g.sound.bounce(0.7);
      if (this.holder?.human) this.say(this.size === 1 ? "Your ball" : "Your ball. E to pass", 1);
    }
  }

  private steer(m: Player, vx: number, vz: number, dt: number, grip: number) {
    const k = damp(grip, dt);
    m.vx += (vx - m.vx) * k;
    m.vz += (vz - m.vz) * k;
  }

  /** What the player asks for. */
  private play(dt: number) {
    const g = this.g;
    const i = g.input;
    const m = this.me;
    const s = i.move();
    if (!i.down("action")) this.armed = true;
    const flick = i.takeFlick();
    const has = this.holder === m && this.phase === "live";
    const busy = this.inAct(m);
    // Up the screen is at the rim.
    const wx = s.x;
    const wz = -s.y;
    m.sprint = i.down("run") && m.gas > 0.04 && Math.hypot(wx, wz) > 0.3;
    if (!busy) {
      const top = this.pace(m, has);
      this.steer(m, wx * top, wz * top, dt, 11);
    } else if (!m.shot.kind || m.shot.kind === "jumper") this.steer(m, m.vx * 0.2, m.vz * 0.2, dt, 7);

    if (has && !busy) {
      if (i.hit("aim") || flick) {
        const ax = flick ? flick.x : wx;
        const az = flick ? -flick.y : wz;
        this.dribbleMove(m, ax, az);
      } else if (i.hit("interact")) {
        const to = this.mateOf(m);
        if (to) this.pass(m, to);
      } else if (this.armed && i.hit("action")) {
        if (!this.cleared) {
          this.armed = false;
          this.say("Take it back past the arc first", 1.2);
        } else {
          this.armed = false;
          this.pressAt = this.now;
          this.rise(m);
          const r = this.read;
          for (const k of ["three", "mid", "rim"] as const) r[k] *= 0.9;
          r[m.shot.kind === "layup" || m.shot.kind === "dunk" ? "rim" : this.toHoop(m) > ARC ? "three" : "mid"]++;
          r.fooled = Math.max(0, r.fooled - 0.3);
        }
      }
    } else if (has && m.shot.kind && m.shot.release < 0 && !m.shot.done) {
      // The meter runs until he lets go.
      if (!i.down("action")) {
        const u = m.shot.t / (m.shot.kind === "layup" ? LAYUP : JUMPER);
        if ((m.shot.kind === "jumper" || m.shot.kind === "fade") && u < 0.27) this.pumpFake(m);
        else m.shot.release = m.shot.t;
      }
    } else if (!has && !busy) {
      const loose = this.phase === "loose" || (this.phase === "air" && this.flight.touched);
      if (i.hit("action") && this.armed) {
        this.armed = false;
        this.jump(m, loose ? "board" : "block");
        if (!loose) this.read.jumps = lerp(this.read.jumps, 1, 0.3);
      }
      if (i.hit("interact")) {
        const h = this.holder;
        if (h && h.team !== m.team) {
          this.reachFor(m);
          this.read.reaches = lerp(this.read.reaches, 1, 0.25);
        }
        else if (h && h.team === m.team && h !== m && this.phase === "live" && !this.inAct(h)) this.pass(h, m);
      }
    }
  }

  /** How fast he can go. */
  private pace(m: Player, has: boolean) {
    let v = lerp(3.9, 5, clamp((m.r.speed - 45) / 54, 0, 1));
    if (m.sprint) v *= 1.42;
    if (has) v *= m.sprint ? 0.86 : 0.93;
    if (m.gas < 0.2) v *= 0.84;
    if (m.human && this.takeover > 0) v *= 1.06;
    return v;
  }

  // ------------------------------------------------------------------ on the ball

  private dribbleMove(m: Player, ax: number, az: number) {
    if (m.move.kind || m.gas < 0.05) return;
    const g = this.g;
    const hx = this.hoop.x - m.x;
    const hz = this.hoop.z - m.z;
    const d = Math.hypot(hx, hz) || 1;
    const fx = hx / d;
    const fz = hz / d;
    const ahead = ax * fx + az * fz;
    const across = ax * -fz + az * fx;
    const kind: MoveKind = ahead < -0.5 ? "step" : ahead > 0.6 ? "hesi" : Math.abs(across) > 0.3 ? (m.combo % 2 ? "back" : "cross") : "legs";
    m.move = { kind, t: 0, from: m.side };
    m.combo = m.sinceMove < 1 ? m.combo + 1 : 1;
    m.sinceMove = 0;
    m.gas = Math.max(0, m.gas - 0.07);
    // Which way the move goes: the stick if it says, else away from the hand the ball is in.
    const way = Math.abs(across) > 0.3 ? Math.sign(across) : -m.side;
    if (m.human && (kind === "cross" || kind === "back")) this.read.way = lerp(this.read.way, way, 0.28);
    const quick = lerp(0.85, 1.15, m.r.handle / 99);
    const side = kind === "legs" ? 1.4 : kind === "hesi" ? 0.4 : kind === "step" ? 0.8 : 5.4;
    const fwd = kind === "hesi" ? 1.2 : kind === "step" ? -6.2 : kind === "back" ? 1.4 : 1;
    m.vx = (-fz * way * side + fx * fwd) * quick;
    m.vz = (fx * way * side + fz * fwd) * quick;
    if (m.human) {
      g.sound.whoosh();
      g.input.rumble(0.16, 50);
    }
    const { who, d: gap } = this.guardOf(m);
    let broke = false;
    if (who && gap < 2.1 && !this.inAct(who)) {
      // He goes down when he was already leaning the other way.
      const lean = clamp(-(who.vx * -fz * way + who.vz * fx * way) / 3.4, 0, 1);
      const p = 0.05 + lean * 0.3 + (m.combo - 1) * 0.1 + (m.r.handle - who.r.defense) / 240 + (kind === "step" || kind === "hesi" ? 0.03 : 0);
      if (this.rand() < p) {
        broke = true;
        who.stumble = 1.15;
        who.floored = this.rand() < 0.42;
        if (who.floored) who.stumble = 1.7;
        g.sound.cheer();
        g.cheer(this.court.cx, this.court.cz, 18, 1.8);
        if (m.human) {
          g.hold(0.55, 0.45);
          this.pushIn = 0.6;
          g.stage.setPunch(0.4);
          g.buzz(35);
          this.say(who.floored ? "BROKE HIS ANKLES!" : "SHOOK HIM!", 1.5);
        } else if (who.human) this.say(`${m.name} shook you`, 1.2);
      } else {
        // Frozen for a beat either way: the move buys that much.
        who.vx *= 0.25;
        who.vz *= 0.25;
        who.ai.wait = Math.max(who.ai.wait, lerp(0.34, 0.12, who.r.defense / 99) + (kind === "hesi" ? 0.08 : 0));
      }
    }
    if (m.human && !broke) this.say({ cross: "Crossover", legs: "Between the legs", back: "Behind the back", hesi: "Hesi", step: "Step back" }[kind], 0.6);
  }

  /** Going up with it. What for depends on where he is and how he is moving. */
  private rise(m: Player) {
    const hx = this.hoop.x - m.x;
    const hz = this.hoop.z - m.z;
    const d = Math.hypot(hx, hz) || 1;
    const at = (m.vx * hx + m.vz * hz) / d;
    const slam = m.card.has("dunk") || m.human;
    const { who, d: gap } = this.guardOf(m);
    let kind: Shot = "jumper";
    let contact = false;
    if (d < 3.7 && at > 2.6 && slam && m.gas > 0.12 && (m.sprint || !m.human || this.takeover > 0)) {
      // Nobody home, or he is good enough to go through whoever is.
      const open = this.laneOpen(m, 0.7);
      const strong = m.r.rim + (m.human && this.takeover > 0 ? 14 : 0);
      const through = !open && !!who && gap < 1.5 && this.rand() < clamp((strong - who.r.defense) / 70 + 0.12, 0.04, 0.6);
      // A plain dunk wants room to load up: with a man on his hip it is a layup.
      if (open ? gap > lerp(1.9, 0.9, clamp((strong - 60) / 35, 0, 1)) && strong > 60 : through) kind = "dunk";
      contact = through && kind === "dunk";
    }
    if (kind === "jumper" && d < 4.3 && at > 1.2) kind = "layup";
    else if (kind === "jumper" && (at < -1.4 || m.move.kind === "step")) kind = "fade";
    m.shot = { kind, t: 0, release: kind === "dunk" ? 0 : -1, e: 0, fx: m.x, fz: m.z, tx: 0, tz: 0, contact, done: false };
    m.move.kind = "";
    if (kind === "layup" || kind === "dunk") {
      // Off the side he is coming from.
      const side = clamp((m.x - this.hoop.x) * 0.4, -0.55, 0.55);
      m.shot.tx = this.hoop.x + side;
      m.shot.tz = this.hoop.z + (kind === "dunk" ? 0.6 : 0.75);
      m.leap = { why: "shot", t: 0, dur: kind === "dunk" ? 0.95 : 0.8, high: kind === "dunk" ? Math.max(0.7, this.hoop.y - FLOOR - m.h + 0.1) : 0.62 };
      if (m.human) this.g.sound.whoosh();
      if (kind === "dunk" && m.human) {
        this.pushIn = 1;
        this.g.hold(0.7, 0.55);
      }
    } else {
      m.leap = { why: "shot", t: 0, dur: 0.92, high: 0.42 };
      if (kind === "fade") {
        m.vx = (-hx / d) * 2.5 + m.vx * 0.2;
        m.vz = (-hz / d) * 2.5 + m.vz * 0.2;
      }
    }
  }

  private pumpFake(m: Player) {
    m.shot.kind = "";
    m.leap = { why: "fake", t: 0, dur: 0.26, high: 0.1 };
    if (m.human) this.say("Pump fake", 0.6);
    for (const q of this.foes(m)) {
      if (this.inAct(q) || Math.hypot(q.x - m.x, q.z - m.z) > 2.1) continue;
      if (q.human) continue;
      // Fool him once. The same fake over and over stops working, the sooner the smarter he is.
      if (this.rand() < lerp(0.72, 0.26, q.r.defense / 99) * (m.human ? Math.max(0.15, 1 - this.read.fooled * 0.3 * (0.6 + this.iq(q))) : 1)) {
        if (m.human) this.read.fooled++;
        this.jump(q, "block");
        if (m.human) this.say("GOT HIM IN THE AIR", 1.1);
      }
    }
  }

  private pass(from: Player, to: Player) {
    if (this.phase !== "live" || this.inAct(from)) return;
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    this.phase = "pass";
    this.t = 0;
    this.holder = null;
    from.move.kind = "";
    this.passing = { from, to, t: 0, dur: Math.max(0.16, d / 13.5), sx: from.x, sy: FLOOR + 1.15, sz: from.z };
    this.g.sound.release();
  }

  private jump(m: Player, why: "block" | "board") {
    if (this.inAct(m)) return;
    m.leap = { why, t: 0, dur: 0.62, high: why === "block" ? lerp(0.5, 0.72, m.r.defense / 99) : 0.62 };
    m.gas = Math.max(0, m.gas - 0.05);
    if (m.human) this.g.sound.whoosh();
  }

  /** A hand in for the ball. */
  private reachFor(m: Player) {
    if (m.reachCool > 0 || this.phase !== "live") return;
    const h = this.holder;
    m.reach = 0.3;
    m.reachCool = m.human ? 0.75 : 1.5;
    if (!h || h.team === m.team) return;
    const d = Math.hypot(h.x - m.x, h.z - m.z);
    if (d > 1.5 || h.leap.why === "shot") return;
    if (m.human) this.reaches++;
    // Loose in the middle of a move, or dribbled in front of a man, it is there to be had.
    const open = h.move.kind ? 0.42 : Math.hypot(h.vx, h.vz) < 0.8 ? 0.24 : 0.1;
    const p = open * clamp(1.55 - d * 0.55, 0.4, 1) + (m.r.defense - h.r.handle) / 260;
    if (this.rand() < p) {
      m.s.stl++;
      this.poke(m, h);
      return;
    }
    if (m.human) {
      if (this.reaches >= 4) {
        this.say("REACH-IN. Their ball, clock's full", 1.6);
        this.g.sound.bad();
        this.dead(h.team, 0.8);
        return;
      }
      if (Math.hypot(h.vx, h.vz) > 2.2) {
        m.stumble = 0.3;
        m.floored = false;
      }
    }
  }

  private poke(by: Player, from: Player) {
    const g = this.g;
    from.move.kind = "";
    from.combo = 0;
    this.loosen(from.x, FLOOR + 0.7, from.z, (by.x - from.x) * 1.6 + (this.rand() - 0.5) * 1.5, 1.6, (by.z - from.z) * 1.6 + 1.2);
    this.lastTouch = by;
    g.sound.board();
    g.input.rumble(0.5, 120);
    this.say(by.human ? "STRIPPED HIM!" : by.team === 0 ? `${by.name} STEALS IT` : `${by.name} picks ${from.human ? "your" : `${from.name}'s`} pocket`, 1.3);
    if (by.team === 0) g.cheer(this.court.cx, this.court.cz, 18, 1.3);
  }

  private lastTouch: Player | null = null;
  private loosen(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    this.p.set(x, y, z);
    this.v.set(vx, vy, vz);
    this.phase = "loose";
    this.t = 0;
    this.holder = null;
  }

  // ------------------------------------------------------------------ the ball leaving a hand

  /** Let it go: grade the shot, then throw it for real. */
  private release(m: Player) {
    const g = this.g;
    const s = m.shot;
    const kind = s.kind as Shot;
    const len = kind === "layup" ? LAYUP : JUMPER;
    const half = this.window(m, kind);
    const cover = this.coverage(m);
    const d = this.toHoop({ x: s.fx, z: s.fz });
    const e = m.human ? s.release / len - SWEET : s.e;
    const green = Math.abs(e) <= half;
    s.done = true;
    m.s.fga++;
    m.gas = Math.max(0, m.gas - 0.06);
    const pts = (kind === "jumper" || kind === "fade") && d > ARC ? 3 : 2;
    this.flight = { by: m, pts, scored: false, touched: false, rim: false, glass: false, blocked: false, kind };
    this.lastTouch = m;
    this.phase = "air";
    this.t = 0;
    this.holder = null;
    const hand = FLOOR + m.card.lift + m.h + 0.3;
    this.p.set(m.x + (this.hoop.x - m.x) * 0.05, hand, m.z + (this.hoop.z - m.z) * 0.05);

    // A hand on it?
    for (const q of this.foes(m)) {
      if (q.leap.why !== "block" || q.stumble > 0) continue;
      const gap = Math.hypot(q.x - m.x, q.z - m.z);
      const u = q.leap.t / q.leap.dur;
      if (gap > 1.35 || u < 0.16 || u > 0.72) continue;
      const time = 1 - Math.abs(u - 0.42) / 0.34;
      const p = (q.human ? 0.95 : 0.55) * time * clamp(1.5 - gap * 0.6, 0.3, 1) * lerp(0.7, 1.2, q.r.defense / 99) * (kind === "fade" ? 0.55 : 1);
      if (this.rand() < p) {
        q.s.blk++;
        this.flight.blocked = true;
        this.lastTouch = q;
        const a = Math.atan2(m.x - q.x, m.z - q.z) + (this.rand() - 0.5) * 1.4;
        this.loosen(this.p.x, this.p.y, this.p.z, Math.sin(a) * 4.4, 1.4, Math.cos(a) * 4.4);
        g.sound.board();
        this.shake = 0.6;
        g.input.rumble(0.8, 180);
        g.cheer(this.court.cx, this.court.cz, 20, 2);
        if (q.human) {
          g.stage.setPunch(0.8);
          g.buzz([30, 40, 60]);
          g.hold(0.5, 0.45);
          this.say("GET THAT OUT OF HERE!", 1.6);
        } else this.say(m.human ? `${q.name} sent it back` : `${q.name} blocks it`, 1.4);
        if (m.human) this.marks(e, half, cover, true);
        return;
      }
    }
    if (m.human) this.marks(e, half, cover, false);

    const h = this.hoop;
    // Off by how much he missed the green, plus a little for a hand in his face.
    const over = green ? 0 : Math.sign(e || 1) * (Math.abs(e) - half);
    const dice = (this.rand() - 0.5) * 2;
    if (kind === "layup") {
      // Laid up soft: in off the glass, or rolled off the side of the iron.
      const good = green || (Math.abs(over) < 0.08 && this.rand() < 0.45 - cover * 0.35);
      const tx = h.x + (good ? 0 : (dice > 0 ? 1 : -1) * (0.2 + Math.abs(over) * 0.35));
      const tz = h.z + (good ? 0 : over > 0 ? -0.14 : 0.2);
      this.lob(tx, h.y + 0.02, tz, 0.7);
    } else {
      const dx = h.x - this.p.x;
      const dz = h.z - this.p.z;
      const far = Math.hypot(dx, dz);
      const theta = lerp(1.18, 0.93, clamp((far - 1) / 7.5, 0, 1));
      const up = h.y - this.p.y;
      const v2 = (G * far * far) / (2 * Math.cos(theta) ** 2 * Math.max(0.2, far * Math.tan(theta) - up));
      const v = Math.sqrt(v2) * (1 + (green ? e * 0.02 : over * 0.62 + Math.sign(over) * (0.012 + cover * 0.014)));
      const yaw = Math.atan2(dx, dz) + (green ? 0 : dice * (0.006 + Math.abs(over) * 0.26 + cover * 0.012));
      this.v.set(Math.sin(yaw) * Math.cos(theta) * v, Math.sin(theta) * v, Math.cos(yaw) * Math.cos(theta) * v);
    }
    for (let i = 0; i < 26; i++) this.trailPos.set([this.p.x, this.p.y, this.p.z], i * 3);
    g.sound.release();
    // The one that ends it hangs in the air.
    if (m.team === 0 && this.score[0] + pts >= TARGET && kind !== "layup") g.hold(0.9, 0.5);
  }

  /** Throw the ball so it is at a point after `t` seconds. */
  private lob(x: number, y: number, z: number, t: number) {
    this.v.set((x - this.p.x) / t, (y - this.p.y + 0.5 * G * t * t) / t, (z - this.p.z) / t);
  }

  private marks(e: number, half: number, cover: number, blocked: boolean) {
    const off = Math.abs(e) - half;
    const word = off <= 0 ? (Math.abs(e) < half * 0.45 ? "PERFECT" : "GREEN") : `${off < 0.05 ? "SLIGHTLY " : off > 0.16 ? "VERY " : ""}${e < 0 ? "EARLY" : "LATE"}`;
    const look = blocked ? "BLOCKED" : cover < 0.12 ? "WIDE OPEN" : cover < 0.32 ? "OPEN" : cover < 0.58 ? "CONTESTED" : "SMOTHERED";
    this.grade = { timing: word, look: `${look}${blocked ? "" : `  ${Math.round(cover * 100)}% covered`}`, tone: blocked ? "#ff5a5a" : off <= 0 ? "#39ff14" : off < 0.05 ? "#ffd23a" : "#ff8a3c" };
    this.gradeLeft = 1.9;
  }

  private slam(m: Player) {
    const g = this.g;
    const h = this.hoop;
    m.shot.done = true;
    m.s.fga++;
    m.gas = Math.max(0, m.gas - 0.1);
    this.flight = { by: m, pts: 2, scored: false, touched: true, rim: true, glass: false, blocked: false, kind: "dunk" };
    this.lastTouch = m;
    // Met at the rim: a good shot-blocker who got up in time can still turn it away.
    for (const q of this.foes(m)) {
      if (q.leap.why !== "block" || Math.hypot(q.x - m.x, q.z - m.z) > 1.1) continue;
      const u = q.leap.t / q.leap.dur;
      if (u < 0.2 || u > 0.7) continue;
      if (this.rand() < clamp(0.3 + (q.r.defense - m.r.rim) / 110 + (q.human ? 0.15 : 0), 0.05, 0.7) && !m.shot.contact) {
        q.s.blk++;
        this.flight.blocked = true;
        this.lastTouch = q;
        this.loosen(h.x, h.y + 0.1, h.z + 0.5, (this.rand() - 0.5) * 5, 2.4, 4.5);
        g.sound.board();
        this.shake = 1;
        g.cheer(this.court.cx, this.court.cz, 20, 2.4);
        this.say(q.human ? "MET HIM AT THE RIM!" : `${q.name} meets ${m.human ? "you" : "him"} at the rim`, 1.7);
        return;
      }
    }
    // Bothered on the way up, he can lose it off the back of the rim.
    if (!m.shot.contact && this.rand() < this.coverage(m) * lerp(0.75, 0.35, m.r.rim / 99)) {
      this.loosen(h.x, h.y + 0.2, h.z + 0.2, (this.rand() - 0.5) * 3, 3.4, 2 + this.rand() * 2);
      g.sound.rim();
      this.shake = 0.6;
      this.say(m.human ? "Off the back iron" : `${m.name} loses it at the rim`, 1.3);
      if (m.human) this.grade = { timing: "MISSED", look: "Too much traffic", tone: "#ff8a3c" };
      this.gradeLeft = 1.6;
      return;
    }
    this.phase = "air";
    this.t = 0;
    this.holder = null;
    this.p.set(h.x, h.y + 0.17, h.z);
    this.v.set(0, -6.4, 0);
    g.sound.rim();
    g.sound.board();
    this.shake = 1;
    g.input.rumble(1, 220);
    if (m.shot.contact) {
      const { who } = this.guardOf(m);
      if (who) {
        who.stumble = 1.5;
        who.floored = true;
      }
    }
  }

  private bucket() {
    const g = this.g;
    const f = this.flight;
    const m = f.by!;
    f.scored = true;
    this.netKick = 1;
    g.sound.swish();
    this.score[m.team] += f.pts;
    m.s.pts += f.pts;
    m.s.fgm++;
    if (f.pts === 3) m.s.tpm++;
    const lp = this.lastPass;
    const helped = lp.to === m && lp.from && this.now - lp.at < 3.2 ? lp.from : null;
    if (helped) helped.s.ast++;
    m.row++;
    for (const q of this.men) if (q !== m && q.team === m.team) q.row = 0;
    const what = f.kind === "dunk" ? (m.shot.contact ? "POSTER!" : "DUNK!") : f.kind === "layup" ? "LAYUP" : f.glass ? "OFF THE GLASS" : f.rim ? "IT DROPS" : f.pts === 3 ? "SPLASH" : "SWISH";
    g.cheer(this.court.cx, this.court.cz, 18, f.pts === 3 || f.kind === "dunk" ? 2 : 1.1);
    const won = this.score[m.team] >= TARGET;
    if (m.human) {
      g.stage.setPunch(f.kind === "dunk" ? 1 : 0.5);
      g.input.rumble(0.45, 120);
      g.buzz(30);
      if (f.kind === "dunk" && m.shot.contact) g.moment(1);
      else if (f.kind === "dunk") g.sound.cheer();
      if (m.row === 3) {
        this.takeover = 22;
        this.say(`${what}  TAKEOVER: you can't miss`, 2.4);
        g.sound.fanfare();
      } else this.say(`${what}  +${f.pts}${helped ? `  from ${helped.name}` : ""}`, 1.5);
    } else if (m.team === 0) this.say(`${m.name}: ${what}  +${f.pts}${helped?.human ? "  Your dime" : ""}`, 1.5);
    else this.say(`${m.name}: ${what}  +${f.pts}`, 1.4);
    if (won && m.team === 0) g.moment(2);
    this.dead((1 - m.team) as 0 | 1, won ? 1.9 : 1.15);
  }

  // ------------------------------------------------------------------ the ball by itself

  private fly(dt: number) {
    const g = this.g;
    if (this.phase === "pass") {
      const q = this.passing;
      q.t += dt;
      const to = q.to!;
      const u = Math.min(1, q.t / q.dur);
      const ex = to.x + to.vx * 0.06;
      const ez = to.z + to.vz * 0.06;
      this.p.set(lerp(q.sx, ex, u), lerp(q.sy, FLOOR + 1.15, u) + Math.sin(u * Math.PI) * 0.22, lerp(q.sz, ez, u));
      for (const m of this.men) {
        if (m.team === to.team || this.inAct(m) || u < 0.15 || u > 0.92) continue;
        if (Math.hypot(m.x - this.p.x, m.z - this.p.z) < 0.55 && this.rand() < (0.05 + m.r.defense / 900 + (m.reach > 0 ? 0.4 : 0)) * (dt * 60)) {
          m.s.stl++;
          this.say(m.human ? "PICKED OFF!" : `${m.name} jumps the pass`, 1.3);
          this.take(m);
          return;
        }
      }
      if (u >= 1) {
        this.lastPass = { from: q.from, to, at: this.now };
        const was = this.cleared;
        this.take(to, true);
        this.cleared = was || this.toHoop(to) > ARC;
        to.caught = 0;
      }
      return;
    }
    const moving = this.phase === "air" || this.phase === "loose" || (this.phase === "dead" && !this.holder);
    if (!moving) return;
    const h = this.hoop;
    const steps = Math.max(1, Math.ceil(dt * 200));
    const s = dt / steps;
    for (let i = 0; i < steps; i++) {
      const was = this.p.y;
      this.p.addScaledVector(this.v, s);
      this.p.y -= 0.5 * G * s * s;
      this.v.y -= G * s;
      const dx = this.p.x - h.x;
      const dz = this.p.z - h.z;
      const dh = Math.hypot(dx, dz);
      if (Math.abs(this.p.y - h.y) < R + TUBE + 0.01 && dh < h.rimR + R + TUBE + 0.01 && this.flight.kind !== "dunk") {
        const ux = dh > 1e-5 ? dx / dh : 1;
        const uz = dh > 1e-5 ? dz / dh : 0;
        const ex = this.p.x - (h.x + ux * h.rimR);
        const ey = this.p.y - h.y;
        const ez = this.p.z - (h.z + uz * h.rimR);
        const dist = Math.hypot(ex, ey, ez);
        if (dist < R + TUBE && dist > 1e-5) {
          const nx = ex / dist;
          const ny = ey / dist;
          const nz = ez / dist;
          const vn = this.v.x * nx + this.v.y * ny + this.v.z * nz;
          if (vn < 0) {
            this.v.x -= 1.5 * vn * nx;
            this.v.y -= 1.5 * vn * ny;
            this.v.z -= 1.5 * vn * nz;
            this.flight.rim = this.flight.touched = true;
            if (this.now - this.lastRim > 0.08 && vn < -0.8) g.sound.rim();
            this.lastRim = this.now;
          }
          const push = R + TUBE - dist;
          this.p.x += nx * push;
          this.p.y += ny * push;
          this.p.z += nz * push;
        }
      }
      const front = h.dir * (this.p.z - h.boardZ);
      if (front > -R && front < 0.12 && Math.abs(this.p.x - h.x) < h.boardHalfW + 0.04 && this.p.y > h.boardMinY - 0.05 && this.p.y < h.boardMaxY + 0.05 && h.dir * this.v.z > 0) {
        this.v.z *= -0.6;
        this.v.x *= 0.9;
        this.p.z = h.boardZ - h.dir * R;
        this.flight.glass = this.flight.touched = true;
        g.sound.board();
      }
      if (this.phase === "air" && !this.flight.scored && was > h.y && this.p.y <= h.y && this.v.y < 0 && dh < h.rimR - 0.025) {
        this.v.x *= 0.25;
        this.v.z *= 0.25;
        this.v.y = Math.max(this.v.y, -4.2);
        this.bucket();
      }
      if (this.p.y < FLOOR + R) {
        this.p.y = FLOOR + R;
        if (this.v.y < -0.6) g.sound.bounce(Math.min(1, -this.v.y / 7));
        this.v.y = -this.v.y * 0.66;
        this.v.x *= 0.8;
        this.v.z *= 0.8;
        this.flight.touched = true;
      }
    }
    this.spin += dt * 9;
    if (this.phase === "dead") return;

    // Off the iron or on the floor, it is anybody's.
    if (this.phase === "air" && !this.flight.scored && this.flight.kind !== "dunk" && (this.flight.touched || this.p.y < h.y - 0.6) && this.v.y < 1.5) {
      this.phase = "loose";
      this.t = 0;
      const by = this.flight.by;
      if (by) {
        by.row = 0;
        if (by.human && this.takeover > 0 && this.rand() < 0.5) this.takeover = 0;
      }
    }
    if (this.phase === "loose") this.scramble();
    const c = this.court;
    if (Math.abs(this.p.x - c.cx) > c.halfW + 0.7 || this.p.z < c.cz - c.halfL - 0.7 || this.p.z > c.cz + 4.5 || (this.phase === "loose" && this.t > 7)) {
      const to = (this.lastTouch ? 1 - this.lastTouch.team : 1 - this.poss) as 0 | 1;
      this.say(to === 0 ? "Out. Your ball" : "Out. Their ball", 1.1);
      this.dead(to, 0.7);
    }
  }

  /** Whoever can reach it and wants it most. */
  private scramble() {
    let best: Player | null = null;
    let bd = 1e9;
    for (const m of this.men) {
      if (m.stumble > 0 || m.shot.kind) continue;
      const d = Math.hypot(m.x - this.p.x, m.z - this.p.z);
      const high = FLOOR + m.card.lift + m.h * 1.24;
      const reach = m.leap.why === "board" || m.leap.why === "block" ? 0.95 : 0.68;
      if (d > reach || this.p.y > high || (this.t < 0.12 && m === this.lastTouch)) continue;
      // A leaping hand beats a standing one.
      const k = d - m.card.lift * 0.8 - m.r.defense / 500;
      if (k < bd) [bd, best] = [k, m];
    }
    if (!best) return;
    const f = this.flight;
    const board = !!f.by && f.touched && !f.blocked && !f.scored;
    if (board) best.s.reb++;
    const own = best.team === this.poss;
    if (best.human) this.say(board ? (own ? "OFFENSIVE BOARD" : "BOARD! Take it back") : own ? "Got it back" : "YOUR BALL. Take it back", 1.2);
    f.by = null;
    this.take(best);
    this.g.sound.bounce(0.5);
  }

  /** The ball is in his hands. */
  private take(m: Player, passed = false) {
    const turn = m.team !== this.poss;
    if (turn) {
      this.poss = m.team;
      this.clock = CLOCK;
      this.cleared = this.toHoop(m) > ARC;
      this.reaches = 0;
    } else if (!passed) {
      this.clock = Math.max(this.clock, 9);
      if (this.phase === "loose") this.cleared = true;
    }
    this.holder = m;
    this.phase = "live";
    this.t = 0;
    m.shot.kind = "";
    m.leap.why = m.leap.why === "shot" ? "" : m.leap.why;
    m.ai.think = passed ? 0.12 : 0.35;
    m.ai.plan = "";
    m.combo = 0;
    if (m.human) this.armed = !this.g.input.down("action");
  }

  // ------------------------------------------------------------------ bodies

  /** Feet, wind, and everything that runs on a clock. */
  private body(m: Player, dt: number) {
    m.reach = Math.max(0, m.reach - dt);
    m.reachCool = Math.max(0, m.reachCool - dt);
    m.caught += dt;
    m.sinceMove += dt;
    if (m.sinceMove > 1.1) m.combo = 0;
    if (m.stumble > 0) {
      m.stumble = Math.max(0, m.stumble - dt);
      m.vx *= Math.exp(-dt * 6);
      m.vz *= Math.exp(-dt * 6);
      if (m.stumble === 0) m.floored = false;
    }
    const v = Math.hypot(m.vx, m.vz);
    if (m.sprint && v > 3) m.gas = Math.max(0, m.gas - dt * lerp(0.17, 0.1, m.r.speed / 99));
    else m.gas = Math.min(1, m.gas + dt * (v < 1 ? 0.17 : 0.1));
    if (m.shot.kind !== "layup" && m.shot.kind !== "dunk") {
      m.x += m.vx * dt;
      m.z += m.vz * dt;
    }
    const c = this.court;
    m.x = clamp(m.x, c.cx - c.halfW + 0.35, c.cx + c.halfW - 0.35);
    m.z = clamp(m.z, c.cz - c.halfL + 0.5, c.cz + 2.6);
    m.past.push({ x: m.x, z: m.z });
    if (m.past.length > 40) m.past.shift();
    if (this.holder === m && this.phase === "live" && !this.cleared && this.toHoop(m) > ARC + 0.1) {
      this.cleared = true;
      if (m.human) this.say("Cleared. Go get it", 0.9);
    }
  }

  /** Nobody stands in anybody. The man with the ball gives way to a set defender, and is slowed by him. */
  private crowd() {
    for (let i = 0; i < this.men.length; i++)
      for (let j = i + 1; j < this.men.length; j++) {
        const a = this.men[i]!;
        const b = this.men[j]!;
        if (a.floored || b.floored) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz) || 0.01;
        const min = BODY * 2;
        if (d >= min) continue;
        const nx = dx / d;
        const nz = dz / d;
        const over = min - d;
        // Who holds his ground: a defender does, a man in the air on his way to the rim more so.
        const weigh = (m: Player) => (m.shot.kind === "dunk" || m.shot.kind === "layup" ? 5 : m === this.holder ? 0.7 : m.team !== this.poss ? 1.3 : 1);
        const wa = weigh(a);
        const wb = weigh(b);
        a.x -= nx * over * (wb / (wa + wb));
        a.z -= nz * over * (wb / (wa + wb));
        b.x += nx * over * (wa / (wa + wb));
        b.z += nz * over * (wa / (wa + wb));
        if (a.team === b.team) continue;
        const h = this.holder === a ? a : this.holder === b ? b : null;
        if (h && !h.shot.kind) {
          const s = h === a ? 1 : -1;
          const into = (h.vx * nx + h.vz * nz) * s;
          if (into > 0) {
            const k = lerp(0.95, 0.6, h.r.handle / 99);
            h.vx -= nx * into * s * k;
            h.vz -= nz * into * s * k;
          }
        }
      }
  }

  /** Leaps, shots and moves in progress. */
  private act(m: Player, dt: number) {
    const mv = m.move;
    if (mv.kind) {
      const was = mv.t;
      mv.t += dt;
      if (was < MOVE_TIME / 2 && mv.t >= MOVE_TIME / 2) this.g.sound.bounce(0.7);
      if (mv.t >= MOVE_TIME) {
        if (mv.kind !== "hesi") m.side = mv.from === 1 ? -1 : 1;
        mv.kind = "";
        m.bounce = Math.PI / 2;
      }
    }
    const s = m.shot;
    if (s.kind && this.phase !== "check") {
      s.t += dt;
      if (s.kind === "dunk" || s.kind === "layup") {
        const run = s.kind === "dunk" ? 0.62 : LAYUP * 0.95;
        const u = Math.min(1, s.t / run);
        const k = u * (2 - u);
        m.x = lerp(s.fx, s.tx, k);
        m.z = lerp(s.fz, s.tz, k);
        m.vx = m.vz = 0;
        if (s.kind === "dunk" && !s.done && s.t >= 0.6) this.slam(m);
      }
      if (!s.done && s.kind !== "dunk") {
        const len = s.kind === "layup" ? LAYUP : JUMPER;
        // Held all the way: it goes when it goes.
        if (s.release < 0 && s.t >= len * 1.14) s.release = s.t;
        if (s.release >= 0 && s.t >= s.release) this.release(m);
      }
    }
    const l = m.leap;
    if (l.why) {
      // He hangs with the ball until it leaves his hand.
      l.t += dt;
      const u = l.t / l.dur;
      const rise = l.why === "shot" && (s.kind === "jumper" || s.kind === "fade") ? clamp((l.t - 0.2) / (l.dur - 0.2), 0, 1) : u;
      m.card.lift = u >= 1 ? 0 : Math.sin(Math.min(1, rise) * Math.PI) * l.high;
      if (u >= 1) {
        l.why = "";
        m.card.lift = 0;
        if (s.kind) {
          s.kind = "";
          if (this.holder === m && this.phase === "live") {
            // Came down with it.
            m.side = 1;
          }
        }
      }
    } else m.card.lift = 0;
  }

  // ------------------------------------------------------------------ everybody else's head

  private think(m: Player, dt: number) {
    m.ai.think -= dt;
    m.ai.wait = Math.max(0, m.ai.wait - dt);
    if (this.phase === "dead") {
      this.steer(m, 0, 0, dt, 4);
      return;
    }
    if (m.shot.kind) {
      if (m.shot.kind === "jumper") this.steer(m, 0, 0, dt, 9);
      return;
    }
    if (m.stumble > 0) return;
    if (this.phase === "loose" || (this.phase === "air" && this.t > 0.25)) return this.chase(m, dt);
    const off = this.onIt().team === m.team;
    if (this.holder === m) this.handle(m, dt);
    else if (off) this.space(m, dt);
    else this.guard(m, dt);
  }

  /** Whose play it is: the man with it, the man it is on its way to, or the man who just let it go. */
  private onIt(): Player {
    return this.holder ?? (this.phase === "pass" ? this.passing.to : this.flight.by) ?? this.men.find((q) => q.team === this.poss)!;
  }

  private go(m: Player, x: number, z: number, dt: number, run: boolean, slow = 1) {
    const dx = x - m.x;
    const dz = z - m.z;
    const d = Math.hypot(dx, dz);
    m.sprint = run && m.gas > 0.12 && d > 1.2;
    const top = this.pace(m, this.holder === m) * slow;
    const v = Math.min(top, d * 5);
    if (d < 0.08) this.steer(m, 0, 0, dt, 12);
    else this.steer(m, (dx / d) * v, (dz / d) * v, dt, 10);
  }

  /** Ball off the rim: get to where it comes down, and up for it. */
  private chase(m: Player, dt: number) {
    if (m.leap.why) return;
    const h = this.hoop;
    let x = this.p.x;
    let z = this.p.z;
    if (this.phase === "air") {
      // Not up yet: box out between the shooter's miss and the rim.
      x = h.x + (m.team === this.poss ? 1.4 : -0.9) * (m.id % 2 ? 1 : -1);
      z = h.z + 1.7 + (m.team === this.poss ? 1 : 0);
    } else {
      const fall = (this.v.y + Math.sqrt(Math.max(0, this.v.y ** 2 + 2 * G * Math.max(0, this.p.y - FLOOR - 1.9)))) / G;
      x += this.v.x * Math.min(0.8, fall);
      z += this.v.z * Math.min(0.8, fall);
      const d = Math.hypot(this.p.x - m.x, this.p.z - m.z);
      const top = FLOOR + m.h * 1.24;
      if (d < 0.95 && this.p.y > top && this.p.y < top + 0.8 && this.v.y < 0.5 && m.ai.think <= 0) {
        m.ai.think = 0.5;
        if (this.rand() < lerp(0.35, 0.85, m.r.defense / 99)) this.jump(m, "board");
      }
    }
    // One of a side goes for a ball on the floor; the other keeps his man.
    this.go(m, x, z, dt, true, m.ai.wait > 0 ? 0.3 : 0.94);
  }

  /** With the ball. */
  private handle(m: Player, dt: number) {
    const h = this.hoop;
    const d = this.toHoop(m);
    const a = m.ai;
    if (m.leap.why) return;
    if (!this.cleared) {
      const ux = (m.x - h.x) / (d || 1);
      this.go(m, h.x + clamp(ux * 6.6, -5, 5), h.z + 6.9, dt, true);
      if (this.toHoop(m) > ARC + 0.05) a.think = 0.25;
      return;
    }
    const cover = this.coverage(m);
    const { who, d: gap } = this.guardOf(m);
    const iq = this.iq(m);
    // His man has left his feet, reached or lost his balance: go, now, without waiting to think about it.
    if (who && a.plan !== "drive" && gap < 2.3 && d > 2 && m.gas > 0.12 && (who.leap.why === "block" || who.stumble > 0.15 || (who.reach > 0 && iq > 0.4)) && this.rand() < iq * 7 * dt) {
      a.plan = "drive";
      a.think = 0.35;
    }
    if (a.think <= 0) {
      a.think = 0.2 + this.rand() * 0.22;
      if (a.plan === "shoot" && d < 7.4) {
        a.plan = "";
        return this.pullUp(m, cover);
      }
      const range = d > ARC ? d < 7.6 : true;
      const late = this.clock < 3.2;
      const lane = this.laneOpen(m);
      const beat = !!who && this.toHoop(who) > d - 0.2;
      const mate = this.mateOf(m);
      if (d < 3.4 && (lane || beat || late || this.rand() < 0.25)) return this.finishAt(m);
      // What each thing he could do is worth in points, as near as he can judge it.
      const guess = () => 1 + (this.rand() - 0.5) * (1.3 - iq);
      // A hand that is near will be nearer by the time it is out of his: count it now.
      const hand = lerp(cover, Math.max(cover, clamp((2.9 - gap) / 1.7, 0, 0.85) * (who && who.stumble > 0.15 ? 0 : 1)), iq);
      const jumper = range && d > 2.6 ? this.worth(m, hand) * (d > ARC && hand > 0.12 ? 0.68 : 1) * guess() : 0;
      const atRim = m.gas > 0.2 ? 2 * clamp(0.36 + (m.r.rim - 50) / 115, 0.25, 0.82) * (beat ? 1 : lane ? 0.88 : 0.55) * guess() : 0;
      const dish = mate && this.phase === "live" && this.toHoop(mate) < 7.4 && this.passOpen(m, mate) ? this.worth(mate, this.coverage(mate)) * 1.08 * guess() : 0;
      // Early in the clock only a good look will do; the bar comes down as it runs out.
      const bar = lerp(0.3, lerp(0.9, 1.05, iq), clamp((this.clock - 2) / 8, 0, 1));
      const best = Math.max(jumper, atRim, dish);
      if (range && d > 2.6 && (late || (jumper >= best && jumper > bar))) return this.pullUp(m, cover);
      if (mate && dish >= best && dish > bar && this.rand() < 0.75) return this.pass(m, mate);
      if (atRim >= best && atRim > Math.min(bar, 0.85)) a.plan = "drive";
      else if (who && gap < 1.9 && this.rand() < lerp(0.1, 0.5, m.r.handle / 99) && m.sinceMove > 0.8) {
        const side = this.rand() < 0.5 ? -1 : 1;
        const back = this.rand() < 0.18 && d < 6.4;
        this.dribbleMove(m, side, back ? 0.9 : -0.2);
        a.plan = back ? "shoot" : "drive";
        a.think = 0.28;
        return;
      } else if (a.plan !== "drive" || this.rand() < 0.3) {
        a.plan = "probe";
        // Looks at a few places on the floor and dribbles for the one with the most room to work.
        let top = -9;
        for (let k = 0; k < (iq > 0.45 ? 5 : 2); k++) {
          const ang = clamp(Math.atan2(m.x - h.x, m.z - h.z) + (this.rand() - 0.5) * 1.5, -1.2, 1.2);
          const rad = 4.6 + this.rand() * 2.6;
          const x = h.x + Math.sin(ang) * rad;
          const z = h.z + Math.cos(ang) * rad;
          let room = 4;
          for (const q of this.men) if (q !== m) room = Math.min(room, Math.hypot(q.x - x, q.z - z));
          room += (rad > ARC ? m.r.three - m.r.mid : 0) / 25;
          if (room > top) {
            top = room;
            a.tx = x;
            a.tz = z;
          }
        }
      }
    }
    if (m.move.kind) return;
    if (a.plan === "drive") this.go(m, h.x, h.z + 0.9, dt, true);
    else this.go(m, a.tx || m.x, a.tz || m.z, dt, false, 0.62);
  }

  /** The points a jumper from where he stands is good for, on average. */
  private worth(m: Player, cover: number) {
    const d = this.toHoop(m);
    const p = clamp(0.24 + ((d > ARC ? m.r.three : m.r.mid) - 45) / 105 - Math.max(0, d - 4) * 0.028, 0.12, 0.8);
    return p * (1 - cover * 0.62) * (m.gas < 0.2 ? 0.85 : 1) * (d > ARC ? 3 : 2);
  }

  /** Is there a line to throw it down, with nobody stood in it? */
  private passOpen(from: Player, to: { x: number; z: number }) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const l = dx * dx + dz * dz || 1;
    return this.foes(from).every((q) => {
      const u = ((q.x - from.x) * dx + (q.z - from.z) * dz) / l;
      return u < 0.12 || u > 0.92 || Math.hypot(q.x - from.x - dx * u, q.z - from.z - dz * u) > 0.7;
    });
  }

  private pullUp(m: Player, cover: number) {
    const d = this.toHoop(m);
    const skill = d > ARC ? m.r.three : m.r.mid;
    // Up with it and down again, when there is somebody to send flying.
    // Against Benji it depends on Benji: somebody who jumps at everything gets faked a lot.
    const guard = this.guardOf(m).who;
    const bait = guard?.human ? this.read.jumps * 0.8 * this.iq(m) : 0;
    if (guard?.human) this.read.jumps *= 0.88;
    if (cover > 0.3 && this.clock > 4 && this.rand() < m.r.handle / 420 + bait) {
      this.pumpFake(m);
      m.ai.think = 0.34;
      m.ai.plan = "drive";
      return;
    }
    this.rise(m);
    m.shot.kind = m.shot.kind === "layup" || m.shot.kind === "dunk" ? "jumper" : m.shot.kind;
    m.leap = { why: "shot", t: 0, dur: 0.92, high: 0.42 };
    const p = clamp(0.24 + (skill - 45) / 105 - Math.max(0, d - 4) * 0.028, 0.12, 0.8);
    m.shot.release = JUMPER * (0.7 + this.rand() * 0.12);
    this.gradeAi(m, p);
  }

  private finishAt(m: Player) {
    const h = this.hoop;
    const d = this.toHoop(m) || 1;
    m.vx = ((h.x - m.x) / d) * 4;
    m.vz = ((h.z - m.z) / d) * 4;
    m.sprint = m.gas > 0.2;
    this.rise(m);
    if (m.shot.kind === "dunk") return;
    m.shot.release = LAYUP * SWEET;
    this.gradeAi(m, clamp(0.36 + (m.r.rim - 50) / 115, 0.25, 0.82));
  }

  /** How his release comes out: on the button as often as he is good for, less with a hand there. */
  private gradeAi(m: Player, p: number) {
    const kind = m.shot.kind as Shot;
    const half = this.window(m, kind);
    const k = p * (1 - this.coverage(m) * 0.62) * (m.gas < 0.2 ? 0.85 : 1);
    m.shot.e = this.rand() < k ? (this.rand() - 0.5) * half : (this.rand() < 0.5 ? -1 : 1) * (half + 0.03 + this.rand() * 0.13);
  }

  /** Off the ball: get open. Spots on the arc, and a cut when his man turns his head. */
  private space(m: Player, dt: number) {
    const h = this.hoop;
    const a = m.ai;
    const b = this.onIt();
    if (a.think <= 0) {
      a.think = 1 + this.rand() * 1.3;
      const away = b.x > h.x ? -1 : 1;
      const iq = this.iq(m);
      const { who, d: loose } = this.guardOf(m);
      // His man has wandered off or got the wrong side of him: that is the moment to cut.
      const asleep = !!who && (loose > 2.2 || this.toHoop(who) > this.toHoop(m));
      if (this.cleared && this.rand() < (asleep ? 0.3 + iq * 0.45 : 0.2)) {
        a.tx = h.x + away * 0.9;
        a.tz = h.z + 1.6;
        a.run = true;
        a.think = 0.9;
      } else {
        const spots: [number, number][] = [
          [6.1, 1.6],
          [5, 4.6],
          [2.4, 6.5],
          [3, 3.4],
        ];
        // Where nobody is, off the ball, with a line back to it, and where his shot is good from.
        let top = -9;
        for (const s of spots) {
          const x = h.x + away * s[0];
          const z = h.z + s[1];
          let w = this.rand() * (1.6 - iq);
          let room = 3.5;
          for (const q of this.foes(m)) if (q !== who) room = Math.min(room, Math.hypot(q.x - x, q.z - z));
          w += (room * 0.5 + Math.min(4, Math.hypot(b.x - x, b.z - z)) * 0.25) * iq;
          if (this.passOpen(b, { x, z })) w += 0.8 * iq;
          w += ((Math.hypot(s[0], s[1]) > ARC ? m.r.three : m.r.mid) / 50) * iq;
          if (w > top) {
            top = w;
            a.tx = x;
            a.tz = z;
          }
        }
        a.run = this.rand() < 0.4;
      }
    }
    this.go(m, a.tx, a.tz, dt, a.run, 0.9);
  }

  /** On defence: between his man and the rim, a beat behind him, with a hand up when it matters. */
  private guard(m: Player, dt: number) {
    const h = this.hoop;
    const ball = this.onIt();
    const them = this.men.filter((q) => q.team !== m.team);
    const us = this.men.filter((q) => q.team === m.team);
    // Each takes the nearer of the two, and nobody takes the same one.
    let man = them[0]!;
    if (them.length > 1) {
      const other = us.find((q) => q !== m)!;
      const near = (q: Player, t: Player) => Math.hypot(q.x - t.x, q.z - t.z);
      const straight = near(m, them[0]!) + near(other, them[1]!);
      const crossed = near(m, them[1]!) + near(other, them[0]!);
      man = straight <= crossed + (m.id > other.id ? 0.001 : 0) ? them[0]! : them[1]!;
      // His partner is beaten: leave the man and stand in the road.
      if (man !== ball && this.holder && this.toHoop(ball) < 4.4 && this.laneOpen(ball) && m.r.defense > 55) man = ball;
    }
    if (m.leap.why) {
      this.steer(m, 0, 0, dt, 5);
      return;
    }
    // Between him and the rim or not, he gets a hand up on anybody going in.
    // Up for the shot. How soon he goes is how good he is.
    const s = man.shot;
    const gap = Math.hypot(man.x - m.x, man.z - m.z);
    if (s.kind && !s.done && gap < 2.2) {
      const when = s.kind === "dunk" || s.kind === "layup" ? 0.12 : lerp(0.46, 0.27, m.r.defense / 99);
      if (s.t >= when && m.ai.charge !== s.fx + s.fz) {
        m.ai.charge = s.fx + s.fz;
        if (this.rand() < lerp(0.45, 0.92, m.r.defense / 99)) return this.jump(m, "block");
      }
    }
    // Where his man was a moment ago.
    const lag = Math.min(man.past.length - 1, Math.round(lerp(11, 2, m.r.defense / 99)));
    const at = man.past[Math.max(0, man.past.length - 1 - lag)] ?? man;
    const dx = h.x - at.x;
    const dz = h.z - at.z;
    const d = Math.hypot(dx, dz) || 1;
    const onBall = man === ball;
    let space = onBall ? (d > ARC + 0.8 ? 1.5 : d > 3 ? 1.12 : 0.9) : 1.9;
    // Shooters are crowded, drivers are given a step.
    // Benji by what he has actually been doing; anybody else by what they are known for.
    const n = this.read.three + this.read.mid + this.read.rim;
    const known = clamp((man.r.three - man.r.rim + 20) / 40, 0, 1);
    const shoots = man.human && n > 2 ? lerp(known, clamp(0.5 + ((this.read.three + this.read.mid * 0.4 - this.read.rim) / n) * 0.7, 0, 1), this.iq(m)) : known;
    space *= lerp(1.14, 0.84, shoots);
    let tx = at.x + (dx / d) * space;
    let tz = at.z + (dz / d) * space;
    if (onBall && man.human) {
      // Sits on the side he likes to go, so he has to beat them with the other one.
      const lean = this.read.way * 0.34 * this.iq(m);
      tx += (-dz / d) * lean;
      tz += (dx / d) * lean;
    }
    if (!onBall) {
      tx = lerp(tx, ball.x, 0.16);
      tz = lerp(tz, ball.z, 0.16);
    }
    const behind = this.toHoop(m) > this.toHoop(man) + 0.1;
    this.go(m, tx, tz, dt, behind || Math.hypot(tx - m.x, tz - m.z) > 1.7, m.ai.wait > 0 ? 0.18 : lerp(0.96, 1.16, m.r.defense / 99));
    if (onBall && this.holder === man && gap < 1.25 && m.reachCool <= 0 && !man.shot.kind) {
      const loose = man.move.kind ? 1.1 : Math.hypot(man.vx, man.vz) < 0.6 ? 0.5 : 0.12;
      if (this.rand() < loose * lerp(0.3, 1.1, m.r.defense / 99) * dt) this.reachFor(m);
    }
  }

  // ------------------------------------------------------------------ showing it

  private draw(dt: number) {
    const g = this.g;
    const h = this.hoop;
    const eye = g.camera.position;
    for (const m of this.men) {
      const c = m.card;
      const v = Math.hypot(m.vx, m.vz);
      const has = this.holder === m;
      const s = m.shot;
      // Which way he is turned: at the rim to shoot, at his man on defence, the way he is going otherwise.
      let face = m.face;
      if (s.kind) face = Math.atan2(h.x - m.x, h.z - m.z);
      else if (!has && this.phase !== "loose" && this.holder && this.holder.team !== m.team && v < 3.4) face = Math.atan2(this.holder.x - m.x, this.holder.z - m.z);
      else if (v > 0.8) face = Math.atan2(m.vx, m.vz);
      else if (has) face = Math.atan2(h.x - m.x, h.z - m.z);
      const turn = Math.atan2(Math.sin(face - m.face), Math.cos(face - m.face));
      m.face += turn * damp(14, dt);
      const running = v > 0.8;
      const near = this.holder && this.holder.team !== m.team && Math.hypot(this.holder.x - m.x, this.holder.z - m.z) < 3.4;
      let pose: string | null;
      if (s.kind === "dunk") pose = s.t > 0.16 ? (c.has("dunk") ? "dunk" : "shoot") : "drive";
      else if (s.kind === "layup") pose = s.t > LAYUP * 0.42 ? "shoot" : "drive";
      else if (s.kind || m.leap.why === "fake" || m.leap.why === "block" || m.leap.why === "board") pose = "shoot";
      else if (this.phase === "over" && m.team === (this.score[0] > this.score[1] ? 0 : 1)) pose = "cheer";
      else if (running) pose = "drive";
      else pose = near && !has ? "ready" : null;
      if (pose && !c.has(pose)) pose = null;
      const down = m.stumble > 0 ? Math.min(1, m.stumble * 3) : 0;
      c.tilt = down * (m.floored ? 1.05 : 0.4) * (m.id % 2 ? 1 : -1);
      if (m.move.kind) c.tilt = -m.move.from * Math.sin(Math.min(1, m.move.t / MOVE_TIME) * Math.PI) * 0.15;
      if (m.reach > 0) c.tilt = Math.sin((m.reach / 0.3) * Math.PI) * 0.2;
      c.squash = m.floored ? down * 0.12 : m.leap.why === "" && m.leap.t > 0 && v < 0.4 ? 0 : 0;
      if (m.human) {
        g.pos.x = m.x;
        g.pos.z = m.z;
        g.vel.x = g.vel.z = 0;
        g.heading = m.face;
        c.speed = v;
        c.pose = pose;
      } else {
        c.place(m.x, m.z);
        c.heading = m.face;
        c.speed = v;
        c.pose = pose;
        c.update(dt, eye, g.tint, FLOOR);
      }
      const r = this.rings[m.id]!;
      r.position.set(m.x, FLOOR + 0.03, m.z);
      const mat = r.material as THREE.MeshBasicMaterial;
      mat.opacity = has ? 0.95 : 0.5;
      r.scale.setScalar(has ? 1.12 + Math.sin(this.now * 6) * 0.05 : 1);
    }
    // Wind: the gold ring round him drains as he runs.
    this.gasRing.position.set(this.me.x, FLOOR + 0.032, this.me.z);
    const whole = Math.max(1, Math.round(this.me.gas * 40)) * 6;
    this.gasRing.geometry.setDrawRange(0, whole);
    (this.gasRing.material as THREE.MeshBasicMaterial).color.set(this.takeover > 0 ? 0xff7a1e : this.me.gas < 0.25 ? 0xff4a4a : 0xffd23a);

    this.place(dt);
    // The meter.
    const s = this.me.shot;
    const showing = this.holder === this.me && !!s.kind && s.kind !== "dunk" && !s.done;
    this.meter.visible = showing;
    g.live.meter = 0;
    if (showing) {
      const len = s.kind === "layup" ? LAYUP : JUMPER;
      const half = this.window(this.me, s.kind as Shot);
      const u = clamp(s.t / len, 0, 1.14);
      const H = 1.2;
      const y = (k: number) => (k / 1.14 - 0.5) * H;
      this.meter.position.set(this.me.x + 0.72, FLOOR + 1.1 + this.me.card.lift * 0.6, this.me.z + 0.05);
      this.meter.quaternion.copy(g.camera.quaternion);
      this.meter.scale.setScalar(1.22);
      this.meterGreen.scale.y = (half * 2 * H) / 1.14;
      this.meterGreen.position.y = y(SWEET);
      const top = y(u);
      this.meterFill.scale.y = Math.max(0.01, top + H / 2);
      this.meterFill.position.y = (top - H / 2) / 2;
      const inGreen = Math.abs(u - SWEET) <= half;
      this.meterFillMat.color.set(inGreen ? 0xd8ffce : u > SWEET ? 0xff7a5a : 0xffffff);
      this.meterFillMat.opacity = 0.85;
      g.live.meter = Math.min(1, u);
      g.live.sweetLo = SWEET - half;
      g.live.sweetHi = SWEET + half;
    }
    if (this.netKick > 0) {
      this.netKick = Math.max(0, this.netKick - dt * 2.4);
      const k = Math.sin(this.netKick * 14) * this.netKick;
      this.net.scale.set(1 - k * 0.16, 1 + k * 0.3, 1 - k * 0.16);
    }
  }

  /** The ball: in a hand, on the bounce, or wherever it has got to. */
  private place(dt: number) {
    const b = this.ball.position;
    const m = this.holder;
    const h = this.hoop;
    if (m) {
      const hx = h.x - m.x;
      const hz = h.z - m.z;
      const s = m.shot;
      const f = m.face;
      const fx = Math.sin(f);
      const fz = Math.cos(f);
      const rx = -fz;
      const rz = fx;
      if (s.kind || m.leap.why === "fake") {
        const up = s.kind === "layup" ? clamp(s.t / (LAYUP * 0.6), 0, 1) : clamp(s.t / 0.3, 0, 1);
        const d = Math.hypot(hx, hz) || 1;
        const y = FLOOR + m.card.lift + (m.leap.why === "fake" ? m.h * 0.98 : lerp(1, m.h + 0.27, up));
        b.set(m.x + (hx / d) * 0.24, y, m.z + (hz / d) * 0.24);
      } else if (m.move.kind) {
        const mv = m.move;
        const u = Math.min(1, mv.t / MOVE_TIME);
        const across = mv.kind === "hesi" ? mv.from : Math.cos(u * Math.PI) * mv.from;
        const drop = Math.abs(Math.cos(u * Math.PI));
        const mid = Math.sin(u * Math.PI);
        const depth = mv.kind === "cross" ? 0.16 + mid * 0.3 : mv.kind === "legs" ? 0.2 - u * 0.36 : mv.kind === "back" ? 0.16 - mid * 0.52 : 0.2;
        b.set(m.x + rx * 0.44 * across + fx * depth, FLOOR + R + drop * drop * 0.66, m.z + rz * 0.44 * across + fz * depth);
      } else {
        const v = Math.hypot(m.vx, m.vz);
        const was = Math.sin(m.bounce);
        m.bounce += dt * (6.4 + v * 0.75);
        const now = Math.sin(m.bounce);
        const lift = Math.abs(now);
        b.set(m.x + rx * 0.4 * m.side + fx * (0.16 + v * 0.03), FLOOR + R + lift * 0.74, m.z + rz * 0.4 * m.side + fz * (0.16 + v * 0.03));
        if (was * now < 0) this.g.sound.bounce(m.human ? 0.36 : 0.16);
      }
      this.p.copy(b);
      this.spin += dt * 6;
    } else b.copy(this.p);
    this.ball.rotation.set(-this.spin, 0, 0);
    const hot = this.takeover > 0 && (m?.human || this.flight.by?.human);
    this.ballMat.emissiveIntensity = lerp(this.ballMat.emissiveIntensity, hot ? 2 : 0.8, damp(6, dt));
    this.trail.visible = this.phase === "air" && !this.flight.touched;
    if (this.trail.visible) {
      this.trailPos.copyWithin(3, 0, 25 * 3);
      this.trailPos.set([this.p.x, this.p.y, this.p.z], 0);
      (this.trail.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.trail.material as THREE.LineBasicMaterial).color.setRGB(hot ? 3.4 : 2.4, hot ? 0.8 : 1.3, hot ? 0.12 : 0.35);
    }
  }

  /** The lens: high behind the play, sliding with the ball, dropping in for the big ones. */
  private aim(dt: number, snap: boolean) {
    const g = this.g;
    const h = this.hoop;
    const c = this.court;
    const b = this.holder ?? this.p;
    // Mostly the ball, always some of him: he can see himself wherever he is.
    const fx = lerp(b.x, this.me.x, 0.45);
    const fz = lerp(b.z, this.me.z, 0.45);
    const k = snap ? 1 : damp(4.2, dt);
    this.focus.x += (fx - this.focus.x) * k;
    this.focus.z += (fz - this.focus.z) * k;
    const near = clamp(this.pushIn, 0, 1);
    const back = lerp(7.4, 4.9, near);
    this.camAt.set(lerp(c.cx, this.focus.x, 0.72), FLOOR + lerp(3.25, 1.7, near), Math.min(Math.max(this.focus.z, h.z + 3) + back, c.cz + c.halfL + 1));
    this.lookAt.set(lerp(this.focus.x, h.x, 0.4), FLOOR + lerp(1.45, 2.1, near), lerp(this.focus.z, h.z, 0.42));
    if (snap) g.camera.position.copy(this.camAt);
    else g.camera.position.lerp(this.camAt, damp(5, dt));
    if (this.shake > 0) {
      g.camera.position.x += Math.sin(this.now * 71) * this.shake * 0.045;
      g.camera.position.y += Math.sin(this.now * 93) * this.shake * 0.045;
    }
    g.camera.lookAt(this.lookAt);
    if (g.camera.fov !== 47) {
      g.camera.fov = 47;
      g.camera.updateProjectionMatrix();
    }
    g.camYaw = Math.PI;
  }

  // ------------------------------------------------------------------ the end of it

  private finish() {
    if (this.finished) return;
    this.finished = true;
    const g = this.g;
    this.phase = "over";
    this.t = 0;
    const won = this.score[0] > this.score[1];
    const s = this.me.s;
    const key = `live_${this.size}`;
    const was = g.save.best[key] ?? 0;
    if (won) g.save.best[key] = was + 1;
    const high = g.save.best.live_pts ?? 0;
    const record = s.pts > high;
    if (record) g.save.best.live_pts = s.pts;
    // Skill points: for showing up, for what he did, and for winning.
    const marks = s.pts + s.ast * 2 + s.reb + (s.stl + s.blk) * 2;
    const points = 1 + Math.floor(marks / 6) + (won ? 3 : 0);
    g.save.best[POINTS] = (g.save.best[POINTS] ?? 0) + points;
    const k = g.wearing("fresh_black") ? 1.15 : 1;
    const got = won ? g.earn(Math.round((90 + this.size * 30 + Math.min(4, was) * 35) * k), 8 + this.size * 2) : g.earn(20, 2);
    if (won) g.award("sackrow_11");
    // A live run counts for the court step of the story by what he scored.
    g.emit("versus", won ? 1 : 0, Math.min(3, was));
    g.emit("hoops", s.pts, this.me.row);
    if (won) g.sound.cheer();
    const pct = s.fga ? Math.round((s.fgm / s.fga) * 100) : 0;
    const letter = marks >= 28 ? "A+" : marks >= 22 ? "A" : marks >= 17 ? "B+" : marks >= 12 ? "B" : marks >= 7 ? "C" : "D";
    const foe = this.men.filter((m) => m.team === 1).map((m) => m.name).join(" & ");
    g.showResults(
      {
        win: won,
        title: won ? "THAT'S GAME" : "THEY GOT YOU",
        sub: won ? `${foe} want a rematch.` : `${foe} hold the court. Run it back.`,
        rows: [
          ["Final", `${this.score[0]} - ${this.score[1]}`],
          ["Your line", `${s.pts} pts  ${s.reb} reb  ${s.ast} ast`],
          ["Shooting", `${s.fgm} of ${s.fga}  (${pct}%)  ·  ${s.tpm} threes`],
          ["Steals / blocks", `${s.stl} / ${s.blk}`],
          ["Grade", letter],
          ["Skill points", `+${points}  ·  ${g.save.best[POINTS]} to spend`],
        ],
        pay: got.dollars,
        respect: got.respect,
        tickets: 0,
        record,
        again: "Run it back",
      },
      () => this.start(this.size),
      () => this.leave(),
    );
  }

  private leave() {
    const g = this.g;
    this.group.visible = false;
    for (const c of this.cards) if (c) c.visible = false;
    for (const c of this.cards) if (c) c.group.visible = false;
    this.net.scale.set(1, 1, 1);
    g.benji.lift = 0;
    g.benji.tilt = 0;
    g.benji.squash = 0;
    g.pos.z = Math.min(this.court.cz + this.court.halfL - 1, this.me.z + 2);
    g.heading = Math.PI;
    g.camYaw = Math.PI;
    g.end("walk");
  }

  quit() {
    this.leave();
  }

  hud(h: HudState) {
    const m = this.me;
    // Asked before the first whistle: there is nobody on the floor yet.
    if (!m) return;
    const has = this.holder === m;
    const theirs = !!this.holder && this.holder.team === 1;
    const d = this.toHoop(m);
    h.ball = {
      size: this.size,
      us: this.score[0],
      them: this.score[1],
      to: TARGET,
      names: [this.size === 1 ? "BENJI" : `BENJI & ${this.men[1]!.name.toUpperCase()}`, this.men.filter((q) => q.team === 1).map((q) => q.name.toUpperCase()).join(" & ")],
      poss: this.phase === "loose" || this.phase === "air" ? -1 : this.poss,
      clock: Math.max(0, Math.ceil(this.clock)),
      gas: m.gas,
      call: this.call,
      grade: this.grade,
      clear: this.cleared || this.poss !== 0,
      takeover: this.takeover > 0,
      ovr: overall(m.r),
      line: `${m.s.pts} PTS  ${m.s.reb} REB  ${m.s.ast} AST`,
      acts: {
        shoot: has ? (d < 4 ? "Finish" : d > ARC ? "Three" : "Shoot") : this.phase === "loose" || this.phase === "air" ? "Board" : "Block",
        pass: has ? (this.size === 2 ? "Pass" : "") : theirs ? "Steal" : this.size === 2 ? "Call" : "Steal",
      },
    };
    if (this.court && this.g.city.anchors.score && this.court === this.g.courtShape("river")) this.g.city.anchors.score.set(this.score[0], this.score[1], `TO ${TARGET}`);
  }

  /** For the checks: what is going on, in plain numbers. */
  peek() {
    return {
      phase: this.phase,
      score: [...this.score],
      holder: this.holder?.name ?? null,
      poss: this.poss,
      clock: this.clock,
      cleared: this.cleared,
      men: this.men.map((m) => ({ name: m.name, team: m.team, x: m.x, z: m.z, gas: m.gas, stats: { ...m.s }, shot: m.shot.kind, stumble: m.stumble })),
      ball: this.p.toArray(),
    };
  }
}
