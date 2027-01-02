import * as THREE from "three";
import type { HudState } from "../core/types";
import { clamp, damp } from "../core/util";
import type { Activity, Game } from "../game";
import { CURB, FAIR, LIBERTY_FOOD } from "../world/map";
import type { Fair } from "../world/fair";
import type { Liberty, Ride, Stall, StallId } from "../world/liberty";
import { Part } from "../world/parts";
import { seatIn } from "./waterslide";

const Y0 = CURB;
const _e = new THREE.Vector3();
const _was = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _up = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _eu = new THREE.Euler();
const BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const kmh = (v: number) => `${Math.round(v * 3.6)} km/h`;
/** Long enough to need somebody running alongside with the camera. */
const FOLLOW = new Set(["casey", "turnpike", "revolution", "sky", "sky2", "wagon", "dipper"]);

/** In the seat of anything that has one. The ride moves itself; this is him on it. */
export class ThrillRide implements Activity {
  private on = false;
  private eyes = true;
  private t = 0;
  private line = 0;
  private call = "";
  private callLeft = 0;
  private lookX = 0;
  private lookY = 0;
  private top = 0;
  private scare = 0;
  private hands = 0;
  private wind = 0;
  private at = new THREE.Vector3();
  ride: Ride;

  constructor(
    private g: Game,
    private liberty: Liberty,
    private others: { hold(id: string | null): void },
  ) {
    this.ride = liberty.rides[0]!;
  }

  get hints(): [string, string][] {
    return [
      ...((this.ride?.control ? [this.ride.control] : this.ride?.wild > 0.3 ? [["Space", "Hands up"]] : []) as [string, string][]),
      ...((this.eyes ? [["Mouse", "Look around"]] : []) as [string, string][]),
      ["C", this.eyes ? "Outside view" : "From the seat"],
      ["Q", "Get off"],
    ];
  }

  start(ride: Ride) {
    this.ride = ride;
    this.on = true;
    this.t = this.line = this.top = this.scare = this.hands = this.wind = 0;
    this.lookX = this.lookY = 0;
    this.liberty.held = ride.id;
    this.others.hold(ride.id);
    ride.start?.();
    ride.step(0, 0, this.g.time);
    ride.eye.updateWorldMatrix(true, false);
    ride.eye.getWorldPosition(_was);
    this.say(ride.opening, 2.6);
    this.place(0, true);
    this.g.push();
  }

  get seeing() {
    return this.on && this.eyes && this.g.headset.on !== "ar";
  }
  flip() {
    this.eyes = !this.eyes;
    this.place(0, true);
    this.g.push();
  }
  private say(text: string, seconds = 1.8) {
    this.call = text;
    this.callLeft = seconds;
    this.g.push();
  }

  update(dt: number) {
    if (!this.on) return;
    const g = this.g;
    const r = this.ride;
    this.t += dt;
    if (this.callLeft > 0 && (this.callLeft -= dt) <= 0) this.say("", 0);
    const tracked = !!r.over;
    const power = tracked ? 1 : clamp(this.t / 4.5, 0, 1) * clamp((r.seconds - this.t) / 5.5, 0, 1);
    if (r.work) r.work(dt, g.input.down("action") || g.input.throttle() > 0.2, g.input.move().y);
    r.step(dt, power, g.time);
    const next = r.lines[this.line];
    if (next && this.t > next[0]) {
      this.line++;
      this.say(next[1], 2);
    }
    this.place(dt, false);
    // How fast his own seat is going, and whether it is falling away under him.
    r.eye.getWorldPosition(_e);
    if (dt > 0) {
      const fall = (_was.y - _e.y) / dt;
      const speed = _was.distanceTo(_e) / dt;
      if (speed < 60) this.top = Math.max(this.top, speed);
      this.wind += (clamp((speed - 5) / 18, 0, 1) - this.wind) * damp(4, dt);
      g.sound.setWind(this.wind);
      this.scare -= dt;
      if (r.wild >= 0.35 && fall > 5.5 && this.scare <= 0) {
        this.scare = 3.2;
        g.sound.scream(clamp(r.wild, 0.5, 1));
        g.buzz(35);
      }
    }
    _was.copy(_e);
    if (!r.control && r.wild > 0.3 && g.input.down("action")) {
      if (this.hands === 0) this.say("HANDS UP!", 0.8);
      this.hands += dt;
    }
    if (r.over ? r.over() : this.t > r.seconds) this.done();
  }

  private place(dt: number, snap: boolean) {
    const g = this.g;
    const cam = g.camera;
    const r = this.ride;
    r.eye.updateWorldMatrix(true, false);
    r.eye.getWorldPosition(_e);
    r.eye.getWorldQuaternion(_q);
    g.pos.x = _e.x;
    g.pos.z = _e.z;
    _a.set(0, 0, 1).applyQuaternion(_q);
    _up.set(0, 1, 0).applyQuaternion(_q);
    g.heading = Math.atan2(_a.x, _a.z);
    if (this.seeing) {
      this.lookX = clamp(this.lookX - g.input.takeLook(), -2.7, 2.7);
      this.lookY = clamp(this.lookY - g.input.takeLookY(), -1.2, 1.2);
      cam.position.copy(_e);
      cam.quaternion.copy(_q).multiply(BACK).multiply(_r.setFromEuler(_eu.set(this.lookY - (g.headset.on ? 0 : 0.1), this.lookX, 0, "YXZ")));
      this.fov((cam.aspect < 1 ? 82 : 70) + this.wind * 12, dt, snap);
      return;
    }
    if (FOLLOW.has(r.id)) {
      const flat = Math.hypot(_a.x, _a.z) || 1;
      _b.set(_e.x - (_a.x / flat) * 6.5, Math.max(_e.y + 2.4, Y0 + 2.6), _e.z - (_a.z / flat) * 6.5);
      if (r.id.startsWith("sky")) _b.set(_e.x - _a.x * 5, _e.y + 0.6, _e.z + 5);
      // Alongside the train, on the park side, where the roof isn't in the way.
      if (r.id === "casey") _b.set(_e.x + (_a.z / flat) * -5.5 - _a.x * 2, Y0 + 2.7, _e.z + (_a.x / flat) * 5.5 - _a.z * 2);
      cam.position.lerp(_b, snap ? 1 : damp(4, dt));
    } else cam.position.set(r.view.x, Y0 + r.view.y, r.view.z);
    this.at.lerp(_b.set(_e.x, _e.y - 0.4, _e.z), snap ? 1 : damp(7, dt));
    if (!FOLLOW.has(r.id)) this.at.lerp(_b.set(r.x, Math.min(_e.y, Y0 + 7), r.z), snap ? 0.4 : damp(2, dt));
    cam.lookAt(this.at);
    this.fov(cam.aspect < 1 ? 74 : 58, dt, snap);
    // Him in his seat, tipped the way it is tipped.
    _b.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const side = _up.dot(_b);
    _b.set(0, 1, 0).applyQuaternion(cam.quaternion);
    g.benji.tilt = Math.atan2(-side, _up.dot(_b));
    seatIn(g.benji, _e.y - _up.y * 0.92, Y0);
    g.pos.x = _e.x - _up.x * 0.9;
    g.pos.z = _e.z - _up.z * 0.9;
  }

