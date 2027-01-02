import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { WrapPackName } from "../../game/vehicleWraps";
import { photo } from "../gfx/photo";
import { cropTex, tex } from "../gfx/tex";
import type { CarKind } from "./vehicle";

/**
 * The cars off the vehicle board: a long classic coupe on gold wheels, a square-shouldered
 * sedan, a tall SUV and a work van. Bodies are lofted, so light runs along a fender the way it
 * should. Metres, nose along +Z, wheels on the ground at y 0. Every car of a kind shares one set
 * of geometry; only its paint and lamps are its own.
 */

type Station = { z: number; w: number; lo: number; top: number; round?: number };
type Spec = {
  len: number;
  width: number;
  wheel: number;
  axle: [number, number];
  body: Station[];
  /** Greenhouse: base and roof corners along Z, belt and roof heights, half widths. */
  cabin: { belt: number; roof: number; b0: number; b1: number; r0: number; r1: number; wb: number; wr: number; posts: number[] };
  trim: "chrome" | "black";
  /** Solid sides behind this Z, for the van. */
  panelTo?: number;
};

const SPECS: Record<CarKind, Spec> = {
  coupe: {
    len: 4.9,
    width: 1.92,
    wheel: 0.37,
    axle: [1.52, -1.42],
    body: [
      { z: -2.45, w: 0.84, lo: 0.42, top: 0.86 },
      { z: -2.32, w: 0.91, lo: 0.32, top: 0.95 },
      { z: -1.4, w: 0.96, lo: 0.27, top: 0.98 },
      { z: -0.5, w: 0.95, lo: 0.25, top: 0.97 },
      { z: 0.6, w: 0.95, lo: 0.25, top: 0.96 },
      { z: 1.4, w: 0.95, lo: 0.27, top: 0.95 },
      { z: 2.2, w: 0.91, lo: 0.32, top: 0.9 },
      { z: 2.45, w: 0.85, lo: 0.42, top: 0.82 },
    ],
    cabin: { belt: 0.95, roof: 1.4, b0: -1.62, b1: 0.72, r0: -0.82, r1: 0.02, wb: 0.85, wr: 0.66, posts: [-0.42] },
    trim: "chrome",
  },
  sedan: {
    len: 4.86,
    width: 1.84,
    wheel: 0.34,
    axle: [1.46, -1.38],
    body: [
      { z: -2.43, w: 0.82, lo: 0.4, top: 0.9 },
      { z: -2.3, w: 0.89, lo: 0.3, top: 1 },
      { z: -1.3, w: 0.92, lo: 0.25, top: 1.01 },
      { z: 0, w: 0.92, lo: 0.23, top: 0.98 },
      { z: 1.1, w: 0.91, lo: 0.24, top: 0.96 },
      { z: 2.18, w: 0.88, lo: 0.3, top: 0.88 },
      { z: 2.43, w: 0.8, lo: 0.4, top: 0.78 },
    ],
    cabin: { belt: 0.96, roof: 1.45, b0: -1.72, b1: 0.86, r0: -1.05, r1: 0.12, wb: 0.84, wr: 0.68, posts: [-0.42] },
    trim: "chrome",
  },
  suv: {
    len: 4.96,
    width: 2,
    wheel: 0.42,
    axle: [1.5, -1.42],
    body: [
      { z: -2.48, w: 0.92, lo: 0.5, top: 1.12 },
      { z: -2.38, w: 0.98, lo: 0.4, top: 1.18 },
      { z: -1, w: 1, lo: 0.36, top: 1.17 },
      { z: 0.4, w: 1, lo: 0.36, top: 1.15 },
      { z: 1.2, w: 0.99, lo: 0.36, top: 1.13 },
      { z: 2.25, w: 0.96, lo: 0.42, top: 1.05 },
      { z: 2.48, w: 0.9, lo: 0.5, top: 0.94 },
    ],
    cabin: { belt: 1.14, roof: 1.82, b0: -2.4, b1: 1.02, r0: -2.16, r1: 0.42, wb: 0.92, wr: 0.78, posts: [-1.34, -0.3] },
    trim: "black",
  },
  van: {
    len: 5.5,
    width: 2.06,
    wheel: 0.38,
    axle: [1.78, -1.62],
    body: [
      { z: -2.75, w: 1, lo: 0.42, top: 1.24 },
      { z: -2.66, w: 1.03, lo: 0.34, top: 1.27 },
      { z: 0, w: 1.03, lo: 0.32, top: 1.27 },
      { z: 1.5, w: 1.02, lo: 0.34, top: 1.24 },
      { z: 2.5, w: 0.98, lo: 0.4, top: 1.08 },
      { z: 2.75, w: 0.9, lo: 0.48, top: 0.92 },
    ],
    cabin: { belt: 1.25, roof: 2.36, b0: -2.68, b1: 2.0, r0: -2.62, r1: 0.92, wb: 0.99, wr: 0.88, posts: [0.6] },
    trim: "black",
    panelTo: 0.5,
  },
};

