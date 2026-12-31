import * as THREE from "three";
import { drawing } from "./toned";
import { cityUp, later } from "../core/later";
import { lean } from "../gfx/tex";
import { wrapAngle } from "../core/util";
import { GROUND_EPSILON, standHeight } from "../world/ground";

export type View = "front" | "back" | "left" | "right";

export type CardArt = {
  front: string;
  back?: string;
  left?: string;
  right?: string;
  /** Stride frames per view. Shown in a loop while the character moves. */
  walk?: Partial<Record<View, string[]>>;
  /** A whole walk, drawn: two steps, played straight through. Used in place of `walk` where there is one. */
  cycle?: Partial<Record<View, string[]>>;
  /** On a bike: one turn of the pedals, starting with the near foot (his left, from behind) at the top. */
  ride?: Partial<Record<View, string[]>>;
  /** One-off poses by name: shoot, ready. A pose can have its own drawing for each side it is seen from. */
  poses?: Record<string, string | Partial<Record<View, string>>>;
  /** How tall a drawing stands next to the standing one, by file: arms up is taller, a crouch is shorter. */
  scale?: Record<string, number>;
  /** Their face for a talk card, where the standing drawing is part of a sheet. */
  portrait?: string;
  /** Fetched the first time they are near enough to be seen, not when the city is built. */
  lazy?: boolean;
};

const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();

