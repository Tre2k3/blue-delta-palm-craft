import * as THREE from "three";
import { buildCarShell, type CarShell } from "../actors/carshell";
import { Troupe, type Act, type Stop } from "../actors/crowd";
import { PEDS } from "../assets/cast";
import type { CarKind } from "../actors/vehicle";
import type { HudState } from "../core/types";
import { clamp, rng } from "../core/util";
import type { Game } from "../game";
import { Batch } from "../gfx/batch";
import { Frame, MAT, YAW, addSolid, emissiveMat, neon, poolMat, sign, std, type BuildCtx } from "../world/kit";
import { CURB, RACE_MEET } from "../world/map";
import { Machine } from "./floor";

const Y0 = CURB;
/** The paved apron off Riverside, right beside the start line. */
export const MEET = { x: RACE_MEET.x + 13, z: -165.5 };

type Show = { name: string; owner: string; line: string; kind: CarKind; color: number; glow: number; dx: number; row: 0 | 1; trick: "hop" | "rev" | "lights" };
const CARS: Show[] = [
  { name: "Emerald City", owner: "Big Lou", line: "Four pumps, ten batteries. Stand back from the front.", kind: "coupe", color: 0x0f6a3a, glow: 0x39ff14, dx: -13.5, row: 0, trick: "hop" },
  { name: "Midnight Beale", owner: "Tasha", line: "Did every inch of this in my mama's garage.", kind: "sedan", color: 0x14161c, glow: 0xb04cff, dx: -4.5, row: 0, trick: "rev" },
  { name: "Gold Tooth", owner: "Slim", line: "It's not yellow. Say gold.", kind: "coupe", color: 0xc08a1e, glow: 0xffb400, dx: 4.5, row: 0, trick: "hop" },
  { name: "The Deacon", owner: "Rev", line: "Sunday morning it's church. Saturday night it's this.", kind: "suv", color: 0x0c0d10, glow: 0xff3b3b, dx: 13.5, row: 0, trick: "lights" },
  { name: "Cotton Candy", owner: "Kiki", line: "Pink in the day, blue at night. Look at it from the side.", kind: "coupe", color: 0xd8528e, glow: 0xff5ad1, dx: -13.5, row: 1, trick: "hop" },
  { name: "River Blue", owner: "Dre", line: "Listen to that. That's not a tape.", kind: "sedan", color: 0x0f49b8, glow: 0x2ac8ff, dx: -4.5, row: 1, trick: "rev" },
  { name: "Bone", owner: "Mr. Otis", line: "Bought it new. Yes, I'm that old.", kind: "coupe", color: 0xe6dfcc, glow: 0xffe2a0, dx: 4.5, row: 1, trick: "lights" },
  { name: "Whitehaven Red", owner: "Pooh", line: "Fifteens in the back. You'll feel it in your teeth.", kind: "suv", color: 0x9a1420, glow: 0xff5a1e, dx: 13.5, row: 1, trick: "rev" },
];

type Parked = Show & { shell: CarShell; pivot: THREE.Group; x: number; z: number; yaw: number; lift: number; v: number; t: number; rear: number };

/** The car meet by the start line: eight cars, their owners, a DJ, and a hop contest. */
export class CarMeet {
  private cars: Parked[] = [];
  private root = new THREE.Group();
  private people: Troupe;
  private wash: THREE.MeshBasicMaterial[] = [];
  readonly hop: HopContest;

