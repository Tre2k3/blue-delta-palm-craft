import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Hoop } from "../core/types";
import { rng } from "../core/util";
import { groundPatch } from "../gfx/mirror";
import { leafMat, shrub } from "../gfx/foliage";
import { photo } from "../gfx/photo";
import { cropTex, glyphCells, paintMat, tex } from "../gfx/tex";
import { bleachers, buildHq, dressPlaza, floodlight, scoreboard, type Scoreboard } from "./boards";
import { addGround } from "./ground";
import { lotSurface } from "./buildings";
import {
  MAT,
  Frame,
  YAW,
  addSolid,
  bench,
  bush,
  crownMat,
  emissiveMat,
  globeLamp,
  mural,
  neon,
  painted,
  poolMat,
  sign,
  std,
  tiledBox,
  tree,
  type BuildCtx,
} from "./kit";
import {
  BAIT_SHOP,
  COURT,
  CURB,
  LANDING,
  PIER,
  PLAZA,
  RACE_MEET,
  RIVER_Z,
  ROAD_HALF,
  STREETS_Z,
  TRUCKS,
  WORLD,
  rect,
} from "./map";
import { FOOD, FOOD_TRUCKS, type Truck, type TruckId } from "../play/goods";

const Y0 = CURB;

export type Riverfront = {
  hoops: Hoop[];
  nets: THREE.Mesh[];
  rims: THREE.Mesh[];
  hqDoor: { x: number; z: number };
  baitCounter: { x: number; z: number };
  trucks: TruckLot;
  castSpots: { x: number; z: number }[];
  /** The scoreboard at the 901 Court. */
  score: Scoreboard;
  ogSpot: { x: number; z: number };
  /** Where Court OG stands, behind his table. */
  ogStand: { x: number; z: number };
  uncStand: { x: number; z: number; heading: number };
};

/** Solid block lettering, readable from across the plaza. */
export function blockText(
  ctx: BuildCtx,
  text: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  cell: number,
  mat: THREE.Material,
  depth = 0.6,
) {
  const f = new Frame(ctx, x, z, yaw);
  const adv = cell * 6.2;
  const total = adv * text.length - cell * 1.2;
  [...text].forEach((ch, i) => {
    for (const [cx, cy] of glyphCells(ch)) {
      f.box(
        cell,
        cell,
        depth,
        -total / 2 + i * adv + cx * cell + cell / 2,
        y + cy * cell + cell / 2,
        0,
        mat,
      );
    }
  });
  return total;
}

export function buildRiverfront(ctx: BuildCtx): Riverfront {
  const north = STREETS_Z[0] - ROAD_HALF;
  const inner = north - 3.5;

  // Surfaces. The promenade and the HQ plaza are the dark wet stone from the concept art.
  // The walk runs the whole riverfront, from Tom Lee Park in the south to the Pyramid in the north.
  const W0 = WORLD.minX - 30;
  const W1 = WORLD.maxX + 14;
  lotSurface(ctx, rect(W0, W1, RIVER_Z, RIVER_Z + 6), "pavers");
  lotSurface(ctx, rect(PLAZA.minX, PLAZA.maxX, RIVER_Z + 6, north), "plaza");
  lotSurface(ctx, rect(W0, -112, RIVER_Z + 6, inner), "grass");
  lotSurface(ctx, rect(-112, -70, RIVER_Z + 6, inner), "concrete");
  lotSurface(ctx, rect(-70, PLAZA.minX, RIVER_Z + 6, inner), "grass");
  lotSurface(ctx, rect(PLAZA.maxX, 50, RIVER_Z + 6, inner), "grass");
  lotSurface(ctx, rect(50, 78, RIVER_Z + 6, inner), "concrete");
  lotSurface(ctx, rect(78, W1, RIVER_Z + 6, inner), "grass");

  // River wall and railing with a gap at the pier.
  ctx.solid.wall(
    W1 - W0,
    2.2,
    (W0 + W1) / 2,
    Y0 - 1.1,
    RIVER_Z,
    MAT.brick("#3a3632", 5),
    YAW.north,
    Math.round((W1 - W0) / 7.7),
    1,
  );
  riprap(ctx);
  const rail = MAT.black();
  const railZ = RIVER_Z + 0.5;
  const span = (a: number, b: number) => {
    ctx.solid.box(b - a, 0.09, 0.09, (a + b) / 2, Y0 + 1.08, railZ, rail);
    ctx.solid.box(b - a, 0.06, 0.06, (a + b) / 2, Y0 + 0.6, railZ, rail);
    for (let x = a; x <= b + 0.01; x += 2.4)
      ctx.solid.box(0.1, 1.1, 0.1, x, Y0 + 0.55, railZ, rail);
    addSolid(ctx, a, b, RIVER_Z - 0.4, railZ + 0.12);
  };
  span(WORLD.minX - 2, PIER.x - PIER.half);
  span(PIER.x + PIER.half, WORLD.maxX + 2);
  for (let x = WORLD.minX + 4; x <= WORLD.maxX - 4; x += 18) {
    if (Math.abs(x - PIER.x) < 6) continue;
    globeLamp(ctx, x, RIVER_Z + 1.5, Y0, 0xffd9a0, true);
    ctx.solid.cyl(0.24, 0.3, 0.9, x + 9, Y0 + 0.45, RIVER_Z + 1.2, MAT.black(), 8);
  }
  for (let x = -138; x <= 138; x += 36) {
    if (x > PLAZA.minX - 4 && x < PLAZA.maxX + 4) continue;
    bench(ctx, x, RIVER_Z + 4.6, YAW.north, Y0);
  }

  const hqDoor = buildHqExterior(ctx);
  const court = buildCourt(ctx);
  const pier = buildPier(ctx);
  const trucks = buildTrucks(ctx);
  buildMemphisSign(ctx);
  buildRaceGate(ctx);

  // Park planting.
  const r = ctx.rand;
  const groves: [number, number, number, number, number][] = [
    [-148, -116, -190, -152, 9],
    [-68, -44, -176, -152, 5],
    [36, 48, -190, -152, 4],
    [82, 150, -192, -168, 12],
    [124, 150, -166, -152, 4],
  ];
  for (const [x0, x1, z0, z1, n] of groves) {
    for (let i = 0; i < n; i++)
      tree(ctx, x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), 1 + r() * 0.5, Y0);
    for (let i = 0; i < n; i++)
      bush(ctx, x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), 0.9 + r() * 0.6, Y0);
  }

  return {
    ...court,
    hqDoor,
    baitCounter: pier.baitCounter,
    castSpots: pier.castSpots,
    uncStand: pier.uncStand,
    trucks,
  };
}

/** The boutique, and the plaza in front of it. */
function buildHqExterior(ctx: BuildCtx) {
  const door = buildHq(ctx);
  // Bollards along the plaza edge by the road.
  for (let x = PLAZA.minX + 3; x <= PLAZA.maxX - 3; x += 5.2) {
    ctx.solid.cyl(0.13, 0.16, 0.9, x, Y0 + 0.45, STREETS_Z[0] - ROAD_HALF - 0.8, MAT.black(), 10);
    ctx.solid.cyl(0.14, 0.14, 0.05, x, Y0 + 0.78, STREETS_Z[0] - ROAD_HALF - 0.8, emissiveMat(ctx, 0xffc27a, 0.5, 2.4), 10);
  }
  dressPlaza(ctx, (x, z, yaw) => bench(ctx, x, z, yaw, Y0));
  return door;
}

