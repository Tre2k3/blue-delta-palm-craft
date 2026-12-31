import * as THREE from "three";
import type { HudState } from "../core/types";
import { clamp, damp, wrapAngle } from "../core/util";
import type { Activity, Game } from "../game";
import { standHeight } from "../world/ground";
import { skateHeight, skateLayout, type SkateRail } from "../world/lost";
import { SKATE_PLAZA, inRect } from "../world/map";

/** A run at the plaza, seconds. */
const RUN = 60;
const CRUISE = 7;
const TOP = 11;
const TURN = 2.5;
const ROLL = 0.22;
const GRAVITY = 15;
/** What the ramps pull back with: a little under true, so a good push carries him to the coping. */
const SLOPE_PULL = 9;
const POP = 5.2;
/** The deck rides this high over whatever is under the wheels. */
const DECK = 0.12;

const _eye = new THREE.Vector3();
const _at = new THREE.Vector3();

/** A board: a maple deck with its kicked ends, grip on top, two trucks and four wheels. */
function board() {
  const g = new THREE.Group();
  const deck = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.85 });
  const ply = new THREE.MeshStandardMaterial({ color: 0xffd23a, roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.8, roughness: 0.3 });
  const urethane = new THREE.MeshStandardMaterial({ color: 0xff4fd8, roughness: 0.5 });
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.62), deck);
  mid.position.y = 0.1;
  const under = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.6), ply);
  under.position.y = 0.088;
  g.add(mid, under);
  for (const s of [-1, 1]) {
    const kick = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.14), deck);
    kick.position.set(0, 0.12, s * 0.37);
    kick.rotation.x = -s * 0.35;
    g.add(kick);
    const truck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.05), steel);
    truck.position.set(0, 0.065, s * 0.22);
    g.add(truck);
    for (const w of [-0.09, 0.09]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10).rotateZ(Math.PI / 2), urethane);
      wheel.position.set(w, 0.03, s * 0.22);
      g.add(wheel);
    }
  }
  return g;
}

/** The nearest point on a rail to a spot, how far it is, and how far along. */
function onRail(r: SkateRail, x: number, z: number) {
  const dx = r.x1 - r.x0;
  const dz = r.z1 - r.z0;
  const len2 = dx * dx + dz * dz;
  const t = clamp(((x - r.x0) * dx + (z - r.z0) * dz) / len2, 0, 1);
  const px = r.x0 + dx * t;
  const pz = r.z0 + dz * t;
  return { t, d: Math.hypot(x - px, z - pz), px, pz };
}

/**
 * A run at the skate plaza beside the Tower on Lamar. W pushes, A and D carve, Space pops an
 * ollie, E flips the board while he is in the air. He rides up the ramps and down them again,
 * slower going up and quicker coming down: with the speed he goes up a quarter pipe and out over
 * the coping, turns in the air and drops back in; without it he rolls up as far as it takes him,
 * swings the board round and rides down. Land on the rail or the ledge and he grinds it. A
 * minute, then the tally.
 */
export class SkatePark implements Activity {
  hints: [string, string][] = [
    ["W / A / D", "Push and carve"],
    ["Space", "Ollie"],
    ["E", "Kickflip, in the air"],
    ["Q", "Step off"],
  ];
  private on = false;
  private left = RUN;
  private speed = 0;
  private heading = 0;
  private y = 0;
  private vy = 0;
  private air = false;
  private airTime = 0;
  /** How steep it is under the board the way he is going: nose up is above 0. */
  private pitch = 0;
  /** How long the air off a quarter pipe lasts, and the turn he makes in it, or at the top of a roll that ran out. */
  private hang = 1;
  private turnLeft = 0;
  /** Foot down, pushing: until he is up to speed. */
  private pushing = false;
  /** The lens swings out to the side on a ramp, to see him go up it. */
  private swing = 0;
  private nose = 0;
  private flip = 0;
  private flipped = false;
  /** Up a quarter pipe and over the coping: straight up and down, turned round on the way. */
  private vert = false;
  private grind: { rail: SkateRail; dir: number; t: number } | null = null;
  private points = 0;
  private tricks = 0;
  private best = 0;
  private bails = 0;
  private call = "";
  private callLeft = 0;
  private look = new THREE.Vector3();
  private readonly deck = board();
  private readonly layout = skateLayout(SKATE_PLAZA);