  private fov(want: number, dt: number, snap: boolean) {
    const cam = this.g.camera;
    if (Math.abs(cam.fov - want) < 0.1) return;
    cam.fov += (want - cam.fov) * (snap ? 1 : damp(4, dt));
    cam.updateProjectionMatrix();
  }

  private off() {
    const g = this.g;
    const r = this.ride;
    this.on = false;
    this.liberty.held = null;
    this.others.hold(null);
    g.sound.setWind(0);
    // The sky ride puts him down at the other end.
    const far = r.id === "sky" || r.id === "sky2" ? this.liberty.rides.find((x) => x.id === (r.id === "sky" ? "sky2" : "sky"))! : r;
    const end = this.t > 20 ? far : r;
    g.pos.x = end.spot.x;
    g.pos.z = end.spot.z;
    g.heading = g.camYaw = end.off;
    g.benji.pose = null;
    g.benji.lift = g.benji.sink = g.benji.tilt = 0;
    g.benji.side = false;
    g.end("walk");
  }

  private done() {
    const g = this.g;
    const r = this.ride;
    this.off();
    g.sound.cheer();
    const id = r.id === "sky2" ? "sky" : r.id;
    const times = (g.save.best[`ride_${id}`] ?? 0) + 1;
    g.save.best[`ride_${id}`] = times;
    g.earn(0, times === 1 ? 1 : 0, { quiet: true });
    g.emit("fairride", 1);
    const had = g.libertyDay.ridden();
    if (r.wild >= 0.6)
      g.showResults(
        {
          title: `${r.name.toUpperCase()} · SURVIVED`,
          sub: r.about,
          rows: [
            ["Top speed", kmh(this.top)],
            ["Hands in the air", `${this.hands.toFixed(1)} s`],
            ["Times ridden", `${times}`],
            ["Rides ridden", `${had} of ${g.libertyDay.total}`],
          ],
          pay: 0,
          respect: times === 1 ? 1 : 0,
          tickets: 0,
          record: false,
          again: `Ride again · ${g.libertyDay.price(r.price)}`,
          win: true,
        },
        () => g.libertyDay.ride(r.id),
        () => {},
      );
    else g.toast(`${r.name}: ridden. ${had} of ${g.libertyDay.total} rides in the park.${times === 1 ? " +1 Respect" : ""}`, 4);
    g.libertyDay.check();
  }

  quit() {
    this.off();
  }

  hud(h: HudState) {
    const r = this.ride;
    h.machine = {
      name: r.name,
      stats: [
        ["Speed", kmh(r.pace()), "#5ae0ff"],
        ["Top", kmh(this.top), "#39ff14"],
      ],
      call: this.call,
      meter: false,
      act: r.control?.[1] ?? "Hands up",
    };
  }
}

// ------------------------------------------------------------------ the stalls

type Target = { mesh: THREE.Object3D; x: number; y: number; z: number; r: number; up: boolean; v: THREE.Vector3; spin: number; row: number; worth: number; a: number };
const STALL: Record<StallId, { name: string; price: number; shots: number; seconds: number; act: string; how: string }> = {
  darts: { name: "Balloon Darts", price: 2, shots: 5, seconds: 0, act: "Throw", how: "Five darts. The small ones pay more." },
  rings: { name: "Ring Toss", price: 2, shots: 6, seconds: 0, act: "Toss", how: "Drop a ring over a bottle neck. Gold pays triple." },
  ducks: { name: "Duck Pond", price: 1, shots: 3, seconds: 0, act: "Scoop", how: "Pick three ducks. The number's underneath." },
  bottles: { name: "Milk Bottles", price: 2, shots: 3, seconds: 0, act: "Throw", how: "Three balls, six bottles. Hit them low." },
  water: { name: "Water Race", price: 2, shots: 0, seconds: 30, act: "Squirt", how: "Hold the water on the bullseye. First duck up the pole wins." },
  gallery: { name: "Shooting Gallery", price: 2, shots: 0, seconds: 25, act: "Fire", how: "25 seconds. Stars are worth five." },
};

/** Point at it and let go: the six stalls all play the same way, and all pay in tickets. */
export class StallGame implements Activity {
  get hints(): [string, string][] {
    return [
      ["Mouse", "Aim"],
      ["Click", STALL[this.id].act],
      ["Q", "Walk away"],
    ];
  }
  id: StallId = "darts";
  private stall: Stall;
  private sets = new Map<StallId, { root: THREE.Group; things: Target[]; extra: THREE.Object3D[] }>();
  private sight: THREE.Group;
  private shot = new THREE.Group();
  private stream: THREE.Mesh;
  private u = 0;
  private v = 1.8;
  private t = 0;
  private left = 0;
  private score = 0;
  private hits = 0;
  private ready = 0;
  private fly = -1;
  private aimed = { u: 0, v: 0 };
  private race = [0, 0, 0, 0];
  private over = false;
  private call = "";
  private callLeft = 0;

