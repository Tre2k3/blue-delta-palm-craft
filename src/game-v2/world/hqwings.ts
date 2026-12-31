import { later } from "../core/later";
import * as THREE from "three";
import { tex, basketballTex, cropTex } from "../gfx/tex";
import { leafMat, plume } from "../gfx/foliage";
import { groundPatch } from "../gfx/mirror";
import { photo, photosReady, relief } from "../gfx/photo";
import { DesignTex } from "../play/design";
import { goldSack } from "./boards";
import { Frame, MAT, YAW, emissiveMat, neon, painted, poolMat, sign, std, tiledBox, type BuildCtx } from "./kit";
import type { Solid } from "../core/types";
import { light, shell } from "./rooms";

type Spot = { x: number; z: number };
export type HqWings = {
  /** The dress-up room: where he stands, and the glass (its plane, and how far along it runs). */
  dress: Spot & { glassZ: number; minX: number; maxX: number };
  stall: Spot;
  lab: Spot;
  /** The last piece he made, on the lab's screen and its mannequin. */
  design: DesignTex;
  tv: Spot;
  coffee: Spot & { keepX: number; keepZ: number };
  tables: { x: number; z: number }[];
  popshot: Spot & { hoop: { x: number; y: number; z: number } };
  /** The two cages either side of his, and who stands at them. */
  shooters: Spot[];
  /** The walls between the rooms, which the camera stays this side of. */
  partitions: Solid[];
  /** Where people stop to look, and at what. */
  looks: { x: number; z: number; fx: number; fz: number; what: "rail" | "shelf" | "mirror" | "machine" | "sofa" | "hoops" }[];
};

/** The front of the shop: local z of the street wall. */
export const HQ_FRONT = 22;
const X = 12;
const Z0 = 8;
const MID = 15;
const FAR = 26;
const H = 5.4;

/**
 * Everything in front of and either side of the old showroom: the front hall with its street
 * windows, the dress-up room and the custom lab on the west, the lounge and the hoops arcade
 * on the east. Local +Z is the street.
 */
