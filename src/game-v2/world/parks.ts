import * as THREE from "three";
import { rng } from "../core/util";
import { tex } from "../gfx/tex";
import { Herd, beast, type Beast } from "./animals";
import type { FairStop } from "./fair";
import { ownLawn } from "./buildings";
import { addGround } from "./ground";
import { Frame, MAT, YAW, addSolid, bench, bush, emissiveMat, globeLamp, hedge, myrtle, planter, poolMat, sign, std, trashCan, tree, type BuildCtx } from "./kit";
import { CURB, GARDEN, HYDE, PALACE, PALACE_DOOR, SHELBY, SHELL, type Rect } from "./map";

const Y0 = CURB;
type Spot = { x: number; z: number };

/** The park passport: a stamp for each, across the four places. */
export type ParkStop = { id: string; name: string; say: string } & Spot;
export const PARK_STOPS: ParkStop[] = [
  { id: "palace", name: "The Pink Palace", x: PALACE.cx - 7, z: 686.5, say: "Clarence Saunders, who started Piggly Wiggly, ordered this house in 1922. He went broke the next year and never got to live in it. The city finished it, and it opened as a museum in 1930." },
  { id: "marble", name: "Pink Georgia marble", x: PALACE.cx + 7, z: 686.5, say: "All that pink is marble, brought up from Georgia. The architect, Hubert McGee, called the style Romanesque American Rambling Design. I just call it pink." },
  { id: "roses", name: "The Rose Garden", x: GARDEN.cx - 7, z: 766, say: "The Memphis Botanic Garden grows about seventy-five varieties of rose. Take your time with it. They did." },
  { id: "water", name: "The Water Garden", x: GARDEN.cx + 7, z: 766, say: "Ninety-six acres in Audubon Park, with thirty or so gardens inside the one garden." },
  { id: "japan", name: "Seijaku-en", x: GARDEN.cx - 7, z: 800.5, say: "The Japanese Garden of Tranquility. The red bridge is a drum bridge: it makes a full circle with its own reflection. Walk slow and the koi come to you." },
  { id: "shell", name: "The Overton Park Shell", x: SHELL.cx - 9, z: SHELL.stageZ - 17, say: "The WPA built it in 1936 for eleven thousand nine hundred and thirty-five dollars. July 30, 1954, a teenager named Elvis Presley opened a show here, his first paid concert." },
  { id: "lawn", name: "Free on the lawn", x: SHELL.cx + 9, z: SHELL.minZ + 5, say: "They nearly tore it down more than once, and Memphis wouldn't let them. Bring a blanket. The music is free." },
  { id: "bison", name: "The bison range", x: SHELBY.cx, z: SHELBY.minZ + 40.5, say: "The Shelby Farms herd started in 1989 with six head. They look slow. They can run about thirty-five miles an hour, so the fence is for you." },
  { id: "hyde", name: "Hyde Lake", x: HYDE.x, z: HYDE.z - HYDE.rz - 6.6, say: "It used to be Patriot Lake. They made it bigger in 2016. Shelby Farms is about forty-five hundred acres: one of the biggest city parks in America." },
];

export type Parks = {
  group: THREE.Group;
  spots: Record<string, Spot>;
  stops: FairStop[];
  /** Fold the koi in for a handful of feed. */
  feedKoi(): void;
  /** The gates round Hyde Lake, in the order they are ridden. */
  gates: Spot[];
  /** Light the next gate up; -1 for none. */
  lightGate(i: number): void;
  /** The lights on the Shell: up for a show. */
  showLights(on: boolean): void;
  update(dt: number, time: number, eye: { x: number; z: number }, night: number): void;
};

const near = (e: Spot, r: Rect, d: number) => e.x > r.minX - d && e.x < r.maxX + d && e.z > r.minZ - d && e.z < r.maxZ + d;

/** Rough blocks of pink and grey marble, laid in courses. */
function marble(ctx: BuildCtx) {
  const map = tex(
    512,
    512,
    (g, w, h) => {
      const r = rng(1922);
      g.fillStyle = "#a98a88";
      g.fillRect(0, 0, w, h);
      const row = h / 12;
      for (let j = 0; j < 12; j++) {
        let x = -r() * 40;
        while (x < w) {
          const bw = 38 + r() * 54;
          const grey = r() < 0.16;
          const v = r() * 26;
          g.fillStyle = grey ? `rgb(${176 + v},${166 + v},${168 + v})` : `rgb(${212 + v},${158 + v},${158 + v})`;
          for (const dx of [0, w]) g.fillRect(x + 1.5 - dx, j * row + 1.5, bw - 3, row - 3);
          for (let k = 0; k < 5; k++) {
            g.fillStyle = `rgba(${r() < 0.5 ? "255,238,236" : "110,70,72"},${0.1 + r() * 0.16})`;
            g.fillRect(x + 3 + r() * (bw - 14), j * row + 3 + r() * (row - 10), 4 + r() * 16, 2 + r() * 3);
          }
          x += bw;
        }
      }
    },
    { repeat: true, aniso: 8 },
  );
  void ctx;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
}

/** A sash window; `fan` puts a half-round light over it. Warm inside after dark. */
function windowMat(ctx: BuildCtx, fan: boolean, door = false) {
  const draw = (glow: boolean) => (g: CanvasRenderingContext2D, w: number, h: number) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    const top = fan ? w / 2 : 0;
    const path = (i: number) => {
      g.beginPath();
      g.moveTo(i, h);
      g.lineTo(i, top);
      if (fan) g.arc(w / 2, top, w / 2 - i, Math.PI, 0);
      else {
        g.lineTo(i, i);
        g.lineTo(w - i, i);
      }
      g.lineTo(w - i, h);
      g.closePath();
    };
    if (!glow) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#e9e2d8";
      path(0);
      g.fill();
    }
    const pane = g.createLinearGradient(0, 0, w, h);
    pane.addColorStop(0, glow ? "#ffd596" : "#44525e");
    pane.addColorStop(1, glow ? "#e79a4c" : "#26303a");
    g.fillStyle = pane;
    path(9);
    g.fill();
    g.strokeStyle = glow ? "#000" : "#e9e2d8";
    g.lineWidth = 5;
    g.beginPath();
    if (fan) {
      g.moveTo(9, top);
      g.lineTo(w - 9, top);
      for (const a of [0.25, 0.5, 0.75]) {
        g.moveTo(w / 2, top);
        g.lineTo(w / 2 - Math.cos(a * Math.PI) * w * 0.46, top - Math.sin(a * Math.PI) * w * 0.46);
      }
    }
    for (const k of door ? [0.5] : [1 / 3, 2 / 3]) {
      g.moveTo(w * k, top);
      g.lineTo(w * k, h);
    }
    for (let y = top + (h - top) / 4; y < h - 4; y += (h - top) / 4) {
      g.moveTo(9, y);
      g.lineTo(w - 9, y);
    }
    g.stroke();
    if (door && !glow) {
      g.fillStyle = "#5a2f1e";
      g.fillRect(9, h * 0.72, w - 18, h * 0.28);
      g.fillStyle = "#d8a93a";
      g.fillRect(w / 2 - 12, h * 0.68, 6, 16);
      g.fillRect(w / 2 + 6, h * 0.68, 6, 16);
    }
  };
  const mat = new THREE.MeshStandardMaterial({ map: tex(128, 256, draw(false)), emissiveMap: tex(128, 256, draw(true)), emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.35, alphaTest: 0.5 });
  ctx.glow.emissive(mat, 0.05, 0.95);
  return mat;
}

