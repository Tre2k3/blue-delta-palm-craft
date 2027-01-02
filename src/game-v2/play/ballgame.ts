import * as THREE from "three";
import { clamp, damp, dampAngle, rng } from "../core/util";
import { basketballTex, tex } from "../gfx/tex";

/**
 * A game of basketball that plays itself: ten men and two referees on a full court, bringing it up,
 * swinging it round, driving, dunking, missing and going after the rebound, with a clock and a score.
 * Everything is in the court's own frame: x along it, z across it, the rims at the two ends.
 */
export const COURT_L = 14.33;
export const COURT_W = 7.62;
const RIM_X = COURT_L - 1.6;
export const RIM_Y = 3.05;
const QUARTER = 150;
const GRAV = 9.8;

type Pose = "run" | "guard" | "shoot" | "dunk" | "reach" | "pass" | "party" | "ref";
type Man = {
  team: 0 | 1 | 2;
  x: number;
  z: number;
  y: number;
  vy: number;
  tx: number;
  tz: number;
  face: number;
  want: number | null;
  speed: number;
  stride: number;
  pose: Pose;
  t: number;
  tall: number;
  quick: number;
  seed: number;
};

type Flight = { from: THREE.Vector3; v: THREE.Vector3; t: number; T: number; kind: "pass" | "shot" | "loose"; to?: number; good?: boolean; pts?: number; by?: number; touched?: boolean };

export type BallEvent = "bounce" | "rim" | "swish" | "dunk" | "score" | "visitors" | "buzzer" | "whistle" | "final" | "tip";

/** Where the five stand when they have it, out from the rim they are going at. */
const SPOTS: [number, number][] = [[9.2, 0], [6.6, 5.6], [6.6, -5.6], [1.4, 6.6], [2.4, -2.6]];
const HOME_NUM = [12, 1, 23, 34, 50];
const AWAY_NUM = [3, 10, 21, 7, 44];

const _o = new THREE.Vector3();
const _m = new THREE.Matrix4();

export class BallGame {
  readonly group = new THREE.Group();
  readonly score: [number, number] = [58, 57];
  quarter = 3;
  clock = 118;
  shotClock = 24;
  /** 0..1: how loud the house is. It lifts the home side a little. */
  noise = 0.3;
  over = 0;
  readonly ball = new THREE.Vector3(0, 1, 0);
  onEvent: (e: BallEvent) => void = () => {};
  private men: Man[] = [];
  private r = rng(2004);
  private has = 0;
  private side: 0 | 1 = 0;
  private flight: Flight | null = null;
  private think = 1;
  private passes = 0;
  private hold = 0;
  private dribble = 0;
  private rigs: Rig[] = [];
  private parts: Parts;
  private ballMesh: THREE.Mesh;
  private shadow: THREE.InstancedMesh;
  private drive = 0;
  private swap = 4;
  /** A net moves when it is gone through: seconds left of it, one for each end. */
  readonly nets: [number, number] = [0, 0];

