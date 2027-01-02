import { clamp, wrapAngle } from "../core/util";
import type { Driver } from "../actors/vehicle";
import type { TrafficCar } from "../actors/traffic";
import { EDGE, LANE, STREETS_X, STREETS_Z } from "../world/map";
import type { SignalState } from "../world/streets";

type P = { x: number; z: number };
type Line = { s: number; axis: "ew" | "ns" };

const STOP = EDGE + 1.6;
const NX = STREETS_X.length;
const NZ = STREETS_Z.length;
const CRUISE = 15;
/** Corners are taken at a town pace. */
const CORNER = 6.2;

/** A spot on the grid: on the street between junction (i, j) and the next one along `dir`. */
type OnStreet = { i: number; j: number; ew: boolean; at: number; d: number };

function onStreet(p: P): OnStreet {
  let best: OnStreet | null = null;
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ - 1; j++) {
      const at = clamp(p.z, STREETS_Z[j]! + STOP, STREETS_Z[j + 1]! - STOP);
      const d = Math.hypot(p.x - STREETS_X[i]!, p.z - at);
      if (!best || d < best.d) best = { i, j, ew: false, at, d };
    }
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX - 1; i++) {
      const at = clamp(p.x, STREETS_X[i]! + STOP, STREETS_X[i + 1]! - STOP);
      const d = Math.hypot(p.z - STREETS_Z[j]!, p.x - at);
      if (d < best!.d) best = { i, j, ew: true, at, d };
    }
  return best!;
}

/** Where a car would pull up nearest to somebody, and which way it would be facing. */
export function kerbside(p: P) {
  const s = onStreet(p);
  const side = s.ew ? Math.sign(p.z - STREETS_Z[s.j]!) || 1 : Math.sign(p.x - STREETS_X[s.i]!) || 1;
  // On the side of the road he is on, pointing the way that lane goes.
  const dx = s.ew ? side : 0;
  const dz = s.ew ? 0 : -side;
  const at = s.ew ? lane(s.at, STREETS_Z[s.j]!, dx, 0) : lane(STREETS_X[s.i]!, s.at, 0, dz);
  return { ...at, heading: Math.atan2(dx, dz) };
}

/** The point in the right-hand lane beside a point on a street's middle, going (dx, dz). */
const lane = (x: number, z: number, dx: number, dz: number): P => ({ x: x - dz * LANE, z: z + dx * LANE });

/**
 * The car drives itself: the shortest way over the street grid, in its own lane, stopping for the
 * lights and for whatever is in front, and pulling up nearest to where it was sent.
 */
export class Autopilot {
  on = false;
  name = "";
  private path: P[] = [];
  private len: number[] = [];
  private lines: Line[] = [];
  private at = 0;
  private still = 0;
  private held = 0;
  private push = 0;
  private back = 0;
  private tries = 0;

  /** Metres left to go. */
  get left() {
    return this.on ? Math.max(0, this.len[this.len.length - 1]! - this.len[this.at]!) : 0;
  }

  /** Every bend of the way, for drawing on the map. */
  get route(): readonly P[] {
    return this.on ? this.path.slice(this.at) : [];
  }

