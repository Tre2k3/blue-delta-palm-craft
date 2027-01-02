import * as THREE from "three";
import { tex } from "../gfx/tex";
import { MOVIE_CABINETS, RETRO_CABINETS } from "../play/goods";
import { lotSurface, ownLawn } from "./buildings";
import { cabinet, pinball } from "./cabs";
import { buildKartTrack, kartCourse } from "./funhouse";
import { Frame, MAT, YAW, addSolid, bench, bush, emissiveMat, makeCtx, neon, once, planter, poolMat, sign, std, stringLights, trashCan, type BuildCtx } from "./kit";
import { lit, lotLight } from "./lost";
import { CURB, ROOM, STATION, type Rect } from "./map";
import { Part } from "./parts";
import { hole } from "./rec";
import { block, box, playDir, turned, type Hole } from "./rec-map";
import { finish, light, shell, type Room } from "./rooms";

const Y0 = CURB;
const RED = 0xd8322a;
const BLUE = 0x1f5ad0;
const GOLD = 0xffc93a;
const TEAL = 0x149a94;

/**
 * Celebration Station, the family fun center off Mt. Moriah and the interstate that closed early in the
 * 2000s: go-karts, bumper boats, batting cages, miniature golf, and a hall with the arcade, the pizza and
 * the birthday tables. Laid out to be walked: the hall on the road, everything else in turn behind it.
 */
export const STATION_KARTS = kartCourse(STATION.karts, 5, [0.3, 0.62, 0.9]);

/** Where he stands to start each thing, out of doors. */
export const STATION_SPOTS = {
  karts: { x: 208.6, z: 585.2 },
  boats: { x: 205.8, z: 583.2 },
  golf: { x: 197.4, z: 549 },
  /** One cage each for slow, medium and fast. */
  cages: [220, 225.2, 230.4].map((x) => ({ x, z: 583.6 })),
};
export const CAGE_W = 5.2;

// ------------------------------------------------------------------ the golf

const COLS = [201.6, 210.6, 219.6, 228.6] as const;
const NORTH = 541.6;
const SOUTH = 556.4;
const DRAWN: Hole[] = [
  { name: "All Aboard", par: 2, tip: "Straight down the platform. Left and right to aim, hold for power.", at: [COLS[0], NORTH], outline: box(-1.4, -4, 1.4, 4), tee: [0, 3.3], cup: [0.5, -3.2], theme: "plain" },
  {
    name: "The Switchyard",
    par: 2,
    tip: "Off the angled board and round the corner.",
    at: [COLS[1] - 1.2, NORTH],
    outline: [[-1.3, -4], [3.9, -4], [3.9, -1.4], [1.3, -1.4], [1.3, 4], [-1.3, 4]],
    tee: [0, 3.3],
    cup: [3.1, -2.7],
    walls: [[-1.3, -2.1, 0.6, -4]],
    theme: "dogleg",
  },
  {
    name: "Engine No. 9",
    par: 3,
    tip: "Under the engine, between the wheels.",
    at: [COLS[2], NORTH],
    outline: box(-1.8, -4, 1.8, 4),
    tee: [0, 3.3],
    cup: [0, -3.2],
    walls: [...block(-1.1, -0.2, 0.9, 1.5), ...block(1.1, -0.2, 0.9, 1.5)],
    theme: "train",
  },
  {
    name: "The Old Mill",
    par: 3,
    tip: "Wait for a paddle to clear the gate, then go.",
    at: [COLS[3], NORTH],
    outline: box(-1.6, -4, 1.6, 4),
    tee: [0, 3.3],
    cup: [-0.6, -3.2],
    walls: [[-1.6, -0.8, -0.46, -0.8], [0.46, -0.8, 1.6, -0.8]],
    wheel: { gap: [-0.46, -0.8, 0.46, -0.8], paddles: 3, speed: 1.3 },
    theme: "mill",
  },
  {
    name: "Bumper Yard",
    par: 3,
    tip: "The posts kick. Use one.",
    at: [COLS[3], SOUTH],
    outline: box(-2, -4, 2, 4),
    tee: [-1.1, 3.3],
    cup: [1.1, -3.3],
    posts: [[-0.6, 1, 0.26], [0.8, 0.6, 0.26], [-1.1, -1.1, 0.26], [0.2, -1.5, 0.26], [1.3, -1.2, 0.22]],
    theme: "bumpers",
  },
  {
    name: "Clown College",
    par: 3,
    tip: "In at the mouth. He won't bite.",
    at: [COLS[2], SOUTH],
    outline: box(-1.8, -4, 1.8, 4),
    tee: [0, 3.3],
    cup: [0.9, -3.1],
    walls: [[-1.8, 0.4, -0.42, -0.4], [1.8, 0.4, 0.42, -0.4], [-0.42, -0.4, -0.42, -1.4], [0.42, -0.4, 0.42, -1.4]],
    theme: "clown",
  },
  {
    name: "The Launch Pad",
    par: 3,
    tip: "All the way up, or all the way back.",
    at: [COLS[1], SOUTH],
    outline: box(-1.4, -4, 1.4, 4),
    tee: [0, 3.3],
    cup: [0, -3.1],
    ramp: { z0: 1, z1: -1.6, h: 0.55 },
    theme: "rocket",
  },
  {
    name: "Last Train Home",
    par: 2,
    tip: "Down the funnel. A hole in one here rings the bell.",
    at: [COLS[0], SOUTH],
    outline: box(-1.7, -4, 1.7, 4),
    tee: [0, 3.3],
    cup: [0, -3.15],
    walls: [[-1.7, -0.7, -0.4, -2.2], [1.7, -0.7, 0.4, -2.2]],
    theme: "plain",
  },
];
export const STATION_HOLES: Hole[] = DRAWN.map((h, i) => (i >= 4 ? turned(h) : h));