  constructor(
    private g: Game,
    private liberty: Liberty,
    parent: THREE.Object3D,
  ) {
    this.stall = liberty.stalls[0]!;
    for (const s of liberty.stalls) this.sets.set(s.id, this.dress(s, parent));
    this.sight = new THREE.Group();
    const ink = new THREE.MeshBasicMaterial({ color: 0x39ff14, toneMapped: false, depthTest: false, transparent: true });
    this.sight.add(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 26), ink), new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), ink));
    this.sight.traverse((o) => (o.renderOrder = 9));
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 1, 7).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9ae4ff, transparent: true, opacity: 0.75 }));
    this.sight.visible = this.stream.visible = this.shot.visible = false;
    parent.add(this.sight, this.stream, this.shot);
  }

  /** Booth-local to the world. */
  private world(u: number, v: number, d: number, out: THREE.Vector3) {
    const s = this.stall;
    const c = Math.cos(s.yaw);
    const n = Math.sin(s.yaw);
    return out.set(s.x + u * c + d * n, Y0 + v, s.z - u * n + d * c);
  }

  /** What stands in each booth, whether or not anybody is playing it. */
  private dress(s: Stall, parent: THREE.Object3D) {
    const root = new THREE.Group();
    root.position.set(s.x, Y0, s.z);
    root.rotation.y = s.yaw;
    parent.add(root);
    const things: Target[] = [];
    const extra: THREE.Object3D[] = [];
    const cols = [0xff3b3b, 0xffd23a, 0x39c86a, 0x4a8aff, 0xff7ad8];
    const put = (p: Part, x: number, y: number, z: number, r: number, worth: number, row = 0) => {
      const m = p.into(new THREE.Group(), false);
      m.position.set(x, y, z);
      root.add(m);
      things.push({ mesh: m, x, y, z, r, up: true, v: new THREE.Vector3(), spin: 0, row, worth, a: 0 });
    };
    if (s.id === "darts")
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 8; i++) {
          const small = (i * 3 + r * 5) % 7 === 0;
          const k = small ? 0.095 : 0.15;
          put(new Part().add(new THREE.SphereGeometry(k, 14, 10).scale(1, 1.18, 1), small ? 0xffc400 : cols[(i + r * 2) % 5]!), -1.75 + i * 0.5, 1.45 + r * 0.43, -1.12, k, small ? 12 : 4);
        }
    else if (s.id === "rings") {
      const bench = new Part().box(4.2, 0.7, 1.1, 0x2a4ad0, 0, 0.7, -0.6);
      bench.into(root, false);
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 9; i++) {
          const gold = (i + r * 4) % 9 === 2;
          put(new Part().cyl(0.05, 0.055, 0.2, gold ? 0xffc400 : 0x2f8a5a, 0, 0.1, 0, 10).cyl(0.02, 0.045, 0.1, gold ? 0xffc400 : 0x2f8a5a, 0, 0.25, 0, 10), -1.8 + i * 0.45, 1.05, -0.95 + r * 0.36, 0.085, gold ? 18 : 6, r);
        }
    } else if (s.id === "ducks") {
      const pond = new Part().box(4.8, 0.6, 1.5, 0xf4f1ea, 0, 0.72, -0.55).box(4.6, 0.02, 1.3, 0x2aa4d8, 0, 1.03, -0.55);
      pond.into(root, false);
      for (let i = 0; i < 10; i++) put(new Part().add(new THREE.SphereGeometry(0.11, 12, 8).scale(1.25, 0.8, 0.9), 0xffd23a, 0, 0.07).ball(0.07, 0xffd23a, 0.1, 0.18, 0, 10).box(0.07, 0.025, 0.05, 0xff7a1a, 0.18, 0.17, 0).ball(0.013, 0x101010, 0.14, 0.2, 0.05, 6).ball(0.013, 0x101010, 0.14, 0.2, -0.05, 6), 0, 1.05, 0, 0.15, [3, 3, 5, 3, 8, 3, 5, 3, 25, 5][i]!, 0);
    } else if (s.id === "bottles") {
      new Part().box(1.7, 0.9, 0.6, 0xd8322a, 0, 1.0, -1).into(root, false);
      for (const [x, y, r] of [[-0.24, 0, 0], [0, 0, 0], [0.24, 0, 0], [-0.12, 0.36, 1], [0.12, 0.36, 1], [0, 0.72, 2]] as const) put(new Part().cyl(0.085, 0.095, 0.23, 0xf4f4f0, 0, 0.115, 0, 14).cyl(0.045, 0.085, 0.09, 0xf4f4f0, 0, 0.27, 0, 14).cyl(0.05, 0.05, 0.03, 0xd8322a, 0, 0.33, 0, 12), x, 1.45 + y, -1, 0.14, 1, r);
    } else if (s.id === "water") {
      for (let i = 0; i < 4; i++) {
        const x = -1.65 + i * 1.1;
        new Part().box(0.12, 1.5, 0.05, 0xf4f1ea, x + 0.36, 2.05, -1.24).into(root, false);
        const horse = new Part().ball(0.09, cols[i]!, 0, 0, 0, 10).ball(0.06, cols[i]!, 0.1, 0.1, 0, 8).box(0.12, 0.05, 0.05, cols[i]!, 0.17, 0.09, 0).into(new THREE.Group(), false);
        horse.position.set(x + 0.36, 1.35, -1.16);
        root.add(horse);
        extra.push(horse);
        put(new Part().add(new THREE.CircleGeometry(0.17, 22), 0xf4f1ea).add(new THREE.CircleGeometry(0.115, 20), 0xd8322a, 0, 0, 0.012).light(new THREE.CircleGeometry(0.05, 16), 0xffe04a, 0, 0, 0.024), x - 0.1, 1.75, -1.15, 0.17, 1, i);
      }
    } else
      for (let i = 0; i < 12; i++) {
        const r = i % 3;
        const p = new Part();
        if (r === 0) p.add(new THREE.SphereGeometry(0.13, 12, 8).scale(1.2, 0.8, 0.3), 0xffd23a).ball(0.07, 0xffd23a, 0.13, 0.11, 0, 10).box(0.08, 0.03, 0.04, 0xff7a1a, 0.21, 0.11, 0);
        else if (r === 1) p.add(new THREE.CircleGeometry(0.14, 20), 0xf4f1ea).add(new THREE.CircleGeometry(0.09, 18), 0xd8322a, 0, 0, 0.01).add(new THREE.CircleGeometry(0.04, 14), 0xf4f1ea, 0, 0, 0.02);
        else p.light(new THREE.CircleGeometry(0.11, 5), 0xffc400);
        put(p, 0, 1.4 + r * 0.42, -1.05, r === 2 ? 0.11 : 0.15, [2, 3, 5][r]!, r);
      }
    return { root, things, extra };
  }

  private get set() {
    return this.sets.get(this.id)!;
  }

  start(id: StallId) {
    this.id = id;
    this.stall = this.liberty.stalls.find((s) => s.id === id)!;
    const c = STALL[id];
    this.u = 0;
    this.v = id === "rings" || id === "ducks" ? 1.15 : 1.75;
    this.t = this.score = this.hits = 0;
    this.left = c.shots;
    this.ready = 0.5;
    this.fly = -1;
    this.over = false;
    this.race = [0, 0, 0, 0];
    this.fix();
    this.sight.visible = true;
    this.g.benji.visible = false;
    this.say(c.how, 3);
    this.shot.clear();
    const p = new Part();
    if (id === "darts") p.cyl(0.008, 0.008, 0.16, 0xc9ccd2, 0, 0, 0, 6, Math.PI / 2).cyl(0.016, 0.016, 0.07, 0xd8322a, 0, 0, -0.06, 8, Math.PI / 2);
    else if (id === "rings") p.add(new THREE.TorusGeometry(0.085, 0.014, 7, 22).rotateX(Math.PI / 2), 0xff3b3b);
    else p.ball(0.06, 0xf4f1ea, 0, 0, 0, 14);
    p.into(this.shot, false);
    this.look(0, true);
  }

  /** Everything back where it was. */
  private fix() {
    for (const m of this.set.things) {
      m.up = true;
      m.a = 0;
      m.mesh.visible = true;
      m.mesh.rotation.set(0, 0, 0);
      m.mesh.position.set(m.x, m.y, m.z);
    }
    this.set.extra.forEach((h) => (h.position.y = 1.35));
  }

  private say(text: string, s = 1.3) {
    this.call = text;
    this.callLeft = s;
    this.g.push();
  }

  private look(dt: number, snap: boolean) {
    const cam = this.g.camera;
    const down = this.id === "ducks" || this.id === "rings";
    this.world(0, down ? 2.35 : 1.75, down ? 1.5 : 2.05, _a);
    cam.position.lerp(_a, snap ? 1 : damp(6, dt));
    this.world(this.u * 0.14, down ? 1.05 : 1.78 + (this.v - 1.78) * 0.14, down ? -0.6 : -1.1, _b);
    cam.lookAt(_b);
    const fov = cam.aspect < 1 ? 84 : 58;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /** The depth the sights sit at: the back wall, or the top of the table. */
  private spotOf(u: number, v: number, out: THREE.Vector3) {
    if (this.id === "ducks" || this.id === "rings") return this.world(u, this.id === "ducks" ? 1.16 : 1.3, -0.55 - (v - 1.15) * 1.6, out);
    return this.world(u, v, -1.05, out);
  }

  tap(nx: number, ny: number) {
    if (this.over || !this.stall) return;
    // Where the finger went down, on the plane the targets are on.
    const cam = this.g.camera;
    _a.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
    const flat = this.id === "ducks" || this.id === "rings";
    this.spotOf(0, 1.15, _b);
    let k: number;
    if (flat) k = (_b.y - cam.position.y) / _a.y;
    else {
      _up.set(Math.sin(this.stall.yaw), 0, Math.cos(this.stall.yaw));
      k = _b.sub(cam.position).dot(_up) / _a.dot(_up);
    }
    if (!(k > 0)) return;
    _a.multiplyScalar(k).add(cam.position);
    const dx = _a.x - this.stall.x;
    const dz = _a.z - this.stall.z;
    const c = Math.cos(this.stall.yaw);
    const n = Math.sin(this.stall.yaw);
    this.u = clamp(dx * c - dz * n, -2.1, 2.1);
    const d = dx * n + dz * c;
    this.v = flat ? clamp(1.15 - (d + 0.55) / 1.6, 0.8, 1.5) : clamp(_a.y - Y0, 1.1, 2.65);
    if (this.id !== "water") this.fire();
  }

  update(dt: number) {
    const g = this.g;
    const s = this.set;
    this.t += dt;
    if (this.callLeft > 0 && (this.callLeft -= dt) <= 0) this.say("", 0);
    this.ready -= dt;
    const m = g.input.move();
    const flat = this.id === "ducks" || this.id === "rings";
    this.u = clamp(this.u + g.input.takeLook() * 1.6 + m.x * dt * 1.5, -2.1, 2.1);
    this.v = clamp(this.v - g.input.takeLookY() * (flat ? 0.7 : 1.6) + m.y * dt * (flat ? 0.6 : 1.2), flat ? 0.8 : 1.1, flat ? 1.5 : 2.65);
    this.tick(dt, s.things);
    // Nobody's hand is perfectly still.
    const sway = this.id === "darts" ? 0.05 : this.id === "rings" ? 0.035 : 0.012;
    const u = this.u + Math.sin(this.t * 2.1) * sway;
    const v = this.v + Math.cos(this.t * 2.9) * sway * (flat ? 0.5 : 1);
    this.spotOf(u, v, this.sight.position);
    this.sight.quaternion.copy(g.camera.quaternion);
    this.sight.visible = !this.over;
    this.aimed.u = u;
    this.aimed.v = v;
    if (this.id === "water") this.squirt(dt, s);
    else if (this.fly >= 0) this.flight(dt);
    else if (!this.over && g.input.hit("action")) this.fire();
    if (!this.over && this.fly < 0 && this.id !== "water") {
      const timed = STALL[this.id].seconds;
      if (timed ? this.t >= timed : this.left <= 0 && this.ready < -0.4) this.end();
    }
    this.look(dt, false);
  }

  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private fire() {
    if (this.over || this.fly >= 0 || this.ready > 0 || (STALL[this.id].shots && this.left <= 0)) return;
    const g = this.g;
    this.spotOf(this.aimed.u, this.aimed.v, this.to);
    if (this.id === "gallery") {
      g.sound.clack();
      this.ready = 0.22;
      return this.land();
    }
    if (this.id === "ducks") {
      this.ready = 0.9;
      this.left--;
      return this.land();
    }
    this.left--;
    this.world(0.5, 1.45, 1.2, this.from);
    this.fly = 0;
    this.shot.visible = true;
    g.sound.whoosh();
  }

  private flight(dt: number) {
    this.fly += dt / (this.id === "rings" ? 0.62 : 0.32);
    const k = Math.min(1, this.fly);
    this.shot.position.lerpVectors(this.from, this.to, k);
    this.shot.position.y += Math.sin(k * Math.PI) * (this.id === "rings" ? 0.5 : 0.12);
    this.shot.rotation.set(0, this.stall.yaw + Math.PI, 0);
    if (k < 1) return;
    this.fly = -1;
    this.ready = 0.45;
    if (this.id !== "rings") this.shot.visible = false;
    this.land();
  }

  /** It got there. What did it hit? */
  private land() {
    const g = this.g;
    const s = this.set;
    let best: Target | null = null;
    let near = 1e9;
    for (const m of s.things) {
      if (!m.up) continue;
      m.mesh.getWorldPosition(_a);
      const flat = this.id === "ducks" || this.id === "rings";
      const d = flat ? Math.hypot(_a.x - this.to.x, _a.z - this.to.z) : Math.hypot(_a.x - this.to.x, _a.z - this.to.z, _a.y + (this.id === "bottles" ? 0.17 : 0) - this.to.y);
      if (d < m.r + (this.id === "bottles" ? 0.05 : this.id === "ducks" ? 0.12 : 0) && d < near) {
        near = d;
        best = m;
      }
    }
    if (!best) {
      g.sound.bad();
      return this.say(this.id === "rings" ? "Clink. Off the glass." : "Missed!", 0.9);
    }
    this.hits++;
    if (this.id === "bottles") {
      // Knock one out and whatever stood on it comes too.
      let n = 0;
      const gone = (m: Target) => {
        if (!m.up) return;
        m.up = false;
        m.v.set((m.mesh.position.x - best!.x) * 5 + (Math.random() - 0.5) * 1.4, 1.2 + Math.random(), -0.4);
        m.spin = (Math.random() - 0.5) * 16;
        n++;
        for (const o of s.things) if (o.up && o.row === m.row + 1 && Math.abs(o.x - m.x) < 0.2) gone(o);
      };
      for (const m of s.things) if (m.up && m.row === best.row && Math.abs(m.x - best.x) < 0.3) gone(m);
      this.score += n;
      g.sound.pins(n * 2);
      if (s.things.every((m) => !m.up)) this.left = 0;
      return this.say(s.things.every((m) => !m.up) ? "ALL DOWN!" : `${n} down`, 1.1);
    }
    best.up = false;
    this.score += best.worth;
    g.buzz(20);
    if (this.id === "ducks") {
      best.v.set(0, 0.9, 0.4);
      g.sound.quack();
      return this.say(best.worth === 25 ? "LUCKY DUCK! 25!" : `The bottom says ${best.worth}`, 1.2);
    }
    if (this.id === "darts") {
      best.mesh.visible = false;
      g.sound.beep();
      g.sound.board();
    } else if (this.id === "rings") {
      best.up = true;
      g.sound.ring();
    } else g.sound.board();
    this.say(best.worth >= 12 || (this.id === "gallery" && best.worth === 5) ? `GOLD! +${best.worth}` : `+${best.worth}`, 0.8);
  }

  private tick(dt: number, things: Target[]) {
    if (this.id === "ducks")
      things.forEach((m, i) => {
        if (!m.up) {
          m.mesh.position.addScaledVector(m.v, dt);
          if (m.mesh.position.y > 1.9) m.mesh.visible = false;
          return;
        }
        const a = this.t * 0.42 + (i / things.length) * Math.PI * 2;
        m.mesh.position.set(Math.cos(a) * 1.9, 1.05 + Math.sin(this.t * 3 + i) * 0.015, -0.55 + Math.sin(a) * 0.42);
        m.mesh.rotation.y = -a - Math.PI / 2;
      });
    else if (this.id === "gallery")
      things.forEach((m, i) => {
        const k = Math.floor(i / 3) / 4;
        const way = m.row % 2 ? -1 : 1;
        const x = ((((k * 4.6 + way * this.t * (0.55 + m.row * 0.28)) % 4.6) + 4.6) % 4.6) - 2.3;
        // Knocked flat, it comes up again at the end of the row.
        if (!m.up) {
          m.a = Math.min(1.5, m.a + dt * 12);
          if (Math.abs(x) > 2.24) m.up = true;
        } else m.a = Math.max(0, m.a - dt * 12);
        m.mesh.position.set(x, m.y + (m.row === 1 ? Math.sin(this.t * 2 + i) * 0.06 : 0), m.z);
        m.mesh.rotation.x = -m.a;
        m.mesh.rotation.y = way < 0 && m.row === 0 ? Math.PI : 0;
        m.mesh.visible = Math.abs(x) < 2.22;
      });
    else if (this.id === "bottles")
      for (const m of things) {
        if (m.up || !m.mesh.visible) continue;
        m.v.y -= 9 * dt;
        m.mesh.position.addScaledVector(m.v, dt);
        m.mesh.rotation.z += m.spin * dt;
        if (m.mesh.position.y < 0.6) m.mesh.visible = false;
      }
    else if (this.id === "water") things.forEach((m) => (m.mesh.position.x = m.x + Math.sin(this.t * (1.1 + m.row * 0.13) + m.row) * 0.17));
  }

  private squirt(dt: number, s: { things: Target[]; extra: THREE.Object3D[] }) {
    const g = this.g;
    const mine = s.things[1]!;
    // His is the second lane; the sights are held to it so nobody helps the wrong horse.
    const on = !this.over && this.ready <= 0;
    this.u = clamp(this.u, mine.x - 0.45, mine.x + 0.45);
    this.v = clamp(this.v, 1.4, 2.1);
    const wet = on && (g.input.down("action") || g.input.throttle() > 0.2 || g.input.touch);
    this.stream.visible = wet;
    if (wet) {
      this.spotOf(this.aimed.u, this.aimed.v, _b);
      this.world(-0.55, 1.35, 1, _a);
      this.stream.position.copy(_a);
      this.stream.lookAt(_b);
      this.stream.scale.z = _a.distanceTo(_b);
      mine.mesh.getWorldPosition(_a);
      const d = _a.distanceTo(_b);
      if (d < 0.2) this.race[1]! += dt * (d < 0.08 ? 0.088 : 0.055);
    }
    if (on) for (const i of [0, 2, 3]) this.race[i]! += dt * (0.05 + Math.max(0, Math.sin(this.t * 0.9 + i * 2.1)) * 0.022);
    s.extra.forEach((h, i) => (h.position.y = 1.35 + Math.min(1, this.race[i]!) * 1.35));
    this.score = Math.round(Math.min(1, this.race[1]!) * 100);
    if (on && this.race.some((r) => r >= 1)) this.end();
  }

  private end() {
    const g = this.g;
    this.over = true;
    this.sight.visible = this.stream.visible = this.shot.visible = false;
    const c = STALL[this.id];
    const won = this.id === "water" ? this.race.every((r, i) => i === 1 || r < this.race[1]!) : this.id === "bottles" ? this.score >= 6 : this.score >= { darts: 20, rings: 18, ducks: 15, gallery: 40 }[this.id as "darts"]!;
    const tickets = this.id === "water" ? (won ? 30 : 6) : this.id === "bottles" ? this.score * 3 + (won ? 14 : 0) : this.score;
    const key = `stall_${this.id}`;
    const best = g.save.best[key] ?? 0;
    const record = this.score > best;
    if (record) g.save.best[key] = this.score;
    if (won) g.moment(1);
    const got = g.arcadeWin(tickets);
    if (won) g.libertyDay.prize();
    g.showResults(
      {
        title: won ? "WINNER WINNER" : c.name.toUpperCase(),
        sub: won ? "Pick a prize off the wall! The bear is yours." : c.how,
        rows: [
          [this.id === "water" ? "Up the pole" : this.id === "bottles" ? "Bottles down" : "Score", this.id === "water" ? `${this.score}%` : String(this.score)],
          ["Record", String(Math.max(best, this.score))],
        ],
        pay: 0,
        respect: 0,
        tickets: got,
        record: record && best > 0,
        win: won,
        again: `Play again · $${c.price}`,
      },
      () => g.libertyDay.play(this.id),
      () => this.quit(),
    );
  }

  quit() {
    const g = this.g;
    this.over = true;
    this.fix();
    this.sight.visible = this.stream.visible = this.shot.visible = false;
    const s = this.stall;
    g.pos.x = s.stand.x;
    g.pos.z = s.stand.z;
    g.heading = g.camYaw = s.yaw + Math.PI;
    g.end("walk");
  }

  hud(h: HudState) {
    const c = STALL[this.id];
    h.machine = {
      name: c.name,
      stats: [
        [this.id === "water" ? "Up the pole" : "Score", this.id === "water" ? `${this.score}%` : String(this.score), "#39ff14"],
        c.seconds && this.id !== "water" ? ["Time", `${Math.max(0, Math.ceil(c.seconds - this.t))}`] : this.id === "water" ? ["Leader", `${Math.round(Math.min(1, Math.max(...this.race)) * 100)}%`] : ["Left", String(Math.max(0, this.left))],
        ["Record", String(this.g.save.best[`stall_${this.id}`] ?? 0)],
      ],
      call: this.call,
      meter: false,
      act: c.act,
    };
  }
}

