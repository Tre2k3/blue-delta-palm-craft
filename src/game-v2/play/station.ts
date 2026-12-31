import * as THREE from "three";
import { Card } from "../actors/card";
import { EVERYONE } from "../assets/cast";
import type { HudState } from "../core/types";
import { clamp, damp, lerp, wrapAngle } from "../core/util";
import type { Game } from "../game";
import { std } from "../world/kit";
import { CURB, STATION } from "../world/map";
import { Part } from "../world/parts";
import { CAGE_W, STATION_HOLES, STATION_KARTS, STATION_SPOTS, type StationRoom } from "../world/station";
import { KartRace } from "./fun";
import { MOVIE_CABINETS, RETRO_CABINETS } from "./goods";
import { Machine } from "./floor";
import { Putt } from "./putt";
import { seatIn } from "./waterslide";

const Y0 = CURB;
const _eye = new THREE.Vector3();
const _at = new THREE.Vector3();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ the cages

const PLATE = 579.6;
const MOUND = 566.7;
const BALL_Y = Y0 + 1.02;
/** How long each machine's ball is in the air, and how close to right the swing has to be. */
const SPEED = [
  { name: "Slow", mph: 45, air: 1.02, ease: 1.35 },
  { name: "Medium", mph: 60, air: 0.78, ease: 1.1 },
  { name: "Fast", mph: 75, air: 0.6, ease: 0.9 },
] as const;
const PITCHES = 10;
/** From the button to the bat being over the plate. */
const REACH = 0.13;

/**
 * The batting cages: ten balls off the machine, seen from inside the helmet. The light goes green, the arm
 * comes over, and the only thing that matters is when he swings. Early pulls it, late slices it, and right
 * on time puts it into the sign.
 */
export class Batting extends Machine {
  hints: [string, string][] = [
    ["Space", "Swing"],
    ["Q", "Walk out"],
  ];
  private cage = 0;
  private n = 0;
  private t = 0;
  private phase: "wait" | "wind" | "air" | "hit" | "gone" = "wait";
  private swing = -1;
  private struck = false;
  private vel = new THREE.Vector3();
  private ball: THREE.Mesh;
  private bat = new THREE.Group();
  private machines: { arm: THREE.Object3D; lamp: THREE.MeshBasicMaterial }[] = [];
  private balls: THREE.InstancedMesh;
  private lying = 0;
  private hits = 0;
  private far = 0;
  private homers = 0;
  private score = 0;
  private feet = 0;
  private counted = false;
  private high = 0;
  private wide = 0;
  private kick = 0;
  private on = false;

