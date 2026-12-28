import * as THREE from "three";
import { paintMat, tex } from "../gfx/tex";
import { garage, house, lotSurface, midrise, mural, shopRow, tower } from "./buildings";
import { MAT, Frame, YAW, addSolid, bench, bush, emissiveMat, facade, globeLamp, neon, painted, poolMat, sign, std, storefront, tiledBox, tree, type BuildCtx, makeCtx } from "./kit";
import { ARENA, BOWL, CURB, CYPHER, EDGE, HANDY, HOME, lot, OM, OM_ROW, rect, type Rect } from "./map";
import { buildMemphis } from "./memphis";
import { blockText } from "./riverfront";
import { buildFunExterior } from "./funhouse";
import { buildPark, resetPark, resetParkArt } from "./park";
import { buildRec, resetRec } from "./rec";

const Y0 = CURB;

export type BlockAnchors = {
  homeDoor: { x: number; z: number };
  homeWalk: { x: number; z: number };
  bowlDoor: { x: number; z: number };
  stage: { x: number; z: number };
  diner: { x: number; z: number };
};

/**
 * The blocks the game's own places stand in, designed one by one: the towers on Front, the
 * Orpheum and the Memphian on Main, the diner, the arena and the bowl between Main and 2nd,
 * Handy Park on Beale, and Orange Mound out east. Memphis around them is built by `buildMemphis`.
 *
 * Columns here are counted from MLK Avenue north (`C`), so the four middle columns are the
 * blocks between MLK and Monroe.
 */
const C = 2;
/**
 * The designed blocks were drawn on the first, even grid, with MLK, Beale, Peabody Place, Union
 * and Monroe 64 apart. The real streets around them were then measured in, and each moved out
 * past them rather than through them, so what was built on a block of the first grid still
 * stands on the real one. `old(c, row)` is that first block.
 */
const OLD_X = [-128, -64, 0, 64, 128];
function old(c: number, row: number): Rect {
  const z = lot(C, row);
  return rect(OLD_X[c]! + EDGE, OLD_X[c + 1]! - EDGE, z.minZ, z.maxZ);
}
/** Orange Mound's row: between Lamar and Park Avenue. */

export function buildBlocks(ctx: BuildCtx): BlockAnchors {
  downtown(ctx);
  bealeSouth(ctx);
  const stage = handyPark(ctx);
  const mid = midtown(ctx);
  const home = neighborhood(ctx);
  buildMemphis(ctx);
  return { ...home, ...mid, stage };
}

/** Riverside to Front, MLK to Monroe: the towers along the river. */
function downtown(ctx: BuildCtx) {
  for (let c = 0; c < 4; c++) {
    const L = old(c, 0);
    lotSurface(ctx, L, "concrete");
    shopRow(ctx, L.minX, L.maxX, L.maxZ, "south", 12, c * 5);
  }
  tower(ctx, rect(-119, -97, -131, -103), 52, "tan", { crown: "band", band: 0xffc878, variant: 0, accent: "#3a2a1a" });
  ctx.flat.wall(12, 2.6, -108, Y0 + 54.6, -103 + 0.2, neon(ctx, "THE GRAND", "#ffb400", { w: 512, h: 112, border: false, board: "#120e0a" }), YAW.south);
  tower(ctx, rect(-93, -73, -131, -107), 74, "glassBlue", { crown: "flat", variant: 1 });
  tower(ctx, rect(-55, -31, -131, -105), 112, "glassDark", { crown: "spire", band: 0x39ff14, variant: 0 });
  tower(ctx, rect(-27, -9, -131, -109), 60, "concrete", { crown: "setback", variant: 1 });
  tower(ctx, rect(9, 33, -131, -105), 88, "white", { crown: "ring", band: 0xffe2b0, variant: 0 });
  tower(ctx, rect(37, 55, -131, -111), 54, "glassGold", { crown: "band", band: 0xffb400, variant: 1 });
  tower(ctx, rect(73, 95, -131, -107), 68, "concrete", { crown: "band", band: 0xbfe0ff, variant: 2 });
  garage(ctx, rect(99, 119, -131, -103), 5);
}