  constructor(
    private g: Game,
    parent: THREE.Object3D,
  ) {
    this.deck.visible = false;
    parent.add(this.deck);
  }

  start() {
    const g = this.g;
    const P = SKATE_PLAZA;
    this.on = true;
    this.left = RUN;
    this.speed = 0;
    this.y = 0;
    this.vy = 0;
    this.air = this.vert = false;
    this.grind = null;
    this.points = this.tricks = this.best = this.bails = 0;
    this.pitch = this.turnLeft = this.swing = 0;
    this.pushing = false;
    // Lined up with the far quarter pipe, with a clear run at it.
    g.pos.x = P.minX + 9;
    g.pos.z = (P.minZ + P.maxZ) / 2 - 6;
    this.heading = Math.PI / 2;
    g.heading = this.heading;
    g.camYaw = this.heading;
    g.benji.pose = null;
    this.deck.visible = true;
    this.say("Hold W and ride up the ramp", 3);
    this.frame(0, true);
    g.push();
  }

  private say(text: string, seconds = 1.2) {
    this.call = text;
    this.callLeft = seconds;
    this.g.push();
  }

  private score(name: string, pts: number) {
    this.points += pts;
    this.tricks++;
    this.best = Math.max(this.best, pts);
    this.say(`${name}  +${pts}`, 1.1);
    this.g.sound.ui();
    this.g.buzz(14);
  }

  /** Pop: off the ground, or off the end of a grind. Also what the tests call. */
  ollie() {
    if (!this.on || this.air) return false;
    this.air = true;
    this.vy = POP + (this.grind ? 0.6 : 0);
    this.airTime = 0;
    this.flipped = false;
    this.flip = 0;
    this.grind = null;
    this.g.sound.step();
    return true;
  }

  /** A kickflip, if he is high enough off the ground to turn the board under him. */
  kickflip() {
    if (!this.on || !this.air || this.flipped || this.flip > 0) return false;
    this.flip = 0.42;
    this.flipped = true;
    this.g.sound.whoosh();
    return true;
  }