  constructor(private g: Game) {
    g.city.exterior.add(this.root);
    this.gear();
    for (const c of CARS) {
      const shell = buildCarShell(c.kind, c.color, null);
      const x = MEET.x + c.dx;
      const z = MEET.z + (c.row ? -6.6 : 6.6);
      const yaw = (c.row ? 0 : Math.PI) + (c.dx > 0 ? -1 : 1) * (c.row ? 1 : -1) * 0.2;
      // Hung from the back axle, so the front can come up off the ground.
      const rear = shell.wheels.reduce((m, w) => Math.min(m, w.position.z), 0);
      const pivot = new THREE.Group();
      pivot.rotation.order = "YXZ";
      pivot.rotation.y = yaw;
      pivot.position.set(x + Math.sin(yaw) * rear, Y0, z + Math.cos(yaw) * rear);
      shell.root.position.set(0, 0, -rear);
      pivot.add(shell.root);
      this.root.add(pivot);
      addSolid({ solids: g.city.solids } as BuildCtx, x - 1.35, x + 1.35, z - 2.6, z + 2.6);
      this.cars.push({ ...c, shell, pivot, x, z, yaw, lift: 0, v: 0, t: 0, rear });
      const nose = 2.6;
      const side = c.dx > 0 ? -1.9 : 1.9;
      const sx = x + Math.sin(yaw) * nose * 0.6 + side;
      const sz = z + Math.cos(yaw) * nose * 0.6;
      g.addSpot("street", sx, sz, 1.5, () => `${c.name}: ${c.trick === "hop" ? "hit the switches" : c.trick === "rev" ? "ask to hear it" : "light it up"}`, () => this.show(this.cars[CARS.indexOf(c)]!));
    }
    this.hop = new HopContest(g, this.cars[0]!, this.cars[4]!);
    g.addSpot("street", MEET.x, MEET.z, 2.2, "Enter the hop contest", () => {
      g.begin(this.hop, "whack");
      this.hop.start();
    });

    this.people = new Troupe(g.city.exterior, g.city.solids, null, 97);
    const at = (x: number, z: number, fx: number, fz: number, act: Act, stay: [number, number]): Stop => ({ x, z, fx, fz, act, stay });
    const stops: Stop[] = [];
    for (const c of this.cars) {
      const s = c.row ? 1 : -1;
      stops.push(at(c.x - 2.3, c.z + s * 3, c.x, c.z, "watch", [10, 26]));
      // Nobody stands where the hop contest is watched from.
      if (c.x > MEET.x - 13 || c.row) stops.push(at(c.x + 2.2, c.z + s * 1.2, c.x, c.z, c.trick === "hop" ? "cheer" : "watch", [8, 20]));
    }
    for (const dx of [-3, -1, 1.6, 3.4]) stops.push(at(MEET.x + 17.4 - Math.abs(dx) * 0.3, MEET.z + dx, MEET.x + 21, MEET.z, "dance", [18, 40]));
    this.people.stops(stops);
    const few = g.stage.quality === "low";
    for (let i = 0; i < (few ? 7 : 16); i++) {
      const w = PEDS[(i * 7 + 3) % PEDS.length]!;
      this.people.roam(w.art, w.height, stops);
    }
  }

