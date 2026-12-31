import * as THREE from "three";
import type { Game } from "../game";
import type { Ware } from "./shops";

/** What a donut looks like: the dough, what is on top of it, and what is on top of that. */
export type Donut = { name: string; dough: string; icing: string; top?: "bacon" | "sprinkles" | "sugar" | "drizzle"; /** No hole, and rough at the edges or filled. */ whole?: boolean; /** One of a bag of holes. */ small?: boolean; eat: number };

export const GLAZED: Donut = { name: "Glazed", dough: "#c9823a", icing: "#f3cf8e", eat: 90 };
export const MAPLE: Donut = { name: "Maple Bacon", dough: "#b87432", icing: "#9a5a26", top: "bacon", eat: 120 };
export const BUTTERMILK: Donut = { name: "Buttermilk", dough: "#a8662a", icing: "#e6c08a", top: "sugar", eat: 100 };
export const ORLEANS: Donut = { name: "New Orleans", dough: "#c98a48", icing: "#f7f1ea", top: "sugar", whole: true, eat: 100 };
export const HOLE: Donut = { name: "Donut Hole", dough: "#c9823a", icing: "#f3cf8e", whole: true, small: true, eat: 15 };
const PINK: Donut = { name: "Strawberry", dough: "#c9823a", icing: "#f58ab4", top: "sprinkles", eat: 90 };
const CHOC: Donut = { name: "Chocolate", dough: "#b87432", icing: "#4a2614", top: "drizzle", eat: 90 };
export const DOZEN = [GLAZED, PINK, CHOC, GLAZED, MAPLE, PINK, BUTTERMILK, CHOC, GLAZED, PINK, ORLEANS, CHOC];
export const HOLES = Array.from({ length: 6 }, () => HOLE);

/** Bites to finish one. */
const BITES = 4;
const chews = (d: Donut) => (d.small ? 1 : BITES);

/** A donut seen from above, `bites` out of it, in the same dark line as everything else. */
export function drawDonut(g: CanvasRenderingContext2D, x: number, y: number, r: number, d: Donut, bites = 0) {
  const c = document.createElement("canvas");
  const S = 240;
  c.width = c.height = S;
  const p = c.getContext("2d")!;
  p.translate(S / 2, S / 2);
  const R = d.small ? 62 : 100;
  const ring = (rad: number, wob: number, seed: number) => {
    p.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const k = rad + Math.sin(a * 5 + seed) * wob + Math.sin(a * 3 + seed * 2) * wob * 0.7;
      p.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    p.closePath();
  };
  p.lineJoin = "round";
  ring(R, d.top === "sugar" && !d.whole ? 5 : 1.5, 1);
  const dough = p.createRadialGradient(-20, -26, R * 0.2, 0, 0, R * 1.05);
  dough.addColorStop(0, d.dough);
  dough.addColorStop(0.8, d.dough);
  dough.addColorStop(1, "#6e3f16");
  p.fillStyle = dough;
  p.fill();
  p.lineWidth = 8;
  p.strokeStyle = "#1a0f08";
  p.stroke();
  ring(R * 0.84, 5, 3);
  p.fillStyle = d.icing;
  p.fill();
  // Light catching the top of it.
  p.strokeStyle = "rgba(255,255,255,0.55)";
  p.lineWidth = 9;
  p.lineCap = "round";
  p.beginPath();
  p.arc(0, 0, R * 0.66, Math.PI * 1.08, Math.PI * 1.42);
  p.stroke();
  const spot = (i: number) => ({ a: i * 2.4, k: R * (d.whole ? 0.12 + ((i * 7) % 11) * 0.06 : 0.46 + ((i * 7) % 5) * 0.075) });
  if (d.top === "sprinkles")
    for (let i = 0; i < 34; i++) {
      const { a, k } = spot(i);
      p.save();
      p.translate(Math.cos(a) * k, Math.sin(a) * k);
      p.rotate(i * 1.7);
      p.fillStyle = ["#39c0ff", "#ffe14a", "#ffffff", "#39d86a", "#ff4a4a"][i % 5]!;
      p.fillRect(-6, -2, 12, 4);
      p.restore();
    }
  else if (d.top === "bacon")
    for (let i = 0; i < 13; i++) {
      const { a, k } = spot(i);
      p.save();
      p.translate(Math.cos(a) * k, Math.sin(a) * k);
      p.rotate(i * 1.1);
      p.fillStyle = "#8e2418";
      p.fillRect(-10, -6, 20, 12);
      p.fillStyle = "#e79a78";
      p.fillRect(-10, -1, 20, 4);
      p.restore();
    }
  else if (d.top === "sugar") {
    p.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < 70; i++) {
      const { a, k } = spot(i);
      p.fillRect(Math.cos(a) * k, Math.sin(a) * k, 4, 4);
    }
  } else if (d.top === "drizzle") {
    p.strokeStyle = "#f3dcc0";
    p.lineWidth = 5;
    p.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const k = R * (0.62 + Math.sin(a * 11) * 0.13);
      p.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    p.stroke();
  }
  p.globalCompositeOperation = "destination-out";
  if (!d.whole) {
    p.beginPath();
    p.arc(0, 0, R * 0.3, 0, Math.PI * 2);
    p.fill();
  }
  // Each bite: a scalloped piece out of the side, working down from the top corner.
  for (let b = 0; b < bites; b++) {
    const a = -0.9 + b * 1.05;
    for (const [da, rr] of [[-0.24, 30], [0.05, 38], [0.34, 30]] as const) {
      for (const k of [1, 0.55]) {
        p.beginPath();
        p.arc(Math.cos(a + da) * R * k, Math.sin(a + da) * R * k, rr, 0, Math.PI * 2);
        p.fill();
      }
    }
  }
  p.globalCompositeOperation = "source-over";
  if (!d.whole) {
    p.strokeStyle = "#1a0f08";
    p.lineWidth = 6;
    if (!bites) {
      p.beginPath();
      p.arc(0, 0, R * 0.3, 0, Math.PI * 2);
      p.stroke();
    }
  }
  g.drawImage(c, x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
}

