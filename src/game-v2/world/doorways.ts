import * as THREE from "three";
import { SHOP_DOORS, type ShopId } from "../play/shops";
import { damp } from "../core/util";
import { Batch } from "../gfx/batch";
import { tex } from "../gfx/tex";
import { standHeight } from "./ground";
import { Frame, MAT, YAW, emissiveMat, once, sign, std, type BuildCtx } from "./kit";
import { CINEMA_DOORS, MALL_DOOR } from "./lost";
import { FAIR, FORUM_DOOR, FUN, GARDEN, LOUNGE, MEMPHIAN, NEW_DAISY, PALACE_DOOR, PYRAMID_DOOR, RINK, SITES, STATION, TOWER_DOOR, WATERPARK, ZOO, sitePoint } from "./map";

/**
 * A way in. `x, z` is where he stands to use it; `out` is the way the door faces; `wall` how far
 * behind him the front of the building is; `side` slides the door along it.
 * `own` has a door of its own already and only needs pointing out; `free` stands on its own, with
 * no wall behind; `gate` is the way into somewhere with no roof on it. `gold` is for the places
 * where green neon would be wrong; `w, h` the size of the glass; `step` how far out the mat is laid,
 * clear of any steps; `arch` how far out the lit arch over the way in stands, for the places whose own
 * front does not say which way to go.
 */
type Way = { x: number; z: number; out: number; wall: number; side?: number; own?: boolean; free?: boolean; gate?: boolean; gold?: boolean; w?: number; h?: number; step?: number; arch?: number };

const { south, north, east, west } = YAW;
const shop = (id: ShopId, out: number, wall: number, more: Partial<Way> = {}): Way => ({ x: SHOP_DOORS[id].x, z: SHOP_DOORS[id].z, out, wall, ...more });
const cinema = (id: "appletree" | "lamar") => sitePoint(SITES[id], CINEMA_DOORS[id].lx, CINEMA_DOORS[id].lz);

/** Every door in the city he can go in by. The home and HQ doors are given their places by the city. */
export const waysIn = (a: { hqDoor: { x: number; z: number }; homeDoor: { x: number; z: number }; bowlDoor: { x: number; z: number } }): Way[] => [
  { ...a.hqDoor, out: south, wall: 1.13, own: true, arch: 3 },
  { ...a.homeDoor, out: north, wall: 0.72, own: true, arch: 3.6 },
  { ...a.bowlDoor, out: south, wall: 1.14 },
  { x: FUN.doorX, z: FUN.frontZ - 1.3, out: north, wall: 0.93 },
  { x: MEMPHIAN.x, z: MEMPHIAN.z + 1.3, out: south, wall: 1.24 },
  { x: NEW_DAISY.x - 1.3, z: NEW_DAISY.z, out: west, wall: 1.14 },
  { x: RINK.doorX, z: RINK.frontZ - 1.4, out: north, wall: 4.51 },
  { ...sitePoint(SITES.mall, MALL_DOOR.lx, MALL_DOOR.lz), out: north, wall: 0.25 },
  { ...TOWER_DOOR, out: north, wall: 1.01 },
  { ...PYRAMID_DOOR, out: west, wall: 1.04, own: true, arch: 3.4 },
  { ...PALACE_DOOR, out: north, wall: 2.45, own: true, gold: true, arch: 3.2 },
  { ...FORUM_DOOR, out: east, wall: 1.62 },
  { ...cinema("appletree"), out: south, wall: 1.36 },
  { ...cinema("lamar"), out: north, wall: 1.52 },
  shop("ikes", north, 1.34),
  shop("superd", north, 1.34),
  shop("seessels", south, 1.54),
  shop("bigstar", north, 1.75),
  shop("gibsons", south, 2.25),
  shop("fourway", south, 2.62),
  shop("arcade", east, 2.23),
  shop("cherokee", north, 1.6),
  shop("imperial", south, 1.26),
  shop("crosstown", south, 2, { free: true }),
  shop("clayborn", north, 2.39, { gold: true, w: 2.5, h: 4.9, step: 2.2, arch: 5 }),
  shop("mason", south, 2.25, { gold: true, w: 2.7, h: 3.85, step: 2.2, arch: 5 }),
  shop("museum", north, 3, { gold: true, arch: 3 }),
  shop("sun", west, 2.55),
  shop("stax", north, 2.95, { side: -0.3 }),
  shop("royal", south, 3.1, { side: 0.45 }),
  shop("peabody", east, 2.75, { gold: true }),
  shop("shoe", north, 1.4),
  shop("mendenhall", south, 1.48, { own: true, gold: true, arch: 3.4 }),
  shop("graceland", south, 6.6, { own: true, gold: true, arch: 3.4 }),
  shop("woodruff", east, 3.18, { own: true, gold: true, step: 2.4, arch: 5.2 }),
  shop("slavehaven", south, 4.98, { own: true, gold: true, arch: 3.4 }),
  { ...STATION.door, out: south, wall: 1.3 },
  { ...LOUNGE.door, out: south, wall: 1.38 },
  // The ones with a fence round them, or no walls at all.
  { x: ZOO.gate.x, z: ZOO.gate.z, out: north, wall: 0, gate: true, gold: true, arch: 3 },
  { ...FAIR.gate, out: north, wall: 0, gate: true, arch: 3 },
  { ...WATERPARK.gate, out: north, wall: 0, gate: true, arch: 3 },
  { x: GARDEN.cx, z: GARDEN.minZ, out: north, wall: 0, gate: true, gold: true, arch: 3 },
];

