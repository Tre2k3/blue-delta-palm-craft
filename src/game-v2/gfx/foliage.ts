import * as THREE from "three";
import { rng } from "../core/util";

/**
 * Leaves. A crown is a few dozen flat clusters of leaves standing at all angles, lit as if it
 * were one round shape, which is what makes it read as a tree and not as a stack of cards.
 * Everything here is merged into the city, so a whole street of trees costs one draw.
 */

export type Species = "oak" | "elm" | "autumn" | "myrtle" | "hedge" | "fern" | "flowers";

const LEAVES: Record<Species, { back: string[]; mid: string[]; top: string[]; size: number; count: number; bloom?: string[] }> = {
  oak: { back: ["#1c3a1a", "#234620"], mid: ["#36682a", "#2f5c27", "#447a30"], top: ["#6b9c3e", "#84b04a", "#5a8c38"], size: 26, count: 92 },
  elm: { back: ["#28431a", "#34521e"], mid: ["#55792a", "#658a30", "#4a6e28"], top: ["#9ab84a", "#b4c858", "#84a63e"], size: 23, count: 104 },
  autumn: { back: ["#5a2214", "#6b2c16"], mid: ["#a8481c", "#bb5a1e", "#8f3a1a"], top: ["#e08a2c", "#f0a83c", "#d8702a"], size: 25, count: 92 },
  myrtle: { back: ["#23401f", "#2c4c24"], mid: ["#3d6a30", "#a83c70", "#4a7836"], top: ["#e878a8", "#f49ac0", "#d85a92"], size: 21, count: 110 },
  hedge: { back: ["#15301a", "#1b3a1e"], mid: ["#28542a", "#2f5f2e", "#234a26"], top: ["#4a8038", "#5a9040", "#3e7034"], size: 17, count: 150 },
  fern: { back: ["#1a3c1c", "#234a20"], mid: ["#3a7430", "#468436"], top: ["#74ac44", "#8cc050"], size: 30, count: 60 },
  flowers: { back: ["#1c3a1c", "#23461f"], mid: ["#35662c", "#417630"], top: ["#5c9040", "#4c8038"], size: 17, count: 110, bloom: ["#ff6fa8", "#ffd23a", "#ffffff", "#ff8a3c", "#d85aff"] },
};

/** Shared by every leaf on the map: the wind, and the sun coming through from behind. */
export const LEAF_UNIFORMS = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(0, 0, 0) },
};