  constructor() {
    for (let i = 0; i < 12; i++) {
      const team = (i < 5 ? 0 : i < 10 ? 1 : 2) as 0 | 1 | 2;
      this.men.push({
        team, x: (this.r() - 0.5) * 16, z: (this.r() - 0.5) * 10, y: 0, vy: 0, tx: 0, tz: 0, face: 0, want: null, speed: 0, stride: this.r() * 6, pose: team === 2 ? "ref" : "run", t: 0,
        tall: team === 2 ? 0.94 : [0.97, 0.99, 1.02, 1.05, 1.09][i % 5]!, quick: team === 2 ? 5 : [7.6, 7.2, 7, 6.6, 6.2][i % 5]!, seed: this.r() * 10,
      });
    }
    this.parts = new Parts(12);
    this.group.add(...this.parts.meshes);
    for (let i = 0; i < 12; i++) {
      const m = this.men[i]!;
      const rig = new Rig(m.tall);
      this.rigs.push(rig);
      const number = i < 5 ? HOME_NUM[i]! : AWAY_NUM[i - 5]!;
      const shirt = new THREE.Mesh(this.parts.torso, new THREE.MeshStandardMaterial({ map: jersey(m.team, number), roughness: 0.75 }));
      shirt.matrixAutoUpdate = false;
      shirt.frustumCulled = false;
      this.group.add(shirt);
      rig.shirt = shirt;
      const skin = [0x5a3826, 0x7a4e34, 0x4a2e20, 0x8e6244, 0x6a4430, 0x3f281c, 0xa87854][(i * 3 + 1) % 7]!;
      this.parts.paint(i, m.team, skin, i);
    }
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 16), new THREE.MeshStandardMaterial({ map: basketballTex(), roughness: 0.6 }));
    this.group.add(this.ballMesh);
    const blob = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(64, 64, (g) => {
      const s = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      s.addColorStop(0, "rgba(0,0,0,0.55)");
      s.addColorStop(1, "rgba(0,0,0,0)");
      g.clearRect(0, 0, 64, 64);
      g.fillStyle = s;
      g.fillRect(0, 0, 64, 64);
    }, { repeat: false }) });
    this.shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blob, 13);
    this.shadow.frustumCulled = false;
    this.shadow.renderOrder = 3;
    this.group.add(this.shadow);
    this.spots(true);
    this.pose(0);
  }

  /** Which way a side is going this half. */
  private dir(team: 0 | 1) {
    return (team === 0 ? 1 : -1) * (this.quarter > 2 ? -1 : 1);
  }
  get possession() {
    return this.side;
  }
  /** For the camera on the big screen and the tests. */
  get holder() {
    const m = this.men[this.has]!;
    return { x: m.x, z: m.z, team: m.team };
  }
  get players() {
    return this.men;
  }

  shout() {
    this.noise = Math.min(1, this.noise + 0.25);
  }

  private spots(snap = false) {
    const d = this.dir(this.side);
    for (let i = 0; i < 5; i++) {
      const a = this.men[this.side * 5 + i]!;
      const b = this.men[(1 - this.side) * 5 + i]!;
      const [out, across] = SPOTS[i]!;
      a.tx = d * (RIM_X - out);
      a.tz = across;
      if (snap) {
        a.x = a.tx;
        a.z = a.tz;
        b.x = a.tx + d * 1.4;
        b.z = a.tz * 0.8;
      }
    }
  }

  private turnover(to: 0 | 1, who: number, wait: number) {
    this.side = to;
    this.has = who;
    this.passes = 0;
    this.shotClock = 24;
    this.hold = wait;
    this.think = 1.4 + this.r();
    this.drive = 0;
    this.flight = null;
    this.spots();
  }

  private throwTo(to: number) {
    const a = this.men[this.has]!;
    const b = this.men[to]!;
    a.pose = "pass";
    a.t = 0.35;
    const T = clamp(Math.hypot(a.x - b.x, a.z - b.z) / 12, 0.2, 0.75);
    const from = new THREE.Vector3(a.x + Math.sin(a.face) * 0.4, 1.35 * a.tall, a.z + Math.cos(a.face) * 0.4);
    const v = new THREE.Vector3((b.x - from.x) / T, (1.3 - from.y) / T + 0.5 * GRAV * T, (b.z - from.z) / T);
    this.flight = { from, v, t: 0, T, kind: "pass", to };
    this.passes++;
  }

  private shootIt(dunk: boolean) {
    const m = this.men[this.has]!;
    const d = this.dir(this.side);
    const rx = d * RIM_X;
    const far = Math.hypot(m.x - rx, m.z);
    const three = far > 7;
    m.face = Math.atan2(rx - m.x, -m.z);
    if (dunk) {
      m.pose = "dunk";
      m.t = 0.95;
      m.vy = 5.1;
      m.y = 0.01;
      m.tx = d * (RIM_X - 0.45);
      m.tz = 0;
      return;
    }
    const lift = m.team === 0 ? this.noise * 0.09 : -this.noise * 0.05;
    const good = this.r() < (three ? 0.36 : far < 3 ? 0.58 : 0.44) + lift;
    m.pose = "shoot";
    m.t = 0.9;
    m.vy = 3.1;
    m.y = 0.01;
    const from = new THREE.Vector3(m.x + Math.sin(m.face) * 0.25, 2.55 * m.tall, m.z + Math.cos(m.face) * 0.25);
    // A miss catches the iron on one side of it or the other.
    const off = good ? 0 : 0.2 + this.r() * 0.05;
    const a = this.r() * Math.PI * 2;
    const T = clamp(0.62 + far * 0.055, 0.66, 1.25);
    const v = new THREE.Vector3((rx + Math.cos(a) * off - from.x) / T, (RIM_Y + (good ? 0 : 0.1) - from.y) / T + 0.5 * GRAV * T, (Math.sin(a) * off - from.z) / T);
    this.flight = { from, v, t: 0, T, kind: "shot", good, pts: three ? 3 : 2, by: this.has };
  }

  private points(n: number) {
    this.score[this.side] += n;
    this.onEvent(this.side === 0 ? "score" : "visitors");
    if (this.side === 0) this.noise = Math.min(1, this.noise + 0.3);
    const other = (1 - this.side) as 0 | 1;
    const baller = other * 5;
    const m = this.men[baller]!;
    // In from under the rim it went through.
    m.tx = this.dir(this.side) * (COURT_L - 0.6);
    m.tz = 1.6;
    this.turnover(other, baller, 1.5);
    m.tx = -this.dir(other) * (COURT_L - 1.2);
    m.tz = 1.6;
  }

  update(dt: number) {
    dt = Math.min(dt, 0.05);
    this.noise = Math.max(0.2, this.noise - dt * 0.035);
    for (const i of [0, 1] as const) this.nets[i] = Math.max(0, this.nets[i] - dt);
    if (this.over > 0) {
      this.over -= dt;
      const won = this.score[0] >= this.score[1] ? 0 : 1;
      for (const m of this.men) if (m.team === won && this.quarter === 4) m.pose = "party";
      if (this.over <= 0) {
        if (this.quarter === 4) {
          this.score[0] = this.score[1] = 0;
          this.quarter = 1;
        } else this.quarter++;
        this.clock = QUARTER;
        for (const m of this.men) if (m.team !== 2) m.pose = "run";
        this.turnover(this.quarter % 2 ? 0 : 1, this.quarter % 2 ? 0 : 5, 1);
        this.onEvent(this.quarter === 1 ? "tip" : "whistle");
      }
      this.move(dt);
      this.pose(dt);
      return;
    }
    const live = this.hold <= 0;
    if (live) {
      this.clock -= dt;
      this.shotClock -= dt;
    } else this.hold -= dt;
    this.swap -= dt;
    const d = this.dir(this.side);
    const m = this.men[this.has]!;
    if (this.flight) this.fly(dt);
    else if (m.pose === "dunk") {
      // At the top of it the ball goes through.
      if (m.t < 0.42) {
        const end = d > 0 ? 1 : 0;
        this.nets[end] = 0.7;
        this.ball.set(d * RIM_X, RIM_Y - 0.3, 0);
        this.onEvent("dunk");
        const t = m.t;
        this.points(2);
        m.pose = "dunk";
        m.t = t;
      }
    } else if (live) {
      this.think -= dt;
      const front = m.x * d > -2;
      const far = Math.hypot(m.x - d * RIM_X, m.z);
      if (this.drive > 0) {
        this.drive -= dt;
        m.tx = d * (RIM_X - 0.8);
        m.tz = m.z * 0.6;
        if (far < 2.5) this.shootIt(this.r() < 0.55);
        else if (this.drive <= 0) this.think = 0.1;
      } else if (this.think <= 0 && front) {
        const roll = this.r();
        const late = this.shotClock < 6;
        if (late || (this.passes > 1 && roll < 0.34)) this.shootIt(false);
        else if (roll < 0.52 && this.passes > 0) this.drive = 2.4;
        else {
          const mates = [0, 1, 2, 3, 4].map((i) => this.side * 5 + i).filter((i) => i !== this.has);
          this.throwTo(mates[Math.floor(this.r() * mates.length)]!);
        }
        this.think = 0.8 + this.r() * 1.3;
      } else if (this.think <= 0) this.think = 0.25;
      if (this.swap <= 0) {
        // The other four move about: two of them change places.
        this.swap = 2.4 + this.r() * 2.5;
        const a = this.men[this.side * 5 + 1 + Math.floor(this.r() * 4)]!;
        const b = this.men[this.side * 5 + 1 + Math.floor(this.r() * 4)]!;
        const [tx, tz] = [a.tx, a.tz];
        a.tx = b.tx;
        a.tz = b.tz;
        b.tx = tx;
        b.tz = tz;
      }
      if (front && this.has % 5 === 0 && this.drive <= 0) {
        m.tx = d * (RIM_X - 8.8);
        m.tz = Math.sin(this.clock * 0.8) * 2.4;
      }
    }
    if (live && !this.flight && m.pose !== "dunk") {
      if (this.has % 5 === 0 && m.x * d <= -2) {
        m.tx = d * (RIM_X - 8.8);
        m.tz = 0;
      }
    }
    // The other side: each man between his man and the rim.
    const o = (1 - this.side) * 5;
    for (let i = 0; i < 5; i++) {
      const a = this.men[this.side * 5 + i]!;
      const b = this.men[o + i]!;
      if (this.flight?.kind === "loose") continue;
      const rx = d * RIM_X;
      const tight = this.side * 5 + i === this.has ? 1.15 : 1.9;
      const len = Math.hypot(rx - a.x, a.z) || 1;
      b.tx = a.x + ((rx - a.x) / len) * Math.min(tight, len * 0.7);
      b.tz = a.z + (-a.z / len) * Math.min(tight, len * 0.7);
      b.want = Math.atan2(a.x - b.x, a.z - b.z);
      if (b.pose === "run" || b.pose === "guard") b.pose = Math.hypot(a.x - b.x, a.z - b.z) < 3.2 && a.x * d > -2 ? "guard" : "run";
      if (a.pose === "shoot" && a.t > 0.5 && b.y <= 0 && Math.hypot(a.x - b.x, a.z - b.z) < 2 && b.pose !== "reach") {
        b.pose = "reach";
        b.t = 0.7;
        b.vy = 3;
        b.y = 0.01;
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = this.men[this.side * 5 + i]!;
      a.want = this.side * 5 + i === this.has || this.flight?.to === this.side * 5 + i ? Math.atan2(d * RIM_X - a.x, -a.z) : Math.atan2(this.ball.x - a.x, this.ball.z - a.z);
      if (a.pose === "guard") a.pose = "run";
    }
    // The referees trail the ball down either side.
    for (const i of [10, 11]) {
      const ref = this.men[i]!;
      ref.tx = clamp(this.ball.x * 0.8 + (i === 10 ? -d * 4 : d * 3), -13, 13);
      ref.tz = i === 10 ? 7.1 : -7.1;
      ref.want = Math.atan2(this.ball.x - ref.x, this.ball.z - ref.z);
    }
    this.move(dt);
    if (this.clock <= 0) {
      this.clock = 0;
      this.over = this.quarter === 4 ? 9 : 5;
      this.flight = null;
      if (this.quarter === 4 && this.score[0] === this.score[1]) this.score[0] += 1;
      this.onEvent("buzzer");
      if (this.quarter === 4) this.onEvent("final");
    }
    this.pose(dt);
  }

  private fly(dt: number) {
    const f = this.flight!;
    f.t += dt;
    const t = f.t;
    this.ball.set(f.from.x + f.v.x * t, f.from.y + f.v.y * t - 0.5 * GRAV * t * t, f.from.z + f.v.z * t);
    if (f.kind === "pass" && t >= f.T) {
      this.has = f.to!;
      this.flight = null;
      this.think = 0.7 + this.r() * 1.2;
      return;
    }
    if (f.kind === "shot" && t >= f.T) {
      const end = f.v.x > 0 ? 1 : 0;
      if (f.good) {
        this.nets[end] = 0.7;
        this.onEvent("swish");
        this.ball.set((end ? 1 : -1) * RIM_X, RIM_Y - 0.35, 0);
        this.points(f.pts!);
        return;
      }
      this.onEvent("rim");
      const rx = (end ? 1 : -1) * RIM_X;
      this.flight = { from: this.ball.clone(), v: new THREE.Vector3(-Math.sign(rx) * (1.4 + this.r() * 2.4), 2.6 + this.r() * 1.6, (this.r() - 0.5) * 4.6), t: 0, T: 9, kind: "loose" };
      return;
    }
    if (f.kind === "loose") {
      // Everybody near goes to where it will come down.
      const drop = this.landing(f);
      const near = this.men.slice(0, 10).map((m, i) => ({ m, i, d: Math.hypot(m.x - drop.x, m.z - drop.z) - (m.team === this.side ? 0 : 0.8) })).sort((a, b) => a.d - b.d);
      near.slice(0, 4).forEach(({ m }, k) => {
        m.tx = drop.x + [0, 0.7, -0.6, 0.3][k]!;
        m.tz = drop.z + [0, 0.5, 0.6, -0.8][k]!;
      });
      const first = near[0]!;
      if (this.ball.y < 2.9 && f.v.y - GRAV * t < 0 && first.m.y <= 0 && first.d < 1.4 && first.m.pose !== "reach") {
        first.m.pose = "reach";
        first.m.t = 0.6;
        first.m.vy = 3.4;
        first.m.y = 0.01;
      }
      if (this.ball.y < 2.35 && Math.hypot(first.m.x - this.ball.x, first.m.z - this.ball.z) < 1.1) {
        const team = first.m.team as 0 | 1;
        if (team === this.side) {
          this.has = first.i;
          this.flight = null;
          this.shotClock = 14;
          this.think = 0.5 + this.r();
          this.spots();
        } else this.turnover(team, first.i, 0);
        return;
      }
      if (this.ball.y < 0.13) {
        this.onEvent("bounce");
        const s = 0.68;
        this.flight = { from: new THREE.Vector3(clamp(this.ball.x, -COURT_L, COURT_L), 0.13, clamp(this.ball.z, -COURT_W, COURT_W)), v: new THREE.Vector3(f.v.x * s, Math.abs(f.v.y - GRAV * t) * s, f.v.z * s), t: 0, T: 9, kind: "loose" };
      }
    }
  }

  private landing(f: Flight) {
    // When it is back down to about head height.
    const disc = f.v.y * f.v.y + 2 * GRAV * Math.max(0, f.from.y - 2);
    const T = (f.v.y + Math.sqrt(disc)) / GRAV;
    return { x: clamp(f.from.x + f.v.x * T, -COURT_L, COURT_L), z: clamp(f.from.z + f.v.z * T, -COURT_W, COURT_W) };
  }

  private move(dt: number) {
    for (const m of this.men) {
      if (m.y > 0 || m.vy > 0) {
        m.vy -= GRAV * 1.05 * dt;
        m.y += m.vy * dt;
        if (m.y <= 0) {
          m.y = 0;
          m.vy = 0;
        }
      }
      if (m.t > 0) {
        m.t -= dt;
        if (m.t <= 0 && m.pose !== "ref" && m.pose !== "party") m.pose = "run";
      }
      const dx = m.tx - m.x;
      const dz = m.tz - m.z;
      const d = Math.hypot(dx, dz);
      const still = m.pose === "shoot" || m.pose === "party" || m.pose === "pass";
      const top = still ? 0 : m.pose === "dunk" ? 3.4 : Math.min(m.quick * (d > 5 ? 1 : 0.72), d * 3);
      m.speed += (top - m.speed) * damp(7, dt);
      if (d > 0.05) {
        const s = Math.min(m.speed * dt, d);
        m.x += (dx / d) * s;
        m.z += (dz / d) * s;
      }
      m.stride += m.speed * dt * 2.5;
      const go = m.speed > 3 && d > 0.6 ? Math.atan2(dx, dz) : (m.want ?? m.face);
      if (!still && m.pose !== "dunk") m.face = dampAngle(m.face, go, damp(9, dt));
    }
    // Nobody runs through anybody.
    for (let i = 0; i < 12; i++)
      for (let k = i + 1; k < 12; k++) {
        const a = this.men[i]!;
        const b = this.men[k]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.72 || d < 1e-4) continue;
        const p = (0.72 - d) / 2 / d;
        a.x -= dx * p;
        a.z -= dz * p;
        b.x += dx * p;
        b.z += dz * p;
      }
  }

  private pose(dt: number) {
    const holder = this.men[this.has]!;
    this.dribble += dt;
    this.men.forEach((m, i) => {
      const own = i === this.has && !this.flight && this.over <= 0;
      const rig = this.rigs[i]!;
      rig.set(m, own, this.dribble);
      rig.root.updateMatrixWorld(true);
      this.parts.copy(i, rig);
      rig.shirt!.matrix.copy(rig.chest.matrixWorld);
      rig.shirt!.matrixWorldNeedsUpdate = true;
      _m.makeScale(1.15 - Math.min(0.5, m.y * 0.4), 1, 1.15 - Math.min(0.5, m.y * 0.4)).setPosition(m.x, 0.02, m.z);
      this.shadow.setMatrixAt(i, _m);
    });
    if (!this.flight && this.over <= 0) {
      const rig = this.rigs[this.has]!;
      if (holder.pose === "dunk" || holder.pose === "shoot" || this.hold > 0) rig.handR.getWorldPosition(_o);
      else {
        // Off the hand, down to the boards and back.
        const p = (this.dribble * 1.9) % 1;
        const was = ((this.dribble - dt) * 1.9) % 1;
        if (was < 0.5 && p >= 0.5 && dt > 0) this.onEvent("bounce");
        const y = 0.13 + 0.92 * holder.tall * Math.abs(Math.cos(p * Math.PI));
        _o.set(holder.x + Math.sin(holder.face) * 0.36 - Math.cos(holder.face) * 0.36, y, holder.z + Math.cos(holder.face) * 0.36 + Math.sin(holder.face) * 0.36);
      }
      this.ball.copy(_o);
    }
    this.ballMesh.position.copy(this.ball);
    this.ballMesh.rotation.x += dt * 9;
    this.ballMesh.rotation.z += dt * 4;
    _m.makeScale(0.36, 1, 0.36).setPosition(this.ball.x, 0.021, this.ball.z);
    this.shadow.setMatrixAt(12, _m);
    this.shadow.instanceMatrix.needsUpdate = true;
    this.parts.flush();
  }
}

