import * as THREE from "three";

/** One piece made in the custom lab. */
export type Design = {
  kind: "tee" | "hoodie" | "cap";
  /** The cloth. */
  base: string;
  /** The print. */
  ink: string;
  art: "script" | "sack" | "crown" | "901" | "none";
  /** A line of his own, under the art. */
  text: string;
  size: number;
};

export const FIRST_DESIGN: Design = { kind: "tee", base: "#1f9e4a", ink: "#f5f0e1", art: "script", text: "901", size: 1 };
export const CLOTHS = ["#1f9e4a", "#111113", "#f0ece2", "#a3261c", "#e0b33a", "#1d3f8f", "#7a4ab8", "#e58bb0", "#8a8d92", "#6b4a2c"];
export const INKS = ["#f5f0e1", "#111113", "#e0b33a", "#39ff14", "#d8262e", "#5ac8ff", "#ff5ad1", "#ff8a1e"];
export const MAX_DESIGNS = 6;

const hex = /^#[0-9a-f]{6}$/i;
/** Whatever was stored, as a design that can be drawn. */
export function cleanDesign(d: Partial<Design> | null | undefined): Design {
  const f = FIRST_DESIGN;
  return {
    kind: d?.kind === "hoodie" || d?.kind === "cap" ? d.kind : "tee",
    base: hex.test(d?.base ?? "") ? d!.base! : f.base,
    ink: hex.test(d?.ink ?? "") ? d!.ink! : f.ink,
    art: (["script", "sack", "crown", "901", "none"] as const).find((a) => a === d?.art) ?? f.art,
    text: String(d?.text ?? "").slice(0, 16),
    size: Math.max(0.6, Math.min(1.3, Number(d?.size) || 1)),
  };
}

