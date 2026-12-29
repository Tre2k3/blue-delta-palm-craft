import * as THREE from "three";
import { tex } from "../gfx/tex";
import { Frame, MAT, YAW, addSolid, emissiveMat, makeCtx, neon, sign, std, type BuildCtx } from "./kit";
import { ROOM } from "./map";
import { finish, light, type Room } from "./rooms";
import type { Shaft } from "./towerroom";

export type PyramidRoom = Room & {
  tackle: { x: number; z: number };
  gators: { x: number; z: number };
  grill: { x: number; z: number };
  staff: { x: number; z: number; heading: number }[];
  /** Where shoppers stop, and what they look at. */
  stops: { x: number; z: number; fx: number; fz: number }[];
  lift: { x: number; z: number; heading: number };
  shaft: Shaft;
  /** Somebody threw the alligators a chicken. */
  snap(): void;
  pulse(time: number, dt: number): void;
};

const loader = new THREE.TextureLoader();
const FISH = ["largemouth-bass", "channel-catfish", "bluegill", "alligator-gar", "paddlefish", "white-crappie", "flathead-catfish"];
/** How long each one is drawn, in metres. */
const LONG = [1.1, 1.3, 0.7, 2.2, 1.9, 0.7, 1.7];

/** A cypress out of the swamp: a flared foot, knees round it, moss hanging off the crown. */
function cypress(ctx: BuildCtx, f: Frame, lx: number, lz: number, h: number) {
  const bark = std(0x6a5a48, 1);
  const r = ctx.rand;
  f.add(new THREE.CylinderGeometry(0.32, 0.62, h, 9), bark, lx, h / 2, lz);
  f.add(new THREE.CylinderGeometry(0.6, 1.5, 2.6, 9), bark, lx, 1.3, lz);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r();
    f.add(new THREE.ConeGeometry(0.26, 0.9 + r() * 0.7, 6), bark, lx + Math.cos(a) * (1.7 + r() * 0.8), 0.6, lz + Math.sin(a) * (1.7 + r() * 0.8));
  }
  const leaf = [std(0x3f5f34, 1), std(0x55753c, 1), std(0x31502e, 1)];
  const moss = std(0x8a9a78, 1);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const y = h * (0.58 + i * 0.052);
    const out = 2.1 * (1 - i / 12);
    const x = lx + Math.cos(a) * out;
    const z = lz + Math.sin(a) * out;
    f.add(new THREE.IcosahedronGeometry(1.75 - i * 0.08, 1).scale(1.2, 0.62, 1.2), leaf[i % 3]!, x, y, z, ctx.solid, a);
    // The limb it grows on.
    const limb = new THREE.CylinderGeometry(0.07, 0.17, Math.hypot(out, 1.2), 5);
    limb.rotateZ(-Math.atan2(out, 1.2));
    f.add(limb, bark, lx + (Math.cos(a) * out) / 2, y - 0.7, lz + (Math.sin(a) * out) / 2, ctx.solid, -a);
    for (let k = 0; k < 3; k++) f.add(new THREE.ConeGeometry(0.1, 1 + r() * 1.3, 4), moss, x + (r() - 0.5) * 2, y - 0.9, z + (r() - 0.5) * 2, ctx.solid, 0, Math.PI);
  }
  f.solid(lx - 0.9, lx + 0.9, lz - 0.9, lz + 0.9);
}

