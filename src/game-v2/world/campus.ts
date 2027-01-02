import * as THREE from "three";
import { clamp, rng } from "../core/util";
import { tex } from "../gfx/tex";
import { statue } from "./animals";
import { lotSurface } from "./buildings";
import { Frame, MAT, YAW, bench, bush, emissiveMat, globeLamp, hedge, poolMat, sign, std, tiledBox, tree, type BuildCtx } from "./kit";
import { CAMPUS, CAMPUS_TOM, CURB, TIGERS, type Rect } from "./map";
import { column, gable, hipRoof, sash } from "./places";

/**
 * The University of Memphis, out past Mt. Moriah: the walk up the middle to the Administration
 * Building, the library and the University Center either side of it, the painted tigers the school
 * put out for its hundredth birthday, and the big bronze one.
 */
const Y0 = CURB;
const BLUE = "#12357e";

export type CampusStop = { x: number; z: number; fx: number; fz: number; act: "watch" | "sit" | "cheer" };
export type Campus = {
  group: THREE.Group;
  stops: CampusStop[];
  update(time: number): void;
};

/** What each of the painted tigers wears, drawn as a sheet that wraps its side. */
const COATS: ((g: CanvasRenderingContext2D, w: number, h: number) => void)[] = [
  // Tiger blue, grey stripes.
  (g, w, h) => {
    g.fillStyle = "#1c4aa8";
    g.fillRect(0, 0, w, h);
    stripes(g, w, h, "#b8c2d0");
  },
  // Night over the river: the bridge, its lights, stars.
  (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, "#0a1038");
    s.addColorStop(0.6, "#4a2a7a");
    s.addColorStop(1, "#e87a4a");
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff8d8";
    for (let i = 0; i < 90; i++) g.fillRect((i * 137) % w, (i * 71) % (h * 0.6), 3, 3);
    g.strokeStyle = "#ffd86a";
    g.lineWidth = 7;
    for (const x of [w * 0.3, w * 0.7]) {
      g.beginPath();
      g.arc(x, h * 0.68, w * 0.2, Math.PI, 0);
      g.stroke();
    }
    g.fillRect(0, h * 0.67, w, 7);
  },
  // The blues: keys down the side, notes over them.
  (g, w, h) => {
    g.fillStyle = "#17171c";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = "#f6f2e6";
      g.fillRect((i * w) / 18 + 2, h * 0.52, w / 18 - 4, h * 0.5);
      if (i % 7 !== 2 && i % 7 !== 6) {
        g.fillStyle = "#101014";
        g.fillRect(((i + 0.7) * w) / 18, h * 0.52, w / 32, h * 0.24);
      }
    }
    g.fillStyle = "#ffd23a";
    g.font = `700 ${h * 0.3}px Georgia, serif`;
    ["♪", "♫", "♩", "♬", "♪"].forEach((n, i) => g.fillText(n, 30 + (i * w) / 5, h * (0.3 + (i % 2) * 0.14)));
  },
  // Irises.
  (g, w, h) => {
    g.fillStyle = "#e8e2c8";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = (i * 97) % w;
      const y = (i * 59) % h;
      g.fillStyle = "#4a8a4a";
      g.fillRect(x - 2, y, 5, 44);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = k % 2 ? "#6a3ab0" : "#9a6ae0";
        g.beginPath();
        g.ellipse(x + Math.cos(k * 1.26) * 13, y + Math.sin(k * 1.26) * 13, 15, 8, k * 1.26, 0, 7);
        g.fill();
      }
      g.fillStyle = "#ffd23a";
      g.beginPath();
      g.arc(x, y, 6, 0, 7);
      g.fill();
    }
  },
  // A quilt.
  (g, w, h) => {
    const cs = ["#1c4aa8", "#b8c2d0", "#d8a93a", "#a83a3a", "#2f7a5a"];
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 8; x++) {
        const s = w / 8;
        g.fillStyle = cs[(x * 2 + y * 3) % 5]!;
        g.fillRect(x * s, y * s, s, s);
        g.fillStyle = "#f4ecd8";
        g.beginPath();
        for (let i = 0; i < 16; i++) g.lineTo((x + 0.5) * s + Math.cos((i * Math.PI) / 8) * s * (i % 2 ? 0.2 : 0.44), (y + 0.5) * s + Math.sin((i * Math.PI) / 8) * s * (i % 2 ? 0.2 : 0.44));
        g.fill();
      }
  },
  // Hardwood, and the ball going up.
  (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? "#d89a52" : "#c98a44";
      g.fillRect(0, (i * h) / 16, w, h / 16 + 1);
    }
    g.strokeStyle = "#1c4aa8";
    g.lineWidth = 9;
    g.strokeRect(-20, h * 0.2, w * 0.36, h * 0.6);
    g.beginPath();
    g.arc(w * 0.5, h * 0.5, h * 0.24, 0, 7);
    g.stroke();
    g.fillStyle = "#e0692a";
    for (const x of [0.22, 0.5, 0.8]) {
      g.beginPath();
      g.arc(w * x, h * 0.48, 26, 0, 7);
      g.fill();
    }
    stripes(g, w, h, "rgba(20,30,70,0.6)", 5);
  },
  // The river, bank to bank.
  (g, w, h) => {
    ["#0f3a5a", "#1c5a80", "#2f7fa6", "#5aa6c2", "#a8d6de", "#e8f2ea"].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, (i * h) / 6 + Math.sin(x * 0.03 + i * 1.4) * 14);
      g.lineTo(w, h);
      g.fill();
    });
  },
  // Gold for the hundred years.
  (g, w, h) => {
    const s = g.createLinearGradient(0, 0, w, h);
    s.addColorStop(0, "#f0cc6a");
    s.addColorStop(1, "#b8842a");
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    stripes(g, w, h, "#12357e");
    g.fillStyle = "#12357e";
    g.font = `900 ${h * 0.3}px Georgia, serif`;
    g.textAlign = "center";
    g.fillText("1912 · 2012", w / 2, h * 0.58);
  },
];

