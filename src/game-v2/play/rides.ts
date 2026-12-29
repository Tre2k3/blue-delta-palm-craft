import * as THREE from "three";
import type { Game } from "../game";
import { clamp, damp, dampAngle, wrapAngle } from "../core/util";
import type { Solid } from "../core/types";
import { BENJI_HEIGHT, RIDE_CRANK } from "../assets/cast";
import { FAR_BANK_Z, RIVER_Z } from "../world/map";

export type RideKind = "bike" | "board" | "hover";
export const RIDE_KINDS: RideKind[] = ["bike", "board", "hover"];
export const RIDE_NAME: Record<RideKind, string> = { bike: "Bike", board: "Skateboard", hover: "Hoverboard" };

const CRANK_Y = 0.3;
/** How far off the ground a riding drawing stands so its feet are on the pedals. */
export const rideLift = CRANK_Y - RIDE_CRANK * BENJI_HEIGHT;

/** top and fast in m/s; turn in radians a second; grip is how fast the way it is going catches up with the way it points. */
type Feel = { top: number; fast: number; push: number; turn: number; grip: number; jump: number; fall: number; stand: number; lean: number };
const FEEL: Record<RideKind, Feel> = {
  bike: { top: 13, fast: 17, push: 1.5, turn: 2.3, grip: 12, jump: 6.4, fall: 22, stand: rideLift, lean: 0.24 },
  board: { top: 12, fast: 15, push: 1.7, turn: 2.6, grip: 8, jump: 7.6, fall: 23, stand: 0.11, lean: 0.2 },
  hover: { top: 17, fast: 23, push: 1.3, turn: 2.2, grip: 2.6, jump: 9, fall: 15, stand: 0.5, lean: 0.3 },
};
const TRICK: Record<RideKind, string> = { bike: "BAR SPIN", board: "KICKFLIP", hover: "360" };

const m = (color: number, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** A tube between two points. */
function rod(a: [number, number, number], b: [number, number, number], r: number, mat: THREE.Material) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), mat);
  mesh.position.copy(A).add(B).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  mesh.castShadow = true;
  return mesh;
}

function wheel(r: number, tyre: THREE.Material, rim: THREE.Material) {
  const w = new THREE.Group();
  w.add(new THREE.Mesh(new THREE.TorusGeometry(r - 0.025, 0.028, 8, 28).rotateY(Math.PI / 2), tyre));
  w.add(new THREE.Mesh(new THREE.TorusGeometry(r - 0.06, 0.012, 6, 28).rotateY(Math.PI / 2), rim));
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.006, (r - 0.06) * 2, 0.006), rim);
    s.rotation.x = (i / 9) * Math.PI;
    w.add(s);
  }
  w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10).rotateZ(Math.PI / 2), rim));
  w.position.y = r;
  return w;
}

/** Where a rider's drawing puts the seat and the grips: `z` is ahead of the crank. */
export type BikeFit = { seat: number; bars: number; reach: number };
/** Benji sits up on a cruiser with the bars swept back to him; the neighbours lean to theirs. */
export const FIT_BENJI: BikeFit = { seat: 0.63, bars: 1.02, reach: 0.06 };
export const FIT_CITY: BikeFit = { seat: 0.7, bars: 0.98, reach: 0.33 };