/** Front to Main, MLK to Monroe: shops on Front, the Orpheum on the corner of Main and Beale, the Memphian, the smokehouse. */
function bealeSouth(ctx: BuildCtx) {
  for (const c of [0, 1, 2, 3]) {
    const L = old(c, 1);
    lotSurface(ctx, L, "concrete");
    shopRow(ctx, L.minX, L.maxX, L.minZ, "north", 12, 20 + c * 5);
  }
  midrise(ctx, rect(-119, -99, -51, -21), 30, "brickCream", { shops: ["west", "south"], accent: 0x5a3a12, variant: 1, sign: { text: "SOUTH MAIN LOFTS", color: "#ffd23a", face: "south", y: 6 } });
  orpheum(ctx);

  // The Memphian: old movie palace on Union.
  const theater = rect(-55, -25, -51, -21);
  midrise(ctx, theater, 20, "brickDark", { variant: 2 });
  const tf = new Frame(ctx, -40, -21, YAW.south);
  tf.box(16, 1.8, 3.4, 0, Y0 + 5, 1.7, MAT.black());
  const marquee = neon(ctx, "THE MEMPHIAN", "#ffb400", { sub: "LIVE TONIGHT · BLUES REVUE", w: 768, h: 192 });
  tf.wall(15.6, 1.7, 0, Y0 + 5, 3.42, marquee, ctx.flat);
  tf.wall(3.3, 1.7, 8.02, Y0 + 5, 1.7, neon(ctx, "TONIGHT", "#ff3b3b", { w: 256, h: 128 }), ctx.flat, Math.PI / 2);
  tf.wall(3.3, 1.7, -8.02, Y0 + 5, 1.7, neon(ctx, "TONIGHT", "#ff3b3b", { w: 256, h: 128 }), ctx.flat, -Math.PI / 2);
  tf.box(15, 0.12, 3.2, 0, Y0 + 4.05, 1.7, emissiveMat(ctx, 0xffd090, 0.4, 1.5));
  tf.wall(12, 3.8, 0, Y0 + 1.9, 0.06, storefront(ctx, 5, "#17110e", true), ctx.solid, 0, 2, 1);
  tf.flat(16, 9, 0, Y0 + 0.02, 4, poolMat(ctx, 0xffb46a, 0.5), ctx.flat);
  tf.flat(14, 9, 0, 0.03, 10, poolMat(ctx, 0xffb400, 0.3), ctx.flat);
  tf.lamp(0, Y0 + 3.6, 3, 0xffc878);
  // Vertical blade above the marquee.
  tf.box(1.6, 9, 0.5, 0, Y0 + 13, 0.9, MAT.black());
  const vert = tex(96, 512, (g, w, h) => {
    g.fillStyle = "#0b0b0d";
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '900 62px "Bebas Neue", Impact, sans-serif';
    g.shadowColor = "#ff3b3b";
    g.shadowBlur = 16;
    g.fillStyle = "#ffd8d0";
    [..."MEMPHIAN"].forEach((ch, i) => g.fillText(ch, w / 2, 40 + i * 62));
  }, { repeat: false });
  const vertMat = new THREE.MeshBasicMaterial({ map: vert, toneMapped: false });
  ctx.glow.basic(vertMat, 0.7, 2.1);
  tf.wall(1.5, 8.8, 0, Y0 + 13, 1.16, vertMat, ctx.flat);
  midrise(ctx, rect(-21, -9, -51, -21), 26, "concrete", { shops: ["east", "south"], accent: 0x1d2f55, variant: 1 });

  // Where Handy Park stood before it moved to Beale: lofts over shops.
  midrise(ctx, rect(9, 29, -51, -21), 24, "brickRed", { shops: ["south", "west"], accent: 0x2b2b2e, variant: 2 });
  midrise(ctx, rect(33, 55, -51, -21), 18, "tan", { shops: ["south", "east"], accent: 0x1d2f55, variant: 0 });

  // Smokehouse and its mural on Union.
  const bbq = rect(73, 101, -51, -21);
  midrise(ctx, bbq, 11, "brickBrown", { shops: ["south"], accent: 0x7a1f1f, variant: 2, sign: { text: "CHARCOAL ALLEY BBQ", color: "#ff3b3b", face: "south", y: 7.4, w: 14 } });
  ctx.solid.cyl(0.6, 0.7, 6, 78, Y0 + 14, -46, MAT.brick("#5c3a2a", 3), 8);
  ctx.solid.add(new THREE.SphereGeometry(0.5, 8, 6), emissiveMat(ctx, 0xff5a1e, 0.6, 3), 78, Y0 + 17.1, -46);
  midrise(ctx, rect(105, 119, -51, -21), 17, "brickRed", { shops: ["east"], accent: 0x2b2b2e, variant: 0 });
  mural(ctx, 112, -21 + 0.08, YAW.south, 13, 6.5, "soul");
}

/** The Orpheum, on the corner of Main and Beale: the old movie palace, its blade sign and its marquee on Main. */
function orpheum(ctx: BuildCtx) {
  const r = rect(-95, -73, -51, -23);
  midrise(ctx, r, 26, "brickCream", { variant: 0 });
  const f = new Frame(ctx, (r.minX + r.maxX) / 2, r.maxZ, YAW.south);
  f.box(18, 2, 3.2, 0, Y0 + 5.4, 1.6, MAT.black());
  f.wall(17.6, 1.8, 0, Y0 + 5.4, 3.22, neon(ctx, "ORPHEUM", "#ffd23a", { sub: "BROADWAY · MEMPHIS", w: 768, h: 192 }), ctx.flat);
  f.box(17, 0.12, 3, 0, Y0 + 4.35, 1.6, emissiveMat(ctx, 0xffd090, 0.4, 1.5));
  f.wall(14, 3.8, 0, Y0 + 1.9, 0.06, storefront(ctx, 4, "#3a1a10", true), ctx.solid, 0, 2, 1);
  f.flat(18, 9, 0, Y0 + 0.02, 4, poolMat(ctx, 0xffc46a, 0.5), ctx.flat);
  f.lamp(0, Y0 + 3.8, 3, 0xffd08a);
  // The tall blade on the Beale corner.
  f.box(1.8, 12, 0.6, 9.4, Y0 + 15, 1, MAT.black());
  const blade = tex(96, 640, (g, w, h) => {
    g.fillStyle = "#120c08";
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '900 64px "Bebas Neue", Impact, sans-serif';
    g.shadowColor = "#ffb400";
    g.shadowBlur = 18;
    g.fillStyle = "#fff1c8";
    [..."ORPHEUM"].forEach((ch, i) => g.fillText(ch, w / 2, 52 + i * 84));
  }, { repeat: false });
  const bm = new THREE.MeshBasicMaterial({ map: blade, toneMapped: false });
  ctx.glow.basic(bm, 0.7, 2.2);
  f.wall(1.7, 11.8, 9.4, Y0 + 15, 1.32, bm, ctx.flat);
}