export function graffitiMat(
  ctx: BuildCtx,
  lines: string[],
  fills: [string, string],
  accent: string,
) {
  const map = tex(
    1024,
    320,
    (g, w, h) => {
      g.fillStyle = "#2a2622";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = `rgba(${90 + i * 9},${70 + i * 6},${48 + i * 4},0.5)`;
        g.fillRect((i * w) / 9 + 2, 0, w / 9 - 4, h);
      }
      for (let i = 0; i < 26; i++) {
        g.fillStyle = [accent, fills[0], "#ffffff", "#101010"][i % 4]!;
        g.globalAlpha = 0.5;
        g.beginPath();
        g.arc((i * 131) % w, (i * 71) % h, 3 + (i % 5) * 2.4, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      const size = lines.length > 1 ? 150 : 220;
      g.font = `italic 900 ${size}px Impact, "Arial Black", sans-serif`;
      lines.forEach((text, i) => {
        const y = lines.length > 1 ? h * (0.3 + i * 0.42) : h / 2;
        const x = w / 2 + (i ? 40 : -30);
        g.save();
        g.translate(x, y);
        g.rotate(-0.045);
        g.fillStyle = "#050505";
        g.fillText(text, 12, 12);
        g.lineWidth = 26;
        g.strokeStyle = "#070707";
        g.strokeText(text, 0, 0);
        g.lineWidth = 12;
        g.strokeStyle = accent;
        g.strokeText(text, 0, 0);
        const grad = g.createLinearGradient(0, -size / 2, 0, size / 2);
        grad.addColorStop(0, fills[0]);
        grad.addColorStop(1, fills[1]);
        g.fillStyle = grad;
        g.fillText(text, 0, 0);
        g.globalAlpha = 0.5;
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.rect(-w / 2, -size * 0.36, w, size * 0.1);
        g.save();
        g.clip();
        g.fillText(text, 0, 0);
        g.restore();
        g.globalAlpha = 1;
        g.restore();
      });
    },
    { repeat: false },
  );
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.1,
  });
  ctx.glow.emissive(mat, 0.1, 0.5);
  return mat;
}

export function chainMat() {
  const map = tex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(190,196,204,0.9)";
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, h);
    g.moveTo(w, 0);
    g.lineTo(0, h);
    g.stroke();
  });
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.5,
    metalness: 0.6,
  });
}

/** Two hoops facing down a full court (or the north one alone, on a half court): poles, boards, rims and nets. */
export function buildHoops(
  ctx: BuildCtx,
  court: { cx: number; cz: number; halfL: number; rimY: number; rimIn: number },
  title: string,
  sub: string,
  ends: readonly (1 | -1)[] = [-1, 1],
) {
  const { cx, cz, halfL, rimY, rimIn } = court;
  const hoops: Hoop[] = [];
  const nets: THREE.Mesh[] = [];
  const rims: THREE.Mesh[] = [];
  const orange = new THREE.MeshStandardMaterial({
    color: 0xff5a1e,
    emissive: 0xff3a00,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.5,
  });
  const board = new THREE.MeshStandardMaterial({
    map: tex(
      256,
      160,
      (g, w, h) => {
        // Clear glass in a steel frame, the square painted white, the court's name across the top.
        g.clearRect(0, 0, w, h);
        g.fillStyle = "rgba(190,214,236,0.2)";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "rgba(255,255,255,0.12)";
        g.beginPath();
        g.moveTo(30, h);
        g.lineTo(96, 0);
        g.lineTo(140, 0);
        g.lineTo(74, h);
        g.fill();
        g.strokeStyle = "#e9edf2";
        g.lineWidth = 9;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.lineWidth = 6;
        g.strokeRect(w / 2 - 42, h - 76, 84, 62);
        g.fillStyle = "#f4f1ea";
        g.textAlign = "center";
        g.font = '900 30px "Bebas Neue", Impact, sans-serif';
        g.fillText(title, w / 2, 40);
        g.fillStyle = "#ffcf5a";
        g.font = "italic 900 17px Georgia, serif";
        g.fillText(sub, w / 2, 64);
      },
      { repeat: false },
    ),
    roughness: 0.1,
    metalness: 0.3,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const netMap = tex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,1)";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, h);
    g.moveTo(w, 0);
    g.lineTo(0, h);
    g.stroke();
  });
  netMap.repeat.set(9, 3);

  for (const dir of ends) {
    const rimZ = cz + dir * (halfL - rimIn);
    const boardZ = rimZ + dir * 0.38;
    const poleZ = cz + dir * (halfL + 0.7);
    ctx.solid.cyl(0.11, 0.13, 3.9, cx, Y0 + 1.95, poleZ, MAT.black(), 10);
    ctx.solid.box(0.9, 0.5, 0.9, cx, Y0 + 0.25, poleZ, std(0x1a3a2a, 0.8));
    ctx.solid.box(
      0.14,
      0.14,
      Math.abs(poleZ - boardZ) + 0.1,
      cx,
      Y0 + 3.75,
      (poleZ + boardZ) / 2,
      MAT.black(),
    );
    ctx.flat.wall(1.86, 1.1, cx, 3.44, boardZ + dir * 0.03, board, dir > 0 ? YAW.north : YAW.south);
    // Its steel edge, and the pad along the bottom.
    for (const s of [-0.94, 0.94]) ctx.solid.box(0.04, 1.16, 0.07, cx + s, 3.44, boardZ + dir * 0.03, MAT.steel());
    ctx.solid.box(1.92, 0.04, 0.07, cx, 4.01, boardZ + dir * 0.03, MAT.steel());
    ctx.solid.box(1.94, 0.1, 0.1, cx, 2.86, boardZ + dir * 0.03, MAT.black());
    ctx.solid.box(0.12, 0.1, 0.4, cx, rimY, rimZ + dir * 0.2, orange);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.018, 8, 28), orange);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cx, rimY, rimZ);
    rim.castShadow = true;
    rims.push(rim);
    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(0.235, 0.14, 0.52, 16, 4, true),
      new THREE.MeshBasicMaterial({
        map: netMap,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        color: 0xf4f1ea,
        toneMapped: false,
      }),
    );
    net.position.set(cx, rimY - 0.27, rimZ);
    nets.push(net);
    hoops.push({
      x: cx,
      y: rimY,
      z: rimZ,
      dir,
      boardZ,
      boardHalfW: 0.93,
      boardMinY: 2.89,
      boardMaxY: 3.99,
      rimR: 0.23,
    });
    addSolid(ctx, cx - 0.45, cx + 0.45, poleZ - 0.45, poleZ + 0.45);
  }
  return { hoops, nets, rims };
}

