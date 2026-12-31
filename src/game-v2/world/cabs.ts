import * as THREE from "three";
import { tex } from "../gfx/tex";
import type { Cabinet } from "../play/goods";
import { H, W, type Mini } from "../ui/mini";
import { catfish, marquee, popcorn, reelrun } from "../ui/moviegames";
import { duckdash, hawk, kudzu, lander, meteor, skeeter } from "../ui/retrogames";
import { MAT, YAW, emissiveMat, neon, std, type BuildCtx, type Frame } from "./kit";

const GAMES: Record<string, () => Mini> = { catfish, marquee, popcorn, reelrun, duckdash, hawk, kudzu, lander, meteor, skeeter };

/** What a cabinet shows while nobody is on it: its own game, a couple of seconds in. */
function attract(c: Cabinet) {
  return tex(
    240,
    180,
    (g, w, h) => {
      const game = GAMES[c.id]?.();
      if (!game) {
        g.fillStyle = c.color;
        g.fillRect(0, 0, w, h);
        return;
      }
      for (let i = 0; i < 50 && !game.over; i++) game.update(0.04);
      g.save();
      g.scale(w / W, h / H);
      game.draw(g);
      g.restore();
    },
    { repeat: false },
  );
}

/** An upright cabinet stood against the wall behind `f`, its screen out into the room. Returns where to stand. */
export function cabinet(ctx: BuildCtx, f: Frame, lx: number, c: Cabinet) {
  const hue = new THREE.Color(c.color);
  const side = std(hue.clone().multiplyScalar(0.55).getHex(), 0.5);
  const dark = std(0x141016, 0.8);
  f.solid(lx - 0.6, lx + 0.6, 0, 1.35);
  f.box(1.1, 0.95, 0.9, lx, 0.47, 0.5, dark);
  f.box(1.1, 1.15, 0.5, lx, 1.5, 0.3, dark);
  // The sides come forward at the marquee and the panel, and in at the screen.
  const shape = new THREE.Shape();
  for (const [z, y] of [[0.02, 0], [1, 0], [1, 0.86], [1.36, 0.92], [1.36, 1.04], [0.92, 1.12], [0.62, 1.78], [0.98, 1.84], [0.98, 2.16], [0.02, 2.16]] as const) {
    if (shape.currentPoint.lengthSq()) shape.lineTo(z, y);
    else shape.moveTo(z, y);
  }
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(s * 0.57 + 0.025, 0, 0);
    f.add(g, side, lx, 0, 0);
  }
  const screen = new THREE.PlaneGeometry(0.94, 0.705);
  f.add(screen, new THREE.MeshBasicMaterial({ toneMapped: false, map: attract(c) }), lx, 1.46, 0.79, ctx.flat, 0, -0.42);
  f.box(1.08, 0.3, 0.06, lx, 2, 0.95, dark);
  f.wall(1.04, 0.29, lx, 2, 0.985, neon(ctx, c.tag, c.color, { w: 256, h: 72 }), ctx.flat);
  f.box(1.1, 0.1, 0.42, lx, 0.96, 1.13, dark);
  f.add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), MAT.chrome(), lx - 0.25, 1.08, 1.12);
  f.add(new THREE.SphereGeometry(0.05, 10, 8), std(0xd02a2a, 0.3), lx - 0.25, 1.18, 1.12);
  for (let b = 0; b < 3; b++) f.add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), emissiveMat(ctx, [0xffd23a, 0x35e0d0, 0xff5ad1][b]!, 1, 1.2), lx + 0.08 + b * 0.14, 1.02, 1.12, ctx.flat);
  // Two coin slots, lit.
  for (const s of [-0.12, 0.12]) f.box(0.12, 0.18, 0.02, lx + s, 0.52, 0.965, emissiveMat(ctx, 0xff6a3a, 1, 1.3), ctx.flat);
  return { id: c.id, x: f.wx(lx, 2), z: f.wz(lx, 2), fx: f.wx(lx, 0), fz: f.wz(lx, 0) };
}

/** A pinball table, backglass and all, its front end toward local +Z. */
export function pinball(ctx: BuildCtx, f: Frame, lx: number, lz: number, name: string, color: string) {
  const hue = new THREE.Color(color).multiplyScalar(0.5).getHex();
  const body = std(hue, 0.5);
  f.box(0.7, 0.34, 1.4, lx, 0.86, lz, body);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), MAT.chrome(), lx + sx * 0.3, 0.36, lz + sz * 0.62);
  const field = tex(
    96,
    192,
    (g, w, h) => {
      const back = g.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, color);
      back.addColorStop(1, "#0a0a18");
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      for (const [x, y, r, c] of [[30, 48, 13, "#ff3a3a"], [66, 52, 13, "#ffd23a"], [48, 84, 13, "#39ff14"], [20, 116, 6, "#fff"], [76, 116, 6, "#fff"]] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
        g.strokeStyle = "#fff";
        g.lineWidth = 2;
        g.stroke();
      }
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(26, 160);
      g.lineTo(43, 172);
      g.moveTo(70, 160);
      g.lineTo(53, 172);
      g.stroke();
    },
    { repeat: false },
  );
  const top = new THREE.PlaneGeometry(0.62, 1.32);
  top.rotateX(-Math.PI / 2 + 0.06);
  f.add(top, new THREE.MeshBasicMaterial({ map: field, toneMapped: false }), lx, 1.08, lz, ctx.flat);
  f.box(0.72, 0.72, 0.22, lx, 1.42, lz - 0.66, body);
  f.wall(0.64, 0.6, lx, 1.44, lz - 0.54, neon(ctx, name, color, { w: 192, h: 180 }), ctx.flat);
  f.solid(lx - 0.4, lx + 0.4, lz - 0.8, lz + 0.75);
}

/** A couch with its back to local -Z: you sit looking down local +Z. */
export function couch(f: Frame, lx: number, lz: number, w: number, cloth: THREE.Material, yaw = 0) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const put = (bw: number, bh: number, bd: number, x: number, y: number, z: number, m: THREE.Material) => f.box(bw, bh, bd, lx + x * c + z * s, y, lz - x * s + z * c, m, f.ctx.solid, yaw);
  put(w, 0.24, 0.92, 0, 0.24, 0, cloth);
  const n = Math.max(2, Math.round(w / 0.8));
  for (let i = 0; i < n; i++) put((w - 0.5) / n - 0.03, 0.17, 0.74, -(w - 0.5) / 2 + ((w - 0.5) / n) * (i + 0.5), 0.43, 0.08, cloth);
  put(w, 0.5, 0.24, 0, 0.6, -0.38, cloth);
  for (const e of [-1, 1]) put(0.24, 0.52, 0.94, e * (w / 2 - 0.12), 0.42, 0, cloth);
  for (const e of [-1, 1]) for (const d of [-0.34, 0.34]) put(0.07, 0.12, 0.07, e * (w / 2 - 0.12), 0.06, d, MAT.black());
}

export { YAW };