  constructor(
    g: Game,
    private parent: THREE.Object3D,
  ) {
    super(g);
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f2e6, roughness: 0.6, emissive: 0xfff4d8, emissiveIntensity: 0.3 });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), white);
    this.ball.visible = false;
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), white, 60);
    // What the last people left on the turf.
    const m = new THREE.Matrix4();
    for (let i = 0; i < 60; i++) {
      const c = STATION.cages;
      m.makeTranslation(c.minX + 0.6 + ((i * 7.31) % (c.maxX - c.minX - 1.2)), Y0 + 0.07, c.minZ + 0.6 + ((i * 3.17) % 9.5));
      this.balls.setMatrixAt(i, m);
    }
    this.balls.frustumCulled = false;
    parent.add(this.ball, this.balls);
    // The bat, its handle at the origin and the barrel up +Y, with two gloved hands on it.
    const wood = std(0xc98f4e, 0.35);
    const barrel = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.04], [0.026, -0.04], [0.026, -0.015], [0.014, 0], [0.0145, 0.26], [0.03, 0.55], [0.034, 0.74], [0.028, 0.8], [0, 0.815]].map(([x, y]) => new THREE.Vector2(x, y)), 18), wood);
    const tape = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.24, 12), std(0x17171a, 0.9));
    tape.position.y = 0.12;
    this.bat.add(barrel, tape);
    const glove = std(0x1a1a1e, 0.7);
    const green = std(0x2fae1e, 0.6);
    const sleeve = std(0x1e7a2a, 0.9);
    for (const [y, s] of [[0.05, 1], [0.15, -1]] as const) {
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10).scale(1, 0.95, 1.15), glove);
      fist.position.set(0, y, 0.012);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.037, 0.05, 12), green);
      cuff.position.set(s * 0.035, y - 0.045, 0.07);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.062, 0.44, 12), sleeve);
      arm.position.set(s * 0.1, y - 0.15, 0.27);
      cuff.lookAt(0, 0, 0);
      const dir = _v.set(s * 0.12, -0.24, 0.42).normalize();
      arm.quaternion.setFromUnitVectors(UP, dir.clone().negate());
      cuff.quaternion.copy(arm.quaternion);
      this.bat.add(fist, cuff, arm);
    }
    this.bat.traverse((o) => (o.frustumCulled = false));
    this.bat.visible = false;
    g.scene.add(this.bat);
    // One pitching machine to a cage.
    STATION_SPOTS.cages.forEach((s) => {
      const p = new Part();
      p.box(0.7, 0.8, 0.8, 0x1f5a34, 0, 0.7, 0).box(0.8, 0.08, 0.9, 0x17171a, 0, 0.3, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl(0.035, 0.035, 0.3, 0x3a3a40, sx * 0.3, 0.15, sz * 0.34, 8);
      p.box(0.5, 0.34, 0.5, 0xc9ccd2, 0, 1.26, -0.1).cyl(0.17, 0.17, 0.12, 0x17171a, 0.42, 0.95, 0.1, 18, 0, Math.PI / 2);
      const root = p.into(new THREE.Group());
      root.position.set(s.x, Y0, MOUND);
      const arm = new Part().box(0.07, 0.9, 0.07, 0xd8322a, 0, 0.42, 0).ball(0.1, 0x17171a, 0, 0.9, 0, 10).into(new THREE.Group());
      arm.position.set(0.42, 0.95, 0.1);
      const lamp = new THREE.MeshBasicMaterial({ color: 0x4a0a0a, toneMapped: false });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), lamp);
      bulb.position.set(0, 1.55, 0.1);
      root.add(arm, bulb);
      parent.add(root);
      this.machines.push({ arm, lamp });
    });
  }

  start(cage: number) {
    const g = this.g;
    this.cage = cage;
    this.n = this.hits = this.homers = this.score = this.far = 0;
    this.on = true;
    this.bat.visible = true;
    this.balls.visible = true;
    this.next(1.5);
    g.benji.visible = false;
    this.say(`${SPEED[cage]!.mph} miles an hour. Ten balls. Wait on it.`, 2.4);
    this.frame(0, true);
    g.push();
  }

  private next(wait = 0.9) {
    this.phase = "wait";
    this.t = wait;
    this.struck = this.counted = false;
    this.ball.visible = false;
  }

  /** When the ball he is looking at is over the plate, in seconds from now. */
  get due() {
    return this.phase === "air" ? SPEED[this.cage]!.air - this.t : NaN;
  }

  update(dt: number) {
    if (!this.on) return;
    const g = this.g;
    this.tickCall(dt);
    const s = SPEED[this.cage]!;
    const cx = STATION_SPOTS.cages[this.cage]!.x;
    const m = this.machines[this.cage]!;
    if (g.input.hit("action") && this.swing < 0) {
      this.swing = 0;
      g.sound.whoosh();
      // Where the ball will be when the bat gets there.
      if (this.phase === "air" && !this.struck) {
        const off = s.air - (this.t + REACH);
        this.struck = true;
        this.vel.set(off, 0, 0);
      }
    }
    const was = this.swing;
    if (this.swing >= 0) {
      this.swing += dt;
      if (this.swing > 0.62) this.swing = -1;
    }
    if (this.phase === "wait") {
      this.t -= dt;
      m.arm.rotation.x = lerp(m.arm.rotation.x, 0.5, damp(4, dt));
      if (this.t <= 0) {
        this.phase = "wind";
        this.t = 0;
        m.lamp.color.setHex(0x3aff4a);
        g.sound.ui();
      }
    } else if (this.phase === "wind") {
      this.t += dt;
      // Back, and over the top.
      m.arm.rotation.x = this.t < 0.55 ? 0.5 - (this.t / 0.55) * 2.6 : -2.1 + ((this.t - 0.55) / 0.15) * 2.7;
      if (this.t >= 0.7) {
        this.phase = "air";
        this.t = 0;
        this.high = (Math.random() - 0.5) * 0.34;
        this.wide = (Math.random() - 0.5) * 0.16;
        this.ball.visible = true;
        g.sound.board();
      }
    } else if (this.phase === "air") {
      this.t += dt;
      const k = this.t / s.air;
      this.ball.position.set(cx + this.wide * k, lerp(Y0 + 1.75, BALL_Y + this.high, k) + Math.sin(Math.min(1, k) * Math.PI) * 0.16, lerp(MOUND + 0.4, PLATE, k));
      this.ball.rotation.x += dt * 20;
      const meets = this.struck && was >= 0 && was < REACH && this.swing >= REACH;
      if (meets) this.contact(this.vel.x);
      if (this.phase === "air" && k > 1.12) {
        this.phase = "gone";
        this.t = 0.7;
        this.ball.visible = false;
        g.sound.clack();
        this.say(this.struck ? (this.vel.x > 0 ? "EARLY" : "LATE") : "STRIKE", 0.9);
      }
    } else if (this.phase === "hit") {
      this.t += dt;
      const b = this.ball.position;
      this.vel.y -= 9.8 * dt;
      b.addScaledVector(this.vel, dt);
      const c = STATION.cages;
      const lo = c.minX + this.cage * CAGE_W + 0.15;
      const hi = lo + CAGE_W - 0.3;
      // The nets take the pace off it.
      if (b.x < lo || b.x > hi) {
        b.x = clamp(b.x, lo, hi);
        this.vel.x *= -0.12;
        this.vel.z *= 0.5;
      }
      if (b.y > Y0 + 4.3) {
        b.y = Y0 + 4.3;
        this.vel.y = -0.6;
        this.vel.multiplyScalar(0.5);
      }
      if (b.z < c.minZ + 0.2 && !this.counted) {
        this.counted = true;
        const sign = Math.abs(b.x - cx) < 1.7 && b.y > Y0 + 2 && b.y < Y0 + 4.2;
        if (sign) {
          this.homers++;
          this.score += 250;
          g.sound.gong();
          g.sound.cheer();
          g.buzz(60);
          g.cheer(cx, STATION_SPOTS.cages[0]!.z, 14);
          this.say(`HIT THE SIGN!  ${this.feet} FT`, 1.4);
        }
        b.z = c.minZ + 0.2;
        this.vel.set(0, -1, 0.7);
      }
      if (b.y < Y0 + 0.06) {
        b.y = Y0 + 0.06;
        this.vel.y *= -0.35;
        this.vel.x *= 0.85;
        this.vel.z *= 0.85;
      }
      if (this.t > 1.5) {
        // It stays where it stopped, with the rest of them.
        const i = this.lying++ % 60;
        this.balls.setMatrixAt(i, new THREE.Matrix4().makeTranslation(b.x, Y0 + 0.06, Math.min(b.z, PLATE - 1)));
        this.balls.instanceMatrix.needsUpdate = true;
        this.phase = "gone";
        this.t = 0.1;
      }
    } else {
      this.t -= dt;
      if (this.t <= 0) {
        this.n++;
        m.lamp.color.setHex(0x4a0a0a);
        if (this.n >= PITCHES) return this.done();
        this.next(0.7 + Math.random() * 0.7);
        g.push();
      }
    }
    this.kick = Math.max(0, this.kick - dt * 5);
    this.frame(dt, false);
  }

  /** The bat gets there `off` seconds before (+) or after (-) the ball does. */
  private contact(off: number) {
    const g = this.g;
    const s = SPEED[this.cage]!;
    const miss = Math.abs(off) / s.ease;
    if (miss > 0.125) return;
    this.phase = "hit";
    this.t = 0;
    const true_ = 1 - miss / 0.125;
    // Early pulls it to left; late sends it to right.
    const spray = off * 5.2 + this.wide * 0.5;
    const pop = miss < 0.03 ? 0.2 + this.high * 0.18 : 0.12 + (Math.random() - 0.35) * 0.55;
    const mph = s.mph * 0.42 + 38 + true_ * 42;
    const v = mph * 0.31;
    this.vel.set(-Math.sin(spray) * v, Math.sin(pop) * v, -Math.cos(spray) * Math.cos(pop) * v);
    if (miss > 0.09) {
      // Only a piece of it.
      this.vel.set(-Math.sign(off) * 6, 7, 2);
      g.sound.clack();
      this.say("FOUL TIP", 0.9);
      this.kick = 0.3;
      return;
    }
    this.hits++;
    this.feet = Math.round(Math.max(40, mph * mph * 0.031 * (0.55 + Math.sin(clamp(pop, 0.05, 0.6) * 2) * 0.72)));
    this.far = Math.max(this.far, this.feet);
    this.score += this.feet;
    this.kick = 0.4 + true_ * 0.6;
    g.sound.pins(1);
    g.sound.crash(0.12 + true_ * 0.25);
    g.buzz(20 + true_ * 50);
    this.say(`${miss < 0.03 ? "CRUSHED" : off > 0.05 ? "PULLED IT" : off < -0.05 ? "OTHER WAY" : "BASE HIT"}  ${this.feet} FT`, 1.2);
  }

  private frame(dt: number, snap: boolean) {
    const g = this.g;
    const cx = STATION_SPOTS.cages[this.cage]!.x;
    const narrow = g.camera.aspect < 1;
    _eye.set(cx - 0.72, Y0 + 1.62, PLATE + 0.55);
    _at.set(cx + 0.1 + Math.sin(this.kick * 30) * this.kick * 0.03, Y0 + 1.36 + this.kick * 0.05, MOUND);
    this.aimCamera(_eye, _at, narrow ? 74 : 56, dt, snap);
    g.pos.x = cx - 0.72;
    g.pos.z = PLATE + 0.5;
    g.heading = Math.PI;
    // Hands and bat ride with the camera.
    const cam = g.camera;
    cam.updateMatrixWorld();
    const t = this.swing;
    // Round from behind his shoulder, over the plate at REACH, and away over the other one.
    const a = t < 0 ? -0.75 : t < REACH ? lerp(-0.75, 1.02, (t / REACH) ** 1.4) : t < 0.34 ? lerp(1.02, 3.1, 1 - (1 - (t - REACH) / 0.21) ** 2) : lerp(3.1, -0.75, ((t - 0.34) / 0.28) ** 2);
    const e = t < 0 ? 1.02 + Math.sin(g.time * 2.4) * 0.04 : t < REACH ? lerp(1.02, 0.02, Math.min(1, (t / REACH) * 1.5)) : t < 0.34 ? lerp(0.02, 0.5, (t - REACH) / 0.21) : lerp(0.5, 1.02, (t - 0.34) / 0.28);
    const dir = _v.set(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e));
    _q.setFromUnitVectors(UP, dir);
    const out = t < 0 ? 0 : Math.sin(clamp(t / 0.34, 0, 1) * Math.PI);
    this.bat.position.set((narrow ? 0.12 : 0.25) - out * 0.2, -0.36 + out * 0.03, -0.62 - out * 0.16).applyMatrix4(cam.matrixWorld);
    this.bat.quaternion.copy(cam.quaternion).multiply(_q);
    g.live.meter = this.phase === "air" ? clamp(this.t / SPEED[this.cage]!.air, 0, 1) : 0;
  }

  private off() {
    this.on = false;
    this.bat.visible = this.ball.visible = false;
    for (const m of this.machines) m.lamp.color.setHex(0x4a0a0a);
    const s = STATION_SPOTS.cages[this.cage]!;
    this.g.benji.visible = true;
    this.leave({ x: s.x, z: s.z + 0.5 }, 0);
  }

  private done() {
    const g = this.g;
    const cage = this.cage;
    this.off();
    const key = `cage${cage}`;
    const best = g.save.best[key] ?? 0;
    const record = this.score > best;
    if (record) g.save.best[key] = this.score;
    const pay = Math.round(this.score / 90);
    const respect = this.hits >= 7 ? 1 : 0;
    g.earn(pay, respect, { quiet: true });
    g.emit("batting", this.hits);
    if (this.hits >= 8) g.moment(1);
    g.showResults(
      {
        title: this.hits >= 8 ? "SOMEBODY CALL THE REDBIRDS" : this.hits >= 4 ? "GOOD CUTS" : "KEEP YOUR EYE ON IT",
        sub: `Celebration Station · ${SPEED[cage]!.name} cage, ${SPEED[cage]!.mph} mph`,
        rows: [
          ["Hits", `${this.hits} of ${PITCHES}`],
          ["Longest", this.far ? `${this.far} ft` : "None yet"],
          ["Off the sign", `${this.homers}`],
          ["Score", `${this.score}`],
          ["Best", `${Math.max(best, this.score)}`],
        ],
        pay,
        respect,
        tickets: 0,
        record,
        again: "Ten more · $2",
        win: this.hits >= 4,
      },
      () => g.funDay.bat(cage),
      () => {},
    );
  }

  quit() {
    this.off();
  }

  hud(h: HudState) {
    h.machine = {
      name: `Batting Cage · ${SPEED[this.cage]!.mph} mph`,
      stats: [
        ["Ball", `${Math.min(PITCHES, this.n + 1)}/${PITCHES}`, "#5ae0ff"],
        ["Hits", `${this.hits}`, "#39ff14"],
        ["Score", `${this.score}`],
      ],
      call: this.call,
      meter: false,
      act: "Swing",
    };
  }

  solo() {
    // By himself he is a fair hitter, not a great one.
    if (this.phase === "air" && !this.struck && this.due < REACH + 0.04 - (this.n % 3) * 0.03) this.g.input.tap("action");
  }

  get state() {
    return { phase: this.phase, n: this.n, hits: this.hits, score: this.score, due: this.due };
  }
}

