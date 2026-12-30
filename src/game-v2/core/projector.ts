import * as THREE from "three";
import type { CinemaReply } from "@/routes/api/cinema";
import type { Film } from "../play/films";

export type FilmHud = {
  id: string;
  title: string;
  /** Threading while the reel is on its way, then showing. */
  status: "threading" | "showing";
  paused: boolean;
  /** He is in his seat with the screen filling the view. */
  watching: boolean;
};

const _m = new THREE.Matrix4();
const _px = new THREE.Matrix4();
const _page = new THREE.Matrix4();

/**
 * The projector at the picture house. A film runs on the theater's own screen, with its sound in
 * the room, for as long as he is in the building. The film is an ordinary video on the page, lying
 * under the game and leaned to match the screen: its host lets anyone play it, but not draw with it. One that will not run there is handed back
 * through `onLost`, to be shown in the Internet Archive's own player.
 */
export class Projector {
  film: Film | null = null;
  watching = false;
  /** A film that would not run on the screen: the bill opens on it in the Archive's player. */
  failed: Film | null = null;
  private video: HTMLVideoElement | null = null;
  private live = false;
  private held = false;
  private wait = 0;
  private level = 0.8;
  private asking: Promise<CinemaReply | null> | null = null;
  bill: CinemaReply | null = null;

  constructor(
    private onChange: () => void,
    private onLost: (f: Film) => void,
  ) {}

  /** The film itself, for a headset to lay on the screen. */
  get reelVideo() {
    return this.video;
  }

  get showing() {
    return this.live;
  }

  /** Width over height of the picture, once there is one. */
  get shape() {
    const v = this.video;
    return v && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3;
  }

  get time() {
    return { at: this.video?.currentTime ?? 0, of: this.video && Number.isFinite(this.video.duration) ? this.video.duration : (this.film?.mins ?? 0) * 60 };
  }

  hud(): FilmHud | null {
    const f = this.film;
    return f ? { id: f.id, title: f.title, status: this.live ? "showing" : "threading", paused: this.held, watching: this.watching } : null;
  }

  lookUp() {
    this.asking ??= fetch("/api/cinema")
      .then((r) => (r.ok ? (r.json() as Promise<CinemaReply>) : null))
      .catch(() => null)
      .then((j) => {
        // A look-up that came to nothing does not tear up the bill he already has.
        if (j && (j.ok || !this.bill)) this.bill = j;
        if (!j?.ok) this.asking = null;
        return j;
      });
    return this.asking;
  }

  /** Runs a film. Called from the click that picked it, so the browser lets it be heard. */
  start(f: Film) {
    this.stop();
    this.film = f;
    this.watching = true;
    const go = () => this.film === f && this.thread(f, [...(this.bill?.reels?.[f.id] ?? [])]);
    if (this.bill) go();
    else void this.lookUp().then(go);
    this.onChange();
  }

  private thread(f: Film, reels: string[]) {
    clearTimeout(this.wait);
    this.drop();
    const url = reels.shift();
    if (!url) return this.lost(f);
    const v = document.createElement("video");
    v.dataset.reel = f.id;
    v.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;object-fit:fill;max-width:none;visibility:hidden";
    v.playsInline = true;
    v.setAttribute("playsinline", "true");
    v.preload = "auto";
    v.volume = this.level;
    this.video = v;
    const next = () => this.video === v && this.thread(f, reels);
    v.addEventListener("playing", () => {
      if (this.video !== v || this.live) return;
      clearTimeout(this.wait);
      this.live = true;
      this.onChange();
    });
    v.addEventListener("error", next);
    v.addEventListener("ended", () => {
      if (this.video !== v) return;
      this.stop();
      this.onChange();
    });
    this.wait = window.setTimeout(() => !this.live && next(), 25000);
    v.src = url;
    v.play().catch((e: unknown) => {
      // Stopped because he paused or picked another: not the reel's fault.
      if (e instanceof DOMException && e.name === "AbortError") return;
      next();
    });
  }

  private lost(f: Film) {
    this.stop();
    this.failed = f;
    this.onChange();
    this.onLost(f);
  }

  pause(on = !this.held) {
    this.held = on;
    this.onChange();
  }

  skip(seconds: number) {
    const v = this.video;
    if (v && this.live) v.currentTime = Math.max(0, Math.min(this.time.of - 1, v.currentTime + seconds));
  }

  sit(on: boolean) {
    if (this.watching === on) return;
    this.watching = on;
    this.onChange();
  }

  /** Every frame: how loud, and whether the game itself is stopped. */
  update(level: number, frozen: boolean) {
    const v = this.video;
    if (!v) return;
    this.level = Math.max(0, Math.min(1, level));
    if (Math.abs(v.volume - this.level) > 0.01) v.volume = this.level;
    const rest = this.held || frozen;
    if (this.live && rest !== v.paused) {
      if (rest) v.pause();
      else void v.play().catch(() => undefined);
    }
  }

  /** Lays the film where the camera sees `reel`, on the page under the game's own canvas. */
  place(reel: THREE.Mesh | null, camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    const v = this.video;
    if (!v) return;
    if (!reel) {
      if (v.style.visibility !== "hidden") v.style.visibility = "hidden";
      return;
    }
    if (!v.isConnected) canvas.before(v);
    const h = 720;
    const w = Math.round(h * this.shape);
    if (v.style.width !== `${w}px`) {
      v.style.width = `${w}px`;
      v.style.height = `${h}px`;
    }
    const W = canvas.clientWidth / 2;
    const H = canvas.clientHeight / 2;
    // From the video's own corner, to the sheet in the room, to the lens, to the page.
    _px.set(1 / w, 0, 0, -0.5, 0, -1 / h, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1);
    _page.set(W, 0, 0, W, 0, -H, 0, H, 0, 0, 0, 0, 0, 0, 0, 1);
    camera.updateMatrixWorld();
    _m.multiplyMatrices(_page, camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(reel.matrixWorld).multiply(_px);
    const e = _m.elements;
    // A video has no depth of its own.
    e[8] = e[9] = e[11] = 0;
    e[10] = 1;
    // Nothing to see with the whole sheet behind him.
    const front = Math.max(e[15]!, e[15]! + e[3]! * w, e[15]! + e[7]! * h, e[15]! + e[3]! * w + e[7]! * h);
    v.style.visibility = front > 0 ? "visible" : "hidden";
    // Written against the first corner's distance, so the numbers stay in the range a page can hold.
    const k = 1 / (Math.abs(e[15]!) > 1e-6 ? Math.abs(e[15]!) : 1);
    v.style.transform = `matrix3d(${e.map((n, i) => (i === 10 ? 1 : n * k)).map((n) => n.toFixed(9)).join(",")})`;
  }

  private drop() {
    const v = this.video;
    this.video = null;
    this.live = false;
    if (v) {
      v.pause();
      v.removeAttribute("src");
      v.load();
      v.remove();
    }
  }

  stop() {
    clearTimeout(this.wait);
    this.drop();
    this.film = null;
    this.failed = null;
    this.held = false;
    this.watching = false;
  }
}