function clusterTexture(kind: Species) {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const r = rng(kind.length * 97 + kind.charCodeAt(0));
  const L = LEAVES[kind];
  const pick = (a: string[]) => a[Math.floor(r() * a.length)]!;
  const cell = S / 2;
  for (let cy = 0; cy < 2; cy++) {
    for (let cx = 0; cx < 2; cx++) {
      const ox = cx * cell + cell / 2;
      const oy = cy * cell + cell / 2;
      // A few twigs, so gaps in the cluster show wood and not nothing.
      g.strokeStyle = "#3a2a1c";
      for (let i = 0; i < 5; i++) {
        const a = r() * Math.PI * 2;
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(ox, oy);
        g.lineTo(ox + Math.cos(a) * cell * 0.34, oy + Math.sin(a) * cell * 0.34);
        g.stroke();
      }
      for (let i = 0; i < L.count; i++) {
        const t = i / L.count;
        const a = r() * Math.PI * 2;
        const rad = Math.sqrt(r()) * cell * (0.4 - t * 0.06);
        const x = ox + Math.cos(a) * rad;
        const y = oy + Math.sin(a) * rad * 0.94;
        const s = L.size * (0.7 + r() * 0.6);
        const fall = a + (r() - 0.5) * 1.7;
        const col = t < 0.34 ? pick(L.back) : t < 0.72 ? pick(L.mid) : pick(L.top);
        g.save();
        g.translate(x, y);
        g.rotate(fall);
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(-s * 0.5, 0);
        g.quadraticCurveTo(-s * 0.05, -s * 0.42, s * 0.55, 0);
        g.quadraticCurveTo(-s * 0.05, s * 0.42, -s * 0.5, 0);
        g.fill();
        // The rib, and light along one half of the leaf.
        g.globalAlpha = 0.28;
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.moveTo(-s * 0.42, -1);
        g.quadraticCurveTo(-s * 0.05, -s * 0.36, s * 0.48, -1);
        g.fill();
        g.globalAlpha = 0.4;
        g.strokeStyle = "#0c1a0a";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-s * 0.45, 0);
        g.lineTo(s * 0.45, 0);
        g.stroke();
        g.restore();
        if (L.bloom && t > 0.7 && r() > 0.4) {
          const b = pick(L.bloom);
          for (let k = 0; k < 5; k++) {
            const pa = (k / 5) * Math.PI * 2;
            g.fillStyle = b;
            g.beginPath();
            g.arc(x + Math.cos(pa) * 6, y + Math.sin(pa) * 6, 5.4, 0, 7);
            g.fill();
          }
          g.fillStyle = "#ffe08a";
          g.beginPath();
          g.arc(x, y, 3.4, 0, 7);
          g.fill();
        }
      }
    }
  }
  // Clear pixels carry leaf colour, so a far-off crown does not go dark at its edges.
  const d = g.getImageData(0, 0, S, S);
  const m = new THREE.Color(L.mid[0]!).convertLinearToSRGB();
  const mid = [m.r * 255, m.g * 255, m.b * 255];
  for (let i = 0; i < d.data.length; i += 4) {
    if (d.data[i + 3]! < 24) {
      d.data[i] = mid[0]!;
      d.data[i + 1] = mid[1]!;
      d.data[i + 2] = mid[2]!;
      d.data[i + 3] = 0;
    }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S, S, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const mats = new Map<Species, THREE.MeshLambertMaterial>();

export function leafMat(kind: Species) {
  let m = mats.get(kind);
  if (m) return m;
  m = new THREE.MeshLambertMaterial({
    map: clusterTexture(kind),
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  m.name = `leaf-${kind}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LEAF_UNIFORMS);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec3 vLeaf;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        vec3 transformed = position;
        float gust = 0.55 + 0.45 * sin(uTime * 0.5 + position.x * 0.03 + position.z * 0.02);
        float up = clamp(position.y * 0.16, 0.0, 1.0);
        transformed.x += sin(uTime * 1.6 + position.x * 0.8 + position.y * 0.9) * 0.055 * up * gust;
        transformed.z += cos(uTime * 1.9 + position.z * 0.9 + position.y * 0.7) * 0.045 * up * gust;
        vLeaf = transformed;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uSunDir;\nuniform vec3 uSunCol;\nvarying vec3 vLeaf;")
      // Lit by the shape of the crown, whichever side of the card is showing.
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;")
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        float through = pow(max(dot(normalize(vLeaf - cameraPosition), normalize(uSunDir)), 0.0), 5.0);
        outgoingLight += diffuseColor.rgb * uSunCol * (0.06 + through * 0.75);
        #include <opaque_fragment>`,
      );
  };
  mats.set(kind, m);
  return m;
}

type Shape = { x: number; y: number; z: number; r: number; squash?: number };

/** Clusters of leaves over a set of round shapes. `density` is clusters per square metre of skin. */
function leafCloud(shapes: Shape[], size: number, density: number, seed: number) {
  const r = rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  let lo = 1e9;
  let hi = -1e9;
  let mx = 0;
  let mz = 0;
  for (const s of shapes) {
    lo = Math.min(lo, s.y - s.r);
    hi = Math.max(hi, s.y + s.r);
    mx += s.x / shapes.length;
    mz += s.z / shapes.length;
  }
  const my = (lo + hi) / 2 - (hi - lo) * 0.18;
  const n = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  const round = new THREE.Vector3();
  for (const s of shapes) {
    const count = Math.max(5, Math.round(s.r * s.r * 12.6 * density));
    for (let i = 0; i < count; i++) {
      // Even over the ball, thinner underneath.
      const y = 1 - (2 * (i + 0.5)) / count;
      const a = i * 2.399963 + r() * 0.8;
      const k = Math.sqrt(Math.max(0, 1 - y * y));
      n.set(Math.cos(a) * k, y, Math.sin(a) * k);
      if (y < -0.55 && r() > 0.4) continue;
      const deep = 0.72 + r() * 0.32;
      c.set(s.x + n.x * s.r * deep, s.y + n.y * s.r * deep * (s.squash ?? 0.82), s.z + n.z * s.r * deep);
      // Faces roughly outward, tipped every which way.
      n.x += (r() - 0.5) * 1.1;
      n.y += (r() - 0.5) * 1.1;
      n.z += (r() - 0.5) * 1.1;
      n.normalize();
      u.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize();
      v.crossVectors(n, u);
      const half = size * (0.72 + r() * 0.55) * 0.5;
      const cell = Math.floor(r() * 4);
      const u0 = (cell % 2) * 0.5;
      const v0 = Math.floor(cell / 2) * 0.5;
      const corners: [number, number][] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ];
      // Dark in the heart and under the skirts, bright on top.
      const h = (c.y - lo) / Math.max(0.1, hi - lo);
      const shade = (0.5 + 0.5 * h) * (0.62 + 0.38 * Math.min(1, (deep - 0.72) / 0.26)) * (0.9 + r() * 0.2);
      const warm = 0.94 + r() * 0.12;
      for (const [a0, b0] of corners) {
        p.copy(c).addScaledVector(u, a0 * half).addScaledVector(v, b0 * half);
        pos.push(p.x, p.y, p.z);
        round.set(p.x - mx, (p.y - my) * 1.15, p.z - mz).normalize();
        nor.push(round.x, round.y, round.z);
        uv.push(u0 + (a0 * 0.5 + 0.5) * 0.5, v0 + (b0 * 0.5 + 0.5) * 0.5);
        col.push(shade * warm, shade, shade * (2 - warm));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const made = new Map<string, THREE.BufferGeometry>();
function keep(key: string, make: () => THREE.BufferGeometry) {
  let g = made.get(key);
  if (!g) {
    g = make();
    made.set(key, g);
  }
  return g;
}

export const TREE_KINDS = 7;

/** The crown of a street tree about seven metres tall, trunk at the origin. */
export function crown(n: number) {
  const k = n % TREE_KINDS;
  return keep(`crown${k}`, () => {
    const r = rng(500 + k * 31);
    const shapes: Shape[] = [{ x: 0, y: 5.5, z: 0, r: 1.75 }];
    const limbs = 5 + (k % 2);
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * Math.PI * 2 + r() * 0.7;
      const d = 1.25 + r() * 0.65;
      shapes.push({ x: Math.cos(a) * d, y: 4.2 + r() * 1.25, z: Math.sin(a) * d, r: 1.05 + r() * 0.5 });
    }
    return leafCloud(shapes, 1.75, 0.42, 900 + k);
  });
}

/** Trunk and limbs to go under `crown(n)`. */
export function trunk(n: number) {
  const k = n % TREE_KINDS;
  return keep(`trunk${k}`, () => {
    const r = rng(500 + k * 31);
    r();
    const parts: THREE.BufferGeometry[] = [];
    const limb = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, a: number, b: number, seg = 6) => {
      const from = new THREE.Vector3(x0, y0, z0);
      const to = new THREE.Vector3(x1, y1, z1);
      const g = new THREE.CylinderGeometry(b, a, from.distanceTo(to), seg, 1, true);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      g.applyQuaternion(q);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      parts.push(g.toNonIndexed());
    };
    limb(0, 0, 0, 0.05, 0.35, 0, 0.3, 0.19, 8);
    limb(0.05, 0.35, 0, 0.08, 2.9, 0.05, 0.19, 0.14, 8);
    limb(0.08, 2.9, 0.05, 0, 5, 0, 0.14, 0.07);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + r() * 0.7;
      limb(0.07, 2.5 + r() * 0.8, 0.04, Math.cos(a) * 1.4, 4.2 + r() * 0.5, Math.sin(a) * 1.4, 0.075, 0.035, 5);
    }
    return join(parts);
  });
}

function join(parts: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [
    ["position", 3],
    ["normal", 3],
    ["uv", 2],
  ] as const) {
    const all: number[] = [];
    for (const p of parts) all.push(...(p.attributes[name]!.array as Float32Array));
    out.setAttribute(name, new THREE.Float32BufferAttribute(all, size));
  }
  return out;
}