// ------------------------------------------------------------------ the boats

type Boat = { root: THREE.Object3D; rider: Card | null; x: number; z: number; vx: number; vz: number; a: number; want: number; think: number; wet: number; cool: number };
const FLEET = [0x39c41e, 0xd8322a, 0x1f5ad0, 0xffc93a, 0xff7ab0, 0x8a5ad8, 0xff8a2a];
const WATER = Y0 + 0.2;
const ROUND = 0.98;

/**
 * Bumper boats: fat rubber rings that do not stop when you want them to. W and S are the outboard, A and D
 * swing it, and Space is the water gun on the front. A good bump scores; so does soaking somebody.
 */
export class BumperBoats extends Machine {
  hints: [string, string][] = [
    ["W / S", "Motor"],
    ["A / D", "Steer"],
    ["Space", "Water gun"],
    ["Q", "Climb out"],
  ];
  private group = new THREE.Group();
  private boats: Boat[] = [];
  private jet: THREE.InstancedMesh;
  private drops: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; by: number }[] = [];
  private on = false;
  private left = 60;
  private score = 0;
  private hits = 0;
  private soaked = 0;
  private tank = 1;
  private t = 0;
  private spray = 0;

  constructor(g: Game, parent: THREE.Object3D) {
    super(g);
    parent.add(this.group);
    const P = STATION.pond;
    FLEET.forEach((c, i) => {
      const p = new Part();
      p.add(new THREE.TorusGeometry(0.68, 0.3, 12, 28).rotateX(Math.PI / 2), c, 0, 0.26, 0);
      for (let k = 0; k < 6; k++) p.add(new THREE.TorusGeometry(0.306, 0.035, 6, 14), 0xffffff, Math.sin((k * Math.PI) / 3) * 0.68, 0.26, Math.cos((k * Math.PI) / 3) * 0.68);
      p.cyl(0.58, 0.58, 0.1, 0x20242a, 0, 0.12, 0, 22);
      p.box(0.3, 0.42, 0.24, 0x2a2a30, 0, 0.62, -0.82).box(0.32, 0.14, 0.3, 0xf4f1ea, 0, 0.86, -0.82);
      p.box(0.44, 0.34, 0.12, 0xf4f1ea, 0, 0.6, 0.52, 0, -0.4).cyl(0.035, 0.05, 0.4, 0x20242a, 0, 0.82, 0.68, 10, Math.PI / 2);
      p.add(new THREE.TorusGeometry(0.13, 0.022, 7, 16), 0x17171a, 0, 0.8, 0.4);
      const root = p.into(new THREE.Group());
      this.group.add(root);
      let rider: Card | null = null;
      if (i) {
        const w = EVERYONE[(i * 5 + 3) % EVERYONE.length]!;
        rider = new Card(w.art, w.height * 0.94);
        this.group.add(rider.group);
      }
      const col = i % 3;
      this.boats.push({ root, rider, x: P.minX + 4 + col * 4.2, z: P.minZ + 3.4 + Math.floor(i / 3) * 4.3, vx: 0, vz: 0, a: i * 1.9, want: i * 1.9, think: 0, wet: 0, cool: 0 });
    });
    this.jet = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 7, 5), new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.85 }), 90);
    this.jet.count = 0;
    this.jet.frustumCulled = false;
    this.group.add(this.jet);
  }

  start() {
    const g = this.g;
    const P = STATION.pond;
    this.on = true;
    this.left = 60;
    this.score = this.hits = this.soaked = 0;
    this.tank = 1;
    const me = this.boats[0]!;
    me.x = STATION_SPOTS.boats.x;
    me.z = P.maxZ - 5;
    me.a = Math.PI;
    me.vx = me.vz = 0;
    this.say("Sixty seconds. Bump them, soak them.", 2.2);
    this.sail(0);
    this.frame(0, true);
    g.push();
  }

  /** The pond when nobody is playing: the rest of them drift about on it. */
  idle(dt: number, near: boolean) {
    this.group.visible = near;
    if (near && dt > 0) this.sail(dt);
  }

  update(dt: number) {
    if (!this.on) return;
    this.tickCall(dt);
    this.left -= dt;
    if (this.left <= 0) return this.done();
    this.group.visible = true;
    this.sail(dt);
    this.frame(dt, false);
  }

  private squirt(b: Boat, by: number) {
    const s = Math.sin(b.a);
    const c = Math.cos(b.a);
    const v = 8.5;
    this.drops.push({ x: b.x + s * 0.95, y: WATER + 0.84, z: b.z + c * 0.95, vx: s * v + b.vx + (Math.random() - 0.5) * 0.7, vy: 2.5 + Math.random() * 0.5, vz: c * v + b.vz + (Math.random() - 0.5) * 0.7, t: 0, by });
    if (this.drops.length > 90) this.drops.shift();
  }

  private sail(dt: number) {
    const g = this.g;
    const P = STATION.pond;
    this.t += dt;
    const me = this.boats[0]!;
    this.boats.forEach((b, i) => {
      let push = 0;
      let turn = 0;
      b.wet = Math.max(0, b.wet - dt);
      b.cool -= dt;
      if (i === 0) {
        if (this.on) {
          const m = g.input.move();
          push = clamp(g.input.throttle(), -0.6, 1) * 7;
          turn = -m.x * 2.7;
          if (g.input.down("action") && this.tank > 0.02) {
            this.tank = Math.max(0, this.tank - dt * 0.4);
            this.spray += dt;
            while (this.spray > 0.035) {
              this.spray -= 0.035;
              this.squirt(b, 0);
            }
            if (Math.floor(this.t * 5) !== Math.floor((this.t - dt) * 5)) g.sound.slurp();
          } else this.tank = Math.min(1, this.tank + dt * 0.28);
        } else {
          // Tied up at the dock.
          b.x = lerp(b.x, STATION_SPOTS.boats.x, damp(1, dt));
          b.z = lerp(b.z, P.maxZ - 1.3, damp(1, dt));
          b.a += wrapAngle(Math.PI / 2 - b.a) * damp(1, dt);
          b.vx = b.vz = 0;
        }
      } else {
        b.think -= dt;
        const dx = me.x - b.x;
        const dz = me.z - b.z;
        const d = Math.hypot(dx, dz);
        if (b.think <= 0) {
          b.think = 1 + Math.random() * 2.2;
          // Half of them are after him while he is out there; the others are after each other.
          const prey = this.on && i % 2 ? me : this.boats[1 + ((i + Math.floor(this.t)) % 6)]!;
          b.want = prey === b ? Math.random() * 6.3 : Math.atan2(prey.x + prey.vx * 0.5 - b.x, prey.z + prey.vz * 0.5 - b.z) + (Math.random() - 0.5) * 0.7;
        }
        // Off the wall before he is on it.
        if (b.x < P.minX + 1.8 || b.x > P.maxX - 1.8 || b.z < P.minZ + 1.8 || b.z > P.maxZ - 1.8) b.want = Math.atan2((P.minX + P.maxX) / 2 - b.x, (P.minZ + P.maxZ) / 2 - b.z);
        turn = clamp(wrapAngle(b.want - b.a) * 2.4, -2, 2);
        // A face full of water takes the fight out of anybody.
        push = b.wet > 0 ? 0.6 : (this.on ? 4.6 : 2.4) * (Math.abs(wrapAngle(b.want - b.a)) < 1.2 ? 1 : 0.35);
        if (this.on && d < 4.6 && d > 1.6 && b.wet <= 0 && Math.abs(wrapAngle(Math.atan2(dx, dz) - b.a)) < 0.22 && Math.sin(this.t * 1.7 + i * 2) > 0.45 && Math.random() < dt * 16) this.squirt(b, i);
      }
      b.a = wrapAngle(b.a + turn * dt);
      b.vx += Math.sin(b.a) * push * dt;
      b.vz += Math.cos(b.a) * push * dt;
      const drag = Math.exp(-1.15 * dt);
      b.vx *= drag;
      b.vz *= drag;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      for (const [axis, lo, hi] of [["x", P.minX + ROUND, P.maxX - ROUND], ["z", P.minZ + ROUND, P.maxZ - ROUND]] as const) {
        const v = axis === "x" ? "vx" : "vz";
        if (b[axis] < lo || b[axis] > hi) {
          b[axis] = clamp(b[axis], lo, hi);
          b[v] *= -0.65;
        }
      }
    });
    // Rubber on rubber.
    for (let i = 0; i < this.boats.length; i++)
      for (let j = i + 1; j < this.boats.length; j++) {
        const a = this.boats[i]!;
        const b = this.boats[j]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz) || 0.001;
        if (d >= ROUND * 2) continue;
        const nx = dx / d;
        const nz = dz / d;
        const lap = (ROUND * 2 - d) / 2;
        a.x -= nx * lap;
        a.z -= nz * lap;
        b.x += nx * lap;
        b.z += nz * lap;
        const mine = a.vx * nx + a.vz * nz;
        const closing = mine - (b.vx * nx + b.vz * nz);
        if (closing <= 0) continue;
        const k = closing * 0.95;
        a.vx -= nx * k;
        a.vz -= nz * k;
        b.vx += nx * k;
        b.vz += nz * k;
        if (i || !this.on || b.cool > 0) continue;
        b.cool = 0.8;
        if (mine > 1.1) {
          const pts = Math.round(mine * 40);
          this.hits++;
          this.score += pts;
          g.sound.splash();
          g.buzz(30);
          this.say(mine > 2.8 ? `BIG BUMP +${pts}` : `BUMP +${pts}`, 0.8);
        } else g.sound.bounce();
      }
    // Water in the air.
    const m = new THREE.Matrix4();
    this.drops = this.drops.filter((p) => {
      p.t += dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < WATER) return false;
      for (let i = 0; i < this.boats.length; i++) {
        const b = this.boats[i]!;
        if (i === p.by || p.y > WATER + 1.7 || Math.hypot(b.x - p.x, b.z - p.z) > 0.62) continue;
        if (p.by === 0 && i && b.wet <= 0) {
          b.wet = 2.6;
          this.soaked++;
          this.score += 60;
          g.sound.splash();
          this.say("SOAKED +60", 0.8);
        } else if (i === 0 && this.on && b.wet <= 0) {
          b.wet = 2;
          this.score = Math.max(0, this.score - 20);
          g.sound.splash();
          this.say("THEY GOT YOU", 0.8);
        }
        return false;
      }
      return true;
    });
    this.drops.forEach((p, i) => this.jet.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    this.jet.count = this.drops.length;
    this.jet.instanceMatrix.needsUpdate = true;
    this.boats.forEach((b, i) => {
      const bob = Math.sin(this.t * 2 + i * 1.7) * 0.035;
      b.root.position.set(b.x, WATER + bob, b.z);
      b.root.rotation.set(clamp(-(b.vx * Math.sin(b.a) + b.vz * Math.cos(b.a)) * 0.035, -0.14, 0.14), b.a, Math.sin(this.t * 1.6 + i) * 0.03, "YXZ");
      if (!b.rider) return;
      b.rider.place(b.x - Math.sin(b.a) * 0.06, b.z - Math.cos(b.a) * 0.06);
      b.rider.heading = b.a;
      seatIn(b.rider, WATER + 0.52 + bob, Y0);
      b.rider.update(dt, g.camera.position, g.tint, Y0);
    });
    if (this.on) {
      g.pos.x = me.x;
      g.pos.z = me.z;
      g.heading = me.a;
      seatIn(g.benji, WATER + 0.52, Y0);
      g.benji.speed = 0;
    }
  }

  private frame(dt: number, snap: boolean) {
    const me = this.boats[0]!;
    const P = STATION.pond;
    // Behind him, but never back through the wall.
    const bx = me.x - Math.sin(me.a) * 4.6;
    const bz = me.z - Math.cos(me.a) * 4.6;
    const ex = clamp(bx, P.minX - 1, P.maxX + 1);
    const ez = clamp(bz, P.minZ - 1, P.maxZ - 0.3);
    _eye.set(ex, Y0 + 3.1 + Math.hypot(bx - ex, bz - ez) * 0.45, ez);
    _at.set(me.x + Math.sin(me.a) * 2.2, Y0 + 0.7, me.z + Math.cos(me.a) * 2.2);
    this.aimCamera(_eye, _at, 60, dt, snap);
    this.g.live.meter = this.tank;
  }

  private off() {
    this.on = false;
    this.g.benji.visible = true;
    this.leave({ x: STATION_SPOTS.boats.x, z: STATION_SPOTS.boats.z + 0.4 }, 0);
  }

  private done() {
    const g = this.g;
    this.off();
    const best = g.save.best.boats ?? 0;
    const record = this.score > best;
    if (record) g.save.best.boats = this.score;
    const pay = Math.round(this.score / 70);
    const respect = this.score >= 1500 ? 1 : 0;
    g.earn(pay, respect, { quiet: true });
    g.emit("boats", this.score);
    g.showResults(
      {
        title: this.score >= 1500 ? "ADMIRAL OF THE POND" : "SOAKED THROUGH",
        sub: "Celebration Station · Bumper Boats",
        rows: [
          ["Good bumps", `${this.hits}`],
          ["People soaked", `${this.soaked}`],
          ["Score", `${this.score}`],
          ["Best", `${Math.max(best, this.score)}`],
        ],
        pay,
        respect,
        tickets: 0,
        record,
        again: "Back in · $3",
        win: this.score >= 1500,
      },
      () => g.funDay.sail(),
      () => {},
    );
  }

  quit() {
    this.off();
  }

  hud(h: HudState) {
    h.machine = {
      name: "Bumper Boats",
      stats: [
        ["Time", `${Math.ceil(Math.max(0, this.left))}`, "#5ae0ff"],
        ["Bumps", `${this.hits}`, "#39ff14"],
        ["Score", `${this.score}`],
      ],
      call: this.call,
      meter: true,
      act: "Squirt",
    };
  }

  solo() {
    const me = this.boats[0]!;
    const prey = this.boats[1 + (Math.floor(this.t / 5) % 6)]!;
    const d = wrapAngle(Math.atan2(prey.x - me.x, prey.z - me.z) - me.a);
    this.g.input.bot.x = clamp(-d * 1.6, -1, 1);
    this.g.input.bot.y = Math.abs(d) < 1.3 ? 1 : 0.2;
    this.g.input.grip("action", Math.abs(d) < 0.2 && this.tank > 0.1);
  }

  get state() {
    return { on: this.on, score: this.score, hits: this.hits, soaked: this.soaked, left: this.left };
  }
}

