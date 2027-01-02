import type { HudState } from "../core/types";
import { clamp } from "../core/util";
import type { Activity, Game } from "../game";
import type { Shaft } from "../world/towerroom";

/** A ride in an elevator, up to a lookout or back down: he stands at the glass and the floors go by. */
export class Lift implements Activity {
  hints: [string, string][] = [["Q", "Skip the ride"]];
  private t = 0;
  private up = true;
  private over = false;
  private shaft: Shaft | null = null;
  private then: () => void = () => undefined;

  constructor(private g: Game) {}

  /** `then` is what happens when the doors open. */
  start(shaft: Shaft, up: boolean, then: () => void) {
    this.shaft = shaft;
    this.up = up;
    this.then = then;
    this.t = 0;
    this.over = false;
    this.g.benji.visible = true;
    this.frame();
  }

  /** How far up the shaft the car is, 0 to 1: eased at both ends, like a real one. */
  private get at() {
    const s = this.shaft!;
    const k = clamp((this.t - 0.5) / (this.up ? s.seconds : s.seconds * 0.7), 0, 1);
    const e = k * k * (3 - 2 * k);
    return this.up ? e : 1 - e;
  }

  private frame() {
    const g = this.g;
    const s = this.shaft!;
    const k = this.at;
    const y = s.y0 + (s.y1 - s.y0) * k;
    s.cab.position.y = y;
    const dx = Math.sin(s.yaw);
    const dz = Math.cos(s.yaw);
    // He stands to one side, so the way out ahead of him is clear.
    g.pos.x = s.x + dx * 1.45 + dz * 0.95;
    g.pos.z = s.z + dz * 1.45 - dx * 0.95;
    g.heading = g.camYaw = s.yaw;
    g.vel.x = g.vel.z = 0;
    g.benji.lift = y;
    g.benji.speed = 0;
    const c = g.camera;
    c.position.set(s.x - dx * 1.15 - dz * 0.4, y + 2, s.z - dz * 1.15 + dx * 0.4);
    // The higher it goes, the more there is to look down on.
    c.lookAt(s.x + dx * 8, y + 1.5 - (s.floors.length < 8 ? k * 4 : 0), s.z + dz * 8);
    if (Math.abs(c.fov - 62) > 0.1) {
      c.fov = 62;
      c.updateProjectionMatrix();
    }
  }

  update(dt: number) {
    const s = this.shaft;
    if (!s) return;
    this.t += dt;
    this.frame();
    if (!this.over && this.t > (this.up ? s.seconds : s.seconds * 0.7) + 0.9) this.open();
  }

  private open() {
    if (this.over) return;
    this.over = true;
    this.g.sound.ui();
    this.then();
  }

  quit() {
    this.open();
  }

  hud(h: HudState) {
    const s = this.shaft;
    if (!s) return;
    const n = s.floors.length;
    const floor = s.floors[Math.min(n - 1, Math.round(this.at * (n - 1)))]!;
    h.machine = { name: "Elevator", stats: [[this.up ? "Going up" : "Going down", floor, "#ffd23a"]], call: "", meter: false, act: "" };
  }
}
