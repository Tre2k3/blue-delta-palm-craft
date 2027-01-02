import * as THREE from "three";
import { LEAF_UNIFORMS, leafMat, plume } from "../game-v2/gfx/foliage";
import { MARK } from "../game-v2/gfx/mirror";
import { house } from "../game-v2/world/buildings";
import { bench, bush, emissiveMat, facade, Frame, hedge, makeCtx, MAT, myrtle, painted, sign, std, storefront, streetLamp, tiledBox, trashCan, tree, YAW, type BuildCtx } from "../game-v2/world/kit";
import { LOTS, type Block, type Street, type Use, type Voice } from "./block";

/**
 * The block in 3D, made from the game's own houses, trees, shopfronts and people. It is drawn
 * when something changes or moves, and sits still otherwise, so an office laptop stays cool.
 */
export const LOT_W = 16;
const Y = 0.14;
const FRONT = 10;
const WALK = 13.6;
const ROAD = 23;
const lotX = (i: number) => (i - (LOTS - 1) / 2) * LOT_W;

type Maker = (ctx: BuildCtx, x: number, n: number) => void;

const lawn = (ctx: BuildCtx, x: number, w = LOT_W) => ctx.ground.flat(w, 22, x, Y - 0.02, -1, MAT.grass(), 0, 5);
const paved = (ctx: BuildCtx, x: number, w: number, d: number, z: number, y = Y) => ctx.ground.flat(w, d, x, y, z, MAT.lotConcrete(ctx.glow), 0, 3);

/** A small gabled cottage. Its door looks along `yaw`. */
function cottage(ctx: BuildCtx, x: number, z: number, yaw: number, color: number, door: number) {
  const f = new Frame(ctx, x, z, yaw);
  const [w, d, h] = [5, 5.4, 2.8];
  const trim = MAT.white();
  f.add(tiledBox(w, h, d, 1.8), painted("siding", color, 0.82), 0, Y + 0.3 + h / 2, 0);
  f.box(w + 0.2, 0.3, d + 0.2, 0, Y + 0.15, 0, MAT.concrete());
  const rise = 1.7;
  const run = w / 2 + 0.4;
  const len = Math.hypot(run, rise);
  const top = Y + 0.3 + h;
  for (const s of [-1, 1]) {
    f.add(tiledBox(len, 0.14, d + 0.9, 2.2, true), painted("shingles", 0xb8bcc4, 0.95), (s * run) / 2, top + rise / 2, 0.1, ctx.solid, 0, 0, -s * Math.atan2(rise, run));
    f.add(new THREE.BoxGeometry(len, 0.2, 0.08), trim, (s * run) / 2, top + rise / 2 - 0.02, d / 2 + 0.56, ctx.solid, 0, 0, -s * Math.atan2(rise, run));
    f.box(1, 1.3, 0.08, s * 1.55, Y + 1.85, d / 2 + 0.02, trim);
    f.box(0.8, 1.1, 0.08, s * 1.55, Y + 1.85, d / 2 + 0.05, MAT.glassDark());
    for (const k of [-1.2, 1.2]) {
      f.box(0.08, 1.4, 1.05, s * (w / 2 + 0.01), Y + 1.85, k, trim);
      f.box(0.08, 1.2, 0.85, s * (w / 2 + 0.04), Y + 1.85, k, MAT.glassDark());
    }
    f.box(0.12, 2.3, 0.12, s * 1.1, Y + 1.45, d / 2 + 1.25, trim);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-w / 2, 0, 0, w / 2, 0, 0, 0, rise * (w / 2 / run), 0]), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, w / 1.8, 0, w / 3.6, 0.9]), 2));
  g.computeVertexNormals();
  for (const s of [1, -1]) f.add(g, painted("siding", color, 0.82), 0, top, (s * d) / 2, ctx.solid, s > 0 ? 0 : Math.PI);
  f.box(0.95, 2.05, 0.1, 0, Y + 1.33, d / 2 + 0.03, std(door, 0.5));
  f.box(2.6, 0.14, 1.5, 0, Y + 2.65, d / 2 + 0.75, trim);
  f.box(2.6, 0.24, 1.4, 0, Y + 0.16, d / 2 + 0.7, painted("planks", 0xb9aea2));
}

/** Simple parked cars: enough to say what the space is for. */
function car(ctx: BuildCtx, x: number, z: number, color: number, yaw = 0) {
  const f = new Frame(ctx, x, z, yaw);
  const paint = std(color, 0.35, 0.3);
  f.box(1.8, 0.62, 4.3, 0, Y + 0.68, 0, paint);
  f.box(1.56, 0.56, 2.2, 0, Y + 1.25, -0.25, MAT.glassDark());
  f.box(1.5, 0.08, 1.9, 0, Y + 1.56, -0.25, paint);
  for (const s of [-1, 1]) {
    for (const k of [-1.3, 1.3]) f.add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), MAT.black(), s * 0.82, Y + 0.34, k, ctx.solid, 0, 0, Math.PI / 2);
    f.box(0.4, 0.16, 0.05, s * 0.6, Y + 0.78, 2.16, MAT.white());
  }
}
const stripe = (ctx: BuildCtx, w: number, d: number, x: number, z: number, y = Y + 0.03) => ctx.ground.flat(w, d, x, y, z, std(0xe9e4d6, 0.8));

