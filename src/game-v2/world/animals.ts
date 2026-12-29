import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "../core/util";
import { tex } from "../gfx/tex";

/**
 * The animals at the zoo. Every body is one skin drawn over a spine of rounded sections, rump to
 * nose, coloured point by point, with the coat's marks painted on from the side. Legs are a second
 * piece hung from the hips so they can walk. Each kind is drawn all at once, however many there are.
 */

type Sec = [z: number, y: number, w: number, h: number];
type Col = (x: number, y: number, z: number) => number;

const hexCol = new THREE.Color();
/** Give every point of a shape a colour, and lay the coat's pattern on it flat from the side. */
function skin(g: THREE.BufferGeometry, col: number | Col, period = 1): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const p = geo.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    hexCol.setHex(typeof col === "number" ? col : col(x, y, z));
    hexCol.toArray(c, i * 3);
    uv[i * 2] = z / period;
    uv[i * 2 + 1] = y / period;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** A skin round a spine in the middle plane: smooth between the sections given, closed at both ends. */
function loft(secs: Sec[], seg = 14, sub = 4, x = 0): THREE.BufferGeometry {
  const pts: Sec[] = [];
  const at = (i: number) => secs[Math.max(0, Math.min(secs.length - 1, i))]!;
  const n = secs.length;
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      const f = (j: 0 | 1 | 2 | 3) => {
        const [a, b, c, d] = [at(i - 1)[j], at(i)[j], at(i + 1)[j], at(i + 2)[j]];
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      };
      pts.push([f(0), f(1), Math.max(0.004, f(2)), Math.max(0.004, f(3))]);
    }
  pts.push(secs[n - 1]!);
  const pos: number[] = [];
  const idx: number[] = [];
  pts.forEach((s, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tz = (b[0] - a[0]) / l;
    const ty = (b[1] - a[1]) / l;
    for (let k = 0; k < seg; k++) {
      const th = (k / seg) * Math.PI * 2;
      const up = Math.sin(th) * s[3];
      pos.push(x + Math.cos(th) * s[2], s[1] + up * tz, s[0] - up * ty);
    }
  });
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < seg; k++) {
      const a = i * seg + k;
      const b = i * seg + ((k + 1) % seg);
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
  for (const [ring, flip] of [
    [0, true],
    [pts.length - 1, false],
  ] as const) {
    const s = pts[ring]!;
    const c = pos.length / 3;
    pos.push(x, s[1], s[0]);
    for (let k = 0; k < seg; k++) {
      const a = ring * seg + k;
      const b = ring * seg + ((k + 1) % seg);
      if (flip) idx.push(c, b, a);
      else idx.push(c, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
  new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z);
const cone = (r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0) =>
  new THREE.ConeGeometry(r, h, 7).translate(0, h / 2, 0).rotateX(rx).rotateZ(rz).translate(x, y, z);

export type Kind =
  | "elephant"
  | "giraffe"
  | "giraffeFed"
  | "zebra"
  | "lion"
  | "lioness"
  | "tiger"
  | "gorilla"
  | "orangutan"
  | "hippo"
  | "crocodile"
  | "flamingo"
  | "crane"
  | "redpanda"
  | "panda"
  | "polar"
  | "grizzly"
  | "elk"
  | "bison"
  | "wolf"
  | "sealion";

export type Species = {
  body: THREE.BufferGeometry;
  leg: THREE.BufferGeometry | null;
  /** Where the legs hang from. */
  hips: [number, number, number][];
  coat?: "tiger" | "zebra" | "giraffe";
  /** Metres a second at a walk. */
  pace: number;
};

type Quad = {
  /** Height of the back, half the body's length, half its width and half its depth. */
  back: number;
  len: number;
  wide: number;
  deep: number;
  /** Where the neck meets the head, and how thick it is there. */
  poll: [number, number, number];
  /** Head radius, how far the muzzle runs past it, how much it drops and how thick it is. */
  head: [number, number, number, number];
  leg: number;
  foot?: number;
  coat: number | Col;
  legs?: number | Col;
  shoulder?: number;
  period?: number;
  nose?: number;
  extra?: THREE.BufferGeometry[];
};

function quad(q: Quad, pace: number, coat?: Species["coat"]): Species {
  const { back, len: l, wide: w, deep: b } = q;
  const c = back - b;
  const sh = q.shoulder ?? 1;
  const [pz, py, pr] = q.poll;
  const [hr, ml, drop, mr] = q.head;
  const per = q.period ?? 1;
  const parts = [
    skin(
      loft([
        [-l * 1.04, c + b * 0.25, w * 0.2, b * 0.25],
        [-l * 0.9, c + b * 0.12, w * 0.78, b * 0.82],
        [-l * 0.45, c, w, b * 0.98],
        [l * 0.15, c - b * 0.04, w * 1.02, b],
        [l * 0.68, c + b * 0.05 * sh, w * 0.92 * sh, b * 0.98 * sh],
        [(l * 0.95 + pz * 0.35) / 1.35, c * 0.55 + py * 0.45, (w * 0.7 + pr) / 1.9, (b * 0.8 + pr) / 1.75],
        [pz, py, pr, pr],
      ]),
      q.coat,
      per,
    ),
    skin(
      loft(
        [
          [pz - hr * 0.7, py - hr * 0.05, hr * 0.62, hr * 0.62],
          [pz - hr * 0.1, py + hr * 0.12, hr * 0.98, hr],
          [pz + hr * 0.6, py, hr * 0.86, hr * 0.85],
          [pz + hr * 0.9 + ml * 0.4, py - drop * 0.7, (hr * 0.5 + mr) / 1.5, (hr * 0.5 + mr) / 1.55],
          [pz + hr * 0.8 + ml, py - drop, mr, mr * 0.9],
          [pz + hr * 0.95 + ml, py - drop, mr * 0.55, mr * 0.5],
        ],
        12,
        3,
      ),
      q.coat,
      per,
    ),
  ];
  // Eyes and nose.
  for (const s of [-1, 1]) parts.push(skin(ball(hr * 0.13, s * hr * 0.72, py + hr * 0.28, pz + hr * 0.62), 0x0c0a08));
  if (q.nose !== undefined) parts.push(skin(ball(mr * 0.42, 0, py - drop + mr * 0.45, pz + hr * 0.95 + ml, 1.2, 0.7, 0.8), q.nose));
  for (const e of q.extra ?? []) parts.push(e);
  const r = q.leg;
  const foot = q.foot ?? 1.05;
  const leg = skin(
    loft(
      [
        [0, b * 0.35, r * 0.9, r * 1.15],
        [0.02, 0, r * 1.25, r * 1.6],
        [-r * 0.15, -c * 0.42, r * 0.85, r * 0.95],
        [r * 0.05, -c * 0.72, r * 0.72, r * 0.74],
        [r * 0.1, -c + r * 0.55, r * 0.78, r * 0.8],
        [r * 0.25, -c + 0.012, r * foot, r * foot * 1.15],
      ],
      10,
      3,
    ),
    q.legs ?? q.coat,
    per,
  );
  return {
    body: mergeGeometries(parts)!,
    leg,
    hips: [
      [-w * 0.56, c, -l * 0.74],
      [w * 0.56, c, -l * 0.74],
      [-w * 0.58, c, l * 0.62],
      [w * 0.58, c, l * 0.62],
    ],
    coat,
    pace,
  };
}

/** Round ears either side of the head. */
const ears = (r: number, x: number, y: number, z: number, col: number, flat = 0.45) =>
  [-1, 1].map((s) => skin(ball(r, s * x, y, z, 1, 1, flat), col));
const points = (r: number, h: number, x: number, y: number, z: number, col: number) =>
  [-1, 1].map((s) => skin(cone(r, h, s * x, y, z, -0.1, -s * 0.25), col));
const tail = (secs: Sec[], col: number | Col, per = 1) => skin(loft(secs, 7, 3), col, per);

/** Lighter underneath: most coats are. */
const under = (top: number, low: number, y: number): Col => (_x, yy) => (yy < y ? low : top);

function bigCat(top: number, low: number, o: { mane?: boolean; coat?: Species["coat"] } = {}) {
  const extra = [
    ...ears(0.09, 0.17, 1.24, 1.0, o.coat ? 0x2a1a10 : top),
    tail([[-0.92, 0.86, 0.05, 0.05], [-1.2, 0.62, 0.04, 0.04], [-1.42, 0.34, 0.035, 0.035], [-1.7, 0.36, 0.035, 0.035], [-1.84, 0.46, o.coat ? 0.04 : 0.07, o.coat ? 0.04 : 0.07]], (_x, _y, z) => (z < -1.68 ? 0x2a1a10 : top)),
    skin(ball(0.11, 0, 0.95, 1.42, 1.25, 0.8, 0.8), 0xefe2cc),
  ];
  if (o.mane) {
    const m: Col = (x, y, z) => ((Math.sin(x * 40) + Math.sin(y * 34 + z * 21)) * 0.5 > 0.1 ? 0x5e3214 : 0x7d4a1e);
    extra.push(skin(loft([[0.52, 0.84, 0.2, 0.3], [0.68, 0.94, 0.42, 0.5], [0.92, 1.06, 0.42, 0.46], [1.06, 1.1, 0.26, 0.3]], 16, 4), m));
  }
  return quad(
    { back: 1.02, len: 0.86, wide: 0.27, deep: 0.3, poll: [1.02, 1.08, 0.2], head: [0.22, 0.14, 0.09, 0.12], leg: 0.1, foot: 1.3, coat: under(top, low, 0.5), legs: top, shoulder: 1.05, period: 1.1, nose: 0x7a3a34, extra },
    0.55,
    o.coat,
  );
}

function bear(col: number, muzzle: number, hump: number) {
  return quad(
    {
      back: 1.32, len: 1.0, wide: 0.46, deep: 0.46, poll: [1.22, 1.14, 0.26], head: [0.27, 0.24, 0.1, 0.13], leg: 0.17, foot: 1.3, coat: col, shoulder: 1.05 + hump, period: 1, nose: 0x120e0c,
      extra: [...ears(0.09, 0.2, 1.4, 1.16, col), skin(ball(0.14, 0, 1.06, 1.58, 0.95, 0.75, 1), muzzle), skin(ball(0.12, 0, 1.0, -1.04), col)],
    },
    0.6,
  );
}

function ape(col: number, face: number, k: number, shag: boolean): Species {
  // Up on the knuckles: long arms, short legs, the back sloping down behind.
  const body = [
    skin(loft([[-0.52, 0.6, 0.14, 0.16], [-0.42, 0.66, 0.34, 0.34], [-0.05, 0.86, 0.4, 0.4], [0.32, 1.06, 0.42, 0.38], [0.5, 1.26, 0.22, 0.24]]), col),
    skin(loft([[0.4, 1.38, 0.12, 0.12], [0.5, 1.44, 0.22, 0.26], [0.66, 1.4, 0.2, 0.23], [0.76, 1.32, 0.13, 0.12], [0.82, 1.3, 0.07, 0.06]], 12, 3), (_x, y, z) => (z > 0.66 && y < 1.5 ? face : col)),
    ...[-1, 1].map((s) => skin(ball(0.026, s * 0.08, 1.44, 0.74), 0x0c0a08)),
    ...(shag ? [-1, 1].map((s) => skin(ball(0.15, s * 0.15, 1.38, 0.62, 0.7, 1.1, 0.5), face)) : [skin(ball(0.16, 0, 1.6, 0.48, 0.8, 0.8, 1.1), col)]),
  ];
  const leg = skin(loft([[0, 0.16, 0.12, 0.13], [0, 0, 0.14, 0.15], [0.05, -0.36, 0.1, 0.1], [0, -0.68, 0.085, 0.09], [0.06, -0.8, 0.1, 0.13]], 10, 3), (_x, y) => (y < -0.72 ? face : col));
  const sp: Species = { body: mergeGeometries(body)!, leg, hips: [[-0.24, 0.8, -0.3], [0.24, 0.8, -0.3], [-0.36, 0.8, 0.36], [0.36, 0.8, 0.36]], pace: 0.45 };
  sp.body.scale(k, k, k);
  leg.scale(k, k, k);
  sp.hips = sp.hips.map(([x, y, z]) => [x * k, y * k, z * k]);
  return sp;
}

function wader(col: number, tip: number, bill: number, legCol: number, k: number, high: boolean): Species {
  const body = [
    skin(loft([[-0.42, 0.9, 0.03, 0.03], [-0.22, 0.95, 0.13, 0.13], [0.05, 0.97, 0.16, 0.17], [0.24, 1.0, 0.09, 0.1]], 12, 3), (_x, _y, z) => (z < -0.24 ? tip : col)),
    // The neck: up, over and down to the bill.
    skin(loft(high ? [[0.18, 1.02, 0.06, 0.07], [0.3, 1.2, 0.035, 0.035], [0.28, 1.45, 0.03, 0.03], [0.34, 1.6, 0.045, 0.045], [0.42, 1.6, 0.04, 0.035]] : [[0.18, 1.02, 0.06, 0.07], [0.34, 1.14, 0.035, 0.035], [0.26, 1.36, 0.03, 0.03], [0.34, 1.56, 0.03, 0.03], [0.46, 1.52, 0.045, 0.045], [0.5, 1.48, 0.04, 0.04]], 8, 4), col),
    skin(cone(0.03, 0.15, 0, high ? 1.6 : 1.5, high ? 0.42 : 0.5, high ? Math.PI / 2 : 2.5), bill),
  ];
  const leg = skin(loft([[0, 0.06, 0.022, 0.022], [0.02, -0.42, 0.018, 0.018], [-0.01, -0.45, 0.026, 0.026], [0, -0.86, 0.014, 0.014], [0.05, -0.875, 0.05, 0.012]], 6, 2), legCol);
  const sp: Species = { body: mergeGeometries(body)!, leg, hips: [[-0.06, 0.88, 0], [0.06, 0.88, 0]], pace: 0.25 };
  sp.body.scale(k, k, k);
  leg.scale(k, k, k);
  sp.hips = sp.hips.map(([x, y, z]) => [x * k, y * k, z * k]);
  return sp;
}

function giraffe(fed: boolean): Species {
  const col = 0xe8c98c;
  const poll: [number, number, number] = fed ? [2.5, 2.72, 0.16] : [1.72, 4.55, 0.15];
  const [pz, py] = poll;
  return quad(
    {
      back: 2.85, len: 0.95, wide: 0.42, deep: 0.55, poll, head: [0.2, 0.36, fed ? 0.24 : 0.14, 0.1], leg: 0.125, coat: col, legs: (_x, y) => (y < -1.4 ? 0xf0e2c4 : col), shoulder: 1.14, period: 1.5, nose: 0x6a4a34,
      extra: [
        ...[-1, 1].map((s) => skin(cone(0.03, 0.2, s * 0.08, py + 0.16, pz - 0.02), 0x8a5a2e)),
        ...[-1, 1].map((s) => skin(ball(0.04, s * 0.08, py + 0.37, pz - 0.02), 0x2a1a10)),
        ...[-1, 1].map((s) => skin(ball(0.13, s * 0.27, py + 0.08, pz - 0.1, 1.2, 0.5, 0.3), col)),
        tail([[-0.95, 2.5, 0.05, 0.05], [-1.1, 1.9, 0.03, 0.03], [-1.08, 1.5, 0.05, 0.05], [-1.06, 1.25, 0.03, 0.03]], (_x, y) => (y < 1.6 ? 0x2a1a10 : col)),
      ],
    },
    0.7,
    "giraffe",
  );
}

const MAKE: Record<Kind, () => Species> = {
  elephant: () => {
    const g = 0x8a8580;
    return quad(
      {
        back: 2.75, len: 1.45, wide: 0.86, deep: 0.88, poll: [1.75, 2.45, 0.6], head: [0.58, 0.05, 0.25, 0.32], leg: 0.31, foot: 1.12, coat: g, shoulder: 1.04, period: 2,
        extra: [
          skin(loft([[2.1, 2.3, 0.3, 0.32], [2.5, 1.95, 0.22, 0.22], [2.62, 1.4, 0.16, 0.16], [2.58, 0.8, 0.12, 0.12], [2.7, 0.42, 0.09, 0.09], [2.88, 0.36, 0.08, 0.08]], 12, 4), g),
          ...[-1, 1].map((s) => skin(new THREE.SphereGeometry(0.72, 14, 10).scale(0.1, 1.02, 0.78).rotateY(-s * 0.62).translate(s * 0.78, 2.28, 1.4), 0x7c7772)),
          ...[-1, 1].map((s) => skin(loft([[2.3, 1.95, 0.07, 0.07], [2.62, 1.68, 0.055, 0.055], [2.95, 1.62, 0.02, 0.02]], 8, 4, s * 0.3), 0xf0e8d4)),
          tail([[-1.48, 2.2, 0.06, 0.06], [-1.62, 1.5, 0.035, 0.035], [-1.6, 1.0, 0.05, 0.05]], g),
        ],
      },
      0.55,
    );
  },
  giraffe: () => giraffe(false),
  giraffeFed: () => giraffe(true),
  zebra: () =>
    quad(
      {
        back: 1.42, len: 0.82, wide: 0.31, deep: 0.35, poll: [1.12, 1.72, 0.16], head: [0.17, 0.3, 0.2, 0.095], leg: 0.085, coat: 0xf6f3ec, period: 0.95, nose: 0x1a1614,
        extra: [
          ...points(0.05, 0.17, 0.09, 1.84, 1.04, 0xe8e2d6),
          skin(loft([[0.62, 1.42, 0.025, 0.08], [0.82, 1.7, 0.03, 0.13], [1.0, 1.95, 0.03, 0.11], [1.18, 1.96, 0.02, 0.05]], 6, 4), 0x1a1614),
          tail([[-0.84, 1.25, 0.04, 0.04], [-0.96, 0.9, 0.03, 0.03], [-0.95, 0.5, 0.05, 0.05]], 0x3a342e),
        ],
      },
      0.7,
      "zebra",
    ),
  lion: () => bigCat(0xc9995a, 0xe2c698, { mane: true }),
  lioness: () => bigCat(0xcf9f62, 0xe6cc9e),
  tiger: () => bigCat(0xe07a24, 0xf4e8d4, { coat: "tiger" }),
  gorilla: () => ape(0x45423f, 0x26211e, 1.05, false),
  orangutan: () => ape(0x9c5a30, 0x4a382e, 0.92, true),
  hippo: () => {
    const col: Col = (_x, y) => (y < 0.55 ? 0xb08a80 : 0x6e5c5c);
    return quad(
      {
        back: 1.5, len: 1.32, wide: 0.66, deep: 0.62, poll: [1.5, 1.14, 0.48], head: [0.46, 0.42, 0.18, 0.36], leg: 0.21, foot: 1.15, coat: col, legs: 0x7a6462, period: 2,
        extra: [...ears(0.09, 0.27, 1.62, 1.38, 0x7a6462), ...[-1, 1].map((s) => skin(ball(0.055, s * 0.17, 1.27, 2.22), 0x3a2c2c)), tail([[-1.35, 1.25, 0.06, 0.05], [-1.48, 0.95, 0.03, 0.03]], 0x6e5c5c)],
      },
      0.4,
    );
  },
  crocodile: () => {
    const c: Col = (_x, y) => (y < 0.2 ? 0x9a9468 : 0x4c5230);
    const ridge = Array.from({ length: 16 }, (_, i) => {
      const z = 0.75 - i * 0.2;
      return [-1, 1].map((s) => skin(cone(0.045, 0.1, s * (z < -0.9 ? 0.03 : 0.13), z < -0.9 ? 0.34 + (z + 0.9) * 0.07 : 0.46, z), 0x3a4024));
    }).flat();
    const body = mergeGeometries([
      skin(loft([[-2.5, 0.12, 0.02, 0.03], [-1.8, 0.2, 0.07, 0.12], [-1.0, 0.3, 0.19, 0.17], [-0.3, 0.32, 0.34, 0.19], [0.5, 0.32, 0.32, 0.18], [0.95, 0.32, 0.2, 0.15], [1.25, 0.33, 0.24, 0.15], [1.6, 0.28, 0.17, 0.09], [2.1, 0.25, 0.12, 0.06], [2.2, 0.25, 0.08, 0.04]]), c),
      ...[-1, 1].map((s) => skin(ball(0.055, s * 0.12, 0.48, 1.28), 0x8a7a2a)),
      ...ridge,
    ])!;
    return { body, leg: skin(loft([[0, 0.05, 0.08, 0.09], [0, -0.12, 0.06, 0.07], [0.1, -0.28, 0.09, 0.03]], 8, 2), 0x4c5230), hips: [[-0.34, 0.3, -0.6], [0.34, 0.3, -0.6], [-0.33, 0.3, 0.6], [0.33, 0.3, 0.6]], pace: 0.14 };
  },
  flamingo: () => wader(0xff8d92, 0xe0566a, 0x1c1616, 0xe88a90, 1, false),
  crane: () => wader(0xf2f2f0, 0x5a626a, 0x9a9a7a, 0xc07a7a, 1.05, true),
  redpanda: () => {
    const red = 0xa8441e;
    return quad(
      {
        back: 0.42, len: 0.3, wide: 0.13, deep: 0.13, poll: [0.38, 0.44, 0.09], head: [0.12, 0.05, 0.03, 0.05], leg: 0.045, coat: (_x, y) => (y < 0.24 ? 0x2a1712 : red), legs: 0x20130f, period: 1, nose: 0x15100e,
        extra: [...points(0.05, 0.08, 0.09, 0.51, 0.36, 0xf6ead8), skin(ball(0.055, 0, 0.42, 0.55, 1.2, 0.7, 0.8), 0xf6ead8), tail([[-0.3, 0.36, 0.05, 0.05], [-0.46, 0.3, 0.075, 0.075], [-0.66, 0.24, 0.075, 0.075], [-0.82, 0.24, 0.03, 0.03]], (_x, _y, z) => (Math.sin(z * 34) > 0.2 ? 0xd98a50 : red))],
      },
      0.4,
    );
  },
  panda: () =>
    quad(
      {
        back: 1.0, len: 0.72, wide: 0.42, deep: 0.4, poll: [0.86, 0.96, 0.26], head: [0.29, 0.08, 0.09, 0.14], leg: 0.15, foot: 1.2, coat: (_x, _y, z) => (z > 0.28 && z < 0.62 ? 0x161414 : 0xf2efe8), legs: 0x161414, nose: 0x161414,
        extra: [...ears(0.1, 0.22, 1.25, 0.82, 0x161414), ...[-1, 1].map((s) => skin(ball(0.075, s * 0.15, 1.0, 1.09, 0.8, 1.1, 0.5), 0x161414))],
      },
      0.4,
    ),
  polar: () => bear(0xf1ead8, 0xe6dcc4, -0.06),
  grizzly: () => bear(0x6a5240, 0x9a8468, 0.16),
  bison: () => {
    const shag: Col = (x, y, z) => { const n = Math.sin(x * 61 + y * 43) * Math.sin(z * 71 + y * 29) > 0.1; return z > 0.3 ? (n ? 0x342014 : 0x3a2518) : z > 0 ? (n ? 0x4a301e : 0x523622) : n ? 0x62422a : 0x684830; };
    return quad(
      {
        back: 1.5, len: 1.12, wide: 0.42, deep: 0.5, poll: [1.42, 1.12, 0.36], head: [0.31, 0.28, 0.24, 0.15], leg: 0.13, foot: 1, coat: shag, legs: 0x2e1c12, shoulder: 1.16, nose: 0x0e0a08,
        extra: [
          // The hump over the shoulders, the beard, and the pantaloons.
          skin(loft([[-0.75, 1.3, 0.26, 0.2], [-0.2, 1.36, 0.36, 0.34], [0.3, 1.42, 0.42, 0.45], [0.72, 1.42, 0.43, 0.5], [1.1, 1.3, 0.36, 0.42], [1.4, 1.2, 0.27, 0.3]], 14, 4), shag),
          skin(new THREE.ConeGeometry(0.17, 0.5, 8).rotateX(Math.PI).translate(0, 0.62, 1.62), 0x24150d),
          skin(ball(0.3, 0, 1.36, 1.42, 1, 0.75, 0.9), 0x2a1a10),
          ...[-1, 1].map((s) => skin(ball(0.2, s * 0.26, 0.78, 0.72, 0.8, 1.3, 1), 0x2e1c12)),
          ...points(0.05, 0.26, 0.33, 1.42, 1.44, 0x1a1410),
          tail([[-1.14, 1.3, 0.045, 0.045], [-1.24, 0.95, 0.03, 0.03], [-1.24, 0.72, 0.06, 0.06]], 0x3b2618),
        ],
      },
      0.55,
    );
  },
  elk: () => {
    const antlers = [-1, 1].flatMap((s) => {
      const bar = [[1.0, 1.95, 0.1], [0.72, 2.35, 0.34], [0.4, 2.75, 0.5], [0.3, 3.05, 0.46]] as const;
      const out: THREE.BufferGeometry[] = [];
      const rod = (a: readonly number[], b: readonly number[], r: number) => {
        const A = new THREE.Vector3(a[2]! * s, a[1]!, a[0]!);
        const B = new THREE.Vector3(b[2]! * s, b[1]!, b[0]!);
        const g = new THREE.CylinderGeometry(r * 0.6, r, A.distanceTo(B), 6);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
        g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
        out.push(skin(g, 0xc9b08a));
      };
      for (let i = 0; i < 3; i++) {
        rod(bar[i]!, bar[i + 1]!, 0.035);
        rod(bar[i + 1]!, [bar[i + 1]![0] + 0.32, bar[i + 1]![1] + 0.22, bar[i + 1]![2] + 0.03], 0.026);
      }
      rod(bar[0], [1.4, 2.1, 0.16], 0.026);
      return out;
    });
    return quad(
      {
        back: 1.5, len: 0.88, wide: 0.32, deep: 0.36, poll: [1.02, 1.84, 0.15], head: [0.16, 0.3, 0.15, 0.085], leg: 0.075, coat: (_x, _y, z) => (z > 0.72 ? 0x4a3020 : z < -0.84 ? 0xe2cfa4 : 0xa07a4c), legs: 0x4a3426, nose: 0x15100e,
        extra: [...antlers, ...points(0.05, 0.2, 0.12, 1.9, 0.92, 0x6a4a30), tail([[-0.88, 1.35, 0.05, 0.05], [-1.0, 1.2, 0.03, 0.03]], 0xe2cfa4)],
      },
      0.6,
    );
  },
  wolf: () =>
    quad(
      {
        back: 0.84, len: 0.54, wide: 0.17, deep: 0.2, poll: [0.68, 0.94, 0.13], head: [0.14, 0.2, 0.08, 0.055], leg: 0.05, coat: under(0x77716a, 0xcfc6b6, 0.58), legs: 0xb8ae9e, nose: 0x120e0c,
        extra: [...points(0.05, 0.13, 0.08, 1.04, 0.64, 0x55504a), tail([[-0.55, 0.74, 0.05, 0.05], [-0.72, 0.56, 0.08, 0.08], [-0.86, 0.34, 0.05, 0.05], [-0.9, 0.26, 0.01, 0.01]], (_x, y) => (y < 0.36 ? 0x2c2926 : 0x77716a))],
      },
      0.95,
    ),
  sealion: () => {
    const c = 0x4a3a30;
    return {
      body: mergeGeometries([
        skin(loft([[-1.05, 0, 0.05, 0.04], [-0.8, 0, 0.1, 0.09], [-0.3, 0, 0.24, 0.23], [0.25, 0.02, 0.3, 0.29], [0.65, 0.06, 0.2, 0.2], [0.92, 0.1, 0.15, 0.15], [1.1, 0.1, 0.09, 0.08], [1.17, 0.1, 0.05, 0.04]]), c),
        ...[-1, 1].map((s) => skin(new THREE.SphereGeometry(0.34, 10, 7).scale(1.15, 0.12, 0.42).rotateZ(-s * 0.4).rotateY(s * 0.5).translate(s * 0.45, -0.14, 0.2), 0x2e2420)),
        ...[-1, 1].map((s) => skin(new THREE.SphereGeometry(0.2, 8, 6).scale(0.45, 0.14, 1.2).rotateY(s * 0.4).translate(s * 0.1, 0, -1.18), 0x2e2420)),
        ...[-1, 1].map((s) => skin(ball(0.026, s * 0.1, 0.17, 1.02), 0x080606)),
      ])!,
      leg: null,
      hips: [],
      pace: 1,
    };
  },
};

const made = new Map<Kind, Species>();
export function species(k: Kind): Species {
  let s = made.get(k);
  if (!s) made.set(k, (s = MAKE[k]()));
  return s;
}

/** The whole animal standing still, legs and all, as one shape: for a statue. */
export function statue(k: Kind) {
  const s = species(k);
  const parts = [s.body.clone()];
  if (s.leg) for (const h of s.hips) parts.push(s.leg.clone().translate(...h));
  return mergeGeometries(parts)!;
}

/** The animal's outline from the side, filled in on a drawing: `x` and `y` are its feet, `h` how tall to draw it. */
export function profile(g: CanvasRenderingContext2D, k: Kind, x: number, y: number, h: number, flip = false) {
  const geo = statue(k);
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const s = h / (b.max.y - b.min.y);
  g.lineWidth = 1;
  const mid = (b.max.z + b.min.z) / 2;
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    // One at a time: near and far sides wind opposite ways, and together they would cancel out.
    g.beginPath();
    for (let j = 0; j < 3; j++) {
      const px = x + (p.getZ(i + j) - mid) * s * (flip ? -1 : 1);
      const py = y - (p.getY(i + j) - b.min.y) * s;
      if (j) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  geo.dispose();
}

function coatTex(kind: NonNullable<Species["coat"]>) {
  return tex(
    256,
    256,
    (g, W, H) => {
      const r = rng(kind === "tiger" ? 5 : kind === "zebra" ? 9 : 14);
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, W, H);
      if (kind === "giraffe") {
        // Brown patches with pale lines between them.
        const n = 7;
        g.fillStyle = "#8a4f22";
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const cx = ((i + (j % 2) * 0.5) / n) * W + W / n / 2;
            const cy = ((j + 0.5) / n) * H;
            for (const ox of [-W, 0]) {
              g.beginPath();
              for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2 + 0.4;
                const rad = (W / n) * (0.4 + r() * 0.12);
                g.lineTo(cx + ox + Math.cos(a) * rad, cy + Math.sin(a) * rad);
              }
              g.closePath();
              g.fill();
            }
          }
        return;
      }
      const n = kind === "tiger" ? 9 : 11;
      g.fillStyle = kind === "tiger" ? "#20120a" : "#16130f";
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * W;
        const wide = (W / n) * (kind === "tiger" ? 0.3 : 0.5);
        const ph = r() * 6;
        g.beginPath();
        for (let y = -8; y <= H + 8; y += 8) g.lineTo(x + Math.sin((y / H) * Math.PI * 4 + ph) * 3 - (wide / 2) * (kind === "tiger" ? 0.5 + 0.5 * Math.sin((y / H) * Math.PI * 4 + ph * 2) : 1), y);
        for (let y = H + 8; y >= -8; y -= 8) g.lineTo(x + Math.sin((y / H) * Math.PI * 4 + ph) * 3 + (wide / 2) * (kind === "tiger" ? 0.5 + 0.5 * Math.sin((y / H) * Math.PI * 4 + ph * 2) : 1), y);
        g.closePath();
        g.fill();
      }
    },
    { repeat: true },
  );
}

