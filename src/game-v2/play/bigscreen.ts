import * as THREE from "three";
import type { HudState } from "../core/types";
import { clamp } from "../core/util";
import type { Game } from "../game";
import { LOUNGE } from "../world/map";
import { SCREEN_W, SEAT_Y, type Bay, type LoungeRoom } from "../world/lounge";
import { RETRO_CABINETS } from "./goods";
import { Machine } from "./floor";
import { SH, SW, TITLES, type Big, type Stick, type Title } from "./screengames";
import { seatIn } from "./waterslide";

const _eye = new THREE.Vector3();
const _at = new THREE.Vector3();
/** The second player's own keys, on the other side of the same keyboard. */
const TWO: Record<string, [number, Partial<Record<"l" | "r" | "u" | "d" | "a", true>>]> = {
  KeyA: [0, { l: true }],
  KeyD: [0, { r: true }],
  KeyW: [0, { u: true }],
  KeyS: [0, { d: true }],
  Space: [0, { a: true }],
  ArrowLeft: [1, { l: true }],
  ArrowRight: [1, { r: true }],
  ArrowUp: [1, { u: true }],
  ArrowDown: [1, { d: true }],
  Enter: [1, { a: true }],
  Slash: [1, { a: true }],
};
type Pad = { l: boolean; r: boolean; u: boolean; d: boolean; a: boolean; was: boolean };
const pad = (): Pad => ({ l: false, r: false, u: false, d: false, a: false, was: false });

/**
 * A console on a wall-sized screen. He sits on the couch, picks a game, and plays it by himself or with
 * whoever is next to the person at the keyboard. The picture is the game: it runs on the screen in the room.
 */
export class BigScreen extends Machine {
  get hints(): [string, string][] {
    if (this.stage === "menu")
      return [
        ["W / S", "Pick a game"],
        ["A / D", "One or two players"],
        ["Space", "Start"],
        ["C", "Lean in or back"],
        ["Q", "Get up"],
      ];
    return this.two
      ? [
          ["WASD + Space", "Player one"],
          ["Arrows + Enter", "Player two"],
          ["Q", "Back to the games"],
        ]
      : [
          ["WASD", this.title.move],
          ["Space", this.title.button],
          ["C", "Lean in or back"],
          ["Q", "Back to the games"],
        ];
  }
  private bay!: Bay;
  private stage: "menu" | "play" | "over" = "menu";
  private pick = 0;
  private two = false;
  private title: Title = TITLES[0]!;
  private game: Big | null = null;
  private t = 0;
  private stickWas = { x: 0, y: 0 };
  private wide = false;
  private pads = [pad(), pad()];
  private off: (() => void)[] = [];
  private overFor = 0;
  private sent = "";
  on = false;

  constructor(
    g: Game,
    private room: LoungeRoom,
  ) {
    super(g);
  }

  get mine() {
    return this.on ? this.bay : null;
  }

  start(i: number) {
    this.bay = this.room.bays[i]!;
    this.on = true;
    this.pick = TITLES.indexOf(this.bay.title);
    this.two = false;
    this.wide = false;
    this.listen();
    this.menu();
    this.sit();
    this.frame(0, true);
  }

  private menu() {
    this.stage = "menu";
    this.game = null;
    this.title = TITLES[this.pick]!;
    this.g.push();
  }

