import * as THREE from "three";
import { brickTex, tex } from "../gfx/tex";
import { RETRO_CABINETS } from "../play/goods";
import { SH, SW, TITLES, type Big, type Title } from "../play/screengames";
import { lotSurface } from "./buildings";
import { cabinet, couch, pinball } from "./cabs";
import { Frame, MAT, YAW, addSolid, bench, emissiveMat, makeCtx, neon, once, planter, poolMat, sign, std, stringLights, trashCan, type BuildCtx } from "./kit";
import { bays, lit, lotLight } from "./lost";
import { CURB, LOUNGE, ROOM, type Rect } from "./map";
import { Part } from "./parts";
import { finish, light, shell, type Room } from "./rooms";

const Y0 = CURB;

/** Neon drawn as a line: a controller, for the roof and the wall inside. */
function padNeon(color: string, inner: string) {
  return tex(
    512,
    320,
    (g) => {
      g.clearRect(0, 0, 512, 320);
      g.lineCap = g.lineJoin = "round";
      for (const [w, a] of [[26, 0.14], [16, 0.3], [8, 1]] as const) {
        g.globalAlpha = a;
        g.lineWidth = w;
        g.strokeStyle = color;
        g.beginPath();
        g.moveTo(150, 70);
        g.lineTo(362, 70);
        g.bezierCurveTo(440, 70, 480, 250, 452, 270);
        g.bezierCurveTo(420, 292, 370, 214, 336, 206);
        g.lineTo(176, 206);
        g.bezierCurveTo(142, 214, 92, 292, 60, 270);
        g.bezierCurveTo(32, 250, 72, 70, 150, 70);
        g.stroke();
        g.strokeStyle = inner;
        g.beginPath();
        g.moveTo(150, 110);
        g.lineTo(150, 166);
        g.moveTo(122, 138);
        g.lineTo(178, 138);
        g.stroke();
        for (const [x, y] of [[362, 112], [362, 164], [336, 138], [388, 138]] as const) {
          g.beginPath();
          g.arc(x, y, 7, 0, 7);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
    },
    { repeat: false },
  );
}
const cut = (ctx: BuildCtx, map: THREE.Texture) => {
  const m = lit(ctx, map, 1.1, 2);
  m.transparent = true;
  m.depthWrite = false;
  return m;
};

export const LOUNGE_STOPS: { x: number; z: number; fx: number; fz: number; act: "watch" | "cheer" | "eat" | "throw" }[] = [];

/** An old brick warehouse with the loading doors glazed over, a patio behind it and parking behind that. */
export function loungeLot(ctx: BuildCtx, L: Rect) {
  LOUNGE_STOPS.length = 0;
  lotSurface(ctx, L, "parking");
  const { hall, door } = LOUNGE;
  const f = new Frame(ctx, door.x, hall.maxZ, YAW.south);
  const w = hall.maxX - hall.minX;
  const d = hall.maxZ - hall.minZ;
  const h = 7.4;
  const brick = once("loungebrick", () => {
    const map = brickTex("#b0664c", "#4a3a34", 11).clone();
    map.repeat.set(3, 3);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92 });
  });
  f.box(w, h, d, 0, Y0 + h / 2, -d / 2, brick);
  f.solid(-w / 2, w / 2, -d, 0);
  f.box(w + 0.5, 0.4, d + 0.5, 0, Y0 + h + 0.1, -d / 2, MAT.darkConcrete());
  // The parapet steps up over the door, the way the old warehouses on Broad do.
  f.box(15, 1.6, 0.7, 0, Y0 + h + 0.9, -0.3, brick);
  f.box(15.4, 0.24, 0.95, 0, Y0 + h + 1.78, -0.3, MAT.darkConcrete());
  f.box(8, 1.1, 0.7, 0, Y0 + h + 2.3, -0.3, brick);
  f.box(8.4, 0.24, 0.95, 0, Y0 + h + 2.94, -0.3, MAT.darkConcrete());
  const ink = std(0x141418, 0.6);
  for (const x of [-15.6, -9.4, -4.4, 4.4, 9.4, 15.6]) f.box(0.7, h, 0.24, x, Y0 + h / 2, 0.1, brick);
  // Loading doors, glazed, with the glow of screens behind them.
  for (const [x, a, b] of [[-12.5, "#5ab8ff", "#b48cff"], [-6.9, "#39ff14", "#1f8a34"], [6.9, "#ff5ad1", "#7a2a9a"], [12.5, "#ffb03a", "#d8485a"]] as const) {
    const m = lit(
      ctx,
      tex(
        256,
        224,
        (g, W, H) => {
          const back = g.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H * 0.4, W * 0.7);
          back.addColorStop(0, a);
          back.addColorStop(0.5, b);
          back.addColorStop(1, "#0a0812");
          g.fillStyle = back;
          g.fillRect(0, 0, W, H);
          // Somebody on a couch, seen from behind, and the screen they are looking at.
          g.fillStyle = "rgba(255,255,255,0.85)";
          g.fillRect(74, 34, 108, 62);
          g.fillStyle = b;
          g.fillRect(80, 40, 96, 50);
          g.fillStyle = "#0a0812";
          g.fillRect(50, 150, 156, 74);
          for (const x0 of [92, 160]) {
            g.beginPath();
            g.arc(x0, 134, 17, 0, 7);
            g.fill();
            g.fillRect(x0 - 24, 146, 48, 30);
          }
          g.fillStyle = "#101014";
          for (let i = 0; i <= 4; i++) g.fillRect((i * W) / 4 - 3, 0, 6, H);
          for (let i = 0; i <= 4; i++) g.fillRect(0, (i * H) / 4 - 3, W, 6);
        },
        { repeat: false },
      ),
      0.7,
      1.3,
    );
    f.box(4.5, 4.2, 0.12, x, Y0 + 2.25, 0.06, ink);
    f.wall(4.2, 3.9, x, Y0 + 2.2, 0.13, m, ctx.flat);
  }
  // The way in.
  f.box(3.8, 3.5, 0.3, 0, Y0 + 1.75, 0.08, ink);
  f.box(3.1, 3, 0.2, 0, Y0 + 1.5, 0.2, emissiveMat(ctx, 0xc8a8ff, 0.7, 1.5));
  for (const x of [-1.55, 0, 1.55]) f.box(0.1, 3, 0.26, x, Y0 + 1.5, 0.22, ink);
  f.box(6.4, 0.2, 2.3, 0, Y0 + 3.9, 1.2, ink);
  for (const s of [-1, 1]) f.box(0.05, 1.6, 0.05, s * 2.9, Y0 + 4.6, 1.2, ink, ctx.solid);
  f.wall(8.4, 2.3, 0, Y0 + 5.7, 0.24, neon(ctx, "PLAYER TWO", "#b48cff", { sub: "VIDEO GAME LOUNGE", w: 1024, h: 280 }), ctx.flat);
  f.wall(6.6, 4.1, 0, Y0 + h + 5.2, -0.3, cut(ctx, padNeon("#39ff14", "#ff5ad1")), ctx.flat);
  f.wall(6.6, 4.1, 0, Y0 + h + 5.2, -0.34, cut(ctx, padNeon("#39ff14", "#ff5ad1")), ctx.flat, Math.PI);
  for (const s of [-2, 2]) f.box(0.12, 4, 0.12, s, Y0 + h + 3.6, -0.6, MAT.steel());
  f.flat(10, 5, 0, Y0 + 0.02, 2.6, poolMat(ctx, 0xb48cff, 0.5), ctx.flat);
  f.lamp(0, Y0 + 3.6, 2, 0xc8a8ff);
  for (const x of [-3.8, 3.8]) planter(ctx, door.x + x, 626.7, Y0, { kind: "fern" });
  // A row of pixels painted down the side of the building.
  const wall = new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: tex(
      512,
      160,
      (g, W, H) => {
        g.fillStyle = "#17122e";
        g.fillRect(0, 0, W, H);
        const shapes = [["#5ab8ff", "0011100011111011111111011011111110101"], ["#ffd23a", "0111011111110001111100111110"], ["#39ff14", "10010110111111110110"], ["#ff5ad1", "0110111111110110"]] as const;
        for (let s = 0; s < 9; s++) {
          const [c, bits] = shapes[s % 4]!;
          const n = [7, 7, 5, 4][s % 4]!;
          g.fillStyle = c;
          [...bits].forEach((b, i) => {
            if (b === "0") return;
            const X = i % n;
            const Y = Math.floor(i / n);
            g.fillRect(24 + s * 56 + X * 5, 58 + Y * 5 + (s % 2) * 18, 5, 5);
            g.fillRect(24 + s * 56 + (n * 2 - 1 - X) * 5 - 5, 58 + Y * 5 + (s % 2) * 18, 5, 5);
          });
        }
        g.fillStyle = "#39ff14";
        for (let i = 0; i < W; i += 16) g.fillRect(i, 132 + ((i / 16) % 3) * 5, 14, 10);
      },
      { repeat: false },
    ),
  });
  const side = new Frame(ctx, hall.minX, (hall.minZ + hall.maxZ) / 2, YAW.west);
  side.wall(20, 6.2, 0, Y0 + 3.6, 0.05, wall);
  const other = new Frame(ctx, hall.maxX, (hall.minZ + hall.maxZ) / 2, YAW.east);
  other.wall(20, 6.2, 0, Y0 + 3.6, 0.05, wall);

  // The patio: tables, lights, a game of cornhole that is always on.
  const deck = std(0x8a6a4c, 0.9);
  ctx.ground.flat(32, 15, door.x, Y0 + 0.04, 591.8, deck, 0);
  for (let i = 0; i < 30; i++) ctx.ground.flat(0.05, 15, door.x - 15.5 + i * 1.07, Y0 + 0.046, 591.8, std(0x5a4230, 0.95));
  const wood = std(0x9a6a40, 0.8);
  for (const [x, z] of [[146, 595.6], [152, 590], [157.5, 595.6]] as const) {
    ctx.solid.box(2, 0.07, 0.9, x, Y0 + 0.76, z, wood);
    for (const s of [-1, 1]) {
      ctx.solid.box(2, 0.06, 0.32, x, Y0 + 0.46, z + s * 0.78, wood);
      ctx.solid.box(0.08, 0.76, 1.3, x + s * 0.7, Y0 + 0.38, z, wood);
    }
    addSolid(ctx, x - 1, x + 1, z - 0.9, z + 0.9);
    ctx.solid.cyl(0.03, 0.03, 2.4, x, Y0 + 1.6, z, MAT.white(), 6);
    ctx.solid.add(new THREE.ConeGeometry(1.7, 0.6, 8), std([0x7a4ad0, 0x1f8a34, 0xc0267a][x < 150 ? 0 : x < 155 ? 1 : 2]!, 0.8), x, Y0 + 2.9, z);
  }
  for (const [z, pitch] of [[588, 0.24], [597, -0.24]] as const) {
    ctx.solid.add(new THREE.BoxGeometry(0.62, 0.05, 1.22), std(z < 590 ? 0x7a4ad0 : 0x1f8a34, 0.6), 168.4, Y0 + 0.19, z, 0, pitch);
    ctx.flat.add(new THREE.CircleGeometry(0.08, 16).rotateX(-Math.PI / 2 + pitch), new THREE.MeshBasicMaterial({ color: 0x080808 }), 168.4, Y0 + 0.29, z + (pitch > 0 ? -0.3 : 0.3));
    addSolid(ctx, 168, 168.8, z - 0.7, z + 0.7);
  }
  for (const [x, z] of [[142, 585], [157.5, 585], [173, 585]] as const) ctx.solid.cyl(0.06, 0.08, 4.2, x, Y0 + 2.1, z, MAT.black(), 7);
  for (const [a, b] of [[142, 157.5], [157.5, 173]] as const) {
    stringLights(ctx, a, Y0 + 4.2, 585, b, Y0 + 4.2, 585);
    stringLights(ctx, a, Y0 + 4.2, 585, b, Y0 + 5, 600);
    stringLights(ctx, b, Y0 + 4.2, 585, a, Y0 + 5, 600);
  }
  const rear = new Frame(ctx, door.x, hall.minZ, YAW.north);
  rear.box(3, 2.9, 0.2, 0, Y0 + 1.45, 0.04, ink);
  rear.box(2.5, 2.6, 0.2, 0, Y0 + 1.3, 0.1, emissiveMat(ctx, 0xffd8a8, 0.6, 1.4));
  rear.wall(4.4, 1, 0, Y0 + 3.7, 0.08, neon(ctx, "THE PATIO", "#ffb03a", { w: 512, h: 116 }), ctx.flat);
  ctx.lamps.push({ x: 150, y: Y0 + 4, z: 592, color: 0xffcf8a }, { x: 165, y: Y0 + 4, z: 592, color: 0xffcf8a });
  bench(ctx, 172.6, 592, YAW.west);
  trashCan(ctx, 162.6, 598.6);
  const park = new Frame(ctx, 0, 0, YAW.south);
  bays(ctx, park, 144, 172, 575);
  bays(ctx, park, 144, 172, 559);
  bays(ctx, park, 144, 172, 543);
  lotLight(ctx, park, 157.5, 567);
  lotLight(ctx, park, 157.5, 550);
  ctx.flat.wall(3, 1, 174.8, Y0 + 2.6, 580, sign("LOUNGE PARKING", "#fff6de", "#2a1450", { w: 384, h: 128 }), YAW.east);
  ctx.solid.cyl(0.05, 0.06, 2.4, 174.7, Y0 + 1.2, 580, MAT.steel(), 7);
  for (const [x, z, fx, fz, act] of [
    [146, 597.2, 146, 595, "eat"], [152.6, 588.4, 152, 590, "eat"], [156.8, 597.2, 157, 595, "eat"], [168, 598.3, 168.4, 588, "throw"], [169.2, 586.6, 168.4, 597, "throw"],
    [166, 592, 168.4, 588, "cheer"], [161, 589, 168, 592, "watch"], [152, 628.8, 157.5, 625, "watch"], [163.4, 628.6, 157.5, 625, "watch"],
  ] as const) LOUNGE_STOPS.push({ x, z, fx, fz, act });
}