// ------------------------------------------------------------------ the rest of the day out

const FORTUNES = [
  "I see water. I see a bridge with lights on it. You will be late for something, and it will not matter.",
  "Someone will offer you a race. Say yes. Check your tires.",
  "A tall stranger wants your spot on the court. Do not give it up.",
  "The barbecue you are thinking about is thinking about you.",
  "You will come into money. You will leave it at the duck pond.",
  "The one who laughs at your shoes today will ask where you got them tomorrow.",
  "Seven comes up for you. Seven tickets, or seven ducks. The glass is cloudy.",
];
const TASTES: Record<string, string> = {
  corn: "Roasted in the husk, dipped in butter to the handle. It's running down your wrist.",
  oreo: "Battered, fried, dusted. The middle's gone to pudding. Who thought of this? Thank you.",
  nachos: "A paper boat of chips under a lake of hot cheese and jalapeños.",
  snow: "Half blue raspberry, half cherry. Your tongue is purple till Tuesday.",
  pickle: "A dill pickle as long as your hand, cold out of the barrel. It bites back.",
  kettle: "Kettle corn out of the big copper pot, sweet, then salty, then gone.",
  chop: "A pork chop on a stick. The Mid-South, on a stick.",
  custard: "Frozen custard, twice as thick as it needs to be. It isn't dripping. It's thinking about it.",
};
const EXHIBITS: Record<string, [string, string]> = {
  quilts: ["The quilts", "Every one pieced by hand. Star, pinwheel, wedding ring. The blue ribbon's on the red star."],
  pumpkin: ["The pumpkin", "1,176 pounds, says the card. It came in on a flatbed. Nobody's telling what they fed it."],
};

