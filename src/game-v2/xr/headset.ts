import * as THREE from "three";
import { clamp, damp, wrapAngle } from "../core/util";
import type { Action } from "../core/input";
import type { Game } from "../game";
import { PageBoard } from "./page";

export type HeadsetKind = "vr" | "ar";
export type HeadsetHud = {
  /** What this device can do. */
  can: { vr: boolean; ar: boolean };
  on: HeadsetKind | null;
  /** On a phone the page itself lies over the picture. */
  page: boolean;
  /** The city is still being put down on the table. */
  placing: boolean;
};

/** One hand, one controller, or a finger on the glass. */
type Hand = {
  source: XRInputSource;
  side: XRHandedness;
  ray: THREE.Matrix4;
  seen: boolean;
  /** Trigger, pinch or tap, held now and last frame. */
  pull: boolean;
  was: boolean;
  selecting: boolean;
  /** Where it points on the board. */
  hit: { u: number; v: number } | null;
  /** The press began on the board, so it is not for the game. */
  menu: boolean;
};

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _ball = new THREE.Sphere();
const _ray = new THREE.Raycaster();
/** Metres of city to a metre of table. */
const SCALES = [30, 48, 80, 130, 220];
const TABLE = 1.15;
const SNAP = Math.PI / 6;
/** Which way a turned head faces, as the game counts it: 0 down +z. */
const yawOf = (q: THREE.Quaternion) => {
  _a.set(0, 0, -1).applyQuaternion(q);
  return Math.atan2(_a.x, _a.z);
};

// Signs that always face the lens, and sparks, are sized without a thought for a lens that has been
// scaled up. On a table that made a speech bubble as big as the room. An ordinary lens is unchanged.
const SMALL = "length( viewMatrix[ 0 ].xyz )";
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace("#ifndef USE_SIZEATTENUATION", `scale *= ${SMALL};\n\t#ifndef USE_SIZEATTENUATION`);
THREE.ShaderLib.points.vertexShader = THREE.ShaderLib.points.vertexShader.replace("#ifdef USE_SIZEATTENUATION", `#ifdef USE_SIZEATTENUATION\n\t\tgl_PointSize *= ${SMALL};`);

/**
 * The game in a headset, and on a table through a phone.
 *
 * In VR he is stood in the city: his own head looks, the left stick walks, the right one turns. On a
 * ride or in a car the seat carries him. Everything the page would show hangs on a board in front of
 * him. In AR the piece of Memphis round Benji sits on the table, cut out square, and goes with him.
 */
export class Headset {
  on: HeadsetKind | null = null;
  can = { vr: false, ar: false };
  placing = false;
  /** The page itself is laid over the picture, so there is no need of a board. */
  page = false;
  private starting = false;
  private session: XRSession | null = null;
  private rig = new THREE.Group();
  /** What hangs in front of him and what is in his hands: with him in VR, over the table in AR. */
  private near = new THREE.Group();
  private glass = new THREE.Scene();
  private blaster = new THREE.Group();
  readonly eye = new THREE.PerspectiveCamera(70, 1, 0.08, 1400);
  private board: PageBoard | null = null;
  private boardAt = { yaw: 0, set: false };
  private hands: Hand[] = [];
  private pointers: { line: THREE.Mesh; grip: THREE.Mesh; dot: THREE.Mesh }[] = [];
  private shade: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private tunnel: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private plinth: THREE.Group;
  /** His head as the device sees it, and as it was when he last faced front. */
  private head = { p: new THREE.Vector3(), q: new THREE.Quaternion(), known: false };
  private front = { p: new THREE.Vector3(), yaw: 0, set: false };
  /** Which way his body faces, on foot; and how far he has turned from a seat's own front. */
  private turn = 0;
  private extra = 0;
  /** The heading he was last given: if the game has changed it since, the game means it. */
  private gave = 0;
  private flicked = false;
  private backed = false;
  private wasFree = false;
  private table = { p: new THREE.Vector3(), yaw: 0, size: 1 };
  private hitSource: XRHitTestSource | null = null;
  private planes = [0, 1, 2, 3, 4].map(() => new THREE.Plane());
  private film: { layer: XRQuadLayer; video: HTMLVideoElement } | null = null;
  private filmNo: HTMLVideoElement | null = null;
  private media: XRMediaBinding | null = null;
  private lamps: { lamp: THREE.PointLight | THREE.SpotLight; power: number; far: number }[] = [];
  /** Rain and wet reflections, which are drawn for a lens stood in the street. */
  private away: THREE.Object3D[] = [];
  private trimmed = new Map<THREE.Object3D, { culled: boolean; mask: number }>();
  private trimIn = 0;
  private view = 0;
  private quality: "low" | "medium" | "high" = "low";
  private auto = false;
  private last = 0;
  private off: (() => void)[] = [];