/** A bass boat: a low sparkling hull, two seats, a console and a big outboard. */
function bassBoat(f: Frame, lx: number, y: number, lz: number, yaw: number, color: number) {
  const hull = new THREE.Shape();
  hull.moveTo(-0.95, -2.7);
  hull.lineTo(0.95, -2.7);
  hull.lineTo(1.05, 0.6);
  hull.quadraticCurveTo(0.95, 2.4, 0, 3.1);
  hull.quadraticCurveTo(-0.95, 2.4, -1.05, 0.6);
  hull.closePath();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, yy: number, z: number, pitch = 0) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    f.add(g, m, lx + x * c + z * s, y + yy, lz - x * s + z * c, f.ctx.solid, yaw, pitch);
  };
  const skin = std(color, 0.18, 0.55);
  const body = new THREE.ExtrudeGeometry(hull, { depth: 0.62, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 });
  body.rotateX(Math.PI / 2);
  body.scale(1, 1, -1);
  body.computeVertexNormals();
  const idx = body.index;
  if (idx) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); }
  else {
    // Mirrored: put the faces back the right way round.
    for (const name of ["position", "normal", "uv"]) {
      const at = body.getAttribute(name) as THREE.BufferAttribute;
      const n = at.itemSize;
      const arr = at.array as Float32Array;
      for (let i = 0; i < at.count; i += 3) for (let k = 0; k < n; k++) { const p = i * n + k; const q = (i + 1) * n + k; const v = arr[p]!; arr[p] = arr[q]!; arr[q] = v; }
    }
    body.computeVertexNormals();
  }
  put(body, skin, 0, 0.8, 0);
  put(new THREE.BoxGeometry(1.7, 0.06, 1.9), std(0x9a9488, 0.95), 0, 0.92, 1.2);
  put(new THREE.BoxGeometry(1.7, 0.06, 1.2), std(0x9a9488, 0.95), 0, 0.92, -1.9);
  for (const s of [-0.45, 0.45]) {
    put(new THREE.BoxGeometry(0.62, 0.18, 0.6), std(0xe8e2d4, 0.7), s, 1.02, -0.6);
    put(new THREE.BoxGeometry(0.62, 0.6, 0.14), std(0xe8e2d4, 0.7), s, 1.36, -0.92, -0.15);
  }
  put(new THREE.BoxGeometry(0.7, 0.44, 0.34), std(0x16181c, 0.5), 0.45, 1.12, 0.22);
  put(new THREE.BoxGeometry(0.7, 0.32, 0.03), new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.05, transparent: true, opacity: 0.45 }), 0.45, 1.46, 0.34, -0.5);
  put(new THREE.BoxGeometry(0.5, 0.75, 0.7), std(0x14161a, 0.3, 0.3), 0, 1.35, -3.1);
  put(new THREE.BoxGeometry(0.2, 1.1, 0.26), std(0x14161a, 0.4, 0.3), 0, 0.45, -3.1);
  put(new THREE.BoxGeometry(0.1, 0.12, 0.5), MAT.chrome(), 0, 1.0, 2.6);
}

