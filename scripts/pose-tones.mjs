// Re-run with: node scripts/pose-tones.mjs. Offline; Chromium decodes the real art.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright";
import ts from "typescript";

function tone(data, width, height, cell = -1, whole = false) {
  // Use hands and arms as well for bicycles and rear sports poses. Ignore transparent edges, clothes, gold and tan hats.
  const w = cell < 0 ? width : 196, h = cell < 0 ? height : 344;
  const x = cell < 0 ? 0 : (cell % 8) * w;
  const y = cell < 0 ? 0 : Math.floor(cell / 8) * h;
  const hist = new Uint32Array(256);
  let count = 0;
  for (let row = y + Math.floor(h * 0.01); row < y + h * (whole ? 1 : 0.3); row++) {
    for (let col = x; col < x + w; col++) {
      const i = (row * width + col) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (data[i + 3] < 224 || r < 66 || r > 218 || g < 28 || r - g < 16 || g - b < 9) continue;
      const hue = (g - b) / (r - b);
      if (b / r < 0.15 || b / r > 0.67 || g / r < 0.43 || g / r > 0.705 || hue < 0.25 || hue > 0.53) continue;
      hist[r]++;
      count++;
    }
  }
  if (count < 200) return null;
  let sum = 0;
  return hist.findIndex((n) => (sum += n) >= count * 0.75);
}

function checkSet(samples) {
  let checked = 0;
  const skipped = [];
  const issues = [];
  function compare(id, ref, poses, tolerance) {
    const values = poses.filter((v) => v !== null);
    if (ref == null || values.length === 0) {
      skipped.push(id);
      return;
    }
    checked++;
    // Drift in the 75th percentile of red (0–255), not a pixel-perfect match.
    const delta = Math.max(...values.map((value) => Math.abs(value - ref)));
    if (delta > tolerance) issues.push({ id, ref, values, delta });
  }
  for (const [file, scores] of Object.entries(samples)) {
    if (file.startsWith("residents/")) {
      compare(file + ":front", scores[0], scores.slice(4, 8), 12);
      compare(file + ":back", scores[1], scores.slice(8, 12), 12);
      compare(file + ":left", scores[2], scores.slice(12, 20), 12);
      if (scores.length === 28) compare(file + ":right", scores[3], scores.slice(20), 12);
      continue;
    }
    const parts = /^(.*\/(?:fe)?male-\d+)-(walk(?:-back)?(?:-b)?|ready|drive|shot-front|run-front|cheer-front|sit-front|sit-side|tag-front|tag-side|tag-out|(?:cheer|run|shot|dunk)-back|ride-\d+|tennis-\w+)\./.exec(file);
    if (!parts) continue;
    const [, prefix, pose] = parts;
    const base = prefix + (pose.startsWith("walk-back") ? "-back" : "");
    const ref = samples[base + ".png"] ?? samples[base + ".webp"];
    if (!ref) throw new Error("No standing frame for " + file);
    compare(file, ref[0], scores, pose.startsWith("walk") ? 10 : 14);
  }
  return { checked, skipped, issues };
}

const root = "/game-v2/characters/";
const names = ["pedestrians", "shoppers", "residents"].flatMap((dir) =>
  readdirSync("public" + root + dir)
    .filter((file) => /\.(png|webp)$/.test(file) && !(dir === "residents" && /^(fe)?male-/.test(file)))
    .map((file) => dir + "/" + file),
);
const source = readFileSync("src/game-v2/actors/poseTone.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;

const local = "/opt/pw-browsers/chromium";
const browser = await chromium.launch({ headless: true, executablePath: existsSync(local) ? local : undefined });
try {
  const page = await browser.newPage();
  const paths = new Set(names.map((name) => root + name));
  await page.route("http://pose.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    if (path === "/tone.js") return route.fulfill({ contentType: "text/javascript", body: compiled });
    if (!paths.has(path)) return route.abort();
    return route.fulfill({ path: "public" + path });
  });
  await page.goto("http://pose.test/");
  await page.addScriptTag({ content: tone.toString() });
  const samples = await page.evaluate(async ({ names, root }) => {
    const { poseImage, poseGain } = await import("/tone.js");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const samples = {};
    for (const name of names) {
      const url = root + name;
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = canvas.width = img.naturalWidth;
      const h = canvas.height = img.naturalHeight;
      const corrected = poseImage(url, img);
      if (poseGain(url) !== 1 && corrected === img) throw new Error("No correction for " + name);
      if (corrected !== img) {
        ctx.drawImage(img, 0, 0);
        const before = ctx.getImageData(0, 0, w, h).data;
        const after = corrected.getContext("2d").getImageData(0, 0, w, h).data;
        for (let i = 3; i < before.length; i += 4) {
          if (before[i] !== after[i]) throw new Error("Alpha changed: " + name);
        }
        ctx.clearRect(0, 0, w, h);
      }
      ctx.drawImage(corrected, 0, 0);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      samples[name] = name.startsWith("residents/")
        ? Array.from({ length: h === 1376 ? 28 : 20 }, (_, k) => tone(pixels, w, h, k))
        : [tone(pixels, w, h, -1, /-(?:ride-\d+|tennis-\w+|(?:cheer|run|shot|dunk)-back)\./.test(name))];
    }
    return samples;
  }, { names, root });
  const { checked, skipped, issues } = checkSet(samples);
  console.log({ checked, skipped, issues });
  if (checked < 380 || issues.length) throw new Error("Review sprite tone consistency");
} finally {
  await browser.close();
}
