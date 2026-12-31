import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Card } from "../actors/card";

/** The sole of the boot stands this high off the floor, on wheels or on a blade; and where the drawing's legs stop, inside the cuff. */
const SOLE = 0.1;
const SHIN = 0.166;
/** The boots are made for somebody this tall. */
const MADE_FOR = 1.7;

const paint = (geo: THREE.BufferGeometry, color: number | ((y: number, z: number, x: number) => number)) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute("position");
  const out = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  // A face at a time, so where one leather meets another there is a clean edge.
  for (let i = 0; i < p.count; i += 3) {
    const mid = (a: "getX" | "getY" | "getZ") => (p[a](i) + p[a](i + 1) + p[a](i + 2)) / 3;
    c.setHex(typeof color === "number" ? color : color(mid("getY"), mid("getZ"), mid("getX")));
    for (let k = 0; k < 3; k++) c.toArray(out, (i + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
  g.deleteAttribute("uv");
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rx = 0, rz = 0) =>
  paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z), color);

/** Rings of the boot from the sole up: height, middle, half length, half width. */
const RINGS: [number, number, number, number][] = [
  [0, 0.035, 0.158, 0.056],
  [0.012, 0.035, 0.17, 0.066],
  [0.045, 0.033, 0.17, 0.07],
  [0.068, 0.026, 0.158, 0.068],
  [0.086, 0.008, 0.136, 0.066],
  [0.108, -0.012, 0.116, 0.066],
  [0.14, -0.028, 0.102, 0.069],
  [0.18, -0.034, 0.094, 0.073],
  [0.23, -0.036, 0.092, 0.077],
  [0.25, -0.036, 0.097, 0.082],
  [0.288, -0.036, 0.099, 0.084],
  [0.3, -0.036, 0.095, 0.08],
  [0.298, -0.036, 0.083, 0.069],
  [0.2, -0.036, 0.072, 0.06],
];
/** The front of the boot at a height: where the laces lie. */
const instep = (y: number) => {
  for (let i = 1; i < 11; i++) {
    const [y0, c0, a0] = RINGS[i - 1]!;
    const [y1, c1, a1] = RINGS[i]!;
    if (y <= y1) return c0 + a0 + ((c1 + a1 - c0 - a0) * (y - y0)) / (y1 - y0);
  }
  return 0.07;
};

function shell() {
  const N = 28;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [y, c, a, b] of RINGS)
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      // Squarer than an oval, so there is a side to it, and narrower at the heel than across the ball of the foot.
      const s = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.82;
      const k = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.9;
      pos.push(b * s * (y < 0.09 ? 1 + 0.1 * k : 1), y, c + a * k);
    }
  for (let r = 0; r < RINGS.length - 1; r++)
    for (let i = 0; i < N; i++) {
      const [p, q, u, v] = [r * N + i, r * N + ((i + 1) % N), (r + 1) * N + i, (r + 1) * N + ((i + 1) % N)];
      idx.push(p, q, u, q, v, u);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The leather: a boot with a toe cap, a heel counter, a padded collar, a tongue and laces crossed all the way up. */
function upper(leather: number, trim: number, lace: number) {
  const parts = [
    paint(shell(), (y, z) => (y > 0.234 ? trim : z > 0.142 && y < 0.088 ? trim : z < -0.085 && y < 0.11 ? trim : leather)),
    // The dark of the inside, below the rim.
    paint(new THREE.CircleGeometry(0.072, 20).rotateX(-Math.PI / 2).scale(0.95, 1, 1.15).translate(0, 0.235, -0.036), 0x17120f),
  ];
  const rows = 6;
  for (let i = 0; i < rows; i++) {
    const y = 0.084 + i * 0.031;
    const z = instep(y) + 0.003;
    const lean = Math.atan2(instep(y - 0.012) - instep(y + 0.012), 0.024);
    // Tongue, then a cross of lace over it.
    parts.push(box(0.05, 0.036, 0.008, 0, y, z - 0.003, trim, -lean));
    for (const s of [-1, 1]) parts.push(box(0.078, 0.0085, 0.009, 0, y, z + 0.004, lace, -lean, s * 0.3));
  }
  // The bow.
  const top = 0.258;
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.TorusGeometry(0.019, 0.005, 6, 12).scale(1.25, 0.8, 1).rotateZ(s * -0.5).translate(s * 0.023, top, instep(top) + 0.011), lace));
    parts.push(box(0.007, 0.04, 0.006, s * 0.014, top - 0.026, instep(top - 0.026) + 0.012, lace, 0, s * 0.35));
  }
  return parts.map((g) => g.translate(0, SOLE, 0));
}