  private gear() {
    const g = this.g;
    const solid = new Batch();
    const flat = new Batch();
    const ctx = { solid, flat, ground: new Batch(), glow: g.city.glow, solids: g.city.solids, lamps: [], rand: rng(5) } as BuildCtx;
    const f = new Frame(ctx, MEET.x, MEET.z, YAW.south);
    const black = MAT.black();
    const white = std(0xf1ede2, 0.7);
    for (const c of CARS) {
      const z = c.row ? -6.6 : 6.6;
      // Paint on the ground either side, and the light under the car.
      for (const s of [-1, 1]) f.flat(0.12, 6, c.dx + s * 2.6, Y0 + 0.024, z, white, flat);
      const under = new THREE.MeshBasicMaterial({ color: c.glow, map: (poolMat(ctx, 0xffffff, 1) as THREE.MeshBasicMaterial).map, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      this.wash.push(under);
      f.flat(5, 8, c.dx, Y0 + 0.05, z, under, flat);
    }
    // Gate on the street side: a truss with the name on it, and flags down both sides.
    const truss = (x: number, y: number, z: number, w: number, h: number, d: number) => f.box(w, h, d, x, y, z, MAT.steel());
    for (const s of [-1, 1]) {
      for (const o of [-0.2, 0.2]) for (const q of [-0.2, 0.2]) truss(-20.4 + o, Y0 + 2.7, s * 4 + q, 0.06, 5.4, 0.06);
      for (let k = 0; k < 9; k++) truss(-20.4, Y0 + 0.3 + k * 0.6, s * 4, 0.44, 0.04, 0.44);
      f.solid(-20.7, -20.1, s * 4 - 0.3, s * 4 + 0.3);
    }
    for (const y of [4.9, 5.4]) for (const o of [-0.2, 0.2]) truss(-20.4 + o, Y0 + y, 0, 0.06, 0.06, 8.4);
    const name = neon(ctx, "901 CAR MEET", "#ffd23a", { sub: "SHOW IT · HOP IT · RACE IT", w: 768, h: 150 });
    f.box(0.1, 1.5, 7.4, -20.4, Y0 + 5.2, 0, black);
    f.wall(7.2, 1.4, -20.47, Y0 + 5.2, 0, name, flat, YAW.west);
    f.wall(7.2, 1.4, -20.33, Y0 + 5.2, 0, name, flat, YAW.east);
    const flag = ["#39ff14", "#ffd23a", "#ff5ad1", "#5ac8ff"].map((c) => sign("901", c, "#101014", { w: 128, h: 384 }));
    [-17.8, -9, 0, 9, 17.8].forEach((x, i) => {
      for (const s of [-1, 1]) {
        const z = s * 11.2;
        f.add(new THREE.CylinderGeometry(0.03, 0.04, 4.6, 8), MAT.steel(), x, Y0 + 2.3, z);
        f.box(0.7, 0.08, 0.7, x, Y0 + 0.04, z, black);
        for (const yaw of [YAW.south, YAW.north]) f.wall(0.95, 3, x + 0.5, Y0 + 2.9, z + (yaw === YAW.south ? 0.015 : -0.015), flag[(i + (s > 0 ? 1 : 0)) % 4]!, flat, yaw);
        f.solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3);
      }
    });
    // Bulbs strung across the aisle.
    const bulb = emissiveMat(ctx, 0xffd9a0, 0.6, 3);
    for (let r = 0; r < 4; r++)
      for (let i = 0; i <= 22; i++) {
        const t = i / 22;
        const y = Y0 + 4.5 - Math.sin(t * Math.PI) * 0.9;
        const x = -17.8 + (r * 35.6) / 4 + t * 8.9;
        const z = (r % 2 ? 1 : -1) * (-11.2 + t * 22.4);
        f.add(new THREE.SphereGeometry(0.07, 6, 5), bulb, x, y, z, flat);
        if (i < 22) f.box(0.02, 0.02, 1.1, x + 0.2, y + 0.07, z + (r % 2 ? 0.5 : -0.5), black);
      }
    // The DJ at the far end, between two stacks.
    f.box(2.6, 1.05, 0.9, 20.4, Y0 + 0.52, 0, black, solid, Math.PI / 2);
    f.wall(2.4, 0.8, 19.93, Y0 + 0.55, 0, neon(ctx, "DJ BLUFF CITY", "#39ff14", { w: 384, h: 128 }), flat, YAW.west);
    for (const s of [-0.6, 0.6]) {
      f.add(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 22), std(0x18181c, 0.3), 20.4, Y0 + 1.08, s);
      f.add(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), std(0xd02a2a, 0.5), 20.4, Y0 + 1.085, s);
    }
    f.box(0.4, 0.08, 0.36, 20.4, Y0 + 1.09, 0, std(0x2a2a30, 0.3));
    f.solid(19.8, 21, -1.4, 1.4);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        f.box(0.9, 0.95, 1.2, 20.5, Y0 + 0.48 + k * 0.98, s * 2.6, black);
        for (const o of [-0.27, 0.27]) f.add(new THREE.CylinderGeometry(0.21, 0.24, 0.05, 20), std(0x3a3a42, 0.6), 20.04, Y0 + 0.48 + k * 0.98, s * 2.6 + o, solid, 0, 0, Math.PI / 2);
      }
      f.solid(20, 21, s * 2.6 - 0.65, s * 2.6 + 0.65);
      // Two shade tents for whoever is selling something.
      const tz = s * 6.6;
      for (const x of [19, 22]) for (const z of [-1.5, 1.5]) f.box(0.06, 2.4, 0.06, x, Y0 + 1.2, tz + z, MAT.steel());
      f.add(new THREE.ConeGeometry(2.4, 1, 4), std(s > 0 ? 0x1f7a3a : 0x5a1f8a, 0.75), 20.5, Y0 + 2.9, tz, solid, Math.PI / 4);
      f.box(0.7, 0.8, 2.6, 19.9, Y0 + 0.4, tz, white);
      for (let k = 0; k < 5; k++) f.box(0.3, 0.16, 0.36, 19.9, Y0 + 0.88, tz - 1 + k * 0.5, std([0xffd23a, 0x39a84a, 0xd02a2a, 0x2a6ad0, 0xf1ede2][k]!, 0.7));
      f.solid(19.5, 20.3, tz - 1.4, tz + 1.4);
    }
    // Taped out in the middle for the hop.
    for (const [w, d, x, z] of [[7.4, 0.12, 0, 2.3], [7.4, 0.12, 0, -2.3], [0.12, 4.6, 3.7, 0], [0.12, 4.6, -3.7, 0]] as const) f.flat(w, d, x, Y0 + 0.026, z, std(0xffd23a, 0.6), flat);
    f.flat(6, 1.5, 0, Y0 + 0.028, 0, new THREE.MeshBasicMaterial({ map: (sign("HOP CONTEST", "#ffd23a", "rgba(0,0,0,0)", { w: 768, h: 192 }) as THREE.MeshBasicMaterial).map, transparent: true, depthWrite: false }), flat);
    solid.build(this.root, { cast: true, receive: true, name: "meet", chunk: 160 });
    flat.build(this.root, { cast: false, receive: false, name: "meet-flat", chunk: 160 });
  }

  private show(c: Parked) {
    const g = this.g;
    c.t = c.trick === "hop" ? 3.4 : 2.6;
    if (c.trick === "hop") c.v = 3.4;
    if (c.trick === "rev") g.sound.revUp();
    else if (c.trick === "lights") g.sound.horn();
    else g.sound.boom();
    g.say(c.owner, c.line);
    g.cheer(c.x, c.z, 12, 2);
    const key = `meet_${c.name}`;
    if (g.save.flags[key]) return;
    g.save.flags[key] = true;
    const got = CARS.filter((q) => g.save.flags[`meet_${q.name}`]).length;
    g.earn(0, 2, { quiet: true });
    if (got === CARS.length) {
      g.earn(200, 10);
      g.moment(2);
      g.toast("Met every car on the lot. They know your face now. +$200", 5);
    } else g.toast(`${c.name}  ·  ${got} of ${CARS.length} cars  ·  +2 respect`, 3);
    g.persist();
  }

  update(dt: number, eye: THREE.Vector3, tint: THREE.Color, night: number, near: { x: number; z: number } | null, reach: number) {
    const d = Math.hypot(eye.x - MEET.x, eye.z - MEET.z);
    this.root.visible = d < 210;
    this.people.update(dt, eye, tint, near, this.g.time, d < 40 ? this.g.time * 1.7 : -1, reach);
    if (!this.root.visible) return;
    const pulse = 0.82 + Math.sin(this.g.time * 3.2) * 0.18;
    for (const w of this.wash) w.opacity = (0.18 + night * 0.8) * pulse;
    for (const c of this.cars) {
      c.pivot.visible = d < 130;
      const own = this.hop.running === c;
      if (c.t > 0) c.t -= dt;
      if (!own) {
        // Left to itself it bounces down to nothing; showing off, it keeps catching itself.
        c.v -= 11 * dt;
        c.lift += c.v * dt;
        if (c.lift <= 0) {
          c.lift = 0;
          const hit = -c.v;
          c.v = c.trick === "hop" && c.t > 0.4 ? 3 + Math.min(1.4, hit * 0.3) : hit > 1 ? hit * 0.3 : 0;
          if (hit > 1.5 && c.t > 0) this.g.sound.bounce(0.7);
        }
      }
      const shake = c.trick === "rev" && c.t > 0 ? Math.sin(c.t * 70) * 0.008 : 0;
      c.pivot.rotation.x = -Math.asin(clamp(c.lift / 2.95, 0, 0.8));
      c.shell.hull.rotation.z = shake * 2;
      c.shell.hull.position.y = Math.abs(shake) * 2;
      const flash = c.trick === "lights" && c.t > 0 ? (Math.floor(c.t * 7) % 2 ? 6 : 0.2) : 0.4 + night * 2.2;
      for (const m of c.shell.headlights) m.emissiveIntensity = flash;
      for (const m of c.shell.brakes) m.emissiveIntensity = c.t > 0 && c.trick !== "hop" ? 3 : 0.6;
    }
  }
}