/** Nose along +Z, wheels on the ground, the crank over the origin. `turn` holds the fork, the bars and the front wheel. */
export function bikeMesh(color = 0x39c41a, fit: BikeFit = FIT_BENJI) {
  const g = new THREE.Group();
  const paint = m(color, 0.3, 0.35);
  const black = m(0x121214, 0.7);
  const steel = m(0xc2c7ce, 0.25, 0.85);
  const R = 0.33;
  const back = wheel(R, black, steel);
  back.position.z = -0.45;
  const turn = new THREE.Group();
  turn.position.z = 0.39;
  const front = wheel(R, black, steel);
  front.position.z = 0.18;
  turn.add(front);
  for (const s of [-0.055, 0.055]) turn.add(rod([s, R, 0.18], [s, 0.72, 0.03], 0.014, paint));
  turn.add(rod([0, 0.7, 0.04], [0, 0.84, -0.01], 0.02, steel));
  // The bars rise from the stem and sweep back to wherever the rider's hands are.
  const grip = fit.reach - 0.39;
  for (const s of [-1, 1])
    turn.add(
      rod([0, 0.83, -0.01], [s * 0.2, fit.bars, -0.02], 0.013, steel),
      rod([s * 0.2, fit.bars, -0.02], [s * 0.24, fit.bars, grip + 0.06], 0.013, steel),
      rod([s * 0.24, fit.bars, grip + 0.06], [s * 0.25, fit.bars - 0.01, grip - 0.06], 0.021, black),
    );
  const sz = -0.24;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.27), black);
  seat.position.set(0, fit.seat, sz);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.14), black);
  nose.position.set(0, fit.seat - 0.002, sz + 0.19);
  const post = fit.seat - 0.13;
  g.add(
    back,
    turn,
    rod([0, CRANK_Y, 0], [0, fit.seat - 0.02, sz], 0.018, paint),
    rod([0, CRANK_Y, 0], [0, 0.7, 0.41], 0.022, paint),
    rod([0, post, sz + 0.06], [0, 0.78, 0.39], 0.02, paint),
    rod([0.05, R, -0.45], [0.02, CRANK_Y, 0], 0.012, paint),
    rod([-0.05, R, -0.45], [-0.02, CRANK_Y, 0], 0.012, paint),
    rod([0.05, R, -0.45], [0.02, post, sz + 0.06], 0.011, paint),
    rod([-0.05, R, -0.45], [-0.02, post, sz + 0.06], 0.011, paint),
    seat,
    nose,
  );
  const crank = new THREE.Group();
  crank.position.y = CRANK_Y;
  crank.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.012, 18).rotateZ(Math.PI / 2), steel));
  const pedals: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    crank.add(rod([s * 0.06, 0, 0], [s * 0.06, s * 0.105, 0], 0.011, steel));
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.09), black);
    p.position.set(s * 0.11, s * 0.105, 0);
    crank.add(p);
    pedals.push(p);
  }
  g.add(crank);
  g.traverse((o) => (o.castShadow = true));
  /** Turns the cranks to an angle from the top, the pedals staying level under his feet. */
  const pedalTo = (a: number) => {
    crank.rotation.x = a;
    for (const p of pedals) p.rotation.x = -a;
  };
  return { group: g, turn, spin: [back, front], pedalTo };
}

/** The deck he skates on at the plaza too. */
export function deckMesh() {
  const g = new THREE.Group();
  const grip = m(0x1a1a1e, 0.85);
  const ply = m(0xffd23a, 0.6);
  const steel = m(0xb8bec6, 0.3, 0.8);
  const urethane = m(0xff4fd8, 0.5);
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.x = rx;
    o.castShadow = true;
    g.add(o);
  };
  put(new THREE.BoxGeometry(0.22, 0.02, 0.62), grip, 0, 0.1, 0);
  put(new THREE.BoxGeometry(0.21, 0.012, 0.6), ply, 0, 0.088, 0);
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(0.22, 0.02, 0.14), grip, 0, 0.12, s * 0.37, -s * 0.35);
    put(new THREE.BoxGeometry(0.16, 0.03, 0.05), steel, 0, 0.065, s * 0.22);
    for (const w of [-0.09, 0.09]) put(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10).rotateZ(Math.PI / 2), urethane, w, 0.03, s * 0.22);
  }
  return g;
}

/** Our own hoverboard: a black and gold deck, no wheels, two lit pads under it. */
export function hoverMesh() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.absellipse(0, 0.36, 0.17, 0.17, 0, Math.PI, false, 0);
  s.absellipse(0, -0.36, 0.17, 0.17, Math.PI, Math.PI * 2, false, 0);
  s.closePath();
  const body = (scale: number, depth: number, mat: THREE.Material, y: number) => {
    const o = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 }).rotateX(Math.PI / 2), mat);
    o.scale.set(scale, 1, scale);
    o.position.y = y;
    o.castShadow = true;
    g.add(o);
  };
  body(1, 0.035, m(0x17171c, 0.35, 0.3), 0);
  body(1.05, 0.014, m(0xe0b43a, 0.3, 0.8), -0.024);
  const glow = new THREE.MeshBasicMaterial({ color: 0x5ae8ff, toneMapped: false });
  for (const z of [-0.32, 0.32]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.085, 0.05, 20), m(0x2b2f38, 0.3, 0.7));
    pad.position.set(0, -0.075, z);
    const lit = new THREE.Mesh(new THREE.CircleGeometry(0.08, 20).rotateX(Math.PI / 2), glow);
    lit.position.set(0, -0.103, z);
    g.add(pad, lit);
  }
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 14, Math.PI), m(0x39ff14, 0.6));
  strap.position.set(0, 0, 0.2);
  g.add(strap);
  return g;
}

