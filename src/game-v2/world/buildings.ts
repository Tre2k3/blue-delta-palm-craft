import * as THREE from "three";
import { groundPatch, type GroundLook } from "../gfx/mirror";
import { tex } from "../gfx/tex";
import { addGround } from "./ground";
import { MAT, Frame, YAW, addSolid, bush, crownMat, emissiveMat, facade, globeLamp, hedge, myrtle, neon, painted, poolMat, sign, std, storefront, tiledBox, tree, type BuildCtx } from "./kit";
import { leafMat, plume } from "../gfx/foliage";
import { CURB, inRect, type Rect } from "./map";

const Y0 = CURB;

export type Crown = "flat" | "spire" | "band" | "ring" | "setback" | "pyramid";

/** Downtown tower. Lobby glass at the street, facade above, a crown that reads on the skyline. */
export function tower(ctx: BuildCtx, r: Rect, h: number, style: string, opts: { crown?: Crown; accent?: string; variant?: number; band?: number } = {}) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  const f = facade(ctx, style, opts.variant ?? 0);
  const lobby = 5.2;
  ctx.solid.walls(w, h - lobby, d, cx, Y0 + lobby, cz, f.mat, f.tileW, f.tileH, ctx.rand());
  const store = storefront(ctx, 40 + (opts.variant ?? 0), opts.accent ?? "#1c1c1f", true);
  const faces: [number, number, number, number][] = [
    [w, cx, r.maxZ, YAW.south],
    [w, cx, r.minZ, YAW.north],
    [d, r.maxX, cz, YAW.east],
    [d, r.minX, cz, YAW.west],
  ];
  for (const [len, x, z, yaw] of faces) ctx.solid.wall(len, lobby, x, Y0 + lobby / 2, z, store, yaw, Math.max(1, Math.round(len / 9)), 1);
  ctx.solid.box(w + 0.5, 0.4, d + 0.5, cx, Y0 + lobby, cz, MAT.darkConcrete());
  ctx.solid.flat(w, d, cx, Y0 + h, cz, MAT.roof());
  ctx.solid.box(w, 1.1, 0.4, cx, Y0 + h + 0.55, r.maxZ - 0.2, MAT.darkConcrete());
  ctx.solid.box(w, 1.1, 0.4, cx, Y0 + h + 0.55, r.minZ + 0.2, MAT.darkConcrete());
  ctx.solid.box(0.4, 1.1, d, r.maxX - 0.2, Y0 + h + 0.55, cz, MAT.darkConcrete());
  ctx.solid.box(0.4, 1.1, d, r.minX + 0.2, Y0 + h + 0.55, cz, MAT.darkConcrete());
  const top = Y0 + h;
  const crown = opts.crown ?? "flat";
  const bandColor = opts.band ?? 0xffc878;
  if (crown === "band") {
    ctx.solid.box(w + 0.3, 1.1, d + 0.3, cx, top - 1.2, cz, emissiveMat(ctx, bandColor, 0.1, 1.5));
  } else if (crown === "spire") {
    ctx.solid.box(w * 0.62, 7, d * 0.62, cx, top + 3.5, cz, f.mat);
    ctx.solid.add(new THREE.ConeGeometry(Math.min(w, d) * 0.46, 16, 4), MAT.darkConcrete(), cx, top + 15, cz, Math.PI / 4);
    ctx.solid.cyl(0.12, 0.12, 12, cx, top + 29, cz, MAT.steel(), 5);
    ctx.solid.add(new THREE.SphereGeometry(0.5, 8, 6), emissiveMat(ctx, 0xff2a1a, 0.6, 3.4), cx, top + 35.2, cz);
    ctx.solid.box(w * 0.64, 0.6, d * 0.64, cx, top + 6.8, cz, emissiveMat(ctx, bandColor, 0.1, 1.5));
  } else if (crown === "ring") {
    ctx.solid.add(new THREE.CylinderGeometry(Math.min(w, d) * 0.42, Math.min(w, d) * 0.42, 5.5, 20, 1, true), std(0xdedad0, 0.6), cx, top + 2.75, cz);
    ctx.solid.add(new THREE.CylinderGeometry(Math.min(w, d) * 0.43, Math.min(w, d) * 0.43, 0.7, 20, 1, true), emissiveMat(ctx, bandColor, 0.1, 1.5), cx, top + 5.1, cz);
  } else if (crown === "setback") {
    ctx.solid.walls(w * 0.7, 10, d * 0.7, cx, top, cz, f.mat, f.tileW, f.tileH, 0.3);
    ctx.solid.flat(w * 0.7, d * 0.7, cx, top + 10, cz, MAT.roof());
    ctx.solid.cyl(0.1, 0.1, 9, cx, top + 14.5, cz, MAT.steel(), 5);
    ctx.solid.add(new THREE.SphereGeometry(0.4, 8, 6), emissiveMat(ctx, 0xff2a1a, 0.6, 3.4), cx, top + 19.2, cz);
  } else if (crown === "pyramid") {
    ctx.solid.add(new THREE.ConeGeometry(Math.min(w, d) * 0.72, 12, 4), emissiveMat(ctx, 0x2a8a4a, 0.08, 0.9), cx, top + 6, cz, Math.PI / 4);
  } else {
    ctx.solid.box(w * 0.3, 2.4, d * 0.25, cx - w * 0.15, top + 1.2, cz + d * 0.1, MAT.darkConcrete());
    ctx.solid.box(w * 0.18, 1.6, d * 0.2, cx + w * 0.22, top + 0.8, cz - d * 0.2, MAT.steel());
  }
  addSolid(ctx, r.minX, r.maxX, r.minZ, r.maxZ);
}

