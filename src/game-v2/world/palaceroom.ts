import * as THREE from "three";
import { rng } from "../core/util";
import { tex } from "../gfx/tex";
import { statue } from "./animals";
import { Frame, MAT, YAW, bench, emissiveMat, globeLamp, makeCtx, planter, sign, std } from "./kit";
import { ROOM } from "./map";
import { HISTORY, buildMarker } from "./markers";
import { finish, light, shell, type Room } from "./rooms";

type Spot = { x: number; z: number };
export type PalaceRoom = Room & {
  store: Spot;
  circus: Spot;
  sky: Spot;
  portrait: Spot;
  stops: { x: number; z: number; fx: number; fz: number }[];
  /** Put the stars out. Says whether they were up already. */
  stars(): boolean;
  pulse(time: number, dt: number): void;
};

const SHOW = 26;

/** Inside the Pink Palace: the hall, a copy of the first Piggly Wiggly, a miniature circus, and the planetarium. */
export function buildPalaceRoom(): PalaceRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(1930);
  const C = ROOM.palace;
  const W = 40;
  const D = 26;
  const H = 7.4;
  const r = rng(1916);
  const floor = new THREE.MeshStandardMaterial({
    roughness: 0.25,
    map: tex(256, 256, (g) => {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          g.fillStyle = (i + j) % 2 ? "#e9dcd6" : "#a8646c";
          g.fillRect(i * 128, j * 128, 128, 128);
          g.strokeStyle = "rgba(255,255,255,0.22)";
          g.lineWidth = 2;
          for (let k = 0; k < 4; k++) {
            g.beginPath();
            g.moveTo(i * 128 + r() * 128, j * 128);
            g.lineTo(i * 128 + r() * 128, j * 128 + 128);
            g.stroke();
          }
        }
    }, { repeat: true }),
  });
  const pink = std(0xdcaaa8, 0.85);
  const cream = std(0xf2e8dc, 0.8);
  shell(ctx, C.x, C.z, W, D, H, floor, pink, cream, 2);
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const lights: THREE.PointLight[] = [];
  const oak = std(0x6e4426, 0.6);
  const dark = std(0x3a2416, 0.7);
  // Panelling, a rail and a cornice right round.
  for (const s of [-1, 1]) {
    f.box(W, 1.1, 0.1, 0, 0.55, s * (D / 2 - 0.05), oak);
    f.box(0.1, 1.1, D, s * (W / 2 - 0.05), 0.55, 0, oak);
    f.box(W, 0.4, 0.4, 0, H - 0.2, s * (D / 2 - 0.2), cream);
    f.box(0.4, 0.4, D, s * (W / 2 - 0.2), H - 0.2, 0, cream);
  }
  // Four columns, and the chandelier over the middle of the hall.
  for (const [x, z] of [[-6, -4], [6, -4], [-6, 5], [6, 5]] as const) {
    f.add(new THREE.CylinderGeometry(0.38, 0.44, H - 1, 18), cream, x, H / 2, z);
    f.box(1.1, 0.4, 1.1, x, 0.2, z, oak);
    f.box(1.1, 0.4, 1.1, x, H - 0.4, z, cream);
    f.solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5);
  }
  const bulb = emissiveMat(ctx, 0xffe0a8, 2.4, 2.4);
  f.add(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), MAT.gold(), 0, H - 0.7, 0.5);
  for (const [rad, y, n] of [[1.5, H - 1.8, 14], [0.9, H - 1.4, 9]] as const) {
    f.add(new THREE.TorusGeometry(rad, 0.045, 8, 36).rotateX(Math.PI / 2), MAT.gold(), 0, y, 0.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      f.add(new THREE.SphereGeometry(0.075, 10, 8), bulb, Math.cos(a) * rad, y + 0.16, 0.5 + Math.sin(a) * rad);
    }
  }
  light(group, lights, C.x, H - 2.4, C.z + 0.5, 0xffe2b4, 60, 20);
  f.flat(9, 14, 0, 0.012, 3.5, std(0x7a1f2c, 0.95), ctx.flat);
  f.flat(8.4, 13.4, 0, 0.016, 3.5, std(0x93303a, 0.95), ctx.flat);

  // ---- The first Piggly Wiggly, down the left side: in by the turnstile, round the aisles, out past the till.
  const X0 = -W / 2;
  const white = std(0xf3f0e6, 0.7);
  f.box(12.4, 0.9, 0.3, X0 + 6.4, 4.2, D / 2 - 14.6, white);
  f.wall(11.6, 0.8, X0 + 6.4, 4.2, D / 2 - 14.43, sign("PIGGLY WIGGLY", "#c0202a", "#f8f4e8", { w: 1024, h: 72 }), ctx.flat);
  f.wall(11.6, 0.5, X0 + 6.4, 3.5, D / 2 - 14.43, sign("THE FIRST SELF-SERVICE GROCERY · 79 JEFFERSON AVE · 1916", "#3a2416", "#f0e2c0", { w: 1024, h: 44 }), ctx.flat);
  for (const x of [0.4, 12.4]) f.box(0.24, 4.6, 0.24, X0 + x, 2.3, D / 2 - 14.6, white);
  const tins = [0xc0392b, 0x2a6a8a, 0xe0b030, 0x3a7a3a, 0xe8e0cc, 0x8a3a6a, 0xd8702a];
  const cans = tins.map((c) => std(c, 0.45, 0.15));
  const shelf = (lx: number, lz: number, len: number) => {
    f.box(0.9, 2.4, len, lx, 1.2, lz, white);
    for (let y = 0; y < 4; y++) {
      for (const s of [-1, 1]) {
        f.box(0.24, 0.04, len, lx + s * 0.55, 0.3 + y * 0.56, lz, oak);
        for (let z = -len / 2 + 0.16; z < len / 2 - 0.1; z += 0.22) {
          const run = Math.floor((z + 20) / 1.1) + y * 3 + (s > 0 ? 2 : 0);
          const m = cans[run % 7]!;
          if (run % 3) f.add(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10), m, lx + s * 0.56, 0.44 + y * 0.56, lz + z);
          else f.box(0.13, 0.32, 0.17, lx + s * 0.56, 0.48 + y * 0.56, lz + z, m);
        }
      }
    }
    f.solid(lx - 0.7, lx + 0.7, lz - len / 2, lz + len / 2);
  };
  shelf(X0 + 1.2, -7.2, 9);
  shelf(X0 + 5, -7.2, 9);
  shelf(X0 + 8.8, -7.2, 9);
  // The turnstile and the till.
  const tx = X0 + 3;
  f.box(0.14, 1.05, 0.14, tx, 0.52, D / 2 - 14.6, MAT.chrome());
  for (let i = 0; i < 4; i++) f.add(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6).rotateZ(Math.PI / 2).translate(0.35, 0, 0), MAT.chrome(), tx, 0.95, D / 2 - 14.6, ctx.solid, (i * Math.PI) / 2 + 0.4);
  f.box(2.4, 1.05, 0.8, X0 + 10.4, 0.52, D / 2 - 14.4, oak);
  f.box(0.6, 0.5, 0.5, X0 + 10.4, 1.3, D / 2 - 14.4, MAT.gold());
  f.box(0.5, 0.2, 0.06, X0 + 10.4, 1.64, D / 2 - 14.5, white);
  f.solid(X0 + 9.2, X0 + 11.6, D / 2 - 14.8, D / 2 - 14);
  light(group, lights, C.x + X0 + 6.5, 4.6, C.z - 6, 0xfff0d0, 34, 13);

  // ---- The miniature circus, front left, under its own string of lights.
  const cx = X0 + 7.4;
  const cz = 6.6;
  f.box(8.6, 0.85, 6, cx, 0.42, cz, dark);
  f.box(8.8, 0.08, 6.2, cx, 0.88, cz, oak);
  f.box(8.2, 0.05, 5.6, cx, 0.93, cz, std(0xc9a86a, 1));
  f.solid(cx - 4.4, cx + 4.4, cz - 3.1, cz + 3.1);
  const stripe = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.8,
    map: tex(256, 32, (g) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? "#f6eedc" : "#c8262e";
        g.fillRect(i * 16, 0, 16, 32);
      }
    }, { repeat: true }),
  });
  for (const [x, z, s] of [[-2.7, -1.4, 1], [2.9, -1.6, 0.7], [3.1, 1.7, 0.55]] as const) {
    f.add(new THREE.ConeGeometry(1.35 * s, 0.7 * s, 20, 1, true), stripe, cx + x, 0.95 + 0.98 * s, cz + z);
    f.add(new THREE.CylinderGeometry(1.35 * s, 1.35 * s, 0.62 * s, 20, 1, true, 0.4, 5.6), stripe, cx + x, 0.95 + 0.32 * s, cz + z);
    f.add(new THREE.CylinderGeometry(0.012, 0.012, 0.5 * s, 5), MAT.gold(), cx + x, 0.95 + 1.5 * s, cz + z);
    f.add(new THREE.ConeGeometry(0.05, 0.2, 3).rotateZ(-Math.PI / 2), std(0xf0c030, 0.6), cx + x + 0.1, 0.95 + 1.7 * s, cz + z);
  }
  f.add(new THREE.TorusGeometry(1.05, 0.05, 8, 36).rotateX(Math.PI / 2), std(0xc8262e, 0.5), cx, 0.98, cz + 0.5);
  // Wagons in a line behind the ring.
  for (let i = 0; i < 5; i++) {
    const x = cx - 3.4 + i * 0.86;
    f.box(0.62, 0.34, 0.3, x, 1.24, cz + 2.2, std([0x2a6a8a, 0xc8262e, 0xe0b030, 0x3a7a3a, 0x8a3a6a][i]!, 0.5));
    f.box(0.7, 0.05, 0.36, x, 1.43, cz + 2.2, MAT.gold());
    for (const a of [-0.2, 0.2]) f.add(new THREE.TorusGeometry(0.085, 0.022, 6, 14), MAT.gold(), x + a, 1.05, cz + 2.36);
  }
  const parade = new THREE.Group();
  parade.position.set(C.x + cx, 0.96, C.z + cz + 0.5);
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  (["elephant", "zebra", "lion", "elephant", "giraffe", "tiger", "elephant", "zebra"] as const).forEach((k, i, all) => {
    const a = (i / all.length) * Math.PI * 2;
    const m = new THREE.Mesh(statue(k), coat);
    m.scale.setScalar(k === "giraffe" ? 0.13 : k === "elephant" ? 0.14 : 0.19);
    m.position.set(Math.cos(a) * 0.76, 0, Math.sin(a) * 0.76);
    m.rotation.y = -a;
    parade.add(m);
  });
  group.add(parade);
  for (let i = 0; i <= 18; i++) f.add(new THREE.SphereGeometry(0.05, 8, 6), emissiveMat(ctx, [0xffd070, 0xff6a5a, 0x6ac8ff][i % 3]!, 2.4, 2.4), cx - 4.2 + (i / 18) * 8.4, 3.2 - Math.sin((i / 18) * Math.PI) * 0.5, cz + 3);
  for (const s of [-1, 1]) f.box(0.08, 2.4, 0.08, cx + s * 4.25, 2.1, cz + 3, MAT.gold());
  light(group, lights, C.x + cx, 3.6, C.z + cz, 0xffd9a0, 26, 9);

  // ---- The planetarium, right side: a round of seats under a dome, and the projector in the middle.
  const px = W / 2 - 9;
  const pz = -2.4;
  const R = 7.6;
  const night = std(0x10142a, 0.9);
  f.flat(16.6, 17, px, 0.014, pz, std(0x1c2038, 0.95), ctx.flat);
  const wallR = new THREE.CylinderGeometry(R + 0.2, R + 0.2, 1.2, 48, 1, true, -Math.PI * 0.38 + Math.PI * 1.5, Math.PI * 1.76);
  f.add(wallR, new THREE.MeshStandardMaterial({ color: 0x222848, side: THREE.DoubleSide, roughness: 0.8 }), px, 0.6, pz);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    if (Math.cos(a) < -0.72) continue;
    const x = px + Math.cos(a) * (R + 0.2);
    const z = pz + Math.sin(a) * (R + 0.2);
    f.solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5);
  }
  const plush = std(0x3a3f7a, 0.9);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    if (Math.cos(a) < -0.78) continue;
    const x = px + Math.cos(a) * 5.6;
    const z = pz + Math.sin(a) * 5.6;
    f.box(0.62, 0.42, 0.6, x, 0.24, z, plush, ctx.solid, -a - Math.PI / 2);
    f.box(0.62, 0.8, 0.14, x + Math.cos(a) * 0.36, 0.7, z + Math.sin(a) * 0.36, plush, ctx.solid, -a - Math.PI / 2);
    f.solid(x - 0.36, x + 0.36, z - 0.36, z + 0.36);
  }
  f.add(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 16), night, px, 0.45, pz);
  for (const s of [-1, 1]) f.add(new THREE.SphereGeometry(0.42, 18, 14), std(0x2a2e3a, 0.35, 0.6), px + s * 0.42, 1.75, pz);
  f.add(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 10).rotateZ(Math.PI / 2), std(0x2a2e3a, 0.35, 0.6), px, 1.75, pz);
  f.box(0.1, 0.9, 0.1, px, 1.3, pz, MAT.steel());
  f.solid(px - 0.8, px + 0.8, pz - 0.8, pz + 0.8);
  const vault = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), new THREE.MeshBasicMaterial({ color: 0xc9cbe0, side: THREE.BackSide }));
  vault.position.set(C.x + px, 2.6, C.z + pz);
  group.add(vault);
  // Eleven hundred stars, a river of them down the middle, and a few that mean something.
  const N = 1100;
  const sp = new Float32Array(N * 3);
  const sc = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const way = i < N * 0.45;
    const a = way ? (r() < 0.5 ? 0 : Math.PI) + 0.5 + (r() - 0.5) * 0.35 : r() * 6.28;
    const e = Math.asin(way ? r() : 0.04 + r() * 0.96);
    sp[i * 3] = Math.cos(a) * Math.cos(e) * (R - 0.15);
    sp[i * 3 + 1] = Math.sin(e) * (R - 0.15) * 0.62;
    sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * (R - 0.15);
    const b = 0.35 + r() * r() * 0.9;
    const warm = r();
    sc[i * 3] = b * (warm > 0.8 ? 1 : 0.85);
    sc[i * 3 + 1] = b * 0.9;
    sc[i * 3 + 2] = b * (warm > 0.8 ? 0.7 : 1);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const starMat = new THREE.PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const field = new THREE.Points(sg, starMat);
  field.position.copy(vault.position);
  group.add(field);
  f.wall(5, 0.6, px - 5.8, 3.4, pz + 8.6, sign("PLANETARIUM", "#ffffff", "#1c2050", { w: 512, h: 62 }), ctx.flat);
  f.box(5.2, 0.72, 0.1, px - 5.8, 3.4, pz + 8.53, night);
  for (const s of [-1, 1]) f.box(0.12, 3.8, 0.12, px - 5.8 + s * 2.6, 1.9, pz + 8.5, night);
  const glow = light(group, lights, C.x + px, 4.2, C.z + pz, 0xaab4ff, 26, 13);

  // The builder's own spot on the back wall, between the stairs.
  f.box(3, 2.4, 0.12, 0, 3, -D / 2 + 0.12, MAT.gold());
  f.wall(2.7, 2.1, 0, 3, -D / 2 + 0.2, sign("CLARENCE SAUNDERS", "#f4e2b8", "#3a1f1a", { w: 512, h: 398, sub: "1881 – 1953 · THE GROCERY MAN" }), ctx.flat);
  for (const s of [-1, 1]) {
    // A half flight up either side of it, to a landing.
    for (let i = 0; i < 9; i++) f.box(2.4, 0.2 * (i + 1), 0.42, s * 4.4, 0.1 * (i + 1), -D / 2 + 5.4 - i * 0.42, cream);
    f.box(2.4, 1.8, 1.7, s * 4.4, 0.9, -D / 2 + 0.85, cream);
    for (const x of [3.2, 5.6]) f.box(0.12, 0.12, 5.6, s * x, 2, -D / 2 + 3, oak, ctx.solid);
    f.solid(s * 4.4 - 1.3, s * 4.4 + 1.3, -D / 2, -D / 2 + 5.7);
    planter(ctx, C.x + s * 2, C.z - D / 2 + 1, 0, { tall: 1.3 });
    bench(ctx, C.x + s * 3, C.z + 8.6, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
  }
  globeLamp(ctx, C.x + 11, C.z + 10.6, 0);
  // The doors.
  f.box(3.4, 4, 0.2, 0, 2, D / 2 - 0.12, oak);
  f.wall(1.5, 3.4, -0.8, 1.75, D / 2 - 0.24, std(0x8a5a34, 0.5), ctx.flat, Math.PI);
  f.wall(1.5, 3.4, 0.8, 1.75, D / 2 - 0.24, std(0x8a5a34, 0.5), ctx.flat, Math.PI);
  f.wall(1.6, 0.4, 0, 4.4, D / 2 - 0.14, sign("CENTRAL AVE", "#ffffff", "#2a5a3a", { w: 256, h: 64 }), ctx.flat, Math.PI);
  for (const m of HISTORY) if (m.set === "palace") buildMarker(ctx, m, 0);
  finish(ctx, group);

  let left = 0;
  const pale = new THREE.Color(0xc9cbe0);
  const deep = new THREE.Color(0x03040c);
  const at = (x: number, z: number) => ({ x: C.x + x, z: C.z + z });
  return {
    id: "palace",
    group,
    bounds: { minX: C.x - W / 2, maxX: C.x + W / 2, minZ: C.z - D / 2, maxZ: C.z + D / 2 },
    solids: ctx.solids,
    floorY: 0,
    spawn: { ...at(0, D / 2 - 3.4), heading: Math.PI },
    exit: at(0, D / 2 - 1.3),
    lights,
    ambient: { sky: 0xfff0e4, ground: 0x7a5a50, power: 1.2 },
    boom: 5.8,
    store: at(X0 + 6.6, D / 2 - 12.8),
    circus: at(cx + 5.3, cz),
    sky: at(px - 6.2, pz),
    portrait: at(0, -D / 2 + 2.4),
    stops: [
      { ...at(X0 + 3.1, -5), fx: C.x + X0 + 5, fz: C.z - 5 },
      { ...at(X0 + 7, -8), fx: C.x + X0 + 8.8, fz: C.z - 8 },
      { ...at(cx + 5.2, cz + 2), fx: C.x + cx, fz: C.z + cz },
      { ...at(cx + 1, cz + 3.9), fx: C.x + cx, fz: C.z + cz },
      { ...at(cx - 2, cz - 3.9), fx: C.x + cx, fz: C.z + cz },
      { ...at(px - 3, pz + 2), fx: C.x + px, fz: C.z + pz },
      { ...at(px + 2, pz - 3), fx: C.x + px, fz: C.z + pz },
      { ...at(-1.6, -D / 2 + 3.4), fx: C.x, fz: C.z - D / 2 },
      { ...at(2, 2), fx: C.x, fz: C.z - 8 },
    ],
    stars() {
      if (left > 0) return true;
      left = SHOW;
      return false;
    },
    pulse(time, dt) {
      parade.rotation.y = time * 0.35;
      left = Math.max(0, left - dt);
      const k = Math.min(1, (SHOW - left) / 2.5, left / 2.5);
      (vault.material as THREE.MeshBasicMaterial).color.copy(pale).lerp(deep, left > 0 ? k : 0);
      starMat.opacity = left > 0 ? k : 0;
      field.rotation.y = time * 0.03;
      glow.intensity = 26 * (1 - 0.88 * (left > 0 ? k : 0));
    },
  };
}