const pics = new Map<string, HTMLImageElement>();
const waiting = new Set<() => void>();
function pic(name: string) {
  let img = pics.get(name);
  if (!img) {
    img = new Image();
    img.onload = () => waiting.forEach((f) => f());
    img.src = `/game-v2/mat/${name}.webp`;
    pics.set(name, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Calls back whenever a piece of artwork a drawing was waiting on arrives. Returns the way to stop. */
export function whenArtArrives(f: () => void) {
  waiting.add(f);
  return () => {
    waiting.delete(f);
  };
}

const mix = (c: string, to: number, k: number) => `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;
const dark = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 70;
};

/** The artwork in one colour. */
function stamp(g: CanvasRenderingContext2D, name: string, ink: string, cx: number, cy: number, w: number, maxH: number) {
  const img = pic(name);
  if (!img) return;
  const h0 = (img.naturalHeight / img.naturalWidth) * w;
  const k = Math.min(1, maxH / h0);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h0 * k));
  const p = c.getContext("2d")!;
  p.drawImage(img, 0, 0, c.width, c.height);
  p.globalCompositeOperation = "source-in";
  p.fillStyle = ink;
  p.fillRect(0, 0, c.width, c.height);
  g.drawImage(c, cx - c.width / 2, cy - c.height / 2);
}

function crown(g: CanvasRenderingContext2D, ink: string, cx: number, cy: number, w: number) {
  const h = w * 0.62;
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(x, y + h * 0.2);
  g.lineTo(x + w * 0.25, y + h * 0.52);
  g.lineTo(x + w * 0.5, y);
  g.lineTo(x + w * 0.75, y + h * 0.52);
  g.lineTo(x + w, y + h * 0.2);
  g.lineTo(x + w * 0.9, y + h * 0.78);
  g.lineTo(x + w * 0.1, y + h * 0.78);
  g.closePath();
  g.fill();
  g.fillRect(x + w * 0.1, y + h * 0.85, w * 0.8, h * 0.15);
}

const BODY: Record<"tee" | "hoodie", [number, number][]> = {
  tee: [[0.39, 0.1], [0.27, 0.14], [0.06, 0.33], [0.17, 0.46], [0.26, 0.39], [0.25, 0.93], [0.75, 0.93], [0.74, 0.39], [0.83, 0.46], [0.94, 0.33], [0.73, 0.14], [0.61, 0.1]],
  hoodie: [[0.38, 0.13], [0.26, 0.17], [0.13, 0.38], [0.07, 0.82], [0.19, 0.84], [0.26, 0.5], [0.25, 0.92], [0.75, 0.92], [0.74, 0.5], [0.81, 0.84], [0.93, 0.82], [0.87, 0.38], [0.74, 0.17], [0.62, 0.13]],
};

/** Draws the piece on a clear square, `s` pixels across. */
export function drawDesign(g: CanvasRenderingContext2D, s: number, d: Design) {
  g.clearRect(0, 0, s, s);
  g.save();
  g.lineJoin = g.lineCap = "round";
  const line = Math.max(2, s * 0.009);
  const edge = dark(d.base) ? mix(d.base, 0xffffff, 0.3) : mix(d.base, 0x000000, 0.72);
  const fold = (pts: number[], a: number) => {
    g.strokeStyle = `rgba(0,0,0,${a})`;
    g.lineWidth = s * 0.018;
    g.beginPath();
    g.moveTo(pts[0]! * s, pts[1]! * s);
    g.quadraticCurveTo(pts[2]! * s, pts[3]! * s, pts[4]! * s, pts[5]! * s);
    g.stroke();
  };
  const cx = 0.5;
  let cy = 0.4;
  let w = 0.36;
  let maxH = 0.26;
  if (d.kind === "cap") {
    const top = g.createLinearGradient(0, 0.2 * s, 0, 0.62 * s);
    top.addColorStop(0, mix(d.base, 0xffffff, 0.14));
    top.addColorStop(1, mix(d.base, 0x000000, 0.12));
    g.beginPath();
    g.moveTo(0.18 * s, 0.6 * s);
    g.bezierCurveTo(0.16 * s, 0.1 * s, 0.84 * s, 0.1 * s, 0.82 * s, 0.6 * s);
    g.quadraticCurveTo(0.5 * s, 0.52 * s, 0.18 * s, 0.6 * s);
    g.fillStyle = top;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = line;
    g.stroke();
    fold([0.36, 0.24, 0.3, 0.4, 0.31, 0.55], 0.16);
    fold([0.64, 0.24, 0.7, 0.4, 0.69, 0.55], 0.16);
    g.beginPath();
    g.moveTo(0.18 * s, 0.6 * s);
    g.quadraticCurveTo(0.5 * s, 0.52 * s, 0.82 * s, 0.6 * s);
    g.quadraticCurveTo(0.92 * s, 0.7 * s, 0.86 * s, 0.75 * s);
    g.quadraticCurveTo(0.5 * s, 0.62 * s, 0.14 * s, 0.75 * s);
    g.quadraticCurveTo(0.08 * s, 0.7 * s, 0.18 * s, 0.6 * s);
    g.fillStyle = mix(d.base, 0x000000, 0.18);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0.5 * s, 0.228 * s, 0.016 * s, 0, Math.PI * 2);
    g.fillStyle = mix(d.base, 0x000000, 0.25);
    g.fill();
    cy = 0.41;
    w = 0.34;
    maxH = 0.2;
  } else {
    const pts = BODY[d.kind];
    const path = () => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)));
      g.closePath();
    };
    path();
    const fill = g.createLinearGradient(0.2 * s, 0, 0.85 * s, 0);
    fill.addColorStop(0, mix(d.base, 0x000000, 0.12));
    fill.addColorStop(0.35, mix(d.base, 0xffffff, 0.08));
    fill.addColorStop(0.7, d.base);
    fill.addColorStop(1, mix(d.base, 0x000000, 0.26));
    g.fillStyle = fill;
    g.fill();
    g.save();
    path();
    g.clip();
    fold([0.27, 0.42, 0.33, 0.52, 0.29, 0.66], 0.13);
    fold([0.73, 0.42, 0.66, 0.54, 0.71, 0.7], 0.16);
    fold([0.32, 0.93, 0.38, 0.82, 0.34, 0.76], 0.1);
    fold([0.64, 0.93, 0.6, 0.86, 0.66, 0.78], 0.1);
    g.restore();
    path();
    g.strokeStyle = edge;
    g.lineWidth = line;
    g.stroke();
    if (d.kind === "tee") {
      g.beginPath();
      g.ellipse(0.5 * s, 0.1 * s, 0.11 * s, 0.065 * s, 0, 0, Math.PI);
      g.fillStyle = mix(d.base, 0x000000, 0.4);
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(0.5 * s, 0.1 * s, 0.135 * s, 0.09 * s, 0, 0, Math.PI);
      g.lineWidth = line * 0.6;
      g.stroke();
      cy = 0.42;
      w = 0.4;
    } else {
      // The hood, its strings, the pocket and the cuffs.
      g.beginPath();
      g.moveTo(0.36 * s, 0.15 * s);
      g.bezierCurveTo(0.3 * s, 0.02 * s, 0.7 * s, 0.02 * s, 0.64 * s, 0.15 * s);
      g.quadraticCurveTo(0.5 * s, 0.34 * s, 0.36 * s, 0.15 * s);
      g.fillStyle = mix(d.base, 0x000000, 0.34);
      g.fill();
      g.stroke();
      g.strokeStyle = mix(d.base, 0xffffff, 0.75);
      g.lineWidth = line * 0.9;
      for (const x of [0.45, 0.55]) {
        g.beginPath();
        g.moveTo(x * s, 0.235 * s);
        g.lineTo((x + (x < 0.5 ? -0.008 : 0.008)) * s, 0.36 * s);
        g.stroke();
      }
      g.strokeStyle = edge;
      g.lineWidth = line * 0.7;
      g.beginPath();
      g.moveTo(0.37 * s, 0.7 * s);
      g.lineTo(0.63 * s, 0.7 * s);
      g.lineTo(0.7 * s, 0.86 * s);
      g.lineTo(0.3 * s, 0.86 * s);
      g.closePath();
      g.stroke();
      g.beginPath();
      g.moveTo(0.255 * s, 0.875 * s);
      g.lineTo(0.745 * s, 0.875 * s);
      g.stroke();
      cy = 0.5;
      w = 0.38;
      maxH = 0.22;
    }
  }
  const text = d.text.trim().toUpperCase();
  const k = d.size;
  if (text && d.art !== "none") cy -= d.kind === "cap" ? 0.03 : 0.02;
  let low = cy;
  if (d.art === "script") {
    stamp(g, "logo-ink", d.ink, cx * s, cy * s, w * k * s, maxH * k * s);
    low = cy + w * k * 0.24;
  } else if (d.art === "sack") {
    const h = Math.min(maxH * k * 1.25, d.kind === "cap" ? 0.24 : 0.36);
    stamp(g, "moneybag-ink", d.ink, cx * s, cy * s, w * k * s, h * s);
    low = cy + h / 2 + 0.03;
  } else if (d.art === "crown") {
    crown(g, d.ink, cx * s, cy * s, w * 0.6 * k * s);
    low = cy + w * 0.2 * k + 0.03;
  } else if (d.art === "901") {
    g.fillStyle = d.ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `900 ${w * 0.62 * k * s}px Impact, "Arial Narrow Bold", "Arial Black", sans-serif`;
    g.fillText("901", cx * s, cy * s);
    low = cy + w * 0.33 * k;
  }
  if (text) {
    g.fillStyle = d.ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const px = (d.kind === "cap" ? 0.055 : 0.075) * (d.art === "none" ? 1.7 * k : 1) * s;
    g.font = `900 ${px}px Impact, "Arial Narrow Bold", "Arial Black", sans-serif`;
    g.fillText(text, cx * s, (d.art === "none" ? cy : Math.min(low + 0.03, d.kind === "cap" ? 0.53 : d.kind === "hoodie" ? 0.67 : 0.8)) * s, w * 1.12 * s);
  }
  g.restore();
}

/** The piece as a texture for the shop floor, redrawn when the design changes. */
export class DesignTex {
  private c = document.createElement("canvas");
  readonly tex: THREE.CanvasTexture;
  private d = FIRST_DESIGN;
  constructor(size = 512) {
    this.c.width = this.c.height = size;
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    whenArtArrives(() => this.set(this.d));
  }
  set(d: Design) {
    this.d = d;
    drawDesign(this.c.getContext("2d")!, this.c.width, d);
    this.tex.needsUpdate = true;
  }
}
