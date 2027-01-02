import * as THREE from "three";
import { tex } from "../gfx/tex";
import { lotSurface } from "./buildings";
import { addGround } from "./ground";
import { Frame, MAT, YAW, addSolid, emissiveMat, globeLamp, neon, planter, std, stringLights, type BuildCtx } from "./kit";
import { CURB, DECKS, PYRAMID_WALK, RIVER_Z, TOWER_YARD, deckAt, type Deck } from "./map";

/**
 * The outsides of the two high places: the doors at the foot of the Tower on Lamar and of the
 * Pyramid, and the decks up on top of them, built at their true height over the real city.
 */

/** Everything worth picking out from up there: a name for the glass, where it is, how high to look. */
export const VISTAS: { name: string; x: number; z: number; y: number; say: string }[] = [
  { name: "The Pyramid", x: 710, z: -178, y: 34, say: "The Lookout is up at the tip" },
  { name: "The Hernando de Soto Bridge", x: 625, z: -260, y: 28, say: "The big M, over to Arkansas" },
  { name: "Downtown", x: 200, z: 20, y: 30, say: "Front Street back to Danny Thomas" },
  { name: "Beale Street", x: -32, z: 93, y: 8, say: "Follow the neon" },
  { name: "FedExForum", x: -102, z: 173, y: 10, say: "Home of the Grizzlies" },
  { name: "AutoZone Park", x: 157, z: 173, y: 10, say: "Ball game downtown" },
  { name: "Tom Lee Park", x: -270, z: -176, y: 3, say: "Down along the river" },
  { name: "SackReligious HQ", x: -20, z: -172, y: 7, say: "The house that Sack built" },
  { name: "Big River Crossing", x: -452, z: -262, y: 14, say: "Walk to Arkansas" },
  { name: "National Civil Rights Museum", x: -372, z: 8, y: 6, say: "The Lorraine Motel" },
  { name: "Stax", x: -316, z: 239, y: 8, say: "Soulsville, U.S.A." },
  { name: "Sun Studio", x: 139, z: 419, y: 6, say: "Where the rock started rolling" },
  { name: "Crystal Palace", x: -345, z: 148, y: 8, say: "Skate night on South Third" },
  { name: "Mid-South Fair", x: 20, z: 760, y: 18, say: "The lights at the Fairgrounds" },
  { name: "The Memphis Zoo", x: 360, z: 740, y: 8, say: "Lions, tigers and bears in Overton Park" },
  { name: "The Pink Palace", x: 535, z: 710, y: 8, say: "A grocery man's dream house, all in pink marble" },
  { name: "Botanic Garden", x: 535, z: 821, y: 3, say: "The red bridge is the one in all the prom pictures" },
  { name: "Overton Park Shell", x: 390, z: 617, y: 6, say: "Where Elvis got paid the first time" },
  { name: "Shelby Farms", x: 477, z: 320, y: 3, say: "Bison. In Memphis. Look for the brown dots" },
  { name: "Adventure River", x: 478, z: 580, y: 12, say: "Geronimo, from a safe distance" },
  { name: "Halle Stadium", x: -203, z: 584, y: 4, say: "Track and field out on Mt. Moriah" },
  { name: "The Big Shoe", x: 376, z: 490, y: 4, say: "Lamar Avenue's biggest size" },
  { name: "The Lamar Theatre", x: 219, z: 484, y: 7, say: "Look for the marquee" },
  { name: "Libertyland", x: 60, z: 880, y: 14, say: "Every ride they ever had, and the ones you forgot" },
  { name: "Celebration Station", x: 215, z: 584, y: 8, say: "Karts, boats, cages and a slice" },
  { name: "Mall of Memphis", x: 35, z: 570, y: 8, say: "The ice is still down" },
  { name: "The Tower on Lamar", x: -366, z: 488, y: 38, say: "United Equipment, and a roof deck" },
];

const SIDES = [
  { word: "NORTH", dx: 1, dz: 0, yaw: YAW.west },
  { word: "EAST", dx: 0, dz: 1, yaw: YAW.north },
  { word: "SOUTH", dx: -1, dz: 0, yaw: YAW.east },
  { word: "WEST", dx: 0, dz: -1, yaw: YAW.south },
];

