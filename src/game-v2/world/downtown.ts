import { HISTORY, buildMarker } from "./markers";
import * as THREE from "three";
import { Batch } from "../gfx/batch";
import { leafMat, plume } from "../gfx/foliage";
import { paintMat, tex } from "../gfx/tex";
import { midrise, lotSurface, tower } from "./buildings";
import { Frame, MAT, YAW, addSolid, tiledBox, bench, crownMat, emissiveMat, globeLamp, neon, painted, poolMat, sign, std, storefront, tree, type BuildCtx } from "./kit";
import { CURB, EDGE, RIVER_Z, ROAD_HALF, STREETS_X, STREETS_Z, WORLD, rect, type Rect } from "./map";

const Y0 = CURB;

/**
 * More of the real Memphis: the towers that make the skyline, at their real heights and on
 * their real corners; the studios on Union and in Soulsville; St. Jude's gold dome; Central
 * Station and the Arcade at the foot of South Main; and the trolley line up Main Street.
 */

/** Main Street, where the trolley runs. */
export const MAIN_Z = STREETS_Z[2];
/** The stops, south to north, as they come along Main. */
export const TROLLEY_STOPS = [
  { x: -316, name: "Civil Rights Museum" },
  { x: -92, name: "Beale Street" },
  { x: 98, name: "Union Avenue" },
  { x: 274, name: "Court Square" },
  { x: 446, name: "Civic Center" },
] as const;
export const TROLLEY_ENDS = { min: -384, max: 526 };

/** Where the new places are, for the map, the doors and the rides. */
export const PLACES = {
  sun: { x: 139, z: 419, door: { x: 137, z: 419 } },
  stax: { x: -316, z: 240, door: { x: -316, z: 237.6 } },
  stjude: { x: 578, z: 318 },
  arcade: { x: -401, z: 20, door: { x: -398.6, z: 24 } },
  station: { x: -401, z: -44 },
  sterick: { x: 268, z: 139 },
} as const;

/** The plaques: a real thing that happened where he is standing. */
export const MARKERS: { id: string; x: number; z: number; title: string; text: string }[] = [
  { id: "beale", x: -55.6, z: 66, title: "Beale Street", text: "Congress named Beale the Home of the Blues in 1977. W.C. Handy put it on the map with \"Beale Street Blues\" in 1916." },
  { id: "peabody", x: 121, z: 101, title: "The Peabody Ducks", text: "They have marched to the hotel's fountain since 1933. Edward Pembroke, once a circus trainer, taught them how in 1940 and was Duckmaster for fifty years." },
  { id: "sterick", x: 252.4, z: 122.6, title: "Sterick Building", text: "Opened in 1930: 29 stories of Gothic stone, and the tallest building in the South until 1957." },
  { id: "court", x: 296, z: -1.4, title: "Court Square", text: "One of the city's first public squares. The white tower over it is Lincoln American, one of the first steel-frame skyscrapers in Memphis, finished in 1924." },
  { id: "sun", x: 137.4, z: 440, title: "Sun Studio", text: "Sam Phillips opened his recording service here on January 3, 1950. Four years later it put out Elvis Presley's first record." },
  { id: "stax", x: -302, z: 237.8, title: "Stax", text: "An old movie theater on McLemore became a studio in 1960. The marquee said it plain: Soulsville U.S.A." },
  { id: "stjude", x: 541.6, z: 300, title: "St. Jude", text: "Danny Thomas opened St. Jude Children's Research Hospital on February 4, 1962, with nine thousand people looking on." },
  { id: "lorraine", x: -345, z: -1.6, title: "The Lorraine Motel", text: "Dr. Martin Luther King Jr. was killed here on April 4, 1968. Since 1991 it has been the National Civil Rights Museum." },
  { id: "tomlee", x: -236, z: -193.2, title: "Tom Lee", text: "In 1925 a river worker named Tom Lee, who could not swim, pulled 32 people from the Mississippi when their steamer went over. The park carries his name." },
  { id: "mbridge", x: 150, z: -193.2, title: "The M Bridge", text: "The Hernando de Soto Bridge opened in 1973. Its two arches make the M. The Mighty Lights came on in 2018." },
];

/** The brass notes in the walk on Beale, one for each of the names. */
export const NOTES: { name: string; line: string }[] = [
  { name: "W.C. Handy", line: "Father of the Blues" },
  { name: "B.B. King", line: "The Beale Street Blues Boy" },
  { name: "Memphis Minnie", line: "Guitar, and nobody better" },
  { name: "Rufus Thomas", line: "Do the Funky Chicken" },
  { name: "Albert King", line: "Left-handed, upside down" },
  { name: "Rosco Gordon", line: "That Rosco rhythm" },
  { name: "Muddy Waters", line: "Played these rooms" },
  { name: "Louis Armstrong", line: "Blew his horn on Beale" },
  { name: "Howlin' Wolf", line: "Out of West Memphis" },
  { name: "Elvis Presley", line: "Came here to listen" },
  { name: "Isaac Hayes", line: "Soulsville's own" },
  { name: "Al Green", line: "Memphis soul" },
];
export const NOTE_AT = NOTES.map((_, i) => ({
  x: STREETS_X[3] + (i % 2 ? 1 : -1) * (ROAD_HALF + 2.5),
  z: STREETS_Z[3] + 17 + i * 12.4 + (Math.abs(STREETS_Z[3] + 17 + i * 12.4 - STREETS_Z[4]) < 9 ? 9 : 0),
}));

/**
 * Spend the dice an ordinary block would have, and build nothing: a landmark put in the place of
 * one leaves every other block in the city exactly as it was.
 */
export function insteadOf(ctx: BuildCtx, ordinary: (c: BuildCtx) => void, build: () => void) {
  const blind: BuildCtx = { ...ctx, solid: new Batch(), ground: new Batch(), flat: new Batch(), solids: [], lamps: [] };
  ordinary(blind);
  build();
}

// ------------------------------------------------------------------ towers