function golf(ctx: BuildCtx) {
  const G = STATION.golf;
  // Walks over the lawn: the one down the middle with a way in off the street, and one all round outside the fence.
  const walk = MAT.concrete();
  const path = (x0: number, x1: number, z0: number, z1: number) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + 0.012, (z0 + z1) / 2, walk);
  path(STATION.minX, G.maxX - 1, 546.6, 551.4);
  path(STATION.minX, G.minX, G.minZ, 546.6);
  path(STATION.minX, G.minX, 551.4, 562.4);
  STATION_HOLES.forEach((h, i) => {
    hole(ctx, h, i + 1);
    const [x, z0] = h.at;
    const way = playDir(h);
    const z = (d: number) => z0 - way * d;
    const p = new Part();
    if (h.theme === "train") {
      // The engine stands over the lane on its two side tanks.
      for (const s of [-1, 1]) {
        p.box(0.9, 0.62, 1.5, 0x20242a, x + s * 1.1, Y0 + 0.31, z(-0.2));
        for (const d of [-0.5, 0, 0.5]) p.cyl(0.24, 0.24, 0.08, RED, x + s * 1.58, Y0 + 0.26, z(-0.2 + d), 16, 0, Math.PI / 2);
      }
      p.box(3.1, 0.16, 2, 0x20242a, x, Y0 + 0.72, z(-0.2));
      p.cyl(0.52, 0.52, 1.5, TEAL, x, Y0 + 1.34, z(0.1), 20, Math.PI / 2);
      p.cyl(0.54, 0.54, 0.1, GOLD, x, Y0 + 1.34, z(0.86), 20, Math.PI / 2);
      p.cyl(0.15, 0.11, 0.62, 0x20242a, x, Y0 + 2.1, z(0.5)).cyl(0.24, 0.15, 0.18, 0x20242a, x, Y0 + 2.46, z(0.5));
      p.ball(0.2, GOLD, x, Y0 + 1.94, z(-0.1));
      p.box(1.5, 1.2, 0.8, RED, x, Y0 + 1.4, z(-0.95)).box(1.8, 0.1, 1.05, 0x20242a, x, Y0 + 2.05, z(-0.95));
      p.bulb(0xfff0c0, x, Y0 + 1.6, z(0.95), 0.13);
    } else if (h.theme === "mill") {
      // The mill house over the gate; the wheel in it is the one that turns.
      for (const s of [-1, 1]) p.box(1.05, 1.9, 0.9, 0x8a6a4a, x + s * 1.08, Y0 + 0.95, z(-0.8));
      p.add(new THREE.CylinderGeometry(0.02, 2, 1.3, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.5), 0x7a2a22, x, Y0 + 2.5, z(-0.8));
      for (const s of [-1, 1]) p.box(0.34, 0.4, 0.05, 0x20242a, x + s * 1.08, Y0 + 1.3, z(-0.33));
    } else if (h.theme === "clown") {
      const y = Y0 + 1.15;
      const face = z(-0.4);
      p.add(new THREE.SphereGeometry(1.06, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), 0xfff0e0, x, y - 0.1, z(-0.9));
      for (const s of [-1, 1]) {
        p.box(0.55, 0.62, 1, 0xfff0e0, x + s * 0.72, Y0 + 0.31, z(-0.9));
        p.ball(0.42, 0xff7a2a, x + s * 1.08, y + 0.3, z(-0.95));
        p.ball(0.16, 0xffffff, x + s * 0.36, y + 0.3, face + way * -0.42).ball(0.08, 0x2a6cd8, x + s * 0.36, y + 0.3, face + way * -0.56);
        p.ball(0.2, 0xff9aa0, x + s * 0.6, y - 0.08, face + way * -0.3);
      }
      p.ball(0.2, RED, x, y + 0.08, face + way * -0.56);
      p.add(new THREE.TorusGeometry(0.5, 0.09, 8, 20, Math.PI), RED, x, Y0 + 0.44, face + way * -0.3);
      p.add(new THREE.ConeGeometry(0.42, 1, 16), BLUE, x, y + 1.36, z(-0.95)).ball(0.13, GOLD, x, y + 1.9, z(-0.95));
    } else if (h.theme === "rocket") {
      const y = Y0 + 0.55;
      const rz = z(-3.1);
      const rx = x - 0.95;
      p.cyl(0.24, 0.3, 1.6, 0xf4f1ea, rx, y + 1.2, rz).cyl(0.01, 0.24, 0.6, RED, rx, y + 2.3, rz);
      for (let k = 0; k < 3; k++) p.box(0.05, 0.5, 0.4, RED, rx + Math.sin(k * 2.09) * 0.36, y + 0.55, rz + Math.cos(k * 2.09) * 0.36, k * 2.09);
      p.ball(0.13, 0x5ab8ff, rx, y + 1.5, rz + way * -0.22);
    }
    const g = new THREE.Group();
    p.into(g);
    for (const m of g.children as THREE.Mesh[]) ctx.solid.add(m.geometry, m.material as THREE.Material, 0, 0, 0);
  });
  // The fence, with the way in off the west walk, then hedges and lights.
  const rail = std(0xf4f1ea, 0.7);
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    for (const y of [0.45, 0.85]) ctx.solid.box(0.07, 0.1, len, (x0 + x1) / 2, Y0 + y, (z0 + z1) / 2, rail, yaw);
    for (let i = 0; i <= Math.round(len / 2.2); i++) {
      const t = i / Math.round(len / 2.2);
      ctx.solid.box(0.12, 1.05, 0.12, x0 + (x1 - x0) * t, Y0 + 0.52, z0 + (z1 - z0) * t, rail);
    }
    addSolid(ctx, Math.min(x0, x1) - 0.1, Math.max(x0, x1) + 0.1, Math.min(z0, z1) - 0.1, Math.max(z0, z1) + 0.1);
  };
  run(G.minX, G.minZ, G.maxX, G.minZ);
  run(G.maxX, G.minZ, G.maxX, G.maxZ);
  run(G.minX, G.minZ, G.minX, 546);
  run(G.minX, 552, G.minX, G.maxZ);
  run(G.minX, G.maxZ, G.maxX, G.maxZ);
  for (const [x, z] of [[206.2, 539.4], [214.9, 540], [224.2, 539.4], [206.2, 558.6], [215, 559], [224.2, 558.6], [232.8, 540], [232.8, 558]] as const) bush(ctx, x, z, 0.9, Y0, "hedge");
  for (const x of [206.1, 215.1, 224.1]) {
    ctx.solid.cyl(0.05, 0.07, 3.4, x, Y0 + 1.7, 549, MAT.black(), 7);
    ctx.solid.add(new THREE.SphereGeometry(0.24, 12, 9), emissiveMat(ctx, 0xfff0d0, 0.5, 2.6), x, Y0 + 3.5, 549);
    ctx.lamps.push({ x, y: Y0 + 3.4, z: 549, color: 0xfff0d0 });
    ctx.flat.flat(9, 9, x, Y0 + 0.05, 549, poolMat(ctx, 0xfff0d0, 0.36));
  }
  stringLights(ctx, 206.1, Y0 + 3.7, 549, 215.1, Y0 + 3.7, 549);
  stringLights(ctx, 215.1, Y0 + 3.7, 549, 224.1, Y0 + 3.7, 549);
  // The hut that hands out the putters.
  const hx = 199.2;
  ctx.solid.box(2.4, 2.3, 1.5, hx + 0.4, Y0 + 1.15, 551.9, std(TEAL, 0.7));
  ctx.solid.add(new THREE.ConeGeometry(2, 1, 4).rotateY(Math.PI / 4), std(RED, 0.6), hx + 0.4, Y0 + 2.8, 551.9);
  ctx.flat.wall(2, 0.5, hx + 0.4, Y0 + 1.95, 551.13, sign("MINI GOLF", "#fff6de", "#1f5ad0", { sub: "8 HOLES", w: 384, h: 96 }), YAW.north);
  addSolid(ctx, hx - 0.8, hx + 1.6, 551.1, 552.7);
}