/** W.C. Handy Park, on Beale between 2nd and B.B. King: the square, its stage, the horn player and the cypher. */
function handyPark(ctx: BuildCtx) {
  // Handy Park: open square on Beale with a stage.
  const P = lot(HANDY.col, HANDY.row);
  lotSurface(ctx, P, "plaza");
  const sx = (P.minX + P.maxX) / 2;
  const sz = P.maxZ - 6;
  ctx.solid.box(16, 1, 8, sx, Y0 + 0.5, sz, MAT.darkWood());
  for (const px of [-7.6, 7.6]) for (const pz of [-3.6, 3.6]) ctx.solid.cyl(0.14, 0.14, 5.6, sx + px, Y0 + 3.8, sz + pz, MAT.black(), 6);
  ctx.solid.add(new THREE.BoxGeometry(17, 0.2, 9), MAT.black(), sx, Y0 + 6.7, sz, 0, -0.1);
  ctx.solid.wall(15.4, 5.3, sx, Y0 + 3.6, sz + 3.7, MAT.brick("#33221e", 4), YAW.north, 4, 1.4);
  ctx.flat.wall(10, 2.2, sx, Y0 + 4.6, sz + 3.6, neon(ctx, "LIVE ON BEALE", "#ff4fd8", { sub: "HOME OF THE BLUES", w: 768, h: 192 }), YAW.north);
  ctx.flat.flat(18, 12, sx, Y0 + 1.02, sz - 1, poolMat(ctx, 0xff7ae0, 0.4));
  ctx.lamps.push({ x: sx, y: Y0 + 5, z: sz - 2, color: 0xff7ae0 });
  addSolid(ctx, sx - 8, sx + 8, sz - 4, sz + 4);
  // Statue of the horn player in the middle of the square.
  const mx = sx;
  const mz = P.minZ + 16;
  ctx.solid.box(2.4, 1.4, 2.4, mx, Y0 + 0.7, mz, MAT.concrete());
  ctx.solid.cyl(0.32, 0.4, 1.9, mx, Y0 + 2.35, mz, std(0x4a5a4a, 0.5, 0.7), 8);
  ctx.solid.add(new THREE.SphereGeometry(0.34, 10, 8), std(0x4a5a4a, 0.5, 0.7), mx, Y0 + 3.6, mz);
  ctx.solid.add(new THREE.ConeGeometry(0.22, 1.1, 8), std(0x9a7a3a, 0.35, 0.9), mx + 0.2, Y0 + 3.3, mz - 0.7, 0, Math.PI / 2.2);
  addSolid(ctx, mx - 1.2, mx + 1.2, mz - 1.2, mz + 1.2);
  for (const [tx, tz] of [
    [P.minX + 5, P.minZ + 6],
    [P.maxX - 5, P.minZ + 6],
    [P.minX + 5, P.minZ + 24],
    [P.maxX - 5, P.minZ + 24],
  ] as const) {
    tree(ctx, tx, tz, 1.2, Y0);
    bench(ctx, tx + (tx < sx ? 3 : -3), tz, tx < sx ? YAW.east : YAW.west, Y0);
  }
  for (const [lx, lz] of [
    [P.minX + 2, P.minZ + 2],
    [P.maxX - 2, P.minZ + 2],
    [P.minX + 2, P.minZ + 15],
    [P.maxX - 2, P.minZ + 15],
    [P.minX + 2, P.maxZ - 12],
    [P.maxX - 2, P.maxZ - 12],
  ] as const) globeLamp(ctx, lx, lz, Y0);
  // Arch over the way in from 2nd Street.
  const arch = MAT.black();
  for (const s of [-1, 1]) ctx.solid.cyl(0.18, 0.2, 5.6, sx + s * 8, Y0 + 2.8, P.minZ + 0.6, arch, 8);
  ctx.solid.box(16.6, 0.3, 0.3, sx, Y0 + 5.6, P.minZ + 0.6, arch);
  ctx.flat.wall(12, 1.5, sx, Y0 + 6.5, P.minZ + 0.6, neon(ctx, "W.C. HANDY PARK", "#39ff14", { w: 768, h: 112, border: false }), YAW.north);
  ctx.flat.wall(12, 1.5, sx, Y0 + 6.5, P.minZ + 0.58, neon(ctx, "W.C. HANDY PARK", "#39ff14", { w: 768, h: 112, border: false }), YAW.south);

  cypher(ctx);

  return { x: sx, z: sz - 6 };
}


