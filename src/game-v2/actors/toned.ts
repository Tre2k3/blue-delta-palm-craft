import * as THREE from "three";
import { poseGain, poseImage } from "./poseTone";

// A crowd's worth of drawings arrives while the city is loading. The ones that need their colours
// balanced are fetched, opened and balanced off to one side: on the page, one after another, they
// held everything else up for a second.
export type Drawing = HTMLImageElement | HTMLCanvasElement | ImageData;
type Done = (drawing: Drawing) => void;
type Made = { url: string; data?: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

const pictures = new THREE.ImageLoader();
const asked = new Map<string, Done[]>();
const ready = new Map<string, ImageData>();
let helper: Worker | null | undefined;

const onPage = (url: string, done: Done) => void pictures.load(url, (image) => done(poseImage(url, image)));

function settle(url: string, made: ImageData | null) {
  const line = asked.get(url);
  if (!line) return;
  asked.delete(url);
  if (made) ready.set(url, made);
  for (const done of line) {
    if (made) done(made);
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