const ROUND = 20;
const INCHES = 39.37;

/** Twenty seconds on the switches. Hit it as the front comes down and it goes up higher every time. */
export class HopContest extends Machine {
  hints: [string, string][] = [
    ["Space", "Hit the switch as the front lands"],
    ["Q", "Hand back the switches"],
  ];
  running: Parked | null = null;
  private t = 0;
  private wait = 1.4;
  private power = 0;
  private run = 0;
  private best = 0;
  private peak = 0;
  /** Inches to beat. */
  private bar = 60;
  private early = 0;
  private over = false;
  private cam = new THREE.Vector3();
  private at = new THREE.Vector3();
  constructor(
    g: Game,
    private mine: Parked,
    private rival: Parked,
  ) {
    super(g);
  }

  start() {
    this.running = this.mine;
    this.mine.lift = this.mine.v = 0;
    this.t = ROUND;
    this.wait = 1.4;
    this.power = this.run = this.best = this.peak = this.early = 0;
    this.over = false;
    const g = this.g;
    // Cotton Candy has seen his best and set the switches for it.
    this.bar = Math.round(clamp((g.save.best.hop ?? 0) * 0.92, 60, 78));
    g.benji.visible = true;
    g.sound.countdown();
    this.say("Hit it when the wheels touch", 2.2);
    this.frame(0, true);
  }