/** Soft light thrown on the ground under anything that hovers. */
export function underglow(size: number, color = 0x5ae8ff) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const r = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,0.95)");
  r.addColorStop(0.45, "rgba(255,255,255,0.35)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = r;
  x.fillRect(0, 0, 64, 64);
  const o = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  o.renderOrder = 3;
  return o;
}

/**
 * The city's walls for something that floats: the river bank and its rail are no longer the end
 * of the road, and the far bank is.
 */
export function overWater(solids: Solid[]): Solid[] {
  const kept = solids.filter((s) => {
    const mid = (s.minZ + s.maxZ) / 2;
    if (s.minZ < -1000 && s.maxZ < RIVER_Z + 4 && s.maxX - s.minX > 3000) return false;
    return !(s.maxZ - s.minZ < 3.5 && Math.abs(mid - RIVER_Z) < 2.5 && s.maxX - s.minX > 4);
  });
  kept.push({ minX: -3000, maxX: 3000, minZ: -3000, maxZ: FAR_BANK_Z + 10 });
  return kept;
}

export const onWater = (z: number) => z < RIVER_Z + 0.8;

/**
 * Bike, skateboard and hoverboard, anywhere outdoors. W goes, S slows and backs up, A and D carve,
 * Shift goes faster, Space jumps and Space again in the air is a trick.
 */
export class Rides {
  kind: RideKind | null = null;
  last: RideKind = "bike";
  speed = 0;
  readonly walls: Solid[];
  private pushing = false;
  private y = 0;
  private vy = 0;
  private air = false;
  private trick = 0;
  private did = false;
  private roll = 0;
  private bar = 0;
  /** How far round his left pedal is. */
  private foot = 0;
  private wake = 0;
  private bike = bikeMesh();
  private board = deckMesh();
  private hover = hoverMesh();
  private glow = underglow(1.9);

  constructor(
    private g: Game,
    parent: THREE.Object3D,
  ) {
    this.walls = overWater(g.city.solids);
    this.show(null);
    parent.add(this.bike.group, this.board, this.hover, this.glow);
  }

  private show(kind: RideKind | null) {
    this.bike.group.visible = kind === "bike";
    this.board.visible = kind === "board";
    this.hover.visible = this.glow.visible = kind === "hover";
  }

  get hints(): [string, string][] {
    return [
      ["W A S D", this.kind === "bike" ? "Pedal and steer" : "Push and carve"],
      ["Shift", "Faster"],
      ["Space", `Jump: again in the air for a ${TRICK[this.kind ?? "bike"].toLowerCase()}`],
      ["B", `Swap to the ${RIDE_NAME[this.next()].toLowerCase()}`],
      ["E", "Get off, or use what is beside you"],
      ["M", "Map"],
      ["C", "Change view"],
    ];
  }

  private next() {
    return RIDE_KINDS[(RIDE_KINDS.indexOf(this.kind ?? this.last) + 1) % 3]!;
  }

  /** The ride button: the last one he rode, then the next, and the next. */
  cycle() {
    if (this.kind && this.wet()) {
      this.g.toast("Not out here: only the hoverboard floats.", 2);
      return;
    }
    this.on(this.kind ? this.next() : this.last);
  }

  wet() {
    return this.kind === "hover" && onWater(this.g.pos.z);
  }

