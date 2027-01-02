import { STATIONS, type Station } from "../play/stations";

export type RadioHud = {
  /** The station picked, or null for the game's own music. */
  id: string | null;
  name: string;
  freq: string;
  status: "music" | "tuning" | "live" | "lost";
  /** Stations with a stream found today. Null while still asking. */
  found: string[] | null;
};

/**
 * The radio in the car. Tuned to a Memphis station it plays that station's live stream and the
 * game's own music steps aside; it goes quiet when he gets out and picks up again when he is back in.
 */
export class CarRadio {
  private el: HTMLAudioElement | null = null;
  private streams: Record<string, string> | null = null;
  private asking: Promise<void> | null = null;
  private pick: Station | null = null;
  private status: RadioHud["status"] = "music";
  private inCar = false;
  private level = 0.8;
  private wait = 0;

  constructor(private onChange: () => void) {}

  /** A live stream has the speakers (or is about to). */
  get on() {
    return this.inCar && !!this.pick && this.status !== "lost";
  }

  hud(): RadioHud {
    const s = this.pick;
    return { id: s?.id ?? null, name: s?.name ?? "Sackrow Radio", freq: s?.freq ?? "The game's own music", status: s ? this.status : "music", found: this.streams ? Object.keys(this.streams) : null };
  }

  /** Asks where everybody is streaming today. Once a visit, again if nothing came back. */
  lookUp() {
    this.asking ??= fetch("/api/radio")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { streams?: Record<string, string> } | null) => {
        this.streams = j?.streams ?? {};
        if (!Object.keys(this.streams).length) this.asking = null;
      })
      .catch(() => {
        this.streams = {};
        this.asking = null;
      })
      .then(() => this.onChange());
    return this.asking;
  }

  tune(id: string | null) {
    this.stop();
    this.pick = STATIONS.find((s) => s.id === id && s.inCar) ?? null;
    this.status = this.pick ? "tuning" : "music";
    if (this.pick && this.inCar) void this.play();
    this.onChange();
  }

  /** The next thing on the dial that can be heard, the game's own music included. */
  next() {
    const ids: (string | null)[] = [null, ...STATIONS.filter((s) => s.inCar && this.streams?.[s.id]).map((s) => s.id)];
    this.tune(ids[(ids.indexOf(this.pick?.id ?? null) + 1) % ids.length]!);
  }

  private async play() {
    const want = this.pick;
    if (!want) return;
    await this.lookUp();
    if (this.pick !== want || !this.inCar) return;
    const url = this.streams?.[want.id];
    if (!url) return this.lost();
    this.stop();
    const el = new Audio();
    el.preload = "none";
    el.volume = this.level;
    el.addEventListener("playing", () => {
      if (this.el !== el) return;
      clearTimeout(this.wait);
      this.status = "live";
      this.onChange();
    });
    el.addEventListener("error", () => this.el === el && this.lost());
    el.addEventListener("ended", () => this.el === el && this.lost());
    this.el = el;
    this.status = "tuning";
    this.wait = window.setTimeout(() => this.el === el && this.status === "tuning" && this.lost(), 12000);
    el.src = url;
    el.play().catch(() => this.el === el && this.lost());
  }

  private lost() {
    this.stop();
    this.status = "lost";
    this.onChange();
  }

  private stop() {
    clearTimeout(this.wait);
    const el = this.el;
    this.el = null;
    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
  }

  /** Every frame: whether he is behind the wheel, and how loud things are. */
  update(inCar: boolean, level: number) {
    if (inCar !== this.inCar) {
      this.inCar = inCar;
      if (!inCar) this.stop();
      else if (this.pick) {
        this.status = "tuning";
        void this.play();
      }
    }
    this.level = Math.max(0, Math.min(1, level));
    if (this.el && Math.abs(this.el.volume - this.level) > 0.01) this.el.volume = this.level;
  }

  dispose() {
    this.stop();
    this.pick = null;
  }
}