/** The plate on one side's rail: which way it looks, and what is out there. */
function plate(deck: Deck, i: number) {
  const s = SIDES[i]!;
  const near = VISTAS.filter((v) => !deckAt(v.x, v.z) || deckAt(v.x, v.z) !== deck)
    .map((v) => {
      const x = v.x - deck.x;
      const z = v.z - deck.z;
      const d = Math.hypot(x, z);
      return { v, d, cos: (x * s.dx + z * s.dz) / d, side: x * s.dz - z * s.dx };
    })
    .filter((v) => v.cos > 0.72)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    // Left to right, the way they lie as you stand at the rail.
    .sort((a, b) => b.side - a.side);
  const names = near.map((v) => v.v.name).join("   ·   ") || (s.word === "WEST" ? "The river   ·   Arkansas" : "Out past the edge of town");
  return tex(
    1024,
    160,
    (g, w, h) => {
      g.fillStyle = "#10161c";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#d8a93a";
      g.lineWidth = 6;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.textAlign = "center";
      g.fillStyle = "#ffd23a";
      g.font = "700 50px 'Arial Narrow', Arial, sans-serif";
      g.fillText(s.word, w / 2, 62);
      g.fillStyle = "#f5f0e1";
      let px = 42;
      do g.font = `600 ${px--}px 'Arial Narrow', Arial, sans-serif`;
      while (g.measureText(names).width > w - 60 && px > 18);
      g.fillText(names, w / 2, 122);
    },
    { repeat: false },
  );
}

/** Rails, plates, scopes, seats and lights, and the floor he stands on. */
export function dressDeck(ctx: BuildCtx, deck: Deck) {
  const { x, z, half: H, y } = deck;
  const steel = MAT.black();
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8d0e0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const planks = std(deck.id === "tower" ? 0x7a5a3c : 0x5c6670, 0.8);
  const rim = emissiveMat(ctx, deck.id === "tower" ? 0xffc070 : 0x9fd8ff, 0.5, 2.6);
  addGround({ minX: x - H, maxX: x + H, minZ: z - H, maxZ: z + H, y });
  const c = deck.core;
  if (deck.id === "pyramid") {
    // A gallery hung round the tip, on brackets off the steel.
    const w = H - 8;
    for (const s of [-1, 1]) {
      ctx.solid.box(w, 0.4, H * 2, x + s * (8 + w / 2), y - 0.2, z, planks);
      ctx.solid.box(16, 0.4, w, x, y - 0.2, z + s * (8 + w / 2), planks);
      for (let k = -2; k <= 2; k++) {
        ctx.solid.add(new THREE.BoxGeometry(0.35, 5.4, 0.35), steel, x + s * (H - 1.7), y - 2.2, z + k * 4.6, 0, 0, s * -0.7);
        ctx.solid.add(new THREE.BoxGeometry(0.35, 5.4, 0.35), steel, x + k * 4.6, y - 2.2, z + s * (H - 1.7), 0, s * 0.7);
      }
    }
    // The glass room in the middle, warm inside, with the elevator doors in the city side.
    const lit = emissiveMat(ctx, 0xffc98a, 0.25, 0.9);
    ctx.solid.box(15.6, 3.1, 15.6, x, y + 1.55, z, MAT.glassDark());
    for (const s of [-1, 1])
      for (let k = -2; k <= 2; k++) {
        ctx.solid.box(0.12, 2.3, 2.2, x + s * 7.8, y + 1.6, z + k * 3 , lit);
        ctx.solid.box(2.2, 2.3, 0.12, x + k * 3, y + 1.6, z + s * 7.8, lit);
      }
    ctx.solid.box(16.4, 0.3, 16.4, x, y + 3.2, z, steel);
    const f = new Frame(ctx, x - 7.86, z, YAW.west);
    f.box(3.2, 2.8, 0.2, 0, y + 1.4, 0.06, MAT.chrome());
    f.box(0.06, 2.6, 0.06, 0, y + 1.3, 0.18, steel);
    f.wall(6, 0.75, 0, y + 3.75, 0.3, neon(ctx, "THE LOOKOUT", "#9fd8ff", { w: 768, h: 96, border: false }), ctx.flat);
  } else {
    ctx.solid.flat(H * 2 - 0.2, H * 2 - 0.2, x, y + 0.02, z, planks);
    const f = new Frame(ctx, (c.minX + c.maxX) / 2, c.minZ, YAW.north);
    f.box(4, 3.4, 4, 0, y + 1.7, -2, std(0xb0a080, 0.9));
    f.box(2.3, 2.6, 0.16, 0, y + 1.3, 0.05, MAT.chrome());
    f.box(0.06, 2.4, 0.06, 0, y + 1.2, 0.16, steel);
    f.wall(3.7, 0.7, 0, y + 3, 0.1, neon(ctx, "ROOF DECK", "#ffd23a", { w: 640, h: 128, border: false }), ctx.flat);
    // Bulbs strung corner to corner off the elevator house, chairs and a planter in each back corner.
    const top = y + 3.9;
    for (const [px, pz] of [[1, 1], [1, -1], [-1, -1]] as const) {
      ctx.solid.box(0.1, 3.9, 0.1, x + px * (H - 0.35), y + 1.95, z + pz * (H - 0.35), steel);
      stringLights(ctx, x - 1, top, z + 1, x + px * (H - 0.35), top, z + pz * (H - 0.35), 0.5, 0.8);
    }
    planter(ctx, x + H - 1.3, z, y);
    planter(ctx, x - H + 1.1, z - H + 1.3, y);
  }
  // Glass to the waist, a steel rail over it, a line of light under it.
  SIDES.forEach((s, i) => {
    const across = s.dx !== 0;
    const ex = x + s.dx * (H - 0.08);
    const ez = z + s.dz * (H - 0.08);
    const w = across ? 0.08 : H * 2;
    const d = across ? H * 2 : 0.08;
    ctx.solid.box(w, 0.08, d, ex, y + 1.12, ez, steel);
    ctx.flat.box(across ? 0.03 : w, 0.98, across ? d : 0.03, ex, y + 0.58, ez, glass);
    ctx.flat.box(across ? 0.05 : w, 0.07, across ? d : 0.05, ex + s.dx * 0.12, y - 0.02, ez + s.dz * 0.12, rim);
    for (let k = -3; k <= 3; k++) ctx.solid.box(0.07, 1.12, 0.07, ex + (across ? 0 : (k * H) / 3), y + 0.56, ez + (across ? (k * H) / 3 : 0), steel);
    const m = new THREE.MeshStandardMaterial({ map: plate(deck, i), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.35 });
    m.emissiveMap = m.map;
    // Tipped back on the rail like a lectern, read from inside.
    ctx.flat.add(new THREE.PlaneGeometry(3.4, 0.53), m, ex - s.dx * 0.32, y + 1.12, ez - s.dz * 0.32, s.yaw, -0.85);
    ctx.lamps.push({ x: ex - s.dx, y: y + 3, z: ez - s.dz, color: 0xffd8a0 });
  });
  for (const p of deck.scopes) {
    ctx.solid.cyl(0.07, 0.12, 1.15, p.x, y + 0.57, p.z, steel, 10);
    ctx.solid.box(0.42, 0.3, 0.6, p.x, y + 1.32, p.z, std(0x2a6a8a, 0.35, 0.6));
    ctx.solid.box(0.44, 0.06, 0.62, p.x, y + 1.32, p.z, MAT.gold());
  }
}

