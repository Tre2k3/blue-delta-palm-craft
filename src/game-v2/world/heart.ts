import * as THREE from "three";
import { rng } from "../core/util";
import { tex } from "../gfx/tex";
import { FILMS, TICKET, drawPoster } from "../play/films";
import { buildCarShell } from "../actors/carshell";
import type { CarKind } from "../actors/vehicle";
import { lotSurface, midrise } from "./buildings";
import { Frame, MAT, bench, bush, emissiveMat, globeLamp, neon, poolMat, sign, std, storefront, tree, type BuildCtx } from "./kit";
import { bays, fit, frameOf, lit, lotLight, plaque } from "./lost";
import { CURB, SITES, sitePoint, siteFrame, type Rect } from "./map";

const Y0 = CURB;
const SERIF = '"Playfair Display", Georgia, "Times New Roman", serif';
const BLOCK = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';

/**
 * The heart of the city: the churches, the park, the kitchen and the studio that Memphis was
 * made in, the old Sears tower that came back, and the drive-in out on Summer. Each stands in
 * its site's frame, the way the places in `lost.ts` do.
 */

/** Stone or brick laid in courses, for walls that need their own colour. */
function courses(base: string, line: string, seed: number) {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const r = rng(seed);
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 5; x++) {
        const v = r() > 0.5 ? 255 : 0;
        g.fillStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.07})`;
        g.fillRect(x * 64 + (y % 2) * 32, y * 32, 64, 32);
      }
    g.strokeStyle = line;
    g.lineWidth = 2;
    for (let y = 0; y < 8; y++) {
      g.beginPath();
      g.moveTo(0, y * 32);
      g.lineTo(w, y * 32);
      g.stroke();
      for (let x = 0; x < 5; x++) {
        g.beginPath();
        g.moveTo(x * 64 + (y % 2) * 32, y * 32);
        g.lineTo(x * 64 + (y % 2) * 32, y * 32 + 32);
        g.stroke();
      }
    }
  });
}

/** A block of that masonry, its courses the same size on every side. `cw` is how far the picture runs. */
function masonry(f: Frame, mat: THREE.Material, w: number, h: number, d: number, x: number, z: number, cw = 5) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    const side = i < 8;
    uv.setXY(i, (uv.getX(i) * (side ? d : w)) / cw, (uv.getY(i) * (i >= 8 && i < 16 ? d : h)) / cw);
  }
  f.add(g, mat, x, CURB + h / 2, z);
}
const redBrick = () => new THREE.MeshStandardMaterial({ map: courses("#96503a", "rgba(225,205,185,0.4)", 21), roughness: 0.92 });

/** Cut letters straight on a wall. */
function wallWords(text: string, color: string, w: number, h: number, font = SERIF) {
  return new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.35,
    map: tex(w, h, (g) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      fit(g, text, w - 30, h * 0.8, `700 %px ${font}`);
      g.fillText(text, w / 2, h / 2 + 2);
    }, { repeat: false, aniso: 8 }),
  });
}

/** A round-headed or pointed window of coloured glass. */
function glassWindow(ctx: BuildCtx, seed: number, round = false) {
  const m = new THREE.MeshBasicMaterial({
    toneMapped: false,
    alphaTest: 0.5,
    map: tex(round ? 256 : 128, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.save();
      g.beginPath();
      if (round) g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2);
      else {
        g.moveTo(5, h);
        g.lineTo(5, w / 2);
        g.arc(w / 2, w / 2, w / 2 - 5, Math.PI, 0);
        g.lineTo(w - 5, h);
      }
      g.closePath();
      g.clip();
      const r = rng(seed);
      const cs = ["#b3283a", "#2a5aa8", "#e0a83a", "#2f8a5a", "#6a3a9a", "#d8c89a"];
      if (round)
        for (let ring = 3; ring > 0; ring--)
          for (let i = 0; i < 12; i++) {
            g.fillStyle = cs[(i + ring) % cs.length]!;
            g.beginPath();
            g.moveTo(w / 2, h / 2);
            g.arc(w / 2, h / 2, (w / 2) * (ring / 3), (i / 12) * 6.283, ((i + 1) / 12) * 6.283);
            g.fill();
            g.strokeStyle = "#14100c";
            g.lineWidth = 4;
            g.stroke();
          }
      else
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 3; x++) {
            g.fillStyle = cs[Math.floor(r() * cs.length)]!;
            g.fillRect((x * w) / 3, y * 32, w / 3, 32);
            g.strokeStyle = "#14100c";
            g.lineWidth = 4;
            g.strokeRect((x * w) / 3, y * 32, w / 3, 32);
          }
      g.restore();
    }, { repeat: false }),
  });
  ctx.glow.basic(m, 0.62, 1.7);
  return m;
}

// ------------------------------------------------------------------ Crosstown Concourse

/** The doors under the tower, in the site's frame. */
export const CROSSTOWN_DOOR = { lx: 0, lz: -10 };

/** The old Sears: a long buff-brick block, its tower in the middle, and the red stair turning behind the glass. */
export function crosstown(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "plaza");
  const s = SITES.crosstown;
  const f = frameOf(ctx, s);
  const back = -44;
  const wing = (x0: number, x1: number, front: number, h: number) => {
    const a = sitePoint(s, x0, front);
    const b = sitePoint(s, x1, back);
    midrise(ctx, { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) }, h, "tan", { variant: 1 });
  };
  wing(-46, -11, -13, 34);
  wing(11, 46, -13, 34);
  wing(-11, 11, -22, 34);
  // The tower, stepping in at the top.
  const brick = std(0xb79b72, 0.9);
  const pale = std(0xd9cba8, 0.8);
  f.box(18, 26, 16, 0, Y0 + 47, -32, brick);
  for (let i = -2; i <= 2; i++) {
    f.box(0.9, 26, 0.5, i * 4.2, Y0 + 47, -23.8, pale);
    if (i < 2) for (let y = 0; y < 5; y++) f.wall(2, 3.2, i * 4.2 + 2.1, Y0 + 37.5 + y * 4.8, -23.95, emissiveMat(ctx, 0xffe0a8, 0.08, 0.9), ctx.flat);
  }
  f.box(18.8, 1, 16.8, 0, Y0 + 60.2, -32, pale);
  f.box(13, 4, 11, 0, Y0 + 62.4, -32, brick);
  f.box(13.6, 0.6, 11.6, 0, Y0 + 64.6, -32, pale);
  f.wall(15, 3.4, 0, Y0 + 57, -23.4, neon(ctx, "CROSSTOWN", "#ff4a3a", { w: 768, h: 176, border: false }), ctx.flat);
  // The atrium between the wings: open glass, and the red stair winding up inside it.
  const frame = MAT.black();
  for (let x = -11; x <= 11; x += 5.5) f.box(0.26, 22, 0.26, x, Y0 + 11, -12, frame);
  for (let y = 5.5; y <= 22; y += 5.5) f.box(22, 0.22, 0.26, 0, Y0 + y, -12, frame);
  f.box(22, 0.4, 10, 0, Y0 + 22.2, -17, MAT.darkConcrete());
  const red = std(0xd21f1c, 0.45);
  const steps = 64;
  for (let i = 0; i < steps; i++) {
    const a = i * 0.3;
    const y = Y0 + 0.4 + i * 0.32;
    f.box(2.2, 0.16, 0.8, Math.cos(a) * 2.2, y, -17 + Math.sin(a) * 2.2, red, ctx.solid, -a);
    f.box(0.12, 1.1, 1.05, Math.cos(a) * 3.3, y + 0.55, -17 + Math.sin(a) * 3.3, red, ctx.solid, -a);
  }
  f.add(new THREE.CylinderGeometry(0.4, 0.4, 21, 14), red, 0, Y0 + 10.5, -17);
  const warm = emissiveMat(ctx, 0xffe2b4, 0.3, 1.6);
  for (let y = 5; y < 22; y += 5.5) f.box(20, 0.12, 0.3, 0, Y0 + y, -21.7, warm, ctx.flat);
  f.lamp(0, Y0 + 6, -14, 0xffd8a8);
  f.box(9, 0.3, 3, 0, Y0 + 3.6, -10.8, red);
  f.wall(8, 0.9, 0, Y0 + 4.3, -9.3, neon(ctx, "CONCOURSE", "#ffe0b0", { w: 512, h: 64, border: false }), ctx.flat);
  for (const x of [-28.5, 28.5]) {
    f.wall(32, 4, x, Y0 + 2, -12.94, storefront(ctx, 6, "#7a1f1f", true), ctx.solid, 0, 5, 1);
    f.box(33, 0.3, 1.8, x, Y0 + 4.2, -12.1, red);
  }
  f.wall(10, 1.5, 24, Y0 + 5.7, -12.9, neon(ctx, "ON AIR · WYXR 91.7", "#39ff14", { w: 640, h: 96 }), ctx.flat);
  f.flat(26, 10, 0, Y0 + 0.02, -7, poolMat(ctx, 0xffc890, 0.42), ctx.flat);
  f.solid(-46, 46, back, -12);
  for (const x of [-38, -20, 20, 38]) {
    const p = sitePoint(s, x, -6);
    tree(ctx, p.x, p.z, 0.95, Y0);
    const q = sitePoint(s, x + 6, -5);
    bench(ctx, q.x, q.z, siteFrame(s).yaw, Y0);
  }
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Clayborn Temple

/** Clayborn Temple as it stood: the great pale stone church, its corner tower, and the plaza with the words. */
export function clayborn(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "plaza");
  const s = SITES.clayborn;
  const f = frameOf(ctx, s);
  const stone = new THREE.MeshStandardMaterial({ map: courses("#c9b48e", "rgba(70,52,32,0.35)", 5), roughness: 0.92 });
  const trim = std(0xe6d9bc, 0.8);
  const slate = std(0x4a3a34, 0.9);
  const cx = 14;
  const z1 = -24;
  const z0 = -66;
  const w = 26;
  const h = 14;
  const hall = (lx: number, lw: number, lh: number, a: number, b: number) => masonry(f, stone, lw, lh, b - a, lx, (a + b) / 2);
  hall(cx, w, h, z0, z1);
  f.solid(cx - w / 2, cx + w / 2, z0, z1);
  // The gable: the front runs up to a point, and the roof behind it.
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.6, 0), new THREE.Vector2(w / 2 + 0.6, 0), new THREE.Vector2(0, 10)]);
  f.add(new THREE.ExtrudeGeometry(tri, { depth: z1 - z0 + 0.6, bevelEnabled: false }), slate, cx, Y0 + h, z0 - 0.7);
  const face = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 9.6)]));
  const fu = face.getAttribute("uv");
  for (let i = 0; i < fu.count; i++) fu.setXY(i, fu.getX(i) * 0.2, fu.getY(i) * 0.2);
  f.add(face, stone, cx, Y0 + h, z1 + 0.05);
  f.box(w + 1, 0.6, 0.6, cx, Y0 + h, z1 + 0.1, trim);
  // The rose window, and three arched doors under it.
  f.add(new THREE.TorusGeometry(4, 0.4, 8, 40), trim, cx, Y0 + 12.6, z1 + 0.15);
  f.wall(7.8, 7.8, cx, Y0 + 12.6, z1 + 0.14, glassWindow(ctx, 3, true), ctx.flat);
  for (const x of [-7, 0, 7]) {
    f.add(new THREE.CylinderGeometry(1.9, 1.9, 0.5, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), trim, cx + x, Y0 + 4.4, z1 + 0.2);
    f.box(3.8, 3.6, 0.5, cx + x, Y0 + 2.6, z1 + 0.2, trim);
    f.box(2.8, 4, 0.2, cx + x, Y0 + 2.8, z1 + 0.48, std(0x7a1f1f, 0.6));
    f.box(0.08, 4, 0.22, cx + x, Y0 + 2.8, z1 + 0.5, MAT.gold());
  }
  for (let i = 0; i < 4; i++) f.box(24 - i, 0.22, 3.2 - i * 0.7, cx, Y0 + 0.11 + i * 0.22, z1 + 1.6 - i * 0.35, trim);
  // The tower on the corner: belfry arches, and a tall roof coming to a point.
  const tx = cx - w / 2 - 3.6;
  hall(tx, 9, 24, z1 - 9, z1 + 1);
  f.solid(tx - 4.5, tx + 4.5, z1 - 9, z1 + 1);
  for (const y of [15.4, 23.8]) f.box(9.8, 0.6, 10.8, tx, Y0 + y, z1 - 4, trim);
  for (const x of [-2.2, 2.2]) {
    f.wall(2.4, 5.6, tx + x, Y0 + 19.6, z1 + 1.06, glassWindow(ctx, 40 + x), ctx.flat);
    f.wall(1.7, 4.4, tx + x, Y0 + 9, z1 + 1.06, glassWindow(ctx, 50 + x), ctx.flat);
  }
  f.add(new THREE.ConeGeometry(7.2, 12, 4).rotateY(Math.PI / 4), slate, tx, Y0 + 30, z1 - 4);
  f.add(new THREE.SphereGeometry(0.35, 10, 8), MAT.gold(), tx, Y0 + 36.2, z1 - 4);
  for (let z = z0 + 6; z < z1 - 4; z += 7) f.wall(2.8, 7, cx + w / 2 + 0.06, Y0 + 7.4, z, glassWindow(ctx, Math.round(z * -3)), ctx.flat, Math.PI / 2);
  f.wall(16, 1.3, cx, Y0 + 7.4, z1 + 0.12, wallWords("CLAYBORN TEMPLE", "#3a2a1a", 1024, 84), ctx.flat);
  f.flat(26, 9, cx, Y0 + 0.02, z1 + 5, poolMat(ctx, 0xffd8a8, 0.4), ctx.flat);
  f.lamp(cx, Y0 + 5, z1 + 5, 0xffd8a8);
  // The plaza: the four words, taller than a man, standing on their own stone.
  const px = -24;
  const pz = -20;
  f.box(24, 0.24, 9, px, Y0 + 0.12, pz, std(0x8f8a82, 0.8));
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.34, metalness: 0.7 });
  const words = tex(1536, 384, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#ffffff";
    fit(g, "I AM A MAN", W - 20, 460, `400 %px ${BLOCK}`);
    g.fillText("I AM A MAN", W / 2, H - 4);
  }, { repeat: false, aniso: 8 });
  // Letters with a thickness: the same cut, a few sheets deep.
  const cut = new THREE.MeshStandardMaterial({ map: words, alphaTest: 0.5, color: 0x6d7074, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide });
  const shine = new THREE.MeshStandardMaterial({ map: words, alphaTest: 0.5, color: 0xf4f4f2, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide });
  ctx.glow.emissive(shine, 0.05, 0.5);
  shine.emissive.set(0xffffff);
  shine.emissiveMap = words;
  for (let i = 0; i < 9; i++) f.wall(20, 5, px, Y0 + 2.7, pz - 0.4 + i * 0.09, i === 8 ? shine : cut, ctx.solid);
  f.solid(px - 10, px + 10, pz - 0.6, pz + 0.6);
  // The wall of names behind it, in the low light.
  f.box(24, 2.4, 0.5, px, Y0 + 1.2, pz - 9, steel);
  const names = tex(1024, 100, (g, W, H) => {
    g.fillStyle = "#2a2c30";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#c9ccd2";
    g.font = `400 22px ${BLOCK}`;
    g.textAlign = "center";
    g.fillText("FOR THE 1,300 SANITATION WORKERS OF 1968", W / 2, 40);
    g.fillText("AND EVERYONE WHO WALKED WITH THEM", W / 2, 72);
  }, { repeat: false });
  f.wall(23, 2.2, px, Y0 + 1.25, pz - 8.72, new THREE.MeshBasicMaterial({ map: names }), ctx.flat);
  f.solid(px - 12, px + 12, pz - 9.3, pz - 8.7);
  for (const x of [px - 14, px, px + 14]) {
    const p = sitePoint(s, x, pz - 14);
    tree(ctx, p.x, p.z, 1.1, Y0);
  }
  for (const x of [px - 7, px + 7]) {
    const p = sitePoint(s, x, pz + 9);
    bench(ctx, p.x, p.z, siteFrame(s).yaw + Math.PI, Y0);
  }
  f.lamp(px, Y0 + 4, pz + 4, 0xfff0d8);
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Church Park

/** Church Park at Beale and 4th: the gate, the long lawns, the bandstand, and the stone for Robert Church. */
export function churchPark(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.churchpark;
  const f = frameOf(ctx, s);
  const path = std(0xb9ab92, 0.95);
  f.flat(6, 140, 0, Y0 + 0.02, -72, path);
  f.flat(50, 5, 0, Y0 + 0.022, -44, path);
  f.add(new THREE.CylinderGeometry(15, 15, 0.05, 40), path, 0, Y0 + 0.02, -88);
  // The gate on 4th.
  const brick = redBrick();
  for (const x of [-6.4, 6.4]) {
    masonry(f, brick, 1.6, 5, 1.6, x, -3, 2.4);
    f.box(2, 0.4, 2, x, Y0 + 5.1, -3, MAT.white());
    f.add(new THREE.SphereGeometry(0.45, 12, 10), emissiveMat(ctx, 0xffe4b8, 0.6, 2.2), x, Y0 + 5.7, -3);
    f.solid(x - 0.8, x + 0.8, -3.8, -2.2);
  }
  f.box(12, 1.7, 0.3, 0, Y0 + 5.2, -3, MAT.black());
  for (const [z, yaw] of [[-2.83, 0], [-3.17, Math.PI]] as const) f.wall(11.6, 1.5, 0, Y0 + 5.2, z, lit(ctx, tex(1024, 132, (g, W, H) => {
    g.fillStyle = "#12241a";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#e8c878";
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, "ROBERT R. CHURCH PARK · 1899", W - 60, 90, `700 %px ${SERIF}`);
    g.fillText("ROBERT R. CHURCH PARK · 1899", W / 2, H / 2 + 3);
  }, { repeat: false, aniso: 8 }), 0.9, 1.4), ctx.flat, yaw);
  const iron = MAT.black();
  for (const k of [-1, 1]) {
    f.box(20, 0.08, 0.08, k * 17.5, Y0 + 1.1, -3, iron);
    f.box(20, 0.08, 0.08, k * 17.5, Y0 + 0.3, -3, iron);
    for (let x = 8; x <= 27; x += 0.8) f.box(0.05, 1.2, 0.05, k * x, Y0 + 0.65, -3, iron);
    f.solid(k > 0 ? 7.5 : -27.5, k > 0 ? 27.5 : -7.5, -3.1, -2.9);
  }
  // A tall stone for Robert Church where the paths cross, his name cut on the side you walk up to.
  const pale = std(0xd8d0c0, 0.7);
  f.box(3.2, 0.5, 3.2, 0, Y0 + 0.25, -44, MAT.concrete());
  f.box(2.2, 1.9, 2.2, 0, Y0 + 1.45, -44, pale);
  f.box(2.5, 0.22, 2.5, 0, Y0 + 2.5, -44, pale);
  f.add(new THREE.CylinderGeometry(0.62, 1.05, 6, 4).rotateY(Math.PI / 4), pale, 0, Y0 + 5.6, -44);
  f.add(new THREE.ConeGeometry(0.62, 0.9, 4).rotateY(Math.PI / 4), MAT.gold(), 0, Y0 + 9.05, -44);
  f.wall(2, 0.75, 0, Y0 + 1.5, -42.88, sign("ROBERT R. CHURCH SR.", "#e8c878", "#3a2416", { w: 512, h: 192 }), ctx.flat);
  f.solid(-1.6, 1.6, -45.6, -42.4);
  // The bandstand: eight posts and a green roof.
  const deck = std(0xe8e0cc, 0.8);
  f.add(new THREE.CylinderGeometry(6, 6.2, 0.9, 8), brick, 0, Y0 + 0.45, -88);
  f.add(new THREE.CylinderGeometry(5.9, 5.9, 0.08, 8), MAT.wood(), 0, Y0 + 0.94, -88);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    f.add(new THREE.CylinderGeometry(0.13, 0.16, 4, 10), deck, Math.sin(a) * 5.4, Y0 + 2.95, -88 + Math.cos(a) * 5.4);
    f.box(0.2, 0.2, 0.2, Math.sin(a) * 5.4, Y0 + 4.7, -88 + Math.cos(a) * 5.4, emissiveMat(ctx, 0xffe0a0, 0.6, 2.8));
  }
  f.add(new THREE.CylinderGeometry(6.5, 6.5, 0.4, 8), deck, 0, Y0 + 5.1, -88);
  f.add(new THREE.ConeGeometry(6.8, 3, 8), std(0x2c5a40, 0.7, 0.2), 0, Y0 + 6.8, -88);
  f.add(new THREE.SphereGeometry(0.35, 12, 10), MAT.gold(), 0, Y0 + 8.5, -88);
  f.solid(-5.6, 5.6, -93.6, -82.4);
  f.lamp(0, Y0 + 4.4, -88, 0xffe0a8);
  f.flat(20, 20, 0, Y0 + 0.04, -88, poolMat(ctx, 0xffdca0, 0.4), ctx.flat);
  const r = rng(1899);
  for (let z = -12; z > -140; z -= 13) {
    for (const k of [-1, 1]) {
      const p = sitePoint(s, k * (12 + r() * 13), z - r() * 4);
      if (Math.abs(z + 88) > 16) tree(ctx, p.x, p.z, 1 + r() * 0.5, Y0, r() > 0.75);
      if (Math.abs(z + 88) < 18) continue;
      const q = sitePoint(s, k * 4.4, z);
      if ((z / 13) % 2) globeLamp(ctx, q.x, q.z, Y0);
      else bench(ctx, q.x, q.z, siteFrame(s).yaw - (k * Math.PI) / 2, Y0);
    }
  }
  for (const [x, z] of [[-3, -40], [3, -40], [-3, -48], [3, -48], [-9, -5], [9, -5]] as const) {
    const p = sitePoint(s, x, z);
    bush(ctx, p.x, p.z, 0.9, Y0);
  }
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Mason Temple

/** Mason Temple: the broad pale hall where Dr. King spoke the night before, its name long across the front. */
export function masonTemple(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "grass");
  const s = SITES.mason;
  const f = frameOf(ctx, s);
  const buff = new THREE.MeshStandardMaterial({ map: courses("#cdbf9f", "rgba(80,64,44,0.28)", 12), roughness: 0.9 });
  const trim = std(0xeee6d2, 0.8);
  const block = (w: number, h: number, d: number, x: number, z: number) => masonry(f, buff, w, h, d, x, z, 6);
  const z1 = -14;
  block(64, 12, 28, 0, z1 - 14);
  block(26, 16, 5, 0, z1);
  f.box(64.6, 0.7, 28.6, 0, Y0 + 12.2, z1 - 14, trim);
  f.box(26.6, 0.8, 5.6, 0, Y0 + 16.3, z1, trim);
  // The low barrel of the great hall's roof behind the front.
  f.add(new THREE.CylinderGeometry(20, 20, 26, 32, 1, false, -Math.PI / 3, (Math.PI * 2) / 3).rotateX(Math.PI / 2).scale(1.3, 0.42, 1), std(0x6a6c70, 0.7, 0.2), 0, Y0 + 7.4, z1 - 15);
  const zf = z1 + 2.55;
  f.wall(23, 1.7, 0, Y0 + 13.8, zf, wallWords("MASON TEMPLE", "#2c2116", 1024, 80), ctx.flat);
  f.wall(20, 0.95, 0, Y0 + 11.9, zf, wallWords("CHURCH OF GOD IN CHRIST", "#4a3a28", 1024, 52), ctx.flat);
  for (let i = -2; i <= 2; i++) {
    f.box(0.7, 10, 0.5, i * 5 + 2.5, Y0 + 5.4, zf + 0.1, trim);
    if (Math.abs(i) < 2) {
      f.wall(3.2, 4.6, i * 5, Y0 + 7.6, zf + 0.02, glassWindow(ctx, 70 + i), ctx.flat);
      f.box(3, 3.4, 0.2, i * 5, Y0 + 2.4, zf + 0.05, std(0x5a2a1a, 0.6));
      f.box(0.08, 3.4, 0.24, i * 5, Y0 + 2.4, zf + 0.08, MAT.gold());
    }
  }
  for (const x of [-27, -21, -15.5, 15.5, 21, 27]) f.wall(2.4, 6, x, Y0 + 5.6, z1 + 0.04, glassWindow(ctx, 90 + x), ctx.flat);
  for (let i = 0; i < 4; i++) f.box(22 - i, 0.2, 4 - i * 0.9, 0, Y0 + 0.1 + i * 0.2, zf + 2 - i * 0.45, trim);
  f.solid(-32, 32, z1 - 28, z1);
  f.solid(-13, 13, z1, zf + 0.2);
  f.flat(8, 9, 0, Y0 + 0.02, -5, std(0xb9ab92, 0.95));
  f.flat(28, 9, 0, Y0 + 0.03, -6, poolMat(ctx, 0xffdcae, 0.4), ctx.flat);
  f.lamp(0, Y0 + 5, -7, 0xffdcae);
  for (const x of [-56, -46, -38, 38, 46, 56])
    for (const z of [-10, -32]) {
      const p = sitePoint(s, x, z);
      tree(ctx, p.x, p.z, 1.25, Y0);
    }
  for (const x of [-9, 9]) {
    const p = sitePoint(s, x, -4.5);
    bush(ctx, p.x, p.z, 1, Y0);
    const q = sitePoint(s, x * 1.7, -5);
    bench(ctx, q.x, q.z, siteFrame(s).yaw, Y0);
  }
  plaque(ctx, s);
}

// ------------------------------------------------------------------ Soulsville: the Four Way and Royal Studios

export const FOURWAY_DOOR = { lx: -22, lz: -4 };
export const ROYAL_DOOR = { lx: 20, lz: -7 };

/** Two doors that fed the same music: a corner soul food kitchen, and an old picture house full of tape. */
export function soulsvilleCorner(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "concrete");
  const s = SITES.fourway;
  const f = frameOf(ctx, s);
  // The Four Way: one tidy storey on the corner, warm windows, the name on the front and the side.
  const kx = FOURWAY_DOOR.lx;
  masonry(f, redBrick(), 26, 5.2, 18, kx, -14, 2.6);
  f.box(26.5, 0.5, 18.5, kx, Y0 + 5.4, -14, MAT.white());
  f.solid(kx - 13, kx + 13, -23, -5);
  for (const x of [-8.4, 8.4]) {
    f.wall(7.6, 3.4, kx + x, Y0 + 1.7, -4.95, storefront(ctx, 2 + Math.sign(x), "#7a1f1f", true), ctx.solid);
    f.box(7.2, 0.14, 1.7, kx + x, Y0 + 3.5, -4.2, std(0x7a1f1f, 0.7));
  }
  f.box(2.2, 3, 0.2, kx, Y0 + 1.5, -4.92, std(0x5a1a14, 0.5));
  f.box(11, 2, 0.5, kx, Y0 + 5.9, -4.8, MAT.black());
  f.wall(10.6, 1.8, kx, Y0 + 5.9, -4.52, neon(ctx, "THE FOUR WAY", "#ffb03a", { sub: "SOUL FOOD SINCE 1946", w: 768, h: 130 }), ctx.flat);
  // The mural down the side: a table laid, and everybody round it.
  const mural = tex(1024, 280, (g, W, H) => {
    const sky = g.createLinearGradient(0, 0, W, H);
    sky.addColorStop(0, "#e0812a");
    sky.addColorStop(0.5, "#c23a4a");
    sky.addColorStop(1, "#4a2a7a");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(255,230,150,0.35)";
    g.lineWidth = 9;
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.moveTo(W / 2, H);
      g.lineTo(W / 2 + Math.cos((i / 17) * Math.PI) * W, H - Math.sin((i / 17) * Math.PI) * W);
      g.stroke();
    }
    g.fillStyle = "#fff2cf";
    g.textAlign = "center";
    g.textBaseline = "middle";
    fit(g, "SOULSVILLE EATS HERE", W - 80, 130, `400 %px ${BLOCK}`);
    g.fillText("SOULSVILLE EATS HERE", W / 2, 92);
    for (let i = 0; i < 8; i++) {
      const x = 90 + i * 121;
      g.fillStyle = "#fffaf0";
      g.beginPath();
      g.ellipse(x, 212, 48, 24, 0, 0, 7);
      g.fill();
      for (const [dx, c] of [[-20, "#8a4a1c"], [4, "#2f7a3a"], [24, "#f0b83a"]] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(x + dx, 207, 13, 10, 0, 0, 7);
        g.fill();
      }
    }
  }, { repeat: false });
  f.wall(17, 4.6, kx + 13.06, Y0 + 2.6, -14, new THREE.MeshStandardMaterial({ map: mural, roughness: 0.9 }), ctx.solid, Math.PI / 2);
  // Royal: the front of the old neighbourhood theater, plain now, with one red light.
  const rx = ROYAL_DOOR.lx;
  f.box(20, 8, 26, rx, Y0 + 4, -21, std(0x6d7f8c, 0.9));
  f.box(12, 2.2, 0.8, rx, Y0 + 9, -8.3, std(0x6d7f8c, 0.9));
  f.box(20.5, 0.4, 26.5, rx, Y0 + 8.1, -21, MAT.white());
  f.solid(rx - 10, rx + 10, -34, -8);
  f.box(12, 0.5, 3, rx, Y0 + 4, -6.6, MAT.black());
  f.box(11.6, 0.06, 2.7, rx, Y0 + 3.72, -6.6, emissiveMat(ctx, 0xffe0b0, 0.4, 2.2));
  f.box(2.6, 2.9, 0.2, rx, Y0 + 1.45, -7.92, std(0x7a1f1f, 0.5));
  f.wall(12, 2.4, rx, Y0 + 6.2, -7.92, neon(ctx, "ROYAL STUDIOS", "#ff5a5a", { sub: "HI RHYTHM", w: 768, h: 154 }), ctx.flat);
  f.box(1.5, 0.5, 0.3, rx + 2.6, Y0 + 3.2, -7.85, MAT.black());
  f.wall(1.4, 0.42, rx + 2.6, Y0 + 3.2, -7.68, neon(ctx, "RECORDING", "#ff2a2a", { w: 256, h: 76, border: false }), ctx.flat);
  f.flat(26, 7, kx, Y0 + 0.02, -1.6, poolMat(ctx, 0xffc070, 0.45), ctx.flat);
  f.flat(16, 7, rx, Y0 + 0.02, -4, poolMat(ctx, 0xff8a70, 0.4), ctx.flat);
  f.lamp(kx, Y0 + 3.6, -2.5, 0xffc070);
  f.lamp(rx, Y0 + 3.4, -5, 0xffb090);
  bays(ctx, f, -5, 7, -16);
  lotLight(ctx, f, 1, -26);
  for (const x of [-2, 34]) {
    const p = sitePoint(s, x, -40);
    tree(ctx, p.x, p.z, 1.3, Y0);
  }
  plaque(ctx, s);
}

// ------------------------------------------------------------------ The Summer Avenue Drive-In

const SCREEN = { lz: -84, w: 26, h: 13.2, y: 9.6 };
/** Where the car speakers are: the spot a film is picked from. */
export const DRIVEIN_SEAT = { lx: 0, lz: -46 };
/** The cars that came to watch: what, what colour, and where on the lot. */
const PARKED: [CarKind, number, number, number][] = [
  ["sedan", 0x2a4a7a, -16.5, -58],
  ["suv", 0x7a1f2a, 5.5, -58],
  ["coupe", 0xd8a03a, 16.5, -58],
  ["sedan", 0xd8d4ca, -16.5, -40],
  ["coupe", 0x2f6a4a, 16.5, -40],
];
export const DRIVEIN_STAND = { lx: 34, lz: -26 };

/** The lot: the tower of the screen, the humps with their speaker posts, the snack stand, and the sign on Summer. */
export function driveIn(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "parking");
  const s = SITES.drivein;
  const f = frameOf(ctx, s);
  // The screen tower. Its white face is a mesh of its own, below.
  f.box(SCREEN.w + 1.6, SCREEN.h + 1.6, 1.4, 0, Y0 + SCREEN.y, SCREEN.lz - 0.8, MAT.black());
  f.box(SCREEN.w + 1.6, 2.4, 1.2, 0, Y0 + 1.2, SCREEN.lz - 0.8, std(0x7a1f2a, 0.7));
  for (const x of [-12, -4, 4, 12]) f.box(0.5, SCREEN.y + 5, 0.5, x, Y0 + (SCREEN.y + 5) / 2, SCREEN.lz - 3.4, MAT.steel(), ctx.solid);
  f.solid(-SCREEN.w / 2 - 0.8, SCREEN.w / 2 + 0.8, SCREEN.lz - 3.8, SCREEN.lz + 0.2);
  // Rows of posts, a speaker hung on each side.
  const pole = std(0x9aa0a6, 0.5, 0.5);
  for (const z of [-62, -46, -30])
    for (let x = -22; x <= 22; x += 11) {
      if (z === -46 && x === 0) continue;
      f.add(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 8), pole, x, Y0 + 0.65, z);
      for (const k of [-1, 1]) f.box(0.18, 0.28, 0.14, x + k * 0.16, Y0 + 1.18, z, pole);
    }
  for (const [, , x, z] of PARKED) f.solid(x - 1.1, x + 1.1, z - 2.5, z + 2.5);
  const paint = std(0xe8e6de, 0.7);
  for (const z of [-59, -43, -27]) f.flat(52, 0.14, 0, Y0 + 0.012, z, paint, ctx.flat);
  // The stand: popcorn, and the light the film comes out of.
  const { lx, lz } = DRIVEIN_STAND;
  f.box(14, 4, 8, lx, Y0 + 2, lz + 5, std(0xf0e6d0, 0.85));
  f.box(15.4, 0.4, 9.6, lx, Y0 + 4.2, lz + 5, std(0xc8261e, 0.6));
  f.solid(lx - 7, lx + 7, lz + 1, lz + 9);
  const warm = emissiveMat(ctx, 0xffd08a, 0.5, 2.2);
  f.wall(9, 1.7, lx, Y0 + 2.3, lz + 0.95, warm, ctx.flat, Math.PI);
  f.box(9.6, 0.16, 0.9, lx, Y0 + 1.35, lz + 0.7, MAT.chrome());
  f.wall(12, 1.5, lx, Y0 + 5.2, lz + 0.9, neon(ctx, "SNACK BAR", "#5ae0ff", { w: 640, h: 84, border: false }), ctx.flat, Math.PI);
  f.lamp(lx, Y0 + 3.4, lz - 1.4, 0xffd08a);
  f.flat(16, 8, lx, Y0 + 0.02, lz - 2, poolMat(ctx, 0xffd08a, 0.45), ctx.flat);
  // The sign on the road, with an arrow of bulbs swinging in at the gate.
  const px = -34;
  for (const x of [px - 5, px + 5]) {
    f.box(0.5, 12, 0.5, x, Y0 + 6, -4, MAT.steel());
    f.solid(x - 0.4, x + 0.4, -4.4, -3.6);
  }
  f.box(15, 7, 0.7, px, Y0 + 9, -4, std(0x1f4a7a, 0.6));
  const board = lit(ctx, tex(1024, 480, (g, W, H) => {
    g.fillStyle = "#143a66";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#ffd23a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '400 168px "Yellowtail", "Brush Script MT", cursive';
    g.fillText("Summer Ave", W / 2, 100);
    g.fillStyle = "#ff5a3a";
    g.font = `400 150px ${BLOCK}`;
    g.fillText("DRIVE-IN", W / 2, 236);
    g.fillStyle = "#fff6e0";
    g.fillRect(40, 320, W - 80, 132);
    g.fillStyle = "#1a1a1e";
    g.font = `400 74px ${BLOCK}`;
    g.fillText(`EVERY MOVIE $${TICKET} · OPEN ALL NIGHT`, W / 2, 390, W - 120);
  }, { repeat: false, aniso: 8 }), 0.9, 1.5);
  f.wall(14.4, 6.6, px, Y0 + 9, -3.63, board, ctx.flat);
  f.wall(14.4, 6.6, px, Y0 + 9, -4.37, board, ctx.flat, Math.PI);
  const bulb = emissiveMat(ctx, 0xffe08a, 0.8, 3);
  for (let i = 0; i < 26; i++) {
    const a = -0.4 + (i / 25) * 2.1;
    f.add(new THREE.SphereGeometry(0.16, 8, 6), bulb, px + 7.8 + Math.sin(a) * 3.2, Y0 + 9.6 + Math.cos(a) * 4, -4, ctx.flat);
  }
  f.lamp(px, Y0 + 8, -1, 0xffd090);
  for (const x of [-46, 46])
    for (let z = -12; z > -92; z -= 12) {
      const p = sitePoint(s, x, z);
      tree(ctx, p.x, p.z, 1.15, Y0);
    }
  plaque(ctx, s);
}

export type FilmHouse = {
  group: THREE.Group;
  seat: { x: number; z: number };
  picture: { x: number; y: number; z: number; h: number; w: number };
  reel: THREE.Mesh;
  run(shape: number | null): void;
  pulse(time: number): void;
};

/** The drive-in's own screen: the bill going round on it till a film is picked, and the cars that came to watch. */
export function buildDriveScreen(): FilmHouse {
  const group = new THREE.Group();
  const s = SITES.drivein;
  const at = sitePoint(s, 0, SCREEN.lz);
  const yaw = siteFrame(s).yaw;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 520;
  const g = c.getContext("2d")!;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map }));
  face.position.set(at.x, CURB + SCREEN.y, at.z);
  face.rotation.y = yaw;
  group.add(face);
  const reel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  reel.position.set(at.x, CURB + SCREEN.y, at.z + 0.14 * Math.cos(yaw));
  reel.rotation.y = yaw;
  reel.visible = false;
  group.add(reel);
  for (const [kind, color, lx, lz] of PARKED) {
    const car = buildCarShell(kind, color, null);
    const p = sitePoint(s, lx, lz);
    car.root.position.set(p.x, CURB, p.z);
    car.root.rotation.y = yaw + Math.PI;
    group.add(car.root);
  }
  let shown = -1;
  return {
    group,
    seat: sitePoint(s, DRIVEIN_SEAT.lx, DRIVEIN_SEAT.lz),
    picture: { x: at.x, y: CURB + SCREEN.y, z: at.z, h: SCREEN.h - 1, w: SCREEN.w - 1 },
    reel,
    run(shape) {
      reel.visible = shape !== null;
      if (shape === null) return;
      const w = Math.min(SCREEN.w - 1, (SCREEN.h - 1) * shape);
      reel.scale.set(w, w / shape, 1);
      reel.updateWorldMatrix(true, false);
      shown = -2;
      g.fillStyle = "#050506";
      g.fillRect(0, 0, 1024, 520);
      map.needsUpdate = true;
    },
    pulse(time) {
      if (reel.visible) return;
      const i = Math.floor(time / 7) % FILMS.length;
      if (i === shown) return;
      shown = i;
      const film = FILMS[i]!;
      g.fillStyle = "#0c1020";
      g.fillRect(0, 0, 1024, 520);
      g.save();
      g.translate(60, 30);
      drawPoster(g, 310, 460, film);
      g.restore();
      g.fillStyle = "#ffd23a";
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
      g.font = `400 46px ${BLOCK}`;
      g.fillText("TONIGHT AT THE DRIVE-IN", 420, 130);
      g.fillStyle = "#ffffff";
      fit(g, film.title, 560, 96, `400 %px ${BLOCK}`);
      g.fillText(film.title, 420, 240);
      g.fillStyle = "#c8d0e0";
      g.font = "600 32px system-ui, sans-serif";
      g.fillText(`${film.year} · ${film.mins} minutes · $${TICKET}`, 420, 300);
      g.fillText("Walk up to the speaker post", 420, 400);
      g.fillText("and pick your picture", 420, 442);
      map.needsUpdate = true;
    },
  };
}