// ------------------------------------------------------------------ the lot

const netMat = () =>
  once("cagenet", () => {
    const m = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      map: tex(64, 64, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.strokeStyle = "rgba(20,24,30,0.62)";
        g.lineWidth = 3;
        g.strokeRect(0, 0, w, h);
      }),
    });
    return m;
  });

export const STATION_STOPS: { x: number; z: number; fx: number; fz: number; act: "watch" | "cheer" | "eat" | "serve" }[] = [];

/** The whole block, built of what never moves. The boats and the pitching machines belong to the games. */
export function stationLot(ctx: BuildCtx, L: Rect) {
  STATION_STOPS.length = 0;
  lotSurface(ctx, { ...L, minZ: 562.4 }, "concrete");
  ownLawn(ctx, { ...L, maxZ: 562.4 });
  const cx = STATION.door.x;
  const front = STATION.hall.maxZ;
  const f = new Frame(ctx, cx, front, YAW.south);
  const wide = STATION.hall.maxX - STATION.hall.minX;
  const deep = STATION.hall.maxZ - STATION.hall.minZ;
  const mid = (STATION.hall.minX + STATION.hall.maxX) / 2 - cx;
  const cream = std(0xf4e8cc, 0.85);
  const h = 6;
  f.box(wide, h, deep, mid, Y0 + h / 2, -deep / 2, cream);
  f.solid(mid - wide / 2, mid + wide / 2, -deep, 0);
  // Bands of the colours right round it, and a teal roof with a hip.
  [[RED, 4.9], [GOLD, 5.25], [BLUE, 5.6]].forEach(([c, y]) => f.box(wide + 0.12, 0.34, deep + 0.12, mid, Y0 + y!, -deep / 2, std(c!, 0.6)));
  f.box(wide + 0.8, 0.3, deep + 0.8, mid, Y0 + h, -deep / 2, std(TEAL, 0.5));
  f.add(new THREE.CylinderGeometry(0.62, 1, 2.2, 4, 1).rotateY(Math.PI / 4).scale(wide * 0.72, 1, deep * 0.72), std(0x0f7a76, 0.55), mid, Y0 + h + 1.1, -deep / 2);
  // Windows down the front, each lit in its own colour.
  for (const x of [-13, -9.4, 9.4, 13]) {
    const hue = [0xffd890, 0xffb0a0, 0xa8d8ff, 0xffe6a0][Math.abs(Math.round(x)) % 4]!;
    f.box(2.5, 2.5, 0.12, x, Y0 + 2.1, 0.04, std(0xffffff, 0.6));
    f.box(2.2, 2.2, 0.14, x, Y0 + 2.1, 0.06, emissiveMat(ctx, hue, 0.12, 1.7));
    for (const a of [-0.55, 0.55]) f.box(0.07, 2.2, 0.18, x + a, Y0 + 2.1, 0.06, std(0xffffff, 0.6));
    f.box(2.5, 0.3, 0.22, x, Y0 + 3.5, 0.08, std([RED, BLUE, TEAL, GOLD][Math.abs(Math.round(x)) % 4]!, 0.6));
  }
  // The clock tower over the door, like the front of a railroad station.
  const tw = 5.4;
  f.box(tw, 10.4, 2.4, 0, Y0 + 5.2, 0.1, cream);
  for (const s of [-1, 1]) f.box(0.5, 10.4, 0.3, s * (tw / 2 - 0.1), Y0 + 5.2, 1.36, std(RED, 0.6));
  f.solid(-tw / 2, -1.7, -0.5, 1.4);
  f.solid(1.7, tw / 2, -0.5, 1.4);
  f.box(tw + 0.7, 0.3, 3.1, 0, Y0 + 10.4, 0.1, std(BLUE, 0.6));
  f.add(new THREE.ConeGeometry(3.7, 3, 4).rotateY(Math.PI / 4).scale(1.05, 1, 0.62), std(RED, 0.55), 0, Y0 + 12, 0.1);
  f.add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), MAT.gold(), 0, Y0 + 14.2, 0.1);
  f.add(new THREE.SphereGeometry(0.2, 12, 9), MAT.gold(), 0, Y0 + 15, 0.1);
  const face = lit(
    ctx,
    tex(
      256,
      256,
      (g, w) => {
        g.fillStyle = "#1f5ad0";
        g.fillRect(0, 0, w, w);
        g.fillStyle = "#fff8e6";
        g.beginPath();
        g.arc(128, 128, 112, 0, 7);
        g.fill();
        g.strokeStyle = "#d8322a";
        g.lineWidth = 12;
        g.stroke();
        g.strokeStyle = "#1a1a22";
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          g.lineWidth = i % 3 ? 5 : 11;
          g.beginPath();
          g.moveTo(128 + Math.sin(a) * 86, 128 - Math.cos(a) * 86);
          g.lineTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100);
          g.stroke();
        }
        g.lineCap = "round";
        for (const [a, r, lw] of [[5.35, 54, 12], [1, 80, 8]] as const) {
          g.lineWidth = lw;
          g.beginPath();
          g.moveTo(128, 128);
          g.lineTo(128 + Math.sin(a) * r, 128 - Math.cos(a) * r);
          g.stroke();
        }
      },
      { repeat: false },
    ),
    0.9,
    1.4,
  );
  f.wall(2.5, 2.5, 0, Y0 + 8.7, 1.32, face, ctx.flat);
  // The name, on a board across the front.
  f.box(15.6, 2, 0.3, 0, Y0 + 5.7, 1.5, std(0x14204a, 0.6));
  f.box(15.9, 0.14, 0.4, 0, Y0 + 6.72, 1.5, MAT.gold());
  f.box(15.9, 0.14, 0.4, 0, Y0 + 4.68, 1.5, MAT.gold());
  f.wall(15.2, 1.8, 0, Y0 + 5.7, 1.67, lit(ctx, nameBoard(), 0.95, 1.5), ctx.flat);
  for (let i = 0; i < 24; i++) f.add(new THREE.OctahedronGeometry(0.075, 1), emissiveMat(ctx, [0xffe08a, 0xff8a7a, 0x8ac8ff][i % 3]!, 0.9, 3), -7.8 + i * 0.678, Y0 + 6.86, 1.62, ctx.flat);
  // The door.
  f.box(3.3, 3, 0.2, 0, Y0 + 1.5, 1.24, emissiveMat(ctx, 0xffe0b0, 0.6, 1.5));
  for (const x of [-1.6, 0, 1.6]) f.box(0.12, 3, 0.3, x, Y0 + 1.5, 1.28, std(RED, 0.5));
  f.box(5.6, 0.24, 2.6, 0, Y0 + 3.5, 2.2, std(GOLD, 0.6));
  f.solid(-1.7, 1.7, -0.5, 1.2);
  f.flat(9, 5, 0, Y0 + 0.02, 3, poolMat(ctx, 0xffe0b0, 0.5), ctx.flat);
  f.lamp(0, Y0 + 3.2, 2.8, 0xffe0b0);
  // Round the back, a sign that says which way to go.
  const post = new Frame(ctx, 196.2, 611, YAW.west);
  post.add(new THREE.CylinderGeometry(0.06, 0.08, 3.3, 8), std(RED, 0.5), 0, Y0 + 1.65, 0);
  ["GO-KARTS", "BUMPER BOATS", "BATTING CAGES", "MINI GOLF"].forEach((t, i) => {
    const m = sign(t, "#ffffff", ["#d8322a", "#1f5ad0", "#149a94", "#c0267a"][i]!, { w: 384, h: 72 });
    post.wall(1.9, 0.36, 0, Y0 + 3.05 - i * 0.42, 0.08, m, ctx.flat);
    post.wall(1.9, 0.36, 0, Y0 + 3.05 - i * 0.42, -0.08, m, ctx.flat, Math.PI);
  });

  buildKartTrack(ctx, STATION_KARTS, "#ffd23a", 1.3);
  kartPit(ctx);
  pond(ctx);
  cages(ctx);
  golf(ctx);
  // The walks: benches, bins, planters, lights.
  bench(ctx, 200.6, 583.9, YAW.south);
  bench(ctx, 235, 604, YAW.west);
  trashCan(ctx, 215.7, 583.4);
  trashCan(ctx, 234.8, 627.4);
  for (const x of [204.6, 225.4]) planter(ctx, x, 628.4, Y0, { kind: "fern", mat: std(x < 215 ? BLUE : TEAL, 0.6) });
  const back = new Frame(ctx, 0, 0, YAW.south);
  lotLight(ctx, back, 195.2, 563.6, 0xfff0d8);
  lotLight(ctx, back, 234.7, 585, 0xfff0d8);
  for (const [x, z, fx, fz, act] of [
    [204, 584.8, 206, 574, "watch"], [211, 582.6, 208, 574, "cheer"], [218.4, 585.4, 215, 598, "watch"], [226, 585.6, 220, 598, "cheer"],
    [196, 590, 205, 598, "watch"], [196.2, 604, 205, 600, "cheer"], [234.4, 594, 225, 598, "watch"], [234.2, 612, 226, 604, "watch"],
    [222.6, 584.4, 222.6, 574, "watch"], [228, 584.4, 228, 574, "watch"], [204.2, 549.6, 201.6, 541, "watch"], [213, 547.6, 210.6, 540, "cheer"],
    [222, 550.4, 219.6, 558, "watch"], [231, 548, 228.6, 541, "watch"], [209, 629.6, 215, 626, "watch"], [221.6, 629.4, 215, 626, "watch"],
  ] as const) STATION_STOPS.push({ x, z, fx, fz, act });
  for (const [x, z, fx, fz] of [[199.4, 550.6, 197, 549.4], [213.6, 583.6, 210, 583]] as const) STATION_STOPS.push({ x, z, fx, fz, act: "serve" });
}