// ------------------------------------------------------------------ the coin rides

/** A quarter in the pony. He is too big for it, and that has never stopped anybody. */
class CoinRide extends Machine {
  hints: [string, string][] = [
    ["Space", "Faster"],
    ["Q", "Climb off"],
  ];
  private t = 0;
  private pace = 1;
  private left = 0;
  private which!: StationRoom["coin"][number];

  constructor(
    g: Game,
    private room: StationRoom,
  ) {
    super(g);
  }

  start(id: string) {
    this.which = this.room.coin.find((c) => c.id === id)!;
    this.t = 0;
    this.left = 20;
    this.pace = 1;
    this.say("Hold on tight.", 1.6);
    this.update(0);
    this.frame(0, true);
  }

  update(dt: number) {
    const g = this.g;
    this.tickCall(dt);
    this.left -= dt;
    if (g.input.hit("action")) {
      this.pace = Math.min(2.4, this.pace + 0.28);
      this.say(this.pace > 2.1 ? "GIDDY UP!" : "Faster!", 0.7);
      g.sound.board();
    }
    this.pace = Math.max(1, this.pace - dt * 0.14);
    const before = this.t;
    this.t += dt * this.pace * 3.4;
    if (Math.floor(this.t / Math.PI) !== Math.floor(before / Math.PI)) g.sound.beep();
    const b = this.which.body;
    b.rotation.x = Math.sin(this.t) * 0.13;
    b.position.y = 0.3 + (1 + Math.sin(this.t * 2)) * 0.03;
    g.pos.x = this.which.x;
    g.pos.z = this.which.z + 0.06;
    g.heading = Math.PI;
    seatIn(g.benji, 1.3 + Math.sin(this.t) * 0.02, 0);
    g.benji.tilt = 0;
    this.frame(dt, false);
    if (this.left <= 0) {
      const { id, name } = this.which;
      const key = `coin_${id}`;
      const first = !g.save.best[key];
      g.save.best[key] = (g.save.best[key] ?? 0) + 1;
      this.quit();
      g.toast(first ? `Rode ${name}. Some small child has been waiting the whole time.` : `Rode ${name} again. No regrets.`, 3.4);
    }
  }