/** Wristbands, fortunes, balloons, the maze, the parade: everything at the fair that isn't a ride or a stall. */
export class LibertyDay {
  private band = false;
  private float: THREE.Group;
  private sway = 0;
  private lost = -1;
  private bang = 0;
  readonly thrill: ThrillRide;
  readonly stalls: StallGame;

  constructor(
    private g: Game,
    private liberty: Liberty,
    parent: THREE.Object3D,
    private extra: Ride[],
    others: { hold(id: string | null): void },
  ) {
    this.thrill = new ThrillRide(g, liberty, others);
    this.stalls = new StallGame(g, liberty, parent);
    this.float = new THREE.Group();
    new Part().add(new THREE.SphereGeometry(0.26, 16, 12).scale(1, 1.18, 1), 0xff3b3b, 0, 0, 0).add(new THREE.ConeGeometry(0.05, 0.07, 6), 0xff3b3b, 0, -0.32, 0).bar(0.006, 0xf4f1ea, [0, -0.34, 0], [0, -1.35, 0], 3).into(this.float, false);
    this.float.visible = false;
    parent.add(this.float);
  }

  private get all() {
    return [...this.liberty.rides, ...this.extra];
  }
  get total() {
    // The sky ride goes both ways, and there are five more down the midway.
    return this.all.length - 1 + 5;
  }
  ridden() {
    const b = this.g.save.best;
    return [...this.all.map((r) => r.id).filter((id) => id !== "sky2"), "pippin", "flume", "ferris", "carousel", "drop"].filter((id) => b[`ride_${id}`]).length;
  }
  price(cost: number) {
    return this.band ? "wristband" : `$${cost}`;
  }
  /** The band gets him on anything; otherwise it's cash. */
  ticket(cost: number) {
    if (!this.band) return this.g.spend(cost);
    this.g.sound.beep();
    return true;
  }

