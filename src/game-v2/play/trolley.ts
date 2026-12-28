import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { HudState } from "../core/types";
import { clamp, damp } from "../core/util";
import type { Activity, Game } from "../game";
import { Batch } from "../gfx/batch";
import { MAT, emissiveMat, std, type BuildCtx } from "../world/kit";
import { sign } from "../world/kit";
import { MAIN_Z, TROLLEY_ENDS, TROLLEY_STOPS } from "../world/downtown";
import { CURB, EDGE, ROAD_HALF, STREETS_X } from "../world/map";

const LEN = 11;
const TOP = 8.4;
const DWELL = 6;

type Car = { group: THREE.Group; wheels: THREE.Mesh[]; x: number; dir: 1 | -1; v: number; wait: number; at: number; roll: number; spin: number };

/**
 * Two old wooden streetcars working Main Street end to end. They pull up at every stop, hold at a
 * red light like anybody else, ring before they move off, and carry Benji for a dollar.
 */
export class Trolleys implements Activity {
  hints: [string, string][] = [
    ["E", "Hop off"],
    ["Space", "Ring the bell"],
    ["Mouse / right stick", "Look around"],
    ["Q", "Hop off"],
  ];
  readonly cars: Car[] = [];
  private riding: Car | null = null;
  private cam = new THREE.Vector3();
  private look = new THREE.Vector3();
  private yaw = 0;
  private last = "";
  private stops = 0;

  constructor(private g: Game) {
    const glow = g.city.glow;
    for (const [i, x, dir, color] of [
      [0, -200, 1, 0x8e1f1a],
      [1, 330, -1, 0x1f5a38],
    ] as const) {
      const { group, wheels } = body(glow, color, 194 + i * 159);
      group.position.set(x, 0, MAIN_Z);
      g.city.exterior.add(group);
      this.cars.push({ group, wheels, x, dir, v: 0, wait: 0, at: -1, roll: 0, spin: 0 });
    }
  }

  /** The car standing at (or rolling slowly past) where he is, if there is one. */
  near(x: number, z: number) {
    if (Math.abs(z - MAIN_Z) > ROAD_HALF + 3.4) return null;
    return this.cars.find((c) => c.group.visible && Math.abs(c.x - x) < LEN / 2 + 1.6 && c.v < 3) ?? null;
  }

  board(c: Car) {
    this.riding = c;
    this.stops = 0;
    this.yaw = this.g.camYaw;
    this.g.begin(this, "whack");
    this.g.sound.gong();
    this.frame(1, true);
  }