/**
 * The cypher: a sheet of checked lino taped to the plaza just inside the arch, a speaker cabinet
 * and a boombox on a crate at its back, and a sign over them. Everything stands on the Beale
 * side of the sheet, so whoever dances on it is seen from the square with all of it behind them.
 */
function cypher(ctx: BuildCtx) {
  const f = new Frame(ctx, CYPHER.x, CYPHER.z, YAW.south);
  const wide = CYPHER.r * 2;
  const lino = tex(
    256,
    256,
    (g, w, h) => {
      const n = 6;
      const cell = w / n;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          g.fillStyle = (x + y) % 2 ? "#15151a" : "#e9e4d6";
          g.fillRect(x * cell, y * cell, cell, cell);
        }
      // Scuffs where the glides go, and silver tape round the edge.
      g.strokeStyle = "rgba(120,120,120,0.16)";
      g.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const y = 20 + ((i * 53) % (h - 40));
        const x = 16 + ((i * 97) % (w - 110));
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 40, y + ((i % 5) - 2) * 5, x + 78, y + ((i % 3) - 1) * 8);
        g.stroke();
      }
      g.strokeStyle = "#b9bcc2";
      g.lineWidth = 12;
      g.strokeRect(6, 6, w - 12, h - 12);
    },
    { repeat: false },
  );
  f.flat(wide, wide, 0, Y0 + 0.025, 0, new THREE.MeshStandardMaterial({ map: lino, roughness: 0.32, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), ctx.flat);
  f.flat(11, 11, 0, Y0 + 0.03, 0, poolMat(ctx, 0xff5a44, 0.24), ctx.flat);
  f.lamp(0, Y0 + 4.4, 0.5, 0xff6a50);

  // What the music comes out of. Drawn fronts on plain boxes.
  const face = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 128, h = 192) => new THREE.MeshStandardMaterial({ map: tex(w, h, draw, { repeat: false }), roughness: 0.6 });
  const cone = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    g.fillStyle = "#0a0a0c";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#5c5f66";
    g.lineWidth = Math.max(2, r * 0.12);
    g.stroke();
    g.fillStyle = "#2c2d33";
    g.beginPath();
    g.arc(x, y, r * 0.34, 0, Math.PI * 2);
    g.fill();
  };
  const cab = face((g, w, h) => {
    g.fillStyle = "#17171b";
    g.fillRect(0, 0, w, h);
    cone(g, w / 2, h * 0.64, w * 0.36);
    cone(g, w / 2, h * 0.2, w * 0.17);
    g.fillStyle = "#39ff14";
    g.font = "900 13px sans-serif";
    g.textAlign = "center";
    g.fillText("SACK SOUND", w / 2, h - 7);
  });
  for (const lx of [-2.5, -1.72]) {
    f.box(0.72, 1.15, 0.6, lx, Y0 + 0.575, -3.75, MAT.black());
    f.wall(0.68, 1.11, lx, Y0 + 0.575, -3.44, cab, ctx.flat);
  }
  f.box(0.72, 0.62, 0.56, -2.11, Y0 + 1.46, -3.75, MAT.black());
  f.wall(0.68, 0.58, -2.11, Y0 + 1.46, -3.46, cab, ctx.flat);
  f.solid(-2.9, -1.3, -4.1, -3.4);
  const box = face(
    (g, w, h) => {
      g.fillStyle = "#b8bcc4";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#1a1a1e";
      g.fillRect(6, 6, w - 12, h - 12);
      cone(g, w * 0.2, h * 0.56, h * 0.33);
      cone(g, w * 0.8, h * 0.56, h * 0.33);
      g.fillStyle = "#2d2f36";
      g.fillRect(w * 0.38, h * 0.3, w * 0.24, h * 0.5);
      g.fillStyle = "#ff3b3b";
      g.fillRect(w * 0.4, h * 0.14, w * 0.2, h * 0.08);
    },
    256,
    112,
  );
  f.box(0.5, 0.42, 0.42, 2.35, Y0 + 0.21, -3.7, std(0xc8402a, 0.7));
  f.box(0.92, 0.42, 0.24, 2.35, Y0 + 0.63, -3.7, std(0x9a9da4, 0.4, 0.5));
  f.wall(0.9, 0.4, 2.35, Y0 + 0.63, -3.575, box, ctx.flat);
  f.solid(1.9, 2.8, -4, -3.45);

  // The sign over the back of the ring, on two poles.
  for (const lx of [-1.9, 1.9]) ctx.solid.cyl(0.05, 0.06, 3.5, f.wx(lx, -4.7), Y0 + 1.75, f.wz(lx, -4.7), MAT.black(), 6);
  f.box(4.1, 1.24, 0.1, 0, Y0 + 3.05, -4.7, MAT.black());
  f.wall(3.9, 1.06, 0, Y0 + 3.05, -4.64, neon(ctx, "JOOKIN", "#ff3b3b", { sub: "MEMPHIS MADE · BUCK ALL NIGHT", w: 640, h: 176 }), ctx.flat);
  f.solid(-2, -1.8, -4.8, -4.6);
  f.solid(1.8, 2, -4.8, -4.6);
}