  on(kind: RideKind) {
    const g = this.g;
    if (!this.kind) this.speed = Math.max(0, g.vel.x * Math.sin(g.heading) + g.vel.z * Math.cos(g.heading));
    g.benji.squash = 0;
    g.benji.airborne = false;
    g.benji.pose = null;
    this.kind = this.last = kind;
    this.y = this.vy = this.trick = this.roll = 0;
    this.air = false;
    this.show(kind);
    if (kind === "bike") g.benji.readyRide();
    g.sound.ui();
    g.toast(kind === "hover" ? "Hoverboard. This one works on water." : `${RIDE_NAME[kind]}. Space jumps, B swaps rides, E gets off.`, 3);
    this.pose(0);
    g.push();
  }

  /** Off it. Says no in the middle of the river, unless he is being moved somewhere else. */
  off(force = false) {
    if (!this.kind) return true;
    const g = this.g;
    if (!force && this.wet()) {
      g.toast("Get back to the bank first.", 2);
      return false;
    }
    this.kind = null;
    this.show(null);
    this.speed = this.y = this.vy = 0;
    this.air = false;
    g.benji.lift = g.benji.tilt = 0;
    g.benji.side = false;
    g.benji.pedal = null;
    g.benji.speed = 0;
    g.push();
    return true;
  }

  /** One step of riding. Moves him; the game pushes him out of walls and works the doors after. */
  step(dt: number, move: { x: number; y: number }, held: boolean) {
    const g = this.g;
    const kind = this.kind!;
    const f = FEEL[kind];
    const input = g.input;
    const gas = held ? 0 : move.y;
    const steer = held ? 0 : move.x;
    this.pushing = gas > 0.05 || (Math.abs(steer) > 0.3 && this.speed < 3);
    const top = input.down("run") ? f.fast : f.top;
    if (gas > 0.05) this.speed += (top * Math.max(0.45, gas) - this.speed) * damp(f.push, dt);
    else if (gas < -0.05) this.speed = Math.max(-3.5, this.speed - (this.speed > 0.3 ? 20 : 7) * dt);
    // Turning alone rolls it along gently, so a thumb held sideways is never stuck.
    else if (Math.abs(steer) > 0.3 && this.speed < 3) this.speed += (3 - this.speed) * damp(3, dt);
    else this.speed -= this.speed * damp(kind === "hover" ? 0.5 : 0.9, dt);
    if (Math.abs(this.speed) < 0.12 && Math.abs(gas) < 0.05) this.speed = 0;
    const sure = clamp(Math.abs(this.speed) / 3, 0, 1) * (1 - 0.42 * clamp(this.speed / f.fast, 0, 1));
    g.heading = wrapAngle(g.heading - steer * f.turn * sure * (this.speed < -0.2 ? -1 : 1) * (this.air ? 0.6 : 1) * dt);
    const vx = Math.sin(g.heading) * this.speed;
    const vz = Math.cos(g.heading) * this.speed;
    const k = this.air ? 0 : damp(f.grip, dt);
    g.vel.x += (vx - g.vel.x) * k;
    g.vel.z += (vz - g.vel.z) * k;
    this.jump(dt, held, f);
    const bx = g.pos.x;
    const bz = g.pos.z;
    g.pos.x += g.vel.x * dt;
    g.pos.z += g.vel.z * dt;
    g.shove(kind === "hover" ? this.walls : undefined);
    // Into a wall: it stops him, and he loses what he was carrying.
    const went = Math.hypot(g.pos.x - bx, g.pos.z - bz) / Math.max(dt, 1e-4);
    const pace = Math.hypot(g.vel.x, g.vel.z);
    if (pace > 2 && went < pace * 0.6) {
      if (pace > 7) {
        g.sound.crash(Math.min(0.6, pace / 26));
        input.rumble(0.4, 120);
      }
      this.speed *= went / pace;
      g.vel.x *= went / pace;
      g.vel.z *= went / pace;
    }
    if (g.lookFree() > 0.7 || Math.abs(steer) > 0.1) g.camYaw = dampAngle(g.camYaw, this.speed < -1 ? g.camYaw : g.heading, damp(4, dt));
    // Over the bank: a hop to clear the rail, and spray off the river.
    if (kind === "hover") {
      if ((bz > RIVER_Z + 1.6 && g.pos.z <= RIVER_Z + 1.6) || (bz < RIVER_Z - 1.6 && g.pos.z >= RIVER_Z - 1.6)) {
        this.vy = Math.max(this.vy, 7);
        this.air = true;
        g.sound.whoosh();
      }
      if (onWater(g.pos.z) && !this.air && pace > 4) {
        this.wake -= dt * pace;
        if (this.wake < 0) {
          this.wake = 1.4;
          g.puffs.kick(g.pos.x - Math.sin(g.heading) * 0.6, g.benji.group.position.y, g.pos.z - Math.cos(g.heading) * 0.6, 3, 1.1);
        }
      }
    }
    const lean = clamp(-steer * f.lean * clamp(this.speed / 7, 0, 1), -0.35, 0.35);
    this.bar += (-steer * 0.5 - this.bar) * damp(10, dt);
    this.roll += (lean - this.roll) * damp(8, dt);
    this.pose(dt);
  }

