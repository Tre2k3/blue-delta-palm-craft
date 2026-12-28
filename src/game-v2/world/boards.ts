import * as THREE from "three";
import { leafMat, plume } from "../gfx/foliage";
import { photo } from "../gfx/photo";
import { tex } from "../gfx/tex";
import { tower } from "./buildings";
import {
  Frame,
  MAT,
  YAW,
  addSolid,
  crownMat,
  emissiveMat,
  globeLamp,
  hedge,
  mural,
  neonPic,
  painted,
  planter,
  poolMat,
  std,
  stringLights,
  tiledBox,
  trashCan,
  tree,
  type BuildCtx,
} from "./kit";
import { CURB, EDGE, FAR_BANK_Z, HQ, ROAD_HALF, STREETS_X, STREETS_Z, rect } from "./map";

/**
 * The places on the concept boards, built to look like the boards: the black and gold boutique
 * on the plaza, the blue and gold court under its mural, Beale with its neon and string lights,
 * and the skyline and lit bridge across the water behind all of it.
 */

const Y0 = CURB;

function goldTube(ctx: BuildCtx) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 0.92, 0.27), toneMapped: false });
  ctx.glow.basic(m, 0.6, 1.05);
  return m;
}

const ctxOf = (f: Frame) => f.ctx;
/** Gold that reads as gold whatever the sky is doing: real metal picks up a red sunset and goes to copper. */
function goldMetal(ctx: BuildCtx) {
  let m = golds.get(ctx.glow);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: 0xf0bd48, roughness: 0.27, metalness: 0.55, emissive: 0x8a5c10, emissiveIntensity: 0.55 });
    golds.set(ctx.glow, m);
  }
  return m;
}
const golds = new WeakMap<object, THREE.MeshStandardMaterial>();

/** A shop dummy in black, wearing a piece from the line. */
function mannequin(f: Frame, lx: number, y: number, lz: number, shirt: THREE.Material, turn = 0, art?: THREE.Material) {
  const skin = std(0x0d0d0f, 0.35, 0.2);
  const trouser = std(0x17181c, 0.9);
  for (const s of [-1, 1]) f.add(new THREE.CylinderGeometry(0.085, 0.06, 0.84, 8), trouser, lx + s * 0.095, y + 0.42, lz);
  f.add(new THREE.CapsuleGeometry(0.17, 0.32, 4, 12), shirt, lx, y + 1.13, lz, f.ctx.solid, turn);
  f.add(new THREE.SphereGeometry(0.215, 12, 8), shirt, lx, y + 1.31, lz);
  for (const s of [-1, 1]) {
    f.add(new THREE.CylinderGeometry(0.075, 0.1, 0.3, 8), shirt, lx + s * 0.25, y + 1.25, lz, f.ctx.solid, 0, 0, s * 0.35);
    f.add(new THREE.CylinderGeometry(0.036, 0.045, 0.46, 6), skin, lx + s * 0.31, y + 0.93, lz, f.ctx.solid, 0, 0, s * 0.08);
  }
  f.add(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8), skin, lx, y + 1.53, lz);
  f.add(new THREE.SphereGeometry(0.115, 12, 10), skin, lx, y + 1.68, lz);
  if (art) f.wall(0.26, 0.17, lx, y + 1.27, lz + 0.222, art, f.ctx.flat);
  f.add(new THREE.CylinderGeometry(0.34, 0.36, 0.05, 16), MAT.black(), lx, y + 0.02, lz);
}

/** The gold money bag with a crown on: the mascot, cast in metal, on a black plinth. */
export function goldSack(f: Frame, lx: number, lz: number, y: number, s = 1) {
  const gold = goldMetal(ctxOf(f));
  const pts = [
    [0.02, 0], [0.42, 0.02], [0.6, 0.2], [0.64, 0.46], [0.54, 0.76], [0.34, 0.98], [0.17, 1.08], [0.15, 1.14], [0.27, 1.32], [0.3, 1.36], [0.02, 1.3],
  ].map(([r, h]) => new THREE.Vector2(r! * s, h! * s));
  f.add(new THREE.LatheGeometry(pts, 22), gold, lx, y, lz);
  f.add(new THREE.TorusGeometry(0.17 * s, 0.035 * s, 8, 18), std(0x1a1712, 0.4, 0.4), lx, y + 1.11 * s, lz, f.ctx.solid, 0, Math.PI / 2);
  // Heavy eyes, a grin of set stones, and the crown.
  for (const e of [-1, 1]) {
    f.add(new THREE.SphereGeometry(0.115 * s, 12, 8), std(0xf2ead6, 0.4), lx + e * 0.17 * s, y + 0.68 * s, lz + 0.45 * s);
    f.add(new THREE.SphereGeometry(0.12 * s, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), gold, lx + e * 0.17 * s, y + 0.69 * s, lz + 0.46 * s, f.ctx.solid, 0, 0.35);
    f.add(new THREE.SphereGeometry(0.04 * s, 8, 6), MAT.black(), lx + e * 0.17 * s, y + 0.66 * s, lz + 0.555 * s);
  }
  for (let i = -3; i <= 3; i++) f.box(0.07 * s, 0.13 * s, 0.05 * s, lx + i * 0.078 * s, y + 0.36 * s, lz + (0.6 - Math.abs(i) * 0.02) * s, std(0xf6f1e2, 0.2));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    f.add(new THREE.ConeGeometry(0.075 * s, 0.24 * s, 4), gold, lx + Math.sin(a) * 0.24 * s, y + 1.53 * s, lz + Math.cos(a) * 0.24 * s);
  }
  f.add(new THREE.CylinderGeometry(0.29 * s, 0.26 * s, 0.13 * s, 14, 1, true), gold, lx, y + 1.4 * s, lz);
}