// ------------------------------------------------------------------ indoors

type Spot = { x: number; z: number };
/** One of the living rooms: a couch, a console and a screen as wide as a wall. */
export type Bay = {
  title: Title;
  /** The middle of the picture, which way it faces, and how wide it is. */
  screen: { x: number; y: number; z: number; yaw: number; w: number };
  /** Where he gets up from, where he sits, and where the other player does. */
  stand: Spot;
  seat: Spot;
  mate: Spot;
  g: CanvasRenderingContext2D;
  map: THREE.CanvasTexture;
};
export type LoungeRoom = Room & {
  bays: Bay[];
  cabinets: { id: string; x: number; z: number; fx: number; fz: number }[];
  bar: Spot & { keepX: number; keepZ: number };
  back: Spot;
  stops: { x: number; z: number; fx: number; fz: number; act: "watch" | "eat" | "cheer" | "play" }[];
  /** Runs the demo on every screen but the one he is playing on. */
  pulse(dt: number, mine: Bay | null): void;
};
export const SCREEN_W = 8;
export const SEAT_Y = 0.5;

export function buildLoungeRoom(): LoungeRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(2015);
  const C = ROOM.lounge;
  const W = 36;
  const D = 24;
  const H = 6.6;
  const floor = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0.05,
    map: tex(256, 256, (g, w, h) => {
      g.fillStyle = "#6a6866";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) {
        g.fillStyle = `rgba(${i % 2 ? "255,255,255" : "0,0,0"},${0.02 + (i % 7) * 0.008})`;
        const r = 4 + (i % 9) * 5;
        g.beginPath();
        g.arc((i * 67) % w, (i * 151) % h, r, 0, 7);
        g.fill();
      }
      g.strokeStyle = "rgba(20,20,24,0.5)";
      g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
    }),
  });
  const white = std(0x6e6880, 0.95);
  shell(ctx, C.x, C.z, W, D, H, floor, white, std(0x1a1820, 0.95), 6);
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const at = (x: number, z: number) => ({ x: C.x + x, z: C.z + z });
  const lights: THREE.PointLight[] = [];
  const stops: LoungeRoom["stops"] = [];
  const go = (x: number, z: number, fx: number, fz: number, act: LoungeRoom["stops"][number]["act"]) => stops.push({ ...at(x, z), fx: C.x + fx, fz: C.z + fz, act });
  // Brick dado, steel beams, ducts.
  const brick = std(0x74402f, 0.95);
  for (const s of [-1, 1]) {
    f.box(0.12, 1.1, D, s * (W / 2 - 0.05), 0.55, 0, brick);
    f.box(W, 1.1, 0.12, 0, 0.55, s * (D / 2 - 0.05), brick);
  }
  const iron = std(0x2a2830, 0.6, 0.4);
  for (let x = -15; x <= 15; x += 6) {
    f.box(0.24, 0.36, D, x, H - 0.2, 0, iron);
    for (let z = -9; z <= 9; z += 6) f.box(6, 0.1, 0.1, x + 3, H - 0.4, z, iron);
  }
  f.add(new THREE.CylinderGeometry(0.34, 0.34, W, 14).rotateZ(Math.PI / 2), std(0xa8acb4, 0.4, 0.7), 0, H - 0.85, 9);

  // ---- The living rooms: three on the long wall, one on the end.
  const bays: Bay[] = [];
  const cloths = [0x5a3a8a, 0x1f6a4a, 0x9a3a2a, 0x2a4a8a];
  const rugs = ["#7a4ad0", "#1f8a5a", "#c0502a", "#2a6ad8"];
  const bayAt = (i: number, ox: number, oz: number, yaw: number) => {
    // Local +Z is out of the wall the picture is on.
    const b = new Frame(ctx, C.x + ox, C.z + oz, yaw);
    const canvas = document.createElement("canvas");
    canvas.width = SW;
    canvas.height = SH;
    const g = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    const high = (SCREEN_W * SH) / SW;
    const y = 1.35 + high / 2;
    b.wall(SCREEN_W + 0.3, high + 0.3, 0, y, 0.03, std(0x0c0c10, 0.9));
    b.wall(SCREEN_W, high, 0, y, 0.06, new THREE.MeshBasicMaterial({ map, toneMapped: false }), ctx.flat);
    const rug = tex(128, 96, (q, w, h) => {
      q.fillStyle = rugs[i]!;
      q.fillRect(0, 0, w, h);
      q.strokeStyle = "#f0e6d0";
      q.lineWidth = 4;
      q.strokeRect(6, 6, w - 12, h - 12);
      q.fillStyle = "rgba(255,240,210,0.5)";
      for (let k = 0; k < 24; k++) if ((k * 7) % 3) q.fillRect(16 + (k % 8) * 12, 20 + Math.floor(k / 8) * 20, 10, 10);
    }, { repeat: false });
    b.flat(6.4, 4.6, 0, 0.012, 4.3, new THREE.MeshStandardMaterial({ map: rug, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // The couch, its back to the room, and an armchair turned in.
    couch(b, 0, 5.6, 3.3, std(cloths[i]!, 0.95), Math.PI);
    couch(b, -3.1, 4.4, 1.3, std(cloths[(i + 1) % 4]!, 0.95), Math.PI * 0.72);
    b.solid(-1.65, 1.65, 5.15, 6.05);
    b.solid(-3.7, -2.5, 3.8, 5);
    // The table: the console, its lights on, two controllers, somebody's drink.
    b.box(1.7, 0.07, 0.8, 0, 0.42, 3.7, std(0x4a3222, 0.6));
    for (const sx of [-1, 1]) b.box(0.07, 0.4, 0.7, sx * 0.76, 0.2, 3.7, MAT.black());
    b.solid(-0.85, 0.85, 3.3, 4.1);
    b.box(0.5, 0.1, 0.34, -0.3, 0.5, 3.6, std([0xdadada, 0x1a1a1e, 0x4a4a58, 0xb8b0c8][i]!, 0.5));
    b.box(0.2, 0.03, 0.12, -0.3, 0.56, 3.6, std(0x3a3a44, 0.5));
    b.box(0.05, 0.02, 0.02, -0.12, 0.5, 3.78, emissiveMat(ctx, 0xff3a3a, 1.4, 1.6), ctx.flat);
    for (const sx of [0.18, 0.5]) {
      b.box(0.2, 0.035, 0.1, sx, 0.475, 3.8, std(sx < 0.3 ? 0x39c41e : 0xe04aa8, 0.5));
      b.box(0.012, 0.012, 0.5, sx * 0.4 - 0.05, 0.465, 3.72, MAT.black(), ctx.solid, 1.1);
    }
    b.add(new THREE.CylinderGeometry(0.045, 0.035, 0.14, 12), std(0xffb03a, 0.3), 0.7, 0.53, 3.5);
    // Speakers either side, a lamp behind the chair.
    for (const s of [-1, 1]) {
      b.box(0.4, 1.1, 0.36, s * 4.35, 0.55, 0.3, MAT.black());
      for (const [q, r] of [[0.35, 0.13], [0.78, 0.09]] as const) b.add(new THREE.CylinderGeometry(r, r, 0.02, 16).rotateX(Math.PI / 2), std(0x3a3a42, 0.5), s * 4.35, q, 0.49);
    }
    b.wall(3.6, 0.44, 0, y + high / 2 + 0.38, 0.06, neon(ctx, TITLES[i]!.name.toUpperCase(), TITLES[i]!.color, { w: 512, h: 62, border: false }), ctx.flat);
    const p = (x: number, z: number) => ({ x: b.wx(x, z), z: b.wz(x, z) });
    bays.push({ title: TITLES[i]!, screen: { ...p(0, 0.06), y, yaw, w: SCREEN_W }, stand: p(0.4, 7), seat: p(0.55, 5.5), mate: p(-0.6, 5.5), g, map });
    const s = p(-1.7, 6.9);
    const e = p(1.9, 6.8);
    const v = p(0, 0);
    stops.push({ ...s, fx: v.x, fz: v.z, act: "cheer" }, { ...e, fx: v.x, fz: v.z, act: "watch" });
  };
  [-12, 0, 12].forEach((x, i) => bayAt(i, x, -D / 2, YAW.south));
  bayAt(3, -W / 2, 4.4, YAW.east);

  // ---- The old-school row, along the front wall either side of the doors, and pinball in the middle of the floor.
  const sf = new Frame(ctx, C.x, C.z + D / 2, YAW.north);
  const spots = [7.6, 5.8, 4, -4, -5.8, -7.6];
  const cabinets = RETRO_CABINETS.map((c, i) => cabinet(ctx, sf, spots[i]!, c));
  for (const s of [-1, 1]) sf.wall(5.6, 0.8, s * 5.8, 3, 0.05, neon(ctx, s > 0 ? "OLD SCHOOL" : "INSERT COIN", s > 0 ? "#39ff14" : "#ffd23a", { w: 512, h: 74 }), ctx.flat);
  for (const c of [cabinets[1]!, cabinets[4]!]) stops.push({ x: c.x + 0.45, z: c.z - 0.2, fx: c.fx, fz: c.fz, act: "play" });
  [["DELTA\nDEVIL", "#ff5a3a"], ["COTTON\nROW", "#ffd23a"], ["BLUE\nNOTE", "#5ab8ff"]].forEach(([n, c], i) => {
    pinball(ctx, f, -1.7 + i * 1.7, 2.2, n!.replace("\n", " "), c!);
    if (i !== 1) go(-1.7 + i * 1.7, 3.6, -1.7 + i * 1.7, 2, "play");
  });

  // ---- The bar, down the east end.
  const bf = new Frame(ctx, C.x + W / 2, C.z + 5, YAW.west);
  const oak = std(0x5a3a26, 0.6);
  bf.box(9.6, 1.08, 0.7, 0, 0.54, 2.7, std(0x241a30, 0.6));
  bf.box(9.9, 0.08, 1, 0, 1.12, 2.7, oak);
  bf.box(9.6, 0.05, 0.05, 0, 0.92, 3.08, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.5, 2), toneMapped: false }), ctx.flat);
  bf.solid(-4.95, 4.95, 2.2, 3.2);
  for (let r = 0; r < 3; r++) {
    bf.box(8.6, 0.06, 0.36, 0, 1.5 + r * 0.6, 0.22, oak);
    bf.box(8.6, 0.02, 0.04, 0, 1.48 + r * 0.6, 0.4, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 0.4), toneMapped: false }), ctx.flat);
    for (let i = 0; i < 22; i++) {
      const c = [0x2a7a3a, 0xc07a2a, 0x3a5ab8, 0xb83a4a, 0xd8d0b8, 0x6a3a8a][(i * 5 + r * 2) % 6]!;
      bf.add(new THREE.CylinderGeometry(0.05, 0.055, 0.28, 9), std(c, 0.2), -4.1 + i * 0.39, 1.67 + r * 0.6, 0.22);
      bf.add(new THREE.CylinderGeometry(0.018, 0.03, 0.12, 7), std(c, 0.2), -4.1 + i * 0.39, 1.86 + r * 0.6, 0.22);
    }
  }
  bf.wall(9, 1.2, 0, 4, 0.06, sign("POWER-UPS", "#d8c0ff", "#1a1028", { sub: "EXTRA LIFE $4   ·   GREEN POTION $4   ·   LOADED NACHOS $6   ·   PIZZA ROLLS $5", w: 1024, h: 136 }), ctx.flat);
  bf.wall(2.9, 1.8, 0, 5.6, 0.08, cut(ctx, padNeon("#b48cff", "#39ff14")), ctx.flat);
  for (const x of [-3.6, -2.2, 1.4, 2.8, 4.2]) {
    bf.add(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 16), std(0xb48cff, 0.6), x, 0.78, 3.8);
    bf.add(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 8), MAT.chrome(), x, 0.38, 3.8);
    bf.add(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 16), MAT.chrome(), x, 0.015, 3.8);
  }
  const bar = { x: bf.wx(-0.4, 3.9), z: bf.wz(-0.4, 3.9), keepX: bf.wx(-0.4, 1.4), keepZ: bf.wz(-0.4, 1.4) };
  stops.push({ x: bf.wx(-2.9, 4.1), z: bf.wz(-2.9, 4.1), fx: bf.wx(-2.9, 2), fz: bf.wz(-2.9, 2), act: "eat" }, { x: bf.wx(2.1, 4.1), z: bf.wz(2.1, 4.1), fx: bf.wx(2.1, 2), fz: bf.wz(2.1, 2), act: "watch" });

  // ---- Foosball, and a high table to stand at.
  const foos = new Part();
  foos.box(1.5, 0.3, 0.86, 0x3a2418, 0, 0.8, 0).box(1.34, 0.02, 0.7, 0x2f8a3a, 0, 0.95, 0).box(0.02, 0.022, 0.7, 0xffffff, 0, 0.952, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) foos.box(0.1, 0.8, 0.1, 0x20160e, sx * 0.62, 0.4, sz * 0.32);
  for (let i = 0; i < 6; i++) {
    const x = -0.56 + i * 0.224;
    foos.cyl(0.012, 0.012, 1.4, 0xc9ccd2, x, 1.04, 0, 7, Math.PI / 2);
    foos.cyl(0.026, 0.026, 0.12, 0x101014, x, 1.04, i % 2 ? 0.74 : -0.74, 8, Math.PI / 2);
    for (const z of [-0.2, 0, 0.2]) foos.box(0.05, 0.16, 0.05, i % 2 ? 0xd8322a : 0x2a6cd8, x, 1.02, z);
  }
  const fg = new THREE.Group();
  foos.into(fg);
  fg.position.set(C.x + 7.6, 0, C.z + 2.4);
  group.add(fg);
  f.solid(6.8, 8.4, 1.9, 2.9);
  go(7.4, 3.6, 7.5, 2, "play");
  go(7.8, 1.2, 7.7, 3, "play");

  // ---- The doors, front and back.
  f.box(3.8, 3, 0.14, 0, 1.5, D / 2 - 0.08, emissiveMat(ctx, 0xffd8b8, 0.4, 0.7));
  for (const x of [-1.9, 0, 1.9]) f.box(0.1, 3, 0.2, x, 1.5, D / 2 - 0.1, iron);
  f.wall(1.6, 0.36, 0, 3.4, D / 2 - 0.05, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat, Math.PI);
  const pf = new Frame(ctx, C.x + W / 2, C.z - 5.4, YAW.west);
  pf.box(1.9, 2.7, 0.12, 0, 1.35, 0.07, emissiveMat(ctx, 0xffc890, 0.4, 0.8));
  pf.wall(2.6, 0.5, 0, 3.1, 0.06, neon(ctx, "PATIO", "#ffb03a", { w: 384, h: 74 }), ctx.flat);
  // Low light: the screens do most of the work.
  light(group, lights, C.x - 11, 4.4, C.z - 5, 0x9a8aff, 46, 18);
  light(group, lights, C.x + 1, 4.8, C.z + 5, 0xffc8a0, 74, 20);
  light(group, lights, C.x + 13, 4.4, C.z + 3, 0xd8a0ff, 60, 16);
  finish(ctx, group);

  // The demos: every console plays itself till somebody picks up a controller.
  const demo: (Big | null)[] = bays.map(() => null);
  const both = [null, null] as const;
  let turn = 0;
  let acc = 0;
  return {
    id: "lounge",
    group,
    bounds: { minX: C.x - W / 2, maxX: C.x + W / 2, minZ: C.z - D / 2, maxZ: C.z + D / 2 },
    solids: ctx.solids,
    floorY: 0,
    spawn: { ...at(0, D / 2 - 2.6), heading: Math.PI },
    exit: at(0, D / 2 - 1),
    lights,
    ambient: { sky: 0xb8a8e8, ground: 0x4a3a48, power: 1.2 },
    boom: 4.8,
    bays,
    cabinets,
    bar,
    back: at(W / 2 - 1.1, -5.4),
    stops,
    pulse(dt, mine) {
      acc += dt;
      if (acc < 1 / 16) return;
      const step = Math.min(0.1, acc);
      acc = 0;
      bays.forEach((b, i) => {
        if (b === mine) {
          demo[i] = null;
          return;
        }
        let game = demo[i];
        if (!game || game.over) game = demo[i] = b.title.make();
        for (let k = 0; k < 2; k++) game.update(step / 2, both);
      });
      // One picture sent up a turn: four at once would be felt on a phone.
      turn = (turn + 1) % bays.length;
      const b = bays[turn]!;
      if (b === mine) return;
      demo[turn]!.draw(b.g);
      b.map.needsUpdate = true;
    },
  };
}