  private jump(dt: number, held: boolean, f: Feel) {
    const g = this.g;
    const hit = !held && g.input.hit("action");
    if (hit && !this.air) {
      this.air = true;
      this.vy = f.jump;
      this.did = false;
      g.sound.whoosh();
      g.puffs.kick(g.pos.x, g.benji.group.position.y, g.pos.z, 4, 0.8);
    } else if (hit && this.air && this.trick <= 0 && !this.did) {
      this.trick = 1;
      this.did = true;
      g.sound.whoosh();
    }
    if (this.trick > 0) this.trick = Math.max(0, this.trick - dt * 2.4);
    if (!this.air) return;
    this.vy -= f.fall * dt;
    this.y += this.vy * dt;
    if (this.y > 0) return;
    this.y = this.vy = 0;
    this.air = false;
    g.sound.step();
    g.input.rumble(0.2, 60);
    g.puffs.kick(g.pos.x, g.benji.group.position.y, g.pos.z, 6, 1.1);
    if (this.did && this.trick < 0.35) {
      g.toast(`${TRICK[this.kind!]}!`, 1.1);
      g.cheer(g.pos.x, g.pos.z, 8, 0.8);
    }
    this.did = false;
    this.trick = 0;
  }

  /** Put the ride under him, and him on it. */
  private pose(dt: number) {
    const g = this.g;
    const kind = this.kind!;
    const f = FEEL[kind];
    const bob = kind === "hover" ? Math.sin(g.time * 2.4) * 0.035 : 0;
    const ground = g.standing();
    const o = kind === "bike" ? this.bike.group : kind === "board" ? this.board : this.hover;
    const turn = this.trick > 0 ? (1 - this.trick) * Math.PI * 2 : 0;
    o.position.set(g.pos.x, ground + this.y + (kind === "hover" ? f.stand - 0.02 + bob : 0), g.pos.z);
    o.rotation.set(this.air ? clamp(-this.vy * 0.04, -0.3, 0.25) : 0, g.heading + (kind === "hover" ? turn : 0), this.roll * (kind === "bike" ? 1 : 1.2) + (kind === "board" ? turn : 0), "YXZ");
    if (kind === "bike") {
      const r = (this.speed * dt) / 0.33;
      for (const w of this.bike.spin) w.rotation.x += r;
      // He pedals to go, and coasts with his feet still when he lets off or is in the air.
      if (!this.air && (this.pushing || this.speed < 0)) this.foot += r * (Math.abs(this.speed) > 8 ? 0.3 : 0.42);
      this.bike.pedalTo(this.foot);
      this.bike.turn.rotation.y = this.bar + turn;
    }
    if (kind === "hover") {
      this.glow.position.set(g.pos.x, ground + 0.05, g.pos.z);
      this.glow.scale.setScalar(1 / (1 + this.y * 0.35));
      (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.85 / (1 + this.y * 0.6);
    }
    const dip = kind === "hover" && onWater(g.pos.z) ? 0.42 : 0;
    o.position.y -= dip;
    this.glow.position.y -= dip;
    const b = g.benji;
    b.lift = f.stand - dip + this.y + bob + (this.trick > 0 && kind === "board" ? 0.18 : 0);
    // Side on, the way anybody stands on a board. On the bike his legs go round.
    b.side = kind !== "bike";
    b.tilt = this.roll;
    b.pedal = kind === "bike" ? this.foot : null;
    b.speed = 0;
  }
}