export function buildHqWings(ctx: BuildCtx, group: THREE.Group, C: Spot, lights: THREE.PointLight[]): HqWings {
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const at = (x: number, z: number) => ({ x: C.x + x, z: C.z + z });
  // The same red brick as the street, laid at a real brick's size.
  const course = painted("promenade", 0xb26a54, 0.88, 1.2);
  const brick = course.clone();
  brick.map = fine(photo("promenade"));
  brick.normalMap = fine(relief("promenade"));
  const black = std(0x0c0c0e, 0.7);
  const oak = std(0x7a5230, 0.62);
  const rail = std(0x1f8a48, 0.4, 0.45);
  const glow = emissiveMat(ctx, 0xffcf8a, 1.7, 1.9);
  const green = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.7, 0.35), toneMapped: false });
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.05, 0.34), toneMapped: false });
  const ceil = std(0x0c0c0e, 0.9);
  // Poured, ground and sealed: grey, a little cloudy, with a shine and a few saw cuts.
  const floor = new THREE.MeshStandardMaterial({
    roughness: 0.62,
    metalness: 0,
    map: tex(512, 512, (g, w, h) => {
      g.fillStyle = "#7f8083";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const x = (i * 197) % w;
        const y = (i * 331) % h;
        const r = 30 + ((i * 53) % 70);
        for (const dx of [-w, 0, w])
          for (const dy of [-h, 0, h]) {
            const k = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
            k.addColorStop(0, i % 2 ? "rgba(70,64,58,0.13)" : "rgba(235,228,216,0.12)");
            k.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = k;
            g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
          }
      }
      g.strokeStyle = "rgba(50,44,40,0.55)";
      g.lineWidth = 2;
      g.strokeRect(1, 1, w - 2, h - 2);
    }),
  });
  const wood = groundPatch(new THREE.MeshStandardMaterial({ map: photo("planks"), roughness: 0.45, color: 0xb98a5e }), { wet: 0.4, macro: 0.2, puddles: 0 });
  const carpet = std(0x24312a, 0.98);
  const epoxy = std(0xb4b8bb, 0.5, 0.05);
  const court = new THREE.MeshStandardMaterial({
    roughness: 0.3,
    map: tex(512, 512, (g, w, h) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `hsl(${29 + (i % 3) * 2},${52 + (i % 4) * 4}%,${50 + ((i * 7) % 5) * 2}%)`;
        g.fillRect(0, (i * h) / 16, w, h / 16);
        g.fillStyle = "rgba(60,30,10,0.35)";
        g.fillRect(0, (i * h) / 16, w, 1.5);
        g.fillRect(((i * 197) % 512), (i * h) / 16, 1.5, h / 16);
      }
    }),
  });
  const cloth = [0x1f8a48, 0x151517, 0xaaa598, 0xa3261c, 0x9b8a6a].map((c) => std(c, 0.92));
  const ink = (name: string, color: number, opacity = 1) =>
    new THREE.MeshBasicMaterial({ map: photo(name, { repeat: false, fill: "rgba(0,0,0,0)" }), color, transparent: true, opacity, depthWrite: false, toneMapped: false });

  // ---- The shells: the hall and the four rooms.
  shell(ctx, C.x, C.z + (Z0 + HQ_FRONT) / 2, X * 2, HQ_FRONT - Z0, H, floor, brick, ceil, 5, "s");
  const rooms: [number, number, THREE.Material, string, number][] = [
    [-1, Z0, carpet, "w", 4],
    [-1, MID, epoxy, "sw", 4],
    [1, Z0, wood, "ne", 3],
    [1, MID, court, "se", 3.5],
  ];
  for (const [s, z0, mat, open, tile] of rooms) shell(ctx, C.x + s * (X + (FAR - X) / 2), C.z + z0 + (MID - Z0) / 2, FAR - X, MID - Z0, H, mat, brick, ceil, tile, open);
  const partitions: Solid[] = [];
  const slab = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, mat = brick as THREE.Material) => {
    f.add(tiledBox(x1 - x0, y1 - y0, z1 - z0, 4), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (y0 < 1) {
      f.solid(x0, x1, z0, z1);
      partitions.push({ minX: C.x + x0, maxX: C.x + x1, minZ: C.z + z0, maxZ: C.z + z1 });
    }
  };
  const DOOR = 3.5;
  const doors = [
    [10, 13.6],
    [16.4, 20],
  ] as const;
  for (const s of [-1, 1]) {
    const a = s * X - 0.15;
    slab(a, a + 0.3, Z0, doors[0][0], 0, H);
    slab(a, a + 0.3, doors[0][1], doors[1][0], 0, H);
    slab(a, a + 0.3, doors[1][1], HQ_FRONT, 0, H);
    for (const [z0, z1] of doors) {
      slab(a, a + 0.3, z0, z1, DOOR, H);
      // A green steel portal round each way through.
      for (const z of [z0, z1]) f.box(0.42, DOOR, 0.1, s * X, DOOR / 2, z, rail);
      f.box(0.42, 0.1, z1 - z0 + 0.1, s * X, DOOR, (z0 + z1) / 2, rail);
    }
    if (s < 0) slab(-FAR, -X, MID - 0.15, MID + 0.15, 0, H);
    else slab(X, FAR, MID - 0.15, MID + 0.15, 0, H);
    // The stub either side of the way through to the showroom.
    slab(s < 0 ? -X : 8, s < 0 ? -8 : X, Z0 - 0.15, Z0 + 0.15, 0, H, painted("blackbrick", 0xe6e0da, 0.7, 1.2));
    f.box(0.12, H, 0.42, s * 8, H / 2, Z0, rail);
  }
  // What each room is, in neon over its door.
  const over = (s: number, zc: number, text: string, color: string, sub: string) => {
    const nf = new Frame(ctx, C.x + s * (X - 0.17), C.z + zc, s < 0 ? YAW.east : YAW.west);
    nf.wall(3.3, 1.05, 0, 4.3, 0.03, neon(ctx, text, color, { sub, w: 640, h: 204 }), ctx.flat);
  };
  over(-1, 11.8, "DRESS-UP ROOM", "#39ff14", "TRY ON THE WHOLE LINE");
  over(-1, 18.2, "CUSTOM LAB", "#ffb52e", "DESIGN YOUR OWN PIECE");
  over(1, 11.8, "THE LOUNGE", "#ffb52e", "COFFEE  ·  MUSIC VIDEOS");
  over(1, 18.2, "SACK HOOPS", "#39ff14", "BEAT THE BUZZER");

  // ---- The beam over the way into the showroom.
  f.box(16, 1.1, 0.4, 0, H - 0.55, Z0, black);
  f.wall(10, 0.92, 0, H - 0.56, Z0 + 0.22, neon(ctx, "IN THE SACK, WE TRUST", "#39ff14", { w: 1024, h: 94, border: false }), ctx.flat);
  f.box(15.6, 0.05, 0.05, 0, H - 1.12, Z0 + 0.2, green, ctx.flat);

  // ---- The hall floor: the moneybag, ground into the concrete.
  f.add(new THREE.RingGeometry(3.05, 3.2, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0d0c, transparent: true, opacity: 0.5, depthWrite: false }), 0, 0.012, 14.6, ctx.flat);
  f.flat(3.15, 4.8, 0, 0.014, 14.6, ink("moneybag-ink", 0x0c0d0c, 0.62), ctx.flat);

  // ---- The street wall: big windows either side of the door.
  const sf = new Frame(ctx, C.x, C.z + HQ_FRONT, YAW.north);
  const street = new THREE.MeshBasicMaterial({ map: cropTex("/game/memphis-dusk.webp", 0, 0.12, 1, 0.92, 1024, 460), toneMapped: false, color: new THREE.Color(1.5, 1.4, 1.35) });
  for (const s of [-1, 1]) {
    const w = 8.4;
    const x = s * 6.3;
    sf.box(w + 0.3, 3.9, 0.12, x, 2.35, 0.05, black);
    sf.wall(w, 3.6, x, 2.35, 0.12, street, ctx.flat);
    for (let i = 0; i <= 4; i++) sf.box(0.09, 3.7, 0.16, x - w / 2 + (i * w) / 4, 2.35, 0.14, rail);
    for (const y of [0.5, 1.6, 4.2]) sf.box(w + 0.1, 0.09, 0.16, x, y, 0.14, rail);
    sf.wall(2.6, 1.17, x, 3.4, 0.24, ink("logo-ink", 0xffffff, 0.92), ctx.flat);
  }
  sf.box(2.6, 3.4, 0.1, 0, 1.7, 0.06, black);
  sf.wall(2.5, 3.3, 0, 1.7, 0.12, new THREE.MeshBasicMaterial({ map: cropTex("/game/memphis-dusk.webp", 0.38, 0.05, 0.62, 1, 256, 340), toneMapped: false, color: new THREE.Color(1.6, 1.5, 1.4) }), ctx.flat);
  for (const x of [-1.3, 0, 1.3]) sf.box(0.09, 3.4, 0.2, x, 1.7, 0.12, rail);
  sf.box(2.9, 0.16, 0.24, 0, 3.48, 0.12, black);
  sf.wall(1.6, 0.36, 0, 3.86, 0.2, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat);
  f.flat(2.6, 1.5, 0, 0.016, HQ_FRONT - 1.4, black, ctx.flat);
  f.flat(2, 0.9, 0, 0.02, HQ_FRONT - 1.4, ink("logo-ink", 0xf5f0e1, 0.9), ctx.flat, 0);

  // ---- Shelves: oak boards on the brick, warm light under each, stock on every one.
  const caps = (fr: Frame, x: number, y: number, z: number, m: THREE.Material) => {
    fr.add(new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m, x, y, z);
    fr.add(new THREE.CylinderGeometry(0.105, 0.115, 0.018, 16, 1, false, -Math.PI / 2, Math.PI), m, x, y + 0.012, z + 0.09);
  };
  const shoe = (fr: Frame, x: number, y: number, z: number, m: THREE.Material) => {
    fr.box(0.1, 0.03, 0.28, x, y + 0.015, z, std(0xf2efe6, 0.6));
    fr.box(0.095, 0.075, 0.26, x, y + 0.065, z, m);
    fr.box(0.09, 0.09, 0.12, x, y + 0.13, z - 0.06, m);
  };
  const shelves = (fr: Frame, w: number, kinds: ("caps" | "folded" | "shoes")[], y0 = 0.7) => {
    kinds.forEach((kind, r) => {
      const y = y0 + r * 0.72;
      fr.box(w, 0.06, 0.42, 0, y, 0.24, oak);
      fr.box(w - 0.1, 0.025, 0.03, 0, y - 0.045, 0.05, glow, ctx.flat);
      const step = kind === "folded" ? 0.52 : kind === "caps" ? 0.36 : 0.3;
      const n = Math.floor((w - 0.2) / step);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * step;
        const m = cloth[(i * 2 + r * 3) % cloth.length]!;
        if (kind === "caps") caps(fr, x, y + 0.03, 0.24, m);
        else if (kind === "shoes") shoe(fr, x, y + 0.03, 0.24, m);
        else for (let k = 0; k < 3 + ((i + r) % 3); k++) fr.box(0.4, 0.06, 0.32, x + ((k * 7) % 3) * 0.006, y + 0.065 + k * 0.066, 0.24, m);
      }
    });
  };
  const looks: HqWings["looks"] = [];
  const see = (x: number, z: number, fx: number, fz: number, what: HqWings["looks"][number]["what"]) => looks.push({ ...at(x, z), fx: C.x + fx, fz: C.z + fz, what });
  for (const s of [-1, 1]) {
    const wf = new Frame(ctx, C.x + s * (X - 0.15), C.z + MID, s < 0 ? YAW.east : YAW.west);
    shelves(wf, 2.5, s < 0 ? ["shoes", "folded", "caps", "caps"] : ["folded", "folded", "folded", "caps"]);
    wf.solid(-1.25, 1.25, 0, 0.46);
    see(s * 10.6, MID, s * 13, MID, "shelf");
    // The hall side of the stubs: a wall of folded stock.
    const nf = new Frame(ctx, C.x + s * 10, C.z + Z0 + 0.15, YAW.south);
    shelves(nf, 3.4, s < 0 ? ["folded", "folded", "caps", "caps", "folded"] : ["shoes", "shoes", "folded", "folded", "caps"]);
    nf.solid(-1.75, 1.75, 0, 0.46);
    see(s * 9.4, 9.9, s * 9.4, 7, "shelf");
  }

  // ---- Clothes on the hall floor: green steel rails, and mannequins on a plinth.
  const TEES = ["black", "white", "red"] as const;
  const teeMat = (i: number) => {
    return new THREE.MeshBasicMaterial({ map: cropTex(`/game/apparel/tour-${TEES[i]}-print.webp`, 0.03, 0.03, 0.97, 0.97, 256, 256), toneMapped: false });
  };
  const prints = [0, 1, 2].map(teeMat);
  const garment = (() => {
    const s = new THREE.Shape();
    ([[-0.12, 0], [-0.24, -0.05], [-0.38, -0.27], [-0.27, -0.35], [-0.215, -0.27], [-0.225, -0.76], [0.225, -0.76], [0.215, -0.27], [0.27, -0.35], [0.38, -0.27], [0.24, -0.05], [0.12, 0]] as const).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false });
  })();
  const rack = (cx: number, cz: number, len: number, turn: number) => {
    const rf = new Frame(ctx, C.x + cx, C.z + cz, turn);
    for (const e of [-1, 1]) {
      rf.box(0.05, 1.75, 0.05, (e * len) / 2, 0.875, 0, rail);
      rf.box(0.05, 0.05, 0.8, (e * len) / 2, 0.03, 0, rail);
    }
    rf.box(len, 0.05, 0.05, 0, 1.75, 0, rail);
    rf.box(len, 0.05, 0.5, 0, 0.2, 0, oak);
    const n = Math.floor(len / 0.13);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.13;
      const k = Math.floor(i / 4) % cloth.length;
      rf.add(new THREE.TorusGeometry(0.035, 0.006, 5, 10, Math.PI), MAT.chrome(), x, 1.74, 0, ctx.solid, Math.PI / 2);
      rf.add(garment, cloth[k]!, x, 1.68, 0, ctx.solid, Math.PI / 2 + 0.1);
      if (i === n - 1) rf.wall(0.34, 0.34, x + 0.06, 1.32, 0, prints[(cx > 0 ? 1 : 2)]!, ctx.flat, Math.PI / 2 + 0.1);
    }
    const c = Math.abs(Math.cos(turn)) > 0.5;
    f.solid(cx - (c ? len / 2 : 0.4), cx + (c ? len / 2 : 0.4), cz - (c ? 0.4 : len / 2), cz + (c ? 0.4 : len / 2));
  };
  for (const s of [-1, 1]) {
    rack(s * 6.6, 15.6, 2.6, Math.PI / 2);
    rack(s * 6.6, 19, 2.2, Math.PI / 2);
    see(s * 5.5, 15.2, s * 6.6, 15.2, "rail");
    see(s * 7.8, 16.1, s * 6.6, 16.1, "rail");
    see(s * 5.5, 19.2, s * 6.6, 19.2, "rail");
    see(s * 7.8, 18.7, s * 6.6, 18.7, "rail");
  }
  const dummy = (cx: number, cz: number, y: number, body: THREE.Material, print: THREE.Material | null, turn: number) => {
    const df = new Frame(ctx, C.x + cx, C.z + cz, turn);
    const skin = std(0x1b1b1e, 0.35, 0.2);
    df.add(new THREE.CylinderGeometry(0.2, 0.24, 0.03, 20), MAT.chrome(), 0, y + 0.015, 0);
    df.add(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), MAT.chrome(), 0, y + 0.48, 0);
    const torso = new THREE.LatheGeometry([[0.001, 0], [0.17, 0], [0.175, 0.16], [0.165, 0.32], [0.2, 0.52], [0.19, 0.62], [0.08, 0.7], [0.06, 0.72]].map(([r, h]) => new THREE.Vector2(r, h)), 24);
    torso.scale(1.1, 1, 0.72);
    df.add(torso, body, 0, y + 0.9, 0);
    for (const e of [-1, 1]) df.add(new THREE.CylinderGeometry(0.075, 0.095, 0.26, 12), body, e * 0.26, y + 1.4, 0, ctx.solid, 0, 0, e * 0.5);
    df.add(new THREE.CylinderGeometry(0.055, 0.06, 0.12, 12), skin, 0, y + 1.65, 0);
    df.add(new THREE.SphereGeometry(0.1, 16, 12).scale(0.85, 1.15, 0.95), skin, 0, y + 1.8, 0);
    if (print) df.wall(0.29, 0.29, 0, y + 1.3, 0.155, print, ctx.flat);
  };
  for (const s of [-1, 1]) {
    f.add(new THREE.CylinderGeometry(1.15, 1.2, 0.3, 36), black, s * 4.6, 0.15, 10.6);
    f.add(new THREE.TorusGeometry(1.19, 0.02, 6, 40), green, s * 4.6, 0.3, 10.6, ctx.flat, 0, Math.PI / 2);
    dummy(s * 4.6 - 0.55, 10.5, 0.3, cloth[2]!, prints[1]!, 0.25);
    dummy(s * 4.6 + 0.05, 10.2, 0.3, cloth[s < 0 ? 0 : 3]!, s < 0 ? ink("logo-ink", 0xf5f0e1) : prints[2]!, 0);
    dummy(s * 4.6 + 0.6, 10.6, 0.3, cloth[1]!, prints[0]!, -0.25);
    f.solid(s * 4.6 - 1.1, s * 4.6 + 1.1, 9.5, 11.7);
    see(s * 4.4, 12.6, s * 4.6, 10.4, "shelf");
  }
  // The gold sack by the window, bags waiting beside the way out, plants.
  f.add(tiledBox(0.9, 0.7, 0.9, 1), new THREE.MeshStandardMaterial({ map: photo("marble"), roughness: 0.14 }), 10.4, 0.35, 20.9);
  goldSack(f, 10.4, 20.9, 0.7, 0.82);
  f.solid(9.9, 10.9, 20.4, 21.4);
  const plant = (x: number, z: number, k: number) => {
    f.add(new THREE.CylinderGeometry(0.42, 0.32, 0.8, 14), MAT.black(), x, 0.4, z);
    f.add(new THREE.TorusGeometry(0.42, 0.018, 6, 20), MAT.gold(), x, 0.8, z, ctx.solid, 0, Math.PI / 2);
    ctx.solid.add(plume(k, 1.6), leafMat("fern"), f.wx(x, z), 0.72, f.wz(x, z), k * 2, 0, 0, 1.25);
    f.solid(x - 0.35, x + 0.35, z - 0.35, z + 0.35);
  };
  plant(-10.8, 21.1, 1);
  // A row of stood-up shopping bags under the window.
  const paper = std(0x1f9e4a, 0.7);
  for (let i = 0; i < 4; i++) {
    const x = -9.4 + i * 0.62;
    const z = 21.2 - (i % 2) * 0.12;
    f.box(0.46, 0.54, 0.2, x, 0.27, z, paper);
    f.wall(0.4, 0.18, x, 0.3, z - 0.102, ink("logo-ink", 0x0c120d), ctx.flat, Math.PI);
    f.add(new THREE.TorusGeometry(0.1, 0.008, 5, 14, Math.PI), black, x, 0.54, z);
  }
  // The flag banner from the pictures: green and black stripes with the script across it.
  const flag = new THREE.MeshStandardMaterial({
    roughness: 0.95,
    side: THREE.DoubleSide,
    map: tex(512, 320, (g, w, h) => {
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 ? "#0f1210" : "#2c9a4e";
        g.fillRect(0, (i * h) / 9, w, h / 9 + 1);
      }
      g.fillStyle = "#0f1210";
      g.fillRect(0, 0, w * 0.42, (h * 5) / 9);
      g.fillStyle = "#f0ece0";
      g.font = `900 120px Impact, "Arial Black", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("$R", w * 0.21, h * 0.28);
    }, { repeat: false }),
  });
  f.wall(3.2, 2, 16.6, 2.9, MID - 0.17, flag, ctx.solid, Math.PI);
  f.box(3.4, 0.05, 0.05, 16.6, 3.93, MID - 0.2, oak);
  // Track lights and pendants down the hall.
  for (const x of [-7, 0, 7])
    for (const z of [11, 15, 19]) {
      f.box(0.18, 0.16, 0.18, x, H - 0.14, z, black);
      f.box(0.12, 0.03, 0.12, x, H - 0.24, z, emissiveMat(ctx, 0xfff0d8, 2, 3));
    }
  for (const x of [-3.6, 3.6]) f.box(0.06, 0.06, 13, x, H - 0.08, 15, rail);
  light(group, lights, C.x - 5.5, 4.3, C.z + 14.5, 0xffe8cc, 84, 20);
  light(group, lights, C.x + 5.5, 4.3, C.z + 15.5, 0xffe8cc, 84, 20);

  // ================================================================ the dress-up room
  const dressX = -20;
  light(group, lights, C.x - 19, 4.1, C.z + 11.6, 0xfff0dc, 48, 13);
  // The glass: a bay behind the wall, dim and tinted, where whoever stands in front of it stands again.
  const gw = 4.2;
  const gh = 3.2;
  const gx0 = dressX - gw / 2;
  const gx1 = dressX + gw / 2;
  const mf = new Frame(ctx, C.x + dressX, C.z + Z0, YAW.south);
  const glass = new THREE.MeshBasicMaterial({
    map: tex(256, 196, (g, w, h) => {
      const k = g.createLinearGradient(0, 0, w, h);
      k.addColorStop(0, "#4c5a5e");
      k.addColorStop(0.45, "#8a9a9c");
      k.addColorStop(0.6, "#66757a");
      k.addColorStop(1, "#3a4447");
      g.fillStyle = k;
      g.fillRect(0, 0, w, h);
      // The brick and the light of the room behind you.
      g.fillStyle = "rgba(150,92,66,0.4)";
      g.fillRect(0, h * 0.1, w, h * 0.62);
      g.fillStyle = "rgba(26,38,31,0.72)";
      g.beginPath();
      g.moveTo(0, h);
      g.lineTo(w * 0.1, h * 0.72);
      g.lineTo(w * 0.9, h * 0.72);
      g.lineTo(w, h);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.13)";
      for (const x of [0.12, 0.2, 0.7]) {
        g.beginPath();
        g.moveTo(w * x, 0);
        g.lineTo(w * (x + 0.05), 0);
        g.lineTo(w * (x - 0.13), h);
        g.lineTo(w * (x - 0.18), h);
        g.fill();
      }
    }, { repeat: false }),
    toneMapped: false,
  });
  // The wall round the glass, and the other room it shows.
  slab(-FAR, gx0, Z0 - 0.3, Z0, 0, H);
  slab(gx1, -X, Z0 - 0.3, Z0, 0, H);
  slab(gx0, gx1, Z0 - 0.3, Z0, gh + 0.12, H);
  f.solid(gx0, gx1, Z0 - 0.6, Z0);
  mf.wall(11.6, H, 0, H / 2, -3.9, glass, ctx.flat);
  mf.flat(11.6, 3.8, 0, 0.004, -2, std(0x1b2520, 0.98));
  mf.wall(gw, gh, 0, gh / 2 + 0.12, -0.02, new THREE.MeshBasicMaterial({ color: 0xb8d0d4, transparent: true, opacity: 0.13, depthWrite: false }), ctx.flat);
  for (const e of [-1, 1]) mf.box(0.16, gh + 0.3, 0.16, e * (gw / 2 + 0.08), gh / 2 + 0.12, 0.08, black);
  mf.box(gw + 0.32, 0.16, 0.16, 0, gh + 0.2, 0.08, black);
  mf.box(gw + 0.32, 0.12, 0.16, 0, 0.06, 0.08, black);
  const bulb = emissiveMat(ctx, 0xfff2d8, 2.6, 2.8);
  for (const e of [-1, 1]) for (let i = 0; i < 6; i++) mf.add(new THREE.SphereGeometry(0.055, 10, 8), bulb, e * (gw / 2 + 0.08), 0.5 + i * 0.52, 0.18);
  for (let i = 0; i < 8; i++) mf.add(new THREE.SphereGeometry(0.055, 10, 8), bulb, (i - 3.5) * 0.54, gh + 0.2, 0.18);
  mf.wall(3, 0.6, 0, 4.2, 0.03, neon(ctx, "HOW YOU LOOKING?", "#39ff14", { w: 640, h: 128, border: false }), ctx.flat);
  // Where to stand: a round, lit step.
  f.add(new THREE.CylinderGeometry(1.25, 1.25, 0.03, 40), std(0x17191a, 0.6), dressX, 0.015, 10);
  f.add(new THREE.TorusGeometry(1.25, 0.022, 6, 48), green, dressX, 0.035, 10, ctx.flat, 0, Math.PI / 2);
  // Three stalls down the far wall, a green curtain across each.
  const drape = new THREE.MeshStandardMaterial({
    roughness: 0.95,
    map: tex(256, 64, (g, w, h) => {
      for (let x = 0; x < w; x++) {
        const v = 0.62 + 0.38 * Math.sin((x / w) * Math.PI * 16);
        g.fillStyle = `rgb(${18 + 14 * v},${74 + 76 * v},${38 + 38 * v})`;
        g.fillRect(x, 0, 1, h);
      }
    }, { repeat: false }),
  });
  for (let i = 0; i < 3; i++) {
    const z = 9.15 + i * 2.3;
    f.box(1.6, 2.6, 0.1, -FAR + 0.8, 1.3, z - 1.1, oak);
    if (i === 2) f.box(1.6, 2.6, 0.1, -FAR + 0.8, 1.3, z + 1.1, oak);
    f.add(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 8), MAT.chrome(), -FAR + 1.55, 2.5, z, ctx.solid, 0, Math.PI / 2);
    f.wall(i === 1 ? 1.1 : 2.05, 2.3, -FAR + 1.56, 1.32, i === 1 ? z - 0.45 : z, drape, ctx.solid, YAW.east);
    f.wall(0.5, 0.3, -FAR + 1.6, 2.85, z, sign(String(i + 1), "#39ff14", "#0c0c0e", { w: 96, h: 58 }), ctx.flat, YAW.east);
  }
  f.solid(-FAR, -FAR + 1.6, Z0, MID);
  // The fits on the wall across from the glass, as they look on.
  const bf = new Frame(ctx, C.x - 19.2, C.z + MID - 0.15, YAW.north);
  ["tour_black", "tour_white", "tour_red", "jersey_black_fresh"].forEach((id, i) => {
    const x = (i - 1.5) * 2;
    bf.box(1.7, 2.7, 0.08, x, 2.35, 0.04, black);
    bf.wall(1.56, 2.56, x, 2.35, 0.09, poster(id), ctx.flat);
    bf.box(1.7, 0.04, 0.05, x, 3.76, 0.1, green, ctx.flat);
  });
  bf.wall(4.4, 0.5, 0, 0.62, 0.05, sign("WHO YOU GONE BE TODAY?", "#f5f0e1", "#0c0c0e", { w: 768, h: 90 }), ctx.flat);
  // A pouf in the middle, a rail of maybes, tried-on things left over it.
  f.add(new THREE.CylinderGeometry(0.62, 0.66, 0.44, 28), std(0x1f6a3c, 0.85), -15.4, 0.22, 13.2);
  f.box(0.4, 0.06, 0.32, -15.3, 0.47, 13.1, cloth[2]!, ctx.solid, 0.4);
  f.solid(-16, -14.8, 12.6, 13.8);
  rack(-14.6, 8.75, 2.4, 0);
  see(-14.6, 9.8, -14.6, 8.7, "rail");
  see(-18.6, 11, dressX + 0.6, 8, "mirror");
  see(-22.2, 12.6, -20, 8, "mirror");

  // ================================================================ the custom lab
  light(group, lights, C.x - 19, 4.2, C.z + 18.6, 0xeef6ff, 40, 13);
  const design = new DesignTex(512);
  const lf = new Frame(ctx, C.x - FAR, C.z + 18.5, YAW.east);
  lf.box(4.9, 3.1, 0.14, 0, 2.55, 0.08, black);
  lf.wall(4.7, 2.9, 0, 2.55, 0.16, new THREE.MeshBasicMaterial({
    toneMapped: false,
    map: tex(512, 316, (g, w, h) => {
      g.fillStyle = "#07130c";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(57,255,20,0.22)";
      for (let x = 0; x < w; x += 24) g.strokeRect(x, 0, 24, h);
      for (let y = 0; y < h; y += 24) g.strokeRect(0, y, w, 24);
      g.fillStyle = "#39ff14";
      g.font = `800 20px ui-monospace, monospace`;
      g.fillText("CUSTOM LAB", 18, 34);
      g.fillStyle = "#e0b33a";
      g.fillText("ON THE PRESS", 18, h - 18);
    }, { repeat: false }),
  }), ctx.flat);
  const made = new THREE.MeshBasicMaterial({ map: design.tex, transparent: true, toneMapped: false });
  lf.wall(2.8, 2.8, 0.5, 2.55, 0.19, made, ctx.flat);
  // The bench under the screen: a tablet, inks, a roll of film.
  lf.box(4.9, 0.08, 1, 0, 0.94, 0.62, oak);
  for (const x of [-2.3, 0, 2.3]) lf.box(0.08, 0.9, 0.9, x, 0.45, 0.62, rail);
  lf.box(0.6, 0.02, 0.42, 0, 1.06, 0.72, emissiveMat(ctx, 0x9ff0b0, 1, 1.4));
  [0x1f9e4a, 0xe0b33a, 0xd8262e, 0x3a8ad8, 0xf0ece0, 0xff5ad1].forEach((c, i) => {
    lf.add(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 14), std(c, 0.4), 1 + i * 0.2, 1.07, 0.4 + (i % 2) * 0.12);
    lf.add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), MAT.black(), 1 + i * 0.2, 1.18, 0.4 + (i % 2) * 0.12);
  });
  lf.solid(-2.5, 2.5, 0, 1.15);
  // The screen-print press: four arms round a post, a shirt on every board.
  const px = -18.6;
  const pz = 18.9;
  const steel = std(0x4a4f56, 0.35, 0.7);
  f.add(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 16), steel, px, 0.55, pz);
  f.add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 20), rail, px, 1.12, pz);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const cx = px + Math.sin(a) * 0.72;
    const cz = pz + Math.cos(a) * 0.72;
    f.box(0.08, 0.05, 0.8, px + Math.sin(a) * 0.4, 1.02, pz + Math.cos(a) * 0.4, steel, ctx.solid, a);
    f.box(0.44, 0.03, 0.6, cx, 1.06, cz, cloth[i % 4]!, ctx.solid, a);
    if (i % 2) {
      f.box(0.5, 0.04, 0.64, cx, 1.3, cz, oak, ctx.solid, a);
      f.box(0.42, 0.045, 0.54, cx, 1.3, cz, std(0xe9f3a0, 0.5), ctx.solid, a);
    }
  }
  f.solid(px - 1.05, px + 1.05, pz - 1.05, pz + 1.05);
  see(px, 17.3, px, pz, "machine");
  see(px + 1.6, 19.6, px, pz, "machine");
  // Heat press and rolls of cloth along the front wall.
  const wf = new Frame(ctx, C.x - 19.4, C.z + HQ_FRONT, YAW.north);
  wf.box(1.3, 0.85, 0.8, 4.6, 0.42, 0.5, steel);
  wf.box(1, 0.1, 0.7, 4.6, 0.92, 0.5, std(0xd8262e, 0.4));
  wf.add(new THREE.BoxGeometry(1, 0.12, 0.7), steel, 4.6, 1.28, 0.32, ctx.solid, 0, -0.5);
  wf.solid(3.9, 5.3, 0, 0.95);
  for (let r = 0; r < 3; r++) {
    wf.box(5.6, 0.05, 0.6, -0.4, 0.75 + r * 0.95, 0.34, oak);
    for (let i = 0; i < 9; i++) wf.add(new THREE.CylinderGeometry(0.15, 0.15, 0.56, 16), std([0x1f9e4a, 0x111113, 0xc4bfb2, 0xa3261c, 0xc99c2c, 0x1d3f8f, 0x7a4ab8, 0xe58bb0, 0x8a8d92][(i + r * 2) % 9]!, 0.95), -2.8 + i * 0.6, 0.94 + r * 0.95, 0.36, ctx.solid, 0, Math.PI / 2);
  }
  wf.solid(-3.3, 2.5, 0, 0.7);
  wf.wall(4.6, 0.62, -0.4, 4.2, 0.03, neon(ctx, "MAKE IT YOURS", "#ffb52e", { w: 768, h: 104, border: false }), ctx.flat);
  // The one he made last, framed under a light on the near wall.
  const df = new Frame(ctx, C.x - 16.8, C.z + MID + 0.15, YAW.south);
  df.box(2.3, 2.3, 0.08, 0, 2.3, 0.04, black);
  df.wall(2.1, 2.1, 0, 2.3, 0.09, new THREE.MeshBasicMaterial({ color: 0xb0aa9a, toneMapped: false }), ctx.flat);
  df.wall(2, 2, 0, 2.3, 0.12, made, ctx.flat);
  df.wall(2.3, 0.4, 0, 0.86, 0.05, sign("MADE IN THE LAB", "#e0b33a", "#0c0c0e", { w: 512, h: 88 }), ctx.flat);
  see(-16.8, 16.9, -16.8, 15, "shelf");

  // ================================================================ the lounge
  light(group, lights, C.x + 19, 4, C.z + 11.5, 0xffc98a, 46, 13);
  f.flat(5.6, 4, 20.8, 0.014, 11.8, std(0x173a26, 0.98), ctx.flat);
  f.flat(5.2, 3.6, 20.8, 0.018, 11.8, std(0x1f5434, 0.98), ctx.flat);
  f.flat(1.15, 1.75, 20.8, 0.022, 11.8, ink("moneybag-ink", 0xe0b33a, 0.8), ctx.flat);
  const hide = std(0x3b2216, 0.42);
  const sofa = (cx: number, cz: number, w: number, turn: number) => {
    const s = new Frame(ctx, C.x + cx, C.z + cz, turn);
    s.box(w, 0.26, 0.92, 0, 0.25, 0, hide);
    s.box(w, 0.62, 0.24, 0, 0.62, -0.42, hide);
    for (const e of [-1, 1]) s.box(0.24, 0.42, 0.92, e * (w / 2), 0.4, 0, hide);
    const n = Math.round(w / 0.8);
    for (let i = 0; i < n; i++) s.box(w / n - 0.05, 0.16, 0.72, (i - (n - 1) / 2) * (w / n), 0.45, 0.06, std(0x4a2c1c, 0.45));
    s.box(0.42, 0.36, 0.12, -w / 2 + 0.42, 0.7, -0.2, cloth[0]!);
    const c = Math.abs(Math.cos(turn)) > 0.5;
    f.solid(cx - (c ? w / 2 + 0.1 : 0.5), cx + (c ? w / 2 + 0.1 : 0.5), cz - (c ? 0.5 : w / 2 + 0.1), cz + (c ? 0.5 : w / 2 + 0.1));
  };
  sofa(18.6, 11.8, 2.8, YAW.east);
  sofa(21.4, 14.2, 2.4, YAW.north);
  f.box(1.3, 0.06, 0.8, 20.9, 0.42, 11.8, oak);
  f.box(1.1, 0.36, 0.6, 20.9, 0.2, 11.8, black);
  f.box(0.3, 0.02, 0.22, 20.7, 0.46, 11.7, cloth[3]!, ctx.solid, 0.4);
  f.solid(20.2, 21.6, 11.4, 12.2);
  // The screen, and the speakers either side.
  const tf = new Frame(ctx, C.x + FAR, C.z + 11.6, YAW.west);
  tf.box(3.7, 2.15, 0.12, 0, 2.3, 0.08, black);
  tf.wall(3.55, 2, 0, 2.3, 0.15, new THREE.MeshBasicMaterial({ map: cropTex("/game/logo-wall.webp", 0, 0, 1, 1, 640, 360), toneMapped: false }), ctx.flat);
  tf.box(4.6, 0.5, 0.5, 0, 0.3, 0.32, black);
  for (const e of [-1, 1]) {
    tf.box(0.5, 1.5, 0.45, e * 2.5, 0.75, 0.3, std(0x161618, 0.5));
    for (const y of [0.45, 1.05]) tf.add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 20), std(0x3a3c40, 0.4, 0.5), e * 2.5, y, 0.53, ctx.solid, 0, Math.PI / 2);
  }
  tf.solid(-2.8, 2.8, 0, 0.6);
  see(23.4, 13.4, 26, 11.6, "sofa");
  // The coffee bar.
  const cf = new Frame(ctx, C.x + 15.2, C.z + Z0, YAW.south);
  cf.box(4.2, 1.06, 0.7, 0, 0.53, 1.9, std(0x17191a, 0.6));
  cf.box(4.4, 0.07, 0.86, 0, 1.09, 1.9, oak);
  cf.box(4.3, 0.03, 0.03, 0, 1.02, 2.27, gold, ctx.flat);
  cf.wall(1.9, 0.86, 0, 0.56, 2.26, ink("logo-ink", 0xe0b33a), ctx.flat);
  cf.box(0.75, 0.55, 0.5, -1.3, 1.4, 1.85, steel);
  cf.box(0.6, 0.05, 0.06, -1.3, 1.5, 2.12, glow, ctx.flat);
  for (let i = 0; i < 5; i++) cf.add(new THREE.CylinderGeometry(0.045, 0.035, 0.1, 12), cloth[2]!, 0.5 + i * 0.16, 1.18, 1.9);
  for (const y of [1.7, 2.35]) {
    cf.box(3.8, 0.05, 0.3, 0, y, 0.18, oak);
    for (let i = 0; i < 12; i++) cf.add(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 10), std([0x2f7a45, 0xc98a2a, 0x7a2a1a, 0xd8d2c4][i % 4]!, 0.3), -1.65 + i * 0.3, y + 0.15, 0.18);
  }
  cf.wall(3, 0.7, 0, 3.3, 0.03, neon(ctx, "THE LOUNGE", "#ffb52e", { w: 640, h: 150 }), ctx.flat);
  cf.solid(-2.2, 2.2, 1.5, 2.35);
  const tables = [at(13.9, 13.7), at(16.8, 13.8)];
  for (const t of tables) {
    const x = t.x - C.x;
    const z = t.z - C.z;
    f.add(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28), oak, x, 0.74, z);
    f.add(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 10), MAT.black(), x, 0.37, z);
    f.add(new THREE.CylinderGeometry(0.24, 0.27, 0.03, 20), MAT.black(), x, 0.02, z);
    for (const e of [-1, 1]) f.add(new THREE.CylinderGeometry(0.045, 0.035, 0.1, 12), cloth[2]!, x + e * 0.2, 0.81, z + e * 0.08);
    f.solid(x - 0.4, x + 0.4, z - 0.4, z + 0.4);
  }
  plant(25.1, 8.9, 2);
  plant(25.1, 14.2, 0);

  // ================================================================ the hoops arcade
  light(group, lights, C.x + 18.5, 4.4, C.z + 18.6, 0xffe6c0, 52, 13);
  const xs = [15.6, 18.6, 21.6];
  const back = MID + 0.3;
  const boardMat = new THREE.MeshBasicMaterial({ color: 0xbdb9ae, toneMapped: false });
  const board = ink("moneybag-ink", 0x0c120d);
  const skin = new THREE.MeshStandardMaterial({ map: basketballTex(), roughness: 0.7 });
  xs.forEach((lx, i) => {
    const mid = i === 1;
    f.box(1.36, 0.9, 2, lx, 0.45, back + 1, std(0x12381f, 0.6));
    f.wall(1.1, 0.5, lx, 0.5, back + 2.012, ink("logo-ink", 0xf5f0e1), ctx.flat);
    f.add(new THREE.BoxGeometry(1.2, 0.06, 2.05), std(0x101512, 0.6), lx, 1.08, back + 1, ctx.solid, 0, 0.16);
    for (const sd of [-1, 1]) {
      for (const z of [0.05, 1.95]) f.box(0.07, 2.9, 0.07, lx + sd * 0.64, 1.45, back + z, rail);
      f.box(0.07, 0.07, 1.96, lx + sd * 0.64, 2.9, back + 1, rail);
      f.wall(1.9, 1.7, lx + sd * 0.64, 2, back + 1, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }), ctx.flat, Math.PI / 2);
    }
    // The company's glass: the moneybag where the square would be.
    f.box(1.06, 0.72, 0.04, lx, 2.26, back + 0.12, boardMat);
    f.box(1.1, 0.03, 0.05, lx, 2.63, back + 0.12, std(0x1f9e4a, 0.4));
    f.wall(0.4, 0.61, lx, 2.28, back + 0.146, board, ctx.flat);
    f.wall(1.36, 0.5, lx, 3.2, back + 0.1, neon(ctx, "SACK HOOPS", mid ? "#39ff14" : "#ffb52e", { w: 512, h: 188 }), ctx.flat);
    for (let b = 0; b < 3; b++) f.add(new THREE.SphereGeometry(0.11, 14, 10), skin, lx - 0.3 + b * 0.3, 1.06, back + 1.85);
    f.solid(lx - 0.72, lx + 0.72, back - 0.2, back + 2.05);
    f.flat(1.8, 1.8, lx, 0.02, back + 2.9, poolMat(ctx, mid ? 0x39ff14 : 0xffb52e, 0.35), ctx.flat);
    if (!mid) {
      // Their rims; the middle cage's belongs to the game, and slides.
      f.add(new THREE.TorusGeometry(0.2, 0.018, 8, 24), std(0xff5a1e, 0.4, 0.4), lx, 1.98, back + 0.42, ctx.solid, 0, Math.PI / 2);
      f.add(new THREE.CylinderGeometry(0.2, 0.12, 0.34, 12, 2, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.6 }), lx, 1.8, back + 0.42, ctx.flat);
    }
  });
  const wall = new Frame(ctx, C.x + FAR, C.z + 18.4, YAW.west);
  wall.box(5.2, 2.5, 0.08, 0, 2.6, 0.04, black);
  wall.wall(5, 2.3, 0, 2.6, 0.09, ink("logo-ink", 0xf5f0e1), ctx.flat);
  wall.box(5.2, 0.05, 0.05, 0, 3.9, 0.1, green, ctx.flat);
  wall.box(5.2, 0.05, 0.05, 0, 1.3, 0.1, green, ctx.flat);
  // Key and arc on the boards, a bench along the front wall, a rack of balls.
  const line = new THREE.MeshBasicMaterial({ color: 0xf5f0e1, transparent: true, opacity: 0.75, depthWrite: false });
  f.add(new THREE.RingGeometry(1.75, 1.82, 48, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), line, 18.6, 0.014, 18.4, ctx.flat);
  f.add(new THREE.RingGeometry(3.95, 4.03, 64, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), line, 18.6, 0.014, 17.6, ctx.flat);
  f.box(5, 0.08, 0.5, 18.6, 0.46, HQ_FRONT - 0.5, oak);
  for (const x of [16.4, 20.8]) f.box(0.1, 0.44, 0.44, x, 0.22, HQ_FRONT - 0.5, black);
  f.solid(16, 21.2, HQ_FRONT - 0.8, HQ_FRONT);
  const br = new Frame(ctx, C.x + 24.9, C.z + 21.3, YAW.north);
  for (let r = 0; r < 3; r++) {
    br.box(1.5, 0.05, 0.36, 0, 0.35 + r * 0.42, 0, rail);
    for (let i = 0; i < 5; i++) br.add(new THREE.SphereGeometry(0.12, 12, 10), skin, -0.56 + i * 0.28, 0.5 + r * 0.42, 0);
  }
  f.solid(24.1, 25.7, 21, 21.6);
  f.wall(4.6, 0.8, 18.6, 3.6, HQ_FRONT - 0.03, neon(ctx, "BALL TILL THE SACK FULL", "#39ff14", { w: 1024, h: 178, border: false }), ctx.flat, Math.PI);
  see(17.1, 19.9, 18.6, 15.4, "hoops");
  see(20.3, 20.1, 18.6, 15.4, "hoops");

  return {
    dress: { ...at(dressX, 10), glassZ: C.z + Z0, minX: C.x + gx0, maxX: C.x + gx1 },
    stall: at(-FAR + 2.1, 11.45),
    lab: at(-FAR + 2.1, 18.5),
    design,
    tv: at(23.2, 11.6),
    coffee: { ...at(15.2, 11), keepX: C.x + 15.2, keepZ: C.z + 9.1 },
    tables,
    popshot: { ...at(18.6, back + 2.7), hoop: { x: C.x + 18.6, y: 1.98, z: C.z + back + 0.42 } },
    shooters: [at(xs[0]!, back + 2.65), at(xs[2]!, back + 2.65)],
    looks,
    partitions,
  };
}

/** A painted material's picture, repeated so its bricks come out half the size. It follows the original in when that loads. */
function fine(from: THREE.CanvasTexture) {
  const t = new THREE.CanvasTexture(from.image as HTMLCanvasElement);
  t.colorSpace = from.colorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.setScalar(2.5);
  void photosReady().then(() => {
    t.dispose();
    t.image = from.image as HTMLCanvasElement;
    t.needsUpdate = true;
  });
  return t;
}

/** One of Benji's fits on a dark green card. */
function poster(id: string) {
  const c = document.createElement("canvas");
  c.width = 312;
  c.height = 512;
  const g = c.getContext("2d")!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const k = g.createLinearGradient(0, 0, 0, 512);
  k.addColorStop(0, "#1c5a36");
  k.addColorStop(1, "#07130c");
  g.fillStyle = k;
  g.fillRect(0, 0, 312, 512);
  const img = new Image();
  img.onload = () => {
    const s = Math.min(290 / img.naturalWidth, 490 / img.naturalHeight);
    g.drawImage(img, 156 - (img.naturalWidth * s) / 2, 502 - img.naturalHeight * s, img.naturalWidth * s, img.naturalHeight * s);
    t.needsUpdate = true;
  };
  later(() => (img.src = `/game/apparel/previews/${id}.webp`));
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: 0xe9e6e0 });
}