  update(dt: number) {
    const g = this.g;
    const c = this.mine;
    this.tickCall(dt);
    this.early = Math.max(0, this.early - dt);
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) g.sound.countdown(true);
    } else if (!this.over) {
      this.t = Math.max(0, this.t - dt);
      if (g.input.hit("action")) {
        const low = c.lift < 0.16 + this.power * 0.03;
        if (low && c.v <= 0.05 && this.early <= 0) {
          // On the beat: the tighter it is, the more it keeps.
          this.run++;
          this.power = Math.min(12, this.power + (c.lift < 0.07 ? 1.25 : 0.8));
          c.v = 2.3 + this.power * 0.32;
          c.lift = Math.max(c.lift, 0.001);
          g.sound.bounce(1);
          g.input.rumble(0.5, 80);
          g.stage.setPunch(0.12 + this.power * 0.02);
          if (this.run % 4 === 0) {
            this.say(this.run >= 12 ? "THEY'RE LOSING IT" : this.run >= 8 ? "HIGHER" : "THAT'S IT", 0.9);
            g.cheer(c.x, c.z, 16, 1.6);
          }
        } else if (c.v > 0 || !low) {
          this.early = 0.22;
          this.run = 0;
          this.power = Math.max(0, this.power - 2.2);
          this.say("Too early", 0.6);
        }
      }
      if (this.t <= 0 && c.lift <= 0.001) return this.finish();
    }
    c.v -= 9 * dt;
    c.lift += c.v * dt;
    if (c.lift <= 0) {
      const hit = -c.v;
      c.lift = 0;
      if (hit > 1.4) {
        g.sound.bounce(0.6);
        // Nobody on the switch: most of it is gone.
        c.v = hit * 0.42;
        if (c.v < 0.7) c.v = 0;
      } else c.v = 0;
    }
    this.peak = Math.max(this.peak, c.lift);
    if (c.lift > this.best) this.best = c.lift;
    g.live.meter = clamp(c.lift / 1.5, 0, 1);
    g.live.sweetLo = 0;
    g.live.sweetHi = clamp((0.16 + this.power * 0.03) / 1.5, 0.04, 1);
    // Stood off to the side with the box in his hands.
    g.pos.x = c.x - 3;
    g.pos.z = c.z - 3.4;
    g.vel.x = g.vel.z = 0;
    g.heading = 1.2;
    g.benji.speed = 0;
    this.frame(dt, false);
  }

  private inches() {
    return Math.round(this.best * INCHES);
  }

  private frame(dt: number, snap: boolean) {
    const c = this.mine;
    this.cam.set(c.x + 5.4, 1.35, c.z - 6.4);
    this.at.set(c.x - 0.3, 1.2 + c.lift * 0.25, c.z - 1);
    this.aimCamera(this.cam, this.at, 52, snap ? 0 : dt, snap);
  }

  private finish() {
    const g = this.g;
    this.over = true;
    const got = this.inches();
    const bar = this.bar;
    const win = got >= bar;
    const record = got > (g.save.best.hop ?? 0);
    if (record) g.save.best.hop = got;
    if (win) {
      this.rival.t = 3;
      this.rival.v = 3;
      g.sound.cheer();
      g.cheer(this.mine.x, this.mine.z, 22, 3);
    }
    const pay = g.earn(Math.round(got * 1.6) + (win ? 60 : 0), Math.round(got / 12) + (win ? 5 : 0));
    g.emit("hop", got);
    g.showResults(
      {
        win,
        title: win ? "KING OF THE SWITCHES" : "NOT HIGH ENOUGH",
        sub: win ? "Cotton Candy wants a rematch." : `Cotton Candy hit ${bar} inches. Catch it lower and keep the run going.`,
        rows: [
          ["Your best", `${got} in`],
          ["To beat", `${bar} in`],
        ],
        pay: pay.dollars,
        respect: pay.respect,
        tickets: 0,
        record,
        again: "Run it back",
      },
      () => this.start(),
      () => this.quit(),
    );
  }

  quit() {
    this.running = null;
    this.leave({ x: MEET.x, z: MEET.z }, 0);
  }

  hud(h: HudState) {
    h.machine = {
      name: "Hop contest",
      stats: [
        ["Time", String(Math.ceil(this.t)), this.t < 5 ? "#ff5a5a" : undefined],
        ["Best", `${this.inches()} / ${this.bar} in`, "#39ff14"],
        ["Run", String(this.run)],
      ],
      call: this.call,
      meter: true,
      act: "Hop",
    };
  }
}