  ride(id: string) {
    const r = this.all.find((x) => x.id === id);
    if (!r || !this.ticket(r.price)) return;
    this.g.transition(() => {
      this.g.begin(this.thrill, "whack");
      this.thrill.start(r);
    });
  }
  play(id: StallId) {
    if (!this.g.spend(STALL[id].price)) return;
    this.g.transition(() => {
      this.g.begin(this.stalls, "whack");
      this.stalls.start(id);
    });
  }
  /** Something for the shelf. */
  prize() {
    const n = (this.g.save.best.fair_prizes ?? 0) + 1;
    this.g.save.best.fair_prizes = n;
  }
  /** Every ride in the park. */
  check() {
    const g = this.g;
    if (this.ridden() < this.total || g.save.flags.allRides) return;
    g.save.flags.allRides = true;
    const paid = g.earn(250, 15, { quiet: true });
    g.moment(3);
    g.toast(`Every ride at Libertyland, all ${this.total} of them! +$${paid.dollars}`, 6);
    g.persist();
  }

  spots() {
    const g = this.g;
    const s = this.liberty.spots;
    const add = (at: { x: number; z: number } | undefined, r: number, label: string | (() => string), act: () => void, when?: () => boolean) => at && g.addSpot("street", at.x, at.z, r, label, act, when);
    for (const r of this.all) add(r.spot, 2.4, () => `${r.control ? r.name : `Ride the ${r.name}`} · ${this.price(r.price)}`, () => this.ride(r.id));
    for (const b of this.liberty.stalls) add(b.stand, 2, `${STALL[b.id].name} · $${STALL[b.id].price}`, () => this.play(b.id));
    for (const f of LIBERTY_FOOD) add(s[`food-${f.id}`], 1.9, `${f.name} · $${f.price}`, () => {
      if (!g.spend(f.price)) return;
      g.feed(150);
      g.sound.crunch();
      g.serveFair();
      g.toast(TASTES[f.id] ?? `${f.name}.`, 4.5);
      g.push();
    });
    add(s.wristband, 2.2, () => (this.band ? "Your wristband's good all day" : "All-day wristband: every ride free · $20"), () => {
      if (this.band) return g.toast("You're wearing it. Walk on to anything.", 3);
      if (!g.spend(20)) return;
      this.band = true;
      g.toast("Snapped on. Every ride at the fair is yours till you go home.", 4.5);
      g.push();
    });
    add(s.fortune, 2.2, "Have your fortune told · $2", () => {
      if (!g.spend(2)) return;
      g.sound.spook();
      g.say("Madame Rose", FORTUNES[Math.floor(Math.random() * FORTUNES.length)]!);
    });
    add(s.photos, 1.6, "Photo booth · $1", () => {
      if (!g.spend(1)) return;
      g.sound.shutter();
      g.open("photo");
    });
    add(s.guesser, 2, "Let the Guesser guess · $2", () => {
      if (!g.spend(2)) return;
      const right = Math.random() < 0.55;
      const what = ["your birthday month", "your shoe size", "how many tickets you've won today", "what you had for lunch"][Math.floor(Math.random() * 4)]!;
      g.sound[right ? "bad" : "cheer"]();
      const won = right ? 0 : g.arcadeWin(12);
      g.say("The Guesser", `Look at me. Don't tell me. I'm going to guess ${what}...`);
      g.say("The Guesser", right ? "Ha! Got it in one. It's a gift and a curse." : `...No? NO? Forty years I've been doing this! Take your ${won} tickets.`);
    });
    add(s.balloons, 2, () => (this.float.visible ? "Let your balloon go" : "Buy a balloon · $2"), () => {
      if (this.float.userData.has) {
        this.float.userData.has = false;
        this.float.userData.up = 0;
        return g.toast("Up over the Pippin, over the river, gone.", 3.5);
      }
      if (!g.spend(2)) return;
      this.float.userData.has = true;
      this.float.userData.up = undefined;
      this.float.visible = true;
      g.toast("A red one. It'll follow you round.", 3);
    });
    add(s.parade, 2.6, () => (this.liberty.parading() ? "The parade's on!" : "Start the parade"), () => {
      if (this.liberty.parading()) return;
      this.liberty.parade();
      this.bang = 9;
      g.sound.fanfare();
      g.cheer(g.pos.x, g.pos.z, 30, 3);
      g.toast("Here they come: the Liberty Bell, the riverboat, and a guitar the size of a car.", 5);
    });
    add(s.firstaid, 1.8, "Sit down a minute at first aid", () => {
      g.feed(60);
      g.toast("Cold water, a cool towel, and \"which ride was it?\" You feel better.", 4);
    });
    add(s.washroom, 1.8, "Restrooms", () => {
      g.sound.splash();
      g.toast("Washed your hands. There's still powdered sugar on your shirt.", 3.5);
    });
    add(s.pies, 1.8, "Judge the pies", () => {
      const f = g.save.flags;
      const pie = ["the sweet potato", "the peach lattice", "the pecan"][Math.floor(Math.random() * 3)]!;
      g.sound.crunch();
      g.feed(90);
      if (!f.judgedPies) {
        f.judgedPies = true;
        g.earn(0, 1, { quiet: true });
      }
      g.toast(`Twelve pies, twelve forks. You give the blue ribbon to ${pie}. Eleven people stop speaking to you.`, 5);
    });
    add(s.jars, 1.8, "Buy a jar of honey · $4", () => {
      if (!g.spend(4)) return;
      g.feed(200);
      g.toast("Shelby County wildflower honey. The bees worked hard on that.", 3.5);
    });
    for (const id of ["quilts", "pumpkin"]) add(s[id], 1.9, `Look at ${EXHIBITS[id]![0].toLowerCase()}`, () => g.toast(EXHIBITS[id]![1], 5));
  }

