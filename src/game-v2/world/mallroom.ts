import * as THREE from "three";
import { tex } from "../gfx/tex";
import { Frame, MAT, YAW, makeCtx, neon, sign, std, storefront, type BuildCtx } from "./kit";
import { ROOM } from "./map";
import type { RinkFloor } from "./rink";
import { finish, light, shell, type Room } from "./rooms";

/**
 * Inside the Mall of Memphis: the court under the skylights, two floors of shops round it, the
 * Ice Chalet rink in the middle, and the food court up on the balcony that curls round the back
 * of the ice, where people ate looking down at the skaters. Teal, the way it was after 1991.
 */
export type MallRoom = Room & {
  floor: RinkFloor;
  rental: { x: number; z: number };
  food: { x: number; z: number };
  staff: { x: number; z: number; heading: number }[];
  /** Where shoppers stop: at the boards watching, at the shop windows. */
  stops: { x: number; z: number; fx: number; fz: number }[];
  pulse(time: number): void;
};

/** The ice's rounded oblong, flat on the floor. */
function oblong(cx: number, cz: number, hx: number, hz: number, r: number, y: number) {
  const s = new THREE.Shape();
  const x0 = -hx;
  const x1 = hx;
  const z0 = -hz;
  const z1 = hz;
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + r);
  s.lineTo(x1, z1 - r);
  s.quadraticCurveTo(x1, z1, x1 - r, z1);
  s.lineTo(x0 + r, z1);
  s.quadraticCurveTo(x0, z1, x0, z1 - r);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  const g = new THREE.ShapeGeometry(s, 10);
  g.rotateX(-Math.PI / 2);
  g.translate(cx, y, cz);
  // Shape UVs are in metres: the ice texture repeats every few.
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
  return g;
}

function terrazzo() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = "#e6e0d4";
    g.fillRect(0, 0, w, h);
    const cols = ["#9ad6d0", "#c8b8a8", "#7a8a8a", "#f4f1ea", "#d89aa8"];
    for (let i = 0; i < 900; i++) {
      g.fillStyle = cols[i % cols.length]!;
      g.fillRect((i * 97) % w, (i * 61 + i * i) % h, 2 + (i % 3), 2 + (i % 2));
    }
    g.strokeStyle = "rgba(28,154,152,0.5)";
    g.lineWidth = 3;
    g.strokeRect(0, 0, w, h);
  });
}

function iceTex() {
  return tex(256, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, "#eaf8ff");
    grd.addColorStop(1, "#cdeefa");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,0.7)";
    g.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      const x = (i * 71) % w;
      const y = (i * 43) % h;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 30, y + ((i % 5) - 2) * 8, x + 70, y + ((i % 3) - 1) * 14);
      g.stroke();
    }
    g.strokeStyle = "rgba(120,170,200,0.25)";
    for (let i = 0; i < 30; i++) {
      g.beginPath();
      const x = (i * 37) % w;
      const y = (i * 89) % h;
      g.moveTo(x, y);
      g.lineTo(x + 40, y + 6);
      g.stroke();
    }
  });
}

const SHOPS: [string, string][] = [
  ["RECORDS", "#ff4fd8"],
  ["SHOES", "#5ae0ff"],
  ["ARCADE", "#39ff14"],
  ["BOOKS", "#ffd23a"],
  ["TOYS", "#ff7a2a"],
  ["JEANS", "#5a8cff"],
  ["CARDS & GIFTS", "#ff5a7a"],
  ["MUSIC", "#b48cff"],
];
const STALLS: [string, string][] = [
  ["PIZZA", "#ff5a36"],
  ["CHINESE", "#ffd23a"],
  ["PRETZELS", "#ff9a3a"],
  ["BURGERS", "#ff3b3b"],
  ["LEMONADE", "#f4f13a"],
  ["COOKIES", "#d8a070"],
];