/** Inside the Pyramid: a cypress swamp under the glass, a lodge round the walls, the store between, and the elevator up the middle. */
export function buildPyramidRoom(): PyramidRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(178);
  const C = ROOM.pyramid;
  /** Half of the floor he can walk, and half of the glass over it. */
  const R = 29;
  const G = 36;
  const TOP = 47;
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const lights: THREE.PointLight[] = [];
  const log = std(0x7a5030, 0.85);
  const dark = std(0x2a1c12, 0.85);
  const stone = MAT.brick("#6a6258", 41);

  const floor = new THREE.MeshStandardMaterial({
    map: tex(256, 256, (g, w, h) => {
      g.fillStyle = "#6e6354";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        const v = 88 + ((i * 37) % 40);
        g.fillStyle = `rgb(${v + 12},${v},${v - 16})`;
        g.beginPath();
        g.ellipse((i * 83) % w, (i * 57) % h, 26 + (i % 5) * 4, 18 + (i % 4) * 4, i, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(40,32,24,0.8)";
        g.lineWidth = 3;
        g.stroke();
      }
    }),
    roughness: 0.55,
  });
  ctx.ground.flat(R * 2, R * 2, C.x, 0, C.z, floor, 0, 5);

  // ---- The steel and glass going up to the point, evening outside it.
  const sky = tex(
    512,
    512,
    (g, w, h) => {
      const d = g.createLinearGradient(0, 0, 0, h);
      d.addColorStop(0, "#0c1626");
      d.addColorStop(0.7, "#1c3044");
      d.addColorStop(1, "#33485a");
      g.fillStyle = d;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#0a0e14";
      for (let i = 0; i <= 8; i++) {
        g.lineWidth = i % 4 ? 5 : 12;
        g.beginPath();
        g.moveTo(0, (i / 8) * h);
        g.lineTo(w, (i / 8) * h);
        g.moveTo((i / 8) * w, 0);
        g.lineTo((i / 8) * w, h);
        g.stroke();
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo((i / 8) * w, 0);
        g.lineTo(((i + 8) / 8) * w, h);
        g.moveTo((i / 8) * w, 0);
        g.lineTo(((i - 8) / 8) * w, h);
        g.stroke();
      }
    },
  );
  for (let k = 0; k < 4; k++) {
    // One leaning triangle a side.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-G, 0, -G, G, 0, -G, 0, TOP, 0], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 6, 0, 3, 4], 2));
    geo.computeVertexNormals();
    const pane = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: sky, emissive: 0xffffff, emissiveMap: sky, emissiveIntensity: 0.55, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
    pane.position.set(C.x, 0, C.z);
    pane.rotation.y = (k * Math.PI) / 2;
    group.add(pane);
    // The ribs down the corners.
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const len = Math.hypot(G * Math.SQRT2, TOP);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.9, len, 0.9), std(0x1a2028, 0.6, 0.4));
    rib.position.set(C.x + (Math.cos(a) * G * Math.SQRT2) / 2, TOP / 2, C.z + (Math.sin(a) * G * Math.SQRT2) / 2);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.cos(a) * G * Math.SQRT2, TOP, -Math.sin(a) * G * Math.SQRT2).normalize());
    group.add(rib);
  }

  // ---- The lodge round the walls: logs, two floors of lit windows, a balcony.
  const logs = new THREE.MeshStandardMaterial({
    map: tex(64, 128, (g, w, h) => {
      for (let i = 0; i < 8; i++) {
        const y = (i * h) / 8;
        const d = g.createLinearGradient(0, y, 0, y + h / 8);
        d.addColorStop(0, "#3a2414");
        d.addColorStop(0.4, "#8a5c36");
        d.addColorStop(1, "#2c1a0e");
        g.fillStyle = d;
        g.fillRect(0, y, w, h / 8);
      }
    }),
    roughness: 0.9,
  });
  const LH = 8.4;
  for (const yaw of [YAW.south, YAW.east, YAW.north, YAW.west]) {
    const w = new Frame(ctx, C.x - Math.sin(yaw) * R, C.z - Math.cos(yaw) * R, yaw);
    w.wall(R * 2, LH, 0, LH / 2, 0.02, logs, ctx.solid, 0, 14, 2.6);
    w.box(R * 2, 0.24, 2.2, 0, 4.3, 1.1, dark);
    w.box(R * 2, 0.12, 0.12, 0, 5.3, 2.1, log);
    w.add(new THREE.BoxGeometry(R * 2, 0.3, 4.6), std(0x3c4a34, 0.95), 0, LH + 0.6, 0.5, ctx.solid, 0, 0.42);
    for (let u = -R + 4.25; u <= R - 2; u += 4.5) {
      w.box(0.36, LH, 0.36, u, LH / 2, 2.1, log);
      for (let k = 1; k < 5; k++) w.box(0.09, 1, 0.09, u + k * 0.9, 4.86, 2.1, log);
      const mid = u + 2.25;
      if (mid > R - 1) continue;
      w.box(1.9, 1.9, 0.1, mid, 6.4, 0.06, dark);
      w.wall(1.6, 1.6, mid, 6.4, 0.13, emissiveMat(ctx, 0xffc27a, 0.7, 1.25), ctx.flat);
      w.box(0.08, 1.6, 0.05, mid, 6.4, 0.16, dark);
      w.box(1.6, 0.08, 0.05, mid, 6.4, 0.16, dark);
    }
  }
  addSolid(ctx, C.x - R - 2, C.x + R + 2, C.z - R - 2, C.z - R + 0.2);
  addSolid(ctx, C.x - R - 2, C.x + R + 2, C.z + R - 0.2, C.z + R + 2);
  addSolid(ctx, C.x - R - 2, C.x - R + 0.2, C.z - R, C.z + R);
  addSolid(ctx, C.x + R - 0.2, C.x + R + 2, C.z - R, C.z + R);

  // ---- The swamp: two ponds behind boulders, a boardwalk between them to the elevator.
  const water = new THREE.MeshStandardMaterial({ color: 0x2c6458, roughness: 0.4, metalness: 0, emissive: 0x14453c, emissiveIntensity: 0.8, transparent: true, opacity: 0.84, envMapIntensity: 0.35 });
  const bed = std(0x14302a, 1);
  const rock = [std(0x6e675c, 0.95), std(0x5a544a, 0.95), std(0x7e7668, 0.95)];
  const ponds = [
    { x0: -24, x1: -7, z0: -13, z1: 13 },
    { x0: 7, x1: 24, z0: -13, z1: 13 },
  ];
  for (const p of ponds) {
    const w = p.x1 - p.x0;
    const d = p.z1 - p.z0;
    const cx = (p.x0 + p.x1) / 2;
    const cz = (p.z0 + p.z1) / 2;
    f.flat(w, d, cx, 0.02, cz, bed, ctx.ground);
    f.flat(w, d, cx, 0.5, cz, water, ctx.flat);
    f.solid(p.x0 - 0.5, p.x1 + 0.5, p.z0 - 0.5, p.z1 + 0.5);
    const edge = 2 * (w + d);
    for (let t = 0; t < edge; t += 0.95) {
      const [x, z] = t < w ? [p.x0 + t, p.z0] : t < w + d ? [p.x1, p.z0 + t - w] : t < 2 * w + d ? [p.x1 - (t - w - d), p.z1] : [p.x0, p.z1 - (t - 2 * w - d)];
      const s = 0.55 + ctx.rand() * 0.4;
      f.add(new THREE.IcosahedronGeometry(s, 0).scale(1.15, 0.85, 1.15), rock[Math.floor(ctx.rand() * 3)]!, x!, 0.26, z!, ctx.solid, ctx.rand() * 6);
    }
    for (let i = 0; i < 26; i++) f.add(new THREE.CircleGeometry(0.22 + ctx.rand() * 0.2, 10, 0.4, 5.6), std(0x4a7a3a, 0.8), p.x0 + 1.4 + ctx.rand() * (w - 2.8), 0.53, p.z0 + 1.4 + ctx.rand() * (d - 2.8), ctx.flat, 0, -Math.PI / 2);
  }
  for (const [x, z, h] of [[-20, -9, 15], [-12, -10.5, 19], [-21, 6, 14], [-10.5, 9.5, 17], [20, -8, 15], [11, -10.5, 18], [21.5, 9, 13.5], [10.5, 10, 17]] as const) cypress(ctx, f, x, z, h);
  bassBoat(f, -15, 0.02, 1.5, 0.5, 0xb01828);

  // ---- The elevator: a glass car in an open steel shaft, going up through all of it.
  const SHAFT = 38;
  const steel = std(0x9aa0a8, 0.3, 0.85);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) f.box(0.34, SHAFT, 0.34, a * 2.7, SHAFT / 2, b * 2.7, steel);
  for (let y = 4.4; y <= SHAFT; y += 4.2) {
    for (const s of [-1, 1]) {
      f.box(5.4, 0.18, 0.18, 0, y, s * 2.7, steel);
      f.box(0.18, 0.18, 5.4, s * 2.7, y, 0, steel);
    }
    f.box(5.6, 0.05, 0.05, 0, y - 0.14, 2.82, emissiveMat(ctx, 0x9fd8ff, 1.2, 2.4), ctx.flat);
    f.box(5.6, 0.05, 0.05, 0, y - 0.14, -2.82, emissiveMat(ctx, 0x9fd8ff, 1.2, 2.4), ctx.flat);
  }
  f.box(13, 0.6, 13, 0, SHAFT + 0.3, 0, dark);
  f.box(13.2, 0.1, 13.2, 0, SHAFT + 0.05, 0, emissiveMat(ctx, 0xffd08a, 1, 2.2), ctx.flat);
  f.box(5.8, 0.9, 0.2, 0, 4.0, 2.95, dark);
  f.wall(5.4, 0.82, 0, 4.0, 3.07, neon(ctx, "THE LOOKOUT", "#9fd8ff", { sub: "ELEVATOR TO THE TOP", w: 768, h: 128, border: false }), ctx.flat);
  f.solid(-2.95, 2.95, -2.95, 2.95);
  const cab = new THREE.Group();
  const cc = makeCtx(6);
  const cf = new Frame(cc, 0, 0, YAW.south);
  // A glass floor in a gold frame: the whole swamp drops away under his shoes.
  cf.box(4.7, 0.05, 4.7, 0, 0.02, 0, new THREE.MeshStandardMaterial({ color: 0xbfe0ea, roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false }), cc.flat);
  for (const s of [-1, 0, 1]) {
    cf.box(4.8, 0.12, 0.12, 0, -0.03, s * 2.34, MAT.gold());
    cf.box(0.12, 0.12, 4.8, s * 2.34, -0.03, 0, MAT.gold());
  }
  cf.box(4.8, 0.14, 4.8, 0, 3.4, 0, dark);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) cf.box(0.1, 3.4, 0.1, a * 2.34, 1.7, b * 2.34, MAT.gold());
  for (const s of [-1, 1]) {
    cf.box(4.7, 0.07, 0.07, 0, 1.05, s * 2.32, MAT.gold());
    cf.box(0.07, 0.07, 4.7, s * 2.32, 1.05, 0, MAT.gold());
  }
  cc.solid.build(cab, { cast: false, receive: true });
  cc.flat.build(cab, { cast: false, receive: false });
  cab.position.set(C.x, 0.1, C.z);
  group.add(cab);

  // ---- The store: tackle down the west side, camp down the east, boats either side of the door.
  const west = new Frame(ctx, C.x - R, C.z, YAW.east);
  west.box(17, 3.3, 0.2, 0, 1.95, 0.2, dark);
  west.box(9.4, 1.5, 0.2, 0, 6.3, 2.35, std(0x14201a, 0.7));
  west.wall(9, 1.36, 0, 6.3, 2.47, neon(ctx, "BASS PRO SHOPS", "#ffd23a", { sub: "TACKLE · RODS · REELS", w: 1024, h: 192, border: false }), ctx.flat);
  for (let i = 0; i < 40; i++) {
    west.add(new THREE.CylinderGeometry(0.012, 0.035, 2.6, 5), std([0x1a1a1e, 0x2a5a8a, 0x8a2a2a, 0xd8d0c0][i % 4]!, 0.4, 0.2), -8 + i * 0.41, 1.9, 0.44, ctx.solid, 0, 0.06);
    west.add(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 8), MAT.chrome(), -8 + i * 0.41, 1.05, 0.56, ctx.solid, 0, 0, Math.PI / 2);
  }
  west.box(8, 1.05, 0.9, 0, 0.53, 2.8, log);
  west.box(8.3, 0.1, 1.1, 0, 1.1, 2.8, dark);
  for (let i = 0; i < 14; i++) west.box(0.3, 0.16, 0.2, -3.7 + i * 0.56, 1.23, 2.9, std([0xff5a1e, 0x39c24a, 0xffd23a, 0x35a0e0, 0xff4fd8][i % 5]!, 0.5));
  west.solid(-4.2, 4.2, 0, 3.4);
  // Rows of shelves, end on.
  const goods = [0xd8542a, 0x2a6a3a, 0xe0c040, 0x2a5a9a, 0x7a3a2a, 0xe8e0cc].map((c) => std(c, 0.8));
  const shelf = (lx: number, lz: number, len: number) => {
    f.box(0.12, 1.7, len, lx, 0.85, lz, dark);
    for (const y of [0.2, 0.72, 1.24]) {
      f.box(0.9, 0.05, len, lx, y, lz, log);
      for (const s of [-1, 1]) for (let u = -len / 2 + 0.3; u < len / 2 - 0.1; u += 0.42) f.box(0.26, 0.26 + ((u * 13) & 1) * 0.1, 0.3, lx + s * 0.27, y + 0.18, lz + u, goods[Math.abs(Math.round(u * 7 + y * 5 + lx)) % 6]!);
    }
    f.solid(lx - 0.5, lx + 0.5, lz - len / 2, lz + len / 2);
  };
  for (const x of [-24.5, -20.5, -16.5]) shelf(x, 18.6, 5);
  for (const x of [-22, -17.5, -13]) shelf(x, -19, 5);
  // Camp: tents, a fire that is only light, coats on a rail.
  const camp = (lx: number, lz: number, color: number, yaw: number) => {
    const t = new THREE.CylinderGeometry(1.7, 1.7, 3.2, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 6);
    f.add(t, std(color, 0.85), lx, 0.86, lz, ctx.solid, yaw);
    f.solid(lx - 1.7, lx + 1.7, lz - 1.7, lz + 1.7);
  };
  camp(25.5, 17.5, 0xe07a1e, -0.5);
  camp(25.4, -18, 0x2f7a5a, 0.5);
  camp(20.5, -23.5, 0xc8a030, 1.1);
  for (let i = 0; i < 6; i++) f.add(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 6), log, 20.6 + Math.cos(i) * 0.25, 0.3, 18.2 + Math.sin(i) * 0.25, ctx.solid, i * 1.05, 1.05);
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.26 - i * 0.04, 0.9 + (i % 2) * 0.3, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? 2.4 : 2, i % 2 ? 1.3 : 0.6, 0.2), transparent: true, opacity: 0.85, toneMapped: false }));
    m.position.set(C.x + 20.6 + (i - 1.5) * 0.14, 0.75, C.z + 18.2 + ((i % 2) - 0.5) * 0.2);
    group.add(m);
    flames.push(m);
  }
  f.solid(19.8, 21.4, 17.4, 19);
  for (const [x, z] of [[14.5, 20], [14.5, 16.6]] as const) {
    f.box(3.4, 0.06, 0.06, x, 1.6, z, MAT.chrome());
    for (const s of [-1.6, 1.6]) f.box(0.06, 1.6, 0.06, x + s, 0.8, z, MAT.chrome());
    for (let i = 0; i < 15; i++) f.box(0.12, 0.95, 0.52, x - 1.45 + i * 0.205, 1.08, z, std([0x5a6a3a, 0x3e4a2c, 0x8a7a52, 0xd0601e, 0x4a3a2a][i % 5]!, 1));
    f.solid(x - 1.8, x + 1.8, z - 0.4, z + 0.4);
  }
  // Boats for sale, on low cradles, turned to the aisle.
  for (const [x, z, yaw, c, tag] of [[-9.5, 21.5, 0.75, 0x1c4fa8, "$24,995"], [8.2, 21.8, -0.75, 0x1f8a4a, "$31,500"], [-6.5, -21, 2.2, 0x7a1fa8, "$28,750"]] as const) {
    f.box(1.8, 0.24, 3.6, x, 0.12, z, dark, ctx.solid, yaw);
    bassBoat(f, x, 0.2, z, yaw, c);
    f.solid(x - 2.1, x + 2.1, z - 2.1, z + 2.1);
    f.add(new THREE.PlaneGeometry(1.2, 0.5), sign(tag, "#ffd23a", "#14201a", { w: 256, h: 104 }), x + Math.sin(yaw) * 3.5, 1.7, z + Math.cos(yaw) * 3.5, ctx.flat, z > 0 ? 0 : 0);
    f.box(0.05, 1.5, 0.05, x + Math.sin(yaw) * 3.5, 0.75, z + Math.cos(yaw) * 3.5 - 0.04, steel);
  }
  // Two canoes hung over the way in.
  for (const [x, c] of [[-4.5, 0xb03a1e], [4.5, 0x1e6a4a]] as const) {
    f.add(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.5, 0.45, 2.6), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, side: THREE.DoubleSide }), x, 7.4, 16);
    for (const s of [-1.8, 1.8]) f.box(0.03, 9, 0.03, x, 11.9, 16 + s, steel);
  }

  // ---- The big tank in the back wall, the real fish of the river going by in it.
  const back = new Frame(ctx, C.x, C.z - R, YAW.south);
  back.box(17, 4.1, 0.4, 0, 2.05, 0.2, stone);
  const deep = new THREE.MeshBasicMaterial({
    map: tex(64, 256, (g, w, h) => {
      const d = g.createLinearGradient(0, 0, 0, h);
      d.addColorStop(0, "#5ac0c8");
      d.addColorStop(0.6, "#1c6a78");
      d.addColorStop(1, "#0c3038");
      g.fillStyle = d;
      g.fillRect(0, 0, w, h);
    }, { repeat: false }),
    color: 0xc8c8c8,
  });
  back.wall(16, 3.3, 0, 2.1, 0.45, deep, ctx.flat);
  for (let i = 0; i < 16; i++) back.add(new THREE.IcosahedronGeometry(0.35 + (i % 3) * 0.14, 0), rock[i % 3]!, -7.6 + i, 0.5, 0.7);
  for (let i = 0; i < 9; i++) back.add(new THREE.ConeGeometry(0.14, 1 + (i % 3) * 0.4, 5), std(0x3a8a4a, 0.9), -7 + i * 1.8, 1, 0.75);
  back.box(17, 0.3, 1.5, 0, 0.15, 0.75, stone);
  back.box(17, 0.3, 1.5, 0, 3.95, 0.75, stone);
  for (const s of [-1, 1]) back.box(0.4, 4.1, 1.5, s * 8.3, 2.05, 0.75, stone);
  back.wall(16.2, 3.5, 0, 2.05, 1.46, new THREE.MeshStandardMaterial({ color: 0xbfe8f0, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.12, depthWrite: false }), ctx.flat);
  back.wall(8, 0.95, 0, 6.4, 2.4, sign("FISH OF THE MISSISSIPPI", "#f5f0e1", "#1c3a34", { w: 1024, h: 120 }), ctx.flat);
  back.solid(-8.7, 8.7, 0, 1.7);
  const swim: { m: THREE.Mesh; y: number; v: number; at: number; n: number }[] = [];
  FISH.forEach((id, i) => {
    const map = loader.load(`/game-v2/fish/${id}.webp`);
    map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, color: 0xcfe4e4 }));
    m.userData.long = LONG[i];
    m.renderOrder = 3;
    group.add(m);
    swim.push({ m, y: 1.1 + ((i * 0.83) % 2), v: 0.45 + (i % 3) * 0.22, at: i * 4.7, n: i });
  });
  // Shadows with fins going round the ponds.
  const pondFish: { m: THREE.Mesh; cx: number; cz: number; rx: number; rz: number; v: number; at: number }[] = [];
  const finny = new THREE.SphereGeometry(1, 10, 6).scale(0.13, 0.1, 0.52);
  for (let i = 0; i < 16; i++) {
    const p = ponds[i % 2]!;
    const m = new THREE.Mesh(finny, std([0x9ab06a, 0x5a6a4a, 0xd07a3a, 0xa8b8b0][i % 4]!, 0.5));
    m.scale.setScalar(0.9 + (i % 4) * 0.3);
    group.add(m);
    pondFish.push({ m, cx: C.x + (p.x0 + p.x1) / 2, cz: C.z, rx: 2.5 + (i % 5) * 1.1, rz: 4 + (i % 6) * 1.2, v: (0.1 + (i % 4) * 0.05) * (i % 3 ? 1 : -1), at: i * 1.3 });
  }

  // ---- The alligators on their bank in the east pond.
  f.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(3.2, 0.75, 3), std(0x7a6a4c, 1), 11, 0.05, 3.6);
  const hide = std(0x3e4a30, 0.85);
  const jaws: { m: THREE.Object3D; at: number }[] = [];
  [[10, 3.4, -1.75, 1.15], [11.8, 5, -1.2, 0.9]].forEach(([x, z, yaw, s], i) => {
    const a = new THREE.Group();
    const part = (g: THREE.BufferGeometry, px: number, py: number, pz: number, m: THREE.Material = hide) => {
      const q = new THREE.Mesh(g, m);
      q.position.set(px, py, pz);
      a.add(q);
      return q;
    };
    part(new THREE.SphereGeometry(1, 14, 8).scale(0.42, 0.24, 1.1), 0, 0.26, 0);
    part(new THREE.ConeGeometry(0.3, 2, 8).rotateX(-Math.PI / 2).scale(1, 0.7, 1), 0, 0.2, -1.8);
    part(new THREE.BoxGeometry(0.4, 0.12, 0.95), 0, 0.17, 1.4);
    const top = new THREE.Group();
    top.position.set(0, 0.25, 0.95);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.95).translate(0, 0.04, 0.46), hide);
    top.add(lid);
    for (const e of [-0.13, 0.13]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std(0xd8c040, 0.4));
      eye.position.set(e, 0.15, 0.1);
      top.add(eye);
    }
    const teeth = std(0xf0ead8, 0.6);
    for (let k = 0; k < 6; k++) for (const e of [-0.17, 0.17]) part(new THREE.ConeGeometry(0.02, 0.08, 4), e, 0.27, 1.1 + k * 0.13, teeth);
    a.add(top);
    for (let k = 0; k < 7; k++) part(new THREE.ConeGeometry(0.07, 0.14, 4), 0, 0.52 - Math.abs(k - 3) * 0.03, 0.75 - k * 0.27);
    for (const [lx, lz] of [[-0.42, 0.6], [0.42, 0.6], [-0.42, -0.6], [0.42, -0.6]] as const) part(new THREE.BoxGeometry(0.3, 0.12, 0.2), lx, 0.08, lz);
    a.position.set(C.x + x!, 0.72, C.z + z!);
    a.rotation.y = yaw!;
    a.scale.setScalar(s!);
    group.add(a);
    jaws.push({ m: top, at: i * 2.3 });
  });
  f.box(2.4, 1, 0.1, 6.2, 1.5, 7.2, sign("ALLIGATORS", "#ffd23a", "#3a1a0c", { sub: "KEEP HANDS BEHIND THE ROCKS", w: 512, h: 208 }), ctx.flat, -Math.PI / 2);

  // ---- The grill on the east wall.
  const east = new Frame(ctx, C.x + R, C.z, YAW.west);
  east.box(8, 1.05, 0.9, 0, 0.53, 2.6, stone);
  east.box(8.3, 0.1, 1.1, 0, 1.1, 2.6, dark);
  east.box(8.6, 1.4, 0.2, 0, 6.3, 2.35, dark);
  east.wall(8.2, 1.26, 0, 6.3, 2.47, neon(ctx, "THE LODGE GRILL", "#ff8a3c", { sub: "CATFISH · HUSHPUPPIES · SLAW", w: 1024, h: 176, border: false }), ctx.flat);
  east.solid(-4.2, 4.2, 0, 3.2);
  // The way back out to the river.
  const df = new Frame(ctx, C.x, C.z + R, YAW.north);
  df.box(5.4, 4, 0.3, 0, 2, 0.3, dark);
  for (const s of [-1, 1]) df.box(2.2, 3.5, 0.12, s * 1.2, 1.75, 0.5, emissiveMat(ctx, 0xbfe0ff, 0.4, 0.8));
  df.wall(1.8, 0.4, 0, 3.78, 0.58, sign("EXIT", "#39ff14", "#0a0a0b", { w: 256, h: 64 }), ctx.flat);

  light(group, lights, C.x, 9, C.z + 17, 0xffd0a0, 170, 34);
  light(group, lights, C.x - 17, 10, C.z, 0xffe6c0, 190, 34);
  light(group, lights, C.x + 17, 10, C.z, 0xffe6c0, 190, 34);
  light(group, lights, C.x, 9, C.z - 18, 0xbfe6e0, 170, 32);
  light(group, lights, C.x, 30, C.z, 0x9fc8ff, 260, 46);
  finish(ctx, group);
  let snapped = -10;
  let now = 0;
  return {
    id: "pyramid",
    group,
    bounds: { minX: C.x - R, maxX: C.x + R, minZ: C.z - R, maxZ: C.z + R },
    solids: ctx.solids,
    floorY: 0,
    spawn: { x: C.x, z: C.z + R - 5.4, heading: Math.PI },
    exit: { x: C.x, z: C.z + R - 1.4 },
    lights,
    ambient: { sky: 0xd8e6ff, ground: 0x4a3e2c, power: 1.3 },
    boom: 6.4,
    tackle: { x: C.x - R + 4.3, z: C.z },
    gators: { x: C.x + 5.4, z: C.z + 4 },
    grill: { x: C.x + R - 4.2, z: C.z },
    staff: [
      { x: C.x - R + 1.7, z: C.z, heading: Math.PI / 2 },
      { x: C.x + R - 1.5, z: C.z, heading: -Math.PI / 2 },
    ],
    stops: [
      { x: C.x + 5.2, z: C.z + 7, fx: C.x + 11, fz: C.z + 3.6 },
      { x: C.x - 5.2, z: C.z - 4, fx: C.x - 15, fz: C.z },
      { x: C.x + 5, z: C.z - 6, fx: C.x + 11, fz: C.z + 3.6 },
      { x: C.x - 3, z: C.z - R + 3.4, fx: C.x - 3, fz: C.z - R },
      { x: C.x + 4, z: C.z - R + 3.2, fx: C.x + 4, fz: C.z - R },
      { x: C.x - 18.4, z: C.z + 17.6, fx: C.x - 16.5, fz: C.z + 17.6 },
      { x: C.x - 15, z: C.z - 17.6, fx: C.x - 13, fz: C.z - 17.6 },
      { x: C.x - 4.6, z: C.z + 20, fx: C.x - 9.5, fz: C.z + 21.5 },
      { x: C.x + 17.8, z: C.z + 18.4, fx: C.x + 20.6, fz: C.z + 18.2 },
      { x: C.x + R - 5, z: C.z + 2.4, fx: C.x + R, fz: C.z + 2 },
      { x: C.x - R + 5, z: C.z + 2.6, fx: C.x - R, fz: C.z + 2 },
    ],
    lift: { x: C.x, z: C.z + 4.4, heading: 0 },
    shaft: { cab, x: C.x, z: C.z, y0: 0.1, y1: 33.5, seconds: 11, yaw: 0, floors: ["The swamp", "The lodge", "Over the trees", "Up the steel", "The Lookout"] },
    snap() {
      snapped = now;
    },
    pulse(time) {
      now = time;
      for (const s of swim) {
        const img = (s.m.material as THREE.MeshBasicMaterial).map?.image as { width?: number; height?: number } | undefined;
        const long = s.m.userData.long as number;
        s.m.scale.set(long, long * 2 * (img?.width ? img.height! / img.width : 0.4), 1);
        const span = 14.4 - long;
        const u = (time * s.v + s.at) % (span * 2);
        const right = u < span;
        s.m.position.set(C.x - span / 2 + (right ? u : span * 2 - u), s.y + Math.sin(time * 0.7 + s.n) * 0.16, C.z - R + 0.8 + (s.n % 4) * 0.13);
        s.m.rotation.set(0, (right ? 0 : Math.PI) + Math.sin(time * 5 * s.v + s.n) * 0.14, 0);
      }
      for (const p of pondFish) {
        const a = p.at + time * p.v;
        p.m.position.set(p.cx + Math.cos(a) * p.rx, 0.36, p.cz + Math.sin(a) * p.rz);
        p.m.rotation.y = Math.atan2(-Math.sin(a) * p.rx * Math.sign(p.v), Math.cos(a) * p.rz * Math.sign(p.v)) + Math.sin(time * 6 + p.at) * 0.16;
      }
      const since = time - snapped;
      for (const j of jaws) {
        const idle = Math.max(0, Math.sin(time * 0.35 + j.at) - 0.55) * 0.7;
        j.m.rotation.x = since < 1.6 ? -Math.abs(Math.sin(since * 9 + j.at)) * 0.7 : -idle;
      }
      flames.forEach((m, i) => m.scale.set(1, 0.8 + Math.sin(time * (9 + i) + i * 2) * 0.25, 1));
    },
  };
}
