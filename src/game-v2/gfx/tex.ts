import * as THREE from "three";
import { rng } from "../core/util";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function canvas(w: number, h: number, draw: Draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g, w, h);
  return c;
}

/** On a phone the big painted fronts are kept at half size: a tab there has little memory to spend. */
export const lean = { on: false, /** The page was shut down for using too much last time: smaller still. */ tight: false };

/** Drawn as if it were `w` by `h`, on a canvas half that each way. */
function half(w: number, h: number, draw: Draw) {
  const c = document.createElement("canvas");
  const part = lean.tight ? 0.34 : 0.5;
  c.width = Math.ceil(w * part);
  c.height = Math.ceil(h * part);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.scale(c.width / w, c.height / h);
  // The glow round neon is measured on the canvas itself, whatever the scale.
  const blur = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "shadowBlur");
  if (blur?.set && blur.get) Object.defineProperty(g, "shadowBlur", { configurable: true, get: () => (blur.get!.call(g) as number) / part, set: (v: number) => blur.set!.call(g, v * part) });
  draw(g, w, h);
  return c;
}

function trim(...all: THREE.CanvasTexture[]) {
  if (!lean.on) return;
  for (const t of all) {
    if (t.userData.small) continue;
    const from = t.image as HTMLCanvasElement;
    t.image = canvas(from.width / 2, from.height / 2, (g, w, h) => {
      g.imageSmoothingQuality = "high";
      g.drawImage(from, 0, 0, w, h);
    });
    // The full-size one goes back now, not whenever the browser gets to it: a phone counts both.
    from.width = from.height = 0;
  }
}

export function tex(w: number, h: number, draw: Draw, opts: { repeat?: boolean; srgb?: boolean; aniso?: number } = {}) {
  // A phone's browser will only give a page so much to paint on, and past that it hands over
  // nothing at all: there, anything of a size is painted at half of it.
  const small = lean.on && w * h >= 128 * 128;
  const t = new THREE.CanvasTexture(small ? half(w, h, draw) : canvas(w, h, draw));
  t.userData.small = small;
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat !== false) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = opts.aniso ?? 4;
  return t;
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number, lo: number, hi: number, alpha: number, size = 2) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const v = Math.round(lo + (hi - lo) * r());
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    g.fillRect(r() * w, r() * h, 1 + r() * size, 1 + r() * size);
  }
}

/** Asphalt, 8 m tile. Kept dark so wet reflections and neon read on it. */
export function asphaltTex() {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = "#26272a";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, 11, 9000, 20, 70, 0.5);
    speckle(g, w, h, 12, 500, 90, 130, 0.35, 1);
    const r = rng(5);
    g.strokeStyle = "rgba(10,10,12,0.5)";
    g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      let x = r() * w;
      let y = r() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 90;
        y += (r() - 0.5) * 90;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const grd = g.createRadialGradient(r() * w, r() * h, 4, r() * w, r() * h, 120);
      grd.addColorStop(0, "rgba(12,12,14,0.35)");
      grd.addColorStop(1, "rgba(12,12,14,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }
  });
}

