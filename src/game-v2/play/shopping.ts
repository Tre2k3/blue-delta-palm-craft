import * as THREE from "three";
import { Troupe, type Stop } from "../actors/crowd";
import { EVERYONE, RESIDENTS, SITTERS } from "../assets/cast";
import { clamp, damp } from "../core/util";
import type { Game } from "../game";
import { Paths } from "../world/paths";
import { wareGeo, wareTex, type ShopExtra, type ShopInside } from "../world/shoproom";
import { SHOPS, SHOP_DOORS, shopOf, type ShopDef, type ShopId, type Ware } from "./shops";

export type ShopHud = {
  id: ShopId;
  name: string;
  keeper: string;
  /** Which shelf he is stood at, while he is looking through it. */
  shelf: number;
  basket: { id: string; n: number }[];
  total: number;
  read: number;
  facts: number;
};

const RIFFS: Record<"organ" | "keys", number[]> = { organ: [0, 3, 4, 6, 7, 6, 4, 3], keys: [0, 2, 3, 2, 5, 4, 2, 0, 6, 5] };
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();

/**
 * Going in anywhere: which place he is in, what is in his basket, what he has read off the walls
 * and what there is to have a go at. Everything is paid for in SackDollars, at the register.
 */
export class Shopping {
  at: ShopDef = SHOPS[0]!;
  shelf = 0;
  /** What he has picked up and not paid for, one entry each. */
  basket: Ware[] = [];
  /** Sat down in a pew or a booth: where his eyes are, and which way he was turned. */
  rest: { x: number; y: number; z: number } | null = null;
  private crowds = new Map<ShopId, Troupe>();
  private wasView = -1;
  private hello = 0;
  private note = 0;
  private roll = { t: -1, off: 0, fell: 0 };
  private held = new THREE.Group();
  private things = new THREE.Group();
  private sway = 0;

