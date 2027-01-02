import * as THREE from "three";
import { rng } from "../core/util";
import { tex } from "../gfx/tex";
import { Herd, beast, profile, statue, type Beast, type Kind } from "./animals";
import { MAT, YAW, addSolid, bench, bush, emissiveMat, globeLamp, neon, planter, poolMat, sign, std, tiledBox, trashCan, tree, type BuildCtx } from "./kit";
import type { FairStop } from "./fair";
import { CURB, ZOO } from "./map";

const Y0 = CURB;
/** Everything below is laid out from the gate: `u` is how far north of it, and z is the world's. */
const CX = ZOO.gate.x;

type Floor = "grass" | "sand" | "dirt" | "stone" | "ice";
type Pen = { u0: number; u1: number; z0: number; z1: number; floor: Floor };
export type Exhibit = { id: string; name: string; where: string; say: string; color: string; pen: Pen };

/** The exhibits, in the zoo's own parts. Each is looked into from its river side. */
export const EXHIBITS: Exhibit[] = [
  { id: "tigers", name: "Sumatran Tigers", where: "CAT COUNTRY", color: "#e07a24", pen: { u0: 32, u1: 62, z0: 684, z1: 714, floor: "grass" }, say: "Sumatran tigers are the smallest tigers there are, and among the rarest. No two wear the same stripes, and the stripes are on the skin under the fur too." },
  { id: "lions", name: "African Lions", where: "CAT COUNTRY", color: "#d8a044", pen: { u0: 68, u1: 96, z0: 684, z1: 714, floor: "sand" }, say: "A lion's roar carries five miles. The lionesses do most of the hunting. He does most of the lying down." },
  { id: "china", name: "Red Pandas & Cranes", where: "CHINA", color: "#c0392b", pen: { u0: -94, u1: -32, z0: 684, z1: 708, floor: "grass" }, say: "Ya Ya and Le Le, the giant pandas, lived here for twenty years. Le Le died in February 2023, and Ya Ya went home to China that spring. The two in stone are for them." },
  { id: "elephants", name: "African Elephants", where: "AFRICAN VELDT", color: "#a39a90", pen: { u0: -94, u1: -65, z0: 716, z1: 756, floor: "dirt" }, say: "An elephant's trunk has tens of thousands of muscles in it and not one bone. It can pull down a tree or pick up a peanut." },
  { id: "giraffes", name: "Giraffes & Zebras", where: "AFRICAN VELDT", color: "#d8a85a", pen: { u0: -61, u1: -32, z0: 716, z1: 756, floor: "sand" }, say: "That whole neck has seven bones in it, the same as yours. Every giraffe's patches are its own, and so are every zebra's stripes." },
  { id: "gorillas", name: "Gorillas", where: "PRIMATE CANYON", color: "#7a8a6a", pen: { u0: -22, u1: -1.5, z0: 716, z1: 748, floor: "grass" }, say: "Gorillas walk on their knuckles and build a new nest to sleep in every night. Primate Canyon opened in 1995, where Monkey Island used to be." },
  { id: "orangutans", name: "Orangutans", where: "PRIMATE CANYON", color: "#c86a2a", pen: { u0: 1.5, u1: 22, z0: 716, z1: 748, floor: "grass" }, say: "The name means person of the forest. A big male's arms can reach more than seven feet from fingertip to fingertip." },
  { id: "grizzlies", name: "Grizzly Bears", where: "TETON TREK", color: "#8a5a34", pen: { u0: 32, u1: 62, z0: 722, z1: 752, floor: "grass" }, say: "The hump on a grizzly's back is all muscle, for digging. This one is a bear. FedExForum has the other kind." },
  { id: "elk", name: "Elk", where: "TETON TREK", color: "#b08a5a", pen: { u0: 68, u1: 96, z0: 722, z1: 752, floor: "grass" }, say: "A bull elk grows a whole new set of antlers every year, sometimes an inch in a day." },
  { id: "wolves", name: "Gray Wolves", where: "TETON TREK", color: "#8a9098", pen: { u0: 68, u1: 96, z0: 760, z1: 792, floor: "grass" }, say: "Wolves sing in different notes so the pack sounds bigger than it is. Sounds like a studio trick to me." },
  { id: "hippos", name: "Hippos", where: "ZAMBEZI RIVER HIPPO CAMP", color: "#8a7a9a", pen: { u0: -94, u1: -32, z0: 764, z1: 796, floor: "sand" }, say: "Hippo Camp opened in April 2016. Hippos can't really swim. They walk along the bottom and come up for air, even in their sleep." },
  { id: "crocodiles", name: "Nile Crocodiles", where: "ZAMBEZI RIVER HIPPO CAMP", color: "#6a7a44", pen: { u0: -94, u1: -65, z0: 804, z1: 828, floor: "sand" }, say: "A crocodile can go months between meals. Still, stay behind the rail." },
  { id: "flamingos", name: "Flamingos", where: "ZAMBEZI RIVER HIPPO CAMP", color: "#ff8d92", pen: { u0: -61, u1: -32, z0: 804, z1: 828, floor: "grass" }, say: "They hatch grey. The pink comes from what they eat." },
  { id: "polar", name: "Polar Bears", where: "NORTHWEST PASSAGE", color: "#bfe0f0", pen: { u0: -22, u1: -1.5, z0: 766, z1: 800, floor: "ice" }, say: "Under the white fur the skin is black, and the fur itself is clear. Northwest Passage opened in March 2006." },
  { id: "sealions", name: "Sea Lions", where: "NORTHWEST PASSAGE", color: "#4ab0d8", pen: { u0: 1.5, u1: 22, z0: 766, z1: 784, floor: "stone" }, say: "You can tell a sea lion from a seal by the ears: a sea lion has little flaps, and it can walk on its flippers." },
];

export type Zoo = {
  group: THREE.Group;
  /** Where each thing is done from. */
  spots: Record<string, { x: number; z: number }>;
  stops: FairStop[];
  /** Start the sea lions' show. Says whether it was already going. */
  showtime(): boolean;
  /** Seconds until the geyser goes up, or 0 while it is. */
  geyserIn(): number;
  update(dt: number, time: number, eye: { x: number; z: number }): void;
};

const TANK = { u0: 2.5, u1: 21, z0: 766.6, z1: 783, h: 2.5 };
const GEYSER = { u: 46, z: 777, high: 7.6, every: 50, runs: 11 };
const SHOW = 16;

/** A face that leans in as it goes up, the way a temple's does. */
function lean(g: THREE.BufferGeometry, h: number, inset: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  g.computeBoundingBox();
  const hw = g.boundingBox!.max.x;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + h / 2) / h;
    p.setX(i, p.getX(i) * (1 - (inset * t) / hw));
    p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i) || 1) * inset * 0.35 * t);
  }
  g.computeVertexNormals();
  return g;
}