/** A hipped roof over a rectangle, in the frame's own directions. */
function hip(w: number, d: number, h: number, over = 0.7) {
  const a = w / 2 + over;
  const b = d / 2 + over;
  const r = Math.max(0.1, a - b);
  const P: [number, number, number][] = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-r, h, 0], [r, h, 0]];
  const g = new THREE.BufferGeometry();
  const tri = [3, 2, 5, 3, 5, 4, 1, 0, 4, 1, 4, 5, 0, 3, 4, 2, 1, 5];
  const pos: number[] = [];
  const uv: number[] = [];
  tri.forEach((i, n) => {
    pos.push(...P[i]!);
    const side = n >= 12;
    uv.push((side ? P[i]![2] : P[i]![0]) / 3, P[i]![1] / 2.2);
  });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const slate = () =>
  new THREE.MeshStandardMaterial({
    roughness: 0.85,
    map: tex(256, 256, (g, w, h) => {
      const r = rng(77);
      g.fillStyle = "#3f4a46";
      g.fillRect(0, 0, w, h);
      for (let j = 0; j < 8; j++)
        for (let i = -1; i < 9; i++) {
          const v = r() * 26;
          g.fillStyle = `rgb(${72 + v},${88 + v},${82 + v})`;
          g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 32 + 1, 30, 30);
          g.fillStyle = "rgba(0,0,0,0.25)";
          g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 32 + 27, 30, 4);
        }
    }, { repeat: true }),
  });

/** Clarence Saunders's house on Central Avenue, all in pink marble. */
function palace(ctx: BuildCtx, stops: FairStop[], spots: Parks["spots"]) {
  const G = PALACE;
  const pave = MAT.pavers(ctx.glow);
  ctx.ground.flat(G.maxX - G.minX, G.maxZ - G.minZ, (G.minX + G.maxX) / 2, Y0 + 0.004, (G.minZ + G.maxZ) / 2, MAT.grass(), 0, 8);
  const strip = (x0: number, x1: number, z0: number, z1: number, m: THREE.Material = pave, lift = 0.012) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + lift, (z0 + z1) / 2, m, 0, 6);
  // The drive: in from the street, across the front, and a walk down each side to the garden.
  strip(G.cx - 6, G.cx + 6, 648, 688);
  strip(G.cx - 42, G.cx + 42, 688, 694);
  strip(G.cx - 42, G.cx - 36, 694, 742);
  strip(G.cx + 36, G.cx + 42, 694, 742);
  strip(G.cx - 36, G.cx + 36, 735, 742);
  strip(G.cx - 5, G.cx + 5, 694, 700);

  const f = new Frame(ctx, G.cx, PALACE_DOOR.z + 0.9, YAW.north);
  const stone = marble(ctx);
  const trim = std(0xe8ddd2, 0.75);
  const roof = slate();
  const win = windowMat(ctx, false);
  const fan = windowMat(ctx, true);
  const door = windowMat(ctx, true, true);
  const block = (w: number, h: number, d: number, lx: number, y: number, lz: number) => {
    // Sides cut to size so the courses run level all the way round.
    for (const [ww, x, z, yaw] of [[w, lx, lz + d / 2, 0], [w, lx, lz - d / 2, Math.PI], [d, lx + w / 2, lz, Math.PI / 2], [d, lx - w / 2, lz, -Math.PI / 2]] as const)
      f.wall(ww, h, x, Y0 + y + h / 2, z, stone, ctx.solid, yaw, ww / 5, h / 5);
  };
  const pane = (m: THREE.Material, w: number, h: number, lx: number, y: number, lz: number, yaw = 0) => {
    f.wall(w, h, lx, Y0 + y, lz, m, ctx.solid, yaw);
  };
  // The middle: two storeys, with rooms up in the roof.
  const D = 13;
  const back = -D / 2 - 1.6;
  block(26, 8.6, D, 0, 0, back);
  f.box(26.7, 0.35, D + 0.7, 0, Y0 + 8.7, back, trim);
  f.box(26.4, 0.22, D + 0.4, 0, Y0 + 4.5, back, trim);
  f.add(hip(26, D, 5.2), roof, 0, Y0 + 8.85, back);
  // The wings, lower and set back, and the pavilion at the end of each.
  for (const s of [-1, 1]) {
    block(12, 6.4, 10, s * 19, 0, back - 0.6);
    f.box(12.2, 0.3, 10.6, s * 19, Y0 + 6.5, back - 0.6, trim);
    f.add(hip(12, 10, 3.6), roof, s * 19, Y0 + 6.62, back - 0.6);
    block(7, 7.4, 13.4, s * 28, 0, back + 0.4);
    f.box(7.6, 0.32, 14, s * 28, Y0 + 7.5, back + 0.4, trim);
    f.add(hip(13.4, 7, 3.4), roof, s * 28, Y0 + 7.64, back + 0.4, ctx.solid, Math.PI / 2);
    f.solid(s * 19 - 6, s * 19 + 6, back - 5.6, back + 4.4);
    f.solid(s * 28 - 3.5, s * 28 + 3.5, back - 6.3, back + 7.1);
    const wz = back - 0.6 + 5.03;
    for (const k of [-3.6, 0, 3.6]) {
      pane(fan, 1.7, 3.1, s * 19 + k, 2.2, wz);
      pane(win, 1.3, 1.5, s * 19 + k, 5.4, wz);
    }
    const pz = back + 0.4 + 6.73;
    pane(fan, 2.6, 4, s * 28, 2.6, pz);
    pane(win, 1.4, 1.5, s * 28, 6.3, pz);
    for (const k of [-4, 0, 4]) pane(fan, 1.7, 3.1, s * 31.53, 2.2, back + 0.4 + k, (s * Math.PI) / 2);
    for (const k of [-9.4, 9.4]) pane(win, 1.5, 2.1, s * Math.abs(k), 6.7, back + D / 2 + 0.03);
    // Chimneys.
    block(1.5, 5.4, 1.1, s * 10.5, 8.4, back - 1.4);
    f.box(1.8, 0.24, 1.4, s * 10.5, Y0 + 13.8, back - 1.4, trim);
    // Dormers in the slope of the roof.
    for (const k of [0, 6.2]) {
      if (k === 0 && s > 0) continue;
      const lx = s * k;
      const z = back + D / 2 - 1.1;
      block(2, 1.9, 2.4, lx, 9.2, z - 1.1);
      pane(win, 1.2, 1.35, lx, 10.2, z + 0.12);
      f.add(hip(2, 2.4, 1), roof, lx, Y0 + 11.1, z - 1.1);
    }
    pane(fan, 1.7, 3.2, s * 9.4, 2.3, back + D / 2 + 0.03);
  }
  for (const k of [-3.9, 0, 3.9]) pane(win, 1.6, 2.1, k, 6.7, back + D / 2 + 0.03);
  f.solid(-13, 13, back - D / 2, back + D / 2);
  // The porch: three round arches of the same marble, a rail over them, and the doors behind.
  const arch = new THREE.Shape();
  arch.moveTo(-6.6, 0);
  arch.lineTo(-6.6, 4.5);
  arch.lineTo(6.6, 4.5);
  arch.lineTo(6.6, 0);
  arch.closePath();
  for (const c of [-4.1, 0, 4.1]) {
    const o = new THREE.Path();
    o.moveTo(c - 1.55, 0.03);
    o.lineTo(c - 1.55, 2.1);
    o.absarc(c, 2.1, 1.55, Math.PI, 0, true);
    o.lineTo(c + 1.55, 0.03);
    o.closePath();
    arch.holes.push(o);
  }
  const face = new THREE.ExtrudeGeometry(arch, { depth: 0.7, bevelEnabled: false, curveSegments: 20 });
  const u = face.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 5, u.getY(i) / 5);
  f.add(face, stone, 0, Y0, 1.2);
  f.box(13.6, 0.3, 4, 0, Y0 + 4.62, 0.1, trim);
  for (const s of [-1, 1]) f.box(0.7, 4.5, 3, s * 6.25, Y0 + 2.25, -0.1, stone);
  for (let k = -6.4; k <= 6.41; k += 0.64) f.box(0.16, 0.7, 0.16, k, Y0 + 5.1, 1.75, trim);
  f.box(13.4, 0.14, 0.3, 0, Y0 + 5.5, 1.75, trim);
  for (const k of [-5.9, -2.05, 2.05, 5.9]) f.solid(k - 0.5, k + 0.5, 1.2, 1.9);
  for (const s of [-1, 1]) f.solid(s * 6.25 - 0.35, s * 6.25 + 0.35, -1.6, 1.9);
  pane(door, 2.6, 3.7, 0, 1.95, back + D / 2 + 0.05);
  for (const s of [-1, 1]) pane(fan, 1.7, 3.2, s * 4.1, 2.3, back + D / 2 + 0.05);
  f.box(1.1, 0.5, 0.5, 0, Y0 + 3.7, 0, emissiveMat(ctx, 0xffd9a0, 0.6, 2.2));
  f.lamp(0, Y0 + 3.4, 0.4, 0xffd9a0);
  f.flat(12, 8, 0, Y0 + 0.03, 3, poolMat(ctx, 0xffc48a, 0.4), ctx.flat);
  f.flat(13, 3, 0, Y0 + 0.02, -0.1, std(0xd8c4be, 0.4));

  // Out front: the sign, clipped hedges, crape myrtles, old trees.
  const name = new Frame(ctx, G.cx - 12, 655, YAW.north);
  name.box(8, 1.7, 0.5, 0, Y0 + 0.95, 0, stone);
  name.box(8.4, 0.2, 0.8, 0, Y0 + 1.85, 0, trim);
  name.wall(7.4, 1.2, 0, Y0 + 0.98, 0.27, sign("PINK PALACE MANSION", "#4a1f28", "#f0dcd6", { w: 1024, h: 166, sub: "MUSEUM OF SCIENCE & HISTORY" }), ctx.flat);
  name.solid(-4, 4, -0.3, 0.3);
  for (const s of [-1, 1]) {
    hedge(ctx, G.cx + s * 19, 700, 11, 0);
    hedge(ctx, G.cx + s * 8.2, 668, 28, Math.PI / 2);
    for (const z of [660, 674]) globeLamp(ctx, G.cx + s * 6.9, z, Y0);
    for (const [x, z] of [[24, 660], [38, 672], [20, 678], [50, 656], [54, 682], [55, 712], [50, 728], [60, 700]] as const) tree(ctx, G.cx + s * x, z, 1.15 + (x % 7) * 0.05, Y0);
    for (const x of [12, 16.5]) myrtle(ctx, G.cx + s * x, 684, 0.6, Y0);
    for (const x of [9, 11, 13, 24, 30]) bush(ctx, G.cx + s * x, 699.6, 0.8, Y0, "flowers");
    bench(ctx, G.cx + s * 14, 686.6, YAW.south);
    planter(ctx, G.cx + s * 3.4, 699.4, Y0, { tall: 1.3 });
  }
  for (const x of [-20, -7, 7, 20]) tree(ctx, G.cx + x, 730, 1, Y0);
  spots.palace = { x: PALACE_DOOR.x, z: PALACE_DOOR.z };
  for (const [x, z] of [[-3, 691], [4, 690], [-20, 691], [22, 691], [0, 664], [-38, 715], [38, 712], [12, 738]] as const) stops.push({ x: G.cx + x, z, fx: G.cx, fz: 704, act: "watch" });
}