  constructor(private g: Game) {
    for (const def of SHOPS) {
      const d = SHOP_DOORS[def.id];
      g.addSpot("street", d.x, d.z, 2.3, def.door, () => this.enter(def.id));
    }
    // A wire basket on his arm, seen when he looks out of his own eyes.
    const wire = new THREE.MeshStandardMaterial({ color: 0xc8262e, roughness: 0.4, emissive: 0xc8262e, emissiveIntensity: 0.12 });
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wire);
      m.position.set(x, y, z);
      this.held.add(m);
    };
    bar(0.34, 0.012, 0.22, 0, 0, 0);
    for (const y of [0.05, 0.1, 0.15]) {
      for (const s of [-1, 1]) {
        bar(0.36, 0.012, 0.01, 0, y, s * 0.115);
        bar(0.01, 0.012, 0.24, s * 0.18, y, 0);
      }
    }
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.008, 8, 24, Math.PI), wire);
    loop.position.y = 0.15;
    this.held.add(loop, this.things);
    this.held.visible = false;
    g.scene.add(this.held);
  }

  get inside(): ShopInside | null {
    return this.g.place === "shop" ? this.g.rooms.shop.inside : null;
  }

  enter(id: ShopId) {
    this.at = shopOf(id);
    this.g.enter("shop");
  }

  /** The lights are down between the street and in there: put the place together. */
  open() {
    const g = this.g;
    const def = this.at;
    const s = g.rooms.shop.dress(def.id);
    let crowd = this.crowds.get(def.id);
    if (!crowd) {
      crowd = this.people(s);
      this.crowds.set(def.id, crowd);
      this.wire(s);
    }
    g.troupes.shop = crowd;
    this.basket = [];
    this.rest = null;
    this.fill();
    // Inside is for looking round: through his own eyes, unless he changes it.
    if (this.wasView < 0) this.wasView = g.view;
    if (g.headset.on !== "ar") g.view = 3;
    g.pitch = 0;
    const key = `in_${def.id}`;
    if (!g.save.flags[key]) {
      g.save.flags[key] = true;
      g.persist();
    }
    g.toast(def.style === "store" ? "Walk up to a shelf to look through it. Pay at the register." : "Look round. Anything framed on the wall has a story.", 4.5);
  }

  /** Back out on the street. Whatever he did not pay for goes back on the shelf. */
  private out() {
    const g = this.g;
    if (this.basket.length) g.toast("You put back what you didn't pay for.", 3);
    this.basket = [];
    this.fill();
    const d = SHOP_DOORS[this.at.id];
    g.sound.door();
    g.leave(d.x + Math.sin(d.out) * 1.2, d.z + Math.cos(d.out) * 1.2, d.out);
  }

  /** However he left. */
  left() {
    this.rest = null;
    this.held.visible = false;
    if (this.wasView >= 0) this.g.view = this.wasView;
    this.wasView = -1;
  }

  private people(s: ShopInside) {
    const { style, keeper } = this.at;
    const few = this.g.stage.quality === "low";
    const t = new Troupe(s.group, s.solids, 0.03, 211 + SHOPS.indexOf(this.at) * 7);
    t.paths = new Paths(s.bounds, s.solids);
    const k = RESIDENTS[keeper.art];
    t.post(k.art, k.height, { ...s.keeper, fx: s.till.x, fz: s.till.z, act: "serve" });
    s.seats.forEach((p, i) => {
      if (few && i % 2) return;
      const w = SITTERS[(i * 3 + SHOPS.indexOf(this.at)) % SITTERS.length]!;
      t.post(w.art, w.height, { ...p, act: "sit" });
    });
    const quiet = style === "home";
    const stops = t.stops(s.stops.map((p): Stop => ({ ...p, act: "watch", stay: [5, 13] })));
    const n = quiet ? 1 : Math.min(stops.length - 1, few ? 3 : style === "store" ? 7 : 5);
    for (let i = 0; i < n; i++) {
      const w = i === 0 && style === "store" ? RESIDENTS.groceries : EVERYONE[(i * 7 + SHOPS.indexOf(this.at) * 5) % EVERYONE.length]!;
      if (w.art !== k.art) t.roam(w.art, w.height, stops);
    }
    return t;
  }

  private wire(s: ShopInside) {
    const g = this.g;
    const { def } = s;
    const here = () => this.at === def;
    const spot = (x: number, z: number, r: number, label: string | (() => string), act: () => void) => g.addSpot("shop", x, z, r, label, act, here);
    spot(s.exit.x, s.exit.z, 1.5, "Back out to the street", () => this.out());
    def.shelves.forEach((sh, i) => {
      const p = s.shelves[i];
      if (p)
        spot(p.x, p.z, def.style === "diner" ? 0.95 : 1.25, `Look through: ${sh.name}`, () => {
          this.shelf = i;
          g.open("shelf");
        });
    });
    spot(s.till.x, s.till.z, 1.5, () => (this.basket.length ? `Pay at the register · $${this.total}` : `Talk to ${def.keeper.name}`), () => this.register());
    s.exhibits.forEach((p, i) => spot(p.x, p.z, 1.15, `Read: ${def.facts[i]!.title}`, () => this.read(i)));
    for (const e of s.extras) spot(e.x, e.z, e.r, e.label, () => this.play(e));
  }

  // ------------------------------------------------------------ buying

  get total() {
    return this.basket.reduce((a, w) => a + w.price, 0);
  }

  /** Over a counter he eats it there; off a shelf it goes in the basket. */
  served(w: Ware) {
    return !!w.eat && this.at.style !== "store";
  }

  pick(w: Ware) {
    const g = this.g;
    if (this.served(w)) {
      if (!g.spend(w.price)) return;
      this.own(w);
      g.feed(w.eat!);
      g.sound.crunch();
      g.troupes.shop?.serveAt(g.pos.x, g.pos.z);
      g.toast(w.line, 4);
      return;
    }
    if (this.basket.length >= 12) return g.toast("The basket's full. Take this lot to the register.");
    this.basket.push(w);
    g.sound.ui();
    this.fill();
    g.push();
  }

  putBack(id: string) {
    const i = this.basket.findIndex((w) => w.id === id);
    if (i < 0) return;
    this.basket.splice(i, 1);
    this.g.sound.ui();
    this.fill();
    this.g.push();
  }

  /** How many of these he has ever bought. */
  owned(w: Ware) {
    return this.g.save.best[`own_${w.id}`] ?? 0;
  }
  private own(w: Ware) {
    this.g.save.best[`own_${w.id}`] = this.owned(w) + 1;
    this.g.persist();
  }

  private register() {
    if (this.basket.length) return this.g.open("till");
    const { keeper } = this.at;
    this.g.say(keeper.name, keeper.hello[this.hello++ % keeper.hello.length]!);
    this.g.troupes.shop?.serveAt(this.g.pos.x, this.g.pos.z);
  }

  pay() {
    const g = this.g;
    const n = this.basket.length;
    if (!n || !g.spend(this.total)) return false;
    let eat = 0;
    for (const w of this.basket) {
      this.own(w);
      eat += w.eat ?? 0;
    }
    if (eat) g.feed(Math.min(eat, 300));
    this.basket = [];
    this.fill();
    g.troupes.shop?.serveAt(g.pos.x, g.pos.z);
    g.close();
    g.toast(`${n === 1 ? "One thing" : `${n} things`}, bagged up. ${this.at.keeper.name} says come back and see us.`, 4);
    return true;
  }

  // ------------------------------------------------------------ learning, and having a go

  private get learned() {
    return this.at.facts.filter((_, i) => this.g.save.flags[`fact_${this.at.id}_${i}`]).length;
  }

  private read(i: number) {
    const g = this.g;
    const { facts, id, name } = this.at;
    g.sound.ui();
    g.say(facts[i]!.title, facts[i]!.text);
    const key = `fact_${id}_${i}`;
    if (g.save.flags[key]) return;
    g.save.flags[key] = true;
    g.earn(0, 1, { quiet: true });
    if (this.learned === facts.length) {
      g.earn(0, 3, { quiet: true });
      g.toast(`You know the whole story of ${name} now. +${3 + 1} Respect`, 4.5);
    }
    g.persist();
  }

  private play(e: ShopExtra) {
    const g = this.g;
    if (e.id === "pew" || e.id === "chair") {
      const chair = e.id === "chair";
      // Down into the seat, facing the front, or the room.
      const to = e.id === "pew" ? { x: e.x - 2.6, z: e.z } : this.at.style === "diner" ? { x: e.x - 1.1, z: e.z - 0.78 } : { x: e.x, z: e.z - 1.1 };
      this.rest = { x: to.x, y: 1.18, z: to.z };
      g.camYaw = chair ? 0 : Math.PI;
      if (this.at.style === "diner") g.camYaw = 0.5;
      g.pitch = 0.05;
      g.toast("Look around as long as you like. Walk to get up.", 3.5);
      return g.sound.ui();
    }
    if (e.id === "organ" || e.id === "keys") {
      const riff = RIFFS[e.id];
      g.sound.pluck(riff[this.note++ % riff.length]!);
      if (this.note % riff.length === 0) {
        g.cheer(g.pos.x, g.pos.z, 12, 1.4);
        g.toast(e.id === "organ" ? "Somebody in the back says amen." : "That'll be the bridge.", 2.5);
      }
      return;
    }
    if (e.id === "drums") {
      g.sound.bounce(1.4);
      if (++this.note % 6 === 0) g.sound.crash(0.3);
      return;
    }
    if (e.id === "mic") {
      g.sound.cheer();
      g.cheer(g.pos.x, g.pos.z, 12, 1.8);
      const first = !g.save.flags[`sang_${this.at.id}`];
      g.save.flags[`sang_${this.at.id}`] = true;
      if (first) g.earn(0, 2, { quiet: true });
      g.persist();
      return g.toast("You stand where they stood, and let one go. The needle jumps. Session's at the street door if you want to cut a real one.", 5);
    }
    if (e.id === "jukebox") {
      g.sound.unlock();
      g.sound.pluck(this.note++);
      g.sound.pluck(this.note + 2);
      g.cheer(g.pos.x, g.pos.z, 10, 2.2);
      return g.toast(["A slow one from McLemore. The whole counter hums it.", "Something with horns. The cook turns it up.", "A blues so old nobody knows the name. Everybody knows the words."][this.note % 3]!, 3.5);
    }
    if (e.id === "fountain") {
      g.sound.quack();
      return g.toast(["They look you over. You'll do.", "The drake is in charge. Don't tell the hens.", "At five they walk the red carpet to the elevator, and nobody laughs. Well, everybody does."][this.note++ % 3]!, 3.5);
    }
    if (e.id === "stair") return g.say(this.at.keeper.name, "Ten stories, once you count what used to be the mail-order floors. They cut the light well right down through the concrete.");
    if (e.id === "pulpit") {
      g.camYaw = 0;
      g.cheer(g.pos.x, g.pos.z + 8, 16, 2);
      return g.toast("Every face in the room comes up to look at you. It is very quiet.", 4);
    }
    this.bowl();
  }

  /** One ball: it goes where he is stood, give or take. */
  private bowl() {
    const s = this.inside;
    if (!s?.lane || this.roll.t >= 0) return;
    const off = clamp(this.g.pos.x - s.lane.x, -0.42, 0.42) + (Math.random() - 0.5) * 0.3;
    this.roll = { t: 0, off, fell: 0 };
    s.lane.ball.visible = true;
    this.g.sound.roll();
  }

  private lane(dt: number, s: ShopInside) {
    const L = s.lane;
    if (!L || this.roll.t < 0) return;
    const r = this.roll;
    const was = r.t;
    r.t += dt;
    const long = L.from - L.pinZ;
    const k = r.t / 1.9;
    L.ball.position.set(L.x + r.off * Math.min(1, 0.3 + k * 0.7), 0.22, L.from - long * k - 0.2);
    L.ball.rotation.x -= dt * 26;
    L.ball.visible = k < 1.12;
    if (was < 1.9 && r.t >= 1.9) {
      // Dead centre takes the lot; the further out, the more are left standing.
      r.fell = Math.round(clamp(10.6 - Math.abs(r.off) * 19 + (Math.random() - 0.5) * 2, 0, 10));
      this.g.sound.pins(r.fell);
      if (r.fell === 10) {
        this.g.cheer(this.g.pos.x, this.g.pos.z, 12, 2);
        this.g.sound.cheer();
      }
      this.g.toast(r.fell === 10 ? `Strike! ${this.at.keeper.name} rings the bell.` : r.fell ? `${r.fell} down. Line your feet up with the middle of the lane.` : "Gutter ball. Nobody saw. Everybody saw.", 3.2);
    }
    L.pins.forEach((p, i) => {
      // The ones nearest the ball go first.
      const down = r.t >= 1.9 && (i * 7) % 10 < r.fell && r.t < 5;
      const t = clamp((r.t - 1.9 - i * 0.02) * 4, 0, 1);
      p.rotation.x = down ? -t * 1.5 : 0;
      p.rotation.z = down ? Math.sin(i * 5) * t : 0;
      p.position.y = 0.09 + (r.t > 5 ? Math.max(0, 1 - (r.t - 5) * 1.3) * 1.2 : 0);
      p.visible = !(down && r.t > 3.6);
    });
    if (r.t > 6) {
      r.t = -1;
      L.pins.forEach((p) => {
        p.visible = true;
        p.rotation.set(0, 0, 0);
      });
    }
  }

  // ------------------------------------------------------------ each frame

  /** Sat down: he looks round, and gets up when he goes to walk. True while he is still sat. */
  sitting(moved: boolean) {
    if (!this.rest) return false;
    const g = this.g;
    if (moved || g.input.hit("interact")) {
      this.rest = null;
      return false;
    }
    g.camYaw -= g.input.takeLook();
    g.pitch = clamp(g.pitch - g.input.takeLookY(), -1.2, 1.25);
    return true;
  }

  private fill() {
    for (const m of [...this.things.children] as THREE.Mesh[]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      this.things.remove(m);
    }
    this.basket.slice(-6).forEach((w, i) => {
      const t = wareTex(w);
      const m = new THREE.Mesh(wareGeo(w), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 }));
      m.scale.setScalar(0.62);
      m.position.set(-0.1 + (i % 3) * 0.1, 0.01, i < 3 ? -0.05 : 0.05);
      m.rotation.set(0, (i - 2) * 0.2, (i % 3) * 0.12 - 0.12);
      this.things.add(m);
    });
  }

  update(dt: number) {
    const s = this.inside;
    if (!s) return;
    s.pulse(this.g.time);
    this.lane(dt, s);
    const g = this.g;
    this.held.visible = g.eyes && !this.rest && this.basket.length > 0 && !g.overlay;
    if (!this.held.visible) return;
    const pace = Math.hypot(g.vel.x, g.vel.z);
    this.sway += (Math.sin(g.time * 7) * Math.min(pace, 5) * 0.01 - this.sway) * damp(8, dt);
    const cam = g.camera;
    _v.set(cam.aspect < 1 ? -0.13 : -0.36, -0.36 + this.sway * 0.4, -0.72).applyQuaternion(cam.quaternion).add(cam.position);
    this.held.position.copy(_v);
    this.held.quaternion.copy(cam.quaternion).multiply(_q.setFromEuler(new THREE.Euler(0.25, 0.35, this.sway)));
  }

  hud(): ShopHud | null {
    if (this.g.place !== "shop") return null;
    const basket: { id: string; n: number }[] = [];
    for (const w of this.basket) {
      const have = basket.find((b) => b.id === w.id);
      if (have) have.n++;
      else basket.push({ id: w.id, n: 1 });
    }
    return { id: this.at.id, name: this.at.name, keeper: this.at.keeper.name, shelf: this.shelf, basket, total: this.total, read: this.learned, facts: this.at.facts.length };
  }
}