  private frame(dt: number, snap: boolean) {
    const w = this.which;
    _eye.set(w.x - 2.6, 1.9, w.z - 3.1);
    _at.set(w.x, 1.25, w.z);
    this.aimCamera(_eye, _at, this.g.camera.aspect < 1 ? 62 : 48, dt, snap);
  }

  quit() {
    this.which.body.rotation.x = 0;
    this.leave({ x: this.which.x - 0.2, z: this.which.z - 1.8 }, Math.PI);
  }

  hud(h: HudState) {
    h.machine = { name: "Kiddie Express", stats: [["Time", `${Math.ceil(Math.max(0, this.left))}`, "#ff8ad8"]], call: this.call, meter: false, act: "Faster" };
  }
}

// ------------------------------------------------------------------ the day out

/** Everything at Celebration Station that costs money, and where to stand to spend it. */
export class FunDay {
  readonly bats: Batting;
  readonly boats: BumperBoats;
  readonly putt: Putt;
  private coins: CoinRide;
  private race: KartRace | null = null;

  constructor(
    private g: Game,
    private parent: THREE.Object3D,
    private room: StationRoom,
  ) {
    this.bats = new Batting(g, parent);
    this.boats = new BumperBoats(g, parent);
    this.coins = new CoinRide(g, room);
    this.putt = new Putt(g, {
      name: "Station Golf",
      holes: STATION_HOLES,
      par: STATION_HOLES.reduce((n, h) => n + h.par, 0),
      stand: { ...STATION_SPOTS.golf, heading: Math.PI / 2 },
      best: "putt_station",
      again: "Another eight",
      line: "The bell over the hut went off by itself. That's never happened.",
    });
  }