/** Cutout texture. No mipmaps: averaging alpha at the edge of hair punches holes through it. */
export function cutout(src: string) {
  let t = cache.get(src);
  if (!t && src.startsWith("tint:")) {
    t = tinted(src);
    cache.set(src, t);
    return t;
  }
  if (!t && src.startsWith("cell:")) {
    t = cell(src);
    cache.set(src, t);
    return t;
  }
  if (!t && src.startsWith("flip:")) {
    // The same drawing facing the other way.
    const flipped = new THREE.Texture();
    flipped.colorSpace = THREE.SRGBColorSpace;
    flipped.generateMipmaps = false;
    flipped.minFilter = THREE.LinearFilter;
    flipped.magFilter = THREE.LinearFilter;
    flipped.repeat.x = -1;
    flipped.offset.x = 1;
    drawing(src.slice(5), (made) => {
      flipped.image = made;
      flipped.needsUpdate = true;
    });
    cache.set(src, flipped);
    return flipped;
  }
  if (!t) {
    const drawn = (t = new THREE.Texture());
    drawing(src, (made) => {
      drawn.image = made;
      drawn.needsUpdate = true;
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    cache.set(src, t);
  }
  return t;
}

const spans = new Map<string, [number, number]>();
let strip: CanvasRenderingContext2D | null = null;
/** Where the two legs of a drawing are, `at` of the way up it: across it from the middle, as parts of its width. */
function legsOf(src: string, t: THREE.Texture | null, at: number): [number, number] {
  const known = spans.get(src);
  if (known) return known;
  const img = t?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  const guess: [number, number] = [-0.13, 0.13];
  // Not here yet, or only the blank that stands in for it.
  if (!t || !img?.width || "data" in img) return guess;
  const N = 128;
  if (!strip) {
    const c = document.createElement("canvas");
    c.width = N;
    c.height = 1;
    strip = c.getContext("2d", { willReadFrequently: true });
  }
  if (!strip) return guess;
  const flip = t.repeat.x < 0;
  const w = Math.abs(t.repeat.x) * img.width;
  const x = (flip ? t.offset.x + t.repeat.x : t.offset.x) * img.width;
  const y = (1 - t.offset.y - t.repeat.y * at) * img.height;
  strip.clearRect(0, 0, N, 1);
  strip.drawImage(img, x, y, w, 1, 0, 0, N, 1);
  const px = strip.getImageData(0, 0, N, 1).data;
  const runs: [number, number][] = [];
  for (let i = 0, from = -1; i <= N; i++) {
    const on = i < N && px[i * 4 + 3]! > 110;
    if (on && from < 0) from = i;
    if (!on && from >= 0) {
      if (i - from > 5) runs.push([from, i]);
      from = -1;
    }
  }
  runs.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  let two: number[] = [0.5 + guess[0], 0.5 + guess[1]];
  if (runs.length > 1) two = runs.slice(0, 2).map(([a, b]) => (a + b) / 2 / N);
  // Together: half the width each.
  else if (runs[0]) two = [0.27, 0.73].map((k) => (runs[0]![0] + (runs[0]![1] - runs[0]![0]) * k) / N);
  const out = two.map((u) => (flip ? 0.5 - u : u - 0.5)).sort((a, b) => a - b) as [number, number];
  spans.set(src, out);
  return out;
}

/** How a sheet of one person's drawings is laid out: see scripts/art/residents.py. */
export const SHEET = { across: 8, aspect: 196 / 344, tall: 344 / 330 };
const sheets = new Map<string, THREE.Texture>();
const waiting = new Map<string, THREE.Texture[]>();

/**
 * `cell:<column>,<row>,<rows>[-]:<url>`: one drawing off a sheet, turned round if there is a
 * minus. Every cell of a sheet shares the one picture, so it goes to the graphics card once.
 */
function cell(key: string) {
  const [, at, url] = key.split(":") as [string, string, string];
  const flip = at.endsWith("-");
  const [col, row, rows] = at.replace("-", "").split(",").map(Number) as [number, number, number];
  const t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.repeat.set((flip ? -1 : 1) / SHEET.across, 1 / rows);
  t.offset.set((col + (flip ? 1 : 0)) / SHEET.across, 1 - (row + 1) / rows);
  t.userData.aspect = SHEET.aspect;
  const share = (base: THREE.Texture) => {
    t.source = base.source;
    t.version++;
  };
  const base = sheets.get(url);
  if (base) share(base);
  else if (waiting.has(url)) waiting.get(url)!.push(t);
  else {
    const line = [t];
    waiting.set(url, line);
    loader.load(
      lean.on ? url.replace("/residents/", "/residents/small/") : url,
      (sheet) => {
        sheets.set(url, sheet);
        waiting.delete(url);
        for (const c of line) {
          c.source = sheet.source;
          c.version++;
        }
      },
      undefined,
      // Lost on the way: the next one to ask tries again.
      () => {
        waiting.delete(url);
        for (const [k, v] of cache) if (line.includes(v)) cache.delete(k);
      },
    );
  }
  return t;
}

/**
 * `tint:#rrggbb:<url>`: the drawing at the url with everything green repainted in the given
 * colour, shading kept. Used to give each fit a back view from the one back drawing there is.
 */
function tinted(key: string) {
  const hex = key.slice(5, 12);
  const url = key.slice(13);
  const blank = document.createElement("canvas");
  blank.width = blank.height = 2;
  const t: THREE.Texture = new THREE.CanvasTexture(blank);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  const tr = parseInt(hex.slice(1, 3), 16);
  const tg = parseInt(hex.slice(3, 5), 16);
  const tb = parseInt(hex.slice(5, 7), 16);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i]!;
      const gr = px[i + 1]!;
      const b = px[i + 2]!;
      if (gr > 46 && gr > r * 1.22 && gr > b * 1.22) {
        const k = 0.42 + (gr / 255) * 0.95;
        px[i] = Math.min(255, tr * k);
        px[i + 1] = Math.min(255, tg * k);
        px[i + 2] = Math.min(255, tb * k);
      }
    }
    g.putImageData(d, 0, 0);
    t.dispose();
    t.image = c;
    t.needsUpdate = true;
  };
  img.src = url;
  return t;
}

const unit = new THREE.PlaneGeometry(1, 1);
unit.translate(0, 0.5, 0);
const blob = new THREE.CircleGeometry(0.5, 18);
blob.rotateX(-Math.PI / 2);
const blobMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
});
const _world = new THREE.Vector3();

/**
 * A person: one upright card that turns to the camera and picks the drawing that matches
 * where they are heading. Origin is the soles. Walking adds a step bounce and a lean so a
 * single drawing still reads as a walk.
 */