  /** Raw keys, for two people at one keyboard. Only while he is on the couch. */
  private listen() {
    const set = (e: KeyboardEvent, on: boolean) => {
      if (this.g.overlay) return;
      const k = TWO[e.code];
      if (!k) return;
      if (this.two && this.stage === "play") e.preventDefault();
      Object.assign(this.pads[k[0]]!, Object.fromEntries(Object.keys(k[1]).map((q) => [q, on])));
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    const clear = () => (this.pads = [pad(), pad()]);
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", clear);
    this.off = [() => removeEventListener("keydown", down), () => removeEventListener("keyup", up), () => removeEventListener("blur", clear)];
  }

  /** Keys, and a gamepad each if there are two. */
  private stick(i: 0 | 1): Stick {
    const p = this.pads[i]!;
    let x = (p.r ? 1 : 0) - (p.l ? 1 : 0);
    let y = (p.u ? 1 : 0) - (p.d ? 1 : 0);
    let held = p.a;
    const gp = [...(navigator.getGamepads?.() ?? [])].filter((q) => q?.connected)[i];
    if (gp) {
      const dead = (v: number) => (Math.abs(v) < 0.22 ? 0 : v);
      x = clamp(x + dead(gp.axes[0] ?? 0) + (gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0), -1, 1);
      y = clamp(y - dead(gp.axes[1] ?? 0) + (gp.buttons[12]?.pressed ? 1 : 0) - (gp.buttons[13]?.pressed ? 1 : 0), -1, 1);
      held ||= !!gp.buttons[0]?.pressed || !!gp.buttons[2]?.pressed;
    }
    const hit = held && !p.was;
    p.was = held;
    return { x, y, held, hit };
  }

  private go() {
    this.game = this.title.make();
    this.stage = "play";
    this.t = 0;
    this.pads = [pad(), pad()];
    this.pads[0]!.was = this.pads[1]!.was = true;
    this.g.sound.fanfare();
    this.g.toast(this.g.input.touch ? `Stick: ${this.title.move.toLowerCase()}. Button: ${this.title.button.toLowerCase()}.` : this.title.how, 5);
    this.g.push();
  }

  update(dt: number) {
    if (!this.on) return;
    const g = this.g;
    this.tickCall(dt);
    this.t += dt;
    const m = g.input.move();
    const hit = g.input.hit("action");
    if (this.stage === "menu") {
      const y = Math.abs(m.y) > 0.5 ? Math.sign(m.y) : 0;
      const x = Math.abs(m.x) > 0.5 ? Math.sign(m.x) : 0;
      if (y && y !== this.stickWas.y) {
        this.pick = (this.pick - y + TITLES.length) % TITLES.length;
        this.title = TITLES[this.pick]!;
        g.sound.ui();
        g.push();
      }
      if (x && x !== this.stickWas.x) {
        this.two = x > 0;
        g.sound.ui();
        g.push();
      }
      this.stickWas = { x, y };
      if (hit) this.go();
    } else if (this.stage === "play" && this.game) {
      const game = this.game;
      const one: Stick = this.two ? this.stick(0) : { x: m.x, y: m.y, hit, held: g.input.down("action") };
      const other = this.two ? this.stick(1) : null;
      if (one.hit || other?.hit) g.sound.beep();
      // Even steps: a slow frame does not let anything through a wall.
      const n = Math.max(1, Math.ceil(dt / 0.02));
      for (let i = 0; i < n && !game.over; i++) game.update(dt / n, [i ? { ...one, hit: false } : one, other && i ? { ...other, hit: false } : other]);
      const line = game.score.join("–");
      if (line !== this.sent) {
        this.sent = line;
        g.push();
      }
      if (game.over) this.finish(game);
    } else {
      this.overFor += dt;
      if (this.overFor > 0.8 && hit) this.go();
    }
    this.sit();
    this.paint();
    this.frame(dt, false);
  }

  private finish(game: Big) {
    const g = this.g;
    this.stage = "over";
    this.overFor = 0;
    const won = game.won === 0;
    g.emit("bigscreen", 1);
    if (!this.two && won) {
      const key = `screen_${this.title.id}`;
      const first = !g.save.best[key];
      g.save.best[key] = (g.save.best[key] ?? 0) + 1;
      g.earn(first ? 12 : 5, first ? 1 : 0);
      g.sound.cheer();
      g.cheer(g.pos.x, g.pos.z, 9);
    } else if (this.two) g.sound.cheer();
    else g.sound.buzzer();
    this.say(this.two ? (won ? "PLAYER ONE WINS" : "PLAYER TWO WINS") : won ? "YOU WIN" : "BEATEN BY THE HOUSE", 3);
    g.persist();
  }

  private sit() {
    const g = this.g;
    const b = this.bay;
    g.pos.x = b.seat.x;
    g.pos.z = b.seat.z;
    g.heading = b.screen.yaw + Math.PI;
    seatIn(g.benji, SEAT_Y + 0.16, 0);
    g.benji.speed = 0;
  }

  /** What is on the screen this frame. */
  private paint() {
    const q = this.bay.g;
    if (this.game) {
      this.game.draw(q);
      if (this.stage === "over") {
        q.fillStyle = "rgba(6,4,20,0.72)";
        q.fillRect(0, SH / 2 - 62, SW, 124);
        q.textAlign = "center";
        q.textBaseline = "middle";
        q.fillStyle = this.title.color;
        q.font = '900 42px "Arial Black", Impact, sans-serif';
        const won = this.game.won;
        q.fillText(this.two ? `PLAYER ${won + 1} WINS` : won === 0 ? "YOU WIN" : "GAME OVER", SW / 2, SH / 2 - 16);
        q.fillStyle = "#fff";
        q.font = "700 17px sans-serif";
        if (this.t % 1 < 0.65) q.fillText(`${this.g.input.touch ? "Tap the button" : "Space"} to run it back  ·  Back for the menu`, SW / 2, SH / 2 + 30);
      }
    } else this.shelf(q);
    this.bay.map.needsUpdate = true;
  }

  /** The console's own front page: four boxes on a shelf, the picked one pulled out. */
  private shelf(q: CanvasRenderingContext2D) {
    const back = q.createLinearGradient(0, 0, SW, SH);
    back.addColorStop(0, "#150b34");
    back.addColorStop(1, "#04121f");
    q.fillStyle = back;
    q.fillRect(0, 0, SW, SH);
    q.strokeStyle = "rgba(120,90,220,0.28)";
    q.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      q.beginPath();
      q.moveTo(0, SH - ((i * 18 + this.t * 12) % 252));
      q.lineTo(SW, SH - ((i * 18 + this.t * 12) % 252));
      q.stroke();
    }
    q.textBaseline = "middle";
    q.textAlign = "left";
    q.fillStyle = "#fff";
    q.font = '900 26px "Arial Black", Impact, sans-serif';
    q.fillText("PLAYER TWO", 26, 32);
    q.fillStyle = "#b48cff";
    q.font = "700 13px sans-serif";
    q.fillText("PICK A GAME", 26, 56);
    TITLES.forEach((t, i) => {
      const y = 84 + i * 58;
      const on = i === this.pick;
      q.fillStyle = on ? t.color : "rgba(255,255,255,0.07)";
      q.fillRect(on ? 20 : 26, y, on ? 312 : 288, 50);
      q.fillStyle = on ? "#08060f" : t.color;
      q.font = `900 ${on ? 22 : 19}px "Arial Black", Impact, sans-serif`;
      q.fillText(t.name.toUpperCase(), 40, y + 19);
      q.font = "600 12px sans-serif";
      q.fillStyle = on ? "rgba(8,6,15,0.8)" : "rgba(255,255,255,0.6)";
      q.fillText(t.about, 40, y + 38);
    });
    // The picked one, running, in a window.
    const demo = (this.demo = this.demo && this.demo.id === this.title.id && !this.demo.big.over ? this.demo : { id: this.title.id, big: this.title.make() });
    demo.big.update(0.016, [null, null]);
    q.save();
    q.beginPath();
    q.rect(352, 84, 264, 148.5);
    q.clip();
    q.translate(352, 84);
    q.scale(264 / SW, 264 / SW);
    demo.big.draw(q);
    q.restore();
    q.strokeStyle = this.title.color;
    q.lineWidth = 3;
    q.strokeRect(352, 84, 264, 148.5);
    q.textAlign = "center";
    [["1 PLAYER", false], ["2 PLAYERS", true]].forEach(([text, two], i) => {
      const on = this.two === two;
      q.fillStyle = on ? "#39ff14" : "rgba(255,255,255,0.09)";
      q.fillRect(352 + i * 136, 248, 128, 32);
      q.fillStyle = on ? "#041004" : "#fff";
      q.font = "800 15px sans-serif";
      q.fillText(text as string, 416 + i * 136, 265);
    });
    q.fillStyle = "#fff";
    q.font = "700 14px sans-serif";
    if (this.t % 1 < 0.7) q.fillText(this.g.input.touch ? "TAP THE BUTTON TO START" : "PRESS SPACE TO START", 484, 304);
  }
  private demo: { id: string; big: Big } | null = null;

