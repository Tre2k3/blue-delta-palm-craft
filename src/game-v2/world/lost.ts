import * as THREE from "three";
import { rng } from "../core/util";
import { brickTex, paintMat, tex } from "../gfx/tex";
import { lotSurface } from "./buildings";
import { Frame, MAT, bush, emissiveMat, neon, poolMat, std, storefront, tiledBox, tree, type BuildCtx } from "./kit";
import { BADGE, STAR, bigStarSign, cartGeo, seesselsBadge } from "./groceries";
import { dressDeck, towerFront } from "./ascend";
import { DECKS, CURB, SITES, TOWER_YARD, siteFrame, type Rect, type Site } from "./map";

const Y0 = CURB;
const SCRIPT = '"Yellowtail", "Brush Script MT", "Segoe Script", cursive';
const BLOCK = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';

/**
 * Lost Memphis: the places people still talk about, put back where the city had a block to
 * spare, each from what is known of how it looked. Every sign is lettered here, on a canvas;
 * the ones that were lit come up with the rest of the city's neon at night.
 */

export function frameOf(ctx: BuildCtx, s: Site) {
  const f = siteFrame(s);
  return new Frame(ctx, f.ox, f.oz, f.yaw);
}

/** A painted face that glows a little after dark, the way a backlit sign does. */
export function lit(ctx: BuildCtx, map: THREE.Texture, lo = 0.88, hi = 1.35, cut = false) {
  const m = new THREE.MeshBasicMaterial({ map, toneMapped: false, alphaTest: cut ? 0.5 : 0, side: cut ? THREE.DoubleSide : THREE.FrontSide });
  ctx.glow.basic(m, lo, hi);
  return m;
}

/** A picture of a sign with soft edges, laid on its wall. */
function decal(ctx: BuildCtx, map: THREE.Texture) {
  const m = lit(ctx, map, 0.96, 1);
  m.transparent = true;
  m.depthWrite = false;
  return m;
}

/** Text as big as it fits. */
export function fit(g: CanvasRenderingContext2D, text: string, maxW: number, px: number, font: string) {
  let s = px;
  g.font = font.replace("%", String(s));
  while (g.measureText(text).width > maxW && s > 8) {
    s -= 2;
    g.font = font.replace("%", String(s));
  }
}

/** Weathering: a few thousand faint specks. */
function grime(g: CanvasRenderingContext2D, w: number, h: number, seed: number, n = 900, a = 0.08) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${a * r()})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
}

/** The history plaque on its post, by the walk, its face to the street. */
export function plaque(ctx: BuildCtx, s: Site) {
  const f = frameOf(ctx, s);
  const { lx, lz } = s.plaque;
  const post = std(0x2a1c12, 0.6, 0.3);
  const gold = MAT.gold();
  f.add(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 8), post, lx, Y0 + 0.75, lz);
  f.box(1.02, 0.74, 0.07, lx, Y0 + 1.72, lz, post);
  f.box(1.08, 0.05, 0.09, lx, Y0 + 2.1, lz, gold);
  f.box(1.08, 0.05, 0.09, lx, Y0 + 1.35, lz, gold);
  const map = tex(
    384,
    256,
    (g, w, h) => {
      g.fillStyle = "#3a2416";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#d8a93a";
      g.lineWidth = 6;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#d8a93a";
      fit(g, s.kicker, w - 60, 30, `400 %px ${BLOCK}`);
      g.fillText(s.kicker, w / 2, 52);
      g.fillStyle = "#f0dcb0";
      fit(g, s.name.toUpperCase(), w - 50, 70, `400 %px ${BLOCK}`);
      g.fillText(s.name.toUpperCase(), w / 2, 124);
      g.font = `400 26px ${BLOCK}`;
      g.fillStyle = "rgba(240,220,176,0.7)";
      g.fillText("MEMPHIS, TENN.", w / 2, 196);
    },
    { repeat: false },
  );
  const mat = new THREE.MeshBasicMaterial({ map });
  f.wall(0.96, 0.68, lx, Y0 + 1.72, lz + 0.04, mat, ctx.flat);
  f.wall(0.96, 0.68, lx, Y0 + 1.72, lz - 0.04, mat, ctx.flat, Math.PI);
  f.add(new THREE.SphereGeometry(0.07, 10, 8), gold, lx, Y0 + 2.2, lz);
  f.solid(lx - 0.12, lx + 0.12, lz - 0.12, lz + 0.12);
}

/** A tall lot light: pole, a lit head, its pool. */
export function lotLight(ctx: BuildCtx, f: Frame, lx: number, lz: number, color = 0xfff0d0) {
  f.add(new THREE.CylinderGeometry(0.1, 0.16, 8, 6), MAT.steel(), lx, Y0 + 4, lz);
  f.box(1.4, 0.22, 0.5, lx, Y0 + 8.05, lz, MAT.steel());
  f.box(1.2, 0.08, 0.4, lx, Y0 + 7.92, lz, emissiveMat(ctx, color, 0.2, 2.6));
  f.flat(12, 12, lx, Y0 + 0.03, lz, poolMat(ctx, color, 0.36), ctx.flat);
  f.lamp(lx, Y0 + 7.4, lz, color);
  f.solid(lx - 0.2, lx + 0.2, lz - 0.2, lz + 0.2);
}

/** Painted bays across a lot, `len` deep, from lx0 to lx1 at depth lz. */
export function bays(ctx: BuildCtx, f: Frame, lx0: number, lx1: number, lz: number, len = 5, paint?: THREE.Material) {
  const m = paint ?? paintMat(0xe8e6de, 0.7);
  for (let x = lx0; x <= lx1; x += 3) f.flat(0.12, len, x, Y0 + 0.012, lz, m, ctx.flat);
}

/** Letters cut out on a clear board: what a box-letter sign looks like from the lot. */
function letters(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 1024, h = 192) {
  return tex(
    w,
    h,
    (g, W, H) => {
      g.clearRect(0, 0, W, H);
      draw(g, W, H);
    },
    { repeat: false, aniso: 8 },
  );
}

// ------------------------------------------------------------------ Cherokee Lanes

/**
 * The arrow on Lamar: a weathered slate-green panel cut as an arrow pointing left, "Cherokee" in
 * white script over LANES in white block capitals with a dark edge, fletching at the tail, up on
 * two tall grey posts. Under it a blank white panel, then two letter boards.
 */
const ARROW = {
  body: [
    [-7.5, 0],
    [-5.2, 1.6],
    [6, 1.6],
    [6, -1.6],
    [-5.2, -1.6],
  ],
  top: [
    [3, 1.6],
    [5.6, 1.6],
    [7.8, 3.1],
    [5.2, 3.1],
  ],
  bottom: [
    [3, -1.6],
    [5.6, -1.6],
    [7.8, -3.1],
    [5.2, -3.1],
  ],
};
const AU0 = -7.6;
const AU1 = 7.9;
const AV = 3.2;

function arrowFace(flip: boolean) {
  const W = 1024;
  const H = 424;
  return tex(
    W,
    H,
    (g) => {
      g.clearRect(0, 0, W, H);
      const P = (u: number, v: number): [number, number] => [((flip ? AU1 - u : u - AU0) / (AU1 - AU0)) * W, ((AV - v) / (2 * AV)) * H];
      const poly = (pts: number[][]) => {
        g.beginPath();
        pts.forEach(([u, v], i) => (i ? g.lineTo(...P(u!, v!)) : g.moveTo(...P(u!, v!))));
        g.closePath();
      };
      for (const part of [ARROW.top, ARROW.bottom, ARROW.body]) {
        poly(part);
        const grd = g.createLinearGradient(0, 0, 0, H);
        grd.addColorStop(0, "#7d9690");
        grd.addColorStop(1, "#5d756f");
        g.fillStyle = grd;
        g.fill();
        g.strokeStyle = "#e9ece6";
        g.lineWidth = 6;
        g.stroke();
      }
      // Feather lines on the vanes.
      g.strokeStyle = "rgba(233,236,230,0.55)";
      g.lineWidth = 3;
      for (const s of [1, -1])
        for (let k = 0; k < 4; k++) {
          const a = P(3.6 + k * 0.6, s * 1.7);
          const b = P(5.4 + k * 0.6, s * 3.0);
          g.beginPath();
          g.moveTo(...a);
          g.lineTo(...b);
          g.stroke();
        }
      grime(g, W, H, flip ? 7 : 3, 1400, 0.1);
      // The lettering: always the right way round, whichever side it is seen from.
      g.textAlign = "center";
      g.textBaseline = "middle";
      const [cx] = P(flip ? 0.6 : -0.6, 0);
      g.fillStyle = "#ffffff";
      fit(g, "Cherokee", 560, 118, `400 %px ${SCRIPT}`);
      g.shadowColor = "rgba(0,0,0,0.35)";
      g.shadowBlur = 6;
      g.fillText("Cherokee", cx, P(0, 0.62)[1]);
      g.shadowBlur = 0;
      fit(g, "LANES", 520, 112, `400 %px ${BLOCK}`);
      g.lineJoin = "round";
      g.lineWidth = 12;
      g.strokeStyle = "#1b2224";
      g.strokeText("L A N E S", cx, P(0, -0.86)[1]);
      g.fillStyle = "#ffffff";
      g.fillText("L A N E S", cx, P(0, -0.86)[1]);
    },
    { repeat: false, aniso: 8 },
  );
}

function cherokeeSign(ctx: BuildCtx, f: Frame, sx: number, sz: number) {
  const slate = std(0x5f7672, 0.85);
  const shapes = [ARROW.body, ARROW.top, ARROW.bottom].map((pts) => new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))));
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.4, bevelEnabled: false });
  geo.translate(0, 0, -0.2);
  const cy = Y0 + 8.6;
  f.add(geo, slate, sx, cy, sz);
  const uc = (AU0 + AU1) / 2;
  f.wall(AU1 - AU0, AV * 2, sx + uc, cy, sz + 0.21, lit(ctx, arrowFace(false), 0.9, 1.35, true), ctx.flat);
  f.wall(AU1 - AU0, AV * 2, sx + uc, cy, sz - 0.21, lit(ctx, arrowFace(true), 0.9, 1.35, true), ctx.flat, Math.PI);
  // Two tall grey posts behind it.
  const steel = std(0x8d9396, 0.55, 0.5);
  for (const u of [-3, 1.6]) {
    f.add(new THREE.CylinderGeometry(0.26, 0.3, cy + 1.6, 10), steel, sx + u, (cy + 1.6) / 2, sz - 0.5);
    f.solid(sx + u - 0.32, sx + u + 0.32, sz - 0.82, sz - 0.18);
  }
  // The blank white panel, and the two letter boards under it.
  const white = new THREE.MeshBasicMaterial({ color: 0xf2f1ea, toneMapped: false });
  ctx.glow.basic(white, 0.85, 1.25);
  f.box(6.4, 1.6, 0.3, sx - 0.8, cy - 2.55, sz - 0.1, white);
  const rows: [string, number][] = [
    ["SNACK BAR · COFFEE SHOP", cy - 3.95],
    ["SPECIAL RATES AFTER MID-NIGHT", cy - 4.9],
  ];
  for (const [text, y] of rows) {
    const board = lit(ctx, tex(1024, 112, (g, w, h) => {
      g.fillStyle = "#f4f2ea";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#c8c6be";
      g.lineWidth = 4;
      for (let k = 1; k < 3; k++) {
        g.beginPath();
        g.moveTo(0, (h * k) / 3);
        g.lineTo(w, (h * k) / 3);
        g.stroke();
      }
      g.fillStyle = "#141414";
      g.textAlign = "center";
      g.textBaseline = "middle";
      fit(g, text, w - 40, 92, `400 %px ${BLOCK}`);
      g.fillText(text, w / 2, h / 2 + 4);
    }, { repeat: false, aniso: 8 }), 0.9, 1.25);
    f.box(7.2, 0.84, 0.14, sx - 0.8, y, sz - 0.1, MAT.black());
    f.wall(7, 0.76, sx - 0.8, y, sz - 0.02, board, ctx.flat);
    f.wall(7, 0.76, sx - 0.8, y, sz - 0.18, board, ctx.flat, Math.PI);
  }
  f.flat(14, 10, sx, Y0 + 0.03, sz + 2, poolMat(ctx, 0xd8f0ea, 0.3), ctx.flat);
  f.lamp(sx, cy - 2, sz + 2.5, 0xe8f4ff);
}