  start(d: Driver, to: P, name: string) {
    const from = onStreet(d);
    const end = onStreet(to);
    const cross = (s: OnStreet): P => (s.ew ? { x: s.at, z: STREETS_Z[s.j]! } : { x: STREETS_X[s.i]!, z: s.at });
    const A = cross(from);
    const B = cross(end);
    // What it costs to set off each way: turning round in the street is worth going a block to avoid.
    const hx = Math.sin(d.heading);
    const hz = Math.cos(d.heading);
    const ends = (s: OnStreet) => (s.ew ? [[s.i, s.j], [s.i + 1, s.j]] : [[s.i, s.j], [s.i, s.j + 1]]) as [number, number][];
    const X = (n: number) => STREETS_X[Math.floor(n / NZ)]!;
    const Z = (n: number) => STREETS_Z[n % NZ]!;
    const dist = new Array<number>(NX * NZ).fill(Infinity);
    const prev = new Array<number>(NX * NZ).fill(-1);
    const open = new Set<number>();
    const swing = (dx: number, dz: number) => (dx * hx + dz * hz < -0.3 ? 70 : 0);
    for (const [i, j] of ends(from)) {
      const n = i * NZ + j;
      const dx = X(n) - A.x;
      const dz = Z(n) - A.z;
      const l = Math.hypot(dx, dz);
      dist[n] = l + swing(dx / l, dz / l);
      open.add(n);
    }
    while (open.size) {
      let n = -1;
      for (const o of open) if (n < 0 || dist[o]! < dist[n]!) n = o;
      open.delete(n);
      const i = Math.floor(n / NZ);
      const j = n % NZ;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (i + di < 0 || i + di >= NX || j + dj < 0 || j + dj >= NZ) continue;
        const o = (i + di) * NZ + j + dj;
        // Every corner costs a little, so the way is plain.
        const p = prev[n]!;
        const bend = p >= 0 && (Math.sign(X(n) - X(p)) !== di || Math.sign(Z(n) - Z(p)) !== dj) ? 18 : 0;
        // Never straight back the way it came.
        if (p === o) continue;
        const c = dist[n]! + Math.abs(X(o) - X(n)) + Math.abs(Z(o) - Z(n)) + bend;
        if (c < dist[o]!) {
          dist[o] = c;
          prev[o] = n;
          open.add(o);
        }
      }
    }
    let mids: P[] = [];
    const same = from.ew === end.ew && from.i === end.i && from.j === end.j;
    const sx = B.x - A.x;
    const sz = B.z - A.z;
    const sl = Math.hypot(sx, sz) || 1;
    if (!(same && swing(sx / sl, sz / sl) === 0)) {
      let last = -1;
      let cost = Infinity;
      for (const [i, j] of ends(end)) {
        const n = i * NZ + j;
        const c = dist[n]! + Math.hypot(X(n) - B.x, Z(n) - B.z);
        if (c < cost) {
          cost = c;
          last = n;
        }
      }
      for (let n = last; n >= 0; n = prev[n]!) mids.unshift({ x: X(n), z: Z(n) });
    }
    if (same && sl + swing(sx / sl, sz / sl) < 90) mids = [];
    // Lane by lane: along each street, and round each corner.
    const nodes = [A, ...mids, B];
    const pts: P[] = [{ x: d.x, z: d.z }];
    this.lines = [];
    const marks: { n: number; axis: Line["axis"] }[] = [];
    let was: { dx: number; dz: number } | null = null;
    for (let k = 0; k < nodes.length - 1; k++) {
      const a = nodes[k]!;
      const b = nodes[k + 1]!;
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.5) continue;
      const dx = (b.x - a.x) / l;
      const dz = (b.z - a.z) / l;
      const first = !was;
      const s0 = first ? Math.min(7, l * 0.5) : STOP;
      const s1 = k === nodes.length - 2 ? l : l - STOP;
      const p0 = lane(a.x + dx * s0, a.z + dz * s0, dx, dz);
      const p1 = lane(a.x + dx * s1, a.z + dz * s1, dx, dz);
      const from1 = pts[pts.length - 1]!;
      if (was && Math.abs(was.dx * dx + was.dz * dz) < 0.5) {
        // The corner of the two lanes, rounded.
        const cx = was.dx ? p0.x : from1.x;
        const cz = was.dx ? from1.z : p0.z;
        for (let q = 1; q < 6; q++) {
          const t = q / 6;
          const u = 1 - t;
          pts.push({ x: u * u * from1.x + 2 * u * t * cx + t * t * p0.x, z: u * u * from1.z + 2 * u * t * cz + t * t * p0.z });
        }
      }
      if (s1 > s0) pts.push(p0);
      pts.push(p1);
      if (k < nodes.length - 2) marks.push({ n: pts.length - 1, axis: dx ? "ew" : "ns" });
      was = { dx, dz };
    }
    // A point every couple of metres.
    this.path = [pts[0]!];
    this.len = [0];
    const ends2: number[] = [0];
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1]!;
      const b = pts[k]!;
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.round(l / 2));
      for (let q = 1; q <= n; q++) {
        this.path.push({ x: a.x + ((b.x - a.x) * q) / n, z: a.z + ((b.z - a.z) * q) / n });
        this.len.push(this.len[this.len.length - 1]! + l / n);
      }
      ends2.push(this.len[this.len.length - 1]!);
    }
    this.lines = marks.map((q) => ({ s: ends2[q.n]!, axis: q.axis }));
    this.at = 0;
    this.still = this.held = this.push = this.back = this.tries = 0;
    this.name = name;
    this.on = true;
  }

  stop() {
    this.on = false;
  }

  /**
   * What it does with the pedals and the wheel this moment. `high` is a car in the air: over the
   * lights and over the traffic. Null once it has arrived.
   */
  drive(dt: number, d: Driver, signals: SignalState, cars: TrafficCar[], high: boolean): { throttle: number; steer: number } | null {
    const path = this.path;
    // How far along: the nearest point just ahead of the last one.
    for (let k = this.at, best = Infinity; k < Math.min(path.length, this.at + 14); k++) {
      const q = Math.hypot(path[k]!.x - d.x, path[k]!.z - d.z);
      if (q < best) {
        best = q;
        this.at = k;
      }
    }
    const s = this.len[this.at]!;
    const total = this.len[this.len.length - 1]!;
    const v = Math.max(0, d.forward);
    if (total - s < 2.5 && v < 1.5) {
      this.on = false;
      return null;
    }
    const ahead = (m: number) => {
      let k = this.at;
      while (k < path.length - 1 && this.len[k]! < s + m) k++;
      return path[k]!;
    };
    const aim = ahead(4 + v * 0.38);
    const off = wrapAngle(Math.atan2(aim.x - d.x, aim.z - d.z) - d.heading);
    let want = high ? CRUISE * 1.35 : CRUISE;
    // Slow for the bend that is coming.
    for (const m of [6, 12, 18, 25]) {
      const a = ahead(m);
      const b = ahead(m + 5);
      if (Math.hypot(b.x - a.x, b.z - a.z) < 0.5) continue;
      const turn = Math.abs(wrapAngle(Math.atan2(b.x - a.x, b.z - a.z) - d.heading));
      if (turn > 0.35) want = Math.min(want, CORNER + Math.max(0, m - 7) * 0.45);
    }
    want = Math.min(want, 1 + (total - s) * 0.75);
    if (Math.abs(off) > 0.9) want = Math.min(want, 4.5);
    let waiting = false;
    if (!high) {
      for (const l of this.lines) {
        const gap = l.s - s;
        if (gap > -0.5 && gap < 26 && signals[l.axis] !== "green") {
          want = Math.min(want, Math.max(0, (gap - 1.2) * 0.75));
          waiting = true;
        }
      }
      if (this.push > 0) this.push -= dt;
      else {
        const fx = Math.sin(d.heading);
        const fz = Math.cos(d.heading);
        for (const c of cars) {
          const rx = c.x - d.x;
          const rz = c.z - d.z;
          const f = rx * fx + rz * fz;
          if (f > 0.5 && f < 24 && Math.abs(rx * fz - rz * fx) < 2.5) {
            want = Math.min(want, Math.max(0, (f - 6.4) * 0.8));
            if (f < 9) waiting = true;
          }
        }
        // Whatever it is behind has had long enough. (Not a red light.)
        this.held = waiting && v < 0.5 && !this.lines.some((l) => l.s - s > -0.5 && l.s - s < 8 && signals[l.axis] !== "green") ? this.held + dt : 0;
        if (this.held > 9) {
          this.held = 0;
          this.push = 4;
        }
      }
    }
    // Stood against something that is not a light or a car: back off it and try again.
    if (this.back > 0) {
      this.back -= dt;
      return { throttle: -1, steer: clamp(off * 2, -1, 1) };
    }
    this.still = v < 0.6 && !waiting && want > 1.5 ? this.still + dt : 0;
    if (this.still > 1.8) {
      this.still = 0;
      this.back = 1.1;
      if (++this.tries > 3) {
        // Boxed in: set down in the lane it was making for.
        this.tries = 0;
        this.back = 0;
        const p = ahead(8);
        const n = ahead(12);
        d.reset(p.x, p.z, Math.atan2(n.x - p.x, n.z - p.z));
      }
    }
    const gap = want - v;
    return { throttle: gap > 0 ? clamp(gap * 0.5, 0, 1) : gap < -0.6 ? -1 : 0, steer: clamp(-off * 2.1, -1, 1) };
  }
}