/** A bed of roses: rows of low bushes in one colour, edged. */
function roses(ctx: BuildCtx, x: number, z: number, w: number, d: number, color: number, r: () => number, leaf: THREE.Material) {
  ctx.solid.box(w + 0.3, 0.16, d + 0.3, x, Y0 + 0.08, z, std(0xb0a090, 0.9));
  ctx.solid.box(w, 0.1, d, x, Y0 + 0.14, z, std(0x3a281c, 1));
  const bloom = std(color, 0.6);
  for (let i = 0; i < w - 0.4; i += 0.95)
    for (let j = 0; j < d - 0.4; j += 0.95) {
      const px = x - w / 2 + 0.6 + i;
      const pz = z - d / 2 + 0.6 + j;
      const s = 0.36 + r() * 0.1;
      ctx.solid.add(new THREE.IcosahedronGeometry(s, 1).scale(1, 0.95, 1), leaf, px, Y0 + 0.5, pz, r() * 6);
      for (let k = 0; k < 9; k++) {
        const a = r() * 6.28;
        const e = 0.25 + r() * 1.1;
        ctx.solid.add(new THREE.IcosahedronGeometry(0.13 + r() * 0.05, 0), bloom, px + Math.cos(a) * Math.cos(e) * s, Y0 + 0.5 + Math.sin(e) * s, pz + Math.sin(a) * Math.cos(e) * s);
      }
    }
  addSolid(ctx, x - w / 2, x + w / 2, z - d / 2, z + d / 2);
}

/** Water with its own slow shine. */
function pondMat() {
  return new THREE.MeshStandardMaterial({ color: 0x274a42, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.86 });
}

/** Stone lantern: foot, post, firebox, wide cap. */
function lantern(ctx: BuildCtx, x: number, z: number, k = 1) {
  const s = std(0x8f8d84, 0.95);
  ctx.solid.cyl(0.3 * k, 0.36 * k, 0.2 * k, x, Y0 + 0.1 * k, z, s, 6);
  ctx.solid.cyl(0.12 * k, 0.14 * k, 0.8 * k, x, Y0 + 0.6 * k, z, s, 8);
  ctx.solid.cyl(0.3 * k, 0.18 * k, 0.16 * k, x, Y0 + 1.06 * k, z, s, 6);
  ctx.solid.cyl(0.19 * k, 0.19 * k, 0.3 * k, x, Y0 + 1.28 * k, z, emissiveMat(ctx, 0xffc27a, 0.4, 2), 6);
  ctx.solid.add(new THREE.ConeGeometry(0.46 * k, 0.32 * k, 6), s, x, Y0 + 1.58 * k, z);
  ctx.solid.add(new THREE.SphereGeometry(0.07 * k, 8, 6), s, x, Y0 + 1.78 * k, z);
}

/** A pine trained into flat clouds. */
function cloudPine(ctx: BuildCtx, x: number, z: number, h: number, r: () => number) {
  const bark = std(0x5a4232, 1);
  const leaf = [std(0x2f5a34, 1), std(0x3a6a3c, 1)];
  const bend = (r() - 0.5) * 0.7;
  ctx.solid.add(new THREE.CylinderGeometry(0.09, 0.2, h, 7), bark, x, Y0 + h / 2, z, 0, 0, bend * 0.3);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + r();
    const y = h * (0.45 + i * 0.13);
    const o = 1.25 * (1 - i * 0.2);
    ctx.solid.add(new THREE.IcosahedronGeometry(0.95 - i * 0.11, 2).scale(1.35, 0.36, 1.1), leaf[i % 2]!, x + Math.cos(a) * o, Y0 + y, z + Math.sin(a) * o, a);
  }
  addSolid(ctx, x - 0.25, x + 0.25, z - 0.25, z + 0.25);
}

