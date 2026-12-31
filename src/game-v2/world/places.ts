import * as THREE from "three";
import { rng } from "../core/util";
import { tex } from "../gfx/tex";
import { lotSurface, midrise } from "./buildings";
import { Frame, MAT, YAW, bench, bush, emissiveMat, globeLamp, hedge, painted, poolMat, sign, std, tiledBox, tree, type BuildCtx } from "./kit";
import { frameOf, plaque } from "./lost";
import { ARMY_PARK } from "./markers";
import { CURB, SITES, type Rect } from "./map";

/**
 * More of the city, on what were ordinary blocks: the house on the hill with the music gates, the
 * big houses on Adams, the cottage by the stockyards, the old cemetery, the corner where Ida B. Wells
 * stands, and the little park where the 1866 marker is.
 */
const Y0 = CURB;

let glass: THREE.MeshStandardMaterial | null = null;
let glassFor: BuildCtx | null = null;
/** Dark by day with the sky in it; lamplight at night. */
function sashGlass(ctx: BuildCtx) {
  if (glass && glassFor === ctx) return glass;
  glassFor = ctx;
  glass = new THREE.MeshStandardMaterial({ color: 0x2c3c48, roughness: 0.12, metalness: 0.5, emissive: 0xffc880, emissiveIntensity: 0.02 });
  ctx.glow.emissive(glass, 0.02, 0.8);
  return glass;
}
/** A sash window standing off a wall: frame, dark glass that warms at night, and its bars. */
export function sash(f: Frame, x: number, y: number, z: number, w: number, h: number, frame: THREE.Material, shutters?: THREE.Material) {
  const ctx = f.ctx;
  f.box(w + 0.26, h + 0.26, 0.1, x, y, z + 0.03, frame);
  f.wall(w, h, x, y, z + 0.09, sashGlass(ctx), ctx.solid);
  f.box(w, 0.06, 0.05, x, y, z + 0.11, frame);
  f.box(0.05, h, 0.05, x, y, z + 0.11, frame);
  f.box(w + 0.44, 0.12, 0.24, x, y - h / 2 - 0.14, z + 0.08, frame);
  if (shutters) for (const s of [-1, 1]) f.box(w * 0.42, h + 0.1, 0.07, x + s * (w * 0.74 + 0.1), y, z + 0.05, shutters);
}

/** A round column with a base and a leafy top. */
export function column(f: Frame, x: number, z: number, h: number, r: number, mat: THREE.Material, y0 = Y0) {
  f.add(new THREE.CylinderGeometry(r * 0.84, r, h - r * 2, 22), mat, x, y0 + h / 2, z);
  f.box(r * 2.7, r * 0.7, r * 2.7, x, y0 + r * 0.35, z, mat);
  f.add(new THREE.CylinderGeometry(r * 1.15, r * 1.25, r * 0.5, 22), mat, x, y0 + r * 0.95, z);
  f.add(new THREE.CylinderGeometry(r * 1.45, r * 0.86, r * 1.3, 12), mat, x, y0 + h - r * 1.1, z);
  f.box(r * 3, r * 0.4, r * 3, x, y0 + h - r * 0.2, z, mat);
}

/** A flat triangle for a gable or a pediment, standing on y 0, with a little depth. */
export function gable(w: number, h: number, d: number) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
  return g;
}

/** Four slopes up to a flat: the roof on a square house. */
export function hipRoof(w: number, d: number, h: number, top = 0.3) {
  const t = new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2, h, 4, 1).rotateY(Math.PI / 4);
  return t.scale(w, 1, d);
}

/** Somebody cast in bronze or cut in marble: a woman in a long dress, standing. About `h` tall. */
export function lady(f: Frame, x: number, y: number, z: number, mat: THREE.Material, h = 1.85, wings = false) {
  const k = h / 1.85;
  const put = (g: THREE.BufferGeometry, dx: number, dy: number, dz: number, pitch = 0, roll = 0) => f.add(g.scale(k, k, k), mat, x + dx * k, y + dy * k, z + dz * k, f.ctx.solid, 0, pitch, roll);
  const skirt = [[0.42, 0], [0.4, 0.1], [0.33, 0.4], [0.25, 0.75], [0.17, 1.0], [0.145, 1.08]].map(([r, v]) => new THREE.Vector2(r, v));
  put(new THREE.LatheGeometry(skirt, 22), 0, 0, 0);
  // Folds down the front of it.
  for (let i = 0; i < 9; i++) {
    const a = -1.3 + i * 0.32;
    put(new THREE.CylinderGeometry(0.012, 0.03, 0.95, 5), Math.sin(a) * 0.29, 0.5, Math.cos(a) * 0.29, -0.24 * Math.cos(a), 0.24 * Math.sin(a));
  }
  put(new THREE.CylinderGeometry(0.2, 0.145, 0.34, 18).scale(1, 1, 0.72), 0, 1.24, 0);
  put(new THREE.SphereGeometry(0.2, 18, 12).scale(1, 0.45, 0.7), 0, 1.41, 0);
  put(new THREE.CylinderGeometry(0.055, 0.075, 0.14, 12), 0, 1.51, 0);
  put(new THREE.SphereGeometry(0.115, 18, 14).scale(0.9, 1.15, 1), 0, 1.66, 0.01);
  put(new THREE.SphereGeometry(0.125, 16, 12).scale(1, 0.9, 1), 0, 1.71, -0.03);
  put(new THREE.SphereGeometry(0.075, 14, 10), 0, 1.79, -0.09);
  for (const s of [-1, 1]) {
    // Full sleeves to the elbow, hands together in front holding her papers.
    put(new THREE.SphereGeometry(0.105, 14, 10), s * 0.23, 1.36, 0);
    put(new THREE.CylinderGeometry(0.075, 0.055, 0.3, 10), s * 0.26, 1.18, 0.03, -0.2, 0);
    put(new THREE.CylinderGeometry(0.045, 0.036, 0.28, 10), s * 0.17, 1.05, 0.15, -1.2, s * 0.6);
  }
  if (wings) {
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(0.13, 0.95 - i * 0.1, 0.035), s * (0.14 + i * 0.09), 1.42 - i * 0.05, -0.16 - i * 0.012, 0.08, -s * (0.16 + i * 0.14));
  } else put(new THREE.BoxGeometry(0.2, 0.03, 0.26), 0, 1.06, 0.26, 0.4);
}

const stoneTex = (base: string, seed: number) =>
  new THREE.MeshStandardMaterial({
    roughness: 0.92,
    map: tex(256, 256, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      const r = rng(seed);
      for (let y = 0; y < 6; y++) {
        let x = (y % 2) * -30;
        while (x < w) {
          const bw = 44 + r() * 46;
          const v = r();
          g.fillStyle = v > 0.5 ? `rgba(255,245,225,${(v - 0.5) * 0.4})` : `rgba(60,45,30,${v * 0.36})`;
          g.fillRect(x, (y * h) / 6, bw, h / 6);
          g.strokeStyle = "rgba(70,58,44,0.5)";
          g.lineWidth = 2;
          g.strokeRect(x, (y * h) / 6, bw, h / 6);
          x += bw;
        }
      }
    }),
  });

