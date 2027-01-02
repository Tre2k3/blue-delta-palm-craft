import * as THREE from "three";
import { lean } from "../gfx/tex";
import { poseGain, poseImage } from "./poseTone";

// A crowd's worth of drawings arrives while the city is loading. The ones that need their colours
// balanced are fetched, opened and balanced off to one side: on the page, one after another, they
// held everything else up for a second.
export type Drawing = HTMLImageElement | HTMLCanvasElement | ImageData;
type Done = (drawing: Drawing) => void;
type Made = { url: string; data?: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

const pictures = new THREE.ImageLoader();
const asked = new Map<string, Done[]>();
const ready = new Map<string, Drawing>();
let helper: Worker | null | undefined;

/** On a phone nobody is ever drawn taller than this many pixels, so the picture is not kept bigger. */
const TALL = 560;
/** A picture brought down to what a phone will show of it. `cap` is the most rows worth keeping. */
export function fitted(d: Drawing, cap = lean.tight ? 380 : TALL): Drawing {
  if (!lean.on || d.height <= cap) return d;
  const c = document.createElement("canvas");
  c.height = cap;
  c.width = Math.max(1, Math.round((d.width * cap) / d.height));
  const g = c.getContext("2d");
  if (!g) return d;
  g.imageSmoothingQuality = "high";
  if (d instanceof ImageData) {
    const whole = document.createElement("canvas");
    whole.width = d.width;
    whole.height = d.height;
    const w = whole.getContext("2d");
    if (!w) return d;
    w.putImageData(d, 0, 0);
    g.drawImage(whole, 0, 0, c.width, c.height);
    whole.width = whole.height = 0;
  } else g.drawImage(d, 0, 0, c.width, c.height);
  return c;
}

const onPage = (url: string, done: Done) => void pictures.load(url, (image) => done(fitted(poseImage(url, image))));

function settle(url: string, made: ImageData | null) {
  const line = asked.get(url);
  if (!line) return;
  asked.delete(url);
  const kept = made && fitted(made);
  if (kept) ready.set(url, kept);
  for (const done of line) {
    if (kept) done(kept);
    else onPage(url, done);
  }
}

function hire() {
  if (helper !== undefined) return helper;
  helper = null;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") return null;
  try {
    const w = new Worker(new URL("./tone.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data: m }: MessageEvent<Made>) => settle(m.url, m.data ? new ImageData(m.data, m.width, m.height) : null);
    // It could not start, or fell over: everything it still owed is done on the page.
    w.onerror = () => {
      helper = null;
      for (const url of [...asked.keys()]) settle(url, null);
    };
    helper = w;
  } catch {
    /* done on the page instead */
  }
  return helper;
}

/** Fetches a drawing and hands it over in its own person's colours. */
export function drawing(url: string, done: Done) {
  if (poseGain(url) === 1) return onPage(url, done);
  const had = ready.get(url);
  if (had) return done(had);
  const line = asked.get(url);
  if (line) return void line.push(done);
  const w = hire();
  if (!w) return onPage(url, done);
  asked.set(url, [done]);
  w.postMessage({ url, from: new URL(url, location.href).href });
}