function guitarSign(ctx: BuildCtx) {
  const map = tex(
    256,
    512,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.lineWidth = 9;
      g.strokeStyle = "#ffd23a";
      g.shadowColor = "#ffb400";
      g.shadowBlur = 20;
      g.beginPath();
      g.ellipse(w / 2, h * 0.76, 82, 96, 0, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.ellipse(w / 2, h * 0.54, 56, 60, 0, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h * 0.72, 22, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.shadowColor = "#ff3b3b";
      g.strokeRect(w / 2 - 13, 40, 26, h * 0.42);
      g.strokeRect(w / 2 - 24, 10, 48, 44);
    },
    { repeat: false },
  );
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04, toneMapped: false, side: THREE.DoubleSide });
  ctx.glow.basic(mat, 0.75, 2.2);
  return mat;
}

function pinGeo(scale: number) {
  const pts: THREE.Vector2[] = [];
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.5, 0.0],
    [0.62, 0.12],
    [0.66, 0.3],
    [0.56, 0.5],
    [0.34, 0.66],
    [0.26, 0.74],
    [0.33, 0.85],
    [0.3, 0.94],
    [0.16, 1.0],
    [0.0, 1.0],
  ];
  for (const [r, y] of profile) pts.push(new THREE.Vector2(r * scale * 0.5, y * scale * 1.9));
  return new THREE.LatheGeometry(pts, 14);
}

