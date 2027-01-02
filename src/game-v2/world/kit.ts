import * as THREE from "three";
import type { Solid } from "../core/types";
import { Batch } from "../gfx/batch";
import { crown, hedge as hedgeGeo, leafMat, plume, shrub, trunk, TREE_KINDS, type Species } from "../gfx/foliage";
import { photo, relief } from "../gfx/photo";
import { groundPatch } from "../gfx/mirror";
import { blobTex, brickTex, crownTex, facadeTex, neonTex, plazaTex, sidewalkTex, signTex, storefrontTex, wetRoughTex, type FacadeStyle } from "../gfx/tex";
import { rng } from "../core/util";

/**
 * Everything that changes with the hour. Materials register once; `apply` is called with
 * the current `lights` value (0 by day, 1 at night) and only touches them when it moves.
 */
export class Glow {
  private windows: { mat: THREE.MeshStandardMaterial; lo: number; hi: number }[] = [];
  private neon: { mat: THREE.MeshBasicMaterial; base: THREE.Color; lo: number; hi: number }[] = [];
  private fades: { mat: THREE.Material & { opacity: number }; lo: number; hi: number }[] = [];
  private wet: THREE.MeshStandardMaterial[] = [];
  private last = -1;
  private lastRough = -1;
  private lastWet = -1;
  private humming = false;

  /** How far the lights are up: 0 by day, 1 at night. */
  get level() {
    return Math.max(0, this.last);
  }

  emissive(mat: THREE.MeshStandardMaterial, lo = 0.03, hi = 1.2) {
    this.windows.push({ mat, lo, hi });
    return mat;
  }

  basic(mat: THREE.MeshBasicMaterial, lo = 0.6, hi = 1.9) {
    this.neon.push({ mat, base: mat.color.clone(), lo, hi });
    return mat;
  }

  fade<T extends THREE.Material & { opacity: number }>(mat: T, lo = 0, hi = 1) {
    this.fades.push({ mat, lo, hi });
    return mat;
  }

  wetSurface(mat: THREE.MeshStandardMaterial) {
    this.wet.push(mat);
    return mat;
  }

  /**
   * Neon is never quite still. Most tubes hum, some breathe, a few keep time, and one in
   * five stutters now and then the way a tired sign does. Only after the lights are on.
   */
  tick(time: number, lights: number) {
    if (lights < 0.3) {
      // Back to the plain daytime level on the next `apply`.
      if (this.humming) this.last = -1;
      this.humming = false;
      return;
    }
    this.humming = true;
    for (let i = 0; i < this.neon.length; i++) {
      const n = this.neon[i]!;
      const ph = i * 1.7;
      const kind = i % 5;
      let w = 1;
      if (kind === 0) w = 0.92 + 0.08 * Math.sin(time * 9 + ph);
      else if (kind === 1) w = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(time * 1.5 + ph));
      else if (kind === 2) w = (time * 0.16 + ph) % 1 > 0.93 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 12)) : 1;
      else if (kind === 3) w = 0.78 + 0.22 * Math.pow(Math.max(0, Math.sin(time * 3.6 + ph)), 2);
      else w = 0.95 + 0.05 * Math.sin(time * 13 + ph);
      n.mat.color.copy(n.base).multiplyScalar((n.lo + (n.hi - n.lo) * lights) * w);
    }
  }

  /** `wet` 0..1 is rain on the ground: darker stone, and more of the sky and the lamps in it. */
  apply(lights: number, roadRough: number, wet = 0) {
    if (Math.abs(lights - this.last) > 0.004) {
      this.last = lights;
      for (const w of this.windows) w.mat.emissiveIntensity = w.lo + (w.hi - w.lo) * lights;
      for (const n of this.neon) n.mat.color.copy(n.base).multiplyScalar(n.lo + (n.hi - n.lo) * lights);
      // Pools and streaks come up late: faint at sunset, full after dark.
      const late = lights * lights;
      for (const f of this.fades) {
        f.mat.opacity = f.lo + (f.hi - f.lo) * late;
        f.mat.visible = f.mat.opacity > 0.01;
      }
    }
    if (Math.abs(roadRough - this.lastRough) > 0.004) {
      this.lastRough = roadRough;
      for (const m of this.wet) m.roughness = Math.min(1, roadRough * (m.userData.roughScale ?? 1));
    }
    if (Math.abs(wet - this.lastWet) > 0.004) {
      this.lastWet = wet;
      for (const m of this.wet) {
        m.color.setScalar(((m.userData.tone as number | undefined) ?? 1) * (1 - 0.24 * wet));
        m.envMapIntensity = 1 + 0.9 * wet;
      }
    }
  }
}