/** Patchy roughness so the street reads as rain-wet in puddles, damp elsewhere. */
export function wetRoughTex(seed = 3) {
  return tex(
    256,
    256,
    (g, w, h) => {
      // An even wet sheen with soft variation. Hard-edged puddles read as spots at a low sun.
      g.fillStyle = "rgb(0,200,0)";
      g.fillRect(0, 0, w, h);
      const r = rng(seed);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(0,${150 + Math.floor(r() * 90)},0,0.5)`;
        g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
      }
      for (let i = 0; i < 22; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 26 + r() * 60;
        const grd = g.createRadialGradient(x, y, 2, x, y, rad);
        grd.addColorStop(0, "rgba(0,110,0,0.5)");
        grd.addColorStop(0.5, "rgba(0,130,0,0.3)");
        grd.addColorStop(1, "rgba(0,200,0,0)");
        g.fillStyle = grd;
        for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
          g.beginPath();
          g.ellipse(x + ox, y + oy, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      }
    },
    { srgb: false },
  );
}

/** Sidewalk slab, 3.5 m tile: broomed concrete, scored joints, gum and leaf stains. */
export function sidewalkTex() {
  return tex(512, 512, (g, w, h) => {
    const r = rng(21);
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        const v = 146 + Math.floor(r() * 18);
        g.fillStyle = `rgb(${v},${v - 5},${v - 13})`;
        g.fillRect((x * w) / 2, (y * h) / 2, w / 2, h / 2);
        g.globalAlpha = 0.1;
        for (let i = 0; i < 90; i++) {
          g.fillStyle = r() > 0.5 ? "#ffffff" : "#5a544c";
          g.fillRect((x * w) / 2, (y * h) / 2 + r() * (h / 2), w / 2, 1);
        }
        g.globalAlpha = 1;
      }
    speckle(g, w, h, 21, 12000, 96, 190, 0.2, 1.4);
    for (let i = 0; i < 12; i++) {
      const x = r() * w;
      const y = r() * h;
      const rad = 14 + r() * 46;
      const grd = g.createRadialGradient(x, y, 1, x, y, rad);
      grd.addColorStop(0, "rgba(70,60,48,0.2)");
      grd.addColorStop(1, "rgba(70,60,48,0)");
      g.fillStyle = grd;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = "rgba(40,38,36,0.4)";
      g.beginPath();
      g.arc(r() * w, r() * h, 1.5 + r() * 2, 0, 7);
      g.fill();
    }
    for (const at of [0, w / 2]) {
      g.fillStyle = "rgba(38,35,32,0.82)";
      g.fillRect(at - 2, 0, 4, h);
      g.fillRect(0, at - 2, w, 4);
      g.fillStyle = "rgba(255,250,240,0.26)";
      g.fillRect(at + 2, 0, 2, h);
      g.fillRect(0, at + 2, w, 2);
    }
  });
}

/** Big polished slabs of grey granite, laid in a running bond, for the plaza in the concept art. */
export function plazaTex() {
  return tex(1024, 1024, (g, w, h) => {
    const r = rng(77);
    const rows = 4;
    const cols = 3;
    const sh = h / rows;
    const sw = w / cols;
    for (let y = 0; y < rows; y++) {
      const off = y % 2 ? sw / 2 : 0;
      for (let x = -1; x <= cols; x++) {
        // The slab that runs off one edge is the one that comes in at the other.
        const id = ((x + cols) % cols) + y * 7;
        const k = rng(id + 5);
        const v = 62 + Math.floor(k() * 24);
        g.fillStyle = `rgb(${v},${v},${v + 5})`;
        g.fillRect(x * sw + off, y * sh, sw, sh);
        g.fillStyle = "rgba(255,255,255,0.1)";
        g.fillRect(x * sw + off + 3, y * sh + 3, sw - 6, 2);
        g.fillRect(x * sw + off + 3, y * sh + 3, 2, sh - 6);
        g.fillStyle = "rgba(12,12,16,0.92)";
        g.fillRect(x * sw + off - 2.5, y * sh, 5, sh);
      }
      g.fillStyle = "rgba(12,12,16,0.92)";
      g.fillRect(0, y * sh - 2.5, w, 5);
    }
    speckle(g, w, h, 31, 26000, 26, 150, 0.2, 1.3);
    g.globalAlpha = 0.09;
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = r() > 0.5 ? "#c8ccd8" : "#101014";
      g.lineWidth = 1 + r() * 2;
      g.beginPath();
      let x = r() * w;
      let y = r() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 7; k++) {
        x += (r() - 0.4) * 90;
        y += (r() - 0.5) * 70;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

export function grassTex() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = "#2f5a2a";
    g.fillRect(0, 0, w, h);
    const r = rng(41);
    for (let i = 0; i < 5200; i++) {
      const v = r();
      g.fillStyle = v > 0.6 ? "rgba(74,128,58,0.55)" : v > 0.25 ? "rgba(30,74,34,0.55)" : "rgba(96,140,62,0.4)";
      g.fillRect(r() * w, r() * h, 1.5, 2 + r() * 3);
    }
  });
}

export function brickTex(base: string, mortar: string, seed = 1) {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, w, h);
    const r = rng(seed);
    const bh = 16;
    const bw = 32;
    const c = new THREE.Color(base);
    for (let y = 0; y < h / bh; y++) {
      for (let x = -1; x < w / bw + 1; x++) {
        const k = 0.78 + r() * 0.4;
        g.fillStyle = `rgb(${Math.round(c.r * 255 * k)},${Math.round(c.g * 255 * k)},${Math.round(c.b * 255 * k)})`;
        g.fillRect(x * bw + (y % 2 ? bw / 2 : 0) + 1, y * bh + 1, bw - 2, bh - 2);
      }
    }
    speckle(g, w, h, seed + 9, 2500, 0, 60, 0.18);
  });
}

export type FacadeStyle = {
  /** Wall colour between windows. */
  wall: string;
  /** Second wall tone for piers and spandrels. */
  trim: string;
  /** Glass colour by day. */
  glass: string;
  /** Lit window colours at night. */
  lit: string[];
  /** Bays across and floors up in one tile. */
  bays: number;
  floors: number;
  /** Window size as a fraction of its cell. */
  winW: number;
  winH: number;
  /** Share of windows lit after dark. */
  litShare: number;
  brick?: boolean;
  arched?: boolean;
  /** Curtain-wall towers: glass fills the cell, thin mullions. */
  curtain?: boolean;
};

/**
 * One facade tile and its night light map. The tile repeats across a wall, so a handful of
 * windows are lit in a pattern that does not read as a grid. Windows sit back in the wall:
 * a shadow under each head, a lit sill, a sash, blinds or a curtain, and the sky in the glass.
 */
export function facadeTex(style: FacadeStyle, seed: number) {
  const W = style.brick ? 768 : 640;
  const H = W;
  const r = rng(seed);
  const lit: boolean[] = [];
  const tint: string[] = [];
  const dress: number[] = [];
  for (let i = 0; i < style.bays * style.floors; i++) {
    lit.push(r() < style.litShare);
    tint.push(style.lit[Math.floor(r() * style.lit.length)] ?? "#ffd9a0");
    dress.push(r());
  }
  const cw = W / style.bays;
  const ch = H / style.floors;
  const cell = (fn: (x: number, y: number, w: number, h: number, i: number) => void) => {
    for (let f = 0; f < style.floors; f++) {
      for (let b = 0; b < style.bays; b++) {
        const ww = cw * style.winW;
        const wh = ch * style.winH;
        fn(b * cw + (cw - ww) / 2, f * ch + (ch - wh) * 0.42, ww, wh, f * style.bays + b);
      }
    }
  };
  const shape = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    g.beginPath();
    if (style.arched) {
      g.moveTo(x, y + h);
      g.lineTo(x, y + w * 0.3);
      g.quadraticCurveTo(x + w / 2, y - w * 0.16, x + w, y + w * 0.3);
      g.lineTo(x + w, y + h);
      g.closePath();
    } else g.rect(x, y, w, h);
  };
  const wall = new THREE.Color(style.wall).convertLinearToSRGB();
  const map = tex(
    W,
    H,
    (g) => {
      if (style.brick) {
        // Courses about eight centimetres high, every brick its own shade.
        const bh = 6;
        const bw = 15;
        g.fillStyle = `rgb(${wall.r * 118 + 34},${wall.g * 118 + 32},${wall.b * 118 + 30})`;
        g.fillRect(0, 0, W, H);
        const b = rng(seed + 3);
        for (let y = 0; y * bh < H; y++)
          for (let x = -1; x * bw < W; x++) {
            const k = 0.74 + b() * 0.42 + (b() > 0.94 ? -0.24 : 0);
            g.fillStyle = `rgb(${wall.r * 255 * k},${wall.g * 255 * k * (0.96 + b() * 0.08)},${wall.b * 255 * k})`;
            g.fillRect(x * bw + (y % 2 ? bw / 2 : 0), y * bh, bw - 1, bh - 1);
          }
      } else {
        g.fillStyle = style.wall;
        g.fillRect(0, 0, W, H);
        speckle(g, W, H, seed, 5200, 0, 255, 0.04, 3);
        if (!style.curtain) {
          // Panel joints.
          g.fillStyle = "rgba(0,0,0,0.2)";
          for (let b = 0; b < style.bays; b++) g.fillRect(b * cw + cw / 2 - 0.5, 0, 1.5, H);
          for (let f = 0; f < style.floors; f++) g.fillRect(0, f * ch + ch * 0.9, W, 1.5);
        }
      }
      if (style.curtain) {
        g.fillStyle = style.trim;
        for (let f = 0; f <= style.floors; f++) g.fillRect(0, f * ch - 3, W, 5);
      } else {
        // A stone band at each floor, casting its own shadow.
        for (let f = 0; f <= style.floors; f++) {
          const y = f * ch;
          g.fillStyle = "rgba(0,0,0,0.34)";
          g.fillRect(0, y + 4, W, 7);
          g.fillStyle = style.trim;
          g.fillRect(0, y - 5, W, 9);
          g.fillStyle = "rgba(255,255,255,0.28)";
          g.fillRect(0, y - 5, W, 2);
        }
        if (!style.brick) {
          g.fillStyle = style.trim;
          for (let b = 0; b <= style.bays; b++) g.fillRect(b * cw - 4, 0, 8, H);
          g.fillStyle = "rgba(0,0,0,0.25)";
          for (let b = 0; b <= style.bays; b++) g.fillRect(b * cw + 4, 0, 3, H);
        } else {
          // Rain has run down from the bands for eighty years.
          for (let i = 0; i < 26; i++) {
            const x = r() * W;
            const y = Math.floor(r() * style.floors) * ch + 4;
            const grd = g.createLinearGradient(0, y, 0, y + ch * 0.55);
            grd.addColorStop(0, "rgba(14,10,8,0.32)");
            grd.addColorStop(1, "rgba(14,10,8,0)");
            g.fillStyle = grd;
            g.fillRect(x, y, 5 + r() * 16, ch * 0.55);
          }
        }
      }
      const glass = new THREE.Color(style.glass).convertLinearToSRGB();
      cell((x, y, w, h, i) => {
        const d = dress[i]!;
        if (!style.curtain) {
          // Surround, then the hole in the wall.
          g.fillStyle = style.trim;
          if (style.arched) {
            shape(g, x - 7, y - 9, w + 14, h + 9);
            g.fill();
            g.fillStyle = "rgba(0,0,0,0.3)";
            g.fillRect(x + w / 2 - 5, y - w * 0.02 - 12, 10, 12);
            g.fillStyle = style.trim;
            g.fillRect(x + w / 2 - 4, y - w * 0.02 - 13, 8, 12);
          } else g.fillRect(x - 6, y - 12, w + 12, 12);
          g.fillStyle = "rgba(0,0,0,0.85)";
          shape(g, x - 2, y - 2, w + 4, h + 4);
          g.fill();
        }
        g.save();
        shape(g, x, y, w, h);
        g.clip();
        // Sky in the glass: bright high, the street's dark low, a slant of light across it.
        const grd = g.createLinearGradient(x, y, x + w * 0.4, y + h);
        const mix = (k: number, add: number) =>
          `rgb(${Math.min(255, glass.r * 255 * k + add * 0.8)},${Math.min(255, glass.g * 255 * k + add)},${Math.min(255, glass.b * 255 * k + add * 1.25)})`;
        grd.addColorStop(0, mix(1.5, 34));
        grd.addColorStop(0.46, mix(1.05, 12));
        grd.addColorStop(0.5, mix(0.8, 4));
        grd.addColorStop(1, mix(0.55, 0));
        g.fillStyle = grd;
        g.fillRect(x, y, w, h);
        g.fillStyle = `rgba(255,255,255,${style.curtain ? 0.07 : 0.1})`;
        g.beginPath();
        g.moveTo(x + w * 0.1, y + h);
        g.lineTo(x + w * 0.55, y);
        g.lineTo(x + w * 0.85, y);
        g.lineTo(x + w * 0.4, y + h);
        g.fill();
        if (!style.curtain) {
          if (d < 0.36) {
            // Blinds, part way down.
            const down = h * (0.3 + d);
            g.fillStyle = "rgba(214,204,184,0.75)";
            for (let yy = y; yy < y + down; yy += 5) g.fillRect(x, yy, w, 3.4);
          } else if (d < 0.7) {
            g.fillStyle = d < 0.52 ? "rgba(226,214,190,0.7)" : "rgba(130,60,50,0.7)";
            for (const s of [0, 1]) {
              g.beginPath();
              g.moveTo(x + s * w, y);
              g.lineTo(x + w * (s ? 0.62 : 0.38), y);
              g.quadraticCurveTo(x + w * (s ? 0.72 : 0.28), y + h * 0.6, x + w * (s ? 0.86 : 0.14), y + h);
              g.lineTo(x + s * w, y + h);
              g.fill();
            }
          }
          // The head of the opening shades the top of the glass.
          const sh = g.createLinearGradient(0, y, 0, y + h * 0.26);
          sh.addColorStop(0, "rgba(0,0,0,0.75)");
          sh.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = sh;
          g.fillRect(x, y, w, h * 0.26);
          g.fillStyle = "rgba(0,0,0,0.4)";
          g.fillRect(x, y, w * 0.07, h);
        }
        g.restore();
        const frame = style.curtain ? "rgba(10,14,20,0.9)" : style.brick ? "#e6ddca" : "#2a2622";
        g.strokeStyle = frame;
        g.lineWidth = style.curtain ? 2 : style.brick ? 4 : 3;
        shape(g, x + 1, y + 1, w - 2, h - 2);
        g.stroke();
        g.lineWidth = style.curtain ? 1.5 : 3;
        g.beginPath();
        g.moveTo(x + w / 2, y);
        g.lineTo(x + w / 2, y + h);
        if (!style.curtain) {
          g.moveTo(x, y + h * 0.5);
          g.lineTo(x + w, y + h * 0.5);
        }
        g.stroke();
        if (!style.curtain) {
          g.fillStyle = "rgba(0,0,0,0.45)";
          g.fillRect(x - 6, y + h + 8, w + 12, 6);
          g.fillStyle = style.trim;
          g.fillRect(x - 8, y + h + 1, w + 16, 8);
          g.fillStyle = "rgba(255,255,255,0.35)";
          g.fillRect(x - 8, y + h + 1, w + 16, 2);
          if (style.brick && d > 0.86) {
            // Somebody's air conditioner.
            g.fillStyle = "#b9b4a8";
            g.fillRect(x + w * 0.2, y + h - 16, w * 0.6, 18);
            g.fillStyle = "rgba(0,0,0,0.5)";
            for (let k = 0; k < 5; k++) g.fillRect(x + w * 0.24, y + h - 13 + k * 3, w * 0.52, 1.4);
          }
        }
      });
    },
    { aniso: 8 },
  );
  const glow = tex(W / 2, H / 2, (g) => {
    g.scale(0.5, 0.5);
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    cell((x, y, w, h, i) => {
      g.save();
      shape(g, x + 3, y + 3, w - 6, h - 6);
      g.clip();
      if (!lit[i]) {
        g.fillStyle = "rgba(40,56,92,0.3)";
        g.fillRect(x, y, w, h);
      } else {
        const grd = g.createRadialGradient(x + w * 0.5, y + h * 0.2, 2, x + w * 0.5, y + h * 0.4, h * 0.8);
        grd.addColorStop(0, "#fff2d0");
        grd.addColorStop(0.3, tint[i]!);
        grd.addColorStop(1, "#6a3a16");
        g.fillStyle = grd;
        g.fillRect(x, y, w, h);
        const d = dress[i]!;
        g.fillStyle = "rgba(60,26,8,0.55)";
        if (d < 0.36) for (let yy = y; yy < y + h * (0.3 + d); yy += 5) g.fillRect(x, yy, w, 1.8);
        else if (d < 0.7) {
          g.fillRect(x, y, w * 0.2, h);
          g.fillRect(x + w * 0.8, y, w * 0.2, h);
        } else if (d < 0.8) {
          // Someone home.
          g.beginPath();
          g.arc(x + w * 0.62, y + h * 0.52, w * 0.09, 0, 7);
          g.fill();
          g.fillRect(x + w * 0.5, y + h * 0.6, w * 0.24, h * 0.4);
        }
      }
      g.restore();
      g.fillStyle = "rgba(0,0,0,0.8)";
      g.fillRect(x + w / 2 - 1.5, y, 3, h);
      if (!style.curtain) g.fillRect(x, y + h * 0.5 - 1.5, w, 3);
    });
  });
  trim(map, glow);
  return { map, glow };
}

function fitText(g: CanvasRenderingContext2D, text: string, maxW: number, size: number, font: string) {
  let s = size;
  g.font = font.replace("%", String(s));
  while (g.measureText(text).width > maxW && s > 8) {
    s -= 2;
    g.font = font.replace("%", String(s));
  }
}

/** Neon sign: glowing tube lettering on a dark board. White-hot core, coloured halo. */
export function neonTex(text: string, color: string, opts: { sub?: string; w?: number; h?: number; font?: string; board?: string; border?: boolean } = {}) {
  const W = opts.w ?? 512;
  const H = opts.h ?? 160;
  return tex(
    W,
    H,
    (g) => {
      g.fillStyle = opts.board ?? "#0b0b0d";
      g.fillRect(0, 0, W, H);
      if (opts.border !== false) {
        g.strokeStyle = color;
        g.shadowColor = color;
        g.shadowBlur = 14;
        g.lineWidth = 4;
        g.strokeRect(9, 9, W - 18, H - 18);
      }
      const font = opts.font ?? '900 %px "Bebas Neue", "Arial Narrow", Impact, sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      const y = opts.sub ? H * 0.42 : H * 0.54;
      fitText(g, text, W - 50, opts.sub ? H * 0.52 : H * 0.7, font);
      // A tube: wide coloured halo, solid colour, and only a thin pale line where the gas burns.
      g.lineJoin = "round";
      g.shadowColor = color;
      for (const blur of [30, 16, 7]) {
        g.shadowBlur = blur;
        g.fillStyle = color;
        g.fillText(text, W / 2, y);
      }
      g.shadowBlur = 0;
      const pale = new THREE.Color(color).lerp(new THREE.Color(1, 1, 1), 0.42);
      g.fillStyle = `#${pale.getHexString()}`;
      g.fillText(text, W / 2, y);
      if (opts.sub) {
        fitText(g, opts.sub, W - 60, H * 0.2, '700 %px "DM Sans", Arial, sans-serif');
        g.shadowColor = "#ffffff";
        g.shadowBlur = 8;
        g.fillStyle = "#fff6e4";
        g.fillText(opts.sub, W / 2, H * 0.8);
      }
    },
    { repeat: false },
  );
}