  update(dt: number) {
    const g = this.g;
    if (!this.on) return;
    if (this.callLeft > 0) {
      this.callLeft -= dt;
      if (this.callLeft <= 0) {
        this.call = "";
        g.push();
      }
    }
    this.left -= dt;
    if (this.left <= 0) return this.done();
    const input = g.input;
    const m = input.move();
    if (input.hit("action")) this.ollie();
    if (input.hit("interact")) this.kickflip();
    const P = SKATE_PLAZA;
    const ramps = this.layout.ramps;

    if (this.grind) {
      // Along the rail, the way he landed on it, until it runs out.
      const r = this.grind.rail;
      const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
      this.grind.t += (this.grind.dir * Math.max(this.speed, 3) * dt) / len;
      this.points += Math.round(140 * dt);
      const t = this.grind.t;
      g.pos.x = r.x0 + (r.x1 - r.x0) * clamp(t, 0, 1);
      g.pos.z = r.z0 + (r.z1 - r.z0) * clamp(t, 0, 1);
      this.y = r.h;
      if (t <= 0 || t >= 1) {
        this.grind = null;
        this.air = true;
        this.vy = 1.5;
        this.airTime = 0;
        this.score(r.ledge ? "LEDGE GRIND" : "RAIL GRIND", 120);
      }
    } else {
      if (!this.air) {
        this.heading = wrapAngle(this.heading - m.x * TURN * dt * (0.6 + 0.4 * clamp(this.speed / TOP, 0, 1)));
        // Pushing is for the flat: on a ramp he rides what he has.
        if (m.y < 0.2 || Math.abs(this.pitch) > 0.1 || this.speed >= CRUISE - 0.12) this.pushing = false;
        else if (this.speed < CRUISE - 0.4) this.pushing = true;
        if (this.pushing) this.speed = Math.min(CRUISE, this.speed + 4.6 * dt);
        if (m.y < -0.2) this.speed = Math.max(0, this.speed - 6 * dt);
        // Leaning into it he holds the pace a quarter pipe needs; let go and he rolls to a stop.
        if (m.y < 0.2 || this.speed > CRUISE) this.speed = Math.max(0, this.speed - this.speed * ROLL * dt);
      } else if (!this.vert) this.heading = wrapAngle(this.heading - m.x * TURN * 0.4 * dt);
      const before = skateHeight(ramps, g.pos.x, g.pos.z);
      const x0 = g.pos.x;
      const z0 = g.pos.z;
      if (!this.vert) {
        // Along the slope, so the steeper it is the less ground he covers.
        const flat = this.air ? 1 : Math.cos(this.pitch);
        g.pos.x += Math.sin(this.heading) * this.speed * flat * dt;
        g.pos.z += Math.cos(this.heading) * this.speed * flat * dt;
      }
      // The edge of the plaza.
      const onQuarter = ramps.some((r) => r.kind === "quarter" && inRect(r, g.pos.x, g.pos.z));
      if (!onQuarter && !inRect(P, g.pos.x, g.pos.z, -0.4)) {
        g.pos.x = clamp(g.pos.x, P.minX + 0.4, P.maxX - 0.4);
        g.pos.z = clamp(g.pos.z, P.minZ + 0.4, P.maxZ - 0.4);
        this.heading = wrapAngle(this.heading + Math.PI);
        this.speed *= 0.4;
      }
      let under = skateHeight(ramps, g.pos.x, g.pos.z);
      if (!this.air) {
        if (under - before > 0.3) {
          // The back or the side of a ramp: a wall, not a way up.
          g.pos.x = x0;
          g.pos.z = z0;
          under = before;
          this.heading = wrapAngle(this.heading + Math.PI);
          if (this.speed > 3) {
            g.sound.crash(0.2);
            g.buzz(20);
          }
          this.speed *= 0.35;
        }
        // Up a ramp the climb takes speed off him; down one it gives it all back.
        const rise = under - before;
        const q = ramps.find((r) => r.kind === "quarter" && inRect(r, g.pos.x, g.pos.z));
        const drop = before - under > 0.25;
        const left = this.speed * this.speed - (drop ? 0 : 2 * SLOPE_PULL * rise);
        if (q && under > q.h * 0.9 && this.pitch > 0.3 && left > 1) {
          // Out over the coping: up, round, and back in.
          this.speed = Math.sqrt(left);
          this.air = this.vert = true;
          this.vy = 2.4 + this.speed * 0.75;
          this.hang = (2 * this.vy) / GRAVITY;
          this.airTime = 0;
          this.flipped = false;
          this.y = under;
          g.sound.whoosh();
        } else if (left <= 0.04 && this.pitch > 0.1) {
          // As far up as it takes him: the board comes round and he rides back down.
          g.pos.x = x0;
          g.pos.z = z0;
          this.heading = wrapAngle(this.heading + Math.PI);
          this.pitch = -this.pitch;
          this.turnLeft = 0.45;
          this.speed = 0.5;
          this.y = before;
          if (q && before > 0.8) this.score("KICKTURN", 40);
        } else if (drop && this.speed > 2) {
          // Off the lip of a kicker: launched.
          this.air = true;
          this.vy = 2 + this.speed * 0.36;
          this.airTime = 0;
          this.flipped = false;
          this.y = before;
        } else {
          this.speed = Math.min(TOP, Math.sqrt(Math.max(0, left)));
          this.y = under;
        }
      }
      if (this.air) {
        this.airTime += dt;
        this.vy -= GRAVITY * dt;
        this.y += this.vy * dt;
        // Coming down on a rail he lines up with: lock in.
        if (this.vy < 0 && !this.vert)
          for (const r of this.layout.rails) {
            const o = onRail(r, g.pos.x, g.pos.z);
            if (o.d < 0.55 && o.t > 0.02 && o.t < 0.98 && Math.abs(this.y - r.h) < 0.35) {
              const along = Math.atan2(r.x1 - r.x0, r.z1 - r.z0);
              const da = wrapAngle(this.heading - along);
              if (Math.abs(da) < 0.7 || Math.abs(da) > Math.PI - 0.7) {
                const dir = Math.abs(da) < Math.PI / 2 ? 1 : -1;
                this.grind = { rail: r, dir, t: o.t };
                this.heading = dir > 0 ? along : wrapAngle(along + Math.PI);
                this.air = false;
                this.y = r.h;
                this.say(r.ledge ? "50-50 ON THE LEDGE" : "BOARDSLIDE", 0.9);
                g.sound.board();
                break;
              }
            }
          }
        const ground = skateHeight(ramps, g.pos.x, g.pos.z);
        if (this.air && this.y <= ground) this.land(ground);
      }
      // The rails and the ledge are in the way if he rolls into them on the ground.
      if (!this.air && !this.grind)
        for (const r of this.layout.rails) {
          const o = onRail(r, g.pos.x, g.pos.z);
          if (o.d < 0.45 && o.t > 0 && o.t < 1 && this.y < r.h - 0.1) {
            const nx = (g.pos.x - o.px) / (o.d || 1);
            const nz = (g.pos.z - o.pz) / (o.d || 1);
            g.pos.x = o.px + nx * 0.46;
            g.pos.z = o.pz + nz * 0.46;
            this.speed *= 0.5;
          }
        }
    }
    this.flip = Math.max(0, this.flip - dt);

    // The board lies along whatever is under it.
    const E = 0.22;
    const sx = Math.sin(this.heading) * E;
    const sz = Math.cos(this.heading) * E;
    const here = skateHeight(ramps, g.pos.x, g.pos.z);
    const ahead = skateHeight(ramps, g.pos.x + sx, g.pos.z + sz);
    const behind = skateHeight(ramps, g.pos.x - sx, g.pos.z - sz);
    // At the lip of a kicker one side drops away: go by the side that is still ramp.
    const up = Math.abs(ahead - here) > 0.5 ? 0 : ahead - here;
    const down = Math.abs(here - behind) > 0.5 ? 0 : here - behind;
    const slope = this.grind ? 0 : Math.atan2(Math.abs(up) > Math.abs(down) ? up : down, E);
    let nose = slope;
    let face = this.heading;
    if (this.vert) {
      // Nose to the sky on the way up, level and side on at the top, nose down coming back.
      const u = clamp(this.airTime / this.hang, 0, 1);
      nose = Math.cos(u * Math.PI) * 1.25;
      face = this.heading + Math.PI * u * u * (3 - 2 * u);
    } else if (this.air) nose = clamp(this.vy * 0.09, -0.25, 0.4);
    else if (this.turnLeft > 0) {
      const u = 1 - this.turnLeft / 0.45;
      face = this.heading - Math.PI * (1 - u);
      nose = slope * (2 * u - 1);
    }
    this.turnLeft = Math.max(0, this.turnLeft - dt);
    if (!this.air) this.pitch = slope;
    this.nose += (nose - this.nose) * (this.vert || this.turnLeft > 0 ? 1 : damp(18, dt));

    // Where he stands, and the board under him.
    const base = standHeight(g.pos.x, g.pos.z);
    // Side on to the board as anybody rides one; round to the front to push.
    g.heading = this.pushing ? face : face - Math.PI / 2;
    g.benji.lift = this.y + DECK;
    g.benji.speed = this.pushing ? 2.2 : 0;
    // He leans with the board: back going up, forward coming down, as seen from where the lens is.
    const lens = Math.atan2(g.camera.position.x - g.pos.x, g.camera.position.z - g.pos.z);
    g.benji.tilt = clamp(-m.x * this.speed * 0.03, -0.2, 0.2) * Math.abs(Math.cos(face - lens)) + this.nose * 0.8 * Math.sin(face - lens);
    g.benji.pose = this.air && this.airTime > 0.15 && g.benji.has("cheer") ? "cheer" : null;
    this.deck.position.set(g.pos.x, base + this.y, g.pos.z);
    this.deck.rotation.set(-this.nose, face, 0, "YXZ");
    if (this.flip > 0) this.deck.rotation.z = (1 - this.flip / 0.42) * Math.PI * 2;
    g.live.meter = clamp(this.speed / TOP, 0, 1);
    g.live.sweetLo = 0.6;
    g.live.sweetHi = 1;
    this.frame(dt, false);
  }