/** The Memphis Botanic Garden: roses, a water garden, and the Japanese garden with its red bridge. */
function garden(ctx: BuildCtx, group: THREE.Group, stops: FairStop[], spots: Parks["spots"]) {
  const G = GARDEN;
  const r = rng(1953);
  const pave = MAT.pavers(ctx.glow);
  ctx.ground.flat(G.maxX - G.minX, G.maxZ - G.minZ, (G.minX + G.maxX) / 2, Y0 + 0.004, (G.minZ + G.maxZ) / 2, MAT.grass(), 0, 8);
  const strip = (x0: number, x1: number, z0: number, z1: number, lift = 0.012) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + lift, (z0 + z1) / 2, pave, 0, 6);
  strip(G.cx - 3, G.cx + 3, 742, 811);
  strip(G.cx - 60, G.cx - 3, 795, 799);
  strip(G.cx + 3, G.cx + 60, 795, 799);
  strip(G.cx - 60, G.cx - 3, 748, 751);
  strip(G.cx + 3, G.cx + 60, 748, 751);

  // The way in: timber posts, a low roof, the name.
  const wood = std(0x7a5838, 0.85);
  const f = new Frame(ctx, G.cx, 744, YAW.north);
  for (const s of [-1, 1]) {
    for (const z of [-1.3, 1.3]) f.box(0.36, 3.7, 0.36, s * 4.6, Y0 + 1.85, z, wood);
    f.box(1.1, 1, 3.4, s * 4.6, Y0 + 0.5, 0, MAT.brick("#8a6a58", 11));
    f.solid(s * 4.6 - 0.6, s * 4.6 + 0.6, -1.7, 1.7);
    hedge(ctx, G.cx + s * 35, 744, 58, 0, Y0, "hedge", 1.1);
    addSolid(ctx, G.cx + s * 35 - 29, G.cx + s * 35 + 29, 743.6, 744.4);
  }
  for (const z of [-1.3, 1.3]) f.box(11, 0.4, 0.3, 0, Y0 + 3.7, z, wood);
  f.add(hip(10.4, 3.4, 1.3, 0.6), std(0x4a5a44, 0.9), 0, Y0 + 3.9, 0);
  f.wall(7.6, 0.95, 0, Y0 + 3.05, 1.5, sign("MEMPHIS BOTANIC GARDEN", "#f4f7e8", "#2c5a34", { w: 1024, h: 128 }), ctx.flat);
  f.box(7.8, 1.1, 0.1, 0, Y0 + 3.05, 1.42, std(0x24482a, 0.8));

  // ---- The roses: beds round a sundial, a pergola behind.
  const leaf = std(0x3c6b32, 1);
  const RX = G.cx - 32;
  const RZ = 772;
  const COL = [0xc0203a, 0xf2a0b8, 0xf6e27a, 0xf7f0e6, 0xe8663a, 0xd13a80];
  let n = 0;
  for (const dx of [-19, -9.5, 9.5, 19]) for (const dz of [-14.5, 14.5]) roses(ctx, RX + dx, RZ + dz, 6.4, 4.4, COL[n++ % 6]!, r, leaf);
  for (const [dx, dz] of [[-15, 0], [15, 0]] as const) roses(ctx, RX + dx, RZ + dz, 7, 11, COL[n++ % 6]!, r, leaf);
  ctx.ground.add(new THREE.CircleGeometry(8.2, 40).rotateX(-Math.PI / 2), pave, RX, Y0 + 0.014, RZ);
  strip(RX + 4, G.cx - 3, RZ - 1.6, RZ + 1.6, 0.013);
  const stone = std(0xc9c2b4, 0.9);
  ctx.solid.cyl(0.9, 1.1, 0.3, RX, Y0 + 0.15, RZ, stone, 20);
  ctx.solid.cyl(0.22, 0.34, 1, RX, Y0 + 0.75, RZ, stone, 12);
  ctx.solid.cyl(0.55, 0.45, 0.12, RX, Y0 + 1.3, RZ, stone, 20);
  ctx.solid.add(new THREE.ConeGeometry(0.05, 0.6, 4), MAT.gold(), RX, Y0 + 1.6, RZ, 0, 0.6);
  addSolid(ctx, RX - 0.8, RX + 0.8, RZ - 0.8, RZ + 0.8);
  for (const a of [0.8, 2.35, 3.9, 5.5]) bench(ctx, RX + Math.sin(a) * 7, RZ + Math.cos(a) * 7, a + Math.PI, Y0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = RX - 6 + i * 4;
      ctx.solid.box(0.3, 2.8, 0.3, x, Y0 + 1.4, RZ - 14.5 + s * 1.7, MAT.white());
      addSolid(ctx, x - 0.15, x + 0.15, RZ - 14.5 + s * 1.7 - 0.15, RZ - 14.5 + s * 1.7 + 0.15);
      for (let k = 0; k < 5; k++) ctx.solid.add(new THREE.IcosahedronGeometry(0.28, 0), k % 3 ? leaf : std(COL[k % 6]!, 0.7), x + (r() - 0.5) * 0.4, Y0 + 1.3 + k * 0.4, RZ - 14.5 + s * 1.7 + (r() - 0.5) * 0.4);
    }
    ctx.solid.box(12.8, 0.2, 0.2, RX, Y0 + 2.85, RZ - 14.5 + s * 1.7, MAT.white());
  }
  for (let x = -6; x <= 6; x += 0.8) ctx.solid.box(0.12, 0.16, 4.4, RX + x, Y0 + 3, RZ - 14.5, MAT.white());

  // ---- The water garden: a round basin with lilies and a jet, and beds of colour.
  const WX = G.cx + 32;
  const WZ = 772;
  const water = pondMat();
  ctx.ground.add(new THREE.CircleGeometry(13, 48).rotateX(-Math.PI / 2), pave, WX, Y0 + 0.014, WZ);
  strip(G.cx + 3, WX - 6, WZ - 1.6, WZ + 1.6, 0.013);
  ctx.solid.add(new THREE.TorusGeometry(7.6, 0.42, 8, 48).rotateX(Math.PI / 2).scale(1, 1.2, 1), stone, WX, Y0 + 0.3, WZ);
  const basin = new THREE.Mesh(new THREE.CircleGeometry(7.4, 48).rotateX(-Math.PI / 2), water);
  basin.position.set(WX, Y0 + 0.5, WZ);
  group.add(basin);
  for (const h of [-7.4, -5.2, -2.6, 0, 2.6, 5.2]) {
    const w = Math.sqrt(Math.max(0, 7.9 * 7.9 - (h + 1.2) * (h + 1.2)));
    addSolid(ctx, WX - w, WX + w, WZ + h, WZ + h + 2.6);
  }
  const pad = std(0x4f8a3e, 0.8);
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28;
    const d = 3 + r() * 3.8;
    ctx.solid.add(new THREE.CircleGeometry(0.34 + r() * 0.2, 12, 0.3, 5.7).rotateX(-Math.PI / 2), pad, WX + Math.cos(a) * d, Y0 + 0.52 + r() * 0.01, WZ + Math.sin(a) * d, r() * 6);
    if (i % 3 === 0) for (let k = 0; k < 6; k++) ctx.solid.add(new THREE.ConeGeometry(0.07, 0.26, 4).rotateX(0.7).translate(0, 0.1, 0.1), std(i % 2 ? 0xf6c6d8 : 0xfdf6f0, 0.6), WX + Math.cos(a) * d, Y0 + 0.55, WZ + Math.sin(a) * d, k * 1.05);
  }
  ctx.solid.cyl(1.1, 0.5, 0.5, WX, Y0 + 1.5, WZ, stone, 20);
  ctx.solid.cyl(0.3, 0.45, 1.1, WX, Y0 + 0.9, WZ, stone, 12);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) > 0.93) continue;
    const x = WX + Math.cos(a) * 16.4;
    const z = WZ + Math.sin(a) * 15.4;
    if (z < 754) continue;
    for (let k = 0; k < 5; k++) bush(ctx, x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, 0.55 + r() * 0.3, Y0, k % 2 ? "flowers" : "fern");
  }
  for (const a of [0.7, 2.4, 3.9, 5.6]) bench(ctx, WX + Math.sin(a) * 11.4, WZ + Math.cos(a) * 11.4, a + Math.PI, Y0);

  // ---- Seijaku-en: the pond pinched in the middle, the red drum bridge over the waist of it.
  const P = G.pond;
  const lobes = [{ x: P.x - 24, rx: 23, rz: 13 }, { x: P.x + 24, rx: 23, rz: 13 }, { x: P.x, rx: 9, rz: 5.2 }];
  const inPond = (x: number, z: number, grow = 0) => lobes.some((l) => ((x - l.x) / (l.rx + grow)) ** 2 + ((z - P.z) / (l.rz + grow)) ** 2 < 1);
  const bed = std(0x1f3a34, 1);
  for (const l of lobes) {
    ctx.ground.add(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(l.rx + 0.5, 1, l.rz + 0.5), bed, l.x, Y0 + 0.016, P.z);
  }
  const shape = lobes.map((l) => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(l.rx, 1, l.rz).translate(l.x, 0, P.z));
  shape.forEach((g, i) => {
    const w = new THREE.Mesh(g, water);
    w.position.y = Y0 + 0.05 + i * 0.002;
    w.renderOrder = 1;
    group.add(w);
  });
  // Rocks round the edge, and walls to keep his shoes dry.
  const rock = [std(0x7d7a72, 0.95), std(0x8f8a80, 0.95), std(0x686860, 0.95)];
  for (const l of lobes)
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + r() * 0.05;
      const x = l.x + Math.cos(a) * (l.rx + 0.2);
      const z = P.z + Math.sin(a) * (l.rz + 0.2);
      if (inPond(x, z, -0.6) || Math.abs(x - P.x) < 1.9) continue;
      const s = 0.45 + r() * 0.5;
      ctx.solid.add(new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.7, 1), rock[i % 3]!, x, Y0 + s * 0.15, z, r() * 6);
    }
  for (let z = P.z - 13; z < P.z + 13; z += 2) {
    let x0 = NaN;
    for (let x = P.x - 49; x <= P.x + 49.5; x += 0.5) {
      const wet = inPond(x, z + 1, 0.3) && Math.abs(x - P.x) > 1.45;
      if (wet && Number.isNaN(x0)) x0 = x;
      if (!wet && !Number.isNaN(x0)) {
        addSolid(ctx, x0, x, z, z + 2);
        x0 = NaN;
      }
    }
  }
  // The bridge: a half-moon of red, walkable over the top.
  const red = std(0xc62a1c, 0.45);
  const plank = std(0x8a2a1c, 0.7);
  const half = 6.4;
  const rise = 2.1;
  const at = (t: number) => ({ z: P.z + t * half, y: rise * Math.sqrt(Math.max(0, 1 - t * t * 0.985)) });
  const N = 34;
  for (let i = 0; i < N; i++) {
    const a = at(-1 + (2 * i) / N);
    const b = at(-1 + (2 * (i + 1)) / N);
    const len = Math.hypot(b.z - a.z, b.y - a.y);
    const mid = { z: (a.z + b.z) / 2, y: (a.y + b.y) / 2 };
    const pitch = -Math.atan2(b.y - a.y, b.z - a.z);
    ctx.solid.add(new THREE.BoxGeometry(2.5, 0.09, len + 0.02), i % 2 ? plank : red, P.x, Y0 + mid.y, mid.z, 0, pitch);
    for (const s of [-1, 1]) {
      ctx.solid.add(new THREE.BoxGeometry(0.16, 0.3, len + 0.05), red, P.x + s * 1.3, Y0 + mid.y - 0.06, mid.z, 0, pitch);
      ctx.solid.add(new THREE.BoxGeometry(0.1, 0.1, len + 0.05), red, P.x + s * 1.3, Y0 + mid.y + 0.95, mid.z, 0, pitch);
      ctx.solid.add(new THREE.BoxGeometry(0.06, 0.06, len + 0.05), red, P.x + s * 1.3, Y0 + mid.y + 0.55, mid.z, 0, pitch);
      if (i % 4 === 1) {
        ctx.solid.box(0.14, 1.12, 0.14, P.x + s * 1.3, Y0 + mid.y + 0.5, mid.z, red);
        ctx.solid.add(new THREE.SphereGeometry(0.1, 8, 6), MAT.gold(), P.x + s * 1.3, Y0 + mid.y + 1.12, mid.z);
      }
    }
    addGround({ minX: P.x - 1.25, maxX: P.x + 1.25, minZ: a.z, maxZ: b.z, y: Y0 + mid.y + 0.045 });
  }
  for (const s of [-1, 1]) addSolid(ctx, P.x + s * 1.5 - 0.12, P.x + s * 1.5 + 0.12, P.z - half, P.z + half);
  strip(G.cx - 1.6, G.cx + 1.6, P.z + half, 836);
  strip(G.cx - 50, G.cx + 50, 836, 839);
  // Raked gravel with three stones in it.
  const rake = new THREE.MeshStandardMaterial({
    roughness: 1,
    map: tex(512, 256, (g, w, h) => {
      g.fillStyle = "#cfc8ba";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#a49c8c";
      g.lineWidth = 2;
      for (let y = 6; y < h; y += 9) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      for (const [x, y, k] of [[130, 120, 6], [300, 80, 4], [390, 170, 7]] as const) {
        for (let i = k; i > 0; i--) {
          g.beginPath();
          g.ellipse(x, y, 14 + i * 9, 9 + i * 7, 0, 0, 7);
          g.fillStyle = "#cfc8ba";
          g.fill();
          g.stroke();
        }
      }
    }),
  });
  const GX = P.x + 42;
  const GZ = 805;
  ctx.ground.flat(16, 8, GX, Y0 + 0.02, GZ, rake);
  for (const [w, d, x, z] of [[16.4, 0.2, 0, -4.1], [16.4, 0.2, 0, 4.1], [0.2, 8, -8.1, 0], [0.2, 8, 8.1, 0]] as const) ctx.solid.box(w, 0.24, d, GX + x, Y0 + 0.1, GZ + z, std(0x5a4632, 0.9));
  for (const [x, z, s] of [[-3.9, -0.25, 0.8], [1.4, -1.5, 0.55], [4.2, 1.3, 0.95]] as const) {
    ctx.solid.add(new THREE.DodecahedronGeometry(s, 0).scale(1, 1.1, 0.8), rock[1]!, GX + x, Y0 + s * 0.5, GZ + z, x);
    addSolid(ctx, GX + x - 0.7, GX + x + 0.7, GZ + z - 0.6, GZ + z + 0.6);
  }
  lantern(ctx, P.x - 4, P.z - 8.2, 1.2);
  lantern(ctx, P.x + 4, P.z - 8.2);
  lantern(ctx, P.x + 5, P.z + 9.4, 1.1);
  lantern(ctx, P.x - 46, 806, 1.4);
  for (const [x, z, h] of [[-9, 805.5, 3.4], [10, 805, 3], [-22, 804, 4], [24, 803.5, 3.6], [-10, 831, 3.6], [11, 831.5, 4], [-34, 833, 3.2], [36, 833, 3.4], [-52, 818, 4], [53, 820, 4]] as const) cloudPine(ctx, P.x + x, z, h, r);
  // Bamboo along the back.
  const cane = std(0x7f9a4a, 0.7);
  const blade = std(0x9ab85a, 1);
  for (let i = 0; i < 120; i++) {
    const x = G.minX + 6 + r() * (G.maxX - G.minX - 12);
    const z = 843 + r() * 5;
    const h = 4 + r() * 2.6;
    ctx.solid.add(new THREE.CylinderGeometry(0.035, 0.045, h, 5), cane, x, Y0 + h / 2, z, 0, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08);
    for (let k = 0; k < 4; k++) ctx.solid.add(new THREE.ConeGeometry(0.34, 1.1, 4).scale(1, 1, 0.35), blade, x + (r() - 0.5) * 0.5, Y0 + h * (0.55 + k * 0.13), z + (r() - 0.5) * 0.5, r() * 6, 0, (r() - 0.5) * 1.6);
  }
  addSolid(ctx, G.minX, G.maxX, 842, 850);
  for (const s of [-1, 1]) {
    for (const z of [752, 764, 780, 792, 808, 826]) tree(ctx, G.cx + s * 61, z, 1.1, Y0);
    for (const z of [756, 784, 802]) globeLamp(ctx, G.cx + s * 4.2, z, Y0);
    trashCan(ctx, G.cx + s * 5.4, 752.5, Y0);
    bench(ctx, G.cx + s * 13, 801, YAW.south, Y0);
  }

  // The koi.
  const KOI = 22;
  const body = new THREE.SphereGeometry(0.5, 10, 8).scale(0.34, 0.3, 1);
  const fins = new THREE.ConeGeometry(0.28, 0.42, 4).scale(0.25, 1, 1).rotateX(Math.PI / 2).translate(0, 0, -0.58);
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  const fish = new THREE.InstancedMesh(body, skin, KOI);
  const tails = new THREE.InstancedMesh(fins, skin, KOI);
  fish.frustumCulled = tails.frustumCulled = false;
  const tone = [0xf0662a, 0xf7efe2, 0xe8a83a, 0xd8432a, 0xf5e8d8];
  const koi = Array.from({ length: KOI }, (_, i) => {
    const c = new THREE.Color(tone[i % 5]!);
    fish.setColorAt(i, c);
    tails.setColorAt(i, c);
    return { side: i % 2 ? 1 : -1, a: r() * 6.28, v: 0.1 + r() * 0.12, k: 0.35 + r() * 0.5, dir: i % 3 ? 1 : -1, s: 0.75 + r() * 0.5, x: 0, z: 0 };
  });
  group.add(fish, tails);
  let fed = 0;
  spots.koi = { x: P.x, z: P.z };
  spots.rake = { x: GX, z: GZ - 5.4 };
  spots.sundial = { x: RX + 1.9, z: RZ };
  for (const [x, z, fx, fz] of [[-3, 758, 0, 744], [-26, 768, -32, 772], [-38, 777, -47, 772], [22, 766, 32, 772], [40, 782, 32, 772], [-12, 803, -24, 822], [14, 803, 24, 822], [-14, 837.5, -24, 822], [18, 837.5, 24, 822], [40, 798, 42, 805]] as const) stops.push({ x: G.cx + x, z, fx: G.cx + fx, fz, act: "watch" });

  const o = new THREE.Object3D();
  return {
    feed: () => (fed = 9),
    tick(dt: number, time: number) {
      fed = Math.max(0, fed - dt);
      const pull = Math.min(1, fed / 2);
      koi.forEach((k, i) => {
        k.a += k.v * k.dir * dt * (1 + pull * 4);
        const l = lobes[k.side > 0 ? 1 : 0]!;
        const tx = l.x + Math.cos(k.a) * l.rx * k.k;
        const tz = P.z + Math.sin(k.a) * l.rz * k.k;
        // Feed on the water: they all come in under the bridge and boil.
        const bx = P.x + k.side * (2.2 + (i % 5) * 0.5) + Math.sin(time * 2 + i) * 0.4;
        const bz = P.z + Math.cos(time * 1.7 + i * 1.3) * 2.4;
        const x = tx + (bx - tx) * pull;
        const z = tz + (bz - tz) * pull;
        const dx = x - k.x;
        const dz = z - k.z;
        o.rotation.set(0, dx || dz ? Math.atan2(dx, dz) : 0, 0);
        k.x = x;
        k.z = z;
        o.position.set(x, Y0 + 0.055, z);
        o.scale.setScalar(k.s);
        o.updateMatrix();
        fish.setMatrixAt(i, o.matrix);
        o.rotation.y += Math.sin(time * (6 + pull * 8) + i) * 0.35;
        o.updateMatrix();
        tails.setMatrixAt(i, o.matrix);
      });
      fish.instanceMatrix.needsUpdate = tails.instanceMatrix.needsUpdate = true;
      water.color.setHSL(0.45, 0.31, 0.21 + Math.sin(time * 0.6) * 0.012);
    },
  };
}