/** Main to 2nd, MLK to Monroe: diner and gas, the studio corner, the arena, the bowl. */
function midtown(ctx: BuildCtx) {
  // Diner and gas station.
  const D = old(0, 2);
  lotSurface(ctx, D, "parking");
  const diner = rect(-119, -95, -3, 12);
  const dcx = (diner.minX + diner.maxX) / 2;
  const dcz = (diner.minZ + diner.maxZ) / 2;
  ctx.solid.box(24, 4.4, 15, dcx, Y0 + 2.2, dcz, MAT.chrome());
  ctx.solid.box(24.6, 0.5, 15.6, dcx, Y0 + 4.6, dcz, std(0xb3261c, 0.5, 0.3));
  ctx.solid.box(24.3, 0.5, 15.3, dcx, Y0 + 0.9, dcz, std(0xb3261c, 0.5, 0.3));
  const dwin = storefront(ctx, 3, "#b3261c");
  ctx.solid.wall(23, 2.6, dcx, Y0 + 2.6, diner.minZ - 0.04, dwin, YAW.north, 3, 0.72);
  ctx.solid.wall(14, 2.6, diner.maxX + 0.04, Y0 + 2.6, dcz, dwin, YAW.east, 2, 0.72);
  ctx.flat.wall(12, 2.2, dcx, Y0 + 6.4, diner.minZ + 1, neon(ctx, "901 DINER", "#ff3b3b", { sub: "OPEN ALL NIGHT", w: 640, h: 144 }), YAW.north);
  ctx.solid.box(12.4, 2.5, 0.3, dcx, Y0 + 6.4, diner.minZ + 1.2, MAT.black());
  ctx.flat.flat(24, 8, dcx, Y0 + 0.02, diner.minZ - 3, poolMat(ctx, 0xff6a5a, 0.4));
  ctx.lamps.push({ x: dcx, y: Y0 + 4, z: diner.minZ - 2, color: 0xff6a5a });
  addSolid(ctx, diner.minX, diner.maxX, diner.minZ, diner.maxZ);
  // Canopy and pumps.
  const gx = -88;
  const gz = 30;
  ctx.solid.box(16, 0.7, 10, gx, Y0 + 5.2, gz, MAT.white());
  ctx.solid.box(16.2, 0.24, 10.2, gx, Y0 + 5.0, gz, std(0x1f4a2c, 0.5));
  ctx.solid.box(15, 0.08, 9, gx, Y0 + 4.82, gz, emissiveMat(ctx, 0xfff4e0, 0.4, 3));
  for (const px of [-6.5, 6.5]) for (const pz of [-3.6, 3.6]) ctx.solid.box(0.4, 4.9, 0.4, gx + px, Y0 + 2.45, gz + pz, MAT.white());
  for (const px of [-3.6, 3.6]) {
    ctx.solid.box(0.8, 0.2, 3.4, gx + px, Y0 + 0.1, gz, MAT.concrete());
    for (const pz of [-0.9, 0.9]) {
      ctx.solid.box(0.6, 1.5, 0.5, gx + px, Y0 + 0.95, gz + pz, std(0x1f4a2c, 0.5, 0.2));
      ctx.solid.box(0.5, 0.4, 0.06, gx + px, Y0 + 1.4, gz + pz + 0.26, emissiveMat(ctx, 0xbfe0ff, 0.5, 2.4));
    }
    addSolid(ctx, gx + px - 0.5, gx + px + 0.5, gz - 1.8, gz + 1.8);
  }
  ctx.flat.flat(18, 13, gx, Y0 + 0.02, gz, poolMat(ctx, 0xfff4e0, 0.5));
  ctx.lamps.push({ x: gx, y: Y0 + 4.4, z: gz, color: 0xfff4e0 });
  midrise(ctx, rect(-119, -105, 27, 43), 4.6, "brickCream", { shops: ["east"], accent: 0x1f4a2c, variant: 0, sign: { text: "GAS & GO", color: "#39ff14", face: "east", y: 4.4, w: 8 } });

  // Soul Studio, the record shop and the mural building.
  const S = old(1, 2);
  lotSurface(ctx, S, "grass");
  midrise(ctx, rect(-55, -37, -3, 15), 9, "brickRed", { shops: ["north", "west"], accent: 0x2b2b2e, variant: 1, sign: { text: "SOUL STUDIO", color: "#ffd23a", face: "north", y: 6.2, w: 12 } });
  const guitar = guitarSign(ctx);
  ctx.flat.wall(4.4, 8.8, -54.2, Y0 + 13, -2.2, guitar, YAW.north);
  ctx.solid.cyl(0.12, 0.12, 5, -54.2, Y0 + 11.4, -2, MAT.black(), 6);
  midrise(ctx, rect(-33, -9, -3, 11), 8, "brickCream", { shops: ["north", "east"], accent: 0x6a1f4a, variant: 2, sign: { text: "901 RECORDS", color: "#ff4fd8", face: "north", y: 5.6, w: 12 } });
  const mb = rect(-55, -27, 27, 43);
  midrise(ctx, mb, 12, "brickBrown", { variant: 0 });
  mural(ctx, -41, mb.maxZ + 0.08, YAW.south, 24, 8, "love");
  mural(ctx, mb.minX - 0.08, 35, YAW.west, 13, 7, "901");
  for (const [tx, tz] of [
    [-20, 22],
    [-14, 34],
    [-46, 21],
    [-32, 19],
  ] as const) tree(ctx, tx, tz, 1.3, Y0);
  bench(ctx, -18, 28, YAW.west, Y0);
  globeLamp(ctx, -24, 24, Y0);
  for (let i = 0; i < 8; i++) bush(ctx, -23 + ctx.rand() * 12, 16 + ctx.rand() * 24, 1, Y0);

  // 901 Arena.
  const A = old(2, 2);
  lotSurface(ctx, A, "plaza");
  const af = facade(ctx, "glassBlue", 2);
  const drum = new THREE.CylinderGeometry(ARENA.r, ARENA.r, 20, 40, 1, true);
  const uv = drum.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((Math.PI * 2 * ARENA.r) / af.tileW), uv.getY(i) * (20 / af.tileH));
  ctx.solid.add(drum, af.mat, ARENA.cx, Y0 + 10, ARENA.cz);
  const dome = new THREE.SphereGeometry(ARENA.r + 0.6, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, 0.28, 1);
  ctx.solid.add(dome, std(0xcfd4da, 0.4, 0.5), ARENA.cx, Y0 + 20, ARENA.cz);
  ctx.solid.add(new THREE.CylinderGeometry(ARENA.r + 0.3, ARENA.r + 0.3, 1.4, 40, 1, true), emissiveMat(ctx, 0x3aa0ff, 0.15, 2.6), ARENA.cx, Y0 + 19.4, ARENA.cz);
  ctx.solid.add(new THREE.CylinderGeometry(ARENA.r + 0.4, ARENA.r + 0.4, 4.6, 40, 1, true), storefront(ctx, 6, "#0c1218", true), ARENA.cx, Y0 + 2.3, ARENA.cz);
  ctx.flat.wall(16, 3.4, ARENA.cx, Y0 + 9, ARENA.cz - ARENA.r - 0.5, neon(ctx, "901 ARENA", "#3aa0ff", { sub: "GRIND CITY", w: 768, h: 192 }), YAW.north);
  ctx.flat.wall(16, 3.4, ARENA.cx, Y0 + 9, ARENA.cz + ARENA.r + 0.5, neon(ctx, "901 ARENA", "#3aa0ff", { sub: "GRIND CITY", w: 768, h: 192 }), YAW.south);
  ctx.flat.flat(46, 46, ARENA.cx, Y0 + 0.02, ARENA.cz, poolMat(ctx, 0x6ab8ff, 0.3));
  const k = ARENA.r * 0.72;
  addSolid(ctx, ARENA.cx - ARENA.r, ARENA.cx + ARENA.r, ARENA.cz - k * 0.72, ARENA.cz + k * 0.72);
  addSolid(ctx, ARENA.cx - k * 0.72, ARENA.cx + k * 0.72, ARENA.cz - ARENA.r, ARENA.cz + ARENA.r);
  addSolid(ctx, ARENA.cx - k, ARENA.cx + k, ARENA.cz - k, ARENA.cz + k);
  for (const [lx, lz] of [
    [A.minX + 2, A.minZ + 2],
    [A.maxX - 2, A.minZ + 2],
    [A.minX + 2, A.maxZ - 2],
    [A.maxX - 2, A.maxZ - 2],
  ] as const) globeLamp(ctx, lx, lz, Y0, 0xbfe0ff);

  // 901 Bowl.
  const B = old(3, 2);
  lotSurface(ctx, B, "parking");
  const bw = BOWL.maxX - BOWL.minX;
  const bd = BOWL.maxZ - BOWL.minZ;
  const bcx = (BOWL.minX + BOWL.maxX) / 2;
  const bcz = (BOWL.minZ + BOWL.maxZ) / 2;
  const stucco = std(0xe9e2d2, 0.9);
  ctx.solid.box(bw, 7.4, bd, bcx, Y0 + 3.7, bcz, stucco);
  ctx.solid.flat(bw, bd, bcx, Y0 + 7.42, bcz, MAT.roof());
  ctx.solid.box(bw + 0.4, 0.9, bd + 0.4, bcx, Y0 + 6.6, bcz, std(0x1aa7a0, 0.6));
  ctx.solid.box(bw + 0.3, 0.5, bd + 0.3, bcx, Y0 + 5.6, bcz, std(0xe0457f, 0.6));
  const bf = new Frame(ctx, bcx, BOWL.frontZ, YAW.south);
  bf.wall(9, 3.6, 0, Y0 + 1.8, 0.06, storefront(ctx, 2, "#1aa7a0"), ctx.solid, 0, 1, 1);
  bf.box(11, 0.3, 3.4, 0, Y0 + 4, 1.7, std(0xe0457f, 0.6));
  bf.box(10.4, 0.1, 3, 0, Y0 + 3.82, 1.7, emissiveMat(ctx, 0xffe2c0, 0.5, 3));
  for (const s of [-1, 1]) bf.box(0.3, 3.9, 0.3, s * 5.2, Y0 + 1.95, 3.1, std(0x1aa7a0, 0.6));
  bf.flat(12, 9, 0, Y0 + 0.02, 4.4, poolMat(ctx, 0xff8ac0, 0.46), ctx.flat);
  bf.lamp(0, Y0 + 3.4, 3, 0xff8ac0);
  // Roof sign: block lettering and a giant pin.
  const lit = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.5, emissive: 0xff5ad1, emissiveIntensity: 0.1 });
  ctx.glow.emissive(lit, 0.1, 1.5);
  ctx.solid.box(26, 0.3, 0.6, bcx - 2, Y0 + 7.7, BOWL.frontZ - 1.2, MAT.black());
  blockText(ctx, "901 BOWL", bcx - 2, Y0 + 8, BOWL.frontZ - 1.2, YAW.south, 0.46, lit, 0.5);
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.35, emissive: 0xfff0d8, emissiveIntensity: 0.06 });
  ctx.glow.emissive(pinMat, 0.06, 0.9);
  ctx.solid.add(pinGeo(4.2), pinMat, BOWL.maxX - 4, Y0 + 7.4, BOWL.frontZ - 3);
  ctx.solid.add(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 14, 1, true), std(0xc8261c, 0.5), BOWL.maxX - 4, Y0 + 13.4, BOWL.frontZ - 3);
  ctx.solid.add(new THREE.SphereGeometry(1.5, 16, 12), std(0x16161a, 0.25, 0.6), BOWL.maxX - 8.4, Y0 + 8.9, BOWL.frontZ - 3);
  addSolid(ctx, BOWL.minX, BOWL.maxX, BOWL.minZ, BOWL.maxZ);
  const stripe = paintMat(0xe8e6de, 0.7);
  for (let x = B.minX + 4; x <= B.maxX - 3; x += 3) {
    if (Math.abs(x - bcx) < 6) continue;
    ctx.flat.flat(0.12, 5.2, x, Y0 + 0.012, B.maxZ - 3.2, stripe);
  }
  return { bowlDoor: { x: BOWL.doorX, z: BOWL.frontZ + 1.2 }, diner: { x: dcx, z: diner.minZ - 2 } };
}

