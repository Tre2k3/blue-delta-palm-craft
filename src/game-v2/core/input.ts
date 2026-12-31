import { clamp } from "./util";

/** What the game asks for. Keys, touch buttons and pads all land on these. */
export type Action = "interact" | "action" | "run" | "map" | "pause" | "time" | "back" | "brake" | "left" | "right" | "up" | "down" | "horn" | "camera" | "aim" | "reload" | "ride" | "radio" | "watch";

const KEYMAP: Record<string, Action> = {
  KeyE: "interact",
  Enter: "interact",
  Space: "action",
  ShiftLeft: "run",
  ShiftRight: "run",
  KeyM: "map",
  Escape: "pause",
  KeyP: "pause",
  KeyN: "time",
  KeyQ: "back",
  Backspace: "back",
  KeyX: "brake",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyH: "horn",
  KeyC: "camera",
  KeyF: "aim",
  KeyR: "reload",
  KeyB: "ride",
  KeyT: "radio",
  KeyV: "watch",
};

/**
 * Standard gamepad layout. On foot the right trigger is the action button; in a car the
 * triggers are gas and brake, so they are left out of the car map and read as analogue values.
 */
const PAD_FOOT: Partial<Record<number, Action>> = {
  0: "interact",
  1: "back",
  2: "action",
  3: "map",
  4: "ride",
  5: "run",
  6: "run",
  7: "action",
  // The View button changes the view; clicking the right stick, which is the one that looks about, turns the day over.
  8: "camera",
  9: "pause",
  10: "horn",
  11: "time",
};
/** In first person the left trigger raises the sights, the right one fires, and X reloads. */
const PAD_FPS: Partial<Record<number, Action>> = {
  0: "interact",
  1: "back",
  2: "reload",
  3: "map",
  5: "run",
  6: "aim",
  7: "action",
  9: "pause",
  10: "run",
};
const PAD_CAR: Partial<Record<number, Action>> = {
  0: "interact",
  1: "back",
  2: "action",
  3: "map",
  4: "ride",
  5: "run",
  8: "camera",
  9: "pause",
  10: "horn",
  11: "time",
};

/** Taking hold of him: the presses that mean somebody wants to play. */
const OWN = new Set<Action>(["interact", "action", "run", "back", "brake", "left", "right", "up", "down", "aim", "reload", "ride"]);

/** What a pad sends to a menu. */
export type Nav = "up" | "down" | "left" | "right" | "accept" | "back" | "init";
const DIRS = ["up", "down", "left", "right"] as const;

/**
 * One input surface. Edges (`hit`) last exactly one simulation frame, so a tap is never
 * missed and never counted twice. Everything is cleared when the tab loses focus.
 */
export class Input {
  private held = new Set<Action>();
  private edges = new Set<Action>();
  private queued = new Set<Action>();
  private padHeld = new Set<Action>();
  private stickX = 0;
  private stickY = 0;
  private padX = 0;
  private padY = 0;
  private lookDX = 0;
  private lookDY = 0;
  private gas = 0;
  private brakeAmt = 0;
  private nav: Nav[] = [];
  private repeat: Record<string, number> = { up: 0, down: 0, left: 0, right: 0 };
  private aWas = false;
  /** The right stick thrown one way and not yet read, and whether it has come back to the middle since. */
  private flick: { x: number; y: number } | null = null;
  private flickReady = true;
  /** Set by the game: in a car the triggers are pedals. */
  driving = false;
  /** Set by the game: he is looking through his own eyes, so the pad's right stick looks up and down too. */
  fps = false;
  /** Set by the game: his own eyes, but not a shooting game: the right stick looks up and down, the buttons stay as they are. */
  eyes = false;
  /** Set by the game: in an activity the A button is also the action button. */
  actionOnA = false;
  /** True while the last thing touched was a gamepad. The HUD shows pad buttons. */
  pad = false;
  /** What a headset's sticks, buttons and pulls come to this frame, while one is on. */
  xr: { x: number; y: number; gas: number; brake: number; on: Set<Action> } | null = null;
  /** Blocks game input while a menu owns the keyboard. */
  locked = false;
  /** Set while something else on the page (a game in a cabinet's browser) is using the pad. */
  padOff = false;
  /** True once the player has touched the screen: the HUD shows touch controls. */
  touch = false;
  /** Goes up each time somebody at the controls moves, presses or steers. Looking about does not count. */
  touched = 0;
  /** What Benji does with the controls when he is looking after himself. */
  readonly bot = { x: 0, y: 0, held: new Set<Action>() };
  private off: (() => void)[] = [];