/** Sole and stacked heel, by the same outline as the boot. */
const slab = (y0: number, y1: number, z0: number, z1: number, w: number, color: number) => {
  const s = new THREE.Shape();
  const r = w * 0.8;
  s.moveTo(-w, z0 + r * 0.6);
  s.quadraticCurveTo(-w, z0, 0, z0);
  s.quadraticCurveTo(w, z0, w, z0 + r * 0.6);
  s.lineTo(w, z1 - r);
  s.quadraticCurveTo(w, z1, 0, z1);
  s.quadraticCurveTo(-w, z1, -w, z1 - r);
  s.closePath();
  return paint(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(0, y1, 0), color);
};

const INK = new THREE.MeshBasicMaterial({ color: 0x0b0908, side: THREE.BackSide });
/** One boot out of its parts: a single painted piece, with an ink line round it like the drawings have. */
function boot(parts: THREE.BufferGeometry[], line: THREE.BufferGeometry[]) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 });
  // Some of their own colour whatever the lights are doing: the people wearing them are drawings, and never go dark.
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.62;");
  };
  const body = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), mat);
  body.castShadow = true;
  const hull = mergeGeometries(line.map((p) => {
    const c = p.index ? p.toNonIndexed() : p.clone();
    c.deleteAttribute("color");
    c.deleteAttribute("uv");
    const v = c.getAttribute("position");
    const n = c.getAttribute("normal");
    for (let i = 0; i < v.count; i++) v.setXYZ(i, v.getX(i) + n.getX(i) * 0.0075, v.getY(i) + n.getY(i) * 0.0075, v.getZ(i) + n.getZ(i) * 0.0075);
    return c;
  }));
  g.add(body, new THREE.Mesh(hull, INK));
  return g;
}
const pairOf = (one: THREE.Group) => {
  const g = new THREE.Group();
  g.add(one, one.clone());
  return g;
};

/** A pair of quad skates: high-top boots on a plate, two trucks, four fat wheels and a toe stop. */
export function skatePair(leather = 0xf4f1ea, wheel = 0xff4fd8) {
  const dark = leather < 0x808080;
  const line = [shell().translate(0, SOLE, 0)];
  const parts = [
    ...upper(leather, dark ? wheel : 0xd9d2c4, dark ? 0xf4f1ea : wheel),
    slab(0.084, 0.101, -0.13, 0.205, 0.066, 0x4a2c1a),
    slab(0.062, 0.088, -0.13, -0.035, 0.058, 0x2e1a10),
    box(0.074, 0.014, 0.29, 0, 0.076, 0.03, 0xb9c2cc),
  ];
  for (const z of [-0.075, 0.12]) {
    parts.push(box(0.05, 0.034, 0.05, 0, 0.057, z, 0x8b95a1));
    parts.push(paint(new THREE.CylinderGeometry(0.009, 0.009, 0.15, 8).rotateZ(Math.PI / 2).translate(0, 0.043, z), 0xd7dee6));
    for (const s of [-1, 1]) {
      const tyre = new THREE.CylinderGeometry(0.043, 0.043, 0.042, 20).rotateZ(Math.PI / 2).translate(s * 0.066, 0.043, z);
      line.push(tyre);
      parts.push(paint(tyre.clone(), wheel));
      parts.push(paint(new THREE.CylinderGeometry(0.021, 0.021, 0.046, 14).rotateZ(Math.PI / 2).translate(s * 0.067, 0.043, z), 0xf6f6f6));
      parts.push(paint(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 8).rotateZ(Math.PI / 2).translate(s * 0.068, 0.043, z), 0x59636e));
    }
  }
  const stop = new THREE.CylinderGeometry(0.02, 0.029, 0.045, 14).rotateX(-0.55).translate(0, 0.052, 0.195);
  line.push(stop);
  parts.push(paint(stop.clone(), wheel));
  return pairOf(boot(parts, line));
}