/** Bands of picture writing: birds, eyes, water, suns, feathers, snakes and the ring round a name. */
function glyphs(g: CanvasRenderingContext2D, x: number, y: number, w: number, s: number, seed: number) {
  const r = rng(seed);
  const paint = ["#8a2f1c", "#1f5c74", "#2c6a3a", "#5a3214", "#a8641a"];
  g.lineCap = g.lineJoin = "round";
  for (let px = x + s * 0.5; px < x + w - s * 0.4; px += s * 1.08) {
    const k = Math.floor(r() * 9);
    g.strokeStyle = g.fillStyle = paint[Math.floor(r() * paint.length)]!;
    g.lineWidth = s * 0.09;
    g.save();
    g.translate(px, y + s * 0.5);
    g.scale(s, s);
    g.lineWidth = 0.08;
    g.beginPath();
    if (k === 0) {
      // The eye.
      g.ellipse(0, 0, 0.36, 0.16, 0, 0, 7);
      g.moveTo(-0.05, 0.16);
      g.lineTo(-0.12, 0.4);
      g.moveTo(0.1, 0.15);
      g.quadraticCurveTo(0.3, 0.42, 0.38, 0.26);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 0.09, 0, 7);
      g.fill();
    } else if (k === 1) {
      // The looped cross.
      g.ellipse(0, -0.24, 0.12, 0.19, 0, 0, 7);
      g.moveTo(0, -0.05);
      g.lineTo(0, 0.42);
      g.moveTo(-0.25, 0.04);
      g.lineTo(0.25, 0.04);
      g.stroke();
    } else if (k === 2) {
      // Water.
      for (const dy of [-0.2, 0, 0.2]) {
        g.moveTo(-0.38, dy);
        for (let i = 1; i <= 8; i++) g.lineTo(-0.38 + i * 0.095, dy + (i % 2 ? -0.08 : 0));
      }
      g.stroke();
    } else if (k === 3) {
      // A standing bird.
      g.ellipse(0, 0.02, 0.3, 0.14, -0.35, 0, 7);
      g.fill();
      g.beginPath();
      g.arc(0.22, -0.26, 0.1, 0, 7);
      g.fill();
      g.beginPath();
      g.moveTo(0.3, -0.26);
      g.lineTo(0.42, -0.2);
      g.moveTo(-0.02, 0.14);
      g.lineTo(-0.02, 0.42);
      g.lineTo(0.12, 0.42);
      g.stroke();
    } else if (k === 4) {
      g.arc(0, 0, 0.27, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 0.09, 0, 7);
      g.fill();
    } else if (k === 5) {
      // A feather.
      g.moveTo(0, 0.42);
      g.lineTo(0, -0.3);
      g.quadraticCurveTo(0.28, -0.46, 0.2, -0.1);
      g.lineTo(0.02, 0.2);
      g.stroke();
    } else if (k === 6) {
      // A snake.
      g.moveTo(-0.4, 0.2);
      g.bezierCurveTo(-0.2, -0.1, -0.1, 0.4, 0.1, 0.1);
      g.bezierCurveTo(0.2, -0.1, 0.1, -0.3, 0.3, -0.3);
      g.stroke();
    } else if (k === 7) {
      // A reed and a loaf.
      g.moveTo(-0.16, 0.4);
      g.lineTo(-0.16, -0.36);
      g.lineTo(-0.02, -0.1);
      g.lineTo(-0.16, 0);
      g.stroke();
      g.beginPath();
      g.arc(0.2, 0.36, 0.17, Math.PI, 0);
      g.fill();
    } else {
      // The ring round a name.
      g.roundRect(-0.2, -0.4, 0.4, 0.72, 0.2);
      g.moveTo(-0.24, 0.4);
      g.lineTo(0.24, 0.4);
      g.moveTo(-0.08, -0.12);
      g.lineTo(0.08, -0.12);
      g.moveTo(0, 0);
      g.lineTo(0, 0.18);
      g.stroke();
    }
    g.restore();
  }
}

/** Sandstone, coursed and worn. */
function stone(g: CanvasRenderingContext2D, W: number, H: number, seed: number) {
  g.fillStyle = "#d9b77e";
  g.fillRect(0, 0, W, H);
  const r = rng(seed);
  const course = H / 14;
  for (let j = 0; j < 14; j++)
    for (let x = (j % 2) * -60; x < W; x += 120) {
      g.fillStyle = `rgba(${r() > 0.5 ? "255,236,196" : "120,78,34"},${r() * 0.1})`;
      g.fillRect(x, j * course, 120, course);
      g.strokeStyle = "rgba(110,74,36,0.2)";
      g.lineWidth = 1.5;
      g.strokeRect(x, j * course, 120, course);
    }
}

const WALL_ANIMALS: [Kind, string][][] = [
  [["elephant", "#6b6a72"], ["giraffe", "#b8742a"]],
  [["lion", "#a8641a"], ["hippo", "#5c5468"]],
  [["gorilla", "#2e2a28"], ["flamingo", "#c04a5a"], ["zebra", "#3a342e"]],
  [["elk", "#6a4426"], ["polar", "#f4eee0"], ["tiger", "#c8601c"]],
];

/** One side of a tower of the gate: two rows of animals, with writing between. */
function pylonFace(i: number) {
  return tex(
    1024,
    1024,
    (g, W, H) => {
      stone(g, W, H, 40 + i);
      const band = (y: number, h: number) => {
        g.fillStyle = "rgba(247,226,180,0.55)";
        g.fillRect(40, y, W - 80, h);
        g.fillStyle = "#8a2f1c";
        g.fillRect(40, y - 8, W - 80, 6);
        g.fillStyle = "#1f5c74";
        g.fillRect(40, y + h + 2, W - 80, 6);
      };
      band(70, 92);
      glyphs(g, 50, 78, W - 100, 76, 3 + i);
      band(508, 86);
      glyphs(g, 50, 514, W - 100, 72, 13 + i);
      band(900, 86);
      glyphs(g, 50, 906, W - 100, 72, 23 + i);
      const row = (list: [Kind, string][], y: number, h: number, flip: boolean) =>
        list.forEach(([k, c], n) => {
          g.fillStyle = c;
          g.strokeStyle = c;
          const tall = k === "giraffe" || k === "flamingo" || k === "elk" ? h : h * 0.74;
          profile(g, k, ((n + 0.5) / list.length) * (W - 120) + 60, y, tall, flip);
        });
      row(WALL_ANIMALS[i % 4]!, 490, 300, i % 2 === 1);
      row(WALL_ANIMALS[(i + 2) % 4]!, 884, 262, i % 2 === 1);
    },
    { repeat: false, aniso: 8 },
  );
}

function boardTex(e: Exhibit) {
  return tex(
    512,
    320,
    (g, W, H) => {
      g.fillStyle = "#1d2a20";
      g.fillRect(0, 0, W, H);
      g.fillStyle = e.color;
      g.fillRect(0, 0, W, 62);
      g.fillStyle = "#12180f";
      g.textAlign = "center";
      g.textBaseline = "middle";
      const fit = (t: string, w: number, px: number) => {
        do g.font = `400 ${px--}px "Bebas Neue", "Arial Narrow", Impact, sans-serif`;
        while (g.measureText(t).width > w && px > 12);
      };
      fit(e.where, W - 40, 40);
      g.fillText(e.where, W / 2, 34);
      g.fillStyle = "#f6ecd2";
      fit(e.name.toUpperCase(), W - 40, 84);
      g.fillText(e.name.toUpperCase(), W / 2, 128);
      const k = SHOWN[e.id]!;
      g.fillStyle = g.strokeStyle = e.color;
      profile(g, k, W / 2, H - 16, k === "crocodile" ? 40 : 118);
    },
    { repeat: false },
  );
}
const SHOWN: Record<string, Kind> = { tigers: "tiger", lions: "lion", china: "redpanda", elephants: "elephant", giraffes: "giraffe", gorillas: "gorilla", orangutans: "orangutan", grizzlies: "grizzly", elk: "elk", wolves: "wolf", hippos: "hippo", crocodiles: "crocodile", flamingos: "flamingo", polar: "polar", sealions: "sealion" };