/** The Sterick Building at Madison and B.B. King: pale Gothic stone stepping back to a green roof. */
export function sterick(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "concrete");
  const w = 27;
  const x0 = L.minX + 1;
  const z0 = L.minZ + 1;
  const cx = x0 + w / 2;
  const cz = z0 + w / 2;
  tower(ctx, rect(x0, x0 + w, z0, z0 + w), 78, "white", { accent: "#1c1c1f", variant: 2 });
  const stone = std(0xe6e0d2, 0.75);
  const step = (y: number, h: number, k: number) => {
    const s = w * k;
    ctx.solid.box(s, h, s, cx, Y0 + y + h / 2, cz, stone);
    // Lancet windows, drawn dark up each face.
    const dark = emissiveMat(ctx, 0xffd9a0, 0.06, 0.8);
    for (let i = -2; i <= 2; i++)
      for (const [dx, dz, yaw] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {
        const off = (i * s) / 5.6;
        ctx.flat.wall(1.1, h * 0.72, cx + (dx ? dx * (s / 2 + 0.03) : off), Y0 + y + h / 2, cz + (dz ? dz * (s / 2 + 0.03) : off), dark, yaw);
      }
    // Pinnacles on the corners.
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      ctx.solid.box(1.2, 3.4, 1.2, cx + a * (s / 2 - 0.5), Y0 + y + h + 1, cz + b * (s / 2 - 0.5), stone);
      ctx.solid.add(new THREE.ConeGeometry(0.9, 2.4, 4), stone, cx + a * (s / 2 - 0.5), Y0 + y + h + 3.8, cz + b * (s / 2 - 0.5), Math.PI / 4);
    }
  };
  step(78, 13, 0.78);
  step(91, 9, 0.56);
  const green = std(0x3f7a62, 0.6, 0.2);
  ctx.solid.add(new THREE.ConeGeometry(w * 0.4, 11, 4), green, cx, Y0 + 105.5, cz, Math.PI / 4);
  ctx.solid.cyl(0.1, 0.1, 6, cx, Y0 + 113, cz, MAT.steel(), 5);
  // Ribs the whole way up, which is what makes it Gothic from the street.
  for (let i = 0; i <= 6; i++) {
    const o = -w / 2 + (i * w) / 6;
    ctx.solid.box(0.7, 72, 0.5, cx + o, Y0 + 42, z0 - 0.2, stone);
    ctx.solid.box(0.5, 72, 0.7, x0 - 0.2, Y0 + 42, cz + o, stone);
  }
  const f = new Frame(ctx, x0, cz, YAW.west);
  f.wall(11, 1.3, 0, Y0 + 5.9, 0.4, sign("STERICK BUILDING", "#f3e9c8", "#2a2622", { sub: "EST. 1930", w: 768, h: 92 }), ctx.flat);
  // The rest of the block.
  midrise(ctx, rect(L.minX + 34, L.maxX - 2, L.minZ + 1, L.minZ + 27), 18, "brickCream", { shops: ["north"], accent: 0x1d2f55, variant: 1 });
  midrise(ctx, rect(L.minX + 1, L.minX + 40, L.maxZ - 30, L.maxZ - 1), 22, "brickBrown", { shops: ["south", "west"], accent: 0x5a3a12, variant: 2 });
  tower(ctx, rect(L.maxX - 38, L.maxX - 6, L.maxZ - 32, L.maxZ - 4), 46, "tan", { crown: "flat", variant: 0 });
  for (let x = L.minX + 6; x < L.maxX - 4; x += 14) tree(ctx, x, (L.minZ + L.maxZ) / 2, 1.2, Y0);
}

/** First Horizon's white slab at Madison, with its name along the top. */
export function firstHorizon(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "plaza");
  const r = rect(L.maxX - 26, L.maxX - 2, L.minZ + 6, L.maxZ - 8);
  tower(ctx, r, 101, "white", { crown: "band", band: 0xcfe4ff, variant: 0 });
  const cz = (r.minZ + r.maxZ) / 2;
  const cx = (r.minX + r.maxX) / 2;
  const name = neon(ctx, "FIRST HORIZON", "#6ab0ff", { w: 768, h: 128, border: false });
  ctx.flat.wall(18, 3, r.maxX + 0.3, Y0 + 95, cz, name, YAW.east);
  ctx.flat.wall(18, 3, r.minX - 0.3, Y0 + 95, cz, name, YAW.west);
  ctx.flat.wall(18, 3, cx, Y0 + 95, r.minZ - 0.3, name, YAW.north);
  midrise(ctx, rect(L.minX + 1, r.minX - 3, L.minZ + 1, L.maxZ - 1), 12, "brickCream", { shops: ["west", "north"], accent: 0x1d2f55, variant: 0 });
}

/** One Commerce Square on Monroe at Main: dark glass, thirty floors. */
export function commerceSquare(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "plaza");
  const r = rect(L.minX + 2, L.minX + 26, L.maxZ - 26, L.maxZ - 2);
  tower(ctx, r, 121, "glassDark", { crown: "setback", variant: 2 });
  ctx.flat.wall(16, 2.4, r.minX - 0.3, Y0 + 116, (r.minZ + r.maxZ) / 2, neon(ctx, "ONE COMMERCE", "#ffd23a", { w: 768, h: 116, border: false }), YAW.west);
  midrise(ctx, rect(L.minX + 1, L.maxX - 1, L.minZ + 1, r.minZ - 3), 15, "brickRed", { shops: ["north", "east"], accent: 0x7a1f1f, variant: 1 });
  for (const z of [L.maxZ - 6, L.maxZ - 16]) tree(ctx, L.maxX - 6, z, 1.1, Y0);
  bench(ctx, L.maxX - 9, L.maxZ - 10, YAW.south, Y0);
}

/** 50 North Front: pink granite and a pointed crown, lit at night over the river. */
export function northFront(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "plaza");
  const s = 26;
  const r = rect(L.minX + 4, L.minX + 4 + s, L.minZ + 2, L.minZ + 2 + s);
  tower(ctx, r, 104, "tan", { variant: 1 });
  const cx = (r.minX + r.maxX) / 2;
  const cz = (r.minZ + r.maxZ) / 2;
  const f = std(0xb08a72, 0.7);
  ctx.solid.box(s * 0.74, 7, s * 0.74, cx, Y0 + 107.5, cz, f);
  ctx.solid.add(new THREE.ConeGeometry(s * 0.56, 13, 4), std(0x5a6e6a, 0.45, 0.4), cx, Y0 + 117.5, cz, Math.PI / 4);
  ctx.solid.box(s * 0.76, 0.6, s * 0.76, cx, Y0 + 111, cz, emissiveMat(ctx, 0xffd9a0, 0.1, 1.7));
  // The Falls and Cotton Row side of the block: old brick to Front Street.
  midrise(ctx, rect(r.maxX + 5, L.maxX - 40, L.minZ + 1, L.maxZ - 2), 20, "brickRed", { shops: ["north", "south"], accent: 0x1f4a2c, variant: 2 });
  tower(ctx, rect(L.maxX - 32, L.maxX - 4, L.minZ + 3, L.maxZ - 6), 58, "concrete", { crown: "band", band: 0xffc878, variant: 1 });
}