const SHOP_NAMES = [
  ["BLUE NOTE", "#3aa0ff"],
  ["SOUL KITCHEN", "#ff5a36"],
  ["DELTA JUKE", "#ffb400"],
  ["BIG RIVER BBQ", "#ff3b3b"],
  ["LIVE MUSIC", "#39ff14"],
  ["MIDNIGHT BLUES", "#7a6cff"],
  ["MOJO HAND", "#ff4fd8"],
  ["901 RECORDS", "#ffd23a"],
  ["CATFISH & HONEY", "#ff8a1e"],
  ["THE JUKE JOINT", "#35e0d0"],
  ["RIBS & WINGS", "#ff3b3b"],
  ["BLUFF CITY", "#39ff14"],
  ["HOT WINGS", "#ffb400"],
  ["DAIQUIRIS", "#ff4fd8"],
  ["SOUTH MAIN", "#3aa0ff"],
  ["VINYL & VIBES", "#7a6cff"],
] as const;
const BLADES = [
  ["BLUES", "#3aa0ff"],
  ["BBQ", "#ff3b3b"],
  ["LIVE", "#39ff14"],
  ["JUKE", "#ffb400"],
  ["SOUL", "#ff4fd8"],
  ["901", "#39ff14"],
] as const;
const AWNING = [0x7a1f1f, 0x1f4a2c, 0x1d2f55, 0x5a3a12, 0x2b2b2e, 0x6a1f4a];
const SHOP_BRICK = ["brickRed", "brickBrown", "brickCream", "brickDark"];

/**
 * A run of old storefronts along an east-west street. `face` is the way the fronts look.
 * Each one gets its own brick, awning, neon and a spill of light on the wet street.
 */
export function shopRow(ctx: BuildCtx, x0: number, x1: number, frontZ: number, face: "north" | "south", depth: number, seed: number) {
  const dir = face === "south" ? 1 : -1;
  const r = ctx.rand;
  let x = x0;
  let n = seed;
  while (x < x1 - 4) {
    let u = 8 + Math.floor(r() * 5);
    if (x1 - (x + u) < 7) u = x1 - x;
    const floors = 2 + (r() > 0.45 ? 1 : 0);
    const h = 4.4 + floors * 3.6;
    const cx = x + u / 2;
    const cz = frontZ - dir * (depth / 2);
    const f = new Frame(ctx, cx, frontZ, face === "south" ? YAW.south : YAW.north);
    const brick = facade(ctx, SHOP_BRICK[n % SHOP_BRICK.length]!, n % 3);
    ctx.solid.walls(u, h - 4.2, depth, cx, Y0 + 4.2, cz, brick.mat, brick.tileW, brick.tileH, r());
    ctx.solid.walls(u, 4.2, depth, cx, Y0, cz, MAT.brick("#2a2220", 3), 4, 4);
    const [name, color] = SHOP_NAMES[n % SHOP_NAMES.length]!;
    const awn = AWNING[n % AWNING.length]!;
    f.wall(u - 0.5, 3.7, 0, Y0 + 1.85, 0.05, storefront(ctx, n % 7, `#${awn.toString(16).padStart(6, "0")}`), ctx.solid, 0, 1, 1);
    f.add(new THREE.BoxGeometry(u - 0.8, 0.1, 1.9), std(awn, 0.8), 0, Y0 + 3.75, 0.95, ctx.solid, 0, 0.3);
    f.wall(Math.min(u - 1.4, 6.4), 1.35, 0, Y0 + 5.2, 0.14, neon(ctx, name, color), ctx.flat);
    f.box(u + 0.2, 0.5, 0.6, 0, Y0 + h - 0.1, -0.05, MAT.darkConcrete());
    f.flat(u, depth, 0, Y0 + h, -depth / 2, MAT.roof(), ctx.solid);
    if (r() > 0.4) f.box(1.6, 1, 1.4, (r() - 0.5) * (u - 3), Y0 + h + 0.5, -depth * 0.6, MAT.steel());
    // Light out of the window onto the walk, and the sign smeared down the wet street.
    f.flat(u - 0.6, 4.2, 0, Y0 + 0.02, 2.2, poolMat(ctx, 0xffb066, 0.34), ctx.flat);
    f.flat(Math.min(u, 6), 8, 0, 0.03, 8.2, poolMat(ctx, new THREE.Color(color).getHex(), 0.26), ctx.flat);
    f.lamp(0, Y0 + 4.6, 1.2, new THREE.Color(color).getHex());
    if (n % 2 === 0) {
      const [word, bc] = BLADES[(n >> 1) % BLADES.length]!;
      const mat = neon(ctx, word, bc, { w: 256, h: 128 });
      const bx = u / 2 - 0.9;
      f.box(0.12, 1.25, 2.0, bx, Y0 + 7.2, 1.15, MAT.black());
      f.wall(1.9, 1.15, bx + 0.07, Y0 + 7.2, 1.15, mat, ctx.flat, Math.PI / 2);
      f.wall(1.9, 1.15, bx - 0.07, Y0 + 7.2, 1.15, mat, ctx.flat, -Math.PI / 2);
    }
    x += u;
    n += 1;
  }
  addSolid(ctx, x0, x1, frontZ - dir * depth, frontZ);
}