export function buildMallRoom(): MallRoom {
  const group = new THREE.Group();
  const ctx: BuildCtx = makeCtx(1981);
  const C = ROOM.mall;
  const W = 64;
  const D = 48;
  const H = 13;
  const teal = std(0x1c9a98, 0.55);
  shell(ctx, C.x, C.z, W, D, H, new THREE.MeshStandardMaterial({ map: terrazzo(), roughness: 0.25, metalness: 0.05 }), std(0xdcd4c4, 0.85), std(0xf1ece2, 0.9), 6);
  const lights: THREE.PointLight[] = [];
  const f = new Frame(ctx, C.x, C.z, YAW.south);

  // ---- Skylights: the ceiling opened up in long bays of glass, the beams across them.
  const sky = new THREE.MeshBasicMaterial({ color: 0xcff4ff, toneMapped: false });
  for (const x of [-18, 0, 18]) {
    f.add(new THREE.PlaneGeometry(12, 30).rotateX(Math.PI / 2), sky, x, H - 0.05, -2, ctx.flat);
    for (let z = -16; z <= 12; z += 4) f.box(12.4, 0.3, 0.3, x, H - 0.3, z, teal);
    f.box(0.3, 0.3, 30.4, x - 6, H - 0.3, -2, teal);
    f.box(0.3, 0.3, 30.4, x + 6, H - 0.3, -2, teal);
  }

  // ---- The ice, its boards round it, the gap in the near side to step on.
  const FX = 0;
  const FZ = 0;
  const HX = 15;
  const HZ = 8.5;
  const CR = 5;
  const ice = new THREE.MeshStandardMaterial({ map: iceTex(), roughness: 0.08, metalness: 0.15, color: 0xffffff });
  ctx.ground.add(oblong(C.x + FX, C.z + FZ, HX, HZ, CR, 0.03), ice);
  ctx.ground.add(oblong(C.x + FX, C.z + FZ, HX + 0.6, HZ + 0.6, CR + 0.5, 0.02), std(0x2a3a4a, 0.5));
  // Red and blue lines, a circle at centre ice.
  f.flat(0.35, HZ * 2 - 0.4, FX, 0.04, FZ, std(0xd8262e, 0.4), ctx.ground);
  for (const s of [-1, 1]) f.flat(0.3, HZ * 2 - 0.4, FX + s * 6, 0.04, FZ, std(0x2a5ad8, 0.4), ctx.ground);
  const ring = new THREE.RingGeometry(2.6, 2.85, 32);
  ring.rotateX(-Math.PI / 2);
  f.add(ring, std(0x2a5ad8, 0.4), FX, 0.045, FZ, ctx.ground);
  // The boards: white with a blue cap, a post every few metres, the gap open at the front.
  const white = std(0xf6f6f2, 0.5);
  const cap = std(0x1c6ad0, 0.5);
  const seg = 48;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (a: number) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return { x: FX + (HX + 0.5) * Math.sign(c) * Math.pow(Math.abs(c), 0.45), z: FZ + (HZ + 0.5) * Math.sign(s) * Math.pow(Math.abs(s), 0.45) };
    };
    const A = p(a0);
    const B = p(a1);
    const mx = (A.x + B.x) / 2;
    const mz = (A.z + B.z) / 2;
    // The way in, on the side toward the doors.
    if (mz > HZ && Math.abs(mx) < 2.4) continue;
    const len = Math.hypot(B.x - A.x, B.z - A.z) + 0.05;
    const yaw = Math.atan2(B.x - A.x, B.z - A.z);
    f.add(new THREE.BoxGeometry(0.16, 1.1, len), white, mx, 0.55, mz, ctx.solid, yaw);
    f.add(new THREE.BoxGeometry(0.24, 0.08, len), cap, mx, 1.12, mz, ctx.solid, yaw);
    // Clear shields over the ends.
    if (Math.abs(mx) > HX - 1) f.add(new THREE.BoxGeometry(0.04, 1.2, len), new THREE.MeshStandardMaterial({ color: 0xcff4ff, transparent: true, opacity: 0.25, roughness: 0.05 }), mx, 1.75, mz, ctx.solid, yaw);
  }

  // ---- The balcony at the back: the upper floor, curling round behind the ice. Food court on it.
  const BY = 5.6;
  const deck = std(0xe8e2d6, 0.7);
  const glassRail = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.35, roughness: 0.05 });
  const R0 = 15;
  const R1 = 23;
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = Math.PI + (i + 0.5) * (Math.PI / N);
    const r = (R0 + R1) / 2;
    const x = FX + Math.cos(a) * r * 1.25;
    const z = FZ + Math.sin(a) * r * 0.78 - 4;
    const yaw = -a + Math.PI / 2;
    const arcW = ((Math.PI / N) * r * 1.1) + 0.4;
    f.add(new THREE.BoxGeometry(arcW, 0.5, R1 - R0), deck, x, BY, z, ctx.solid, yaw);
    f.add(new THREE.BoxGeometry(arcW, 0.4, 0.2), teal, x - Math.cos(a) * (R1 - R0) * 0.5, BY - 0.3, z - Math.sin(a) * (R1 - R0) * 0.5, ctx.solid, yaw);
    // The glass rail along the inner edge.
    const ix = FX + Math.cos(a) * R0 * 1.25;
    const iz = FZ + Math.sin(a) * R0 * 0.78 - 4;
    f.add(new THREE.BoxGeometry(arcW, 1.1, 0.06), glassRail, ix, BY + 0.8, iz, ctx.solid, yaw);
    f.add(new THREE.BoxGeometry(arcW, 0.08, 0.14), teal, ix, BY + 1.38, iz, ctx.solid, yaw);
    if (i % 3 === 1) {
      f.add(new THREE.CylinderGeometry(0.35, 0.35, BY, 12), teal, ix, BY / 2, iz);
      // Tables up there with their umbrellas.
      const tx = FX + Math.cos(a) * (R0 + 3.2) * 1.25;
      const tz = FZ + Math.sin(a) * (R0 + 3.2) * 0.78 - 4;
      f.add(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 14), MAT.white(), tx, BY + 1.05, tz);
      f.add(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), MAT.black(), tx, BY + 1.4, tz);
      f.add(new THREE.ConeGeometry(1.3, 0.5, 8), std([0xff5a7a, 0x1c9a98, 0xffd23a][i % 3]!, 0.6), tx, BY + 2.6, tz);
    }
  }
  // The stalls along the back wall up top.
  STALLS.forEach(([name, color], i) => {
    const x = -24 + i * 9.6;
    f.box(8.6, 3.6, 0.3, x, BY + 2.1, -D / 2 + 0.2, std(0x1a1a1e, 0.6));
    f.wall(7.4, 1.2, x, BY + 3.2, -D / 2 + 0.4, neon(ctx, name, color, { w: 512, h: 128 }), ctx.flat);
    f.box(7.8, 1.1, 1, x, BY + 0.8, -D / 2 + 1.4, std(0xd8d0c0, 0.5));
  });
  f.wall(18, 2.6, 0, BY + 5.4, -D / 2 + 0.3, neon(ctx, "FOOD COURT", "#ffd23a", { sub: "UPSTAIRS OVER THE ICE", w: 1024, h: 192 }), ctx.flat);
  // The escalator up, on the west side.
  const esc = new THREE.BoxGeometry(2.2, 0.4, Math.hypot(BY, 9));
  f.add(esc, std(0x8a9098, 0.4, 0.6), -26, BY / 2, -6, ctx.solid, 0, Math.atan2(BY, 9));
  for (const s of [-1.2, 1.2]) f.add(new THREE.BoxGeometry(0.15, 1, Math.hypot(BY, 9)), glassRail, -26 + s, BY / 2 + 0.7, -6, ctx.solid, 0, Math.atan2(BY, 9));
  f.solid(-27.4, -24.6, -11, -1);

  // ---- The Ice Chalet's own sign, hung under the balcony at the far end of the ice, and its rental window.
  f.wall(11, 2.4, 0, 3.95, -14.8, neon(ctx, "ICE CHALET", "#5ae0ff", { sub: "PUBLIC SKATING · MALL OF MEMPHIS", w: 1024, h: 224 }), ctx.flat);
  const rentX = 18;
  const rentZ = 13;
  f.box(8, 1.15, 1.2, rentX, 0.58, rentZ, std(0x1c6ad0, 0.6));
  f.box(8.2, 0.08, 1.4, rentX, 1.18, rentZ, std(0xf4f1ea, 0.4));
  f.box(8, 3.4, 0.4, rentX, 1.7, rentZ + 2.2, std(0x0e4a5a, 0.6));
  f.wall(6, 1, rentX, 3.9, rentZ + 1.95, neon(ctx, "SKATE RENTAL", "#bff4ff", { w: 640, h: 128 }), ctx.flat, Math.PI);
  f.solid(rentX - 4, rentX + 4, rentZ - 0.6, rentZ + 2.4);

  // ---- Shops round the ground floor, and the second floor's fronts over them.
  SHOPS.forEach(([name, color], i) => {
    const left = i < 4;
    const k = i % 4;
    const z = -16 + k * 9.5;
    const sf = new Frame(ctx, C.x + (left ? -W / 2 + 0.05 : W / 2 - 0.05), C.z + z, left ? YAW.east : YAW.west);
    sf.wall(8, 3.6, 0, 1.8, 0, storefront(ctx, i, ["#1f4a2c", "#7a1f1f", "#1d2f55", "#c9b48a"][k]!, true), ctx.solid, 0, 2, 1);
    sf.box(8.6, 1, 0.4, 0, 4.2, 0.2, teal);
    sf.wall(6, 0.8, 0, 4.2, 0.42, neon(ctx, name, color, { w: 512, h: 112, border: false }), ctx.flat);
    sf.wall(8, 3.4, 0, BY + 2.4, 0, storefront(ctx, i + 3, ["#1d2f55", "#c9b48a", "#1f4a2c", "#7a1f1f"][k]!, true), ctx.solid, 0, 2, 1);
  });
  // The upper walkway along each side, on teal columns.
  for (const s of [-1, 1]) {
    f.box(5, 0.5, 40, s * (W / 2 - 2.5), BY, -4, deck);
    f.box(0.08, 1.1, 40, s * (W / 2 - 5), BY + 0.8, -4, glassRail);
    for (let z = -22; z <= 14; z += 9) f.add(new THREE.CylinderGeometry(0.32, 0.32, BY, 10), teal, s * (W / 2 - 5), BY / 2, z);
  }
  // Planters and benches down the court.
  for (const x of [-10, 10]) {
    f.box(3, 0.7, 1.4, x, 0.35, 15.5, teal);
    f.add(new THREE.SphereGeometry(1, 10, 8), std(0x2f7a3a, 0.9), x, 1.2, 15.5);
    f.solid(x - 1.5, x + 1.5, 14.8, 16.2);
  }
  f.wall(20, 1.4, 0, H - 2.2, D / 2 - 0.15, neon(ctx, "MALL OF MEMPHIS", "#1cd8d0", { w: 1024, h: 112, border: false }), ctx.flat, Math.PI);
  // The doors back out to the lot.
  f.box(8, 3.4, 0.1, 0, 1.7, D / 2 - 0.06, MAT.black());
  f.wall(1.6, 0.36, 0, 3.8, D / 2 - 0.2, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat, Math.PI);
  // Light through the glass, and the warm shops.
  light(group, lights, C.x, H - 1.5, C.z, 0xdff4ff, 40, 40);
  light(group, lights, C.x - 18, 6, C.z - 10, 0xfff0d8, 24, 22);
  light(group, lights, C.x + 18, 6, C.z - 10, 0xfff0d8, 24, 22);
  light(group, lights, C.x, 4, C.z + 16, 0xfff0d8, 20, 18);

  finish(ctx, group);
  const shoppers: MallRoom["stops"] = [];
  for (const x of [-10, -4, 4, 10]) shoppers.push({ x: C.x + x, z: C.z + HZ + 1.6, fx: C.x + x, fz: C.z });
  for (const z of [-12, -2, 8]) {
    shoppers.push({ x: C.x - W / 2 + 3, z: C.z + z, fx: C.x - W / 2, fz: C.z + z });
    shoppers.push({ x: C.x + W / 2 - 3, z: C.z + z, fx: C.x + W / 2, fz: C.z + z });
  }
  return {
    id: "mall",
    group,
    bounds: { minX: C.x - W / 2, maxX: C.x + W / 2, minZ: C.z - D / 2, maxZ: C.z + D / 2 },
    solids: ctx.solids,
    floorY: 0,
    spawn: { x: C.x, z: C.z + D / 2 - 2.8, heading: Math.PI },
    exit: { x: C.x, z: C.z + D / 2 - 1 },
    lights,
    ambient: { sky: 0xdff4ff, ground: 0x6a8a8a, power: 1 },
    boom: 6.2,
    floor: { x: C.x + FX, z: C.z + FZ, halfX: HX, halfZ: HZ, corner: CR },
    rental: { x: C.x + rentX, z: C.z + rentZ - 1.6 },
    food: { x: C.x - 26, z: C.z + 0.6 },
    staff: [{ x: C.x + rentX, z: C.z + rentZ + 1.2, heading: Math.PI }],
    stops: shoppers,
    pulse(time: number) {
      lights[0]!.intensity = 38 + Math.sin(time * 0.3) * 2;
    },
  };
}