/** A vest wrapped round a body: the city across the chest, the number under it, the number big on the back. */
function jersey(team: 0 | 1 | 2, number: number) {
  return tex(1024, 512, (g, w, h) => {
    if (team === 2) {
      for (let i = 0; i < 32; i++) {
        g.fillStyle = i % 2 ? "#16181c" : "#e8e8ea";
        g.fillRect((i * w) / 32, 0, w / 32 + 1, h);
      }
      return;
    }
    const home = team === 0;
    g.fillStyle = home ? "#14264f" : "#f3f1ea";
    g.fillRect(0, 0, w, h);
    // Side panels, and a band at the hem.
    g.fillStyle = home ? "#7fb0e6" : "#a8262e";
    for (const x of [0.25, 0.75]) g.fillRect(w * x - 22, 0, 44, h);
    g.fillRect(0, h - 26, w, 26);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const ink = home ? "#ffffff" : "#a8262e";
    const edge = home ? "#7fb0e6" : "#22242a";
    const put = (s: string, x: number, y: number, px: number) => {
      g.font = `900 ${px}px "Bebas Neue", Impact, "Arial Narrow", sans-serif`;
      g.lineWidth = px * 0.09;
      g.strokeStyle = edge;
      g.strokeText(s, x, y);
      g.fillStyle = ink;
      g.fillText(s, x, y);
    };
    put(home ? "MEMPHIS" : "VISITORS", w / 2, h * 0.33, 74);
    put(String(number), w / 2, h * 0.62, 170);
    for (const x of [0, w]) put(String(number), x, h * 0.5, 250);
  }, { repeat: false, aniso: 8 });
}