/** A round shrub about a metre across, sitting on the ground. */
export function shrub(n: number) {
  const k = n % 4;
  return keep(`shrub${k}`, () => {
    const r = rng(70 + k);
    const shapes: Shape[] = [{ x: 0, y: 0.38, z: 0, r: 0.46 }];
    for (let i = 0; i < 3; i++) shapes.push({ x: (r() - 0.5) * 0.6, y: 0.26 + r() * 0.16, z: (r() - 0.5) * 0.6, r: 0.3 });
    return leafCloud(shapes, 0.62, 2.4, 40 + k);
  });
}

/** A clipped length of hedge, `len` along X. */
export function hedge(len: number, h = 0.7, d = 0.6) {
  const key = `hedge${len.toFixed(1)}:${h}:${d}`;
  return keep(key, () => {
    const r = rng(Math.round(len * 10));
    const shapes: Shape[] = [];
    for (let x = -len / 2 + d / 2; x <= len / 2 - d / 2 + 0.01; x += d * 0.78)
      shapes.push({ x, y: h * 0.52, z: (r() - 0.5) * 0.08, r: d * 0.62, squash: h / d });
    return leafCloud(shapes, 0.5, 2.6, Math.round(len * 7) + 3);
  });
}

/** Trailing plant for a pot, a basket or a window box. */
export function plume(n: number, tall = 1) {
  const k = n % 3;
  return keep(`plume${k}:${tall}`, () => {
    const r = rng(300 + k);
    const shapes: Shape[] = [];
    for (let i = 0; i < 4; i++) shapes.push({ x: (r() - 0.5) * 0.36, y: 0.16 + i * 0.26 * tall, z: (r() - 0.5) * 0.36, r: 0.34 - i * 0.045 });
    return leafCloud(shapes, 0.58, 2.2, 60 + k);
  });
}
