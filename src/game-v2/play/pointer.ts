import * as THREE from "three";
import type { Game } from "../game";
import { sight } from "../world/collide";
import { FAR } from "./steps";

export type Aim = { x: number; z: number; label: string; kind: "ground" | "spot" | "person" };

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const v = new THREE.Vector3();

/**
 * What the mouse is on: somebody to talk to, something to use, or a place on the ground.
 * Clicking sends him there, round the walls, and he does the thing when he gets to it.
 */
export class Pointer {
  readonly ring: THREE.Group;
  private t = 9;

  constructor(private g: Game) {
    const flat = (r0: number, r1: number, o: number) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(r0, r1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x39ff14, transparent: true, opacity: o, depthWrite: false, toneMapped: false }),
      );
      m.renderOrder = 4;
      return m;
    };
    this.ring = new THREE.Group();
    this.ring.add(flat(0.3, 0.38, 0.95), flat(0, 0.09, 0.9));
    this.ring.visible = false;
    g.scene.add(this.ring);
  }

  /** What is under the pointer, in normalised device coordinates. */
  at(nx: number, ny: number): Aim | null {
    const g = this.g;
    const cam = g.camera;
    cam.updateMatrixWorld();
    ray.setFromCamera(ndc.set(nx, ny), cam);
    const { origin: o, direction: d } = ray.ray;
    const floor = (x: number, z: number) => g.floorAt(x, z);
    // Down to the ground, taking the steps of a stand or a stage into account.
    let ground: { x: number; z: number } | null = null;
    if (d.y < -0.004) {
      let y = floor(g.pos.x, g.pos.z);
      for (let k = 0; k < 4; k++) {
        const t = (y - o.y) / d.y;
        ground = { x: o.x + d.x * t, z: o.z + d.z * t };
        y = floor(ground.x, ground.z);
      }
    }
    if (g.mode === "walk") {
      // Somebody: anywhere up the length of them.
      for (let t = 0.8; t < 34; t += 0.35) {
        const x = o.x + d.x * t;
        const z = o.z + d.z * t;
        const y = o.y + d.y * t - floor(x, z);
        if (y < 0) break;
        if (y > 1.85) continue;
        const who = g.someone(x, z, 0.55);
        if (who && Math.hypot(who.x - g.pos.x, who.z - g.pos.z) > 0.2) return { x: who.x, z: who.z, label: `Talk to ${g.callHim(who)}`, kind: "person" };
      }
      // Something to use: near enough to it on the screen, and nothing between.
      let best: Aim | null = null;
      let bd = 1;
      for (const s of g.spots) {
        if (s.place !== g.place || (!g.room && g.deckOf(s) !== g.deck) || (s.when && !s.when())) continue;
        const far = Math.hypot(s.x - cam.position.x, s.z - cam.position.z);
        if (far > 48 || far < 1) continue;
        const y = floor(s.x, s.z);
        const size = Math.max(0.045, 1.1 / far);
        for (const up of [0.2, 1.2, 2]) {
          v.set(s.x, y + up, s.z).project(cam);
          if (v.z > 1) break;
          const off = Math.hypot((v.x - nx) * cam.aspect, v.y - ny) / size;
          if (off < bd && sight(cam.position.x, cam.position.z, s.x, s.z, g.solids, 0.02) > 0.93) {
            bd = off;
            best = { x: s.x, z: s.z, label: s.label(), kind: "spot" };
          }
        }
      }
      if (best) return best;
    }
    // Up at the sky or a long way off: that way, as far as he will go in one.
    let x = ground?.x ?? o.x + d.x * 400;
    let z = ground?.z ?? o.z + d.z * 400;
    const reach = g.mode === "drive" ? 900 : g.room ? 90 : 60;
    // A wall in the way: up to the foot of it.
    if (g.mode === "walk") {
      const t = sight(o.x, o.z, x, z, g.solids, 0.45);
      if (t < 1 && t > 0.02) {
        x = o.x + (x - o.x) * t;
        z = o.z + (z - o.z) * t;
      }
    }
    const l = Math.hypot(x - g.pos.x, z - g.pos.z);
    if (l > reach) {
      x = g.pos.x + ((x - g.pos.x) / l) * reach;
      z = g.pos.z + ((z - g.pos.z) / l) * reach;
    }
    return { x, z, label: "", kind: "ground" };
  }

  /** A click: off he goes. */
  click(nx: number, ny: number) {
    const g = this.g;
    if (g.overlay || g.activity || g.busy || g.show.watching) return false;
    if (g.mode === "drive") {
      const p = this.at(nx, ny);
      if (!p || g.aloft) return false;
      g.driveTo(p.x, p.z);
      return true;
    }
    if (g.mode !== "walk") return false;
    const p = this.at(nx, ny);
    if (!p || Math.hypot(p.x - g.pos.x, p.z - g.pos.z) > FAR) return false;
    g.shopping.rest = null;
    const spot = p.kind === "spot" ? g.spots.find((s) => s.place === g.place && s.x === p.x && s.z === p.z && s.label() === p.label) : null;
    const ok =
      p.kind === "person"
        ? g.steps.go(p, 1.35, () => g.speakTo(p.x, p.z))
        : spot
          ? g.steps.go(p, Math.min(0.7, spot.r * 0.6), () => {
              if (!spot.when || spot.when()) g.use(spot);
            })
          : g.steps.go(p, 0.3);
    if (!ok) {
      g.toast("No way through to there.", 1.4);
      return false;
    }
    this.ring.position.set(p.x, g.floorAt(p.x, p.z) + 0.05, p.z);
    this.t = 0;
    return true;
  }

  update(dt: number) {
    this.t += dt;
    const on = this.g.steps.on && !this.g.roam.on;
    this.ring.visible = on || this.t < 0.35;
    if (!this.ring.visible) return;
    const s = on ? 1 + Math.sin(this.t * 6) * 0.1 : 1 + this.t * 2;
    this.ring.scale.setScalar(Math.max(0.2, Math.min(1, this.t * 6)) * s);
  }
}