function buildCourt(ctx: BuildCtx) {
  const { cx, cz, halfW, halfL } = COURT;
  // The floor off the board: blue and gold paint on worn tar, the crown at centre, a film of damp on it.
  const surface = groundPatch(
    new THREE.MeshStandardMaterial({
      map: photo("court-901", { repeat: false, fill: "#1f4aa0", aniso: 16 }),
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    { wet: 0.85, macro: 0.14, puddles: 0.55 },
  );
  ctx.glow.wetSurface(surface);
  ctx.ground.flat((halfW + 1.6) * 2, (halfL + 1.6) * 2, cx, Y0 + 0.008, cz, surface);

  const { hoops, nets, rims } = buildHoops(ctx, COURT, "901 COURT", "$ackReligious");

  // Fence, with a gate on the south side.
  const chain = chainMat();
  const post = MAT.steel();
  const fx0 = cx - halfW - 1.6;
  const fx1 = cx + halfW + 1.6;
  const fz0 = cz - halfL - 1.6;
  const fz1 = cz + halfL + 1.6;
  const fence = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const yaw = Math.abs(bx - ax) > 0.1 ? 0 : Math.PI / 2;
    ctx.solid.wall(
      len,
      3.4,
      (ax + bx) / 2,
      Y0 + 1.7,
      (az + bz) / 2,
      chain,
      yaw,
      len / 0.5,
      3.4 / 0.5,
    );
    ctx.solid.box(
      Math.abs(bx - ax) + 0.08,
      0.08,
      Math.abs(bz - az) + 0.08,
      (ax + bx) / 2,
      Y0 + 3.4,
      (az + bz) / 2,
      post,
    );
    const n = Math.max(1, Math.round(len / 3.2));
    for (let i = 0; i <= n; i++)
      ctx.solid.cyl(
        0.05,
        0.05,
        3.4,
        ax + ((bx - ax) * i) / n,
        Y0 + 1.7,
        az + ((bz - az) * i) / n,
        post,
        6,
      );
    addSolid(
      ctx,
      Math.min(ax, bx) - 0.08,
      Math.max(ax, bx) + 0.08,
      Math.min(az, bz) - 0.08,
      Math.max(az, bz) + 0.08,
    );
  };
  fence(fx0, fz0, fx1, fz0);
  fence(fx0, fz0, fx0, fz1);
  fence(fx1, fz0, fx1, fz1);
  fence(fx0, fz1, cx - 2.2, fz1);
  fence(cx + 2.2, fz1, fx1, fz1);

  // West side: a long block wall under the 901 mural. It is what every shot at this court is seen against.
  const block = painted("block", 0xcfc8bf, 0.85, 1.2);
  const wallX = fx0 - 0.5;
  const wallH = 5;
  ctx.solid.add(tiledBox(0.5, wallH, halfL * 2 + 3.6, 2.2), block, wallX, Y0 + wallH / 2, cz);
  ctx.solid.box(0.66, 0.16, halfL * 2 + 3.7, wallX, Y0 + wallH, cz, MAT.darkConcrete());
  ctx.flat.wall(11.4, 4.88, wallX + 0.27, Y0 + 2.5, cz - 7.6, mural(ctx, "mural-901", 0.7), YAW.east);
  ctx.flat.wall(11.4, 4.88, wallX + 0.27, Y0 + 2.5, cz + 5, mural(ctx, "mural-memphis", 0.6), YAW.east);
  ctx.flat.wall(11.4, 4.88, wallX - 0.27, Y0 + 2.5, cz + 4, mural(ctx, "mural-901", 0.6), YAW.west);
  addSolid(ctx, wallX - 0.4, fx0, cz - halfL - 1.8, cz + halfL + 1.8);
  // Banners along the east fence and behind the river hoop.
  for (const z of [-9.6, 0, 9.6]) ctx.flat.wall(5.2, 1.7, fx1 - 0.12, Y0 + 1.15, cz + z, mural(ctx, "court-banner", 0.5), YAW.west);
  for (const x of [-5.4, 5.4]) ctx.flat.wall(4.6, 1.5, cx + x, Y0 + 1.05, fz0 + 0.12, mural(ctx, "court-banner", 0.5), YAW.south);
  const score = scoreboard(new Frame(ctx, cx, fz0 - 0.6, YAW.south), -6.6, 0, 5.4);

  // Floodlights on the four corners.
  for (const [lx, lz] of [
    [fx0 + 0.3, fz0],
    [fx1, fz0],
    [fx0 + 0.3, fz1],
    [fx1, fz1],
  ] as const) {
    floodlight(ctx, lx, lz, Math.atan2(cx - lx, cz - lz));
    ctx.lamps.push({
      x: lx + (cx - lx) * 0.4,
      y: Y0 + 7.5,
      z: lz + (cz - lz) * 0.4,
      color: 0xfff0d0,
    });
  }
  ctx.flat.flat(24, 36, cx, Y0 + 0.03, cz, poolMat(ctx, 0xffdcae, 0.13));

  // Bleachers on the east side, outside the fence.
  bleachers(new Frame(ctx, fx1 + 0.9, cz, YAW.west), 0, 0, 18);
  addSolid(ctx, fx1 + 0.6, fx1 + 4.8, cz - 9, cz + 9);
  // The way in: two brick posts and an iron arch with the crown on it.
  for (const s of [-1, 1]) {
    ctx.solid.add(tiledBox(0.7, 3.2, 0.7, 1.2), painted("promenade", 0xb88a70, 0.85), cx + s * 2.5, Y0 + 1.6, fz1);
    ctx.solid.box(0.86, 0.14, 0.86, cx + s * 2.5, Y0 + 3.24, fz1, MAT.darkConcrete());
    ctx.solid.add(new THREE.SphereGeometry(0.2, 12, 10), emissiveMat(ctx, 0xffd9a0, 0.5, 2.4), cx + s * 2.5, Y0 + 3.5, fz1);
  }
  ctx.solid.box(4.4, 1.2, 0.12, cx, Y0 + 4.1, fz1, MAT.black());
  ctx.flat.wall(
    4.3,
    1.1,
    cx,
    Y0 + 4.1,
    fz1 + 0.08,
    neon(ctx, "901 COURT", "#ffb43a", { sub: "RIVERFRONT" }),
    YAW.south,
  );
  ctx.flat.wall(4.3, 1.1, cx, Y0 + 4.1, fz1 - 0.08, neon(ctx, "901 COURT", "#ffb43a", { sub: "RIVERFRONT" }), YAW.north);
  addGround({ minX: fx0, maxX: fx1, minZ: fz0, maxZ: fz1, y: Y0 });
  // The sign-up table by the gate, against the fence. Court OG runs the court from the end of it.
  const ox = cx + 4.6;
  const table = std(0x121214, 0.6);
  ctx.solid.box(2.8, 1.02, 0.1, ox, Y0 + 0.51, fz1 + 1.3, table);
  for (const s of [-1, 1]) ctx.solid.box(0.1, 1.02, 1.2, ox + s * 1.4, Y0 + 0.51, fz1 + 0.7, table);
  ctx.solid.box(2.9, 0.06, 0.46, ox, Y0 + 1.05, fz1 + 1.12, MAT.wood());
  ctx.flat.wall(
    2.6,
    0.8,
    ox,
    Y0 + 0.52,
    fz1 + 1.36,
    sign("901 COURT", "#ff8a1e", "#121214", {
      sub: "SHOOTOUT · PRACTICE · RUN ONE",
      w: 512,
      h: 160,
    }),
    YAW.south,
  );
  for (const bx of [-0.9, -0.55, 0.85])
    ctx.solid.add(
      new THREE.SphereGeometry(0.17, 12, 10),
      std(0xc8611c, 0.7),
      ox + bx,
      Y0 + 1.25,
      fz1 + 1.12,
    );
  ctx.solid.box(0.34, 0.26, 0.24, ox + 0.3, Y0 + 1.21, fz1 + 1.12, std(0x1f6a3c, 0.6));
  addSolid(ctx, ox - 1.5, ox + 1.5, fz1, fz1 + 1.4);
  return {
    hoops,
    nets,
    rims,
    score,
    ogSpot: { x: ox, z: fz1 + 2.2 },
    ogStand: { x: ox + 2.35, z: fz1 + 1.15 },
  };
}

/** The bank under the rail: broken stone down to the water, willow scrub growing out of it. */
function riprap(ctx: BuildCtx) {
  // Its own dice, so planting the bank moves nothing else in the city.
  const r = rng(77);
  const stone = [painted("block", 0xe6dccf, 0.6, 1), painted("block", 0xc4b9ac, 0.6, 1), painted("block", 0x9c9187, 0.6, 1)];
  const rock = [0, 1, 2, 3].map((k) => {
    const g = new THREE.DodecahedronGeometry(1, 0);
    const p = g.attributes.position!;
    // Corners are shared by place, not by index: the same corner must move the same way in every face.
    for (let i = 0; i < p.count; i++) {
      const h = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7 + k * 5.1) * 0.24;
      p.setXYZ(i, p.getX(i) * (1 + h), p.getY(i) * (0.68 + h * 0.5), p.getZ(i) * (0.95 - h * 0.6));
    }
    g.computeVertexNormals();
    return g;
  });
  const clear = (x: number) =>
    Math.abs(x - PIER.x) < PIER.half + 0.8 || Math.abs(x - LANDING.x) < LANDING.w / 2 + 0.6;
  for (let x = -230; x < 150; x += 1.05) {
    if (clear(x)) continue;
    for (let row = 0; row < 3; row++) {
      const s = 0.55 + r() * 0.55 + (row === 0 ? 0.2 : 0);
      const px = x + (r() - 0.5) * 0.9;
      const pz = RIVER_Z - 0.5 - row * 1.15 - r() * 0.5;
      const py = Y0 - 0.32 - row * 0.36 - r() * 0.12;
      ctx.solid.add(rock[Math.floor(r() * 4)]!, stone[Math.floor(r() * 3)]!, px, py, pz, r() * 6, r() * 0.5, r() * 0.5, s);
    }
    if (r() > 0.62) ctx.solid.add(shrub(Math.floor(r() * 4)), leafMat(r() > 0.4 ? "hedge" : "fern"), x, Y0 - 0.25, RIVER_Z - 0.9 - r() * 1.1, r() * 6, 0, 0, 1 + r() * 0.8);
  }
}