// ------------------------------------------------------------------ Graceland

export const GRACELAND_DOOR = { lx: 0, lz: -23.2 };

export function graceland(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.graceland;
  const f = frameOf(ctx, s);
  const tan = stoneTex("#b9a582", 11);
  const trim = std(0xf6f3ea, 0.6);
  const green = std(0x24503a, 0.7);
  const slate = std(0x4c4a4c, 0.9);
  // The house: two stories of tan stone, wings each side, four white columns under a pediment.
  const zf = -29;
  const wall = (w: number, h: number, d: number, x: number, z: number) => f.add(tiledBox(w, h, d, 3), tan, x, Y0 + 0.5 + h / 2, z);
  f.box(44, 0.5, 13, 0, Y0 + 0.25, zf - 6, MAT.concrete());
  wall(18, 7.4, 11, 0, zf - 5.5);
  wall(11, 4, 9, -14.4, zf - 6);
  wall(11, 4, 9, 14.4, zf - 6);
  f.add(hipRoof(19.2, 12.2, 2.8, 0.36), slate, 0, Y0 + 9.3, zf - 5.5);
  for (const sx of [-1, 1]) {
    f.add(hipRoof(12, 10, 1.7, 0.4), slate, sx * 14.4, Y0 + 5.35, zf - 6);
    f.box(11.4, 0.3, 9.4, sx * 14.4, Y0 + 4.55, zf - 6, trim);
    f.add(tiledBox(1.4, 3.2, 1.1, 2), tan, sx * 7.4, Y0 + 10.6, zf - 7);
  }
  f.box(18.6, 0.5, 11.6, 0, Y0 + 7.95, zf - 5.5, trim);
  // The porch: steps, columns, the pediment, two stone lions.
  f.box(11.4, 0.5, 4.4, 0, Y0 + 0.25, zf + 2.2, MAT.concrete());
  for (let i = 0; i < 3; i++) f.box(6.4 - i * 0.5, 0.16, 1.4 - i * 0.4, 0, Y0 + 0.08 + i * 0.16, zf + 5.1 - i * 0.2, MAT.concrete());
  for (const x of [-4.6, -1.7, 1.7, 4.6]) column(f, x, zf + 3.6, 7.1, 0.34, trim, Y0 + 0.5);
  f.box(11.2, 0.9, 4.3, 0, Y0 + 8, zf + 2.1, trim);
  f.add(gable(11.8, 2.5, 4.3), trim, 0, Y0 + 8.45, zf);
  f.add(new THREE.CircleGeometry(0.6, 24), std(0x26323a, 0.2, 0.3), 0, Y0 + 9.35, zf + 4.32);
  for (const sx of [-1, 1]) {
    const len = Math.hypot(6.2, 2.7);
    f.add(new THREE.BoxGeometry(len, 0.16, 4.8), slate, sx * 3.05, Y0 + 9.82, zf + 2.1, ctx.solid, 0, 0, -sx * Math.atan2(2.5, 5.9));
    // The lions, lying down either side of the steps.
    const st = std(0xe8e6e0, 0.6);
    f.box(0.9, 0.5, 2, sx * 3.9, Y0 + 0.25, zf + 5.4, st);
    f.add(new THREE.CapsuleGeometry(0.27, 0.9, 6, 12).rotateX(Math.PI / 2), st, sx * 3.9, Y0 + 0.78, zf + 5.3);
    f.add(new THREE.SphereGeometry(0.34, 14, 10), st, sx * 3.9, Y0 + 1.12, zf + 6);
    f.add(new THREE.SphereGeometry(0.2, 12, 10), st, sx * 3.9, Y0 + 1.1, zf + 6.24);
    for (const q of [-1, 1]) f.add(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8).rotateX(Math.PI / 2), st, sx * 3.9 + q * 0.17, Y0 + 0.6, zf + 6.2);
  }
  // The front door, with coloured glass either side and over it.
  f.box(2.7, 3.5, 0.16, 0, Y0 + 2.25, zf + 0.06, trim);
  f.box(1.25, 2.6, 0.1, 0, Y0 + 1.8, zf + 0.16, std(0xf2efe6, 0.5));
  const stain = tex(256, 256, (g) => {
    g.fillStyle = "#1a2a4a";
    g.fillRect(0, 0, 256, 256);
    ["#2a5ac0", "#e8e4d8", "#c03a3a", "#5a8ae0"].forEach((c, i) => {
      g.fillStyle = c;
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.ellipse(20 + ((k * 87 + i * 40) % 230), 20 + ((k * 53 + i * 60) % 230), 16, 30, k, 0, 7);
        g.fill();
      }
    });
  }, { repeat: false });
  const stained = new THREE.MeshBasicMaterial({ map: stain, toneMapped: false });
  ctx.glow.basic(stained, 0.6, 1.5);
  for (const sx of [-1, 1]) f.wall(0.42, 2.6, sx * 0.97, Y0 + 1.8, zf + 0.17, stained, ctx.flat);
  f.wall(2.3, 0.5, 0, Y0 + 3.5, zf + 0.17, stained, ctx.flat);
  for (const x of [-6.6, -3.4, 3.4, 6.6]) {
    sash(f, x, Y0 + 2.6, zf, 1.1, 2.3, trim, green);
    sash(f, x, Y0 + 6.1, zf, 1.1, 1.9, trim, green);
  }
  sash(f, 0, Y0 + 6.1, zf, 1.1, 1.9, trim, green);
  for (const x of [-17, -14.4, -11.8, 11.8, 14.4, 17]) sash(f, x, Y0 + 2.4, zf - 1.5, 1, 2, trim, green);
  f.solid(-9, 9, zf - 11, zf);
  f.solid(-20, -9, zf - 10.5, zf - 1.5);
  f.solid(9, 20, zf - 10.5, zf - 1.5);
  for (const x of [-4.6, -1.7, 1.7, 4.6]) f.solid(x - 0.3, x + 0.3, zf + 3.3, zf + 3.9);
  f.lamp(0, Y0 + 5, zf + 3, 0xffe2b0);
  f.flat(16, 10, 0, Y0 + 0.03, zf + 6, poolMat(ctx, 0xffe2b0, 0.4), ctx.flat);
  for (const x of [-30, 30]) f.flat(26, 14, x * 0.42, Y0 + 0.028, zf + 5, poolMat(ctx, 0x7aa8ff, 0.24), ctx.flat);
  // The drive: a loop up from the gates, and back down.
  const drive = std(0x4a4a4e, 0.95);
  f.flat(7, 11, 0, Y0 + 0.02, -5.5, drive);
  const loop = new THREE.RingGeometry(10.5, 15.5, 56, 1, 0, Math.PI).rotateX(-Math.PI / 2);
  f.add(loop.scale(1, 1, 0.62), drive, 0, Y0 + 0.018, -10.6, ctx.ground);
  f.flat(31, 4.6, 0, Y0 + 0.019, -21.4, drive);
  f.flat(5, 11, -13, Y0 + 0.017, -15.6, drive);
  f.flat(5, 11, 13, Y0 + 0.017, -15.6, drive);
  // The stone wall along the road, and the music gates.
  const field = stoneTex("#a08a70", 27);
  for (const sx of [-1, 1]) {
    f.add(tiledBox(56, 1.7, 0.6, 2.4), field, sx * 33, Y0 + 0.85, -1.6);
    f.box(56.2, 0.14, 0.76, sx * 33, Y0 + 1.76, -1.6, MAT.concrete());
    f.solid(sx > 0 ? 5 : -61, sx > 0 ? 61 : -5, -2, -1.2);
    f.add(tiledBox(1.3, 3, 1.3, 2.4), field, sx * 5.2, Y0 + 1.5, -1.6);
    f.box(1.6, 0.2, 1.6, sx * 5.2, Y0 + 3.08, -1.6, MAT.concrete());
    f.add(new THREE.SphereGeometry(0.3, 14, 10), emissiveMat(ctx, 0xfff0cc, 0.4, 2), sx * 5.2, Y0 + 3.5, -1.6);
  }
  const gate = tex(512, 384, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "#f4f6f8";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(6, h - 6);
    g.lineTo(6, 120);
    g.quadraticCurveTo(w * 0.5, 100, w - 6, 20);
    g.lineTo(w - 6, h - 6);
    g.closePath();
    g.stroke();
    g.lineWidth = 3;
    for (let x = 30; x < w - 10; x += 21) {
      g.beginPath();
      g.moveTo(x, h - 6);
      g.lineTo(x, 128 - (x / w) * 92);
      g.stroke();
    }
    // Five lines of music, notes on them, and a man with a guitar.
    g.lineWidth = 5;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(10, 190 + i * 24);
      g.quadraticCurveTo(w / 2, 170 + i * 24, w - 10, 140 + i * 26);
      g.stroke();
    }
    g.fillStyle = "#f4f6f8";
    for (const [x, y] of [[60, 236], [120, 200], [330, 210], [400, 172], [456, 226]] as const) {
      g.beginPath();
      g.ellipse(x, y, 15, 11, -0.4, 0, 7);
      g.fill();
      g.fillRect(x + 10, y - 58, 5, 58);
    }
    g.fillStyle = "#3a8ae0";
    g.beginPath();
    g.ellipse(222, 160, 15, 19, 0, 0, 7);
    g.fill();
    g.fillRect(203, 180, 38, 76);
    g.fillRect(200, 250, 16, 96);
    g.fillRect(230, 250, 16, 96);
    g.fillStyle = "#e8b84a";
    g.save();
    g.translate(222, 226);
    g.rotate(-0.5);
    g.beginPath();
    g.ellipse(-12, 0, 26, 19, 0, 0, 7);
    g.fill();
    g.fillRect(4, -5, 74, 9);
    g.restore();
  }, { repeat: false, aniso: 8 });
  const iron = new THREE.MeshStandardMaterial({ map: gate, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.3, emissive: 0xffffff, emissiveMap: gate, emissiveIntensity: 0.1 });
  ctx.glow.emissive(iron, 0.08, 0.7);
  // Standing open, so anybody can walk up to the house.
  f.wall(4.2, 3.1, -4.5, Y0 + 1.6, -3.8, iron, ctx.solid, Math.PI / 2 - 0.25);
  const flip = new THREE.PlaneGeometry(4.2, 3.1);
  const fu = flip.getAttribute("uv");
  for (let i = 0; i < fu.count; i++) fu.setX(i, 1 - fu.getX(i));
  f.add(flip, iron, 4.5, Y0 + 1.6, -3.8, ctx.solid, -Math.PI / 2 + 0.25);
  // Old oaks down the lawn, a pink car on the drive, and a garden to the side.
  const r = rng(1957);
  for (const [x, z] of [[-24, -12], [-34, -24], [-48, -13], [-55, -33], [-29, -36], [24, -12], [33, -25], [47, -12], [56, -30], [28, -37], [-41, -35], [43, -36]] as const) tree(ctx, f.wx(x, z), f.wz(x, z), 1.1 + r() * 0.6, Y0);
  for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) bush(ctx, f.wx(sx * (9.8 + i * 1.15), zf - 0.4), f.wz(sx * (9.8 + i * 1.15), zf - 0.4), 0.65, Y0, i % 3 ? "hedge" : "flowers");
  const pink = std(0xf2a8bc, 0.25, 0.3);
  const cx = 13;
  const cz = -17;
  f.box(2, 0.5, 5.6, cx, Y0 + 0.62, cz, pink);
  f.box(1.95, 0.3, 5.4, cx, Y0 + 0.9, cz, pink);
  f.box(1.7, 0.5, 2.1, cx, Y0 + 1.28, cz - 0.2, std(0x1c2a34, 0.1, 0.5));
  f.box(1.76, 0.1, 2, cx, Y0 + 1.56, cz - 0.2, MAT.white());
  for (const sx of [-0.92, 0.92]) {
    f.add(new THREE.ConeGeometry(0.16, 0.9, 4).rotateX(-1.25), pink, cx + sx, Y0 + 1.2, cz - 2.4);
    f.add(new THREE.SphereGeometry(0.07, 8, 6), emissiveMat(ctx, 0xff2a2a, 0.6, 1.5), cx + sx, Y0 + 1.16, cz - 2.86);
    for (const z of [-1.8, 1.8]) {
      f.add(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 18).rotateZ(Math.PI / 2), MAT.black(), cx + sx, Y0 + 0.36, cz + z);
      f.add(new THREE.CylinderGeometry(0.24, 0.24, 0.24, 18).rotateZ(Math.PI / 2), MAT.white(), cx + sx, Y0 + 0.36, cz + z);
    }
    f.add(new THREE.SphereGeometry(0.14, 10, 8), emissiveMat(ctx, 0xfff4d8, 0.5, 1.8), cx + sx * 0.75, Y0 + 0.82, cz + 2.78);
  }
  f.box(1.9, 0.14, 0.12, cx, Y0 + 0.48, cz + 2.86, MAT.chrome());
  f.solid(cx - 1.1, cx + 1.1, cz - 2.9, cz + 2.9);
  for (const x of [-22, 22]) globeLamp(ctx, f.wx(x, -20), f.wz(x, -20), Y0);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Victorian Village