export type Lamp = { x: number; y: number; z: number; color: number };

export type BuildCtx = {
  /** Opaque world geometry that casts and receives shadows. */
  solid: Batch;
  /** Ground: receives shadows, casts none. */
  ground: Batch;
  /** Unlit or additive bits (neon, decals, light pools). */
  flat: Batch;
  glow: Glow;
  solids: Solid[];
  lamps: Lamp[];
  rand: () => number;
};

export function addSolid(ctx: BuildCtx, minX: number, maxX: number, minZ: number, maxZ: number) {
  ctx.solids.push({ minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ) });
}

const cache = new Map<string, unknown>();
export function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

export function resetKit() {
  PROPS.benches.length = PROPS.hydrants.length = 0;
  cache.clear();
}

export function std(color: number, roughness = 0.8, metalness = 0) {
  return once(`std:${color}:${roughness}:${metalness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness }));
}

export function lambert(color: number) {
  return once(`lam:${color}`, () => new THREE.MeshLambertMaterial({ color }));
}

export const MAT = {
  asphalt: (glow: Glow) =>
    once("asphalt", () => {
      const m = new THREE.MeshStandardMaterial({ map: photo("asphalt", { fill: "#34363b" }), normalMap: relief("asphalt"), roughnessMap: wetRoughTex(3), roughness: 0.5, metalness: 0, color: 0xffffff });
      m.userData.tone = 0.82;
      groundPatch(m, { wet: 1, macro: 0.34, puddles: 0.75 });
      return glow.wetSurface(m);
    }),
  plaza: (glow: Glow) =>
    once("plaza", () => {
      const m = new THREE.MeshStandardMaterial({ map: plazaTex(), roughnessMap: wetRoughTex(9), roughness: 0.4, metalness: 0.05, color: 0xffffff });
      m.userData.roughScale = 0.85;
      groundPatch(m, { wet: 1.15, macro: 0.22, puddles: 0.35 });
      return glow.wetSurface(m);
    }),
  sidewalk: (glow: Glow) =>
    once("sidewalk", () => {
      const m = new THREE.MeshStandardMaterial({ map: sidewalkTex(), roughnessMap: wetRoughTex(14), roughness: 0.7, color: 0xffffff });
      m.userData.roughScale = 1.2;
      groundPatch(m, { wet: 0.6, macro: 0.3, puddles: 0.8 });
      return glow.wetSurface(m);
    }),
  /** Warm riverfront pavers: Beale's walks and the promenade. */
  pavers: (glow: Glow) =>
    once("pavers", () => {
      const m = new THREE.MeshStandardMaterial({ map: photo("promenade", { fill: "#a08a72" }), normalMap: relief("promenade"), roughnessMap: wetRoughTex(21), roughness: 0.6, color: 0xffffff });
      m.userData.tone = 0.86;
      groundPatch(m, { wet: 0.8, macro: 0.28, puddles: 0.6 });
      return glow.wetSurface(m);
    }),
  curb: () => std(0x77736c, 0.85),
  grass: () => once("grass", () => groundPatch(new THREE.MeshStandardMaterial({ map: photo("lawn", { fill: "#3f6a2a" }), normalMap: relief("lawn"), normalScale: new THREE.Vector2(0.4, 0.4), roughness: 1, color: 0xf0f2d2 }), { wet: 0, macro: 0.3, puddles: 0 })),
  dirt: () => std(0x4a3a2a, 1),
  concrete: () => std(0x8c8983, 0.9),
  /** Yards, courts and service lots: poured concrete, damp in places. */
  lotConcrete: (glow: Glow) =>
    once("lotconcrete", () => {
      const m = new THREE.MeshStandardMaterial({ map: sidewalkTex(), roughnessMap: wetRoughTex(33), roughness: 0.8, color: 0xffffff });
      m.userData.tone = 0.8;
      m.userData.roughScale = 1.3;
      groundPatch(m, { wet: 0.5, macro: 0.4, puddles: 0.9 });
      return glow.wetSurface(m);
    }),
  darkConcrete: () => std(0x3c3b3a, 0.9),
  steel: () => std(0x2a2d31, 0.45, 0.7),
  chrome: () => std(0xc9ccd2, 0.2, 0.9),
  black: () => std(0x0e0e10, 0.55, 0.2),
  white: () => std(0xeeeae2, 0.6),
  wood: () => std(0x6b4a2e, 0.85),
  darkWood: () => std(0x3a281a, 0.8),
  bark: () => std(0x4a3628, 1),
  roof: () => std(0x26282c, 0.95),
  gold: () => std(0xd8a93a, 0.32, 0.85),
  leaf: (i: number) => once(`leaf${i % 4}`, () => new THREE.MeshStandardMaterial({ color: [0x2d5a2c, 0x3b6e34, 0x24492a, 0x4a7a3a][i % 4]!, roughness: 1, flatShading: true })),
  autumn: (i: number) => once(`aut${i % 3}`, () => new THREE.MeshStandardMaterial({ color: [0xb5642a, 0xc98a2e, 0x8a3a24][i % 3]!, roughness: 1, flatShading: true })),
  brick: (hex: string, seed = 1) => once(`brick:${hex}:${seed}`, () => new THREE.MeshStandardMaterial({ map: brickTex(hex, "#241a17", seed), roughness: 0.92 })),
  glassDark: () => once("glassDark", () => new THREE.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.08, metalness: 0.6 })),
};

const STYLE: Record<string, FacadeStyle & { tileW: number; tileH: number }> = {
  brickRed: { wall: "#7c3d2f", trim: "#d8cdb8", glass: "#27323c", lit: ["#ffd08a", "#ffb866", "#ffe2b0"], bays: 4, floors: 3, winW: 0.5, winH: 0.62, litShare: 0.42, brick: true, arched: true, tileW: 12, tileH: 10.8 },
  brickBrown: { wall: "#5c3a2a", trim: "#b9a98c", glass: "#222c34", lit: ["#ffd08a", "#ffc070"], bays: 4, floors: 3, winW: 0.52, winH: 0.6, litShare: 0.36, brick: true, tileW: 12, tileH: 10.8 },
  brickCream: { wall: "#b59a78", trim: "#6a4e38", glass: "#2c3640", lit: ["#ffd9a0", "#fff0c8"], bays: 4, floors: 3, winW: 0.5, winH: 0.6, litShare: 0.4, brick: true, tileW: 12, tileH: 10.8 },
  brickDark: { wall: "#33221e", trim: "#8a7a66", glass: "#1c242c", lit: ["#ffc878", "#ff9e58"], bays: 4, floors: 3, winW: 0.5, winH: 0.62, litShare: 0.34, brick: true, arched: true, tileW: 12, tileH: 10.8 },
  concrete: { wall: "#8f8a82", trim: "#6f6b65", glass: "#33485c", lit: ["#ffe6b8", "#cfe4ff", "#fff3d6"], bays: 6, floors: 6, winW: 0.66, winH: 0.56, litShare: 0.3, tileW: 18, tileH: 21 },
  white: { wall: "#d9d5cb", trim: "#aaa69c", glass: "#3a556e", lit: ["#fff0cf", "#d8e9ff"], bays: 6, floors: 6, winW: 0.5, winH: 0.66, litShare: 0.28, tileW: 15, tileH: 21 },
  tan: { wall: "#b79b72", trim: "#8d7450", glass: "#2f4254", lit: ["#ffd9a0", "#ffeed0"], bays: 6, floors: 6, winW: 0.52, winH: 0.6, litShare: 0.34, tileW: 16.8, tileH: 21 },
  glassBlue: { wall: "#16222e", trim: "#0c141c", glass: "#3c6d96", lit: ["#bfe0ff", "#fff2cc", "#9fd0ff"], bays: 8, floors: 6, winW: 0.9, winH: 0.84, litShare: 0.26, curtain: true, tileW: 16, tileH: 21 },
  glassDark: { wall: "#0e1114", trim: "#07090b", glass: "#22303c", lit: ["#ffe2a8", "#c8e2ff", "#39ff14"], bays: 8, floors: 6, winW: 0.9, winH: 0.84, litShare: 0.2, curtain: true, tileW: 16, tileH: 21 },
  glassGold: { wall: "#1c1610", trim: "#0e0b08", glass: "#6a5430", lit: ["#ffd98a", "#fff0c0"], bays: 8, floors: 6, winW: 0.9, winH: 0.84, litShare: 0.3, curtain: true, tileW: 16, tileH: 21 },
  far: { wall: "#1a1c22", trim: "#14161a", glass: "#1d2630", lit: ["#ffd9a0", "#ffe9c0", "#bcd8ff"], bays: 8, floors: 8, winW: 0.6, winH: 0.5, litShare: 0.34, tileW: 24, tileH: 28 },
};

export type StyleKey = keyof typeof STYLE;

export function facade(ctx: BuildCtx, key: string, variant = 0) {
  return once(`facade:${key}:${variant}`, () => {
    const style = STYLE[key]!;
    const { map, glow } = facadeTex(style, 100 + variant * 31 + key.length * 7);
    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: glow,
      emissive: 0xffffff,
      emissiveIntensity: 0.03,
      roughness: style.curtain ? 0.18 : 0.88,
      metalness: style.curtain ? 0.55 : 0,
    });
    ctx.glow.emissive(mat, key === "far" ? 0.02 : 0.03, key === "far" ? 1.5 : 1.25);
    return { mat, tileW: style.tileW, tileH: style.tileH };
  });
}

/** The colours a shop's fascia is painted: every front takes the nearest. */
const FASCIAS = ["#1c1c1f", "#7a1f1f", "#1f4a2c", "#1d2f55", "#c9b48a", "#8a4a1c"];

/**
 * A shopfront. The street is dressed from a couple of dozen of them: enough that no two
 * neighbours match, few enough that a phone can hold them all.
 */
export function storefront(ctx: BuildCtx, seedIn: number, wanted: string, dark = false) {
  const a = new THREE.Color(wanted);
  const b = new THREE.Color();
  let pick = 0;
  let best = 9;
  FASCIAS.forEach((c, i) => {
    b.set(c);
    const d = (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
    if (d < best) [best, pick] = [d, i];
  });
  const accent = FASCIAS[pick]!;
  // Three different shops in each colour, and no shop shared between colours.
  const seed = pick * 3 + (((seedIn % 3) + 3) % 3);
  return once(`store:${seed}:${accent}:${dark}`, () => {
    const { map, glow } = storefrontTex(seed, accent, dark);
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.35, metalness: 0.1 });
    ctx.glow.emissive(mat, 0.34, 0.78);
    return mat;
  });
}

export function neon(ctx: BuildCtx, text: string, color: string, opts: Parameters<typeof neonTex>[2] = {}) {
  return once(`neon:${text}:${color}:${JSON.stringify(opts)}`, () => {
    const mat = new THREE.MeshBasicMaterial({ map: neonTex(text, color, opts), toneMapped: false });
    ctx.glow.basic(mat, 0.75, 1.35);
    return mat;
  });
}

export function sign(text: string, fg: string, bg: string, opts: Parameters<typeof signTex>[3] = {}) {
  return once(`sign:${text}:${fg}:${bg}:${JSON.stringify(opts)}`, () => new THREE.MeshBasicMaterial({ map: signTex(text, fg, bg, opts) }));
}

/** Additive light pool on the ground. Fades in with the city lights. */
export function poolMat(ctx: BuildCtx, color: number, strength = 0.5) {
  return once(`pool:${color}:${strength}`, () => {
    const mat = new THREE.MeshBasicMaterial({
      map: blobTex(),
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    ctx.glow.fade(mat, 0, strength);
    return mat;
  });
}

/** Neon from a picture painted on black: the black adds nothing, so only the tubes show. */
export function neonPic(ctx: BuildCtx, name: string, lo = 0.8, hi = 1.6) {
  return once(`pic:${name}:${lo}:${hi}`, () => {
    const mat = new THREE.MeshBasicMaterial({ map: photo(name, { repeat: false, fill: "#000000" }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    ctx.glow.basic(mat, lo, hi);
    return mat;
  });
}

/** A painted picture hung in the world: a mural, a banner. Lit by the hour, with a little spill after dark. */
export function mural(ctx: BuildCtx, name: string, night = 0.34) {
  return once(`mural:${name}`, () => {
    const map = photo(name, { repeat: false, fill: "#2a2622" });
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.05, side: THREE.DoubleSide });
    ctx.glow.emissive(mat, 0.05, night);
    return mat;
  });
}

/** A repeating painted wall material, with its relief. */
export function painted(name: string, color = 0xffffff, roughness = 0.85, bump = 1) {
  return once(`painted:${name}:${color}:${roughness}`, () => {
    const mat = new THREE.MeshStandardMaterial({ map: photo(name), normalMap: relief(name), color, roughness });
    mat.normalScale.setScalar(bump);
    return mat;
  });
}

/** A box whose skin is tiled in metres, so boards and bricks are the same size on every wall. */
export function tiledBox(w: number, h: number, d: number, tile: number, turn = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = dims[Math.floor(i / 4)]!;
    const u = (uv.getX(i) * a) / tile;
    const v = (uv.getY(i) * b) / tile;
    if (turn) uv.setXY(i, v, u);
    else uv.setXY(i, u, v);
  }
  return g;
}

export function emissiveMat(ctx: BuildCtx, color: number, lo = 0.2, hi = 2.4) {
  return once(`emis:${color}:${lo}:${hi}`, () => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: lo, roughness: 0.4 });
    ctx.glow.emissive(mat, lo, hi);
    return mat;
  });
}

/**
 * Places prefab parts in a local frame that can face any of the four streets.
 * Local +Z is the front (toward the street), local X runs along the frontage.
 */
export class Frame {
  private c: number;
  private s: number;
  constructor(
    readonly ctx: BuildCtx,
    readonly ox: number,
    readonly oz: number,
    readonly yaw: number,
  ) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  wx(lx: number, lz: number) {
    return this.ox + lx * this.c + lz * this.s;
  }

  wz(lx: number, lz: number) {
    return this.oz - lx * this.s + lz * this.c;
  }

  box(w: number, h: number, d: number, lx: number, y: number, lz: number, mat: THREE.Material, batch: Batch = this.ctx.solid, localYaw = 0) {
    batch.box(w, h, d, this.wx(lx, lz), y, this.wz(lx, lz), mat, this.yaw + localYaw);
  }

  /** Upright quad facing local +Z (plus `localYaw`). */
  wall(w: number, h: number, lx: number, y: number, lz: number, mat: THREE.Material, batch: Batch = this.ctx.solid, localYaw = 0, uw = 1, uh = 1) {
    batch.wall(w, h, this.wx(lx, lz), y, this.wz(lx, lz), mat, this.yaw + localYaw, uw, uh);
  }

  flat(w: number, d: number, lx: number, y: number, lz: number, mat: THREE.Material, batch: Batch = this.ctx.ground, tile = 0) {
    batch.flat(w, d, this.wx(lx, lz), y, this.wz(lx, lz), mat, this.yaw, tile);
  }

  add(geo: THREE.BufferGeometry, mat: THREE.Material, lx: number, y: number, lz: number, batch: Batch = this.ctx.solid, localYaw = 0, pitch = 0, roll = 0) {
    batch.add(geo, mat, this.wx(lx, lz), y, this.wz(lx, lz), this.yaw + localYaw, pitch, roll);
  }

  /** Axis-aligned solid from a local rectangle. Frames only turn in quarter steps. */
  solid(lx0: number, lx1: number, lz0: number, lz1: number) {
    const xs = [this.wx(lx0, lz0), this.wx(lx1, lz1), this.wx(lx0, lz1), this.wx(lx1, lz0)];
    const zs = [this.wz(lx0, lz0), this.wz(lx1, lz1), this.wz(lx0, lz1), this.wz(lx1, lz0)];
    addSolid(this.ctx, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs));
  }

  lamp(lx: number, y: number, lz: number, color: number) {
    this.ctx.lamps.push({ x: this.wx(lx, lz), y, z: this.wz(lx, lz), color });
  }
}

export const YAW = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

/** Street lamp with an arm over the road, a glowing head and a pool on the ground. */
export function streetLamp(ctx: BuildCtx, x: number, z: number, yaw: number, y0 = 0.14) {
  const f = new Frame(ctx, x, z, yaw);
  f.add(new THREE.CylinderGeometry(0.07, 0.11, 6.2, 6), MAT.black(), 0, y0 + 3.1, 0);
  f.box(0.1, 0.1, 1.9, 0, y0 + 6.15, 0.9, MAT.black());
  f.box(0.34, 0.12, 0.7, 0, y0 + 6.06, 1.7, emissiveMat(ctx, 0xffc98a, 0.25, 2.4));
  f.flat(9, 9, 0, 0.03, 2.4, poolMat(ctx, 0xffb46a, 0.42), ctx.flat);
  f.lamp(0, y0 + 5.6, 1.7, 0xffc98a);
}

/** Old-town lantern for Beale, the plaza and the river walk: fluted base, long post, a lit glass lantern under a cap. */
export function globeLamp(ctx: BuildCtx, x: number, z: number, y0 = 0.14, color = 0xffd9a0, banner = false) {
  const iron = MAT.black();
  const lit = emissiveMat(ctx, color, 0.55, 2);
  ctx.solid.cyl(0.24, 0.3, 0.2, x, y0 + 0.1, z, iron, 8);
  ctx.solid.cyl(0.13, 0.2, 0.62, x, y0 + 0.5, z, iron, 8);
  ctx.solid.cyl(0.15, 0.15, 0.07, x, y0 + 0.86, z, iron, 8);
  ctx.solid.cyl(0.055, 0.085, 2.7, x, y0 + 2.2, z, iron, 8);
  ctx.solid.cyl(0.13, 0.07, 0.12, x, y0 + 3.58, z, iron, 8);
  ctx.solid.add(new THREE.CylinderGeometry(0.21, 0.12, 0.46, 6), lit, x, y0 + 3.88, z);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.solid.box(0.022, 0.48, 0.022, x + Math.sin(a) * 0.18, y0 + 3.88, z + Math.cos(a) * 0.18, iron, a);
  }
  ctx.solid.add(new THREE.ConeGeometry(0.29, 0.24, 6), iron, x, y0 + 4.23, z);
  ctx.solid.add(new THREE.SphereGeometry(0.045, 6, 5), iron, x, y0 + 4.38, z);
  if (banner) lampBanner(ctx, x, z, y0 + 2.72, Math.PI / 2);
  ctx.flat.flat(7, 7, x, y0 + 0.03, z, poolMat(ctx, color, 0.3));
  ctx.lamps.push({ x, y: y0 + 3.6, z, color });
}

/** The crown banner that hangs off a lamp post. `yaw` is the way its face looks. */
export function lampBanner(ctx: BuildCtx, x: number, z: number, y: number, yaw: number) {
  const f = new Frame(ctx, x, z, yaw);
  f.box(0.74, 0.035, 0.035, 0.4, y + 0.66, 0, MAT.black());
  f.box(0.74, 0.035, 0.035, 0.4, y - 0.66, 0, MAT.black());
  f.wall(0.66, 1.24, 0.44, y, 0, mural(ctx, "crown-banner", 0.6), ctx.flat);
}

/** Rolls the dice a tree always rolled, so the rest of the street is laid out exactly as it was. */
export function oldTreeRolls(r: () => number) {
  const h = r();
  const blobs = 3 + Math.floor(r() * 2);
  for (let i = 0; i < blobs; i++) for (let k = 0; k < 6; k++) r();
  return h;
}

export function tree(ctx: BuildCtx, x: number, z: number, scale = 1, y0 = 0, autumn = false, kind?: Species) {
  const roll = oldTreeRolls(ctx.rand);
  const n = Math.abs(Math.round(x * 7.3 + z * 3.1));
  const s = scale * (0.86 + roll * 0.3);
  const yaw = roll * 6.28 + n;
  const what: Species = kind ?? (autumn ? "autumn" : n % 5 === 0 ? "elm" : n % 11 === 3 ? "autumn" : "oak");
  ctx.solid.add(trunk(n % TREE_KINDS), MAT.bark(), x, y0, z, yaw, 0, 0, s);
  ctx.solid.add(crown(n % TREE_KINDS), leafMat(what), x, y0, z, yaw, 0, 0, s);
}

/** A small flowering tree, the crape myrtles that line Memphis yards. */
export function myrtle(ctx: BuildCtx, x: number, z: number, scale = 0.55, y0 = 0) {
  const n = Math.abs(Math.round(x * 5.1 + z * 9.7));
  ctx.solid.add(trunk(n), MAT.bark(), x, y0, z, n, 0, 0, scale);
  ctx.solid.add(crown(n), leafMat("myrtle"), x, y0, z, n, 0, 0, scale);
}

export function bush(ctx: BuildCtx, x: number, z: number, scale = 1, y0 = 0, kind: Species = "hedge") {
  const r = ctx.rand;
  const n = Math.floor(r() * 4);
  ctx.solid.add(shrub(n), leafMat(kind), x, y0, z, r() * 3, 0, 0, scale * 1.15);
}

/** Clipped hedge along local X of `yaw`, `len` metres of it. */
export function hedge(ctx: BuildCtx, x: number, z: number, len: number, yaw = 0, y0 = 0.14, kind: Species = "hedge", h = 0.7) {
  ctx.solid.add(hedgeGeo(len, h), leafMat(kind), x, y0, z, yaw);
}

/** A square planter with a clipped plant in it. */
export function planter(ctx: BuildCtx, x: number, z: number, y0 = 0.14, opts: { kind?: Species; w?: number; h?: number; mat?: THREE.Material; tall?: number } = {}) {
  const w = opts.w ?? 0.9;
  const h = opts.h ?? 0.7;
  const mat = opts.mat ?? MAT.black();
  ctx.solid.box(w, h, w, x, y0 + h / 2, z, mat);
  ctx.solid.box(w + 0.08, 0.07, w + 0.08, x, y0 + h - 0.02, z, mat);
  ctx.solid.box(w - 0.1, 0.03, w - 0.1, x, y0 + h + 0.02, z, MAT.dirt());
  ctx.solid.add(plume(Math.abs(Math.round(x + z)), opts.tall ?? 1), leafMat(opts.kind ?? "hedge"), x, y0 + h - 0.04, z, x, 0, 0, w * 1.05);
}

/** Everything set down that somebody might use: found again by the game once the city is up. */
export const PROPS = { benches: [] as { x: number; z: number; yaw: number }[], hydrants: [] as { x: number; z: number }[] };

export function bench(ctx: BuildCtx, x: number, z: number, yaw: number, y0 = 0.14) {
  PROPS.benches.push({ x, z, yaw });
  const f = new Frame(ctx, x, z, yaw);
  for (let i = 0; i < 4; i++) f.box(1.7, 0.045, 0.1, 0, y0 + 0.46, -0.18 + i * 0.125, MAT.wood());
  for (let i = 0; i < 3; i++) f.box(1.7, 0.1, 0.04, 0, y0 + 0.62 + i * 0.14, -0.25 - i * 0.025, MAT.wood());
  for (const s of [-0.76, 0.76]) {
    f.box(0.06, 0.46, 0.06, s, y0 + 0.23, 0.18, MAT.black());
    f.box(0.06, 0.98, 0.06, s, y0 + 0.49, -0.28, MAT.black());
    f.box(0.06, 0.05, 0.5, s, y0 + 0.66, -0.04, MAT.black());
    f.box(0.06, 0.2, 0.06, s, y0 + 0.56, 0.18, MAT.black());
  }
}

/** Crown cut from plate, for bins, gates and mailboxes. Drawn on a gold tile the size it is needed. */
export function crownMat(ctx: BuildCtx) {
  return once("crownplate", () => {
    const mat = new THREE.MeshStandardMaterial({ map: crownTex(), transparent: true, alphaTest: 0.4, roughness: 0.35, metalness: 0.5, emissive: 0xd8a93a, emissiveIntensity: 0.1 });
    ctx.glow.emissive(mat, 0.08, 0.5);
    return mat;
  });
}

/** Slatted iron litter bin with the crown on it. */
export function trashCan(ctx: BuildCtx, x: number, z: number, y0 = 0.14) {
  const iron = std(0x141416, 0.5, 0.45);
  ctx.solid.cyl(0.26, 0.24, 0.86, x, y0 + 0.46, z, std(0x0a0a0b, 0.9), 10);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    ctx.solid.box(0.05, 0.84, 0.022, x + Math.sin(a) * 0.3, y0 + 0.48, z + Math.cos(a) * 0.3, iron, a);
  }
  for (const [y, r] of [
    [0.06, 0.31],
    [0.86, 0.33],
    [0.95, 0.3],
  ] as const)
    ctx.solid.cyl(r, r, 0.07, x, y0 + y, z, iron, 14);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
    ctx.flat.wall(0.32, 0.2, x + Math.sin(yaw) * 0.33, y0 + 0.5, z + Math.cos(yaw) * 0.33, crownMat(ctx), yaw);
}

/** A cord of warm bulbs hung between two points, sagging in the middle. */
export function stringLights(ctx: BuildCtx, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, sag = 0.9, every = 0.95) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(3, Math.round(len / every));
  const bulb = emissiveMat(ctx, 0xffcf8a, 0.8, 3);
  const cord = MAT.black();
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  const at = (t: number) => y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const m = (i + 0.5) / n;
    const dy = at((i + 1) / n) - at(t);
    ctx.solid.add(new THREE.BoxGeometry(0.018, 0.018, Math.hypot(len / n, dy)), cord, x0 + (x1 - x0) * m, (at(t) + at((i + 1) / n)) / 2, z0 + (z1 - z0) * m, yaw, -Math.atan2(dy, len / n));
    if (i) ctx.solid.add(new THREE.OctahedronGeometry(0.062), bulb, x0 + (x1 - x0) * t, at(t) - 0.08, z0 + (z1 - z0) * t);
  }
}

export function hydrant(ctx: BuildCtx, x: number, z: number, y0 = 0.14) {
  PROPS.hydrants.push({ x, z });
  ctx.solid.cyl(0.13, 0.15, 0.62, x, y0 + 0.31, z, std(0xb3261c, 0.6), 8);
  ctx.solid.add(new THREE.SphereGeometry(0.14, 8, 6), std(0xb3261c, 0.6), x, y0 + 0.64, z);
}

/** Green blade street sign on a pole, readable from both streets. */
export function streetSign(ctx: BuildCtx, x: number, z: number, nameX: string, nameZ: string, y0 = 0.14) {
  ctx.solid.cyl(0.04, 0.04, 3.4, x, y0 + 1.7, z, MAT.steel(), 6);
  const a = sign(nameZ.toUpperCase(), "#ffffff", "#0e5a32", { w: 384, h: 72 });
  const b = sign(nameX.toUpperCase(), "#ffffff", "#0e5a32", { w: 384, h: 72 });
  ctx.flat.wall(1.5, 0.28, x, y0 + 3.2, z + 0.02, a, 0);
  ctx.flat.wall(1.5, 0.28, x, y0 + 3.2, z - 0.02, a, Math.PI);
  ctx.flat.wall(1.5, 0.28, x + 0.02, y0 + 2.86, z, b, Math.PI / 2);
  ctx.flat.wall(1.5, 0.28, x - 0.02, y0 + 2.86, z, b, -Math.PI / 2);
}

export function makeCtx(seed: number): BuildCtx {
  return { solid: new Batch(), ground: new Batch(), flat: new Batch(), glow: new Glow(), solids: [], lamps: [], rand: rng(seed) };
}