/** A folding camp chair in green cloth on a crossed black frame. */
function campChair(ctx: BuildCtx, x: number, z: number, yaw: number) {
  const f = new Frame(ctx, x, z, yaw);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1f6a3c, roughness: 0.95, side: THREE.DoubleSide });
  const pole = MAT.black();
  f.add(new THREE.BoxGeometry(0.56, 0.03, 0.5), cloth, 0, Y0 + 0.44, 0, ctx.solid, 0, 0.08);
  f.add(new THREE.BoxGeometry(0.56, 0.62, 0.03), cloth, 0, Y0 + 0.76, -0.28, ctx.solid, 0, -0.2);
  f.wall(0.24, 0.15, 0, Y0 + 0.84, -0.25, crownMat(ctx), ctx.flat);
  for (const s of [-1, 1]) {
    f.add(new THREE.BoxGeometry(0.09, 0.03, 0.5), cloth, s * 0.34, Y0 + 0.66, 0.02);
    f.add(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5), pole, s * 0.32, Y0 + 0.36, 0, ctx.solid, 0, 0.62);
    f.add(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5), pole, s * 0.32, Y0 + 0.36, 0, ctx.solid, 0, -0.62);
    f.add(new THREE.CylinderGeometry(0.012, 0.012, 0.82, 5), pole, 0, Y0 + 0.24, 0.22, ctx.solid, 0, 0, s * 1);
    f.add(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 5), pole, s * 0.29, Y0 + 0.56, -0.28, ctx.solid, 0, -0.2);
  }
}

/** An ice chest with a white lid, latches, a handle and the crown on its front. */
function cooler(ctx: BuildCtx, x: number, z: number, color: number, yaw: number) {
  const f = new Frame(ctx, x, z, yaw);
  const c = std(color, 0.45);
  f.box(0.86, 0.42, 0.5, 0, Y0 + 0.23, 0, c);
  f.box(0.9, 0.09, 0.54, 0, Y0 + 0.48, 0, MAT.white());
  f.box(0.84, 0.03, 0.48, 0, Y0 + 0.54, 0, MAT.white());
  for (const s of [-0.22, 0.22]) f.box(0.06, 0.1, 0.03, s, Y0 + 0.42, 0.26, MAT.chrome());
  for (const s of [-1, 1]) f.box(0.05, 0.05, 0.28, s * 0.46, Y0 + 0.34, 0, MAT.white());
  f.wall(0.3, 0.19, 0, Y0 + 0.23, 0.256, crownMat(ctx), ctx.flat);
}

/** A tackle box standing open, lures laid out in its trays. */
function tackle(ctx: BuildCtx, x: number, z: number) {
  const f = new Frame(ctx, x, z, 0.3);
  const c = std(0x1f5a3c, 0.6);
  f.box(0.56, 0.2, 0.3, 0, Y0 + 0.1, 0, c);
  f.add(new THREE.BoxGeometry(0.56, 0.03, 0.3), c, 0, Y0 + 0.32, -0.2, ctx.solid, 0, 1.25);
  for (let i = 0; i < 12; i++)
    f.add(new THREE.CapsuleGeometry(0.012, 0.045, 2, 5), std([0xff5a1e, 0xffd23a, 0x39c8ff, 0xf0ece2][i % 4]!, 0.3), -0.22 + (i % 6) * 0.088, Y0 + 0.215, -0.06 + Math.floor(i / 6) * 0.12, ctx.solid, i, Math.PI / 2);
}