  /** Runs whether or not anybody is watching: the timetable does not wait. */
  tick(dt: number, eye: THREE.Vector3) {
    const g = this.g;
    const green = g.city.signals.ew === "green";
    for (const c of this.cars) {
      // The race goes down Main: the line is closed for it.
      c.group.visible = g.mode !== "race" && Math.abs(eye.x - c.x) < 330;
      let want = TOP;
      if (c.wait > 0) {
        c.wait -= dt;
        want = 0;
        if (c.wait <= 0) {
          if (Math.hypot(eye.x - c.x, eye.z - MAIN_Z) < 45) g.sound.gong();
        }
      }
      const nose = c.x + (c.dir * LEN) / 2;
      const slow = (d: number) => Math.sqrt(Math.max(0, 2 * 1.5 * d));
      for (const [i, s] of TROLLEY_STOPS.entries()) {
        const d = (s.x - c.x) * c.dir;
        if (i === c.at) {
          if (d < -8) c.at = -1;
          continue;
        }
        if (d < 0.25 && d > -1.5 && c.wait <= 0) {
          c.wait = DWELL;
          c.at = i;
          c.v = 0;
          want = 0;
          if (this.riding === c) {
            this.stops++;
            g.toast(s.name, 2.4);
          }
        } else if (d > 0) want = Math.min(want, slow(d - 0.1) + 0.25);
      }
      for (const sx of STREETS_X) {
        const d = (sx - nose) * c.dir - EDGE - 0.6;
        if (!green && d > -0.8 && d < 16) want = Math.min(want, d < 0.3 ? 0 : slow(d));
      }
      const end = c.dir > 0 ? TROLLEY_ENDS.max : TROLLEY_ENDS.min;
      const left = (end - c.x) * c.dir;
      if (left < 12) want = Math.min(want, slow(left));
      if (left < 0.4) {
        c.dir = c.dir > 0 ? -1 : 1;
        c.wait = DWELL;
        c.at = -1;
        c.v = 0;
      }
      // Somebody on the rails: he stops, and leans on the bell.
      const px = g.mode === "drive" ? g.driver.x : g.pos.x;
      const pz = g.mode === "drive" ? g.driver.z : g.pos.z;
      const ahead = (px - nose) * c.dir;
      if (this.riding !== c && g.place === "street" && Math.abs(pz - MAIN_Z) < 2.1 && ahead > -1 && ahead < 9) {
        want = ahead < 2.4 ? 0 : Math.min(want, slow(ahead - 2.4));
        if (c.v > 1.5 && c.roll <= 0) {
          g.sound.gong();
          c.roll = 2.5;
        }
      }
      c.roll -= dt;
      const rate = want > c.v ? 1.3 : 3.4;
      c.v += clamp(want - c.v, -rate * dt, rate * dt);
      c.x += c.v * c.dir * dt;
      c.spin += (c.v * c.dir * dt) / 0.36;
      if (!c.group.visible) continue;
      const jog = Math.sin(c.x * 0.7) * 0.006 * Math.min(1, c.v / 4);
      c.group.position.set(c.x, jog * 2, MAIN_Z);
      c.group.rotation.x = jog;
      for (const w of c.wheels) w.rotation.y = -c.spin;
      // Nobody walks through the side of it.
      if (g.mode === "walk" && g.place === "street") {
        const dx = g.pos.x - c.x;
        const dz = g.pos.z - MAIN_Z;
        if (Math.abs(dx) < LEN / 2 + 0.3 && Math.abs(dz) < 1.55) {
          if (Math.abs(dz) > 0.9 || Math.abs(dx) < LEN / 2 - 0.4) g.pos.z = MAIN_Z + (dz < 0 ? -1.55 : 1.55);
          else g.pos.x = c.x + Math.sign(dx) * (LEN / 2 + 0.3);
        }
      }
    }
  }

  update(dt: number) {
    const g = this.g;
    const c = this.riding!;
    g.pos.x = c.x - c.dir * (LEN / 2 - 0.55);
    g.pos.z = MAIN_Z + 0.55;
    g.vel.x = g.vel.z = 0;
    g.benji.speed = 0;
    g.benji.lift = 0.62;
    g.benji.pose = null;
    g.heading = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.yaw -= g.input.takeLook() + g.input.move().x * dt * 1.6;
    if (g.input.hit("action")) {
      g.sound.gong();
      g.cheer(c.x, MAIN_Z, 14, 1);
    }
    this.frame(dt, false);
    const next = this.next(c);
    if (next !== this.last) {
      this.last = next;
      g.push();
    }
    if (g.input.hit("interact")) this.off();
  }

  private next(c: Car) {
    if (c.wait > 0 && c.at >= 0) return TROLLEY_STOPS[c.at]!.name;
    const ahead = TROLLEY_STOPS.filter((s) => (s.x - c.x) * c.dir > 1).sort((a, b) => (a.x - b.x) * c.dir);
    return ahead[0]?.name ?? "End of the line";
  }