/** Brass posts with a black velvet rope between them. */
export function ropes(f: Frame, at: [number, number][]) {
  const brass = goldMetal(ctxOf(f));
  const velvet = std(0x121014, 0.95);
  at.forEach(([x, z], i) => {
    f.add(new THREE.CylinderGeometry(0.17, 0.19, 0.05, 14), brass, x, Y0 + 0.025, z);
    f.add(new THREE.CylinderGeometry(0.028, 0.028, 0.92, 8), brass, x, Y0 + 0.5, z);
    f.add(new THREE.SphereGeometry(0.062, 10, 8), brass, x, Y0 + 1, z);
    const n = at[i + 1];
    if (!n) return;
    const steps = 7;
    for (let k = 0; k < steps; k++) {
      const a = k / steps;
      const b = (k + 1) / steps;
      const y = (t: number) => Y0 + 0.88 - Math.sin(t * Math.PI) * 0.26;
      const len = Math.hypot(n[0] - x, n[1] - z) / steps;
      const dy = y(b) - y(a);
      f.add(new THREE.BoxGeometry(0.05, 0.05, Math.hypot(len, dy) + 0.02), velvet, x + (n[0] - x) * (a + b) * 0.5, (y(a) + y(b)) / 2, z + (n[1] - z) * (a + b) * 0.5, f.ctx.solid, Math.atan2(n[0] - x, n[1] - z), -Math.atan2(dy, len));
    }
  });
}

/** A long black planter of clipped green with a line of gold light along its foot. */
function planterRun(f: Frame, lx: number, lz: number, len: number, turn = 0, h = 0.62) {
  const ctx = f.ctx;
  f.add(tiledBox(len, h, 0.8, 1.6), painted("blackbrick", 0xffffff, 0.5), lx, Y0 + h / 2, lz, ctx.solid, turn);
  f.box(len + 0.08, 0.07, 0.88, lx, Y0 + h, lz, MAT.black(), ctx.solid, turn);
  hedge(ctx, f.wx(lx, lz), f.wz(lx, lz), len - 0.2, f.yaw + turn, Y0 + h - 0.05, "hedge", 0.62);
  const strip = emissiveMat(ctx, 0xffc56a, 0.4, 2.2);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  f.box(len, 0.035, 0.035, lx + s * 0.42, Y0 + 0.05, lz + c * 0.42, strip, ctx.solid, turn);
}