function buildPier(ctx: BuildCtx) {
  const { x, half, z0, z1 } = PIER;
  const wood = MAT.wood();
  const dark = MAT.darkWood();
  const len = z0 - z1;
  const plank = painted("planks", 0xd8c4ac, 0.8);
  ctx.solid.box(half * 2, 0.3, len, x, Y0 - 0.15, (z0 + z1) / 2, dark);
  ctx.ground.flat(half * 2, len, x, Y0 + 0.004, (z0 + z1) / 2, plank, 0, 2);
  for (let z = z0 - 2; z > z1; z -= 5) {
    for (const s of [-1, 1])
      ctx.solid.cyl(0.2, 0.2, 3.4, x + s * (half - 0.1), Y0 - 1.3, z, dark, 7);
  }
  for (const s of [-1, 1]) {
    const rx = x + s * (half - 0.08);
    ctx.solid.box(0.1, 0.1, len, rx, Y0 + 1.05, (z0 + z1) / 2, wood);
    ctx.solid.box(0.07, 0.07, len, rx, Y0 + 0.55, (z0 + z1) / 2, wood);
    for (let z = z0; z >= z1; z -= 2.6) ctx.solid.box(0.12, 1.1, 0.12, rx, Y0 + 0.55, z, wood);
    addSolid(ctx, rx - 0.12, rx + 0.12 + (s > 0 ? 0.3 : 0), z1, z0);
    if (s < 0) addSolid(ctx, rx - 0.42, rx + 0.12, z1, z0);
  }
  ctx.solid.box(half * 2, 0.1, 0.1, x, Y0 + 1.05, z1 + 0.08, wood);
  ctx.solid.box(half * 2, 0.07, 0.07, x, Y0 + 0.55, z1 + 0.08, wood);
  addSolid(ctx, x - half, x + half, z1 - 0.4, z1 + 0.14);
  addGround({ minX: x - half, maxX: x + half, minZ: z1, maxZ: z0 + 0.5, y: Y0 });
  globeLamp(ctx, x - half + 0.35, z1 + 0.6, Y0);
  globeLamp(ctx, x + half - 0.35, (z0 + z1) / 2, Y0);
  // A cooler and a tackle box where the regulars stand.
  ctx.solid.box(0.7, 0.45, 0.45, x + 1.2, Y0 + 0.23, z1 + 3, std(0xc8402c, 0.6));
  ctx.solid.box(0.72, 0.08, 0.47, x + 1.2, Y0 + 0.49, z1 + 3, MAT.white());
  ctx.solid.box(0.4, 0.22, 0.24, x - 1.3, Y0 + 0.11, z1 + 5, std(0x2a4a3a, 0.6));

  // The spot off the board: two camp chairs, coolers with the crown on, an open tackle box, rods in a rail.
  for (const [cx, cz, turn] of [
    [x - 5.2, RIVER_Z + 3.4, 2.7],
    [x - 7, RIVER_Z + 3.7, 3.5],
    [x + 5.4, RIVER_Z + 3.4, 3.3],
  ] as const) campChair(ctx, cx, cz, turn);
  cooler(ctx, x - 6.1, RIVER_Z + 2.7, 0x1d3f9a, 0.2);
  cooler(ctx, x + 6.6, RIVER_Z + 3, 0xa3261c, -0.4);
  tackle(ctx, x - 4.3, RIVER_Z + 2.5);
  addSolid(ctx, x - 7.6, x - 4, RIVER_Z + 2.2, RIVER_Z + 4.2);
  addSolid(ctx, x + 4.9, x + 7.1, RIVER_Z + 2.5, RIVER_Z + 4);
  for (let i = 0; i < 4; i++) {
    const rx = x - 4.6 - i * 0.7;
    ctx.solid.add(new THREE.CylinderGeometry(0.006, 0.016, 2.7, 5), MAT.black(), rx, Y0 + 1.95, RIVER_Z + 0.1, 0, -0.62);
    ctx.solid.add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10), std(0xb9bcc2, 0.3, 0.8), rx, Y0 + 1.16, RIVER_Z + 0.72, 0, 0, Math.PI / 2);
  }

  // Bait shack.
  const bx = BAIT_SHOP.x;
  const bz = BAIT_SHOP.z;
  const f = new Frame(ctx, bx, bz, YAW.east);
  f.box(5.4, 3.1, 4.2, 0, Y0 + 1.55, -2.1, MAT.wood());
  f.add(
    new THREE.BoxGeometry(6.2, 0.14, 3),
    std(0x2f4a38, 0.8),
    0,
    Y0 + 3.45,
    -0.9,
    ctx.solid,
    0,
    0.3,
  );
  f.add(
    new THREE.BoxGeometry(6.2, 0.14, 3),
    std(0x2f4a38, 0.8),
    0,
    Y0 + 3.45,
    -3.3,
    ctx.solid,
    0,
    -0.3,
  );
  // The serving hatch: the shop behind it, lit, with its rods, reels and tubs on show.
  f.box(3.3, 1.4, 0.08, 0, Y0 + 1.9, 0, dark);
  f.wall(3.2, 1.3, 0, Y0 + 1.9, 0.05, baitWindow(ctx), ctx.flat);
  f.box(3.6, 0.12, 0.7, 0, Y0 + 1.2, 0.3, dark);
  // A proper counter under the shelf. Unc J keeps shop from the end of it, out front.
  f.box(3.6, 1.14, 0.1, 0, Y0 + 0.57, 0.6, MAT.wood());
  for (const sx of [-1.8, 1.8]) f.box(0.1, 1.14, 0.62, sx, Y0 + 0.57, 0.3, MAT.wood());
  f.wall(
    3.2,
    0.6,
    0,
    Y0 + 0.6,
    0.66,
    sign("LIVE BAIT", "#35e0d0", "#17110e", { sub: "WORMS · MINNOWS · ICE", w: 512, h: 110 }),
    ctx.flat,
  );
  f.solid(-1.85, 1.85, 0, 0.7);
  // The sign hangs off the front of the eave, clear of the roof boards that used to cut across it.
  f.box(4.7, 1.12, 0.1, 0, Y0 + 3.0, 0.72, dark);
  f.wall(
    4.4,
    0.95,
    0,
    Y0 + 3.0,
    0.78,
    neon(ctx, "BAIT & TACKLE", "#35e0d0", { w: 512, h: 112 }),
    ctx.flat,
  );
  f.flat(5, 5, 0, Y0 + 0.02, 2.4, poolMat(ctx, 0xffb46a, 0.36), ctx.flat);
  f.lamp(0, Y0 + 2.6, 1.2, 0xffc27a);
  f.solid(-2.7, 2.7, -4.2, 0);
  bench(ctx, bx + 6, bz - 6, YAW.north, Y0);
  const baitCounter = { x: f.wx(0, 1.3), z: f.wz(0, 1.3) };
  const castSpots = [
    { x, z: z1 + 1.3 },
    { x: x - half + 0.7, z: z1 + 7 },
    { x: x + half - 0.7, z: z1 + 12 },
  ];
  return {
    baitCounter,
    castSpots,
    uncStand: { x: f.wx(-2.5, 1.05), z: f.wz(-2.5, 1.05), heading: Math.PI / 2 },
  };
}

