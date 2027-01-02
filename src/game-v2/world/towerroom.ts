import * as THREE from "three";
import { photo } from "../gfx/photo";
import { tex } from "../gfx/tex";
import { Frame, MAT, YAW, emissiveMat, makeCtx, neon, sign, std } from "./kit";
import { ROOM } from "./map";
import { finish, light, shell, type Room } from "./rooms";

/** An elevator to ride: the cab, where its floor starts and stops, and the way its open side looks. */
export type Shaft = { cab: THREE.Group; x: number; z: number; y0: number; y1: number; seconds: number; yaw: number; floors: string[] };

export type TowerRoom = Room & {
  stage: { x: number; z: number; top: number; w: number; d: number };
  desk: { x: number; z: number };
  merch: { x: number; z: number };
  bar: { x: number; z: number };
  staff: { x: number; z: number; heading: number }[];
  /** Where the crowd stands, front row first. */
  pit: { x: number; z: number }[];
  art: { x: number; z: number; fx: number; fz: number }[];
  /** The doors, in the hall. */
  lift: { x: number; z: number; heading: number };
  shaft: Shaft;
  /** `act` 0 is rap night, 1 the soul revue. */
  pulse(beat: number, act: number): void;
};

const FLOORS = ["LIVE", "STUDIO", "STUDIO", "GATHER", "GALLERY", "GALLERY", "GALLERY", "TEACH", "CHILL", "CELEBRATE", "ROOF DECK"];
const NEON = ["#ffd23a", "#ff4fd8", "#5ae0ff", "#39ff14"];