/** Brick or concrete mid-rise with a shop at the street on the chosen faces. */
export function midrise(
  ctx: BuildCtx,
  r: Rect,
  h: number,
  style: string,
  opts: { shops?: ("north" | "south" | "east" | "west")[]; accent?: number; variant?: number; sign?: { text: string; color: string; face: "north" | "south" | "east" | "west"; y?: number; w?: number } } = {},
) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  const f = facade(ctx, style, opts.variant ?? 0);
  ctx.solid.walls(w, h, d, cx, Y0, cz, f.mat, f.tileW, f.tileH, ctx.rand());
  ctx.solid.flat(w, d, cx, Y0 + h, cz, MAT.roof());
  ctx.solid.box(w + 0.3, 0.6, d + 0.3, cx, Y0 + h - 0.1, cz, MAT.darkConcrete());
  ctx.solid.box(Math.min(3, w * 0.3), 1.4, Math.min(2.4, d * 0.3), cx + w * 0.18, Y0 + h + 0.7, cz - d * 0.15, MAT.steel());
  const accent = opts.accent ?? 0x2b2b2e;
  const face = (side: "north" | "south" | "east" | "west") => {
    if (side === "south") return { len: w, f: new Frame(ctx, cx, r.maxZ, YAW.south) };
    if (side === "north") return { len: w, f: new Frame(ctx, cx, r.minZ, YAW.north) };
    if (side === "east") return { len: d, f: new Frame(ctx, r.maxX, cz, YAW.east) };
    return { len: d, f: new Frame(ctx, r.minX, cz, YAW.west) };
  };
  for (const side of opts.shops ?? []) {
    const s = face(side);
    const bays = Math.max(1, Math.round(s.len / 9));
    s.f.wall(s.len - 0.4, 3.8, 0, Y0 + 1.9, 0.05, storefront(ctx, (opts.variant ?? 0) + bays, `#${accent.toString(16).padStart(6, "0")}`), ctx.solid, 0, bays, 1);
    s.f.add(new THREE.BoxGeometry(s.len - 0.6, 0.1, 1.6), std(accent, 0.8), 0, Y0 + 3.9, 0.8, ctx.solid, 0, 0.26);
    s.f.flat(s.len - 0.6, 4, 0, Y0 + 0.02, 2.1, poolMat(ctx, 0xffb066, 0.3), ctx.flat);
  }
  if (opts.sign) {
    const s = face(opts.sign.face);
    const sw = opts.sign.w ?? Math.min(s.len - 2, 9);
    s.f.wall(sw, sw * 0.26, 0, Y0 + (opts.sign.y ?? 5.4), 0.16, neon(ctx, opts.sign.text, opts.sign.color), ctx.flat);
    s.f.flat(sw, 8, 0, 0.03, 8, poolMat(ctx, new THREE.Color(opts.sign.color).getHex(), 0.24), ctx.flat);
    s.f.lamp(0, Y0 + 4.8, 1.4, new THREE.Color(opts.sign.color).getHex());
  }
  addSolid(ctx, r.minX, r.maxX, r.minZ, r.maxZ);
}

/** Open-deck parking garage. */
export function garage(ctx: BuildCtx, r: Rect, levels: number) {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  for (let i = 0; i <= levels; i++) {
    const y = Y0 + i * 3.2;
    ctx.solid.box(w, 0.35, d, cx, y + 0.18, cz, MAT.concrete());
    if (i > 0) {
      ctx.solid.box(w + 0.2, 1, 0.25, cx, y + 0.7, r.maxZ, MAT.concrete());
      ctx.solid.box(w + 0.2, 1, 0.25, cx, y + 0.7, r.minZ, MAT.concrete());
      ctx.solid.box(0.25, 1, d, r.maxX, y + 0.7, cz, MAT.concrete());
      ctx.solid.box(0.25, 1, d, r.minX, y + 0.7, cz, MAT.concrete());
    }
  }
  for (const x of [r.minX + 0.4, cx, r.maxX - 0.4]) {
    for (const z of [r.minZ + 0.4, cz, r.maxZ - 0.4]) ctx.solid.box(0.7, levels * 3.2, 0.7, x, Y0 + levels * 1.6, z, MAT.concrete());
  }
  ctx.solid.wall(6, 1.4, cx, Y0 + levels * 3.2 + 1.6, r.maxZ + 0.2, neon(ctx, "PARK", "#3aa0ff", { w: 256, h: 96 }), YAW.south);
  addSolid(ctx, r.minX, r.maxX, r.minZ, r.maxZ);
}

const SIDING = ["#d9cfb8", "#8fa58a", "#9fb7c9", "#d9c06a", "#e8e4dc", "#b5705a", "#c9b29a", "#7f95a8"];
const DOORS = [0x7a1f1f, 0x1d3a5a, 0x1f4a2c, 0x2b2b2e, 0xd8a93a];

export function resetBuildings() {
  /* Nothing is kept between cities: every shared material hangs off the city that made it. */
}

/** A gable end `width` across and `rise` high, tiled in metres. Faces +Z. */
function gableGeo(width: number, rise: number, tile = 1.8) {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([-width / 2, 0, 0, width / 2, 0, 0, 0, rise, 0]);
  g.setAttribute("position", new THREE.BufferAttribute(v, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, width / tile, 0, width / 2 / tile, rise / tile]), 2));
  g.setIndex([0, 1, 2]);
  g.computeVertexNormals();
  return g;
}

