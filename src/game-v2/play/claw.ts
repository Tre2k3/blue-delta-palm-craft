import * as THREE from "three";
import type { HudState } from "../core/types";
import { clamp, damp, lerp } from "../core/util";
import type { Game } from "../game";
import { Machine } from "./floor";

type Plush = { mesh: THREE.Group; x: number; y: number; z: number; r: number; name: string; tickets: number; vy: number; won: boolean };

const KINDS = [
  { name: "Bear", color: 0xc98a4a, ears: "round", tickets: 6 },
  { name: "Pink bunny", color: 0xff8ad8, ears: "long", tickets: 7 },
  { name: "Green frog", color: 0x4cc84a, ears: "eyes", tickets: 6 },
  { name: "Tiger", color: 0xff9a2a, ears: "round", tickets: 8 },
  { name: "Blue cat", color: 0x4a9aff, ears: "point", tickets: 7 },
  { name: "Gold duck", color: 0xffd23a, ears: "bill", tickets: 15 },
] as const;

const REST = 0.98;

/** The claw. Line it up, drop it, and hope: dead centre holds, a bad grab lets go on the way home. */
export class ClawMachine extends Machine {
  hints: [string, string][] = [
    ["W A S D", "Move the claw"],
    ["Space", "Drop it"],
    ["Q", "Walk away"],
  ];
  private rig = new THREE.Group();
  private cable: THREE.Mesh;
  private fingers: THREE.Group[] = [];
  private toys: Plush[] = [];
  private x = 0;
  private z = 0;
  private y = 0;
  private open = 1;
  private phase: "aim" | "down" | "grab" | "up" | "home" | "release" | "done" = "aim";
  private t = 0;
  private clock = 14;
  private tries = 3;
  private won = 0;
  private tickets = 0;
  private held: Plush | null = null;
  private slipAt = 2;
  private carry = 0;
  private cam = new THREE.Vector3();
  private at = new THREE.Vector3();