  private frame(dt: number, snap: boolean) {
    const g = this.g;
    const s = this.bay.screen;
    const nx = Math.sin(s.yaw);
    const nz = Math.cos(s.yaw);
    const high = (SCREEN_W * SH) / SW;
    if (this.wide) {
      // Over the back of the couch, him and the screen both.
      _eye.set(s.x + nx * 8.6 + nz * 0.4, 2.5, s.z + nz * 8.6 - nx * 0.4);
      _at.set(s.x, 2.35, s.z);
    } else {
      _eye.set(s.x + nx * 6.2, s.y, s.z + nz * 6.2);
      _at.set(s.x, s.y, s.z);
      // The picture sits low in the frame, under the numbers along the top.
      const up = high * 0.075;
      _eye.y += up;
      _at.y += up;
      // And a little to the left, clear of the keys down the right.
      if (this.g.camera.aspect > 1.3 && !this.g.input.touch) {
        for (const v of [_eye, _at]) {
          v.x += nz * 0.45;
          v.z -= nx * 0.45;
        }
      }
    }
    const aspect = Math.max(0.4, g.camera.aspect);
    const d = this.wide ? 8.6 : 6.2;
    const half = Math.max((high / 2) * 1.24, ((SCREEN_W / 2) * 1.05) / aspect) / d;
    const fov = clamp((2 * Math.atan(half) * 180) / Math.PI, 30, 112);
    this.aimCamera(_eye, _at, this.wide ? Math.max(fov, 48) : fov, dt, snap);
    g.benji.visible = this.wide;
  }

  flip() {
    this.wide = !this.wide;
    this.g.sound.ui();
  }