  /** Runs whenever he is out on the street. */
  update(dt: number) {
    const g = this.g;
    if (this.bang > 0) {
      this.bang -= dt;
      if (Math.floor(this.bang / 3) !== Math.floor((this.bang + dt) / 3)) g.sky3();
    }
    const f = this.float;
    if (f.visible) {
      this.sway += dt;
      if (f.userData.has) {
        const c = Math.cos(g.heading);
        const n = Math.sin(g.heading);
        _a.set(g.pos.x - n * 0.45 + c * 0.35, Y0 + 2.75 + Math.sin(this.sway * 1.3) * 0.07 + (g.benji.lift || 0), g.pos.z - c * 0.45 - n * 0.35);
        f.position.lerp(_a, f.position.distanceTo(_a) > 12 ? 1 : damp(3.2, dt));
        f.rotation.set(clamp((f.position.z - _a.z) * 0.3, -0.5, 0.5), 0, clamp((_a.x - f.position.x) * 0.3, -0.5, 0.5));
      } else {
        f.position.y += dt * 2.4;
        f.position.x += dt * 0.7;
        f.userData.up = (f.userData.up ?? 0) + dt;
        if (f.userData.up > 20) f.visible = false;
      }
    }
    // In one side of the mirrors and out the other, against the clock.
    const M = this.liberty.mirrors;
    const inn = g.mode === "walk" && g.pos.x > M.area.minX && g.pos.x < M.area.maxX && g.pos.z > M.area.minZ && g.pos.z < M.area.maxZ;
    if (inn) {
      if (this.lost < 0) {
        this.lost = 0;
        g.toast("The House of Mirrors. The way out's round the back.", 3);
      }
      this.lost += dt;
    } else if (this.lost >= 0) {
      const out = Math.hypot(g.pos.x - M.out.x, g.pos.z - M.out.z) < 3;
      const t = this.lost;
      this.lost = -1;
      if (!out || t < 3) return;
      const best = g.save.best.mirrors ?? 0;
      const record = !best || t * 10 < best;
      if (record) g.save.best.mirrors = Math.round(t * 10);
      const won = g.arcadeWin(record ? 12 : 5);
      g.sound.fanfare();
      g.toast(`Out in ${t.toFixed(1)} seconds!${record && best ? " Your best yet." : ""} +${won} tickets`, 4.5);
    }
  }
}

