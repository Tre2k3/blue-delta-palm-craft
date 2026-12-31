import type { Game } from "../game";
import type { Solid } from "../core/types";
import { clamp, wrapAngle } from "../core/util";
import { Paths } from "../world/paths";

type P = { x: number; z: number };

/** As far as he will walk to one click, or to one thing on his list. */
export const FAR = 115;

/**
 * Walking somewhere by himself: a way round whatever is between here and there, corner by corner.
 * The mouse sends him, and so does his own head when he is left to it.
 */
export class Steps {
  on = false;
  to: P = { x: 0, z: 0 };
  /** Whether the last walk ended where it was meant to. */
  arrived = false;
  private way: P[] = [];
  private near = 0.3;
  private then: (() => void) | null = null;
  private pace = 0;
  private best = Infinity;
  private stuck = 0;
  private tries = 0;

  constructor(private g: Game) {}

  /** Set off. `near` is how close is close enough; `pace` holds him to a stroll. False if there is no way. */
  go(to: P, near = 0.3, then: (() => void) | null = null, pace = 0) {
    this.to = { x: to.x, z: to.z };
    this.near = near;
    this.then = then;
    this.pace = pace;
    this.tries = 0;
    this.arrived = false;
    this.on = this.plan();
    return this.on;
  }

  stop() {
    this.on = false;
    this.way = [];
    this.then = null;
  }

  private plan() {
    const g = this.g;
    const a = { x: g.pos.x, z: g.pos.z };
    const b = this.to;
    this.best = Infinity;
    this.stuck = 0;
    const room = g.room;
    const all = g.solids;
    for (const wide of room ? [0] : [14, 45]) {
      const box = room
        ? room.bounds
        : { minX: Math.min(a.x, b.x) - wide, maxX: Math.max(a.x, b.x) + wide, minZ: Math.min(a.z, b.z) - wide, maxZ: Math.max(a.z, b.z) + wide };
      const near: Solid[] = all.filter((s) => s.maxX > box.minX - 1 && s.minX < box.maxX + 1 && s.maxZ > box.minZ - 1 && s.minZ < box.maxZ + 1);
      if (!room) {
        const d = g.driver;
        near.push({ minX: d.x - 1.9, maxX: d.x + 1.9, minZ: d.z - 1.9, maxZ: d.z + 1.9 });
      }
      for (const n of g.bodies()) near.push({ minX: n.x - 0.3, maxX: n.x + 0.3, minZ: n.z - 0.3, maxZ: n.z + 0.3 });
      const way = new Paths(box, near, 0.42).find(a, b) ?? new Paths(box, near, 0.33).find(a, b);
      if (way) {
        this.way = [...way, b];
        return true;
      }
    }
    return false;
  }

  /** Which way, and how hard, this moment. Null once he is there or has given up. */
  step(dt: number): { x: number; z: number; left: number } | null {
    if (!this.on) return null;
    const { pos } = this.g;
    const riding = !!this.g.rides.kind;
    let p = this.way[0]!;
    let d = Math.hypot(p.x - pos.x, p.z - pos.z);
    while (this.way.length > 1 && d < (riding ? 1.7 : 0.5)) {
      this.way.shift();
      this.best = Infinity;
      this.stuck = 0;
      p = this.way[0]!;
      d = Math.hypot(p.x - pos.x, p.z - pos.z);
    }
    if (this.way.length === 1 && d < (riding ? Math.max(1.8, this.near) : this.near)) {
      const f = this.then;
      this.stop();
      this.arrived = true;
      f?.();
      return null;
    }
    // Not getting any nearer: somebody has stepped in the way, or something has been left there.
    if (d < this.best - 0.15) {
      this.best = d;
      this.stuck = 0;
    } else if ((this.stuck += dt) > 1.1) {
      if (++this.tries > 3 || !this.plan()) {
        // Close is close enough for most things.
        const close = Math.hypot(this.to.x - pos.x, this.to.z - pos.z) < Math.max(1, this.near * 2);
        const f = this.then;
        this.stop();
        this.arrived = close;
        if (close) f?.();
        return null;
      }
      p = this.way[0]!;
      d = Math.hypot(p.x - pos.x, p.z - pos.z);
    }
    return { x: (p.x - pos.x) / (d || 1), z: (p.z - pos.z) / (d || 1), left: this.left(d) };
  }

  /** Ground still to cover. */
  private left(d: number) {
    let l = d;
    for (let i = 1; i < this.way.length; i++) l += Math.hypot(this.way[i]!.x - this.way[i - 1]!.x, this.way[i]!.z - this.way[i - 1]!.z);
    return l;
  }

  /** How fast to take it: a stroll if he was told to, a jog when it is a way off, easing up at the end. */
  speed(top: number, left: number) {
    return Math.min(this.pace || (left > 16 && !this.g.room ? top * 1.35 : top), 1.1 + left * 4);
  }

  /** The same on wheels, as a hand on the bars. */
  bars(s: { x: number; z: number; left: number }) {
    const off = wrapAngle(Math.atan2(s.x, s.z) - this.g.heading);
    return { x: clamp(-off * 1.9, -1, 1), y: Math.abs(off) > 1.1 ? 0.12 : clamp(s.left / 9, 0.18, 0.8) };
  }
}