/** Lincoln American Tower on the north side of Court Square: slim white terra-cotta, 1924. */
export function lincolnAmerican(ctx: BuildCtx, x: number, z: number) {
  const w = 14;
  tower(ctx, rect(x - w / 2, x + w / 2, z - w / 2, z + w / 2), 66, "white", { variant: 1, accent: "#1f4a2c" });
  const stone = std(0xf0ebdf, 0.6);
  for (const [y, k, h] of [[66, 0.76, 8], [74, 0.54, 7], [81, 0.34, 5]] as const) {
    ctx.solid.box(w * k, h, w * k, x, Y0 + y + h / 2, z, stone);
    ctx.solid.box(w * k + 0.5, 0.4, w * k + 0.5, x, Y0 + y + h, z, emissiveMat(ctx, 0xffe2b0, 0.1, 1.6));
  }
  ctx.solid.cyl(0.08, 0.08, 7, x, Y0 + 89.5, z, MAT.steel(), 5);
}

// ------------------------------------------------------------------ music

/** A guitar the size of a car, hung over a door. */
function bigGuitar(ctx: BuildCtx, f: Frame, lx: number, y: number, lz: number, color: number) {
  const body = new THREE.Shape();
  body.moveTo(0, -1.25);
  body.bezierCurveTo(1.15, -1.3, 1.25, -0.2, 0.62, 0);
  body.bezierCurveTo(1.05, 0.28, 0.82, 1.05, 0.12, 0.9);
  body.lineTo(-0.12, 0.9);
  body.bezierCurveTo(-0.82, 1.05, -1.05, 0.28, -0.62, 0);
  body.bezierCurveTo(-1.25, -0.2, -1.15, -1.3, 0, -1.25);
  const g = new THREE.ExtrudeGeometry(body, { depth: 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -0.12);
  const lean = 0.5;
  f.add(g, std(color, 0.25, 0.2), lx, y, lz, ctx.solid, 0, 0, lean);
  const up = (d: number) => [lx - Math.sin(lean) * d, y + Math.cos(lean) * d] as const;
  const [nx, ny] = up(2.2);
  f.add(new THREE.BoxGeometry(0.2, 2.9, 0.1), std(0x2a1a10, 0.5), nx, ny, lz + 0.12, ctx.solid, 0, 0, lean);
  const [hx, hy] = up(3.85);
  f.add(new THREE.BoxGeometry(0.42, 0.7, 0.12), MAT.black(), hx, hy, lz + 0.12, ctx.solid, 0, 0, lean);
  f.add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20), MAT.black(), lx, y + 0.05, lz + 0.2, ctx.solid, 0, Math.PI / 2);
  for (let i = -2; i <= 2; i++) f.add(new THREE.BoxGeometry(0.014, 3.9, 0.014), MAT.chrome(), lx - Math.sin(lean) * 1.4 + i * 0.035, y + Math.cos(lean) * 1.4, lz + 0.24, ctx.solid, 0, 0, lean);
}

/** Sun Studio, the little brick storefront on Union, and the corner cafe it leans on. */
/** Studio windows already painted, one of each per city. */
/** A studio's front window: gold records on the wall, guitars on their stands, a microphone in the light. */
const windows = new WeakMap<BuildCtx, Map<string, THREE.Material>>();
function studioWindow(ctx: BuildCtx, name: string, tint: string) {
  const made = windows.get(ctx) ?? new Map<string, THREE.Material>();
  windows.set(ctx, made);
  const had = made.get(name);
  if (had) return had;
  const draw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, tint);
    bg.addColorStop(1, "#1a0d06");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = 70 + i * ((w - 140) / 8);
      const y = 92 + (i % 2) * 58;
      g.fillStyle = "#2a1608";
      g.fillRect(x - 36, y - 36, 72, 72);
      g.fillStyle = "#f0b93a";
      g.beginPath();
      g.arc(x, y, 29, 0, 7);
      g.fill();
      g.strokeStyle = "rgba(110,66,8,.6)";
      g.lineWidth = 1.5;
      for (const r of [13, 18, 23, 27]) {
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.stroke();
      }
      g.fillStyle = i % 3 === 0 ? "#b3261c" : i % 3 === 1 ? "#f4ead2" : "#1d3f9a";
      g.beginPath();
      g.arc(x, y, 9, 0, 7);
      g.fill();
    }
    ["#b3261c", "#d98a2a", "#1f1a18", "#2a6a5a", "#e8dcc0"].forEach((c, i) => {
      const x = 104 + i * ((w - 208) / 4) + (i > 2 ? 16 : -16);
      const y = h - 112;
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y + 26, 34, 30, 0, 0, 7);
      g.ellipse(x, y - 14, 25, 24, 0, 0, 7);
      g.fill();
      g.fillStyle = "#140a04";
      g.beginPath();
      g.arc(x, y, 10, 0, 7);
      g.fill();
      g.fillRect(x - 13, y + 26, 26, 6);
      g.fillStyle = "#4a2a12";
      g.fillRect(x - 5, y - 132, 10, 122);
      g.fillRect(x - 9, y - 156, 18, 28);
      g.strokeStyle = "rgba(255,240,210,.7)";
      g.lineWidth = 0.8;
      for (const s of [-3, -1, 1, 3]) {
        g.beginPath();
        g.moveTo(x + s, y - 140);
        g.lineTo(x + s, y + 28);
        g.stroke();
      }
    });
    // The old ribbon microphone, dead centre.
    g.fillStyle = "#d9dde2";
    g.fillRect(w / 2 - 3, h - 178, 6, 178);
    g.beginPath();
    g.roundRect(w / 2 - 20, h - 238, 40, 64, 18);
    g.fill();
    g.fillStyle = "#4a5058";
    for (let i = 0; i < 6; i++) g.fillRect(w / 2 - 16, h - 228 + i * 8, 32, 3);
    g.fillStyle = "#17110d";
    for (let i = 0; i <= 4; i++) g.fillRect((i * (w - 12)) / 4, 0, 12, h);
    g.fillRect(0, 0, w, 14);
    g.fillRect(0, h - 26, w, 26);
  };
  const map = tex(1024, 420, draw, { repeat: false });
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.3 });
  mat.name = name;
  ctx.glow.emissive(mat, 0.4, 0.9);
  made.set(name, mat);
  return mat;
}