/** A face, drawn once and worn by everybody in his own colour: brows, eyes, nose, mouth, a close beard. */
function face() {
  return tex(1024, 512, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    // Up the profile the shape runs neck, chin, cheeks, crown.
    const c = w / 2;
    const y = (v: number) => h * (1 - v);
    // Hair: a line across the forehead, down round the ears and across the back of the neck.
    g.fillStyle = "#120d0b";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, 0);
    g.lineTo(w, y(0.42));
    g.lineTo(c + 275, y(0.42));
    g.lineTo(c + 245, y(0.6));
    g.lineTo(c + 225, y(0.76));
    g.quadraticCurveTo(c, y(0.84), c - 225, y(0.76));
    g.lineTo(c - 245, y(0.6));
    g.lineTo(c - 275, y(0.42));
    g.lineTo(0, y(0.42));
    g.fill();
    const beard = g.createLinearGradient(0, y(0.52), 0, y(0.3));
    beard.addColorStop(0, "rgba(40,26,20,0)");
    beard.addColorStop(1, "rgba(40,26,20,0.72)");
    g.fillStyle = beard;
    g.fillRect(c - 170, y(0.52), 340, h * 0.22);
    for (const s of [-1, 1]) {
      const ex = c + s * 62;
      g.fillStyle = "rgba(60,36,26,0.35)";
      g.beginPath();
      g.ellipse(ex, y(0.665), 44, 26, 0, 0, 7);
      g.fill();
      g.fillStyle = "#ffffff";
      g.shadowBlur = 0;
      g.beginPath();
      g.ellipse(ex, y(0.66), 31, 14, 0, 0, 7);
      g.fill();
      g.fillStyle = "#120c0a";
      g.beginPath();
      g.arc(ex - s * 3, y(0.66), 13, 0, 7);
      g.fill();
      g.fillRect(ex - 36, y(0.725), 72, 12);
    }
    g.fillStyle = "rgba(50,28,20,0.45)";
    g.fillRect(c - 13, y(0.655), 26, h * 0.07);
    g.beginPath();
    g.ellipse(c, y(0.575), 34, 13, 0, 0, 7);
    g.fill();
    g.fillStyle = "rgba(90,30,28,0.85)";
    g.beginPath();
    g.ellipse(c, y(0.485), 46, 12, 0, 0, 7);
    g.fill();
  }, { repeat: false });
}