export function cherokeeLanes(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.cherokee;
  const f = frameOf(ctx, s);
  const x0 = -36;
  const x1 = 40;
  const z0 = -44;
  const z1 = -20;
  const h = 6.4;
  const cx = (x0 + x1) / 2;
  const block = std(0xe4dccb, 0.9);
  f.box(x1 - x0, h, z1 - z0, cx, Y0 + h / 2, (z0 + z1) / 2, block);
  f.box(x1 - x0 + 0.6, 0.45, z1 - z0 + 0.6, cx, Y0 + h + 0.1, (z0 + z1) / 2, MAT.darkConcrete());
  const teal = std(0x5d7773, 0.7);
  f.box(x1 - x0 + 0.2, 1.4, 0.3, cx, Y0 + h - 0.9, z1 + 0.15, teal);
  const ex = 8;
  // Rust-red block panels down the long front, the glass doors in the middle.
  const rust = std(0x8c4a2c, 0.85);
  for (let x = x0 + 4; x < x1 - 2; x += 6) if (Math.abs(x - ex) > 8.5) f.box(2, 3.8, 0.12, x, Y0 + 2.4, z1 + 0.07, rust);
  f.wall(12, 3.4, ex, Y0 + 1.7, z1 + 0.08, storefront(ctx, 4, "#1d2f55", true), ctx.solid, 0, 3, 1);
  f.box(16, 0.35, 5, ex, Y0 + 3.9, z1 + 2.5, teal);
  f.box(15.4, 0.08, 4.6, ex, Y0 + 3.7, z1 + 2.5, emissiveMat(ctx, 0xffe2c0, 0.4, 2.6));
  for (const s2 of [-7.4, 7.4]) {
    f.box(0.3, 3.8, 0.3, ex + s2, Y0 + 1.9, z1 + 4.7, MAT.white());
    f.solid(ex + s2 - 0.2, ex + s2 + 0.2, z1 + 4.5, z1 + 4.9);
  }
  f.wall(11, 1.25, ex, Y0 + h - 0.9, z1 + 0.32, neon(ctx, "BOWLING", "#5ae0ff", { w: 640, h: 144, border: false }), ctx.flat);
  f.wall(9, 1, x0 + 10, Y0 + h - 0.9, z1 + 0.32, neon(ctx, "50 LANES", "#ff5a36", { w: 640, h: 112, border: false }), ctx.flat);
  f.flat(16, 9, ex, Y0 + 0.02, z1 + 4, poolMat(ctx, 0xffd8b0, 0.42), ctx.flat);
  f.lamp(ex, Y0 + 3.4, z1 + 3, 0xffd8b0);
  f.solid(x0, x1, z0, z1);
  cherokeeSign(ctx, f, -32, -3.4);
  bays(ctx, f, -20, 42, -16);
  bays(ctx, f, -20, 42, -6);
  lotLight(ctx, f, 24, -11);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ The Enchanted Shoe

/** Half the shoe's width at a station along it: heel at -8, waist, the broad round toe out to 8.5. */
function shoeHalf(x: number) {
  if (x > 3.4) return 4.1 * Math.pow(Math.max(0, 1 - Math.pow((x - 3.4) / 5.1, 2.3)), 1 / 2.3);
  if (x < -5.6) return 3.9 * Math.pow(Math.max(0, 1 - Math.pow((-5.6 - x) / 2.4, 2.6)), 1 / 2.6);
  const t = (x + 5.6) / 9;
  return 3.9 + 0.2 * t - 0.35 * Math.sin(Math.PI * t);
}
/** The dark welt: high round the toe, falling in one long curve to the ground at the heel. */
function weltY(x: number) {
  const t = Math.min(1, Math.max(0, (x + 7) / 13));
  return 0.7 + 2.9 * t * t * (3 - 2 * t);
}
/** The top line of the shoe: the bulb of the toe, the dip behind it, the instep climbing to the house. */
function shoeTop(x: number) {
  const over = x > 1.4 ? 6.2 + 0.55 * Math.sin((Math.PI * Math.min(1, (x - 1.4) / 3.4)) / 2) : 6.2 + Math.min(1.7, (1.4 - x) * (1.4 - x) * 0.42);
  const w = weltY(x);
  const cap = x > 3.4 ? Math.pow(Math.max(0, 1 - Math.pow((x - 3.4) / 5.1, 2.3)), 1 / 2.3) : x < -5.6 ? shoeHalf(x) / 3.9 : 1;
  return w + (over - w) * cap;
}
/** Stations along the shoe, close together where it rounds off at either end. */
const SHOE_X = Array.from({ length: 49 }, (_, i) => 0.25 - 8.25 * Math.cos((Math.PI * i) / 48));

/** A skin over rows of points, every row the same length. */
function skin(rows: [number, number, number][][]) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = rows[0]!.length;
  rows.forEach((row) => row.forEach(([x, y, z]) => (pos.push(x, y, z), uv.push((x + z) / 6, y / 6))));
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < n - 1; k++) {
      const a = i * n + k;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Painted stucco gone a little warm and streaked with the weather. */
function stucco() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = "#f3e8d6";
    g.fillRect(0, 0, w, h);
    const r = rng(1965);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = r() > 0.5 ? "rgba(255,252,244,0.25)" : "rgba(176,150,118,0.09)";
      g.beginPath();
      g.arc(r() * w, r() * h, 2 + r() * 9, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Dark wooden shingles. */
function shakes() {
  return tex(128, 128, (g, w, h) => {
    g.fillStyle = "#1e1612";
    g.fillRect(0, 0, w, h);
    const r = rng(44);
    for (let row = 0; row < 4; row++)
      for (let i = -1; i < 6; i++) {
        const v = 40 + r() * 16;
        g.fillStyle = `rgb(${v + 12},${v},${v - 8})`;
        g.fillRect(i * 24 + (row % 2) * 12, row * 32, 22, 29);
      }
  });
}

/**
 * From a photograph of it: a cream stucco shoe with a great round toe, a dark welt sweeping down
 * from the toe to the heel, and a steep dark-roofed gable standing up out of the ankle, with a
 * shuttered window, an iron balcony and the bow of the laces under it.
 */
export function enchantedShoe(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.shoe;
  const f = frameOf(ctx, s);
  const sz = -15;
  const base = Y0;
  const cream = new THREE.MeshStandardMaterial({ map: stucco(), roughness: 0.92, side: THREE.DoubleSide });
  const dark = std(0x2a1c16, 0.8);
  const darkSkin = new THREE.MeshStandardMaterial({ color: 0x2a1c16, roughness: 0.8, side: THREE.DoubleSide });
  // The upper, welt to welt over the top.
  const arc = 28;
  const bend = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  f.add(
    skin(
      SHOE_X.map((x) => {
        const w = shoeHalf(x);
        const y0 = weltY(x);
        const top = shoeTop(x);
        // Rounder over the toe, straighter-sided toward the heel.
        const e = x > 2 ? 0.88 : 0.6;
        return Array.from({ length: arc + 1 }, (_, k): [number, number, number] => {
          const a = (Math.PI * k) / arc;
          return [x, y0 + (top - y0) * Math.pow(Math.max(0, Math.sin(a)), e), w * bend(Math.cos(a), e)];
        });
      }),
    ),
    cream,
    0,
    base,
    sz,
  );
  // Round the outline once, for the sole under it and the welt standing proud of it.
  const outline = [...SHOE_X.map((x) => [x, shoeHalf(x)] as const), ...[...SHOE_X].reverse().slice(1).map((x) => [x, -shoeHalf(x)] as const)];
  const ring = (grow: number, y: (x: number) => number) =>
    outline.map(([x, z]): [number, number, number] => [0.25 + (x - 0.25) * (1 + grow / 8.25), y(x), z * (1 + grow / 4)]);
  f.add(skin([ring(-0.45, () => 0), ring(0.02, (x) => weltY(x))]), cream, 0, base, sz);
  f.add(
    skin([ring(0, (x) => weltY(x) - 0.34), ring(0.3, (x) => weltY(x) - 0.3), ring(0.3, (x) => weltY(x) + 0.26), ring(-0.06, (x) => weltY(x) + 0.36)]),
    darkSkin,
    0,
    base,
    sz,
  );
  // The house up out of the ankle: its gable looks down over the toe.
  const eave = 8;
  const rise = 5.6;
  const hw = 3.3;
  const x0 = -7.3;
  const x1 = -0.5;
  const front = new THREE.Shape([
    new THREE.Vector2(-hw - 0.15, 3),
    new THREE.Vector2(hw + 0.15, 3),
    new THREE.Vector2(hw, eave),
    new THREE.Vector2(0, eave + rise),
    new THREE.Vector2(-hw, eave),
  ]);
  const house = new THREE.ExtrudeGeometry(front, { depth: x1 - x0, bevelEnabled: false });
  const huv = house.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < huv.count; i++) huv.setXY(i, huv.getX(i) / 6, huv.getY(i) / 6);
  house.rotateY(Math.PI / 2);
  f.add(house, cream, x0, base, sz);
  const roof = new THREE.MeshStandardMaterial({ map: shakes(), roughness: 0.95 });
  const pitch = Math.atan2(rise, hw);
  const run = Math.hypot(rise, hw) + 1.5;
  const len = x1 - x0 + 2.4;
  const mid = (x0 + x1) / 2 + 0.4;
  for (const side of [1, -1]) {
    const cy = eave + rise + 0.12 - (Math.sin(pitch) * run) / 2;
    const cz = (Math.cos(pitch) * run) / 2;
    f.add(tiledBox(len, 0.26, run, 2), roof, mid, base + cy, sz + side * cz, ctx.solid, 0, side * pitch);
    // Scalloped boards down the edge of the gable, front and back.
    for (const ex of [mid + len / 2 - 0.06, mid - len / 2 + 0.06]) {
      f.add(new THREE.BoxGeometry(0.16, 0.42, run), dark, ex, base + cy - 0.24, sz + side * (cz - 0.1), ctx.solid, 0, side * pitch);
      const n = 13;
      for (let i = 0; i < n; i++) {
        const d = ((i + 0.5) / n) * run;
        const scallop = new THREE.CylinderGeometry(0.27, 0.27, 0.12, 12);
        scallop.rotateZ(Math.PI / 2);
        f.add(scallop, dark, ex, base + eave + rise - 0.42 - Math.sin(pitch) * d, sz + side * (Math.cos(pitch) * d - 0.24));
      }
    }
  }
  // The crooked chimney.
  const brick = MAT.brick("#7a4a38", 2);
  f.add(new THREE.BoxGeometry(0.95, 3.4, 0.95), brick, -5.4, base + eave + 4.6, sz + 1.7, ctx.solid, 0, 0, 0.15);
  f.add(new THREE.BoxGeometry(0.84, 1.3, 0.84), brick, -5.76, base + eave + 6.7, sz + 1.7, ctx.solid, 0, 0, -0.22);
  // The window in the gable, its dark shutters, and the iron balcony across it.
  const glass = emissiveMat(ctx, 0xffd9a0, 0.12, 2);
  const wy = base + 9.9;
  const east = Math.PI / 2;
  f.wall(1.7, 2, x1 + 0.06, wy, sz, std(0x2c3a48, 0.2, 0.3), ctx.solid, east);
  f.wall(0.78, 1.8, x1 + 0.08, wy, sz + 0.42, glass, ctx.solid, east);
  f.wall(0.78, 1.8, x1 + 0.08, wy, sz - 0.42, glass, ctx.solid, east);
  for (const y of [-1, 1]) f.box(0.12, 0.12, 1.9, x1 + 0.08, wy + y, sz, MAT.white());
  for (const z of [-0.86, 0, 0.86]) f.box(0.12, 2, 0.09, x1 + 0.08, wy, sz + z, MAT.white());
  for (const z of [-1.2, 1.2]) f.box(0.14, 2.2, 0.56, x1 + 0.1, wy, sz + z, dark);
  const rail = x1 + 0.75;
  for (const y of [-0.95, 0.15]) {
    f.box(0.07, 0.07, 4.6, rail, wy + y, sz, dark);
    for (const z of [-2.3, 2.3]) f.box(0.75, 0.07, 0.07, rail - 0.37, wy + y, sz + z, dark);
  }
  for (let i = 0; i <= 8; i++) f.box(0.06, 1.35, 0.06, rail, wy - 0.4, sz - 2.3 + i * 0.575, dark);
  // The laces: the bow and its loose ends in dark relief under the window, crossing down onto the instep.
  const lace = (pts: [number, number, number][], r = 0.12) =>
    f.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 24, r, 6), dark, 0, base, sz);
  const over = (x: number, z: number): [number, number, number] => {
    const w = shoeHalf(x);
    const e = x > 2 ? 0.88 : 0.6;
    const c = Math.pow(Math.min(1, Math.abs(z) / w), 1 / e);
    return [x, weltY(x) + (shoeTop(x) - weltY(x)) * Math.pow(Math.sqrt(1 - c * c), e) + 0.07, z];
  };
  for (const d of [1, -1]) {
    lace([[x1 + 0.12, 8.25, 0], [x1 + 0.2, 8.72, d * 0.7], [x1 + 0.2, 8.5, d * 1.5], [x1 + 0.2, 8.05, d * 1.35], [x1 + 0.12, 8.2, 0]]);
    lace([[x1 + 0.14, 8.2, 0], over(-0.1, d * 0.9), over(0.35, d * 1.6), over(0.7, d * 1.5)]);
    for (const x of [0.1, 0.9, 1.7]) lace([over(x, d * 1.35), over(x + 0.4, 0), over(x + 0.8, -d * 1.35)]);
  }
  // A door on either side of the heel, each in its own little stucco porch.
  const wood = std(0x3a241a, 0.75);
  for (const side of [1, -1]) {
    const zf = sz + side * 4.35;
    const turn = side > 0 ? 0 : Math.PI;
    f.box(2.3, 3.1, 1.3, -4, base + 1.55, zf - side * 0.65, cream);
    f.box(2.7, 0.22, 1.6, -4, base + 3.2, zf - side * 0.6, dark);
    f.box(1.6, 2.5, 0.08, -4, base + 1.25, zf, dark);
    f.wall(1.36, 2.36, -4, base + 1.2, zf + side * 0.05, wood, ctx.solid, turn);
    f.add(new THREE.SphereGeometry(0.07, 6, 5), MAT.gold(), -4 + 0.45 * side, base + 1.2, zf + side * 0.1);
    // A small shuttered window over it.
    const zw = sz + side * 3.42;
    f.wall(1.1, 1.3, -4, base + 7.1, sz + side * 3.62, glass, ctx.solid, turn);
    f.box(1.3, 1.5, 0.5, -4, base + 7.1, zw - side * 0.08, dark);
    for (const u of [-0.95, 0.95]) f.box(0.45, 1.5, 0.12, -4 + u, base + 7.1, sz + side * 3.62, dark);
    f.flat(4, 4, -4, Y0 + 0.03, zf + side * 1.4, poolMat(ctx, 0xffc46a, 0.4), ctx.flat);
  }
  f.solid(-8.2, 8.7, sz - 4.3, sz + 4.3);
  // The walk up to the door on the street side, the grass and a few bushes.
  f.flat(1.8, 10.2, -4, Y0 + 0.02, -5.4, std(0xb8b0a0, 0.95), ctx.ground);
  for (const [bx, bz] of [
    [-10.5, -11],
    [-14, -22],
    [13, -24],
  ] as const) bush(ctx, f.wx(bx, bz), f.wz(bx, bz), 1, Y0);
  tree(ctx, f.wx(-17, -36), f.wz(-17, -36), 1.2, Y0);
  tree(ctx, f.wx(16, -38), f.wz(16, -38), 1.1, Y0);
  f.lamp(3, Y0 + 6, sz + 8, 0xfff0d8);
  f.lamp(-4, Y0 + 3, sz + 6, 0xffd9a0);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Super D and Ike's