function stripes(g: CanvasRenderingContext2D, w: number, h: number, color: string, n = 11) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * w;
    g.beginPath();
    g.moveTo(x - 14, 0);
    g.quadraticCurveTo(x + 22, h * 0.35, x - 2, h * 0.75);
    g.quadraticCurveTo(x + 8, h * 0.35, x + 14, 0);
    g.fill();
  }
}

/** The tiger as one shape `len` long, standing on y 0, wrapped so a drawing lies along its sides. */
function tigerGeo(len: number) {
  const g = statue("tiger").clone();
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const k = len / (b.max.z - b.min.z);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k, k, k);
  const p = g.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  const tall = (b.max.y - b.min.y) * k;
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = 0.5 + p.getZ(i) / len;
    uv[i * 2 + 1] = p.getY(i) / tall;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

export function buildCampus(ctx: BuildCtx): Campus {
  const group = new THREE.Group();
  group.name = "campus";
  const C = CAMPUS;
  const cx = C.cx;
  const stops: CampusStop[] = [];
  const r = rng(1912);
  lotSurface(ctx, C, "grass");
  const pave = MAT.pavers(ctx.glow);
  const strip = (x0: number, x1: number, z0: number, z1: number, lift = 0.036) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + lift, (z0 + z1) / 2, pave, 0, 6);
  const brick = MAT.brick("#b58a78", 1912);
  const stone = std(0xe4dcc8, 0.8);
  const trim = std(0xf6f2e6, 0.65);
  // A window with a room behind it: blinds at different heights, a lamp, somebody's books.
  const pane = tex(256, 256, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, "#8aa6bc");
    s.addColorStop(0.55, "#4a6478");
    s.addColorStop(1, "#2c3c4a");
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    for (const [x, y] of [[0, 0.2], [0.5, 0.36]] as const) {
      g.fillStyle = "#d8cfb8";
      g.fillRect(x * w, 0, w / 2, y * h);
      g.fillStyle = "rgba(0,0,0,0.16)";
      for (let k = 0; k < y * h; k += 8) g.fillRect(x * w, k, w / 2, 2);
    }
    g.fillStyle = "#f0c880";
    g.beginPath();
    g.arc(w * 0.3, h * 0.62, 15, Math.PI, 0);
    g.fill();
    for (let i = 0; i < 13; i++) {
      g.fillStyle = ["#7a3a3a", "#3a5a7a", "#7a6a3a", "#3a6a4a"][i % 4]!;
      g.fillRect(w * 0.56 + i * 8, h * (0.7 + (i % 3) * 0.02), 6, h * 0.2);
    }
    g.fillStyle = "#ece6d8";
    for (const x of [0, 0.485, 0.97]) g.fillRect(x * w, 0, w * 0.03, h);
    for (const y of [0, 0.485, 0.97]) g.fillRect(0, y * h, w, h * 0.03);
  });
  const glass = new THREE.MeshStandardMaterial({ map: pane, emissiveMap: pane, roughness: 0.16, metalness: 0.15, emissive: 0xffe0b0, emissiveIntensity: 0.03 });
  ctx.glow.emissive(glass, 0.04, 0.55);
  const tower = glass.clone();
  tower.map = tower.emissiveMap = pane.clone();
  tower.map!.repeat.set(20, 5);
  const hallGlass = glass.clone();
  hallGlass.map = hallGlass.emissiveMap = pane.clone();
  hallGlass.map!.repeat.set(9, 3);
  for (const m of [tower, hallGlass]) ctx.glow.emissive(m, 0.04, 0.55);

  // ---- The walks: the mall up the middle, one across it, a round plaza where they meet.
  const fz = C.fountain.z;
  strip(cx - 5, cx + 5, C.minZ, 768);
  strip(C.minX + 14, C.maxX - 14, fz - 2.5, fz + 2.5, 0.034);
  strip(cx - 96, cx + 96, 768, 773, 0.033);
  for (const s of [-1, 1]) strip(cx + s * 72 - 2, cx + s * 72 + 2, fz, 770, 0.032);
  ctx.ground.add(new THREE.CircleGeometry(17, 56).rotateX(-Math.PI / 2), pave, cx, Y0 + 0.04, fz);

  // ---- The way in: brick piers, the name between them.
  const gate = new Frame(ctx, cx, C.minZ + 2.2, YAW.north);
  for (const s of [-1, 1]) {
    gate.add(tiledBox(2, 4.6, 2, 2.4), brick, s * 7.4, Y0 + 2.3, 0);
    gate.box(2.5, 0.3, 2.5, s * 7.4, Y0 + 4.7, 0, stone);
    gate.add(new THREE.SphereGeometry(0.5, 18, 12), emissiveMat(ctx, 0xfff0d0, 0.5, 2.2), s * 7.4, Y0 + 5.35, 0);
    gate.solid(s * 7.4 - 1, s * 7.4 + 1, -1, 1);
    gate.add(tiledBox(17, 1.7, 0.8, 2.4), brick, s * 17, Y0 + 0.85, 0);
    gate.box(17.2, 0.2, 1.05, s * 17, Y0 + 1.8, 0, stone);
    gate.solid(s > 0 ? 8 : -26, s > 0 ? 26 : -8, -0.5, 0.5);
    gate.lamp(s * 7.4, Y0 + 5, 0.4, 0xfff0d0);
    hedge(ctx, cx + s * 78, C.minZ + 2.2, 94, 0, Y0, "hedge", 1);
    ctx.solids.push({ minX: cx + s * 78 - 47, maxX: cx + s * 78 + 47, minZ: C.minZ + 1.7, maxZ: C.minZ + 2.7 });
  }
  gate.wall(14.6, 1.2, 17, Y0 + 0.92, 0.42, sign("THE UNIVERSITY OF MEMPHIS", "#f4f6fa", BLUE, { w: 1408, h: 116 }), ctx.flat);
  gate.wall(14.6, 1.2, -17, Y0 + 0.92, 0.42, sign("HOME OF THE TIGERS", "#f4f6fa", BLUE, { w: 1408, h: 116 }), ctx.flat);

  // ---- The Administration Building: brick, six tall columns, a pediment and a cupola.
  {
    const f = new Frame(ctx, cx, 786, YAW.north);
    const W = 64;
    f.box(W + 1, 1.4, 21, 0, Y0 + 0.7, -10, stone);
    f.add(tiledBox(W, 11.4, 20, 2.4), brick, 0, Y0 + 7.1, -10);
    f.box(W + 0.8, 0.5, 20.8, 0, Y0 + 13, -10, trim);
    f.add(tiledBox(W, 1.1, 20, 2.4), brick, 0, Y0 + 13.7, -10);
    f.box(W + 0.6, 0.24, 20.6, 0, Y0 + 14.4, -10, stone);
    f.add(hipRoof(W - 3, 17.6, 2.6, 0.55), std(0x5a5a62, 0.9), 0, Y0 + 15.6, -10);
    // The portico.
    f.box(27, 1.4, 6.4, 0, Y0 + 0.7, 3.2, stone);
    for (let i = 0; i < 6; i++) f.box(20 - i * 0.2, 0.24, 0.55, 0, Y0 + 0.12 + (5 - i) * 0.24, 6.6 + i * 0.5, stone);
    for (let i = 0; i < 6; i++) column(f, -11.5 + i * 4.6, 5, 11.4, 0.52, trim, Y0 + 1.4);
    f.box(26.4, 1.6, 6.4, 0, Y0 + 13.5, 3.2, trim);
    f.add(gable(27.6, 4.6, 6.8), trim, 0, Y0 + 14.3, -0.2);
    f.add(gable(23.6, 3.6, 0.06), std(0xd2cbb8, 0.8), 0, Y0 + 14.7, 6.62);
    f.wall(20, 1.05, 0, Y0 + 13.5, 6.44, sign("ADMINISTRATION BUILDING", "#3a3428", "#f6f2e6", { w: 1536, h: 80 }), ctx.flat);
    // The cupola: a square stage, a ring of columns, a blue dome.
    f.box(6, 2.2, 6, 0, Y0 + 17.8, -7, trim);
    f.add(new THREE.CylinderGeometry(1.9, 1.9, 3.6, 24), glass, 0, Y0 + 20.7, -7);
    for (let i = 0; i < 8; i++) f.add(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 10), trim, Math.cos((i * Math.PI) / 4) * 2.3, Y0 + 20.7, -7 + Math.sin((i * Math.PI) / 4) * 2.3);
    f.add(new THREE.CylinderGeometry(2.8, 2.8, 0.36, 28), trim, 0, Y0 + 22.6, -7);
    f.add(new THREE.SphereGeometry(2.45, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), std(0x24509c, 0.4, 0.25), 0, Y0 + 22.7, -7);
    f.add(new THREE.ConeGeometry(0.16, 2.2, 8), MAT.gold(), 0, Y0 + 26, -7);
    for (let i = 0; i < 12; i++) {
      const x = -29.4 + i * 5.35;
      if (Math.abs(x) < 13.4) continue;
      sash(f, x, Y0 + 4.5, 0, 1.6, 3, trim);
      sash(f, x, Y0 + 9.6, 0, 1.6, 2.8, trim);
    }
    for (const x of [-9.2, -4.6, 4.6, 9.2]) sash(f, x, Y0 + 5.2, 0, 1.5, 4, trim);
    f.box(4, 5.6, 0.2, 0, Y0 + 4.2, 0.1, trim);
    for (const s of [-1, 1]) f.box(1.5, 4.6, 0.12, s * 0.82, Y0 + 3.7, 0.24, std(0x1c3a78, 0.5));
    f.solid(-W / 2, W / 2, -20, 0);
    f.solid(-13.5, 13.5, 0, 9.2);
    f.lamp(0, Y0 + 8, 7, 0xffe6bc);
    f.flat(30, 12, 0, Y0 + 0.03, 13, poolMat(ctx, 0xffe6bc, 0.42), ctx.flat);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) bush(ctx, f.wx(s * (15 + i * 2), 1.4), f.wz(0, 1.4), 0.8, Y0, i % 3 ? "hedge" : "flowers");
  }

  // ---- The library: brick wings, and a round tower of glass you go in by.
  {
    const f = new Frame(ctx, cx + 92, 752, YAW.north);
    f.add(tiledBox(54, 15, 26, 2.4), brick, 0, Y0 + 7.5, -18);
    for (let i = 1; i < 4; i++) f.box(54.2, 0.4, 26.2, 0, Y0 + i * 3.9, -18, stone);
    f.box(54.8, 0.9, 26.8, 0, Y0 + 15.3, -18, stone);
    for (let i = 0; i < 12; i++) {
      const x = -24.6 + i * 4.47;
      if (Math.abs(x) < 9) continue;
      for (let k = 0; k < 4; k++) f.wall(2.8, 2.4, x, Y0 + 2 + k * 3.9, -4.95, glass, ctx.solid);
    }
    f.add(new THREE.CylinderGeometry(8.4, 8.4, 17.4, 40), tower, 0, Y0 + 8.7, -5);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      f.box(0.24, 17.6, 0.4, Math.sin(a) * 8.45, Y0 + 8.8, -5 + Math.cos(a) * 8.45, trim, ctx.solid, a);
    }
    for (const y of [4.2, 8.4, 12.6, 17.4]) f.add(new THREE.CylinderGeometry(8.62, 8.62, y > 17 ? 1 : 0.4, 40), stone, 0, Y0 + y, -5);
    f.box(7, 0.5, 4, 0, Y0 + 3.9, 4.4, stone);
    for (const s of [-1, 1]) f.add(new THREE.CylinderGeometry(0.24, 0.24, 3.8, 14), stone, s * 3, Y0 + 1.9, 5.8);
    f.wall(9, 0.9, 0, Y0 + 4.7, 6.3, sign("MCWHERTER LIBRARY", "#f4f6fa", BLUE, { w: 1024, h: 102 }), ctx.flat);
    f.box(9.2, 1.1, 0.14, 0, Y0 + 4.7, 6.2, std(0x12357e, 0.5));
    f.solid(-27, 27, -31, -5);
    f.solid(-8.4, 8.4, -5, 3.4);
    f.lamp(0, Y0 + 4, 5, 0xffe6bc);
    for (const x of [-20, -12, 12, 20]) tree(ctx, f.wx(x, 2), f.wz(x, 2), 1, Y0);
    stops.push({ x: f.wx(-2.5, 8), z: f.wz(0, 8), fx: f.wx(0, 0), fz: f.wz(0, 0), act: "watch" }, { x: f.wx(4, 9), z: f.wz(0, 9), fx: f.wx(-2, 9), fz: f.wz(0, 10), act: "watch" });
  }

  // ---- The University Center: long and low and full of windows, with the big tiger outside.
  {
    const f = new Frame(ctx, cx - 92, 752, YAW.north);
    f.add(tiledBox(58, 11, 28, 2.4), brick, 0, Y0 + 5.5, -17);
    f.box(59, 0.8, 29, 0, Y0 + 11.2, -17, stone);
    f.box(30, 13.4, 24, 6, Y0 + 6.7, -14, std(0xd8ccb4, 0.85));
    f.box(31, 0.6, 26, 6, Y0 + 13.6, -13.6, std(0x24509c, 0.5, 0.2));
    f.wall(27, 10.6, 6, Y0 + 6, -1.94, hallGlass, ctx.solid);
    for (let i = 0; i <= 9; i++) f.box(0.2, 10.8, 0.24, -7.5 + i * 3, Y0 + 6, -1.86, trim);
    for (const y of [3.6, 7.4, 11.2]) f.box(27.2, 0.22, 0.24, 6, Y0 + y, -1.86, trim);
    for (const x of [-26, -21.6, -17.2, -12.8, 25.4]) for (const y of [2.6, 7]) f.wall(3, 2.6, x, Y0 + y, -2.94, glass, ctx.solid);
    f.box(20, 0.5, 5, 6, Y0 + 4.3, 0.6, std(0x24509c, 0.5, 0.2));
    for (const x of [-3, 6, 15]) f.add(new THREE.CylinderGeometry(0.22, 0.22, 4.1, 14), trim, x, Y0 + 2.05, 2.6);
    f.wall(16, 1.3, 6, Y0 + 12.5, -1.7, sign("UNIVERSITY CENTER", "#f4f6fa", BLUE, { w: 1280, h: 104 }), ctx.flat);
    f.solid(-29, 29, -31, -1.9);
    f.lamp(6, Y0 + 4, 2, 0xffe6bc);
    f.flat(24, 9, 6, Y0 + 0.03, 4, poolMat(ctx, 0xffe6bc, 0.4), ctx.flat);
    stops.push({ x: f.wx(0, 6), z: f.wz(0, 6), fx: f.wx(2, 6), fz: f.wz(0, 7), act: "watch" }, { x: f.wx(2.2, 6.4), z: f.wz(0, 6.4), fx: f.wx(0, 6), fz: f.wz(0, 6), act: "watch" });
  }

  // ---- TOM: bronze, twice life, on granite, looking down the walk.
  {
    const T = CAMPUS_TOM;
    const f = new Frame(ctx, T.x, T.z, YAW.north);
    f.add(new THREE.CylinderGeometry(7.2, 7.2, 0.04, 48), pave, 0, Y0 + 0.03, 0, ctx.ground);
    f.box(4.4, 0.4, 7.4, 0, Y0 + 0.2, 0, std(0x8a8c90, 0.6));
    f.box(3.6, 1.3, 6.6, 0, Y0 + 1.05, 0, std(0x3a3c42, 0.35, 0.1));
    f.add(tigerGeo(6.4), new THREE.MeshStandardMaterial({ map: tex(512, 256, (g, w, h) => {
      g.fillStyle = "#c08a4a";
      g.fillRect(0, 0, w, h);
      stripes(g, w, h, "#4a2e18", 13);
    }, { repeat: false }), roughness: 0.34, metalness: 0.6 }), 0, Y0 + 1.7, 0);
    f.wall(3, 0.86, 0, Y0 + 1.08, 3.32, sign("TOM", "#f0d8a0", "#2a2c32", { sub: "TIGERS OF MEMPHIS", w: 512, h: 148 }), ctx.flat);
    f.solid(-2.2, 2.2, -3.7, 3.7);
    f.lamp(0, Y0 + 4, 4, 0xffe2b0);
    f.flat(12, 12, 0, Y0 + 0.034, 2, poolMat(ctx, 0xffe2b0, 0.4), ctx.flat);
    for (const [dx, dz] of [[-3.6, 5], [3.8, 4.4], [5, -1]] as const) stops.push({ x: T.x + dx, z: T.z - dz, fx: T.x, fz: T.z, act: dx > 4 ? "cheer" : "watch" });
  }

  // ---- The painted ones, down both sides of the mall.
  const small = tigerGeo(2.5);
  TIGERS.forEach((t, i) => {
    const f = new Frame(ctx, t.x, t.z, t.yaw);
    const coat = new THREE.MeshStandardMaterial({ map: tex(512, 256, COATS[i]!, { repeat: false }), roughness: 0.32, metalness: 0.05 });
    f.box(1.5, 0.7, 3, 0, Y0 + 0.35, 0, stone);
    f.box(1.7, 0.12, 3.2, 0, Y0 + 0.06, 0, std(0x8a8c90, 0.7));
    f.add(small, coat, 0, Y0 + 0.7, 0);
    const side = t.x < cx ? 1 : -1;
    const lx = Math.sign(Math.round(Math.cos(t.yaw))) * side;
    f.wall(1.7, 0.42, lx * 0.76, Y0 + 0.38, 0, sign(t.name.toUpperCase(), "#f4f6fa", BLUE, { w: 512, h: 126 }), ctx.flat, (lx * Math.PI) / 2);
    f.solid(-0.85, 0.85, -1.6, 1.6);
    if (i % 2 === 0) stops.push({ x: t.x + side * 2.6, z: t.z + 0.7, fx: t.x, fz: t.z, act: "watch" });
  });

  // ---- The fountain, and benches round it.
  const F = C.fountain;
  ctx.solid.cyl(6.2, 6.4, 0.6, F.x, Y0 + 0.3, F.z, stone, 48);
  ctx.solid.cyl(2.1, 2.3, 1, F.x, Y0 + 0.6, F.z, stone, 32);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(5.8, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f7ea8, roughness: 0.06, metalness: 0.35, emissive: 0x1c5a80, emissiveIntensity: 0.25 }));
  pool.position.set(F.x, Y0 + 0.62, F.z);
  group.add(pool);
  for (const h of [-6, -4, -2, 0, 2, 4]) {
    const w = Math.sqrt(Math.max(0, 6.4 * 6.4 - (h + 1) * (h + 1)));
    ctx.solids.push({ minX: F.x - w, maxX: F.x + w, minZ: F.z + h, maxZ: F.z + h + 2 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    if (i % 2) bench(ctx, F.x + Math.sin(a) * 13, F.z + Math.cos(a) * 13, a + Math.PI, Y0);
    else globeLamp(ctx, F.x + Math.sin(a) * 15, F.z + Math.cos(a) * 15, Y0);
    if (i % 3 === 0) stops.push({ x: F.x + Math.sin(a) * 10, z: F.z + Math.cos(a) * 10, fx: F.x, fz: F.z, act: "watch" });
  }
  const DROPS = 260;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 7, 5), new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0x9fb8c8, emissiveIntensity: 0.4, transparent: true, opacity: 0.6, depthWrite: false }), DROPS);
  drops.frustumCulled = false;
  group.add(drops);

  // ---- Oaks over the lawns, lamps and blue banners along the walks, a few people on the grass.
  const clear = (x: number, z: number) =>
    Math.abs(x - cx) > 16 && Math.abs(z - fz) > 5 && !TIGERS.some((t) => Math.hypot(t.x - x, t.z - z) < 5) && Math.hypot(x - CAMPUS_TOM.x, z - CAMPUS_TOM.z) > 13 && z < 744;
  for (let i = 0, n = 0; i < 160 && n < 38; i++) {
    const x = C.minX + 8 + r() * (C.maxX - C.minX - 16);
    const z = C.minZ + 8 + r() * 86;
    if (!clear(x, z)) continue;
    n++;
    tree(ctx, x, z, 1.2 + r() * 0.8, Y0);
    ctx.solids.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  }
  for (let x = C.minX + 10; x < C.maxX - 6; x += 13) if (Math.abs(x - cx) > 40) tree(ctx, x, 822 + r() * 20, 1.3 + r() * 0.7, Y0);
  const banner = sign("TIGERS", "#f4f6fa", BLUE, { sub: "901", w: 160, h: 320 });
  for (let z = C.minZ + 10; z < 766; z += 12) {
    if (Math.abs(z - fz) < 19) continue;
    for (const s of [-1, 1]) {
      globeLamp(ctx, cx + s * 6.4, z, Y0);
      ctx.flat.wall(0.62, 1.24, cx + s * 6.95, Y0 + 2.8, z, banner, YAW.north);
      ctx.flat.wall(0.62, 1.24, cx + s * 6.95, Y0 + 2.8, z + 0.01, banner, YAW.south);
    }
  }
  for (const s of [-1, 1]) for (const dx of [30, 48, 66]) {
    globeLamp(ctx, cx + s * dx, fz + 3.6, Y0);
    bench(ctx, cx + s * (dx + 6), fz - 3.6, YAW.south, Y0);
  }
  for (const s of [-1, 1]) stops.push({ x: cx + s * 3, z: 690, fx: cx + s * 1.4, fz: 691, act: "watch" }, { x: cx + s * 3.2, z: 758, fx: cx, fz: 786, act: "watch" }, { x: cx + s * 1.6, z: 668, fx: cx + s * 4, fz: 660, act: "watch" });

  const o = new THREE.Object3D();
  return {
    group,
    stops,
    update(time) {
      for (let i = 0; i < DROPS; i++) {
        // One jet up the middle, and a ring of twelve leaning in.
        const mid = i < 90;
        const p = (time * (mid ? 0.55 : 0.75) + ((i * 0.618) % 1)) % 1;
        const top = mid ? 5.4 : 2;
        const y = 4 * top * p * (1 - p);
        const a = mid ? i * 2.4 : (Math.floor(i % 12) / 12) * Math.PI * 2;
        const out = mid ? p * 0.9 : 5 - p * 3.4;
        o.position.set(F.x + Math.cos(a) * out, Y0 + (mid ? 1.1 : 0.62) + y, F.z + Math.sin(a) * out);
        o.scale.setScalar(clamp(1.2 - p * 0.4, 0.4, 1.4) * (mid ? 1.25 : 0.9));
        o.updateMatrix();
        drops.setMatrixAt(i, o.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}

export const campusLot: Rect = CAMPUS;