  /** The lens rides along beside the car, out over the street. */
  private frame(dt: number, snap: boolean) {
    const g = this.g;
    const c = this.riding!;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.cam.set(g.pos.x - fx * 7.4, CURB + 3.5, clamp(g.pos.z - fz * 7.4, MAIN_Z - ROAD_HALF - 2.4, MAIN_Z + ROAD_HALF + 2.4));
    this.look.set(g.pos.x + c.dir * 2 + fx * 1.4, CURB + 2, g.pos.z + fz * 1.4);
    if (snap) g.camera.position.copy(this.cam);
    else {
      // It moves with the car, and only its own drift is smoothed.
      g.camera.position.x += c.v * c.dir * dt;
      g.camera.position.lerp(this.cam, damp(5, dt));
    }
    g.camera.lookAt(this.look);
    if (g.camera.fov !== 52) {
      g.camera.fov = 52;
      g.camera.updateProjectionMatrix();
    }
    g.camYaw = this.yaw;
  }

  private off() {
    const g = this.g;
    const c = this.riding!;
    this.riding = null;
    g.pos.x = clamp(c.x, TROLLEY_ENDS.min, TROLLEY_ENDS.max);
    // Down onto the walk, never into the road, and clear of the shelter's posts.
    g.pos.z = MAIN_Z + ROAD_HALF + 0.55;
    g.heading = 0;
    g.benji.lift = 0;
    if (this.stops >= 2) g.earn(0, 2, { quiet: true });
    g.emit("trolley", this.stops);
    g.sound.step();
    g.end("walk");
  }

  quit() {
    this.off();
  }

  hud(h: HudState) {
    const c = this.riding;
    if (!c) return;
    h.machine = {
      name: "Main Street Trolley",
      stats: [
        [c.wait > 0 && c.at >= 0 ? "Now at" : "Next stop", this.next(c), "#ffd23a"],
        ["Bound", c.dir > 0 ? "North" : "South"],
      ],
      call: "",
      meter: false,
      act: "Bell",
    };
  }
}