export const VICTORIAN = { fontaine: 282, mallory: 330 };

export function victorianVillage(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.victorian;
  const front = L.maxX;
  const trim = std(0xf0e8d6, 0.7);
  const slate = painted("shingles", 0x8a8088, 0.95);
  const walk = (f: Frame, x: number, z0: number, z1: number, w = 2.4) => f.flat(w, z0 - z1, x, Y0 + 0.016, (z0 + z1) / 2, MAT.pavers(ctx.glow), ctx.ground, 4);
  const brackets = (f: Frame, x0: number, x1: number, y: number, z: number) => {
    for (let x = x0; x <= x1; x += 0.9) f.box(0.16, 0.5, 0.5, x, y, z, trim);
  };
  /** A tall pointed-top window with a carved hood. */
  const tall = (f: Frame, x: number, y: number, z: number, h: number) => {
    sash(f, x, y, z, 1, h, trim);
    f.add(new THREE.CylinderGeometry(0.72, 0.72, 0.2, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), trim, x, y + h / 2 + 0.05, z + 0.08);
  };
  // ---- Woodruff-Fontaine, 1870: red brick, mansard roof, and the tower over the door.
  {
    const f = new Frame(ctx, front, VICTORIAN.fontaine, YAW.east);
    const brick = MAT.brick("#b08474", 41);
    const zf = -13;
    f.box(17, 0.9, 13, 0, Y0 + 0.45, zf - 6, std(0xc9c2b0, 0.9));
    f.add(tiledBox(16, 8, 12, 2.4), brick, 0, Y0 + 4.9, zf - 6);
    f.box(16.8, 0.45, 12.8, 0, Y0 + 9.1, zf - 6, trim);
    brackets(f, -7.8, 7.8, Y0 + 8.75, zf + 0.25);
    f.add(hipRoof(16.4, 12.4, 3.2, 0.74), slate, 0, Y0 + 10.9, zf - 6);
    f.box(12.4, 0.2, 9.4, 0, Y0 + 12.55, zf - 6, trim);
    for (const x of [-5, 5]) {
      f.box(1.7, 2.1, 1, x, Y0 + 10.6, zf - 0.9, trim);
      f.add(gable(2.1, 0.8, 1.2), slate, x, Y0 + 11.6, zf - 1.5);
      sash(f, x, Y0 + 10.5, zf - 0.42, 0.9, 1.3, trim);
    }
    // The tower.
    f.add(tiledBox(4.6, 13.4, 4.6, 2.4), brick, 0, Y0 + 7.6, zf - 1);
    f.box(5.3, 0.4, 5.3, 0, Y0 + 14.4, zf - 1, trim);
    f.add(hipRoof(5, 5, 4, 0.36), slate, 0, Y0 + 16.5, zf - 1);
    f.box(2.1, 0.2, 2.1, 0, Y0 + 18.6, zf - 1, trim);
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]] as const) f.add(new THREE.ConeGeometry(0.06, 0.9, 5), MAT.black(), dx, Y0 + 19.1, zf - 1 + dz);
    const zt = zf + 1.3;
    tall(f, 0, Y0 + 12.1, zt, 1.9);
    tall(f, 0, Y0 + 7.4, zt, 2.5);
    for (const x of [-5.4, 5.4]) {
      tall(f, x, Y0 + 3.2, zf, 2.8);
      tall(f, x, Y0 + 7, zf, 2.4);
    }
    // Porch across the front, turned posts, steps up to the double doors.
    f.box(8, 0.9, 3, 0, Y0 + 0.45, zt + 1.4, std(0xc9c2b0, 0.9));
    f.box(8.6, 0.3, 3.4, 0, Y0 + 4.6, zt + 1.5, trim);
    for (const x of [-3.7, -1.7, 1.7, 3.7]) {
      f.add(new THREE.CylinderGeometry(0.11, 0.15, 3.6, 12), trim, x, Y0 + 2.7, zt + 2.7);
      f.add(new THREE.TorusGeometry(0.55, 0.06, 6, 14, Math.PI), trim, x + (x < 0 ? 0.5 : -0.5), Y0 + 3.9, zt + 2.7);
    }
    f.box(1.9, 2.9, 0.12, 0, Y0 + 2.35, zt + 0.06, std(0x3a1f14, 0.5));
    for (const sx of [-1, 1]) f.wall(0.6, 1.5, sx * 0.45, Y0 + 2.8, zt + 0.14, emissiveMat(ctx, 0xffdca0, 0.2, 1.4), ctx.flat);
    for (let i = 0; i < 4; i++) f.box(3.4, 0.22, 0.5, 0, Y0 + 0.11 + (3 - i) * 0.22, zt + 3.1 + i * 0.36, std(0xd8d0bc, 0.9));
    f.solid(-8, 8, zf - 12, zf);
    f.solid(-2.4, 2.4, zf, zt);
    f.lamp(0, Y0 + 3.8, zt + 2, 0xffdca0);
    f.flat(10, 8, 0, Y0 + 0.03, zt + 5, poolMat(ctx, 0xffdca0, 0.36), ctx.flat);
    walk(f, 0, 0, zt + 4.4);
  }
  // ---- Mallory-Neely: Italianate, cream stucco, a square tower and a round one.
  {
    const f = new Frame(ctx, front, VICTORIAN.mallory, YAW.east);
    const wall = std(0xd9c49a, 0.88);
    const rust = std(0x7a3a2a, 0.8);
    const zf = -14;
    f.box(19, 0.8, 14, 0, Y0 + 0.4, zf - 6.5, std(0xa89a80, 0.9));
    f.box(18, 9.2, 13, 0, Y0 + 5.4, zf - 6.5, wall);
    f.box(19, 0.4, 14, 0, Y0 + 10.1, zf - 6.5, rust);
    brackets(f, -8.8, 8.8, Y0 + 9.7, zf + 0.25);
    f.add(hipRoof(18.6, 13.6, 2, 0.5), slate, 0, Y0 + 11.3, zf - 6.5);
    f.box(4.4, 15, 4.4, -2, Y0 + 7.9, zf - 0.6, wall);
    f.box(5.2, 0.4, 5.2, -2, Y0 + 15.5, zf - 0.6, rust);
    f.add(hipRoof(5.1, 5.1, 2.2, 0.1), slate, -2, Y0 + 16.8, zf - 0.6);
    const zt = zf + 1.6;
    for (const x of [-2.9, -2, -1.1]) sash(f, x, Y0 + 13.2, zt, 0.55, 2, trim);
    sash(f, -2, Y0 + 7.8, zt, 1.2, 2.4, trim);
    for (const x of [-7, 2.9, 6.6]) {
      sash(f, x, Y0 + 3.2, zf, 1.1, 2.8, trim, rust);
      sash(f, x, Y0 + 7.4, zf, 1.1, 2.2, trim, rust);
    }
    f.box(18, 0.24, 0.2, 0, Y0 + 5.3, zf + 0.08, rust);
    // A veranda round the corner.
    f.box(12, 0.8, 3, 3.4, Y0 + 0.4, zf + 1.6, std(0xa89a80, 0.9));
    f.box(12.6, 0.26, 3.4, 3.4, Y0 + 4.5, zf + 1.7, rust);
    for (let x = -2; x <= 9; x += 2.2) f.add(new THREE.CylinderGeometry(0.12, 0.15, 3.6, 12), trim, x, Y0 + 2.6, zf + 2.9);
    f.box(1.7, 2.8, 0.12, -2, Y0 + 2.2, zt + 0.06, std(0x4a2a1a, 0.5));
    for (let i = 0; i < 3; i++) f.box(2.8, 0.26, 0.5, -2, Y0 + 0.13 + (2 - i) * 0.26, zt + 0.5 + i * 0.4, std(0xd8d0bc, 0.9));
    f.solid(-9, 9, zf - 13, zf);
    f.solid(-4.3, 0.3, zf, zt);
    f.solid(0.4, 9.4, zf, zf + 3.1);
    f.lamp(2, Y0 + 4, zf + 2, 0xffdca0);
    walk(f, -2, 0, zt + 1.6);
  }
  // Iron fence along Adams with openings at the walks, gas lamps, and magnolias.
  const iron = MAT.black();
  const f = new Frame(ctx, front, (L.minZ + L.maxZ) / 2, YAW.east);
  const mid = (L.minZ + L.maxZ) / 2;
  const gaps = [VICTORIAN.fontaine, VICTORIAN.mallory + 2].map((z) => mid - z);
  const half = (L.maxZ - L.minZ) / 2;
  const runs: [number, number][] = [];
  let from = -half + 1;
  for (const g of [...gaps].sort((a, b) => a - b)) {
    runs.push([from, g - 1.8]);
    from = g + 1.8;
  }
  runs.push([from, half - 1]);
  for (const [a, b] of runs) {
    f.box(b - a, 0.06, 0.06, (a + b) / 2, Y0 + 1.1, -0.8, iron);
    f.box(b - a, 0.06, 0.06, (a + b) / 2, Y0 + 0.25, -0.8, iron);
    for (let x = a; x <= b; x += 0.42) f.box(0.035, 1.35, 0.035, x, Y0 + 0.68, -0.8, iron);
    f.solid(a, b, -1, -0.6);
  }
  for (const g of gaps) for (const sx of [-1.8, 1.8]) {
    f.box(0.36, 1.7, 0.36, g + sx, Y0 + 0.85, -0.8, std(0xc9c2b0, 0.9));
    f.add(new THREE.SphereGeometry(0.2, 12, 8), emissiveMat(ctx, 0xffe0a8, 0.4, 2), g + sx, Y0 + 1.95, -0.8);
  }
  const r = rng(1852);
  for (const [x, z] of [[405, 252], [382, 256], [404, 302], [380, 306], [405, 357], [384, 364], [398, 380], [376, 384], [376, 250]] as const) tree(ctx, x, z, 1.1 + r() * 0.5, Y0);
  // A rose garden and benches on the north end, round a little iron fountain.
  const gx = 394;
  const gz = 368;
  ctx.ground.add(new THREE.CircleGeometry(6, 36).rotateX(-Math.PI / 2), MAT.pavers(ctx.glow), gx, Y0 + 0.014, gz);
  ctx.solid.cyl(2, 2.1, 0.5, gx, Y0 + 0.25, gz, std(0xc9c2b0, 0.8), 28);
  ctx.solid.cyl(1.8, 1.8, 0.04, gx, Y0 + 0.5, gz, std(0x3a7a90, 0.1, 0.3), 28);
  ctx.solid.cyl(0.14, 0.3, 1.5, gx, Y0 + 1.1, gz, iron, 12);
  ctx.solid.cyl(0.8, 0.2, 0.24, gx, Y0 + 1.7, gz, iron, 20);
  f.solid(mid - gz - 2, mid - gz + 2, gx - front - 2, gx - front + 2);
  for (const a of [0.3, 1.87, 3.44, 5.01]) {
    bench(ctx, gx + Math.sin(a) * 4.9, gz + Math.cos(a) * 4.9, a + Math.PI, Y0);
    for (let k = 0; k < 4; k++) bush(ctx, gx + Math.sin(a + 0.6 + k * 0.13) * 6.6, gz + Math.cos(a + 0.6 + k * 0.13) * 6.6, 0.55, Y0, k % 2 ? "flowers" : "hedge");
  }
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Slave Haven