  private land(ground: number) {
    const t = this.airTime;
    this.air = false;
    this.y = ground;
    this.vy = 0;
    if (this.flip > 0.12) {
      // Still turning when he came down: off the board.
      this.bails++;
      this.speed *= 0.2;
      this.say("BAIL!", 1);
      this.g.sound.crash(0.3);
      this.vert = false;
      return;
    }
    if (this.vert) {
      this.vert = false;
      this.heading = wrapAngle(this.heading + Math.PI);
      this.pitch = -0.9;
      this.speed = Math.max(this.speed, 1.5);
      this.score(this.flipped ? "KICKFLIP AIR" : "AIR", Math.round(100 + t * 120 + (this.flipped ? 150 : 0)));
      return;
    }
    if (t > 0.3) this.score(this.flipped ? "KICKFLIP" : t > 0.7 ? "BIG AIR" : "OLLIE", Math.round((this.flipped ? 160 : 40) + t * 90));
    this.g.sound.step();
  }

  private frame(dt: number, snap: boolean) {
    const g = this.g;
    // Up on a ramp the lens stays out on the flat, looking at it, until he has ridden back down.
    if (!this.vert && Math.abs(this.pitch) < 0.12) g.camYaw = snap ? this.heading : g.camYaw + wrapAngle(this.heading - g.camYaw) * damp(3, dt);
    const out = this.vert || (Math.abs(this.pitch) > 0.12 && !this.air) ? 0.95 : 0;
    this.swing = snap ? 0 : this.swing + (out - this.swing) * damp(out ? 4 : 1.6, dt);
    const yaw = g.camYaw + this.swing;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const base = standHeight(g.pos.x, g.pos.z);
    _eye.set(g.pos.x - fx * 5.6, base + 2.8 + this.y * 0.5, g.pos.z - fz * 5.6);
    const lead = 3 * (1 - this.swing * 0.8);
    _at.set(g.pos.x + fx * lead, base + 1 + this.y * 0.8, g.pos.z + fz * lead);
    const k = snap ? 1 : damp(6, dt);
    g.camera.position.lerp(_eye, k);
    this.look.lerp(_at, k);
    if (snap) this.look.copy(_at);
    g.camera.lookAt(this.look);
  }