/** The Overton Park Shell: half-rounds stepping back into a half dome, over a stage, with a lawn in front. */
export function buildShell(ctx: BuildCtx, L: Rect) {
  const S = SHELL;
  ownLawn(ctx, L);
  const pave = MAT.lotConcrete(ctx.glow);
  const strip = (x0: number, x1: number, z0: number, z1: number) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + 0.012, (z0 + z1) / 2, pave, 0, 6);
  strip(S.cx - 2, S.cx + 2, L.minZ, S.stageZ - 10);
  strip(L.minX, L.maxX, S.stageZ - 10, S.stageZ - 0.2);
  const cream = std(0xe6d9bd, 0.85);
  const tan = std(0xcdb88e, 0.85);
  const front = S.stageZ;
  const W = S.w;
  // The stage.
  ctx.solid.box(W + 5, S.top, 11, S.cx, S.top / 2, front + 5.5, std(0xb7a684, 0.9));
  ctx.ground.flat(W + 4.6, 10.8, S.cx, S.top + 0.012, front + 5.5, MAT.wood(), 0, 4);
  addSolid(ctx, S.cx - W / 2 - 2.5, S.cx + W / 2 + 2.5, front, front + 11);
  // Five half-rounds, each a step smaller and a step further back.
  const R0 = W / 2 + 2.4;
  const RINGS = 5;
  for (let i = 0; i < RINGS; i++) {
    const out = R0 - i * 1.35;
    const inn = i === RINGS - 1 ? out - 0.7 : out - 1.35;
    const s = new THREE.Shape();
    s.moveTo(-out, 0);
    s.lineTo(-out, 1.6);
    s.absarc(0, 1.6, out, Math.PI, 0, true);
    s.lineTo(out, 0);
    s.lineTo(inn, 0);
    s.lineTo(inn, 1.6);
    s.absarc(0, 1.6, inn, 0, Math.PI, false);
    s.lineTo(-inn, 0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: false, curveSegments: 40 });
    ctx.solid.add(g, i % 2 ? tan : cream, S.cx, S.top, front + 0.4 + i * 1.7);
    // A line of light tucked behind the lip of each.
    ctx.flat.add(new THREE.TorusGeometry(inn + 0.05, 0.05, 6, 48, Math.PI), emissiveMat(ctx, [0xffb060, 0xff7a5a, 0xffc878, 0xff8a70, 0xffd8a0][i]!, 0.15, 2.4), S.cx, S.top + 1.6, front + 0.45 + i * 1.7);
  }
  // The half dome at the back.
  const r = R0 - (RINGS - 1) * 1.35 - 0.6;
  const dome = new THREE.SphereGeometry(r, 36, 18, 0, Math.PI, 0, Math.PI / 2).scale(1, 1, 0.55);
  const inside = new THREE.MeshStandardMaterial({ color: 0xf0e4c8, roughness: 0.85, side: THREE.DoubleSide });
  ctx.solid.add(dome, inside, S.cx, S.top + 1.6, front + 8.4);
  const drum = new THREE.CylinderGeometry(r, r, 1.6, 36, 1, true, -Math.PI / 2, Math.PI).scale(1, 1, 0.55);
  ctx.solid.add(drum, inside, S.cx, S.top + 0.8, front + 8.4);
  // Wings either side, with the name over the lawn.
  for (const s of [-1, 1]) {
    const x = S.cx + s * (W / 2 + 5.4);
    ctx.solid.box(5.6, 6.2, 5, x, 3.1, front + 4.4, tan);
    ctx.solid.box(5.9, 0.3, 5.3, x, 6.3, front + 4.4, cream);
    ctx.solid.box(1.4, 2.4, 0.08, x, 1.3, front + 1.88, MAT.darkWood());
    addSolid(ctx, x - 2.8, x + 2.8, front + 1.9, front + 6.9);
    // The PA, flown on a mast.
    ctx.solid.box(0.16, 7.6, 0.16, S.cx + s * (W / 2 + 1.6), 3.8, front - 0.9, MAT.steel());
    for (let k = 0; k < 4; k++) ctx.solid.box(0.95, 0.55, 0.7, S.cx + s * (W / 2 + 1.6), 7.2 - k * 0.58, front - 1.1, MAT.black());
    addSolid(ctx, S.cx + s * (W / 2 + 1.6) - 0.5, S.cx + s * (W / 2 + 1.6) + 0.5, front - 1.5, front - 0.6);
    for (const z of [L.minZ + 6, L.minZ + 26, L.minZ + 46]) {
      tree(ctx, S.cx + s * 18.5, z, 1.25, Y0);
      globeLamp(ctx, S.cx + s * 2.9, z + 6, Y0);
    }
  }
  const title = sign("OVERTON PARK SHELL", "#5a2c18", "#efe2c4", { w: 1024, h: 100 });
  ctx.flat.wall(W, 0.95, S.cx, S.top - 0.62, front - 0.03, title, YAW.north);
  // Curved rows of concrete seats, with an aisle up the middle, then open lawn.
  const seat = std(0xb8b2a4, 0.9);
  for (let k = 0; k < 5; k++) {
    const R = 13 + k * 2.6;
    for (const s of [-1, 1]) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = s * (0.2 + (i / n) * 0.75);
        const x = S.cx + Math.sin(a) * R;
        const z = front + 2 - Math.cos(a) * R;
        if (Math.abs(x - S.cx) > 17.5) continue;
        ctx.solid.box(((0.75 / n) * R) * 0.97, 0.42, 0.55, x, Y0 + 0.21, z, seat, -a);
        addSolid(ctx, x - (0.36 / n) * R, x + (0.36 / n) * R, z - 0.35, z + 0.35);
      }
    }
  }
  // The gate on the street.
  const f = new Frame(ctx, S.cx, L.minZ + 0.8, YAW.north);
  for (const s of [-1, 1]) {
    f.box(1, 3, 1, s * 4, Y0 + 1.5, 0, MAT.brick("#a08a6a", 5));
    f.box(1.3, 0.2, 1.3, s * 4, Y0 + 3.05, 0, cream);
    f.solid(s * 4 - 0.5, s * 4 + 0.5, -0.5, 0.5);
  }
  f.box(8, 1, 0.18, 0, Y0 + 3.75, 0, tan);
  f.wall(7.8, 0.86, 0, Y0 + 3.75, 0.11, title, ctx.flat);
  for (const s of [-1, 1]) f.box(0.2, 0.6, 0.2, s * 3.7, Y0 + 3.2, 0, tan);
}