/** What is seen through the bait shack's hatch: rods on the back wall, reels and lures on the shelves, tubs of bait along the bottom. */
function baitWindow(ctx: BuildCtx) {
  const map = tex(
    512,
    208,
    (g, w, h) => {
      const wall = g.createLinearGradient(0, 0, 0, h);
      wall.addColorStop(0, "#5a3d22");
      wall.addColorStop(1, "#33210f");
      g.fillStyle = wall;
      g.fillRect(0, 0, w, h);
      // Planks.
      g.strokeStyle = "rgba(0,0,0,0.28)";
      g.lineWidth = 2;
      for (let x = 0; x < w; x += 42) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      // A lamp's worth of light in the middle of it.
      const lit = g.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h * 0.3, w * 0.55);
      lit.addColorStop(0, "rgba(255,214,150,0.55)");
      lit.addColorStop(1, "rgba(255,214,150,0)");
      g.fillStyle = lit;
      g.fillRect(0, 0, w, h);
      // Rods racked on the back wall, each with its reel.
      const rods = ["#1d1d20", "#7a1f1f", "#23406a", "#2f5a3a", "#1d1d20", "#8a6a2c"];
      rods.forEach((c, i) => {
        const x = 26 + i * 30;
        g.strokeStyle = c;
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(x, h - 46);
        g.lineTo(x + 5, 8);
        g.stroke();
        g.fillStyle = "#c9ccd2";
        g.beginPath();
        g.arc(x + 1, h - 62, 7, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#3a3c42";
        g.beginPath();
        g.arc(x + 1, h - 62, 3, 0, Math.PI * 2);
        g.fill();
      });
      // Two shelves on the right: floats, lures on cards, spools.
      g.fillStyle = "#24160a";
      g.fillRect(220, 70, w - 236, 7);
      g.fillRect(220, 132, w - 236, 7);
      for (let i = 0; i < 7; i++) {
        const x = 240 + i * 38;
        // Floats: red over white.
        g.fillStyle = "#f4f1ea";
        g.beginPath();
        g.arc(x, 56, 9, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#e23a2c";
        g.beginPath();
        g.arc(x, 56, 9, Math.PI, 0);
        g.fill();
        g.fillStyle = "#1d1d20";
        g.fillRect(x - 1, 40, 2, 8);
        // Lure cards.
        g.fillStyle = ["#ffd23a", "#35e0d0", "#ff7ae0", "#f4f1ea"][i % 4]!;
        g.fillRect(x - 11, 90, 22, 36);
        g.fillStyle = ["#2f5a3a", "#7a1f1f", "#23406a"][i % 3]!;
        g.beginPath();
        g.ellipse(x, 110, 7, 3.5, 0.5, 0, Math.PI * 2);
        g.fill();
      }
      // Tubs of bait and a stack of tackle boxes along the bottom.
      for (let i = 0; i < 5; i++) {
        const x = 232 + i * 52;
        g.fillStyle = i % 2 ? "#e9e6de" : "#35a0d0";
        g.fillRect(x, 150, 38, 38);
        g.fillStyle = "#17110e";
        g.fillRect(x, 150, 38, 6);
        g.fillStyle = "#17110e";
        g.font = "900 10px sans-serif";
        g.textAlign = "center";
        g.fillText(["WORMS", "SHAD", "MINNOW", "CRICKET", "ICE"][i]!, x + 19, 176);
      }
      // OPEN, in the corner of the glass.
      g.strokeStyle = "#ff5a4a";
      g.lineWidth = 3;
      g.strokeRect(w - 96, 10, 80, 30);
      g.fillStyle = "#ff8a7a";
      g.font = "900 20px sans-serif";
      g.textAlign = "center";
      g.fillText("OPEN", w - 56, 33);
      // The counter's shadow, and the hatch frame.
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(0, h - 14, w, 14);
    },
    { repeat: false },
  );
  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });
  ctx.glow.emissive(mat, 0.22, 1.05);
  return mat;
}

/** The menu board beside a truck: its own dishes at its own prices. */
function menuBoard(truck: Truck) {
  const items = FOOD.filter((f) => f.at === truck.id);
  return new THREE.MeshBasicMaterial({
    map: tex(384, 512, (g) => {
      g.fillStyle = "#14100c";
      g.fillRect(0, 0, 384, 512);
      g.strokeStyle = truck.color;
      g.lineWidth = 8;
      g.strokeRect(8, 8, 368, 496);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = truck.color;
      g.font = `900 46px Impact, "Arial Narrow Bold", "Arial Black", sans-serif`;
      g.fillText("MENU", 192, 52);
      g.fillStyle = "#ffe9b8";
      g.font = `800 20px ui-sans-serif, system-ui, sans-serif`;
      g.fillText(truck.tag, 192, 92, 340);
      const step = Math.min(120, 380 / Math.max(1, items.length));
      items.forEach((it, i) => {
        const y = 150 + i * step;
        g.textAlign = "left";
        g.fillStyle = "#ffffff";
        g.font = `800 25px ui-sans-serif, system-ui, sans-serif`;
        g.fillText(it.name, 28, y, 250);
        g.textAlign = "right";
        g.fillStyle = truck.color;
        g.font = `900 28px "Arial Black", Impact, sans-serif`;
        g.fillText(`$${it.cost}`, 356, y);
        g.textAlign = "left";
        g.fillStyle = "rgba(255,233,184,0.72)";
        g.font = `500 16px ui-sans-serif, system-ui, sans-serif`;
        g.fillText(it.line, 28, y + 28, 328);
      });
    }),
    toneMapped: false,
    color: 0xdedad0,
  });
}

/**
 * A step van the way they are really built: rounded corners, a raked nose with a grille and
 * lamps, wheel arches, a two-tone skirt, back doors, vents and a propane cage. Nose along +X.
 */