export function sunStudio(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "concrete");
  const z0 = PLACES.sun.z;
  const f = new Frame(ctx, L.minX, z0, YAW.west);
  // The cafe on the corner: two floors. The studio beside it: one, and narrow.
  midrise(ctx, rect(L.minX, L.minX + 15, z0 + 4.4, z0 + 17), 8.4, "brickRed", { shops: ["west"], accent: 0xd8a93a, variant: 1 });
  f.box(8.8, 5, 14, 0, Y0 + 2.5, -7, MAT.brick("#8a4632", 3));
  f.box(9, 0.4, 14.2, 0, Y0 + 5.1, -7, MAT.darkConcrete());
  f.solid(-4.4, 4.4, -14, 0);
  const win = studioWindow(ctx, "sun-window", "#8a5a22");
  f.wall(8, 3.2, 0, Y0 + 1.75, 0.05, win, ctx.solid, 0, 1, 1);
  f.box(1.2, 2.4, 0.12, 0, Y0 + 1.2, 0.1, std(0x2a4a7a, 0.5));
  f.wall(1, 0.3, 0, Y0 + 2.72, 0.14, neon(ctx, "RECORDING", "#ff3b3b", { w: 256, h: 64 }), ctx.flat);
  // The yellow disc out front with its name round it.
  const disc = new THREE.MeshBasicMaterial({
    toneMapped: false,
    map: tex(512, 512, (g, w, h) => {
      g.fillStyle = "#1a1206";
      g.fillRect(0, 0, w, h);
      g.translate(w / 2, h / 2);
      g.fillStyle = "#f7c51e";
      g.beginPath();
      g.arc(0, 0, 246, 0, 7);
      g.fill();
      g.strokeStyle = "#4a2a0a";
      g.lineWidth = 12;
      g.beginPath();
      g.arc(0, 0, 226, 0, 7);
      g.stroke();
      // Rays.
      g.fillStyle = "#e8902a";
      for (let i = 0; i < 24; i++) {
        g.save();
        g.rotate((i / 24) * Math.PI * 2);
        g.beginPath();
        g.moveTo(-9, -92);
        g.lineTo(0, -206);
        g.lineTo(9, -92);
        g.fill();
        g.restore();
      }
      g.fillStyle = "#4a2a0a";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillRect(-206, -64, 412, 128);
      g.fillStyle = "#ffd84a";
      g.font = '400 118px "Bebas Neue", Impact, sans-serif';
      g.fillText("SUN STUDIO", 0, 8, 384);
    }, { repeat: false }),
  });
  f.add(new THREE.CylinderGeometry(1.7, 1.7, 0.24, 36), std(0x4a2a0a, 0.5), 0, Y0 + 7.1, 1, ctx.solid, 0, Math.PI / 2);
  f.add(new THREE.CircleGeometry(1.62, 36), disc, 0, Y0 + 7.1, 1.14, ctx.flat);
  f.box(0.12, 1.4, 0.12, 0, Y0 + 5.7, 0.9, MAT.black());
  f.lamp(0, Y0 + 5, 1.6, 0xffd23a);
  f.flat(8, 6, 0, Y0 + 0.02, 2.4, poolMat(ctx, 0xffd06a, 0.45), ctx.flat);
  bigGuitar(ctx, f, 5.6, Y0 + 6, 0.9, 0xb3261c);
  // Its neighbours down Union: garages and body shops, as they always were.
  midrise(ctx, rect(L.minX, L.minX + 18, L.minZ, z0 - 4.8), 7.5, "brickBrown", { shops: ["west"], accent: 0x2b2b2e, variant: 0, sign: { text: "UNION AVE GARAGE", color: "#ffb400", face: "west", y: 5.6, w: 9 } });
  midrise(ctx, rect(L.minX + 22, L.maxX, L.minZ, L.maxZ), 14, "brickCream", { shops: ["east"], accent: 0x1f4a2c, variant: 2 });
}

/** Stax on McLemore: the old Capitol theater, its marquee, and the record shop in the lobby. */
export function stax(ctx: BuildCtx, L: Rect) {
  lotSurface(ctx, L, "concrete");
  const f = new Frame(ctx, PLACES.stax.x, L.minZ, YAW.north);
  f.box(24, 9.4, 26, 0, Y0 + 4.7, -13, MAT.brick("#7a3a2c", 6));
  f.box(24.4, 0.6, 26.4, 0, Y0 + 9.6, -13, MAT.darkConcrete());
  f.solid(-12, 12, -26, 0);
  // Stepped parapet over the front.
  f.box(12, 1.8, 0.7, 0, Y0 + 10.4, -0.4, std(0xe9dfc8, 0.7));
  f.box(6, 1.4, 0.7, 0, Y0 + 11.9, -0.4, std(0xe9dfc8, 0.7));
  f.wall(7.4, 3.2, 8.1, Y0 + 1.75, 0.05, studioWindow(ctx, "stax-window", "#7a2a2a"), ctx.solid);
  f.wall(7.4, 0.9, 8.1, Y0 + 4, 0.08, neon(ctx, "SATELLITE RECORD SHOP", "#ff3b3b", { w: 640, h: 80 }), ctx.flat);
  f.wall(7, 3.2, -8.2, Y0 + 1.75, 0.05, studioWindow(ctx, "stax-window", "#7a2a2a"), ctx.solid);
  for (const x of [-1.5, 0, 1.5]) f.box(1.3, 2.7, 0.12, x, Y0 + 1.35, 0.08, std(0x7a1f1f, 0.4));
  // The marquee: white boards, red letters, bulbs round the edge.
  f.box(10.5, 1.9, 3.6, 0, Y0 + 4.9, 1.8, std(0x8e1f1a, 0.5));
  const board = sign("SOULSVILLE U.S.A.", "#c2201a", "#f6f1e2", { w: 768, h: 124 });
  f.wall(9.8, 1.5, 0, Y0 + 4.95, 3.62, board, ctx.flat);
  for (const s of [-1, 1]) f.wall(3.2, 1.5, s * 5.27, Y0 + 4.95, 1.8, sign("STAX", "#c2201a", "#f6f1e2", { w: 256, h: 124 }), ctx.flat, (s * Math.PI) / 2);
  const bulb = emissiveMat(ctx, 0xffe2a0, 0.8, 3);
  for (let x = -5; x <= 5.01; x += 0.5) for (const y of [3.92, 5.88]) f.box(0.11, 0.11, 0.11, x, Y0 + y, 3.66, bulb, ctx.flat);
  f.box(9.6, 0.1, 3.2, 0, Y0 + 3.92, 1.8, emissiveMat(ctx, 0xffd9a0, 0.4, 1.6), ctx.flat);
  // Upright letters on a blade over it.
  f.box(0.5, 7, 2, 0, Y0 + 9.6, 1.3, std(0x1c1c1f, 0.5));
  const blade = tex(128, 448, (g, w, h) => {
    g.fillStyle = "#120a0a";
    g.fillRect(0, 0, w, h);
    g.font = '400 118px "Bebas Neue", Impact, sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = g.fillStyle = "#ff4a3a";
    g.shadowBlur = 18;
    [..."STAX"].forEach((c, i) => g.fillText(c, w / 2, 62 + i * 110));
  }, { repeat: false });
  const bm = new THREE.MeshBasicMaterial({ map: blade, toneMapped: false, color: 0xffffff });
  for (const s of [-1, 1]) f.wall(1.9, 6.8, s * 0.27, Y0 + 9.6, 1.3, bm, ctx.flat, (s * Math.PI) / 2);
  f.lamp(0, Y0 + 3.6, 2.4, 0xffd08a);
  f.flat(14, 7, 0, Y0 + 0.02, 3, poolMat(ctx, 0xffc46a, 0.45), ctx.flat);
  // The academy next door, a lawn, and shotgun houses' worth of trees.
  midrise(ctx, rect(PLACES.stax.x + 18, L.maxX - 4, L.minZ + 1, L.minZ + 24), 9, "brickCream", { shops: ["north"], accent: 0x6a1f4a, variant: 1, sign: { text: "STAX MUSIC ACADEMY", color: "#ffb400", face: "north", y: 6, w: 14 } });
  for (let x = L.minX + 8; x < L.maxX - 6; x += 15) for (const z of [L.minZ + 42, L.maxZ - 12]) tree(ctx, x, z, 1.35, Y0, (x | 0) % 3 === 0);
  midrise(ctx, rect(L.minX + 4, L.minX + 46, L.maxZ - 60, L.maxZ - 26), 8, "brickBrown", { variant: 0 });
}