export function buildZoo(ctx: BuildCtx): Zoo {
  const group = new THREE.Group();
  const stops: FairStop[] = [];
  const spots: Zoo["spots"] = {};
  const rand = rng(1906);
  const X = (u: number) => CX + u;
  const sand = std(0xd9b77e, 0.92);
  const dark = std(0xb98f56, 0.92);
  const red = std(0x9a3a22, 0.85);
  const blue = std(0x23627c, 0.85);
  const rock = [std(0x9a8f7e, 0.95), std(0x857b6c, 0.95), std(0xaaa08e, 0.95)];
  const ice = [std(0xe4eef2, 0.6), std(0xcfe0e8, 0.6), std(0xf4f8f8, 0.6)];
  const logs = std(0x6f5a44, 0.9);
  const box = (w: number, h: number, d: number, u: number, y: number, z: number, m: THREE.Material, yaw = 0) => ctx.solid.box(w, h, d, X(u), Y0 + y, z, m, yaw);
  const wall = (u0: number, u1: number, z0: number, z1: number) => addSolid(ctx, X(u0), X(u1), z0, z1);
  const boulder = (u: number, z: number, s: number, m = rock, high = 0.8) =>
    ctx.solid.add(new THREE.DodecahedronGeometry(s, 0).scale(1.2, high, 1), m[Math.floor(rand() * 3)]!, X(u), Y0 + s * high * 0.35, z, rand() * 6);

  // ---- The ground: lawns, then the walks and the plaza over them.
  ctx.ground.flat(ZOO.maxX - ZOO.minX, ZOO.maxZ - ZOO.minZ, (ZOO.minX + ZOO.maxX) / 2, Y0 + 0.004, (ZOO.minZ + ZOO.maxZ) / 2, MAT.grass(), 0, 8);
  const pave = MAT.pavers(ctx.glow);
  const walk = (u0: number, u1: number, z0: number, z1: number, lift = 0) => ctx.ground.flat(u1 - u0, z1 - z0, X((u0 + u1) / 2), Y0 + 0.012 + lift, (z0 + z1) / 2, pave, 0, 6);
  walk(-13, 13, 650, 677);
  walk(-94, -32, 677, 684);
  walk(32, 96, 677, 684);
  walk(-32, 32, 677, 716);
  walk(-94, -32, 708, 716);
  walk(32, 96, 714, 722);
  walk(-32, -22, 716, 832);
  walk(22, 32, 716, 832);
  walk(62, 68, 684, 714);
  walk(62, 68, 722, 752);
  walk(62, 68, 760, 796);
  walk(-65, -61, 716, 756);
  walk(-65, -61, 804, 828);
  walk(32, 96, 752, 760);
  walk(-94, -32, 756, 764);
  walk(-94, -32, 796, 804);
  walk(32, 96, 796, 804);
  walk(-22, 22, 748, 766);
  walk(1.5, 22, 784, 800);
  walk(-22, 22, 800, 806);

  // ---- The fence round it all.
  const iron = std(0x2f3a30, 0.6, 0.3);
  const fence = (u0: number, z0: number, u1: number, z1: number) => {
    const n = Math.round(Math.hypot(u1 - u0, z1 - z0) / 4);
    const w = Math.abs(u1 - u0) + 0.08;
    const d = Math.abs(z1 - z0) + 0.08;
    for (const y of [0.35, 2.05]) box(w, 0.07, d, (u0 + u1) / 2, y, (z0 + z1) / 2, iron);
    for (let i = 0; i <= n; i++) box(0.14, 2.4, 0.14, u0 + ((u1 - u0) * i) / n, 1.2, z0 + ((z1 - z0) * i) / n, iron);
    const g = new THREE.PlaneGeometry(Math.max(w, d), 1.7);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(w, d) * 1.6);
    ctx.flat.add(g, bars, X((u0 + u1) / 2), Y0 + 1.2, (z0 + z1) / 2, w > d ? 0 : Math.PI / 2);
    wall(Math.min(u0, u1) - 0.1, Math.max(u0, u1) + 0.1, Math.min(z0, z1) - 0.1, Math.max(z0, z1) + 0.1);
  };
  const bars = new THREE.MeshStandardMaterial({ color: 0x2f3a30, alphaTest: 0.5, side: THREE.DoubleSide, map: tex(32, 32, (g) => { g.clearRect(0, 0, 32, 32); g.fillStyle = "#fff"; g.fillRect(12, 0, 8, 32); }, { repeat: true }) });
  fence(-96.5, 675.5, -25, 675.5);
  fence(25, 675.5, 98.5, 675.5);
  fence(-96.5, 675.5, -96.5, 833);
  fence(98.5, 675.5, 98.5, 833);
  fence(-96.5, 833, 98.5, 833);

  // ---- The front: an Egyptian temple. Two leaning towers painted with animals and picture
  // writing, and between them the doorway on its columns with the winged sun over it.
  const gz = ZOO.gate.z;
  const cornice = (w: number, d: number, u: number, y: number) => {
    box(w + 0.3, 0.35, d + 0.3, u, y, gz, dark);
    box(w + 0.1, 0.5, d + 0.1, u, y + 0.4, gz, sand);
    box(w + 0.7, 0.4, d + 0.7, u, y + 0.82, gz, dark);
    const n = Math.floor(w / 0.8);
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) box(0.34, 0.5, 0.06, u - w / 2 + ((i + 0.5) * w) / n, y + 0.4, gz + s * (d / 2 + 0.07), i % 3 === 0 ? red : i % 3 === 1 ? blue : dark);
  };
  for (const s of [-1, 1]) {
    const W = 13.6;
    const H = 11.4;
    const u = s * 18;
    ctx.solid.add(lean(new THREE.BoxGeometry(W, H, 3.4), H, 0.7), sand, X(u), Y0 + H / 2, gz);
    for (const f of [0, 1]) {
      const face = new THREE.PlaneGeometry(W - 0.5, H - 0.5, 1, 6);
      const p = face.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const t = (p.getY(i) + H / 2) / H;
        p.setX(i, p.getX(i) * (1 - (0.7 * t) / (W / 2)));
        p.setZ(i, 1.7 + 0.04 - 0.245 * t);
      }
      face.computeVertexNormals();
      const map = pylonFace((s > 0 ? 1 : 0) + f * 2);
      const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.05 });
      ctx.glow.emissive(m, 0.05, 0.42);
      ctx.solid.add(face, m, X(u), Y0 + H / 2, gz, f ? 0 : Math.PI);
    }
    cornice(W - 1.4, 2.9, u, H);
    // Tall flagstaffs up the front of each tower.
    for (const k of [-1, 1]) {
      ctx.solid.cyl(0.07, 0.1, 15, X(u + k * 5.9), Y0 + 7.5, gz - 2.1, logs, 6);
      box(0.05, 0.9, 1.5, u + k * 5.9, 14.4, gz - 2.9, k * s > 0 ? red : blue);
    }
    wall(u - 6.9, u + 6.9, gz - 2.2, gz + 1.8);
    // The doorway's piers and columns.
    box(5.6, 8, 2.6, s * 8.4, 4, gz, sand);
    wall(s * 8.4 - 2.8, s * 8.4 + 2.8, gz - 1.3, gz + 1.3);
    for (const [cu, cz] of [[4.9, -1.9], [10, -1.9], [4.9, 1.9], [10, 1.9]] as const) {
      ctx.solid.cyl(0.52, 0.62, 5.6, X(s * cu), Y0 + 3, gz + cz, sand, 14);
      for (const [y, m] of [[0.9, red], [1.3, blue], [4.9, blue], [5.3, red]] as const) ctx.solid.cyl(0.6, 0.6, 0.18, X(s * cu), Y0 + y, gz + cz, m, 14);
      ctx.solid.add(new THREE.CylinderGeometry(1.0, 0.5, 0.9, 14), std(0x3f7a4a, 0.85), X(s * cu), Y0 + 6.2, gz + cz);
      ctx.solid.cyl(0.8, 0.8, 0.25, X(s * cu), Y0 + 0.12, gz + cz, dark, 14);
      box(1.2, 0.5, 1.2, s * cu, 6.85, gz + cz, dark);
      wall(s * cu - 0.6, s * cu + 0.6, gz + cz - 0.6, gz + cz + 0.6);
    }
  }
  box(22.6, 2.1, 5, 0, 8.1, gz, sand);
  cornice(22.6, 5, 0, 9.1);
  const wing = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.4, roughness: 0.6, map: tex(1024, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    for (const s of [-1, 1])
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 22; i++) {
          g.save();
          g.translate(W / 2 + s * (60 + i * 19), 60 + row * 26 + i * 1.5);
          g.rotate(-s * (0.12 + i * 0.022));
          g.fillStyle = ["#1f6a84", "#b23a22", "#e2b04a"][(i + row) % 3]!;
          g.beginPath();
          g.ellipse(0, 26, 9, 44 - row * 6, 0, 0, 7);
          g.fill();
          g.restore();
        }
    g.fillStyle = "#e0a02a";
    g.beginPath();
    g.arc(W / 2, 96, 62, 0, 7);
    g.fill();
    g.fillStyle = "#c2401c";
    g.beginPath();
    g.arc(W / 2, 96, 46, 0, 7);
    g.fill();
  }, { repeat: false }) });
  ctx.solid.wall(9.4, 2.2, X(0), Y0 + 11.4, gz - 2.62, wing, YAW.north);
  for (const [z, yaw] of [[gz - 2.54, YAW.north], [gz + 2.54, YAW.south]] as const)
    ctx.flat.wall(15, 1.75, X(0), Y0 + 8.1, z, neon(ctx, "MEMPHIS ZOO", "#ffcf5a", { sub: z < gz ? "OVERTON PARK · SINCE 1906" : "COME BACK AND SEE US", w: 1024, h: 128, border: false }), yaw);
  for (const u of [-5, 0, 5]) ctx.lamps.push({ x: X(u), y: Y0 + 6.4, z: gz, color: 0xffd9a0 });
  for (const s of [-1, 1]) {
    ctx.flat.flat(16, 8, X(s * 18), Y0 + 0.03, gz - 5, poolMat(ctx, 0xffc070, 0.4));
    ctx.lamps.push({ x: X(s * 18), y: Y0 + 4, z: gz - 5, color: 0xffc070 });
  }

  // ---- The Avenue of the Animals: stone beasts in two rows up to the doors.
  const carved = std(0xc6b494, 0.95);
  const AVENUE: [Kind, number][] = [["hippo", 1.05], ["lion", 1.55], ["elephant", 0.85], ["gorilla", 1.45]];
  AVENUE.forEach(([k, size], i) => {
    const z = 653.8 + i * 5.2;
    for (const s of [-1, 1]) {
      box(3, 0.8, 4.4, s * 11.6, 0.4, z, sand);
      box(3.2, 0.16, 4.6, s * 11.6, 0.82, z, dark);
      ctx.solid.add(statue(k), carved, X(s * 11.6), Y0 + 0.9, z, -s * (Math.PI / 2 + 0.0) + (s > 0 ? 0 : 0), 0, 0, size * 0.8);
      wall(s * 11.6 - 1.6, s * 11.6 + 1.6, z - 2.3, z + 2.3);
    }
  });
  for (const s of [-1, 1])
    for (const z of [656.4, 666.8]) globeLamp(ctx, X(s * 8.8), z, Y0);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) tree(ctx, X(s * (24 + i * 17)), 661 + (i % 2) * 6, 1.1, Y0);

  // ---- The plaza: the obelisk, Natch the bear, the cafe, benches.
  const ob = { u: 0, z: 697 };
  box(5, 0.5, 5, ob.u, 0.25, ob.z, dark);
  box(3.4, 0.9, 3.4, ob.u, 0.9, ob.z, sand);
  const needle = new THREE.MeshStandardMaterial({ roughness: 0.85, map: tex(128, 1024, (g, W, H) => {
    stone(g, W, H, 71);
    for (let i = 0; i < 10; i++) glyphs(g, 14, 40 + i * 96, 96, 88, 90 + i);
  }, { repeat: false }) });
  ctx.solid.add(new THREE.CylinderGeometry(0.85, 1.25, 11, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), needle, X(ob.u), Y0 + 6.8, ob.z);
  ctx.solid.add(new THREE.ConeGeometry(0.86, 1.4, 4).rotateY(Math.PI / 4), MAT.gold(), X(ob.u), Y0 + 13, ob.z);
  wall(-2.5, 2.5, ob.z - 2.5, ob.z + 2.5);
  for (const [du, dz] of [[-8, -5], [8, -5], [-8, 7], [8, 7]] as const) {
    planter(ctx, X(du), ob.z + dz, Y0, { w: 1.6, kind: "hedge" });
    wall(du - 0.85, du + 0.85, ob.z + dz - 0.85, ob.z + dz + 0.85);
    globeLamp(ctx, X(du * 1.9), ob.z + dz, Y0);
    addSolid(ctx, X(du * 1.9) - 0.2, X(du * 1.9) + 0.2, ob.z + dz - 0.2, ob.z + dz + 0.2);
  }
  // Natch: the ball club's bear the zoo was started for.
  const nz = { u: -14, z: 688 };
  box(2.6, 1, 3.4, nz.u, 0.5, nz.z, sand);
  ctx.solid.add(statue("grizzly"), std(0x4a3a2a, 0.45, 0.6), X(nz.u), Y0 + 1, nz.z, Math.PI);
  ctx.flat.wall(2.2, 0.6, X(nz.u), Y0 + 0.55, nz.z - 1.72, sign("NATCH", "#f3e2b8", "#3a2a18", { sub: "THE FIRST ONE HERE · 1906", w: 256, h: 72 }), YAW.north);
  wall(nz.u - 1.4, nz.u + 1.4, nz.z - 1.8, nz.z + 1.8);
  spots.natch = { x: X(nz.u), z: nz.z - 3 };
  stops.push({ x: X(nz.u + 1.6), z: nz.z - 3.4, fx: X(nz.u), fz: nz.z, act: "watch" });

  // The Cathouse Cafe, on the Cat Country side.
  const cafe = { u: 22, z: 708 };
  ctx.solid.add(tiledBox(11, 3.6, 6, 4), sand, X(cafe.u), Y0 + 1.8, cafe.z);
  box(12, 0.4, 7, cafe.u, 3.8, cafe.z, red);
  box(9, 1.2, 0.2, cafe.u, 1.7, cafe.z - 3.02, emissiveMat(ctx, 0xffd9a0, 0.5, 1.2));
  box(9.4, 0.14, 0.9, cafe.u, 1.04, cafe.z - 3.4, dark);
  ctx.flat.wall(8.4, 1, X(cafe.u), Y0 + 3.05, cafe.z - 3.06, neon(ctx, "CATHOUSE CAFE", "#ffb040", { w: 640, h: 80, border: false }), YAW.north);
  wall(cafe.u - 5.6, cafe.u + 5.6, cafe.z - 3.9, cafe.z + 3.1);
  spots.cafe = { x: X(cafe.u), z: cafe.z - 5 };
  stops.push({ x: X(cafe.u - 2), z: cafe.z - 4.7, fx: X(cafe.u - 2), fz: cafe.z, act: "watch" });
  for (const [u, z] of [[12, 706], [27, 698], [-26, 700], [-14, 706]] as const) {
    bench(ctx, X(u), z, YAW.north, Y0);
    trashCan(ctx, X(u + 1.8), z, Y0);
  }

  // ---- The exhibits: a low rock wall and a cable rail round each, a board at the front.
  const water = (color: number, opacity = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0, transparent: true, opacity, depthWrite: false, envMapIntensity: 0.5 });
  const pool = (u: number, z: number, ru: number, rz: number, m: THREE.Material, y = 0.2, edge = rock) => {
    ctx.flat.add(new THREE.CircleGeometry(1, 40).scale(ru, rz, 1).rotateX(-Math.PI / 2), m, X(u), Y0 + y, z);
    ctx.ground.add(new THREE.CircleGeometry(1, 40).scale(ru, rz, 1).rotateX(-Math.PI / 2), std(0x2c4a48, 1), X(u), Y0 + 0.024, z);
    const n = Math.round((ru + rz) * 2.4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      boulder(u + Math.cos(a) * (ru + 0.1), z + Math.sin(a) * (rz + 0.1), 0.42 + rand() * 0.3, edge, 0.6);
    }
  };
  const FLOORS: Record<Floor, THREE.Material | null> = { grass: null, sand: std(0xcfa86c, 1), dirt: std(0xa07850, 1), stone: std(0x9a948a, 0.95), ice: std(0xe2ebee, 0.8) };
  const rail = std(0x574a3c, 0.9);
  for (const e of EXHIBITS) {
    const { u0, u1, z0, z1, floor } = e.pen;
    const w = u1 - u0;
    const d = z1 - z0;
    const mu = (u0 + u1) / 2;
    const mz = (z0 + z1) / 2;
    const m = FLOORS[floor];
    if (m) ctx.ground.flat(w, d, X(mu), Y0 + 0.018, mz, m);
    const set = floor === "ice" ? ice : rock;
    if (e.id !== "sealions") {
      // Boulders along the foot of the rail, posts, and two cables.
      const edge = (a0: number, b0: number, a1: number, b1: number, seen: boolean) => {
        const len = Math.hypot(a1 - a0, b1 - b0);
        for (let i = 0; i < len / (seen ? 1.5 : 2.2); i++) {
          const t = ((i + 0.5) * (seen ? 1.5 : 2.2)) / len;
          if (t < 1) boulder(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t, seen ? 0.42 + rand() * 0.2 : 0.7 + rand() * 0.6, set, seen ? 0.6 : 1);
        }
        const n = Math.max(1, Math.round(len / 3));
        for (let i = 0; i <= n; i++) box(0.12, 1.3, 0.12, a0 + ((a1 - a0) * i) / n, 0.65, b0 + ((b1 - b0) * i) / n, rail);
        for (const y of [0.78, 1.24]) box(Math.abs(a1 - a0) + 0.06, 0.06, Math.abs(b1 - b0) + 0.06, (a0 + a1) / 2, y, (b0 + b1) / 2, rail);
      };
      edge(u0, z0, u1, z0, true);
      edge(u0, z1, u1, z1, false);
      edge(u0, z0, u0, z1, false);
      edge(u1, z0, u1, z1, false);
    }
    wall(u0 - 0.35, u1 + 0.35, z0 - 0.45, z1 + 0.35);
    // The board, by the near corner.
    const bu = e.id === "sealions" ? u1 - 1.4 : u0 + 2;
    const bz = z0 - 0.75;
    for (const s of [-0.7, 0.7]) box(0.09, 1.5, 0.09, bu + s, 0.75, bz + 0.05, rail);
    box(1.9, 1.2, 0.08, bu, 1.5, bz + 0.05, rail);
    ctx.flat.wall(1.8, 1.12, X(bu), Y0 + 1.5, bz, new THREE.MeshBasicMaterial({ map: boardTex(e) }), YAW.north);
    wall(bu - 0.95, bu + 0.95, bz - 0.05, z0);
    spots[e.id] = { x: X(bu), z: bz - 1.2 };
    // Folks at the rail.
    const n = Math.max(2, Math.round(w / 12));
    for (let i = 0; i < n; i++) {
      const u = u0 + 5 + ((w - 7) * (i + 0.3)) / n;
      stops.push({ x: X(u), z: z0 - 1.5 - (i % 2) * 0.8, fx: X(u), fz: z0 + 8, act: i % 3 === 2 ? "cheer" : "watch" });
    }
  }

  // ---- What is in them.
  const B: Beast[] = [];
  const put = (k: Kind, u: number, z: number, r: number, o: Partial<Beast> = {}) => {
    const b = beast(k, X(u), z, r, { y: Y0, wait: rand() * 6, heading: rand() * 6.28, walk: rand() * 6, ...o });
    B.push(b);
    return b;
  };
  const log = (u: number, z: number, len: number, yaw: number, r = 0.3, y = r) => ctx.solid.add(new THREE.CylinderGeometry(r, r * 1.15, len, 9).rotateZ(Math.PI / 2), logs, X(u), Y0 + y, z, yaw);
  const grove = (list: [number, number, number][]) => list.forEach(([u, z, s]) => tree(ctx, X(u), z, s, Y0));

  // Tigers: a pool, a rock ledge at the back, old temple blocks.
  pool(55, 691, 4.6, 3.4, water(0x3f8a86));
  put("tiger", 41, 695, 6);
  put("tiger", 47, 704, 4.5);
  for (let i = 0; i < 6; i++) boulder(36 + i * 4.6, 711.5, 1.5 + rand() * 0.8, rock, 1.1);
  box(5, 1.1, 3, 57, 0.55, 707, sand);
  put("tiger", 57, 707, 0, { y: Y0 + 1.1, heading: Math.PI - 0.5, how: "still" });
  grove([[34.5, 710, 1], [60, 712, 1.1]]);
  // Lions: pride rock, with him on top of it.
  box(7, 1.5, 4, 82, 0.6, 706, rock[2]!, 0.1);
  box(4.6, 1, 3, 83, 1.7, 706.6, rock[0]!, -0.15);
  for (const u of [77, 79, 87]) boulder(u, 705, 1.4, rock, 1);
  put("lion", 83, 706, 0, { y: Y0 + 2.2, heading: Math.PI + 0.35, how: "still", size: 1.12 });
  put("lioness", 76, 693, 5);
  put("lioness", 87, 694, 5.5);
  put("lioness", 75, 702, 2.5);
  grove([[71, 711, 1], [94, 711, 1.2], [93.6, 700, 0.8]]);
  // China: the red gate, the bridge and the pond, the two in stone.
  const lacquer = std(0xb0281c, 0.5);
  const tiles = std(0x2e6a4a, 0.6);
  for (const u of [-68, -58]) {
    ctx.solid.cyl(0.34, 0.4, 5.6, X(u), Y0 + 2.8, 684, lacquer, 12);
    addSolid(ctx, X(u) - 0.5, X(u) + 0.5, 683.4, 684.4);
  }
  box(12.6, 0.6, 0.5, -63, 4.5, 684, lacquer);
  box(11.4, 0.4, 0.4, -63, 3.7, 684, MAT.gold());
  ctx.flat.wall(5, 0.9, X(-63), Y0 + 4.95, 683.6, sign("CHINA", "#ffd23a", "#7a1a12", { w: 320, h: 60 }), YAW.north);
  for (const [w, y] of [[15, 5.5], [9.5, 6.7]] as const) {
    ctx.solid.add(new THREE.CylinderGeometry(0.2, 1.5, 1.1, 4, 1).rotateY(Math.PI / 4).scale(w / 2.1, 1, 1.3), tiles, X(-63), Y0 + y, 684);
    for (const s of [-1, 1]) ctx.solid.add(new THREE.ConeGeometry(0.16, 0.8, 6), MAT.gold(), X(-63 + s * (w / 2 - 0.1)), Y0 + y - 0.1, 684, 0, 0, -s * 0.9);
  }
  pool(-48, 695, 9, 5.5, water(0x3f7f8a));
  for (let i = 0; i < 4; i++) put("crane", -53 + i * 3.6, 694 + (i % 2) * 3.4, 0.9, { size: 1.15 });
  log(-85, 695, 7, 0.4, 0.28, 0.9);
  for (const du of [-2.6, 2.6]) log(-85 + du, 695 - du * 0.4, 1.1, Math.PI / 2, 0.3, 0.45);
  put("redpanda", -85.6, 695.3, 0, { y: Y0 + 1.17, heading: 0.4 + Math.PI / 2, how: "still", size: 1.5 });
  put("redpanda", -88, 690, 2.4, { size: 1.5 });
  put("redpanda", -82, 700, 2.8, { size: 1.5 });
  box(5.6, 0.7, 3.2, -71, 0.35, 692, sand);
  put("panda", -72.4, 692, 0, { y: Y0 + 0.7, heading: Math.PI + 0.5, how: "still", size: 1.1 });
  put("panda", -69.6, 692.2, 0, { y: Y0 + 0.7, heading: Math.PI - 0.5, how: "still", size: 1.1 });
  ctx.flat.wall(5, 0.55, X(-71), Y0 + 0.36, 690.36, sign("YA YA & LE LE", "#3a2a18", "#e6cf9c", { w: 512, h: 56 }), YAW.north);
  const cane = std(0x6a9a3a, 0.7);
  for (let i = 0; i < 70; i++) {
    const u = -93 + rand() * 60;
    const h = 3.4 + rand() * 2.6;
    ctx.solid.add(new THREE.CylinderGeometry(0.045, 0.06, h, 5), cane, X(u), Y0 + h / 2, 704.6 + rand() * 2.6, 0, (rand() - 0.5) * 0.14, (rand() - 0.5) * 0.14);
    ctx.solid.add(new THREE.SphereGeometry(0.62, 5, 4).scale(1, 0.8, 1), MAT.leaf(i), X(u), Y0 + h * 0.86, 705.4 + rand() * 1.4, i);
  }
  // Elephants: mud, a water hole, a shade house.
  pool(-73, 726, 5, 3.8, water(0x7a6a50, 0.85));
  put("elephant", -84, 727, 6);
  put("elephant", -78, 740, 6);
  put("elephant", -88, 742, 3, { size: 0.55 });
  for (const [du, dz] of [[-5, -3], [5, -3], [-5, 3], [5, 3]] as const) ctx.solid.cyl(0.25, 0.3, 5, X(-79 + du), Y0 + 2.5, 751 + dz, logs, 8);
  box(12.5, 0.6, 8, -79, 5.2, 751, std(0xb0935a, 1));
  log(-90, 720.6, 4, 0.5, 0.35);
  // The Veldt: tall ones at the back, zebras in front, one always at the rail for lettuce.
  put("giraffe", -52, 738, 6);
  put("giraffe", -42, 744, 5.5, { size: 0.92 });
  put("giraffeFed", -41, 719.6, 0, { heading: Math.PI, how: "still" });
  put("zebra", -54, 726, 4.5);
  put("zebra", -49, 723.5, 3);
  put("zebra", -56, 748, 3.5);
  grove([[-58, 753, 1.5], [-35, 752, 1.4]]);
  spots.giraffe = { x: X(-41), z: 714.3 };
  box(3.4, 0.9, 0.9, -37.4, 0.45, 714.6, sand);
  ctx.flat.wall(3.1, 0.7, X(-37.4), Y0 + 0.5, 714.13, sign("FEED THE GIRAFFES", "#2a1a10", "#ffcf5a", { sub: "LETTUCE · $5", w: 384, h: 88 }), YAW.north);
  wall(-39.1, -35.7, 714.1, 715.1);
  // Primate Canyon: rock walls at the back, climbing frames, ropes.
  for (const [a, b] of [[-22, -1.5], [1.5, 22]] as const) {
    for (let i = 0; i < 9; i++) boulder(a + 1.4 + ((b - a - 2.8) * i) / 8, 746, 2.3 + rand() * 1.1, rock, 1.5);
    const m = (a + b) / 2;
    for (const [du, dz] of [[-5, 0], [5, 0], [-5, 6], [5, 6]] as const) ctx.solid.cyl(0.2, 0.24, 5, X(m + du), Y0 + 2.5, 732 + dz, logs, 8);
    for (const dz of [0, 6]) log(m, 732 + dz, 11, 0, 0.17, 4.7);
    box(5, 0.24, 6.6, m + 3, 2.7, 735, logs);
    for (const k of [-3.4, -1.2]) ctx.solid.cyl(0.05, 0.05, 3, X(m + k), Y0 + 3.2, 732, std(0xc9b07a, 1), 5);
    for (const k of [0, 1, 2]) ctx.solid.add(new THREE.TorusGeometry(0.5, 0.05, 6, 14), std(0xc9b07a, 1), X(m - 2.6 + k * 0.1), Y0 + 1.6 + k, 738, k);
  }
  put("gorilla", -16, 723, 3.6, { size: 1.15 });
  put("gorilla", -8, 724, 3.6);
  put("gorilla", -8.7, 735, 0, { y: Y0 + 2.82, heading: Math.PI, how: "still" });
  put("gorilla", -17, 728, 1.8, { size: 0.55 });
  put("orangutan", 8, 723, 3.6);
  put("orangutan", 16, 725, 3.4);
  put("orangutan", 14.7, 735, 0, { y: Y0 + 2.82, heading: Math.PI + 0.3, how: "still" });
  // Grizzlies: a stream down off the rocks. Elk and wolves in the trees.
  const falls = water(0xbfe4ee, 0.75);
  for (let i = 0; i < 9; i++) boulder(35 + i * 3.1, 749.6, 1.8 + rand() * 1.4, rock, 1.5);
  for (const u of [49, 53.4]) boulder(u, 747.6, 2, rock, 1.7);
  ctx.flat.wall(1.7, 3.2, X(51.2), Y0 + 1.7, 745.7, falls, YAW.north);
  for (const u of [50, 52.4]) boulder(u, 746.4, 0.9, rock, 2.6);
  pool(51, 741, 6, 5, water(0x4a94a0));
  put("grizzly", 40, 731, 5);
  put("grizzly", 53, 729, 4.6, { size: 0.92 });
  log(43, 742, 6, 0.7, 0.4);
  grove([[34.4, 746, 1.2], [60, 726, 0.9]]);
  put("elk", 76, 732, 5);
  put("elk", 87, 733, 5.4, { size: 0.94 });
  put("elk", 81, 744, 4, { size: 0.86 });
  grove([[71, 749, 1.3], [93, 748, 1.4], [94, 725, 1]]);
  put("wolf", 77, 770, 6);
  put("wolf", 87, 772, 6);
  put("wolf", 80, 781, 4.5);
  for (let i = 0; i < 5; i++) boulder(73 + i * 4.6, 788.6, 1.6 + rand(), rock, 1.1);
  grove([[71, 787, 1.4], [94, 788, 1.5], [93, 764, 1.1], [83, 791, 1.3]]);
  // Hippo Camp: a wide brown river with hippos up to their eyes in it; crocodiles on the bank; flamingos.
  const river = water(0x5c7a62, 0.9);
  pool(-63, 778, 25, 9, river, 0.24);
  for (const [u, z, r, y] of [[-78, 775, 4, -0.6], [-66, 778, 4, -0.45], [-55, 774.6, 4, -0.72], [-46, 777, 3.4, -0.4]] as const) put("hippo", u, z, r, { y: Y0 + y });
  put("hippo", -88, 791.4, 1.6);
  grove([[-91, 767, 1.1], [-35, 793, 1.3], [-60, 793.6, 1.2]]);
  pool(-80, 818, 9, 5, water(0x5a6e44, 0.9));
  put("crocodile", -84, 808.6, 0.8, { heading: 1.2 });
  put("crocodile", -73.4, 809.4, 1, { heading: -1 });
  put("crocodile", -80, 818, 3.6, { y: Y0 - 0.16 });
  put("crocodile", -77, 816, 2.4, { y: Y0 - 0.16 });
  pool(-46, 817, 9.5, 6, water(0x5aa0a8, 0.65));
  for (let i = 0; i < 18; i++) put("flamingo", -54 + (i % 6) * 3.1 + rand() * 1.4, 812.6 + Math.floor(i / 6) * 3.6 + rand() * 1.2, i % 3 ? 0.8 : 0, { how: i % 3 ? "roam" : "still", size: 0.95 + rand() * 0.25 });
  // Northwest Passage: ice and rock, a blue pool for the bears, totem poles at the way in.
  for (let i = 0; i < 8; i++) boulder(-20.4 + i * 2.5, 797.6, 2 + rand() * 1.4, ice, 1.5);
  boulder(-18.6, 782, 1.6, ice, 1);
  pool(-8.6, 778.5, 5.6, 5, water(0x2f86b0, 0.75), 0.2, ice);
  put("polar", -16.4, 773.6, 3.4, { size: 1.12 });
  put("polar", -13, 789, 3.6);
  const PAINT = [0xb0281c, 0x1f5c74, 0xe8e0cc, 0x1a1a1a, 0x3f7a4a, 0xd8a030];
  for (const s of [-1, 1]) {
    const u = s * 25.6;
    for (let i = 0; i < 5; i++) {
      const y = 0.7 + i * 1.4;
      ctx.solid.cyl(0.52, 0.52, 1.36, X(u), Y0 + y, 758, i % 2 ? logs : std(0x7a6048, 0.9), 12);
      for (const e of [-0.2, 0.2]) {
        ctx.solid.add(new THREE.SphereGeometry(0.15, 8, 6).scale(1, 1, 0.5), std(PAINT[2]!, 0.7), X(u + e), Y0 + y + 0.25, 757.5);
        ctx.solid.add(new THREE.SphereGeometry(0.07, 6, 5), std(PAINT[3]!, 0.7), X(u + e), Y0 + y + 0.25, 757.42);
      }
      box(0.62, 0.16, 0.2, u, y - 0.22, 757.5, std(PAINT[i % 2 ? 0 : 5]!, 0.7));
      ctx.solid.add(new THREE.ConeGeometry(0.13, 0.5, 6), std(PAINT[(i + 1) % 6]!, 0.7), X(u), Y0 + y + 0.05, 757.3, 0, -Math.PI / 2 - 0.3);
    }
    box(3.4, 0.7, 0.16, u, 5.5, 758, std(PAINT[1]!, 0.7));
    box(2.2, 0.18, 0.18, u, 5.1, 757.95, std(PAINT[0]!, 0.7));
    wall(u - 0.55, u + 0.55, 757.4, 758.6);
  }
  // The sea lions' tank: glass to the walk, rock behind.
  const T = TANK;
  const tw = T.u1 - T.u0;
  const td = T.z1 - T.z0;
  const tu = (T.u0 + T.u1) / 2;
  const tz = (T.z0 + T.z1) / 2;
  const deep = std(0x1f6a94, 0.8);
  ctx.ground.flat(tw, td, X(tu), Y0 + 0.03, tz, deep);
  box(tw + 1, T.h + 0.6, 0.6, tu, (T.h + 0.6) / 2, T.z1 + 0.3, deep);
  for (const s of [T.u0 - 0.3, T.u1 + 0.3]) box(0.6, T.h + 0.6, td, s, (T.h + 0.6) / 2, tz, deep);
  for (let i = 0; i < 8; i++) boulder(T.u0 + 0.8 + (i * (tw - 1.6)) / 7, T.z1 + 0.9, 1.7 + rand() * 0.8, rock, 1.5);
  for (const s of [0, 1, 2, 3, 4]) box(0.16, T.h + 0.5, 0.2, T.u0 + (tw * s) / 4, (T.h + 0.5) / 2, T.z0, MAT.steel());
  box(tw + 0.6, 0.2, 0.4, tu, T.h + 0.5, T.z0, rock[1]!);
  box(tw + 0.6, 0.35, 0.5, tu, 0.17, T.z0, rock[1]!);
  const glassy = new THREE.MeshStandardMaterial({ color: 0x5ac0e0, roughness: 0.06, transparent: true, opacity: 0.3, depthWrite: false });
  ctx.flat.wall(tw, T.h - 0.1, X(tu), Y0 + T.h / 2 + 0.1, T.z0 - 0.02, glassy, YAW.north);
  ctx.flat.flat(tw, td, X(tu), Y0 + T.h, tz, water(0x3aa6cc, 0.55));
  // The deck the show is run from, and the hoop.
  box(5, 0.3, 2.6, tu, T.h + 0.3, T.z1 - 1.3, logs);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 8, 28), std(0xffd23a, 0.4));
  hoop.position.set(X(tu), Y0 + T.h + 2.5, tz - 1);
  // Turned part way to the crowd, so it reads as a ring from the walk.
  const TURN = 0.85;
  hoop.rotation.y = TURN;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), std(0xe0302a, 0.4));
  group.add(hoop, ball);
  for (const s of [-1, 1]) ctx.solid.cyl(0.05, 0.05, 3.4, X(tu) + s * 1.08 * Math.cos(TURN), Y0 + T.h + 1.2, tz - 1 - s * 1.08 * Math.sin(TURN), MAT.steel(), 6);
  ctx.flat.wall(6.2, 0.7, X(T.u1 - 3.3), Y0 + T.h + 0.98, T.z0 + 0.02, neon(ctx, "SEA LION SHOW", "#5ae0ff", { w: 640, h: 72, border: false }), YAW.north);
  spots.show = { x: X(tu), z: T.z0 - 2.6 };
  for (let i = 0; i < 9; i++) stops.push({ x: X(5 + (i % 5) * 3.2), z: 761.5 - Math.floor(i / 5) * 3, fx: X(tu), fz: tz, act: i % 4 === 1 ? "cheer" : "watch" });
  for (let i = 0; i < 3; i++) bench(ctx, X(5 + i * 5.5), 753.6, YAW.south, Y0);
  const swimmers = [0, 1, 2].map((i) => put("sealion", tu, tz, 0, { how: "guided", size: 1.1 - i * 0.08 }));

  // ---- Teton Trek's geyser and its lodge.
  const G = GEYSER;
  ctx.ground.add(new THREE.CircleGeometry(8.5, 40).rotateX(-Math.PI / 2), std(0xd8c8a4, 1), X(G.u), Y0 + 0.02, G.z);
  ctx.ground.add(new THREE.CircleGeometry(4.6, 32).rotateX(-Math.PI / 2), std(0xd08a4a, 1), X(G.u), Y0 + 0.026, G.z);
  ctx.ground.add(new THREE.CircleGeometry(3.2, 32).rotateX(-Math.PI / 2), std(0x4aa6b0, 0.4), X(G.u), Y0 + 0.032, G.z);
  ctx.solid.add(new THREE.CylinderGeometry(0.55, 1.7, 0.8, 14), std(0xc9b48c, 1), X(G.u), Y0 + 0.4, G.z);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    boulder(G.u + Math.cos(a) * 8.6, G.z + Math.sin(a) * 8.6, 0.5 + rand() * 0.25, rock, 0.7);
  }
  wall(G.u - 6.4, G.u + 6.4, G.z - 8.6, G.z + 8.6);
  wall(G.u - 8.6, G.u + 8.6, G.z - 6.4, G.z + 6.4);
  box(2.6, 0.8, 0.1, G.u - 6, 1.5, 765.4, logs);
  for (const s of [-1, 1]) box(0.12, 1.5, 0.12, G.u - 6 + s, 0.75, 765.45, logs);
  ctx.flat.wall(2.4, 0.66, X(G.u - 6), Y0 + 1.5, 765.33, sign("OLD FAITHFUL", "#f3e2b8", "#3a2a18", { sub: "THE 25-FOOT ONE", w: 320, h: 88 }), YAW.north);
  wall(G.u - 7.3, G.u - 4.7, 765.3, 765.6);
  spots.geyser = { x: X(G.u), z: 764.6 };
  for (let i = 0; i < 5; i++) stops.push({ x: X(G.u - 1 + i * 2.4), z: 763 - (i % 2), fx: X(G.u), fz: G.z, act: i % 2 ? "watch" : "cheer" });
  grove([[34.6, 792, 1.4], [59.6, 791, 1.4], [35, 764, 1.1]]);
  // The lodge: logs, a steep green roof, a stone chimney, a porch.
  const lodge = { u: 80, z: 819 };
  const timber = std(0x7a6450, 0.9);
  for (let i = 0; i < 9; i++) log(lodge.u, lodge.z - 5, 24, 0, 0.26, 0.3 + i * 0.5);
  box(23.6, 4.6, 9.8, lodge.u, 2.3, lodge.z, timber);
  const roof = new THREE.Shape([new THREE.Vector2(-7.4, 0), new THREE.Vector2(7.4, 0), new THREE.Vector2(0, 5.4)]);
  ctx.solid.add(new THREE.ExtrudeGeometry(roof, { depth: 26, bevelEnabled: false }).translate(0, 0, -13), std(0x2f5a3a, 0.9), X(lodge.u), Y0 + 4.5, lodge.z - 1, Math.PI / 2);
  box(2, 11.4, 2, lodge.u + 8, 5.7, lodge.z + 1, rock[1]!);
  for (const du of [-8, -4, 4, 8]) box(2.2, 1.6, 0.1, lodge.u + du, 2.3, lodge.z - 5.28, emissiveMat(ctx, 0xffcf90, 0.4, 1.4));
  box(3, 3, 0.12, lodge.u, 1.5, lodge.z - 5.28, std(0x3a2416, 0.8));
  for (const du of [-11, -6, 6, 11]) ctx.solid.cyl(0.2, 0.24, 4.4, X(lodge.u + du), Y0 + 2.2, lodge.z - 7.4, logs, 8);
  ctx.flat.wall(9, 1, X(lodge.u), Y0 + 4.05, lodge.z - 7.7, sign("TETON TREK LODGE", "#f3e2b8", "#3a2416", { w: 512, h: 60 }), YAW.north);
  box(9.4, 1.2, 0.12, lodge.u, 4.05, lodge.z - 7.6, timber);
  wall(lodge.u - 12, lodge.u + 12, lodge.z - 5.4, lodge.z + 5.2);
  for (const du of [-11, -6, 6, 11]) wall(lodge.u + du - 0.25, lodge.u + du + 0.25, lodge.z - 7.65, lodge.z - 7.15);
  bench(ctx, X(lodge.u - 4), lodge.z - 6.2, YAW.north, Y0);
  bench(ctx, X(lodge.u + 4), lodge.z - 6.2, YAW.north, Y0);
  stops.push({ x: X(lodge.u - 1), z: lodge.z - 9, fx: X(lodge.u), fz: lodge.z, act: "watch" });

  // ---- The back lawn, and the trees and lamps along the walks: this is Overton Park.
  grove([[-14, 812, 1.6], [0, 822, 1.8], [13, 813, 1.6], [-18, 826, 1.5], [18, 827, 1.5], [6, 829, 1.4]]);
  for (const [u, z] of [[-14, 812], [0, 822], [13, 813]] as const) addSolid(ctx, X(u) - 0.5, X(u) + 0.5, z - 0.5, z + 0.5);
  for (const u of [-6, 6]) bench(ctx, X(u), 809, YAW.north, Y0);
  for (const [u, z] of [[-22.8, 712], [-31, 740], [-22.8, 782], [-31, 800], [31, 734], [22.8, 790], [31, 806], [-50, 709.2], [-78, 709.2], [50, 715.4], [84, 715.4], [48, 753.4], [84, 753.4], [-50, 757.4], [-78, 757.4], [-63, 803], [64.9, 796.8], [0, 749.6]] as const) {
    globeLamp(ctx, X(u), z, Y0);
    wall(u - 0.2, u + 0.2, z - 0.2, z + 0.2);
  }
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1;
    bush(ctx, X(s * (27 + Math.floor(i / 2) * 5.4)), 672.6 + (i % 3) * 0.6, 0.9 + rand() * 0.5, Y0);
  }

  const herd = new Herd(B);
  group.add(herd.group);

  // ---- The geyser's water.
  const DROPS = 420;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 9, 7), new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0x8fa4b0, emissiveIntensity: 0.35, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false }), DROPS);
  drops.frustumCulled = false;
  group.add(drops);
  const seeds = Array.from({ length: DROPS }, () => [rand(), rand() * 6.28, rand(), 0.7 + rand() * 0.8] as const);
  const o = new THREE.Object3D();
  const clock = { geyser: 14, show: 0 };

  return {
    group,
    spots,
    stops,
    showtime() {
      if (clock.show > 0) return true;
      clock.show = SHOW;
      return false;
    },
    geyserIn: () => (clock.geyser > 0 ? Math.ceil(clock.geyser) : 0),
    update(dt, time, eye) {
      herd.update(dt, time, eye);
      // The geyser: a while quiet with a little steam, then up it goes.
      clock.geyser -= dt;
      if (clock.geyser < -G.runs) clock.geyser = G.every;
      const on = -clock.geyser;
      const power = on > 0 ? Math.min(1, on / 1.6) * Math.min(1, (G.runs - on) / 2.5) : 0;
      const g = 9.8;
      const v0 = Math.sqrt(2 * g * G.high * Math.max(0.035, power));
      const flight = (2 * v0) / g;
      seeds.forEach(([a, dir, b, s], i) => {
        const t = ((time / flight + a) % 1) * flight;
        const live = power > 0.02 || i % 9 === 0;
        const y = v0 * t * (0.72 + b * 0.28) - (g * t * t) / 2;
        const out = (0.12 + b * 0.5) * t;
        const size = live && y > 0 ? s * (0.5 + t * 0.9) * (power > 0.02 ? 1 : 0.4) : 0;
        o.position.set(X(G.u) + Math.cos(dir) * out, Y0 + 0.8 + Math.max(0, y), G.z + Math.sin(dir) * out);
        o.scale.setScalar(size);
        o.updateMatrix();
        drops.setMatrixAt(i, o.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
      // The sea lions: laps of the tank; in the show, up through the hoop one after another.
      const cx = X(tu);
      if (clock.show > 0) clock.show = Math.max(0, clock.show - dt);
      const show = clock.show > 0;
      swimmers.forEach((b, i) => {
        const w = show ? 1.5 : 0.55;
        const a = time * w + (i * Math.PI * 2) / 3;
        const ru = tw / 2 - 1.7 - (show ? 0 : i * 0.5);
        const rz = td / 2 - 1.8 - (show ? 0 : i * 0.6);
        const at = (q: number) => {
          // Under water it is a lap. In the show the back stretch is a leap across the middle.
          const leap = show ? Math.max(0, Math.sin(q)) : 0;
          return { x: cx + Math.cos(q) * ru, z: show ? tz - 1 - Math.min(0, Math.sin(q)) * -rz * 0.8 : tz + Math.sin(q) * rz, y: Y0 + (show ? 1.3 + leap * leap * 3.8 : 1.25 + Math.sin(q * 1.7 + i * 2) * 0.55) };
        };
        const p = at(a);
        const n = at(a + 0.05);
        b.x = p.x;
        b.z = p.z;
        b.y = p.y;
        const flat = Math.hypot(n.x - p.x, n.z - p.z);
        if (flat > 0.001) b.heading = Math.atan2(n.x - p.x, n.z - p.z);
        b.pitch = -Math.atan2(n.y - p.y, Math.max(0.001, flat)) * 0.9;
      });
      hoop.visible = true;
      hoop.position.y = Y0 + T.h + 2.5 + Math.sin(time * 1.4) * 0.03;
      const by = show ? Math.abs(Math.sin(time * 3)) * 2 : 0;
      ball.position.set(cx + 6, Y0 + T.h + 0.1 + by, tz + 4);
      ball.rotation.set(time * 2, time, 0);
    },
  };
}
