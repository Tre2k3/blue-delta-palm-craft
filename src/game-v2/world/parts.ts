import * as THREE from "three";
import { Batch } from "../gfx/batch";
import { legsOf, seatRiders, type Seat } from "./riders";

/** One coat for everything that moves on a ride: the colour is in the shape, so a whole car is one draw. */
let coat: THREE.MeshStandardMaterial | null = null;
let bright: THREE.MeshBasicMaterial | null = null;
const paint = () => (coat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide }));
const glow = () => (bright ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

const _c = new THREE.Color();

/** Something built out of painted shapes, merged into one mesh (and one more for its lights). */
export class Part {
  private solid = new Batch();
  private any = { solid: false, lit: false };
  private lit = new Batch();
  private folk: Seat[] = [];
  private put(b: Batch, m: THREE.Material, g: THREE.BufferGeometry, color: number, gain: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number) {
    _c.set(color).multiplyScalar(gain);
    const n = g.attributes.position!.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    b.add(g, m, x, y, z, yaw, pitch, roll);
    return this;
  }
  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0) {
    this.any.solid = true;
    return this.put(this.solid, paint(), g, color, 1, x, y, z, yaw, pitch, roll);
  }
  light(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, gain = 1.5) {
    this.any.lit = true;
    return this.put(this.lit, glow(), g, color, gain, x, y, z, yaw, pitch, roll);
  }
  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, yaw, pitch, roll);
  }
  cyl(top: number, foot: number, h: number, color: number, x: number, y: number, z: number, seg = 14, pitch = 0, roll = 0, yaw = 0) {
    return this.add(new THREE.CylinderGeometry(top, foot, h, seg), color, x, y, z, yaw, pitch, roll);
  }
  ball(r: number, color: number, x: number, y: number, z: number, seg = 12) {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), color, x, y, z);
  }
  bulb(color: number, x: number, y: number, z: number, r = 0.09) {
    return this.light(new THREE.OctahedronGeometry(r, 1), color, x, y, z);
  }
  /** A bar from one point to another. */
  bar(r: number, color: number, a: [number, number, number], b: [number, number, number], seg = 7) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const d = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    from.add(to).multiplyScalar(0.5);
    return this.add(g, color, from.x, from.y, from.z);
  }
  /** Somebody strapped in, from the waist up, arms in the air or on the bar. `y` is the seat. */
  rider(i: number, x: number, y: number, z: number, yaw = 0, up = i % 3 === 0, size = 1) {
    this.folk.push({ i, x, y, z, yaw, up, size });
    return this;
  }
  /** The same person's legs, where the seat hides nothing: over the edge of a chair, either side of a saddle, or out in front on a mat. */
  legs(i: number, x: number, y: number, z: number, yaw = 0, how: "chair" | "astride" | "flat" = "chair") {
    const { cloth, shoe } = legsOf(i);
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const at = (a: number, b: number, d: number): [number, number, number] => [x + a * c + d * s, y + b, z - a * s + d * c];
    for (const k of [-1, 1]) {
      const hip = at(k * 0.1, 0.06, 0);
      const astride = how === "astride";
      const flat = how === "flat";
      const knee = astride ? at(k * 0.36, -0.16, 0.24) : at(k * 0.13, flat ? 0.12 : 0.05, 0.4);
      const foot = astride ? at(k * 0.37, -0.52, 0.06) : flat ? at(k * 0.14, 0.05, 0.78) : at(k * 0.12, -0.38, 0.46);
      this.bar(0.085, cloth, hip, knee, 8).ball(0.087, cloth, ...knee, 9).bar(0.07, cloth, knee, foot, 8);
      const toe = astride ? at(k * 0.37, -0.57, 0.12) : flat ? at(k * 0.14, 0.1, 0.84) : at(k * 0.12, -0.43, 0.52);
      this.box(0.12, 0.1, 0.27, shoe, ...toe, yaw);
    }
    return this;
  }
  into(group: THREE.Object3D, cast = true) {
    if (this.any.solid) this.solid.build(group, { cast, receive: true });
    if (this.any.lit) this.lit.build(group, { cast: false, receive: false });
    if (this.folk.length) group.add(seatRiders(this.folk));
    return group;
  }
}

/** A flat band laid along a line: a road, a slide, a belt. `up` tips it with a banked track. */
export function ribbon(line: (u: number, out: THREE.Vector3) => THREE.Vector3, steps: number, half: number, lift = 0, off = 0) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    line(Math.max(0, (i - 0.5) / steps), a);
    line(Math.min(1, (i + 0.5) / steps), b);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const n = Math.hypot(dx, dz) || 1;
    line(i / steps, a);
    for (const s of [-1, 1]) {
      const w = off + s * half;
      pos.push(a.x + (dz / n) * w, a.y + lift, a.z - (dx / n) * w);
      uv.push(s < 0 ? 0 : 1, i / 4);
    }
    if (i < steps) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
