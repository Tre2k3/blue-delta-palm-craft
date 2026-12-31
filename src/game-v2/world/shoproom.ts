import { drawDonut } from "../play/donuts";
import * as THREE from "three";
import type { Solid } from "../core/types";
import { tex } from "../gfx/tex";
import { SHOPS, type ShopDef, type ShopId, type Ware } from "../play/shops";
import { Frame, MAT, YAW, emissiveMat, makeCtx, neon, sign, std } from "./kit";
import { BADGE, STAR, bigStarSign, cartGeo, basketGeo, seesselsBadge } from "./groceries";
import { ROOM } from "./map";
import { finish, light, shell, type Room } from "./rooms";

type Spot = { x: number; z: number };
type Look = Spot & { fx: number; fz: number };
/** Something to do in there besides shop. */
export type ShopExtra = Spot & { id: "pew" | "pulpit" | "organ" | "roll" | "fountain" | "stair" | "mic" | "keys" | "drums" | "jukebox" | "chair"; label: string; r: number };
/** One place, built the first time he walks in. */
export type ShopInside = {
  def: ShopDef;
  group: THREE.Group;
  solids: Solid[];
  partitions: Solid[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawn: Spot & { heading: number };
  exit: Spot;
  boom: number;
  lights: THREE.PointLight[];
  ambient: Room["ambient"];
  /** Where he stands at each set of shelves, in the order they are written down. */
  shelves: Look[];
  till: Look;
  /** The other lanes with somebody on them, and the machines he can ring himself up at. */
  lanes: Look[];
  selfs: Look[];
  /** Who else works there, in the order of `def.crew`. */
  crew: Look[];
  /** Where the baskets and the carts are kept. */
  carriers: (Spot & { kind: "basket" | "cart" })[];
  keeper: Spot;
  exhibits: Look[];
  extras: ShopExtra[];
  /** Where people sit, and where the ones on their feet stop. */
  seats: Look[];
  stops: Look[];
  /** The lane he can bowl on, if there is one. */
  lane: { x: number; from: number; pins: THREE.Object3D[]; pinZ: number; ball: THREE.Mesh } | null;
  pulse(time: number): void;
};
export type ShopRoom = Room & { inside: ShopInside | null; dress(id: ShopId): ShopInside };

const wareArt = new Map<string, THREE.Texture>();
/** What is printed on it. Used on the shelf, and big in the hand. */
export function drawWare(g: CanvasRenderingContext2D, W: number, H: number, w: Ware) {
  g.save();
  g.scale(W / 160, H / 200);
  g.fillStyle = w.back;
  g.fillRect(0, 0, 160, 200);
  if (w.donuts) {
    const d = w.donuts;
    if (d.length === 1) drawDonut(g, 80, 136, 52, d[0]!);
    else d.slice(0, 6).forEach((one, i) => drawDonut(g, 32 + (i % 3) * 48, 110 + Math.floor(i / 3) * 52, one.small ? 34 : 24, one));
  } else if (w.form === "record") {
    g.fillStyle = "#0d0d10";
    g.beginPath();
    g.arc(80, 112, 66, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.16)";
    for (let r = 34; r < 64; r += 6) {
      g.beginPath();
      g.arc(80, 112, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = w.ink;
    g.beginPath();
    g.arc(80, 112, 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0d0d10";
    g.beginPath();
    g.arc(80, 112, 4, 0, Math.PI * 2);
    g.fill();
  } else {
    g.globalAlpha = 0.22;
    g.fillStyle = w.ink;
    for (let i = 0; i < 12; i++) {
      g.save();
      g.translate(80, 128);
      g.rotate((i / 12) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-13, -130);
      g.lineTo(13, -130);
      g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
    g.fillStyle = w.ink;
    g.beginPath();
    g.ellipse(80, 134, 40, 34, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = w.back;
    g.font = '900 50px Impact, "Arial Black", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(w.name.replace(/^(A|The|Bag of|Box of|Book of|Book:|Print:) /, "")[0]!.toUpperCase(), 80, 137);
  }
  // The name, on a band across the top, on as many lines as it needs.
  g.fillStyle = w.ink;
  g.fillRect(0, 10, 160, 62);
  g.fillStyle = w.back;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const words = w.name.toUpperCase().split(" ");
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last && (last + word).length < 11) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const size = Math.min(30, 58 / lines.length);
  lines.forEach((t, i) => {
    g.font = `900 ${size}px Impact, "Arial Narrow Bold", "Arial Black", sans-serif`;
    g.fillText(t, 80, 42 + (i - (lines.length - 1) / 2) * size, 150);
  });
  g.restore();
}
export function wareTex(w: Ware) {
  let t = wareArt.get(w.id + w.back);
  if (!t) wareArt.set(w.id + w.back, (t = tex(160, 200, (g, a, b) => drawWare(g, a, b, w), { repeat: false })));
  return t;
}
/** One of it, standing on its base. */
export function wareGeo(w: Ware) {
  if (w.form === "can") return new THREE.CylinderGeometry(0.1, 0.1, 0.27, 16).rotateY(Math.PI).translate(0, 0.135, 0);
  const [a, b, c] = { box: [0.24, 0.3, 0.13], bag: [0.25, 0.3, 0.16], flat: [0.25, 0.31, 0.04], record: [0.3, 0.37, 0.02] }[w.form] as [number, number, number];
  return new THREE.BoxGeometry(a, b, c).translate(0, b / 2, 0);
}

function checks(a: string, b: string) {
  return new THREE.MeshStandardMaterial({
    roughness: 0.35,
    map: tex(128, 128, (g) => {
      g.fillStyle = a;
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = b;
      g.fillRect(0, 0, 64, 64);
      g.fillRect(64, 64, 64, 64);
      g.strokeStyle = "rgba(0,0,0,0.12)";
      g.strokeRect(0, 0, 64, 64);
      g.strokeRect(64, 64, 64, 64);
    }),
  });
}
function planks(a: string, b: string) {
  return new THREE.MeshStandardMaterial({
    roughness: 0.55,
    map: tex(256, 256, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? a : b;
        g.fillRect(0, i * 32, 256, 32);
        g.fillStyle = "rgba(0,0,0,0.25)";
        g.fillRect(0, i * 32, 256, 1.5);
        g.fillRect((i * 97) % 256, i * 32, 1.5, 32);
      }
    }),
  });
}

/** A framed board with a title and the story under it. */
function board(title: string, text: string, back: string, ink: string) {
  return new THREE.MeshBasicMaterial({
    toneMapped: false,
    color: 0xe8e4dc,
    map: tex(
      512,
      400,
      (g, w, h) => {
        g.fillStyle = back;
        g.fillRect(0, 0, w, h);
        g.fillStyle = ink;
        g.textBaseline = "top";
        g.font = '900 44px Impact, "Arial Narrow Bold", "Arial Black", sans-serif';
        g.fillText(title.toUpperCase(), 28, 26, w - 56);
        g.fillRect(28, 80, 90, 5);
        g.font = "600 24px ui-sans-serif, system-ui, sans-serif";
        let line = "";
        let y = 104;
        for (const word of text.split(" ")) {
          if (g.measureText(`${line} ${word}`).width > w - 60) {
            g.fillText(line, 28, y);
            line = word;
            y += 31;
          } else line = line ? `${line} ${word}` : word;
        }
        g.fillText(line, 28, y);
      },
      { repeat: false },
    ),
  });
}

/** Coloured glass with a light behind it. */
function stained(seed: number) {
  return new THREE.MeshBasicMaterial({
    toneMapped: false,
    color: 0xffffff,
    map: tex(
      192,
      512,
      (g, w, h) => {
        g.fillStyle = "#17110d";
        g.fillRect(0, 0, w, h);
        g.save();
        g.beginPath();
        g.moveTo(10, h - 10);
        g.lineTo(10, 130);
        g.quadraticCurveTo(14, 40, w / 2, 10);
        g.quadraticCurveTo(w - 14, 40, w - 10, 130);
        g.lineTo(w - 10, h - 10);
        g.closePath();
        g.clip();
        const cs = ["#c8262e", "#1f5fc0", "#e8a82a", "#2a8a4a", "#7a3ab0", "#f0e0b0"];
        for (let y = 0; y < 13; y++)
          for (let x = 0; x < 5; x++) {
            g.fillStyle = cs[(x * 3 + y * 5 + seed + ((x * y) % 3)) % 6]!;
            g.beginPath();
            g.moveTo(x * 40 - 4 + (y % 2) * 18, y * 40);
            g.lineTo(x * 40 + 32 + (y % 2) * 18, y * 40 + 5);
            g.lineTo(x * 40 + 26 + (y % 2) * 18, y * 40 + 37);
            g.lineTo(x * 40 - 8 + (y % 2) * 18, y * 40 + 34);
            g.fill();
          }
        g.fillStyle = "#fff2c0";
        g.fillRect(w / 2 - 7, 130, 14, 190);
        g.fillRect(w / 2 - 44, 180, 88, 14);
        g.restore();
      },
      { repeat: false },
    ),
  });
}

const C = ROOM.shop;

function build(def: ShopDef): ShopInside {
  const group = new THREE.Group();
  const ctx = makeCtx(300 + SHOPS.indexOf(def) * 17);
  const { style, look } = def;
  const [W, D, H] = { store: [22, 24, 4.4], grocery: [34, 38, 5.4], diner: [17, 16, 4], lanes: [22, 34, 5], hall: [26, 28, 12], church: [18, 32, 10], museum: [22, 28, 4.6], studio: [14, 18, 4.2], hotel: [24, 24, 7], home: [15, 14, 4.6] }[style] as [number, number, number];
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const at = (x: number, z: number) => ({ x: C.x + x, z: C.z + z });
  const see = (x: number, z: number, fx: number, fz: number): Look => ({ ...at(x, z), fx: C.x + fx, fz: C.z + fz });
  const wall = std(look.wall, 0.92);
  const trim = std(look.trim, 0.55);
  const dark = std(0x1c1a1e, 0.7);
  const steel = std(0xb8bcc2, 0.35);
  const oak = std(0x6a4428, 0.6);
  const wood = style === "church" || style === "home" || style === "studio";
  shell(ctx, C.x, C.z, W, D, H, wood ? planks(...look.floor) : checks(...look.floor), wall, std(style === "store" || style === "grocery" || style === "museum" ? 0xf2f0ea : 0x3a3230, 0.95), style === "hall" ? 4 : wood ? 2 : 1.3);
  const lights: THREE.PointLight[] = [];
  // Pale walls close to the lamps: a little goes a long way.
  const gain = { store: 0.16, grocery: 0.16, diner: 0.2, lanes: 0.24, hall: 0.3, church: 0.3, museum: 0.24, studio: 0.18, hotel: 0.26, home: 0.18 }[style];
  const lamp = (x: number, y: number, z: number, color: number, power: number, reach: number) => light(group, lights, x, y, z, color, power * gain, reach);
  const glow = emissiveMat(ctx, 0xfff4e0, 1.1, 1.5);
  const partitions: Solid[] = [];
  const shelves: Look[] = [];
  const exhibits: Look[] = [];
  const extras: ShopExtra[] = [];
  const seats: Look[] = [];
  const stops: Look[] = [];
  const lanes: Look[] = [];
  const selfs: Look[] = [];
  const crew: Look[] = [];
  const carriers: ShopInside["carriers"] = [];
  let lane: ShopInside["lane"] = null;
  const spin: ((time: number) => void)[] = [];
  const HW = W / 2;
  const HD = D / 2;

  // Skirting and a coloured band round the walls, and the front: glass, the doors and the way out.
  const sides = [new Frame(ctx, C.x, C.z - HD, YAW.south), new Frame(ctx, C.x - HW, C.z, YAW.east), new Frame(ctx, C.x + HW, C.z, YAW.west), new Frame(ctx, C.x, C.z + HD, YAW.north)] as const;
  const [back, west, east, front] = sides;
  sides.forEach((s, i) => {
    const len = i === 0 || i === 3 ? W : D;
    s.box(len, 0.16, 0.05, 0, 0.08, 0.03, dark);
    if (style !== "museum") s.box(len, 0.1, 0.05, 0, Math.min(3.1, H - 0.9), 0.03, trim);
  });
  const day = emissiveMat(ctx, style === "church" ? 0xffdca8 : 0xe4f0ff, 0.9, 1.1);
  if (style !== "church") for (const s of [-1, 1]) front.wall(Math.min(5.4, HW - 2.4), 2.1, s * (HW / 2 + 0.7), 1.75, 0.04, day, ctx.flat);
  front.box(2.7, 2.7, 0.08, 0, 1.35, 0.04, day, ctx.flat);
  for (const x of [-1.35, 0, 1.35]) front.box(0.1, 2.8, 0.14, x, 1.4, 0.06, trim);
  front.box(2.9, 0.14, 0.16, 0, 2.8, 0.06, trim);
  front.wall(1.1, 0.28, 0, 3.12, 0.05, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat);

  const wareMat = (w: Ware) => new THREE.MeshStandardMaterial({ map: wareTex(w), roughness: 0.6, emissive: 0xffffff, emissiveMap: wareTex(w), emissiveIntensity: 0.16 });
  const mats = new Map<string, THREE.Material>();
  const mat = (w: Ware) => mats.get(w.id) ?? (mats.set(w.id, wareMat(w)), mats.get(w.id)!);
  /** Three levels of three things, faced out along `fr`, and where to stand to pick from them. */
  const rack = (fr: Frame, x: number, z: number, i: number, deep = 0.42, wide = 2.2, tall = true) => {
    const s = def.shelves[i];
    if (!s) return;
    if (tall) {
      fr.box(wide, 1.95, 0.05, x, 0.98, z + 0.03, steel);
      for (const e of [-1, 1]) fr.box(0.05, 1.95, deep, x + (e * wide) / 2, 0.98, z + deep / 2, steel);
    }
    s.wares.forEach((w, row) => {
      const y = tall ? 0.26 + row * 0.58 : 0.92;
      if (tall) {
        fr.box(wide, 0.04, deep, x, y - 0.02, z + deep / 2, steel);
        fr.box(wide, 0.07, 0.02, x, y - 0.04, z + deep, trim);
      }
      const n = tall ? Math.floor(wide / 0.33) : 3;
      for (let k = 0; k < n; k++) {
        // Somebody has already had one or two.
        if (tall && (k * 7 + row * 3 + i) % 9 === 0) continue;
        const px = tall ? x + (k - (n - 1) / 2) * 0.33 : x + (row - 1) * (wide / 3) + (k - 1) * 0.27;
        fr.add(wareGeo(w), mat(w), px, y, z + deep - 0.12 - (k % 3) * 0.02, ctx.solid, ((k * 5) % 3) * 0.05 - 0.05, w.form === "flat" || w.form === "record" ? -0.12 : 0);
      }
    });
    const to = { x: fr.wx(x, z + deep + 0.85), z: fr.wz(x, z + deep + 0.85) };
    shelves[i] = { ...to, fx: fr.wx(x, z), fz: fr.wz(x, z) };
    stops.push(shelves[i]!);
  };
  /** A frame on the wall with a fact in it. */
  const exhibit = (fr: Frame, x: number, i: number, y = 1.85) => {
    const e = def.facts[i];
    if (!e) return;
    fr.box(1.9, 1.5, 0.06, x, y, 0.05, dark);
    fr.wall(1.76, 1.37, x, y, 0.09, board(e.title, e.text, i % 2 ? "#f2e8d0" : "#1c2430", i % 2 ? "#3a1a10" : "#fff2d0"), ctx.flat);
    fr.box(1.2, 0.05, 0.12, x, y + 0.88, 0.12, glow, ctx.flat);
    exhibits[i] = { x: fr.wx(x, 1.5), z: fr.wz(x, 1.5), fx: fr.wx(x, 0), fz: fr.wz(x, 0) };
    stops.push(exhibits[i]!);
  };
  /** The register, with somebody behind it. */
  const counter = (fr: Frame, x: number, z: number, len: number) => {
    fr.box(len, 0.98, 0.7, x, 0.49, z, trim);
    fr.box(len + 0.1, 0.06, 0.8, x, 1.01, z, MAT.black());
    fr.solid(x - len / 2, x + len / 2, z - 0.4, z + 0.4);
    fr.box(0.42, 0.3, 0.4, x + len / 2 - 0.5, 1.18, z, steel);
    fr.box(0.36, 0.2, 0.05, x + len / 2 - 0.5, 1.42, z + 0.05, emissiveMat(ctx, 0x7affc0, 1, 1.2));
    till = { x: fr.wx(x, z + 1.15), z: fr.wz(x, z + 1.15), fx: fr.wx(x, z), fz: fr.wz(x, z) };
    keeper = { x: fr.wx(x - 0.3, z - 0.85), z: fr.wz(x - 0.3, z - 0.85) };
  };
  let till: Look = see(0, 0, 0, -1);
  let keeper: Spot = at(0, 0);
  const name = (fr: Frame, x: number, y: number, w: number, z = 0.08) => fr.wall(w, w * 0.18, x, y, z, neon(ctx, def.name.replace(/^The (?=South|Civil)/, "").toUpperCase(), look.neon, { w: 1024, h: 184, border: false }), ctx.flat);
  const tubes = (xs: number[], zs: number[], y = H - 0.08) => {
    for (const x of xs) for (const z of zs) f.box(0.26, 0.06, 2.4, x, y, z, glow, ctx.flat);
  };

  if (style === "store") {
    name(back, 0, 3.72, 6);
    // Two long gondolas with an aisle either side and one between, shelves down both faces.
    [-3.1, 3.1].forEach((x, g) => {
      const l = new Frame(ctx, C.x + x, C.z - 0.9, YAW.west);
      const r = new Frame(ctx, C.x + x, C.z - 0.9, YAW.east);
      rack(l, -2.15, 0.05, g * 3, 0.42, 4.2);
      rack(r, 2.15, 0.05, g * 3 + 1, 0.42, 4.2);
      f.box(0.96, 0.16, 8.7, x, 0.08, -0.9, dark);
      f.solid(x - 0.48, x + 0.48, -5.25, 3.9);
      // The end of the run, facing the doors, and the sign that says what is down here.
      rack(new Frame(ctx, C.x + x, C.z + 3.45, YAW.south), 0, 0, g * 3 + 2, 0.4, 1.1);
      f.box(0.98, 1.95, 0.05, x, 0.98, -5.25, steel);
      f.wall(2.6, 0.62, x, 3.1, 1.6, sign(`AISLE ${g + 1}`, "#ffffff", `#${look.trim.toString(16).padStart(6, "0")}`, { sub: [def.shelves[g * 3]!.name, def.shelves[g * 3 + 1]!.name].join(" · ").toUpperCase(), w: 512, h: 122 }), ctx.flat);
    });
    // Fill the bare half of each run so there is no empty steel.
    [-3.1, 3.1].forEach((x, g) => {
      const l = new Frame(ctx, C.x + x, C.z - 0.9, YAW.west);
      const r = new Frame(ctx, C.x + x, C.z - 0.9, YAW.east);
      const keep = shelves.slice();
      const n = stops.length;
      rack(l, 2.15, 0.05, g * 3 + 1, 0.42, 4.2);
      rack(r, -2.15, 0.05, g * 3, 0.42, 4.2);
      shelves.splice(0, shelves.length, ...keep);
      stops.length = n;
    });
    // Cold drinks along the back in lit cases; candy by the register.
    for (let i = 0; i < 5; i++) {
      const x = -4.4 + i * 2.2;
      back.box(2.1, 2.5, 0.7, x, 1.25, 0.36, std(0xe8ecf0, 0.4));
      back.box(1.9, 2.1, 0.02, x, 1.25, 0.73, emissiveMat(ctx, 0xbfe4ff, 0.5, 0.7));
      for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) back.add(wareGeo(def.shelves[7]!.wares[(r + i) % 3]!), mat(def.shelves[7]!.wares[(r + i) % 3]!), x - 0.7 + k * 0.35, 0.4 + r * 0.66, 0.86);
      for (let r = 0; r < 3; r++) back.box(1.9, 0.03, 0.3, x, 0.39 + r * 0.66, 0.86, steel);
    }
    back.solid(-5.5, 5.5, 0, 1.05);
    shelves[7] = see(0, -HD + 2.1, 0, -HD);
    stops.push(shelves[7]);
    back.wall(3.4, 0.5, 0, 2.86, 0.75, sign("ICE COLD", "#ffffff", "#1f6ab0", { w: 512, h: 76 }), ctx.flat);
    const till0 = new Frame(ctx, C.x + 7.2, C.z + 6.2, YAW.west);
    counter(till0, 0, 0, 4.2);
    rack(new Frame(ctx, C.x + 4.6, C.z + 9.1, YAW.north), 0, 0, 6, 0.36, 1.5);
    f.solid(3.8, 5.4, 8.6, 9.2);
    // The pharmacy, the photo counter or the deli: a window down the left side.
    west.box(7, 1.05, 0.8, -1, 0.52, 1.1, trim);
    west.box(7.1, 0.06, 0.9, -1, 1.08, 1.1, MAT.black());
    west.wall(5.6, 0.7, -1, 3.4, 0.05, neon(ctx, "PHARMACY", look.neon, { w: 768, h: 96 }), ctx.flat);
    for (let i = 0; i < 26; i++) west.add(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10), std([0xf2f2f2, 0xc87a2a, 0x3a7ac8, 0x9a2a3a][i % 4]!, 0.4), -4.2 + (i % 13) * 0.53, 1.75 + Math.floor(i / 13) * 0.5, 0.2);
    for (const y of [1.62, 2.12]) west.box(7, 0.04, 0.3, -1, y, 0.18, steel);
    west.solid(-4.6, 2.6, 0, 1.6);
    stops.push(see(-HW + 2.4, 1, -HW, 1));
    exhibit(west, -7.6, 0);
    // More of everything down the right-hand wall, and bargain tables where you come in.
    const dir = Math.sign(east.wz(1, 0) - C.z);
    exhibit(east, dir * -9.6, 1);
    const seen = [shelves.slice(), stops.length] as const;
    [0, 3, 1, 4].forEach((i, k) => rack(east, dir * (-6.9 + k * 2.7), 0, i, 0.42, 2.6));
    shelves.splice(0, shelves.length, ...seen[0]);
    stops.length = seen[1];
    f.solid(HW - 0.5, HW, -8.3, 2.6);
    for (const [x, i] of [[-2.6, 2], [2.4, 5]] as const) {
      f.box(1.5, 0.75, 0.9, x, 0.38, 7, trim);
      f.box(1.56, 0.04, 0.96, x, 0.77, 7, MAT.white());
      f.solid(x - 0.75, x + 0.75, 6.55, 7.45);
      for (let k = 0; k < 10; k++) {
        const w = def.shelves[i]!.wares[k % 3]!;
        f.add(wareGeo(w), mat(w), x - 0.56 + (k % 5) * 0.28, 0.79, 6.82 + Math.floor(k / 5) * 0.32, ctx.solid, (k % 3) * 0.2 - 0.2);
      }
      f.wall(0.7, 0.42, x, 1.62, 7, sign("SALE", "#ffffff", "#d8262e", { w: 256, h: 154 }), ctx.flat);
      f.box(0.03, 0.75, 0.03, x, 1.12, 6.98, steel);
    }
    // Baskets by the door, and a weighing machine.
    for (let i = 0; i < 6; i++) f.box(0.5, 0.05, 0.36, -3, 0.1 + i * 0.09, HD - 1.4, std(0xd8262e, 0.5));
    f.box(0.5, 1.7, 0.4, -HW + 0.6, 0.85, HD - 1.4, std(0x8ad0c0, 0.4));
    f.add(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 20), MAT.white(), -HW + 0.6, 1.7, HD - 1.18, ctx.solid, 0, Math.PI / 2);
    tubes([-6.4, 0, 6.4], [-8, -4, 0, 4, 8]);
    lamp(C.x, 3, C.z - 5, 0xfff2de, 90, 22);
    lamp(C.x, 3, C.z + 5, 0xfff2de, 90, 22);
    lamp(C.x - 7, 3.4, C.z, 0xfff2de, 40, 14);
  } else if (style === "grocery") {
    const paint = std(def.paint ?? look.trim, 0.5);
    const css = `#${(def.paint ?? look.trim).toString(16).padStart(6, "0")}`;
    const trimCss = `#${look.trim.toString(16).padStart(6, "0")}`;
    /** Stock with no stop of its own: the rest of a long shelf. */
    const fill = (put: () => void) => {
      const keep = shelves.slice();
      const n = stops.length;
      put();
      shelves.splice(0, shelves.length, ...keep);
      stops.length = n;
    };
    /** Goods in a row, `n` of them, on a ledge. */
    const row = (fr: Frame, i: number, x0: number, x1: number, y: number, z: number, gap: number, tip = 0) => {
      const ws = def.shelves[i]!.wares;
      const n = Math.max(1, Math.floor((x1 - x0) / gap));
      for (let k = 0; k < n; k++) {
        const w = ws[Math.floor((k / n) * 3) % 3]!;
        fr.add(wareGeo(w), mat(w), x0 + (k + 0.5) * ((x1 - x0) / n), y, z, ctx.solid, ((k * 5) % 3) * 0.06 - 0.06, tip);
      }
    };
    const stand = (fr: Frame, i: number, x: number, z: number) => {
      shelves[i] = { x: fr.wx(x, z), z: fr.wz(x, z), fx: fr.wx(x, 0), fz: fr.wz(x, 0) };
      stops.push(shelves[i]!);
      for (const s of [-1.6, 1.6]) stops.push({ x: fr.wx(x + s, z), z: fr.wz(x + s, z), fx: fr.wx(x + s, 0), fz: fr.wz(x + s, 0) });
    };

    // Three long runs of shelves with four wide aisles, stocked down both sides, a sign over each.
    const AZ = -4;
    const runs = [-7.2, 0, 7.2];
    const faces = [[3, 5], [8, 9], [6, 7]] as const;
    runs.forEach((x, g) => {
      const l = new Frame(ctx, C.x + x, C.z + AZ, YAW.west);
      const r = new Frame(ctx, C.x + x, C.z + AZ, YAW.east);
      rack(l, 0, 0.05, faces[g]![0], 0.44, 4.2);
      rack(r, 0, 0.05, faces[g]![1], 0.44, 4.2);
      fill(() => {
        for (const s of [-4.25, 4.25]) {
          rack(l, s, 0.05, faces[g]![0], 0.44, 4.2);
          rack(r, s, 0.05, faces[g]![1], 0.44, 4.2);
        }
        rack(new Frame(ctx, C.x + x, C.z + AZ + 6.45, YAW.south), 0, 0, faces[(g + 1) % 3]![0], 0.42, 1.1);
      });
      for (const s of [-1, 1]) {
        const ex = x + s * 1.35;
        const ez = AZ + (g % 2 ? -3.6 : 3.6);
        stops.push(see(ex, ez, x, ez));
      }
      f.box(1, 0.16, 13, x, 0.08, AZ, dark);
      f.box(1, 1.95, 0.05, x, 0.98, AZ - 6.42, steel);
      f.solid(x - 0.5, x + 0.5, AZ - 6.45, AZ + 6.9);
      // Hung from the ceiling, read from both ends.
      const board0 = sign(`AISLE ${g + 1}`, "#ffffff", trimCss, { sub: faces[g]!.map((i) => def.shelves[i]!.name).join(" · ").toUpperCase(), w: 640, h: 150 });
      f.wall(3, 0.7, x, 3.4, AZ + 6.6, board0, ctx.flat);
      f.wall(3, 0.7, x, 3.4, AZ + 6.56, board0, ctx.flat, Math.PI);
      for (const s of [-1.2, 1.2]) f.box(0.02, H - 3.75, 0.02, x + s, (H + 3.75) / 2, AZ + 6.58, dark);
    });

    // Across the back: the dairy in lit coolers on one side, the butcher's case on the other.
    for (let i = 0; i < 6; i++) {
      const x = -14.6 + i * 2.4;
      back.box(2.35, 2.6, 0.9, x, 1.3, 0.46, std(0xe8ecf0, 0.4));
      back.box(2.15, 2.2, 0.02, x, 1.32, 0.92, emissiveMat(ctx, 0xcfeaff, 0.5, 0.7));
      for (let r = 0; r < 3; r++) {
        back.box(2.15, 0.03, 0.3, x, 0.4 + r * 0.7, 1.06, steel);
        row(back, 4, x - 1.05, x + 1.05, 0.42 + r * 0.7, 1.06, 0.36);
      }
    }
    back.solid(-15.9, -1.3, 0, 1.25);
    stand(back, 4, -8.6, 2.2);
    back.wall(5, 0.62, -8.6, 3.1, 0.95, sign("DAIRY", "#ffffff", trimCss, { w: 512, h: 64 }), ctx.flat);
    const glass = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.15, depthWrite: false });
    /** A counter with a glass case on it, lit, with somebody behind. */
    const serve = (fr: Frame, x: number, len: number, i: number, name0: string) => {
      const z = 2.5;
      fr.box(len, 0.62, 1.1, x, 0.31, z, trim);
      fr.box(len, 0.05, 1.1, x, 0.64, z, MAT.white());
      fr.box(len, 0.05, 0.6, x, 1.42, z - 0.24, steel);
      fr.wall(len, 0.8, x, 1.04, z + 0.54, glass, ctx.flat);
      row(fr, i, x - len / 2 + 0.15, x + len / 2 - 0.15, 0.68, z + 0.26, 0.4, -0.5);
      row(fr, i, x - len / 2 + 0.3, x + len / 2 - 0.3, 0.68, z - 0.12, 0.44, -0.3);
      fr.box(len - 0.2, 0.03, 0.08, x, 1.38, z + 0.1, glow, ctx.flat);
      fr.solid(x - len / 2, x + len / 2, z - 0.6, z + 0.6);
      stand(fr, i, x, z + 1.75);
      crew.push({ x: fr.wx(x + 0.9, z - 1.25), z: fr.wz(x + 0.9, z - 1.25), fx: fr.wx(x + 0.9, z + 2), fz: fr.wz(x + 0.9, z + 2) });
      fr.wall(len * 0.8, 0.72, x, 3.3, 0.06, neon(ctx, name0, look.neon, { w: 1024, h: 128, border: false }), ctx.flat);
      // White tile behind, and what is hanging up or cooling on the shelf.
      fr.wall(len, 2.3, x, 1.5, 0.05, checks("#ffffff", "#f2f5f6"), ctx.solid);
      fr.box(len - 1, 0.05, 0.34, x, 1.95, 0.24, steel);
      row(fr, i, x - len / 2 + 0.7, x + len / 2 - 0.7, 1.98, 0.24, 0.6);
    };
    serve(back, 7.6, 11.6, 2, def.shelves[2]!.name.toUpperCase());
    serve(west, -1.6, 9, 1, "BAKERY · DELICATESSEN");

    // Down the right-hand side: produce, in stepped bins under a striped awning.
    const PX = east.wz(1, 0) > C.z ? -1 : 1;
    const veg = [0x3a7a34, 0xd8402a, 0xffa03a, 0xf0d040, 0x6a2a6a, 0x8ac04a];
    for (let b = 0; b < 6; b++) {
      const x = (b - 2.5) * 2 + PX * 3;
      for (let s = 0; s < 2; s++) {
        east.box(1.9, 0.5 + s * 0.34, 0.75, x, (0.5 + s * 0.34) / 2, 1.45 - s * 0.75, oak);
        const m = std(veg[(b + s * 2) % 6]!, 0.6);
        for (let k = 0; k < 21; k++) {
          const ball = new THREE.SphereGeometry(0.105, 8, 6);
          east.add(ball, m, x - 0.78 + (k % 7) * 0.26, 0.58 + s * 0.34 + ((k * 3) % 4) * 0.02 + (Math.floor(k / 7) === 1 ? 0.06 : 0), 1.7 - s * 0.75 - Math.floor(k / 7) * 0.24);
        }
      }
      east.box(0.05, 0.02, 0.05, x, 0.5, 1.8, steel);
    }
    row(east, 0, PX * 3 - 5.8, PX * 3 + 5.8, 1.32, 0.24, 0.42);
    east.box(12, 0.05, 0.42, PX * 3, 1.3, 0.24, oak);
    const stripe = std(0xffffff, 0.8).clone();
    stripe.map = tex(256, 32, (g, w, h) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? "#ffffff" : "#2f7a3a";
        g.fillRect((i * w) / 16, 0, w / 16, h);
      }
    });
    east.add(new THREE.PlaneGeometry(12.4, 1.5), stripe, PX * 3, 2.75, 0.62, ctx.solid, 0, -0.95);
    east.solid(PX * 3 - 6, PX * 3 + 6, 0, 1.85);
    stand(east, 0, PX * 3, 2.75);
    east.wall(5, 0.7, PX * 3, 3.75, 0.06, neon(ctx, "FRESH PRODUCE", look.neon, { w: 768, h: 108, border: false }), ctx.flat);

    // The checkouts, between the aisles and the doors. Staffed lanes on the left of the way
    // through: a moving belt, somebody at the register, the bags at the end, and a lit number.
    const CZ = 8.4;
    const number = (n: string, x: number, z: number, on: boolean) => {
      f.box(0.06, 1.9, 0.06, x, 1.9, z, steel);
      f.box(0.6, 0.6, 0.2, x, 3, z, on ? emissiveMat(ctx, 0xffffff, 1, 1.1) : std(0x8a8e94, 0.6));
      const face = sign(n, on ? "#ffffff" : "#5a5e64", on ? css : "#a8acb2", { w: 128, h: 128 });
      for (const y of [0, Math.PI]) f.wall(0.56, 0.56, x, 3, z + (y ? -0.11 : 0.11), face, ctx.flat, y);
    };
    [-4.1, -7.7, -11.3].forEach((x, i) => {
      f.box(0.85, 0.86, 4, x, 0.43, CZ, trim);
      f.box(0.92, 0.05, 4.06, x, 0.88, CZ, steel);
      f.box(0.6, 0.03, 2, x, 0.915, CZ - 0.85, dark);
      f.box(0.4, 0.04, 0.4, x, 0.92, CZ + 0.45, emissiveMat(ctx, 0xff5a4a, 0.8, 1));
      f.box(0.44, 0.34, 0.12, x - 0.22, 1.24, CZ + 0.5, steel);
      f.wall(0.38, 0.27, x - 0.22, 1.25, CZ + 0.57, emissiveMat(ctx, 0x7affc0, 1, 1.2), ctx.flat);
      f.wall(0.38, 0.27, x - 0.22, 1.25, CZ + 0.43, emissiveMat(ctx, 0x7affc0, 1, 1.2), ctx.flat, Math.PI);
      // Somebody's groceries coming along the belt, and paper sacks at the end.
      if (i) for (let k = 0; k < 5; k++) {
        const w = def.shelves[(k + i * 2) % 6]!.wares[k % 3]!;
        f.add(wareGeo(w), mat(w), x + ((k % 2) - 0.5) * 0.26, 0.93, CZ - 1.7 + k * 0.32);
      }
      for (let k = 0; k < 2 + (i % 2); k++) f.box(0.26, 0.4, 0.2, x + (k - 0.7) * 0.28, 1.1, CZ + 1.6, std(0xc49a6a, 0.9));
      f.solid(x - 0.45, x + 0.45, CZ - 2.05, CZ + 2.05);
      number(String(i + 1), x, CZ - 1.9, true);
      // A little candy rack at the head of the lane, where the children are.
      f.box(0.8, 1.1, 0.3, x, 0.55, CZ - 2.35, paint);
      for (let r = 0; r < 2; r++) row(new Frame(ctx, C.x + x, C.z + CZ - 2.5, YAW.north), 6, -0.38, 0.38, 0.35 + r * 0.42, 0.06, 0.26);
      f.solid(x - 0.4, x + 0.4, CZ - 2.65, CZ - 2.1);
      const who: Look = see(x - 0.95, CZ + 0.45, x + 0.6, CZ + 0.45);
      const pay: Look = see(x + 1.05, CZ + 0.45, x, CZ + 0.45);
      if (i === 0) {
        keeper = { x: who.x, z: who.z };
        till = pay;
      } else {
        crew.push(who);
        lanes.push(pay);
        // Somebody waiting their turn.
        stops.push(see(x + 1.1, CZ - 0.9, x, CZ - 0.9));
      }
    });
    f.wall(7, 0.62, -7.7, 4.1, CZ, sign("CASHIERS", "#ffffff", css, { w: 768, h: 68 }), ctx.flat);
    f.wall(7, 0.62, -7.7, 4.1, CZ - 0.04, sign("CASHIERS", "#ffffff", css, { w: 768, h: 68 }), ctx.flat, Math.PI);

    // And on the right he can do it himself: two rows of machines, back to back, with a scanner
    // in the bed, a screen, somewhere to bag, and a light on a stick.
    [4.6, 8.2].forEach((x, i) => {
      for (const s of [-1, 1]) {
        const z = CZ + s * 1.25;
        const fr = new Frame(ctx, C.x + x, C.z + z, YAW.north);
        fr.box(1.5, 0.84, 0.62, 0, 0.42, 0, trim);
        fr.box(0.7, 0.05, 0.6, 0.36, 0.86, 0, MAT.black());
        fr.box(0.34, 0.02, 0.3, 0.36, 0.89, 0.04, emissiveMat(ctx, 0xff5a4a, 0.8, 1));
        fr.box(0.7, 0.03, 0.6, -0.38, 0.86, 0, steel);
        for (let k = 0; k < 2; k++) fr.box(0.24, 0.36, 0.18, -0.52 + k * 0.3, 1.05, -0.05, std(0xf4f4f0, 0.9));
        fr.box(0.1, 0.7, 0.08, 0.36, 1.2, -0.24, steel);
        fr.box(0.56, 0.42, 0.07, 0.36, 1.5, -0.16, MAT.black(), ctx.solid);
        fr.wall(0.5, 0.36, 0.36, 1.5, -0.12, sign("SCAN HERE", "#ffffff", css, { w: 256, h: 184, sub: "TOUCH TO START" }), ctx.flat);
        fr.box(0.03, 0.9, 0.03, 0.72, 1.7, -0.24, steel);
        fr.box(0.12, 0.2, 0.12, 0.72, 2.2, -0.24, emissiveMat(ctx, s > 0 && i ? 0xffc23a : 0x3aff7a, 1.1, 1.4));
        fr.solid(-0.76, 0.76, -0.32, 0.32);
        const p: Look = { x: fr.wx(0, 1), z: fr.wz(0, 1), fx: fr.wx(0, 0), fz: fr.wz(0, 0) };
        selfs.push(p);
        if (i) stops.push({ ...p, x: fr.wx(0.1, 0.85), z: fr.wz(0.1, 0.85) });
      }
    });
    crew.push(see(11.1, CZ + 0.9, 7, CZ));
    f.wall(7, 0.62, 6.4, 4.1, CZ, sign("SELF CHECKOUT", "#ffffff", css, { w: 768, h: 68 }), ctx.flat);
    f.wall(7, 0.62, 6.4, 4.1, CZ - 0.04, sign("SELF CHECKOUT", "#ffffff", css, { w: 768, h: 68 }), ctx.flat, Math.PI);
    for (const x of [-7.7, 6.4]) for (const s of [-3, 3]) f.box(0.02, H - 4.4, 0.02, x + s, (H + 4.4) / 2, CZ - 0.02, dark);

    // Baskets stacked by the doors on one side and carts nested on the other; more baskets at the aisles.
    const pile = (x: number, z: number, n: number) => {
      f.box(0.5, 0.12, 0.4, x, 0.06, z, dark);
      for (let i = 0; i < n; i++) f.add(basketGeo(), paint, x, 0.12 + i * 0.07, z, ctx.solid, 0, 0, 0);
      f.solid(x - 0.25, x + 0.25, z - 0.2, z + 0.2);
    };
    pile(3.2, HD - 4.2, 9);
    pile(4, HD - 4.2, 7);
    pile(3.6, 4, 6);
    carriers.push({ kind: "basket", ...at(3.6, HD - 5.2) }, { kind: "basket", ...at(3.6, 4.9) });
    const cart = cartGeo();
    for (const [x, n] of [[-4, 6], [-4.8, 5]] as const)
      for (let i = 0; i < n; i++) {
        f.add(cart.wire, MAT.chrome(), x, 0, HD - 1.8 - i * 0.32, ctx.solid, Math.PI);
        f.add(cart.paint, paint, x, 0, HD - 1.8 - i * 0.32, ctx.solid, Math.PI);
      }
    f.solid(-5.1, -3.7, HD - 3.9, HD - 1);
    carriers.push({ kind: "cart", ...at(-4.4, HD - 5) });

    // The store's own sign over the back, and again over the way in where he reads it going home.
    if (def.id === "seessels") {
      back.wall(BADGE * 2.1, 2.1, 0, 4.1, 0.9, new THREE.MeshBasicMaterial({ map: seesselsBadge(), alphaTest: 0.5, toneMapped: false }), ctx.flat);
      front.wall(BADGE * 1.9, 1.9, 0, 4.3, 0.1, new THREE.MeshBasicMaterial({ map: seesselsBadge(), alphaTest: 0.5, toneMapped: false }), ctx.flat);
    } else {
      const star = new THREE.MeshBasicMaterial({ map: bigStarSign(), alphaTest: 0.5, toneMapped: false });
      back.box(6.4, 1.7, 0.1, 0, 4.3, 0.1, trim);
      back.wall(STAR * 1.5, 1.5, 0, 4.3, 0.17, star, ctx.flat);
      front.box(6.4, 1.7, 0.1, 0, 4.3, 0.1, trim);
      front.wall(STAR * 1.5, 1.5, 0, 4.3, 0.17, star, ctx.flat);
    }
    // The stories, in the front corners.
    const nearFront = west.wz(1, 0) > C.z ? 1 : -1;
    exhibit(west, nearFront * 15, 0);
    exhibit(east, -nearFront * 15, 1);
    // Weekly specials stacked where you come in.
    for (const [x, i] of [[-1.7, 5], [1.7, 8]] as const) {
      f.box(1.3, 0.3, 0.9, x * 5.6, 0.15, HD - 4.6, paint);
      for (let r = 0; r < 3; r++) row(new Frame(ctx, C.x + x * 5.6, C.z + HD - 4.6, YAW.south), i, -0.6 + r * 0.14, 0.6 - r * 0.14, 0.3 + r * 0.3, 0, 0.27);
      f.solid(x * 5.6 - 0.65, x * 5.6 + 0.65, HD - 5.05, HD - 4.15);
      f.box(0.03, 1.2, 0.03, x * 5.6, 1.5, HD - 4.8, steel);
      f.wall(1, 0.55, x * 5.6, 2.1, HD - 4.78, sign("SPECIAL", "#ffffff", "#d8262e", { w: 256, h: 140 }), ctx.flat);
    }
    tubes([-10.8, -3.6, 3.6, 10.8], [-15, -10, -5, 0, 5, 10, 15]);
    lamp(C.x - 8, 4, C.z - 9, 0xfff6ea, 110, 26);
    lamp(C.x + 8, 4, C.z - 5, 0xfff6ea, 110, 26);
    lamp(C.x, 4, C.z + 10, 0xfff6ea, 130, 28);
  } else if (style === "diner") {
    name(back, -1.2, 3.55, 4);
    // The counter across the back, a case of what is fresh, stools with somebody on them.
    const cx = -1.2;
    const cz = -HD + 3;
    f.box(10, 0.98, 0.8, cx, 0.49, cz, trim);
    f.box(10.2, 0.07, 0.95, cx, 1.02, cz, MAT.chrome());
    f.solid(cx - 5, cx + 5, cz - 0.45, cz + 0.45);
    keeper = at(cx + 1.2, cz - 1.05);
    till = see(cx + 4, cz + 1.35, cx + 4, cz);
    f.box(0.42, 0.3, 0.4, cx + 4, 1.2, cz, steel);
    def.shelves.slice(0, 3).forEach((s, i) => {
      const x = cx - 3.4 + i * 2.5;
      f.box(2.1, 0.5, 0.5, x, 1.32, cz - 0.05, new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.16, depthWrite: false }), ctx.flat);
      s.wares.forEach((w, k) => {
        // Donuts lie on the shelf looking like donuts: dough, and whatever is on top of it.
        if (w.donuts?.length === 1) {
          const d = w.donuts[0]!;
          for (let q = 0; q < 4; q++) {
            const dx = x + (k - 1) * 0.68 + (q % 2) * 0.27 - 0.13;
            const dz = cz + 0.1 - Math.floor(q / 2) * 0.24;
            f.add((d.whole ? new THREE.SphereGeometry(0.115, 16, 10).scale(1, 0.5, 1) : new THREE.TorusGeometry(0.08, 0.043, 10, 20).rotateX(Math.PI / 2)), std(new THREE.Color(d.dough).getHex(), 0.7), dx, 1.1, dz);
            f.add((d.whole ? new THREE.SphereGeometry(0.1, 16, 8).scale(1, 0.5, 1) : new THREE.TorusGeometry(0.08, 0.036, 8, 20).rotateX(Math.PI / 2)), std(new THREE.Color(d.icing).getHex(), 0.3), dx, 1.118, dz);
          }
          return;
        }
        for (let q = 0; q < 2; q++) f.add(wareGeo(w), mat(w), x + (k - 1) * 0.68 + q * 0.3 - 0.15, 1.07, cz + 0.05 - q * 0.02, ctx.solid, 0, w.form === "flat" ? -0.35 : 0);
      });
      shelves[i] = see(x, cz + 1.35, x, cz);
    });
    for (let i = 0; i < 6; i++) {
      const x = cx - 4.6 + i * 1.66;
      f.add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 18), trim, x, 0.66, cz + 0.85);
      f.add(new THREE.CylinderGeometry(0.04, 0.12, 0.62, 10), MAT.chrome(), x, 0.31, cz + 0.85);
    }
    back.box(9, 0.8, 0.4, cx, 1.6, 0.2, steel);
    for (let i = 0; i < 9; i++) back.add(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 12), std([0xf4f0e4, look.trim][i % 2]!, 0.4), cx - 4 + i, 2.1, 0.2);
    // The board over the pass, with the prices on it.
    const menu = def.shelves.flatMap((s) => s.wares);
    back.wall(7.4, 0.82, cx, 2.76, 0.3, new THREE.MeshBasicMaterial({ toneMapped: false, color: 0xe0dcd0, map: tex(1152, 128, (g, w, h) => {
      g.fillStyle = "#16130f";
      g.fillRect(0, 0, w, h);
      g.font = "800 22px ui-sans-serif, system-ui, sans-serif";
      g.textBaseline = "middle";
      menu.forEach((m, i) => {
        const x = 24 + Math.floor(i / 3) * 380;
        g.fillStyle = "#fff2d0";
        g.fillText(m.name, x, 26 + (i % 3) * 38, 270);
        g.fillStyle = "#ffd23a";
        g.fillText(`$${m.price}`, x + 296, 26 + (i % 3) * 38);
      });
    }, { repeat: false }) }), ctx.flat);
    // Booths down the right and along the window.
    const booth = (fr: Frame, x: number, z: number) => {
      fr.box(1.3, 0.06, 0.8, x, 0.76, z, MAT.white());
      fr.box(0.1, 0.74, 0.1, x, 0.37, z, MAT.chrome());
      for (const s of [-1, 1]) {
        fr.box(1.3, 0.44, 0.5, x, 0.24, z + s * 0.78, trim);
        fr.box(1.3, 0.85, 0.14, x, 0.72, z + s * 1.08, trim);
      }
      fr.solid(x - 0.68, x + 0.68, z - 1.15, z + 1.15);
      for (let i = 0; i < 3; i++) fr.add(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), std([0xc8202a, 0xf2c22a, 0xf4f4f4][i]!, 0.4), x + 0.45, 0.86, z - 0.1 + i * 0.1);
    };
    for (const z of [-2.6, 0.4, 3.4]) booth(f, HW - 0.8, z);
    for (const z of [0.4, 3.4]) booth(f, -HW + 0.8, z);
    for (const z of [-2.6, 0.4, 3.4]) seats.push(see(HW - 1.75, z, HW - 0.8, z));
    seats.push(see(-HW + 1.75, 3.4, -HW + 0.8, 3.4));
    extras.push({ id: "chair", label: "Slide into the booth", r: 1.1, ...at(-HW + 1.9, 0.4) });
    // The jukebox.
    f.box(0.9, 1.5, 0.55, -HW + 0.75, 0.75, -2.6, std(0x5a2418, 0.4));
    f.add(new THREE.CylinderGeometry(0.45, 0.45, 0.55, 24, 1, false, Math.PI / 2, Math.PI), emissiveMat(ctx, 0xff8a3a, 1.4, 1.8), -HW + 0.75, 1.5, -2.6, ctx.solid, 0, Math.PI / 2, 0);
    f.box(0.7, 0.5, 0.02, -HW + 0.75, 1.1, -2.31, emissiveMat(ctx, 0x6ae0ff, 1.2, 1.6));
    f.solid(-HW, -HW + 1.25, -2.95, -2.25);
    extras.push({ id: "jukebox", label: "Put a song on the jukebox", r: 1.3, ...at(-HW + 1.3, -1.3) });
    exhibit(east, 5.9, 0, 2);
    exhibit(west, -1, 1, 2);
    exhibit(west, 2.2, 2, 2);
    for (const [x, z] of [[-5, 1], [0, 1], [5, 1], [-3, -4], [2, -4]] as const) {
      f.add(new THREE.ConeGeometry(0.34, 0.3, 20, 1, true), trim, x, 3.1, z);
      f.add(new THREE.SphereGeometry(0.1, 10, 8), glow, x, 3, z, ctx.flat);
      f.box(0.02, H - 3.2, 0.02, x, (H + 3.2) / 2, z, dark);
    }
    stops.push(see(3.2, cz + 1.5, 3.2, cz), see(1.5, 5, 1.5, 9));
    lamp(C.x, 3.3, C.z - 4, 0xffe4bc, 70, 16);
    lamp(C.x, 3.3, C.z + 3, 0xffe4bc, 80, 18);
    lamp(C.x - 6, 2.6, C.z - 2, 0xff9a5a, 14, 8);
  } else if (style === "lanes") {
    // Lanes across the back two thirds; the desk, the shoes and the snack bar up front.
    const maple = planks("#d8a860", "#cf9c52");
    const foul = 3;
    const pit = -HD + 1.4;
    back.box(W, 1.4, 0.3, 0, 2.9, 1.7, dark);
    back.wall(W - 1, 1.2, 0, 2.9, 1.86, sign(def.name.toUpperCase(), look.neon, `#${look.trim.toString(16).padStart(6, "0")}`, { w: 1536, h: 92 }), ctx.flat);
    const n = 9;
    const pins: THREE.Object3D[] = [];
    const pinMat = std(0xf8f4ec, 0.3);
    const pinGeo = new THREE.LatheGeometry([[0, 0], [0.03, 0], [0.06, 0.12], [0.045, 0.24], [0.022, 0.3], [0.034, 0.36], [0, 0.395]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 2.3;
      f.box(1.2, 0.08, foul - pit, x, 0.05, (foul + pit) / 2, maple);
      for (const s of [-1, 1]) f.box(0.24, 0.03, foul - pit, x + s * 0.76, 0.03, (foul + pit) / 2, dark);
      f.box(0.12, 0.2, foul - pit, x + 1.15, 0.1, (foul + pit) / 2, trim);
      for (let r = 0; r < 4; r++)
        for (let k = 0; k <= r; k++) {
          const px = x + (k - r / 2) * 0.27;
          const pz = pit + 1.4 - r * 0.24;
          if (i === 4) {
            const m = new THREE.Mesh(pinGeo, pinMat);
            m.position.set(C.x + px, 0.09, C.z + pz);
            group.add(m);
            pins.push(m);
          } else f.add(pinGeo, pinMat, px, 0.09, pz);
        }
      f.box(0.8, 0.5, 0.5, x + 1.15, 0.3, foul + 1.2, trim);
      for (let k = 0; k < 3; k++) f.add(new THREE.SphereGeometry(0.13, 14, 10), std([0x2a4ad0, 0xc8262e, 0x2a2a30, 0x2a8a4a][(i + k) % 4]!, 0.15), x + 0.9 + k * 0.26, 0.66, foul + 1.2);
      if (i !== 4) f.solid(x + 0.75, x + 1.55, foul + 0.9, foul + 1.5);
    }
    f.solid(-HW, HW, -HD, foul - 0.6);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), std(0x39c42a, 0.12));
    ball.visible = false;
    group.add(ball);
    lane = { x: C.x, from: C.z + foul, pins, pinZ: C.z + pit + 1.4, ball };
    extras.push({ id: "roll", label: "Roll one down lane five", r: 1.5, ...at(0, foul + 0.7) });
    counter(new Frame(ctx, C.x + 7, C.z + 11.5, YAW.north), 0, 0, 5);
    // The shoes, in their holes behind the desk.
    front.box(5, 2.2, 0.4, -7, 1.9, 0.22, oak);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 12; k++) front.box(0.2, 0.12, 0.3, -9.2 + k * 0.4, 1.05 + r * 0.42, 0.4, std([0xc8262e, 0xf0e6d0, 0x2a5a9a][(r + k) % 3]!, 0.6));
    const bar = new Frame(ctx, C.x - 7, C.z + 11.5, YAW.north);
    bar.box(5, 1, 0.8, 0, 0.5, 0, trim);
    bar.solid(-2.5, 2.5, -0.4, 0.4);
    rack(bar, -1.2, -0.3, 0, 0.6, 2.1, false);
    rack(bar, 1.3, -0.3, 1, 0.6, 2.1, false);
    front.wall(4.6, 0.7, 7, 2.9, 0.06, neon(ctx, "SNACK BAR", look.neon, { w: 768, h: 116 }), ctx.flat);
    exhibit(west, -8, 0);
    for (const x of [-7, -2.6, 2.6, 7]) {
      f.box(1.8, 0.4, 0.5, x, 0.3, 6.6, trim);
      f.box(1.8, 0.5, 0.1, x, 0.7, 6.85, trim);
      f.solid(x - 0.9, x + 0.9, 6.35, 6.9);
      stops.push(see(x, 5.6, x, -HD));
    }
    tubes([-7, 0, 7], [7, 11, 14]);
    lamp(C.x, 4.2, C.z + 9, 0xffe8c8, 110, 22);
    lamp(C.x, 3.6, C.z - 4, 0xfff0d8, 60, 20);
    lamp(C.x, 1.9, C.z - HD + 3, 0xffffff, 50, 14);
  } else if (style === "hall") {
    // An atrium: floors stacked round a well, and the red stair winding up the middle of it.
    name(back, 0, 10.8, 9);
    const con = std(0xb0a898, 0.9);
    const red = new THREE.MeshStandardMaterial({ color: 0xd0202a, roughness: 0.35, side: THREE.DoubleSide });
    for (const y of [4, 8]) {
      for (const s of [-1, 1]) {
        f.box(5, 0.4, D, s * (HW - 2.5), y, 0, con);
        f.box(0.06, 0.06, D, s * (HW - 5), y + 1.2, 0, dark);
        for (let z = -HD + 1; z < HD; z += 1.6) f.box(0.04, 1, 0.04, s * (HW - 5), y + 0.7, z, dark);
        const w = s < 0 ? west : east;
        for (let k = -3; k <= 3; k++) w.wall(2.2, 2.4, k * 3.6, y + 1.7, 0.04, k % 2 ? day : emissiveMat(ctx, 0xffc890, 0.8, 1.1), ctx.flat);
      }
      f.box(W, 0.4, 5, 0, y, -HD + 2.5, con);
      f.box(W - 10, 0.06, 0.06, 0, y + 1.2, -HD + 5, dark);
    }
    for (const x of [-HW + 5, HW - 5]) for (const z of [-HD + 5, 0, HD - 5]) {
      f.add(new THREE.CylinderGeometry(0.42, 0.5, H, 14), con, x, H / 2, z);
      f.solid(x - 0.45, x + 0.45, z - 0.45, z + 0.45);
    }
    const turns = 2.5;
    const steps = 60;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * turns * Math.PI * 2;
      const y = (i / steps) * 10;
      f.add(new THREE.BoxGeometry(1.5, 0.14, 0.72), MAT.white(), Math.cos(a) * 2, y + 0.1, Math.sin(a) * 2 - 1, ctx.solid, -a);
      f.add(new THREE.BoxGeometry(0.05, 1.1, 0.78), red, Math.cos(a) * 2.8, y + 0.5, Math.sin(a) * 2.8 - 1, ctx.solid, -a);
      if (i > 3) f.add(new THREE.BoxGeometry(0.05, 0.9, 0.36), red, Math.cos(a) * 1.25, y + 0.5, Math.sin(a) * 1.25 - 1, ctx.solid, -a);
    }
    f.solid(-2.9, 2.9, -3.9, 1.9);
    extras.push({ id: "stair", label: "Look up the red stair", r: 1.6, ...at(3.9, 0.6) });
    counter(new Frame(ctx, C.x - HW + 1.6, C.z + 4, YAW.east), 0, 0, 4);
    rack(new Frame(ctx, C.x - HW, C.z, YAW.east), 1, 0, 0, 0.42, 2.6);
    rack(new Frame(ctx, C.x + HW, C.z, YAW.west), 2, 0, 1, 0.42, 2.6);
    f.box(0.1, 0.1, 0.1, 0, 0, 0, dark);
    exhibit(west, 5, 0);
    exhibit(back, 0, 1);
    exhibit(east, 6, 2);
    // Tables out on the floor.
    for (const [x, z] of [[5, 6], [6.2, -6.4], [-5.6, -7]] as const) {
      f.add(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 20), oak, x, 0.75, z);
      f.add(new THREE.CylinderGeometry(0.04, 0.24, 0.74, 10), dark, x, 0.37, z);
      f.solid(x - 0.4, x + 0.4, z - 0.4, z + 0.4);
      seats.push(see(x + 0.95, z, x, z));
    }
    stops.push(see(4.6, -1, 0, -1), see(-4.6, 2, 0, -1), see(0, 6, 0, -1));
    lamp(C.x, 11, C.z - 1, 0xf4f8ff, 220, 26);
    lamp(C.x - 8, 3.2, C.z + 3, 0xffe0b8, 60, 16);
    lamp(C.x + 8, 3.2, C.z + 1, 0xffe0b8, 60, 16);
  } else if (style === "church") {
    // Pews either side of the aisle, the pulpit and the pipes, and the colour coming through the glass.
    const oakD = std(0x4a2c18, 0.5);
    const red = std(0x7a1822, 0.95);
    f.flat(2, D - 6, 0, 0.012, 2, red, ctx.ground);
    for (let i = 0; i < 9; i++) {
      const z = -5.6 + i * 1.75;
      for (const s of [-1, 1]) {
        f.box(5.6, 0.08, 0.5, s * 4.2, 0.46, z, oakD);
        f.box(5.6, 1.06, 0.07, s * 4.2, 0.55, z + 0.3, oakD);
        f.box(5.6, 0.44, 0.06, s * 4.2, 0.22, z - 0.2, oakD);
        for (const e of [1.4, 7]) f.box(0.08, 0.95, 0.62, s * e, 0.48, z + 0.05, oakD);
        f.box(5.6, 0.07, 0.42, s * 4.2, 0.53, z, red);
        if ((i * 3 + (s > 0 ? 1 : 0)) % 4 === 0) seats.push(see(s * (2.4 + (i % 3) * 1.4), z, 0, -HD));
      }
    }
    for (const s of [-1, 1]) f.solid(s < 0 ? -7.1 : 1.35, s < 0 ? -1.35 : 7.1, -6, 8.8);
    extras.push({ id: "pew", label: "Sit down in a pew", r: 1.1, ...at(0, 1.4) });
    f.box(12, 0.4, 5.4, 0, 0.2, -HD + 2.7, oak);
    f.solid(-6, -1, -HD, -HD + 5.4);
    f.solid(1, 6, -HD, -HD + 5.4);
    f.solid(-1, 1, -HD, -HD + 3.4);
    f.box(1.2, 1.15, 0.6, 0, 0.98, -HD + 4.1, oakD);
    f.box(1.3, 0.06, 0.5, 0, 1.58, -HD + 4.1, red, ctx.solid);
    extras.push({ id: "pulpit", label: "Stand at the pulpit", r: 1.3, ...at(0, -HD + 6.2) });
    for (let i = 0; i < 21; i++) {
      const h = 2.4 + Math.abs(i - 10) * 0.2;
      back.add(new THREE.CylinderGeometry(0.13, 0.13, h, 12), MAT.gold(), (i - 10) * 0.34, 3 + h / 2, 0.4);
    }
    back.box(7.6, 0.5, 0.7, 0, 2.8, 0.4, oakD);
    f.box(1.7, 1, 0.7, 7.4, 0.5, -HD + 4, oakD);
    f.box(1.5, 0.06, 0.3, 7.4, 0.86, -HD + 4.45, MAT.white());
    f.solid(6.5, 8.4, -HD + 3.5, -HD + 4.4);
    extras.push({ id: "organ", label: "Play the organ", r: 1.2, ...at(7.4, -HD + 5.3) });
    // Three rows of singers' chairs.
    for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) if (k < 3 || k > 4) f.box(0.5, 0.8, 0.5, (k - 3.5) * 1.3, 0.8 + r * 0.2, -HD + 2 - r * 0.8, red);
    for (const fr of [west, east]) for (let i = 0; i < 5; i++) {
      const x = -10.4 + i * 5.2;
      fr.box(1.9, 4.9, 0.1, x, 5.1, 0.04, oakD);
      fr.wall(1.66, 4.6, x, 5.1, 0.11, stained(i * 2 + (fr === west ? 0 : 3)), ctx.flat);
    }
    front.wall(2.6, 5, 0, 6.6, 0.06, stained(4), ctx.flat);
    for (let i = 0; i < 6; i++) {
      const z = -HD + 4 + i * 5;
      for (const s of [-1, 1]) f.add(new THREE.BoxGeometry(HW * 1.15, 0.26, 0.3), oakD, s * HW * 0.5, H - 1.3, z, ctx.solid, 0, 0, s * -0.42);
      if (i % 2) {
        f.add(new THREE.TorusGeometry(0.8, 0.05, 8, 24), MAT.gold(), 0, 6, z, ctx.solid, 0, Math.PI / 2);
        for (let k = 0; k < 8; k++) f.add(new THREE.SphereGeometry(0.08, 8, 6), glow, Math.cos(k * 0.785) * 0.8, 6.12, z + Math.sin(k * 0.785) * 0.8, ctx.flat);
        f.box(0.03, 3, 0.03, 0, 7.6, z, dark);
      }
    }
    [0, 1].forEach((i) => exhibit(west, i ? -12.4 : 10.4 - 0.2, i, 1.75));
    [2, 3].forEach((i) => exhibit(east, i === 2 ? -9.4 : 6.8, i, 1.75));
    counter(new Frame(ctx, C.x - 5.4, C.z + 13.2, YAW.north), 0, 0, 2.4);
    rack(new Frame(ctx, C.x + 5.2, C.z + 13.2, YAW.north), 0, -0.3, 0, 0.6, 2.6, false);
    f.box(3, 0.9, 0.8, 5.2, 0.45, 13.2, oakD);
    f.solid(3.7, 6.7, 12.8, 13.6);
    if (def.id === "clayborn")
      for (let i = 0; i < 7; i++) {
        f.box(0.05, 1.6, 0.05, 8.3, 0.9, 1 + i * 0.75, oak);
        f.wall(0.66, 0.9, 8.24, 1.75, 1 + i * 0.75, sign("I AM A MAN", "#111111", "#fafafa", { w: 192, h: 262 }), ctx.flat, -Math.PI / 2);
      }
    lamp(C.x, 6, C.z + 4, 0xffdca8, 150, 26);
    lamp(C.x, 5, C.z - 9, 0xffe4b8, 120, 20);
    lamp(C.x - 6, 4, C.z - 2, 0xc8a0ff, 24, 14);
  } else if (style === "museum") {
    // A path between freestanding walls, dim, with the light on what there is to read.
    name(front, 0, 3.9, 7.4);
    const slab = std(0x2f3338, 0.8);
    [[-4.6, 5, 0], [4.6, 1.4, 1], [-4.6, -4, 2]].forEach(([x, z, i]) => {
      f.box(8, 3.4, 0.3, x!, 1.7, z!, slab);
      f.solid(x! - 4, x! + 4, z! - 0.16, z! + 0.16);
      partitions.push({ minX: C.x + x! - 4, maxX: C.x + x! + 4, minZ: C.z + z! - 0.16, maxZ: C.z + z! + 0.16 });
      const a = new Frame(ctx, C.x + x!, C.z + z! + 0.15, YAW.south);
      const b = new Frame(ctx, C.x + x!, C.z + z! - 0.15, YAW.north);
      exhibit(a, -1.6, i! * 2);
      exhibit(b, 1.4, i! * 2 + 1);
    });
    // The bus, the counter with its stools, the placards, and the room behind glass.
    const bus = std(0x2f7a4a, 0.4);
    f.box(2.5, 2.2, 6, 8.4, 1.5, -5.6, bus);
    f.box(2.54, 0.7, 5.6, 8.4, 2, -5.6, std(0x1a2228, 0.1));
    f.box(2.56, 0.16, 6.02, 8.4, 1.35, -5.6, std(0xf0ead0, 0.5));
    f.box(2.5, 0.2, 6, 8.4, 2.7, -5.6, std(0xf0ead0, 0.5));
    for (const z of [-7.6, -3.6]) f.add(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 20), dark, 8.4, 0.5, z, ctx.solid, 0, 0, Math.PI / 2);
    f.solid(7.1, 9.7, -8.7, -2.5);
    west.box(5.4, 1, 0.7, 8.4, 0.5, 0.9, std(0xe8e0d0, 0.4));
    west.box(5.5, 0.06, 0.8, 8.4, 1.03, 0.9, MAT.chrome());
    for (let k = 0; k < 5; k++) {
      west.add(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 16), std(0xb82a2a, 0.5), 6.3 + k * 1.05, 0.64, 1.75);
      west.add(new THREE.CylinderGeometry(0.04, 0.12, 0.6, 8), MAT.chrome(), 6.3 + k * 1.05, 0.3, 1.75);
    }
    west.solid(5.7, 11.1, 0, 2);
    for (let i = 0; i < 9; i++) {
      f.box(0.05, 1.5, 0.05, -1.6 + i * 0.95, 0.9, -8 - (i % 3) * 0.7, oak);
      f.wall(0.66, 0.9, -1.6 + i * 0.95, 1.85, -7.96 - (i % 3) * 0.7, sign("I AM A MAN", "#111111", "#fafafa", { w: 192, h: 262 }), ctx.flat);
    }
    f.solid(-2.2, 6.6, -9.8, -7.7);
    back.box(6, 3, 0.1, 0, 1.6, 0.05, std(0xc8d8c8, 0.9));
    back.box(1.9, 0.5, 1.3, -1.4, 0.4, 0.9, std(0xe8d8b0, 0.9));
    back.box(1.9, 0.5, 1.3, 1.4, 0.4, 0.9, std(0xe8d8b0, 0.9));
    back.box(0.5, 0.5, 0.5, 0, 0.3, 0.5, oak);
    back.add(new THREE.TorusGeometry(0.5, 0.13, 10, 28), std(0xc8262e, 0.8), 0, 2.2, 0.2);
    back.add(new THREE.TorusGeometry(0.5, 0.06, 8, 28), MAT.white(), 0, 2.2, 0.3);
    back.box(6, 2.8, 0.03, 0, 1.5, 2.1, new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.1, depthWrite: false }), ctx.flat);
    back.solid(-3, 3, 0, 2.2);
    exhibit(back, 6.4, 6);
    exhibit(west, 3.2, 7);
    exhibit(west, -2.4, 8);
    exhibit(west, -8, 9);
    counter(new Frame(ctx, C.x + 8.6, C.z + 8, YAW.west), 0, 0, 3);
    rack(new Frame(ctx, C.x + HW, C.z + 4.4, YAW.west), 0, 0, 0, 0.42, 2.2);
    for (const x of [-7, 0, 7]) for (const z of [-9, -2, 4, 10]) f.add(new THREE.CylinderGeometry(0.12, 0.16, 0.2, 12), glow, x, H - 0.1, z, ctx.flat);
    lamp(C.x, 3, C.z + 7, 0xfff0dc, 90, 20);
    lamp(C.x, 3, C.z - 2, 0xfff0dc, 80, 18);
    lamp(C.x, 3.8, C.z - 10, 0xffe8cc, 60, 14);
  } else if (style === "studio") {
    // The floor, the band's gear on it, and the glass with the desk behind it.
    name(back, 0, 3.6, 5);
    const tile = new THREE.MeshStandardMaterial({ roughness: 0.95, map: tex(128, 128, (g) => {
      g.fillStyle = "#e6dfcc";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "rgba(60,50,40,0.5)";
      for (let x = 8; x < 128; x += 16) for (let y = 8; y < 128; y += 16) g.fillRect(x, y, 3, 3);
      g.strokeStyle = "rgba(0,0,0,0.2)";
      g.strokeRect(0, 0, 128, 128);
    }) });
    f.add(new THREE.PlaneGeometry(W - 0.4, D - 0.4).rotateX(Math.PI / 2), tile, 0, H - 0.03, 0);
    back.box(6, 1.5, 0.08, 0, 1.9, 0.05, trim);
    back.wall(5.6, 1.2, 0, 1.9, 0.1, emissiveMat(ctx, 0x4a6a6a, 0.7, 0.9), ctx.flat);
    back.box(4.6, 0.5, 0.4, 0, 1.2, 0.3, dark);
    for (let i = 0; i < 40; i++) back.box(0.05, 0.03, 0.05, -2 + (i % 20) * 0.21, 1.47, 0.24 + Math.floor(i / 20) * 0.1, std([0xd8262e, 0xf0e0c0, 0x2a8a4a][i % 3]!, 0.4));
    // Drums.
    const shell2 = std(look.trim, 0.3);
    const skin = std(0xf4efe2, 0.6);
    const drum = (x: number, y: number, z: number, r: number, h: number, tilt = 0) => {
      f.add(new THREE.CylinderGeometry(r, r, h, 24), shell2, x, y, z, ctx.solid, 0, tilt);
      f.add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, h * 0.06 + 0.01, 24), skin, x, y + (tilt ? 0 : h / 2), z + (tilt ? h / 2 : 0), ctx.solid, 0, tilt);
    };
    const [dx, dz] = [-4.2, -5];
    drum(dx, 0.32, dz, 0.32, 0.45, Math.PI / 2);
    drum(dx - 0.75, 0.6, dz - 0.3, 0.24, 0.35);
    drum(dx + 0.6, 0.66, dz + 0.1, 0.19, 0.16);
    drum(dx, 0.92, dz, 0.18, 0.2);
    for (const s of [-1, 1]) {
      f.add(new THREE.CylinderGeometry(0.3, 0.3, 0.012, 24), MAT.gold(), dx + s * 0.85, 1.25, dz + 0.1, ctx.solid, 0, 0.14);
      f.add(new THREE.CylinderGeometry(0.015, 0.015, 1.25, 6), steel, dx + s * 0.85, 0.62, dz + 0.1);
    }
    f.solid(dx - 1.1, dx + 1.1, dz - 0.7, dz + 0.5);
    extras.push({ id: "drums", label: "Hit the drums", r: 1.2, ...at(dx, dz + 1.35) });
    // A piano against the wall, or an organ.
    f.box(1.7, 1.3, 0.65, 4.6, 0.65, -5.8, dark);
    f.box(1.6, 0.06, 0.3, 4.6, 0.76, -5.35, MAT.white());
    for (let i = 0; i < 14; i++) f.box(0.05, 0.05, 0.18, 3.95 + i * 0.1, 0.8, -5.4, MAT.black());
    f.solid(3.7, 5.5, -6.2, -5.1);
    extras.push({ id: "keys", label: "Play the piano", r: 1.2, ...at(4.6, -4.2) });
    // Amps, a guitar or two on stands, and the microphone everybody comes to stand at.
    for (const [x, z] of [[-6.2, -1.6], [6.2, -2]] as const) {
      f.box(0.5, 0.75, 0.8, x, 0.38, z, std(0x4a3420, 0.9));
      f.solid(x - 0.3, x + 0.3, z - 0.45, z + 0.45);
    }
    for (const [x, c] of [[-6, 0xc84a1a], [-6, 0x2a2a30]] as const) {
      const z = c === 0x2a2a30 ? 0.4 : -0.4;
      f.add(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18), std(c, 0.25), x, 0.5, z, ctx.solid, 0.5, Math.PI / 2);
      f.add(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 18), std(c, 0.25), x, 0.75, z, ctx.solid, 0.5, Math.PI / 2);
      f.box(0.06, 0.8, 0.04, x, 1.2, z, oak);
    }
    f.add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 8), MAT.chrome(), 0, 0.75, -2.4);
    f.add(new THREE.CylinderGeometry(0.18, 0.2, 0.03, 18), dark, 0, 0.02, -2.4);
    f.box(0.13, 0.22, 0.09, 0, 1.58, -2.4, MAT.chrome());
    for (const r of [0.6, -0.6]) f.add(new THREE.BoxGeometry(0.5, 0.012, 0.07), std(0xf0f0f0, 0.8), 0, 0.012, -1.5, ctx.solid, r + 0.2);
    f.solid(-0.12, 0.12, -2.5, -2.3);
    extras.push({ id: "mic", label: "Stand on the X and sing", r: 1.1, ...at(0, -1.5) });
    counter(new Frame(ctx, C.x + 4.2, C.z + 5.8, YAW.west), 0, 0, 3);
    rack(west, -4.4, 0, 0, 0.42, 2.4);
    if (def.shelves[1]) rack(west, -7.2, 0, 1, 0.42, 2.2);
    exhibit(west, 3.6, 0);
    exhibit(east, -0.4, 1);
    exhibit(east, -2.9 + 5.2, 2);
    exhibit(front, 4.6, 3);
    stops.push(see(2, 1.5, 0, -HD));
    for (const [x, z] of [[-3.5, -4], [3.5, -4], [-3.5, 3], [3.5, 3]] as const) f.box(1.2, 0.05, 0.5, x, H - 0.08, z, glow, ctx.flat);
    lamp(C.x, 2.9, C.z - 3, 0xffe0b0, 80, 16);
    lamp(C.x, 2.9, C.z + 4, 0xffe8cc, 70, 16);
    lamp(C.x, 1.9, C.z - HD + 1.4, 0x8ad0d0, 14, 7);
  } else if (style === "hotel") {
    // The lobby: a stone fountain with the residents in it, a gallery all round, painted beams.
    name(back, 0, 5.9, 6.4);
    const stone = std(0xd8ccb4, 0.4);
    f.add(new THREE.CylinderGeometry(2.1, 2.3, 0.62, 32), stone, 0, 0.31, -1.6);
    const water = new THREE.MeshStandardMaterial({ color: 0x3a8aa4, roughness: 0.05, metalness: 0.3, emissive: 0x1a5a70, emissiveIntensity: 0.35 });
    f.add(new THREE.CylinderGeometry(1.92, 1.92, 0.04, 32), water, 0, 0.62, -1.6);
    f.add(new THREE.CylinderGeometry(0.2, 0.34, 1.1, 14), stone, 0, 1.1, -1.6);
    f.add(new THREE.CylinderGeometry(0.8, 0.25, 0.26, 24), stone, 0, 1.7, -1.6);
    f.add(new THREE.SphereGeometry(0.5, 18, 12), std(0x4a8a3a, 0.9), 0, 2.1, -1.6);
    for (let i = 0; i < 26; i++) f.add(new THREE.SphereGeometry(0.1, 8, 6), std([0xf06a8a, 0xffffff, 0xffd23a][i % 3]!, 0.8), Math.cos(i * 2.4) * 0.45, 2.1 + ((i * 7) % 9) * 0.05, -1.6 + Math.sin(i * 2.4) * 0.45);
    f.solid(-2.2, 2.2, -3.8, 0.6);
    const ducks: THREE.Group[] = [];
    for (let i = 0; i < 5; i++) {
      const d = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(geo, std(c, 0.7));
        m.position.set(x, y, z);
        d.add(m);
      };
      add(new THREE.SphereGeometry(0.15, 14, 10).scale(0.8, 0.7, 1.35), i ? 0x9a7a54 : 0xb8b4aa, 0, 0.08, 0);
      add(new THREE.SphereGeometry(0.075, 12, 10), i ? 0x7a5a38 : 0x1f7a4a, 0, 0.26, 0.17);
      add(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 8), i ? 0x7a5a38 : 0xf4f4f0, 0, 0.18, 0.15);
      add(new THREE.BoxGeometry(0.06, 0.025, 0.09), 0xe8a02a, 0, 0.25, 0.26);
      group.add(d);
      ducks.push(d);
    }
    spin.push((t) =>
      ducks.forEach((d, i) => {
        const a = t * 0.22 + i * 1.25 + Math.sin(t * 0.3 + i) * 0.3;
        d.position.set(C.x + Math.cos(a) * 1.35, 0.62 + Math.sin(t * 2 + i) * 0.012, C.z - 1.6 + Math.sin(a) * 1.35);
        d.rotation.y = -a;
      }),
    );
    extras.push({ id: "fountain", label: "Say hello to the ducks", r: 1.5, ...at(0, 1.6) });
    f.flat(1.4, 9, 0, 0.012, 6.2, std(0x9e1b22, 0.95), ctx.ground);
    for (const s of [-1, 1]) {
      f.box(4, 0.35, D, s * (HW - 2), 3.6, 0, oak);
      f.box(0.08, 0.08, D, s * (HW - 4), 4.7, 0, MAT.gold());
      for (let z = -HD + 0.6; z < HD; z += 0.7) f.box(0.05, 0.9, 0.05, s * (HW - 4), 4.25, z, MAT.gold());
      for (const z of [-8, -2.6, 2.6, 8]) {
        f.box(0.7, H, 0.7, s * (HW - 4), H / 2, z, std(0xc8a878, 0.5));
        f.solid(s * (HW - 4) - 0.36, s * (HW - 4) + 0.36, z - 0.36, z + 0.36);
      }
    }
    for (let i = -4; i <= 4; i++) f.box(8, 0.3, 0.3, 0, H - 0.2, i * 2.6, oak);
    f.box(7.6, 0.03, D - 1, 0, H - 0.05, 0, emissiveMat(ctx, 0xffc87a, 0.55, 0.8), ctx.flat);
    for (const [x, z] of [[-5.4, 5], [5.4, 5], [-5.4, -6], [5.4, -6]] as const) {
      f.box(1.8, 0.42, 0.8, x, 0.24, z, std(0x7a1f2a, 0.9));
      f.box(1.8, 0.7, 0.2, x, 0.6, z + 0.4, std(0x7a1f2a, 0.9));
      f.solid(x - 0.9, x + 0.9, z - 0.4, z + 0.5);
    }
    counter(new Frame(ctx, C.x + HW - 1.8, C.z + 5.2, YAW.west), 0, 0, 4.4);
    rack(new Frame(ctx, C.x + HW, C.z, YAW.west), 4.8, 0, 0, 0.42, 2.6);
    rack(new Frame(ctx, C.x - HW, C.z, YAW.east), 0, 0, 1, 0.42, 2.6);
    exhibit(west, 5.6, 0);
    exhibit(back, -4.4, 1);
    exhibit(west, -5.6, 2);
    stops.push(see(3, -1.6, 0, -1.6), see(-3.1, 0, 0, -1.6), see(1.6, 1.8, 0, -1.6));
    lamp(C.x, 5.6, C.z, 0xffd8a0, 150, 24);
    lamp(C.x - 9, 2.8, C.z, 0xffc88a, 45, 15);
    lamp(C.x + 9, 2.8, C.z, 0xffc88a, 45, 15);
  } else {
    // Somebody's front room. In the shoe, the walls lean and the beds are up the ladder.
    const cloth = std(def.id === "shoe" ? 0xc8503a : 0x5a6270, 0.95);
    f.add(new THREE.CylinderGeometry(2.4, 2.4, 0.02, 36), std(def.id === "shoe" ? 0x3a7a6a : 0xb8b0a0, 0.98), 0, 0.015, 0);
    f.box(3, 0.45, 1, 0, 0.26, -2.9, cloth);
    f.box(3, 0.6, 0.25, 0, 0.75, -3.3, cloth);
    for (const s of [-1, 1]) f.box(0.25, 0.65, 1, s * 1.5, 0.4, -2.9, cloth);
    f.solid(-1.7, 1.7, -3.5, -2.4);
    extras.push({ id: "chair", label: "Sit on the couch", r: 1.2, ...at(0, -1.7) });
    f.add(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 24), oak, 0, 0.45, 0);
    f.add(new THREE.CylinderGeometry(0.06, 0.3, 0.44, 12), oak, 0, 0.22, 0);
    f.solid(-0.5, 0.5, -0.5, 0.5);
    // The fire.
    east.box(2.4, 2.6, 0.5, 1, 1.3, 0.25, std(0x8a5a44, 0.9));
    east.box(1.3, 0.95, 0.1, 1, 0.55, 0.52, MAT.black());
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 9), new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false }));
    flame.position.set(east.wx(1, 0.62), 0.45, east.wz(1, 0.62));
    group.add(flame);
    spin.push((t) => flame.scale.set(1 + Math.sin(t * 11) * 0.12, 1 + Math.sin(t * 7.3) * 0.2 + Math.sin(t * 17) * 0.08, 1));
    east.box(2.7, 0.12, 0.7, 1, 2.1, 0.3, oak);
    east.solid(-0.3, 2.3, 0, 0.7);
    if (def.id === "shoe") {
      for (let i = 0; i < 4; i++) {
        const x = -5.4 + i * 1.5;
        back.box(1.2, 0.3, 1.9, x, 2.7, 1, oak);
        back.box(1.1, 0.16, 1.8, x, 2.92, 1, std([0xe86a7a, 0x6ab0e0, 0xf0c84a, 0x8ac86a][i]!, 0.95));
        back.box(0.8, 0.14, 0.4, x, 3.06, 0.35, MAT.white());
        back.box(1.2, 0.28, 1.9, x, 0.4, 1, oak);
        back.box(1.1, 0.16, 1.8, x, 0.6, 1, std([0x8ac86a, 0xe86a7a, 0x6ab0e0, 0xf0c84a][i]!, 0.95));
      }
      back.solid(-6.1, 0, 0, 2);
      for (let i = 0; i < 8; i++) f.box(0.7, 0.05, 0.05, -5.2 + 5.8, 0.3 + i * 0.34, -HD + 1.9, oak);
      // Laces up the front wall, and the big round eyelets they go through.
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
        front.add(new THREE.TorusGeometry(0.16, 0.05, 8, 18), MAT.gold(), s * 5.2 - s * 0.9, 1 + i * 0.7, 0.08);
        front.box(2, 0.09, 0.05, s * 5.2 - s * 0, 1.15 + i * 0.7, 0.1, MAT.white(), ctx.solid);
      }
    } else if (def.id === "mendenhall") {
      // A wall of glass, floor to ceiling, and the ceiling running up to the point.
      back.wall(W - 1, H - 0.5, 0, H / 2, 0.05, emissiveMat(ctx, 0xcfe4ff, 0.9, 1.1), ctx.flat);
      for (let i = -4; i <= 4; i++) back.box(0.1, H - 0.4, 0.14, i * 1.72, H / 2, 0.1, MAT.white());
      for (const y of [1.2, 2.5, 3.7]) back.box(W - 1, 0.08, 0.14, 0, y, 0.1, MAT.white());
      f.box(0.3, 0.3, D, -3, H - 0.16, 0, oak);
      f.box(0.3, 0.3, D, 3, H - 0.16, 0, oak);
    } else {
      // Somebody's front parlor: paper on the walls, portraits, a staircase, a piano.
      const paper = std(look.trim, 0.9);
      for (const s of [back, west, east]) {
        const len = s === back ? W : D;
        s.box(len, 1, 0.06, 0, 0.5, 0.04, def.id === "woodruff" ? oak : MAT.white());
        s.box(len, 0.1, 0.1, 0, 1.02, 0.06, def.id === "woodruff" ? oak : MAT.white());
        s.box(len, 0.2, 0.14, 0, H - 0.12, 0.08, MAT.white());
      }
      for (const [x, wide, tall] of [[-1.3, 1.1, 1.4], [1.3, 1.1, 1.4]] as const) {
        back.box(wide + 0.2, tall + 0.2, 0.08, x, 2.3, 0.08, MAT.gold());
        back.wall(wide, tall, x, 2.3, 0.13, def.id === "graceland" ? std(0xd8a93a, 0.25, 0.7) : paper, ctx.flat);
        if (def.id === "graceland") back.add(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 36).rotateX(Math.PI / 2), std(0xf0c860, 0.15, 0.9), x, 2.4, 0.16);
      }
      // The chandelier.
      f.add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), MAT.gold(), 0, H - 0.35, 0.6);
      f.add(new THREE.TorusGeometry(0.5, 0.03, 8, 28).rotateX(Math.PI / 2), MAT.gold(), 0, H - 0.75, 0.6);
      for (let i = 0; i < 8; i++) f.add(new THREE.SphereGeometry(0.06, 10, 8), glow, Math.cos((i * Math.PI) / 4) * 0.5, H - 0.66, 0.6 + Math.sin((i * Math.PI) / 4) * 0.5, ctx.flat);
      // A piano in the corner: white at Graceland, dark everywhere else.
      const pc = def.id === "graceland" ? MAT.white() : oak;
      f.box(1.7, 1.15, 0.6, 5.2, 0.58, 4.9, pc);
      f.box(1.6, 0.08, 0.34, 5.2, 0.78, 4.46, pc);
      f.box(1.45, 0.04, 0.2, 5.2, 0.84, 4.42, std(0xf8f6ee, 0.4));
      for (let i = 0; i < 10; i++) f.box(0.05, 0.05, 0.12, 4.62 + i * 0.13, 0.87, 4.46, dark);
      f.solid(4.3, 6.1, 4.2, 5.3);
      extras.push({ id: "keys", label: "Play the piano", r: 1.2, ...at(5.2, 3.5) });
      exhibit(back, -4.9, 2, 2);
      if (def.facts[3]) exhibit(back, 4.9, 3, 2);
    }
    rack(west, -1, 0, 0, 0.42, 2.4);
    counter(new Frame(ctx, C.x - 5, C.z + 4.2, YAW.north), 0, 0, 1.8);
    exhibit(east, -3, 0);
    if (def.facts[1]) exhibit(west, 3.2, 1);
    stops.push(see(3.5, 0, 6, 1));
    lamp(C.x, 3.6, C.z, 0xffe0b4, 90, 18);
    lamp(east.wx(1, 1.2), 1.1, east.wz(1, 1.2), 0xff8a3a, 20, 8);
    lamp(C.x - 4, 3, C.z - 4, 0xfff0d8, 36, 12);
  }

  finish(ctx, group);
  group.visible = true;
  return {
    def,
    group,
    solids: ctx.solids,
    partitions,
    bounds: { minX: C.x - HW, maxX: C.x + HW, minZ: C.z - HD, maxZ: C.z + HD },
    spawn: { ...at(0, HD - (style === "grocery" ? 6 : 2.2)), heading: Math.PI },
    exit: at(0, HD - 0.9),
    boom: Math.min(5, H + 0.4),
    lights,
    ambient: { sky: 0xfff0dc, ground: style === "grocery" ? 0xb4aea6 : 0x6a5240, power: { store: 1.35, grocery: 1.35, diner: 1.05, lanes: 1.05, hall: 1.2, church: 0.75, museum: 0.7, studio: 0.9, hotel: 0.9, home: 1 }[style] },
    shelves,
    till,
    lanes,
    selfs,
    crew,
    carriers,
    keeper,
    exhibits: exhibits.filter(Boolean),
    extras,
    seats,
    stops,
    lane,
    pulse: (t) => spin.forEach((s) => s(t)),
  };
}

/** One room that is every shop, diner, studio and church in town: whichever he last walked in to. */
export function buildShopRoom(): ShopRoom {
  const group = new THREE.Group();
  group.visible = false;
  const made = new Map<ShopId, ShopInside>();
  const room: ShopRoom = {
    id: "shop",
    group,
    bounds: { minX: C.x - 8, maxX: C.x + 8, minZ: C.z - 8, maxZ: C.z + 8 },
    solids: [],
    partitions: [],
    floorY: 0,
    spawn: { x: C.x, z: C.z, heading: Math.PI },
    exit: { x: C.x, z: C.z },
    lights: [],
    ambient: { sky: 0xffffff, ground: 0x444444, power: 1 },
    boom: 5,
    inside: null,
    dress(id) {
      let s = made.get(id);
      if (!s) {
        s = build(SHOPS.find((d) => d.id === id)!);
        made.set(id, s);
        group.add(s.group);
      }
      for (const m of made.values()) m.group.visible = m === s;
      room.inside = s;
      Object.assign(room, { bounds: s.bounds, solids: s.solids, partitions: s.partitions, spawn: s.spawn, exit: s.exit, lights: s.lights, ambient: s.ambient, boom: s.boom });
      return s;
    },
  };
  return room;
}