/** The boutique. Returns the spot in front of its door. */
export function buildHq(ctx: BuildCtx) {
  const w = HQ.maxX - HQ.minX;
  const d = HQ.maxZ - HQ.minZ;
  const cx = (HQ.minX + HQ.maxX) / 2;
  const cz = (HQ.minZ + HQ.maxZ) / 2;
  const h = HQ.height;
  const brick = painted("blackbrick", 0xd8d4d0, 0.62, 1.2);
  const T = 1.7;
  const black = MAT.black();
  const gold = goldTube(ctx);
  addSolid(ctx, HQ.minX, HQ.maxX, HQ.minZ, HQ.maxZ);

  // Three plain walls, a roof, a parapet with a line of light under it.
  for (const [len, x, z, yaw] of [
    [w, cx, HQ.minZ, YAW.north],
    [d, HQ.maxX, cz, YAW.east],
    [d, HQ.minX, cz, YAW.west],
  ] as const)
    ctx.solid.wall(len, h, x, Y0 + h / 2, z, brick, yaw, len / T, h / T);
  ctx.solid.flat(w, d, cx, Y0 + h, cz, MAT.roof());
  ctx.solid.box(w + 0.5, 0.55, d + 0.5, cx, Y0 + h + 0.1, cz, black);
  ctx.flat.box(w + 0.54, 0.05, d + 0.54, cx, Y0 + h - 0.24, cz, gold);
  ctx.solid.box(4, 1.4, 3, cx + 6, Y0 + h + 1, cz - 4, MAT.steel());

  const f = new Frame(ctx, cx, HQ.frontZ, YAW.south);
  const pier = (x0: number, x1: number, y0: number, y1: number) =>
    f.add(tiledBox(x1 - x0, y1 - y0, 0.4, T), brick, (x0 + x1) / 2, Y0 + (y0 + y1) / 2, -0.2);
  // Lower windows 0.55..4.4, the tall one to 8.5. Brick between and over them.
  const bays = [
    { x0: -11.3, x1: -5.3, top: 4.4 },
    { x0: -0.4, x1: 3.5, top: 4.4 },
    { x0: 4.5, x1: 11.3, top: 8.5 },
  ];
  pier(-12, -11.3, 0, h);
  pier(-5.3, -3.8, 0, 4.4);
  pier(-1, -0.4, 0, 4.4);
  pier(3.5, 4.5, 0, h);
  pier(11.3, 12, 0, h);
  pier(-11.3, 3.5, 4.4, h);
  pier(4.5, 11.3, 8.5, h);
  for (const b of bays) pier(b.x0, b.x1, 0, 0.55);

  // Showcases: a real room two metres deep behind each pane.
  const shelves = new THREE.MeshBasicMaterial({ map: photo("hq-wall", { repeat: false, fill: "#2a1a0e" }), toneMapped: false });
  shelves.map!.wrapS = THREE.RepeatWrapping;
  ctx.glow.basic(shelves, 0.62, 0.86);
  const deep = 1.9;
  const glass = new THREE.MeshStandardMaterial({ color: 0x9ab0c0, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0.9, depthWrite: false });
  const marble = new THREE.MeshStandardMaterial({ map: photo("marble"), roughness: 0.16, metalness: 0.1 });
  const inkGold = new THREE.MeshBasicMaterial({ map: photo("logo-gold", { repeat: false, fill: "#000000" }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const tees = [std(0x151517, 0.9), std(0xece6da, 0.9), std(0x1d7a3e, 0.9), std(0x151517, 0.9), std(0xa3261c, 0.9)];
  bays.forEach((b, i) => {
    const bw = b.x1 - b.x0;
    const mid = (b.x0 + b.x1) / 2;
    const y0 = 0.55;
    const bh = b.top - y0;
    const share = bw / 9.4;
    const wall = (y: number, hh: number, off: number) => {
      const g = new THREE.PlaneGeometry(bw, hh);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * share + off);
      f.add(g, shelves, mid, Y0 + y + hh / 2, -deep, ctx.flat);
    };
    wall(y0, 3.85, i * 0.333);
    if (b.top > 5) wall(y0 + 4.1, 3.85, 0.4);
    f.flat(bw, deep, mid, Y0 + y0 + 0.01, -deep / 2, marble, ctx.solid);
    for (const s of [b.x0, b.x1]) f.box(0.08, bh, deep, s, Y0 + y0 + bh / 2, -deep / 2, black);
    f.box(bw, 0.1, deep, mid, Y0 + b.top, -deep / 2, black);
    if (b.top > 5) {
      // A mezzanine floor with its own row of figures.
      f.box(bw, 0.16, deep, mid, Y0 + y0 + 4, -deep / 2, black);
      f.box(bw, 0.05, 0.05, mid, Y0 + y0 + 3.9, -0.08, gold, ctx.flat);
    }
    for (let k = 0; k < Math.round(bw / 1.5); k++) {
      const x = b.x0 + 0.75 + (k * (bw - 1.5)) / Math.max(1, Math.round(bw / 1.5) - 1);
      f.add(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 8), black, x, Y0 + b.top - 0.16, -0.5);
      f.add(new THREE.CircleGeometry(0.07, 10), gold, x, Y0 + b.top - 0.245, -0.5, ctx.flat, 0, Math.PI / 2);
    }
    const figures = i === 2 ? 3 : i === 0 ? 2 : 1;
    for (let k = 0; k < figures; k++) {
      const x = b.x0 + ((k + 1) * bw) / (figures + 1);
      const t = (i * 2 + k) % tees.length;
      f.box(0.9, 0.22, 0.8, x, Y0 + y0 + 0.11, -0.95, black);
      f.box(0.92, 0.03, 0.03, x, Y0 + y0 + 0.2, -0.54, gold, ctx.flat);
      mannequin(f, x, Y0 + y0 + 0.22, -0.95, tees[t]!, 0, t === 1 || t === 2 ? undefined : inkGold);
      if (b.top > 5) mannequin(f, x + 0.5, Y0 + y0 + 4.08, -0.9, tees[(t + 2) % 5]!, 0, undefined);
    }
    // Pane, black frame, and the gold line round it.
    f.wall(bw, bh, mid, Y0 + y0 + bh / 2, 0.02, glass, ctx.flat);
    const cuts = Math.max(1, Math.round(bw / 2.2));
    for (let k = 1; k < cuts; k++) f.box(0.07, bh, 0.09, b.x0 + (k * bw) / cuts, Y0 + y0 + bh / 2, 0.02, black);
    if (b.top > 5) f.box(bw, 0.1, 0.1, mid, Y0 + y0 + 4, 0.02, black);
    f.box(bw + 0.2, 0.07, 0.07, mid, Y0 + b.top + 0.06, 0.06, gold, ctx.flat);
    f.box(bw + 0.2, 0.05, 0.05, mid, Y0 + y0 - 0.05, 0.06, gold, ctx.flat);
    for (const s of [b.x0 - 0.07, b.x1 + 0.07]) f.box(0.07, bh + 0.12, 0.07, s, Y0 + y0 + bh / 2, 0.06, gold, ctx.flat);
  });

  // The way in: a black portal, gold round it, the lit shop beyond the glass.
  const dx = HQ.doorX - cx;
  const doorBack = new THREE.MeshBasicMaterial({ map: photo("hq-wall", { repeat: false, fill: "#2a1a0e" }), toneMapped: false, color: 0xffffff });
  ctx.glow.basic(doorBack, 0.66, 0.92);
  {
    const g = new THREE.PlaneGeometry(2.4, 3.7);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3 + 0.35, uv.getY(k));
    f.add(g, doorBack, dx, Y0 + 1.85, -1.8, ctx.flat);
  }
  f.flat(2.8, 1.9, dx, Y0 + 0.02, -0.9, marble, ctx.solid);
  for (const s of [-1.4, 1.4]) f.box(0.1, 3.8, 1.9, dx + s, Y0 + 1.9, -0.95, black);
  f.box(2.9, 0.1, 1.9, dx, Y0 + 3.8, -0.95, emissiveMat(ctx, 0xffd08a, 0.5, 1.6));
  f.box(3.1, 0.62, 0.5, dx, Y0 + 4.08, 0, black);
  f.wall(2.7, 3.7, dx, Y0 + 1.85, -0.1, glass, ctx.flat);
  f.box(0.08, 3.7, 0.1, dx, Y0 + 1.85, -0.08, black);
  for (const s of [-0.14, 0.14]) f.box(0.05, 1.5, 0.06, dx + s, Y0 + 1.5, 0.02, MAT.gold());
  for (const s of [-1.46, 1.46]) f.box(0.08, 3.86, 0.08, dx + s, Y0 + 1.93, 0.08, gold, ctx.flat);
  f.box(3.0, 0.08, 0.08, dx, Y0 + 3.86, 0.28, gold, ctx.flat);
  f.flat(3.2, 2.6, dx, Y0 + 0.012, 1.5, std(0x0e0d10, 0.95), ctx.ground);

  // The name in gold light, the crown standing over the parapet.
  f.wall(10.4, 4.69, -4.1, Y0 + 6.62, 0.1, neonPic(ctx, "logo-gold", 0.85, 1), ctx.flat);
  f.wall(5, 3.5, -4.1, Y0 + 11.35, 0.12, neonPic(ctx, "crown-neon", 0.9, 1.15), ctx.flat);
  for (const s of [-1.5, 1.5]) f.box(0.08, 1.9, 0.08, -4.1 + s, Y0 + 10.4, 0, black);

  // The black column with the boards' five words.
  const words = tex(
    160,
    1024,
    (g, tw, th) => {
      g.fillStyle = "#0b0a0c";
      g.fillRect(0, 0, tw, th);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.shadowColor = "#ffb44a";
      g.shadowBlur = 14;
      g.fillStyle = "#ffd890";
      g.font = '400 46px "Bebas Neue", Impact, sans-serif';
      ["MEMPHIS", "PEOPLE", "CULTURE", "MONEY", "HIGHER"].forEach((t, i) => g.fillText(t, tw / 2, 330 + i * 74));
    },
    { repeat: false },
  );
  const wordMat = new THREE.MeshBasicMaterial({ map: words, toneMapped: false });
  ctx.glow.basic(wordMat, 0.7, 1.35);
  f.box(0.9, 8, 0.2, 4, Y0 + 4.5, 0.08, black);
  f.wall(0.86, 5.5, 4, Y0 + 5.2, 0.19, wordMat, ctx.flat);
  f.wall(0.5, 0.31, 4, Y0 + 2.9, 0.2, crownMat(ctx), ctx.flat);

  // Wall washers up the brick.
  const wash = new THREE.MeshBasicMaterial({
    map: tex(64, 256, (g, tw, th) => {
      const grd = g.createRadialGradient(tw / 2, th, 4, tw / 2, th, th * 0.96);
      grd.addColorStop(0, "rgba(255,190,100,1)");
      grd.addColorStop(0.35, "rgba(255,170,70,0.34)");
      grd.addColorStop(1, "rgba(255,160,60,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, tw, th);
    }, { repeat: false }),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  ctx.glow.fade(wash, 0.05, 0.75);
  for (const x of [-11.66, -4.55, 11.66]) f.wall(0.66, 4.4, x, Y0 + 2.3, 0.05, wash, ctx.flat);

  // Out front: ropes to the door, planters under the glass, a pair of trees in lights, the mascot.
  ropes(f, [[dx - 1.9, 1], [dx - 1.9, 2.8], [dx - 1.9, 4.6]]);
  ropes(f, [[dx + 1.9, 1], [dx + 1.9, 2.8], [dx + 1.9, 4.6]]);
  for (const s of [-1.9, 1.9]) f.solid(dx + s - 0.1, dx + s + 0.1, 0.9, 4.7);
  planterRun(f, -8.4, 1.1, 5.2);
  f.solid(-11, -5.8, 0.6, 1.6);
  planterRun(f, 1.9, 1.1, 2.6);
  f.solid(0.6, 3.2, 0.6, 1.6);
  planterRun(f, 9.6, 1.1, 3);
  f.solid(8.1, 11.1, 0.6, 1.6);
  f.box(1.5, 0.8, 1.5, 6.3, Y0 + 0.4, 1.6, marble);
  f.box(1.56, 0.05, 1.56, 6.3, Y0 + 0.82, 1.6, MAT.gold());
  goldSack(f, 6.3, 1.6, Y0 + 0.84, 1.25);
  f.solid(5.5, 7.1, 0.8, 2.4);
  for (const x of [-11.4, 12.6]) litTree(ctx, f.wx(x, 5.6), f.wz(x, 5.6), 0.82);

  // Gold lying on wet stone.
  f.flat(26, 13, 0, Y0 + 0.02, 6, poolMat(ctx, 0xffb24a, 0.34), ctx.flat);
  f.flat(9, 9, dx, Y0 + 0.025, 3.4, poolMat(ctx, 0xffcf80, 0.26), ctx.flat);
  ctx.lamps.push({ x: cx - 4, y: Y0 + 5, z: HQ.frontZ + 2, color: 0xffc060 });
  ctx.lamps.push({ x: HQ.doorX, y: Y0 + 2.6, z: HQ.frontZ + 2, color: 0xffc27a });

  // The east wall looks down the river: the crown again, and a tall banner either side.
  const east = new Frame(ctx, HQ.maxX, cz, YAW.east);
  east.wall(9.6, 4.33, 0, Y0 + 5, 0.08, neonPic(ctx, "logo-gold", 0.85, 1), ctx.flat);
  for (const x of [-6.6, 6.6]) {
    east.wall(1.9, 3.4, x, Y0 + 4.6, 0.12, mural(ctx, "crown-banner", 0.7), ctx.flat);
    east.wall(1.1, 4.4, x, Y0 + 2.3, 0.06, wash, ctx.flat);
  }
  planterRun(east, 0, 0.8, 12);
  east.solid(-6, 6, 0.3, 1.3);
  east.flat(16, 8, 0, Y0 + 0.02, 4, poolMat(ctx, 0xffb24a, 0.3), ctx.flat);
  return { x: HQ.doorX, z: HQ.frontZ + 1.1 };
}

/** A street tree in a black planter with warm bulbs wound up its trunk and through the crown. */
export function litTree(ctx: BuildCtx, x: number, z: number, scale = 0.9) {
  ctx.solid.box(1.5, 0.6, 1.5, x, Y0 + 0.3, z, MAT.black());
  ctx.solid.add(plume(1, 0.5), leafMat("hedge"), x, Y0 + 0.5, z, 0, 0, 0, 1.7);
  const keep = ctx.rand;
  // Its own dice, so nothing else in the city moves.
  ctx.rand = () => 0.5;
  tree(ctx, x, z, scale, Y0 + 0.5, false, "oak");
  ctx.rand = keep;
  const bulb = emissiveMat(ctx, 0xffcf8a, 0.8, 3);
  for (let i = 0; i < 34; i++) {
    const a = i * 0.9;
    ctx.solid.add(new THREE.OctahedronGeometry(0.035), bulb, x + Math.cos(a) * 0.2 * scale, Y0 + 0.9 + i * 0.075, z + Math.sin(a) * 0.2 * scale);
  }
  for (let i = 0; i < 46; i++) {
    const y = 1 - (2 * (i + 0.5)) / 46;
    const k = Math.sqrt(1 - y * y);
    const a = i * 2.4;
    ctx.solid.add(new THREE.OctahedronGeometry(0.045), bulb, x + Math.cos(a) * k * 2.35 * scale, Y0 + 0.5 + (4.9 + y * 1.6) * scale, z + Math.sin(a) * k * 2.35 * scale);
  }
  addSolid(ctx, x - 0.75, x + 0.75, z - 0.75, z + 0.75);
}

/** The dressing of the plaza: planters, lanterns with banners, and somewhere to sit. */
export function dressPlaza(ctx: BuildCtx, benchAt: (x: number, z: number, yaw: number) => void) {
  for (const [x, z] of [[8, -160], [22, -176], [8, -190], [-36, -160]] as const) globeLamp(ctx, x, z, Y0, 0xffd9a0, true);
  for (const [x, z] of [[2, -168], [14, -183], [26, -167]] as const) {
    // A round bed: low stone wall, flowers, a tree in the middle, benches at its sides.
    ctx.solid.add(new THREE.CylinderGeometry(2.3, 2.4, 0.5, 24), painted("block", 0xb8b2aa, 0.7), x, Y0 + 0.25, z);
    ctx.solid.add(new THREE.CylinderGeometry(2.42, 2.42, 0.08, 24), std(0x55524e, 0.6), x, Y0 + 0.52, z);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      ctx.solid.add(plume(i, 0.45), leafMat(i % 3 ? "flowers" : "hedge"), x + Math.cos(a) * 1.65, Y0 + 0.48, z + Math.sin(a) * 1.65, a, 0, 0, 1.25);
    }
    const keep = ctx.rand;
    ctx.rand = () => 0.6;
    tree(ctx, x, z, 1, Y0 + 0.5, false, x === 14 ? "elm" : "oak");
    ctx.rand = keep;
    addSolid(ctx, x - 2, x + 2, z - 2, z + 2);
    benchAt(x - 3.4, z, YAW.west);
    benchAt(x + 3.4, z, YAW.east);
  }
  for (const [x, z] of [[-38, -166], [-38, -172], [31, -152], [12, -152]] as const) {
    planter(ctx, x, z, Y0, { kind: "flowers", w: 1.1, tall: 0.45 });
    addSolid(ctx, x - 0.55, x + 0.55, z - 0.55, z + 0.55);
  }
  trashCan(ctx, 4.6, -160.4, Y0);
  trashCan(ctx, 19, -180, Y0);
}

/** A steel court light: six lamps on a crossarm, as on the board. */
export function floodlight(ctx: BuildCtx, x: number, z: number, yaw: number, h = 9.4) {
  const f = new Frame(ctx, x, z, yaw);
  const lamp = emissiveMat(ctx, 0xfff2d8, 0.6, 3.6);
  f.add(new THREE.CylinderGeometry(0.09, 0.15, h, 10), MAT.black(), 0, Y0 + h / 2, 0);
  f.add(new THREE.CylinderGeometry(0.24, 0.28, 0.5, 10), MAT.black(), 0, Y0 + 0.25, 0);
  for (const y of [0, 0.62]) {
    f.box(1.9, 0.07, 0.07, 0, Y0 + h - 0.1 - y, 0, MAT.black());
    for (const s of [-0.68, 0, 0.68]) {
      f.add(new THREE.BoxGeometry(0.52, 0.42, 0.18), MAT.black(), s, Y0 + h - 0.1 - y, 0.1, ctx.solid, 0, 0.42);
      f.add(new THREE.BoxGeometry(0.44, 0.34, 0.03), lamp, s, Y0 + h - 0.14 - y, 0.2, ctx.solid, 0, 0.42);
    }
  }
}

/** Aluminium bleachers, five rows, facing local +Z. */
export function bleachers(f: Frame, lx: number, lz: number, len: number, rows = 5) {
  const alu = std(0xb4b9c0, 0.34, 0.8);
  const frame = std(0x5c6168, 0.5, 0.6);
  for (let i = 0; i < rows; i++) {
    const y = Y0 + 0.44 + i * 0.4;
    const z = lz - i * 0.72;
    f.box(len, 0.045, 0.14, lx, y, z + 0.08, alu);
    f.box(len, 0.045, 0.14, lx, y, z - 0.08, alu);
    f.box(len, 0.035, 0.26, lx, y - 0.4 + (i ? 0.02 : 0.02), z - 0.36, alu);
  }
  const back = lz - (rows - 1) * 0.72;
  const top = Y0 + 0.44 + (rows - 1) * 0.4;
  for (let x = -len / 2 + 0.2; x <= len / 2; x += (len - 0.4) / Math.max(2, Math.round(len / 2.2))) {
    for (let i = 0; i < rows; i++) f.box(0.05, 0.44 + i * 0.4, 0.05, lx + x, Y0 + (0.44 + i * 0.4) / 2, lz - i * 0.72, frame);
    f.add(new THREE.BoxGeometry(0.05, 0.05, Math.hypot(rows * 0.72, rows * 0.4)), frame, lx + x, Y0 + 0.2 + rows * 0.17, (lz + back) / 2, f.ctx.solid, 0, Math.atan2(rows * 0.4, rows * 0.72));
    f.box(0.05, 1, 0.05, lx + x, top + 0.5, back - 0.3, frame);
  }
  for (const y of [0.5, 1]) f.box(len, 0.05, 0.05, lx, top + y, back - 0.3, frame);
}

export type Scoreboard = { set(home: number, guest: number, left: string): void };

/** The board over the far end: crown colours, HOME and GUEST, red numbers. It keeps the score of the game being played. */
export function scoreboard(f: Frame, lx: number, lz: number, y: number): Scoreboard {
  const ctx = f.ctx;
  let pen: CanvasRenderingContext2D | null = null;
  const W = 512;
  const H = 300;
  const two = (n: number) => String(Math.max(0, Math.min(99, n))).padStart(2, "0");
  const draw = (g: CanvasRenderingContext2D, home: number, guest: number, left: string) => {
    g.shadowBlur = 0;
    g.fillStyle = "#17142a";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#c9a24a";
    g.lineWidth = 6;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#f4efe2";
    g.font = '400 42px "Bebas Neue", Impact, sans-serif';
    g.fillText("HOME", 112, 108);
    g.fillText("GUEST", 400, 108);
    g.fillStyle = "#e8b23e";
    g.font = '400 60px "Bebas Neue", Impact, sans-serif';
    g.fillText("901 COURT", W / 2, 50);
    g.fillStyle = "#050507";
    g.fillRect(48, 134, 416, 84);
    g.fillRect(186, 230, 140, 48);
    g.shadowColor = "#ff2a1a";
    g.shadowBlur = 16;
    g.fillStyle = "#ff4a34";
    g.font = '700 82px "Courier New", monospace';
    g.fillText(two(home), 122, 180);
    g.fillText(two(guest), 392, 180);
    g.fillText(":", W / 2, 174);
    g.font = '700 40px "Courier New", monospace';
    g.fillText(left, W / 2, 256);
    g.shadowBlur = 0;
  };
  const face = tex(W, H, (g) => {
    pen = g;
    draw(g, 0, 0, "901");
  }, { repeat: false });
  const mat = new THREE.MeshBasicMaterial({ map: face, toneMapped: false });
  ctx.glow.basic(mat, 0.75, 1.3);
  for (const s of [-1.4, 1.4]) f.add(new THREE.CylinderGeometry(0.08, 0.1, y + 1.2, 8), MAT.black(), lx + s, Y0 + (y + 1.2) / 2, lz - 0.14);
  f.box(4.3, 2.55, 0.2, lx, Y0 + y, lz, MAT.black());
  f.wall(4.1, 2.4, lx, Y0 + y, lz + 0.11, mat, ctx.flat);
  let was = "";
  return {
    set(home, guest, left) {
      const now = `${home}|${guest}|${left}`;
      if (now === was || !pen) return;
      was = now;
      draw(pen, home, guest, left);
      face.needsUpdate = true;
    },
  };
}

/** Beale, dressed: brick walks, string lights over the street, the neon off the boards, crowds' rails and umbrellas. */
export function dressBeale(ctx: BuildCtx) {
  const x = STREETS_X[3];
  const z0 = STREETS_Z[3];
  const z1 = STREETS_Z[4];
  const z2 = STREETS_Z[5];
  // Brick underfoot on both walks.
  for (const [a, b] of [
    [z0 + ROAD_HALF, z1 - ROAD_HALF],
    [z1 + ROAD_HALF, z2 - ROAD_HALF],
  ] as const)
    for (const s of [-1, 1]) ctx.ground.flat(EDGE - ROAD_HALF - 0.5, b - a - 1, x + s * (ROAD_HALF + 2), Y0 + 0.006, (a + b) / 2, brickWalk(ctx), Math.PI / 2 * 0, 2.4);
  for (let z = z0 + 14; z < z2 - 12; z += 13) {
    if (Math.abs(z - z1) < 14) continue;
    stringLights(ctx, x - ROAD_HALF - 1.2, Y0 + 5.6, z, x + ROAD_HALF + 1.2, Y0 + 5.6, z + (Math.round(z) % 2 ? 6 : -6), 1);
    stringLights(ctx, x - ROAD_HALF - 1.2, Y0 + 5.6, z, x - ROAD_HALF - 1.2, Y0 + 5.6, z + 13, 0.7);
    stringLights(ctx, x + ROAD_HALF + 1.2, Y0 + 5.6, z, x + ROAD_HALF + 1.2, Y0 + 5.6, z + 13, 0.7);
    for (const s of [-1, 1]) ctx.solid.cyl(0.04, 0.06, 5.7, x + s * (ROAD_HALF + 1.2), Y0 + 2.85, z, MAT.black(), 6);
  }
  // Big neon standing off the fronts, facing both ways down the street.
  const blade = (side: -1 | 1, z: number, y: number, w: number, h: number, name: string) => {
    const bx = x + side * (EDGE - 0.2 - w / 2);
    const mat = neonPic(ctx, name, 0.95, 1.7);
    ctx.solid.box(w + 0.16, h + 0.16, 0.22, bx, Y0 + y, z, MAT.black());
    ctx.flat.wall(w, h, bx, Y0 + y, z + 0.13, mat, YAW.south);
    ctx.flat.wall(w, h, bx, Y0 + y, z - 0.13, mat, YAW.north);
    ctx.solid.box(0.5, 0.08, 0.08, x + side * (EDGE + 0.1), Y0 + y + h * 0.36, z, MAT.steel());
    ctx.solid.box(0.5, 0.08, 0.08, x + side * (EDGE + 0.1), Y0 + y - h * 0.36, z, MAT.steel());
  };
  blade(1, z0 + 26, 7.6, 3.1, 1.96, "neon-blues");
  blade(-1, z0 + 34, 8.6, 1.15, 6.6, "neon-memphis");
  blade(1, z0 + 47, 7, 3.2, 1.36, "neon-live");
  blade(-1, z1 + 18, 7.4, 3.2, 1.4, "neon-beale");
  blade(1, z1 + 26, 8.4, 1.15, 6.6, "neon-memphis");
  blade(-1, z1 + 38, 6.9, 3.4, 0.78, "neon-bbq");
  blade(1, z1 + 50, 7.2, 3.1, 1.96, "neon-blues");
  blade(-1, z1 + 66, 7.4, 3.2, 1.36, "neon-live");
  blade(1, z1 + 78, 7, 3.4, 0.78, "neon-bbq");
  blade(-1, z1 + 92, 8.4, 1.15, 6.6, "neon-memphis");
  // Along the walls: planters, tables under umbrellas, bins.
  let k = 0;
  for (let z = z0 + 17; z < z2 - 14; z += 9.5) {
    if (Math.abs(z - z1) < 16) continue;
    const side = k % 2 ? 1 : -1;
    const wx = x + side * (EDGE - 0.75);
    if (k % 3 === 0) {
      planter(ctx, wx, z, Y0, { kind: "flowers", w: 0.8, tall: 0.7 });
      planter(ctx, wx, z + 1.7, Y0, { kind: "hedge", w: 0.8, tall: 1.4 });
      addSolid(ctx, wx - 0.45, wx + 0.45, z - 0.45, z + 2.15);
    } else if (k % 3 === 1) umbrella(ctx, wx - side * 0.2, z, [0xa3261c, 0x1d3f7a, 0x1f5a34][k % 3 === 1 ? Math.floor(k / 3) % 3 : 0]!);
    else trashCan(ctx, x + side * (ROAD_HALF + 0.75), z, Y0);
    k++;
  }
}

const walks = new WeakMap<object, THREE.Material>();
function brickWalk(ctx: BuildCtx) {
  let m = walks.get(ctx.glow);
  if (!m) {
    const src = MAT.pavers(ctx.glow);
    m = src.clone();
    const s = m as THREE.MeshStandardMaterial;
    s.onBeforeCompile = src.onBeforeCompile;
    s.customProgramCacheKey = src.customProgramCacheKey;
    s.color.set(0xd08a6c);
    s.polygonOffset = true;
    s.polygonOffsetFactor = -1;
    s.polygonOffsetUnits = -1;
    walks.set(ctx.glow, m);
  }
  return m;
}

/** A small iron table with two chairs under a lit umbrella. */
export function umbrella(ctx: BuildCtx, x: number, z: number, color: number) {
  const cloth = std(color, 0.9);
  ctx.solid.cyl(0.42, 0.42, 0.04, x, Y0 + 0.74, z, MAT.black(), 14);
  ctx.solid.cyl(0.03, 0.03, 2.5, x, Y0 + 1.25, z, MAT.steel(), 6);
  ctx.solid.add(new THREE.ConeGeometry(1.35, 0.55, 8, 1, true), cloth, x, Y0 + 2.5, z);
  ctx.solid.add(new THREE.CylinderGeometry(1.35, 1.35, 0.16, 8, 1, true), cloth, x, Y0 + 2.16, z);
  for (const s of [-1, 1]) {
    ctx.solid.box(0.4, 0.04, 0.4, x, Y0 + 0.44, z + s * 0.75, MAT.black());
    ctx.solid.box(0.4, 0.45, 0.04, x, Y0 + 0.7, z + s * 0.94, MAT.black());
    for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) ctx.solid.box(0.03, 0.44, 0.03, x + a, Y0 + 0.22, z + s * 0.75 + b, MAT.black());
  }
  ctx.solid.add(new THREE.SphereGeometry(0.06, 8, 6), emissiveMat(ctx, 0xffcf8a, 0.8, 3), x, Y0 + 0.82, z);
  addSolid(ctx, x - 0.45, x + 0.45, z - 1, z + 1);
}

/** What stands behind the river on every board: a skyline of lit towers and a double arch strung with bulbs. */
export function buildSkyline(ctx: BuildCtx) {
  const keep = ctx.rand;
  let n = 0;
  ctx.rand = () => ((n++ * 37) % 100) / 100;
  const solids = ctx.solids.length;
  const z = FAR_BANK_Z - 215;
  const run: [number, number, number, string, Parameters<typeof tower>[4]][] = [
    [-150, 26, 42, "tan", { crown: "band", band: 0xffc878 }],
    [-116, 22, 64, "concrete", { crown: "setback", variant: 1 }],
    [-84, 24, 48, "white", { crown: "flat" }],
    [-52, 26, 84, "glassBlue", { crown: "band", band: 0x7fc4ff, variant: 1 }],
    [-20, 22, 58, "brickBrown", { crown: "band", band: 0xff6a4a }],
    [8, 26, 104, "tan", { crown: "spire", band: 0xff5a4a }],
    [40, 24, 70, "concrete", { crown: "band", band: 0xff4a5a, variant: 2 }],
    [68, 22, 92, "white", { crown: "ring", band: 0xffd9a0 }],
    [98, 26, 54, "glassDark", { crown: "flat" }],
    [128, 22, 76, "tan", { crown: "setback" }],
    [158, 24, 46, "concrete", { crown: "band", band: 0xffc878, variant: 1 }],
  ];
  run.forEach(([x, w, h, style, opts], i) => {
    const dz = (i % 3) * 13;
    tower(ctx, rect(x - w / 2, x + w / 2, z - dz - w, z - dz), h, style, opts);
  });
  ctx.solids.length = solids;
  ctx.rand = keep;

  // The arches, on their own piers behind the levee.
  const bz = FAR_BANK_Z - 26;
  const deck = 15;
  const steel = std(0x565a66, 0.6, 0.3);
  const bulb = emissiveMat(ctx, 0xffc46a, 0.5, 3.4);
  const from = 178;
  const span = 96;
  ctx.solid.box(span * 2 + 300, 1.8, 11, from + span + 40, deck, bz, steel);
  for (let x = from - 90; x < from + span * 2 + 190; x += 5) ctx.solid.box(0.5, 0.5, 0.5, x, deck + 1.7, bz + 5.6, bulb);
  for (const side of [-4.8, 4.8]) {
    for (let a = 0; a < 2; a++) {
      const pts: THREE.Vector3[] = [];
      const low: THREE.Vector3[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const y = Math.sin(t * Math.PI);
        pts.push(new THREE.Vector3(from + a * span + t * span, deck + 1 + y * 38, bz + side));
        low.push(new THREE.Vector3(from + a * span + t * span, deck + 0.6 + y * 32, bz + side));
      }
      ctx.solid.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.8, 5), steel);
      ctx.solid.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(low), 30, 0.6, 5), steel);
      for (let i = 1; i < 18; i++) {
        const p = pts[i]!;
        const q = low[i]!;
        const o = low[i + 1] ?? q;
        ctx.solid.box(0.4, p.y - q.y, 0.4, p.x, (p.y + q.y) / 2, bz + side, steel);
        const len = Math.hypot(o.x - p.x, o.y - p.y);
        ctx.solid.add(new THREE.BoxGeometry(len, 0.35, 0.35), steel, (p.x + o.x) / 2, (p.y + o.y) / 2, bz + side, 0, 0, Math.atan2(o.y - p.y, o.x - p.x));
        if (i % 2 === 0) ctx.solid.box(0.24, q.y - deck, 0.24, q.x, (q.y + deck) / 2, bz + side, steel);
        if (side > 0) {
          ctx.solid.box(0.75, 0.75, 0.75, p.x, p.y + 0.9, bz + side + 0.6, bulb);
          ctx.solid.box(0.55, 0.55, 0.55, q.x, q.y - 0.8, bz + side + 0.6, bulb);
        }
      }
    }
  }
  for (let a = 0; a <= 2; a++) ctx.solid.box(7, deck, 13, from + a * span, deck / 2, bz, std(0x6a6660, 0.9));
}