/** A tube of skin through the stations. Each ring runs from the sill, up the side, over the top. */
function loft(stations: Station[], crown: number) {
  const ring = (s: Station) => {
    const h = s.top - s.lo;
    const half: [number, number][] = [
      [0, s.lo],
      [s.w * 0.82, s.lo],
      [s.w * 0.95, s.lo + h * 0.06],
      [s.w * 0.99, s.lo + h * 0.2],
      [s.w, s.lo + h * 0.46],
      [s.w * 0.995, s.lo + h * 0.72],
      [s.w * 0.965, s.lo + h * 0.9],
      [s.w * 0.9, s.top - 0.012],
      [s.w * 0.78, s.top + crown * 0.35],
      [s.w * 0.4, s.top + crown * 0.85],
      [0, s.top + crown],
    ];
    return [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  };
  // More rings than stations, eased between them, so highlights run smooth.
  const fine: Station[] = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i]!;
    const b = stations[i + 1]!;
    const n = b.z - a.z > 0.5 ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const e = t * t * (3 - 2 * t);
      fine.push({ z: a.z + (b.z - a.z) * t, w: a.w + (b.w - a.w) * e, lo: a.lo + (b.lo - a.lo) * e, top: a.top + (b.top - a.top) * e });
    }
  }
  fine.push(stations[stations.length - 1]!);
  const pos: number[] = [];
  const idx: number[] = [];
  const m = ring(fine[0]!).length;
  for (const s of fine) for (const [x, y] of ring(s)) pos.push(x, y, s.z);
  for (let i = 0; i < fine.length - 1; i++)
    for (let k = 0; k < m; k++) {
      const a = i * m + k;
      const b = i * m + ((k + 1) % m);
      idx.push(a, a + m, b, b, a + m, b + m);
    }
  for (const [end, flip] of [
    [0, false],
    [fine.length - 1, true],
  ] as const) {
    const s = fine[end]!;
    const c = pos.length / 3;
    pos.push(0, (s.lo + s.top) / 2, s.z);
    const from = c + 1;
    for (const [x, y] of ring(s)) pos.push(x, y, s.z);
    for (let k = 0; k < m; k++) {
      const a = from + k;
      const b = from + ((k + 1) % m);
      if (flip) idx.push(c, b, a);
      else idx.push(c, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // The winding above can come out either way round: make sure the skin faces out.
  g.computeVertexNormals();
  const n = g.attributes.normal!;
  let out = 0;
  for (let i = 0; i < n.count; i++) out += n.getX(i) * pos[i * 3]!;
  if (out < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

type Slot = "paint" | "chrome" | "black" | "glass" | "head" | "brake" | "plate";
type Kit = { slots: Partial<Record<Slot, THREE.BufferGeometry>>; tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry };

const kits = new Map<CarKind, Kit>();

function strip(g: THREE.BufferGeometry) {
  const f = g.index ? g.toNonIndexed() : g;
  if (!f.attributes.uv) f.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(f.attributes.position!.count * 2), 2));
  if (!f.attributes.normal) f.computeVertexNormals();
  for (const k of Object.keys(f.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") f.deleteAttribute(k);
  return f;
}

function kitFor(kind: CarKind): Kit {
  const had = kits.get(kind);
  if (had) return had;
  const S = SPECS[kind];
  const bins: Record<Slot, THREE.BufferGeometry[]> = { paint: [], chrome: [], black: [], glass: [], head: [], brake: [], plate: [] };
  const put = (slot: Slot, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const f = strip(g);
    f.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    bins[slot].push(f);
  };
  const box = (slot: Slot, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => put(slot, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  const bar = (slot: Slot, len: number, r: number, x: number, y: number, z: number) => put(slot, new THREE.CapsuleGeometry(r, len, 4, 10), x, y, z, 0, 0, Math.PI / 2);
  const old = S.trim === "chrome";
  const trim: Slot = old ? "chrome" : "black";
  const W = S.width / 2;

  put("paint", loft(S.body, kind === "coupe" ? 0.035 : 0.045));
  const C = S.cabin;

  // Glasshouse: four raked faces of dark glass, a painted roof and painted posts over them.
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const quad = (slot: Slot, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const g = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
    g.computeVertexNormals();
    put(slot, g);
  };
  const base = C.belt - 0.03;
  const B = [P(C.wb, base, C.b1), P(-C.wb, base, C.b1), P(-C.wb, base, C.b0), P(C.wb, base, C.b0)] as const;
  const R = [P(C.wr, C.roof, C.r1), P(-C.wr, C.roof, C.r1), P(-C.wr, C.roof, C.r0), P(C.wr, C.roof, C.r0)] as const;
  quad("glass", B[1], B[0], R[0], R[1]);
  quad(kind === "van" ? "paint" : "glass", B[3], B[2], R[2], R[3]);
  quad("glass", B[0], B[3], R[3], R[0]);
  quad("glass", B[2], B[1], R[1], R[2]);
  // Roof: a shallow pillow with an edge.
  const roof: Station[] = [];
  const span = C.r1 - C.r0;
  for (const [t, k, drop] of [[-0.04, 0.9, 0.035], [0.06, 0.99, 0.004], [0.5, 1, 0], [0.94, 0.99, 0.006], [1.04, 0.92, 0.04]] as const)
    roof.push({ z: C.r0 + span * t, w: (C.wr + 0.035) * k, lo: C.roof - 0.045, top: C.roof + 0.02 - drop });
  put("paint", loft(roof, 0.045));
  /** A post: a flat strip of metal just outside the glass, from the belt to the roof. */
  const post = (slot: Slot, s: number, b0: number, b1: number, r0: number, r1: number) => {
    const o = 0.008;
    const a = P(s * (C.wb + o), base, b0);
    const b = P(s * (C.wb + o), base, b1);
    const c = P(s * (C.wr + o), C.roof, r1);
    const d = P(s * (C.wr + o), C.roof, r0);
    if (s > 0) quad(slot, b, a, d, c);
    else quad(slot, a, b, c, d);
  };
  for (const s of [1, -1]) {
    post("paint", s, C.b1 - 0.075, C.b1, C.r1 - 0.06, C.r1);
    // The back post is broad on the coupe, the way those roofs were.
    const broad = kind === "coupe" ? 0.5 : kind === "sedan" ? 0.24 : 0.16;
    post("paint", s, C.b0, C.b0 + broad, C.r0, C.r0 + broad * 0.72);
    for (const z of C.posts) {
      const t = (z - C.b0) / (C.b1 - C.b0);
      const zr = C.r0 + t * (C.r1 - C.r0);
      post(kind === "sedan" ? "paint" : "black", s, z - 0.035, z + 0.035, zr - 0.03, zr + 0.03);
    }
    // The same posts seen from in front and behind: a slim frame round each screen.
    for (const [zb, zr, face] of [
      [C.b1, C.r1, 1],
      [C.b0, C.r0, -1],
    ] as const) {
      const o = 0.008 * face;
      const i0 = P(s * (C.wb - 0.06), base, zb + o);
      const i1 = P(s * C.wb, base, zb + o);
      const i2 = P(s * C.wr, C.roof, zr + o);
      const i3 = P(s * (C.wr - 0.05), C.roof, zr + o);
      if (s * face > 0) quad("paint", i0, i1, i2, i3);
      else quad("paint", i1, i0, i3, i2);
    }
    if (S.panelTo !== undefined) {
      const t = (S.panelTo - C.b0) / (C.b1 - C.b0);
      const zt = C.r0 + t * (C.r1 - C.r0);
      const a = P(s * (C.wb + 0.012), base, S.panelTo);
      const b = P(s * (C.wb + 0.012), base, C.b0);
      const c = P(s * (C.wr + 0.012), C.roof, C.r0);
      const d = P(s * (C.wr + 0.012), C.roof, zt);
      if (s > 0) quad("paint", a, b, c, d);
      else quad("paint", b, a, d, c);
    }
    // Belt moulding, side spear, sill, door cuts, handle, mirror.
    box(trim, 0.02, 0.022, C.b1 - C.b0 - 0.1, s * (C.wb + 0.045), C.belt + 0.008, (C.b0 + C.b1) / 2);
    const mid = S.body[Math.floor(S.body.length / 2)]!;
    box(trim, 0.022, 0.03, S.len - 1.1, s * (mid.w + 0.002), mid.lo + (mid.top - mid.lo) * 0.45, 0);
    box("black", 0.05, 0.07, S.axle[0] - S.axle[1] - S.wheel * 2.5, s * (mid.w * 0.93), mid.lo + 0.02, (S.axle[0] + S.axle[1]) / 2);
    const cuts = kind === "coupe" ? [0.62, -0.72] : kind === "van" ? [1.36, 0.42] : [0.8, -0.34, -1.12];
    for (const z of cuts) box("black", 0.012, (mid.top - mid.lo) * 0.78, 0.012, s * (mid.w - 0.001), mid.lo + (mid.top - mid.lo) * 0.5, z);
    for (const z of cuts.slice(1)) box("chrome", 0.03, 0.03, 0.17, s * (mid.w + 0.008), mid.top - 0.2, z + 0.18);
    put("black", new THREE.CapsuleGeometry(0.065, 0.1, 4, 8), s * (C.wb + 0.16), C.belt + 0.1, C.b1 - 0.28, 0, 0, Math.PI / 2);
    box("black", 0.14, 0.03, 0.05, s * (C.wb + 0.06), C.belt + 0.06, C.b1 - 0.28);
    for (const az of S.axle) {
      // The arch: a dark well, and a lip round it.
      put("black", new THREE.RingGeometry(S.wheel * 0.9, S.wheel * 1.2, 28), s * (W + 0.012), S.wheel * 1.02, az, 0, (s * Math.PI) / 2, 0);
      put(old ? "chrome" : "black", new THREE.TorusGeometry(S.wheel * 1.21, 0.018, 6, 24, Math.PI * 1.08), s * (W + 0.018), S.wheel * 1.02, az, 0, Math.PI / 2, 0);
    }
  }

  const nose = S.len / 2;
  const f = S.body[S.body.length - 1]!;
  const r = S.body[0]!;
  const fy = (f.lo + f.top) / 2;
  const ry = (r.lo + r.top) / 2;
  if (kind === "coupe") {
    // Blade bumpers, a wide egg-crate grille, paired round lamps; long bars of red at the back.
    bar("chrome", 1.62, 0.075, 0, f.lo + 0.09, nose + 0.05);
    bar("chrome", 1.62, 0.075, 0, r.lo + 0.1, -nose - 0.05);
    for (const s of [-0.42, 0.42]) {
      box("chrome", 0.07, 0.2, 0.09, s, f.lo + 0.12, nose + 0.09);
      box("chrome", 0.07, 0.2, 0.09, s, r.lo + 0.13, -nose - 0.09);
    }
    box("black", 1.5, 0.21, 0.05, 0, fy + 0.06, nose + 0.005);
    for (let i = 0; i < 5; i++) box("chrome", 0.72, 0.01, 0.03, 0, fy - 0.02 + i * 0.04, nose + 0.03);
    for (let i = -4; i <= 4; i++) box("chrome", 0.01, 0.19, 0.03, i * 0.085, fy + 0.06, nose + 0.03);
    box("chrome", 1.56, 0.025, 0.06, 0, fy + 0.175, nose + 0.01);
    for (const x of [-0.65, -0.47, 0.47, 0.65]) {
      put("chrome", new THREE.TorusGeometry(0.082, 0.014, 8, 18), x, fy + 0.06, nose + 0.035);
      put("head", new THREE.SphereGeometry(0.078, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), x, fy + 0.06, nose + 0.015, Math.PI / 2);
    }
    box("black", 1.56, 0.19, 0.04, 0, ry + 0.07, -nose - 0.003);
    for (const s of [-1, 1]) for (const k of [0.3, 0.49, 0.68]) box("brake", 0.165, 0.13, 0.04, s * k, ry + 0.07, -nose - 0.015);
    box("chrome", 1.6, 0.02, 0.05, 0, ry + 0.175, -nose - 0.008);
    // Hood spears.
    for (const s of [-1, 1]) box("chrome", 0.022, 0.018, 1.25, s * 0.42, 0.985, 1.55, 0.045);
  } else {
    const tall = kind === "sedan" ? 0.13 : kind === "suv" ? 0.19 : 0.24;
    box("black", f.w * 2.02, 0.2, 0.14, 0, f.lo + 0.08, nose + 0.01);
    box("black", r.w * 2.02, 0.2, 0.14, 0, r.lo + 0.08, -nose - 0.01);
    if (kind === "suv") {
      box("chrome", f.w * 1.5, 0.05, 0.05, 0, f.lo + 0.15, nose + 0.09);
      for (const s of [-1, 1]) box("chrome", 0.045, 0.045, C.r1 - C.r0 - 0.3, s * (C.wr - 0.06), C.roof + 0.09, (C.r0 + C.r1) / 2);
      for (const s of [-1, 1]) for (const z of [C.r0 + 0.3, C.r1 - 0.3]) box("black", 0.04, 0.07, 0.08, s * (C.wr - 0.06), C.roof + 0.06, z);
    }
    const gy = f.top - 0.02 - tall * 0.7;
    box("black", f.w * 0.94, tall * 1.25, 0.05, 0, gy, nose + 0.01);
    for (let i = 0; i < 4; i++) box("chrome", f.w * 0.9, 0.014, 0.03, 0, gy - tall * 0.45 + i * tall * 0.3, nose + 0.035);
    box("chrome", 0.09, 0.09, 0.02, 0, gy, nose + 0.055, 0, 0, Math.PI / 4);
    for (const s of [-1, 1]) {
      box("chrome", f.w * 0.42, tall * 1.1, 0.05, s * f.w * 0.72, gy, nose - 0.015, 0, s * 0.18);
      box("head", f.w * 0.36, tall * 0.8, 0.05, s * f.w * 0.72, gy, nose + 0.008, 0, s * 0.18);
      const ty = kind === "van" ? 1.55 : kind === "suv" ? r.top - 0.2 : r.top - 0.17;
      const th = kind === "van" ? 0.5 : kind === "suv" ? 0.3 : 0.15;
      const tw = kind === "van" ? 0.13 : kind === "suv" ? 0.18 : 0.42;
      box("brake", tw, th, 0.05, s * (r.w - tw / 2 - 0.02), ty, -nose + (kind === "van" ? 0.03 : -0.004));
    }
    if (kind === "van") {
      box("black", 0.014, 1.8, 0.02, 0, 1.4, -nose + 0.055);
      for (const s of [-1, 1]) box("glass", 0.62, 0.44, 0.02, s * 0.42, 1.86, -nose + 0.075);
    }
  }
  const plate = (y: number, z: number, turn: number) => {
    put("chrome", new THREE.BoxGeometry(0.37, 0.19, 0.015), 0, y, z);
    put("plate", new THREE.PlaneGeometry(0.34, 0.16), 0, y, z + (turn ? -0.012 : 0.012), 0, turn, 0);
  };
  plate(f.lo + 0.11, nose + (kind === "coupe" ? 0.14 : 0.1), 0);
  plate(kind === "coupe" ? ry + 0.05 : r.lo + (kind === "van" ? 0.4 : 0.32), -nose - (kind === "van" ? 0.0 : 0.045), Math.PI);
  for (const s of kind === "coupe" ? [-0.5, 0.5] : [0.5]) put("chrome", new THREE.CylinderGeometry(0.035, 0.035, 0.2, 10), s, r.lo - 0.02, -nose + 0.05, Math.PI / 2);

  // Wheel, axle along X, the dressed side facing +X.
  const wr = S.wheel;
  const tyre = strip(
    new THREE.LatheGeometry(
      [
        [wr * 0.66, -0.11],
        [wr * 0.93, -0.12],
        [wr, -0.085],
        [wr, 0.085],
        [wr * 0.93, 0.12],
        [wr * 0.66, 0.11],
      ].map(([x, y]) => new THREE.Vector2(x!, y!)),
      26,
    ),
  );
  tyre.rotateZ(-Math.PI / 2);
  const rims: THREE.BufferGeometry[] = [];
  const rimPart = (g: THREE.BufferGeometry) => rims.push(strip(g));
  const lip = new THREE.TorusGeometry(wr * 0.67, 0.022, 8, 28);
  lip.rotateY(Math.PI / 2);
  lip.translate(0.1, 0, 0);
  rimPart(lip);
  const dish = new THREE.CylinderGeometry(wr * 0.66, wr * 0.5, 0.06, 24, 1, true);
  dish.rotateZ(-Math.PI / 2);
  dish.translate(0.075, 0, 0);
  rimPart(dish);
  const spokes = kind === "coupe" ? 10 : kind === "van" ? 8 : 5;
  for (let i = 0; i < spokes; i++) {
    const g = new THREE.BoxGeometry(0.035, wr * 0.62, kind === "coupe" ? 0.032 : kind === "van" ? 0.05 : 0.085);
    g.translate(0.075, wr * 0.35, 0);
    g.rotateX((i / spokes) * Math.PI * 2);
    rimPart(g);
  }
  const hub = new THREE.CylinderGeometry(wr * 0.16, wr * 0.22, 0.09, 14);
  hub.rotateZ(-Math.PI / 2);
  hub.translate(0.085, 0, 0);
  rimPart(hub);
  if (kind === "coupe") {
    // The thin white wall.
    const g = new THREE.RingGeometry(wr * 0.74, wr * 0.82, 28);
    g.rotateY(Math.PI / 2);
    g.translate(0.119, 0, 0);
    rimPart(g);
  }
  const slots: Kit["slots"] = {};
  for (const k of Object.keys(bins) as Slot[]) if (bins[k].length) slots[k] = mergeGeometries(bins[k], false)!;
  const kit = { slots, tyre, rim: mergeGeometries(rims, false)! };
  kits.set(kind, kit);
  return kit;
}

const shared = {
  chrome: null as THREE.MeshStandardMaterial | null,
  black: null as THREE.MeshStandardMaterial | null,
  glass: null as THREE.MeshStandardMaterial | null,
  tyre: null as THREE.MeshStandardMaterial | null,
  gold: null as THREE.MeshStandardMaterial | null,
  plate: null as THREE.MeshStandardMaterial | null,
};
function mats() {
  shared.chrome ??= new THREE.MeshStandardMaterial({ color: 0xdfe3ea, roughness: 0.14, metalness: 0.92, envMapIntensity: 1.5 });
  shared.black ??= new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6, metalness: 0.2 });
  shared.glass ??= new THREE.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.05, metalness: 0.75, envMapIntensity: 1.7, side: THREE.DoubleSide });
  shared.tyre ??= new THREE.MeshStandardMaterial({ color: 0x131315, roughness: 0.92 });
  shared.gold ??= new THREE.MeshStandardMaterial({ color: 0xefbb48, roughness: 0.24, metalness: 0.6, envMapIntensity: 1.5, emissive: 0x8a5c10, emissiveIntensity: 0.45 });
  shared.plate ??= new THREE.MeshStandardMaterial({
    map: tex(
      256,
      120,
      (g, w, h) => {
        g.fillStyle = "#16150f";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "#e8b23e";
        g.lineWidth = 6;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = "#f2c04a";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.font = '400 70px "Bebas Neue", Impact, sans-serif';
        g.fillText("MEMPHIS", w / 2, h * 0.56);
      },
      { repeat: false },
    ),
    roughness: 0.5,
    emissive: 0x4a3410,
    emissiveIntensity: 0.5,
  });
  return shared as { [K in keyof typeof shared]: THREE.MeshStandardMaterial };
}

export type CarShell = {
  root: THREE.Group;
  /** Everything that leans on its springs. */
  hull: THREE.Group;
  wheels: THREE.Group[];
  headlights: THREE.MeshStandardMaterial[];
  brakes: THREE.MeshStandardMaterial[];
  length: number;
  width: number;
  wheelRadius: number;
};

const ink = new Map<string, THREE.MeshStandardMaterial>();
/** The real lettering, in gold leaf on the paint. */
function goldLeaf() {
  let m = ink.get("leaf");
  if (!m) {
    const map = photo("logo-ink", { repeat: false, fill: "rgba(0,0,0,0)" });
    m = new THREE.MeshStandardMaterial({ map, color: 0xf0b844, transparent: true, depthWrite: false, roughness: 0.3, metalness: 0.4, emissive: 0xe0a030, emissiveMap: map, emissiveIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    ink.set("leaf", m);
  }
  return m;
}
function wrapArt(key: string, url: string, x0: number, y0: number, x1: number, y1: number, w: number, h: number) {
  let m = ink.get(key);
  if (!m) {
    const map = cropTex(url, x0, y0, x1, y1, w, h);
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.32, metalness: 0.25, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    ink.set(key, m);
  }
  return m;
}

export function buildCarShell(kind: CarKind, color: number, wrap: WrapPackName | null): CarShell {
  const S = SPECS[kind];
  const kit = kitFor(kind);
  const M = mats();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.24, metalness: 0.38, envMapIntensity: 1.55, side: THREE.DoubleSide });
  const head = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.12, metalness: 0.2, emissive: 0xffe2ae, emissiveIntensity: 0.2 });
  const brake = new THREE.MeshStandardMaterial({ color: 0x9a1410, roughness: 0.2, metalness: 0.1, emissive: 0xff2410, emissiveIntensity: 0.4 });
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);
  const use: Record<Slot, THREE.Material> = { paint, chrome: M.chrome, black: M.black, glass: M.glass, head, brake, plate: M.plate };
  for (const k of Object.keys(kit.slots) as Slot[]) {
    const mesh = new THREE.Mesh(kit.slots[k]!, use[k]);
    // The body throws the shadow; the small parts would only repeat it.
    mesh.castShadow = k === "paint" || k === "glass";
    mesh.receiveShadow = k === "paint";
    hull.add(mesh);
  }
  const wheels: THREE.Group[] = [];
  const gold = !!wrap || kind === "coupe";
  for (const az of S.axle)
    for (const s of [1, -1]) {
      const g = new THREE.Group();
      const t = new THREE.Mesh(kit.tyre, M.tyre);
      t.castShadow = true;
      g.add(t, new THREE.Mesh(kit.rim, gold ? M.gold : M.chrome));
      g.position.set(s * (S.width / 2 - 0.085), S.wheel, az);
      g.userData.flipped = s < 0;
      if (s < 0) g.rotation.y = Math.PI;
      wheels.push(g);
      root.add(g);
    }
  if (wrap) {
    dress(kind, wrap, hull, S);
    hull.userData.wrapPack = wrap;
  }
  return { root, hull, wheels, headlights: [head], brakes: [brake], length: S.len, width: S.width, wheelRadius: S.wheel };
}