const GREEN = 0x39ff14;
const GOLD = 0xffc861;
const arrowGeo = () => {
  // A fat arrow pointing down, a hand thick, that reads from every side as it turns.
  const s = new THREE.Shape();
  s.moveTo(0, -0.62);
  s.lineTo(0.56, 0.02);
  s.lineTo(0.23, 0.02);
  s.lineTo(0.23, 0.6);
  s.lineTo(-0.23, 0.6);
  s.lineTo(-0.23, 0.02);
  s.lineTo(-0.56, 0.02);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }).translate(0, 0, -0.08);
};

/** The way in, made plain: a lit door under a sign, a mat with arrows on it, and an arrow in the air over that. */
export class Doorways {
  readonly ways: Way[];
  private arrows: THREE.InstancedMesh;
  private at: { x: number; y: number; z: number; size: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(root: THREE.Object3D, base: Pick<BuildCtx, "glow" | "solids">, ways: Way[]) {
    this.ways = ways;
    const solid = new Batch();
    const flat = new Batch();
    const ctx = { ...base, solid, flat, ground: new Batch(), lamps: [], rand: Math.random } as unknown as BuildCtx;
    for (const w of ways) {
      this.mat(ctx, w);
      if (!w.gate) this.door(ctx, w);
      if (w.arch) this.arch(ctx, w, w.arch);
    }
    solid.build(root, { cast: false, receive: true, name: "doorways", chunk: 160 });
    flat.build(root, { cast: false, receive: false, name: "doorways-lit", chunk: 160 });

    this.arrows = new THREE.InstancedMesh(arrowGeo(), new THREE.MeshBasicMaterial({ toneMapped: false }), ways.length);
    this.arrows.frustumCulled = false;
    this.arrows.name = "doorway-arrows";
    ways.forEach((w, i) => {
      // Out in front of any awning, where it can be seen from along the street.
      const d = w.arch ?? 2.7;
      const x = w.x + Math.sin(w.out) * d;
      const z = w.z + Math.cos(w.out) * d;
      this.at.push({ x, y: standHeight(x, z) + (w.arch ? 4.75 : 3.5), z, size: 0 });
      this.arrows.setColorAt(i, new THREE.Color(w.gold ? GOLD : GREEN));
    });
    root.add(this.arrows);
  }

  private trim(ctx: BuildCtx, w: Way) {
    return once(`doorway:trim:${!!w.gold}`, () => {
      const mat = new THREE.MeshBasicMaterial({ color: w.gold ? GOLD : GREEN, toneMapped: false });
      ctx.glow.basic(mat, 0.85, 1.4);
      return mat;
    });
  }

  /** The word itself: a lit board, dark letters on the light, so it reads from the other side of the street by day as well. */
  private board(ctx: BuildCtx, w: Way) {
    return once(`doorway:board:${!!w.gold}`, () => {
      const map = tex(640, 128, (g, W, H) => {
        g.fillStyle = w.gold ? "#ffc861" : "#39ff14";
        g.fillRect(0, 0, W, H);
        g.strokeStyle = "#0b120a";
        g.lineWidth = 5;
        g.strokeRect(9, 9, W - 18, H - 18);
        g.fillStyle = "#0b120a";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.font = "900 96px Arial, Helvetica, sans-serif";
        g.fillText("ENTRANCE", W / 2, H / 2 + 6, W - 56);
      }, { repeat: false });
      const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false });
      ctx.glow.basic(mat, 0.92, 1.12);
      return mat;
    });
  }

  private door(ctx: BuildCtx, w: Way) {
    const back = w.wall - (w.own ? 0.06 : 0.02);
    const f = new Frame(ctx, w.x - Math.sin(w.out) * back + Math.cos(w.out) * (w.side ?? 0), w.z - Math.cos(w.out) * back - Math.sin(w.out) * (w.side ?? 0), w.out);
    const y = standHeight(f.wx(0, 0.4), f.wz(0, 0.4));
    if (w.own) return;
    const dark = std(0x14161a, 0.5, 0.4);
    const trim = this.trim(ctx, w);
    const W = w.w ?? 2.3;
    const H = w.h ?? 2.35;
    if (w.free) f.box(W + 0.5, H + 0.75, 1.1, 0, y + (H + 0.75) / 2, -0.62, std(0x23262c, 0.6, 0.3));
    // The case it is set in, two glass leaves with the lights on behind them, and the bars to pull.
    f.box(W + 0.42, H + 0.72, 0.12, 0, y + (H + 0.72) / 2, 0, dark);
    for (const s of [-1, 1]) {
      f.wall(W / 2 - 0.1, H - 0.16, s * (W / 4), y + H / 2 + 0.02, 0.075, emissiveMat(ctx, 0xffe2ad, 0.62, 1.05), ctx.flat);
      f.box(0.05, 0.9, 0.07, s * 0.13, y + 1.12, 0.12, MAT.gold());
      f.box(W / 2 - 0.1, 0.05, 0.04, s * (W / 4), y + 0.62, 0.085, dark);
    }
    f.box(0.09, H, 0.05, 0, y + H / 2, 0.08, dark);
    // Light all the way round it.
    for (const s of [-1, 1]) f.box(0.07, H + 0.04, 0.07, s * (W / 2 + 0.09), y + H / 2, 0.09, trim, ctx.flat);
    f.box(W + 0.25, 0.07, 0.07, 0, y + H + 0.04, 0.09, trim, ctx.flat);
    f.box(W + 0.95, 0.74, 0.1, 0, y + H + 0.47, 0.06, dark);
    f.wall(W + 0.8, 0.62, 0, y + H + 0.47, 0.12, this.board(ctx, w), ctx.flat);
  }

  /** Out on the walk where it can be seen from the street: two lit posts and the word across the top, both sides. */
  private arch(ctx: BuildCtx, w: Way, out: number) {
    const f = new Frame(ctx, w.x + Math.sin(w.out) * out, w.z + Math.cos(w.out) * out, w.out);
    const half = w.gate ? 2.5 : 1.85;
    const dark = std(0x14161a, 0.5, 0.4);
    const trim = this.trim(ctx, w);
    const y = standHeight(f.wx(0, 0), f.wz(0, 0));
    for (const s of [-1, 1]) {
      const foot = standHeight(f.wx(s * half, 0), f.wz(s * half, 0));
      f.box(0.42, 0.14, 0.42, s * half, foot + 0.07, 0, dark);
      f.box(0.17, y + 3.2 - foot, 0.17, s * half, (y + 3.2 + foot) / 2, 0, dark);
      for (const e of [-1, 1]) f.box(0.07, y + 2.95 - foot - 0.2, 0.03, s * half, (y + 2.95 + foot + 0.2) / 2, e * 0.1, trim, ctx.flat);
    }
    const wide = half * 2 + 0.5;
    f.box(wide, 0.98, 0.16, 0, y + 3.36, 0, dark);
    const word = this.board(ctx, w);
    for (const e of [-1, 1]) {
      f.wall(wide - 0.3, 0.8, 0, y + 3.36, e * 0.09, word, ctx.flat, e > 0 ? 0 : Math.PI);
      for (const v of [-0.47, 0.47]) f.box(wide, 0.05, 0.03, 0, y + 3.36 + v, e * 0.09, trim, ctx.flat);
    }
  }

  /** On the ground where he stands, and leading up to it. */
  private mat(ctx: BuildCtx, w: Way) {
    const f = new Frame(ctx, w.x + Math.sin(w.out) * (w.step ?? 0), w.z + Math.cos(w.out) * (w.step ?? 0), w.out);
    const at = (lz: number) => standHeight(f.wx(0, lz), f.wz(0, lz)) + 0.035;
    const [ink, paper] = w.gold ? ["#ffd98a", "#2a2014"] : ["#7dff5e", "#10140f"];
    // Read from outside, walking up.
    f.flat(2.2, 1.1, 0, at(0), 0, sign("ENTER", ink, paper, { w: 256, h: 128 }), ctx.flat);
    for (let i = 0; i < 3; i++) {
      const lz = 1.15 + i * 0.75;
      for (const s of [-1, 1]) {
        const g = new THREE.PlaneGeometry(0.62, 0.17).rotateX(-Math.PI / 2).rotateY(s * -0.62);
        f.add(g, this.trim(ctx, w), s * 0.24, at(lz), lz, ctx.flat);
      }
    }
  }

  /** The arrows sway and bob, are bigger from far off, and get out of the way as he walks up. */
  update(dt: number, time: number, eye: { x: number; z: number }, on: boolean) {
    this.arrows.visible = on;
    if (!on) return;
    this.at.forEach((a, i) => {
      const d = Math.hypot(a.x - eye.x, a.z - eye.z);
      const want = d < 4 || d > 130 ? 0 : 0.75 + Math.min(1, d / 70) * 0.9;
      a.size += (want - a.size) * damp(6, dt);
      // Always broadside on to him, swinging a little.
      this.q.setFromAxisAngle(this.up, Math.atan2(eye.x - a.x, eye.z - a.z) + Math.sin(time * 2 + i) * 0.45);
      this.p.set(a.x, a.y + a.size * 0.25 + Math.sin(time * 3 + i) * 0.12, a.z);
      this.arrows.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(Math.max(0.001, a.size))));
    });
    this.arrows.instanceMatrix.needsUpdate = true;
  }
}