// ------------------------------------------------------------------ St. Jude

/** The gold dome at St. Jude: a five-pointed pavilion in its garden, the hospital behind it. */
export function stJude(ctx: BuildCtx, P: Rect) {
  lotSurface(ctx, P, "grass");
  const { x, z } = PLACES.stjude;
  const stone = std(0xf2ede2, 0.55);
  const gold = std(0xe0ae3c, 0.24, 0.85);
  ctx.ground.add(new THREE.CircleGeometry(16, 48).rotateX(-Math.PI / 2), MAT.plaza(ctx.glow), x, Y0 + 0.07, z);
  ctx.ground.flat(3.4, 26, x - 23, Y0 + 0.06, z, MAT.plaza(ctx.glow), Math.PI / 2, 3);
  ctx.solid.cyl(9.6, 10, 0.5, x, Y0 + 0.25, z, stone, 40);
  ctx.solid.cyl(6.4, 6.4, 5.4, x, Y0 + 3.2, z, stone, 32);
  // Five alcoves round the rotunda, an arch cut in the face of each.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const ax = x + Math.sin(a) * 7;
    const az = z + Math.cos(a) * 7;
    ctx.solid.box(4.6, 5, 4.4, ax, Y0 + 3, az, stone, a);
    ctx.solid.add(new THREE.ConeGeometry(3.4, 1.8, 4), gold, ax, Y0 + 6.4, az, a + Math.PI / 4);
    const arch = new THREE.Shape();
    arch.moveTo(-1.2, 0);
    arch.lineTo(-1.2, 2.3);
    arch.absarc(0, 2.3, 1.2, Math.PI, 0, true);
    arch.lineTo(1.2, 0);
    ctx.flat.add(new THREE.ShapeGeometry(arch), emissiveMat(ctx, 0xffdf9a, 0.25, 1.5), x + Math.sin(a) * 9.24, Y0 + 0.55, z + Math.cos(a) * 9.24, a);
  }
  ctx.solid.add(new THREE.SphereGeometry(6.7, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), gold, x, Y0 + 5.8, z);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.solid.add(new THREE.TorusGeometry(6.74, 0.05, 4, 20, Math.PI / 2), std(0xb8862a, 0.3, 0.8), x, Y0 + 5.8, z, a);
  }
  ctx.solid.cyl(0.5, 0.7, 1.2, x, Y0 + 13, z, gold, 12);
  // A gold band under the dome, a cornice over the walls, and a pair of columns to every arch.
  ctx.solid.cyl(6.75, 6.75, 0.35, x, Y0 + 5.75, z, gold, 40);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const out = (d: number, s: number) => [x + Math.sin(a) * d + Math.cos(a) * s, z + Math.cos(a) * d - Math.sin(a) * s] as const;
    const [cx, cz] = out(7.1, 0);
    ctx.solid.box(5, 0.32, 4.7, cx, Y0 + 5.4, cz, stone, a);
    ctx.solid.box(4.8, 0.12, 4.5, cx, Y0 + 5.15, cz, gold, a);
    for (const s of [-1.75, 1.75]) {
      const [px, pz] = out(9.4, s);
      ctx.solid.cyl(0.2, 0.24, 4.1, px, Y0 + 2.65, pz, stone, 14);
      ctx.solid.box(0.62, 0.24, 0.62, px, Y0 + 0.62, pz, stone, a);
      ctx.solid.box(0.62, 0.24, 0.62, px, Y0 + 4.8, pz, gold, a);
    }
    const [bx, bz] = out(9.4, 0);
    ctx.solid.box(4.5, 0.34, 0.6, bx, Y0 + 5.06, bz, stone, a);
    // The leading in the glass.
    for (const s of [-0.6, 0, 0.6]) {
      const [mx, mz] = out(9.27, s);
      ctx.solid.box(0.06, s ? 3.1 : 3.4, 0.05, mx, Y0 + (s ? 2.05 : 2.25), mz, gold, a);
    }
    const [tx, tz] = out(9.27, 0);
    ctx.solid.box(2.4, 0.06, 0.05, tx, Y0 + 2.85, tz, gold, a);
    ctx.solid.box(2.4, 0.06, 0.05, tx, Y0 + 1.6, tz, gold, a);
    for (const [d, y] of [[10.1, 0.34], [10.55, 0.2]] as const) {
      const [sx, sz] = out(d, 0);
      ctx.solid.box(4, y, 0.5, sx, Y0 + y / 2, sz, stone, a);
    }
  }
  // The saint on his block, facing the walk.
  const saint = std(0xe8e2d4, 0.5);
  ctx.solid.box(1.5, 1.3, 1.5, x - 13, Y0 + 0.65, z + 3.4, stone);
  ctx.solid.cyl(0.24, 0.46, 1.7, x - 13, Y0 + 2.15, z + 3.4, saint, 14);
  ctx.solid.add(new THREE.SphereGeometry(0.34, 14, 10).scale(1, 0.7, 0.8), saint, x - 13, Y0 + 2.95, z + 3.4);
  ctx.solid.add(new THREE.SphereGeometry(0.2, 14, 12), saint, x - 13, Y0 + 3.36, z + 3.4);
  ctx.solid.add(new THREE.TorusGeometry(0.3, 0.025, 6, 24), gold, x - 13, Y0 + 3.4, z + 3.4, Math.PI / 2);
  for (const s of [-1, 1]) ctx.solid.add(new THREE.CapsuleGeometry(0.09, 0.55, 3, 8), saint, x - 13.2, Y0 + 2.6, z + 3.4 + s * 0.3, 0, s * 0.35, 0.7);
  addSolid(ctx, x - 13.8, x - 12.2, z + 2.6, z + 4.2);
  addSolid(ctx, x - 8.4, x + 8.4, z - 8.4, z + 8.4);
  ctx.lamps.push({ x: x - 11, y: Y0 + 3, z, color: 0xffd08a });
  ctx.flat.flat(30, 30, x, Y0 + 0.05, z, poolMat(ctx, 0xffce7a, 0.4));
  // Beds of flowers round the walk.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    if (Math.abs(Math.sin(a) + 1) < 0.12) continue;
    ctx.solid.add(plume(i, 0.45), leafMat(i % 3 ? "flowers" : "hedge"), x + Math.sin(a) * 17.2, Y0, z + Math.cos(a) * 17.2, a, 0, 0, 1.3);
  }
  // Name stone on the way in from Poplar.
  const nx = P.minX + 1.4;
  ctx.solid.box(0.7, 2.2, 9, nx, Y0 + 1.1, z + 9, stone);
  ctx.flat.wall(8.4, 1.6, nx - 0.37, Y0 + 1.25, z + 9, sign("ST. JUDE", "#8a1f2a", "#f2ede2", { sub: "CHILDREN'S RESEARCH HOSPITAL", w: 768, h: 146 }), YAW.west);
  addSolid(ctx, nx - 0.4, nx + 0.4, z + 4.5, z + 13.5);
  // The hospital.
  midrise(ctx, rect(P.minX + 6, P.maxX, P.maxZ - 40, P.maxZ - 6), 24, "white", { shops: ["north"], accent: 0x7a1f1f, variant: 0 });
  midrise(ctx, rect(P.minX + 14, P.maxX, P.minZ + 4, P.minZ + 34), 18, "white", { shops: ["south"], accent: 0x7a1f1f, variant: 1 });
  for (const [tx, tz] of [[-18, -22], [-24, 20], [14, -23], [15, 22], [-28, -14]] as const) tree(ctx, x + tx, z + tz, 1.4, Y0);
  for (const s of [-1, 1]) {
    globeLamp(ctx, x - 20, z + s * 3.4, Y0);
    bench(ctx, x - 15.2, z + s * 5.4, s > 0 ? YAW.north : YAW.south, Y0);
  }
}