/**
 * Craftsman bungalow, the house on the neighbourhood board: painted clapboard, a wide gable to
 * the street, a deep porch on brick piers with tapered white posts, lit sash windows, ferns
 * hung along the eave, flower beds, a walk and a mailbox. Origin is the middle of the
 * footprint; `yaw` turns the porch to the street. Returns the spot in front of the door.
 */
export function house(ctx: BuildCtx, x: number, z: number, yaw: number, n: number, opts: { w?: number; d?: number; hero?: boolean } = {}) {
  const w = opts.w ?? 10.5;
  const d = opts.d ?? 8.2;
  const hero = !!opts.hero;
  const f = new Frame(ctx, x, z, yaw);
  const base = 0.5;
  const wallH = 3.05;
  const wall = painted("siding", hero ? 0x9a7f64 : new THREE.Color(SIDING[n % SIDING.length]!).getHex(), 0.82, 1);
  const roof = painted("shingles", hero ? 0xc4c0c4 : [0xc4b0a4, 0xb8bcc4, 0xc8ac9a, 0xb4bac0][n % 4]!, 0.95, 1);
  const brick = painted("promenade", 0xc07a5e, 0.9);
  const trim = MAT.white();
  const pd = 2.5;
  const front = d / 2;
  // Every house on the street gets a full-width porch or one across two thirds of it.
  const pw = hero ? w + 0.2 : w * (n % 3 === 1 ? 0.96 : 0.68);
  f.add(tiledBox(w + 0.4, base, d + 0.4, 1.4), brick, 0, Y0 + base / 2, 0);
  f.add(tiledBox(w, wallH, d, 1.8), wall, 0, Y0 + base + wallH / 2, 0);
  f.box(w + 0.08, 0.16, d + 0.08, 0, Y0 + base + 0.08, 0, trim);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.17, wallH, 0.17, sx * (w / 2 - 0.05), Y0 + base + wallH / 2, sz * (d / 2 - 0.05), trim);

  // The big roof, ridge running back from the street. It reaches out over the porch.
  const eave = Y0 + base + wallH;
  const run = w / 2 + 0.7;
  const rise = hero ? 3.3 : 2.5 + (n % 3) * 0.25;
  const slope = Math.hypot(run, rise);
  const pitch = Math.atan2(rise, run);
  const over = hero || n % 2 === 0;
  const z0 = -d / 2 - 0.6;
  const z1 = over ? front + pd * (hero ? 0.42 : 0.2) : front + 0.55;
  const deep = z1 - z0;
  for (const s of [-1, 1]) {
    f.add(tiledBox(slope, 0.14, deep, 2.2, true), roof, (s * run) / 2, eave + rise / 2 - 0.02, (z0 + z1) / 2, ctx.solid, 0, 0, -s * pitch);
    // Barge boards up the gable, and a gutter down the side.
    f.add(new THREE.BoxGeometry(slope + 0.06, 0.24, 0.09), trim, (s * run) / 2, eave + rise / 2 - 0.05, z1 + 0.02, ctx.solid, 0, 0, -s * pitch);
    f.add(new THREE.BoxGeometry(slope + 0.06, 0.24, 0.09), trim, (s * run) / 2, eave + rise / 2 - 0.05, z0 - 0.02, ctx.solid, 0, 0, -s * pitch);
    f.box(0.13, 0.11, deep, s * (run + 0.02), eave - 0.02, (z0 + z1) / 2, trim);
    f.box(0.08, wallH, 0.08, s * (w / 2 + 0.06), Y0 + base + wallH / 2, front - 0.12, trim);
  }
  f.box(0.3, 0.12, deep, 0, eave + rise + 0.03, (z0 + z1) / 2, roof);
  const gw = w * 0.985;
  const gr = (rise * gw) / (2 * run);
  const lift = rise - gr - 0.04;
  f.add(gableGeo(gw, gr), wall, 0, eave + lift * 0.5, z1 - 0.34);
  f.add(gableGeo(gw, gr), wall, 0, eave + lift * 0.5, -d / 2 - 0.02, ctx.solid, Math.PI);
  if (over) f.box(w, 0.1, z1 - 0.34 - front, 0, eave + 0.03, (front + z1 - 0.34) / 2, trim);
  f.box(gw, 0.2, 0.1, 0, eave + 0.08, z1 - 0.3, trim);
  // Louvre in the gable, and knee braces under the barge boards.
  f.box(1.1, 1.24, 0.08, 0, eave + rise * 0.42, z1 - 0.3, trim);
  for (let i = 0; i < 7; i++) f.add(new THREE.BoxGeometry(0.8, 0.09, 0.05), std(0xcfc8ba, 0.8), 0, eave + rise * 0.42 - 0.39 + i * 0.13, z1 - 0.25, ctx.solid, 0, 0.5);
  for (const s of [-0.66, 0, 0.66]) {
    const bx = s * run;
    const by = eave + rise * (1 - Math.abs(s)) - 0.24;
    f.box(0.12, 0.12, 0.42, bx, by, z1 - 0.18, trim);
    f.add(new THREE.BoxGeometry(0.1, 0.1, 0.5), trim, bx, by - 0.2, z1 - 0.18, ctx.solid, 0, 0.8);
  }
  f.add(tiledBox(0.95, 2.6, 0.95, 1.2), brick, w * 0.27, eave + rise * 0.72, -d * 0.2);
  f.box(1.12, 0.16, 1.12, w * 0.27, eave + rise * 0.72 + 1.34, -d * 0.2, MAT.concrete());

  // Porch: deck, brick piers, tapered posts, beam, its own low roof.
  f.add(tiledBox(pw, 0.12, pd, 1.6), painted("planks", 0xb9aea2, 0.8), 0, Y0 + base - 0.06, front + pd / 2);
  f.add(tiledBox(pw, base - 0.12, 0.2, 1.4), brick, 0, Y0 + (base - 0.12) / 2, front + pd - 0.1);
  const beam = Y0 + base + 2.62;
  f.box(pw + 0.2, 0.34, 0.22, 0, beam + 0.12, front + pd - 0.22, trim);
  f.box(pw, 0.06, pd, 0, beam + 0.27, front + pd / 2, std(0xdfe6e4, 0.9));
  const pr = 0.62;
  const plen = Math.hypot(pd + 0.55, pr);
  f.add(tiledBox(pw + 0.7, 0.12, plen, 2.2), roof, 0, beam + 0.34 + pr / 2, front + (pd + 0.55) / 2, ctx.solid, 0, Math.atan2(pr, pd + 0.55));
  f.box(pw + 0.74, 0.16, 0.08, 0, beam + 0.33, front + pd + 0.56, trim);
  const gap = 1.05;
  const posts = pw > 7 ? [-pw / 2 + 0.3, -gap - 0.42, gap + 0.42, pw / 2 - 0.3] : [-pw / 2 + 0.3, pw / 2 - 0.3];
  const pz = front + pd - 0.26;
  for (const px of posts) {
    f.add(tiledBox(0.62, 1.12, 0.62, 1.2), brick, px, Y0 + base + 0.56 - 0.1, pz);
    f.box(0.74, 0.08, 0.74, px, Y0 + base + 1.05, pz, trim);
    f.add(new THREE.CylinderGeometry(0.2, 0.31, 1.44, 4), trim, px, Y0 + base + 1.8, pz, ctx.solid, Math.PI / 4);
    f.box(0.44, 0.1, 0.44, px, Y0 + base + 2.55, pz, trim);
  }
  // Rails between the piers, open in front of the steps.
  const rail = (a: number, b: number) => {
    const len = b - a;
    if (len < 0.5) return;
    f.box(len, 0.07, 0.09, (a + b) / 2, Y0 + base + 0.84, pz, trim);
    f.box(len, 0.05, 0.07, (a + b) / 2, Y0 + base + 0.14, pz, trim);
    for (let k = 1; k < len / 0.16; k++) f.box(0.045, 0.68, 0.045, a + k * 0.16, Y0 + base + 0.49, pz, trim);
  };
  if (posts.length === 4) {
    rail(posts[0]! + 0.31, posts[1]! - 0.31);
    rail(posts[2]! + 0.31, posts[3]! - 0.31);
  } else {
    rail(posts[0]! + 0.31, -gap);
    rail(gap, posts[1]! - 0.31);
  }
  for (let i = 0; i < 3; i++) f.box(1.9, 0.17, 0.36, 0, Y0 + base - 0.165 * (i + 1) + 0.08, front + pd + 0.18 + i * 0.36, MAT.concrete());

  // Door and windows.
  const dz = front + 0.03;
  f.box(1.42, 2.44, 0.1, 0, Y0 + base + 1.22, dz, trim);
  f.box(1.0, 2.12, 0.1, 0, Y0 + base + 1.06, dz + 0.05, std(hero ? 0x17171a : DOORS[n % DOORS.length]!, 0.45));
  for (const px of [-0.23, 0.23]) for (const [py, ph] of [[0.55, 0.62], [1.32, 0.5]] as const) f.box(0.32, ph, 0.03, px, Y0 + base + py, dz + 0.11, std(hero ? 0x232327 : DOORS[n % DOORS.length]!, 0.7));
  f.box(0.78, 0.2, 0.03, 0, Y0 + base + 1.88, dz + 0.11, emissiveMat(ctx, 0xffb766, 0.3, 1.5));
  f.add(new THREE.SphereGeometry(0.045, 8, 6), MAT.gold(), 0.38, Y0 + base + 1.02, dz + 0.14);
  if (hero) f.wall(0.44, 0.28, 0, Y0 + base + 1.52, dz + 0.14, crownMat(ctx), ctx.flat);
  const win = (lx: number, lz: number, localYaw: number, ww = 1.15) => {
    const cs = Math.cos(localYaw);
    const sn = Math.sin(localYaw);
    const at = (u: number, out: number): [number, number] => [lx + u * cs + out * sn, lz - u * sn + out * cs];
    const cy = Y0 + base + 1.72;
    const put = (bw: number, bh: number, bd: number, u: number, y: number, out: number, m: THREE.Material, batch = ctx.solid) => {
      const [px, qz] = at(u, out);
      f.box(bw, bh, bd, px, y, qz, m, batch, localYaw);
    };
    put(ww + 0.3, 1.94, 0.07, 0, cy, 0.02, trim);
    const [gx, gz] = at(0, 0.062);
    f.wall(ww, 1.62, gx, cy, gz, sashMat(ctx, Math.abs(n + Math.round(lx * 3)) % 3), ctx.solid, localYaw);
    put(ww + 0.44, 0.09, 0.2, 0, cy - 0.98, 0.08, trim);
    put(ww + 0.4, 0.1, 0.13, 0, cy + 1, 0.05, trim);
  };
  win(-w * 0.31, front, 0, 1.5);
  win(w * 0.31, front, 0, 1.5);
  for (const lz of [-d * 0.22, d * 0.22]) {
    win(w / 2, lz, Math.PI / 2);
    win(-w / 2, lz, -Math.PI / 2);
  }
  win(-w * 0.25, -front, Math.PI);
  win(w * 0.2, -front, Math.PI);
  // Porch lights either side of the door, and what they throw on the boards.
  for (const s of [-1.02, 1.02]) {
    f.box(0.14, 0.1, 0.14, s, Y0 + base + 2.14, dz + 0.1, MAT.black());
    f.add(new THREE.CylinderGeometry(0.075, 0.05, 0.22, 6), emissiveMat(ctx, 0xffc27a, 0.9, 3.2), s, Y0 + base + 1.98, dz + 0.12);
  }
  f.flat(pw * 0.9, pd, 0, Y0 + base + 0.012, front + pd / 2, poolMat(ctx, 0xffa850, 0.5), ctx.flat);
  f.flat(5, 4, 0, Y0 + 0.02, front + pd + 1.6, poolMat(ctx, 0xffb46a, 0.26), ctx.flat);
  f.lamp(0, Y0 + base + 2, front + 1, 0xffb870);

  // What hangs and stands on the porch.
  const leaf = (lx: number, y: number, lz: number, k: number, kind: "fern" | "flowers" | "hedge", size: number, tall = 0.6) =>
    ctx.solid.add(plume(k, tall), leafMat(kind), f.wx(lx, lz), y, f.wz(lx, lz), k, 0, 0, size);
  const hung = posts.length === 4 ? [(posts[0]! + posts[1]!) / 2, (posts[2]! + posts[3]!) / 2] : [-1.5, 1.5];
  hung.forEach((px, k) => {
    f.box(0.012, 0.44, 0.012, px, beam - 0.25, pz - 0.1, MAT.black());
    f.add(new THREE.CylinderGeometry(0.2, 0.13, 0.17, 10), std(0x4a3426, 0.9), px, beam - 0.52, pz - 0.1);
    leaf(px, beam - 0.62, pz - 0.1, k, "fern", 0.95, 0.3);
  });
  if (hero || n % 2) {
    const cx = -w * 0.3;
    f.box(0.62, 0.05, 0.56, cx, Y0 + base + 0.42, front + 1, MAT.darkWood());
    for (const s of [-0.27, 0.27]) {
      f.box(0.05, 0.42, 0.05, cx + s, Y0 + base + 0.21, front + 1.24, MAT.darkWood());
      f.box(0.05, 1.14, 0.05, cx + s, Y0 + base + 0.57, front + 0.74, MAT.darkWood());
      f.box(0.07, 0.04, 0.56, cx + s, Y0 + base + 0.64, front + 1, MAT.darkWood());
      f.box(0.05, 0.05, 0.92, cx + s, Y0 + base + 0.04, front + 1, MAT.darkWood());
    }
    for (let k = -2; k <= 2; k++) f.box(0.07, 0.66, 0.03, cx + k * 0.1, Y0 + base + 0.8, front + 0.73, MAT.darkWood());
  }
  for (const s of [-1.25, 1.25]) {
    f.add(new THREE.CylinderGeometry(0.2, 0.14, 0.32, 10), std(0xa85a38, 0.9), s, Y0 + 0.16, front + pd + 0.55);
    leaf(s, Y0 + 0.26, front + pd + 0.55, 2, "flowers", 0.75, 0.6);
  }

  // Beds under the porch, clipped hedge down the sides, the walk, the mailbox.
  f.flat(1.5, 5.4, 0, Y0 + 0.012, front + pd + 3.6, MAT.lotConcrete(ctx.glow), ctx.ground, 3);
  const fx = (lx: number, lz: number): [number, number] => [f.wx(lx, lz), f.wz(lx, lz)];
  for (const s of [-1, 1]) {
    const a = 1.7;
    const b = pw / 2 + 0.2;
    for (let k = 0; a + k * 0.8 < b; k++) leaf(s * (a + k * 0.8), Y0 - 0.06, front + pd + 0.55 + (k % 2) * 0.3, k + n, k % 3 === 2 ? "hedge" : "flowers", 1.35, 0.4);
    hedge(ctx, ...fx(s * (w / 2 + 0.7), 0.4), d - 1, yaw + Math.PI / 2, Y0, "hedge", 0.8);
  }
  if (hero || n % 3 !== 2) {
    const s = n % 2 ? -1 : 1;
    myrtle(ctx, ...fx(s * (w / 2 + 1.5), front + pd + 1), 0.52, Y0);
  }
  const mb = front + pd + 5.3;
  f.box(0.1, 1.05, 0.1, 1.15, Y0 + 0.52, mb, MAT.wood());
  f.box(0.28, 0.24, 0.5, 1.15, Y0 + 1.14, mb, MAT.black());
  f.add(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 12, 1, false, 0, Math.PI), MAT.black(), 1.15, Y0 + 1.26, mb, ctx.solid, 0, Math.PI / 2, Math.PI / 2);
  for (const s of [-1, 1]) f.wall(0.26, 0.16, 1.15 + s * 0.146, Y0 + 1.17, mb, crownMat(ctx), ctx.flat, (s * Math.PI) / 2);

  // The dice the yard always rolled, so what is planted along the block stays where it was.
  for (const lx of [-w * 0.36, -w * 0.18, w * 0.2, w * 0.38]) bush(ctx, ...fx(lx, front + pd + 1.5), 0.6 + ctx.rand() * 0.3, Y0);
  if (hero || ctx.rand() > 0.45) tree(ctx, ...fx(w * 0.52 * (n % 2 ? 1 : -1), front + pd + 3.6), 1.1, Y0);
  f.solid(-w / 2, w / 2, -d / 2, d / 2);
  // The porch is a step up. Register it so feet land on the deck.
  const corners = [fx(-pw / 2, front), fx(pw / 2, front + pd)];
  addGround({
    minX: Math.min(corners[0]![0], corners[1]![0]),
    maxX: Math.max(corners[0]![0], corners[1]![0]),
    minZ: Math.min(corners[0]![1], corners[1]![1]),
    maxZ: Math.max(corners[0]![1], corners[1]![1]),
    y: Y0 + base,
  });
  const door = fx(0, front + 0.9);
  const walk = fx(0, front + pd + 2.4);
  return { door: { x: door[0], z: door[1] }, walk: { x: walk[0], z: walk[1] } };
}