/** Painted sign board (street signs, awning boards, shop fascia). */
export function signTex(text: string, fg: string, bg: string, opts: { sub?: string; w?: number; h?: number } = {}) {
  const W = opts.w ?? 512;
  const H = opts.h ?? 128;
  return tex(
    W,
    H,
    (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = fg;
      fitText(g, text, W - 36, opts.sub ? H * 0.5 : H * 0.66, '900 %px "Bebas Neue", "Arial Narrow", Impact, sans-serif');
      g.fillText(text, W / 2, opts.sub ? H * 0.4 : H * 0.54);
      if (opts.sub) {
        fitText(g, opts.sub, W - 40, H * 0.22, '700 %px "DM Sans", Arial, sans-serif');
        g.fillText(opts.sub, W / 2, H * 0.8);
      }
    },
    { repeat: false },
  );
}

type Paint2d = CanvasRenderingContext2D;

function person(g: Paint2d, x: number, base: number, h: number, body: string, r: () => number) {
  g.fillStyle = body;
  const w = h * 0.2;
  g.beginPath();
  g.ellipse(x, base - h * 0.9, w * 0.42, h * 0.075, 0, 0, 7);
  g.fill();
  if (r() > 0.5) {
    g.beginPath();
    g.arc(x, base - h * 0.93, w * 0.6, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.moveTo(x - w * 0.8, base - h * 0.44);
  g.quadraticCurveTo(x - w, base - h * 0.8, x, base - h * 0.82);
  g.quadraticCurveTo(x + w, base - h * 0.8, x + w * 0.8, base - h * 0.44);
  g.lineTo(x + w * 0.6, base);
  g.lineTo(x - w * 0.6, base);
  g.fill();
}

const GOODS = ["#d8402c", "#f2b134", "#3f8f5a", "#3a6ea8", "#e8e2d2", "#8a4ab0", "#1c1c20", "#e06a9a"];

/** What is behind the glass, by trade. Drawn in a box `w` by `h` with the floor at the bottom. */
function shopInside(g: Paint2d, x: number, y: number, w: number, h: number, trade: number, r: () => number) {
  const back = [
    ["#8a5a30", "#3c2210"],
    ["#5a2818", "#220c08"],
    ["#74603c", "#2c2010"],
    ["#7a4020", "#2a120a"],
    ["#66543c", "#1e1710"],
    ["#4c5a5e", "#1a2224"],
    ["#86643a", "#33200e"],
  ][trade % 7]!;
  const grd = g.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, back[0]!);
  grd.addColorStop(1, back[1]!);
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  const floor = y + h;
  // Floor going back.
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.fillRect(x, floor - h * 0.12, w, h * 0.12);
  const shelf = (sx: number, sy: number, sw: number, rows: number, rh: number, item: (ix: number, iy: number) => number) => {
    g.fillStyle = "#1c120a";
    g.fillRect(sx - 3, sy - 4, sw + 6, rows * rh + 8);
    for (let k = 0; k < rows; k++) {
      g.fillStyle = "#4a2f18";
      g.fillRect(sx, sy + k * rh, sw, rh - 3);
      g.fillStyle = "rgba(255,210,140,0.35)";
      g.fillRect(sx, sy + k * rh, sw, 3);
      let ix = sx + 3;
      while (ix < sx + sw - 8) ix += item(ix, sy + (k + 1) * rh - 4);
    }
  };
  if (trade % 7 === 0 || trade % 7 === 4) {
    // Clothes: a rail of shirts, folded stacks, a dressed form in the window.
    for (let k = 0; k < Math.floor(w / 15); k++) {
      const cx = x + 10 + k * 15;
      if (Math.abs(cx - (x + w * 0.5)) < 26) continue;
      g.fillStyle = GOODS[Math.floor(r() * GOODS.length)]!;
      const top = y + h * 0.34;
      g.beginPath();
      g.moveTo(cx - 3, top);
      g.lineTo(cx + 3, top);
      g.lineTo(cx + 9, top + 12);
      g.lineTo(cx + 7, top + h * 0.3);
      g.lineTo(cx - 7, top + h * 0.3);
      g.lineTo(cx - 9, top + 12);
      g.fill();
    }
    g.fillStyle = "#c9a24a";
    g.fillRect(x + 4, y + h * 0.33, w - 8, 3);
    shelf(x + 8, y + h * 0.72, w * 0.32, 1, h * 0.2, (ix, iy) => {
      g.fillStyle = GOODS[Math.floor(r() * GOODS.length)]!;
      for (let k = 0; k < 4; k++) g.fillRect(ix, iy - 5 - k * 6, 20, 5);
      return 24;
    });
    const mx = x + w * 0.5;
    person(g, mx, floor - 6, h * 0.82, "#d9c8a4", () => 0);
    g.fillStyle = GOODS[Math.floor(r() * 4)]!;
    g.fillRect(mx - h * 0.13, floor - h * 0.68, h * 0.26, h * 0.3);
  } else if (trade % 7 === 1) {
    // A bar: bottles, stools, lamps, people on them.
    shelf(x + 8, y + h * 0.18, w - 16, 3, h * 0.15, (ix, iy) => {
      g.fillStyle = ["#c8842c", "#7a3a1a", "#d8c890", "#3a7a4a", "#b03a2a"][Math.floor(r() * 5)]!;
      const bh = 14 + r() * 12;
      g.fillRect(ix, iy - bh, 5, bh);
      g.fillRect(ix + 1.5, iy - bh - 5, 2, 6);
      return 7 + r() * 3;
    });
    g.fillStyle = "#2a160c";
    g.fillRect(x, floor - h * 0.34, w, h * 0.34);
    g.fillStyle = "#b8803c";
    g.fillRect(x, floor - h * 0.36, w, 6);
    for (let k = 0; k < Math.floor(w / 46); k++) person(g, x + 24 + k * 46 + r() * 12, floor - h * 0.05, h * (0.6 + r() * 0.08), ["#160d08", "#241410", "#1c1a22"][k % 3]!, r);
  } else if (trade % 7 === 2) {
    // Records and guitars.
    for (let k = 0; k < Math.floor(w / 40); k++) {
      const cx = x + 22 + k * 40;
      g.fillStyle = ["#c8481c", "#1c2a4a", "#e0a83a", "#7a1c1c"][k % 4]!;
      g.beginPath();
      g.ellipse(cx, y + h * 0.42, 11, 14, 0, 0, 7);
      g.ellipse(cx, y + h * 0.3, 8, 10, 0, 0, 7);
      g.fill();
      g.fillStyle = "#e6cc94";
      g.fillRect(cx - 2, y + h * 0.05, 4, h * 0.26);
      g.fillStyle = "#120a06";
      g.beginPath();
      g.arc(cx, y + h * 0.36, 3.5, 0, 7);
      g.fill();
    }
    shelf(x + 6, y + h * 0.62, w - 12, 2, h * 0.16, (ix, iy) => {
      g.fillStyle = GOODS[Math.floor(r() * GOODS.length)]!;
      g.fillRect(ix, iy - h * 0.12, 4, h * 0.12);
      return 5;
    });
  } else if (trade % 7 === 3) {
    // A supper room: booths, plates, people eating.
    for (let k = 0; k < Math.floor(w / 62); k++) {
      const cx = x + 32 + k * 62;
      g.fillStyle = "#8a1f1c";
      g.fillRect(cx - 28, floor - h * 0.44, 10, h * 0.44);
      g.fillRect(cx + 20, floor - h * 0.44, 10, h * 0.44);
      person(g, cx - 13, floor - 6, h * 0.56, "#1c100c", r);
      person(g, cx + 14, floor - 6, h * 0.54, "#241814", r);
      g.fillStyle = "#e8dcc0";
      g.fillRect(cx - 17, floor - h * 0.26, 34, 4);
    }
    for (let k = 0; k < 3; k++) {
      g.fillStyle = "#1c120c";
      g.fillRect(x + w * (0.16 + k * 0.3), y + h * 0.16, w * 0.18, h * 0.22);
      g.fillStyle = ["#c89a5a", "#7a94a8", "#b0604a"][k]!;
      g.fillRect(x + w * (0.16 + k * 0.3) + 4, y + h * 0.16 + 4, w * 0.18 - 8, h * 0.22 - 8);
    }
  } else {
    // General goods: full shelves, a counter, somebody minding it.
    shelf(x + 6, y + h * 0.16, w - 12, 4, h * 0.17, (ix, iy) => {
      g.fillStyle = GOODS[Math.floor(r() * GOODS.length)]!;
      const bw = 7 + r() * 11;
      const bh = 9 + r() * 13;
      g.fillRect(ix, iy - bh, bw, bh);
      g.fillStyle = "rgba(255,255,255,0.4)";
      g.fillRect(ix + 1, iy - bh * 0.7, bw - 2, 3);
      return bw + 3;
    });
    person(g, x + w * (0.3 + r() * 0.4), floor - 4, h * 0.72, "#1c120c", r);
  }
  // Lamps on cords, each with its own pool of light.
  const lamps = Math.max(1, Math.round(w / 70));
  for (let k = 0; k < lamps; k++) {
    const lx = x + ((k + 0.5) * w) / lamps;
    const ly = y + h * 0.13;
    g.fillStyle = "#0c0806";
    g.fillRect(lx - 0.8, y, 1.6, h * 0.1);
    g.save();
    g.globalCompositeOperation = "lighter";
    const pool = g.createRadialGradient(lx, ly, 1, lx, ly + h * 0.16, h * 0.62);
    pool.addColorStop(0, "rgba(255,214,140,0.85)");
    pool.addColorStop(0.25, "rgba(255,170,80,0.3)");
    pool.addColorStop(1, "rgba(255,140,50,0)");
    g.fillStyle = pool;
    g.beginPath();
    g.rect(x, y, w, h);
    g.fill();
    g.restore();
    g.fillStyle = "#fff0c4";
    g.beginPath();
    g.arc(lx, ly, 4.5, 0, 7);
    g.fill();
  }
}

/**
 * A shopfront: one eight-metre bay. Two show windows with a trade going on behind them, a glass
 * door, a panelled base, a lit fascia. The glow map is the same picture of the inside, so by
 * night you see into the shop and not at a lamp.
 */
export function storefrontTex(seed: number, accent: string, dark = false) {
  const W = 1024;
  const H = 512;
  const r0 = rng(seed * 13 + 5);
  const door = 0.5 + (r0() - 0.5) * 0.34;
  const trade = seed;
  const dw = 0.15;
  const panes: [number, number][] = [
    [0.035, door - dw / 2 - 0.02],
    [door + dw / 2 + 0.02, 0.965],
  ];
  const top = 92;
  const sill = H - 74;
  const inside = canvas(W, H, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    const r = rng(seed * 31 + 7);
    panes.forEach(([a, b], i) => {
      g.save();
      g.beginPath();
      g.rect(a * W, top, (b - a) * W, sill - top);
      g.clip();
      shopInside(g, a * W, top, (b - a) * W, sill - top, trade + (i && trade % 3 === 2 ? 5 : 0), r);
      g.restore();
    });
    // Through the door.
    const dx = (door - dw / 2) * W;
    const grd = g.createLinearGradient(0, top, 0, H);
    grd.addColorStop(0, "#c88a48");
    grd.addColorStop(1, "#4a2410");
    g.fillStyle = grd;
    g.fillRect(dx + 16, top + 14, dw * W - 32, H - top - 60);
    person(g, dx + dw * W * 0.5, H - 46, 250, "#22130c", r);
  });
  const metal = dark ? "#0e0d0f" : "#17130f";
  const front = (g: Paint2d, bright: boolean) => {
    // Everything that is not glass, over the inside.
    const holes: [number, number, number, number][] = panes.map(([a, b]) => [a * W, top, (b - a) * W, sill - top]);
    const dx = (door - dw / 2) * W;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    for (const [x, y, w, h] of holes) g.rect(x, y, w, h);
    g.rect(dx + 16, top + 14, dw * W - 32, H - top - 60);
    g.clip("evenodd");
    if (bright) g.fillStyle = "#000";
    else g.fillStyle = metal;
    g.fillRect(0, 0, W, H);
    if (!bright) {
      // Fascia, moulded, in the shop's own colour.
      g.fillStyle = accent;
      g.fillRect(0, 10, W, 66);
      g.fillStyle = "rgba(255,255,255,0.2)";
      g.fillRect(0, 10, W, 4);
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.fillRect(0, 68, W, 8);
      g.fillStyle = "#caa04a";
      g.fillRect(0, 80, W, 3);
      // Panelled base.
      for (const [x, , w] of holes) {
        const n = Math.max(1, Math.round(w / 110));
        for (let k = 0; k < n; k++) {
          g.strokeStyle = "rgba(255,236,200,0.2)";
          g.lineWidth = 3;
          g.strokeRect(x + (k * w) / n + 8, sill + 16, w / n - 16, H - sill - 32);
          g.strokeStyle = "rgba(0,0,0,0.6)";
          g.strokeRect(x + (k * w) / n + 11, sill + 19, w / n - 16, H - sill - 32);
        }
        g.fillStyle = "#caa04a";
        g.fillRect(x - 4, sill + 2, w + 8, 4);
      }
    }
    g.restore();
    // Mullions and transom.
    for (const [x, y, w, h] of holes) {
      const n = Math.max(2, Math.round(w / 130));
      g.fillStyle = bright ? "#000" : metal;
      for (let k = 0; k <= n; k++) g.fillRect(x + (k * w) / n - 4, y, 8, h);
      g.fillRect(x, y + h * 0.18, w, 6);
    }
    g.fillStyle = bright ? "#000" : metal;
    g.fillRect(dx, top, 16, H - top);
    g.fillRect(dx + dw * W - 16, top, 16, H - top);
    g.fillRect(dx, top + 150, dw * W, 5);
    if (!bright) {
      g.fillStyle = "#d8b45a";
      g.fillRect(dx + dw * W - 38, top + 200, 6, 90);
      // The street in the glass.
      g.save();
      g.globalAlpha = 0.16;
      g.fillStyle = "#cfe0f4";
      for (const [x, y, w, h] of holes) {
        g.beginPath();
        g.moveTo(x + w * 0.12, y + h);
        g.lineTo(x + w * 0.4, y);
        g.lineTo(x + w * 0.62, y);
        g.lineTo(x + w * 0.34, y + h);
        g.fill();
      }
      g.restore();
    }
    // A little neon in the corner of the glass.
    const word = ["OPEN", "LIVE", "OPEN", "EATS", "901", "OPEN", "SALE"][seed % 7]!;
    const col = ["#39ff8a", "#ff4a6a", "#5ac8ff", "#ff9a3a", "#ffd23a"][seed % 5]!;
    const [nx, ny] = [holes[seed % 2]![0] + 62, top + (sill - top) * 0.34];
    g.save();
    g.font = '900 38px "Bebas Neue", Impact, sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = col;
    g.shadowBlur = 14;
    g.strokeStyle = col;
    g.lineWidth = 3;
    g.strokeRect(nx - 46, ny - 25, 92, 50);
    g.fillStyle = col;
    g.fillText(word, nx, ny + 2);
    g.fillText(word, nx, ny + 2);
    g.restore();
  };
  const map = tex(
    W,
    H,
    (g) => {
      g.drawImage(inside, 0, 0);
      g.fillStyle = "rgba(8,8,12,0.42)";
      g.fillRect(0, 0, W, H);
      front(g, false);
    },
    { aniso: 8 },
  );
  const glow = tex(W, H, (g) => {
    g.drawImage(inside, 0, 0);
    front(g, true);
  });
  // Done with: a phone counts it until it is handed back.
  inside.width = inside.height = 0;
  trim(map, glow);
  return { map, glow };
}