/** The hall on the ground floor of the Tower on Lamar: a stage, a wall of light behind it, and a floor full of people. */
export function buildTowerRoom(): TowerRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(141);
  const C = ROOM.tower;
  const W = 28;
  const D = 24;
  const H = 9;
  const slab = new THREE.MeshStandardMaterial({ color: 0x55525a, roughness: 0.62, metalness: 0.05 });
  shell(ctx, C.x, C.z, W, D, H, slab, MAT.brick("#4a3a34", 29), std(0x08080a, 0.95), 4);
  const lights: THREE.PointLight[] = [];
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const black = std(0x0c0c0e, 0.55, 0.25);
  const steel = std(0x8a8e96, 0.35, 0.8);

  // ---- The stage.
  const SW = 15;
  const SD = 5.6;
  const ST = 1.1;
  const back = -D / 2;
  const sz = back + SD / 2;
  const lip = back + SD;
  f.box(SW, ST, SD, 0, ST / 2, sz, black);
  f.flat(SW - 0.2, SD - 0.2, 0, ST + 0.012, sz, std(0x17171b, 0.35, 0.2), ctx.ground);
  f.box(SW, 0.07, 0.06, 0, ST - 0.06, lip + 0.03, emissiveMat(ctx, 0xff4fd8, 2, 3), ctx.flat);
  f.wall(SW - 1, 0.62, 0, ST / 2, lip + 0.02, sign("THE TOWER ON LAMAR", "#ffd23a", "#0c0c0e", { w: 1024, h: 64 }), ctx.flat);
  // The wall behind it: a screen drawn on the beat.
  const cv = document.createElement("canvas");
  cv.width = 640;
  cv.height = 224;
  const g = cv.getContext("2d")!;
  const screen = new THREE.CanvasTexture(cv);
  screen.colorSpace = THREE.SRGBColorSpace;
  f.box(13.6, 5, 0.2, 0, ST + 3.3, back + 0.14, black);
  f.wall(13.2, 4.62, 0, ST + 3.3, back + 0.26, new THREE.MeshBasicMaterial({ map: screen, toneMapped: false, color: 0xd0d0d0 }), ctx.flat);
  // Speakers flown either side, subs on the floor under them, and the amplifiers.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) f.box(1.5, 0.62, 0.9, s * (SW / 2 + 1.3), 7.6 - k * 0.66, lip - 0.6 + k * 0.05, black, ctx.solid);
    for (let k = 0; k < 2; k++) {
      f.box(1.9, 1.05, 1.2, s * (SW / 2 + 1.5), 0.55 + k * 1.08, lip - 0.4, black);
      f.add(new THREE.CircleGeometry(0.42, 20), std(0x2a2a2e, 0.8), s * (SW / 2 + 1.5), 0.55 + k * 1.08, lip + 0.21, ctx.flat);
    }
    f.solid(s * (SW / 2 + 1.5) - 1, s * (SW / 2 + 1.5) + 1, back, lip + 0.3);
    f.box(1.2, 1.1, 0.6, s * 5.4, ST + 0.55, back + 0.9, black);
    f.box(1.2, 1.1, 0.6, s * 5.4, ST + 1.67, back + 0.9, black);
  }
  for (const u of [-4.6, -1.6, 1.6, 4.6]) f.box(0.8, 0.28, 0.46, u, ST + 0.14, lip - 0.45, black);
  f.solid(-SW / 2, SW / 2, back, lip + 0.1);
  // The rail the front row leans on.
  for (let u = -SW / 2 + 0.8; u <= SW / 2 - 0.7; u += 1.7) {
    f.box(1.6, 0.06, 0.06, u, 1.02, lip + 1.1, steel);
    for (const k of [-0.7, 0, 0.7]) f.box(0.05, 1, 0.05, u + k, 0.5, lip + 1.1, steel);
  }
  f.solid(-SW / 2, SW / 2, lip + 1, lip + 1.2);

  // ---- The rig: two trusses, and a beam out of every can.
  const cols = [0xff4fd8, 0x5ae0ff, 0xffd23a, 0x39ff14, 0xffd23a, 0x5ae0ff, 0xff4fd8];
  const beams: THREE.Mesh[] = [];
  for (const [tz, y] of [[lip - 0.6, 7.7], [lip + 4, 8.1]] as const) {
    for (const [dy, dz] of [[0, 0], [0.4, 0], [0, 0.4], [0.4, 0.4]] as const) f.box(SW + 4, 0.06, 0.06, 0, y + dy, tz + dz, steel);
    for (let u = -9; u <= 9; u += 0.75) f.add(new THREE.BoxGeometry(0.04, 0.62, 0.04), steel, u, y + 0.2, tz, ctx.solid, 0, 0, u % 1.5 ? 0.75 : -0.75);
  }
  cols.forEach((color, i) => {
    const u = (i - 3) * 1.75;
    f.add(new THREE.CylinderGeometry(0.17, 0.22, 0.42, 12), black, u, 7.45, lip - 0.5);
    f.add(new THREE.CircleGeometry(0.2, 14), emissiveMat(ctx, color, 2.6, 3.8), u, 7.23, lip - 0.5, ctx.flat, 0, Math.PI / 2);
    const cone = new THREE.ConeGeometry(0.9, 7, 20, 1, true);
    cone.translate(0, -3.5, 0);
    const beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.set(C.x + u, 7.25, C.z + lip - 0.5);
    beam.renderOrder = 4;
    group.add(beam);
    beams.push(beam);
  });
  const key = light(group, lights, C.x, 5.8, C.z + lip + 0.6, 0xffe0c0, 60, 14);
  const left = light(group, lights, C.x - 5.5, 5, C.z + lip - 1, 0xff4fd8, 44, 15);
  const right = light(group, lights, C.x + 5.5, 5, C.z + lip - 1, 0x5ae0ff, 44, 15);
  light(group, lights, C.x - 8, 4.6, C.z + 7, 0xffb070, 26, 14);
  light(group, lights, C.x + 8, 4.6, C.z + 7, 0xffb070, 26, 14);

  light(group, lights, C.x + W / 2 - 3, 4.4, C.z - 3.4, 0xffe0b0, 30, 11);

  // ---- The gallery down the west wall: Memphis painted big, and prints between.
  const wf = new Frame(ctx, C.x - W / 2 + 0.02, C.z, YAW.east);
  const canvasOf = (name: string) => new THREE.MeshStandardMaterial({ map: photo(name, { repeat: false, fill: "#2a2420" }), roughness: 0.85, emissive: 0xffffff, emissiveMap: photo(name, { repeat: false, fill: "#2a2420" }), emissiveIntensity: 0.16 });
  const hang = (fr: Frame, lx: number, y: number, w: number, h: number, m: THREE.Material) => {
    fr.box(w + 0.24, h + 0.24, 0.08, lx, y, 0.05, black);
    fr.wall(w, h, lx, y, 0.1, m, ctx.flat);
    fr.box(0.5, 0.08, 0.3, lx, y + h / 2 + 0.36, 0.3, MAT.gold());
  };
  hang(wf, -0.4, 3, 6.4, 3.4, canvasOf("mural-memphis"));
  hang(wf, -8, 3, 5, 3, canvasOf("mural-901"));
  wf.wall(5, 0.8, -0.4, 5.6, 0.1, neon(ctx, "GALLERY", "#ff4fd8", { w: 512, h: 96, border: false }), ctx.flat);

  // ---- The bar and the merch table along the back, either side of the doors.
  const df = new Frame(ctx, C.x, C.z + D / 2 - 0.02, YAW.north);
  const counter = (lx: number, w: number, top: THREE.Material, title: string, sub: string, color: string) => {
    df.box(w, 1.05, 0.8, lx, 0.53, 2, std(0x241c18, 0.6));
    df.box(w + 0.2, 0.08, 1, lx, 1.09, 2, top);
    df.box(w - 0.2, 0.05, 0.04, lx, 0.95, 2.43, emissiveMat(ctx, 0xffc070, 1.4, 2.4), ctx.flat);
    df.box(w, 2.6, 0.1, lx, 2.3, 0.06, black);
    df.wall(w - 0.3, 0.95, lx, 4.3, 0.1, neon(ctx, title, color, { sub, w: 768, h: 160 }), ctx.flat);
    df.solid(lx - w / 2, lx + w / 2, 0, 2.5);
  };
  counter(8.4, 5.6, std(0x14100e, 0.2, 0.3), "COLD DRINKS", "SODA · LEMONADE · SWEET TEA", "#5ae0ff");
  counter(-8.4, 5.6, std(0xd9d2c4, 0.5), "MERCH TABLE", "SACKRELIGIOUS · LIVE AT THE TOWER", "#39ff14");
  const bottle = [0x3ad27a, 0xffb400, 0xe0503a, 0x35a0e0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.25 }));
  for (const y of [1.5, 2.3, 3.1]) {
    df.box(5.2, 0.05, 0.34, 8.4, y, 0.3, std(0x3a2a1e, 0.6));
    for (let i = 0; i < 17; i++) df.add(new THREE.CylinderGeometry(0.07, 0.08, 0.36, 7), bottle[(i + Math.round(y)) % 4]!, 6 + i * 0.3, y + 0.21, 0.3);
  }
  // Shirts on the wall and folded on the table.
  ["#39ff14", "#f5f0e1", "#ffd23a", "#c8102e", "#5ae0ff"].forEach((c, i) => {
    const shirt = new THREE.MeshStandardMaterial({
      map: tex(128, 128, (q, w, h) => {
        q.clearRect(0, 0, w, h);
        q.fillStyle = c;
        q.beginPath();
        for (const [x, y] of [[40, 10], [52, 18], [76, 18], [88, 10], [122, 38], [104, 58], [94, 48], [94, 120], [34, 120], [34, 48], [24, 58], [6, 38]] as const) q.lineTo(x, y);
        q.fill();
        q.fillStyle = i === 1 || i === 2 ? "#111" : "#0a0a0a";
        q.font = "900 21px Arial";
        q.textAlign = "center";
        q.fillText("$ACK", 64, 78);
      }, { repeat: false }),
      transparent: true,
      alphaTest: 0.4,
      roughness: 0.95,
    });
    df.wall(0.98, 1.1, -10.5 + i * 1.05, 2.4, 0.16, shirt, ctx.flat);
    df.box(0.6, 0.16, 0.5, -10.5 + i * 1.05, 1.2, 2, std(new THREE.Color(c).getHex(), 0.95));
  });
  // Out to Lamar.
  df.box(4.2, 3.6, 0.1, 0, 1.8, 0.05, black);
  for (const s of [-1, 1]) df.box(1.9, 3.2, 0.1, s, 1.6, 0.12, emissiveMat(ctx, 0xffc98a, 0.35, 0.6));
  df.wall(1.8, 0.4, 0, 3.9, 0.12, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat);

  // ---- The sound desk in the middle of the floor.
  f.box(3.4, 0.95, 1.1, 0, 0.48, 6.1, black);
  f.add(new THREE.BoxGeometry(3.2, 0.08, 1), std(0x2a2c32, 0.5, 0.3), 0, 1.02, 6.1, ctx.solid, 0, 0.12);
  for (let i = 0; i < 26; i++) f.box(0.05, 0.05, 0.09, -1.5 + i * 0.12, 1.1, 5.9 + ((i * 7) % 5) * 0.09, emissiveMat(ctx, [0x39ff14, 0xffd23a, 0xff3b3b][i % 3]!, 1.4, 2.4), ctx.flat);
  f.solid(-1.8, 1.8, 5.5, 6.7);

  // ---- The elevator, in the east wall.
  const ef = new Frame(ctx, C.x + W / 2 - 0.02, C.z, YAW.west);
  const el = -3.4;
  ef.box(3.2, 3.5, 0.12, el, 1.75, 0.06, steel);
  for (const s of [-1, 1]) ef.box(1.28, 3, 0.1, el + s * 0.66, 1.5, 0.13, MAT.chrome());
  ef.box(0.05, 3, 0.06, el, 1.5, 0.2, black);
  ef.box(0.2, 0.34, 0.06, el + 1.95, 1.3, 0.06, MAT.gold());
  ef.box(0.08, 0.08, 0.05, el + 1.95, 1.36, 0.1, emissiveMat(ctx, 0xffd23a, 2, 3), ctx.flat);
  ef.wall(4.4, 0.9, el, 4.25, 0.1, neon(ctx, "ELEVATOR", "#ffd23a", { sub: "UP TO THE ROOF DECK", w: 768, h: 160 }), ctx.flat);
  FLOORS.forEach((name, i) => ef.wall(1.9, 0.34, 1.5, 1.1 + i * 0.4, 0.08, sign(`${i + 1}   ${name}`, NEON[i % 4]!, "#14100e", { w: 320, h: 56 }), ctx.flat));
  hang(ef, 6.4, 3, 4.6, 3, canvasOf("court-banner"));

  // ---- The shaft he rides: off on its own, every floor going past the open side.
  const X = C.x + 60;
  const Z = C.z;
  const step = 3.9;
  const top = step * (FLOORS.length - 1);
  const conc = std(0x2c2a2a, 0.95);
  const s = new Frame(ctx, X, Z, YAW.south);
  for (const [w, d, lx, lz] of [[0.3, 7, -3, 1], [0.3, 7, 3, 1], [6, 0.3, 0, -2.4]] as const) s.box(w, top + 9, d, lx, (top + 9) / 2 - 1, lz, conc);
  FLOORS.forEach((name, i) => {
    const y = i * step;
    const color = NEON[i % 4]!;
    const hex = new THREE.Color(color).multiplyScalar(0.14).getHex();
    s.box(6, 0.4, 1.4, 0, y - 0.2, 3.2, std(0x5a5450, 0.9));
    // A look into each floor: its colour, its name, something going on.
    s.wall(5.6, 3.4, 0, y + 1.7, 4.4, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, emissive: hex, emissiveIntensity: 0.12 }), ctx.solid, Math.PI);
    s.wall(3.9, 0.9, 0, y + 2.75, 3.9, neon(ctx, name, color, { w: 512, h: 112, border: false }), ctx.flat, Math.PI);
    for (let k = 0; k < 4; k++) {
      const u = -2 + k * 1.33;
      if (name === "STUDIO") s.box(0.7, 1.2 + (k % 2) * 0.4, 0.4, u, y + 0.7, 4, black);
      else if (name === "GALLERY") s.box(0.9, 0.9, 0.06, u, y + 1.4, 4.3, std([0xffd23a, 0xff4fd8, 0x5ae0ff, 0xf5f0e1][(k + i) % 4]!, 0.7), ctx.solid);
      else if (name === "TEACH" || name === "GATHER") {
        s.box(0.8, 0.07, 0.6, u, y + 0.74, 3.9, std(0x9a6a3c, 0.7));
        s.box(0.06, 0.74, 0.06, u, y + 0.37, 3.9, steel);
      } else s.add(new THREE.CylinderGeometry(0.28, 0.32, 0.6, 12), std([0xd8a93a, 0x7a2a4a, 0x2a5a7a, 0x3a6a3c][k]!, 0.8), u, y + 0.3, 3.9);
    }
  });
  const cab = new THREE.Group();
  const cc = makeCtx(5);
  const cf = new Frame(cc, 0, 0, YAW.south);
  cf.box(4.4, 0.12, 3.8, 0, -0.06, 0, std(0x3a3230, 0.6));
  cf.box(4.4, 0.12, 3.8, 0, 3.5, 0, black);
  for (const a of [-1, 1]) {
    cf.box(0.1, 3.5, 0.1, a * 2.1, 1.75, 1.8, MAT.chrome());
    cf.box(0.06, 0.08, 3.6, a * 2.05, 1.05, 0, MAT.gold());
  }
  cf.box(4.2, 0.08, 0.08, 0, 1.05, 1.82, MAT.gold());
  cc.solid.build(cab, { cast: false, receive: true });
  const bulb = new THREE.PointLight(0xffe0b0, 26, 11, 1.6);
  bulb.position.set(0, 3.1, 0.6);
  cab.add(bulb);
  cab.position.set(X, 0, Z);
  group.add(cab);

  finish(ctx, group);
  const pit: TowerRoom["pit"] = [];
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) pit.push({ x: C.x - 6 + k * 2.4 + (r % 2) * 1.1, z: C.z + lip + 1.9 + r * 1.75 });
  let drawn = -1;
  const paint = (beat: number, act: number) => {
    const w = cv.width;
    const h = cv.height;
    const k = beat - Math.floor(beat);
    const bar = Math.floor(beat / 4);
    const hue = act ? 28 + (bar % 3) * 14 : (bar * 67) % 360;
    g.fillStyle = `hsl(${hue},80%,${7 + (1 - k) * 7}%)`;
    g.fillRect(0, 0, w, h);
    if (act) {
      // The revue: sunburst rays turning slowly behind the name.
      for (let i = 0; i < 18; i += 2) {
        const a = beat * 0.05 + (i * Math.PI) / 9;
        g.fillStyle = `hsla(${hue},90%,52%,0.34)`;
        g.beginPath();
        g.moveTo(w / 2, h * 0.62);
        g.lineTo(w / 2 + Math.cos(a) * 700, h * 0.62 + Math.sin(a) * 700);
        g.lineTo(w / 2 + Math.cos(a + 0.17) * 700, h * 0.62 + Math.sin(a + 0.17) * 700);
        g.fill();
      }
    } else {
      for (let i = 0; i < 32; i++) {
        const v = 0.16 + 0.84 * Math.abs(Math.sin(i * 1.7 + bar * 2.1) * Math.sin(i * 0.6 + beat * 1.3)) * (0.45 + 0.55 * (1 - k));
        g.fillStyle = `hsl(${(hue + i * 5) % 360},95%,56%)`;
        g.fillRect(i * 20 + 3, h - v * h * 0.72, 14, v * h * 0.72);
      }
    }
    g.textAlign = "center";
    g.lineJoin = "round";
    const words = act ? "SOUL REVUE" : ["RAP NIGHT", "901", "MEMPHIS", "THE TOWER"][bar % 4]!;
    g.font = `900 ${Math.round((words.length < 5 ? 150 : 92) * (1 + (1 - k) * 0.05))}px 'Arial Black', Arial, sans-serif`;
    g.lineWidth = 14;
    g.strokeStyle = "#08080a";
    g.strokeText(words, w / 2, h * 0.64);
    g.fillStyle = act ? "#fff0cf" : "#ffffff";
    g.fillText(words, w / 2, h * 0.64);
    screen.needsUpdate = true;
  };
  return {
    id: "tower",
    group,
    bounds: { minX: C.x - W / 2, maxX: C.x + W / 2, minZ: C.z - D / 2, maxZ: C.z + D / 2 },
    solids: ctx.solids,
    floorY: 0,
    spawn: { x: C.x + 3.6, z: C.z + D / 2 - 3.6, heading: Math.PI },
    exit: { x: C.x, z: C.z + D / 2 - 1.2 },
    lights,
    ambient: { sky: 0xb8a0ff, ground: 0x3a2c34, power: 1.25 },
    boom: 5.6,
    stage: { x: C.x, z: C.z + sz + 0.2, top: ST + 0.03, w: SW - 3, d: SD - 1 },
    desk: { x: C.x, z: C.z + 7.4 },
    merch: { x: C.x + 8.4, z: C.z + D / 2 - 3.4 },
    bar: { x: C.x - 8.4, z: C.z + D / 2 - 3.4 },
    staff: [
      { x: C.x + 8.4, z: C.z + D / 2 - 1, heading: Math.PI },
      { x: C.x - 8.4, z: C.z + D / 2 - 1, heading: Math.PI },
    ],
    pit,
    art: [
      { x: C.x - W / 2 + 2.6, z: C.z + 0.6, fx: C.x - W / 2, fz: C.z + 0.6 },
      { x: C.x - W / 2 + 2.4, z: C.z + 7, fx: C.x - W / 2, fz: C.z + 7.6 },
    ],
    lift: { x: C.x + W / 2 - 1.5, z: C.z + el, heading: -Math.PI / 2 },
    shaft: { cab, x: X, z: Z, y0: 0, y1: top, seconds: 11, yaw: 0, floors: FLOORS },
    pulse(beat, act) {
      const k = beat - Math.floor(beat);
      const hit = Math.pow(1 - k, 2.2);
      const bar = Math.floor(beat / 4);
      key.intensity = 46 + hit * 34;
      left.intensity = (bar % 2 ? 54 : 30) + hit * 14;
      right.intensity = (bar % 2 ? 30 : 54) + hit * 14;
      left.color.setHex(act ? 0xffa040 : 0xff4fd8);
      right.color.setHex(act ? 0xff5a3c : 0x5ae0ff);
      beams.forEach((b, i) => {
        const on = (i + Math.floor(beat / 2)) % 2 === 0;
        (b.material as THREE.MeshBasicMaterial).opacity = (on ? 0.1 : 0.03) + hit * 0.05;
        b.rotation.z = Math.sin(beat * (act ? 0.2 : 0.42) + i * 1.1) * 0.2 - (i - 3) * 0.04;
        b.rotation.x = -0.25 + Math.cos(beat * 0.31 + i * 0.7) * 0.3;
      });
      // A dozen pictures a second is plenty for a wall of lights.
      const slot = Math.floor(beat * 7);
      if (slot !== drawn) {
        drawn = slot;
        paint(beat, act);
      }
    },
  };
}