const sashes = new WeakMap<object, THREE.MeshStandardMaterial[]>();
/** A lit sash window: panes, a curtain drawn back, a lamp somewhere in the room. */
function sashMat(ctx: BuildCtx, k: number) {
  let set = sashes.get(ctx.glow);
  if (!set) {
    set = [0, 1, 2].map((v) => {
      const draw = (bright: boolean) =>
        tex(
          192,
          256,
          (g, w, h) => {
            const grd = g.createLinearGradient(0, 0, 0, h);
            grd.addColorStop(0, bright ? "#ffd48a" : "#4a6076");
            grd.addColorStop(1, bright ? "#c87a34" : "#1e2a36");
            g.fillStyle = grd;
            g.fillRect(0, 0, w, h);
            if (bright) {
              const l = g.createRadialGradient(w * (0.3 + v * 0.2), h * 0.42, 4, w * (0.3 + v * 0.2), h * 0.42, 110);
              l.addColorStop(0, "#fff6da");
              l.addColorStop(1, "rgba(255,190,100,0)");
              g.fillStyle = l;
              g.fillRect(0, 0, w, h);
              if (v === 1) {
                g.fillStyle = "rgba(70,34,14,0.6)";
                g.beginPath();
                g.arc(w * 0.34, h * 0.56, 15, 0, 7);
                g.fill();
                g.fillRect(w * 0.22, h * 0.64, 46, 100);
              }
            }
            g.fillStyle = bright ? "rgba(255,236,200,0.62)" : "rgba(228,222,208,0.72)";
            for (const s of [0, 1]) {
              g.beginPath();
              g.moveTo(s * w, 0);
              g.lineTo(w * (s ? 0.52 : 0.48), 0);
              g.quadraticCurveTo(w * (s ? 0.66 : 0.34), h * 0.55, w * (s ? 0.86 : 0.14), h);
              g.lineTo(s * w, h);
              g.fill();
            }
            g.fillStyle = bright ? "#3a2412" : "#ece6d8";
            g.fillRect(0, 0, w, 7);
            g.fillRect(0, h - 7, w, 7);
            g.fillRect(0, 0, 7, h);
            g.fillRect(w - 7, 0, 7, h);
            g.fillRect(0, h / 2 - 5, w, 10);
            g.fillRect(w / 2 - 3, 0, 6, h / 2);
          },
          { repeat: false },
        );
      const m = new THREE.MeshStandardMaterial({ map: draw(false), emissiveMap: draw(true), emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.22, metalness: 0.1 });
      ctx.glow.emissive(m, 0.05, 1.15);
      return m;
    });
    sashes.set(ctx.glow, set);
  }
  return set[k]!;
}