export function superDIkes(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.superd;
  const f = frameOf(ctx, s);
  const z0 = -44;
  const z1 = -22;
  const h = 6.2;
  f.box(84, h, z1 - z0, 0, Y0 + h / 2, (z0 + z1) / 2, std(0xcdb79a, 0.9));
  f.box(84.4, 0.4, z1 - z0 + 0.4, 0, Y0 + h + 0.05, (z0 + z1) / 2, MAT.darkConcrete());
  // The covered walk: a deep fascia on square columns, a lit soffit under it.
  const fascia = std(0x6a4a34, 0.8);
  f.box(84, 2.3, 0.5, 0, Y0 + 4.9, z1 + 3.2, fascia);
  f.box(84, 0.2, 3.4, 0, Y0 + 3.72, z1 + 1.7, std(0xe9e2d2, 0.8));
  f.box(83, 0.06, 3, 0, Y0 + 3.6, z1 + 1.7, emissiveMat(ctx, 0xfff4e0, 0.3, 2.2));
  for (let x = -41; x <= 41.01; x += 7.5) {
    f.box(0.5, 3.7, 0.5, x, Y0 + 1.85, z1 + 3.1, MAT.white());
    f.solid(x - 0.3, x + 0.3, z1 + 2.8, z1 + 3.4);
  }
  f.box(0.4, h, z1 - z0 + 3.4, 0, Y0 + h / 2, (z0 + z1 + 3.4) / 2, std(0xb8a284, 0.9));
  f.wall(38, 3.4, -21, Y0 + 1.7, z1 + 0.06, storefront(ctx, 1, "#7a1f1f"), ctx.solid, 0, 4, 1);
  f.wall(38, 3.4, 21, Y0 + 1.7, z1 + 0.06, storefront(ctx, 2, "#1d2f55"), ctx.solid, 0, 4, 1);
  f.wall(4, 0.8, -32, Y0 + 2.9, z1 + 0.1, neon(ctx, "PHARMACY", "#ff3b3b", { w: 512, h: 112, border: false }), ctx.flat);
  f.wall(4.4, 0.8, 32, Y0 + 2.9, z1 + 0.1, neon(ctx, "OPEN", "#5ac8ff", { w: 512, h: 112 }), ctx.flat);
  // The box letters on the fascia.
  const superD = letters((g, w, H) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, "SUPER D DRUGS", w - 30, 170, `400 %px ${BLOCK}`);
    g.lineJoin = "round";
    g.lineWidth = 14;
    g.strokeStyle = "#ffffff";
    g.strokeText("SUPER D DRUGS", w / 2, H / 2 + 6);
    g.fillStyle = "#e0262a";
    g.fillText("SUPER D DRUGS", w / 2, H / 2 + 6);
  });
  const ikes = letters((g, w, H) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `400 186px ${BLOCK}`;
    g.lineJoin = "round";
    g.lineWidth = 14;
    g.strokeStyle = "#ffd23a";
    g.strokeText("IKE'S", w * 0.3, H / 2 + 8);
    g.fillStyle = "#1f5fd0";
    g.fillText("IKE'S", w * 0.3, H / 2 + 8);
    g.font = `400 84px ${BLOCK}`;
    g.lineWidth = 8;
    g.strokeStyle = "#1f5fd0";
    for (const [t, y] of [
      ["DEEP DISCOUNT", H * 0.3],
      ["DRUG", H * 0.74],
    ] as const) {
      g.strokeText(t, w * 0.74, y);
      g.fillStyle = "#ffd23a";
      g.fillText(t, w * 0.74, y);
    }
  });
  f.wall(12.8, 2.4, -21, Y0 + 4.95, z1 + 3.48, lit(ctx, superD, 0.95, 1.5, true), ctx.flat);
  f.wall(12.8, 2.4, 21, Y0 + 4.95, z1 + 3.48, lit(ctx, ikes, 0.95, 1.5, true), ctx.flat);
  f.flat(84, 8, 0, Y0 + 0.02, z1 + 6, poolMat(ctx, 0xfff0d8, 0.3), ctx.flat);
  f.lamp(-21, Y0 + 3.4, z1 + 3, 0xfff0e0);
  f.lamp(21, Y0 + 3.4, z1 + 3, 0xfff0e0);
  f.solid(-42, 42, z0, z1);
  bays(ctx, f, -40, 40, -13);
  lotLight(ctx, f, -30, -8);
  lotLight(ctx, f, 30, -8);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Seessel's

export function seessels(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.seessels;
  const f = frameOf(ctx, s);
  const z0 = -44;
  const z1 = -17;
  const h = 7.6;
  f.add(tiledBox(68, h, z1 - z0, 3.8), MAT.brick("#9a5a40", 4), 0, Y0 + h / 2, (z0 + z1) / 2);
  f.box(68.4, 0.5, z1 - z0 + 0.4, 0, Y0 + h + 0.05, (z0 + z1) / 2, MAT.darkConcrete());
  f.wall(48, 3.4, 0, Y0 + 1.7, z1 + 0.06, storefront(ctx, 0, "#7a1f1f"), ctx.solid, 0, 5, 1);
  // The canopy along the front in the badge's own raspberry and green, and the badge itself up on a
  // white gable over the doors, with what it says round the rim either side.
  const rasp = std(0xb52f57, 0.6);
  const green = std(0x3a8a7a, 0.6);
  const cream = std(0xf6efe8, 0.7);
  f.box(66, 0.5, 3.6, 0, Y0 + 4, z1 + 1.8, rasp);
  f.box(66.1, 0.12, 3.7, 0, Y0 + 3.7, z1 + 1.8, green);
  f.box(65, 0.06, 3.2, 0, Y0 + 3.6, z1 + 1.8, emissiveMat(ctx, 0xfff0d0, 0.3, 2.2));
  for (let x = -32; x <= 32; x += 8) {
    f.box(0.32, 3.9, 0.32, x, Y0 + 1.95, z1 + 3.4, rasp);
    f.solid(x - 0.2, x + 0.2, z1 + 3.2, z1 + 3.6);
  }
  f.box(56, 2.5, 0.5, 0, Y0 + 6.2, z1 + 0.25, cream);
  f.box(56.2, 0.2, 0.6, 0, Y0 + 7.5, z1 + 0.28, green);
  f.box(13, 8, 0.9, 0, Y0 + 8.2, z1 + 0.45, cream);
  f.box(13.4, 0.3, 1.1, 0, Y0 + 12.3, z1 + 0.5, green);
  f.wall(BADGE * 7.3, 7.3, 0, Y0 + 8.3, z1 + 0.94, decal(ctx, seesselsBadge()), ctx.flat);
  for (const [text, x] of [["WORLD CLASS FOOD", -17.3], ["HOMETOWN PRICES", 17.3]] as const) {
    const line = lit(ctx, letters((g, w, H) => {
      g.textAlign = "center";
      g.textBaseline = "middle";
      fit(g, text, w - 30, 110, '700 %px "Bodoni 72", Didot, "Playfair Display", Georgia, serif');
      g.fillStyle = "#c4355f";
      g.fillText(text, w / 2, H / 2 + 4);
    }, 1024, 128), 0.9, 1.05, true);
    f.wall(16, 2, x, Y0 + 6.2, z1 + 0.53, line, ctx.flat);
  }
  f.flat(60, 9, 0, Y0 + 0.02, z1 + 5, poolMat(ctx, 0xfff0d0, 0.32), ctx.flat);
  f.lamp(0, Y0 + 3.4, z1 + 3, 0xfff0d8);
  f.lamp(0, Y0 + 8, z1 + 3, 0xffd8c8);
  f.solid(-34, 34, z0, z1);
  // A cart corral.
  f.box(5, 1, 0.08, 26, Y0 + 0.5, -9, MAT.chrome());
  f.box(5, 1, 0.08, 26, Y0 + 0.5, -10.4, MAT.chrome());
  f.solid(23.5, 28.5, -10.5, -8.9);
  bays(ctx, f, -30, 20, -8);
  lotLight(ctx, f, -36, -6);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Big Star

/** A sloped awning: `w1` wide at the bottom edge and `out` from the wall there, `w0` wide at the top, flat to it. */
function slope(w0: number, w1: number, h: number, out: number, uv: [number, number] = [1, 1]) {
  const g = new THREE.BoxGeometry(1, h, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  const t = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const low = p.getY(i) < 0;
    p.setX(i, Math.sign(p.getX(i)) * (low ? w1 : w0) * 0.5);
    p.setZ(i, p.getZ(i) < 0 ? 0 : low ? out : 0.06);
    t.setXY(i, t.getX(i) * uv[0], t.getY(i) * uv[1]);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Tan brick, low and very long: a taller block over the doors with rounded corners and the big
 * blue slope that carried the star, white glazed awnings down both wings with what they sold
 * lettered under them, and brick towers at the ends with a white arch let in.
 */
export function bigStar(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const f = frameOf(ctx, SITES.bigstar);
  const z0 = -43;
  const z1 = -19;
  // Pale tan with light joints, not the red the rest of town is built of.
  const brick = std(0xffffff, 0.93).clone();
  brick.map = brickTex("#dfcdb8", "#9a8672", 4);
  const cap = std(0x4a3a30, 0.8);
  const fascia = std(0xf0ebe2, 0.7);
  const mid = (z0 + z1) / 2;
  const block = (x: number, w: number, h: number, front: number) => {
    // Square at the back, rounded where it meets the lot.
    const r = 1.5;
    f.add(tiledBox(w, h, front - r - z0, 2.6), brick, x, Y0 + h / 2, (front - r + z0) / 2);
    f.add(tiledBox(w - 2 * r, h, r, 2.6), brick, x, Y0 + h / 2, front - r / 2);
    for (const s of [-1, 1]) {
      f.add(new THREE.CylinderGeometry(r, r, h, 20), brick, x + s * (w / 2 - r), Y0 + h / 2, front - r);
      f.add(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.45, 20), cap, x + s * (w / 2 - r), Y0 + h + 0.1, front - r);
    }
    f.box(w - 2 * r, 0.45, r + 0.12, x, Y0 + h + 0.1, front - r / 2 + 0.06, cap);
    f.box(w + 0.24, 0.45, front - r - z0, x, Y0 + h + 0.1, (front - r + z0) / 2, cap);
    f.solid(x - w / 2, x + w / 2, z0, front);
  };
  // The middle, and its doors under the blue.
  block(0, 30, 10.4, z1 + 1.6);
  const front = z1 + 1.6;
  f.wall(20, 3.5, 0, Y0 + 1.75, front + 0.05, storefront(ctx, 2, "#1a5f9a"), ctx.solid, 0, 2, 1);
  for (const x of [-10.2, -3.6, 3.6, 10.2]) f.box(1.1, 3.8, 0.7, x, Y0 + 1.9, front + 0.3, brick);
  const out = 3;
  const tall = 4.2;
  f.add(slope(24.4, 27, tall, out), std(0x0f62a4, 0.55), 0, Y0 + 5 + tall / 2, front);
  f.box(27.4, 0.95, out + 0.2, 0, Y0 + 4.5, front + (out + 0.2) / 2, fascia);
  f.box(27.5, 0.1, out + 0.3, 0, Y0 + 4.32, front + (out + 0.2) / 2, std(0xc9a98a, 0.7));
  f.box(26, 0.05, out - 0.3, 0, Y0 + 4, front + out / 2, emissiveMat(ctx, 0xfff4e0, 0.3, 2.2));
  const lean = Math.atan2(out - 0.06, tall);
  f.add(new THREE.PlaneGeometry(STAR * 4.3, 4.3), decal(ctx, bigStarSign()), -0.7, Y0 + 5 + tall / 2 + 0.05, front + (out + 0.06) / 2 + 0.05, ctx.flat, 0, -lean);
  // The wings.
  const panes = std(0xffffff, 0.35).clone();
  panes.map = tex(256, 128, (g, w, h) => {
    g.fillStyle = "#eef2f4";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(150,165,178,0.28)";
    g.fillRect(0, 0, w, h * 0.35);
    g.strokeStyle = "#aab4bc";
    g.lineWidth = 3;
    for (let x = 0; x <= 4; x++) g.strokeRect(x * 64, -4, 64, h + 8);
    for (let y = 0; y <= 2; y++) g.strokeRect(-4, y * 64, w + 8, 64);
  });
  const wing = 19;
  for (const s of [-1, 1]) {
    const x = s * (15 + wing / 2);
    f.add(tiledBox(wing, 7, z1 - z0, 2.6), brick, x, Y0 + 3.5, mid);
    f.box(wing, 0.4, z1 - z0 + 0.2, x, Y0 + 7.05, mid, cap);
    f.add(slope(wing, wing, 2.5, 2.4, [3, 1]), panes, x, Y0 + 5.35, z1);
    f.box(wing, 0.75, 2.5, x, Y0 + 3.75, z1 + 1.25, fascia);
    for (let i = 0; i <= 4; i++) {
      const px = x - wing / 2 + 0.5 + (i * (wing - 1)) / 4;
      f.box(0.9, 3.4, 0.9, px, Y0 + 1.7, z1 + 1.8, brick);
      f.solid(px - 0.45, px + 0.45, z1 + 1.35, z1 + 2.25);
    }
    f.solid(x - wing / 2, x + wing / 2, z0, z1);
    const words = s < 0 ? ["PHOTO FINISHING", "POSTAL SERVICE"] : ["BAKERY", "DELICATESSEN", "SMOKEHOUSE"];
    const line = lit(ctx, letters((g, w, H) => {
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#23262c";
      fit(g, "DELICATESSEN", w / 3 - 50, 60, "700 %px Arial, Helvetica, sans-serif");
      words.forEach((t, i) => g.fillText(t, (w * (i + 0.5)) / words.length, H / 2 + 3));
    }, 2048, 80), 0.95, 1.2, true);
    f.wall(wing - 0.4, 0.72, x, Y0 + 3.75, z1 + 2.53, line, ctx.flat);
    // The tower at the end, with its arch.
    const ex = s * (15 + wing + 2.4);
    block(ex, 4.8, 8.4, z1 + 1.9);
    const arch = new THREE.Shape().moveTo(-1, 0).lineTo(-1, 3.2).lineTo(-0.7, 3.8).lineTo(0, 4.4).lineTo(0.7, 3.8).lineTo(1, 3.2).lineTo(1, 0);
    f.add(new THREE.ShapeGeometry(arch), std(0xf4efe6, 0.75), ex, Y0 + 2.2, z1 + 1.94);
    tree(ctx, f.wx(ex, -14.6), f.wz(ex, -14.6), 0.5, Y0, false, "elm");
  }
  f.flat(26, 8, 0, Y0 + 0.02, front + 4.4, poolMat(ctx, 0xfff0d0, 0.36), ctx.flat);
  f.lamp(0, Y0 + 3.6, front + 2, 0xfff0d8);
  f.lamp(0, Y0 + 8, front + 5, 0xcfe4ff);
  for (const x of [-9, 9]) tree(ctx, f.wx(x, -13), f.wz(x, -13), 0.5, Y0, false, "elm");
  // Newspaper racks and a run of carts by the doors.
  for (let i = 0; i < 3; i++) f.box(0.5, 1.1, 0.45, 11.6 + i * 0.62, Y0 + 0.55, front + 2.2, std([0xd8262e, 0x1f5fb0, 0xf0c030][i]!, 0.5));
  const run = cartGeo();
  for (let i = 0; i < 7; i++) {
    f.add(run.wire, MAT.chrome(), -7.6 - i * 0.3, Y0, front + 2.1, ctx.solid, Math.PI / 2);
    f.add(run.paint, std(0x1a6fb0, 0.5), -7.6 - i * 0.3, Y0, front + 2.1, ctx.solid, Math.PI / 2);
  }
  f.solid(-10.1, -7, front + 1.8, front + 2.4);
  // The lot: bays, tall lamp posts, and strings of pennants between them.
  bays(ctx, f, -33, 33, -7.5);
  const posts = [-30, -10, 10, 30];
  for (const x of posts) lotLight(ctx, f, x, -4);
  const flags = [0xe0262a, 0xf4c020, 0x1f8a4a, 0x1a6fb0, 0xffffff];
  const tri = new THREE.ShapeGeometry(new THREE.Shape().moveTo(-0.22, 0).lineTo(0.22, 0).lineTo(0, -0.55));
  const cloth = flags.map((c) => {
    const m = std(c, 0.8);
    const two = m.clone();
    two.side = THREE.DoubleSide;
    return two;
  });
  for (let k = 0; k < 3; k++)
    for (let i = 1; i < 26; i++) {
      const u = i / 26;
      f.add(tri, cloth[(i + k) % 5]!, posts[k]! + 20 * u, Y0 + 7.7 - Math.sin(u * Math.PI) * 1.3, -4);
      f.box(0.79, 0.02, 0.02, posts[k]! + 20 * u, Y0 + 7.7 - Math.sin(u * Math.PI) * 1.3, -4, MAT.black());
    }
  plaque(ctx, SITES.bigstar);
}

// ------------------------------------------------------------------ Imperial Lanes

function imperialFace() {
  return tex(1024, 512, (g, w, h) => {
    g.fillStyle = "#121a30";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#c9d2dc";
    g.lineWidth = 10;
    g.strokeRect(12, 12, w - 24, h - 24);
    // Chrome, the way the script on a fifties car was.
    const chrome = g.createLinearGradient(0, 70, 0, 280);
    chrome.addColorStop(0, "#ffffff");
    chrome.addColorStop(0.42, "#aeb8c4");
    chrome.addColorStop(0.5, "#5d6a78");
    chrome.addColorStop(0.62, "#e8eef4");
    chrome.addColorStop(1, "#8a96a4");
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    fit(g, "Imperial", 700, 220, `400 %px ${SCRIPT}`);
    const tw = g.measureText("Imperial").width;
    // The long straight strokes run out from the first and last letters.
    g.fillStyle = chrome;
    g.fillRect(40, 236, w / 2 - tw / 2 - 10 - 40, 9);
    g.fillRect(w / 2 + tw / 2 - 6, 236, w - 40 - (w / 2 + tw / 2 - 6), 9);
    g.fillRect(w / 2 - tw / 2 + 30, 262, tw - 40, 6);
    g.lineWidth = 6;
    g.strokeStyle = "#2a3240";
    g.strokeText("Imperial", w / 2, 250);
    g.fillText("Imperial", w / 2, 250);
    g.textBaseline = "middle";
    g.font = `400 150px ${BLOCK}`;
    g.lineWidth = 10;
    g.strokeStyle = "#ffffff";
    g.strokeText("L A N E S", w / 2, 372);
    g.fillStyle = "#d8261e";
    g.fillText("L A N E S", w / 2, 372);
    g.font = `400 40px ${BLOCK}`;
    g.fillStyle = "#c9d2dc";
    g.fillText("4700 SUMMER AVENUE", w / 2, 468);
  }, { repeat: false, aniso: 8 });
}

function pinGeo(scale: number) {
  const profile: [number, number][] = [
    [0, 0],
    [0.5, 0],
    [0.62, 0.12],
    [0.66, 0.3],
    [0.56, 0.5],
    [0.34, 0.66],
    [0.26, 0.74],
    [0.33, 0.85],
    [0.3, 0.94],
    [0.16, 1],
    [0, 1],
  ];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * scale * 0.5, y * scale * 1.9)), 14);
}