const GLIDE_SIDE = [2, 2, 1, 7, 7, 7, 7, 1, 2, 2];
const GLIDE_ON = [2, 1, 0, 0, 7, 6, 5, 4, 4, 3];

export class Card {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  private shadow: THREE.Mesh;
  /** World heading, radians. 0 faces +Z. */
  heading = 0;
  /** Ground speed in m/s; drives the stride. */
  speed = 0;
  /** Extra lift above the ground (jumps, trampolines). */
  lift = 0;
  /** Give in the body: above 0 squashed by a landing, below 0 stretched by a leap. */
  squash = 0;
  /** Off the ground: the legs hold the stride they left in. */
  airborne = false;
  pose: string | null = null;
  /** On a bike: how far round the left pedal is from the top, radians. Null off it. */
  pedal: number | null = null;
  /** Lean of the whole drawing about the soles, radians, as the lens sees it: on a swing, down a slide. */
  tilt = 0;
  /** On skates: how far through a stroke, in turns. The legs go out and in, and nothing bounces. */
  glide: number | null = null;
  /** Seconds into a song playing nearby, or -1. Standing still, the character bops to it. */
  groove = -1;
  visible = true;
  /**
   * How much of the drawing, in metres up from the soles, is out of sight: below the water, in
   * a tube, down in a car. 0 shows all of them. Nothing below the line is drawn.
   */
  sink = 0;
  /**
   * Shown side-on whichever way the lens looks: for a seated drawing made only from the side, so
   * someone sat in a tube still reads as sat down from behind.
   */
  side = false;
  private flank: View = "left";
  private clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private phase = 0;
  private art: CardArt;
  private current = "";
  private idle: number;