/** Soft round blob for contact shadows, light pools and reflection streaks. */
export function blobTex(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  return tex(
    128,
    128,
    (g, w, h) => {
      const grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grd.addColorStop(0, inner);
      grd.addColorStop(1, outer);
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    },
    { repeat: false },
  );
}

/** The five-point crown off the boards, in gold on clear. */
export function crownTex() {
  return tex(
    256,
    160,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const at: [number, number][] = [[0, 0.1], [0.17, 0.36], [0.27, 0.02], [0.4, 0.33], [0.5, -0.06], [0.6, 0.33], [0.73, 0.02], [0.83, 0.36], [1, 0.1], [0.9, 0.62], [0.5, 0.55], [0.1, 0.62]];
      g.beginPath();
      at.forEach(([x, y], i) => (i ? g.lineTo(8 + x * 240, 18 + y * 200) : g.moveTo(8 + x * 240, 18 + y * 200)));
      g.closePath();
      g.fillStyle = "#e8b23e";
      g.fill();
    },
    { repeat: false },
  );
}

/** Road paint atlas is avoided on purpose: each marking is its own tiny flat-colour quad. */
export function paintMat(color: number, opacity = 0.9) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

export function basketballTex() {
  return tex(
    256,
    128,
    (g) => {
      g.fillStyle = "#c8551f";
      g.fillRect(0, 0, 256, 128);
      const r = rng(8);
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = `rgba(${90 + r() * 60},${30 + r() * 20},10,0.35)`;
        g.fillRect(r() * 256, r() * 128, 1.5, 1.5);
      }
      g.strokeStyle = "#17110e";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 64);
      g.lineTo(256, 64);
      g.moveTo(64, 0);
      g.lineTo(64, 128);
      g.moveTo(192, 0);
      g.lineTo(192, 128);
      g.moveTo(0, 0);
      g.bezierCurveTo(50, 44, 78, 44, 128, 0);
      g.moveTo(128, 128);
      g.bezierCurveTo(178, 84, 206, 84, 256, 128);
      g.stroke();
    },
    { repeat: true },
  );
}

/**
 * A crop of an image as a texture. Draws nothing until the image arrives, then fills in.
 * Fractions are of the source image. `gain` brightens neon so it carries bloom.
 */
export function cropTex(url: string, fx0: number, fy0: number, fx1: number, fy1: number, w = 512, h = 256) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    g.drawImage(img, fx0 * img.naturalWidth, fy0 * img.naturalHeight, (fx1 - fx0) * img.naturalWidth, (fy1 - fy0) * img.naturalHeight, 0, 0, w, h);
    t.needsUpdate = true;
  };
  img.src = url;
  return t;
}

const FONT: Record<string, string[]> = {
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
};

/** Cells of a block letter, origin bottom-left, for building solid sign lettering out of boxes. */
export function glyphCells(ch: string): [number, number][] {
  const rows = FONT[ch];
  if (!rows) return [];
  const out: [number, number][] = [];
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] === "1") out.push([c, rows.length - 1 - r]);
  });
  return out;
}