  private clear() {
    const g = this.g;
    this.on = false;
    this.deck.visible = false;
    g.benji.lift = 0;
    g.benji.pose = null;
    g.benji.tilt = 0;
    g.live.meter = 0;
  }

  private done() {
    const g = this.g;
    this.clear();
    const score = this.points;
    const best = g.save.best.skatepark ?? 0;
    const record = score > best;
    if (record) g.save.best.skatepark = score;
    const pay = Math.round(score / 45);
    const respect = score >= 1500 ? 2 : score >= 700 ? 1 : 0;
    g.earn(pay, respect, { quiet: true });
    g.end("walk");
    g.showResults(
      {
        title: score >= 1500 ? "SPONSOR ME" : score >= 700 ? "CLEAN LINES" : "SESSION OVER",
        sub: "Skate Plaza · The Tower on Lamar",
        rows: [
          ["Tricks landed", `${this.tricks}`],
          ["Best trick", `${this.best}`],
          ["Bails", `${this.bails}`],
          ["Score", `${score}`],
          ["Best", `${Math.max(best, score)}`],
        ],
        pay,
        respect,
        tickets: 0,
        record,
        again: "Skate again",
        win: score >= 1500,
      },
      () => g.skatePlaza(),
      () => {},
    );
  }

  quit() {
    this.clear();
    this.g.end("walk");
  }

  hud(h: HudState) {
    const best = this.g.save.best.skatepark ?? 0;
    h.machine = {
      name: "Skate Plaza",
      stats: [
        ["Time", `${Math.ceil(Math.max(0, this.left))}`, "#ffd23a"],
        ["Tricks", `${this.tricks}`, "#39ff14"],
        ["Score", `${this.points}`],
        ["Best", best > 0 ? `${best}` : "-", "#f4d77a"],
      ],
      call: this.call,
      meter: true,
      act: "Ollie",
    };
  }

  /** For the tests. */
  get state() {
    return { on: this.on, speed: this.speed, y: this.y, pitch: this.pitch, vert: this.vert, air: this.air, grind: !!this.grind, points: this.points, tricks: this.tricks, left: this.left };
  }
}