/** One man's joints. Everything hangs from the hips. */
class Rig {
  root = new THREE.Object3D();
  hips = new THREE.Object3D();
  chest = new THREE.Object3D();
  head = new THREE.Object3D();
  armL = new THREE.Object3D();
  armR = new THREE.Object3D();
  foreL = new THREE.Object3D();
  foreR = new THREE.Object3D();
  handR = new THREE.Object3D();
  legL = new THREE.Object3D();
  legR = new THREE.Object3D();
  shinL = new THREE.Object3D();
  shinR = new THREE.Object3D();
  footL = new THREE.Object3D();
  footR = new THREE.Object3D();
  shirt?: THREE.Mesh;

  constructor(private tall: number) {
    this.root.add(this.hips);
    this.hips.add(this.chest, this.legL, this.legR);
    this.chest.position.y = 0.06;
    this.chest.add(this.head, this.armL, this.armR);
    this.head.position.y = 0.66;
    for (const [arm, fore, s] of [[this.armL, this.foreL, 1], [this.armR, this.foreR, -1]] as const) {
      arm.position.set(s * 0.225, 0.535, 0);
      arm.add(fore);
      fore.position.y = -0.31;
    }
    this.foreR.add(this.handR);
    this.handR.position.set(0, -0.36, 0.06);
    for (const [leg, shin, foot, s] of [[this.legL, this.shinL, this.footL, 1], [this.legR, this.shinR, this.footR, -1]] as const) {
      leg.position.set(s * 0.105, 0, 0);
      leg.add(shin);
      shin.position.y = -0.46;
      shin.add(foot);
      foot.position.y = -0.45;
    }
    this.root.scale.setScalar(tall);
  }