export type DonutHud = { name: string; bites: number; of: number; more: number };

/**
 * Donuts he has bought and not finished. The one in his hand goes up to his mouth a bite at a
 * time and comes back with a piece gone, in the shop or anywhere he walks off to with it.
 */
export class Donuts {
  bag: Donut[] = [];
  private bites = 0;
  /** Seconds since the last bite. */
  private since = 9;
  private pictures = new Map<string, THREE.Texture>();
  private icons = new Map<string, string>();
  private hand = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.35 }));

  constructor(private g: Game) {
    this.hand.visible = false;
    this.hand.renderOrder = 4;
    g.scene.add(this.hand);
  }

  /** Out of the case and into his hand. */
  buy(w: Ware) {
    this.bag.push(...w.donuts!);
    const key = this.g.input.pad ? "Tap the bite button" : "Tap the bite button or press F";
    this.g.toast(`${w.line} ${key} to eat ${w.donuts!.length > 1 ? "one" : "it"}.`, 5);
  }

  get free() {
    return this.g.mode === "walk" && !this.g.overlay && !this.g.busy && this.bag.length > 0;
  }

  bite() {
    const d = this.bag[0];
    if (!d || !this.free || this.since < 0.45) return;
    const g = this.g;
    this.since = 0;
    this.bites++;
    g.sound.crunch();
    g.buzz(12);
    if (this.bites >= chews(d)) {
      this.bites = 0;
      this.bag.shift();
      g.feed(d.eat);
      const n = (g.save.best.donuts ?? 0) + 1;
      g.save.best.donuts = n;
      g.persist();
      g.toast(n === 12 ? "That's a dozen, lifetime. Big Roy is putting your picture up." : this.bag.length ? `${d.name}, gone. ${this.bag.length} left.` : `${d.name}, gone. You're well fed: 10% more pay for a while.`, 3);
      if (n === 12) g.earn(0, 5, { quiet: true });
    }
    g.push();
  }

  /** The one in his hand, bites and all, for the button: on a small screen his hand is behind it. */
  icon() {
    const d = this.bag[0] ?? GLAZED;
    const key = `${d.name}:${this.bites}`;
    let u = this.icons.get(key);
    if (!u) {
      const c = document.createElement("canvas");
      c.width = c.height = 96;
      drawDonut(c.getContext("2d")!, 48, 48, 39, d, this.bites);
      u = c.toDataURL();
      this.icons.set(key, u);
    }
    return u;
  }

  private picture(d: Donut, bites: number) {
    const key = `${d.name}:${bites}`;
    let t = this.pictures.get(key);
    if (!t) {
      const c = document.createElement("canvas");
      c.width = c.height = 192;
      drawDonut(c.getContext("2d")!, 96, 96, 78, d, bites);
      t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      this.pictures.set(key, t);
    }
    return t;
  }

  update(dt: number) {
    this.since += dt;
    const g = this.g;
    const d = this.bag[0];
    const s = this.hand;
    s.visible = !!d && g.mode === "walk" && !g.overlay && (g.eyes || g.benji.group.visible);
    if (this.free && g.input.hit("aim")) this.bite();
    if (!d || !s.visible) return;
    s.material.map = this.picture(d, this.bites);
    // Up to the mouth and back down.
    const up = this.since < 0.42 ? Math.sin((this.since / 0.42) * Math.PI) : 0;
    const cam = g.camera;
    if (g.eyes) {
      s.scale.setScalar(d.small ? 0.1 : 0.17);
      s.position.set(cam.aspect < 1 ? 0.12 : 0.3, -0.24 + up * 0.14, -0.62).applyQuaternion(cam.quaternion).add(cam.position);
      return;
    }
    // People are drawn flat to the lens: held out at the picture's right hand, out of sight from behind.
    const p = g.benji.group.position;
    const dx = cam.position.x - p.x;
    const dz = cam.position.z - p.z;
    const k = Math.hypot(dx, dz) || 1;
    const facing = Math.cos(g.benji.heading - Math.atan2(dx, dz));
    const side = facing < -0.2 ? 0.42 : 0.3;
    s.scale.setScalar(d.small ? 0.2 : 0.34);
    s.position.set(p.x + (dz / k) * side * (1 - up * 0.8) + (dx / k) * 0.18, p.y + g.benji.height * (0.6 + up * 0.12), p.z - (dx / k) * side * (1 - up * 0.8) + (dz / k) * 0.18);
  }

  hud(): DonutHud | null {
    const d = this.bag[0];
    return d ? { name: d.name, bites: this.bites, of: chews(d), more: this.bag.length - 1 } : null;
  }
}