export type Beast = {
  kind: Kind;
  x: number;
  z: number;
  /** Height of its feet: below the floor when it is in the water. */
  y: number;
  heading: number;
  pitch: number;
  size: number;
  /** The circle it keeps to. */
  home: { x: number; z: number; r: number };
  /** "still" stays put; "roam" walks about; "guided" is moved by whoever owns it. */
  how: "still" | "roam" | "guided";
  tx: number;
  tz: number;
  wait: number;
  speed: number;
  walk: number;
};

export function beast(kind: Kind, x: number, z: number, r: number, o: Partial<Beast> = {}): Beast {
  return { kind, x, z, y: 0, heading: 0, pitch: 0, size: 1, home: { x, z, r }, how: r > 0 ? "roam" : "still", tx: x, tz: z, wait: 0, speed: 0, walk: 0, ...o };
}

const GAIT = [0, Math.PI, Math.PI * 0.85, -Math.PI * 0.15];

/** All of them, a kind at a time. */
export class Herd {
  readonly group = new THREE.Group();
  private packs: { list: Beast[]; sp: Species; body: THREE.InstancedMesh; legs: THREE.InstancedMesh | null }[] = [];
  private r = rng(77);
  private o = new THREE.Object3D();
  private l = new THREE.Object3D();
  private m = new THREE.Matrix4();