export const HAVEN_DOOR = { lx: -4, lz: -15.4 };

export function slaveHaven(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.slavehaven;
  const f = frameOf(ctx, s);
  const white = painted("siding", 0xf2efe6, 0.8, 1);
  const trim = std(0xfbf9f2, 0.7);
  const roof = painted("shingles", 0x6a6a70, 0.95);
  const brick = MAT.brick("#b88470", 61);
  const cx = -4;
  const zf = -19;
  // A white cottage over a brick cellar, the wing set back, a porch at the middle.
  f.add(tiledBox(13, 1, 9, 1.8), brick, cx, Y0 + 0.5, zf - 4.5);
  f.add(tiledBox(12.8, 3.3, 8.8, 1.8), white, cx, Y0 + 2.65, zf - 4.5);
  f.add(gable(9.8, 2.9, 13.4).rotateY(Math.PI / 2), roof, cx - 6.7, Y0 + 4.3, zf - 4.5);
  for (const sx of [-1, 1]) f.add(gable(8.8, 2.5, 0.06).rotateY(Math.PI / 2), white, cx + sx * 6.72 - 0.03, Y0 + 4.3, zf - 4.5);
  f.add(tiledBox(7, 2.9, 6, 1.8), white, cx + 9.6, Y0 + 2.45, zf - 6.5);
  f.add(tiledBox(7.2, 1, 6.2, 1.8), brick, cx + 9.6, Y0 + 0.5, zf - 6.5);
  f.add(gable(7, 2, 7.4).rotateY(Math.PI / 2), roof, cx + 5.9, Y0 + 3.9, zf - 6.5);
  for (const x of [-4, 3]) f.add(tiledBox(0.9, 2.4, 0.9, 1.6), brick, cx + x, Y0 + 7, zf - 4.5);
  for (const x of [-4.6, -2.6, 2.6, 4.6]) sash(f, cx + x, Y0 + 2.6, zf - 0.1, 0.9, 1.8, trim, std(0x2a4a3a, 0.7));
  for (const x of [8.2, 11]) sash(f, cx + x, Y0 + 2.5, zf - 3.5, 0.85, 1.6, trim, std(0x2a4a3a, 0.7));
  // Low doors into the cellar on the end wall.
  f.box(0.1, 0.7, 1.4, cx - 6.56, Y0 + 0.45, zf - 3, std(0x3a2a1e, 0.9));
  f.add(new THREE.BoxGeometry(1.7, 0.12, 1.7), std(0x4a3828, 0.9), cx - 7.3, Y0 + 0.45, zf - 3, ctx.solid, 0, 0, 0.42);
  f.box(4.6, 1, 2.6, cx, Y0 + 0.5, zf + 1.2, brick);
  f.add(gable(5.2, 1.4, 3), roof, cx, Y0 + 4.3, zf - 0.2);
  f.add(gable(4.5, 1.15, 0.06), white, cx, Y0 + 4.33, zf + 2.78);
  f.box(4.8, 0.22, 2.8, cx, Y0 + 4.22, zf + 1.25, trim);
  for (const x of [-2, -0.9, 0.9, 2]) f.add(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 12), trim, cx + x, Y0 + 2.6, zf + 2.3);
  f.box(1.1, 2.3, 0.1, cx, Y0 + 2.15, zf - 0.04, std(0x2a4a3a, 0.6));
  f.wall(0.7, 0.6, cx, Y0 + 2.8, zf + 0.02, emissiveMat(ctx, 0xffd9a0, 0.3, 1.5), ctx.flat);
  for (let i = 0; i < 4; i++) f.box(1.8, 0.25, 0.42, cx, Y0 + 0.125 + (3 - i) * 0.25, zf + 2.7 + i * 0.38, MAT.concrete());
  f.solid(cx - 6.5, cx + 6.5, zf - 9, zf);
  f.solid(cx + 6.5, cx + 13.2, zf - 9.5, zf - 3.4);
  f.solid(cx - 2.3, cx - 1, zf, zf + 2.6);
  f.solid(cx + 1, cx + 2.3, zf, zf + 2.6);
  f.solid(cx - 1, cx + 1, zf, zf + 2.2);
  // A lantern in the window, and one on the porch post: come in.
  f.add(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 8), emissiveMat(ctx, 0xffb84a, 1, 2.6), cx + 2, Y0 + 3.2, zf + 2.52);
  f.lamp(cx, Y0 + 3.4, zf + 2, 0xffc070);
  f.flat(9, 9, cx, Y0 + 0.03, zf + 5, poolMat(ctx, 0xffb84a, 0.44), ctx.flat);
  f.flat(2, 16, cx, Y0 + 0.016, zf + 11, MAT.pavers(ctx.glow), ctx.ground, 4);
  // Pickets along the front.
  for (const [a, b] of [[-47, cx - 1.6], [cx + 1.6, 47]] as const) {
    for (const y of [0.3, 0.75]) f.box(b - a, 0.07, 0.05, (a + b) / 2, Y0 + y, -1, trim);
    for (let x = a; x <= b; x += 0.5) {
      f.box(0.13, 0.95, 0.04, x, Y0 + 0.5, -0.96, trim);
    }
    f.solid(a, b, -1.1, -0.8);
  }
  // The quilt on the line: a star in every block.
  const quilt = tex(256, 192, (g) => {
    const cs = ["#2a4a7a", "#a83a3a", "#c8923a", "#3a6a4a"];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 2 ? "#f0e6d0" : "#e0d0b0";
      g.fillRect(x * 64, y * 64, 64, 64);
      g.fillStyle = cs[(x + y * 2) % 4]!;
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const q = i % 2 ? 12 : 27;
        g.lineTo(x * 64 + 32 + Math.cos(a) * q, y * 64 + 32 + Math.sin(a) * q);
      }
      g.fill();
    }
  }, { repeat: false });
  const wood = std(0x6a5038, 0.9);
  for (const x of [22, 30]) f.box(0.14, 2.2, 0.14, x, Y0 + 1.1, -22, wood);
  f.box(8, 0.03, 0.03, 26, Y0 + 2.1, -22, MAT.white());
  f.wall(2.6, 1.9, 24.4, Y0 + 1.15, -22, new THREE.MeshStandardMaterial({ map: quilt, side: THREE.DoubleSide, roughness: 1 }), ctx.solid);
  f.wall(2, 1.6, 27.8, Y0 + 1.3, -22, new THREE.MeshStandardMaterial({ color: 0xf4f0e4, side: THREE.DoubleSide, roughness: 1 }), ctx.solid);
  const r = rng(1849);
  for (const [x, z] of [[-14, -8], [-20, -28], [-34, -12], [-42, -34], [-30, -38], [16, -10], [36, -14], [42, -34], [18, -36], [31, -40]] as const) tree(ctx, f.wx(x, z), f.wz(x, z), 1.2 + r() * 0.6, Y0);
  for (let i = 0; i < 6; i++) bush(ctx, f.wx(cx - 5.6 + i * 0.95 + (i > 2 ? 5.2 : 0), zf + 0.9), f.wz(cx, zf + 0.9), 0.55, Y0, i % 2 ? "flowers" : "fern");
  bench(ctx, f.wx(12, -13), f.wz(12, -13), f.yaw, Y0);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Elmwood Cemetery

