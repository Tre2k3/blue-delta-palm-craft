import * as THREE from "three";
import { leafMat, plume } from "../gfx/foliage";
import { tex } from "../gfx/tex";
import { FILMS, SNACK, TICKET, drawPoster } from "../play/films";
import { MOVIE_CABINETS } from "../play/goods";
import { Frame, MAT, YAW, emissiveMat, makeCtx, neon, sign, std } from "./kit";
import type { Solid } from "../core/types";
import { ROOM } from "./map";
import { finish, light, shell, type Room } from "./rooms";

type Spot = { x: number; z: number };
/** A seat in the house: its row and number, where it is, and how high its row stands. */
export type HouseSeat = { id: string; row: number; n: number; x: number; z: number; y: number; taken: boolean };
/** Rows in the house, seats either side of the aisle, and how far each row stands over the one in front. */
export const HOUSE = { rows: 8, half: 9, rise: 0.36 };
export type CinemaRoom = Room & {
  /** The best seat in the house: where he is shown to if he has not picked one. */
  seat: HouseSeat;
  house: HouseSeat[];
  /** On the steps, at the end of each row. */
  rows: Spot[];
  snacks: Spot & { keepX: number; keepZ: number };
  /** The two ends of the counter he can order at. */
  till: Record<"popcorn" | "drink", Spot>;
  /** The arcade in the lobby: where to stand at each machine, and the machine. */
  cabinets: { id: string; x: number; z: number; fx: number; fz: number }[];
  posters: Spot[];
  /** Where the audience sits, and what stands about in the lobby. */
  seats: HouseSeat[];
  screen: Spot;
  lobby: { x: number; z: number; fx: number; fz: number }[];
  /** Readies the big screen for a film, `shape` its width over its height. Null brings the slides back. */
  run(shape: number | null): void;
  /** Where the film goes: a sheet one unit square, stretched to the picture. */
  reel: THREE.Mesh;
  /** The screen: how high its middle is, and how tall the picture. */
  picture: { y: number; z: number; h: number; w: number };
  pulse(time: number, dt: number): void;
};

