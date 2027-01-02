import * as THREE from "three";
import type { Card } from "../actors/card";
import { Troupe, type Stop } from "../actors/crowd";
import { EVERYONE, RESIDENTS, SITTERS } from "../assets/cast";
import { clamp, damp, dampAngle } from "../core/util";
import type { Game } from "../game";
import { carrier } from "../world/groceries";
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
  /** Gone past the scanner at the self-checkout, and what that comes to. */
  scanned: { id: string; n: number }[];
  due: number;
  read: number;
  facts: number;
};

const RIFFS: Record<"organ" | "keys", number[]> = { organ: [0, 3, 4, 6, 7, 6, 4, 3], keys: [0, 2, 3, 2, 5, 4, 2, 0, 6, 5] };
const ROOM_FOR = { basket: 12, cart: 30 };
type Holder = { group: THREE.Group; kind: "basket" | "cart"; card: Card; yaw: number };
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
  /** What he is putting it in, in a grocery. Anywhere else it is always a basket. */
  carry: "basket" | "cart" | null = null;
  /** At a self-checkout: how many of the things in his basket have gone past the scanner. */
  scanned = 0;
  private bagging = 0;
  private hello = 0;
  private note = 0;
  private roll = { t: -1, off: 0, fell: 0 };
  private held: Record<"basket" | "cart", THREE.Group>;
  private things = new THREE.Group();
  /** The shoppers' own baskets and carts. */
  private others = new Map<ShopId, Holder[]>();
  private yaw = 0;
  private sway = 0;

  constructor(private g: Game) {
    for (const def of SHOPS) {
      const d = SHOP_DOORS[def.id];
      g.addSpot("street", d.x, d.z, 2.3, def.door, () => this.enter(def.id));
    }
    this.held = { basket: carrier("basket", 0xc8262e), cart: carrier("cart", 0xc8262e) };
    for (const h of [this.held.basket, this.held.cart]) {
      h.visible = false;
      g.scene.add(h);
    }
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
    this.scanned = 0;
    this.carry = null;
    this.rest = null;
    this.tint(def.paint ?? 0xc8262e);
    this.fill();
    g.pitch = 0;
    const key = `in_${def.id}`;
    if (!g.save.flags[key]) {
      g.save.flags[key] = true;
      g.persist();
    }
    g.toast(def.style === "grocery" ? "Get a basket or a cart, fill it up, then see a cashier or ring it up yourself." : def.id === "gibsons" ? "Step up to the counter and order. What you buy is yours to eat." : def.style === "store" ? "Walk up to a shelf to look through it. Pay at the register." : "Look round. Anything framed on the wall has a story.", 4.5);
  }

  /** Back out on the street. Whatever he did not pay for goes back on the shelf. */
  private out() {
    const g = this.g;
    if (this.basket.length) g.toast("You put back what you didn't pay for.", 3);
    this.basket = [];
    this.scanned = 0;
    this.fill();
    const d = SHOP_DOORS[this.at.id];
    g.sound.door();
    g.leave(d.x + Math.sin(d.out) * 1.2, d.z + Math.cos(d.out) * 1.2, d.out);
  }

  /** However he left. */
  left() {
    this.rest = null;
    this.held.basket.visible = this.held.cart.visible = false;
  }

  /** The basket and the cart in the store's own colour. */
  private tint(color: number) {
    for (const h of [this.held.basket, this.held.cart]) {
      const m = (h.children[h === this.held.cart ? 1 : 0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.color.setHex(color);
      m.emissive.setHex(color);
    }
  }

  private people(s: ShopInside) {
    const { style, keeper } = this.at;
    const few = this.g.stage.quality === "low";
    const t = new Troupe(s.group, s.solids, 0.03, 211 + SHOPS.indexOf(this.at) * 7);
    t.paths = new Paths(s.bounds, s.solids);
    const k = RESIDENTS[keeper.art];
    t.post(k.art, k.height, { ...s.keeper, fx: s.till.x, fz: s.till.z, act: "serve" });
    const crew = (this.at.crew ?? []).map((id) => RESIDENTS[id]);
    s.crew.forEach((p, i) => crew[i] && t.post(crew[i].art, crew[i].height, { ...p, act: "serve" }));
    s.seats.forEach((p, i) => {
      if (few && i % 2) return;
      const w = SITTERS[(i * 3 + SHOPS.indexOf(this.at)) % SITTERS.length]!;
      t.post(w.art, w.height, { ...p, act: "sit" });
    });
    const quiet = style === "home";
    const stops = t.stops(s.stops.map((p): Stop => ({ ...p, act: "watch", stay: [5, 13] })));
    const n = quiet ? 1 : Math.min(stops.length - 1, few ? (style === "grocery" ? 5 : 3) : style === "grocery" ? 12 : style === "store" ? 7 : 5);
    const staff = new Set([k, ...crew].map((c) => c.art));
    const about = EVERYONE.filter((w) => !staff.has(w.art));
    for (let i = 0; i < n; i++) {
      const w = i === 0 && style === "store" ? RESIDENTS.groceries : about[(i * 7 + SHOPS.indexOf(this.at) * 5) % about.length]!;
      const card = t.roam(w.art, w.height, stops);
      // Everybody in a grocery has something to put it in: one in three pushes a cart.
      if (style !== "grocery") continue;
      const kind = i % 3 === 1 ? "cart" : "basket";
      const group = carrier(kind, this.at.paint ?? 0xc8262e);
      const wares = this.at.shelves.flatMap((sh) => sh.wares);
      for (let n = 0; n < (kind === "cart" ? 5 : 3); n++) group.add(this.thing(wares[(i * 5 + n * 7) % wares.length]!, n, kind));
      s.group.add(group);
      const all = this.others.get(this.at.id) ?? [];
      all.push({ group, kind, card, yaw: card.heading });
      this.others.set(this.at.id, all);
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
        spot(p.x, p.z, def.style === "diner" ? 0.95 : 1.25, def.style === "diner" ? `Order: ${sh.name}` : `Look through: ${sh.name}`, () => {
          this.shelf = i;
          g.open("shelf");
        });
    });
    spot(s.till.x, s.till.z, def.style === "grocery" ? 1.1 : 1.5, () => (this.basket.length ? `Pay at the register · $${this.total}` : def.style === "diner" ? `Order from ${def.keeper.name}` : `Talk to ${def.keeper.name}`), () => this.register());
    for (const p of s.lanes) spot(p.x, p.z, 1.1, () => (this.basket.length ? `Pay at the register · $${this.total}` : "Say hello to the cashier"), () => this.register(true));
    for (const p of s.selfs) spot(p.x, p.z, 0.95, () => (this.basket.length ? `Ring it up yourself · ${this.basket.length} to scan` : "Self-checkout: nothing to scan yet"), () => this.kiosk());
    for (const p of s.carriers) spot(p.x, p.z, 1.2, () => (this.carry === p.kind ? `Put the ${p.kind} back` : `Take a ${p.kind}`), () => this.take(p.kind));
    s.exhibits.forEach((p, i) => spot(p.x, p.z, 1.15, `Read: ${def.facts[i]!.title}`, () => this.read(i)));
    for (const e of s.extras) spot(e.x, e.z, e.r, e.label, () => this.play(e));
  }

  // ------------------------------------------------------------ buying

  get total() {
    return this.basket.reduce((a, w) => a + w.price, 0);
  }

  /** Over a counter he eats it there; off a shelf it goes in the basket. */
  served(w: Ware) {
    return !!w.eat && this.at.style !== "store" && this.at.style !== "grocery";
  }

  /** Along the counter to the next case. */
  look(i: number) {
    this.shelf = i;
    this.g.sound.ui();
    this.g.push();
  }

  pick(w: Ware) {
    const g = this.g;
    if (this.served(w)) {
      if (!g.spend(w.price)) return;
      this.own(w);
      g.troupes.shop?.serveAt(g.pos.x, g.pos.z);
      if (w.donuts) {
        g.close();
        g.donuts.buy(w);
        return g.push();
      }
      g.feed(w.eat!);
      g.sound.crunch();
      g.toast(w.line, 4);
      return;
    }
    if (this.at.style === "grocery" && !this.carry) {
      this.carry = "basket";
      g.toast("You pick up a basket on the way.", 2.5);
    }
    if (this.basket.length >= ROOM_FOR[this.kind]) return g.toast(this.kind === "cart" ? "That cart won't take another thing." : this.at.style === "grocery" ? "The basket's full. Get a cart, or take this lot to the checkout." : "The basket's full. Take this lot to the register.");
    this.basket.push(w);
    g.sound.ui();
    this.fill();
    g.push();
  }

  get kind() {
    return this.carry ?? "basket";
  }

  /** A basket off the pile or a cart out of the row; or back it goes, once it is empty. */
  private take(kind: "basket" | "cart") {
    const g = this.g;
    if (this.carry === kind) {
      if (this.basket.length) return g.toast("There's still something in it.");
      this.carry = null;
    } else if (kind === "basket" && this.basket.length > ROOM_FOR.basket) return g.toast("All that won't go in a basket.");
    else {
      this.carry = kind;
      this.yaw = g.heading;
    }
    if (kind === "cart") g.sound.clack();
    else g.sound.ui();
    this.fill();
    g.push();
  }

  /** Something off the shelf he is stood at, his own pick. */
  grab(shelf: string) {
    const wares = this.at.shelves.find((s) => s.name === shelf)?.wares;
    if (wares) this.pick(wares[Math.floor(Math.random() * wares.length)]!);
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

  private register(lane = false) {
    if (this.basket.length) return this.g.open("till");
    if (lane) {
      this.g.troupes.shop?.serveAt(this.g.pos.x, this.g.pos.z);
      return this.g.say("The cashier", ["Did you find everything all right?", "Paper or plastic?", "Twelve items or less on this one. I'm not counting. I am counting."][this.hello++ % 3]!);
    }
    const { keeper } = this.at;
    // Over a counter, whoever is behind it takes the order.
    if (this.at.style === "diner") {
      this.shelf = 0;
      this.g.troupes.shop?.serveAt(this.g.pos.x, this.g.pos.z);
      this.g.toast(`${keeper.name}: ${keeper.hello[this.hello++ % keeper.hello.length]!}`, 4);
      return this.g.open("shelf");
    }
    this.g.say(keeper.name, keeper.hello[this.hello++ % keeper.hello.length]!);
    this.g.troupes.shop?.serveAt(this.g.pos.x, this.g.pos.z);
  }

  /** Up to a machine with his things. */
  private kiosk() {
    if (!this.basket.length) return this.g.toast("Nothing to ring up. The shelves are behind you.");
    this.scanned = 0;
    this.bagging = 0;
    this.g.open("scan");
  }

  /** The next thing across the glass. Now and then the machine has an opinion. */
  scan(id?: string) {
    const g = this.g;
    if (this.bagging) {
      this.bagging = 0;
      g.troupes.shop?.serveAt(g.pos.x, g.pos.z);
      g.sound.ui();
      return g.push();
    }
    if (this.scanned >= this.basket.length) return;
    const i = id ? this.basket.findIndex((w, n) => n >= this.scanned && w.id === id) : this.scanned;
    if (i < 0) return;
    this.basket.splice(this.scanned, 0, ...this.basket.splice(i, 1));
    this.scanned++;
    g.sound.beep();
    if (this.scanned === 4 && this.basket.length > 4) {
      this.bagging = 1;
      g.sound.bad();
    }
    g.push();
  }
  /** The light on the stick has gone amber. */
  get stuck() {
    return this.bagging > 0;
  }

  pay() {
    const g = this.g;
    const self = g.overlay === "scan";
    if (self && this.scanned < this.basket.length) return false;
    const n = this.basket.length;
    if (!n || !g.spend(this.total)) return false;
    let eat = 0;
    for (const w of this.basket) {
      this.own(w);
      eat += w.eat ?? 0;
    }
    if (eat) g.feed(Math.min(eat, 300));
    this.basket = [];
    this.scanned = 0;
    this.fill();
    g.troupes.shop?.serveAt(g.pos.x, g.pos.z);
    g.close();
    g.toast(self ? `${n === 1 ? "One thing" : `${n} things`}, rung up and bagged by nobody but you.` : `${n === 1 ? "One thing" : `${n} things`}, bagged up. ${this.at.keeper.name} says come back and see us.`, 4);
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
    // Getting up takes the whole press: the seat is still in reach, and he would sit straight back down.
    const up = g.input.hit("interact");
    if (moved || up) {
      this.rest = null;
      return up;
    }
    g.camYaw -= g.input.takeLook();
    g.pitch = clamp(g.pitch - g.input.takeLookY(), -1.2, 1.25);
    return true;
  }

  /** One thing lying in a basket or a cart, the `i`th in. */
  private thing(w: Ware, i: number, kind: "basket" | "cart") {
    const t = wareTex(w);
    const m = new THREE.Mesh(wareGeo(w), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 }));
    if (kind === "basket") {
      m.scale.setScalar(0.62);
      m.position.set(-0.1 + (i % 3) * 0.1, 0.01, i % 6 < 3 ? -0.05 : 0.05);
      m.rotation.set(0, ((i % 6) - 2) * 0.2, (i % 3) * 0.12 - 0.12);
    } else {
      m.scale.setScalar(0.9);
      m.position.set(((i % 2) - 0.5) * 0.24, 0.54 + Math.floor(i / 6) * 0.16, 0.24 - (Math.floor(i / 2) % 3) * 0.24);
      m.rotation.set(0, (i * 1.3) % 0.7, ((i * 5) % 3) * 0.14 - 0.14);
    }
    return m;
  }

  private fill() {
    for (const m of [...this.things.children] as THREE.Mesh[]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      this.things.remove(m);
    }
    const kind = this.kind;
    this.held[kind].add(this.things);
    this.basket.slice(kind === "cart" ? -14 : -6).forEach((w, i) => this.things.add(this.thing(w, i, kind)));
  }

  /**
   * A basket hangs from the hand at somebody's side; a cart goes ahead of them, and swings round
   * beside them when they stop at a shelf. `yaw` is the way they are turned.
   */
  private hang(o: THREE.Group, kind: "basket" | "cart", x: number, y: number, z: number, yaw: number, tall: number, moving: boolean, sway: number, was: number) {
    const cam = this.g.camera.position;
    if (kind === "cart") {
      const to = moving ? yaw : yaw + Math.PI / 2;
      const at = dampAngle(was, to, 0.14);
      o.position.set(x + Math.sin(at) * 0.72, y, z + Math.cos(at) * 0.72);
      o.rotation.set(0, at, 0);
      return at;
    }
    // People are drawn flat to the lens, so their side is the picture's side.
    const dx = cam.x - x;
    const dz = cam.z - z;
    const d = Math.hypot(dx, dz) || 1;
    const k = tall / 1.8;
    o.position.set(x + (dz / d) * 0.36 * k + (dx / d) * 0.1, y + 0.42 * k, z - (dx / d) * 0.36 * k + (dz / d) * 0.1);
    o.rotation.set(0, Math.atan2(dx, dz) + 0.35, sway);
    return was;
  }

  update(dt: number) {
    const s = this.inside;
    if (!s) return;
    s.pulse(this.g.time);
    this.lane(dt, s);
    const g = this.g;
    for (const o of this.others.get(this.at.id) ?? []) {
      const p = o.card.group.position;
      o.group.visible = o.card.group.visible;
      if (o.group.visible) o.yaw = this.hang(o.group, o.kind, p.x, 0, p.z, o.card.heading, o.card.height, o.card.speed > 0.2, Math.sin(g.time * 7 + p.x) * 0.05 * Math.min(1, o.card.speed), o.yaw);
    }
    const kind = this.kind;
    const has = !this.rest && (!!this.carry || this.basket.length > 0);
    this.held.basket.visible = has && kind === "basket" && (!g.eyes || (this.basket.length > 0 && !g.overlay));
    this.held.cart.visible = has && kind === "cart";
    if (!has) return;
    const pace = Math.hypot(g.vel.x, g.vel.z);
    this.sway += (Math.sin(g.time * 7) * Math.min(pace, 5) * 0.01 - this.sway) * damp(8, dt);
    const held = this.held[kind];
    if (!g.eyes || kind === "cart") {
      this.yaw = this.hang(held, kind, g.pos.x, 0, g.pos.z, g.heading, 1.8, pace > 0.6 || g.eyes, this.sway, this.yaw);
      return;
    }
    const cam = g.camera;
    _v.set(cam.aspect < 1 ? -0.13 : -0.36, -0.36 + this.sway * 0.4, -0.72).applyQuaternion(cam.quaternion).add(cam.position);
    held.position.copy(_v);
    held.quaternion.copy(cam.quaternion).multiply(_q.setFromEuler(new THREE.Euler(0.25, 0.35, this.sway)));
  }

  hud(): ShopHud | null {
    if (this.g.place !== "shop") return null;
    const count = (wares: Ware[]) => {
      const list: { id: string; n: number }[] = [];
      for (const w of wares) {
        const have = list.find((b) => b.id === w.id);
        if (have) have.n++;
        else list.push({ id: w.id, n: 1 });
      }
      return list;
    };
    const past = this.basket.slice(0, this.scanned);
    return { id: this.at.id, name: this.at.name, keeper: this.at.keeper.name, shelf: this.shelf, basket: count(this.basket), total: this.total, scanned: count(past), due: past.reduce((a, w) => a + w.price, 0), read: this.learned, facts: this.at.facts.length };
  }
}