export function elmwood(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.elmwood;
  const f = frameOf(ctx, s);
  const W = L.maxX - L.minX;
  const D = L.maxZ - L.minZ;
  const path = std(0x8a8478, 0.98);
  const r = rng(1852);
  const marble = [std(0xdcdad2, 0.7), std(0xc6c4bc, 0.8), std(0xb0aea6, 0.9), std(0x8e9294, 0.6)];
  // The way in over the little iron bridge, then a drive that goes round in a loop.
  f.flat(6, 26, 0, Y0 + 0.016, -13, path);
  const ring = new THREE.RingGeometry(0.86, 1, 72).rotateX(-Math.PI / 2).scale(33, 1, 52);
  f.add(ring, path, 0, Y0 + 0.015, -78, ctx.ground);
  f.flat(4.4, 100, 0, Y0 + 0.014, -78, path);
  f.flat(60, 4, 0, Y0 + 0.013, -78, path);
  const iron = MAT.black();
  const pier = MAT.brick("#a87a68", 77);
  for (const sx of [-1, 1]) {
    f.add(tiledBox(1.4, 4.2, 1.4, 2), pier, sx * 4.2, Y0 + 2.1, -1.4);
    f.box(1.8, 0.24, 1.8, sx * 4.2, Y0 + 4.3, -1.4, marble[1]!);
    f.add(new THREE.SphereGeometry(0.4, 14, 10), marble[0]!, sx * 4.2, Y0 + 4.8, -1.4);
    const len = W / 2 - 5.4;
    const mid = 4.9 + len / 2;
    f.box(len, 0.07, 0.07, sx * mid, Y0 + 1.6, -1.4, iron);
    f.box(len, 0.07, 0.07, sx * mid, Y0 + 0.3, -1.4, iron);
    for (let i = 0; i * 0.55 < len; i++) f.box(0.045, 1.9, 0.045, sx * (4.9 + i * 0.55), Y0 + 0.95, -1.4, iron);
    f.solid(sx > 0 ? 3.5 : -W / 2, sx > 0 ? W / 2 : -3.5, -1.9, -0.9);
  }
  const arch = new THREE.TorusGeometry(4.2, 0.1, 8, 36, Math.PI);
  f.add(arch.scale(1, 0.42, 1), iron, 0, Y0 + 4.4, -1.4);
  f.wall(7, 0.9, 0, Y0 + 5.1, -1.33, sign("ELMWOOD · 1852", "#e8dcb8", "#1c1e1c", { w: 896, h: 116 }), ctx.flat);
  f.box(7.2, 1, 0.06, 0, Y0 + 5.1, -1.42, iron);
  // The cottage: Victorian, pointed gables, gingerbread along the eaves.
  {
    const x = 17;
    const zf = -11;
    const clap = painted("siding", 0xe8dcc0, 0.82, 1);
    const trim = std(0x6a3a2a, 0.75);
    const roof = painted("shingles", 0x7a6a68, 0.95);
    f.add(tiledBox(11, 0.6, 8, 1.6), pier, x, Y0 + 0.3, zf - 4);
    f.add(tiledBox(10.6, 3.6, 7.6, 1.8), clap, x, Y0 + 2.4, zf - 4);
    f.add(gable(9, 4, 11.4).rotateY(Math.PI / 2), roof, x - 5.7, Y0 + 4.1, zf - 4);
    f.add(tiledBox(4, 4.2, 2.4, 1.8), clap, x - 2, Y0 + 2.7, zf + 0.9);
    f.add(gable(4.8, 4.2, 5), roof, x - 2, Y0 + 4.7, zf - 2.6);
    f.add(gable(4, 3.4, 0.06), clap, x - 2, Y0 + 4.75, zf + 2.38);
    for (const sx of [-1, 1]) f.add(new THREE.BoxGeometry(4.9, 0.26, 0.1), trim, x - 2 + sx * 1.22, Y0 + 6.75, zf + 2.46, ctx.solid, 0, 0, -sx * 1.06);
    sash(f, x - 2, Y0 + 2.7, zf + 2.1, 1.2, 2.2, trim);
    sash(f, x + 2, Y0 + 2.6, zf - 0.2, 1, 1.9, trim);
    f.box(1, 2.3, 0.1, x + 4, Y0 + 1.75, zf - 0.16, trim);
    f.box(4.4, 0.16, 2, x + 2.8, Y0 + 3.6, zf + 0.8, roof);
    for (const px of [1, 2.9, 4.8]) f.add(new THREE.CylinderGeometry(0.07, 0.09, 3.1, 8), trim, x + px, Y0 + 2, zf + 1.6);
    f.solid(x - 5.4, x + 5.4, zf - 8, zf);
    f.solid(x - 4, x, zf, zf + 2.2);
    f.lamp(x + 2.8, Y0 + 3.2, zf + 1, 0xffdca0);
  }
  // ---- The stones: rows that wander, every one its own shape.
  const round = new THREE.Shape();
  round.moveTo(-0.32, 0);
  round.lineTo(-0.32, 0.72);
  round.absarc(0, 0.72, 0.32, Math.PI, 0, true);
  round.lineTo(0.32, 0);
  const slabGeo = new THREE.ExtrudeGeometry(round, { depth: 0.13, bevelEnabled: false, curveSegments: 10 });
  const onPath = (x: number, z: number) => {
    const e = Math.hypot(x / 33, (z + 78) / 52);
    return (e > 0.8 && e < 1.06) || Math.abs(x) < 3.2 || Math.abs(z + 78) < 3 || z > -24;
  };
  const lone: [number, number][] = [[-17, -56], [16, -60], [-15, -104], [17, -100]];
  let n = 0;
  for (let z = -28; z > -D + 6; z -= 4.6)
    for (let x = -W / 2 + 4; x < W / 2 - 3; x += 2.9) {
      const px = x + (r() - 0.5) * 0.8;
      const pz = z + (r() - 0.5) * 0.7;
      const kind = r();
      if (onPath(px, pz) || r() < 0.2 || lone.some(([a, b]) => Math.hypot(a - px, b - pz) < 4.6)) continue;
      // The south-west quarter is left almost bare.
      if (px < -4 && pz < -112) continue;
      const m = marble[n++ % 4]!;
      const lean = (r() - 0.5) * 0.12;
      const yaw = (r() - 0.5) * 0.14;
      if (kind < 0.52) f.add(slabGeo, m, px, Y0, pz, ctx.solid, yaw, lean, lean * 0.6);
      else if (kind < 0.72) {
        f.box(0.95, 0.24, 0.5, px, Y0 + 0.12, pz, m);
        f.box(0.72, 0.72, 0.24, px, Y0 + 0.56, pz, m);
      } else if (kind < 0.86) {
        f.box(0.2, 1.3, 0.16, px, Y0 + 0.85, pz, m);
        f.box(0.7, 0.2, 0.16, px, Y0 + 1.15, pz, m);
        f.box(0.7, 0.3, 0.5, px, Y0 + 0.15, pz, m);
      } else {
        // An obelisk.
        const h = 2.2 + r() * 2.4;
        f.box(1.1, 0.6, 1.1, px, Y0 + 0.3, pz, m);
        f.add(new THREE.CylinderGeometry(0.2, 0.42, h, 4).rotateY(Math.PI / 4), m, px, Y0 + 0.6 + h / 2, pz);
        f.add(new THREE.ConeGeometry(0.21, 0.32, 4).rotateY(Math.PI / 4), m, px, Y0 + 0.76 + h, pz);
        f.solid(px - 0.5, px + 0.5, pz - 0.5, pz + 0.5);
      }
    }
  // Four that people come to find: two angels, a table tomb, a broken column.
  lone.forEach(([x, z], i) => {
    f.box(2.6, 0.4, 2.6, x, Y0 + 0.2, z, marble[1]!);
    f.box(1.7, 1.1, 1.7, x, Y0 + 0.95, z, marble[0]!);
    f.solid(x - 1.3, x + 1.3, z - 1.3, z + 1.3);
    if (i < 2) lady(f, x, Y0 + 1.5, z, marble[0]!, 2.3, true);
    else if (i === 2) {
      for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as const) f.add(new THREE.CylinderGeometry(0.13, 0.15, 1.5, 12), marble[0]!, x + dx, Y0 + 2.25, z + dz);
      f.add(hipRoof(2.3, 2.3, 0.7, 0.1), marble[1]!, x, Y0 + 3.35, z);
      f.add(new THREE.SphereGeometry(0.3, 14, 10), marble[1]!, x, Y0 + 1.85, z);
    } else f.add(new THREE.CylinderGeometry(0.4, 0.46, 2.5, 18), marble[0]!, x, Y0 + 2.75, z);
  });
  // No Man's Land: open grass, and one low stone.
  f.box(3.4, 0.5, 1.1, -20, Y0 + 0.25, -124, marble[2]!);
  f.wall(3, 0.44, -20, Y0 + 0.27, -123.42, sign("NO MAN'S LAND · 1878", "#33322e", "#b0aea6", { w: 768, h: 112 }), ctx.flat);
  f.solid(-21.8, -18.2, -124.6, -123.4);
  // Old trees over all of it.
  for (let i = 0; i < 34; i++) {
    const x = (r() - 0.5) * (W - 8);
    const z = -26 - r() * (D - 32);
    if (onPath(x, z) || (x < -6 && z < -114 && i % 3)) continue;
    tree(ctx, f.wx(x, z), f.wz(x, z), 1.25 + r() * 0.8, Y0);
  }
  for (const [x, z] of [[-9, -18], [-26, -12], [32, -20]] as const) tree(ctx, f.wx(x, z), f.wz(x, z), 1.4, Y0);
  for (const z of [-40, -66, -92, -118]) for (const sx of [-1, 1]) globeLamp(ctx, f.wx(sx * 3.4, z), f.wz(sx * 3.4, z), Y0);
  for (const z of [-54, -104]) bench(ctx, f.wx(3.9, z), f.wz(3.9, z), f.yaw - Math.PI / 2, Y0);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Ida B. Wells Plaza