  constructor(target: Window = window) {
    const down = (e: KeyboardEvent) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      if (e.code === "Space" || e.code.startsWith("Arrow") || e.code === "Backspace") e.preventDefault();
      if (!this.held.has(a)) this.queued.add(a);
      this.held.add(a);
      this.pad = false;
      if (OWN.has(a)) this.touched++;
    };
    const up = (e: KeyboardEvent) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      // Two keys can map to one action; only release when neither is down.
      this.held.delete(a);
    };
    const clear = () => this.clear();
    const vis = () => {
      if (document.hidden) this.clear();
    };
    target.addEventListener("keydown", down);
    target.addEventListener("keyup", up);
    target.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", vis);
    this.off.push(
      () => target.removeEventListener("keydown", down),
      () => target.removeEventListener("keyup", up),
      () => target.removeEventListener("blur", clear),
      () => document.removeEventListener("visibilitychange", vis),
    );
  }

  clear() {
    this.held.clear();
    this.queued.clear();
    this.edges.clear();
    this.letGo();
    this.stickX = 0;
    this.stickY = 0;
  }

  /** Call once at the top of each frame. */
  begin() {
    this.pollPad();
    this.edges = this.queued;
    this.queued = new Set();
  }

  down(a: Action) {
    return !this.locked && (this.held.has(a) || this.padHeld.has(a) || this.bot.held.has(a));
  }

  hit(a: Action) {
    return !this.locked && this.edges.has(a);
  }

  /** He presses a button himself: it counts this frame. */
  tap(a: Action) {
    this.edges.add(a);
  }

  /** He holds one down, or lets it go. */
  grip(a: Action, on: boolean) {
    if (!on) this.bot.held.delete(a);
    else if (!this.bot.held.has(a)) {
      this.bot.held.add(a);
      this.edges.add(a);
    }
  }

  /** His hands come off everything. */
  letGo() {
    this.bot.held.clear();
    this.bot.x = this.bot.y = 0;
  }

  /** Menus read edges even while the game is locked out. */
  hitRaw(a: Action) {
    return this.edges.has(a);
  }

  /** Movement, right and forward positive, length capped at 1. */
  move() {
    if (this.locked) return { x: 0, y: 0 };
    let x = (this.held.has("right") ? 1 : 0) - (this.held.has("left") ? 1 : 0) + this.stickX + this.padX + this.bot.x;
    let y = (this.held.has("up") ? 1 : 0) - (this.held.has("down") ? 1 : 0) + this.stickY + this.padY + this.bot.y;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  /**
   * Gas and brake for anything with wheels, -1..1. Keys and the touch stick, or the pad's
   * triggers. The pad's stick only steers, so leaning on it in a corner never lifts the gas.
   */
  throttle() {
    if (this.locked) return 0;
    const keys = (this.held.has("up") ? 1 : 0) - (this.held.has("down") ? 1 : 0) + this.stickY;
    return clamp(keys + this.gas - this.brakeAmt, -1, 1);
  }

  /** Menu presses from the pad since the last call. */
  takeNav() {
    const n = this.nav;
    this.nav = [];
    return n;
  }

  /** Shake the pad, if it can. */
  rumble(strength = 0.5, ms = 120) {
    if (!this.pad || typeof navigator === "undefined" || !navigator.getGamepads) return;
    const pad = [...navigator.getGamepads()].find((p) => p && p.connected) as (Gamepad & { vibrationActuator?: { playEffect?: (kind: string, o: object) => Promise<unknown> } }) | undefined;
    try {
      void pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: clamp(strength, 0, 1), weakMagnitude: clamp(strength * 0.7, 0, 1) })?.catch(() => undefined);
    } catch {
      /* no rumble on this pad */
    }
  }

  /** Camera drag accumulated since the last call. */
  takeLook() {
    const v = this.lookDX;
    this.lookDX = 0;
    return v;
  }

  /** The same, up and down: positive is a drag down the screen. */
  takeLookY() {
    const v = this.lookDY;
    this.lookDY = 0;
    return v;
  }

  /** The pad's right stick thrown to a side since the last call: right and forward positive. */
  takeFlick() {
    const f = this.flick;
    this.flick = null;
    return this.locked ? null : f;
  }

  // Touch and UI entry points.
  setStick(x: number, y: number) {
    this.touch = true;
    if (Math.hypot(x, y) > 0.2) this.touched++;
    this.stickX = clamp(x, -1, 1);
    this.stickY = clamp(y, -1, 1);
  }

  press(a: Action) {
    if (OWN.has(a)) this.touched++;
    this.queued.add(a);
  }

  hold(a: Action, on: boolean) {
    this.touch = true;
    if (on && OWN.has(a)) this.touched++;
    if (on) {
      if (!this.held.has(a)) this.queued.add(a);
      this.held.add(a);
    } else this.held.delete(a);
  }

  /** A mouse button held or let go: the same as a key, and says nothing about touch. */
  key(a: Action, on: boolean) {
    if (on) {
      if (!this.held.has(a)) this.queued.add(a);
      this.held.add(a);
      this.pad = false;
    } else this.held.delete(a);
  }

  look(dx: number, dy = 0) {
    this.lookDX += dx;
    this.lookDY += dy;
  }

  private pollPad() {
    this.padX = 0;
    this.padY = 0;
    this.gas = 0;
    this.brakeAmt = 0;
    const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p && p.connected);
    const now = new Set<Action>();
    if (this.xr) {
      const { x, y, gas, brake, on } = this.xr;
      this.padX = x;
      this.padY = y;
      this.gas = gas;
      this.brakeAmt = brake;
      for (const a of on) now.add(a);
      if (this.actionOnA && on.has("interact")) now.add("action");
      this.pad = true;
      const t = performance.now();
      const push = { up: y > 0.55, down: y < -0.55, left: x < -0.55, right: x > 0.55 };
      for (const d of DIRS) {
        if (!push[d]) this.repeat[d] = 0;
        else if (this.repeat[d] === 0 || t >= this.repeat[d]!) {
          this.repeat[d] = t + (this.repeat[d] === 0 ? 380 : 150);
          this.queued.add(d);
        }
      }
      for (const a of now) if (!this.padHeld.has(a)) this.queued.add(a);
      this.padHeld = now;
      return;
    }
    if (this.padOff) {
      // Not ours right now. Remember what is held, so nothing counts as a fresh press later.
      pad?.buttons.forEach((b, i) => {
        const a = PAD_FOOT[i];
        if (b.pressed && a) now.add(a);
      });
      this.padHeld = now;
      this.aWas = !!pad?.buttons[0]?.pressed;
      const t = performance.now() + 380;
      for (const d of DIRS) this.repeat[d] = t;
      return;
    }
    if (pad) {
      const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
      this.padX = dead(pad.axes[0] ?? 0);
      this.padY = -dead(pad.axes[1] ?? 0);
      const look = dead(pad.axes[2] ?? 0);
      const rx = pad.axes[2] ?? 0;
      const ry = -(pad.axes[3] ?? 0);
      const thrown = Math.hypot(rx, ry);
      if (thrown < 0.35) this.flickReady = true;
      else if (thrown > 0.7 && this.flickReady) {
        this.flickReady = false;
        this.flick = { x: rx, y: ry };
      }
      this.lookDX += look * 0.045;
      if (this.fps || this.eyes) this.lookDY += dead(pad.axes[3] ?? 0) * 0.032;
      let used = this.padX !== 0 || this.padY !== 0 || look !== 0;
      const map = this.driving ? PAD_CAR : this.fps ? PAD_FPS : PAD_FOOT;
      pad.buttons.forEach((b, i) => {
        if (!b.pressed) return;
        used = true;
        const a = map[i];
        if (a) now.add(a);
      });
      const a = !!pad.buttons[0]?.pressed;
      if (this.actionOnA && a) now.add("action");
      if (this.driving) {
        this.gas = pad.buttons[7]?.value ?? 0;
        this.brakeAmt = pad.buttons[6]?.value ?? 0;
      }
      if (pad.buttons[12]?.pressed) this.padY = 1;
      if (pad.buttons[13]?.pressed) this.padY = -1;
      if (pad.buttons[14]?.pressed) this.padX = -1;
      if (pad.buttons[15]?.pressed) this.padX = 1;
      if (used) this.pad = true;

      // Stick and d-pad as direction presses, repeating while held: menus and the mole table.
      const t = performance.now();
      const on = { up: this.padY > 0.55, down: this.padY < -0.55, left: this.padX < -0.55, right: this.padX > 0.55 };
      for (const d of DIRS) {
        if (!on[d]) {
          this.repeat[d] = 0;
          continue;
        }
        if (this.repeat[d] === 0 || t >= this.repeat[d]!) {
          this.repeat[d] = t + (this.repeat[d] === 0 ? 380 : 150);
          this.queued.add(d);
          this.nav.push(d);
        }
      }
      if (a && !this.aWas) this.nav.push("accept");
      this.aWas = a;
    }
    for (const a of now)
      if (!this.padHeld.has(a)) {
        this.queued.add(a);
        if (OWN.has(a)) this.touched++;
      }
    if (this.padX || this.padY || this.gas > 0.1) this.touched++;
    this.padHeld = now;
  }

  dispose() {
    for (const f of this.off) f();
    this.off = [];
  }
}