export function imperialLanes(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.imperial;
  const f = frameOf(ctx, s);
  const z0 = -64;
  const z1 = -30;
  const h = 7;
  f.box(76, h, z1 - z0, 0, Y0 + h / 2, (z0 + z1) / 2, std(0xe8dfc8, 0.85));
  f.box(76.6, 0.6, z1 - z0 + 0.6, 0, Y0 + h + 0.1, (z0 + z1) / 2, std(0xd8261e, 0.6));
  // Stone veneer along the bottom of the front, a turquoise band over it.
  f.box(76.2, 2.2, 0.3, 0, Y0 + 1.1, z1 + 0.15, std(0xa89478, 0.95));
  f.box(76.3, 0.5, 0.36, 0, Y0 + 2.45, z1 + 0.18, std(0x2ab3b0, 0.6));
  // The folded-plate canopy over the doors.
  f.wall(14, 3, 0, Y0 + 1.5, z1 + 0.34, storefront(ctx, 5, "#1d2f55", true), ctx.solid, 0, 3, 1);
  for (let i = 0; i < 4; i++) {
    const x = -9 + i * 6;
    for (const side of [-1, 1]) f.add(new THREE.BoxGeometry(3.1, 0.18, 6), MAT.white(), x + side * 1.45, Y0 + 4.35 + 0.35, z1 + 3, ctx.solid, 0, 0, side * 0.24);
  }
  f.box(23.6, 0.06, 5.6, 0, Y0 + 4.2, z1 + 3, emissiveMat(ctx, 0x8ff0ea, 0.3, 2.4));
  for (const x of [-11.5, 11.5]) {
    f.box(0.3, 4.4, 0.3, x, Y0 + 2.2, z1 + 5.6, MAT.white());
    f.solid(x - 0.2, x + 0.2, z1 + 5.4, z1 + 5.8);
  }
  f.wall(16, 1.6, 0, Y0 + 5.9, z1 + 0.34, neon(ctx, "BOWLING", "#ff5a5a", { w: 768, h: 160, border: false }), ctx.flat);
  f.flat(26, 10, 0, Y0 + 0.02, z1 + 5, poolMat(ctx, 0x8ff0ea, 0.36), ctx.flat);
  f.lamp(0, Y0 + 3.6, z1 + 3, 0xc8fff8);
  f.solid(-38, 38, z0, z1);
  // The sign: a navy board on red posts, a pin on top.
  const sx = -36;
  const sz = -4;
  for (const u of [-4.2, 4.2]) {
    f.box(0.5, 11, 0.5, sx + u, Y0 + 5.5, sz - 0.4, std(0xd8261e, 0.5));
    f.solid(sx + u - 0.3, sx + u + 0.3, sz - 0.7, sz - 0.1);
  }
  f.box(12.6, 6.4, 0.5, sx, Y0 + 8, sz, MAT.steel());
  const face = lit(ctx, imperialFace(), 0.9, 1.45);
  f.wall(12.2, 6.1, sx, Y0 + 8, sz + 0.26, face, ctx.flat);
  f.wall(12.2, 6.1, sx, Y0 + 8, sz - 0.26, face, ctx.flat, Math.PI);
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.35, emissive: 0xfff0d8, emissiveIntensity: 0.06 });
  ctx.glow.emissive(pinMat, 0.06, 0.9);
  f.add(pinGeo(2.2), pinMat, sx, Y0 + 11.2, sz);
  f.add(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12, 1, true), std(0xd8261e, 0.5), sx, Y0 + 13.7, sz);
  f.flat(14, 10, sx, Y0 + 0.03, sz + 2, poolMat(ctx, 0xc8d8ff, 0.3), ctx.flat);
  f.lamp(sx, Y0 + 6.5, sz + 2.5, 0xdfe8ff);
  bays(ctx, f, -28, 40, -24);
  bays(ctx, f, -28, 40, -12);
  lotLight(ctx, f, 20, -18);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Appletree Cinema