/** Walls with shopfronts at the street and a flat roof with a lip. */
function shell(ctx: BuildCtx, x: number, z: number, w: number, d: number, ground: number, h: number, style: string, variant: number, accent: string, bays = 1) {
  const f = facade(ctx, style, variant);
  if (h > ground) ctx.solid.walls(w, h - ground, d, x, Y + ground, z, f.mat, f.tileW, f.tileH, variant * 0.25);
  if (ground > 0) {
    for (let i = 0; i < bays; i++) ctx.solid.wall(w / bays, ground, x - w / 2 + (w / bays) * (i + 0.5), Y + ground / 2, z + d / 2, storefront(ctx, variant + i, accent), 0);
    const side = MAT.brick("#6b4636", 2);
    ctx.solid.wall(d, ground, x + w / 2, Y + ground / 2, z, side, Math.PI / 2, d / 3, ground / 3);
    ctx.solid.wall(d, ground, x - w / 2, Y + ground / 2, z, side, -Math.PI / 2, d / 3, ground / 3);
    ctx.solid.wall(w, ground, x, Y + ground / 2, z - d / 2, side, Math.PI, w / 3, ground / 3);
    ctx.solid.box(w + 0.3, 0.3, 0.5, x, Y + ground, z + d / 2 + 0.05, MAT.darkConcrete());
  }
  ctx.solid.flat(w, d, x, Y + h, z, MAT.roof());
  for (const s of [-1, 1]) {
    ctx.solid.box(w + 0.2, 0.7, 0.3, x, Y + h + 0.3, z + s * (d / 2), MAT.concrete());
    ctx.solid.box(0.3, 0.7, d, x + s * (w / 2), Y + h + 0.3, z, MAT.concrete());
  }
}
const board = (ctx: BuildCtx, text: string, fg: string, bg: string, w: number, h: number, x: number, y: number, z: number) => {
  ctx.solid.box(w + 0.16, h + 0.16, 0.12, x, y, z - 0.08, MAT.black());
  ctx.flat.wall(w, h, x, y, z, sign(text, fg, bg, { w: 1024, h: Math.round((1024 * h) / w) }));
};
function awning(ctx: BuildCtx, x: number, z: number, w: number, color: number) {
  const n = Math.max(3, Math.round(w / 0.6));
  for (let i = 0; i < n; i++) ctx.solid.add(new THREE.BoxGeometry(w / n, 0.06, 1.5), i % 2 ? MAT.white() : std(color, 0.8), x - w / 2 + (w / n) * (i + 0.5), Y + 3.2, z + 0.65, 0, 0.42);
}