/** Orange Mound, between Lamar and Park Avenue. Bungalows on both streets, Benji's place, the church, the corner store. */
function neighborhood(ctx: BuildCtx) {
  let homeDoor = { x: HOME.x, z: HOME.z };
  let homeWalk = { x: HOME.x, z: HOME.z };
  let n = 0;
  for (let c = 0; c < 4; c++) {
    const L = old(c, OM_ROW);
    if (c === 3) {
      // The Fun House has the whole block: hall on Lamar, karts behind.
      lotSurface(ctx, L, "concrete");
      buildFunExterior(ctx);
      continue;
    }
    if (c === 0) {
      // The west block is the park. The six bungalows that stood here keep their numbers, so every other house looks as it did.
      buildPark(ctx);
      n += 6;
      continue;
    }
    lotSurface(ctx, L, "grass");
    const xs = [L.minX + 8, (L.minX + L.maxX) / 2, L.maxX - 8];
    // Park Avenue side. On the two middle blocks this is the rec grounds now: the three bungalows
    // are still dreamt up, in their old order, so every other house and tree in the city is where
    // it was. They are just not built.
    const south = c === 1 || c === 2 ? { ...makeCtx(0), rand: ctx.rand } : ctx;
    for (const x of xs) house(south, x, 97.4 + OM, YAW.south, n++);
    // Back fences and yard trees.
    for (let x = L.minX + 3; x < L.maxX - 2; x += 7) {
      if (ctx.rand() > 0.35) tree(ctx, x + ctx.rand() * 3, 83 + OM + ctx.rand() * 3, 1.1 + ctx.rand() * 0.4, Y0, c === 1);
    }
    ctx.solid.add(tiledBox(L.maxX - L.minX - 2, 1.7, 0.1, 1.7), painted("fence", 0xc9a98a, 0.9), (L.minX + L.maxX) / 2, Y0 + 0.85, 84.5 + OM);
    addSolid(ctx, L.minX + 1, L.maxX - 1, 84.4 + OM, 84.6 + OM);
    if (c === 1) {
      house(ctx, xs[0]!, 70.6 + OM, YAW.north, n++);
      const h = house(ctx, HOME.x, HOME.z, YAW.north, 4, { w: HOME.w, d: HOME.d, hero: true });
      homeDoor = h.door;
      homeWalk = h.walk;
      house(ctx, xs[2]!, 70.6 + OM, YAW.north, n++);
      // Driveway beside the house, where the coupe lives.
      ctx.ground.flat(4, 12, HOME.x + 8.6, Y0 + 0.008, 67 + OM, lotDrive());
    }
    if (c === 2) {
      midrise(ctx, rect(9, 25, 61 + OM, 75 + OM), 5, "brickCream", { shops: ["north", "west"], accent: 0x7a1f1f, variant: 2, sign: { text: "LAMAR MART", color: "#ff8a1e", face: "north", y: 4.6, w: 10 } });
      church(ctx, 42, 72 + OM);
    }
  }
  buildRec(ctx);
  return { homeDoor, homeWalk };
}