function nameBoard() {
  return tex(
    1024,
    122,
    (g, w, h) => {
      g.fillStyle = "#14204a";
      g.fillRect(0, 0, w, h);
      const word = "CELEBRATION STATION";
      const cs = ["#ff4a3a", "#ffd23a", "#4ac8ff", "#7dff6a", "#ff8ad8"];
      g.font = '900 92px "Arial Black", Impact, sans-serif';
      g.textBaseline = "middle";
      const k = Math.min(1, (w - 60) / g.measureText(word).width);
      g.save();
      g.translate(30, h / 2);
      g.scale(k, 1);
      let x = 0;
      [...word].forEach((ch, i) => {
        // Every letter a different colour, and none of them quite straight.
        g.save();
        const cw = g.measureText(ch).width;
        g.translate(x + cw / 2, 5 + (i % 2 ? 6 : -6));
        g.rotate((i % 3) * 0.05 - 0.05);
        g.lineWidth = 9;
        g.strokeStyle = "#0a1028";
        g.textAlign = "center";
        g.strokeText(ch, 0, 0);
        g.fillStyle = cs[i % cs.length]!;
        g.fillText(ch, 0, 0);
        g.restore();
        x += cw;
      });
      g.restore();
    },
    { repeat: false, aniso: 8 },
  );
}

function kartPit(ctx: BuildCtx) {
  // The queue: a canopy by the start line, tyres stacked beside it.
  const { x, z } = STATION_SPOTS.karts;
  for (const [dx, dz] of [[-2.2, -0.9], [2.2, -0.9], [-2.2, 1], [2.2, 1]] as const) ctx.solid.cyl(0.06, 0.06, 2.8, x + dx, Y0 + 1.4, z + dz, std(0xf4f1ea, 0.6), 8);
  ctx.solid.add(new THREE.ConeGeometry(3.4, 0.9, 4).rotateY(Math.PI / 4).scale(1, 1, 0.55), std(RED, 0.7), x, Y0 + 3.2, z);
  ctx.flat.wall(3.6, 0.5, x, Y0 + 2.68, z - 1.05, neon(ctx, "GO-KARTS", "#ffd23a", { w: 512, h: 72 }), YAW.north);
  ctx.flat.wall(3.6, 0.5, x, Y0 + 2.68, z + 1.05, neon(ctx, "GO-KARTS", "#ffd23a", { w: 512, h: 72 }));
  for (let i = 0; i < 6; i++) ctx.solid.add(new THREE.TorusGeometry(0.27, 0.12, 8, 14).rotateX(Math.PI / 2), std(i % 2 ? 0xf4f1ea : 0x17171a, 0.9), 204.4 + (i > 2 ? 0.8 : 0), Y0 + 0.13 + (i % 3) * 0.23, 586.2);
}

