// Exposure differences in separate drawings, measured against each person's own
// standing art. These are sRGB multipliers, not a palette shared across people.
// A direction-specific entry wins over the action (e.g. the back of the neck).
const exposure: Record<string, Record<string, number>> = {
  "male-01": { walk: 1.04, "walk-back-b": 0.96, sit: 0.95, ready: 0.9, drive: 0.96, run: 0.93, shot: 0.93, dunk: 0.87, tag: 0.96, "cheer-front": 0.87, "cheer-back": 0.87, palms: 0.82 },
  "female-01": { walk: 1.03, "walk-b": 0.94, sit: 0.96, tag: 0.95, "cheer-front": 0.91, "cheer-back": 0.89, palms: 0.86 },
  "male-02": { walk: 1.03, "walk-b": 0.9, "sit-front": 0.92, "sit-side": 0.92, ready: 0.89, drive: 0.93, run: 0.89, shot: 0.87, dunk: 0.86, tag: 0.9, "tag-back": 0.94, ride: 0.93, "cheer-front": 0.94, "cheer-back": 0.82, palms: 0.81 },
  "female-02": { "walk-b": 0.94, "walk-back-b": 0.9, sit: 0.9, tag: 0.89, ride: 0.92, "cheer-front": 0.9, "cheer-back": 0.9, palms: 0.81 },
  "male-03": { walk: 1.035, "walk-b": 0.89, "walk-back": 0.93, "walk-back-b": 0.97, "cheer-front": 0.86, "cheer-back": 0.91, sit: 0.94, "sit-back": 0.88, ready: 0.9, drive: 0.85, run: 0.76, "run-back": 0.79, shot: 0.81, "shot-back": 0.79, dunk: 0.73, tag: 0.93, "tag-back": 0.91, ride: 0.95, palms: 0.75 },
  "female-03": { "walk-back": 0.94, "cheer-front": 0.94, "sit-front": 0.88, "sit-side": 0.86, "sit-back": 0.92, ride: 0.89, palms: 0.77 },
  "male-04": { walk: 1.03, "walk-b": 0.75, "walk-back-b": 0.91, "cheer-back": 0.86, "sit-front": 0.85, "sit-side": 0.86, ready: 0.92, drive: 0.91, run: 0.88, "run-back": 0.81, shot: 0.79, dunk: 0.66, tag: 0.9, "tag-back": 0.97, ride: 0.87, "cheer-front": 0.86, palms: 0.67 },
  "female-04": { walk: 1.055, "walk-b": 0.93, tag: 0.89, "tag-back": 1, tennis: 0.88, "cheer-front": 0.91, "cheer-back": 0.88, palms: 0.67 },
};

// Recoloured outfits and bag-carrying variants use the same source drawings.
const original: Record<string, string> = {
  "male-10": "male-01", "male-11": "male-02", "male-12": "male-01",
  "female-10": "female-02", "female-11": "female-03", "female-12": "female-04",
};

export function poseGain(url: string, palms = false): number {
  const match = /^\/game-v2\/characters\/(?:pedestrians|shoppers)\/((?:fe)?male-\d+)-([a-z0-9-]+)\.(?:png|webp)(?:[?#].*)?$/.exec(url);
  if (!match) return 1;
  const [, id, pose] = match;
  const gains = exposure[original[id] ?? id];
  if (!gains) return 1;
  if (pose === "cheer-front" && palms) return gains.palms;
  if (pose.startsWith("walk")) return gains[pose] ?? 1;
  return gains[pose] ?? gains[pose.split("-")[0]] ?? 1;
}

// Feather the warm midtone range of this set. No sharp colour cutout around
// shadows/highlights. Keep neutral clothing, gold, tan fabric and alpha intact.
export function balancePixels(px: Uint8ClampedArray, gain: number, palms = gain) {
  if (gain === 1) return;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    if (!px[i + 3] || r <= 32 || r >= 242 || r - g <= 9 || g - b <= 3) continue;
    const ratio = g / r;
    const hue = (g - b) / (r - b);
    const weight = Math.min(
      1, (r - 32) / 44, (242 - r) / 28, (r - g - 9) / 12, (g - b - 3) / 8,
      (ratio - 0.34) / 0.12, (0.72 - ratio) / 0.065,
      (hue - 0.14) / 0.12, (0.62 - hue) / 0.11,
    );
    if (weight <= 0) continue;
    // In the cheering drawings the raised palms are painted brighter than
    // the face. Blend across the cuffs, above the eyebrows.
    const mix = palms === gain ? 0 : Math.max(0, Math.min(1, (0.14 - i / px.length) / 0.04));
    const factor = 1 + (gain - 1 + (palms - gain) * mix) * weight;
    px[i] = r * factor;
    px[i + 1] = g * factor;
    px[i + 2] = b * factor;
  }
}

// Called once by the texture loader, never from the animation loop. The
// original and its mirrored view may finish in either order.
const balanced = new Map<string, HTMLCanvasElement>();
export function poseImage(url: string, image: HTMLImageElement) {
  const gain = poseGain(url);
  if (gain === 1) return image;
  const cached = balanced.get(url);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return image;
  try {
    ctx.drawImage(image, 0, 0);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    balancePixels(frame.data, gain, poseGain(url, true));
    ctx.putImageData(frame, 0, 0);
    balanced.set(url, canvas);
    return canvas;
  } catch {
    // If canvas readback is unavailable, the original is still a usable texture.
    return image;
  }
}