export function wellsPlaza(ctx: BuildCtx, L: Rect) {
  const s = SITES.wells;
  const f = frameOf(ctx, s);
  const depth = 40;
  lotSurface(ctx, { ...L, maxZ: L.minZ + depth }, "plaza");
  lotSurface(ctx, { ...L, minZ: L.minZ + depth }, "concrete");
  midrise(ctx, { minX: L.minX + 1, maxX: L.maxX - 1, minZ: L.minZ + depth + 2, maxZ: L.minZ + depth + 50 }, 13, "brickRed", { shops: ["north", "west"], accent: 0x1f4a2c, variant: 1 });
  midrise(ctx, { minX: L.minX + 1, maxX: L.maxX - 1, minZ: L.minZ + depth + 54, maxZ: L.maxZ - 1 }, 9, "brickCream", { shops: ["west", "south"], accent: 0x7a1f1f, variant: 2 });
  // The raised lawn, held in by a low stone wall, and Ida B. Wells on it looking to the river.
  const stone = std(0xb8b0a2, 0.85);
  const zc = -19;
  f.add(new THREE.CylinderGeometry(8.4, 8.6, 0.55, 48), stone, 0, Y0 + 0.27, zc);
  f.add(new THREE.CylinderGeometry(8.05, 8.05, 0.1, 48), MAT.grass(), 0, Y0 + 0.54, zc);
  f.box(2.7, 0.5, 2.7, 0, Y0 + 0.8, zc, std(0x4a4640, 0.6));
  f.box(2.2, 1.4, 2.2, 0, Y0 + 1.72, zc, std(0x3a3632, 0.45, 0.1));
  const bronze = std(0x8a6038, 0.36, 0.75);
  lady(f, 0, Y0 + 2.42, zc, bronze, 3.3);
  f.wall(1.9, 0.8, 0, Y0 + 1.76, zc + 1.115, sign("IDA B. WELLS", "#f0d8a0", "#2a2622", { sub: "1862 - 1931", w: 512, h: 216 }), ctx.flat);
  for (const h of [-8.4, -5.6, -2.8, 0, 2.8, 5.6]) {
    const a = Math.max(Math.abs(h), Math.abs(h + 2.8));
    const w = Math.sqrt(Math.max(0, 8.6 * 8.6 - Math.min(a, 8) ** 2)) + 0.9;
    f.solid(-w, w, zc + h, zc + h + 2.8);
  }
  // Her own words on the wall behind.
  const wall = MAT.brick("#a86a58", 88);
  f.add(tiledBox(26, 3.6, 0.6, 2.4), wall, 0, Y0 + 1.8, -34);
  f.box(26.4, 0.2, 0.9, 0, Y0 + 3.7, -34, stone);
  f.solid(-13, 13, -34.4, -33.6);
  const words = tex(1760, 224, (g, w, h) => {
    g.fillStyle = "#1c1a18";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f0d8a0";
    g.textAlign = "center";
    g.textBaseline = "middle";
    // Half each side of her, so she never stands in front of it.
    g.font = "700 50px Georgia, serif";
    g.fillText("“The way to", w * 0.17, 74, w * 0.32);
    g.fillText("right wrongs", w * 0.17, 144, w * 0.32);
    g.fillText("is to turn the light", w * 0.81, 62, w * 0.35);
    g.fillText("of truth upon them.”", w * 0.81, 124, w * 0.35);
    g.font = "600 26px Georgia, serif";
    g.fillText("IDA B. WELLS", w * 0.81, 184);
  }, { repeat: false, aniso: 8 });
  const lit = new THREE.MeshStandardMaterial({ map: words, roughness: 0.6, emissive: 0xffffff, emissiveMap: words, emissiveIntensity: 0.15 });
  ctx.glow.emissive(lit, 0.12, 0.8);
  f.wall(24, 3.06, 0, Y0 + 1.95, -33.66, lit, ctx.flat);
  f.lamp(0, Y0 + 3, -30, 0xffe2b0);
  f.flat(24, 9, 0, Y0 + 0.03, -29.5, poolMat(ctx, 0xffe2b0, 0.4), ctx.flat);
  f.flat(12, 12, 0, Y0 + 0.03, zc + 6, poolMat(ctx, 0xffe2b0, 0.3), ctx.flat);
  // A press for the Free Speech, in iron, by the walk.
  const iron = std(0x24262a, 0.5, 0.6);
  const px = -15;
  const pz = -9;
  for (const sx of [-0.7, 0.7]) f.box(0.16, 2, 1.2, px + sx, Y0 + 1, pz, iron);
  f.box(1.6, 0.16, 1.2, px, Y0 + 0.95, pz, iron);
  f.box(1.6, 0.2, 1.2, px, Y0 + 2, pz, iron);
  f.add(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 12), MAT.chrome(), px, Y0 + 1.6, pz);
  f.add(new THREE.TorusGeometry(0.55, 0.06, 8, 30), iron, px + 0.9, Y0 + 1.2, pz, ctx.solid, Math.PI / 2);
  f.box(1, 0.03, 0.8, px, Y0 + 1.05, pz, sign("FREE SPEECH", "#1a1a1a", "#efe6d0", { w: 256, h: 192 }));
  f.solid(px - 0.9, px + 1.1, pz - 0.7, pz + 0.7);
  for (const [x, z] of [[-17, -20], [17, -20], [-17, -30], [17, -30], [17, -7]] as const) tree(ctx, f.wx(x, z), f.wz(x, z), 0.95, Y0);
  for (const sx of [-1, 1]) {
    bench(ctx, f.wx(sx * 11.4, zc + 1), f.wz(sx * 11.4, zc + 1), f.yaw - (sx * Math.PI) / 2, Y0);
    globeLamp(ctx, f.wx(sx * 9.6, zc + 9), f.wz(sx * 9.6, zc + 9), Y0);
  }
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Army Park