function truckBody(f: Frame, body: THREE.Material, trim: THREE.Material) {
  const { ctx } = f;
  const black = MAT.black();
  const chrome = MAT.chrome();
  f.add(new RoundedBoxGeometry(6.6, 2.7, 2.5, 3, 0.16), body, 0, Y0 + 1.98, 0);
  // The cab: a side profile pulled across, so the windscreen leans back.
  const cab = new THREE.Shape();
  cab.moveTo(3, 0.62);
  cab.lineTo(5, 0.62);
  cab.quadraticCurveTo(5.16, 0.66, 5.16, 0.85);
  cab.lineTo(5.12, 1.5);
  cab.quadraticCurveTo(5.1, 1.66, 4.94, 1.7);
  cab.lineTo(4.5, 2.62);
  cab.quadraticCurveTo(4.42, 2.78, 4.24, 2.78);
  cab.lineTo(3, 2.78);
  const cg = new THREE.ExtrudeGeometry(cab, { depth: 2.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 2 });
  cg.translate(0, 0, -1.1);
  f.add(cg, body, 0, Y0, 0);
  const lean = Math.atan2(0.44, 0.92);
  f.add(new THREE.BoxGeometry(0.03, 0.9, 1.96), MAT.glassDark(), 4.8, Y0 + 2.17, 0, ctx.solid, 0, 0, lean);
  for (const s of [-1, 1]) {
    f.box(0.95, 0.72, 0.03, 3.82, Y0 + 2.18, s * 1.185, MAT.glassDark());
    f.box(0.03, 1.8, 0.02, 3.3, Y0 + 1.66, s * 1.19, black);
    f.box(0.16, 0.04, 0.03, 3.5, Y0 + 1.6, s * 1.2, chrome);
    f.box(0.06, 0.34, 0.16, 4.72, Y0 + 2.1, s * 1.36, black);
    // Lamps, front and back.
    f.add(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 18), chrome, 5.2, Y0 + 1.14, s * 0.84, ctx.solid, 0, 0, Math.PI / 2);
    f.add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 18), emissiveMat(ctx, 0xfff0cc, 0.8, 1.8), 5.21, Y0 + 1.14, s * 0.84, ctx.flat, 0, 0, Math.PI / 2);
    f.box(0.04, 0.32, 0.12, -3.31, Y0 + 1.1, s * 1.02, emissiveMat(ctx, 0xff2a1e, 0.6, 1.5), ctx.flat);
    // Skirt, waist stripe, roof line.
    f.box(6.3, 0.5, 0.03, 0, Y0 + 0.92, s * 1.255, trim);
    f.box(6.3, 0.05, 0.035, 0, Y0 + 1.22, s * 1.255, chrome);
    f.box(6.3, 0.09, 0.035, 0, Y0 + 3.12, s * 1.255, trim);
    // Rivet lines down the panels.
    for (let x = -2.6; x <= 2.7; x += 1.3) f.box(0.012, 1.84, 0.006, x, Y0 + 2.16, s * 1.252, std(0x000000, 0.9));
  }
  f.box(0.05, 0.42, 1.2, 5.17, Y0 + 1.12, 0, black);
  for (let i = 0; i < 4; i++) f.box(0.03, 0.03, 1.2, 5.2, Y0 + 0.98 + i * 0.1, 0, chrome);
  f.add(new RoundedBoxGeometry(0.2, 0.22, 2.36, 2, 0.06), chrome, 5.22, Y0 + 0.66, 0);
  f.add(new RoundedBoxGeometry(0.2, 0.18, 2.4, 2, 0.06), chrome, -3.38, Y0 + 0.66, 0);
  f.wall(0.46, 0.16, 5.33, Y0 + 0.68, 0, sign("MEMPHIS", "#1d3f7a", "#f2efe6", { w: 128, h: 44 }), ctx.flat, Math.PI / 2);
  // Back doors.
  f.box(0.03, 2.1, 2, -3.31, Y0 + 2, 0, trim);
  f.box(0.04, 2.06, 0.03, -3.325, Y0 + 2, 0, black);
  for (const s of [-0.14, 0.14]) f.box(0.05, 0.4, 0.05, -3.34, Y0 + 1.7, s, chrome);
  // Wheels: tyre, gold rim, dark hub, an arch over each.
  for (const wx of [-2.1, 4.1])
    for (const s of [-1, 1]) {
      const z = s * 1.14;
      f.add(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 26), std(0x131316, 0.85), wx, Y0 + 0.45, z, ctx.solid, 0, Math.PI / 2);
      f.add(new THREE.CylinderGeometry(0.29, 0.29, 0.32, 22), MAT.gold(), wx, Y0 + 0.45, z, ctx.solid, 0, Math.PI / 2);
      f.add(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 12), black, wx, Y0 + 0.45, z, ctx.solid, 0, Math.PI / 2);
      f.add(new THREE.RingGeometry(0.46, 0.6, 24, 1, 0, Math.PI), black, wx, Y0 + 0.47, s * 1.285, ctx.solid, s > 0 ? 0 : Math.PI);
    }
  // On the roof: hood vent, fan, a string of lamps along each edge.
  f.add(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 14), MAT.steel(), -1.8, Y0 + 3.55, 0);
  f.add(new THREE.ConeGeometry(0.32, 0.2, 14), MAT.steel(), -1.8, Y0 + 3.9, 0);
  f.add(new RoundedBoxGeometry(1, 0.34, 1, 2, 0.08), MAT.white(), 1.4, Y0 + 3.48, 0);
  const bulb = emissiveMat(ctx, 0xffd9a0, 0.7, 2.6);
  for (let x = -3; x <= 3.01; x += 0.5) for (const s of [-1, 1]) f.add(new THREE.SphereGeometry(0.045, 8, 6), bulb, x, Y0 + 3.34, s * 1.27, ctx.flat);
  // Bottles on the back step.
  for (const z of [-0.45, 0.45]) f.add(new THREE.CapsuleGeometry(0.15, 0.36, 4, 12), MAT.white(), -3.62, Y0 + 0.98, z);
  f.box(0.5, 0.05, 1.5, -3.62, Y0 + 0.62, 0, MAT.steel());
}

export type TruckLot = {
  /** Where to stand to order, by truck. */
  windows: Record<TruckId, { x: number; z: number }>;
  /** The big screen at Veli's: the game puts the video on this material once it is playing. */
  screen: { x: number; z: number; mat: THREE.MeshBasicMaterial };
};