// ------------------------------------------------------------------ the foot of South Main

/** Central Station: five floors of 1914 brick over an arched hall, trains upstairs. */
export function centralStation(ctx: BuildCtx, r: Rect) {
  const f = new Frame(ctx, r.maxX, (r.minZ + r.maxZ) / 2, YAW.east);
  const len = r.maxZ - r.minZ;
  midrise(ctx, r, 21, "brickBrown", { variant: 2 });
  const stone = std(0xd9ceb6, 0.7);
  // Banded limestone at the street: courses, pilasters, a cornice, and shopfronts between.
  f.add(tiledBox(len + 0.4, 5.6, 0.5, 2.4), painted("block", 0xf0e6cc, 0.6, 1), 0, Y0 + 2.8, 0.1);
  for (const x of [-22, -17.6, -11, -6, 6, 11, 17.6, 22]) {
    f.box(0.9, 5.6, 0.34, x, Y0 + 2.8, 0.44, stone);
    f.box(1.2, 0.4, 0.5, x, Y0 + 0.2, 0.46, stone);
    f.box(1.2, 0.3, 0.5, x, Y0 + 5.3, 0.46, stone);
  }
  f.box(len + 1, 0.45, 0.9, 0, Y0 + 5.75, 0.4, stone);
  for (const [x, w] of [[-14.3, 5.6], [-8.5, 3.9], [8.5, 3.9], [14.3, 5.6], [-19.8, 3.2], [19.8, 3.2]] as const) {
    f.box(w + 0.3, 3.7, 0.16, x, Y0 + 2.15, 0.36, std(0x1c1a18, 0.5));
    f.wall(w, 3.4, x, Y0 + 2.1, 0.46, storefront(ctx, Math.abs(Math.round(x)), "#5a3a12", true), ctx.solid);
  }
  const arch = new THREE.Shape();
  arch.moveTo(-3.4, 0);
  arch.lineTo(-3.4, 2.6);
  arch.absarc(0, 2.6, 3.4, Math.PI, 0, true);
  arch.lineTo(3.4, 0);
  f.add(new THREE.ShapeGeometry(arch), emissiveMat(ctx, 0xffcf8a, 0.3, 1.5), 0, Y0 + 0.05, 0.4, ctx.flat);
  const leading = MAT.black();
  for (const x of [-2.2, -0.75, 0.75, 2.2]) f.box(0.12, 2.6, 0.1, x, Y0 + 1.3, 0.45, leading);
  f.box(6.8, 0.2, 0.14, 0, Y0 + 2.65, 0.45, leading);
  f.box(6.8, 0.5, 0.08, 0, Y0 + 0.25, 0.44, std(0x3a2414, 0.6));
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    f.add(new THREE.BoxGeometry(2.4, 0.08, 0.08), leading, Math.cos(a) * 2.2, Y0 + 2.65 + Math.sin(a) * 2.2, 0.45, ctx.solid, 0, 0, a);
  }
  f.add(new THREE.TorusGeometry(1, 0.06, 6, 24, Math.PI), leading, 0, Y0 + 2.65, 0.45);
  f.add(new THREE.TorusGeometry(3.45, 0.22, 8, 36, Math.PI), stone, 0, Y0 + 2.6, 0.42);
  for (const x of [-3.45, 3.45]) f.box(0.44, 2.6, 0.4, x, Y0 + 1.3, 0.42, stone);
  for (const x of [-0.25, 0.25]) f.box(0.05, 0.7, 0.08, x, Y0 + 1.3, 0.52, MAT.gold());
  f.box(20, 0.35, 3.2, 0, Y0 + 6.2, 1.6, MAT.black());
  f.wall(19, 1.3, 0, Y0 + 7.2, 3.1, neon(ctx, "MEMPHIS CENTRAL STATION", "#ffd23a", { w: 1024, h: 72, border: false }), ctx.flat);
  // The clock.
  f.add(new THREE.CylinderGeometry(1.5, 1.5, 0.3, 28), stone, 0, Y0 + 18, 0.2, ctx.solid, 0, Math.PI / 2);
  const face = tex(256, 256, (g, w) => {
    g.fillStyle = "#fbf4df";
    g.fillRect(0, 0, w, w);
    g.translate(w / 2, w / 2);
    g.strokeStyle = g.fillStyle = "#1a1612";
    for (let i = 0; i < 12; i++) {
      g.save();
      g.rotate((i / 12) * Math.PI * 2);
      g.fillRect(-5, -114, 10, i % 3 ? 18 : 30);
      g.restore();
    }
    g.lineCap = "round";
    for (const [a, l, t] of [[-0.9, 62, 13], [1.35, 92, 9]] as const) {
      g.lineWidth = t;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.sin(a) * l, -Math.cos(a) * l);
      g.stroke();
    }
  }, { repeat: false });
  f.add(new THREE.CircleGeometry(1.34, 28), new THREE.MeshBasicMaterial({ map: face, color: 0xe8dfc8 }), 0, Y0 + 18, 0.37, ctx.flat);
  f.lamp(0, Y0 + 5, 2, 0xffd08a);
  f.flat(20, 6, 0, Y0 + 0.02, 2.5, poolMat(ctx, 0xffc46a, 0.4), ctx.flat);
}

