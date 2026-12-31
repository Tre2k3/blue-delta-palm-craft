import * as THREE from "three";
import { clamp, rng } from "../core/util";
import { tex } from "../gfx/tex";
import { banking, booth, coasterCar, horseMesh, placeTrain, rails, upAt, type FairStop, type Track } from "./fair";
import { Frame, MAT, YAW, addSolid, bench, emissiveMat, globeLamp, neon, sign, std, stringLights, trashCan, tree, type BuildCtx } from "./kit";
import { CURB, FAIR, LIBERTY, LIBERTY_FOOD } from "./map";
import { Part, ribbon } from "./parts";

/**
 * The back half of Libertyland, on past the end of the midway. The park ran from the Fourth of
 * July 1976 to the fall of 2005; these are the rides people remember from it, by the names they had.
 * Each one runs by itself, stops to load, and can be ridden.
 */

const Y0 = CURB;
const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, Y0 + y, z);

/** One ride: where its gate is, where a rider's eyes are, and how it moves. */
export type Ride = {
  id: string;
  name: string;
  /** What it was, said on the way on. */
  about: string;
  price: number;
  x: number;
  z: number;
  spot: { x: number; z: number };
  /** Which way he faces when he gets off. */
  off: number;
  /** How long a go is. Rides on a track end when the track does. */
  seconds: number;
  /** 0 for the little ones, 1 for the ones that make people scream. */
  wild: number;
  opening: string;
  lines: [number, string][];
  /** In the seat, looking the way the rider looks: forward is +Z. */
  eye: THREE.Object3D;
  /** Where somebody watching him would stand. */
  view: { x: number; y: number; z: number };
  /** Moves it on. `power` runs up from nothing and back down over a go. */
  step(dt: number, power: number, time: number): void;
  start?(): void;
  over?(): boolean;
  /** Metres a second, for the speedo. */
  pace(): number;
  /** Something the rider can work: the plane's stick, the car's gas. What it says on the hint, and what it does. */
  control?: [string, string];
  work?(dt: number, held: boolean, push: number): void;
  /** Runs on its own while nobody he knows is on it. */
  idle?(dt: number, time: number): void;
};

export type Mirror = { enter: { x: number; z: number }; out: { x: number; z: number }; area: { minX: number; maxX: number; minZ: number; maxZ: number } };
export type StallId = "darts" | "rings" | "ducks" | "bottles" | "water" | "gallery";
export type Stall = { id: StallId; x: number; z: number; yaw: number; stand: { x: number; z: number } };

export type Liberty = {
  group: THREE.Group;
  rides: Ride[];
  /** The ride he is on moves when the ride says so, not here. */
  held: string | null;
  stalls: Stall[];
  spots: Record<string, { x: number; z: number }>;
  stops: FairStop[];
  mirrors: Mirror;
  /** Sends the floats down the promenade. */
  parade(): void;
  parading(): boolean;
  update(dt: number, time: number): void;
};

type Pt = [number, number, number];

/** Up the chain, then gravity, less what the wheels and the air take, with brakes from `brake` on. */
function roll(track: Track, s: number, v: number, dt: number, chain: number, drag: number, least: number, brake = 0.94) {
  const u = (((s / track.len) % 1) + 1) % 1;
  const t = track.curve.getTangentAt(u, _t);
  if (u < track.lift[1]) return v + (chain - v) * Math.min(1, dt * 3);
  if (u > brake) return v + (least - v) * Math.min(1, dt * 1.6);
  return Math.max(least, v + (-t.y * 9.8 - drag * v * v) * dt);
}
const _t = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

/** A line round a box with its corners rounded off, starting in the middle of the near side and going east. */
function loopAt(minX: number, maxX: number, minZ: number, maxZ: number, r: number, y = 0): Pt[] {
  const out: Pt[] = [];
  const side = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 12));
    for (let i = 0; i < n; i++) out.push([x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n]);
  };
  const bend = (cx: number, cz: number, a0: number) => {
    for (let i = 0; i < 4; i++) {
      const a = a0 + (i / 4) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
    }
  };
  const mid = (minX + maxX) / 2;
  side(mid, minZ, maxX - r, minZ);
  bend(maxX - r, minZ + r, -Math.PI / 2);
  side(maxX, minZ + r, maxX, maxZ - r);
  bend(maxX - r, maxZ - r, 0);
  side(maxX - r, maxZ, minX + r, maxZ);
  bend(minX + r, maxZ - r, Math.PI / 2);
  side(minX, maxZ - r, minX, minZ + r);
  bend(minX + r, minZ + r, Math.PI);
  side(minX + r, minZ, mid, minZ);
  return out;
}