function appletreeBoard() {
  return tex(1024, 320, (g, w, h) => {
    g.fillStyle = "#f6f0e0";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#7a1f2a";
    g.lineWidth = 14;
    g.strokeRect(8, 8, w - 16, h - 16);
    // An apple on a little branch.
    g.fillStyle = "#d8262e";
    g.beginPath();
    g.arc(118, 172, 62, 0, Math.PI * 2);
    g.arc(170, 172, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#4a2a14";
    g.fillRect(140, 86, 10, 34);
    g.fillStyle = "#2f8a3c";
    g.beginPath();
    g.ellipse(176, 96, 34, 14, -0.5, 0, Math.PI * 2);
    g.fill();
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillStyle = "#b3202a";
    fit(g, "APPLETREE", 700, 160, `400 %px ${BLOCK}`);
    g.fillText("APPLETREE", 262, 118);
    g.fillStyle = "#1f5a35";
    fit(g, "CINEMA 12", 700, 120, `400 %px ${BLOCK}`);
    g.fillText("CINEMA 12", 262, 236);
  }, { repeat: false, aniso: 8 });
}

/** Posters with nothing real on them: a sky, a shape, a title bar. */
function posterTex(seed: number) {
  return tex(128, 192, (g, w, h) => {
    const r = rng(seed);
    const hue = Math.floor(r() * 360);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, `hsl(${hue},70%,${30 + r() * 30}%)`);
    grd.addColorStop(1, `hsl(${(hue + 60) % 360},60%,12%)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = `hsla(${(hue + 180) % 360},80%,65%,0.85)`;
    g.beginPath();
    g.arc(w / 2, h * 0.42, 22 + r() * 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#f4f1ea";
    g.fillRect(14, h - 40, w - 28, 10);
    g.fillRect(24, h - 24, w - 48, 6);
    g.strokeStyle = "#e0c070";
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
  }, { repeat: false });
}

/** Where to stand to go in to each picture house, in its site's frame. The Lamar's depends on its lot. */
export const CINEMA_DOORS = { appletree: { lx: 0, lz: -28.6 }, lamar: { lx: 0, lz: 1.6 } };

export function appletreeCinema(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.appletree;
  const f = frameOf(ctx, s);
  const z0 = -80;
  const z1 = -34;
  const h = 11;
  const stucco = std(0xd2bc96, 0.9);
  const maroon = std(0x7a1f2a, 0.7);
  f.box(52, h, z1 - z0, 0, Y0 + h / 2, (z0 + z1) / 2, stucco);
  f.box(52.3, 0.8, z1 - z0 + 0.3, 0, Y0 + h - 0.3, (z0 + z1) / 2, maroon);
  f.box(52.2, 1, z1 - z0 + 0.2, 0, Y0 + 0.5, (z0 + z1) / 2, maroon);
  // The entrance block stands out and up from the hall.
  f.box(24, 14, 4, 0, Y0 + 7, z1 + 2, std(0xe6d6b4, 0.85));
  f.box(24.4, 0.8, 4.4, 0, Y0 + 13.8, z1 + 2, maroon);
  f.wall(16, 3.2, 0, Y0 + 1.6, z1 + 4.04, storefront(ctx, 3, "#7a1f1f", true), ctx.solid, 0, 4, 1);
  f.box(22, 0.4, 5, 0, Y0 + 4.1, z1 + 6.4, maroon);
  f.box(21.4, 0.06, 4.6, 0, Y0 + 3.88, z1 + 6.4, emissiveMat(ctx, 0xffe8c0, 0.4, 2.6));
  for (const x of [-10.5, 10.5]) {
    f.box(0.36, 4, 0.36, x, Y0 + 2, z1 + 8.6, maroon);
    f.solid(x - 0.25, x + 0.25, z1 + 8.35, z1 + 8.85);
  }
  // The marquee.
  f.box(21, 4.2, 0.9, 0, Y0 + 8.6, z1 + 4.4, maroon);
  f.wall(20.4, 3.8, 0, Y0 + 8.6, z1 + 4.86, lit(ctx, appletreeBoard(), 0.95, 1.5), ctx.flat);
  // Poster cases down the front, both sides of the doors.
  for (let i = 0; i < 6; i++) {
    const x = (i < 3 ? -24 : 13) + (i % 3) * 3.8;
    f.box(2.6, 3.4, 0.2, x + 1.3, Y0 + 2.2, z1 + 0.1, std(0x2a2a2e, 0.5, 0.4));
    f.wall(2.2, 3, x + 1.3, Y0 + 2.2, z1 + 0.21, lit(ctx, posterTex(91 + i), 0.85, 1.4), ctx.flat);
  }
  f.flat(24, 12, 0, Y0 + 0.02, z1 + 8, poolMat(ctx, 0xffd8a0, 0.42), ctx.flat);
  f.lamp(0, Y0 + 3.4, z1 + 6, 0xffe0b0);
  f.lamp(0, Y0 + 8.6, z1 + 7, 0xffd0c0);
  f.solid(-26, 26, z0, z1);
  f.solid(-12, 12, z1, z1 + 4);
  bays(ctx, f, -26, 26, -22);
  bays(ctx, f, -26, 26, -10);
  lotLight(ctx, f, -16, -16);
  lotLight(ctx, f, 16, -16);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Mall of Memphis

/** Where the doors of the mall are, in its site's frame. */
export const MALL_DOOR = { lx: 0, lz: -19.5 };

export function mallOfMemphis(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.mall;
  const f = frameOf(ctx, s);
  const z0 = -90;
  const z1 = -28;
  const h = 14;
  const precast = std(0xdcd3c2, 0.85);
  const teal = std(0x1c9a98, 0.55);
  f.box(104, h, z1 - z0, 0, Y0 + h / 2, (z0 + z1) / 2, precast);
  f.box(104.4, 1.2, z1 - z0 + 0.4, 0, Y0 + h - 0.4, (z0 + z1) / 2, teal);
  f.box(104.3, 0.5, z1 - z0 + 0.3, 0, Y0 + 6.8, (z0 + z1) / 2, teal);
  for (let x = -48; x <= 48; x += 12) if (Math.abs(x) > 14) f.box(1.2, h - 1, 0.5, x, Y0 + (h - 1) / 2, z1 + 0.2, teal);
  // The glass entrance in the middle, two storeys, its lettered band on top.
  const glass = emissiveMat(ctx, 0x7fe0d8, 0.08, 1.1);
  f.box(26, 12, 8, 0, Y0 + 6, z1 + 4, glass);
  for (let x = -13; x <= 13.01; x += 2.6) f.box(0.25, 12, 0.3, x, Y0 + 6, z1 + 8.05, teal);
  for (const y of [4, 8]) f.box(26.2, 0.25, 0.3, 0, Y0 + y, z1 + 8.05, teal);
  f.wall(14, 3.2, 0, Y0 + 1.6, z1 + 8.25, storefront(ctx, 2, "#1d2f55", true), ctx.solid, 0, 3, 1);
  f.box(28, 4, 9, 0, Y0 + 14, z1 + 4, teal);
  const name = lit(ctx, letters((g, w, H) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, "MALL OF MEMPHIS", w - 40, 150, `400 %px ${BLOCK}`);
    g.fillStyle = "#ffffff";
    g.fillText("MALL OF MEMPHIS", w / 2, H / 2 + 6);
  }), 0.95, 1.6, true);
  f.wall(26, 3.4, 0, Y0 + 14, z1 + 8.56, name, ctx.flat);
  // A glass pyramid over the doors, the long skylights down the roof.
  const sky = emissiveMat(ctx, 0x9fe8ff, 0.06, 0.9);
  f.add(new THREE.ConeGeometry(6, 4.4, 4, 1), sky, 0, Y0 + 18.2, z1 + 4, ctx.solid, Math.PI / 4);
  const ridge = new THREE.Shape([new THREE.Vector2(-4, 0), new THREE.Vector2(4, 0), new THREE.Vector2(0, 3)]);
  const along = new THREE.ExtrudeGeometry(ridge, { depth: 88, bevelEnabled: false });
  along.rotateY(Math.PI / 2);
  f.add(along, sky, -44, Y0 + h, -60);
  const cross = new THREE.ExtrudeGeometry(ridge, { depth: 50, bevelEnabled: false });
  f.add(cross, sky, 0, Y0 + h, -86);
  f.add(new THREE.ConeGeometry(7.5, 6, 4, 1), sky, 0, Y0 + h + 2, -60, ctx.solid, Math.PI / 4);
  // Side doors under teal canopies.
  for (const x of [-38, 38]) {
    f.wall(8, 3.2, x, Y0 + 1.6, z1 + 0.06, storefront(ctx, 4, "#1d2f55", true), ctx.solid, 0, 2, 1);
    f.box(10, 0.4, 3.4, x, Y0 + 3.8, z1 + 1.7, teal);
    f.box(9.6, 0.06, 3, x, Y0 + 3.58, z1 + 1.7, emissiveMat(ctx, 0xfff4e0, 0.3, 2.2));
    f.flat(10, 7, x, Y0 + 0.02, z1 + 3, poolMat(ctx, 0xfff0d8, 0.3), ctx.flat);
  }
  // The ice rink inside, called out on the front.
  const ice = lit(ctx, tex(256, 512, (g, w, H) => {
    g.fillStyle = "#0e5a6a";
    g.fillRect(0, 0, w, H);
    g.strokeStyle = "#bff4ff";
    g.lineWidth = 8;
    g.strokeRect(10, 10, w - 20, H - 20);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `400 76px ${BLOCK}`;
    g.fillText("ICE", w / 2, 110);
    g.fillText("CHALET", w / 2, 190);
    g.font = `400 40px ${BLOCK}`;
    g.fillStyle = "#bff4ff";
    g.fillText("SKATING", w / 2, 290);
    g.fillText("INSIDE", w / 2, 340);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 6;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(w / 2 + sx * 30, 400);
      g.lineTo(w / 2 + sx * 30, 450);
      g.lineTo(w / 2 + sx * 70, 450);
      g.stroke();
    }
  }, { repeat: false }), 0.9, 1.4);
  for (const x of [-22, 22]) f.wall(3.4, 6.8, x, Y0 + 7.6, z1 + 0.5, ice, ctx.flat);
  f.flat(30, 14, 0, Y0 + 0.02, z1 + 12, poolMat(ctx, 0x9ff0e8, 0.4), ctx.flat);
  f.lamp(0, Y0 + 4, z1 + 10, 0xbff4ff);
  f.lamp(0, Y0 + 14, z1 + 10, 0x9ff0e8);
  f.solid(-52, 52, z0, z1);
  f.solid(-13, 13, z1, z1 + 8);
  bays(ctx, f, -50, 50, -21);
  bays(ctx, f, -50, 50, -9);
  for (const x of [-40, -14, 14, 40]) lotLight(ctx, f, x, -15);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Gibson's Donuts

/** Where the counter is, in its site's frame: walk up to the door to buy. */
export const GIBSONS_DOOR = { lx: 0, lz: -7 };

export function gibsonsDonuts(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.gibsons;
  const f = frameOf(ctx, s);
  const z0 = -20;
  const z1 = -8;
  f.box(16, 4.6, z1 - z0, 0, Y0 + 2.3, (z0 + z1) / 2, std(0xf2ece0, 0.85));
  f.box(16.6, 0.9, z1 - z0 + 0.6, 0, Y0 + 4.9, (z0 + z1) / 2, std(0xc8261e, 0.6));
  // Big warm windows: the cases full of donuts behind them.
  const warm = new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xffc070, emissiveIntensity: 0.4, roughness: 0.2 });
  ctx.glow.emissive(warm, 0.4, 2.2);
  f.wall(12, 2.6, 0, Y0 + 1.9, z1 + 0.05, warm, ctx.solid);
  for (let x = -5.6; x <= 5.6; x += 1.4) f.box(0.12, 2.7, 0.1, x, Y0 + 1.9, z1 + 0.1, MAT.white());
  const cases = tex(512, 96, (g, w, h) => {
    g.fillStyle = "#3a2414";
    g.fillRect(0, 0, w, h);
    const r = rng(41);
    for (let i = 0; i < 26; i++) {
      const x = 18 + i * 19;
      const y = 28 + (i % 2) * 36;
      g.fillStyle = ["#d89a4a", "#7a3a1c", "#ff8ac8", "#f4e6c8"][Math.floor(r() * 4)]!;
      g.beginPath();
      g.arc(x, y, 12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3a2414";
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fill();
    }
  }, { repeat: false });
  const caseMat = new THREE.MeshBasicMaterial({ map: cases, toneMapped: false });
  ctx.glow.basic(caseMat, 0.7, 1.2);
  f.wall(11, 1, 0, Y0 + 1.1, z1 + 0.08, caseMat, ctx.flat);
  f.box(1.6, 2.5, 0.12, 6.8, Y0 + 1.25, z1 + 0.06, std(0x7a1f1f, 0.5));
  const face = lit(ctx, tex(1024, 256, (g, w, h) => {
    g.fillStyle = "#fff8ea";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#c8261e";
    g.lineWidth = 12;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#c8261e";
    fit(g, "Gibson's Donuts", w - 80, 170, `400 %px ${SCRIPT}`);
    g.fillText("Gibson's Donuts", w / 2, h / 2 + 8);
  }, { repeat: false, aniso: 8 }), 0.95, 1.5);
  f.wall(14, 3.5, 0, Y0 + 4.9, z1 + 0.32, face, ctx.flat);
  // The pole sign by the road.
  const px = 16;
  const pz = -3;
  f.add(new THREE.CylinderGeometry(0.22, 0.26, 8, 8), MAT.steel(), px, Y0 + 4, pz);
  f.solid(px - 0.3, px + 0.3, pz - 0.3, pz + 0.3);
  f.box(7.4, 2.6, 0.5, px, Y0 + 8.6, pz, MAT.black());
  // The red neon DONUTS, a ring of donuts tumbling along over it.
  const donuts = neon(ctx, "DONUTS", "#ff2a1e", { w: 768, h: 256 });
  f.wall(7.2, 2.4, px, Y0 + 8.6, pz + 0.26, donuts, ctx.flat);
  f.wall(7.2, 2.4, px, Y0 + 8.6, pz - 0.26, donuts, ctx.flat, Math.PI);
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) / 2) * 0.9;
    const glow = emissiveMat(ctx, i % 2 ? 0xffb04a : 0xff4a3a, 0.5, 2.6);
    f.add(new THREE.TorusGeometry(0.5, 0.2, 8, 20), glow, px + Math.sin(a) * 3.4, Y0 + 9.2 + Math.cos(a) * 1.9, pz);
  }
  const late = neon(ctx, "OPEN 24 HOURS", "#ffb04a", { w: 512, h: 128 });
  f.wall(5, 1.2, px, Y0 + 6.6, pz + 0.3, late, ctx.flat);
  f.wall(5, 1.2, px, Y0 + 6.6, pz - 0.3, late, ctx.flat, Math.PI);
  f.flat(18, 10, 0, Y0 + 0.02, z1 + 4, poolMat(ctx, 0xffc070, 0.5), ctx.flat);
  f.lamp(0, Y0 + 3, z1 + 2.5, 0xffc070);
  f.lamp(px, Y0 + 7, pz + 2, 0xff8a5a);
  f.solid(-8, 8, z0, z1);
  bays(ctx, f, -18, 12, -32, 5);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ The Lamar Theatre

/** A face painted big on boards: suggested in a few strokes, nobody in particular. */
function portrait(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, look: { skin: string; shade: string; shirt: string; bg: string; hair: string; glasses?: boolean }) {
  g.fillStyle = look.bg;
  g.fillRect(x, y, w, h);
  const r = rng(Math.round(x + w));
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `hsla(${Math.floor(r() * 360)},70%,55%,0.35)`;
    g.beginPath();
    g.arc(x + r() * w, y + r() * h, 10 + r() * w * 0.16, 0, Math.PI * 2);
    g.fill();
  }
  const cx = x + w / 2;
  g.fillStyle = look.shirt;
  g.beginPath();
  g.ellipse(cx, y + h * 1.02, w * 0.46, h * 0.34, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = look.shade;
  g.fillRect(cx - w * 0.1, y + h * 0.56, w * 0.2, h * 0.16);
  g.fillStyle = look.skin;
  g.beginPath();
  g.ellipse(cx, y + h * 0.42, w * 0.25, h * 0.26, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = look.shade;
  g.beginPath();
  g.ellipse(cx + w * 0.08, y + h * 0.44, w * 0.15, h * 0.22, 0, -1.2, 1.4);
  g.fill();
  g.fillStyle = look.hair;
  g.beginPath();
  g.ellipse(cx, y + h * 0.22, w * 0.24, h * 0.09, 0, Math.PI, Math.PI * 2);
  g.fill();
  g.fillStyle = "#1a1210";
  for (const s of [-1, 1]) g.fillRect(cx + s * w * 0.1 - w * 0.035, y + h * 0.38, w * 0.07, h * 0.022);
  if (look.glasses) {
    g.strokeStyle = "#1a1210";
    g.lineWidth = Math.max(3, w * 0.012);
    for (const s of [-1, 1]) g.strokeRect(cx + s * w * 0.1 - w * 0.06, y + h * 0.355, w * 0.12, h * 0.07);
  }
  g.fillStyle = look.shade;
  g.fillRect(cx - w * 0.07, y + h * 0.55, w * 0.14, h * 0.02);
}

function lamarFront() {
  return tex(1024, 320, (g, w, h) => {
    // Boards, then the murals on them.
    g.fillStyle = "#2a2420";
    g.fillRect(0, 0, w, h);
    portrait(g, 0, 0, 300, h, { skin: "#a8724a", shade: "#7a4a2e", shirt: "#2a4aa8", bg: "#f2c230", hair: "#d8d4cc", glasses: true });
    g.fillStyle = "#14161a";
    g.fillRect(300, 0, 460, h);
    g.strokeStyle = "rgba(255,255,255,0.08)";
    for (let x = 300; x < 760; x += 46) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    g.save();
    g.translate(530, h / 2 + 10);
    g.rotate(-0.08);
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, "Memphis", 400, 170, `400 %px ${SCRIPT}`);
    g.lineJoin = "round";
    g.lineWidth = 18;
    g.strokeStyle = "#0a3a1a";
    g.strokeText("Memphis", 0, 0);
    const grd = g.createLinearGradient(0, -70, 0, 70);
    grd.addColorStop(0, "#9dff6a");
    grd.addColorStop(1, "#1fa83a");
    g.fillStyle = grd;
    g.fillText("Memphis", 0, 0);
    g.lineWidth = 4;
    g.strokeStyle = "#e8ffd8";
    g.strokeText("Memphis", -4, -4);
    g.restore();
    portrait(g, 760, 0, 264, h, { skin: "#7a4a2e", shade: "#4a2a1a", shirt: "#d8261e", bg: "#5ab0e0", hair: "#1a1210" });
    grime(g, w, h, 17, 600, 0.12);
  }, { repeat: false, aniso: 8 });
}

function lamarSide() {
  return tex(512, 384, (g, w, h) => {
    portrait(g, 0, 0, w, h, { skin: "#6a3e26", shade: "#40241a", shirt: "#e0261e", bg: "#2a7ad0", hair: "#0e0a08" });
    grime(g, w, h, 23, 400, 0.12);
  }, { repeat: false });
}

/** The marquee's top edge: green zig-zag on cream. */
function zigzag() {
  return tex(512, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#2f9a55";
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      g.lineTo(x + 16, 6);
      g.lineTo(x + 32, h);
    }
    g.closePath();
    g.fill();
  });
}

export function lamarTheatre(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "concrete");
  const s = SITES.lamar;
  const f = frameOf(ctx, s);
  // The corner the theatre stands on is the east end of the frontage: local +X, out to the lot edge.
  const half = (L.maxX - L.minX) / 2;
  const x0 = half - 18;
  const x1 = half;
  const z0 = -24;
  const cx = (x0 + x1) / 2;
  CINEMA_DOORS.lamar.lx = cx;
  const w = x1 - x0;
  const h = 9.2;
  const masonry = std(0x9a8a74, 0.95);
  f.box(w, h, -z0, cx, Y0 + h / 2, z0 / 2, masonry);
  f.box(w + 0.3, 1, -z0 + 0.3, cx, Y0 + h - 0.3, z0 / 2, std(0xeeeae2, 0.7));
  // The tall white stack up out of the middle of the marquee, its cap gone to rust.
  f.add(new THREE.CylinderGeometry(0.42, 0.42, 9.2, 14), std(0xeeeae2, 0.6), cx, Y0 + 9.8, 2.6);
  f.add(new THREE.CylinderGeometry(0.46, 0.46, 0.7, 14), std(0xc8705a, 0.7), cx, Y0 + 14.6, 2.6);
  // The ribbed collar it comes up out of, in the middle of the marquee.
  f.box(1.7, 2, 0.5, cx, Y0 + 4.8, 3.5, std(0xd8ceb4, 0.7));
  for (let i = -3; i <= 3; i++) f.box(0.08, 2, 0.08, cx + i * 0.24, Y0 + 4.8, 3.78, std(0x8a806c, 0.8));
  // Upper windows, bricked and painted.
  for (const dx of [-5, 0, 5]) f.box(2, 1.6, 0.1, cx + dx, Y0 + 7.1, 0.06, std(0x4a3e34, 0.9));
  // The flat marquee.
  const cream = std(0xf1ead8, 0.7);
  f.box(w + 2, 1.5, 3.6, cx, Y0 + 4.6, 1.8, cream);
  f.box(w + 1.6, 0.06, 3.2, cx, Y0 + 3.82, 1.8, emissiveMat(ctx, 0xffe8c8, 0.25, 2.2));
  const zz = new THREE.MeshBasicMaterial({ map: zigzag(), transparent: true, alphaTest: 0.5, toneMapped: false });
  ctx.glow.basic(zz, 0.95, 1.3);
  f.wall(w + 2, 0.5, cx, Y0 + 5.6, 3.62, zz, ctx.flat, 0, Math.max(1, Math.round((w + 2) / 6)), 1);
  f.wall(3.6, 0.5, cx + w / 2 + 1, Y0 + 5.6, 1.8, zz, ctx.flat, Math.PI / 2);
  const board = lit(ctx, tex(1024, 112, (g, ww, hh) => {
    g.fillStyle = "#f1ead8";
    g.fillRect(0, 0, ww, hh);
    g.fillStyle = "#2a2420";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `400 80px ${BLOCK}`;
    g.fillText("L A M A R", ww * 0.24, hh / 2 + 4);
    g.fillText("L A M A R", ww * 0.76, hh / 2 + 4);
  }, { repeat: false }), 0.95, 1.35);
  f.wall(w + 1.8, 1.3, cx, Y0 + 4.6, 3.61, board, ctx.flat);
  // Under it the boards and their murals; round the corner, the big one on the side wall.
  f.wall(w - 0.4, 3.9, cx, Y0 + 1.95, 0.08, lit(ctx, lamarFront(), 0.95, 1.15), ctx.flat);
  f.wall(14, 7.6, x1 + 0.06, Y0 + 3.9, -10, lit(ctx, lamarSide(), 0.95, 1.15), ctx.flat, Math.PI / 2);
  f.flat(w + 2, 8, cx, Y0 + 0.02, 4, poolMat(ctx, 0xffe8c8, 0.4), ctx.flat);
  f.lamp(cx, Y0 + 3.4, 2.6, 0xffe8c8);
  f.solid(x0, x1, z0, 0);
  // Weeds and a tree behind; the rest of the lot is a cracked slab.
  tree(ctx, f.wx(-14, -34), f.wz(-14, -34), 1.2, Y0);
  for (let i = 0; i < 5; i++) bush(ctx, f.wx(-18 + i * 5, -40), f.wz(-18 + i * 5, -40), 0.8, Y0);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ The Tower on Lamar

function unitedEquipment() {
  return tex(512, 576, (g, w, h) => {
    g.fillStyle = "#a63c30";
    g.fillRect(0, 0, w, h);
    grime(g, w, h, 5, 900, 0.16);
    g.fillStyle = "rgba(255,255,255,0.88)";
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, "UNITED", w - 60, 190, `400 %px ${BLOCK}`);
    g.fillText("UNITED", w / 2, 110);
    fit(g, "EQUIPMENT", w - 40, 170, `400 %px ${BLOCK}`);
    g.fillText("EQUIPMENT", w / 2, 270);
    // The lower half has weathered back to the concrete in patches.
    const r = rng(31);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `rgba(${198 + r() * 20},${160 + r() * 20},${128 + r() * 20},${0.12 + r() * 0.3})`;
      g.fillRect(r() * w, 370 + r() * 190, 20 + r() * 110, 6 + r() * 46);
    }
  }, { repeat: false });
}

function towerSkin() {
  return tex(256, 512, (g, w, h) => {
    g.fillStyle = "#b8a684";
    g.fillRect(0, 0, w, h);
    // Rain streaks down the concrete.
    const r = rng(77);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(70,60,46,${0.03 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h * 0.3, 8 + r() * 20, 60 + r() * h);
    }
    // The lifts the concrete was poured in.
    g.fillStyle = "rgba(60,50,40,0.18)";
    for (let y = 0; y < h; y += 41) g.fillRect(0, y + 38, w, 2);
    // Small dark windows, rows of them.
    g.fillStyle = "#1e1a16";
    for (let row = 0; row < 12; row++) for (let c = 0; c < 4; c++) g.fillRect(24 + c * 60, 20 + row * 41, 18, 22);
    grime(g, w, h, 9, 1600, 0.08);
  });
}

/** What the tower gives off at night: floodlight up the concrete from its foot and down from the crown, and a lamp on in one window in three. */
function towerLights() {
  return tex(256, 512, (g, w, h) => {
    const wash = g.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, "#8a6a40");
    wash.addColorStop(0.3, "#4a3822");
    wash.addColorStop(0.7, "#5a4428");
    wash.addColorStop(1, "#c8965a");
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    const r = rng(52);
    for (let row = 0; row < 12; row++)
      for (let c = 0; c < 4; c++) {
        g.fillStyle = r() < 0.36 ? "#ffd890" : "#0a0806";
        g.fillRect(24 + c * 60, 20 + row * 41, 18, 22);
      }
  });
}

/** The corrugated shed roofs: red and white bands, with rust coming through. */
function corrugated() {
  return tex(256, 256, (g, w, h) => {
    for (let x = 0; x < w; x += 16) {
      g.fillStyle = (x / 16) % 6 < 3 ? "#a8442e" : "#e4e0d6";
      g.fillRect(x, 0, 16, h);
      g.fillStyle = "rgba(0,0,0,0.18)";
      g.fillRect(x + 12, 0, 4, h);
    }
    const r = rng(12);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(122,58,28,${0.2 + r() * 0.3})`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 6 + r() * 24, 4 + r() * 14, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** The mural wall in the skate plaza: one canvas, painted a panel at a time as pieces go up. */
export type ArtWall = { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; panels: number };
let artWall: ArtWall | null = null;
export function getArtWall() {
  return artWall;
}

export const PALETTES: { name: string; colors: string[] }[] = [
  { name: "Grizzly Blue", colors: ["#1d3a8a", "#5ac8ff", "#f4d77a", "#0b0c0e"] },
  { name: "Sunset on the River", colors: ["#ff5a36", "#ffb400", "#ff4fd8", "#2a0e2a"] },
  { name: "Orange Mound", colors: ["#ff8a1e", "#39ff14", "#ffffff", "#1a1a1a"] },
  { name: "Soulsville", colors: ["#c2201a", "#ffd23a", "#f6f1e2", "#3a1a10"] },
  { name: "Neon Beale", colors: ["#39ff14", "#ff4fd8", "#5ae0ff", "#08090a"] },
  { name: "Delta Sky", colors: ["#7a5aff", "#5ae0ff", "#e8f4ff", "#121a30"] },
];

const TAGS = ["BENJI", "SACK", "901", "MEMPHIS", "GRIND", "LAMAR", "BLUFF", "M-TOWN"];

/** Paints one panel of the wall: a piece in one palette, from its seed. */
export function paintPiece(panel: number, seed: number, palette: number) {
  const a = artWall;
  if (!a) return;
  const g = a.canvas.getContext("2d")!;
  const pw = a.canvas.width / a.panels;
  const H = a.canvas.height;
  const x0 = panel * pw;
  const pal = PALETTES[((palette % PALETTES.length) + PALETTES.length) % PALETTES.length]!.colors;
  const r = rng(seed * 7919 + panel * 31 + 1);
  g.save();
  g.beginPath();
  g.rect(x0, 0, pw, H);
  g.clip();
  g.fillStyle = pal[3]!;
  g.fillRect(x0, 0, pw, H);
  // Background: clouds of spray.
  for (let i = 0; i < 18; i++) {
    const grd = g.createRadialGradient(x0 + r() * pw, r() * H, 2, x0 + r() * pw, r() * H, 40 + r() * 90);
    grd.addColorStop(0, pal[Math.floor(r() * 3)]! + "cc");
    grd.addColorStop(1, pal[3]! + "00");
    g.fillStyle = grd;
    g.fillRect(x0, 0, pw, H);
  }
  // Stars and drips.
  g.fillStyle = pal[2]!;
  for (let i = 0; i < 10; i++) {
    const sx = x0 + r() * pw;
    const sy = r() * H * 0.4;
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const rr = k % 2 ? 3 : 9;
      g.lineTo(sx + Math.cos((k * Math.PI) / 4) * rr, sy + Math.sin((k * Math.PI) / 4) * rr);
    }
    g.fill();
  }
  // The tag, big and outlined, leaning.
  const tag = TAGS[Math.floor(r() * TAGS.length)]!;
  g.translate(x0 + pw / 2, H * 0.56);
  g.rotate((r() - 0.5) * 0.3);
  g.textAlign = "center";
  g.textBaseline = "middle";
  fit(g, tag, pw * 0.86, H * 0.42, r() > 0.5 ? `400 %px ${SCRIPT}` : `400 %px ${BLOCK}`);
  g.lineJoin = "round";
  g.lineWidth = 22;
  g.strokeStyle = pal[3]!;
  g.strokeText(tag, 6, 6);
  g.lineWidth = 12;
  g.strokeStyle = pal[2]!;
  g.strokeText(tag, 0, 0);
  const fill = g.createLinearGradient(0, -H * 0.2, 0, H * 0.2);
  fill.addColorStop(0, pal[0]!);
  fill.addColorStop(1, pal[1]!);
  g.fillStyle = fill;
  g.fillText(tag, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = pal[1]!;
  for (let i = 0; i < 7; i++) g.fillRect(x0 + pw * 0.15 + r() * pw * 0.7, H * 0.72, 4, 10 + r() * 50);
  g.restore();
  a.texture.needsUpdate = true;
}

/** A blank panel, primed, waiting for a piece. */
function primePanel(g: CanvasRenderingContext2D, x0: number, pw: number, H: number, n: number) {
  g.fillStyle = n % 2 ? "#d8d2c4" : "#cfc8b8";
  g.fillRect(x0, 0, pw, H);
  g.strokeStyle = "rgba(0,0,0,0.25)";
  g.lineWidth = 4;
  g.strokeRect(x0 + 2, 2, pw - 4, H - 4);
  g.fillStyle = "rgba(0,0,0,0.3)";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `400 40px ${BLOCK}`;
  g.fillText("PAINT HERE", x0 + pw / 2, H / 2);
}

/** The skate plaza's pieces, in the world: ramps that lift a board, rails and ledges to grind. */
export type SkateRamp = { minX: number; maxX: number; minZ: number; maxZ: number; h: number; up: "+x" | "-x" | "+z" | "-z" | "flat"; kind: "kicker" | "quarter" | "box" };
export type SkateRail = { x0: number; z0: number; x1: number; z1: number; h: number; ledge: boolean };

export function skateLayout(P: Rect) {
  const cz = (P.minZ + P.maxZ) / 2;
  const cx = (P.minX + P.maxX) / 2;
  const ramps: SkateRamp[] = [
    { minX: P.minX, maxX: P.minX + 4, minZ: cz - 12, maxZ: cz + 12, h: 2.2, up: "-x", kind: "quarter" },
    { minX: P.maxX - 4, maxX: P.maxX, minZ: cz - 12, maxZ: cz + 12, h: 2.2, up: "+x", kind: "quarter" },
    { minX: cx - 3.5, maxX: cx + 3.5, minZ: cz - 4, maxZ: cz + 4, h: 0.9, up: "flat", kind: "box" },
    { minX: cx - 6.5, maxX: cx - 3.5, minZ: cz - 4, maxZ: cz + 4, h: 0.9, up: "+x", kind: "kicker" },
    { minX: cx + 3.5, maxX: cx + 6.5, minZ: cz - 4, maxZ: cz + 4, h: 0.9, up: "-x", kind: "kicker" },
    { minX: P.minX + 9, maxX: P.minX + 12, minZ: P.minZ + 3, maxZ: P.minZ + 7, h: 0.8, up: "+x", kind: "kicker" },
    { minX: P.maxX - 12, maxX: P.maxX - 9, minZ: P.maxZ - 7, maxZ: P.maxZ - 3, h: 0.8, up: "-x", kind: "kicker" },
  ];
  const rails: SkateRail[] = [
    { x0: cx + 6, z0: P.minZ + 8, x1: cx + 15, z1: P.minZ + 8, h: 0.6, ledge: false },
    { x0: cx - 15, z0: P.maxZ - 8, x1: cx - 6, z1: P.maxZ - 8, h: 0.5, ledge: true },
  ];
  return { ramps, rails };
}

/** The curve of a quarter pipe, 0 at the foot to 1 at the coping: flat to start with and steep by the top, like the arc it is. */
export function transition(t: number, run = 4, h = 2.2) {
  const R = (run * run + h * h) / (2 * h);
  const x = Math.min(1, Math.max(0, t)) * run;
  return (R - Math.sqrt(R * R - x * x)) / h;
}

/** How high the plaza's surface is at a point. */
export function skateHeight(ramps: SkateRamp[], x: number, z: number) {
  let y = 0;
  for (const r of ramps) {
    if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
    let t = 1;
    if (r.up === "+x") t = (x - r.minX) / (r.maxX - r.minX);
    else if (r.up === "-x") t = (r.maxX - x) / (r.maxX - r.minX);
    else if (r.up === "+z") t = (z - r.minZ) / (r.maxZ - r.minZ);
    else if (r.up === "-z") t = (r.maxZ - z) / (r.maxZ - r.minZ);
    y = Math.max(y, r.h * (r.kind === "quarter" ? transition(t) : t));
  }
  return y;
}

function skatePlaza(ctx: BuildCtx, f: Frame, P: Rect) {
  const { ramps, rails } = skateLayout(P);
  const conc = std(0xdcd8d0, 0.7);
  // The slab: a darker, smoother pad poured over the lot.
  const slab = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: tex(256, 256, (g, w, h) => {
      g.fillStyle = "#86837d";
      g.fillRect(0, 0, w, h);
      grime(g, w, h, 31, 1400, 0.08);
      g.fillStyle = "rgba(40,38,36,0.55)";
      g.fillRect(0, 0, w, 3);
      g.fillRect(0, 0, 3, h);
    }),
  });
  ctx.flat.flat(P.maxX - P.minX, P.maxZ - P.minZ, (P.minX + P.maxX) / 2, Y0 + 0.03, (P.minZ + P.maxZ) / 2, slab, 0, 6);
  const steel = MAT.steel();
  for (const r of ramps) {
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) / 2;
    const cz = (r.minZ + r.maxZ) / 2;
    if (r.kind === "box") {
      ctx.solid.box(w, r.h, d, cx, Y0 + r.h / 2, cz, conc);
      continue;
    }
    // A wedge (or a curve) across the rect, rising toward `up`.
    const steps = r.kind === "quarter" ? 24 : 1;
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(1, 0);
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      s.lineTo(t, r.kind === "quarter" ? transition(t) : t);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    // Shape x is the run (0 low to 1 high), y the rise, z across: scale to the rect.
    const across = r.up === "+x" || r.up === "-x" ? d : w;
    const run = r.up === "+x" || r.up === "-x" ? w : d;
    geo.translate(0, 0, -0.5);
    geo.scale(run, r.h, across);
    const yaw = r.up === "+x" ? 0 : r.up === "-x" ? Math.PI : r.up === "+z" ? -Math.PI / 2 : Math.PI / 2;
    // Turn the run to point the way the ramp rises, about the rect's middle.
    geo.translate(-run / 2, 0, 0);
    ctx.solid.add(geo, conc, cx, Y0, cz, yaw);
    if (r.kind === "quarter") {
      // The coping and a deck behind it.
      const edgeX = r.up === "+x" ? r.maxX : r.up === "-x" ? r.minX : cx;
      ctx.solid.add(new THREE.CylinderGeometry(0.07, 0.07, d, 8).rotateX(Math.PI / 2), MAT.chrome(), edgeX, Y0 + r.h, cz);
      const back = r.up === "+x" ? 1 : -1;
      ctx.solid.box(1.6, r.h, d, edgeX + back * 0.8, Y0 + r.h / 2, cz, conc);
      addSolidBox(ctx, edgeX + (back > 0 ? 0 : -1.6), edgeX + (back > 0 ? 1.6 : 0), r.minZ, r.maxZ);
    }
  }
  for (const r of rails) {
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const yaw = Math.atan2(r.x1 - r.x0, r.z1 - r.z0);
    const mx = (r.x0 + r.x1) / 2;
    const mz = (r.z0 + r.z1) / 2;
    if (r.ledge) {
      ctx.solid.add(new THREE.BoxGeometry(0.8, r.h, len), conc, mx, Y0 + r.h / 2, mz, yaw);
      ctx.solid.add(new THREE.BoxGeometry(0.06, 0.06, len), MAT.chrome(), mx + Math.cos(yaw) * 0.4, Y0 + r.h, mz - Math.sin(yaw) * 0.4, yaw);
    } else {
      ctx.solid.add(new THREE.CylinderGeometry(0.05, 0.05, len, 8).rotateX(Math.PI / 2), std(0xffd23a, 0.4, 0.5), mx, Y0 + r.h, mz, yaw);
      for (const t of [0.08, 0.5, 0.92]) ctx.solid.cyl(0.04, 0.04, r.h, r.x0 + (r.x1 - r.x0) * t, Y0 + r.h / 2, r.z0 + (r.z1 - r.z0) * t, steel, 6);
    }
  }
  // A banner over the plaza.
  const banner = neon(ctx, "SKATE", "#ffd23a", { sub: "THE TOWER ON LAMAR", w: 640, h: 192 });
  f.box(0.25, 6, 0.25, TOWER_YARD.plaza.lx0 + 1, Y0 + 3, -2.5, MAT.black());
  f.box(0.25, 6, 0.25, TOWER_YARD.plaza.lx0 + 9, Y0 + 3, -2.5, MAT.black());
  f.wall(7.6, 2.3, TOWER_YARD.plaza.lx0 + 5, Y0 + 5.4, -2.5, banner, ctx.flat);
  f.wall(7.6, 2.3, TOWER_YARD.plaza.lx0 + 5, Y0 + 5.4, -2.6, banner, ctx.flat, Math.PI);
  f.solid(TOWER_YARD.plaza.lx0 + 0.8, TOWER_YARD.plaza.lx0 + 1.2, -2.7, -2.3);
  f.solid(TOWER_YARD.plaza.lx0 + 8.8, TOWER_YARD.plaza.lx0 + 9.2, -2.7, -2.3);
  f.flat(P.maxX - P.minX, P.maxZ - P.minZ, (TOWER_YARD.plaza.lx0 + TOWER_YARD.plaza.lx1) / 2, Y0 + 0.03, (TOWER_YARD.plaza.lz0 + TOWER_YARD.plaza.lz1) / 2, poolMat(ctx, 0xfff0d0, 0.3), ctx.flat);
}

function addSolidBox(ctx: BuildCtx, minX: number, maxX: number, minZ: number, maxZ: number) {
  ctx.solids.push({ minX, maxX, minZ, maxZ });
}

export function towerOnLamar(ctx: BuildCtx, L: Rect, plaza: Rect) {
  lotSurface(ctx, L, "concrete");
  const s = SITES.tower;
  const f = frameOf(ctx, s);
  const T = TOWER_YARD.tower;
  const skin = new THREE.MeshStandardMaterial({ map: towerSkin(), roughness: 0.95, emissive: 0xffffff, emissiveMap: towerLights() });
  ctx.glow.emissive(skin, 0, 0.85);
  const tw = T.half * 2;
  f.box(tw, T.height, tw, T.lx, Y0 + T.height / 2, T.lz, skin);
  f.box(tw + 0.5, 1.6, tw + 0.5, T.lx, Y0 + T.height - 3.2, T.lz, std(0xe4dcc8, 0.8));
  f.box(tw + 0.8, 0.6, tw + 0.8, T.lx, Y0 + T.height + 0.3, T.lz, std(0x8a7a62, 0.9));
  f.box(4, 3.4, 4, T.lx + 2, Y0 + T.height + 2, T.lz - 2, std(0xb0a080, 0.9));
  // The painted sign, floodlit after dark: it is what everybody knows the place by.
  const paint = unitedEquipment();
  const ue = new THREE.MeshStandardMaterial({ map: paint, roughness: 0.9, emissive: 0xffffff, emissiveMap: paint });
  ctx.glow.emissive(ue, 0.12, 0.95);
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false });
  ctx.glow.basic(bulb, 0.7, 1.8);
  // Floodlights on brackets under both of them, a line of light round the crown, and the red lamp on the roof.
  for (const u of [-4.2, -1.4, 1.4, 4.2]) {
    f.box(0.12, 0.12, 1.5, T.lx + u, Y0 + 16.4, T.lz + T.half + 0.75, MAT.black());
    f.box(0.7, 0.3, 0.4, T.lx + u, Y0 + 16.6, T.lz + T.half + 1.5, bulb, ctx.flat);
    f.box(1.5, 0.12, 0.12, T.lx - T.half - 0.75, Y0 + 16.4, T.lz + u, MAT.black());
    f.box(0.4, 0.3, 0.7, T.lx - T.half - 1.5, Y0 + 16.6, T.lz + u, bulb, ctx.flat);
  }
  const rim = T.half + 0.44;
  for (const e of [-1, 1]) {
    f.box(rim * 2, 0.16, 0.08, T.lx, Y0 + T.height + 0.5, T.lz + e * rim, bulb, ctx.flat);
    f.box(0.08, 0.16, rim * 2, T.lx + e * rim, Y0 + T.height + 0.5, T.lz, bulb, ctx.flat);
  }
  const red = new THREE.MeshBasicMaterial({ color: 0xff3a24, toneMapped: false });
  ctx.glow.basic(red, 0.8, 2.2);
  f.box(0.16, 3, 0.16, T.lx + 2, Y0 + T.height + 5.2, T.lz - 2, MAT.black());
  f.box(0.42, 0.42, 0.42, T.lx + 2, Y0 + T.height + 6.8, T.lz - 2, red, ctx.flat);
  f.wall(tw - 0.6, 13.6, T.lx, Y0 + 24, T.lz + T.half + 0.05, ue, ctx.solid);
  f.wall(tw - 0.6, 13.6, T.lx - T.half - 0.05, Y0 + 24, T.lz, ue, ctx.solid, -Math.PI / 2);
  f.solid(T.lx - T.half, T.lx + T.half, T.lz - T.half, T.lz + T.half);
  towerFront(ctx, f);
  dressDeck(ctx, DECKS.tower);
  // The floors of the plan, lit up the side the painted signs leave clear.
  const floors = ["LIVE", "STUDIO", "STUDIO", "GATHER", "GALLERY", "GALLERY", "GALLERY", "TEACH", "CHILL", "CELEBRATE", "ROOF DECK"];
  floors.forEach((name, i) => {
    const y = Y0 + 7.4 + i * 3.05;
    f.box(0.12, 1.5, 8.4, T.lx + T.half + 0.06, y, T.lz, MAT.black());
    f.wall(8, 1.25, T.lx + T.half + 0.13, y, T.lz, neon(ctx, name, ["#ffd23a", "#ff4fd8", "#5ae0ff", "#39ff14"][i % 4]!, { w: 512, h: 80, border: false }), ctx.flat, Math.PI / 2);
  });
  f.lamp(T.lx, Y0 + 12, T.lz + T.half + 3, 0xffd8a0);
  // Sheds at its foot: long and low, corrugated roofs in red and white.
  const roof = new THREE.MeshStandardMaterial({ map: corrugated(), roughness: 0.7, metalness: 0.3 });
  roof.map!.repeat.set(4, 1);
  const shedWall = std(0xc8bca4, 0.9);
  const shed = (lx0: number, lx1: number, lz0: number, lz1: number, h: number) => {
    const cx = (lx0 + lx1) / 2;
    const cz = (lz0 + lz1) / 2;
    f.box(lx1 - lx0, h, lz1 - lz0, cx, Y0 + h / 2, cz, shedWall);
    for (const side of [1, -1]) f.add(new THREE.BoxGeometry(lx1 - lx0 + 0.6, 0.12, (lz1 - lz0) / 2 + 0.6), roof, cx, Y0 + h + 0.55, cz + side * ((lz1 - lz0) / 4), ctx.solid, 0, side * 0.2);
    f.solid(lx0, lx1, lz0, lz1);
  };
  shed(22, 66, -45, -28, 6);
  shed(57, 66, -26, -3, 5);
  // The gallery doors on the near shed, art hung either side.
  for (let i = 0; i < 3; i++) {
    const x = 26 + i * 4.6;
    f.box(3.4, 2.6, 0.12, x, Y0 + 2.3, -27.92, std(0x2a2420, 0.6));
    f.wall(3, 2.2, x, Y0 + 2.3, -27.84, lit(ctx, posterTex(300 + i * 13), 0.9, 1.3), ctx.flat);
  }
  f.wall(9, 1.2, 30.6, Y0 + 4.6, -27.85, neon(ctx, "GALLERY", "#ff4fd8", { w: 512, h: 112, border: false }), ctx.flat);
  // The stage, its back wall and lights, and the lawn in front.
  const S = TOWER_YARD.stage;
  ctx.flat.flat(26, 22, f.wx(S.lx, -20), Y0 + 0.03, f.wz(S.lx, -20), MAT.grass());
  f.box(S.w, S.top, S.d, S.lx, Y0 + S.top / 2, S.lz, MAT.darkWood());
  f.box(S.w, 6, 0.4, S.lx, Y0 + 3, S.lz - S.d / 2, std(0x1a1a1e, 0.8));
  for (const u of [-S.w / 2, S.w / 2]) f.box(0.3, 6.6, 0.3, S.lx + u, Y0 + 3.3, S.lz + S.d / 2 - 0.3, MAT.black());
  f.box(S.w + 0.4, 0.4, 0.4, S.lx, Y0 + 6.6, S.lz + S.d / 2 - 0.3, MAT.black());
  f.wall(12, 2, S.lx, Y0 + 4.6, S.lz - S.d / 2 + 0.22, neon(ctx, "LIVE AT THE TOWER", "#ffd23a", { sub: "MEMPHIS MADE · ALL AGES", w: 1024, h: 192 }), ctx.flat);
  for (const u of [-6.5, 6.5]) {
    f.box(1.4, 2.4, 1.2, S.lx + u, Y0 + S.top + 1.2, S.lz - 2, MAT.black());
    f.solid(S.lx + u - 0.7, S.lx + u + 0.7, S.lz - 2.6, S.lz - 1.4);
  }
  for (const [u, c] of [
    [-5, 0xff4fd8],
    [0, 0x5ae0ff],
    [5, 0xffd23a],
  ] as const) {
    f.box(0.4, 0.4, 0.5, S.lx + u, Y0 + 6.2, S.lz + S.d / 2 - 0.6, emissiveMat(ctx, c, 0.4, 3));
    f.flat(6, 6, S.lx + u, Y0 + S.top + 0.03, S.lz, poolMat(ctx, c, 0.4), ctx.flat);
    f.lamp(S.lx + u, Y0 + 5, S.lz + 1, c);
  }
  // The DJ's table, and a mic for each of the two out front.
  f.box(3.2, 1, 1, S.lx, Y0 + S.top + 0.5, S.lz - 1.6, std(0x2a1a3a, 0.7));
  for (const u of [-0.9, 0.9]) {
    f.add(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 20), MAT.black(), S.lx + u, Y0 + S.top + 1.05, S.lz - 1.6);
    f.add(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 12), std(0xff4fd8, 0.5), S.lx + u, Y0 + S.top + 1.06, S.lz - 1.6);
  }
  f.box(0.4, 0.12, 0.6, S.lx, Y0 + S.top + 1.06, S.lz - 1.6, MAT.chrome());
  for (const u of [-3, 2.5]) {
    f.add(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 6), MAT.chrome(), S.lx + u + 0.45, Y0 + S.top + 0.62, S.lz + 1.7);
    f.add(new THREE.SphereGeometry(0.075, 8, 6), MAT.black(), S.lx + u + 0.45, Y0 + S.top + 1.3, S.lz + 1.7);
  }
  f.solid(S.lx - S.w / 2, S.lx + S.w / 2, S.lz - S.d / 2 - 0.3, S.lz - S.d / 2 + 0.3);
  // The mural wall behind the plaza.
  const Wd = TOWER_YARD.wall;
  const wallW = Wd.lx1 - Wd.lx0;
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = Math.round((2048 * Wd.h) / wallW);
  const g = canvas.getContext("2d")!;
  const pw = canvas.width / Wd.panels;
  for (let i = 0; i < Wd.panels; i++) primePanel(g, i * pw, pw, canvas.height, i);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  artWall = { canvas, texture, panels: Wd.panels };
  const wm = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.05 });
  ctx.glow.emissive(wm, 0.05, 0.4);
  const wx = (Wd.lx0 + Wd.lx1) / 2;
  f.box(wallW + 0.6, Wd.h + 0.4, 0.5, wx, Y0 + Wd.h / 2 + 0.2, Wd.lz - 0.3, std(0x9a948a, 0.9));
  f.wall(wallW, Wd.h, wx, Y0 + Wd.h / 2 + 0.3, Wd.lz, wm, ctx.flat);
  f.solid(Wd.lx0 - 0.3, Wd.lx1 + 0.3, Wd.lz - 0.6, Wd.lz);
  f.lamp(wx, Y0 + 4, Wd.lz + 3, 0xfff0d0);
  skatePlaza(ctx, f, plaza);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ The South Mendenhall house