/** Shelby Farms: Hyde Lake and the trail round it, the bison range, the Wheel House and the visitor centre. */
export function buildShelby(ctx: BuildCtx, L: Rect) {
  const r = rng(1989);
  ownLawn(ctx, L);
  const trail = std(0xa79a86, 0.95);
  const H = HYDE;
  // The trail round the lake, with a line down it.
  const ring = (a: number, b: number, m: THREE.Material, y: number) => {
    const g = new THREE.RingGeometry(1, 1, 72, 1).rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = p.count / 2;
    for (let i = 0; i < p.count; i++) {
      const t = ((i % n) / (n - 1)) * Math.PI * 2;
      const k = i < n ? a : b;
      p.setXYZ(i, Math.cos(t) * (H.rx + k), 0, -Math.sin(t) * (H.rz + k));
    }
    g.computeVertexNormals();
    ctx.ground.add(g, m, H.x, y, H.z);
  };
  ring(2.4, 6.2, trail, Y0 + 0.014);
  ring(4.22, 4.38, std(0xf4d64a, 0.8), Y0 + 0.02);
  ring(-0.6, 1.1, std(0xb59f7c, 1), Y0 + 0.013);
  // The shore keeps him out of the water.
  for (let i = -6; i < 6; i++) {
    const z0 = (i / 6) * H.rz;
    const z1 = ((i + 1) / 6) * H.rz;
    const w = H.rx * Math.sqrt(Math.max(0, 1 - Math.min(z0 * z0, z1 * z1) / (H.rz * H.rz))) - 0.4;
    if (w > 0) addSolid(ctx, H.x - w, H.x + w, H.z + z0, H.z + z1);
  }
  const strip = (x0: number, x1: number, z0: number, z1: number) => ctx.ground.flat(x1 - x0, z1 - z0, (x0 + x1) / 2, Y0 + 0.012, (z0 + z1) / 2, trail, 0, 6);
  strip(L.minX, L.maxX, L.minZ + 37, L.minZ + 41.6);
  strip(SHELBY.cx - 2, SHELBY.cx + 2, L.minZ + 41.6, H.z - H.rz - 2.6);

  // ---- The bison range along the river side: post and rail all round.
  const post = std(0x6f5a42, 0.95);
  const B = SHELBY.range;
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 3);
    for (let i = 0; i <= n; i++) ctx.solid.box(0.18, 1.5, 0.18, x0 + ((x1 - x0) * i) / n, Y0 + 0.75, z0 + ((z1 - z0) * i) / n, post);
    for (const y of [0.45, 0.9, 1.35]) ctx.solid.box(Math.abs(x1 - x0) + 0.1, 0.12, Math.abs(z1 - z0) + 0.1, (x0 + x1) / 2, Y0 + y, (z0 + z1) / 2, post);
  };
  rail(B.minX, B.minZ, B.maxX, B.minZ);
  rail(B.minX, B.maxZ, B.maxX, B.maxZ);
  rail(B.minX, B.minZ, B.minX, B.maxZ);
  rail(B.maxX, B.minZ, B.maxX, B.maxZ);
  addSolid(ctx, B.minX, B.maxX, B.minZ, B.maxZ);
  const straw = std(0xb9a45c, 1);
  for (let i = 0; i < 130; i++) {
    const x = B.minX + 1.5 + r() * (B.maxX - B.minX - 3);
    const z = B.minZ + 1.5 + r() * (B.maxZ - B.minZ - 3);
    for (let k = 0; k < 3; k++) ctx.solid.add(new THREE.ConeGeometry(0.09, 0.4 + r() * 0.35, 4), straw, x + (r() - 0.5) * 0.4, Y0 + 0.2, z + (r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4);
  }
  ctx.solid.add(new THREE.CylinderGeometry(3, 2.7, 0.34, 24), std(0x5e5648, 1), B.minX + 14, Y0 + 0.02, B.minZ + 8);
  ctx.solid.add(new THREE.CylinderGeometry(2.6, 2.6, 0.02, 24), std(0x3a6a80, 0.15, 0.3), B.minX + 14, Y0 + 0.2, B.minZ + 8);
  for (const [x, z] of [[8, 25], [78, 9], [84, 27]] as const) tree(ctx, B.minX + x, B.minZ + z, 1.3, Y0);

  // ---- The visitor centre: long, low, glass under a wide timber roof.
  const vf = new Frame(ctx, L.minX + 27, L.maxZ - 8.5, YAW.north);
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a3c46, roughness: 0.1, metalness: 0.5, emissive: 0xffc98a, emissiveIntensity: 0.03 });
  ctx.glow.emissive(glass, 0.03, 0.55);
  const cedar = std(0x9a6a40, 0.8);
  vf.box(30, 3.9, 9, 0, Y0 + 1.95, -1, glass);
  for (let k = -15; k <= 15; k += 2.5) vf.box(0.16, 4, 9.2, k, Y0 + 2, -1, cedar);
  vf.box(6, 4.1, 9.3, -12, Y0 + 2.05, -1, MAT.brick("#7a6a58", 8));
  const lid = new THREE.BoxGeometry(35, 0.35, 14.5);
  vf.add(lid, std(0xe4e2dc, 0.7), 0, Y0 + 4.7, 0.6, ctx.solid, 0, 0.055);
  vf.box(35, 0.08, 14.2, 0, Y0 + 4.42, 0.6, cedar);
  for (const k of [-15, -7.5, 0, 7.5, 15]) vf.box(0.22, 4.3, 0.22, k, Y0 + 2.15, 6.6, cedar);
  vf.solid(-15, 15, -5.6, 3.6);
  vf.wall(9, 0.8, 5, Y0 + 3.35, 3.62, sign("SHELBY FARMS PARK", "#ffffff", "#2f5a34", { w: 1024, h: 92 }), ctx.flat);
  strip(L.minX + 10, L.minX + 44, L.maxZ - 12, L.maxZ - 0.2);

  // ---- The Wheel House: bikes out on the rack.
  const w = SHELBY.wheel;
  const hf = new Frame(ctx, w.x, w.z, YAW.north);
  hf.box(9, 3.4, 5, 0, Y0 + 1.7, -2.5, std(0x3c7a52, 0.8));
  hf.add(hip(9, 5, 1.7, 0.7), std(0xd8d4c8, 0.7), 0, Y0 + 3.4, -2.5);
  hf.box(6, 2.4, 0.1, 0, Y0 + 1.3, 0.02, MAT.black());
  hf.box(6.2, 0.1, 0.7, 0, Y0 + 1.02, 0.3, cedar);
  hf.wall(8, 0.8, 0, Y0 + 3, 0.06, sign("HYDE LAKE WHEEL HOUSE", "#ffffff", "#234a34", { w: 1024, h: 102 }), ctx.flat);
  hf.solid(-4.5, 4.5, -5, 0.6);
  for (const y of [0.4, 0.75]) hf.box(7, 0.06, 0.06, 0, Y0 + y, 3.2, MAT.chrome());
  for (const k of [-3.5, 0, 3.5]) hf.box(0.07, 0.8, 0.07, k, Y0 + 0.4, 3.2, MAT.chrome());

  // The boathouse dock, and kayaks on it.
  const dx = H.x + 6;
  const dz = H.z + H.rz;
  ctx.solid.box(3, 0.2, 9, dx, Y0 + 0.16, dz - 3.4, MAT.wood());
  for (const [k, c] of [[-3.6, 0xe0502a], [3.4, 0xf0c02a], [5.2, 0x2a8ad0]] as const) {
    ctx.solid.add(new THREE.SphereGeometry(1, 14, 8).scale(0.36, 0.2, 1.7), std(c, 0.4), dx + k, Y0 + 0.14, dz - 4.5 + (k % 2), k * 0.2);
    ctx.solid.add(new THREE.SphereGeometry(1, 10, 6).scale(0.2, 0.06, 0.42), MAT.black(), dx + k, Y0 + 0.31, dz - 4.6 + (k % 2), k * 0.2);
  }
  for (const [x, z] of [[4, 46], [93, 46], [4, 62], [94, 64], [3, 84], [94, 88], [4, 106], [93, 112], [60, 142], [72, 146], [95, 128], [4, 124]] as const) tree(ctx, L.minX + x, L.minZ + z, 1.2 + r() * 0.3, Y0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    bench(ctx, H.x + Math.cos(a) * (H.rx + 8), H.z + Math.sin(a) * (H.rz + 8), Math.atan2(-Math.cos(a), -Math.sin(a)), Y0);
  }
  for (const x of [20, 48, 76]) globeLamp(ctx, L.minX + x, L.minZ + 43, Y0);
}