/** The little green corner at 2nd and G.E. Patterson where the 1866 marker stands. */
export function armyPark(ctx: BuildCtx) {
  const A = ARMY_PARK;
  lotSurface(ctx, A, "grass");
  const cz = (A.minZ + A.maxZ) / 2;
  ctx.ground.flat(2.2, A.maxZ - A.minZ - 6, A.maxX - 6.5, Y0 + 0.016, cz, MAT.pavers(ctx.glow), 0, 4);
  ctx.ground.flat(7.5, 2.2, A.maxX - 3.7, Y0 + 0.015, A.maxZ - 5, MAT.pavers(ctx.glow), 0, 4);
  ctx.ground.flat(4.4, 5, A.maxX - 2.2, Y0 + 0.014, A.minZ + 4.4, MAT.pavers(ctx.glow), 0, 4);
  const r = rng(1866);
  for (const [dx, dz, k] of [[-6, 5, 1.5], [-12, 14, 1.3], [-4.6, 17, 1.1], [-12, 25, 1.5], [-4.4, 30, 1.2], [-12, 36, 1.4], [-3.4, 42, 1.1]] as const) tree(ctx, A.maxX + dx, A.minZ + dz, k, Y0);
  for (const dz of [13, 24, 35]) bench(ctx, A.maxX - 8.4, A.minZ + dz, YAW.east, Y0);
  // Forty-six white stones set in the grass: one for each person killed.
  const white = std(0xe8e6de, 0.8);
  for (let i = 0; i < 46; i++) ctx.solid.box(0.34, 0.12, 0.34, A.maxX - 11.4 - (i % 3) * 1.25, Y0 + 0.06, A.minZ + 7 + Math.floor(i / 3) * 1.9, white, r() * 0.3);
  for (let i = 0; i < 6; i++) bush(ctx, A.maxX - 1.6, A.minZ + 11 + i * 1.3, 0.55, Y0, i % 2 ? "flowers" : "hedge");
  globeLamp(ctx, A.maxX - 4.6, A.minZ + 9.5, Y0);
  globeLamp(ctx, A.maxX - 4.6, A.minZ + 28, Y0);
  hedge(ctx, A.minX + 1, cz, A.maxZ - A.minZ - 4, Math.PI / 2, Y0, "hedge", 1.6);
  ctx.solids.push({ minX: A.minX, maxX: A.minX + 1.6, minZ: A.minZ, maxZ: A.maxZ });
}