const MAKE: Record<Use, Maker> = {
  vacant(ctx, x, n) {
    ctx.ground.flat(LOT_W, 22, x, Y - 0.02, -1, MAT.grass(), 0, 7);
    ctx.ground.flat(8, 7, x + 1, Y, -3, MAT.dirt(), 0.3);
    for (let i = 0; i < 16; i++) ctx.solid.add(plume(i, 0.8), leafMat(i % 3 ? "fern" : "hedge"), x - 6.5 + ctx.rand() * 13, Y - 0.05, -9 + ctx.rand() * 15, i, 0, 0, 0.7 + ctx.rand() * 0.9);
    for (let i = 0; i <= 7; i++) ctx.solid.box(0.07, 1.25, 0.07, x - 7 + i * 2, Y + 0.6, FRONT - 1, MAT.steel());
    for (const y of [0.35, 0.75, 1.15]) ctx.solid.box(14, 0.03, 0.03, x, Y + y, FRONT - 1, MAT.steel());
    board(ctx, n % 2 ? "FOR SALE" : "AVAILABLE", "#ffffff", "#8a2f22", 2.6, 1, x - 3, Y + 1.5, FRONT - 0.9);
  },
  house(ctx, x, n) {
    lawn(ctx, x);
    house(ctx, x, -2.4, YAW.south, n + 1, { w: 9.4 });
    tree(ctx, x + (n % 2 ? 5.6 : -5.6), -10.5, 1, Y);
  },
  cottages(ctx, x) {
    lawn(ctx, x);
    cottage(ctx, x - 4.9, 1.5, YAW.east, 0x7d9a86, 0x8a2f22);
    cottage(ctx, x + 4.9, 1.5, YAW.west, 0xd8b36a, 0x1f4a5c);
    cottage(ctx, x, -7.4, YAW.south, 0xa9b6c4, 0xc9852c);
    paved(ctx, x, 1.4, 13.5, 3.2);
    paved(ctx, x, 3.4, 1.2, 1.5);
    for (const s of [-1, 1]) {
      bush(ctx, x + s * 1.5, 6.6, 0.8, Y, "flowers");
      myrtle(ctx, x + s * 5, 7.6, 0.5, Y);
    }
    bench(ctx, x + 1.4, -1.6, YAW.west, Y);
  },
  townhomes(ctx, x) {
    lawn(ctx, x);
    const skins = ["brickRed", "brickCream", "brickDark", "brickBrown"];
    for (let i = 0; i < 4; i++) {
      const ux = x - 5.7 + i * 3.8;
      const z = -1.6 + (i % 2) * 0.5;
      const f = facade(ctx, skins[i]!, 0);
      ctx.solid.walls(3.8, 10.2, 11, ux, Y, z, f.mat, 7.6, f.tileH, 0);
      ctx.solid.flat(3.8, 11, ux, Y + 10.2, z, MAT.roof());
      ctx.solid.box(4, 0.5, 0.5, ux, Y + 10.2, z + 5.55, MAT.white());
      const fz = z + 5.5;
      ctx.solid.box(1.5, 2.7, 0.14, ux - 0.75, Y + 2, fz, MAT.white());
      ctx.solid.box(1.05, 2.3, 0.16, ux - 0.75, Y + 1.85, fz + 0.03, std([0x8a2f22, 0x1f4a5c, 0xc9852c, 0x2f5c3a][i]!, 0.5));
      ctx.solid.box(1.9, 0.14, 1, ux - 0.75, Y + 3.5, fz + 0.45, MAT.black());
      for (let k = 0; k < 4; k++) ctx.solid.box(1.5, 0.17, 0.34, ux - 0.75, Y + 0.6 - k * 0.17, fz + 0.3 + k * 0.34, MAT.concrete());
      paved(ctx, ux - 0.75, 1.3, FRONT - fz - 1.3, (FRONT + fz + 1.3) / 2);
      ctx.solid.add(plume(i, 0.5), leafMat("flowers"), ux + 1, Y - 0.05, fz + 0.9, i, 0, 0, 1.5);
      hedge(ctx, ux + 1, FRONT - 0.9, 1.7, 0, Y, "hedge", 0.7);
    }
  },
  flats(ctx, x) {
    paved(ctx, x, LOT_W, 22, -1);
    const [w, d, z] = [14, 13, -2.6];
    shell(ctx, x, z, w, d, 0, 17, "tan", 1, "#1f4a2c");
    const fz = z + d / 2;
    // Balconies, and a lit way in.
    for (let fl = 1; fl < 5; fl++) for (const s of [-1, 1]) {
      const y = Y + fl * 3.4;
      ctx.solid.box(3, 0.16, 1.4, x + s * 4.1, y, fz + 0.7, MAT.concrete());
      ctx.solid.box(3, 0.08, 0.06, x + s * 4.1, y + 1, fz + 1.36, MAT.black());
      for (let k = 0; k <= 8; k++) ctx.solid.box(0.04, 0.95, 0.04, x + s * 4.1 - 1.45 + k * 0.3625, y + 0.5, fz + 1.36, MAT.black());
    }
    ctx.solid.box(4.4, 3.1, 0.3, x, Y + 1.55, fz + 0.1, MAT.darkConcrete());
    ctx.solid.box(3.4, 2.6, 0.3, x, Y + 1.35, fz + 0.16, emissiveMat(ctx, 0xffd9a0, 0.55, 1.5));
    for (const s of [-1.7, 0, 1.7]) ctx.solid.box(0.1, 2.6, 0.36, x + s, Y + 1.35, fz + 0.16, MAT.black());
    ctx.solid.box(5.2, 0.22, 2.2, x, Y + 3.2, fz + 1.1, MAT.black());
    for (const s of [-1, 1]) {
      hedge(ctx, x + s * 5, FRONT - 1.4, 4.4, 0, Y, "hedge", 0.8);
      myrtle(ctx, x + s * 6.6, FRONT - 3.4, 0.55, Y);
    }
  },
  mixed(ctx, x) {
    paved(ctx, x, LOT_W, 22, -1);
    const [w, d, z] = [15, 14, 1.6];
    shell(ctx, x, z, w, d, 4.4, 14.6, "brickRed", 2, "#1f4a2c", 2);
    const fz = z + d / 2;
    awning(ctx, x - 3.75, fz, 6, 0x1f5c3a);
    awning(ctx, x + 3.75, fz, 6, 0xb0452c);
    board(ctx, "SOUTH CITY CAFÉ", "#f5ead0", "#1f4a2c", 5.4, 0.8, x - 3.75, Y + 4.05, fz + 0.32);
    board(ctx, "BLUFF BOOKS", "#f5ead0", "#7a2a1c", 5.4, 0.8, x + 3.75, Y + 4.05, fz + 0.32);
  },
  shops(ctx, x) {
    paved(ctx, x, LOT_W, 22, -1);
    const names: [string, string, string, number][] = [["BARBER", "#ffffff", "#7a1f1f", 0xb03030], ["WINGS", "#1c1206", "#e0a52c", 0xd8902c], ["FLOWERS", "#ffffff", "#1f4a5c", 0x2c6c84]];
    names.forEach(([t, fg, bg, aw], i) => {
      const ux = x - 5 + i * 5;
      const h = 4.9 + (i % 2) * 0.7;
      shell(ctx, ux, 2.4, 4.9, 11, 4.1, h, i === 1 ? "brickCream" : "brickBrown", i, bg, 1);
      const fz = 2.4 + 5.5;
      ctx.solid.box(4.9, h - 3.9, 0.24, ux, Y + (h + 4.1) / 2, fz + 0.06, std(new THREE.Color(bg).getHex(), 0.8));
      board(ctx, t, fg, bg, 3.9, 0.85, ux, Y + 4.55, fz + 0.3);
      awning(ctx, ux, fz, 4.3, aw);
    });
  },
  grocery(ctx, x) {
    ctx.ground.flat(LOT_W, 22, x, Y - 0.01, -1, MAT.asphalt(ctx.glow), 0, 8);
    const [w, d, z] = [15.4, 11, -6];
    const fz = z + d / 2;
    ctx.solid.add(tiledBox(w, 6, d, 2), painted("block", 0xe8dcc0, 0.9), x, Y + 3, z);
    for (let i = 0; i < 3; i++) ctx.solid.wall(4.4, 3.4, x - 4.7 + i * 4.7, Y + 1.75, fz + 0.04, storefront(ctx, i, "#1f4a2c"));
    ctx.solid.box(w + 0.2, 1.9, 0.3, x, Y + 4.9, fz + 0.1, std(0x1f5c3a, 0.7));
    board(ctx, "NEIGHBORHOOD MARKET", "#ffffff", "#1f5c3a", 10.6, 1.4, x, Y + 4.9, fz + 0.36);
    ctx.solid.box(w, 0.18, 2, x, Y + 3.75, fz + 1, MAT.white());
    for (let i = 0; i <= 5; i++) stripe(ctx, 0.12, 4.8, x - 7 + i * 2.8, 6.4);
    car(ctx, x - 5.6, 6.2, 0x8a2f22);
    car(ctx, x, 6.2, 0xd8d4c8, Math.PI);
    car(ctx, x + 5.6, 6.2, 0x2c4c6c);
  },
  clinic(ctx, x) {
    lawn(ctx, x);
    const [w, d, z] = [14, 11, -2];
    shell(ctx, x, z, w, d, 0, 7.6, "glassBlue", 1, "#1d2f55");
    const fz = z + d / 2;
    ctx.solid.add(tiledBox(4, 8.4, 1.2, 1.4), painted("promenade", 0xc07a5e), x - 4.4, Y + 4.2, fz + 0.3);
    board(ctx, "CLINIC + LIBRARY", "#ffffff", "#1d3f66", 7.4, 1, x + 2, Y + 6.6, fz + 0.3);
    ctx.solid.box(6, 0.25, 2.8, x + 2, Y + 3.3, fz + 1.4, MAT.white());
    for (const s of [-1, 1]) ctx.solid.box(0.2, 3.2, 0.2, x + 2 + s * 2.7, Y + 1.6, fz + 2.5, MAT.white());
    ctx.solid.box(2.6, 2.6, 0.2, x + 2, Y + 1.3, fz + 0.1, emissiveMat(ctx, 0xfff0cf, 0.5, 1.4));
    paved(ctx, x + 2, 3.4, FRONT - fz, (FRONT + fz) / 2);
    for (const s of [-1, 1]) bush(ctx, x + 2 + s * 4, FRONT - 2, 1, Y, "flowers");
    tree(ctx, x - 5, FRONT - 2.4, 0.6, Y);
  },
  park(ctx, x) {
    lawn(ctx, x);
    paved(ctx, x - 1, 1.8, 20, 0);
    paved(ctx, x, 14, 1.8, 2);
    tree(ctx, x - 5.6, -6, 1, Y);
    tree(ctx, x + 5.8, -8, 1.1, Y, false, "elm");
    tree(ctx, x - 5.6, 6.6, 0.7, Y);
    myrtle(ctx, x + 6.4, 7.4, 0.6, Y);
    for (const s of [-1, 1]) bench(ctx, x - 1 + s * 2.2, 4.1, YAW.south, Y);
    trashCan(ctx, x + 3.2, 4.2, Y);
    // Swings and a slide on a soft red pad.
    ctx.ground.flat(6.6, 6.4, x + 4, Y + 0.02, -2.4, std(0xb4583a, 1));
    const blue = std(0x2c6ca8, 0.5);
    const gold = std(0xe0a52c, 0.5);
    for (const s of [-1, 1]) for (const k of [-1, 1]) ctx.solid.add(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), blue, x + 2.9 + s * 1.5, Y + 1.25, -3.6 + k * 0.5, 0, -k * 0.38);
    ctx.solid.add(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), blue, x + 2.9, Y + 2.5, -3.6, 0, 0, Math.PI / 2);
    for (const s of [-0.7, 0.7]) {
      for (const k of [-0.22, 0.22]) ctx.solid.box(0.03, 1.9, 0.03, x + 2.9 + s + k, Y + 1.5, -3.6, MAT.black());
      ctx.solid.box(0.52, 0.06, 0.24, x + 2.9 + s, Y + 0.55, -3.6, gold);
    }
    ctx.solid.box(1.1, 0.1, 1.1, x + 6, Y + 1.5, -3.4, gold);
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) ctx.solid.box(0.08, 2.3, 0.08, x + 6 + a, Y + 1.15, -3.4 + b, blue);
    ctx.solid.add(new THREE.ConeGeometry(1, 0.7, 4), std(0xb0302c, 0.6), x + 6, Y + 2.65, -3.4, Math.PI / 4);
    ctx.solid.add(new THREE.BoxGeometry(0.8, 0.06, 2.6), gold, x + 6, Y + 0.85, -1.75, 0, 0.56);
    for (let i = 0; i < 9; i++) ctx.solid.add(plume(i, 0.5), leafMat("flowers"), x - 6.6 + i * 0.75, Y - 0.05, FRONT - 1, i, 0, 0, 1.3);
  },
  parking(ctx, x, n) {
    ctx.ground.flat(LOT_W, 22, x, Y - 0.01, -1, MAT.asphalt(ctx.glow), 0, 8);
    for (const z of [-6.5, 4.5]) for (let i = 0; i <= 5; i++) stripe(ctx, 0.12, 5, x - 7 + i * 2.8, z);
    const paint = [0x8a2f22, 0xd8d4c8, 0x2c4c6c, 0x3a3d42, 0xb8862c, 0x54704c];
    [[-5.6, -6.5], [0, -6.5], [5.6, -6.5], [-2.8, 4.5], [2.8, 4.5]].forEach(([dx, z], i) => car(ctx, x + dx!, z!, paint[(i + n) % paint.length]!, i % 2 ? Math.PI : 0));
    streetLamp(ctx, x, -1, 0, Y);
  },
};