  constructor(g: Game) {
    super(g);
    const c = g.rooms.fun.claw;
    const steel = new THREE.MeshStandardMaterial({ color: 0xd4dae0, roughness: 0.22, metalness: 0.85 });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.1, 14), steel);
    this.rig.add(hub);
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group();
      const turn = new THREE.Group();
      turn.rotation.y = (i / 3) * Math.PI * 2;
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.014), steel);
      a.position.set(0, -0.07, 0.045);
      a.rotation.x = -0.6;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.014), steel);
      b.position.set(0, -0.175, 0.07);
      b.rotation.x = 0.45;
      arm.add(a, b);
      turn.add(arm);
      this.rig.add(turn);
      this.fingers.push(arm);
    }
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6), steel);
    g.rooms.fun.group.add(this.rig, this.cable);
    // The pile: two layers, laid out so every one can be got at.
    for (let i = 0; i < 17; i++) {
      const k = KINDS[i === 9 ? 5 : i % 5]!;
      const toy = this.sew(k);
      const row = Math.floor(i / 5);
      const x = clamp(-c.hw + 0.17 + (i % 5) * 0.225 + (row % 2) * 0.1, -c.hw + 0.13, c.hw - 0.13);
      const z = -c.hd + 0.16 + row * 0.25 + ((i * 7) % 3) * 0.02;
      if (x > c.chute.x - 0.24 && z < c.chute.z + 0.24) {
        this.toys.push({ mesh: toy, x: x - 0.34, y: REST + 0.16, z: z + 0.3, r: 0.1, name: k.name, tickets: k.tickets, vy: 0, won: false });
      } else this.toys.push({ mesh: toy, x, y: REST, z, r: 0.1, name: k.name, tickets: k.tickets, vy: 0, won: false });
      toy.rotation.set(((i * 13) % 7) * 0.09 - 0.25, Math.PI + ((i * 29) % 11) * 0.12 - 0.6, ((i * 17) % 7) * 0.1 - 0.3);
      g.rooms.fun.group.add(toy);
    }
    this.reset();
    this.place();
  }

  private sew(k: (typeof KINDS)[number]) {
    const fur = new THREE.MeshStandardMaterial({ color: k.color, roughness: 0.95, emissive: k.color, emissiveIntensity: 0.12 });
    const pale = new THREE.MeshStandardMaterial({ color: 0xfff2de, roughness: 0.95, emissive: 0xfff2de, emissiveIntensity: 0.1 });
    const ink = new THREE.MeshBasicMaterial({ color: 0x140c0c });
    const g = new THREE.Group();
    const ball = (r: number, x: number, y: number, z: number, m: THREE.Material, sy = 1, sz = 1) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m);
      s.position.set(x, y, z);
      s.scale.set(1, sy, sz);
      g.add(s);
    };
    ball(0.085, 0, 0, 0, fur, 1.05);
    ball(0.055, 0, -0.005, 0.045, pale, 1.1, 0.7);
    ball(0.075, 0, 0.13, 0.01, fur);
    for (const s of [-1, 1]) {
      ball(0.032, s * 0.085, 0.02, 0.02, fur, 1.4);
      ball(0.036, s * 0.055, -0.075, 0.05, fur, 0.9, 1.3);
      ball(0.0105, s * 0.028, 0.148, 0.078, ink);
      if (k.ears === "round") ball(0.028, s * 0.055, 0.19, 0, fur);
      if (k.ears === "long") ball(0.022, s * 0.034, 0.235, -0.005, fur, 2.8);
      if (k.ears === "eyes") ball(0.027, s * 0.04, 0.195, 0.03, pale);
      if (k.ears === "point") {
        const e = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.06, 4), fur);
        e.position.set(s * 0.046, 0.205, 0);
        g.add(e);
      }
    }
    if (k.ears === "bill") ball(0.03, 0, 0.12, 0.085, new THREE.MeshStandardMaterial({ color: 0xff8a1e, roughness: 0.7 }), 0.4, 1.3);
    else ball(0.026, 0, 0.115, 0.068, pale, 0.8);
    return g;
  }

  private reset() {
    this.phase = "aim";
    this.t = 0;
    this.clock = 14;
    this.held = null;
    this.open = 1;
    this.y = this.top();
  }

  private top() {
    return this.g.rooms.fun.claw.top - 0.24;
  }

  start() {
    this.tries = 3;
    this.won = this.tickets = 0;
    this.x = 0;
    this.z = 0.1;
    this.reset();
    for (const p of this.toys) {
      p.won = false;
      p.mesh.visible = true;
    }
    this.g.benji.visible = false;
    this.say("Line it up", 1.6);
    this.frame(0, true);
  }

  update(dt: number) {
    const g = this.g;
    const c = g.rooms.fun.claw;
    const floor = REST + 0.2;
    this.tickCall(dt);
    this.t += dt;
    if (this.phase === "aim") {
      const m = g.input.move();
      // He stands with his back to the room: right on the stick is right on the glass.
      this.x = clamp(this.x - m.x * dt * 0.62, -c.hw + 0.12, c.hw - 0.12);
      this.z = clamp(this.z + m.y * dt * 0.62, -c.hd + 0.12, c.hd - 0.12);
      if (Math.hypot(m.x, m.y) > 0.2 && Math.floor(this.t * 9) !== Math.floor((this.t - dt) * 9)) g.sound.step();
      this.clock -= dt;
      if ((this.t > 0.25 && g.input.hit("action")) || this.clock <= 0) this.to("down");
    } else if (this.phase === "down") {
      // As far as whatever is under it.
      const under = this.nearest(0.11);
      const stop = under ? under.y + 0.2 : floor - 0.02;
      this.y -= dt * 0.75;
      if (this.y <= stop) {
        this.y = stop;
        this.to("grab");
        g.sound.board();
      }
    } else if (this.phase === "grab") {
      this.open = Math.max(0, 1 - this.t / 0.45);
      if (this.t > 0.6) {
        const p = this.nearest(0.115);
        if (p) {
          const off = Math.hypot(p.x - this.x, p.z - this.z);
          this.held = p;
          // Dead centre always makes it home. The further off, the sooner it goes.
          this.slipAt = off < 0.05 ? 2 : 1.25 - (off - 0.05) * 14 + Math.random() * 0.35;
          this.open = 0.32;
          g.sound.ui();
        }
        this.carry = 0;
        this.to("up");
      }
    } else if (this.phase === "up" || this.phase === "home") {
      if (this.phase === "up") {
        this.y = Math.min(this.top(), this.y + dt * 0.62);
        if (this.y >= this.top()) this.to("home");
      } else {
        const dx = c.chute.x - this.x;
        const dz = c.chute.z - this.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, dt * 0.55);
        if (d > 0.004) {
          this.x += (dx / d) * step;
          this.z += (dz / d) * step;
        } else this.to("release");
      }
      if (this.held) {
        this.carry += dt * 0.42;
        if (this.carry > this.slipAt) {
          this.say("Slipped!", 1.2);
          g.sound.bad();
          this.held.vy = 0;
          this.held = null;
          this.open = 0.6;
        }
      }
    } else if (this.phase === "release") {
      this.open = Math.min(1, this.t / 0.3);
      if (this.held) {
        const p = this.held;
        this.held = null;
        p.won = true;
        p.vy = 0;
      }
      if (this.t > 1.1) {
        this.tries--;
        if (this.tries <= 0) return this.finish();
        this.reset();
        this.g.push();
      }
    }
    if (this.held) {
      const p = this.held;
      const k = damp(16, dt);
      p.x = lerp(p.x, this.x, k);
      p.z = lerp(p.z, this.z, k);
      p.y = this.y - 0.2;
      p.mesh.rotation.z = Math.sin(g.time * 5) * 0.12;
    }
    this.settle(dt);
    this.place();
    this.frame(dt, false);
  }

  private to(p: ClawMachine["phase"]) {
    this.phase = p;
    this.t = 0;
    this.g.push();
  }

  private nearest(reach: number) {
    let best: Plush | null = null;
    let score = reach;
    for (const p of this.toys) {
      if (p.won || !p.mesh.visible) continue;
      // The ones on top come first.
      const d = Math.hypot(p.x - this.x, p.z - this.z) - (p.y - REST) * 0.2;
      if (d < score) [score, best] = [d, p];
    }
    return best;
  }

  /** Anything let go of drops back on the pile, or down the chute. */
  private settle(dt: number) {
    const g = this.g;
    for (const p of this.toys) {
      if (p === this.held || !p.mesh.visible) continue;
      const floor = p.won ? 0.42 : REST;
      if (p.y <= floor && p.vy === 0) continue;
      if (!p.won && p.vy === 0 && p.y <= REST + 0.17) continue;
      p.vy -= 6 * dt;
      p.y += p.vy * dt;
      if (p.y > floor) continue;
      p.y = floor;
      p.vy = 0;
      if (!p.won) {
        g.sound.step();
        continue;
      }
      p.mesh.visible = false;
      this.won++;
      this.tickets += p.tickets;
      g.sound.cash();
      g.sound.cheer();
      g.stage.setPunch(0.5);
      g.input.rumble(0.6, 160);
      const c = g.rooms.fun.claw;
      g.cheer(c.x, c.z - 2, 14, 1.8);
      this.say(`${p.name.toUpperCase()}!  +${p.tickets} TICKETS`, 1.8);
    }
  }

  private place() {
    const c = this.g.rooms.fun.claw;
    this.rig.position.set(c.x + this.x, this.y, c.z + this.z);
    const len = c.top - this.y;
    this.cable.scale.y = Math.max(0.01, len);
    this.cable.position.set(c.x + this.x, this.y + len / 2, c.z + this.z);
    for (const f of this.fingers) f.rotation.x = -this.open * 0.55 + 0.12;
    for (const p of this.toys) p.mesh.position.set(c.x + p.x, p.y, c.z + p.z);
  }

  private frame(dt: number, snap: boolean) {
    const c = this.g.rooms.fun.claw;
    this.cam.set(c.x + 0.1 + this.x * 0.3, 1.95, c.z - 1.85);
    this.at.set(c.x + this.x * 0.35, 1.36, c.z);
    this.aimCamera(this.cam, this.at, 46, dt, snap);
  }

  private finish() {
    const g = this.g;
    this.phase = "done";
    this.t = 0;
    const got = g.arcadeWin(this.tickets);
    const record = this.won > (g.save.best.claw ?? 0);
    if (record) g.save.best.claw = this.won;
    g.showResults(
      {
        win: this.won > 0,
        title: this.won === 3 ? "THREE FOR THREE" : this.won ? "CAUGHT ONE" : "IT'S RIGGED",
        sub: this.won ? "Take those tickets to the prize counter." : "Get it dead centre and it holds all the way.",
        rows: [
          ["Caught", `${this.won} of 3`],
          ["Tickets", String(this.tickets)],
        ],
        pay: 0,
        respect: 0,
        tickets: got,
        record,
        again: "Three more tries",
      },
      () => this.start(),
      () => this.quit(),
    );
  }

  quit() {
    this.g.benji.visible = true;
    this.reset();
    this.x = 0;
    this.z = 0.1;
    for (const p of this.toys) {
      p.won = false;
      p.mesh.visible = true;
      if (p.y < REST) p.y = REST;
    }
    this.place();
    this.leave(this.g.rooms.fun.claw.stand, Math.PI);
  }

  hud(h: HudState) {
    h.machine = {
      name: "The Claw",
      stats: [
        ["Tries", String(Math.max(0, this.tries))],
        ["Time", this.phase === "aim" ? String(Math.max(0, Math.ceil(this.clock))) : "-", this.clock < 5 ? "#ff5a5a" : undefined],
        ["Caught", String(this.won), "#39ff14"],
      ],
      call: this.call,
      meter: false,
      act: "Drop",
    };
  }
}