/** The SackReligious and Sackrow liveries: the name down each side, the mark on the hood and tail. */
function dress(kind: CarKind, wrap: WrapPackName, hull: THREE.Group, S: Spec) {
  const mid = S.body[Math.floor(S.body.length / 2)]!;
  const place = (m: THREE.Material, w: number, h: number, x: number, y: number, z: number, ry: number, rx = 0) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, 0, "YXZ");
    hull.add(p);
  };
  const sackrow = wrap.startsWith("sackrow");
  const mark = wrapArt("sr-mark", "/game/wraps/klothing-coupe/roof.webp", 0.335, 0.25, 0.665, 0.77, 256, 256);
  for (const s of [1, -1]) {
    const x = s * (mid.w + 0.014);
    if (kind === "van") {
      const url = `/game/wraps/${wrap}/${s > 0 ? "left" : "right"}.webp`;
      const [a, b] = sackrow ? (s > 0 ? [0.2, 0.72] : [0.24, 0.98]) : [0.2, 0.75];
      place(wrapArt(`${wrap}-${s}`, url, a, 0.08, b, 0.62, 1024, 384), 2.7, 1.02, s * (S.cabin.wb + 0.0), 1.82, -1.1, (s * Math.PI) / 2, -0.09);
    } else if (sackrow) {
      const url = `/game/wraps/sackrow-van/${s > 0 ? "left" : "right"}.webp`;
      const [a, b] = s > 0 ? [0.23, 0.7] : [0.27, 0.71];
      place(wrapArt(`sackrow-door-${s}`, url, a, 0.12, b, 0.64, 768, 280), 1.5, 0.5, x, mid.lo + (mid.top - mid.lo) * 0.6, 0, (s * Math.PI) / 2);
    } else place(goldLeaf(), 1.7, 0.767, x, mid.lo + (mid.top - mid.lo) * 0.56, -0.02, (s * Math.PI) / 2);
  }
  const hoodY = S.body[S.body.length - 3]!.top + 0.055;
  place(mark, 0.5, 0.5, 0, hoodY, S.len / 2 - (kind === "van" ? 0.5 : 0.98), 0, -Math.PI / 2 + (kind === "van" ? 0.35 : 0.05));
  if (kind !== "van") {
    const r = S.body[1]!;
    if (kind === "coupe") {
      // Seen from behind most of the time he drives, so the name goes across the trunk.
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.52), goldLeaf());
      p.position.set(0, r.top + 0.055, -S.len / 2 + 0.44);
      p.rotation.set(-Math.PI / 2, 0, Math.PI, "YXZ");
      p.rotation.set(-Math.PI / 2 + 0.03, 0, 0);
      p.rotation.y = 0;
      p.rotateZ(Math.PI);
      hull.add(p);
    } else place(mark, 0.26, 0.26, 0, r.top - 0.17, -S.len / 2 - 0.012, Math.PI);
  }
}