/** The Arcade, on the corner of South Main since 1919: low, tiled, and all neon. */
export function arcadeRestaurant(ctx: BuildCtx, r: Rect) {
  const z = PLACES.arcade.door.z;
  midrise(ctx, rect(r.minX, r.maxX, r.minZ, z - 7), 13, "brickRed", { shops: ["east"], accent: 0x1d2f55, variant: 1 });
  const f = new Frame(ctx, r.maxX, z, YAW.east);
  f.box(13.4, 5, 20, 0, Y0 + 2.5, -10, painted("block", 0xe6dfd0, 0.5, 1));
  f.box(13.8, 0.5, 20.4, 0, Y0 + 5.2, -10, std(0x2a7a72, 0.5));
  f.solid(-6.7, 6.7, -20, 0);
  f.wall(12.6, 3, 0, Y0 + 1.7, 0.06, storefront(ctx, 3, "#1f4a2c", true), ctx.solid, 0, 2, 1);
  f.box(13, 0.7, 0.14, 0, Y0 + 0.35, 0.1, std(0x2a7a72, 0.35));
  f.box(12, 1.5, 0.3, 0, Y0 + 6.3, -0.2, std(0x101418, 0.5));
  f.wall(11.6, 1.4, 0, Y0 + 6.3, 0, neon(ctx, "ARCADE RESTAURANT", "#ff5a7a", { w: 896, h: 108, border: false }), ctx.flat);
  f.wall(5, 0.5, 0, Y0 + 4.2, 0.12, neon(ctx, "SINCE 1919 · BREAKFAST ALL DAY", "#5ae0d0", { w: 640, h: 64 }), ctx.flat);
  for (const s of [-1, 1]) f.box(0.07, 0.07, 1.6, s * 6.6, Y0 + 4.95, 0.7, MAT.chrome());
  f.lamp(0, Y0 + 4, 2, 0xff8aa0);
  f.flat(13, 6, 0, Y0 + 0.02, 2.4, poolMat(ctx, 0xff9ab0, 0.4), ctx.flat);
  if (z + 7 < r.maxZ - 3) midrise(ctx, rect(r.minX, r.maxX, z + 7, r.maxZ), 10, "brickBrown", { shops: ["east"], accent: 0x7a1f1f, variant: 0 });
}

// ------------------------------------------------------------------ the trolley line

export function trolleyLine(ctx: BuildCtx) {
  const { min, max } = TROLLEY_ENDS;
  const len = max - min + 16;
  const mid = (min + max) / 2;
  const rail = paintMat(0x8f949c, 0.35);
  const bed = paintMat(0x3a3634, 0.95);
  for (const o of [-0.75, 0.75]) {
    ctx.flat.flat(len, 0.24, mid, 0.014, MAIN_Z + o, bed);
    ctx.flat.flat(len, 0.08, mid, 0.017, MAIN_Z + o, rail);
  }
  // The wire, and the poles and spans that hold it up.
  const iron = MAT.black();
  ctx.solid.box(len, 0.035, 0.035, mid, Y0 + 6.9, MAIN_Z, iron);
  for (let x = min + 4; x < max; x += 34) {
    if (STREETS_X.some((sx) => Math.abs(sx - x) < EDGE + 1)) continue;
    for (const s of [-1, 1]) {
      const z = MAIN_Z + s * (ROAD_HALF + 0.45);
      ctx.solid.cyl(0.07, 0.1, 7.2, x, Y0 + 3.6, z, iron, 7);
      ctx.solid.cyl(0.16, 0.2, 0.5, x, Y0 + 0.25, z, iron, 8);
    }
    ctx.solid.box(0.03, 0.03, ROAD_HALF * 2 + 0.9, x, Y0 + 7.05, MAIN_Z, iron);
  }
  // A shelter at each stop: iron posts, a green hipped roof, a bench and its name.
  for (const s of TROLLEY_STOPS) {
    const f = new Frame(ctx, s.x, MAIN_Z + ROAD_HALF + 1.55, YAW.north);
    for (const px of [-2.6, 2.6]) for (const pz of [-0.8, 0.7]) {
      f.add(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 8), iron, px, Y0 + 1.4, pz);
      f.solid(px - 0.1, px + 0.1, pz - 0.1, pz + 0.1);
    }
    const roof = new THREE.ConeGeometry(1, 0.9, 4);
    roof.rotateY(Math.PI / 4);
    roof.scale(4.5, 1, 1.75);
    f.add(roof, std(0x1f4a38, 0.6, 0.2), 0, Y0 + 3.3, -0.05);
    f.box(6, 0.16, 2.2, 0, Y0 + 2.82, -0.05, std(0x173a2c, 0.6));
    const name = sign(s.name.toUpperCase(), "#f3e9c8", "#1d3b2c", { sub: "MAIN STREET TROLLEY", w: 640, h: 128 });
    f.box(3.7, 0.86, 0.08, 0, Y0 + 2.34, 0.78, iron);
    f.wall(3.5, 0.7, 0, Y0 + 2.34, 0.83, name, ctx.flat);
    f.wall(3.5, 0.7, 0, Y0 + 2.34, 0.73, name, ctx.flat, Math.PI);
    f.wall(0.7, 0.45, 0, Y0 + 3.05, 1.08, crownMat(ctx), ctx.flat);
    f.box(2.4, 0.07, 0.44, 0, Y0 + 0.46, -0.6, MAT.wood());
    for (const px of [-1, 1]) f.box(0.07, 0.44, 0.4, px, Y0 + 0.22, -0.6, iron);
    f.box(4.6, 0.06, 0.06, 0, Y0 + 2.72, 0, emissiveMat(ctx, 0xffd9a0, 0.5, 2.4), ctx.flat);
    f.lamp(0, Y0 + 2.6, 0.4, 0xffd08a);
    f.flat(6, 4.4, 0, Y0 + 0.02, 0.4, poolMat(ctx, 0xffc46a, 0.4), ctx.flat);
  }
}