/** The three down the midway that only ever went round by themselves: the teacups, the swings, the little train. */
export function littleRides(fair: Fair): Ride[] {
  const T = FAIR.teacups;
  const S = FAIR.swings;
  const K = FAIR.kiddie;
  const make = (id: "cups" | "swing" | "kiddie", ride: Omit<Ride, "id" | "off" | "step" | "pace">, metres: number): Ride => ({
    ...ride,
    id,
    off: Math.PI,
    step: (_dt, power) => void (fair.power[id] = power * (id === "swing" ? 1.15 : 1.25)),
    pace: () => (fair.power[id] ?? 0) * metres,
  });
  return [
    make("cups", { name: "Teacups", about: "Six cups on a saucer.", price: 2, x: T.x, z: T.z, spot: { x: T.x, z: T.z - T.r - 1.6 }, seconds: 28, wild: 0.2, opening: "Lean back. The cup does the rest.", lines: [[9, "Don't look at the floor."], [18, "You looked at the floor."]], eye: fair.seats.cup, view: { x: T.x, y: 4.6, z: T.z - T.r - 7 } }, 4),
    make("swing", { name: "Swings", about: "Out over the midway on two chains.", price: 3, x: S.x, z: S.z, spot: { x: S.x - 1, z: S.z - S.r - 2.4 }, seconds: 34, wild: 0.3, opening: "Feet up!", lines: [[9, "Flying!"], [20, "Everybody down there's looking up."]], eye: fair.seats.chair, view: { x: S.x + 2, y: 3, z: S.z - S.r - 11 } }, 9),
    make("kiddie", { name: "Kiddieland Train", about: "Once round the oval. You know you want to.", price: 1, x: K.x, z: K.z, spot: { x: K.x, z: K.z - 7 }, seconds: 26, wild: 0, opening: "Knees up. It's a small train.", lines: [[8, "Choo choo."], [18, "Round again!"]], eye: fair.seats.kiddie, view: { x: K.x, y: 3.6, z: K.z - 12 } }, 2.2),
  ];
}