export function buildLiberty(ctx: BuildCtx): Liberty {
  // Its own dice, so nothing here moves anything else in the city.
  const world = ctx.rand;
  ctx.rand = rng(1976);
  const L = LIBERTY;
  const group = new THREE.Group();
  const spots: Liberty["spots"] = {};
  const stops: FairStop[] = [];
  const rides: Ride[] = [];
  const steel = std(0xe9ecef, 0.45, 0.3);
  const red = std(0xc0262a, 0.55);
  const blue = std(0x2450b0, 0.55);
  const white = std(0xf4f1ea, 0.6);
  const crew = (x: number, z: number, fx: number, fz: number, act: FairStop["act"]) => stops.push({ x, z, fx, fz, act });

  // ---------------------------------------------------------------- the ground
  ctx.ground.flat(L.maxX - L.minX, L.maxZ - L.minZ, (L.minX + L.maxX) / 2, Y0 + 0.004, (L.minZ + L.maxZ) / 2, MAT.grass(), 0, 8);
  const pave = MAT.pavers(ctx.glow);
  const lay = (x0: number, x1: number, z0: number, z1: number, y = 0.012) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + y, (z0 + z1) / 2, pave, 0, 4);
  lay(L.walk.minX, L.walk.maxX, L.walk.minZ, L.walk.maxZ);
  lay(50, 70, 829, L.walk.minZ);
  lay(54, 66, L.walk.maxZ, L.back.minZ);
  lay(L.back.minX, L.back.maxX, L.back.minZ, L.back.maxZ);
  lay(-38, -34, L.walk.maxZ, L.back.maxZ);
  // The booths stand on it too.
  lay(L.walk.minX, 48, 834, L.walk.minZ);
  lay(72, L.walk.maxX, 834, L.walk.minZ);
  // A white picket fence round the three outer sides.
  for (const [x0, z0, x1, z1] of [
    [L.minX, L.minZ, L.minX, L.maxZ],
    [L.maxX, L.minZ, L.maxX, L.maxZ],
    [L.minX, L.maxZ, L.maxX, L.maxZ],
  ] as const) {
    const wide = Math.abs(x1 - x0);
    const deep = Math.abs(z1 - z0);
    for (const y of [0.5, 1.25]) ctx.solid.box(wide + 0.08, 0.1, deep + 0.08, (x0 + x1) / 2, Y0 + y, (z0 + z1) / 2, white);
    const n = Math.round((wide + deep) / 1.6);
    for (let i = 0; i <= n; i++) ctx.solid.box(0.14, 1.6, 0.14, x0 + ((x1 - x0) * i) / n, Y0 + 0.8, z0 + ((z1 - z0) * i) / n, white);
    addSolid(ctx, Math.min(x0, x1) - 0.2, Math.max(x0, x1) + 0.2, Math.min(z0, z1) - 0.2, Math.max(z0, z1) + 0.2);
  }
  // Trees past the fence either side, where the old edge of town was.
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) tree(ctx, (s < 0 ? L.minX - 7 : L.maxX + 7) + s * ctx.rand() * 5, 850 + i * 10 + ctx.rand() * 4, 6 + ctx.rand() * 3);

  // The way in at the end of the midway: an arch of bulbs with the park's name on it.
  for (const s of [-1, 1]) {
    ctx.solid.box(1, 7, 1, 60 + s * 11, Y0 + 3.5, 832, white);
    ctx.solid.add(new THREE.SphereGeometry(0.7, 16, 12), blue, 60 + s * 11, Y0 + 7.4, 832);
    for (let i = 0; i < 6; i++) ctx.solid.box(1.04, 0.5, 1.04, 60 + s * 11, Y0 + 0.6 + i * 1.15, 832, i % 2 ? red : blue);
    addSolid(ctx, 60 + s * 11 - 0.6, 60 + s * 11 + 0.6, 831.4, 832.6);
  }
  ctx.solid.box(21, 2.3, 0.5, 60, Y0 + 7, 832, std(0x14204a, 0.6));
  for (const [z, yaw, text, sub] of [
    [831.7, YAW.north, "LIBERTYLAND", "RIDES · GAMES · FOOD"],
    [832.3, YAW.south, "THE MIDWAY", "MID-SOUTH FAIR"],
  ] as const)
    ctx.flat.wall(20.4, 2.1, 60, Y0 + 7, z, neon(ctx, text, "#ffffff", { sub, w: 1024, h: 108 }), yaw);
  for (let i = 0; i < 22; i++) for (const y of [5.75, 8.25]) ctx.flat.add(new THREE.OctahedronGeometry(0.12), emissiveMat(ctx, [0xff3b3b, 0xf4f1ea, 0x4a8aff][i % 3]!, 0.8, 3), 50 + i * 0.95, Y0 + y, 831.6);

  // The flagpole in the planter, where the midway comes out.
  ctx.solid.cyl(2.3, 2.5, 0.6, 60, Y0 + 0.3, 868, std(0x9a3b2c, 0.85), 28);
  ctx.solid.cyl(2.1, 2.1, 0.1, 60, Y0 + 0.6, 868, MAT.dirt(), 24);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const r = 0.3 + Math.sqrt(i / 46) * 1.7;
    ctx.solid.add(new THREE.SphereGeometry(0.17, 7, 5), [red, white, blue][i % 3]!, 60 + Math.cos(a) * r, Y0 + 0.78, 868 + Math.sin(a) * r);
  }
  ctx.solid.cyl(0.07, 0.1, 13, 60, Y0 + 7, 868, steel, 10);
  ctx.solid.add(new THREE.SphereGeometry(0.2, 12, 8), MAT.gold(), 60, Y0 + 13.6, 868);
  addSolid(ctx, 57.6, 62.4, 865.6, 870.4);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 2.2, 12, 1),
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.8,
      map: tex(190, 110, (g, w, h) => {
        for (let i = 0; i < 13; i++) {
          g.fillStyle = i % 2 ? "#f4f1ea" : "#b8232c";
          g.fillRect(0, (i * h) / 13, w, h / 13 + 1);
        }
        g.fillStyle = "#23356e";
        g.fillRect(0, 0, w * 0.4, (h * 7) / 13);
        g.fillStyle = "#fff";
        // Thirteen in a ring, for the year the park opened.
        for (let i = 0; i < 13; i++) {
          g.beginPath();
          g.arc(w * 0.2 + Math.cos((i / 13) * TAU) * 21, h * 0.27 + Math.sin((i / 13) * TAU) * 21, 3, 0, TAU);
          g.fill();
        }
      }, { repeat: false }),
    }),
  );
  flag.position.set(61.95, Y0 + 12.2, 868);
  group.add(flag);

  // Lamps, benches and bins down both walks, bulbs strung over the promenade.
  for (let x = -112; x <= 236; x += 24) {
    if (Math.abs(x - 60) < 9) continue;
    globeLamp(ctx, x, 857.6, Y0, 0xfff0c8);
    if ((x + 112) % 48 === 0) {
      bench(ctx, x + 6, 857.6, YAW.north, Y0);
      trashCan(ctx, x + 8, 857.7, Y0);
    }
  }
  for (let x = -28; x <= 236; x += 33) if (Math.abs(x - 60) > 9) globeLamp(ctx, x, 893.6, Y0, 0xfff0c8);
  for (let x = -112; x < 236; x += 24) stringLights(ctx, x, Y0 + 4.2, 857.6, x + 24, Y0 + 4.2, 857.6, 0.8, 1.5);

  /** A ride's gate: two posts and its name over them, facing the walk it stands on. */
  const gate = (x: number, z: number, name: string, color: string, sub: string, w = 6) => {
    for (const s of [-1, 1]) {
      ctx.solid.cyl(0.1, 0.12, 3.5, x + s * (w / 2), Y0 + 1.75, z, white, 10);
      ctx.solid.add(new THREE.SphereGeometry(0.2, 10, 8), emissiveMat(ctx, 0xffe0a0, 0.8, 2.6), x + s * (w / 2), Y0 + 3.6, z);
      addSolid(ctx, x + s * (w / 2) - 0.14, x + s * (w / 2) + 0.14, z - 0.14, z + 0.14);
    }
    ctx.solid.box(w, 1.2, 0.14, x, Y0 + 3, z, std(0x16182a, 0.6));
    ctx.flat.wall(w - 0.2, 1.1, x, Y0 + 3, z - 0.08, neon(ctx, name.toUpperCase(), color, { sub, w: 640, h: Math.round((640 * 1.1) / (w - 0.2)), border: false }), YAW.north);
    ctx.flat.wall(w - 0.2, 1.1, x, Y0 + 3, z + 0.08, sign(name.toUpperCase(), color, "#16182a", { w: 384, h: Math.round((384 * 1.1) / (w - 0.2)) }), YAW.south);
    ctx.lamps.push({ x, y: Y0 + 2.8, z: z - 1.4, color: 0xffe0b0 });
  };
  /** The low rail a ride stands behind, open at the gate. */
  const pen = (x: number, z0: number, half: number, z1: number, open = 3) => {
    const rail = (a: number, b: number, c: number, d: number) => {
      for (const y of [0.45, 0.95]) ctx.solid.box(Math.abs(c - a) + 0.05, 0.05, Math.abs(d - b) + 0.05, (a + c) / 2, Y0 + y, (b + d) / 2, steel);
      const n = Math.max(1, Math.round((Math.abs(c - a) + Math.abs(d - b)) / 2.2));
      for (let i = 0; i <= n; i++) ctx.solid.box(0.06, 1, 0.06, a + ((c - a) * i) / n, Y0 + 0.5, b + ((d - b) * i) / n, steel);
    };
    rail(x - half, z0, x - open, z0);
    rail(x + open, z0, x + half, z0);
    rail(x - half, z0, x - half, z1);
    rail(x + half, z0, x + half, z1);
    rail(x - half, z1, x + half, z1);
    addSolid(ctx, x - half, x + half, z0, z1);
  };
  const eyeAt = (parent: THREE.Object3D, x: number, y: number, z: number, yaw: number) => {
    const e = new THREE.Object3D();
    e.position.set(x, y, z);
    e.rotation.y = yaw;
    parent.add(e);
    return e;
  };
  const watch = (x: number, z: number, n: number, act: FairStop["act"] = "watch") => {
    for (let i = 0; i < n; i++) crew(x - 3.4 + (i * 6.8) / Math.max(1, n - 1), z - 1.4 - (i % 2) * 0.9, x, z + 8, i % 3 === 2 ? "cheer" : act);
  };
  const cols = [0xff3b3b, 0xffd23a, 0x39c86a, 0x4a8aff, 0xff7ad8, 0xff8a2a];

  // ================================================================ the front row
  const F0 = 860;
  const FZ = 871;
  const front = (x: number, half: number, name: string, color: string, sub: string) => {
    pen(x, F0, half, 882);
    gate(x, F0, name, color, sub);
    watch(x, F0, 3);
    ctx.ground.flat(half * 2 - 0.4, 21.6, x, Y0 + 0.01, FZ, std(0x6a6d72, 0.9));
    return { x, z: 858.7 };
  };

  // ---- The Sea Dragon: a long ship on a pivot, swinging nose up, tail up.
  {
    const x = -19;
    const spot = front(x, 13, "Sea Dragon", "#39e0a0", "SWINGING SHIP");
    const H = 10.5;
    for (const z of [-3.6, 3.6]) for (const s of [-1, 1]) {
      const p = new Part().bar(0.26, 0x1f8a6a, [s * 5.4, 0, 0], [0, H, 0], 10);
      const m = p.into(new THREE.Group()).children[0] as THREE.Mesh;
      ctx.solid.add(m.geometry, std(0x1f8a6a, 0.5), x, Y0, FZ + z);
    }
    ctx.solid.add(new THREE.CylinderGeometry(0.3, 0.3, 7.8, 14), steel, x, Y0 + H, FZ, 0, Math.PI / 2);
    for (const z of [-3.8, 3.8]) ctx.flat.add(new THREE.CircleGeometry(1.3, 24), neon(ctx, "76", "#ffd23a", { w: 128, h: 128, border: false }), x, Y0 + H, FZ + z * 1.02, z < 0 ? Math.PI : 0);
    const ship = new THREE.Group();
    ship.position.set(x, Y0 + H, FZ);
    const hull = new THREE.Shape();
    hull.moveTo(-6.4, -5.6);
    hull.quadraticCurveTo(-5.4, -8.4, 0, -8.7);
    hull.quadraticCurveTo(5.4, -8.4, 6.4, -5.6);
    hull.quadraticCurveTo(3.4, -7.1, 0, -7.2);
    hull.quadraticCurveTo(-3.4, -7.1, -6.4, -5.6);
    const p = new Part();
    p.add(new THREE.ExtrudeGeometry(hull, { depth: 2.8, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1, curveSegments: 14 }), 0x1f7a5a, 0, 0, -1.4);
    for (const s of [-1, 1]) {
      p.add(new THREE.TorusGeometry(9.2, 0.1, 5, 28, 1.36), 0xffd23a, 0, 1.55, s * 1.56, 0, 0, -Math.PI / 2 - 0.68);
      for (let i = -4; i <= 4; i++) p.bulb(cols[(i + 4) % 6]!, Math.sin(i * 0.15) * 9, 1.55 - Math.cos(i * 0.15) * 9, s * 1.7, 0.13);
      for (const e of [-1, 1]) p.bar(0.09, 0xf4f1ea, [e * 4.6, -6.6, s * 1.2], [0, 0, s * 1.2]);
    }
    // The dragon's head at one end, its tail at the other.
    p.bar(0.5, 0x1f7a5a, [6.2, -6.1, 0], [7.4, -3.7, 0], 12);
    p.ball(0.72, 0x2a9a70, 7.6, -3.4, 0, 14);
    p.box(1.3, 0.42, 0.7, 0x2a9a70, 8.3, -3.5, 0);
    p.box(1.1, 0.16, 0.6, 0xc0262a, 8.35, -3.74, 0);
    for (const s of [-1, 1]) {
      p.bulb(0xffe04a, 7.9, -3.05, s * 0.45, 0.16);
      p.add(new THREE.ConeGeometry(0.13, 0.7, 7), 0xffd23a, 7.2, -2.7, s * 0.3, 0, 0, 0.5);
    }
    for (let i = 0; i < 5; i++) p.add(new THREE.ConeGeometry(0.22, 0.5, 4), 0xffd23a, 6.1 + i * 0.28, -5.6 + i * 0.52, 0, 0, 0, 0.9);
    p.bar(0.36, 0x1f7a5a, [-6.2, -6.1, 0], [-7.6, -3.4, 0], 10);
    p.add(new THREE.ConeGeometry(0.7, 1.2, 4), 0xc0262a, -7.8, -2.8, 0, 0, 0, 0.45);
    for (let r = 0; r < 4; r++)
      for (const e of [-1, 1]) {
        const lx = e * (1.4 + r * 1.15);
        const y = -7.15 + r * r * 0.1;
        p.box(0.16, 0.8, 2.4, 0x7a4a26, lx + e * 0.42, y + 0.35, 0, 0, 0, -e * 0.12);
        p.box(0.6, 0.12, 2.4, 0x7a4a26, lx, y, 0);
        for (let k = -1; k <= 1; k++) if (!(e < 0 && r === 3 && k === 0)) p.rider(r * 6 + k + (e > 0 ? 3 : 0) + 1, lx, y + 0.05, k * 0.78, e > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
    p.into(ship);
    group.add(ship);
    const eye = eyeAt(ship, -4.85, -5.35, 0, Math.PI / 2);
    let a = 0;
    let w = 0;
    let amp = 0;
    rides.push({
      id: "dragon", name: "Sea Dragon", about: "The swinging ship. The back row gets the air.", price: 3, x, z: FZ, spot, off: Math.PI, seconds: 38, wild: 0.7,
      opening: "Back row. You asked for it.",
      lines: [[9, "Higher..."], [17, "That's your stomach. You left it up there."], [29, "Easing down now."]],
      eye, view: { x: x + 3, y: 6.4, z: FZ - 16 }, pace: () => Math.abs(w) * 8,
      step(dt, power) {
        amp += (power * 1.22 - amp) * Math.min(1, dt * 0.35);
        a += dt * 1.24;
        const was = ship.rotation.z;
        ship.rotation.z = Math.sin(a) * amp;
        w = dt > 0 ? (ship.rotation.z - was) / dt : 0;
      },
    });
  }

  // ---- The Tennessee Tilt: tubs that spin when they feel like it on a floor that rolls.
  {
    const x = 13;
    const spot = front(x, 11, "Tennessee Tilt", "#ffb03a", "TILT-A-WHIRL");
    ctx.solid.cyl(9.6, 9.8, 0.4, x, Y0 + 0.2, FZ, std(0x7a4a26, 0.8), 36);
    const floor = new THREE.Group();
    floor.position.set(x, Y0 + 0.5, FZ);
    const deck = new Part();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      deck.add(new THREE.CylinderGeometry(9, 9, 0.18, 3, 1, false, a, TAU / 14 + 0.004), i % 2 ? 0x8a5a32 : 0xa8733f, 0, 0.12 + Math.sin(a * 3) * 0.12, 0);
    }
    deck.cyl(1.3, 1.5, 1.6, 0xc0262a, 0, 0.8, 0, 20);
    for (let i = 0; i < 10; i++) deck.bulb(cols[i % 6]!, Math.cos((i / 10) * TAU) * 1.42, 1.5, Math.sin((i / 10) * TAU) * 1.42, 0.12);
    deck.into(floor);
    const tubs: { g: THREE.Group; w: number; s: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      const c = [0xd8322a, 0x2a6cd8, 0x2fb84a][i % 3]!;
      const p = new Part();
      // Half a barrel with a hood over the back, open the way they face.
      p.cyl(1.35, 1.35, 0.14, 0x20242a, 0, 0.32, 0, 24);
      p.add(new THREE.CylinderGeometry(1.35, 1.25, 1.2, 20, 1, true, Math.PI * 0.28, Math.PI * 1.44), c, 0, 0.95, 0);
      p.add(new THREE.SphereGeometry(1.36, 20, 8, Math.PI, Math.PI, 0.2, 1.35), 0xf4f1ea, 0, 1.45, 0);
      p.box(1.9, 0.5, 0.5, 0x3a2a22, 0, 0.6, -0.62);
      p.bar(0.045, 0xd8dce0, [-1.1, 1.02, 0.3], [1.1, 1.02, 0.3]);
      for (const k of i ? [-0.5, 0.45] : [0.55]) p.rider(i * 3 + (k > 0 ? 1 : 0), k, 0.86, -0.5, 0, false);
      p.into(g);
      const a = (i / 7) * TAU;
      g.position.set(Math.cos(a) * 6.2, 0.3, Math.sin(a) * 6.2);
      floor.add(g);
      tubs.push({ g, w: 0.4, s: i });
    }
    group.add(floor);
    const eye = eyeAt(tubs[0]!.g, -0.3, 1.72, -0.35, 0);
    let turn = 0;
    rides.push({
      id: "tilt", name: "Tennessee Tilt", about: "The Tilt-A-Whirl. No two goes alike.", price: 3, x, z: FZ, spot, off: Math.PI, seconds: 34, wild: 0.45,
      opening: "Lean into it and she'll spin.",
      lines: [[8, "Here it comes..."], [15, "WHIPPED!"], [24, "Other way!"]],
      eye, view: { x, y: 6.4, z: FZ - 16 }, pace: () => 2 + Math.abs(tubs[0]!.w) * 2,
      step(dt, power) {
        turn += dt * power * 0.85;
        floor.rotation.y = -turn;
        for (const b of tubs) {
          const a = (b.s / 7) * TAU + turn;
          // The hill under it, and which way the tub's weight hangs.
          const lean = Math.cos(a * 3);
          b.w += (Math.sin(b.g.rotation.y * 1 + a * 1.7) * 7.5 * lean - b.w * 0.55) * dt * Math.min(1, power * 1.4);
          if (power < 0.05) b.w -= b.w * Math.min(1, dt * 2);
          b.w = clamp(b.w, -5.4, 5.4);
          b.g.rotation.y += b.w * dt;
          b.g.position.y = 0.34 + Math.sin(a * 3) * 0.24 * Math.min(1, power * 3);
          b.g.rotation.x = Math.cos(a * 3) * 0.09 * power;
        }
      },
    });
  }

  // ---- Twain's Twister: a scrambler. Three arms going one way, twelve cars going the other.
  {
    const x = 88;
    const spot = front(x, 12, "Twain's Twister", "#5ae0ff", "THE SCRAMBLER");
    ctx.solid.cyl(1.4, 1.8, 0.6, x, Y0 + 0.3, FZ, std(0x2a2d31, 0.6), 18);
    const hub = new THREE.Group();
    hub.position.set(x, Y0, FZ);
    const top = new Part().cyl(0.4, 0.55, 5, 0x2450b0, 0, 2.5, 0, 14).ball(0.62, 0xffd23a, 0, 5.2, 0, 16);
    const heads: THREE.Group[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      const hx = Math.cos(a) * 5.2;
      const hz = Math.sin(a) * 5.2;
      top.bar(0.16, 0xf4f1ea, [0, 4.4, 0], [hx, 4.1, hz], 10);
      for (let k = 1; k < 7; k++) top.bulb(cols[(k + i) % 6]!, (hx * k) / 7, 4.62 - k * 0.04, (hz * k) / 7, 0.11);
      const g = new THREE.Group();
      g.position.set(hx, 0, hz);
      const p = new Part().cyl(0.24, 0.24, 3.4, 0x2450b0, 0, 2.5, 0, 12);
      for (let c = 0; c < 4; c++) {
        const b = (c / 4) * TAU;
        const cx = Math.cos(b) * 3;
        const cz = Math.sin(b) * 3;
        p.bar(0.09, 0xf4f1ea, [0, 3.7, 0], [cx, 1.5, cz], 8);
        p.bar(0.07, 0xc9ccd2, [0, 0.9, 0], [cx, 0.9, cz], 8);
        // The car faces the way it is flung.
        const yaw = -b;
        const col = [0xc0262a, 0xffc93a, 0x2fb84a, 0xff7a2a][c]!;
        const f = (w: number, h: number, d: number, q: number, lx: number, y: number, lz: number) => p.box(w, h, d, q, cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), y, cz - lx * Math.sin(yaw) + lz * Math.cos(yaw), yaw);
        f(1.5, 0.12, 1.1, 0x20242a, 0, 0.55, 0);
        f(1.5, 1, 0.12, col, 0, 1.15, -0.55);
        f(1.5, 0.5, 0.12, col, 0, 0.82, 0.55);
        for (const s of [-0.75, 0.75]) f(0.1, 0.72, 1.2, col, s, 0.95, 0);
        for (const s of [-0.36, 0.36]) if (i || c || s < 0) p.rider(i * 8 + c * 2 + (s > 0 ? 1 : 0), cx + s * Math.cos(yaw) - 0.2 * Math.sin(yaw), 0.86, cz - s * Math.sin(yaw) - 0.2 * Math.cos(yaw), yaw);
      }
      p.into(g);
      hub.add(g);
      heads.push(g);
    }
    top.into(hub);
    group.add(hub);
    // His seat is the first car of the first arm.
    const eye = eyeAt(heads[0]!, 3.4, 1.82, -0.2, 0);
    let v = 0;
    rides.push({
      id: "twister", name: "Twain's Twister", about: "The Scrambler, named for Mark Twain and the river.", price: 3, x, z: FZ, spot, off: Math.PI, seconds: 32, wild: 0.6,
      opening: "Slide over. You're about to get squashed.",
      lines: [[7, "Straight at the fence!"], [14, "...and gone."], [23, "Hold your hat!"]],
      eye, view: { x: x - 2, y: 6.4, z: FZ - 16 }, pace: () => v * 9,
      step(dt, power) {
        v = power;
        hub.rotation.y += dt * power * 1.15;
        for (const h of heads) h.rotation.y -= dt * power * 2.75;
      },
    });
  }

  // ---- The Wipeout: a big wheel that spins flat, then stands up.
  {
    const x = 114;
    const spot = front(x, 11, "Wipeout", "#ff5ad1", "HANG ON");
    ctx.solid.box(6, 0.5, 6, x, Y0 + 0.25, FZ, std(0x20242a, 0.7));
    const arm = new THREE.Group();
    arm.position.set(x, Y0 + 0.6, FZ - 5.5);
    new Part().box(1.6, 0.8, 7, 0x1a3a8a, 0, 0.2, 3.2).cyl(1, 1.2, 0.9, 0xc9ccd2, 0, 0.7, 5.5, 18).into(arm);
    const disc = new THREE.Group();
    disc.position.set(0, 1.35, 5.5);
    const p = new Part();
    p.cyl(7.1, 7.1, 0.25, 0x3a1a6a, 0, 0, 0, 40);
    p.add(new THREE.TorusGeometry(7.1, 0.16, 7, 48), 0xffd23a, 0, 0.1, 0, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) p.add(new THREE.RingGeometry(1.2, 5.4, 4, 1, (i / 8) * TAU, TAU / 16), i % 2 ? 0xff5ad1 : 0x35e0d0, 0, 0.14, 0, 0, -Math.PI / 2);
    p.ball(1.1, 0xff5ad1, 0, 0.3, 0, 18);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const yaw = Math.PI / 2 - a + Math.PI;
      const cx = Math.cos(a) * 6;
      const cz = Math.sin(a) * 6;
      const col = cols[i % 6]!;
      p.box(2.2, 1.35, 0.2, col, cx + Math.cos(a) * 0.65, 0.95, cz + Math.sin(a) * 0.65, yaw);
      p.box(2.2, 0.22, 0.75, 0x20242a, cx, 0.62, cz, yaw);
      for (const s of [-1, 1]) p.bar(0.05, 0xd8dce0, [cx - Math.sin(a) * s * 0.9, 0.3, cz + Math.cos(a) * s * 0.9], [cx - Math.sin(a) * s * 0.9 - Math.cos(a) * 0.5, 1.25, cz + Math.cos(a) * s * 0.9 - Math.sin(a) * 0.5]);
      for (const s of [-0.45, 0.45]) if (i || s > 0) p.rider(i * 2 + (s > 0 ? 1 : 0), cx - Math.sin(a) * s, 0.75, cz + Math.cos(a) * s, yaw);
      p.bulb(cols[(i + 2) % 6]!, Math.cos(a + 0.26) * 7.1, 0.3, Math.sin(a + 0.26) * 7.1, 0.17);
    }
    p.into(disc);
    arm.add(disc);
    group.add(arm);
    const eye = eyeAt(disc, 6, 1.72, -0.45, -Math.PI / 2);
    let up = 0;
    let v = 0;
    rides.push({
      id: "wipeout", name: "Wipeout", about: "It spins flat until you think that's all it does.", price: 4, x, z: FZ, spot, off: Math.PI, seconds: 36, wild: 0.75,
      opening: "Looks easy from down there.",
      lines: [[9, "Now she's coming up..."], [16, "WIPEOUT!"], [25, "Sky. Ground. Sky. Ground."]],
      eye, view: { x: x - 3, y: 6.4, z: FZ - 16 }, pace: () => v * 7,
      step(dt, power) {
        v += (power * 1.7 - v) * Math.min(1, dt * 0.9);
        disc.rotation.y += v * dt;
        const want = power > 0.65 ? 0.92 : 0;
        up += clamp(want - up, -0.22 * dt, 0.17 * dt);
        arm.rotation.x = -up;
      },
    });
  }

  // ---- The Kamikaze: two hammers swinging past each other till they go all the way over.
  {
    const x = 141;
    const spot = front(x, 12, "Kamikaze", "#ff3b3b", "ALL THE WAY OVER");
    const H = 11.6;
    for (const z of [-3.8, 3.8]) for (const s of [-1, 1]) {
      const m = new Part().bar(0.3, 0, [s * 5, 0, 0], [0, H, 0], 10).into(new THREE.Group()).children[0] as THREE.Mesh;
      ctx.solid.add(m.geometry, std(0x20242a, 0.5, 0.4), x, Y0, FZ + z);
    }
    ctx.solid.add(new THREE.CylinderGeometry(0.34, 0.34, 8.2, 14), std(0xc9ccd2, 0.3, 0.7), x, Y0 + H, FZ, 0, Math.PI / 2);
    for (const z of [-1, 1]) ctx.flat.add(new THREE.CircleGeometry(1.5, 6), emissiveMat(ctx, 0xff3b3b, 0.8, 2.8), x, Y0 + H, FZ + z * 4.15, z < 0 ? Math.PI : 0);
    const arms = [-1.5, 1.5].map((z, k) => {
      const g = new THREE.Group();
      g.position.set(x, Y0 + H, FZ + z);
      const c = k ? 0x2a6cd8 : 0xd8322a;
      const p = new Part();
      p.box(0.55, 9, 0.5, 0xf4f1ea, 0, -4.4, 0);
      p.box(0.7, 6, 0.6, 0xf4f1ea, 0, 3, 0);
      p.box(2.4, 1.5, 1.3, 0x20242a, 0, 6.2, 0);
      // The cage, long ways on, riders back to back.
      p.box(6, 0.2, 2, c, 0, -10, 0);
      p.box(6, 0.14, 2, c, 0, -7.5, 0);
      for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) p.box(0.09, 2.5, 0.09, 0xf4f1ea, i, -8.75, s * 0.96);
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) p.bulb(cols[(i + k) % 6]!, i - 3, -7.36, s * 1, 0.13);
      for (let i = 0; i < 8; i++) if (k || i !== 7) p.rider(i + k * 8 + 2, -2.55 + Math.floor(i / 2) * 1.55 + (i % 2 ? 0.25 : -0.25) * 0, -9.55, i % 2 ? 0.45 : -0.45, i % 2 ? Math.PI / 2 : -Math.PI / 2);
      p.into(g);
      group.add(g);
      return { g, a: k ? 0.2 : -0.2, w: 0 };
    });
    const eye = eyeAt(arms[0]!.g, 2.5, -8.65, 0.45, Math.PI / 2);
    let mine = 0;
    rides.push({
      id: "kamikaze", name: "Kamikaze", about: "Two arms, two directions, and a long look at the ground.", price: 4, x, z: FZ, spot, off: Math.PI, seconds: 40, wild: 1,
      opening: "Empty your pockets.",
      lines: [[10, "Bit more..."], [18, "OVER THE TOP!"], [27, "Which way's up?"]],
      eye, view: { x: x - 2, y: 6.4, z: FZ - 21 }, pace: () => Math.abs(mine) * 9,
      step(dt, power) {
        arms.forEach((b, k) => {
          // A motor pushing the way it is already swinging, against its own weight.
          const dir = b.w === 0 ? (k ? 1 : -1) : Math.sign(b.w);
          const shy = power < 0.62 && Math.abs(b.a) > 0.9;
          const motor = power > 0.04 && !shy ? 0.62 * Math.min(1, power * 1.3) * dir : 0;
          for (let i = 0; i < 3; i++) {
            const h = dt / 3;
            b.w += (-1.35 * Math.sin(b.a) + motor - b.w * (power < 0.3 ? 0.75 : 0.04)) * h;
            b.w = clamp(b.w, -2.35, 2.35);
            b.a += b.w * h;
          }
          if (Math.abs(b.a) > Math.PI) b.a -= Math.sign(b.a) * TAU;
          b.g.rotation.z = b.a;
        });
        mine = arms[0]!.w;
      },
    });
  }

  // ---- Three for the little ones: the Umbrella Ride, the Red Baron's planes, the Car-Go-Round.
  const spinner = (x: number, n: number, r: number, make: (p: Part, i: number) => void) => {
    const g = new THREE.Group();
    g.position.set(x, Y0, FZ);
    const seats = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const s = new THREE.Group();
      s.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      s.rotation.y = -a;
      const p = new Part();
      make(p, i);
      p.into(s);
      g.add(s);
      return s;
    });
    group.add(g);
    return { g, seats };
  };
  {
    const x = 167;
    const spot = front(x, 9.5, "Umbrella Ride", "#ffd23a", "LITTLE ONES", );
    ctx.solid.cyl(7, 7.2, 0.3, x, Y0 + 0.15, FZ, std(0xf0d9a0, 0.8), 32);
    const { g, seats } = spinner(x, 6, 5, (p, i) => {
      const c = cols[i]!;
      p.cyl(0.95, 0.75, 0.62, c, 0, 0.66, 0, 18);
      p.cyl(0.8, 0.8, 0.05, 0x20242a, 0, 0.7, 0, 16);
      p.cyl(0.05, 0.05, 2.5, 0xf4f1ea, 0, 1.9, -0.5, 8);
      for (let k = 0; k < 8; k++) p.add(new THREE.ConeGeometry(1.35, 0.6, 3, 1, true, (k / 8) * TAU, TAU / 8), k % 2 ? 0xf4f1ea : c, 0, 3.1, -0.5);
      p.ball(0.12, 0xffd23a, 0, 3.45, -0.5, 8);
      if (i) p.rider(i * 3 + 1, 0, 0.72, 0, 0);
      p.bar(0.12, 0xf4f1ea, [-0.9, 0.5, 0], [-4.4, 0.8, 0], 8);
    });
    new Part().cyl(0.8, 1, 1.6, 0xc0262a, 0, 0.9, 0, 18).cyl(0.2, 0.3, 3, 0xf4f1ea, 0, 3, 0, 12).add(new THREE.ConeGeometry(2, 1.1, 12), 0xffd23a, 0, 4.8, 0).into(g);
    let v = 0;
    rides.push({
      id: "umbrella", name: "Umbrella Ride", about: "Round and round in the shade.", price: 2, x, z: FZ, spot, off: Math.PI, seconds: 24, wild: 0,
      opening: "Benji, this ride is for six-year-olds.", lines: [[8, "...it's nice, though."], [16, "Wave at everybody."]],
      eye: eyeAt(seats[0]!, 0, 1.75, -0.1, 0), view: { x, y: 6.4, z: FZ - 16 }, pace: () => v * 5,
      step(dt, power) {
        v = power * 0.7;
        g.rotation.y -= v * dt;
        seats.forEach((s, i) => (s.position.y = 0.15 + (Math.sin(g.rotation.y * 3 + i) + 1) * 0.16 * Math.min(1, power * 3)));
      },
    });
  }
  {
    const x = 189;
    const spot = front(x, 9.5, "Red Baron", "#ff5a3a", "FLY IT YOURSELF");
    ctx.solid.cyl(1.3, 1.7, 1, x, Y0 + 0.5, FZ, std(0x20242a, 0.6), 18);
    const { g, seats } = spinner(x, 6, 5.6, (p, i) => {
      const c = i ? [0xffc93a, 0x2a6cd8, 0x2fb84a, 0xff7a2a, 0x8a4ad0][i - 1]! : 0xd8262a;
      p.add(new THREE.CapsuleGeometry(0.5, 1.7, 4, 14).rotateX(Math.PI / 2), c, 0, 0.6, 0.1);
      p.cyl(0.46, 0.46, 0.34, 0x20242a, 0, 1, -0.15, 14);
      for (const y of [0.35, 1.75]) p.box(3.2, 0.07, 0.75, c, 0, y, 0.55);
      for (const s of [-1.2, 1.2]) for (const z of [0.3, 0.8]) p.box(0.05, 1.4, 0.05, 0xf4f1ea, s, 1.05, z);
      p.box(1.3, 0.05, 0.42, c, 0, 0.75, -1.25);
      p.box(0.05, 0.6, 0.45, c, 0, 1.05, -1.28);
      p.box(1.5, 0.12, 0.05, 0xc9a86a, 0, 0.6, 1.42, 0, 0, i);
      p.ball(0.14, 0xffd23a, 0, 0.6, 1.45, 8);
      if (i) p.rider(i * 4 + 2, 0, 0.62, -0.15, 0, i % 2 === 0);
      p.bar(0.11, 0xc9ccd2, [-0.4, 0.4, 0], [-5.4, -0.2, 0], 8);
    });
    new Part().cyl(0.5, 0.8, 3.4, 0xf4f1ea, 0, 1.8, 0, 16).cyl(1.4, 1.1, 0.5, 0xd8262a, 0, 3.5, 0, 18).ball(0.4, 0xffd23a, 0, 4, 0).into(g);
    let v = 0;
    let climb = 0;
    let stick = 0;
    rides.push({
      id: "baron", name: "Red Baron", about: "Little biplanes on arms. You have the stick.", price: 2, x, z: FZ, spot, off: Math.PI, seconds: 32, wild: 0.15,
      opening: "Contact! Hold Space to climb.", lines: [[12, "He's on your tail!"], [22, "Bring her round..."]],
      eye: eyeAt(seats[0]!, 0, 1.55, -0.3, 0), view: { x, y: 6.4, z: FZ - 16 }, pace: () => v * 5.6,
      control: ["Space", "Climb"],
      work(dt, held) {
        stick = clamp(stick + (held ? 1.4 : -1) * dt, 0, 3.4);
      },
      start: () => void (stick = 0),
      step(dt, power, time) {
        v = power * 0.95;
        g.rotation.y -= v * dt;
        const k = Math.min(1, power * 2.5);
        climb += (stick * k - climb) * Math.min(1, dt * 3);
        seats.forEach((s, i) => {
          const y = i ? (Math.sin(time * 0.7 + i * 1.9) + 1) * 1.3 * k : climb;
          const was = s.position.y;
          s.position.y = 0.4 + y;
          if (dt > 0) s.rotation.x = clamp(((was - s.position.y) / dt) * 0.12, -0.3, 0.3);
        });
        stick = Math.max(0, stick - dt * 0.05);
      },
    });
  }
  {
    const x = 211;
    const spot = front(x, 9.5, "Car-Go-Round", "#39ff14", "BEEP THE HORN");
    ctx.solid.cyl(7.2, 7.4, 0.24, x, Y0 + 0.12, FZ, std(0x3a3d42, 0.9), 32);
    const { g, seats } = spinner(x, 6, 5.2, (p, i) => {
      const c = cols[(i + 3) % 6]!;
      p.box(1.2, 0.5, 2.3, c, 0, 0.55, 0);
      p.box(1.1, 0.3, 0.8, c, 0, 0.9, 0.7);
      p.box(1.2, 0.7, 0.14, c, 0, 1, -0.75);
      p.box(1.04, 0.1, 1, 0x20242a, 0, 0.8, -0.15);
      for (const sx of [-0.62, 0.62]) for (const z of [-0.7, 0.75]) p.cyl(0.32, 0.32, 0.18, 0x151517, sx, 0.34, z, 14, 0, Math.PI / 2);
      p.add(new THREE.TorusGeometry(0.17, 0.03, 6, 14), 0x20242a, 0, 1.2, 0.3, 0, -0.5);
      for (const s of [-0.35, 0.35]) p.bulb(0xfff0b0, s, 0.75, 1.18, 0.11);
      if (i) p.rider(i * 5 + 3, 0, 0.85, -0.25, 0, false);
    });
    new Part().cyl(1.5, 1.7, 1, 0xffd23a, 0, 0.7, 0, 20).cyl(0.12, 0.12, 3, 0xf4f1ea, 0, 2.4, 0, 8).box(1.2, 0.5, 0.1, 0xc0262a, 0, 3.6, 0).into(g);
    let v = 0;
    rides.push({
      id: "cars", name: "Car-Go-Round", about: "Six little cars and one little road.", price: 2, x, z: FZ, spot, off: Math.PI, seconds: 24, wild: 0,
      opening: "Hands at ten and two.", lines: [[8, "Beep beep!"], [16, "No passing."]],
      eye: eyeAt(seats[0]!, 0, 1.78, -0.45, 0), view: { x, y: 6.4, z: FZ - 16 }, pace: () => v * 5,
      step(dt, power) {
        v = power * 0.75;
        g.rotation.y -= v * dt;
      },
    });
  }
  // ---- The pony ring.
  {
    const x = 232;
    const spot = front(x, 8.5, "Pony Rides", "#ffb03a", "WALK, TROT");
    ctx.ground.add(new THREE.CircleGeometry(7.4, 28), std(0xb08a5a, 1), x, Y0 + 0.02, FZ, 0, -Math.PI / 2);
    ctx.solid.cyl(0.16, 0.2, 2.2, x, Y0 + 1.1, FZ, MAT.wood(), 10);
    const g = new THREE.Group();
    g.position.set(x, Y0, FZ);
    const ponies = [0x8a5a3a, 0xf0e6d2, 0x3a2a22, 0xc08a4a].map((c, i) => {
      const a = (i / 4) * TAU;
      const h = horseMesh(c);
      const s = new THREE.Group();
      h.position.y = 0.86;
      s.add(h);
      s.position.set(Math.cos(a) * 5.4, 0, Math.sin(a) * 5.4);
      s.rotation.y = -a + Math.PI;
      if (i) new Part().rider(i * 3, 0, 1.22, -0.05, 0, false).legs(i * 3, 0, 1.22, -0.05, 0, "astride").into(s);
      new Part().bar(0.04, 0x6b4a2e, [0.2, 1.4, 0.7], [5.2, 1.9, 0], 6).into(s);
      g.add(s);
      return { s, h };
    });
    group.add(g);
    let v = 0;
    rides.push({
      id: "ponies", name: "Pony Rides", about: "Four patient ponies.", price: 3, x, z: FZ, spot, off: Math.PI, seconds: 24, wild: 0,
      opening: "This one's called Biscuit.", lines: [[9, "Biscuit knows the way."], [17, "He would like a carrot."]],
      eye: eyeAt(ponies[0]!.s, 0, 2.2, -0.1, 0), view: { x, y: 6.4, z: FZ - 16 }, pace: () => v * 5.4,
      step(dt, power, time) {
        v = power * 0.3;
        g.rotation.y += v * dt;
        ponies.forEach((p, i) => (p.h.position.y = 0.86 + Math.abs(Math.sin(time * 5 + i)) * 0.07 * Math.min(1, power * 3)));
      },
    });
  }

  // ================================================================ things that run on a track
  type Line = { curve: THREE.CatmullRomCurve3; len: number };
  const line = (pts: Pt[], closed = true): Line => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => V(px, py, pz)), closed, "centripetal");
    curve.arcLengthDivisions = 900;
    return { curve, len: curve.getLength() };
  };
  /** A train that goes round, waits at the station for the next lot, and goes round again. */
  const runner = (track: Track, gap: number, drive: (s: number, v: number, dt: number) => number, wait = 9) => {
    const me = { s: 0, v: 0, rest: wait * 0.5, done: false };
    placeTrain(track, 0, gap);
    return {
      me,
      start() {
        me.s = me.v = 0;
        me.done = false;
      },
      step(dt: number) {
        if (me.done) return;
        me.v = drive(me.s, me.v, dt);
        me.s += me.v * dt;
        if (me.s >= track.len) {
          me.s = 0;
          me.done = true;
        }
        placeTrain(track, me.s, gap);
      },
      idle(dt: number) {
        if (me.done) {
          me.v = 0;
          me.done = false;
          me.rest = wait;
        }
        if (me.rest > 0) me.rest -= dt;
        else this.step(dt);
      },
    };
  };

  // ---- The Revolution: up, down, round a loop, then twice over on its side.
  {
    const x = -84;
    pen(x, F0, 42.6, 930, 3);
    gate(-50, F0, "Revolution", "#ff3b3b", "LOOP · CORKSCREW", 8);
    watch(-50, F0, 4);
    const pts: THREE.Vector3[] = [];
    const ups: THREE.Vector3[] = [];
    const put = (px: number, py: number, pz: number, ux = 0, uy = 1, uz = 0) => {
      pts.push(V(px, py, pz));
      ups.push(new THREE.Vector3(ux, uy, uz).normalize());
    };
    const ease = (k: number) => k * k * (3 - 2 * k);
    // Out of the station and up the chain, west along the back.
    for (let i = 0; i <= 5; i++) put(-50 - i * 3.4, 1.4, 914);
    for (let i = 1; i <= 12; i++) put(-67 - i * 2.95, 1.4 + ease(i / 12) * 19.6, 914);
    // Round the high turn to the front of the ride.
    for (let i = 1; i <= 14; i++) {
      const a = (i / 15) * Math.PI;
      const lean = Math.sin(a) * 0.5;
      put(-102.4 - Math.sin(a) * 22, 21 - (i / 15) * 1.6, 890 + Math.cos(a) * 24, Math.sin(a) * lean, 1, -Math.cos(a) * lean);
    }
    // The drop.
    for (let i = 0; i <= 7; i++) put(-102.4 + i * 3.1, 19.4 - ease(i / 7) * 18.2, 866);
    // The loop: taller than it is wide, and stepped sideways so it misses itself.
    const LX = -74;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const r = 6.6 - 0.9 * (1 - Math.cos(a)) * 0.5;
      put(LX + Math.sin(a) * r, 1.2 + (1 - Math.cos(a)) * 6.2, 866 + (i / 24) * 3.2, -Math.sin(a), Math.cos(a), 0);
    }
    for (let i = 0; i <= 4; i++) put(LX + i * 4.6, 1.2 + i * 0.25, 869.2);
    // Hard round to the right, leaned right over.
    for (let i = 1; i <= 9; i++) {
      const a = (i / 10) * Math.PI;
      const lean = Math.sin(a) * 1.1;
      put(-55.6 + Math.sin(a) * 10, 2.2, 879.6 - Math.cos(a) * 10.4, -Math.sin(a) * lean, 1, Math.cos(a) * lean);
    }
    // The corkscrew: twice round a line you could stand under.
    put(-55.6, 1.9, 890);
    for (let i = 0; i <= 32; i++) {
      const k = i / 32;
      const a = (ease(k) * 0.35 + k * 0.65) * TAU * 2;
      put(-58.6 - k * 29, 4.6 - Math.cos(a) * 3.1, 890 + Math.sin(a) * 3.1, 0, Math.cos(a), -Math.sin(a));
    }
    // Round and back along the brakes, round again and home.
    for (let i = 1; i <= 6; i++) {
      const a = (i / 7) * Math.PI;
      put(-91 - Math.sin(a) * 5.6, 1.5, 895.8 - Math.cos(a) * 5.8, Math.sin(a) * 0.4, 1, 0);
    }
    for (let i = 0; i <= 8; i++) put(-90 + i * 4.8, 1.4, 901.6);
    for (let i = 1; i <= 6; i++) {
      const a = (i / 7) * Math.PI;
      put(-51 + Math.sin(a) * 6, 1.4, 907.8 - Math.cos(a) * 6.2, -Math.sin(a) * 0.35, 1, 0);
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
    curve.arcLengthDivisions = 2400;
    const len = curve.getLength();
    // Which way is up, evenly along it, from where each point fell.
    const N = 900;
    const lens = curve.getLengths(2400);
    const mark = pts.map((_, i) => lens[Math.round((i / pts.length) * 2400)]!);
    const bank: THREE.Vector3[] = [];
    let at = 0;
    for (let i = 0; i < N; i++) {
      const s = (i / N) * len;
      while (at < mark.length - 1 && mark[at + 1]! <= s) at++;
      const next = at + 1 < mark.length ? mark[at + 1]! : len;
      const k = clamp((s - mark[at]!) / Math.max(1e-3, next - mark[at]!), 0, 1);
      const up = ups[at]!.clone().lerp(ups[(at + 1) % ups.length]!, k);
      const t = curve.getTangentAt(i / N);
      bank.push(up.addScaledVector(t, -up.dot(t)).normalize());
    }
    const car = new THREE.Group();
    [0xc0262a, 0xf4f1ea, 0x2450b0, 0xc0262a].forEach((c, i) => {
      const g = coasterCar(c, i === 0);
      const p = new Part();
      for (const s of [-0.38, 0.38]) if (i || s > 0) p.rider(i * 3 + (s > 0 ? 1 : 0), s, 0.72, -0.5, 0);
      // Shoulder bars: it goes over.
      for (const s of [-0.38, 0.38]) p.add(new THREE.TorusGeometry(0.26, 0.06, 6, 12, Math.PI), 0x20242a, s, 1.2, -0.32, 0, 0.5);
      p.into(g);
      car.add(g);
    });
    const top = mark[17]! / len;
    const track: Track = { curve, len, lift: [0.02, top], station: 0, car, bank };
    group.add(car);
    rails(curve, 0.55, 760, std(0xd8262a, 0.4, 0.3), group, bank);
    // The spine under the rails, the ties across, and the columns that hold it up.
    const spine = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(Array.from({ length: 300 }, (_, i) => curve.getPointAt(i / 300).addScaledVector(bank[Math.floor((i / 300) * N)]!, -0.42)), true),
        600, 0.17, 7, true,
      ),
      std(0xf4f1ea, 0.45, 0.2),
    );
    spine.castShadow = true;
    group.add(spine);
    const ties = Math.floor(len / 1.7);
    const tie = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.08, 0.12), std(0xf4f1ea, 0.45, 0.2), ties);
    const o = new THREE.Object3D();
    for (let i = 0; i < ties; i++) {
      const u = i / ties;
      curve.getPointAt(u, o.position);
      upAt(track, u, o.up);
      o.position.addScaledVector(o.up, -0.18);
      curve.getTangentAt(u, _t);
      o.lookAt(o.position.x + _t.x, o.position.y + _t.y, o.position.z + _t.z);
      o.updateMatrix();
      tie.setMatrixAt(i, o.matrix);
    }
    group.add(tie);
    const post = std(0xf4f1ea, 0.45, 0.2);
    for (let s = 3; s < len; s += 7.5) {
      const u = s / len;
      curve.getPointAt(u, _p);
      upAt(track, u, _q);
      const h = _p.y - Y0 - 0.4;
      if (_q.y > 0.6 && h > 0.5) ctx.solid.cyl(0.16, 0.2, h, _p.x - _q.x * 0.4, Y0 + h / 2, _p.z - _q.z * 0.4, post, 8);
    }
    // Two tall legs either side of the loop, and the cross-arms the corkscrew hangs from.
    for (const s of [-1, 1]) {
      const b = new Part().bar(0.22, 0, [s * 8.6, 0, s * 1.5], [s * 1.2, 13.6, s * 0.2], 10).into(new THREE.Group()).children[0] as THREE.Mesh;
      ctx.solid.add(b.geometry, post, LX, Y0, 867.6);
    }
    for (let i = 0; i < 5; i++) {
      const px = -61 - i * 6.6;
      ctx.solid.cyl(0.17, 0.2, 9, px, Y0 + 4.5, 895, post, 8);
      ctx.solid.box(0.24, 0.24, 5.4, px, Y0 + 8.6, 892.6, post);
    }
    // The station at the back, under a striped roof.
    ctx.solid.box(18, 0.9, 3, -58, Y0 + 0.45, 917.2, std(0x8c8983, 0.9));
    for (const px of [-66, -58, -50]) ctx.solid.box(0.24, 4.6, 0.24, px, Y0 + 2.3, 918.4, blue);
    ctx.solid.add(new THREE.BoxGeometry(19, 0.2, 7), red, -58, Y0 + 4.9, 916, 0, 0.1);
    const run = runner(track, 2.7, (s, v, dt) => roll(track, s, v, dt, 5.2, 0.0011, 5.4, 0.86), 12);
    rides.push({
      id: "revolution", name: "Revolution", about: "Libertyland's looping corkscrew coaster.", price: 5, x: -50, z: F0, spot: { x: -50, z: 858.7 }, off: Math.PI, seconds: 999, wild: 1,
      opening: "Shoulder bars down. Heads back.",
      lines: [[12, "That's the loop down there."], [20, "Too late now."]],
      eye: eyeAt(car.children[0]!, -0.38, 1.72, -0.35, 0), view: { x: LX - 8, y: 5, z: 850 }, pace: () => run.me.v,
      start: run.start, step: run.step, idle: run.idle, over: () => run.me.done,
    });
  }

  // ================================================================ the back row
  const B0 = 895;
  const backGate = (x: number, name: string, color: string, sub: string, w = 6) => {
    gate(x, B0, name, color, sub, w);
    watch(x, B0, 3);
    return { x, z: 893.6 };
  };
  const solidBox = (minX: number, maxX: number, minZ: number, maxZ: number) => addSolid(ctx, minX, maxX, minZ, maxZ);

  // ---- The Turnpike: old cars on a road with a rail down the middle, so nobody can go wrong.
  {
    const pts: Pt[] = loopAt(-32, 34, 899, 927, 6);
    // Bend the far side about a bit: it is meant to be the country.
    for (const p of pts) if (p[2] > 926) p[2] -= (Math.cos((p[0] - 1) / 6.2) + 1) * 3.1;
    const { curve, len } = line(pts);
    const road = std(0x4a4d52, 0.95);
    ctx.ground.add(ribbon((u, out) => curve.getPointAt(u % 1, out), 220, 1.7, 0.03), road);
    ctx.ground.add(ribbon((u, out) => curve.getPointAt(u % 1, out), 220, 0.07, 0.09), std(0xffd23a, 0.6));
    for (let i = 0; i < 90; i++)
      for (const s of [-1, 1]) {
        curve.getPointAt(i / 90, _p);
        curve.getTangentAt(i / 90, _t);
        ctx.solid.box(0.18, 0.2, 0.9, _p.x + _t.z * s * 1.85, Y0 + 0.1, _p.z - _t.x * s * 1.85, i % 2 ? white : red, Math.atan2(_t.x, _t.z));
      }
    for (let i = 0; i < 13; i++) tree(ctx, -24 + i * 4.2, 908 + (i % 3) * 4.4, 3.4 + (i % 4) * 0.7);
    ctx.solid.add(new THREE.CircleGeometry(4, 24), std(0x2f7ea8, 0.2, 0.3), -14, Y0 + 0.03, 906, 0, -Math.PI / 2);
    // A covered bridge, and the signs along the way.
    ctx.solid.box(0.24, 3.6, 7, -34.4, Y0 + 1.8, 913, std(0x8a3a2a, 0.9));
    ctx.solid.box(0.24, 3.6, 7, -29.6, Y0 + 1.8, 913, std(0x8a3a2a, 0.9));
    for (const s of [-1, 1]) ctx.solid.add(new THREE.BoxGeometry(3.2, 0.16, 7.8), std(0x3a3d42, 0.9), -32 + s * 1.32, Y0 + 4.2, 913, 0, 0, -s * 0.6);
    ([["MEMPHIS 0", -20], ["SPEED LIMIT 6", 10], ["SEE ROCK CITY", 24]] as const).forEach(([t, px]) => {
      ctx.solid.box(0.1, 1.9, 0.1, px, Y0 + 0.95, 902, MAT.wood());
      ctx.flat.wall(2.3, 0.62, px, Y0 + 1.75, 901.9, sign(t, "#ffffff", "#1a5a34", { w: 256, h: 70 }), YAW.north);
    });
    const car = new THREE.Group();
    const cars = [0xc0262a, 0x20242a, 0x2a5a8a, 0x2f7a4a, 0xc9a24a].map((c, i) => {
      const g = new THREE.Group();
      const p = new Part();
      p.box(1.24, 0.34, 2.5, c, 0, 0.56, -0.1);
      p.box(0.8, 0.5, 0.9, c, 0, 0.84, 0.95);
      p.box(0.86, 0.56, 0.08, 0xd8b050, 0, 0.84, 1.42);
      p.box(1.2, 0.62, 0.16, c, 0, 1.02, -1.05);
      p.box(1.06, 0.2, 0.55, 0x4a2a1a, 0, 0.82, -0.66);
      for (const sx of [-1, 1]) {
        for (const z of [-0.95, 0.95]) {
          p.add(new THREE.TorusGeometry(0.36, 0.06, 6, 18), 0x151517, sx * 0.72, 0.42, z, Math.PI / 2);
          for (let k = 0; k < 4; k++) p.box(0.03, 0.66, 0.03, 0xd8b050, sx * 0.72, 0.42, z, 0, (k / 4) * Math.PI);
          p.add(new THREE.TorusGeometry(0.44, 0.07, 5, 10, Math.PI), c, sx * 0.72, 0.46, z, Math.PI / 2);
        }
        p.bulb(0xfff0b0, sx * 0.44, 1, 1.4, 0.14);
        p.bar(0.03, 0xd8b050, [sx * 0.58, 0.8, 0.4], [sx * 0.58, 1.95, 0.35]);
        p.bar(0.03, 0xd8b050, [sx * 0.58, 1.2, -1.05], [sx * 0.58, 1.95, -1.05]);
      }
      p.box(1.4, 0.07, 1.75, i % 2 ? 0xf0e2c0 : 0x20242a, 0, 1.98, -0.36);
      p.add(new THREE.TorusGeometry(0.19, 0.025, 6, 16), 0x20242a, -0.26, 1.24, 0.2, 0, -0.9);
      if (i) p.rider(i * 6 + 1, -0.26, 0.92, -0.6, 0, false).rider(i * 4, 0.3, 0.92, -0.6, 0, false);
      else p.rider(4, 0.3, 0.92, -0.6, 0, false);
      p.into(g);
      car.add(g);
      return g;
    });
    group.add(car);
    const seat = (i: number, s: number) => {
      const u = (((s / len) % 1) + 1) % 1;
      curve.getPointAt(u, _p);
      curve.getTangentAt(u, _t);
      const c = cars[i]!;
      c.position.copy(_p);
      c.rotation.y = Math.atan2(_t.x, _t.z);
    };
    const at = [0, 1, 2, 3, 4].map((i) => (i * len) / 5);
    let v = 0;
    let gas = 0;
    let gone = 0;
    const others = (dt: number) => {
      for (let i = 1; i < 5; i++) {
        // Nobody drives into the back of anybody.
        const ahead = Math.min(...at.map((s, j) => (j === i ? 1e9 : (((s - at[i]!) % len) + len) % len)));
        at[i]! += dt * (ahead < 4.5 ? 0 : 2.5 + i * 0.12);
        seat(i, at[i]!);
      }
    };
    for (let i = 0; i < 5; i++) seat(i, at[i]!);
    solidBox(-34, 36, 896.6, 929);
    const spot = backGate(-18, "Turnpike", "#ffd23a", "DRIVE AN ANTIQUE CAR");
    rides.push({
      id: "turnpike", name: "Turnpike", about: "Antique cars you drive yourself, on a rail so you can't get lost.", price: 3, x: -18, z: 912, spot, off: Math.PI, seconds: 999, wild: 0.05,
      opening: "W for gas. She'll do six miles an hour.", lines: [[14, "Out in the country now."], [30, "Mind the covered bridge."]],
      eye: eyeAt(cars[0]!, -0.26, 1.78, -0.62, 0), view: { x: -18, y: 5, z: 890 }, pace: () => v,
      control: ["W", "Gas"],
      work(_dt, held, push) {
        gas = held || push > 0.2 ? 1 : push < -0.2 ? 0 : 0.35;
      },
      start() {
        gone = 0;
        v = 0;
        at[0] = 0;
        for (let i = 1; i < 5; i++) at[i] = (i * len) / 5;
      },
      step(dt) {
        const ahead = Math.min(...at.slice(1).map((s) => (((s - at[0]!) % len) + len) % len));
        v += ((ahead < 4 ? 0 : gas * 5.4) - v) * Math.min(1, dt * 1.6);
        at[0]! += v * dt;
        gone += v * dt;
        seat(0, at[0]!);
        others(dt);
      },
      over: () => gone >= len,
      idle(dt) {
        const ahead = Math.min(...at.slice(1).map((s) => (((s - at[0]!) % len) + len) % len));
        at[0]! += dt * (ahead < 4.5 ? 0 : 2.6);
        seat(0, at[0]!);
        others(dt);
      },
    });
  }

  // ---- Surf City: four lanes of fibreglass with three humps in it, and a burlap sack.
  {
    const x = 48;
    const TOP = 9.4;
    const z1 = 926;
    const z0 = 898.5;
    const y = (k: number) => {
      // From the deck down to the grass, with the humps on the way.
      const fall = TOP * (1 - k) ** 1.08;
      return fall + Math.max(0, Math.sin(k * TAU * 3 - 1.1)) * 0.85 * Math.sin(k * Math.PI) + 0.12;
    };
    const lanes = [0x35c8f0, 0xffd23a, 0xff6ab0, 0x7ae04a];
    lanes.forEach((c, i) => {
      const lx = x - 3.3 + i * 2.2;
      const p = new Part();
      const path = (u: number, out: THREE.Vector3) => out.set(lx, y(u), z1 - u * (z1 - z0));
      p.add(ribbon(path, 54, 0.98), c);
      const m = p.into(new THREE.Group()).children[0] as THREE.Mesh;
      ctx.solid.add(m.geometry, std(c, 0.25), 0, Y0, 0);
    });
    for (let i = 0; i <= 4; i++) {
      const lx = x - 4.4 + i * 2.2;
      for (let k = 0; k < 27; k++) {
        const u = (k + 0.5) / 27;
        const dy = y((k + 1) / 27) - y(k / 27);
        const dz = (z1 - z0) / 27;
        ctx.solid.add(new THREE.BoxGeometry(0.16, 0.34, Math.hypot(dy, dz) + 0.04), white, lx, Y0 + y(u) + 0.12, z1 - u * (z1 - z0), 0, Math.atan2(dy, dz));
      }
    }
    // The tower and the stairs up the side of it.
    ctx.solid.box(10, 0.25, 3, x, Y0 + TOP, 927.4, white);
    for (const s of [-4.8, 4.8]) for (const z of [926.2, 928.6]) ctx.solid.box(0.3, TOP + 3.4, 0.3, x + s, Y0 + (TOP + 3.4) / 2, z, std(0x2450b0, 0.5));
    ctx.solid.add(new THREE.ConeGeometry(7.4, 2.2, 4), std(0xff6ab0, 0.6), x, Y0 + TOP + 4.4, 927.4, Math.PI / 4);
    for (let i = 0; i < 20; i++) ctx.solid.box(1.6, 0.12, 0.8, x + 6, Y0 + 0.4 + i * 0.47, 902 + i * 1.28, white);
    for (const s of [5.2, 6.8]) ctx.solid.add(new THREE.BoxGeometry(0.08, 0.08, 27), std(0x2450b0, 0.5), x + s, Y0 + 5.8, 914, 0, -0.36);
    ctx.flat.wall(8.6, 1.5, x, Y0 + TOP + 2.1, 925.9, neon(ctx, "SURF CITY", "#35e0ff", { w: 640, h: 112 }), YAW.north);
    solidBox(x - 5, x + 7, 896.8, 929);
    const mats = [0, 1, 2, 3].map((i) => {
      const g = new THREE.Group();
      const p = new Part().box(0.8, 0.07, 1.3, 0xb08a5a, 0, 0.05, 0);
      if (i !== 1) p.rider(i * 5 + 2, 0, 0.1, -0.3, 0).legs(i * 5 + 2, 0, 0.1, -0.3, 0, "flat");
      p.into(g);
      group.add(g);
      return { g, k: i * 0.3, v: 0 };
    });
    const set = (i: number) => {
      const m = mats[i]!;
      const k = clamp(m.k, 0, 1);
      m.g.position.set(x - 3.3 + i * 2.2, Y0 + y(k), z1 - k * (z1 - z0));
      const dy = y(Math.min(1, k + 0.01)) - y(Math.max(0, k - 0.01));
      m.g.rotation.set(Math.atan2(dy, 0.02 * (z1 - z0)), Math.PI, 0, "YXZ");
      m.g.rotation.x = -Math.atan2(dy, 0.02 * (z1 - z0));
    };
    const slip = (i: number, dt: number) => {
      const m = mats[i]!;
      const dy = (y(Math.min(1, m.k + 0.01)) - y(Math.max(0, m.k - 0.01))) / (0.02 * (z1 - z0));
      m.v = Math.max(1.6, m.v + (-dy * 9.8 * 0.8 - 0.035 * m.v * m.v) * dt);
      m.k += (m.v * dt) / (z1 - z0);
      set(i);
    };
    for (let i = 0; i < 4; i++) set(i);
    const spot = backGate(x, "Surf City", "#35e0ff", "BURLAP SLIDE");
    rides.push({
      id: "surf", name: "Surf City", about: "The big slide. Grab a sack.", price: 2, x, z: 912, spot, off: Math.PI, seconds: 999, wild: 0.35,
      opening: "Sack under you, feet up. Go!", lines: [[0.8, "WHEEEE!"]],
      eye: eyeAt(mats[1]!.g, 0, 1.0, -0.25, 0), view: { x: x + 1, y: 4, z: 886 }, pace: () => mats[1]!.v,
      start() {
        mats[1]!.k = 0;
        mats[1]!.v = 0.6;
        mats[2]!.k = 0.02;
        mats[2]!.v = 0.4;
      },
      step(dt) {
        if (mats[1]!.k < 1) slip(1, dt);
        if (mats[2]!.k < 1) slip(2, dt);
      },
      over: () => mats[1]!.k >= 1,
      idle(dt) {
        mats.forEach((m, i) => {
          if (m.k >= 1) {
            m.v += dt;
            if (m.v < 14) return;
            m.k = 0;
            m.v = 0;
          } else {
            slip(i, dt);
            if (m.k >= 1) m.v = 6 + i;
          }
        });
      },
    });
  }

  // ---- The haunted house: a car through the dark, and what is in there with you.
  {
    const x0 = 66;
    const x1 = 92;
    const z0 = 898;
    const z1 = 927;
    const H = 6.4;
    const wood = std(0x3a3442, 0.95);
    const cx = (x0 + x1) / 2;
    // Boarded walls with two doors in the front.
    const doors = [70, 88];
    const spans: [number, number][] = [[x0, doors[0]! - 1.5], [doors[0]! + 1.5, doors[1]! - 1.5], [doors[1]! + 1.5, x1]];
    for (const [a, b] of spans) ctx.solid.box(b - a, H, 0.3, (a + b) / 2, Y0 + H / 2, z0, wood);
    for (const d of doors) {
      ctx.solid.box(3, H - 2.9, 0.3, d, Y0 + 2.9 + (H - 2.9) / 2, z0, wood);
      ctx.flat.wall(3, 2.9, d, Y0 + 1.45, z0 + 0.4, std(0x050308, 1), YAW.north);
    }
    ctx.solid.box(x1 - x0, H, 0.3, cx, Y0 + H / 2, z1, wood);
    for (const x of [x0, x1]) ctx.solid.box(0.3, H, z1 - z0, x, Y0 + H / 2, (z0 + z1) / 2, wood);
    ctx.solid.box(x1 - x0 + 1, 0.3, z1 - z0 + 1, cx, Y0 + H, (z0 + z1) / 2, std(0x1a1620, 1));
    for (let i = 0; i < 24; i++) ctx.solid.box(0.1, H, 0.06, x0 + 0.6 + i * 1.08, Y0 + H / 2, z0 - 0.17, i > 2 && i < 6 || i > 18 && i < 22 ? std(0x3a3442, 0.95) : std(0x2c2734, 1));
    // The crooked roof, the tower, lit windows with somebody at them.
    ctx.solid.add(new THREE.ConeGeometry(8.4, 5.4, 4), std(0x231d2c, 1), 73, Y0 + H + 2.8, 904, 0.86, 0, 0.05);
    ctx.solid.box(4.4, 5, 4.4, 87, Y0 + H + 2.4, 902, wood, 0.06);
    ctx.solid.add(new THREE.ConeGeometry(3.9, 5, 4), std(0x231d2c, 1), 87, Y0 + H + 7.2, 902, 0.85, 0, -0.07);
    for (const [wx, wy, wz] of [[73, 7.6, 899.9], [87, 8.8, 899.7], [79, 4.4, 897.8]] as const) {
      ctx.flat.wall(1.2, 1.7, wx, Y0 + wy, wz, emissiveMat(ctx, 0x9aff5a, 0.7, 1.9), YAW.north);
      ctx.flat.wall(0.5, 0.8, wx + 0.1, Y0 + wy - 0.3, wz - 0.02, std(0x050308, 1), YAW.north);
      for (const b of [-0.3, 0.3]) ctx.solid.box(0.07, 1.8, 0.06, wx + b, Y0 + wy, wz - 0.05, wood);
    }
    ctx.flat.wall(9.5, 1.7, 79, Y0 + 5.5, z0 - 0.25, neon(ctx, "HAUNTED HOUSE", "#9aff5a", { sub: "NOT FOR THE NERVOUS", w: 896, h: 160 }), YAW.north);
    // Inside it is black, whatever the time of day.
    const dark = new THREE.MeshBasicMaterial({ color: 0x0a0612 });
    const lane = new THREE.MeshBasicMaterial({ color: 0x150c22 });
    const inn = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material = dark) => ctx.solid.box(w, h, d, px, Y0 + py, pz, m);
    inn(x1 - x0 - 0.4, 0.1, z1 - z0 - 0.4, cx, 0.03, (z0 + z1) / 2, lane);
    inn(x1 - x0 - 0.4, 0.1, z1 - z0 - 0.4, cx, H - 0.24, (z0 + z1) / 2);
    inn(x1 - x0 - 0.4, H, 0.1, cx, H / 2, z1 - 0.24);
    for (const [a, b] of spans) inn(b - a - 0.02, H, 0.1, (a + b) / 2, H / 2, z0 + 0.22);
    for (const d of doors) inn(3.04, H - 2.9, 0.1, d, 2.9 + (H - 2.9) / 2, z0 + 0.22);
    for (const x of [x0 + 0.24, x1 - 0.24]) inn(0.1, H, z1 - z0 - 0.4, x, H / 2, (z0 + z1) / 2);
    inn(0.2, H, 20, 74.6, H / 2, 908.4);
    inn(0.2, H, 20, 83.4, H / 2, 908.4);
    inn(0.2, H, 18, 79, H / 2, 917.6);
    const { curve, len } = line([
      [70, 0.1, 896.6], [70, 0.1, 904], [70, 0.1, 914], [71.4, 0.1, 921], [75, 0.1, 922.6], [76.8, 0.1, 918], [76.8, 0.1, 910], [77.4, 0.1, 904.4], [79, 0.1, 902.8], [80.8, 0.1, 904.4], [81.2, 0.1, 910], [81.2, 0.1, 918],
      [83, 0.1, 922.6], [86.6, 0.1, 921], [88, 0.1, 914], [88, 0.1, 904], [88, 0.1, 896.6], [85, 0.1, 895.9], [79, 0.1, 895.9], [73, 0.1, 895.9],
    ]);
    const car = new THREE.Group();
    const c = new Part();
    c.box(1.5, 0.5, 1.7, 0x5a1a7a, 0, 0.42, 0).box(1.5, 1.5, 0.2, 0x5a1a7a, 0, 1, -0.8).box(1.3, 0.14, 0.7, 0x20242a, 0, 0.72, -0.4);
    c.ball(0.34, 0xe8e2d0, 0, 0.72, 0.9, 12).bulb(0xff3b3b, -0.12, 0.76, 1.2, 0.07).bulb(0xff3b3b, 0.12, 0.76, 1.2, 0.07);
    c.rider(9, 0.38, 0.74, -0.35, 0, false);
    const g = new THREE.Group();
    c.into(g);
    car.add(g);
    group.add(car);
    const track: Track = { curve, len, lift: [0, 0], station: 0, car };
    // What is in there. Each waits for the car, then comes at it.
    type Boo = { g: THREE.Group; at: number; was: boolean; kind: number; y: number };
    const boos: Boo[] = [];
    const boo = (kind: number, px: number, py: number, pz: number, yaw: number) => {
      const b = new THREE.Group();
      const p = new Part();
      const lit = (geo: THREE.BufferGeometry, col: number, a: number, h: number, d: number, k = 0.9) => p.light(geo, col, a, h, d, 0, 0, 0, k);
      if (kind === 0) {
        // A sheet with nobody in it.
        lit(new THREE.ConeGeometry(0.85, 2.2, 14, 3, true), 0xbfe8e0, 0, 0.9, 0, 0.75);
        lit(new THREE.SphereGeometry(0.5, 14, 10), 0xd8fff4, 0, 2, 0, 0.8);
        for (const s of [-0.19, 0.19]) lit(new THREE.SphereGeometry(0.12, 8, 6), 0x050308, s, 2.06, 0.42);
        lit(new THREE.SphereGeometry(0.15, 8, 6).scale(1, 1.5, 0.6), 0x050308, 0, 1.76, 0.44);
        for (const s of [-1, 1]) lit(new THREE.CapsuleGeometry(0.13, 0.8, 3, 8).rotateX(1.2), 0xbfe8e0, s * 0.62, 1.6, 0.4, 0.75);
      } else if (kind === 1) {
        // Bones.
        lit(new THREE.SphereGeometry(0.3, 12, 10), 0xe8e2c4, 0, 2, 0);
        lit(new THREE.BoxGeometry(0.3, 0.16, 0.26), 0xe8e2c4, 0, 1.72, 0.06);
        for (const s of [-0.11, 0.11]) lit(new THREE.SphereGeometry(0.08, 8, 6), 0x050308, s, 2.02, 0.26);
        lit(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), 0xe8e2c4, 0, 1.2, 0);
        for (let i = 0; i < 4; i++) lit(new THREE.TorusGeometry(0.3 - i * 0.03, 0.035, 5, 12, Math.PI * 1.7).rotateX(Math.PI / 2), 0xe8e2c4, 0, 1.55 - i * 0.16, 0);
        for (const s of [-1, 1]) {
          lit(new THREE.CapsuleGeometry(0.045, 1, 2, 6).rotateX(1.1), 0xe8e2c4, s * 0.36, 1.5, 0.45);
          lit(new THREE.CapsuleGeometry(0.05, 0.9, 2, 6), 0xe8e2c4, s * 0.16, 0.45, 0);
        }
      } else {
        // Eight legs.
        lit(new THREE.SphereGeometry(0.55, 14, 10).scale(1, 0.8, 1.2), 0x4a1a6a, 0, 1.6, -0.3);
        lit(new THREE.SphereGeometry(0.32, 12, 9), 0x6a2a8a, 0, 1.5, 0.45);
        for (const s of [-1, 1]) {
          for (const k of [0.09, 0.2]) lit(new THREE.SphereGeometry(0.06, 7, 5), 0xff2a2a, s * k, 1.62, 0.72, 1.8);
          for (let i = 0; i < 4; i++) {
            lit(new THREE.CapsuleGeometry(0.05, 0.9, 2, 5).rotateZ(s * 0.9), 0x4a1a6a, s * 0.72, 1.85, -0.5 + i * 0.34);
            lit(new THREE.CapsuleGeometry(0.04, 1.1, 2, 5).rotateZ(s * -0.25), 0x4a1a6a, s * 1.25, 1.35, -0.5 + i * 0.34);
          }
        }
      }
      p.into(b);
      b.position.set(px, Y0 + py, pz);
      b.rotation.y = yaw;
      group.add(b);
      // Where along the line it is nearest.
      let best = 1e9;
      let at = 0;
      for (let i = 0; i < 200; i++) {
        curve.getPointAt(i / 200, _p);
        const d = Math.hypot(_p.x - px, _p.z - pz);
        if (d < best) {
          best = d;
          at = i / 200;
        }
      }
      boos.push({ g: b, at, was: false, kind, y: Y0 + py });
    };
    boo(0, 71.6, 0, 910, Math.PI + 0.4);
    boo(2, 68, 1.4, 918, Math.PI / 2 + 0.6);
    boo(1, 72.6, 0, 924.8, Math.PI);
    boo(2, 78, 1.8, 912, -Math.PI / 2);
    boo(1, 79, 0, 900.4, 0);
    boo(0, 82.6, 0, 912, Math.PI + 0.3);
    boo(0, 85.6, 0, 924.6, Math.PI);
    boo(1, 89.9, 0, 909, 0.3);
    // Paint that glows: eyes, webs, gravestones.
    for (let i = 0; i < 26; i++) {
      const west = i % 2 === 0;
      const z = 901 + ((i * 37) % 23);
      const y = 1 + ((i * 53) % 40) / 10;
      const px = i % 4 < 2 ? (west ? x0 + 0.32 : 74.46) : west ? 83.54 : x1 - 0.32;
      const yaw = i % 4 < 2 ? (west ? YAW.east : YAW.west) : west ? YAW.east : YAW.west;
      for (const s of [-0.16, 0.16]) ctx.flat.add(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ color: [0xffe04a, 0x9aff5a, 0xff5a3a][i % 3]! }), px, Y0 + y, z + s, yaw);
    }
    const run = runner(track, 2, (_s, v, dt) => v + (2.5 - v) * Math.min(1, dt * 2), 7);
    solidBox(x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2);
    solidBox(69, 71, 895.4, 898);
    solidBox(87, 89, 895.4, 898);
    const jump = (dt: number) => {
      const u = run.me.s / len;
      for (const b of boos) {
        const near = b.at - u;
        const on = near < 0.085 && near > -0.05;
        const k = on ? Math.min(1, (0.085 - near) * 26) : 0;
        const has = b.g.userData.k ?? 0;
        const now = has + (k - has) * Math.min(1, dt * (k > has ? 13 : 3));
        b.g.userData.k = now;
        b.g.visible = now > 0.02;
        b.g.scale.setScalar(0.3 + now * 0.85);
        b.g.position.y = b.y + (b.kind === 2 ? (1 - now) * 2.4 : (now - 1) * 1.6);
        b.was = on;
      }
    };
    watch(79, B0, 4);
    rides.push({
      id: "haunted", name: "Haunted House", about: "Every fair has one. This one bites.", price: 3, x: 79, z: 912, spot: { x: 79, z: 893.6 }, off: Math.PI, seconds: 999, wild: 0.5,
      opening: "The doors only open one way.", lines: [[4.5, "It's only paint."], [12, "WHAT WAS THAT"], [21, "Is that... breathing?"]],
      eye: eyeAt(g, -0.38, 1.6, -0.3, 0), view: { x: 79, y: 4, z: 884 }, pace: () => run.me.v,
      start: run.start,
      step(dt) {
        run.step(dt);
        jump(dt);
      },
      idle(dt) {
        run.idle(dt);
        jump(dt);
      },
      over: () => run.me.done,
    });
  }

  // ---- The mirror maze: panes, posts and a way through.
  const maze = (() => {
    const x0 = 98;
    const z0 = 897;
    const cell = 2.5;
    // Walls of a six by nine grid: "|" to the east of a cell, "_" to the south of it.
    const grid = [
      ["|", "_", "", "_", "_", "|"],
      ["|_", "", "|_", "", "|", "|"],
      ["", "|", "", "_|", "", "|"],
      ["_|", "", "_", "", "|_", "|"],
      ["", "_|", "", "|", "", "|"],
      ["|", "", "_|", "_", "|", "|"],
      ["_", "|", "", "", "_", "|"],
      ["", "_", "|_", "", "", "|"],
      ["_", "_", "_", "", "_", "_|"],
    ];
    const pane = new THREE.MeshStandardMaterial({ color: 0xcfe4f2, roughness: 0.04, metalness: 0.92, transparent: true, opacity: 0.62, side: THREE.DoubleSide, envMapIntensity: 1.4 });
    const trim = std(0x7a2aa0, 0.4, 0.3);
    const wall = (ax: number, az: number, bx: number, bz: number) => {
      const w = Math.abs(bx - ax);
      const d = Math.abs(bz - az);
      ctx.flat.box(Math.max(w - 0.12, 0.05), 2.5, Math.max(d - 0.12, 0.05), (ax + bx) / 2, Y0 + 1.35, (az + bz) / 2, pane);
      for (const y of [0.08, 2.62]) ctx.solid.box(Math.max(w, 0.12), 0.1, Math.max(d, 0.12), (ax + bx) / 2, Y0 + y, (az + bz) / 2, trim);
      addSolid(ctx, Math.min(ax, bx) - 0.06, Math.max(ax, bx) + 0.06, Math.min(az, bz) - 0.06, Math.max(az, bz) + 0.06);
    };
    const at = (c: number, r: number) => [x0 + c * cell, z0 + r * cell] as const;
    for (let c = 0; c < 6; c++) if (c !== 1) wall(...at(c, 0), ...at(c + 1, 0));
    for (let r = 0; r < 9; r++) wall(...at(0, r), ...at(0, r + 1));
    grid.forEach((row, r) =>
      row.forEach((w, c) => {
        if (w.includes("|")) wall(...at(c + 1, r), ...at(c + 1, r + 1));
        if (w.includes("_")) wall(...at(c, r + 1), ...at(c + 1, r + 1));
      }),
    );
    for (let c = 0; c <= 6; c++) for (let r = 0; r <= 9; r++) ctx.solid.box(0.14, 2.7, 0.14, x0 + c * cell, Y0 + 1.35, z0 + r * cell, trim);
    ctx.ground.flat(15, 22.5, x0 + 7.5, Y0 + 0.014, z0 + 11.25, new THREE.MeshStandardMaterial({ roughness: 0.3, map: tex(128, 128, (g, w, h) => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = (i + (i >> 1)) % 2 ? "#1a1a22" : "#e8e4da";
        g.fillRect((i % 2) * (w / 2), (i >> 1) * (h / 2), w / 2, h / 2);
      }
    }) }), 0, 2.5);
    ctx.solid.box(15.4, 1.8, 0.2, x0 + 7.5, Y0 + 3.7, z0 - 0.1, std(0x2a1040, 0.6));
    ctx.flat.wall(15, 1.6, x0 + 7.5, Y0 + 3.7, z0 - 0.22, neon(ctx, "HOUSE OF MIRRORS", "#d88aff", { sub: "FIND YOUR WAY OUT THE BACK", w: 1024, h: 110 }), YAW.north);
    for (const s of [0, 15]) ctx.solid.box(0.24, 4.6, 0.24, x0 + s, Y0 + 2.3, z0 - 0.1, trim);
    const out = at(3, 9);
    const inn = at(1, 0);
    ctx.flat.wall(1.7, 0.42, out[0] + cell / 2, Y0 + 2.95, out[1] + 0.02, sign("THE WAY OUT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), YAW.north);
    watch(x0 + 9, 896, 2);
    return { enter: { x: inn[0] + cell / 2, z: 895.6 }, out: { x: out[0] + cell / 2, z: out[1] + 1 }, area: { minX: x0, maxX: x0 + 15, minZ: z0, maxZ: z0 + 22.5 } };
  })();

  // ---- The Creative Arts building: quilts, pies, and the biggest pumpkin in three states.
  {
    const x0 = 120;
    const x1 = 160;
    const z0 = 898;
    const z1 = 924;
    const cx = 140;
    const cz = 911;
    ctx.ground.flat(40, 26, cx, Y0 + 0.014, cz, MAT.lotConcrete(ctx.glow), 0, 6);
    const barn = std(0xe8e0cc, 0.8);
    ctx.solid.box(40, 5, 0.3, cx, Y0 + 2.5, z1, barn);
    for (const x of [x0, x1]) ctx.solid.box(0.3, 5, 26, x, Y0 + 2.5, cz, barn);
    for (const [a, b] of [[x0, 134], [146, x1]] as const) ctx.solid.box(b - a, 5, 0.3, (a + b) / 2, Y0 + 2.5, z0, barn);
    solidBox(x0 - 0.2, x1 + 0.2, z1 - 0.2, z1 + 0.2);
    for (const x of [x0, x1]) solidBox(x - 0.2, x + 0.2, z0, z1);
    solidBox(x0, 134, z0 - 0.2, z0 + 0.2);
    solidBox(146, x1, z0 - 0.2, z0 + 0.2);
    // A long open roof on trusses, so the light gets in.
    for (const s of [-1, 1]) ctx.solid.add(new THREE.BoxGeometry(41, 0.14, 7.4), std(0x9a2f28, 0.8), cx, Y0 + 7, cz + s * 9.6, 0, s * 0.34);
    for (let i = 0; i <= 5; i++) {
      const x = x0 + 0.4 + i * 7.84;
      ctx.solid.box(0.16, 0.16, 26, x, Y0 + 5.1, cz, MAT.wood());
      for (const s of [-1, 1]) ctx.solid.add(new THREE.BoxGeometry(0.14, 0.14, 13.8), MAT.wood(), x, Y0 + 7, cz + s * 6.5, 0, s * 0.34);
    }
    ctx.flat.wall(11.6, 1.5, cx, Y0 + 4.2, z0 - 0.05, sign("CREATIVE ARTS", "#7a1f1a", "#f3e9c8", { sub: "QUILTS · PIES · PUMPKINS", w: 768, h: 100 }), YAW.north);
    ctx.solid.box(12, 1.7, 0.16, cx, Y0 + 4.2, z0, std(0xf3e9c8, 0.8));
    // Quilts: five patterns off one sheet.
    const pal = [["#7a1f2a", "#f0dcb8", "#23406a"], ["#2f6a3a", "#f4ead0", "#c98a2a"], ["#4a2a6a", "#f0d8e0", "#b84a6a"], ["#1f4a6a", "#e8eef0", "#d8702a"], ["#8a3a1a", "#f2e2b0", "#3a5a2a"]];
    const cloth = tex(1280, 256, (g) => {
      pal.forEach((p, q) => {
        g.fillStyle = p[0]!;
        g.fillRect(q * 256, 0, 256, 256);
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 6; j++) {
            const x = q * 256 + 14 + i * 38;
            const y = 14 + j * 38;
            g.fillStyle = p[1]!;
            g.fillRect(x, y, 37, 37);
            g.fillStyle = p[(i + j) % 2 ? 0 : 2]!;
            g.beginPath();
            if (q === 0) for (let k = 0; k < 8; k++) g.lineTo(x + 18 + Math.cos((k * Math.PI) / 4) * (k % 2 ? 7 : 17), y + 18 + Math.sin((k * Math.PI) / 4) * (k % 2 ? 7 : 17));
            else if (q === 1) [[0, 0], [37, 0], [0, 37], [37, 37]].forEach(([a, b]) => g.lineTo(x + a!, y + b!));
            else if (q === 2) g.arc(x + 18, y + 18, 15, 0, TAU);
            else if (q === 3) [[18, 0], [37, 18], [18, 37], [0, 18]].forEach(([a, b]) => g.lineTo(x + a!, y + b!));
            else [[0, 12], [12, 12], [12, 0], [25, 0], [25, 12], [37, 12], [37, 25], [25, 25], [25, 37], [12, 37], [12, 25], [0, 25]].forEach(([a, b]) => g.lineTo(x + a!, y + b!));
            g.fill();
          }
      });
    }, { repeat: false });
    const quilt = new THREE.MeshStandardMaterial({ map: cloth, roughness: 1 });
    const hang = (q: number, x: number, z: number, yaw: number) => {
      const g = new THREE.PlaneGeometry(3.4, 3.4);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) uv.setX(i, (q + uv.getX(i)) / 5);
      ctx.solid.add(g, quilt, x, Y0 + 2.6, z, yaw);
      ctx.solid.box(3.7, 0.08, 0.08, x, Y0 + 4.36, z, MAT.wood(), yaw);
      const r = new Frame(ctx, x, z, yaw);
      r.add(new THREE.CircleGeometry(0.2, 14), q < 1 ? std(0x2a5ad8, 0.6) : std(0xd8322a, 0.6), 1.35, Y0 + 1.25, 0.05, ctx.flat);
      r.box(0.09, 0.4, 0.02, 1.3, Y0 + 0.98, 0.04, q < 1 ? std(0x2a5ad8, 0.6) : std(0xd8322a, 0.6), ctx.flat);
    };
    for (let i = 0; i < 6; i++) hang(i % 5, 125 + i * 6, z1 - 0.3, YAW.north);
    for (let i = 0; i < 4; i++) {
      hang((i + 2) % 5, x0 + 0.3, 902 + i * 5.4, YAW.east);
      hang((i + 4) % 5, x1 - 0.3, 902 + i * 5.4, YAW.west);
    }
    // The pie table.
    const table = (x: number, z: number, w: number) => {
      ctx.solid.box(w, 0.06, 1.3, x, Y0 + 0.86, z, std(0xf4f1ea, 0.8));
      ctx.solid.box(w - 0.06, 0.8, 1.24, x, Y0 + 0.44, z, std(0xc0262a, 0.9));
      solidBox(x - w / 2, x + w / 2, z - 0.66, z + 0.66);
    };
    table(131, 908, 7);
    for (let i = 0; i < 12; i++) {
      const px = 128 + (i % 6) * 1.18;
      const pz = 907.7 + Math.floor(i / 6) * 0.62;
      ctx.solid.cyl(0.25, 0.19, 0.09, px, Y0 + 0.94, pz, MAT.chrome(), 16);
      ctx.solid.cyl(0.24, 0.24, 0.05, px, Y0 + 1, pz, std([0xc8842e, 0xe0a848, 0x7a2a3a][i % 3]!, 0.8), 16);
      for (let k = -1; k <= 1; k++) ctx.solid.box(0.44, 0.02, 0.04, px, Y0 + 1.03, pz + k * 0.12, std(0xd89a4a, 0.8), k);
    }
    spots.pies = { x: 131, z: 906.6 };
    // The jars: jams, pickles, honey, on a stepped shelf.
    table(131, 917, 7);
    for (let r = 0; r < 3; r++) {
      ctx.solid.box(6.6, 0.24 * (r + 1), 0.36, 131, Y0 + 0.9 + 0.12 * (r + 1), 916.7 + r * 0.38, MAT.wood());
      for (let i = 0; i < 14; i++) {
        ctx.solid.cyl(0.12, 0.12, 0.27, 128 + i * 0.46, Y0 + 1.03 + 0.24 * (r + 1), 916.7 + r * 0.38, std([0xc0262a, 0x3a7a2a, 0xe0a020, 0x5a1a4a][(i + r) % 4]!, 0.15), 10);
        ctx.solid.cyl(0.125, 0.125, 0.05, 128 + i * 0.46, Y0 + 1.19 + 0.24 * (r + 1), 916.7 + r * 0.38, MAT.gold(), 10);
      }
    }
    // The pumpkin.
    const PX = 149;
    const PZ = 911;
    ctx.solid.box(4.6, 0.5, 4.6, PX, Y0 + 0.25, PZ, MAT.wood());
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      ctx.solid.add(new THREE.SphereGeometry(0.95, 14, 10).scale(0.75, 0.92, 1.05), std(0xe0721e, 0.7), PX + Math.sin(a) * 0.75, Y0 + 1.3, PZ + Math.cos(a) * 0.75, a);
    }
    ctx.solid.cyl(0.1, 0.18, 0.6, PX, Y0 + 2.3, PZ, std(0x5a6a2a, 0.9), 8);
    ctx.flat.wall(3, 0.8, PX, Y0 + 0.5, PZ - 2.36, sign("1,176 POUNDS", "#ffffff", "#2a5ad8", { sub: "BLUE RIBBON", w: 384, h: 100 }), YAW.north);
    solidBox(PX - 2.3, PX + 2.3, PZ - 2.3, PZ + 2.3);
    spots.pumpkin = { x: PX, z: PZ - 3.3 };
    spots.quilts = { x: 140, z: 921 };
    spots.jars = { x: 131, z: 915.6 };
    for (const [x, z, fx, fz] of [[126, 921.5, 126, 924], [135, 921.3, 135, 924], [144, 921.6, 144, 924], [122.4, 906, 120, 906], [129, 906.2, 129, 908], [133, 906.1, 133, 908], [146, 907.4, 149, 911], [152, 907.6, 149, 911], [157.6, 912, 160, 912]] as const) crew(x, z, fx, fz, "watch");
    for (const x of [130, 140, 150]) ctx.lamps.push({ x, y: Y0 + 4.6, z: cz, color: 0xffe6c0 });
  }

  // ---- Two little coasters: the Dragon Wagon and the Little Dipper.
  const mini = (id: string, name: string, about: string, x: number, tall: number, colour: number, rail: number, sub: string, neonCol: string, head: (p: Part) => void) => {
    const half = 15.5;
    const mid = 912;
    // A lopsided figure with a hill down each long side.
    const pts: Pt[] = [
      [x + 4, 1, mid - 11], [x - 4, 1, mid - 11], [x - 10, 1.6, mid - 9.6], [x - 13.6, tall * 0.55, mid - 4], [x - 13.6, tall, mid + 3], [x - 10, tall, mid + 10],
      [x - 3, tall * 0.45, mid + 12], [x + 4, tall * 0.68, mid + 11.6], [x + 10.6, tall * 0.3, mid + 9.4], [x + 13.6, 1.3, mid + 3.6], [x + 11, 1.7, mid - 2],
      [x + 5, tall * 0.45, mid - 2.4], [x, tall * 0.25, mid + 2.6], [x - 5.4, 1.5, mid + 1.6], [x - 6.4, 1.4, mid - 4], [x - 1, 1.9, mid - 6], [x + 6, 1.3, mid - 6.2], [x + 11.4, 1.1, mid - 8.2], [x + 9.6, 1, mid - 10.8],
    ];
    const { curve, len } = line(pts);
    const bank = banking(curve, len, 400);
    const car = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const p = new Part();
      p.box(1.1, 0.16, 1.5, 0x20242a, 0, 0.24, 0);
      for (const s of [-1, 1]) p.box(0.1, 0.5, 1.5, colour, s * 0.55, 0.5, 0);
      p.box(1.1, 0.8, 0.12, colour, 0, 0.66, -0.72).box(1.1, 0.44, 0.12, colour, 0, 0.48, 0.72);
      p.bar(0.04, 0xd8dce0, [-0.5, 0.82, 0.2], [0.5, 0.82, 0.2]);
      if (!i) head(p);
      else p.rider(i * 4 + x, 0.02, 0.55, -0.3, 0);
      p.into(g);
      car.add(g);
    }
    group.add(car);
    const track: Track = { curve, len, lift: [0, 0.3], station: 0, car, bank };
    let hi = 0;
    for (let i = 0; i < 200; i++) if (curve.getPointAt(i / 200).y > curve.getPointAt(hi).y && i < 100) hi = i / 200;
    track.lift[1] = hi + 0.012;
    rails(curve, 0.42, 260, std(rail, 0.45, 0.3), group, bank);
    const post = std(0xf4f1ea, 0.5);
    for (let s = 0; s < len; s += 2.6) {
      const u = s / len;
      curve.getPointAt(u, _p);
      curve.getTangentAt(u, _t);
      const n = Math.hypot(_t.x, _t.z) || 1;
      const h = _p.y - Y0 - 0.06;
      for (const k of [-0.42, 0.42]) ctx.solid.box(0.1, h, 0.1, _p.x + (_t.z / n) * k, Y0 + h / 2, _p.z - (_t.x / n) * k, post);
      ctx.solid.box(1, 0.08, 0.1, _p.x, Y0 + h, _p.z, post, Math.atan2(_t.x, _t.z));
    }
    pen(x, B0, half, 928.6);
    const spot = backGate(x, name, neonCol, sub, 7);
    const run = runner(track, 1.8, (s, v, dt) => roll(track, s, v, dt, 3, 0.004, 3.4, 0.93), 8);
    rides.push({
      id, name, about, price: 2, x, z: mid, spot, off: Math.PI, seconds: 999, wild: 0.25,
      opening: "Front seat!", lines: [[7, "Click, click, click..."], [14, "WHEEEE!"]],
      eye: eyeAt(car.children[0]!, 0, 1.42, -0.4, 0), view: { x: x + 3, y: 5, z: 886 }, pace: () => run.me.v,
      start: run.start, step: run.step, idle: run.idle, over: () => run.me.done,
    });
  };
  mini("wagon", "Dragon Wagon", "The one every kid in Memphis rode first.", 180, 3.9, 0x2f9a4a, 0xffd23a, "KIDDIE COASTER", "#39ff14", (p) => {
    p.ball(0.52, 0x2f9a4a, 0, 1, 1.25, 14).box(0.7, 0.34, 0.7, 0x2f9a4a, 0, 0.86, 1.75).box(0.6, 0.1, 0.62, 0xc0262a, 0, 0.66, 1.72);
    for (const s of [-1, 1]) p.bulb(0xffe04a, s * 0.26, 1.34, 1.55, 0.13).add(new THREE.ConeGeometry(0.1, 0.5, 6), 0xffd23a, s * 0.24, 1.6, 1.1, 0, -0.5);
  });
  mini("dipper", "Little Dipper", "A Pippin for people under four feet.", 224, 4.6, 0x2a6cd8, 0xf4f1ea, "KIDDIE COASTER", "#5ac8ff", (p) => {
    p.add(new THREE.SphereGeometry(0.55, 14, 8, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), 0x2a6cd8, 0, 0.52, 0.76);
    p.light(new THREE.OctahedronGeometry(0.22), 0xffe04a, 0, 0.62, 1.34);
  });

  // ---- Casey's Cannonball: the little train, right the way round the back of the park.
  {
    const { curve, len } = line(loopAt(-38, 247, 884, 931.4, 9, 0.05));
    const bed = std(0x6a5c50, 1);
    ctx.ground.add(ribbon((u, out) => curve.getPointAt(u % 1, out), 380, 0.85, 0.02), bed);
    const track: Track = { curve, len, lift: [0, 0], station: 0, car: new THREE.Group() };
    for (const s of [-0.36, 0.36]) ctx.ground.add(ribbon((u, out) => curve.getPointAt(u % 1, out), 380, 0.05, 0.07, s), std(0x9aa0a6, 0.3, 0.7));
    const ties = Math.floor(len / 1.1);
    const tie = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.05, 0.22), MAT.wood(), ties);
    const o = new THREE.Object3D();
    for (let i = 0; i < ties; i++) {
      curve.getPointAt(i / ties, o.position);
      curve.getTangentAt(i / ties, _t);
      o.position.y += 0.02;
      o.rotation.y = Math.atan2(_t.x, _t.z);
      o.updateMatrix();
      tie.setMatrixAt(i, o.matrix);
    }
    group.add(tie);
    // The engine, the tender and three open coaches.
    const cars: THREE.Group[] = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const p = new Part();
      if (i === 0) {
        p.cyl(0.42, 0.42, 1.7, 0x20242a, 0, 0.92, 0.55, 18, Math.PI / 2);
        p.cyl(0.44, 0.44, 0.12, 0xd8b050, 0, 0.92, 1.42, 18, Math.PI / 2);
        p.cyl(0.2, 0.11, 0.6, 0x20242a, 0, 1.6, 1.05, 14).cyl(0.13, 0.13, 0.24, 0xd8b050, 0, 1.42, 0.45, 12);
        p.box(1.1, 1.1, 0.8, 0xc0262a, 0, 1.05, -0.7).box(1.3, 0.1, 1.2, 0x20242a, 0, 2.2, -0.7);
        for (const s of [-0.5, 0.5]) for (const z of [-0.35, -1.05]) p.box(0.07, 0.62, 0.07, 0xc0262a, s, 1.9, z);
        for (const s of [-1, 1]) for (const z of [-0.75, 0, 0.75]) p.add(new THREE.TorusGeometry(0.27, 0.06, 6, 16), 0xc0262a, s * 0.45, 0.36, z, Math.PI / 2);
        p.add(new THREE.ConeGeometry(0.6, 0.7, 4, 1), 0xd8b050, 0, 0.36, 1.7, Math.PI / 4);
        p.bulb(0xfff0b0, 0, 1.44, 1.46, 0.17);
        p.rider(3, 0, 1.12, -0.75, 0, false);
      } else if (i === 1) p.box(1.05, 0.75, 1.5, 0x20242a, 0, 0.75, 0).box(0.9, 0.2, 1.3, 0x101012, 0, 1.18, 0).box(1.08, 0.1, 1.52, 0xd8b050, 0, 0.5, 0);
      else {
        const c = [0xffc93a, 0x2a6cd8, 0x2f9a4a][i - 2]!;
        p.box(1.3, 0.16, 2.8, 0x4a2f1c, 0, 0.5, 0);
        for (const s of [-1, 1]) p.box(0.08, 0.42, 2.8, c, s * 0.63, 0.78, 0);
        for (const z of [-1.3, 1.3]) for (const s of [-0.6, 0.6]) p.box(0.06, 1.5, 0.06, 0xf4f1ea, s, 1.6, z);
        p.box(1.5, 0.08, 3.1, c, 0, 2.38, 0);
        for (const z of [-0.9, 0.1]) p.box(1.15, 0.12, 0.42, 0x7a4a26, 0, 0.82, z).box(1.15, 0.5, 0.08, 0x7a4a26, 0, 1.08, z - 0.22);
        for (const z of [-0.9, 0.1]) for (const s of [-0.3, 0.3]) if (!(i === 2 && z > 0 && s < 0)) p.rider(i * 5 + (s > 0 ? 1 : 0) + (z > 0 ? 2 : 0), s, 0.9, z, 0, false);
      }
      if (i) for (const s of [-1, 1]) for (const z of [-0.7, 0.7]) p.add(new THREE.TorusGeometry(0.2, 0.06, 6, 14), 0x20242a, s * 0.45, 0.3, z, Math.PI / 2);
      p.into(g);
      track.car.add(g);
      cars.push(g);
    }
    group.add(track.car);
    const puffs = Array.from({ length: 7 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe8e8e8, transparent: true, opacity: 0.4, depthWrite: false }));
      m.userData.t = i / 7;
      group.add(m);
      return m;
    });
    const steam = (dt: number, v: number) => {
      for (const m of puffs) {
        m.userData.t += dt * (0.3 + v * 0.06);
        if (m.userData.t > 1) {
          m.userData.t -= 1;
          cars[0]!.localToWorld(_p.set(0, 1.95, 1.05));
          m.position.copy(_p);
        }
        const k = m.userData.t as number;
        m.position.y += dt * (1.3 - k * 0.8);
        m.scale.setScalar(0.4 + k * 2.4);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - k) * Math.min(1, v);
      }
    };
    const gaps = [0, 2.35, 5, 8.3, 11.6];
    let s = 0;
    let v = 0;
    let rest = 6;
    let done = false;
    const place = () => {
      cars.forEach((c, i) => {
        const u = ((((s - gaps[i]!) / len) % 1) + 1) % 1;
        curve.getPointAt(u, c.position);
        curve.getTangentAt(u, _t);
        c.rotation.y = Math.atan2(_t.x, _t.z);
      });
    };
    place();
    // The depot, where the midway meets the back road.
    const DX = 104.5;
    ctx.solid.box(9, 0.3, 2.4, DX, Y0 + 0.15, 886.4, MAT.wood());
    for (const px of [-4, 4]) ctx.solid.box(0.18, 3, 0.18, DX + px, Y0 + 1.5, 887.2, white);
    ctx.solid.add(new THREE.BoxGeometry(9.6, 0.14, 3.2), red, DX, Y0 + 3.1, 886.6, 0, -0.14);
    ctx.flat.wall(8.4, 0.8, DX, Y0 + 2.6, 887.32, sign("CASEY'S CANNONBALL", "#ffd23a", "#1a2a5a", { sub: "ALL ABOARD", w: 640, h: 72 }), YAW.south);
    solidBox(DX - 4.1, DX - 3.9, 887, 887.4);
    solidBox(DX + 3.9, DX + 4.1, 887, 887.4);
    const go = (dt: number) => {
      const left = len - s;
      v += ((left < 22 ? Math.max(0.8, left * 0.28) : 7) - v) * Math.min(1, dt * 0.6);
      s += v * dt;
      if (s >= len) {
        s = 0;
        done = true;
      }
      place();
      steam(dt, v);
    };
    crew(DX - 2, 888.4, DX, 884, "watch");
    crew(DX + 2, 888.6, DX, 884, "watch");
    rides.push({
      id: "casey", name: "Casey's Cannonball", about: "Named for Casey Jones, who took his engine out of Memphis one night in 1900.", price: 2, x: DX, z: 884, spot: { x: DX, z: 888.6 }, off: 0, seconds: 999, wild: 0,
      opening: "All aboard!", lines: [[10, "There's the coasters."], [28, "Round behind the haunted house."], [55, "The Turnpike's on your side."]],
      eye: eyeAt(cars[2]!, -0.3, 1.98, 0.15, 0), view: { x: DX, y: 5, z: 896 }, pace: () => v,
      start() {
        s = 0;
        v = 0;
        done = false;
      },
      step: go,
      over: () => done,
      idle(dt) {
        if (done) {
          done = false;
          rest = 14;
          v = 0;
        }
        if (rest > 0) {
          rest -= dt;
          steam(dt, 0);
        } else go(dt);
      },
    });
  }

  // ---- The sky ride: chairs on a wire, the length of the promenade.
  {
    const xa = -112;
    const xb = 237;
    const Z = 843;
    const H = 8.6;
    const R = 1.7;
    const span = xb - xa;
    const len = span * 2 + TAU * R;
    const at = (s: number, out: THREE.Vector3) => {
      let k = ((s % len) + len) % len;
      const dip = (x: number) => -Math.abs(Math.sin(((x - xa) / span) * Math.PI * 7)) * 0.55;
      if (k < span) return out.set(xa + k, H + dip(xa + k), Z + R);
      k -= span;
      if (k < Math.PI * R) return out.set(xb + Math.sin(k / R) * R, H, Z + Math.cos(k / R) * R);
      k -= Math.PI * R;
      if (k < span) return out.set(xb - k, H + dip(xb - k), Z - R);
      k -= span;
      return out.set(xa - Math.sin(k / R) * R, H, Z - Math.cos(k / R) * R);
    };
    const wire = new THREE.CatmullRomCurve3(Array.from({ length: 200 }, (_, i) => at((i / 200) * len, new THREE.Vector3())), true);
    ctx.solid.add(new THREE.TubeGeometry(wire, 400, 0.035, 4, true), MAT.black(), 0, Y0, 0);
    for (let i = 0; i <= 7; i++) {
      const x = xa + (span * i) / 7;
      const end = i === 0 || i === 7;
      ctx.solid.cyl(0.2, 0.3, H + 0.2, x, Y0 + H / 2, Z, white, 12);
      ctx.solid.box(0.24, 0.24, R * 2 + 0.6, x, Y0 + H + 0.1, Z, blue);
      if (end) ctx.solid.cyl(R, R, 0.2, x, Y0 + H + 0.06, Z, red, 26);
      addSolid(ctx, x - 0.3, x + 0.3, Z - 0.3, Z + 0.3);
    }
    // A platform at each end, with a stair up.
    for (const [x, s] of [[xa, 1], [xb, -1]] as const) {
      ctx.solid.box(6, 0.3, 7, x, Y0 + H - 2.6, Z, white);
      for (const a of [-2.7, 2.7]) for (const b of [-3.2, 3.2]) ctx.solid.box(0.24, H - 2.6, 0.24, x + a, Y0 + (H - 2.6) / 2, Z + b, blue);
      for (let i = 0; i < 12; i++) ctx.solid.box(0.55, 0.14, 1.8, x + s * (3.2 + i * 0.52), Y0 + H - 2.9 - i * 0.49, Z + 2, white);
      ctx.flat.wall(6.4, 1.1, x, Y0 + 4.2, Z + 3.6, neon(ctx, "SKY RIDE", "#5ae0ff", { sub: "ACROSS THE PARK", w: 512, h: 88 }), YAW.south);
      solidBox(x - 3, x + 3, Z - 3.4, Z + 3.2);
    }
    const n = 22;
    const body = new THREE.Group();
    const p = new Part();
    p.bar(0.04, 0x20242a, [0, 0, 0], [0, -1.5, -0.3]).box(1.5, 0.08, 0.5, 0xffd23a, 0, -2.05, 0.02).box(1.5, 0.6, 0.07, 0xffd23a, 0, -1.7, -0.24);
    p.bar(0.03, 0x20242a, [-0.75, -1.5, -0.28], [0.75, -1.5, -0.28]).bar(0.03, 0xd8dce0, [-0.72, -1.6, 0.32], [0.72, -1.6, 0.32]);
    for (const s of [-0.74, 0.74]) p.bar(0.03, 0x20242a, [s, -1.5, -0.28], [s, -2.05, 0.26]);
    p.into(body);
    const chair = new THREE.InstancedMesh((body.children[0] as THREE.Mesh).geometry, (body.children[0] as THREE.Mesh).material, n);
    chair.frustumCulled = false;
    chair.castShadow = true;
    group.add(chair);
    const folk = new THREE.Group();
    new Part().rider(5, 0.36, -2, 0, 0, false).rider(12, -0.36, -2, 0, 0, false).legs(5, 0.36, -2, 0).legs(12, -0.36, -2, 0).into(folk);
    const pairs = folk.children.map((c) => {
      const m = new THREE.InstancedMesh((c as THREE.Mesh).geometry, (c as THREE.Mesh).material, n);
      m.frustumCulled = false;
      group.add(m);
      return m;
    });
    const o = new THREE.Object3D();
    let run = 0;
    const mine = new THREE.Object3D();
    group.add(mine);
    const eye = eyeAt(mine, 0, -1.05, 0.05, 0);
    // Which chair is his, and which way along he is going.
    let seat = 0;
    let rode = 0;
    const place = () => {
      for (let i = 0; i < n; i++) {
        const s = run + (i * len) / n;
        at(s, o.position);
        at(s + 0.4, _p);
        o.rotation.set(0, Math.atan2(_p.x - o.position.x, _p.z - o.position.z), 0);
        o.position.y += Y0;
        o.updateMatrix();
        chair.setMatrixAt(i, o.matrix);
        if (i === seat) {
          mine.position.copy(o.position);
          mine.rotation.copy(o.rotation);
        }
        o.scale.setScalar((i * 7) % 5 < 3 && !(liberty.held === "sky" && i === seat) ? 1 : 0.0001);
        o.updateMatrix();
        for (const m of pairs) m.setMatrixAt(i, o.matrix);
        o.scale.setScalar(1);
      }
      chair.instanceMatrix.needsUpdate = true;
      for (const m of pairs) m.instanceMatrix.needsUpdate = true;
    };
    const both = (id: string, x: number, s0: number, name: string) =>
      rides.push({
        id, name: "Sky Ride", about: "The best seat in the park, over the top of all of it.", price: 2, x, z: Z, spot: { x, z: 847.4 }, off: 0, seconds: 999, wild: 0,
        opening: name, lines: [[8, "Feet dangling."], [24, "You can see the Pippin from here."], [48, "Nearly over."]],
        eye, view: { x: x + (x < 0 ? 10 : -10), y: 3, z: 858 }, pace: () => 4.2,
        start() {
          // The next chair round.
          run = 0;
          seat = 0;
          run = s0;
          rode = 0;
          place();
        },
        step(dt) {
          run += dt * 4.2;
          rode += dt * 4.2;
          place();
        },
        over: () => rode >= span - 2,
        idle(dt) {
          if (x > 0) return;
          run += dt * 2.2;
          place();
        },
      });
    both("sky", xa, 1, "Sit back as it comes round.");
    both("sky2", xb, span + Math.PI * R + 1, "And back the other way.");
    queueMicrotask(place);
  }

  // ================================================================ the front of the promenade
  const stalls: Stall[] = [];
  const stall = (id: StallId, x: number, name: string, color: string, c1: string, c2: string) => {
    const b = booth(ctx, x, 838.6, YAW.south, name, color, c1, c2);
    stalls.push({ id, x, z: 838.6, yaw: YAW.south, stand: b.front });
    crew(b.keeper.x + 2.2, b.keeper.z, b.keeper.x + 2.2, b.front.z + 2, "serve");
    crew(b.front.x - 2.1, b.front.z + 0.4, b.front.x, b.keeper.z, "play");
    return b;
  };
  // The three that were already standing on the midway can be played now as well.
  const M = FAIR.midway;
  for (const [id, z] of [["darts", 700], ["rings", 742], ["ducks", 758]] as const) stalls.push({ id, x: M.maxX + 3, z, yaw: YAW.west, stand: { x: M.maxX + 0.6, z } });
  stall("bottles", -44, "Milk Bottles", "#ffd23a", "#d8322a", "#f4f1ea");
  stall("water", -34, "Water Race", "#5ae0ff", "#2a6cd8", "#f4f1ea");
  stall("gallery", -24, "Shooting Gallery", "#ff8a3a", "#7a3a1a", "#f0d9a0");
  // Prizes on the back wall: bears, ducks, stars.
  const bears = new Part();
  for (const x of [-44, -34, -24])
    for (let i = 0; i < 9; i++) {
      // The top milk bottle stands in front of the middle one.
      if (x === -44 && i === 4) continue;
      const c = [0xff7ab0, 0x7ac8ff, 0xffd23a, 0xa87af0, 0x8ae07a][(i - x) % 5]!;
      const px = x - 2.5 + (i % 9) * 0.62;
      bears.ball(0.17, c, px, Y0 + 2.45, 837.5, 8).ball(0.12, c, px, Y0 + 2.7, 837.52, 8);
      for (const s of [-1, 1]) bears.ball(0.045, c, px + s * 0.08, Y0 + 2.8, 837.52, 5);
    }
  bears.into(group, false);
  for (const f of LIBERTY_FOOD) {
    const c = { corn: "#ffd23a", oreo: "#d8d0ff", nachos: "#ff8a3a", snow: "#5ae0ff", pickle: "#7ae04a", kettle: "#ffe08a", chop: "#ff6a4a", custard: "#ffd8e8" }[f.id];
    const b = booth(ctx, f.x, 838.6, YAW.south, f.name, c, "#c0262a", "#f4f1ea");
    spots[`food-${f.id}`] = b.front;
    crew(b.keeper.x, b.keeper.z, b.front.x, b.front.z + 2, "serve");
    crew(b.front.x + 1.8, b.front.z + 0.8, b.keeper.x, b.keeper.z, "eat");
    ctx.flat.wall(1.5, 0.5, f.x - 2, Y0 + 0.62, 839.92, sign(`$${f.price}`, "#ffffff", "#c0262a", { w: 128, h: 44 }), YAW.south);
  }

  // The fortune teller's tent.
  {
    const x = -10;
    const z = 838;
    for (let i = 0; i < 8; i++) if (i !== 2) ctx.solid.add(new THREE.CylinderGeometry(2.4, 2.8, 2.6, 8, 1, true, (i / 8) * TAU - Math.PI / 8 - Math.PI / 2, TAU / 8), std(i % 2 ? 0x5a2a8a : 0x2a1a5a, 0.9), x, Y0 + 1.3, z);
    ctx.solid.add(new THREE.ConeGeometry(3, 2.4, 8), std(0x7a3ab0, 0.9), x, Y0 + 3.8, z);
    ctx.solid.add(new THREE.SphereGeometry(0.3, 18, 14), emissiveMat(ctx, 0x9a7aff, 1, 2.4), x, Y0 + 1.25, z + 1.6);
    ctx.solid.cyl(0.7, 0.8, 0.9, x, Y0 + 0.45, z + 1.6, std(0x8a1a4a, 0.9), 16);
    ctx.flat.wall(4.4, 0.8, x, Y0 + 3.1, z + 3, neon(ctx, "MADAME ROSE", "#d88aff", { sub: "SEES ALL", w: 512, h: 92 }), YAW.south);
    solidBox(x - 2.4, x + 2.4, z - 2.4, z + 2.3);
    spots.fortune = { x, z: z + 3.8 };
    crew(x, z + 0.6, x, z + 6, "serve");
  }
  // The photo booth.
  {
    const x = 0;
    const f = new Frame(ctx, x, 838.6, YAW.south);
    f.box(3.4, 2.5, 1.7, 0, Y0 + 1.25, 0, std(0xf0e6d2, 0.6));
    f.box(1.4, 1.7, 0.1, -0.7, Y0 + 1.3, 0.86, std(0xa01a2a, 0.95));
    f.wall(1.1, 1.7, 1, Y0 + 1.35, 0.87, new THREE.MeshBasicMaterial({ map: tex(110, 170, (g, w, h) => {
      g.fillStyle = "#101014";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ["#d8a878", "#a8c8e0", "#e0c878", "#c8a0d0"][i]!;
        g.fillRect(12, 6 + i * 41, w - 24, 36);
        g.fillStyle = "#2a1a14";
        g.beginPath();
        g.arc(w / 2 - 14 + i * 9, 22 + i * 41, 9, 0, TAU);
        g.fill();
        g.fillRect(w / 2 - 26 + i * 9, 32 + i * 41, 24, 10);
      }
    }, { repeat: false }) }), ctx.flat);
    f.wall(3.2, 0.7, 0, Y0 + 2.9, 0.6, neon(ctx, "PHOTO BOOTH", "#ff5ad1", { w: 448, h: 98 }), ctx.flat);
    f.solid(-1.7, 1.7, -0.85, 0.9);
    spots.photos = { x: x - 0.7, z: 841 };
  }
  // The Guesser, on his box with his scales.
  {
    const x = 9;
    ctx.solid.box(3, 0.4, 2, x, Y0 + 0.2, 838, red);
    ctx.solid.add(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 26), white, x + 1.1, Y0 + 2.5, 837.6, 0, Math.PI / 2);
    ctx.solid.box(0.24, 2.2, 0.24, x + 1.1, Y0 + 1.3, 837.5, blue);
    ctx.flat.add(new THREE.CircleGeometry(0.68, 26), sign("?", "#c0262a", "#fff6de", { w: 128, h: 128 }), x + 1.1, Y0 + 2.5, 837.72);
    ctx.flat.wall(4.4, 1, x, Y0 + 3.9, 837.6, neon(ctx, "THE GUESSER", "#ffd23a", { sub: "FOOL HIM · WIN TICKETS", w: 512, h: 116 }), YAW.south);
    for (const s of [-2, 2]) ctx.solid.box(0.12, 4.4, 0.12, x + s, Y0 + 2.2, 837.5, white);
    solidBox(x - 1.7, x + 1.9, 836.9, 839.1);
    spots.guesser = { x, z: 840.4 };
    stops.push({ x: x - 0.4, z: 838.2, fx: x, fz: 844, act: "serve", lift: 0.4 });
    crew(x - 2.4, 841.6, x, 838, "watch");
  }
  // Tickets and wristbands.
  {
    const x = 26;
    const f = new Frame(ctx, x, 838.4, YAW.south);
    f.box(5, 3, 2.6, 0, Y0 + 1.5, 0, white);
    for (let i = 0; i < 9; i++) f.box(0.28, 3.02, 2.64, -2.36 + i * 0.59, Y0 + 1.5, 0, i % 2 ? red : white);
    f.box(3.6, 1.1, 0.1, 0, Y0 + 1.7, 1.3, emissiveMat(ctx, 0xffe0a0, 0.6, 1.4));
    f.box(4.2, 0.12, 0.6, 0, Y0 + 1.08, 1.5, MAT.wood());
    f.add(new THREE.ConeGeometry(4.2, 1.6, 4), blue, 0, Y0 + 3.8, 0, ctx.solid, Math.PI / 4);
    f.wall(4.8, 0.86, 0, Y0 + 2.74, 1.36, neon(ctx, "WRISTBANDS", "#39ff14", { sub: "RIDE ALL DAY · $20", w: 560, h: 100 }), ctx.flat);
    f.solid(-2.6, 2.6, -1.4, 1.8);
    spots.wristband = { x, z: 841.4 };
    crew(x + 2.4, 842.6, x, 838, "watch");
  }
  // The balloon man, by the arch.
  const bunch = new THREE.Group();
  {
    const p = new Part();
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = 0.2 + (i % 5) * 0.17;
      const y = 2.9 + (i % 4) * 0.36;
      p.add(new THREE.SphereGeometry(0.24, 12, 9).scale(1, 1.18, 1), cols[i % 6]!, Math.cos(a) * r, y, Math.sin(a) * r);
      p.bar(0.006, 0xf4f1ea, [0, 1.3, 0], [Math.cos(a) * r, y - 0.27, Math.sin(a) * r], 3);
    }
    p.into(bunch);
    bunch.position.set(76.4, Y0, 841.3);
    group.add(bunch);
    crew(76, 841, 72, 848, "serve");
    spots.balloons = { x: 75.4, z: 842.8 };
  }
  // The stand to watch the parade from.
  {
    const x = 116;
    for (let r = 0; r < 4; r++) {
      ctx.solid.box(18, 0.1, 0.8, x, Y0 + 0.5 + r * 0.42, 841.4 - r * 0.95, MAT.wood());
      ctx.solid.box(18, 0.08, 0.5, x, Y0 + 0.2 + r * 0.42, 842 - r * 0.95, steel);
      for (let i = 0; i < 5; i++) ctx.solid.box(0.1, 0.5 + r * 0.42, 0.1, x - 8.6 + i * 4.3, Y0 + (0.5 + r * 0.42) / 2, 841.4 - r * 0.95, steel);
    }
    solidBox(x - 9, x + 9, 838, 841.9);
    const crowd = new Part();
    for (let i = 0; i < 26; i++) if (i % 6) crowd.rider(i, x - 8.2 + (i % 13) * 1.36, Y0 + 0.6 + Math.floor(i / 13) * 0.84 + 0.42, 841 - Math.floor(i / 13) * 1.9 - 0.95, 0);
    crowd.into(group);
    ctx.flat.wall(7, 0.8, x, Y0 + 3.5, 838.2, neon(ctx, "PARADE TODAY", "#ff5a5a", { w: 640, h: 74 }), YAW.south);
    for (const s of [-3.6, 3.6]) ctx.solid.box(0.12, 4, 0.12, x + s, Y0 + 2, 838.1, white);
    spots.parade = { x, z: 843.6 };
  }
  // First aid and the restrooms.
  for (const [x, w, text, col, bg] of [[138, 6, "FIRST AID", "#ffffff", "#c0262a"], [152, 10, "RESTROOMS", "#ffffff", "#1f4a8a"]] as const) {
    const f = new Frame(ctx, x, 837.6, YAW.south);
    f.box(w, 3.4, 5, 0, Y0 + 1.7, 0, std(0xe6dcc8, 0.85));
    f.box(w + 0.8, 0.2, 5.8, 0, Y0 + 3.5, 0, std(0x3a4a5a, 0.8));
    for (const s of w > 7 ? [-2.6, 2.6] : [0]) f.box(1.2, 2.3, 0.1, s, Y0 + 1.15, 2.52, std(0x2a3a4a, 0.7));
    f.wall(w - 2, 0.62, 0, Y0 + 2.9, 2.54, sign(text, col, bg, { w: 384, h: 60 }), ctx.flat);
    if (w > 7) for (const [s, t] of [[-4.2, "MEN"], [4.2, "WOMEN"]] as const) f.wall(1.1, 0.34, s, Y0 + 1.8, 2.54, sign(t, "#ffffff", "#1f4a8a", { w: 128, h: 40 }), ctx.flat);
    else for (const [bw, bh] of [[1, 0.34], [0.34, 1]] as const) f.box(bw, bh, 0.06, -1.9, Y0 + 1.7, 2.54, red, ctx.flat);
    f.solid(-w / 2, w / 2, -2.5, 2.5);
    spots[w > 7 ? "washroom" : "firstaid"] = { x: x - (w > 7 ? 2.6 : 0), z: 841.2 };
  }
  // Picnic tables under the trees.
  for (let i = 0; i < 5; i++) {
    const x = 194 + i * 8;
    ctx.solid.box(2.6, 0.08, 1, x, Y0 + 0.78, 838, MAT.wood());
    for (const s of [-0.95, 0.95]) ctx.solid.box(2.6, 0.07, 0.34, x, Y0 + 0.46, 838 + s, MAT.wood());
    for (const s of [-1, 1]) ctx.solid.box(0.1, 0.78, 1.7, x + s, Y0 + 0.39, 838, MAT.wood());
    solidBox(x - 1.3, x + 1.3, 836.9, 839.1);
    crew(x - 0.6, 840, x, 838, "eat");
    if (i % 2) tree(ctx, x + 4, 836.4, 5);
  }
  for (let i = 0; i < 6; i++) if (i !== 2) tree(ctx, -120 + i * 6, 836.5, 5.5);

  // ---------------------------------------------------------------- the parade
  const floats: THREE.Group[] = [];
  let march = -1;
  const PATH = 851;
  {
    const base = (c: number, trim: number) => {
      const p = new Part().box(6.4, 0.9, 2.8, c, 0, 0.75, 0);
      for (let i = 0; i < 17; i++) for (const s of [-1, 1]) p.add(new THREE.ConeGeometry(0.22, 0.5, 5), trim, -3.2 + i * 0.4, 0.4, s * 1.44, 0, Math.PI);
      for (let i = 0; i < 12; i++) p.bulb(cols[i % 6]!, -3 + i * 0.55, 1.25, 1.42, 0.1).bulb(cols[(i + 2) % 6]!, -3 + i * 0.55, 1.25, -1.42, 0.1);
      return p;
    };
    // The bell.
    const a = base(0x2450b0, 0xf4f1ea);
    a.add(new THREE.LatheGeometry([[0, 1.9], [0.45, 1.85], [0.62, 1.2], [0.8, 0.5], [1.15, 0]].map(([r, y]) => new THREE.Vector2(r!, y!)), 22), 0xb8863a, 0, 1.5, 0);
    for (const s of [-1.5, 1.5]) a.box(0.2, 2.7, 0.3, 0x6b4a2e, s, 2.5, 0);
    a.box(3.4, 0.34, 0.44, 0x6b4a2e, 0, 3.75, 0).rider(1, -2.6, 1.3, 0.5, Math.PI / 2, true).rider(8, 2.6, 1.3, -0.5, Math.PI / 2, true);
    // The riverboat.
    const b = base(0xc0262a, 0xffd23a);
    b.box(4.8, 0.9, 1.9, 0xf4f1ea, 0.2, 1.6, 0).box(3.8, 0.8, 1.5, 0xf4f1ea, 0.2, 2.5, 0).box(4.9, 0.08, 2.1, 0xc0262a, 0.2, 2.08, 0).box(3.9, 0.08, 1.7, 0xc0262a, 0.2, 2.94, 0);
    for (const s of [-0.4, 0.4]) b.cyl(0.13, 0.13, 1.5, 0x20242a, 1.3, 3.6, s, 10).add(new THREE.ConeGeometry(0.24, 0.3, 8), 0xffd23a, 1.3, 4.4, s, 0, Math.PI);
    for (let i = 0; i < 8; i++) b.box(0.14, 1.9, 1.6, 0xc0262a, -2.8, 1.9, 0, 0, 0, (i / 8) * Math.PI);
    b.rider(14, 0.4, 2.95, 0, Math.PI / 2, true).rider(19, -0.7, 2.95, 0.2, Math.PI / 2, true);
    // The guitar.
    const c = base(0x2f9a4a, 0xf4f1ea);
    c.add(new THREE.SphereGeometry(1, 18, 12).scale(1.15, 1, 0.3), 0xd87a1e, -1, 2.5, 0).add(new THREE.SphereGeometry(0.75, 18, 12).scale(1.1, 1, 0.3), 0xd87a1e, 0.1, 3, 0);
    c.bar(0.14, 0x3a2416, [0.4, 3.15, 0], [2.7, 4.3, 0], 6).box(0.7, 0.4, 0.16, 0x3a2416, 2.9, 4.4, 0, 0, 0, 0.46).cyl(0.26, 0.26, 0.64, 0x20242a, -0.35, 2.8, 0, 16, Math.PI / 2);
    c.rider(17, 2.4, 1.3, 0.4, Math.PI / 2, true).rider(22, -2.7, 1.3, -0.3, Math.PI / 2, true);
    for (const p of [a, b, c]) {
      const g = new THREE.Group();
      p.into(g);
      g.visible = false;
      group.add(g);
      floats.push(g);
    }
  }

  // Everybody the front needs: a few by the arch, and people on the walk.
  for (let i = 0; i < 12; i++) crew(-104 + i * 29 + (i > 5 ? 6 : 0), i % 2 ? 847 : 855.6, -104 + i * 29, i % 2 ? 860 : 838, i % 3 ? "watch" : "eat");
  for (let i = 0; i < 5; i++) crew(-20 + i * 52, 888, -20 + i * 52, 898, "watch");

  ctx.rand = world;
  const seeds = rides.map((_, i) => i * 7.3);
  const liberty: Liberty = {
    group,
    rides,
    held: null,
    stalls,
    spots,
    stops,
    mirrors: maze,
    parade() {
      if (march < 0) march = 0;
    },
    parading: () => march >= 0,
    update(dt, time) {
      flag.rotation.y = Math.sin(time * 0.9) * 0.18;
      bunch.rotation.y = Math.sin(time * 0.6) * 0.2;
      bunch.rotation.z = Math.sin(time * 0.8) * 0.04;
      rides.forEach((r, i) => {
        if (liberty.held === r.id || (r.id.startsWith("sky") && liberty.held?.startsWith("sky"))) return;
        if (r.idle) return r.idle(dt, time);
        // On, off, on again: they stop to load like the real thing.
        const t = (time + seeds[i]!) % 46;
        r.step(dt, clamp(t / 5, 0, 1) * clamp((34 - t) / 5, 0, 1) * 0.8, time);
      });
      if (march >= 0) {
        march += dt * 3.4;
        floats.forEach((f, i) => {
          const x = 232 - march + i * 11;
          f.visible = x > -100 && x < 232;
          f.position.set(x, Y0 + Math.abs(Math.sin(time * 3 + i)) * 0.03, PATH);
          f.rotation.y = Math.PI;
        });
        if (march > 360) {
          march = -1;
          for (const f of floats) f.visible = false;
        }
      }
    },
  };
  return liberty;
}