/** The palace grounds and the garden, and everything in the four parks that moves. */
export function buildParks(ctx: BuildCtx): Parks {
  const group = new THREE.Group();
  const stops: FairStop[] = [];
  const spots: Parks["spots"] = {};
  palace(ctx, stops, spots);
  const g = garden(ctx, group, stops, spots);

  // ---- Hyde Lake.
  const H = HYDE;
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2).scale(H.rx, 1, H.rz), new THREE.MeshStandardMaterial({ color: 0x3f7690, roughness: 0.14, metalness: 0.3 }));
  lake.position.set(H.x, Y0 + 0.022, H.z);
  lake.receiveShadow = true;
  group.add(lake);
  const B = SHELBY.range;
  const r = rng(45);
  const herdList: Beast[] = Array.from({ length: 13 }, (_, i) => {
    const x = B.minX + 12 + r() * (B.maxX - B.minX - 24);
    const z = B.minZ + 9 + r() * (B.maxZ - B.minZ - 17);
    return beast("bison", x, z, 5 + r() * 2.5, { y: Y0, size: i % 4 === 3 ? 0.62 : 0.92 + r() * 0.16, heading: r() * 6 });
  });
  const herd = new Herd(herdList);
  group.add(herd.group);
  // Gates for the lap: hoops of flags across the trail.
  const GATES = 6;
  const gates: Spot[] = [];
  const lamps: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < GATES; i++) {
    const a = -Math.PI / 2 + (i / GATES) * Math.PI * 2;
    const x = H.x + Math.cos(a) * (H.rx + 4.3);
    const z = H.z + Math.sin(a) * (H.rz + 4.3);
    gates.push({ x, z });
    const m = new THREE.MeshBasicMaterial({ color: 0x5a6a5a, toneMapped: false });
    lamps.push(m);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 8, 28, Math.PI), m);
    hoop.position.set(x, Y0 + 0.9, z);
    // Square across the way he is going.
    hoop.rotation.y = Math.atan2(-Math.sin(a) * H.rx, Math.cos(a) * H.rz);
    group.add(hoop);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1, 0.16), m);
      leg.position.set(x + Math.cos(hoop.rotation.y) * s * 2.3, Y0 + 0.45, z - Math.sin(hoop.rotation.y) * s * 2.3);
      group.add(leg);
    }
  }
  spots.wheel = { x: SHELBY.wheel.x, z: SHELBY.wheel.z - 2 };
  spots.stage = { x: SHELL.cx, z: SHELL.stageZ - 1.6 };
  for (const [x, z] of [[-30, 0.5], [-14, 0.2], [12, 0.6], [28, 0.1]] as const) stops.push({ x: SHELBY.cx + x, z: SHELBY.minZ + 39 + z, fx: SHELBY.cx + x, fz: B.maxZ - 8, act: "watch" });
  for (const a of [0.4, 1.9, 2.8, 3.9, 5.2]) stops.push({ x: H.x + Math.cos(a) * (H.rx + 7), z: H.z + Math.sin(a) * (H.rz + 7), fx: H.x, fz: H.z, act: "watch" });

  // The Shell's own lights: three beams from the lip.
  const beams = [-1, 0, 1].map((s) => {
    const cone = new THREE.ConeGeometry(2, 9, 20, 1, true).translate(0, -4.5, 0);
    const b = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: [0xff5a8a, 0xffd06a, 0x5ac8ff][s + 1]!, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    b.position.set(SHELL.cx + s * 5, SHELL.top + 9, SHELL.stageZ + 1.5);
    b.renderOrder = 4;
    group.add(b);
    return b;
  });
  let show = false;
  let lit = -1;
  return {
    group,
    spots,
    stops,
    gates,
    feedKoi: () => void g.feed(),
    lightGate: (i) => (lit = i),
    showLights: (on) => (show = on),
    update(dt, time, eye, night) {
      if (near(eye, GARDEN, 120)) g.tick(dt, time);
      herd.update(dt, time, eye);
      lamps.forEach((m, i) => m.color.setHex(i === lit ? 0x39ff14 : lit >= 0 ? 0x3a4a3a : 0xf0c040).multiplyScalar(i === lit ? 1.1 + Math.sin(time * 7) * 0.4 : 0.8));
      beams.forEach((b, i) => {
        (b.material as THREE.MeshBasicMaterial).opacity = (show ? 0.12 : 0.045) * (0.25 + night * 0.75);
        b.rotation.set(0.12, 0, Math.sin(time * (show ? 1.4 : 0.3) + i * 2) * 0.3);
      });
    },
  };
}