  tap(nx: number, ny: number) {
    if (this.stage !== "menu") return;
    // A finger on the menu itself.
    const s = this.bay.screen;
    const c = Math.cos(s.yaw);
    const n = Math.sin(s.yaw);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.g.camera);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(n, 0, c), new THREE.Vector3(s.x, s.y, s.z));
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!p) return;
    const x = (((p.x - s.x) * c - (p.z - s.z) * n) / SCREEN_W + 0.5) * SW;
    const y = (0.5 - (p.y - s.y) / ((SCREEN_W * SH) / SW)) * SH;
    const row = Math.floor((y - 84) / 58);
    if (x < 340 && row >= 0 && row < TITLES.length) {
      if (row === this.pick) return this.go();
      this.pick = row;
      this.title = TITLES[row]!;
      this.g.sound.ui();
      this.g.push();
    } else if (x > 352 && y > 244 && y < 284) {
      this.two = x > 484;
      this.g.sound.ui();
      this.g.push();
    } else if (x > 352) this.go();
  }

  quit() {
    // Back out of a game first, then off the couch.
    if (this.stage !== "menu" && this.on && this.g.place === "lounge") {
      this.menu();
      return;
    }
    this.up();
  }

  private up() {
    this.on = false;
    this.game = null;
    for (const f of this.off) f();
    this.off = [];
    this.g.benji.visible = true;
    this.leave(this.bay.stand, this.bay.screen.yaw + Math.PI);
  }

  hud(h: HudState) {
    const playing = this.game && this.stage !== "menu";
    h.machine = {
      name: playing ? this.title.name : "Big Screen",
      stats: playing ? [[this.two ? "Player 1" : "You", this.game!.score[0], "#39ff14"], [this.two ? "Player 2" : "House", this.game!.score[1], "#ff5ad1"]] : [["Players", this.two ? "2" : "1", "#39ff14"]],
      call: this.call,
      meter: false,
      act: this.stage === "play" ? this.title.button : this.stage === "over" ? "Again" : "Start",
    };
  }

  solo() {
    if (this.stage !== "play") return this.g.input.tap("action");
    this.g.input.bot.x = Math.sin(this.t * 1.3);
    this.g.input.bot.y = Math.sin(this.t * 0.9 + 1);
    this.g.input.grip("action", this.t % 0.7 < 0.2);
  }

  get state() {
    return { on: this.on, stage: this.stage, title: this.title.id, two: this.two, score: this.game?.score ?? null };
  }
}

/** The lounge: who sells what, and which couch is whose. */
export class LoungeNight {
  readonly screen: BigScreen;
  constructor(
    private g: Game,
    private room: LoungeRoom,
  ) {
    this.screen = new BigScreen(g, room);
  }

  spots() {
    const g = this.g;
    const r = this.room;
    const d = LOUNGE.door;
    g.addSpot("street", d.x, d.z, 2.2, "Go in to Player Two, the video game lounge", () => g.enter("lounge"));
    g.addSpot("street", d.x, LOUNGE.hall.minZ - 1, 1.7, "In to Player Two from the patio", () => g.enter("lounge"));
    g.addSpot("lounge", r.exit.x, r.exit.z, 1.9, "Out to the street", () => g.leave(d.x, d.z + 1.4, 0));
    g.addSpot("lounge", r.back.x, r.back.z, 1.6, "Out to the patio", () => g.leave(d.x, LOUNGE.hall.minZ - 2.4, Math.PI));
    r.bays.forEach((b, i) =>
      g.addSpot("lounge", b.stand.x, b.stand.z, 1.9, `Sit down and play: ${b.title.name} on the big screen`, () =>
        g.transition(() => {
          g.begin(this.screen, "whack");
          this.screen.start(i);
        }),
      ),
    );
    for (const c of r.cabinets) {
      const cab = RETRO_CABINETS.find((k) => k.id === c.id)!;
      g.addSpot("lounge", c.x, c.z, 1, `Play ${cab.name}`, () => g.playCabinet(cab.id));
    }
    const buy = (dx: number, label: string, cost: number, line: string, chew: boolean) => {
      const x = r.bar.x;
      const z = r.bar.z + dx;
      g.addSpot("lounge", x, z, 1.1, `${label} · $${cost}`, () => {
        if (!g.spend(cost)) return;
        g.serve(x, z);
        if (chew) g.sound.crunch();
        else g.sound.slurp();
        g.feed(chew ? 120 : 70);
        g.toast(line, 3.4);
      });
    };
    buy(-1.6, "Extra Life, the red punch", 4, "Cherry, lime and a little umbrella. Benji's got a second wind.", false);
    buy(1.2, "Loaded nachos", 6, "Cheese, jalapeños, brisket. Wipe your hands before you touch a controller.", true);
  }

  update(dt: number) {
    this.room.pulse(dt, this.screen.mine);
  }
}