  set(m: Man, own: boolean, clock: number) {
    const run = clamp(m.speed / 6.5, 0, 1);
    const s = Math.sin(m.stride);
    const c = Math.cos(m.stride);
    this.root.position.set(m.x, 0, m.z);
    this.root.rotation.y = m.face;
    let crouch = 0.03 + run * 0.03;
    let lean = 0.06 + run * 0.2;
    let [lA, lB, rA, rB] = [0, 0, 0, 0];
    // Legs: swing from the hip, and the knee folds on the way through.
    const swing = 0.12 + run * 0.78;
    lA = -s * swing * run;
    rA = s * swing * run;
    lB = 0.12 + run * (0.25 + 1.15 * Math.max(0, c));
    rB = 0.12 + run * (0.25 + 1.15 * Math.max(0, -c));
    // Arms: [forward, out, elbow].
    let L: [number, number, number] = [s * 0.75 * run - 0.05, 0.12, -0.35 - run * 0.95];
    let R: [number, number, number] = [-s * 0.75 * run - 0.05, 0.12, -0.35 - run * 0.95];
    if (m.pose === "guard") {
      crouch = 0.17;
      lean = 0.26;
      const w = Math.sin(clock * 7 + m.seed) * 0.12;
      L = [-0.75 + w, 0.95, -0.5];
      R = [-0.75 - w, 0.95, -0.5];
      lA = rA = -0.5;
      lA -= s * 0.3 * run;
      rA += s * 0.3 * run;
      lB = rB = 0.85;
    } else if (m.pose === "shoot" || m.pose === "reach") {
      const up = m.pose === "reach" ? 1 : clamp((0.9 - m.t) / 0.2, 0, 1);
      L = [-1.5 - up * 1.15, 0.12, -1.2 + up * (m.pose === "reach" ? 1.1 : 0.55)];
      R = [-1.5 - up * 1.35, 0.06, -1.5 + up * 1.45];
      lA = rA = -0.12;
      lB = rB = 0.3;
      lean = 0;
    } else if (m.pose === "dunk") {
      const k = clamp(m.t / 0.95, 0, 1);
      R = [-2.75 + (k < 0.45 ? 1.1 : 0) * (1 - k / 0.45), 0.1, k > 0.45 ? -0.7 : -0.1];
      L = [-0.8, 0.8, -0.7];
      lA = -0.9;
      lB = 1.4;
      rA = 0.35;
      rB = 0.9;
      lean = 0.1;
    } else if (m.pose === "pass") {
      L = [-1.45, 0.1, -0.12];
      R = [-1.45, 0.1, -0.12];
      lean = 0.2;
    } else if (m.pose === "party") {
      const w = Math.sin(clock * 9 + m.seed);
      L = [-2.8 + w * 0.2, 0.3, -0.2];
      R = [-2.8 - w * 0.2, 0.3, -0.2];
      this.root.position.y = Math.max(0, Math.sin(clock * 8 + m.seed)) * 0.28;
    } else if (own) {
      // The right hand rides the ball down and up.
      const p = Math.abs(Math.cos(((clock * 1.9) % 1) * Math.PI));
      R = [-0.62 - p * 0.35, 0.34, -0.55 - p * 0.35];
      L = [-0.55, 0.5, -1];
      crouch = 0.1;
      lean = 0.18 + run * 0.16;
      if (run < 0.3) {
        lA = rA = -0.32;
        lB = rB = 0.6;
      }
    } else if (m.pose === "ref" && run < 0.15) {
      L = [0.3, 0.2, -0.9];
      R = [0.3, 0.2, -0.9];
    }
    const drop = 0.46 * (2 - Math.cos(Math.min(lA, rA)) - Math.cos(Math.min(lB, rB) * 0.5)) * 0.5;
    this.hips.position.y = 0.985 - crouch * 0.8 - (m.y > 0 ? 0 : drop * 0.4) + m.y / this.tall + (m.pose === "run" || own ? Math.abs(c) * 0.035 * run : 0);
    this.hips.rotation.set(0, s * 0.1 * run, 0);
    this.chest.rotation.set(lean, -s * 0.2 * run, 0);
    this.head.rotation.x = -lean * 0.7 - (m.pose === "shoot" || m.pose === "reach" ? 0.35 : 0);
    this.legL.rotation.set(lA, 0, m.pose === "guard" ? 0.3 : 0.03);
    this.legR.rotation.set(rA, 0, m.pose === "guard" ? -0.3 : -0.03);
    this.shinL.rotation.x = lB;
    this.shinR.rotation.x = rB;
    this.footL.rotation.x = m.y > 0 ? 0.6 : clamp(-lA - lB, -0.5, 0.6);
    this.footR.rotation.x = m.y > 0 ? 0.6 : clamp(-rA - rB, -0.5, 0.6);
    this.armL.rotation.set(L[0], 0, L[1]);
    this.armR.rotation.set(R[0], 0, -R[1]);
    this.foreL.rotation.x = L[2];
    this.foreR.rotation.x = R[2];
  }
}