  constructor(readonly beasts: Beast[]) {
    this.group.name = "animals";
    const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    for (const kind of new Set(beasts.map((b) => b.kind))) {
      const list = beasts.filter((b) => b.kind === kind);
      const sp = species(kind);
      const mat = sp.coat ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, map: coatTex(sp.coat) }) : plain;
      const body = new THREE.InstancedMesh(sp.body, mat, list.length);
      const legs = sp.leg ? new THREE.InstancedMesh(sp.leg, mat, list.length * sp.hips.length) : null;
      for (const m of [body, legs]) {
        if (!m) continue;
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        m.name = kind;
        this.group.add(m);
      }
      this.packs.push({ list, sp, body, legs });
    }
  }

  update(dt: number, time: number, eye: { x: number; z: number }) {
    for (const { list, sp, body, legs } of this.packs) {
      const near = list.some((b) => Math.hypot(b.x - eye.x, b.z - eye.z) < 170);
      body.visible = near;
      if (legs) legs.visible = near;
      if (!near) continue;
      list.forEach((b, i) => {
        if (b.how === "roam") this.roam(b, sp, dt);
        const breath = Math.sin(time * 1.3 + i * 2.1) * 0.006;
        this.o.position.set(b.x, b.y, b.z);
        this.o.rotation.set(b.pitch, b.heading, 0, "YXZ");
        this.o.scale.set(b.size, b.size * (1 + breath), b.size);
        this.o.updateMatrix();
        body.setMatrixAt(i, this.o.matrix);
        if (!legs) return;
        const swing = Math.min(1, b.speed / sp.pace) * 0.42;
        sp.hips.forEach((h, k) => {
          this.l.position.set(...h);
          this.l.rotation.set(Math.sin(b.walk + GAIT[k]!) * swing, 0, 0);
          this.l.updateMatrix();
          legs.setMatrixAt(i * sp.hips.length + k, this.m.multiplyMatrices(this.o.matrix, this.l.matrix));
        });
      });
      body.instanceMatrix.needsUpdate = true;
      if (legs) legs.instanceMatrix.needsUpdate = true;
    }
  }

  private roam(b: Beast, sp: Species, dt: number) {
    const dx = b.tx - b.x;
    const dz = b.tz - b.z;
    const d = Math.hypot(dx, dz);
    let want = 0;
    if (b.wait > 0) {
      b.wait -= dt;
      if (b.wait <= 0) {
        const a = this.r() * Math.PI * 2;
        const q = Math.sqrt(this.r()) * b.home.r;
        b.tx = b.home.x + Math.cos(a) * q;
        b.tz = b.home.z + Math.sin(a) * q;
      }
    } else if (d < 0.5) b.wait = 2 + this.r() * 8;
    else {
      const to = Math.atan2(dx, dz);
      const turn = Math.atan2(Math.sin(to - b.heading), Math.cos(to - b.heading));
      b.heading += Math.max(-1, Math.min(1, turn * 2)) * dt * 0.9;
      want = Math.abs(turn) < 0.7 ? sp.pace : sp.pace * 0.35;
    }
    b.speed += (want - b.speed) * Math.min(1, dt * 3);
    b.x += Math.sin(b.heading) * b.speed * dt;
    b.z += Math.cos(b.heading) * b.speed * dt;
    // A stride is about as long as the leg.
    b.walk += (b.speed * dt * 2.4) / Math.max(0.25, sp.hips[0]?.[1] ?? 1);
  }
}