/**
 * A solid between an outline in front and the same outline moved, shrunk or bent behind it. Both
 * go anticlockwise as seen from the street. Every face is flat, its texture laid out in metres.
 */
function loft(front: [number, number][], back: [number, number][], zf: number, zb: number, tile = 3) {
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (pts: THREE.Vector3[], at: (p: THREE.Vector3) => [number, number]) => {
    for (const p of pts) {
      pos.push(p.x, p.y, p.z);
      const [u, v] = at(p);
      uv.push(u / tile, v / tile);
    }
  };
  const F = front.map(([x, y]) => new THREE.Vector3(x, y, zf));
  const B = back.map(([x, y]) => new THREE.Vector3(x, y, zb));
  const flat = (p: THREE.Vector3): [number, number] => [p.x, p.y];
  for (let i = 1; i < F.length - 1; i++) {
    tri([F[0]!, F[i]!, F[i + 1]!], flat);
    tri([B[0]!, B[i + 1]!, B[i]!], flat);
  }
  for (let i = 0; i < F.length; i++) {
    const j = (i + 1) % F.length;
    const along = F[j]!.clone().sub(F[i]!).normalize();
    // Courses run front to back up a roof or a side wall.
    const at = (p: THREE.Vector3): [number, number] => [p.z, p.clone().sub(F[i]!).dot(along)];
    tri([F[i]!, B[i]!, B[j]!], at);
    tri([F[i]!, B[j]!, F[j]!], at);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Grey shingles gone silver, in long level courses. */
function greyShingle() {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = "#4c5057";
    g.fillRect(0, 0, w, h);
    const r = rng(1970);
    const rows = 16;
    const rh = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = -r() * 60;
      while (x < w) {
        const len = 34 + r() * 74;
        const v = 104 + r() * 42;
        g.fillStyle = `rgb(${v - 9},${v + 3},${v + 8})`;
        g.fillRect(x, row * rh, len - 1.5, rh - 2);
        x += len;
      }
      g.fillStyle = "rgba(24,26,32,0.42)";
      g.fillRect(0, row * rh + rh - 4, w, 4);
    }
  });
}

