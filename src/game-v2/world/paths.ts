import type { Solid } from "../core/types";
import type { Rect } from "./map";

type P = { x: number; z: number };
const CELL = 0.4;

/**
 * Ways round a room with inner walls and furniture: a grid of where a person fits, searched
 * outward from where they are going, then pulled straight so nobody walks a staircase.
 */
export class Paths {
  private w: number;
  private h: number;
  private open: Uint8Array;
  private from: Int32Array;
  private queue: Int32Array;

  constructor(
    private b: Rect,
    solids: Solid[],
    pad = 0.33,
  ) {
    this.w = Math.ceil((b.maxX - b.minX) / CELL);
    this.h = Math.ceil((b.maxZ - b.minZ) / CELL);
    const n = this.w * this.h;
    this.open = new Uint8Array(n);
    this.from = new Int32Array(n);
    this.queue = new Int32Array(n);
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const x = b.minX + (i + 0.5) * CELL;
        const z = b.minZ + (j + 0.5) * CELL;
        if (!solids.some((s) => x > s.minX - pad && x < s.maxX + pad && z > s.minZ - pad && z < s.maxZ + pad)) this.open[j * this.w + i] = 1;
      }
  }

  /** The open cell nearest a point, or -1. */
  private cell(p: P) {
    const ci = Math.floor((p.x - this.b.minX) / CELL);
    const cj = Math.floor((p.z - this.b.minZ) / CELL);
    let best = -1;
    let bd = Infinity;
    for (let j = Math.max(0, cj - 3); j <= Math.min(this.h - 1, cj + 3); j++)
      for (let i = Math.max(0, ci - 3); i <= Math.min(this.w - 1, ci + 3); i++) {
        const d = (i - ci) ** 2 + (j - cj) ** 2;
        if (d < bd && this.open[j * this.w + i]) {
          bd = d;
          best = j * this.w + i;
        }
      }
    return best;
  }

  private at(k: number): P {
    return { x: this.b.minX + ((k % this.w) + 0.5) * CELL, z: this.b.minZ + (Math.floor(k / this.w) + 0.5) * CELL };
  }

  /** Nothing in the way between two points. */
  private clear(a: P, b: P) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * 0.4));
    for (let k = 1; k < n; k++) {
      const i = Math.floor((a.x + ((b.x - a.x) * k) / n - this.b.minX) / CELL);
      const j = Math.floor((a.z + ((b.z - a.z) * k) / n - this.b.minZ) / CELL);
      if (!this.open[j * this.w + i]) return false;
    }
    return true;
  }

  /** The corners to turn at on the way from one point to another, or null if there is no way. */
  find(a: P, b: P): P[] | null {
    const start = this.cell(a);
    const goal = this.cell(b);
    if (start < 0 || goal < 0) return null;
    this.from.fill(-1);
    this.from[goal] = goal;
    this.queue[0] = goal;
    let head = 0;
    let tail = 1;
    while (head < tail && this.from[start] < 0) {
      const k = this.queue[head++]!;
      const i = k % this.w;
      for (const [d, ok] of [
        [1, i < this.w - 1],
        [-1, i > 0],
        [this.w, k + this.w < this.open.length],
        [-this.w, k >= this.w],
      ] as const) {
        const q = k + d;
        if (!ok || !this.open[q] || this.from[q]! >= 0) continue;
        this.from[q] = k;
        this.queue[tail++] = q;
      }
    }
    if (this.from[start]! < 0) return null;
    const cells: P[] = [];
    for (let k = start; k !== goal; k = this.from[k]!) cells.push(this.at(k));
    cells.push(this.at(goal));
    // As far along as can be seen from each corner.
    const out: P[] = [];
    let here = 0;
    while (here < cells.length - 1) {
      let far = here + 1;
      while (far + 1 < cells.length && this.clear(cells[here]!, cells[far + 1]!)) far++;
      out.push(cells[far]!);
      here = far;
    }
    out.pop();
    return out;
  }
}