/** One house of the picture show: a lobby with the popcorn on, and a big room with a big screen. */
export function buildCinemaRoom(): CinemaRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(1991);
  const C = ROOM.cinema;
  const W = 24;
  const D = 34;
  const H = 9.4;
  const Z = D / 2;
  const CUT = 7;
  const swirl = new THREE.MeshStandardMaterial({
    roughness: 0.98,
    map: tex(256, 256, (g, w, h) => {
      g.fillStyle = "#2b0d1c";
      g.fillRect(0, 0, w, h);
      const cs = ["#b3202a", "#e0a33a", "#1f8a6a", "#5a3a9a"];
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = cs[i % 4]!;
        g.lineWidth = 3;
        g.beginPath();
        g.arc((i * 73) % w, (i * 131) % h, 8 + (i % 4) * 5, i, i + 3.6);
        g.stroke();
      }
    }),
  });
  const plum = std(0x7a2c40, 0.95);
  shell(ctx, C.x, C.z, W, D, H, swirl, plum, std(0x0d0a0e, 0.95), 4);
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const at = (x: number, z: number) => ({ x: C.x + x, z: C.z + z });
  const lights: THREE.PointLight[] = [];
  const velvet = std(0x8a1420, 0.95);
  const dark = std(0x141016, 0.8);
  const oak = std(0x5a3420, 0.6);
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.05, 0.34), toneMapped: false });

  // The wall between the lobby and the house, a doorway each side.
  const partitions: Solid[] = [];
  const cream = std(0xe6d6b4, 0.85);
  for (const [x0, x1] of [[-12, -8.6], [-5.4, 5.4], [8.6, 12]] as const) {
    f.box(x1 - x0, H, 0.4, (x0 + x1) / 2, H / 2, CUT, cream);
    f.box(x1 - x0, 1.1, 0.46, (x0 + x1) / 2, 0.55, CUT, oak);
    f.solid(x0, x1, CUT - 0.2, CUT + 0.2);
    partitions.push({ minX: C.x + x0, maxX: C.x + x1, minZ: C.z + CUT - 0.2, maxZ: C.z + CUT + 0.2 });
  }
  for (const s of [-1, 1]) {
    f.box(3.2, H - 3.2, 0.4, s * 7, 3.2 + (H - 3.2) / 2, CUT, cream);
    f.box(3.5, 0.16, 0.5, s * 7, 3.2, CUT, oak);
    f.wall(2.6, 0.6, s * 7, 3.75, CUT + 0.22, neon(ctx, s < 0 ? "HOUSE ONE" : "THIS WAY IN", "#ff5a5a", { w: 512, h: 118 }), ctx.flat);
    // Drapes drawn back either side of the way in.
    for (const e of [-1, 1]) f.box(0.34, 3.1, 0.3, s * 7 + e * 1.45, 1.55, CUT - 0.3, velvet);
  }

  // ---- The lobby.
  const poster = (i: number) => new THREE.MeshBasicMaterial({ toneMapped: false, map: tex(300, 450, (g, w, h) => drawPoster(g, w, h, FILMS[i]!), { repeat: false }) });
  const posters: Spot[] = [];
  const caseAt = (fr: Frame, x: number, i: number) => {
    fr.box(1.7, 2.5, 0.12, x, 2.2, 0.06, dark);
    fr.wall(1.5, 2.25, x, 2.2, 0.13, poster(i), ctx.flat);
    for (const y of [0.98, 3.42]) fr.box(1.7, 0.05, 0.06, x, y, 0.13, gold, ctx.flat);
  };
  const lf = new Frame(ctx, C.x, C.z + CUT + 0.2, YAW.south);
  [-4, -2, 0, 2, 4].forEach((x, i) => caseAt(lf, x, i));
  lf.wall(6.4, 0.9, 0, 4.4, 0.03, neon(ctx, "NOW SHOWING", "#ffd23a", { w: 768, h: 108, border: false }), ctx.flat);
  const wf = new Frame(ctx, C.x - W / 2, C.z + 12, YAW.east);
  [-2.2, 0, 2.2].forEach((x, i) => caseAt(wf, x, 5 + i));
  posters.push(at(0, CUT + 1.6), at(-10.4, 12));
  // Popcorn.
  const cf = new Frame(ctx, C.x + W / 2, C.z + 12, YAW.west);
  cf.box(6.4, 1.05, 0.8, 0, 0.52, 2, std(0x7a1420, 0.5));
  cf.box(6.6, 0.07, 0.95, 0, 1.08, 2, MAT.black());
  cf.box(6.5, 0.04, 0.04, 0, 0.98, 2.42, gold, ctx.flat);
  for (let i = 0; i < 5; i++) cf.wall(1, 0.55, (i - 2) * 1.24, 0.5, 2.405, emissiveMat(ctx, [0xffd9a0, 0xffb0a0, 0xffe6a0][i % 3]!, 0.9, 1.1), ctx.flat);
  const glass = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.22, depthWrite: false });
  cf.box(1, 0.16, 0.7, -2.2, 1.18, 1.95, std(0xc0202a, 0.4));
  cf.box(1, 0.2, 0.7, -2.2, 2.12, 1.95, std(0xc0202a, 0.4));
  cf.box(0.94, 0.82, 0.64, -2.2, 1.64, 1.95, glass, ctx.flat);
  for (let i = 0; i < 70; i++) cf.add(new THREE.IcosahedronGeometry(0.05, 0), std(0xffe9a8, 0.8), -2.6 + ((i * 37) % 80) / 100, 1.3 + ((i * 53) % 34) / 100 * (1 - Math.abs(((i * 37) % 80) - 40) / 70), 1.7 + ((i * 29) % 50) / 100);
  cf.wall(0.9, 0.18, -2.2, 2.12, 2.31, sign("POPCORN", "#fff6de", "#c0202a", { w: 256, h: 52 }), ctx.flat);
  for (let i = 0; i < 4; i++) {
    cf.add(new THREE.CylinderGeometry(0.1, 0.075, 0.26, 14), std(i % 2 ? 0xf4f0e6 : 0xd8262e, 0.6), -0.9 + i * 0.28, 1.25, 1.95);
    cf.box(0.2, 0.42, 0.24, 0.9 + i * 0.3, 1.34, 1.9, std([0x1f8a48, 0xe07a1e, 0x3a2416, 0xd8262e][i]!, 0.4));
  }
  cf.box(5.8, 1.5, 0.08, 0, 3.4, 0.05, dark);
  cf.wall(5.6, 1.36, 0, 3.4, 0.1, sign(`POPCORN $${SNACK}   ·   DRINKS $${SNACK}`, "#ffd23a", "#140a10", { sub: `EVERY MOVIE  $${TICKET}`, w: 1024, h: 248 }), ctx.flat);
  cf.solid(-3.3, 3.3, 1.55, 2.5);
  // The arcade, along the front wall by the doors.
  const cabinets: CinemaRoom["cabinets"] = [];
  const af = new Frame(ctx, C.x, C.z + Z, YAW.north);
  MOVIE_CABINETS.forEach((c, i) => {
    const lx = 3.9 + i * 1.8;
    const hue = new THREE.Color(c.color);
    f.solid(-lx - 0.6, -lx + 0.6, Z - 1.4, Z);
    af.box(1.1, 2.05, 0.9, lx, 1.02, 0.5, dark);
    for (const s of [-1, 1]) af.box(0.05, 2, 0.88, lx + s * 0.57, 1, 0.5, std(hue.clone().multiplyScalar(0.55).getHex(), 0.5));
    const screen = tex(176, 132, (g, w, h) => {
      const back = g.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.7);
      back.addColorStop(0, c.color);
      back.addColorStop(1, "#07060c");
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      g.textAlign = "center";
      g.fillStyle = "#fff";
      g.font = '900 25px Impact, "Arial Black", sans-serif';
      g.fillText(c.tag, w / 2, 62, w - 14);
      g.fillStyle = c.accent;
      g.font = "800 13px ui-sans-serif, system-ui, sans-serif";
      g.fillText("PRESS START", w / 2, 96);
    }, { repeat: false });
    af.wall(0.88, 0.66, lx, 1.43, 0.96, new THREE.MeshBasicMaterial({ toneMapped: false, map: screen }), ctx.flat);
    af.wall(1.04, 0.3, lx, 1.99, 0.97, neon(ctx, c.tag, c.color, { w: 256, h: 72 }), ctx.flat);
    af.box(1.1, 0.12, 0.42, lx, 0.96, 1.12, dark);
    af.add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), MAT.chrome(), lx - 0.25, 1.1, 1.12);
    af.add(new THREE.SphereGeometry(0.05, 10, 8), std(0xd02a2a, 0.3), lx - 0.25, 1.2, 1.12);
    for (let b = 0; b < 3; b++) af.add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), emissiveMat(ctx, [0xffd23a, 0x35e0d0, 0xff5ad1][b]!, 1, 1.2), lx + 0.08 + b * 0.14, 1.04, 1.12, ctx.flat);
    cabinets.push({ id: c.id, ...at(-lx, Z - 2.1), fx: C.x - lx, fz: C.z + Z });
  });
  af.wall(6.6, 0.95, 6.6, 3.3, 0.04, neon(ctx, "ARCADE", "#5ae0ff", { sub: "WIN TICKETS · WIN PRIZES", w: 896, h: 130 }), ctx.flat);
  // The doors to the street, a rope line, plants, a bench.
  f.box(4.4, 3, 0.14, 0, 1.5, Z - 0.08, emissiveMat(ctx, 0xffc890, 0.5, 0.8));
  for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) f.box(0.1, 3, 0.2, x, 1.5, Z - 0.1, oak);
  f.box(4.6, 0.16, 0.24, 0, 3.08, Z - 0.1, oak);
  f.wall(1.6, 0.36, 0, 3.5, Z - 0.05, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat, Math.PI);
  for (const z of [9.4, 11.4, 13.4]) {
    f.add(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 10), MAT.gold(), 3.4, 0.48, z);
    f.add(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 18), MAT.gold(), 3.4, 0.02, z);
    f.add(new THREE.SphereGeometry(0.06, 10, 8), MAT.gold(), 3.4, 0.98, z);
    if (z < 13) f.add(new THREE.TorusGeometry(1.02, 0.03, 8, 20, Math.PI * 0.62), velvet, 3.4, 1.55, z + 1, ctx.solid, Math.PI / 2, 0, Math.PI * 1.19);
  }
  f.solid(3.3, 3.5, 9.3, 13.5);
  for (const [x, z, k] of [[-11.2, 16.2, 0], [11, 16, 1]] as const) {
    f.add(new THREE.CylinderGeometry(0.42, 0.32, 0.8, 14), MAT.black(), x, 0.4, z);
    ctx.solid.add(plume(k, 1.6), leafMat("fern"), f.wx(x, z), 0.72, f.wz(x, z), k * 2, 0, 0, 1.25);
    f.solid(x - 0.4, x + 0.4, z - 0.4, z + 0.4);
  }
  light(group, lights, C.x, 5.4, C.z + 12, 0xffdcb0, 150, 20);

  // ---- The house, stadium style: every row a step above the one in front, either side of the aisle, the screen across the far wall.
  const bays = [-1, 1] as const;
  const house: HouseSeat[] = [];
  const rows: Spot[] = [];
  const frame = std(0x1a1518, 0.5);
  const FRONT = -6.4;
  const PITCH = 1.4;
  const EDGE = 8.6;
  const top = (HOUSE.rows - 1) * HOUSE.rise;
  const back = FRONT + (HOUSE.rows - 0.5) * PITCH;
  for (let row = 0; row < HOUSE.rows; row++) {
    const z = FRONT + row * PITCH;
    const y = row * HOUSE.rise;
    // The step the row stands on, with a lit nosing; the half step beside it on the aisle.
    if (row) {
      f.box(EDGE * 2, y, PITCH, 0, y / 2, z, dark);
      f.flat(EDGE * 2, PITCH, 0, y + 0.005, z, swirl, ctx.ground, 4);
      f.box(2.3, HOUSE.rise / 2, 0.42, 0, y - HOUSE.rise * 0.75, z - PITCH / 2 - 0.21, frame);
      for (const e of [0, 0.42]) f.box(2.3, 0.025, 0.03, 0, y - (e ? HOUSE.rise / 2 : 0) + 0.005, z - PITCH / 2 - e, gold, ctx.flat);
    }
    rows.push(at(0, z));
    for (const s of bays)
      for (let i = 0; i < HOUSE.half; i++) {
        const x = s * (1.75 + i * 0.77);
        f.box(0.64, 0.8, 0.15, x, y + 0.72, z + 0.32, velvet);
        f.box(0.46, 0.2, 0.1, x, y + 1.14, z + 0.3, velvet);
        f.box(0.62, 0.15, 0.54, x, y + 0.42, z, velvet);
        for (const e of i === HOUSE.half - 1 ? [-1, 1] : [-s]) {
          f.box(0.09, 0.62, 0.5, x + e * 0.385, y + 0.32, z + 0.06, frame);
          f.add(new THREE.CylinderGeometry(0.045, 0.04, 0.07, 12), MAT.black(), x + e * 0.385, y + 0.66, z - 0.12);
        }
        house.push({
          id: `${"ABCDEFGH"[row]}${s < 0 ? HOUSE.half - i : HOUSE.half + 1 + i}`,
          row,
          n: s < 0 ? HOUSE.half - i : HOUSE.half + 1 + i,
          ...at(x, z),
          y,
          taken: (i * 5 + row * 3 + (s > 0 ? 1 : 0)) % 7 === 0,
        });
      }
  }
  const seats = house.filter((h) => h.taken);
  // The sides of the stand, the wall at the back of it, and rails along both.
  for (const s of bays) f.solid(s < 0 ? -EDGE : 1.25, s < 0 ? -1.25 : EDGE, FRONT - 0.5, back);
  f.solid(-EDGE, EDGE, back, back + 0.3);
  partitions.push({ minX: C.x - EDGE, maxX: C.x + EDGE, minZ: C.z + back, maxZ: C.z + back + 0.3 });
  f.box(EDGE * 2, top + 1, 0.2, 0, (top + 1) / 2, back + 0.1, plum);
  f.box(EDGE * 2, 0.07, 0.26, 0, top + 1.02, back + 0.1, MAT.gold());
  for (const s of bays) {
    for (let row = 1; row < HOUSE.rows; row++) {
      const y = row * HOUSE.rise;
      f.box(0.06, 0.9, 0.06, s * EDGE, y + 0.45, FRONT + row * PITCH, MAT.gold());
      f.box(0.06, 0.06, PITCH, s * EDGE, y + 0.9, FRONT + row * PITCH, MAT.gold());
    }
    f.wall(3.6, 0.5, s * 5.6, 1.9, back + 0.215, neon(ctx, s < 0 ? "< SEATS" : "SEATS >", "#ffd23a", { w: 384, h: 54, border: false }), ctx.flat);
  }
  // Little lights along the aisle, sconces and pilasters down the walls.
  for (let row = 0; row < HOUSE.rows; row++) for (const s of bays) f.box(0.05, 0.05, 0.16, s * 1.2, row * HOUSE.rise + 0.06, FRONT + row * PITCH, gold, ctx.flat);
  for (const s of bays)
    for (const z of [-11, -6.5, -2, 2.5]) {
      f.box(0.3, H, 0.7, s * (W / 2 - 0.15), H / 2, z, velvet);
      f.add(new THREE.ConeGeometry(0.26, 0.4, 14, 1, true), emissiveMat(ctx, 0xffb878, 1.1, 1.3), s * (W / 2 - 0.45), 3.4, z, ctx.solid, 0, Math.PI);
    }
  // The stage, the screen and the curtain drawn back off it.
  f.box(W, 0.7, 2.2, 0, 0.35, -Z + 1.1, oak);
  f.solid(-W / 2, W / 2, -Z, -Z + 2.3);
  f.box(19, 7.9, 0.1, 0, 4.85, -Z + 0.2, dark);
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 420;
  const g = canvas.getContext("2d")!;
  const film = new THREE.CanvasTexture(canvas);
  film.colorSpace = THREE.SRGBColorSpace;
  f.wall(18.4, 7.5, 0, 4.85, -Z + 0.27, new THREE.MeshBasicMaterial({ map: film, toneMapped: false }), ctx.flat);
  // Where the film goes: a black sheet just off the screen, cut to the shape of the picture.
  const reelMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const reel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), reelMat);
  reel.position.set(C.x, 4.85, C.z - Z + 0.3);
  reel.visible = false;
  group.add(reel);
  const ambient = { sky: 0xffdcc0, ground: 0x4a2430, power: 1.15 };
  let hush = 0;
  const folds = new THREE.CylinderGeometry(0.24, 0.27, H - 0.7, 10);
  for (const s of bays) for (let i = 0; i < 8; i++) f.add(folds, velvet, s * (9.5 + i * 0.32), H / 2 + 0.3, -Z + 0.7 + (i % 2) * 0.12);
  f.box(W, 1, 0.5, 0, H - 0.5, -Z + 0.75, velvet);
  f.box(W, 0.06, 0.06, 0, H - 1.02, -Z + 1.02, gold, ctx.flat);
  light(group, lights, C.x, 5, C.z - Z + 4, 0xcfdcff, 70, 26);
  light(group, lights, C.x, 7.6, C.z - 1, 0xff9a70, 16, 14);

  let shown = -1;
  const draw = (i: number) => {
    const fm = FILMS[i % FILMS.length]!;
    g.fillStyle = "#0b0a10";
    g.fillRect(0, 0, 1024, 420);
    const back = g.createLinearGradient(0, 0, 1024, 420);
    back.addColorStop(0, `hsl(${fm.hue[0]},50%,16%)`);
    back.addColorStop(1, `hsl(${fm.hue[1]},60%,30%)`);
    g.fillStyle = back;
    g.fillRect(0, 0, 1024, 420);
    g.save();
    g.translate(70, 24);
    drawPoster(g, 248, 372, fm);
    g.restore();
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#ffd23a";
    g.font = `800 30px ui-sans-serif, system-ui, sans-serif`;
    g.fillText("NOW SHOWING", 380, 110);
    g.fillStyle = "#fff6de";
    g.font = `900 78px Impact, "Arial Narrow Bold", "Arial Black", sans-serif`;
    g.fillText(fm.title.toUpperCase(), 380, 206, 590);
    g.font = `700 30px ui-sans-serif, system-ui, sans-serif`;
    g.fillText(`${fm.who} · ${fm.year}`, 380, 262, 590);
    g.fillStyle = "rgba(255,246,222,0.75)";
    g.font = `600 26px ui-sans-serif, system-ui, sans-serif`;
    g.fillText("Take a seat and pick the picture", 380, 330, 590);
    film.needsUpdate = true;
  };
  draw(0);
  finish(ctx, group);
  return {
    id: "cinema",
    group,
    bounds: { minX: C.x - W / 2, maxX: C.x + W / 2, minZ: C.z - Z, maxZ: C.z + Z },
    solids: ctx.solids,
    partitions,
    floorY: 0,
    spawn: { ...at(0, Z - 3), heading: Math.PI },
    exit: at(0, Z - 1),
    lights,
    ambient,
    boom: 5,
    seat: house.find((h) => h.row === 5 && h.n === HOUSE.half + 1)!,
    house,
    rows,
    rise(x, z) {
      const lz = z - C.z;
      if (Math.abs(x - C.x) > EDGE || lz > back) return 0;
      return Math.max(0, Math.min(HOUSE.rows - 1, Math.floor((lz - FRONT) / PITCH + 0.5))) * HOUSE.rise;
    },
    till: { popcorn: at(8.6, 13.7), drink: at(8.6, 10.7) },
    cabinets,
    snacks: { ...at(8.6, 12), keepX: C.x + 10.8, keepZ: C.z + 12.4 },
    posters,
    seats,
    screen: at(0, -Z),
    picture: { y: 4.85, z: C.z - Z + 0.3, h: 7, w: 18 },
    lobby: [
      { ...at(-2, CUT + 1.7), fx: C.x - 2, fz: C.z + CUT },
      { ...at(2.2, CUT + 1.6), fx: C.x + 2.2, fz: C.z + CUT },
      { ...at(-10.2, 9.8), fx: C.x - 12, fz: C.z + 9.8 },
      { ...at(-10.2, 14.2), fx: C.x - 12, fz: C.z + 14.2 },
      { ...at(10, -3), fx: C.x, fz: C.z - Z },
      { ...at(-10, 0), fx: C.x, fz: C.z - Z },
    ],
    reel,
    run(shape) {
      reel.visible = shape !== null;
      if (shape === null) return;
      const w = Math.min(18, 7 * shape);
      reel.scale.set(w, w / shape, 1);
      reel.updateWorldMatrix(true, false);
      if (shown !== -2) {
        // Black round the picture, whatever its shape.
        shown = -2;
        g.fillStyle = "#050506";
        g.fillRect(0, 0, 1024, 420);
        film.needsUpdate = true;
      }
    },
    pulse(time, dt) {
      // The house lights go down for the film and come up after it.
      hush += ((reel.visible ? 1 : 0) - hush) * Math.min(1, dt * 1.6);
      ambient.power = 1.15 - hush * 0.8;
      lights[2]!.intensity = 16 - hush * 14;
      if (reel.visible) {
        lights[1]!.intensity = 40 + Math.sin(time * 3.1) * 6 + Math.sin(time * 7.7) * 5;
        return;
      }
      const i = Math.floor(time / 7) % FILMS.length;
      if (i !== shown) {
        shown = i;
        draw(i);
      }
      lights[1]!.intensity = 62 + Math.sin(time * 3.1) * 5 + Math.sin(time * 7.7) * 4;
    },
  };
}