let drive: THREE.Material | null = null;
function lotDrive() {
  if (!drive) {
    drive = new THREE.MeshStandardMaterial({ color: 0xa09a90, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  return drive;
}

export function resetBlocks() {
  resetRec();
  drive = null;
  resetPark();
  resetParkArt();
}

function church(ctx: BuildCtx, x: number, z: number) {
  const white = std(0xf1ede4, 0.85);
  const roof = std(0x30343a, 0.9);
  const f = new Frame(ctx, x, z, YAW.north);
  f.box(11, 6, 17, 0, Y0 + 3, 0, white);
  const run = 5.9;
  const rise = 3.6;
  const len = Math.hypot(run, rise);
  const pitch = Math.atan2(rise, run);
  f.add(new THREE.BoxGeometry(len, 0.16, 17.8), roof, run / 2, Y0 + 6 + rise / 2, 0, ctx.solid, 0, 0, -pitch);
  f.add(new THREE.BoxGeometry(len, 0.16, 17.8), roof, -run / 2, Y0 + 6 + rise / 2, 0, ctx.solid, 0, 0, pitch);
  f.box(3.4, 10, 3.4, 0, Y0 + 5, 9.6, white);
  f.add(new THREE.ConeGeometry(2.5, 6, 4), roof, 0, Y0 + 13, 9.6, ctx.solid, Math.PI / 4);
  f.box(0.16, 1.6, 0.16, 0, Y0 + 16.6, 9.6, MAT.gold());
  f.box(0.9, 0.16, 0.16, 0, Y0 + 16.9, 9.6, MAT.gold());
  f.box(1.6, 2.6, 0.12, 0, Y0 + 1.3, 11.34, std(0x5a2a1c, 0.6));
  const glass = emissiveMat(ctx, 0xffb45a, 0.25, 2.2);
  for (const lz of [-5, -1, 3]) {
    f.box(0.1, 2.8, 1.1, 5.52, Y0 + 3.4, lz, glass);
    f.box(0.1, 2.8, 1.1, -5.52, Y0 + 3.4, lz, glass);
  }
  f.box(1.2, 1.2, 0.1, 0, Y0 + 7.4, 11.34, glass);
  f.wall(4.4, 1, 0, Y0 + 4.4, 11.36, sign("NEW HOPE", "#17110e", "#f1ede4", { sub: "ALL ARE WELCOME", w: 384, h: 96 }), ctx.flat);
  f.flat(6, 6, 0, Y0 + 0.02, 14, poolMat(ctx, 0xffb46a, 0.32), ctx.flat);
  f.solid(-5.5, 5.5, -8.5, 11.3);
}