function pond(ctx: BuildCtx) {
  const P = STATION.pond;
  const w = P.maxX - P.minX;
  const d = P.maxZ - P.minZ;
  const cx = (P.minX + P.maxX) / 2;
  const cz = (P.minZ + P.maxZ) / 2;
  const water = once("stationpond", () => {
    const m = new THREE.MeshStandardMaterial({
      roughness: 0.16,
      metalness: 0.1,
      emissive: 0x0a5a8a,
      emissiveIntensity: 0.4,
      map: tex(256, 256, (g, W, H) => {
        g.fillStyle = "#1f9ad8";
        g.fillRect(0, 0, W, H);
        g.lineWidth = 3;
        for (let i = 0; i < 70; i++) {
          g.strokeStyle = i % 2 ? "rgba(190,240,255,0.35)" : "rgba(10,80,140,0.3)";
          g.beginPath();
          g.ellipse((i * 83) % W, (i * 47) % H, 12 + (i % 5) * 5, 5 + (i % 3) * 3, i, i % 3, (i % 3) + 2.6);
          g.stroke();
        }
      }),
    });
    ctx.glow.emissive(m, 0.3, 0.9);
    return m;
  });
  ctx.ground.flat(w, d, cx, Y0 + 0.2, cz, water, 0, 6);
  // A padded wall all round, in the colours, with a gap at the dock.
  const wall = (x0: number, x1: number, z0: number, z1: number) => {
    const along = Math.max(x1 - x0, z1 - z0);
    const n = Math.round(along / 1.7);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const flat = x1 - x0 > z1 - z0;
      ctx.solid.box(flat ? along / n - 0.04 : 0.5, 0.62, flat ? 0.5 : along / n - 0.04, flat ? x0 + along * t : (x0 + x1) / 2, Y0 + 0.31, flat ? (z0 + z1) / 2 : z0 + along * t, std([RED, GOLD, BLUE, 0xf4f1ea][i % 4]!, 0.5));
    }
    addSolid(ctx, x0, x1, z0, z1);
  };
  wall(P.minX - 0.5, P.maxX + 0.5, P.minZ - 0.5, P.minZ);
  wall(P.minX - 0.5, P.maxX + 0.5, P.maxZ, P.maxZ + 0.5);
  wall(P.minX - 0.5, P.minX, P.minZ, P.maxZ);
  wall(P.maxX, P.maxX + 0.5, P.minZ, P.maxZ);
  addSolid(ctx, P.minX, P.maxX, P.minZ, P.maxZ);
  // An arch over the way on, and a fountain in the middle that is only for looking at.
  const x = STATION_SPOTS.boats.x;
  for (const s of [-1, 1]) ctx.solid.cyl(0.09, 0.11, 3, x + s * 2.4, Y0 + 1.5, P.maxZ + 0.75, std(0xf4f1ea, 0.6), 8);
  ctx.solid.box(5.4, 0.8, 0.2, x, Y0 + 3.2, P.maxZ + 0.75, std(BLUE, 0.6));
  const board = neon(ctx, "BUMPER BOATS", "#5ae0ff", { w: 640, h: 96 });
  ctx.flat.wall(5.1, 0.7, x, Y0 + 3.2, P.maxZ + 0.87, board);
  ctx.flat.wall(5.1, 0.7, x, Y0 + 3.2, P.maxZ + 0.63, board, YAW.north);
  ctx.flat.flat(w + 5, d + 5, cx, Y0 + 0.24, cz, poolMat(ctx, 0x9adfff, 0.3));
  ctx.lamps.push({ x: cx, y: Y0 + 4, z: cz, color: 0x9adfff });
}

function cages(ctx: BuildCtx) {
  const C = STATION.cages;
  const net = netMat();
  const pole = std(0x2a6a4a, 0.5, 0.4);
  const turf = std(0x2f7a3a, 0.95);
  const h = 4.4;
  const cz = (C.minZ + C.maxZ) / 2;
  const d = C.maxZ - C.minZ;
  ctx.ground.flat(C.maxX - C.minX, d, (C.minX + C.maxX) / 2, Y0 + 0.04, cz, turf);
  const hang = (w: number, x: number, z: number, yaw: number) => ctx.flat.wall(w, h, x, Y0 + h / 2, z, net, yaw, w / 0.4, h / 0.4);
  for (let i = 0; i <= 3; i++) {
    const x = C.minX + i * CAGE_W;
    hang(d, x, cz, YAW.east);
    for (const z of [C.minZ, cz, C.maxZ]) ctx.solid.cyl(0.05, 0.05, h, x, Y0 + h / 2, z, pole, 7);
    ctx.solid.box(0.07, 0.07, d, x, Y0 + h, cz, pole);
    addSolid(ctx, x - 0.08, x + 0.08, C.minZ, C.maxZ);
  }
  hang(C.maxX - C.minX, (C.minX + C.maxX) / 2, C.minZ, YAW.south);
  hang(C.maxX - C.minX, (C.minX + C.maxX) / 2, C.maxZ, YAW.south);
  for (const z of [C.minZ, cz, C.maxZ]) ctx.solid.box(C.maxX - C.minX, 0.07, 0.07, (C.minX + C.maxX) / 2, Y0 + h, z, pole);
  addSolid(ctx, C.minX, C.maxX, C.minZ - 0.1, C.minZ + 0.1);
  addSolid(ctx, C.minX, C.maxX, C.maxZ - 0.1, C.maxZ + 0.1);
  STATION_SPOTS.cages.forEach((s, i) => {
    // The plate, the boxes, and a target at the far end.
    const plate = new THREE.Shape();
    for (const [a, b] of [[-0.22, 0], [0.22, 0], [0.22, 0.2], [0, 0.42], [-0.22, 0.2]] as const) {
      if (plate.currentPoint.lengthSq()) plate.lineTo(a, b);
      else plate.moveTo(a, b);
    }
    const pg = new THREE.ShapeGeometry(plate);
    pg.rotateX(Math.PI / 2);
    ctx.ground.add(pg, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), s.x, Y0 + 0.06, 579.6);
    for (const k of [-1, 1])
      for (const [w, dd, dx, dz] of [[0.06, 1.8, 0.35, 0], [0.06, 1.8, 1.4, 0], [1.05, 0.06, 0.875, -0.9], [1.05, 0.06, 0.875, 0.9]] as const) ctx.ground.flat(w, dd, s.x + k * dx, Y0 + 0.055, 579.8 + dz, MAT.white());
    ctx.flat.wall(3.4, 2.2, s.x, Y0 + 3.1, C.minZ + 0.06, sign("HOME RUN", "#fff6de", "#c0262a", { sub: "HIT THE SIGN", w: 512, h: 332 }));
    ctx.flat.wall(2.6, 0.62, s.x, Y0 + 3.9, C.maxZ + 0.06, sign(["SLOW  45 MPH", "MEDIUM  60 MPH", "FAST  75 MPH"][i]!, "#ffffff", ["#149a94", "#1f5ad0", "#d8322a"][i]!, { w: 512, h: 120 }));
  });
  ctx.flat.wall(8, 0.9, (C.minX + C.maxX) / 2, Y0 + h + 0.55, C.maxZ + 0.05, neon(ctx, "BATTING CAGES", "#ff5a3a", { w: 768, h: 88 }));
  ctx.lamps.push({ x: 225, y: Y0 + 4.6, z: 574, color: 0xfff0d8 });
}

// ------------------------------------------------------------------ indoors