// ------------------------------------------------------------------ on the street

/** A figure in bronze, holding whatever he is known for. */
function bronze(ctx: BuildCtx, x: number, z: number, yaw: number, holding: "cornet" | "guitar", plate: string) {
  const f = new Frame(ctx, x, z, yaw);
  const metal = std(0x5a4a34, 0.42, 0.8);
  const base = std(0x6a645c, 0.8);
  f.box(1.7, 0.9, 1.7, 0, Y0 + 0.45, 0, base);
  f.box(1.9, 0.16, 1.9, 0, Y0 + 0.08, 0, base);
  f.wall(1.3, 0.36, 0, Y0 + 0.55, 0.87, sign(plate, "#f0d9a0", "#3a2f20", { w: 384, h: 104 }), ctx.flat);
  const y = Y0 + 0.9;
  for (const s of [-1, 1]) {
    f.add(new THREE.CapsuleGeometry(0.12, 0.62, 4, 10), metal, s * 0.15, y + 0.46, s * 0.05, ctx.solid, 0, s * 0.08);
    f.box(0.17, 0.1, 0.34, s * 0.15, y + 0.05, 0.08 + s * 0.05, metal);
  }
  // Long coat, chest, shoulders.
  f.add(new THREE.CylinderGeometry(0.25, 0.33, 0.6, 12), metal, 0, y + 0.98, 0);
  f.add(new THREE.CapsuleGeometry(0.25, 0.3, 4, 12), metal, 0, y + 1.4, 0);
  f.add(new THREE.SphereGeometry(0.15, 14, 10), metal, 0, y + 1.94, 0.02);
  f.add(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 8), metal, 0, y + 1.76, 0);
  const brass = std(0xb08a3a, 0.3, 0.9);
  if (holding === "cornet") {
    for (const s of [-1, 1]) f.add(new THREE.CapsuleGeometry(0.075, 0.46, 3, 8), metal, s * 0.22, y + 1.5, 0.22, ctx.solid, 0, 1.25, s * 0.35);
    f.add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), brass, 0, y + 1.84, 0.4, ctx.solid, 0, Math.PI / 2);
    f.add(new THREE.CylinderGeometry(0.15, 0.04, 0.22, 14, 1, true), brass, 0, y + 1.84, 0.74, ctx.solid, 0, Math.PI / 2);
  } else {
    f.add(new THREE.CapsuleGeometry(0.075, 0.44, 3, 8), metal, -0.34, y + 1.28, 0.14, ctx.solid, 0, 0.6, -0.5);
    f.add(new THREE.CapsuleGeometry(0.075, 0.48, 3, 8), metal, 0.42, y + 1.42, 0.14, ctx.solid, 0, 0.5, 1.15);
    const g = new THREE.SphereGeometry(0.27, 14, 10);
    g.scale(1.15, 0.92, 0.3);
    f.add(g, brass, -0.1, y + 1.14, 0.3);
    f.add(new THREE.BoxGeometry(0.72, 0.06, 0.05), brass, 0.42, y + 1.32, 0.32, ctx.solid, 0, 0, 0.35);
  }
  addSolid(ctx, x - 0.95, x + 0.95, z - 0.95, z + 0.95);
}

/** Everything set down on the walks: plaques, brass notes, the bronzes on Beale. */
export function streetPieces(ctx: BuildCtx) {
  bronze(ctx, STREETS_X[3] + ROAD_HALF + 2.3, MAIN_Z + EDGE + 6, YAW.west, "guitar", "BEALE STREET");
  const green = std(0x1d3b2c, 0.5, 0.3);
  const gold = MAT.gold();
  for (const m of MARKERS) {
    ctx.solid.cyl(0.045, 0.055, 1.5, m.x, Y0 + 0.75, m.z, green, 8);
    const f = new Frame(ctx, m.x, m.z, m.z < RIVER_Z + 10 ? YAW.south : YAW.south);
    f.box(1.02, 0.74, 0.07, 0, Y0 + 1.72, 0, green);
    f.box(1.08, 0.05, 0.09, 0, Y0 + 2.1, 0, gold);
    f.box(1.08, 0.05, 0.09, 0, Y0 + 1.35, 0, gold);
    const mat = sign(m.title.toUpperCase(), "#f3e2b0", "#1d3b2c", { sub: "MEMPHIS, TENN.", w: 384, h: 256 });
    f.wall(0.96, 0.68, 0, Y0 + 1.72, 0.04, mat, ctx.flat);
    f.wall(0.96, 0.68, 0, Y0 + 1.72, -0.04, mat, ctx.flat, Math.PI);
    f.add(new THREE.SphereGeometry(0.07, 10, 8), gold, 0, Y0 + 2.2, 0);
  }
  for (const m of HISTORY) if (m.set !== "palace" && m.set !== "forum") buildMarker(ctx, m);
  // Brass notes let into the walk on Beale.
  NOTES.forEach((n, i) => {
    const at = NOTE_AT[i]!;
    const t = tex(256, 256, (g, w) => {
      g.clearRect(0, 0, w, w);
      g.fillStyle = "#c9962e";
      g.beginPath();
      g.arc(w / 2, w / 2, 124, 0, 7);
      g.fill();
      g.strokeStyle = "#6a4a12";
      g.lineWidth = 6;
      g.beginPath();
      g.arc(w / 2, w / 2, 112, 0, 7);
      g.stroke();
      g.fillStyle = "#3a2608";
      g.beginPath();
      g.ellipse(104, 118, 24, 17, -0.4, 0, 7);
      g.fill();
      g.fillRect(121, 36, 7, 80);
      g.beginPath();
      g.moveTo(128, 36);
      g.quadraticCurveTo(168, 58, 150, 94);
      g.quadraticCurveTo(152, 66, 128, 60);
      g.fill();
      g.font = '400 40px "Bebas Neue", Impact, sans-serif';
      g.textAlign = "center";
      g.fillText(n.name.toUpperCase(), w / 2, 184, 196);
    }, { repeat: false });
    const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, roughness: 0.3, metalness: 0.65, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    ctx.ground.add(new THREE.CircleGeometry(0.62, 28).rotateX(-Math.PI / 2), mat, at.x, Y0 + 0.022, at.z, i % 2 ? Math.PI / 2 : -Math.PI / 2);
  });
  void WORLD;
}

export { bronze };