/** White boards standing upright, gone a little grey. */
function uprightBoards() {
  return tex(256, 256, (g, w, h) => {
    const r = rng(38117);
    for (let i = 0; i < 16; i++) {
      const v = 206 + r() * 20;
      g.fillStyle = `rgb(${v - 10},${v + 1},${v + 10})`;
      g.fillRect(i * 16, 0, 16, h);
      g.fillStyle = "rgba(70,78,90,0.5)";
      g.fillRect(i * 16, 0, 1.6, h);
    }
    grime(g, w, h, 6, 300, 0.05);
  });
}

/**
 * From a photograph of it, front on: the shingled wall that climbs to a point at its left edge, a
 * roof swooping down to a carport on the left and down past the front door on the right, a tall
 * bay of glass behind with its corner rounded off in white boards, and a wing at the right under a
 * big shingled roof, held up off the ground. What stands behind the front is not in the picture;
 * it is kept plain here.
 */
export function mendenhallHouse(ctx: BuildCtx) {
  const s = SITES.mendenhall;
  const f = frameOf(ctx, s);
  const zf = -13;
  const shingle = new THREE.MeshStandardMaterial({ map: greyShingle(), roughness: 0.94 });
  const boards = new THREE.MeshStandardMaterial({ map: uprightBoards(), roughness: 0.85 });
  const trim = std(0x6d737c, 0.8);
  const dark = std(0x23262c, 0.9);
  const put = (front: [number, number][], back: [number, number][], z0: number, z1: number, mat: THREE.Material) => f.add(loft(front, back, z0, z1), mat, 0, Y0, 0);
  // The sail. It leans away behind the point, so it is as sharp from the side as from the front.
  put([[-6.2, 0], [0.35, 0], [0.35, 7.6], [-6.45, 13.6]], [[-6.2, 0], [0.35, 0], [0.35, 6.8], [-6.2, 7.6]], zf, zf - 8, shingle);
  // Down to the right over the front door, the lower edge cut on the slant.
  put([[0.35, 4.5], [5.5, 1.75], [6.9, 1.45], [0.35, 7.6]], [[0.35, 4.5], [5.5, 1.75], [6.9, 1.45], [0.35, 7.6]], zf, zf - 3.4, shingle);
  // Down to the left over the cars.
  put([[-12.7, 2.35], [-11.4, 2.55], [-6.2, 5.75], [-6.2, 8.4]], [[-12.7, 2.35], [-11.4, 2.55], [-6.2, 5.75], [-6.2, 7.9]], zf - 0.3, zf - 7.5, shingle);
  // Pale boards along the edges that hang over.
  for (const [x0, y0, x1, y1] of [[0.35, 4.5, 5.5, 1.75], [-11.4, 2.55, -6.2, 5.75]] as const) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    f.add(new THREE.BoxGeometry(len, 0.16, 0.14), trim, (x0 + x1) / 2, Y0 + (y0 + y1) / 2, zf + 0.05, ctx.solid, 0, 0, Math.atan2(y1 - y0, x1 - x0));
  }
  f.box(0.62, 2.6, 0.62, -11.8, Y0 + 1.3, zf - 0.8, boards);
  f.box(0.62, 2.6, 0.62, -11.8, Y0 + 1.3, zf - 7, boards);
  f.box(6, 5.4, 0.2, -9.1, Y0 + 1.2, zf - 7.4, dark);
  // The wall under the right-hand roof, and the grilled front door in it.
  f.add(tiledBox(6.6, 5, 0.3, 3), boards, 3.6, Y0 + 2.5, zf - 3.2);
  const warm = emissiveMat(ctx, 0xffd9a0, 0.1, 2);
  f.box(1.35, 2.5, 0.1, 1.75, Y0 + 1.25, zf - 3.02, MAT.white());
  f.wall(1.1, 2.3, 1.75, Y0 + 1.2, zf - 2.95, warm, ctx.solid);
  for (let i = -2; i <= 2; i++) f.box(0.05, 2.3, 0.05, 1.75 + i * 0.22, Y0 + 1.2, zf - 2.9, dark);
  for (const y of [0.5, 1.2, 1.9]) f.box(1.1, 0.05, 0.05, 1.75, Y0 + y, zf - 2.9, dark);
  f.wall(0.4, 2.1, 2.75, Y0 + 1.2, zf - 3.03, warm, ctx.solid);
  // The block behind, with the glass in the front of it and the corner turned in boards.
  const zg = zf - 4.4;
  const deep = 9;
  f.add(tiledBox(6.9, 9.4, deep, 3), boards, 1.95, Y0 + 4.7, zg - deep / 2);
  f.add(tiledBox(1.5, 9.4, deep - 1.5, 3), boards, 6.05, Y0 + 4.7, zg - 1.5 - (deep - 1.5) / 2);
  const bend = new THREE.CylinderGeometry(1.5, 1.5, 9.4, 20, 1, true, 0, Math.PI / 2);
  const buv = bend.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < buv.count; i++) buv.setXY(i, (buv.getX(i) * 2.36) / 3, (buv.getY(i) * 9.4) / 3);
  f.add(bend, boards, 5.3, Y0 + 4.7, zg - 1.5);
  f.box(8.5, 0.16, deep + 0.2, 2.55, Y0 + 9.48, zg - deep / 2 - 0.2, trim);
  const sky = new THREE.MeshStandardMaterial({ color: 0x7f9fbe, emissive: 0xffd9a0, emissiveIntensity: 0.02, roughness: 0.12, metalness: 0.35 });
  ctx.glow.emissive(sky, 0.02, 0.4);
  f.wall(4.9, 5.4, 2.8, Y0 + 6.05, zg + 0.04, sky, ctx.solid);
  for (let i = 0; i <= 4; i++) f.box(0.1, 5.5, 0.12, 0.35 + i * 1.225, Y0 + 6.05, zg + 0.08, MAT.white());
  for (let i = 0; i <= 4; i++) f.box(5, 0.1, 0.12, 2.8, Y0 + 3.35 + i * 1.35, zg + 0.08, MAT.white());
  // The wing: a long shingled roof over a boarded box, up off the ground on a post.
  const zw = zg + 0.7;
  put([[6.4, 4.9], [12.6, 4.9], [11.4, 9.5], [6.4, 9.5]], [[6.4, 4.9], [12.6, 4.9], [11.4, 9.5], [6.4, 9.5]], zw - 2.6, zw - 5.6, shingle);
  f.add(wingSlope(6.4, 12.6, 11.4, 4.9, 9.5, zw + 0.25, zw - 2.6), shingle, 0, Y0, 0);
  f.add(wingSlope(6.4, 12.6, 11.4, 4.9, 9.5, -(zw - 8.4), -(zw - 5.6), true), shingle, 0, Y0, 0);
  f.add(tiledBox(6.4, 1.95, 8, 3), boards, 9.3, Y0 + 4, zw - 4);
  f.wall(0.62, 1, 9.7, Y0 + 4.1, zw + 0.05, warm, ctx.solid);
  f.box(0.78, 0.1, 0.08, 9.7, Y0 + 4.65, zw + 0.05, MAT.white());
  f.box(0.78, 0.1, 0.08, 9.7, Y0 + 3.55, zw + 0.05, MAT.white());
  f.add(tiledBox(4.6, 3.1, 6.4, 3), boards, 8.4, Y0 + 1.55, zw - 4.8);
  f.box(0.22, 3.1, 0.22, 12.3, Y0 + 1.55, zw - 0.2, MAT.white());
  f.box(0.22, 3.1, 0.22, 12.3, Y0 + 1.55, zw - 7.8, MAT.white());
  f.solid(-6.3, 0.5, zf - 8, zf);
  f.solid(-12.2, -6.2, zf - 7.6, zf - 0.4);
  f.solid(0.3, 7, zf - 3.4, zf - 2.9);
  f.solid(3.4, 7, zf - 3.4, zf);
  f.solid(-1.6, 12.5, zg - deep, zg + 0.7);
  // Two cars nosed in under the carport.
  for (const [cx, paint, tall] of [[-10.3, 0x8d9299, 0.2], [-7.9, 0x3b2a28, 0.5]] as const) {
    const body = std(paint, 0.35, 0.5);
    f.box(1.75, 0.62, 4.1, cx, Y0 + 0.68, zf - 3.6, body);
    f.box(1.55, 0.5 + tall, 2.4, cx, Y0 + 1.2 + tall / 2, zf - 4, std(0x1a2028, 0.15, 0.4));
    for (const sx of [-0.62, 0.62]) {
      f.box(0.3, 0.16, 0.05, cx + sx, Y0 + 0.78, zf - 1.52, emissiveMat(ctx, 0xc02018, 0.3, 0.7));
      for (const z of [-2.4, -4.9]) f.add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14).rotateZ(Math.PI / 2), dark, cx + sx * 1.2, Y0 + 0.34, zf + z);
    }
  }
  // The drive across the front, and the bushes in front of the sail.
  // Poured as its own lots, so the lawn is cut away for them.
  for (const [x0, x1, z0, z1] of [[-12.7, 4.3, -11.2, -5.6], [-12.1, -6.3, -20.6, -11.2], [-12.7, -6.7, -5.6, 0], [0.95, 2.55, -16, -11.2]] as const)
    lotSurface(ctx, { minX: f.wx(x0, 0), maxX: f.wx(x1, 0), minZ: f.wz(0, z0), maxZ: f.wz(0, z1) }, "concrete");
  for (const [bx, bz, k] of [[-5.2, zf + 0.8, 0.9], [-3.6, zf + 0.9, 0.8], [-2, zf + 0.8, 1.1], [-0.4, zf + 0.9, 1], [6.8, zf + 1, 1.2], [8.6, zf + 0.5, 1.1], [10.4, zf + 0.2, 0.9]] as const)
    bush(ctx, f.wx(bx, bz), f.wz(bx, bz), k, Y0);
  tree(ctx, f.wx(-16.5, zf - 9), f.wz(-16.5, zf - 9), 1.5, Y0);
  tree(ctx, f.wx(-12, zf - 14), f.wz(-12, zf - 14), 1.4, Y0);
  tree(ctx, f.wx(17, zf - 10), f.wz(17, zf - 10), 1.1, Y0);
  f.flat(6, 6, 1.75, Y0 + 0.03, zf - 0.6, poolMat(ctx, 0xffd9a0, 0.4), ctx.flat);
  f.lamp(1.75, Y0 + 3, zf - 1.6, 0xffd9a0);
  f.lamp(-9, Y0 + 2.8, zf - 1, 0xffe6c0);
  plaque(ctx, s);
}

