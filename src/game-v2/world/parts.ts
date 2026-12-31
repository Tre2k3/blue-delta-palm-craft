import * as THREE from "three";
import { Batch } from "../gfx/batch";

/** One coat for everything that moves on a ride: the colour is in the shape, so a whole car is one draw. */
let coat: THREE.MeshStandardMaterial | null = null;
let bright: THREE.MeshBasicMaterial | null = null;
const paint = () => (coat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide }));
const glow = () => (bright ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

const SKIN = [0x5a3824, 0x8a5a3a, 0xc68a62, 0x3e261a, 0xe0ac84];
const SHIRT = [0xd8322a, 0x2a6cd8, 0xffc93a, 0x2fb84a, 0xf4f1ea, 0x8a4ad0, 0xff7a2a, 0x20242a];
const HAIR = [0x17110e, 0x2a1c14, 0x4a2e1c, 0x101010];
const _c = new THREE.Color();

/** Something built out of painted shapes, merged into one mesh (and one more for its lights). */
export class Part {
  private solid = new Batch();
  private any = { solid: false, lit: false };
  private lit = new Batch();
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
  rider(i: number, x: number, y: number, z: number, yaw = 0, up = i % 3 === 0) {
    const g = new THREE.Object3D();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.updateMatrix();
    const skin = SKIN[(i * 7 + 3) % SKIN.length]!;
    const shirt = SHIRT[(i * 5 + 1) % SHIRT.length]!;
    const at = (geo: THREE.BufferGeometry, color: number, px: number, py: number, pz: number, rx = 0, rz = 0) => {
      geo.rotateX(rx).rotateZ(rz).translate(px, py, pz).applyMatrix4(g.matrix);
      this.add(geo, color);
    };
    at(new THREE.CapsuleGeometry(0.17, 0.3, 3, 9).scale(1.15, 1, 0.8), shirt, 0, 0.32, 0);
    at(new THREE.SphereGeometry(0.135, 11, 9).scale(0.92, 1.12, 1), skin, 0, 0.77, 0.02);
    at(new THREE.SphereGeometry(0.15, 10, 7, 0, Math.PI * 2, 0, 1.7).scale(1, 1.05, 1), HAIR[i % HAIR.length]!, 0, 0.8, -0.03);
    for (const s of [-1, 1])
      if (up) at(new THREE.CapsuleGeometry(0.045, 0.42, 2, 6), skin, s * 0.24, 0.78, 0.04, 0, -s * 0.18);
      else at(new THREE.CapsuleGeometry(0.045, 0.34, 2, 6), skin, s * 0.2, 0.36, 0.2, 1.2);
    return this;
  }
  into(group: THREE.Object3D, cast = true) {
    if (this.any.solid) this.solid.build(group, { cast, receive: true });
    if (this.any.lit) this.lit.build(group, { cast: false, receive: false });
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