  constructor(
    art: CardArt,
    public height: number,
  ) {
    this.art = art;
    this.mat = new THREE.MeshBasicMaterial({
      map: art.lazy ? null : cutout(art.front),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(unit, this.mat);
    this.mesh.castShadow = true;
    this.mesh.renderOrder = 3;
    this.shadow = new THREE.Mesh(blob, blobMat);
    this.shadow.scale.set(height * 0.5, 1, height * 0.32);
    this.shadow.renderOrder = 1;
    this.group.add(this.shadow, this.mesh);
    this.idle = Math.random() * 10;
    // Somebody brought on once the city is up is there to play: all their moves, now.
    if (!art.lazy) this.preload(lean.on || !cityUp());
  }

  /** Been near enough to talk to. */
  private met = false;

  setArt(art: CardArt) {
    this.art = art;
    this.current = "";
    this.preload();
  }

  /**
   * Fetches every drawing they have. For somebody just stood in the city it is only how they
   * stand that is wanted straight away; how they move can follow once the city is up. A phone
   * has no room for all of it, and fetches each move the first time it is made.
   */
  preload(calm = false, talkOnly = false) {
    const a = this.art;
    if (talkOnly) {
      const talk = a.poses?.talk;
      for (const src of typeof talk === "string" ? [talk] : Object.values(talk ?? {})) if (src) cutout(src);
      return;
    }
    if (calm) {
      const rest = [a.back, a.left, a.right, ...(lean.on ? [] : [...Object.values(a.cycle ?? a.walk ?? {}).flat(), ...Object.values(a.poses ?? {}).flatMap((p) => (typeof p === "string" ? [p] : Object.values(p)))])];
      for (const src of rest) if (src) later(() => cutout(src));
      return;
    }
    const poses = Object.values(a.poses ?? {}).flatMap((p) =>
      typeof p === "string" ? [p] : Object.values(p),
    );
    for (const src of [
      a.front,
      a.back,
      a.left,
      a.right,
      ...Object.values(a.cycle ?? a.walk ?? {}).flat(),
      ...poses,
    ])
      if (src) cutout(src);
  }

  /** Fetches the riding drawings, so the first turn of the pedals is not a blank. */
  readyRide() {
    for (const src of Object.values(this.art.ride ?? {}).flat()) cutout(src);
  }

  /** The drawing of them from in front: what a talk card shows of them. */
  get face() {
    return this.art.portrait ?? this.art.front;
  }

  /** Which way the drawing is turned to face the lens. */
  get facing() {
    return this.mesh.rotation.y + this.group.rotation.y;
  }

  /** Is there anything of them to see? */
  get drawn() {
    return this.group.visible && this.mesh.visible;
  }

  /** Where the legs of the drawing showing are, in metres to the right of its middle as the lens sees it. */
  legs(at: number): [number, number] {
    const [a, b] = legsOf(this.current, this.mat.map, at);
    return [a * this.mesh.scale.x, b * this.mesh.scale.x];
  }

  /** How tall a pose's drawing stands, in metres. */
  heightOf(pose: string) {
    const p = this.art.poses?.[pose];
    const src =
      typeof p === "string" ? p : p ? (p.front ?? p.left ?? p.back ?? p.right) : undefined;
    return this.height * (src ? (this.art.scale?.[src] ?? 1) : 1);
  }

  /** Is there a drawing for this pose? */
  has(pose: string) {
    return !!this.art.poses?.[pose];
  }

  place(x: number, z: number) {
    this.group.position.x = x;
    this.group.position.z = z;
  }

  /** Call every frame after moving. `plant` false skips the ground lookup for rooms with a flat floor. */
  update(dt: number, camera: THREE.Vector3, tint: THREE.Color, floorY: number | null = null) {
    const g = this.group;
    g.visible = this.visible;
    if (!this.visible) return;
    const ground = floorY ?? standHeight(g.position.x, g.position.z) + GROUND_EPSILON;
    g.position.y = ground;
    g.getWorldPosition(_world);
    const toCam = Math.atan2(camera.x - _world.x, camera.z - _world.z);
    const rel = wrapAngle(toCam - this.heading);
    const abs = Math.abs(rel);
    // Close enough to be spoken to: have the rest of their drawings in before they are wanted.
    if (!this.met && Math.abs(camera.x - _world.x) + Math.abs(camera.z - _world.z) < 24) {
      this.met = true;
      if (!this.art.lazy) this.preload(false, lean.on);
    }
    // The side the camera is on. A pose can have a drawing for a side the standing art has none for.
    let seen: View = !this.art.back
      ? "front"
      : abs < 0.8
        ? "front"
        : abs > 2.3
          ? "back"
          : rel > 0
            ? "left"
            : "right";
    if (this.side) {
      // Square behind or in front there is no telling which side: keep the one already showing.
      if (abs > 0.3 && abs < Math.PI - 0.3) this.flank = rel > 0 ? "left" : "right";
      seen = this.flank;
    }
    let view = seen;
    // No side drawing: whichever of front and back is nearer the truth.
    if ((view === "left" || view === "right") && !this.art[view])
      view = this.art.back && abs > Math.PI / 2 ? "back" : "front";
    if (view !== "front" && !this.art[view]) view = "front";

    const moving = this.speed > 0.35;
    // A step every 0.82 m, and never more than a runner's legs can manage.
    if (moving && !this.airborne) this.phase += Math.min(this.speed / 0.95, 5.2) * dt;
    this.idle += dt;
    let src = this.art[view] ?? this.art.front;
    const strides = this.art.walk?.[view];
    const cycle = this.art.cycle?.[view];
    const ride = this.pedal === null ? undefined : (this.art.ride?.[seen] ?? this.art.ride?.[view] ?? this.art.ride?.left);
    const pose = this.pose ? this.art.poses?.[this.pose] : undefined;
    // A pose drawn for some sides only is not shown from the others.
    const posed =
      typeof pose === "string"
        ? pose
        : pose
          ? (pose[seen] ??
            (seen === "left" || seen === "right"
              ? pose[abs > Math.PI / 2 ? "back" : "front"]
              : undefined))
          : undefined;
    if (ride?.length) {
      // The foot nearer the lens is his left from the left and from behind, his right otherwise.
      const near = seen === "right" || seen === "front" ? Math.PI : 0;
      const n = Math.round(((this.pedal! + near) / (Math.PI * 2)) * ride.length);
      src = ride[((n % ride.length) + ride.length) % ride.length]!;
    } else if (posed) src = posed;
    else if (this.glide !== null && cycle?.length === 8) {
      // Out and back in again. From the side only the drawings with both feet down will do.
      const u = this.glide - Math.floor(this.glide);
      const list = view === "left" || view === "right" ? GLIDE_SIDE : GLIDE_ON;
      src = cycle[list[Math.floor(u * list.length)]!]!;
    } else if ((moving || this.airborne) && cycle?.length) {
      const n = this.airborne ? 0 : Math.floor((this.phase / 2) * cycle.length + 0.5);
      src = cycle[n % cycle.length]!;
    }
    else if ((moving || this.airborne) && strides?.length) {
      // Alternate the standing drawing with each stride frame: stand, step, stand, step.
      const slot = this.airborne ? 1 : Math.floor(this.phase * 2) % (strides.length * 2);
      if (slot % 2 === 1) src = strides[(slot - 1) / 2]!;
    }
    // A frame still on its way: hold the last one rather than blink.
    const ready = (cutout(src).image as { width?: number } | null)?.width;
    if (src !== this.current && !ready && this.current) src = this.current;
    if (src !== this.current) {
      this.current = src;
      this.mat.map = cutout(src);
      this.mat.needsUpdate = true;
    }
    const img = this.mat.map?.image as { width?: number; height?: number } | undefined;
    // Nothing to draw yet: nobody there, rather than a black card.
    this.mesh.visible = !!img?.width;
    const aspect = (this.mat.map?.userData.aspect as number | undefined) ?? (img?.width && img?.height ? img.width / img.height : 0.4);
    const step = moving && !ride && !this.airborne && this.glide === null ? Math.abs(Math.sin(this.phase * Math.PI)) : 0;
    const breathe = moving || ride ? 0 : Math.sin(this.idle * 1.6) * 0.006;
    // About 95 beats a minute: dip on the beat, sway across two.
    const bop =
      !moving && this.groove >= 0
        ? Math.pow(Math.abs(Math.sin(this.groove * Math.PI * 1.58)), 1.6)
        : 0;
    const sway =
      bop > 0 || (!moving && this.groove >= 0) ? Math.sin(this.groove * Math.PI * 1.58) * 0.05 : 0;
    const h =
      this.height * (this.art.scale?.[src] ?? 1) * (1 + breathe - step * 0.012 - bop * 0.035);
    this.mesh.scale.set(h * aspect * (1 + this.squash * 0.7), h * (1 - this.squash), 1);
    this.mesh.position.y = this.lift + step * (cycle ? 0.012 : 0.055);
    this.mesh.rotation.set(
      0,
      toCam - g.rotation.y,
      (ride ? 0 : moving && !this.airborne && this.glide === null ? Math.sin(this.phase * Math.PI) * (cycle ? 0.014 : 0.035) : Math.sin(this.idle * 1.3) * 0.008 + sway) +
        this.tilt,
    );
    // Pull the card a touch toward the lens so a curb never clips the shoes.
    this.mesh.position.x = Math.sin(toCam) * 0.1;
    this.mesh.position.z = Math.cos(toCam) * 0.1;
    this.mat.color.copy(tint);
    // In a tube, a seat or the water: everything below the line goes, and so does the shadow.
    const sunk = this.sink > 0;
    if (sunk) this.clip.constant = -(_world.y + this.lift + this.sink);
    if (sunk !== !!this.mat.clippingPlanes?.length) {
      this.mat.clippingPlanes = sunk ? [this.clip] : [];
      this.mat.needsUpdate = true;
    }
    // Only the ankles gone, on skates: still stood on the floor, so still a shadow.
    this.shadow.visible = !sunk || this.glide !== null;
    const s = 1 - Math.min(0.6, Math.max(0, this.lift) * 0.25);
    this.shadow.scale.set(this.height * 0.5 * s, 1, this.height * 0.32 * s);
    this.shadow.position.y = 0.02;
  }

  dispose() {
    this.mat.dispose();
  }
}