/** The same boot on ice: a heel, two posts and a hollow-ground blade with its toe pick. */
export function bladePair(leather = 0xf4f1ea, trim = 0x5ae0ff) {
  const line = [shell().translate(0, SOLE, 0)];
  const parts = [
    ...upper(leather, trim, leather < 0x808080 ? 0xf4f1ea : 0x5a6470),
    slab(0.086, 0.101, -0.13, 0.205, 0.066, 0x20242a),
    slab(0.066, 0.088, -0.13, -0.04, 0.058, 0x20242a),
  ];
  const s = new THREE.Shape();
  s.moveTo(-0.17, 0.006);
  s.quadraticCurveTo(0.02, -0.004, 0.185, 0.006);
  // The pick: three teeth at the front of the curve.
  s.lineTo(0.196, 0.005);
  s.lineTo(0.201, 0.018);
  s.lineTo(0.212, 0.018);
  s.lineTo(0.214, 0.031);
  s.lineTo(0.223, 0.034);
  s.quadraticCurveTo(0.216, 0.05, 0.19, 0.05);
  s.lineTo(0.16, 0.086);
  s.lineTo(0.09, 0.086);
  s.quadraticCurveTo(0.075, 0.034, 0.02, 0.032);
  s.quadraticCurveTo(-0.04, 0.034, -0.052, 0.068);
  s.lineTo(-0.112, 0.068);
  s.quadraticCurveTo(-0.115, 0.03, -0.17, 0.024);
  s.closePath();
  const steel = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(0.006, 0, 0);
  line.push(steel);
  parts.push(paint(steel.clone(), (y) => (y < 0.014 ? 0xffffff : 0xaeb9c5)));
  for (const z of [-0.082, 0.125]) parts.push(box(0.06, 0.008, 0.075, 0, z < 0 ? 0.064 : 0.083, z, 0xc6d0da));
  return pairOf(boot(parts, line));
}

/** Up on skates: the soles off the floor, and the drawing gone from the shin down so the legs go into the boots. */
export function onSkates(card: Card) {
  card.lift = SOLE * (card.height / MADE_FOR);
  card.sink = card.height * SHIN;
}
/** Back in his own shoes. */
export function offSkates(card: Card) {
  card.lift = card.sink = 0;
  card.glide = null;
}

/** Puts a boot under each leg of the drawing showing. Call after the card's own update. */
export function laceUp(card: Card, pair: THREE.Group, heading: number) {
  pair.visible = card.drawn;
  if (!pair.visible) return;
  const { x, y, z } = card.group.position;
  const k = card.height / MADE_FOR;
  const turn = card.facing;
  const side = Math.abs(Math.sin(turn - heading));
  const legs = card.legs(SHIN + 0.035);
  pair.position.set(x, y, z);
  pair.scale.setScalar(k);
  pair.children.forEach((b, i) => {
    const across = legs[i]! / k;
    // The card stands a touch toward the lens; the legs one a little in front of the other when seen from the side.
    const near = 0.1 / k + (i ? 0.11 : -0.03) * side;
    b.position.set(
      Math.cos(turn) * across + Math.sin(turn) * near + Math.sin(heading) * 0.036,
      0,
      -Math.sin(turn) * across + Math.cos(turn) * near + Math.cos(heading) * 0.036,
    );
    // Toes a little out, as they are on anybody standing.
    b.rotation.y = heading + (1 - side) * (i ? 0.16 : -0.16) * (Math.cos(turn - heading) > 0 ? 1 : -1);
  });
}