  constructor(private g: Game) {
    const flat = (color: number, opacity: number) =>
      new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), flat(0, 0));
    this.shade.position.z = -0.3;
    this.shade.renderOrder = 997;
    this.tunnel = new THREE.Mesh(new THREE.RingGeometry(0.34, 2, 48, 1), flat(0, 0));
    this.tunnel.position.z = -0.32;
    this.tunnel.renderOrder = 996;
    for (const m of [this.shade, this.tunnel]) m.frustumCulled = false;
    this.eye.add(this.shade, this.tunnel);
    this.rig.add(this.eye);
    // The blaster: a body, a barrel and a sight, green where it is charged.
    const part = (w: number, h: number, l: number, y: number, z: number, color: number, lit = false) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), lit ? new THREE.MeshBasicMaterial({ color, toneMapped: false }) : new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.3, emissive: color, emissiveIntensity: 0.25 }));
      m.position.set(0, y, z);
      this.blaster.add(m);
    };
    part(0.05, 0.075, 0.25, 0, -0.08, 0x3a4148);
    part(0.03, 0.035, 0.2, 0.012, -0.29, 0x20262b);
    part(0.036, 0.11, 0.045, -0.07, 0.01, 0x20262b);
    part(0.024, 0.03, 0.07, 0.056, -0.06, 0x20262b);
    part(0.054, 0.014, 0.17, 0.012, -0.09, 0x39ff14, true);
    part(0.034, 0.04, 0.012, 0.012, -0.39, 0x39ff14, true);
    this.blaster.visible = false;
    this.near.add(this.blaster);
    // The table's own edge: dark sides with a green line round the top.
    this.plinth = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const turn = (i * Math.PI) / 2;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.998, 0.034, 0.004), new THREE.MeshBasicMaterial({ color: 0x14181c, fog: false }));
      wall.position.set(Math.sin(turn) * 0.4965, -0.0165, Math.cos(turn) * 0.4965);
      wall.rotation.y = turn;
      this.plinth.add(wall);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.998, 0.004, 0.004), new THREE.MeshBasicMaterial({ color: 0x39ff14, toneMapped: false, fog: false }));
      edge.position.set(Math.sin(turn) * 0.4965, 0.002, Math.cos(turn) * 0.4965);
      edge.rotation.y = turn;
      this.plinth.add(edge);
    }
    this.rig.add(this.plinth);
    this.rig.visible = false;
    void this.ask();
  }

  private async ask() {
    const xr = typeof navigator === "undefined" ? undefined : navigator.xr;
    if (!xr) return;
    const can = (m: XRSessionMode) => xr.isSessionSupported(m).catch(() => false);
    const [vr, ar] = await Promise.all([can("immersive-vr"), can("immersive-ar")]);
    this.can = { vr: !!vr, ar: !!ar };
    if (vr || ar) this.g.push();
  }

  hud(): HeadsetHud | null {
    return this.can.vr || this.can.ar || this.on ? { can: this.can, on: this.on, page: this.page, placing: this.placing } : null;
  }

  /** He is stood in the city with his own eyes. */
  get inside() {
    return this.on === "vr";
  }

  // ------------------------------------------------------------ in and out

  /** Must be called from a press: a browser will not start a headset by itself. */
  async start(kind: HeadsetKind) {
    const g = this.g;
    const xr = navigator.xr;
    if (!xr || this.session || this.starting) return;
    this.starting = true;
    g.sound.unlock();
    const root = document.querySelector<HTMLElement>("[data-game-page]");
    try {
      const init: XRSessionInit = { optionalFeatures: ["local-floor", "layers", "hand-tracking"] };
      if (kind === "ar") {
        init.optionalFeatures = ["local-floor", "hit-test", "hand-tracking", "dom-overlay"];
        if (root) init.domOverlay = { root };
      }
      const session = await xr.requestSession(kind === "vr" ? "immersive-vr" : "immersive-ar", init);
      await this.begin(kind, session, root);
    } catch (e) {
      console.warn("[headset]", e);
      this.session = null;
      g.toast(kind === "vr" ? "The headset did not start. Check it is on and try again." : "AR did not start. Let the browser use the camera and try again.", 4);
    } finally {
      this.starting = false;
    }
  }

  private async begin(kind: HeadsetKind, session: XRSession, root: HTMLElement | null) {
    const g = this.g;
    const { renderer } = g.stage;
    this.session = session;
    this.view = g.view;
    this.quality = g.stage.quality;
    this.auto = g.auto;
    // Two pictures seventy times a second and more: the lightest level, straight to the glass.
    g.auto = false;
    g.stage.setQuality("low");
    renderer.xr.setReferenceSpaceType("local-floor");
    renderer.xr.setFramebufferScaleFactor(kind === "vr" ? 0.9 : 1);
    renderer.xr.setFoveation(1);
    // The renderer puts its own size and target back first.
    const ended = () => {
      renderer.xr.removeEventListener("sessionend", ended);
      this.finish();
    };
    renderer.xr.addEventListener("sessionend", ended);
    const pick = (on: boolean) => (e: XRInputSourceEvent) => {
      const h = this.handOf(e.inputSource);
      h.selecting = on;
    };
    const down = pick(true);
    const up = pick(false);
    session.addEventListener("selectstart", down);
    session.addEventListener("selectend", up);
    this.off.push(
      () => session.removeEventListener("selectstart", down),
      () => session.removeEventListener("selectend", up),
    );
    await renderer.xr.setSession(session);
    this.page = kind === "ar" && !!(session as XRSession & { domOverlayState?: { type?: string } }).domOverlayState?.type;
    this.on = kind;
    this.front.set = false;
    this.extra = 0;
    this.boardAt.set = false;
    this.wasFree = false;
    this.turn = g.camYaw;
    this.placing = kind === "ar";
    this.table.size = 1;
    this.table.yaw = 0;
    if (g.mode === "title") g.play(!g.hasSave);
    if (g.intro) g.endIntro();
    g.view = kind === "vr" ? 3 : 0;
    this.turn = g.camYaw;
    g.scene.add(this.rig);
    this.rig.visible = true;
    this.plinth.visible = kind === "ar";
    // Cut to the table, the city would take the board with it, so in AR that is drawn by itself.
    (kind === "ar" ? this.glass : this.rig).add(this.near);
    g.stage.glass = kind === "ar" ? this.glass : null;
    this.shade.visible = this.tunnel.visible = kind === "vr";
    if (root && !this.page) {
      this.board = new PageBoard(root);
      this.near.add(this.board.mesh);
    }
    if (kind === "ar") {
      g.sky.dome.visible = false;
      this.away = [];
      g.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m instanceof THREE.ShaderMaterial && !m.clipping && o.visible) this.away.push(o);
      });
      renderer.setClearAlpha(0);
      if (session.requestHitTestSource)
        void session
          .requestReferenceSpace("viewer")
          .then((space) => session.requestHitTestSource!({ space }))
          .then((s) => (this.hitSource = s ?? null))
          .catch(() => undefined);
    }
    this.last = 0;
    g.inHeadset(true);
    renderer.setAnimationLoop((now, frame) => this.frame(now, frame));
    g.toast(kind === "ar" ? "Look at a table or the floor, then press to set Memphis down." : "Left stick walks, right stick turns. Point and pull the trigger to use things.", 6);
    g.push();
  }

  stop() {
    void this.session?.end().catch(() => undefined);
  }

  private finish() {
    const g = this.g;
    const { renderer } = g.stage;
    renderer.setAnimationLoop(null);
    renderer.xr.enabled = false;
    for (const f of this.off) f();
    this.off = [];
    this.hitSource?.cancel?.();
    this.hitSource = null;
    this.film = this.media = this.filmNo = null;
    this.session = null;
    this.on = null;
    this.page = false;
    this.placing = false;
    this.hands = [];
    for (const p of this.pointers) this.near.remove(p.line, p.grip, p.dot);
    this.pointers = [];
    if (this.board) {
      this.near.remove(this.board.mesh);
      this.board.dispose();
      this.board = null;
    }
    g.scene.remove(this.rig);
    this.relight();
    this.untrim();
    g.stage.glass = null;
    this.near.position.set(0, 0, 0);
    this.near.quaternion.identity();
    this.near.scale.setScalar(1);
    for (const o of this.away) o.visible = true;
    this.away = [];
    this.rig.visible = false;
    this.rig.scale.setScalar(1);
    renderer.clippingPlanes = [];
    renderer.setClearAlpha(1);
    g.sky.dome.visible = true;
    g.input.xr = null;
    g.view = this.view;
    g.auto = this.auto;
    g.stage.setQuality(this.quality);
    g.inHeadset(false);
    g.push();
  }

  dispose() {
    this.stop();
  }

  // ------------------------------------------------------------ a frame

  private frame(now: number, frame?: XRFrame) {
    if (!frame || !this.on) return;
    const dt = this.last ? clamp((now - this.last) / 1000, 0.001, 0.25) : 1 / 72;
    this.last = now;
    this.sense(frame, dt);
    this.g.headsetFrame(dt);
  }

  private handOf(source: XRInputSource) {
    let h = this.hands.find((q) => q.source === source);
    if (!h) {
      h = { source, side: source.handedness, ray: new THREE.Matrix4(), seen: false, pull: false, was: false, selecting: false, hit: null, menu: false };
      this.hands.push(h);
    }
    return h;
  }

  /** Where his head and hands are, and what they are pressing. */
  private sense(frame: XRFrame, dt: number) {
    const g = this.g;
    const space = g.stage.renderer.xr.getReferenceSpace();
    const session = this.session;
    if (!space || !session) return;
    const pose = frame.getViewerPose(space);
    if (pose) {
      const { position: p, orientation: o } = pose.transform;
      this.head.p.set(p.x, p.y, p.z);
      this.head.q.set(o.x, o.y, o.z, o.w);
      this.head.known = true;
      if (!this.front.set) this.recentre();
    }
    const live = [...session.inputSources].filter((s) => s.targetRayMode !== "screen" || !this.page);
    this.hands = this.hands.filter((h) => live.includes(h.source));
    for (const s of live) this.handOf(s);
    for (const h of this.hands) {
      h.was = h.pull;
      h.pull = h.selecting || !!h.source.gamepad?.buttons[0]?.pressed;
      const at = frame.getPose(h.source.targetRaySpace, space);
      h.seen = !!at;
      if (at) h.ray.fromArray(at.transform.matrix);
    }
    if (this.hitSource && this.placing) {
      const hit = frame.getHitTestResults(this.hitSource)[0]?.getPose(space);
      // Only something flat, not the wall.
      if (hit && Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(_q.copy(hit.transform.orientation as unknown as THREE.Quaternion)).y) > 0.8) {
        _b.set(hit.transform.position.x, hit.transform.position.y, hit.transform.position.z);
        this.table.p.lerp(_b, this.table.p.lengthSq() ? damp(12, dt) : 1);
      }
    }
    this.press(dt);
  }

  /** This way is forward, from here, sat or stood as he is. */
  recentre() {
    this.front.p.copy(this.head.p);
    this.front.yaw = yawOf(this.head.q);
    this.front.set = true;
    this.extra = 0;
    this.boardAt.set = false;
    if (this.on === "ar" && this.placing) this.ahead();
  }

  /** On the table in front of him: a step away, a little under the chin. */
  private ahead() {
    const y = yawOf(this.head.q);
    this.table.p.set(this.head.p.x + Math.sin(y) * 0.95, this.head.p.y - 0.62, this.head.p.z + Math.cos(y) * 0.95);
    this.table.yaw = y;
  }

  place() {
    this.placing = false;
    this.g.sound.ui();
    this.g.push();
  }
  lift() {
    this.placing = true;
    this.ahead();
    this.g.push();
  }
  resize(by: number) {
    this.table.size = clamp(this.table.size + by, 0, SCALES.length - 1);
    this.g.push();
  }

  /** Sticks, buttons and pulls, as the game's own actions. */
  private press(dt: number) {
    const g = this.g;
    const { input } = g;
    const on = new Set<Action>();
    const xr = { x: 0, y: 0, gas: 0, brake: 0, on };
    const wheels = input.driving;
    const busy = !!g.activity;
    const paused = !!g.overlay;
    const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    let stickR = 0;
    this.aimBoard();
    for (const h of this.hands) {
      const pad = h.source.gamepad;
      const b = (i: number) => !!pad?.buttons[i]?.pressed;
      const right = h.side !== "left";
      const sx = dead(pad?.axes[2] ?? 0);
      const sy = dead(pad?.axes[3] ?? 0);
      const sticks = (pad?.axes.length ?? 0) >= 4;
      if (sticks && right) {
        stickR = sx;
        if (h.hit && sy) this.board?.scroll(h.hit.u, h.hit.v, sy * 900 * dt);
        if (b(4)) on.add("interact");
        if (b(5)) {
          // Up out of his seat: once a press, since the way out of a screen is the same button.
          if (g.show.watching && !paused) {
            if (!this.backed) g.leaveSeat();
          } else on.add("back");
        }
        this.backed = b(5);
        if (b(1)) on.add(g.show.watching ? "reload" : "run");
        if (b(3)) this.recentre();
        if (wheels) xr.gas = pad?.buttons[0]?.value ?? 0;
      } else if (sticks) {
        xr.x = sx;
        xr.y = -sy;
        if (b(4)) on.add("action");
        if (b(5)) on.add("pause");
        if (b(1)) on.add(input.fps ? "reload" : "run");
        if (b(3)) on.add("run");
        if (wheels) xr.brake = pad?.buttons[0]?.value ?? 0;
      }
      // The trigger: the board first, then whatever is in hand.
      const fresh = h.pull && !h.was;
      if (fresh) {
        h.menu = !!h.hit && (paused || !!this.board?.at(h.hit.u, h.hit.v).hot);
        if (h.menu && h.hit && this.board?.press(h.hit.u, h.hit.v)) this.tap(h, 0.4, 20);
        if (this.placing && !h.menu) {
          this.place();
          h.menu = true;
        }
      }
      if (!h.pull) h.menu = false;
      if (!h.pull || h.menu || paused || wheels) continue;
      if (g.show.watching) on.add("aim");
      else if (input.fps) on.add(right ? "action" : "aim");
      else if (busy) on.add("action");
      else if (g.prompt) on.add("interact");
      else if (!sticks) {
        // No sticks to walk with: point the way and hold.
        const yaw = this.rayYaw(h) - g.camYaw;
        xr.x = -Math.sin(yaw);
        xr.y = Math.cos(yaw);
      } else if (right) on.add("interact");
    }
    if (this.on === "vr") {
      if (Math.abs(stickR) < 0.4) this.flicked = false;
      else if (Math.abs(stickR) > 0.7 && !this.flicked) {
        this.flicked = true;
        const by = -Math.sign(stickR) * SNAP;
        if (this.wasFree) this.turn = wrapAngle(this.turn + by);
        else this.extra = wrapAngle(this.extra + by);
        this.boardAt.set = false;
      }
    } else this.table.yaw = wrapAngle(this.table.yaw - stickR * dt * 1.6);
    input.xr = xr;
  }

  /** A little knock in the hand. */
  tap(h: Hand, strength: number, ms: number) {
    const pad = h.source.gamepad as (Gamepad & { hapticActuators?: readonly { pulse?: (v: number, ms: number) => Promise<boolean> }[] }) | undefined;
    void pad?.hapticActuators?.[0]?.pulse?.(strength, ms)?.catch?.(() => undefined);
  }
  buzz(ms: number) {
    for (const h of this.hands) this.tap(h, 0.7, ms);
  }

  private rayYaw(h: Hand) {
    _m.multiplyMatrices(this.rig.matrixWorld, h.ray);
    _a.setFromMatrixColumn(_m, 2).negate();
    return Math.atan2(_a.x, _a.z);
  }

  /** Where each hand points on the board. */
  private aimBoard() {
    const mesh = this.board?.mesh;
    for (const h of this.hands) {
      h.hit = null;
      if (!mesh?.visible || !h.seen) continue;
      _m.multiplyMatrices(this.rig.matrixWorld, h.ray);
      _ray.ray.origin.setFromMatrixPosition(_m);
      _ray.ray.direction.setFromMatrixColumn(_m, 2).negate().normalize();
      const at = _ray.intersectObject(mesh, false)[0];
      if (at?.uv) h.hit = { u: at.uv.x, v: at.uv.y };
    }
  }

  /** Stood on his own feet, or holding a blaster: the way he faces is his own business. */
  private get free() {
    const g = this.g;
    return g.input.fps || (g.eyes && g.mode === "walk" && !g.activity && !g.show.watching);
  }

  // ------------------------------------------------------------ round the game's own step

  /** A lamp's reach is measured by the lens, so on a table every lamp would be a searchlight. */
  private relight() {
    for (const l of this.lamps) {
      l.lamp.intensity = l.power;
      l.lamp.distance = l.far;
    }
    this.lamps.length = 0;
  }
  private dim() {
    const s = this.rig.scale.x;
    this.g.scene.traverseVisible((o) => {
      if (!(o instanceof THREE.PointLight || o instanceof THREE.SpotLight)) return;
      this.lamps.push({ lamp: o, power: o.intensity, far: o.distance });
      o.intensity /= Math.pow(s, o.decay);
      o.distance /= s;
    });
  }

  /** Before the game moves: his head turns Benji's. */
  before() {
    const g = this.g;
    this.relight();
    if (!this.head.known) return;
    if (this.on === "ar") {
      this.rig.updateMatrixWorld(true);
      _q.copy(this.rig.quaternion).multiply(this.head.q);
      g.camYaw = yawOf(_q);
      return;
    }
    const free = this.free;
    if (free !== this.wasFree) {
      if (free) this.face(g.camYaw);
      this.gave = g.camYaw;
      this.extra = 0;
      this.wasFree = free;
      this.boardAt.set = false;
    }
    if (!free) return;
    // The game has turned him round itself, through a door or out of a car: that way is forward now.
    if (Math.abs(wrapAngle(g.camYaw - this.gave)) > 0.02) this.face(g.camYaw);
    let yaw = this.turn + wrapAngle(yawOf(this.head.q) - this.front.yaw);
    _a.set(0, 0, -1).applyQuaternion(this.head.q);
    let pitch = Math.asin(clamp(_a.y, -1, 1));
    if (g.input.fps) {
      // The blaster goes where the hand points.
      const h = this.hands.find((q) => q.seen && q.side === "right") ?? this.hands.find((q) => q.seen);
      if (h) {
        yaw = this.rayYaw(h);
        _a.setFromMatrixColumn(_m, 2).negate();
        pitch = Math.asin(clamp(_a.normalize().y, -1, 1));
      }
      g.aimAt(wrapAngle(yaw), pitch);
    } else {
      g.camYaw = wrapAngle(yaw);
      g.pitch = clamp(pitch, -1.25, 1.2);
    }
    this.gave = g.camYaw;
  }

  /** Turn his body so that where he is looking now is `yaw`. */
  private face(yaw: number) {
    if (this.on !== "vr") return;
    this.turn = yaw - (this.head.known ? wrapAngle(yawOf(this.head.q) - this.front.yaw) : 0);
    this.boardAt.set = false;
  }

  /** In AR the drawings turn to face him, not a lens behind Benji. */
  lens() {
    if (this.on !== "ar" || !this.head.known) return;
    const cam = this.g.camera;
    this.rig.updateMatrixWorld(true);
    cam.position.copy(this.head.p).applyMatrix4(this.rig.matrixWorld);
  }

  /** After the game has put its lens where it wants it: carry him there. */
  after(dt: number) {
    const g = this.g;
    if (this.on === "ar") {
      this.layTable(dt);
      this.dim();
    } else {
      const cam = g.camera;
      if (this.free) _q.setFromAxisAngle(UP, this.turn + Math.PI);
      else if (g.fairRide.seeing && g.activity === g.fairRide) _q.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.extra));
      else _q.setFromAxisAngle(UP, yawOf(cam.quaternion) + Math.PI + this.extra);
      // Whatever way he was facing when he last faced front is the way the seat faces.
      _q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, -(this.front.yaw + Math.PI)));
      this.rig.scale.setScalar(1);
      this.rig.quaternion.copy(_q);
      this.rig.position.copy(cam.position).sub(_b.copy(this.front.p).applyQuaternion(_q));
      this.shade.material.opacity = g.live.fade;
      this.shade.visible = g.live.fade > 0.01;
      const pace = this.free ? clamp((Math.hypot(g.vel.x, g.vel.z) - 2.5) / 7, 0, 1) : 0;
      const t = this.tunnel.material;
      t.opacity += (pace * 0.85 - t.opacity) * damp(5, dt);
      this.tunnel.visible = t.opacity > 0.02;
    }
    this.rig.updateMatrixWorld(true);
    this.hang(dt);
    this.point();
    this.project();
  }

  /**
   * Leave out whatever is not on the table. Two eyes a finger's width apart are metres apart at this
   * scale, which the renderer's own test for what is in view gets wrong, so that is off meanwhile.
   */
  private trim(dt: number) {
    this.trimIn -= dt;
    if (this.trimIn > 0) return;
    this.trimIn = 0.3;
    const g = this.g;
    const half = (TABLE / 2) * this.rig.scale.x + 4;
    const see = (o: THREE.Object3D) => {
      if (!o.visible || o === this.rig) return;
      for (const c of o.children) see(c);
      const m = o as THREE.Mesh;
      const sprite = o instanceof THREE.Sprite;
      if (!sprite && !m.geometry) return;
      let was = this.trimmed.get(o);
      if (!was) this.trimmed.set(o, (was = { culled: o.frustumCulled, mask: o.layers.mask }));
      o.frustumCulled = false;
      if (!was.culled) return;
      if (sprite) _ball.set(_b.setFromMatrixPosition(o.matrixWorld), 2);
      else {
        const many = o instanceof THREE.InstancedMesh ? o : null;
        if (many && !many.boundingSphere) many.computeBoundingSphere();
        if (!many && !m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        _ball.copy((many ?? m.geometry).boundingSphere!).applyMatrix4(o.matrixWorld);
      }
      const r = _ball.radius + half;
      o.layers.mask = Math.abs(_ball.center.x - g.pos.x) < r && Math.abs(_ball.center.z - g.pos.z) < r ? was.mask : 0;
    };
    see(g.scene);
  }

  private untrim() {
    for (const [o, was] of this.trimmed) {
      o.frustumCulled = was.culled;
      o.layers.mask = was.mask;
    }
    this.trimmed.clear();
    this.trimIn = 0;
  }

  private layTable(dt: number) {
    const g = this.g;
    const t = this.table;
    if (this.placing && !this.hitSource) this.ahead();
    // Indoors there is one room to see, so nearer in.
    const k = SCALES[t.size]! * (g.room ? 0.45 : 1);
    const s = this.rig.scale.x + (k - this.rig.scale.x) * (this.rig.scale.x < 2 ? 1 : damp(6, dt));
    const floor = g.room ? g.floorAt(g.pos.x, g.pos.z) : g.benji.group.position.y - g.benji.lift;
    // North of the table is wherever he was stood when he put it down.
    const turn = Math.PI - t.yaw;
    _q.setFromAxisAngle(UP, turn);
    this.rig.quaternion.copy(_q);
    this.rig.scale.setScalar(s);
    this.rig.position.set(g.pos.x, floor, g.pos.z).sub(_b.copy(t.p).multiplyScalar(s).applyQuaternion(_q));
    this.plinth.position.copy(t.p);
    this.plinth.rotation.y = -turn;
    this.plinth.scale.set(TABLE, 1, TABLE);
    // Cut square, and lift the roof off whatever he has gone into.
    const half = (TABLE / 2) * s;
    const c = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    c.forEach(([x, z], i) => this.planes[i]!.setFromNormalAndCoplanarPoint(_a.set(x, 0, z), _b.set(g.pos.x - x * half, 0, g.pos.z - z * half)));
    this.planes[4]!.setFromNormalAndCoplanarPoint(_a.set(0, -1, 0), _b.set(0, floor + (g.room ? 2.7 : 600), 0));
    this.g.stage.renderer.clippingPlanes = this.planes;
    this.near.position.copy(this.rig.position);
    this.near.quaternion.copy(this.rig.quaternion);
    this.near.scale.copy(this.rig.scale);
    this.near.updateMatrixWorld(true);
    this.trim(dt);
    for (const o of this.away) o.visible = false;
  }

  /** The board: near and square for a screen, out of the way for the scores and prompts. */
  private hang(dt: number) {
    const b = this.board;
    if (!b) return;
    const g = this.g;
    const open = !!g.overlay || g.mode === "title";
    b.update(dt, open);
    const yaw = yawOf(this.head.q);
    const at = this.boardAt;
    // It stays put until he has looked well away from it, then swings round after him.
    const off = wrapAngle(yaw - at.yaw);
    if (!at.set) {
      at.yaw = yaw;
      at.set = true;
    } else if (!open && Math.abs(off) > 0.5) at.yaw = wrapAngle(at.yaw + (off - Math.sign(off) * 0.5) * damp(5, dt));
    const far = open ? 1.35 : 2.3;
    const wide = Math.min(open ? 1.75 : 2.7, (open ? 1.2 : 1.6) * (b.w / b.h));
    const m = b.mesh;
    m.position.set(this.head.p.x + Math.sin(at.yaw) * far, this.head.p.y - (open ? 0.1 : this.on === "ar" ? 0 : 0.62), this.head.p.z + Math.cos(at.yaw) * far);
    m.rotation.set(open || this.on === "ar" ? 0 : -0.24, at.yaw + Math.PI, 0, "YXZ");
    m.scale.set(wide, wide * (b.h / b.w), 1);
  }

  /** What is in his hands, and the lines out of them. */
  private point() {
    while (this.pointers.length < this.hands.length) {
      const flat = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 1, 6).translate(0, 0.5, 0).rotateX(-Math.PI / 2), flat(0x39ff14, 0.75));
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.085, 4, 12).rotateX(Math.PI / 2).translate(0, 0, 0.05), new THREE.MeshBasicMaterial({ color: 0x26302c, fog: false }));
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.011, 20), flat(0xffffff));
      line.renderOrder = 999;
      dot.renderOrder = 1000;
      for (const o of [line, grip, dot]) o.frustumCulled = false;
      this.near.add(line, grip, dot);
      this.pointers.push({ line, grip, dot });
    }
    this.aimBoard();
    this.blaster.visible = false;
    this.pointers.forEach((p, i) => {
      const h = this.hands[i];
      const seen = !!h?.seen && h.source.targetRayMode !== "gaze" && h.source.targetRayMode !== "screen";
      p.grip.visible = seen && !h!.source.hand && !(this.g.input.fps && h!.side === "right");
      p.line.visible = seen;
      p.dot.visible = !!h?.hit;
      if (!h) return;
      h.ray.decompose(p.grip.position, p.grip.quaternion, _a);
      p.line.position.copy(p.grip.position);
      p.line.quaternion.copy(p.grip.quaternion);
      let far = 0.45;
      if (this.g.input.fps && h.side === "right" && seen) {
        this.blaster.visible = true;
        this.blaster.position.copy(p.grip.position);
        this.blaster.quaternion.copy(p.grip.quaternion);
        far = 9;
      }
      if (h.hit && this.board) {
        const m = this.board.mesh;
        _b.set(h.hit.u - 0.5, h.hit.v - 0.5, 0.002).applyMatrix4(m.matrix.compose(m.position, m.quaternion, m.scale));
        p.dot.position.copy(_b);
        p.dot.quaternion.copy(m.quaternion);
        far = _b.distanceTo(p.line.position);
        // Only the screens want a line all the way; the scores just want to be read.
        if (!this.g.overlay && !this.board.at(h.hit.u, h.hit.v).hot) {
          p.dot.visible = false;
          if (!this.blaster.visible) far = 0.45;
        }
      }
      p.line.scale.set(1, 1, far);
    });
  }

  /**
   * The film. Its host lets anyone play it but not paint with it, so it cannot be part of the
   * picture: the headset lays the video itself where the screen is, in front of everything.
   */
  private project() {
    const g = this.g;
    const { renderer } = g.stage;
    const reel = g.reelNow;
    const video = g.show.reelVideo;
    const session = this.session;
    const want = this.on === "vr" && !!reel && !!video && g.show.showing && !g.overlay;
    const base = renderer.xr.getBaseLayer?.();
    if (!want || !session) {
      if (this.film) this.drop(base);
      return;
    }
    if (this.film?.video !== video && this.filmNo !== video) {
      try {
        const space = renderer.xr.getReferenceSpace()!;
        if (typeof XRMediaBinding === "undefined" || !session.renderState.layers?.length || !base) throw new Error("no media layers");
        this.media ??= new XRMediaBinding(session);
        const layer = this.media.createQuadLayer(video, { space, layout: "mono" });
        this.film = { layer, video };
        session.updateRenderState({ layers: [base as XRLayer, layer] });
      } catch (e) {
        console.warn("[headset] film", e);
        this.filmNo = video;
        this.film = null;
        g.toast("This headset can only play the film's sound. The picture shows on a flat screen.", 6);
      }
    }
    const f = this.film;
    if (!f) return;
    // Where the screen is, as the device measures it.
    reel.updateWorldMatrix(true, false);
    _m.copy(this.rig.matrixWorld).invert().multiply(reel.matrixWorld);
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    _m.decompose(p, q, s);
    f.layer.width = s.x;
    f.layer.height = s.y;
    f.layer.transform = new XRRigidTransform({ x: p.x, y: p.y, z: p.z }, { x: q.x, y: q.y, z: q.z, w: q.w });
  }

  private drop(base?: unknown) {
    const f = this.film;
    this.film = null;
    try {
      if (base) this.session?.updateRenderState({ layers: [base as XRLayer] });
      f?.layer.destroy();
    } catch {
      /* the session is on its way out */
    }
  }
}