/** What keeps him up there: the edge, and whatever stands in the middle. */
export function deckSolids(deck: Deck) {
  const { x, z, half: H, core } = deck;
  const e = H - 0.35;
  return {
    /** All of it, for his feet. */
    all: [
      core,
      { minX: x + e, maxX: x + e + 40, minZ: z - 60, maxZ: z + 60 },
      { minX: x - e - 40, maxX: x - e, minZ: z - 60, maxZ: z + 60 },
      { minX: x - 60, maxX: x + 60, minZ: z + e, maxZ: z + e + 40 },
      { minX: x - 60, maxX: x + 60, minZ: z - e - 40, maxZ: z - e },
      ...deck.scopes.map((p) => ({ minX: p.x - 0.25, maxX: p.x + 0.25, minZ: p.z - 0.3, maxZ: p.z + 0.3 })),
    ],
    /** Only what the camera cannot see through: it may hang out past the rail. */
    lens: [core],
  };
}

/** The Tower's front doors: a canopy, the bill, and the light coming out of the hall. */
export function towerFront(ctx: BuildCtx, f: Frame) {
  const T = TOWER_YARD.tower;
  const Y0 = CURB;
  const z = T.lz + T.half;
  f.box(6.4, 4.2, 0.24, T.lx, Y0 + 2.1, z + 0.08, MAT.black());
  for (const s of [-1, 1]) {
    f.box(1.7, 3, 0.1, T.lx + s * 0.92, Y0 + 1.5, z + 0.24, emissiveMat(ctx, 0xff8ad0, 0.35, 1.3));
    f.box(0.08, 3, 0.16, T.lx + s * 1.82, Y0 + 1.5, z + 0.26, MAT.chrome());
    f.box(0.06, 0.7, 0.08, T.lx + s * 0.16, Y0 + 1.35, z + 0.33, MAT.gold());
    f.box(0.95, 1.9, 0.08, T.lx + s * 2.52, Y0 + 1.7, z + 0.24, emissiveMat(ctx, s > 0 ? 0xffd23a : 0x5ae0ff, 0.3, 1.1));
  }
  f.box(7.4, 0.36, 2.4, T.lx, Y0 + 4.2, z + 1.2, MAT.black());
  f.box(7.44, 0.08, 2.44, T.lx, Y0 + 4.02, z + 1.2, emissiveMat(ctx, 0xffd23a, 0.6, 2.6), ctx.flat);
  f.wall(7.2, 1.35, T.lx, Y0 + 5.1, z + 2.2, neon(ctx, "CONCERTS TONIGHT", "#ffd23a", { sub: "THE HALL · ROOF DECK OPEN", w: 1024, h: 192 }), ctx.flat);
  f.box(7.2, 1.45, 0.12, T.lx, Y0 + 5.1, z + 2.1, MAT.black());
  f.lamp(T.lx, Y0 + 3.6, z + 1.6, 0xffb0e0);
}