function buildTrucks(ctx: BuildCtx): TruckLot {
  lotSurface(ctx, rect(TRUCKS.x - 22, TRUCKS.x + 22, TRUCKS.z - 16, TRUCKS.z + 5.5), "concrete");
  const windows = {} as TruckLot["windows"];
  const offsets: Record<TruckId, number> = { catch: -13, velis: -1, brothers: 13 };
  for (const truck of FOOD_TRUCKS) {
    const off = offsets[truck.id];
    const f = new Frame(ctx, TRUCKS.x + off, TRUCKS.z, YAW.north);
    const body = std(truck.body, 0.55, 0.2);
    const trim = std(truck.trim, 0.4, 0.5);
    const logo = new THREE.MeshBasicMaterial({
      map: cropTex(truck.logo, 0, 0, 1, 1, 512, 340),
      toneMapped: false,
      color: 0xe6e2da,
    });
    truckBody(f, body, trim);
    // Serving window on the park side, awning, counter, and the truck's own art beside it.
    f.box(3.2, 1.1, 0.08, -1.2, Y0 + 2.35, 1.27, emissiveMat(ctx, 0xffd9a0, 0.4, 1.2));
    f.add(
      new THREE.BoxGeometry(3.8, 0.08, 1.5),
      std(truck.trim, 0.8),
      -1.2,
      Y0 + 3.1,
      1.95,
      ctx.solid,
      0,
      0.22,
    );
    f.box(3.4, 0.1, 0.7, -1.2, Y0 + 1.75, 1.6, MAT.chrome());
    // The counter is boxed in below the shelf: the crew stand behind it, in the window.
    f.box(3.4, 1.14, 0.08, -1.2, Y0 + 1.13, 1.91, body);
    for (const sx of [-2.9, 0.5]) f.box(0.08, 1.14, 0.66, sx, Y0 + 1.13, 1.6, body);
    f.box(2.36, 1.62, 0.06, 1.85, Y0 + 2.12, 1.27, MAT.black());
    f.wall(2.24, 1.5, 1.85, Y0 + 2.12, 1.31, logo, ctx.flat);
    f.box(2.36, 1.62, 0.05, 0.6, Y0 + 2.12, -1.27, MAT.black());
    f.wall(2.24, 1.5, 0.6, Y0 + 2.12, -1.3, logo, ctx.flat, Math.PI);
    f.wall(
      5.8,
      1,
      0,
      Y0 + 3.9,
      1.28,
      neon(ctx, truck.tag, truck.color, { w: 640, h: 110 }),
      ctx.flat,
    );
    f.wall(
      3.2,
      0.34,
      -1.2,
      Y0 + 1.36,
      1.96,
      sign(truck.social.toUpperCase(), "#ffe9b8", "#17110e", { w: 640, h: 68 }),
      ctx.flat,
    );
    // Menu on a board by the window.
    f.box(0.08, 2.1, 0.08, -3.9, Y0 + 1.05, 1.7, MAT.black());
    f.box(1.34, 1.8, 0.06, -3.9, Y0 + 1.5, 1.74, MAT.black());
    f.wall(1.26, 1.7, -3.9, Y0 + 1.5, 1.78, menuBoard(truck), ctx.flat);
    f.solid(-4.5, -3.3, 1.5, 2);
    f.flat(6.5, 5.5, 0, Y0 + 0.02, 3.4, poolMat(ctx, 0xffb46a, 0.42), ctx.flat);
    f.lamp(0, Y0 + 2.8, 2.2, 0xffc27a);
    f.solid(-3.3, 5, -1.3, 1.3);
    f.solid(-2.95, 0.55, 1.3, 1.95);
    windows[truck.id] = { x: f.wx(-1.2, 3), z: f.wz(-1.2, 3) };
  }

  // Veli's stage screen: the video plays here whenever someone is on the lot.
  const vf = new Frame(ctx, TRUCKS.x + offsets.velis + 6.6, TRUCKS.z, YAW.north);
  const screenMat = new THREE.MeshBasicMaterial({
    map: cropTex("/game/food/velis-wings.webp", 0, 0, 1, 1, 512, 288),
    toneMapped: false,
  });
  for (const sx of [-1.75, 1.75]) vf.box(0.14, 4.1, 0.14, sx, Y0 + 2.05, 0.9, MAT.black());
  vf.box(3.84, 2.24, 0.16, 0, Y0 + 2.95, 0.9, MAT.black());
  vf.wall(3.64, 2.05, 0, Y0 + 2.95, 0.99, screenMat, ctx.flat);
  vf.wall(
    3.6,
    0.42,
    0,
    Y0 + 1.56,
    0.99,
    sign("NOW PLAYING  ·  YUNG VELI  ·  GO GIRL", "#d4af37", "#0b0a08", { w: 768, h: 84 }),
    ctx.flat,
  );
  vf.box(
    3.84,
    0.06,
    0.06,
    0,
    Y0 + 4.1,
    0.98,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.5), toneMapped: false }),
    ctx.flat,
  );
  for (const sx of [-1.75, 1.75]) vf.box(0.5, 0.9, 0.5, sx, Y0 + 0.45, 0.9, std(0x101012, 0.5));
  vf.solid(-2, 2, 0.6, 1.2);
  vf.lamp(0, Y0 + 2.6, 2.6, 0xd4af37);
  const screen = { x: vf.wx(0, 3.2), z: vf.wz(0, 3.2), mat: screenMat };

  // Picnic tables and string lights.
  const bulb = emissiveMat(ctx, 0xffd9a0, 0.5, 3.6);
  for (const tx of [-14, -4, 6, 16]) {
    const z = TRUCKS.z - 9.5;
    const x = TRUCKS.x + tx;
    // Low enough that the people drawn sat down are on the bench and not in front of it.
    ctx.solid.box(2.2, 0.06, 0.74, x, Y0 + 0.69, z, MAT.wood());
    for (const s of [-1, 1]) {
      ctx.solid.box(2.2, 0.06, 0.36, x, Y0 + 0.35, z + s * 0.74, MAT.wood());
      // Trestle legs under the top and a rail out to the benches, with the way open for knees.
      ctx.solid.box(0.08, 0.66, 0.1, x + s * 0.9, Y0 + 0.33, z, MAT.black());
      ctx.solid.box(0.08, 0.06, 1.5, x + s * 0.9, Y0 + 0.29, z, MAT.black());
      for (const e of [-1, 1]) ctx.solid.box(0.08, 0.32, 0.08, x + s * 0.9, Y0 + 0.16, z + e * 0.72, MAT.black());
    }
    addSolid(ctx, x - 1.1, x + 1.1, z - 0.9, z + 0.9);
  }
  for (const px of [-20, 20])
    ctx.solid.cyl(0.07, 0.09, 4.6, TRUCKS.x + px, Y0 + 2.3, TRUCKS.z - 6, MAT.black(), 6);
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const y = Y0 + 4.5 - Math.sin(t * Math.PI) * 0.9;
    ctx.solid.add(
      new THREE.SphereGeometry(0.09, 6, 4),
      bulb,
      TRUCKS.x - 20 + t * 40,
      y,
      TRUCKS.z - 6,
    );
  }
  ctx.flat.flat(40, 12, TRUCKS.x, Y0 + 0.025, TRUCKS.z - 7, poolMat(ctx, 0xffc98a, 0.28));
  return { windows, screen };
}

/** The start gate over Riverside Drive by Nitro's corner: you can see where the racing is from blocks away. */
function buildRaceGate(ctx: BuildCtx) {
  const x = RACE_MEET.x;
  const z = STREETS_Z[0];
  const half = ROAD_HALF + 0.7;
  for (const s of [-1, 1]) {
    ctx.solid.cyl(0.2, 0.26, 7, x, Y0 + 3.5, z + s * half, MAT.black(), 10);
    addSolid(ctx, x - 0.3, x + 0.3, z + s * half - 0.3, z + s * half + 0.3);
  }
  ctx.solid.box(0.6, 1.5, half * 2 + 0.6, x, Y0 + 7.2, z, MAT.black());
  const board = neon(ctx, "STREET RACE", "#ff3b3b", {
    sub: "PULL UP · 3 LAPS OF DOWNTOWN",
    w: 768,
    h: 128,
  });
  ctx.flat.wall(half * 2, 1.3, x + 0.32, Y0 + 7.2, z, board, YAW.east);
  ctx.flat.wall(half * 2, 1.3, x - 0.32, Y0 + 7.2, z, board, YAW.west);
  const check = new THREE.MeshBasicMaterial({
    map: tex(64, 64, (g, w, h) => {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          g.fillStyle = (i + j) % 2 ? "#111" : "#eee";
          g.fillRect((i * w) / 4, (j * h) / 4, w / 4, h / 4);
        }
    }),
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  ctx.flat.flat(1.6, ROAD_HALF * 2, x, 0.03, z, check, 0, 1.6);
  ctx.lamps.push({ x, y: Y0 + 6, z, color: 0xff5a4a });
  ctx.flat.flat(16, 16, x, 0.035, z, poolMat(ctx, 0xff6a4a, 0.4));
}

function buildMemphisSign(ctx: BuildCtx) {
  const white = new THREE.MeshStandardMaterial({
    color: 0xf3efe6,
    roughness: 0.5,
    emissive: 0xfff0d0,
    emissiveIntensity: 0.03,
  });
  ctx.glow.emissive(white, 0.03, 0.3);
  const z = -184;
  const total = blockText(ctx, "MEMPHIS", -55, Y0 + 0.5, z, YAW.south, 0.5, white, 0.8);
  ctx.solid.box(total + 1.4, 0.5, 1.6, -55, Y0 + 0.25, z, MAT.concrete());
  addSolid(ctx, -55 - total / 2 - 0.7, -55 + total / 2 + 0.7, z - 0.8, z + 0.8);
  ctx.flat.flat(total + 6, 8, -55, Y0 + 0.02, z + 4.4, poolMat(ctx, 0xfff0d0, 0.34));
  void paintMat;
}