/** Painted wall mural. */
export function mural(ctx: BuildCtx, x: number, z: number, yaw: number, w: number, h: number, kind: "love" | "901" | "soul") {
  const map = tex(
    512,
    256,
    (g, W, H) => {
      const grd = g.createLinearGradient(0, 0, W, H);
      if (kind === "love") {
        grd.addColorStop(0, "#f2d24a");
        grd.addColorStop(1, "#e8742c");
      } else if (kind === "901") {
        grd.addColorStop(0, "#0e3b24");
        grd.addColorStop(1, "#0a1a12");
      } else {
        grd.addColorStop(0, "#2a1a4a");
        grd.addColorStop(1, "#b02a5a");
      }
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      g.textAlign = "center";
      g.textBaseline = "middle";
      if (kind === "love") {
        g.fillStyle = "#17110e";
        g.font = '900 150px "Bebas Neue", Impact, sans-serif';
        g.fillText("I", 70, 132);
        g.fillStyle = "#d01f2e";
        g.beginPath();
        g.moveTo(170, 96);
        g.bezierCurveTo(170, 50, 108, 50, 108, 104);
        g.bezierCurveTo(108, 150, 170, 180, 170, 204);
        g.bezierCurveTo(170, 180, 232, 150, 232, 104);
        g.bezierCurveTo(232, 50, 170, 50, 170, 96);
        g.fill();
        g.fillStyle = "#17110e";
        g.font = '900 132px "Bebas Neue", Impact, sans-serif';
        g.fillText("MEMPHIS", 378, 134);
      } else if (kind === "901") {
        g.fillStyle = "#39ff14";
        g.font = '900 210px "Bebas Neue", Impact, sans-serif';
        g.fillText("901", W / 2, 118);
        g.fillStyle = "#e0b33a";
        g.font = '700 40px "Bebas Neue", Impact, sans-serif';
        g.fillText("GRIND · HUSTLE · SACK", W / 2, 222);
      } else {
        g.fillStyle = "#ffd23a";
        g.font = '900 120px "Bebas Neue", Impact, sans-serif';
        g.fillText("SOULSVILLE", W / 2, 100);
        g.fillStyle = "#ffffff";
        g.font = '700 54px "Bebas Neue", Impact, sans-serif';
        g.fillText("HOME OF THE BLUES", W / 2, 196);
      }
    },
    { repeat: false },
  );
  ctx.solid.wall(w, h, x, Y0 + h / 2 + 0.6, z, new THREE.MeshStandardMaterial({ map, roughness: 0.9 }), yaw);
}