/** The walk under the bridge to the Pyramid, and the doors at the end of it. */
export function pyramidApproach(ctx: BuildCtx) {
  const Y0 = CURB;
  const W = PYRAMID_WALK;
  const P = DECKS.pyramid;
  lotSurface(ctx, { minX: 614, maxX: 661.4, minZ: RIVER_Z, maxZ: -145.6 }, "pavers");
  lotSurface(ctx, { minX: 656, maxX: 661.4, minZ: -145.6, maxZ: -133.5 }, "pavers");
  addGround({ minX: 655.5, maxX: 663, minZ: RIVER_Z, maxZ: -133.5, y: Y0 });
  // The river side: the wall down to the water and the same rail as the rest of the front.
  ctx.solid.wall(48, 2.2, 638, Y0 - 1.1, RIVER_Z, MAT.brick("#3a3632", 5), YAW.north, 6, 1);
  for (const y of [1.08, 0.6]) ctx.solid.box(59, 0.08, 0.08, 632, Y0 + y, RIVER_Z + 0.5, MAT.black());
  for (let x = 603; x <= 661; x += 2.4) ctx.solid.box(0.1, 1.1, 0.1, x, Y0 + 0.55, RIVER_Z + 0.5, MAT.black());
  // The feet of the bridge come down in the walk.
  for (const z of [-174, -140]) addSolid(ctx, 623.3, 626.7, z - 1.7, z + 1.7);
  for (let x = 636; x < 652; x += 7.5)
    for (const s of [-1, 1]) {
      globeLamp(ctx, x, P.z + s * 9, Y0, 0xffd9a0);
      planter(ctx, x + 3.6, P.z + s * 9, Y0);
      addSolid(ctx, x + 3, x + 4.2, P.z + s * 9 - 0.6, P.z + s * 9 + 0.6);
    }
  // A timber and stone lodge front, let into the foot of the glass.
  const f = new Frame(ctx, 655.6, P.z, YAW.west);
  const stone = MAT.brick("#9a9080", 43);
  const log = std(0x9a6a40, 0.85);
  f.box(22, 9, 11, 0, Y0 + 4.5, -5.5, std(0x8a6242, 0.9));
  for (let y = 0.5; y < 9; y += 0.62) f.box(22.1, 0.07, 0.08, 0, Y0 + y, 0.02, std(0x4a3220, 1));
  for (const s of [-1, 1]) {
    f.box(3, 10, 1.6, s * 10, Y0 + 5, 0, stone);
    f.box(0.9, 8.4, 0.9, s * 5.2, Y0 + 4.2, 0.5, log);
    f.box(3.4, 3.4, 0.14, s * 7.2, Y0 + 2.5, 0.06, emissiveMat(ctx, 0xffc27a, 0.4, 1.3));
    f.add(new THREE.BoxGeometry(12.6, 0.7, 2), log, s * 5.7, Y0 + 10.6, 0.2, ctx.solid, 0, 0, s * -0.32);
    f.box(1.9, 3.6, 0.12, s * 1.04, Y0 + 1.8, 0.1, emissiveMat(ctx, 0xffe0a8, 0.5, 1.6));
    f.box(0.08, 0.9, 0.12, s * 0.2, Y0 + 1.7, 0.2, MAT.gold());
  }
  f.box(4.6, 0.3, 0.5, 0, Y0 + 3.85, 0.2, log);
  f.box(18.4, 0.8, 1, 0, Y0 + 8.4, 0.3, log);
  f.box(15.6, 3.1, 0.2, 0, Y0 + 6.1, 0.24, std(0x14201a, 0.7));
  f.wall(15, 2.8, 0, Y0 + 6.1, 0.38, neon(ctx, "BASS PRO SHOPS", "#ffd23a", { sub: "AT THE PYRAMID · ELEVATOR TO THE LOOKOUT", w: 1280, h: 256, border: false }), ctx.flat);
  f.lamp(0, Y0 + 4.6, 3, 0xffd0a0);
  addSolid(ctx, 655.4, W.maxX + 4, P.z - 11.6, P.z + 11.6);
}
