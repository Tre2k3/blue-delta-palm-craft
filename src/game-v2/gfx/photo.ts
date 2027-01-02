import * as THREE from "three";
import { lean } from "./tex";

const cache = new Map<string, THREE.CanvasTexture>();
const pending: Promise<void>[] = [];

/**
 * A painted material. It is a flat colour until its picture arrives, so nothing is ever black
 * while the city loads, and the picture is drawn into the same texture so no material has to
 * be rebuilt.
 */
export function photo(
  name: string,
  opts: { size?: number; fill?: string; srgb?: boolean; repeat?: boolean; aniso?: number } = {},
) {
  const key = `${name}:${opts.size ?? 768}`;
  const had = cache.get(key);
  if (had) return had;
  const size = Math.round((opts.size ?? 768) * (lean.on ? 2 / 3 : 1));
  const c = document.createElement("canvas");
  c.width = c.height = 4;
  const g = c.getContext("2d")!;
  g.fillStyle = opts.fill ?? "#777777";
  g.fillRect(0, 0, 4, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = opts.aniso ?? 8;
  const img = new Image();
  pending.push(
    new Promise((done) => {
      img.onload = () => {
        const full = document.createElement("canvas");
        full.width = opts.repeat === false ? img.naturalWidth : size;
        full.height = opts.repeat === false ? img.naturalHeight : size;
        full.getContext("2d")!.drawImage(img, 0, 0, full.width, full.height);
        // The size changed, so the texture on the card has to be made afresh.
        t.dispose();
        t.image = full;
        t.needsUpdate = true;
        done();
      };
      img.onerror = () => done();
    }),
  );
  img.src = `/game-v2/mat/${name}.webp`;
  cache.set(key, t);
  return t;
}

/** The relief that goes with a painted material: which way each grain and joint of it faces. */
export function relief(name: string) {
  return photo(`${name}-n`, { size: lean.on ? 192 : 512, fill: "#8080ff", srgb: false });
}

/** Resolves once every painted material asked for so far has arrived. */
export function photosReady() {
  return Promise.all(pending);
}