const ease = (t: number) => 1 - (1 - t) ** 3;
const RING: Record<Voice["mood"], number> = { glad: 0x2c8a4a, torn: 0xd8902c, worried: 0xb8402c };

export class PlanScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 1, 400);
  private sun = new THREE.DirectionalLight(0xfff0d8, 3.1);
  private lots: { use: Use | null; group: THREE.Group; born: number }[] = [];
  private dressing = new THREE.Group();
  private people = new THREE.Group();
  private ring: THREE.LineSegments;
  private street = "";
  private folk = "";
  private raf = 0;
  private last = 0;
  private stir = 0;
  private seen = true;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private yaw = 0;
  /** How far above the street the eye sits, before the learner tips it. */
  private lift = 0;
  private zoom = 1;
  private at = 0;
  private aim = 0;
  private held = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private watch: ResizeObserver;
  private eyes: IntersectionObserver;
  onPick: (lot: number) => void = () => {};

  readonly canvas = document.createElement("canvas");
  private slow = 0;
  private dots = Math.min(devicePixelRatio || 1, 2);

  constructor() {
    const canvas = this.canvas;
    MARK.value = 0;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    this.scene.background = this.sky();
    this.scene.fog = new THREE.Fog(0xe6e4d6, 110, 330);
    const room = new THREE.Scene();
    room.background = this.scene.background;
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();
    this.scene.add(new THREE.HemisphereLight(0xcfe4f4, 0x7a7350, 1));
    const s = this.sun;
    s.position.set(-46, 62, 58);
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    Object.assign(s.shadow.camera, { left: -56, right: 56, top: 44, bottom: -44, near: 10, far: 190 });
    s.shadow.normalBias = 0.05;
    s.shadow.bias = -0.0004;
    this.scene.add(s, s.target);
    LEAF_UNIFORMS.uSunDir.value.copy(s.position).normalize();
    LEAF_UNIFORMS.uSunCol.value.set(0.5, 0.42, 0.28);
    this.surroundings();
    for (let i = 0; i < LOTS; i++) {
      const group = new THREE.Group();
      this.lots.push({ use: null, group, born: 0 });
      this.scene.add(group);
    }
    const edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(LOT_W - 0.5, 0.5, 20));
    this.ring = new THREE.LineSegments(edge, new THREE.LineBasicMaterial({ color: 0xffb21a, depthTest: false }));
    this.ring.position.set(0, Y + 0.3, -0.2);
    this.ring.renderOrder = 9;
    this.ring.visible = false;
    this.scene.add(this.dressing, this.people, this.ring);
    this.watch = new ResizeObserver(() => this.size());
    this.eyes = new IntersectionObserver((e) => {
      this.seen = e.some((x) => x.isIntersecting);
      this.wake(0.1);
    });
    this.eyes.observe(canvas);
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    // Painted materials come in over the first seconds.
    this.wake(6);
  }

  /** Hangs the one street in whichever page is showing it. It is built once and carried along. */
  hang(into: HTMLElement) {
    this.watch.disconnect();
    into.append(this.canvas);
    this.watch.observe(into);
    this.zoom = 1;
    this.yaw = this.lift = this.at = 0;
    this.size();
  }

  private sky() {
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 512;
    const g = c.getContext("2d")!;
    const s = g.createLinearGradient(0, 0, 0, 512);
    s.addColorStop(0, "#5d9bd0");
    s.addColorStop(0.36, "#a9cfe6");
    s.addColorStop(0.5, "#eceadb");
    s.addColorStop(0.53, "#e6e4d6");
    s.addColorStop(1, "#8d9070");
    g.fillStyle = s;
    g.fillRect(0, 0, 8, 512);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private settle(ctx: BuildCtx, into: THREE.Object3D) {
    ctx.glow.apply(0.12, 0.92, 0);
    ctx.ground.build(into, { receive: true });
    ctx.solid.build(into, { cast: true, receive: true });
    ctx.flat.build(into, { receive: false });
    this.renderer.shadowMap.needsUpdate = true;
  }

  private surroundings() {
    const ctx = makeCtx(7);
    const wide = 240;
    ctx.ground.flat(900, 560, 0, 0, -120, MAT.grass(), 0, 7);
    this.downtown(ctx);
    ctx.ground.flat(wide, WALK - FRONT, 0, Y, (WALK + FRONT) / 2, MAT.sidewalk(ctx.glow), 0, 4);
    ctx.solid.box(wide, 0.2, 0.3, 0, 0.06, WALK, MAT.curb());
    ctx.ground.flat(wide, ROAD - WALK, 0, 0.03, (WALK + ROAD) / 2, MAT.asphalt(ctx.glow), 0, 9);
    for (let x = -110; x <= 110; x += 6) stripe(ctx, 3, 0.16, x, (WALK + ROAD) / 2, 0.06);
    ctx.solid.box(wide, 0.2, 0.3, 0, 0.06, ROAD, MAT.curb());
    ctx.ground.flat(wide, 3.4, 0, Y, ROAD + 1.8, MAT.sidewalk(ctx.glow), 0, 4);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) house(ctx, s * (LOT_W * 3.02 + i * 15), -2.4, YAW.south, i + (s > 0 ? 2 : 5), { w: 9.4 });
    for (let i = 0; i < 26; i++) tree(ctx, -100 + i * 8 + ctx.rand() * 3, -18 - ctx.rand() * 7, 1 + ctx.rand() * 0.4, 0);
    // The next street over, so the block sits in a neighborhood and not in a field.
    for (let i = 0; i < 13; i++) house(ctx, -99 + i * 16.5, -38, YAW.north, i + 3, { w: 9.4 });
    for (const [z, w, m] of [[-54, 3, MAT.sidewalk(ctx.glow)], [-61, 9, MAT.asphalt(ctx.glow)], [-68, 3, MAT.sidewalk(ctx.glow)]] as const) ctx.ground.flat(wide, w, 0, 0.05, z, m, 0, 6);
    for (let i = 0; i < 14; i++) house(ctx, -107 + i * 16.5, -82, YAW.south, i + 1, { w: 9.4 });
    for (let i = 0; i < 30; i++) tree(ctx, -116 + i * 8 + ctx.rand() * 4, -98 - ctx.rand() * 22, 1.3 + ctx.rand() * 0.5, 0);
    // The near side is a small green: a path, flowers and a few benches, all low enough to see over.
    paved(ctx, 0, wide, 2, 36, 0.05);
    for (const x of [-34, 0, 34]) ctx.ground.flat(2, 9, x, 0.05, 31, MAT.lotConcrete(ctx.glow), 0, 3);
    for (let i = 0; i < 34; i++) {
      const x = -66 + i * 4;
      if (Math.min(...[-34, 0, 34].map((p) => Math.abs(x - p))) < 3) continue;
      bush(ctx, x + ctx.rand(), 29.5 + ctx.rand(), 0.8, 0, i % 3 ? "flowers" : "hedge");
      if (i % 4 === 1) bench(ctx, x, 38.4, YAW.north, 0);
      if (i % 3 === 0) myrtle(ctx, x, 43 + ctx.rand() * 5, 0.6, 0);
    }
    for (let i = 0; i < 24; i++) tree(ctx, -92 + i * 8 + ctx.rand() * 3, 60 + ctx.rand() * 16, 0.9 + ctx.rand() * 0.3, 0);
    for (const x of [-32, 0, 32]) streetLamp(ctx, x + 8, WALK - 0.6, 0, Y);
    this.settle(ctx, this.scene);
  }

  /** Downtown on the horizon: towers, the Pyramid, and the two arches of the bridge. */
  private downtown(ctx: BuildCtx) {
    const z = -205;
    const towers: [number, number, number, string][] = [[-62, 16, 44, "tan"], [-44, 14, 60, "glassBlue"], [-27, 18, 38, "concrete"], [-8, 13, 70, "white"], [8, 15, 48, "glassDark"], [25, 19, 34, "brickCream"], [42, 13, 54, "concrete"]];
    for (const [x, w, h, style] of towers) {
      const f = facade(ctx, style, 1);
      ctx.solid.walls(w, h, w, x, 0, z + (x % 9), f.mat, f.tileW, f.tileH, x * 0.13);
      ctx.solid.flat(w, w, x, h, z + (x % 9), MAT.roof());
    }
    ctx.solid.add(new THREE.ConeGeometry(40, 46, 4), std(0x9fb4c2, 0.25, 0.5), 104, 23, z + 6, Math.PI / 4);
    for (const x of [-182, -118]) ctx.solid.add(new THREE.TorusGeometry(32, 1, 6, 28, Math.PI), std(0x8d9aa4, 0.6), x, 12, z);
    ctx.solid.box(136, 1.6, 6, -150, 12, z, std(0x8d9aa4, 0.6));
  }

  private clear(g: THREE.Object3D) {
    for (const c of [...g.children]) {
      g.remove(c);
      (c as THREE.Mesh).geometry?.dispose();
    }
  }

  show(b: Block) {
    b.lots.forEach((use, i) => {
      const lot = this.lots[i]!;
      if (lot.use === use) return;
      const first = lot.use === null;
      lot.use = use;
      this.clear(lot.group);
      const ctx = makeCtx(40 + i);
      MAKE[use](ctx, lotX(i), i);
      this.settle(ctx, lot.group);
      lot.born = first || this.calm ? 0 : performance.now();
      this.wake(1);
    });
    const key = JSON.stringify(b.street);
    if (key !== this.street) {
      this.street = key;
      this.dress(b.street);
    }
  }

  private dress(s: Street) {
    this.clear(this.dressing);
    const ctx = makeCtx(90);
    if (s.trees)
      for (let i = 0; i <= LOTS; i++) {
        const x = lotX(0) - LOT_W / 2 + i * LOT_W + (i === 2 ? -1.4 : i === 3 ? 1.4 : 0.6);
        ctx.ground.flat(1.5, 1.5, x, Y + 0.02, WALK - 1.3, MAT.dirt());
        tree(ctx, x, WALK - 1.3, 0.62, Y, false, i % 2 ? "elm" : "oak");
      }
    if (s.crossing) {
      const x = 20;
      for (let z = WALK + 0.8; z < ROAD - 0.3; z += 1.3) stripe(ctx, 4, 0.7, x, z, 0.07);
      for (const [px, z] of [[x - 2.6, WALK - 0.5], [x + 2.6, ROAD + 0.6]] as const) {
        ctx.solid.cyl(0.06, 0.06, 3.1, px, Y + 1.5, z, MAT.steel());
        ctx.solid.add(new THREE.BoxGeometry(0.95, 0.95, 0.06), std(0xf2c81e, 0.6), px, Y + 2.9, z, 0, 0, Math.PI / 4);
      }
      ctx.ground.flat(4, 1, x, Y + 0.02, WALK - 0.7, std(0xd8a32c, 0.9));
    }
    if (s.bus) {
      const f = new Frame(ctx, -18, WALK - 2.1, 0);
      f.box(4.6, 0.14, 1.7, 0, Y + 2.6, 0, std(0x1f5c8a, 0.5));
      for (const a of [-2.1, 2.1]) for (const c of [-0.7, 0.7]) f.box(0.1, 2.6, 0.1, a, Y + 1.3, c, MAT.steel());
      f.box(4.2, 1.7, 0.05, 0, Y + 1.45, -0.72, std(0xa8ccd8, 0.15, 0.2));
      f.box(3, 0.1, 0.5, 0, Y + 0.5, -0.4, MAT.wood());
      f.box(0.1, 0.5, 0.4, -1.2, Y + 0.25, -0.4, MAT.steel());
      f.box(0.1, 0.5, 0.4, 1.2, Y + 0.25, -0.4, MAT.steel());
      ctx.solid.cyl(0.05, 0.05, 3, -14.7, Y + 1.5, WALK - 0.5, MAT.steel());
      board(ctx, "BUS", "#ffffff", "#1f5c8a", 0.95, 0.7, -14.7, Y + 2.7, WALK - 0.36);
    }
    this.settle(ctx, this.dressing);
    this.wake(1);
  }

  /** The neighbours stand on the near walk, each on a spot coloured by how they feel about it. */
  neighbours(list: Voice[]) {
    const key = list.map((v) => v.who + v.mood).join();
    if (key === this.folk) return;
    this.folk = key;
    this.clear(this.people);
    list.forEach((v, i) => {
      const x = (i - (list.length - 1) / 2) * 5.2;
      const t = face(v.who, () => this.wake(0.1));
      // Bigger than life, so a phone can tell who is who.
      const tall = v.who === "glasses_backpack_student" ? 3.4 : 3.6;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, toneMapped: false }));
      const img = t.image as HTMLImageElement | undefined;
      m.scale.set(tall * (img?.width ? img.width / img.height : 0.36), tall, 1);
      m.position.set(x, Y + tall / 2, ROAD + 2);
      m.userData.tall = tall;
      const spot = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), new THREE.MeshBasicMaterial({ color: RING[v.mood], toneMapped: false }));
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(x, Y + 0.03, ROAD + 2);
      this.people.add(spot, m);
    });
    this.wake(0.6);
  }

  pick(lot: number | null) {
    this.ring.visible = lot !== null;
    if (lot !== null) this.ring.position.x = lotX(lot);
    // Up close the chosen lot comes to the middle; with the whole street in view nothing needs to move.
    this.aim = lot === null ? 0 : lotX(lot);
    this.wake(0.8);
  }

  private size() {
    const box = this.canvas.parentElement?.getBoundingClientRect();
    if (!box?.width || !box.height) return;
    this.renderer.setPixelRatio(this.dots);
    this.renderer.setSize(box.width, box.height, false);
    this.camera.aspect = box.width / box.height;
    this.camera.updateProjectionMatrix();
    this.wake(0.1);
  }

  /** Keep drawing for this many seconds. */
  private wake(s: number) {
    this.stir = Math.max(this.stir, performance.now() + s * 1000);
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.seen) return;
    const gap = now - this.last;
    // A machine that struggles gets a softer picture, and then a street that holds still.
    this.slow = gap < 1000 && gap > 90 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 5 && this.dots > 0.7) {
      this.slow = 0;
      this.dots = this.dots > 1 ? 1 : 0.7;
      this.calm = true;
      for (const l of this.lots) {
        l.born = 0;
        l.group.scale.y = 1;
      }
      this.renderer.setPixelRatio(this.dots);
      this.stir = Math.min(this.stir, now + 400);
    }
    const dt = Math.min(0.1, gap / 1000);
    this.last = now;
    for (const l of this.lots) {
      if (!l.born) continue;
      const t = Math.min(1, (now - l.born) / 420);
      l.group.scale.y = 0.05 + 0.95 * ease(Math.max(0, t));
      if (t >= 1) l.born = 0;
      this.renderer.shadowMap.needsUpdate = true;
    }
    LEAF_UNIFORMS.uTime.value = this.calm ? 0 : now / 1000;
    for (const p of this.people.children) {
      const tall = p.userData.tall as number | undefined;
      const img = tall ? ((p as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material.map?.image as HTMLImageElement | undefined) : undefined;
      if (tall && img?.width) p.scale.x = (tall * img.width) / img.height;
    }
    const near = Math.min(1, Math.max(0, (1 - this.zoom) / 0.35));
    const to = this.aim * near;
    this.at += (to - this.at) * (this.calm ? 1 : Math.min(1, dt * 6));
    const cam = this.camera;
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    // Far enough back that all five lots fit across, whatever the shape of the window.
    const far = Math.max((LOTS * LOT_W * 0.5 + 1.5) / (tan * cam.aspect), 16.5 / tan) * this.zoom;
    const y = 6.6;
    // A tall window looks down more, so it is filled with street and not with sky.
    const tip = THREE.MathUtils.clamp(0.235 + (2.1 - cam.aspect) * 0.2, 0.235, 0.42) + this.lift;
    cam.position.set(this.at + Math.sin(this.yaw) * Math.cos(tip) * far, y + Math.sin(tip) * far, 6 + Math.cos(this.yaw) * Math.cos(tip) * far);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = far + 70;
    fog.far = far + 420;
    cam.lookAt(this.at, y, 6);
    this.renderer.render(this.scene, cam);
    if (now < this.stir || Math.abs(to - this.at) > 0.02) this.raf = requestAnimationFrame(this.frame);
  };

  private down = (e: PointerEvent) => {
    this.held.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.moved = this.held.size > 1 ? 99 : 0;
  };
  private move = (e: PointerEvent) => {
    const p = this.held.get(e.pointerId);
    if (!p) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    const spread = () => {
      const [a, b] = [...this.held.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const was = spread();
    p.x = e.clientX;
    p.y = e.clientY;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.held.size > 1) this.setZoom(this.zoom * (was / Math.max(1, spread())));
    else if (this.moved > 6) {
      this.yaw = THREE.MathUtils.clamp(this.yaw - dx * 0.005, -0.85, 0.85);
      if (e.pointerType === "mouse") this.lift = THREE.MathUtils.clamp(this.lift + dy * 0.004, -0.2, 0.7);
    }
    this.wake(0.1);
  };
  private up = (e: PointerEvent) => {
    const had = this.held.delete(e.pointerId);
    if (!had || e.type === "pointercancel" || this.moved > 6) return;
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    const hit = ray.intersectObjects(this.lots.map((l) => l.group), true)[0];
    const lot = hit ? this.lots.findIndex((l) => l.group === hit.object.parent) : -1;
    if (lot >= 0) this.onPick(lot);
  };
  setZoom(z: number) {
    this.zoom = THREE.MathUtils.clamp(z, 0.4, 1.15);
    this.wake(0.8);
  }
  get near() {
    return this.zoom;
  }

  /** Numbers for the checks. */
  get drawn() {
    return { lots: this.lots.map((l) => l.use), calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, still: !this.raf };
  }
}

let made: PlanScene | null = null;
/** The street, built the first time it is asked for. */
export const theStreet = () => (made ??= new PlanScene());

const faces = new Map<string, THREE.Texture>();
export const HIS = new Set(["flatcap_grandpa", "glasses_backpack_student", "mechanic_coverall_man", "suit_briefcase_man", "denim_photographer", "sunday_suit_elder"]);
export const drawing = (who: string) => `/game-v2/characters/residents/${HIS.has(who) ? "male" : "female"}-${who}.webp`;
function face(who: string, ready: () => void) {
  let t = faces.get(who);
  if (!t) {
    t = new THREE.TextureLoader().load(drawing(who), ready);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    faces.set(who, t);
  }
  return t;
}