/** The streetcar itself: a clerestory roof, a row of arched windows lit from inside, open ends, brass and a pole to the wire. */
function body(glow: BuildCtx["glow"], color: number, number: number) {
  const group = new THREE.Group();
  const solid = new Batch();
  const flat = new Batch();
  const ctx = { glow } as BuildCtx;
  const paint = std(color, 0.35, 0.1);
  const cream = std(0xefe4c8, 0.5);
  const wood = std(0x6a4326, 0.6);
  const roof = std(0x2c3a34, 0.7);
  const iron = MAT.black();
  const brass = MAT.gold();
  const inside = emissiveMat(ctx, 0xffd49a, 0.5, 1.5);
  const W = 2.2;
  const H = LEN - 2.6;
  // Floor, steps at the open ends, and a skirt.
  solid.box(LEN, 0.16, W, 0, 0.74, 0, wood);
  solid.box(LEN - 1.2, 0.34, W - 0.3, 0, 0.5, 0, iron);
  for (const e of [-1, 1]) {
    solid.box(0.9, 0.1, W + 0.4, e * (LEN / 2 - 0.55), 0.36, 0, iron);
    solid.box(0.12, 0.9, W, e * (LEN / 2 - 0.05), 1.28, 0, paint);
    solid.box(0.14, 0.08, W + 0.06, e * (LEN / 2 - 0.05), 1.76, 0, brass);
    for (const s of [-1, 1]) solid.cyl(0.035, 0.035, 2.2, e * (LEN / 2 - 0.1), 1.9, s * (W / 2 - 0.05), brass, 8);
    // Headlamp, fender, and the number under it.
    solid.add(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 18), brass, e * (LEN / 2 + 0.06), 1.36, 0, 0, 0, Math.PI / 2);
    flat.add(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 18), emissiveMat(ctx, 0xfff0cc, 0.8, 2.6), e * (LEN / 2 + 0.07), 1.36, 0, 0, 0, Math.PI / 2);
    flat.wall(0.62, 0.26, e * (LEN / 2 + 0.025), 1.02, 0, sign(String(number), "#ffe2a0", "#1a1410", { w: 128, h: 54 }), (e * Math.PI) / 2);
    solid.box(0.3, 0.1, W + 0.1, e * (LEN / 2 + 0.08), 0.62, 0, iron);
    // Bulkhead with a door in it, and the light coming through.
    solid.box(0.1, 2.3, W - 0.06, (e * H) / 2, 1.95, 0, cream);
    flat.wall(0.72, 1.7, (e * H) / 2 + e * 0.06, 1.8, 0, inside, (e * Math.PI) / 2);
  }
  for (const s of [-1, 1]) {
    // Below the windows, painted, with a cream band and gold lines.
    solid.box(H, 0.86, 0.08, 0, 1.22, s * (W / 2 - 0.04), paint);
    solid.box(H, 0.14, 0.1, 0, 1.72, s * (W / 2 - 0.04), cream);
    for (const y of [0.9, 1.56]) solid.box(H, 0.025, 0.1, 0, y, s * (W / 2 - 0.035), brass);
    solid.box(H, 0.3, 0.09, 0, 3, s * (W / 2 - 0.04), cream);
    flat.wall(4.6, 0.36, 0, 1.24, s * (W / 2 + 0.012), sign("MAIN STREET · MEMPHIS", "#ffe2a0", number === 194 ? "#8e1f1a" : "#1f5a38", { w: 768, h: 60 }), s > 0 ? 0 : Math.PI);
    flat.wall(H - 0.2, 1.02, 0, 2.32, s * (W / 2 - 0.1), inside, s > 0 ? 0 : Math.PI);
    const bays = 8;
    for (let i = 0; i <= bays; i++) solid.box(0.12, 1.2, 0.1, -H / 2 + (i * H) / bays, 2.32, s * (W / 2 - 0.04), wood);
    // Riders, seen against the light.
    for (let i = 0; i < bays; i++) {
      if ((i * 5 + number + (s > 0 ? 2 : 0)) % 3 === 0) continue;
      const x = -H / 2 + ((i + 0.5) * H) / bays;
      solid.add(new THREE.SphereGeometry(0.13, 10, 8), std(0x3a2418, 0.9), x, 2.32, s * (W / 2 - 0.09));
      solid.box(0.4, 0.32, 0.06, x, 2, s * (W / 2 - 0.09), std([0x2a3a5a, 0x7a2a2a, 0x2a5a3a, 0x4a4a50][(i + number) % 4]!, 0.9));
    }
  }
  // Roof: a wide one, and the lantern along the top of it.
  solid.add(new RoundedBoxGeometry(LEN + 0.3, 0.26, W + 0.34, 3, 0.12), roof, 0, 3.22, 0);
  solid.box(H - 0.4, 0.3, 1.1, 0, 3.46, 0, cream);
  for (const s of [-1, 1]) flat.wall(H - 0.7, 0.16, 0, 3.47, s * 0.56, inside, s > 0 ? 0 : Math.PI);
  solid.add(new RoundedBoxGeometry(H, 0.12, 1.4, 2, 0.05), roof, 0, 3.66, 0);
  // Pole to the wire.
  solid.cyl(0.14, 0.18, 0.16, 0, 3.8, 0, iron, 10);
  solid.add(new THREE.CylinderGeometry(0.03, 0.04, 5, 6), iron, -1.92, 5.4, 0, 0, 0, 0.88);
  // Trucks.
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.1, 20);
  wheelGeo.rotateX(0);
  for (const x of [-3.2, -1.9, 1.9, 3.2])
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(wheelGeo, std(0x34363a, 0.4, 0.6));
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.08), brass);
      m.add(hub);
      m.rotation.order = "XYZ";
      m.rotation.x = Math.PI / 2;
      m.position.set(x, 0.37, s * 0.78);
      group.add(m);
      wheels.push(m);
    }
  solid.build(group, { cast: true, receive: true, name: "trolley" });
  flat.build(group, { cast: false, receive: false, name: "trolley-lights" });
  return { group, wheels };
}