  /** The karts are only made the first time somebody wants one. */
  get karts() {
    return (this.race ??= new KartRace(this.g, {
      course: STATION_KARTS,
      best: "kart_station",
      first: "Fastest kart on Mt. Moriah.",
      out: (g) => {
        g.pos.x = STATION_SPOTS.karts.x + 4.2;
        g.pos.z = STATION_SPOTS.karts.z + 0.6;
        g.heading = g.camYaw = 0;
      },
    }));
  }
  get racing() {
    return this.race !== null && this.g.activity === this.race;
  }

  drive() {
    if (!this.g.spend(3)) return;
    this.g.transition(() => {
      this.g.begin(this.karts, "kart");
      this.karts.start();
    });
  }
  sail() {
    if (!this.g.spend(3)) return;
    this.g.transition(() => {
      this.g.begin(this.boats, "whack");
      this.boats.start();
    });
  }
  bat(cage: number) {
    if (!this.g.spend(2)) return;
    this.g.transition(() => {
      this.g.begin(this.bats, "whack");
      this.bats.start(cage);
    });
  }

  spots() {
    const g = this.g;
    const S = STATION_SPOTS;
    g.addSpot("street", S.karts.x, S.karts.z, 2.2, "Go-karts: five laps · $3", () => this.drive());
    g.addSpot("street", S.boats.x, S.boats.z, 1.8, "Bumper boats: sixty seconds · $3", () => this.sail());
    S.cages.forEach((s, i) => g.addSpot("street", s.x, s.z, 1.5, `Batting cage: ${SPEED[i]!.name.toLowerCase()}, ${SPEED[i]!.mph} mph · $2`, () => this.bat(i)));
    g.addSpot("street", S.golf.x, S.golf.z, 2, "Mini golf: eight holes · $3", () => {
      if (!g.spend(3)) return;
      g.transition(() => {
        g.begin(this.putt, "whack");
        this.putt.start();
      });
    });
    const d = STATION.door;
    g.addSpot("street", d.x, d.z, 2.2, "Go in to Celebration Station", () => g.enter("station"));
    const r = this.room;
    g.addSpot("station", r.exit.x, r.exit.z, 1.9, "Out to the parking lot", () => g.leave(d.x, d.z + 1.4, 0));
    g.addSpot("station", r.back.x, r.back.z, 1.7, "Out back: karts, boats, cages and golf", () => g.leave(234.4, 610, Math.PI));
    g.addSpot("station", r.prizes.x, r.prizes.z, 1.9, "Prize Depot: spend your tickets", () => g.open("prizes"));
    g.addSpot("station", r.pizza.x, r.pizza.z, 1.7, "Slice of pizza · $3", () => {
      if (!g.spend(3)) return;
      g.serve(r.pizza.x, r.pizza.z);
      g.sound.crunch();
      g.feed(120);
      g.toast("Square cut, extra cheese, paper plate. Benji's fed, and he moves quicker for a while.", 3.6);
    });
    for (const c of r.cabinets) {
      const cab = [...MOVIE_CABINETS, ...RETRO_CABINETS].find((k) => k.id === c.id)!;
      g.addSpot("station", c.x, c.z, 1, `Play ${cab.name}`, () => g.playCabinet(cab.id));
    }
    for (const c of r.coin)
      g.addSpot("station", c.x, c.z - 1.7, 1.15, `Ride ${c.name} · $1`, () => {
        if (!g.spend(1)) return;
        g.begin(this.coins, "whack");
        this.coins.start(c.id);
      });
  }

  /** While he is out of doors. */
  update(dt: number, eye: THREE.Vector3) {
    const near = Math.hypot(eye.x - 215, eye.z - 583) < 150;
    this.parent.visible = near;
    if (this.g.activity !== this.boats) this.boats.idle(dt, near);
    if (near && this.g.activity !== this.putt) this.putt.idle(dt);
  }
}
