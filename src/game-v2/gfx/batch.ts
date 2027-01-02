import * as THREE from "three";
import { lean } from "./tex";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

/** Which way each corner faces, kept to one byte a side instead of four: a phone has the city to hold as well. */
function slim(g: THREE.BufferGeometry) {
  const n = g.attributes.normal;
  if (!n || !(n.array instanceof Float32Array)) return;
  const out = new Int8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) {
    out[i * 4] = Math.round(n.getX(i) * 127);
    out[i * 4 + 1] = Math.round(n.getY(i) * 127);
    out[i * 4 + 2] = Math.round(n.getZ(i) * 127);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(out, 4, true));
}

/**
 * Collects static geometry by material and merges each bucket into one mesh.
 * A city block is a few hundred boxes; unmerged that is a few hundred draw calls.
 */
export class Batch {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, scale = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const tinted = (mat as THREE.MeshLambertMaterial).vertexColors === true;
    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv" && !(tinted && name === "color")) g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      const count = g.attributes.position!.count;
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    _e.set(pitch, yaw, roll, "YXZ");
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _m.compose(_p, _q, _s.setScalar(scale));
    g.applyMatrix4(_m);
    let list = this.buckets.get(mat);
    if (!list) {
      list = [];
      this.buckets.set(mat, list);
    }
    list.push(g);
    return this;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, yaw = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, yaw);
  }

  /** Flat quad lying on the ground, facing up. `w` runs along X, `d` along Z before yaw. */
  /** Move everything in another batch into this one, set down at a point. */
  take(from: Batch, x: number, y: number, z: number) {
    for (const [mat, list] of from.buckets) {
      for (const g of list) g.translate(x, y, z);
      const have = this.buckets.get(mat);
      if (have) have.push(...list);
      else this.buckets.set(mat, [...list]);
    }
    from.buckets.clear();
  }

  flat(w: number, d: number, x: number, y: number, z: number, mat: THREE.Material, yaw = 0, tile = 0) {
    const g = new THREE.PlaneGeometry(w, d);
    if (tile > 0) scaleUv(g, w / tile, d / tile);
    g.rotateX(-Math.PI / 2);
    return this.add(g, mat, x, y, z, yaw);
  }

  /** Upright quad. Faces +Z before yaw. */
  wall(w: number, h: number, x: number, y: number, z: number, mat: THREE.Material, yaw = 0, uw = 1, uh = 1) {
    const g = new THREE.PlaneGeometry(w, h);
    if (uw !== 1 || uh !== 1) scaleUv(g, uw, uh);
    return this.add(g, mat, x, y, z, yaw);
  }

  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, mat: THREE.Material, seg = 8) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, x, y, z);
  }

  /**
   * Four walls of a building with the facade tiled in world units, so every building
   * shares the same texture at the same window size.
   */
  walls(w: number, h: number, d: number, x: number, y0: number, z: number, mat: THREE.Material, tileW: number, tileH: number, uOff = 0) {
    const y = y0 + h / 2;
    const faces: [number, number, number, number][] = [
      [w, x, z + d / 2, 0],
      [w, x, z - d / 2, Math.PI],
      [d, x + w / 2, z, Math.PI / 2],
      [d, x - w / 2, z, -Math.PI / 2],
    ];
    faces.forEach(([len, fx, fz, yaw], i) => {
      const g = new THREE.PlaneGeometry(len, h);
      scaleUv(g, len / tileW, h / tileH, uOff + i * 0.37);
      this.add(g, mat, fx, y, fz, yaw);
    });
    return this;
  }

  /**
   * `chunk` cuts a big bucket into squares of ground that many metres across, so what is behind
   * the lens, or outside the patch the sun's shadows cover, is not drawn at all. Small buckets
   * stay whole: for those the extra draw costs more than it saves.
   */
  build(
    parent: THREE.Object3D,
    opts: { cast?: boolean; receive?: boolean; name?: string; chunk?: number } = {},
  ) {
    const out: THREE.Mesh[] = [];
    const emit = (mat: THREE.Material, list: THREE.BufferGeometry[], reach = Infinity) => {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) return;
      if (lean.on) slim(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = opts.cast ?? false;
      mesh.receiveShadow = opts.receive ?? true;
      mesh.matrixAutoUpdate = false;
      if (opts.name) mesh.name = opts.name;
      if (reach < Infinity) {
        merged.computeBoundingSphere();
        mesh.userData.reach = reach;
      }
      parent.add(mesh);
      out.push(mesh);
    };
    for (const [mat, list] of this.buckets) {
      if (!list.length) continue;
      let verts = 0;
      for (const g of list) verts += g.attributes.position!.count;
      if (!opts.chunk || verts < 2400 || list.length < 2) {
        // Left whole, but if it all stands in one place it can still go when that place is far off.
        emit(mat, list, opts.chunk ? together(list, opts.chunk) : Infinity);
        continue;
      }
      const cells = new Map<string, THREE.BufferGeometry[]>();
      for (const g of list) {
        g.computeBoundingBox();
        const b = g.boundingBox!;
        const wide = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > opts.chunk * 1.4;
        const size = b.max.distanceTo(b.min);
        const reach = reachOf(size);
        const key = wide
          ? "wide:Infinity"
          : `${Math.floor((b.min.x + b.max.x) / 2 / opts.chunk)},${Math.floor((b.min.z + b.max.z) / 2 / opts.chunk)}:${reach}`;
        const cell = cells.get(key);
        if (cell) cell.push(g);
        else cells.set(key, [g]);
      }
      for (const [key, cell] of cells) emit(mat, cell, Number(key.split(":")[1]));
    }
    this.buckets.clear();
    return out;
  }
}

/** How far off something this many metres across can be before nobody would miss it. */
const reachOf = (size: number) => (size < 1.1 ? 85 : size < 2.6 ? 150 : size < 12 ? 300 : Infinity);

/** The same for a handful of things that all stand within one patch of ground: as far as the biggest of them needs. */
function together(list: THREE.BufferGeometry[], patch: number) {
  const all = new THREE.Box3();
  let reach = 0;
  for (const g of list) {
    g.computeBoundingBox();
    all.union(g.boundingBox!);
    reach = Math.max(reach, reachOf(g.boundingBox!.max.distanceTo(g.boundingBox!.min)));
  }
  return Math.max(all.max.x - all.min.x, all.max.z - all.min.z) > patch * 1.4 ? Infinity : reach;
}

/** Hides chunks of small things that are too far off to see. `k` stretches or shrinks every distance. */
export function cullFar(meshes: THREE.Mesh[], x: number, z: number, k: number) {
  for (const m of meshes) {
    const s = m.geometry.boundingSphere!;
    const d = Math.hypot(s.center.x - x, s.center.z - z) - s.radius;
    m.visible = d < (m.userData.reach as number) * k;
  }
}

export function scaleUv(g: THREE.BufferGeometry, su: number, sv: number, uOff = 0) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su + uOff, uv.getY(i) * sv);
  uv.needsUpdate = true;
}