/** The bodies: one shape for each part, drawn for everybody at once. */
class Parts {
  readonly torso: THREE.BufferGeometry;
  readonly meshes: THREE.InstancedMesh[];
  private by: Record<"head" | "hair" | "pelvis" | "arm" | "fore" | "short" | "thigh" | "shin" | "sock" | "shoe", THREE.InstancedMesh>;

  constructor(n: number) {
    const line = (pts: [number, number][], seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    this.torso = line([[0.001, -0.06], [0.168, -0.06], [0.16, 0.08], [0.165, 0.2], [0.198, 0.36], [0.212, 0.46], [0.17, 0.555], [0.075, 0.6], [0.001, 0.6]], 28).rotateY(Math.PI).scale(1, 1, 0.68);
    const make = (geo: THREE.BufferGeometry, count: number, rough = 0.7) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: rough }), count);
      m.frustumCulled = false;
      return m;
    };
    const head = line([[0.001, -0.02], [0.062, 0], [0.058, 0.07], [0.075, 0.1], [0.1, 0.16], [0.108, 0.23], [0.1, 0.3], [0.066, 0.352], [0.001, 0.37]], 22).rotateY(Math.PI).scale(0.88, 1, 1).translate(0, -0.09, 0.015);
    const hair = new THREE.SphereGeometry(0.113, 20, 12, 0, Math.PI * 2, 0, 1.45).scale(0.9, 1, 1.04).rotateX(-0.28).translate(0, 0.155, 0.002);
    const arm = line([[0.001, 0.05], [0.05, 0.035], [0.064, -0.04], [0.055, -0.18], [0.043, -0.31], [0.001, -0.34]], 14);
    const fore = line([[0.001, 0.035], [0.044, 0.015], [0.049, -0.07], [0.033, -0.25], [0.042, -0.3], [0.04, -0.38], [0.02, -0.43], [0.001, -0.435]], 14).scale(1, 1, 0.86);
    const short = line([[0.001, 0.115], [0.07, 0.1], [0.116, 0.045], [0.128, -0.1], [0.14, -0.33], [0.118, -0.33], [0.1, 0.0]], 18);
    const thigh = line([[0.001, 0.02], [0.09, 0], [0.085, -0.25], [0.06, -0.44], [0.055, -0.49], [0.001, -0.52]], 16);
    const shin = line([[0.001, 0.05], [0.056, 0.03], [0.063, -0.1], [0.055, -0.22], [0.037, -0.42], [0.001, -0.45]], 16);
    const sock = line([[0.05, -0.2], [0.046, -0.3], [0.042, -0.44]], 16);
    const shoe = new THREE.CapsuleGeometry(0.052, 0.17, 6, 14).rotateX(Math.PI / 2).scale(0.98, 1.05, 1).translate(0, -0.012, 0.062);
    const pelvis = line([[0.001, 0.09], [0.166, 0.09], [0.172, 0], [0.15, -0.1], [0.001, -0.13]], 22).scale(1.06, 1, 0.74);
    this.by = { head: make(head, n, 0.55), hair: make(hair, n, 0.95), pelvis: make(pelvis, n), arm: make(arm, n * 2, 0.55), fore: make(fore, n * 2, 0.55), short: make(short, n * 2), thigh: make(thigh, n * 2, 0.55), shin: make(shin, n * 2, 0.55), sock: make(sock, n * 2, 0.9), shoe: make(shoe, n * 2, 0.5) };
    this.by.head.material = new THREE.MeshStandardMaterial({ roughness: 0.55, map: face() });
    this.by.short.material = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
    this.by.sock.material = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    this.meshes = Object.values(this.by);
  }

  paint(i: number, team: 0 | 1 | 2, skin: number, k: number) {
    const c = new THREE.Color();
    const s = (m: THREE.InstancedMesh, at: number, hex: number) => m.setColorAt(at, c.setHex(hex));
    s(this.by.head, i, skin);
    s(this.by.hair, i, k % 5 === 3 ? 0x3a2418 : 0x15100d);
    const kit = team === 0 ? 0x14264f : team === 1 ? 0xf3f1ea : 0x16181c;
    s(this.by.pelvis, i, kit);
    for (const h of [0, 1]) {
      const at = i * 2 + h;
      s(this.by.arm, at, skin);
      s(this.by.fore, at, skin);
      s(this.by.short, at, kit);
      s(this.by.thigh, at, team === 2 ? kit : skin);
      s(this.by.shin, at, team === 2 ? kit : skin);
      s(this.by.sock, at, team === 0 ? 0xf6f6f6 : team === 1 ? 0xa8262e : 0x16181c);
      s(this.by.shoe, at, team === 0 ? 0x7fb0e6 : team === 1 ? 0x22242a : 0x101114);
    }
  }

  copy(i: number, r: Rig) {
    const b = this.by;
    b.head.setMatrixAt(i, r.head.matrixWorld);
    b.hair.setMatrixAt(i, r.head.matrixWorld);
    b.pelvis.setMatrixAt(i, r.hips.matrixWorld);
    for (const [h, arm, fore, leg, shin, foot] of [[0, r.armL, r.foreL, r.legL, r.shinL, r.footL], [1, r.armR, r.foreR, r.legR, r.shinR, r.footR]] as const) {
      const at = i * 2 + h;
      b.arm.setMatrixAt(at, arm.matrixWorld);
      b.fore.setMatrixAt(at, fore.matrixWorld);
      b.short.setMatrixAt(at, leg.matrixWorld);
      b.thigh.setMatrixAt(at, leg.matrixWorld);
      b.shin.setMatrixAt(at, shin.matrixWorld);
      b.sock.setMatrixAt(at, shin.matrixWorld);
      b.shoe.setMatrixAt(at, foot.matrixWorld);
    }
  }

  flush() {
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