/** Flat lot surface inside the sidewalks. */
export function lotSurface(ctx: BuildCtx, r: Rect, kind: LotKind) {
  lotMat(ctx, kind);
  if (kind === "grass") lawns.push(r);
  laid.push({ r, kind });
}

type LotKind = "parking" | "grass" | "plaza" | "concrete" | "pavers";
const laid: { r: Rect; kind: LotKind | null }[] = [];
const LOT_TILE: Record<LotKind, number> = { grass: 4, plaza: 6, pavers: 3, concrete: 8, parking: 8 };

/** A lot whose builder lays its own lawn, and its paths and water over that: nothing is poured there. */
export function ownLawn(ctx: BuildCtx, r: Rect) {
  lawns.push(r);
  laid.push({ r, kind: null });
  ctx.ground.flat(r.maxX - r.minX, r.maxZ - r.minZ, (r.minX + r.maxX) / 2, Y0 + 0.004, (r.minZ + r.maxZ) / 2, MAT.grass(), 0, 8);
}

/**
 * Lay every lot down once all of them are known. Where two overlap, the later one wins and the
 * earlier is cut away under it: two surfaces at one height would shimmer against each other.
 */
export function pourLots(ctx: BuildCtx) {
  laid.forEach(({ r, kind }, i) => {
    if (!kind) return;
    let pieces: Rect[] = [r];
    for (let j = i + 1; j < laid.length; j++) {
      const c = laid[j]!.r;
      pieces = pieces.flatMap((p) => {
        const x0 = Math.max(p.minX, c.minX);
        const x1 = Math.min(p.maxX, c.maxX);
        const z0 = Math.max(p.minZ, c.minZ);
        const z1 = Math.min(p.maxZ, c.maxZ);
        if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return [p];
        return [
          { minX: p.minX, maxX: x0, minZ: p.minZ, maxZ: p.maxZ },
          { minX: x1, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ },
          { minX: x0, maxX: x1, minZ: p.minZ, maxZ: z0 },
          { minX: x0, maxX: x1, minZ: z1, maxZ: p.maxZ },
        ].filter((q) => q.maxX - q.minX > 0.01 && q.maxZ - q.minZ > 0.01);
      });
    }
    const t = LOT_TILE[kind];
    for (const p of pieces) {
      const w = p.maxX - p.minX;
      const d = p.maxZ - p.minZ;
      const g = new THREE.PlaneGeometry(w, d);
      const uv = g.attributes.uv!;
      // Counted from the lot's own corner, so a cut lot keeps one unbroken pattern.
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w + p.minX - r.minX) / t, (uv.getY(k) * d + r.maxZ - p.maxZ) / t);
      g.rotateX(-Math.PI / 2);
      ctx.ground.add(g, lotMat(ctx, kind), (p.minX + p.maxX) / 2, Y0 + 0.004, (p.minZ + p.maxZ) / 2);
    }
  });
  laid.length = 0;
}

/** Every lawn laid so far: grass holds no reflections. */
const lawns: Rect[] = [];
export const onLawn = (x: number, z: number) => lawns.some((r) => inRect(r, x, z));

const lotMats = new Map<string, THREE.Material>();
function lotMat(ctx: BuildCtx, kind: LotKind) {
  let m = lotMats.get(kind);
  if (!m) {
    const src = kind === "parking" ? MAT.asphalt(ctx.glow) : kind === "grass" ? MAT.grass() : kind === "plaza" ? MAT.plaza(ctx.glow) : kind === "pavers" ? MAT.pavers(ctx.glow) : MAT.lotConcrete(ctx.glow);
    m = src.clone();
    // A copy of a material leaves its ground work behind: give it back.
    if (src.userData.ground) groundPatch(m, src.userData.ground as GroundLook);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
    if (kind !== "grass") ctx.glow.wetSurface(m as THREE.MeshStandardMaterial);
    lotMats.set(kind, m);
  }
  return m;
}

export function resetLots() {
  lotMats.clear();
  lawns.length = 0;
  laid.length = 0;
}

export { globeLamp, sign };