/** One slope of the wing's roof: wider at the eave than at the ridge. `flip` faces it the other way. */
function wingSlope(x0: number, x1: number, top: number, y0: number, y1: number, z0: number, z1: number, flip = false) {
  const m = flip ? -1 : 1;
  const run = Math.hypot(y1 - y0, z1 - z0);
  type P = [number, number, number, number, number];
  const face: P[] = [
    [x0, y0, m * z0, x0, 0],
    [x1, y0, m * z0, x1, 0],
    [top, y1, m * z1, top, run],
    [x0, y1, m * z1, x0, run],
  ];
  // The end, closing the slope down to the wing under it.
  const end: P[] = [
    [x1, y0, m * z0, 0, 0],
    [x1, y0, m * z1, Math.abs(z1 - z0), 0],
    [top, y1, m * z1, Math.abs(z1 - z0), run],
  ];
  const order = [face[0]!, face[1]!, face[2]!, face[0]!, face[2]!, face[3]!, end[0]!, end[1]!, end[2]!];
  if (flip) for (let i = 0; i < order.length; i += 3) [order[i + 1], order[i + 2]] = [order[i + 2]!, order[i + 1]!];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(order.flatMap((p) => p.slice(0, 3)), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(order.flatMap((p) => [p[3] / 3, p[4] / 3]), 2));
  g.computeVertexNormals();
  return g;
}