type Spot = { x: number; z: number };
export type StationRoom = Room & {
  cabinets: { id: string; x: number; z: number; fx: number; fz: number }[];
  prizes: Spot;
  pizza: Spot & { keepX: number; keepZ: number };
  /** The coin rides by the door: which, where it stands, and the bit that rocks. */
  coin: { id: string; name: string; x: number; z: number; body: THREE.Group }[];
  stops: { x: number; z: number; fx: number; fz: number; act: "watch" | "eat" | "cheer" | "play" | "dance" }[];
  staff: { x: number; z: number; fx: number; fz: number }[];
  back: Spot;
};

const CABS = ["duckdash", "meteor", "popcorn", "hawk", "marquee", "kudzu"];
export const STATION_CABINETS = CABS.map((id) => [...MOVIE_CABINETS, ...RETRO_CABINETS].find((c) => c.id === id)!);

export function buildStationRoom(): StationRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(1994);
  const C = ROOM.station;
  const W = 30;
  const D = 22;
  const H = 5.6;
  const carpet = new THREE.MeshStandardMaterial({
    roughness: 0.98,
    map: tex(256, 256, (g, w, h) => {
      g.fillStyle = "#1c1450";
      g.fillRect(0, 0, w, h);
      const cs = ["#ff4a7a", "#ffd23a", "#3ae0c8", "#7a5aff", "#ff8a2a"];
      for (let i = 0; i < 34; i++) {
        const x = (i * 71) % w;
        const y = (i * 113) % h;
        g.fillStyle = g.strokeStyle = cs[i % 5]!;
        g.lineWidth = 4;
        g.beginPath();
        if (i % 3 === 0) {
          g.arc(x, y, 8, 0, 7);
          g.fill();
        } else if (i % 3 === 1) {
          g.moveTo(x, y);
          g.lineTo(x + 14, y + 8);
          g.lineTo(x + 6, y + 18);
          g.lineTo(x + 22, y + 26);
          g.stroke();
        } else {
          g.moveTo(x, y);
          g.lineTo(x + 14, y + 4);
          g.lineTo(x + 5, y + 15);
          g.fill();
        }
      }
    }),
  });
  shell(ctx, C.x, C.z, W, D, H, carpet, std(0x2456b8, 0.9), std(0x1a1a3a, 0.95), 4);
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const at = (x: number, z: number) => ({ x: C.x + x, z: C.z + z });
  const lights: THREE.PointLight[] = [];
  const stops: StationRoom["stops"] = [];
  const go = (x: number, z: number, fx: number, fz: number, act: StationRoom["stops"][number]["act"]) => stops.push({ ...at(x, z), fx: C.x + fx, fz: C.z + fz, act });
  // Bands round the walls, and pennants strung across.
  for (const [c, y] of [[RED, 3.9], [GOLD, 4.15], [TEAL, 4.4]] as const) {
    f.box(W, 0.2, 0.08, 0, y, -D / 2 + 0.04, std(c, 0.7));
    f.box(W, 0.2, 0.08, 0, y, D / 2 - 0.04, std(c, 0.7));
    for (const s of [-1, 1]) f.box(0.08, 0.2, D, s * (W / 2 - 0.04), y, 0, std(c, 0.7));
  }
  const flags = new Part();
  for (const z of [-5, 1, 7])
    for (let i = 0; i < 24; i++) {
      const x = -W / 2 + 0.8 + i * ((W - 1.6) / 23);
      const y = 5.2 - Math.sin((i / 23) * Math.PI) * 0.7;
      flags.add(new THREE.ConeGeometry(0.17, 0.42, 3).rotateX(Math.PI).scale(1, 1, 0.12), [RED, GOLD, BLUE, 0x2fb84a, 0xff7ab0][i % 5]!, x, y - 0.2, z);
    }
  flags.into(group, false);

  // ---- West wall: the arcade.
  const wf = new Frame(ctx, C.x - W / 2, C.z, YAW.east);
  const cabinets = STATION_CABINETS.map((c, i) => cabinet(ctx, wf, -7.4 + i * 1.9, c));
  wf.wall(8.5, 0.95, -2.6, 3.1, 0.05, neon(ctx, "GAME STATION", "#5ae0ff", { w: 896, h: 104 }), ctx.flat);
  for (const c of cabinets.slice(1, 5)) stops.push({ x: c.x - 0.5, z: c.z, fx: c.fx, fz: c.fz, act: "play" });

  // Past the cabinets: two pinball tables, and the wall painted with the train the place is named for.
  pinball(ctx, wf, 4.6, 1, "DEPOT", "#ff5a3a");
  pinball(ctx, wf, 6.6, 1, "EXPRESS", "#5ae0ff");
  stops.push({ x: wf.wx(4.6, 2.5), z: wf.wz(4.6, 2.5), fx: wf.wx(4.6, 0.6), fz: wf.wz(4.6, 0.6), act: "play" });
  const mural = tex(
    1024,
    230,
    (g, w, h) => {
      g.fillStyle = "#123a8a";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = ["#ffd23a", "#ff7ab0", "#7dff6a", "#ffffff"][i % 4]!;
        g.beginPath();
        g.arc((i * 197) % w, (i * 53) % 110, 3 + (i % 3) * 2, 0, 7);
        g.fill();
      }
      g.fillStyle = "#1f8a4a";
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, 196 + Math.sin(x / 90) * 10);
      g.lineTo(w, h);
      g.fill();
      const cars = ["#d8322a", "#ffc93a", "#2fb84a", "#ff7ab0", "#149a94"];
      cars.forEach((c, i) => {
        const x = 60 + i * 178;
        g.fillStyle = c;
        g.fillRect(x, i ? 100 : 84, 158, i ? 76 : 92);
        g.fillStyle = "#fff6de";
        if (i) for (let k = 0; k < 3; k++) g.fillRect(x + 14 + k * 48, 114, 34, 28);
        else {
          g.fillRect(x + 104, 98, 38, 30);
          g.fillStyle = "#17171a";
          g.fillRect(x + 24, 46, 24, 40);
          g.fillStyle = "rgba(255,255,255,0.85)";
          for (const [a, b, r] of [[20, 34, 15], [-4, 20, 19], [-34, 10, 24]] as const) {
            g.beginPath();
            g.arc(x + a + 16, b, r, 0, 7);
            g.fill();
          }
        }
        g.fillStyle = "#17171a";
        for (const k of [28, 78, 128]) {
          g.beginPath();
          g.arc(x + k, 182, 17, 0, 7);
          g.fill();
        }
      });
    },
    { repeat: false },
  );
  wf.wall(8.8, 1.98, 6.2, 2.75, 0.05, new THREE.MeshStandardMaterial({ map: mural, roughness: 0.85 }));

  // ---- North: the pizza counter, with the ovens behind.
  const nf = new Frame(ctx, C.x, C.z - D / 2, YAW.south);
  const steel = std(0xb8bcc4, 0.35, 0.7);
  nf.box(11, 1.05, 0.8, 0, 0.52, 2.4, std(RED, 0.5));
  nf.box(11.2, 0.08, 0.95, 0, 1.09, 2.4, MAT.white());
  for (let i = 0; i < 22; i++) nf.box(0.48, 0.24, 0.02, -5.2 + i * 0.495, 0.9, 2.81, i % 2 ? MAT.white() : MAT.black(), ctx.flat);
  nf.solid(-5.6, 5.6, 1.95, 2.9);
  for (const x of [-3.4, -1.4]) {
    nf.box(1.8, 1.9, 0.9, x, 0.95, 0.5, steel);
    for (const y of [0.75, 1.4]) nf.box(1.4, 0.34, 0.05, x, y, 0.97, emissiveMat(ctx, 0xff7a2a, 1.2, 1.5), ctx.flat);
  }
  nf.box(2.6, 1.9, 0.8, 2.4, 0.95, 0.45, steel);
  // Pies on the counter, and a wall board.
  const pies = new Part();
  for (const [i, x] of [-4.2, -2.9, -1.6].entries()) {
    pies.cyl(0.34, 0.34, 0.03, 0xc8ccd4, x, 1.15, 0, 22).cyl(0.3, 0.3, 0.05, 0xd89a4a, x, 1.18, 0, 22).cyl(0.26, 0.26, 0.03, i === 1 ? 0xf0d070 : 0xe8b84a, x, 1.21, 0, 22);
    for (let k = 0; k < 8; k++) pies.cyl(0.04, 0.04, 0.012, [0xb0281e, 0x3a7a2a, 0x8a5a3a][i]!, x + Math.cos(k * 2.4) * (0.07 + (k % 3) * 0.07), 1.232, Math.sin(k * 2.4) * (0.07 + (k % 3) * 0.07), 9);
  }
  const pg = new THREE.Group();
  pies.into(pg, false);
  pg.position.set(C.x, 0, C.z - D / 2 + 2.4);
  group.add(pg);
  nf.wall(10.4, 1.3, 0, 3, 0.06, sign("PIZZA  ·  PITCHERS  ·  PARTIES", "#fff6de", "#8a1a20", { sub: "SLICE $3    PITCHER $4    ICE CREAM CAKE $5", w: 1024, h: 128 }), ctx.flat);
  const pizza = { ...at(-1.6, -D / 2 + 3.7), keepX: C.x - 1.6, keepZ: C.z - D / 2 + 1.6 };
  go(1.6, -D / 2 + 3.8, 1.6, -D / 2, "watch");
  go(3.6, -D / 2 + 3.9, 3.6, -D / 2, "watch");

  // ---- East wall: prizes.
  const ef = new Frame(ctx, C.x + W / 2, C.z - 2.4, YAW.west);
  ef.box(8, 0.95, 0.8, 0, 0.48, 2.3, std(BLUE, 0.4));
  ef.box(7.7, 0.5, 0.1, 0, 0.6, 2.72, new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.3 }), ctx.flat);
  ef.box(8.1, 0.06, 0.95, 0, 0.98, 2.3, MAT.gold());
  ef.solid(-4.1, 4.1, 1.8, 2.85);
  ef.wall(7.6, 0.85, 0, 4.9, 0.06, neon(ctx, "PRIZE DEPOT", "#ffd23a", { w: 768, h: 86 }), ctx.flat);
  const toys = new Part();
  for (let r = 0; r < 3; r++) {
    ef.box(7.8, 0.06, 0.4, 0, 1.25 + r * 0.82, 0.25, MAT.white());
    for (let i = 0; i < 9; i++) {
      const c = [0xff7ab0, 0x7ac8ff, 0xffd23a, 0xa87af0, 0x8ae07a, 0xff8a4a][(i * 2 + r) % 6]!;
      const x = -3.4 + i * 0.85;
      const y = 1.28 + r * 0.82;
      if ((i + r) % 3 === 0) toys.ball(0.24, c, x, y + 0.24, 0.27, 12);
      else if ((i + r) % 3 === 1) {
        toys.ball(0.18, c, x, y + 0.18, 0.27, 10).ball(0.13, c, x, y + 0.42, 0.29, 10);
        for (const s of [-1, 1]) toys.ball(0.05, c, x + s * 0.09, y + 0.53, 0.28, 6);
      } else toys.box(0.46, 0.3, 0.2, c, x, y + 0.16, 0.27).box(0.3, 0.12, 0.21, 0xffffff, x, y + 0.18, 0.28);
    }
  }
  const tg = new THREE.Group();
  toys.into(tg, false);
  tg.position.set(C.x + W / 2, 0, C.z - 2.4);
  tg.rotation.y = YAW.west;
  group.add(tg);
  const prizes = at(W / 2 - 3.7, -2.4);
  go(W / 2 - 3.8, 0.4, W / 2, 0.4, "watch");

  // ---- The middle: birthday tables, balloons, a cake.
  const party = new Part();
  for (const [x, z, c] of [[-3.8, -2.2, 0xff7ab0], [2.8, -2.2, 0x5ab8ff], [-3.8, 3, 0xffd23a], [2.8, 3, 0x7de06a]] as const) {
    f.box(3.6, 0.06, 1.1, x, 0.76, z, std(c, 0.7));
    f.box(3.5, 0.16, 1.14, x, 0.66, z, std(c, 0.7));
    for (const s of [-1.3, 1.3]) f.box(0.09, 0.7, 0.8, x + s, 0.36, z, steel);
    for (const s of [-1, 1]) f.box(3.4, 0.07, 0.36, x, 0.46, z + s * 0.98, std(0xf4f1ea, 0.6));
    f.solid(x - 1.8, x + 1.8, z - 1.1, z + 1.1);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) party.cyl(0.13, 0.13, 0.015, 0xffffff, x - 1.3 + i * 0.86, 0.8, z + s * 0.36, 14).cyl(0.04, 0.032, 0.11, [RED, BLUE, GOLD, TEAL][i]!, x - 1.1 + i * 0.86, 0.845, z + s * 0.22, 9);
    party.cyl(0.24, 0.24, 0.18, 0xfff4e8, x, 0.88, z, 20).cyl(0.245, 0.245, 0.04, c, x, 0.95, z, 20);
    for (let k = 0; k < 6; k++) party.cyl(0.01, 0.01, 0.12, 0xffffff, x + Math.cos(k) * 0.15, 1.02, z + Math.sin(k) * 0.15, 5).bulb(0xffc04a, x + Math.cos(k) * 0.15, 1.1, z + Math.sin(k) * 0.15, 0.02);
    for (let k = 0; k < 4; k++) {
      const bx = x + 1.62 + Math.sin(k * 2.2) * 0.26;
      const bz = z + Math.cos(k * 2.2) * 0.26;
      const by = 2.2 + (k % 3) * 0.24;
      party.add(new THREE.SphereGeometry(0.2, 12, 10).scale(1, 1.18, 1), [RED, GOLD, BLUE, 0xff7ab0][k]!, bx, by, bz);
      party.bar(0.004, 0xffffff, [bx, by - 0.22, bz], [x + 1.62, 0.8, z], 4);
    }
    go(x - 0.9, z + 1.35, x - 0.9, z, "eat");
    go(x + 0.8, z - 1.35, x + 0.8, z, "eat");
    go(x + 0.2, z + 1.4, x, z, "cheer");
  }
  const mg = new THREE.Group();
  party.into(mg, false);
  mg.position.set(C.x, 0, C.z);
  group.add(mg);

  // ---- By the door: the coin rides.
  const coin: StationRoom["coin"] = [];
  const ride = (id: string, name: string, x: number, build: (p: Part) => void) => {
    const z = 8.5;
    f.box(1.1, 0.3, 1.9, x, 0.15, z, std(0x20242a, 0.5));
    f.box(0.26, 1.1, 0.26, x + 0.75, 0.55, z + 0.6, std(RED, 0.4));
    f.box(0.18, 0.2, 0.02, x + 0.75, 0.9, z + 0.46, emissiveMat(ctx, 0xffd23a, 1, 1.4), ctx.flat);
    f.solid(x - 0.65, x + 0.95, z - 1, z + 1);
    const p = new Part();
    build(p);
    const body = new THREE.Group();
    p.into(body);
    body.position.set(C.x + x, 0.3, C.z + z);
    group.add(body);
    coin.push({ id, name, ...at(x, z), body });
  };
  ride("pony", "the pony", 5.2, (p) => {
    p.cyl(0.05, 0.05, 0.6, 0xc9ccd2, 0, 0.3, 0);
    p.add(new THREE.CapsuleGeometry(0.26, 0.7, 5, 14).rotateX(Math.PI / 2), 0x8a5a34, 0, 0.82, 0);
    p.box(0.2, 0.56, 0.26, 0x8a5a34, 0, 1.2, -0.52, 0, 0.4).box(0.18, 0.2, 0.46, 0x8a5a34, 0, 1.48, -0.74, 0, -0.3).box(0.06, 0.5, 0.16, 0x2a1810, 0, 1.3, -0.36, 0, 0.4);
    for (const s of [-1, 1]) p.box(0.1, 0.6, 0.12, 0x8a5a34, s * 0.15, 0.36, -0.42, 0, -0.6).box(0.1, 0.6, 0.12, 0x8a5a34, s * 0.15, 0.36, 0.42, 0, 0.6);
    p.box(0.42, 0.1, 0.5, RED, 0, 1.08, 0.08).box(0.07, 0.5, 0.07, 0x2a1810, 0, 0.8, 0.68, 0, -0.4);
  });
  ride("rocket", "the rocket", 8.2, (p) => {
    p.cyl(0.05, 0.05, 0.5, 0xc9ccd2, 0, 0.25, 0);
    p.cyl(0.36, 0.36, 1.1, 0xf4f1ea, 0, 0.72, 0.1, 20, Math.PI / 2).cyl(0.36, 0.02, 0.6, RED, 0, 0.72, -0.75, 20, Math.PI / 2);
    for (const s of [-1, 0, 1]) p.box(0.06, 0.5, 0.42, BLUE, s * 0.4, 0.72 + (s ? 0 : 0.42), 0.55, 0, 0, s ? Math.PI / 2 : 0);
    p.box(0.44, 0.12, 0.44, GOLD, 0, 1.08, 0.12).bulb(0xff8a3a, 0, 0.72, 0.74, 0.16);
  });
  ride("racer", "the race car", 11.2, (p) => {
    p.cyl(0.05, 0.05, 0.4, 0xc9ccd2, 0, 0.2, 0);
    p.box(0.7, 0.34, 1.6, BLUE, 0, 0.62, 0).box(0.72, 0.06, 1.62, 0xffffff, 0, 0.66, 0).box(0.74, 0.1, 0.3, RED, 0, 1.02, 0.72).box(0.5, 0.3, 0.12, 0x20242a, 0, 0.92, 0.42);
    for (const sx of [-1, 1]) for (const sz of [-0.5, 0.5]) p.cyl(0.24, 0.24, 0.16, 0x17171a, sx * 0.42, 0.44, sz, 16, 0, Math.PI / 2).cyl(0.11, 0.11, 0.18, GOLD, sx * 0.42, 0.44, sz, 12, 0, Math.PI / 2);
  });
  f.wall(7.4, 0.7, 8.2, 2.9, D / 2 - 0.05, neon(ctx, "KIDDIE EXPRESS", "#ff8ad8", { w: 768, h: 76 }), ctx.flat, Math.PI);
  go(6.7, 6.6, 6.7, 9, "watch");
  go(9.8, 6.6, 9.8, 9, "cheer");

  // ---- The doors, and the way through to the karts.
  f.box(4.2, 3, 0.14, 0, 1.5, D / 2 - 0.08, emissiveMat(ctx, 0xffd8a8, 0.5, 0.8));
  for (const x of [-2.1, 0, 2.1]) f.box(0.12, 3, 0.2, x, 1.5, D / 2 - 0.1, std(RED, 0.5));
  f.wall(1.6, 0.36, 0, 3.3, D / 2 - 0.05, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat, Math.PI);
  nf.box(2.2, 2.8, 0.12, 11.4, 1.4, 0.07, emissiveMat(ctx, 0xa8d8ff, 0.5, 0.8));
  for (const x of [10.3, 12.5]) nf.box(0.14, 2.9, 0.2, x, 1.45, 0.1, std(BLUE, 0.5));
  nf.wall(3.6, 0.62, 11.4, 3.25, 0.06, neon(ctx, "KARTS · BOATS · GOLF", "#7dff6a", { w: 640, h: 108 }), ctx.flat);
  for (const [x, z, c, p] of [[-9.5, 1, 0xffe0c0, 44], [0, 5, 0xfff0dc, 34], [9.5, 1, 0xffe0c0, 44]] as const) light(group, lights, C.x + x, 5, C.z + z, c, p, 20);
  finish(ctx, group);
  return {
    id: "station",
    group,
    bounds: { minX: C.x - W / 2, maxX: C.x + W / 2, minZ: C.z - D / 2, maxZ: C.z + D / 2 },
    solids: ctx.solids,
    floorY: 0,
    spawn: { ...at(0, D / 2 - 2.6), heading: Math.PI },
    exit: at(0, D / 2 - 1),
    lights,
    ambient: { sky: 0xfff0e0, ground: 0x5a4a8a, power: 1.25 },
    boom: 4.6,
    cabinets,
    prizes,
    pizza,
    coin,
    stops,
    staff: [
      { x: pizza.keepX, z: pizza.keepZ, fx: pizza.x, fz: pizza.z },
      { ...at(W / 2 - 1.4, -2.4), fx: C.x, fz: C.z - 2.4 },
    ],
    back: at(11.4, -D / 2 + 1.1),
  };
}

