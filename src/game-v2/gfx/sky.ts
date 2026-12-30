import * as THREE from "three";
import { clamp01, lerp, smooth } from "../core/util";
import { LEAF_UNIFORMS } from "./foliage";

export type Phase = "golden" | "dusk" | "night" | "day";

export type Look = {
  zenith: THREE.Color;
  horizon: THREE.Color;
  /** Halo around the sun or moon. */
  halo: THREE.Color;
  sun: THREE.Color;
  sunPower: number;
  /** Where the disc hangs in the sky. */
  sunDir: THREE.Vector3;
  /** Where its light falls from: higher than the disc near sunset, so streets are lit and not only walls. */
  lightDir: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiPower: number;
  fog: THREE.Color;
  fogNear: number;
  fogFar: number;
  exposure: number;
  bloom: number;
  /** 0 by day, 1 at night: windows, neon, lamps, headlights. */
  lights: number;
  stars: number;
  cloud: THREE.Color;
  cloudLit: THREE.Color;
  /** Tint for the flat-shaded character cards so they sit in the same light. */
  figure: THREE.Color;
  waterDeep: THREE.Color;
  waterSky: THREE.Color;
  /** Lower is wetter. Roads and the plaza read rain-slick at sunset and at night. */
  roadRough: number;
  env: number;
  /** How strongly the ground mirrors the city. */
  wet: number;
};

const c = (hex: number) => new THREE.Color(hex);
const _wash = new THREE.Color();
const _soft = new THREE.Color(0.86, 0.78, 0.72);
const _white = new THREE.Color(0.8, 0.85, 1);
const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

export const LOOKS: Record<Phase, Look> = {
  // The concept art: the last hour of sun, gold on the brick, blue in the shade.
  golden: {
    zenith: c(0x3b4a8c),
    horizon: c(0xffa257),
    halo: c(0xffb45a),
    sun: c(0xffb068),
    sunPower: 3.9,
    sunDir: dir(0.3, 0.12, -0.94),
    lightDir: dir(0.5, 0.42, -0.62),
    hemiSky: c(0x9aa4dc),
    hemiGround: c(0x7a5642),
    hemiPower: 1.25,
    fog: c(0xd08e62),
    fogNear: 110,
    fogFar: 980,
    exposure: 0.98,
    bloom: 0.3,
    lights: 0.62,
    stars: 0,
    cloud: c(0x8a5674),
    cloudLit: c(0xffab62),
    figure: c(0xffe2c4),
    waterDeep: c(0x1a2438),
    waterSky: c(0xffa054),
    roadRough: 0.6,
    env: 0.62,
    wet: 0.62,
  },
  // The court board: violet sky, every lamp on, the city glowing.
  dusk: {
    zenith: c(0x1c2358),
    horizon: c(0xe0705c),
    halo: c(0xff8a5a),
    sun: c(0xff9a7a),
    sunPower: 0.75,
    sunDir: dir(0.3, 0.02, -0.95),
    lightDir: dir(0.4, 0.6, -0.55),
    hemiSky: c(0x7a78d0),
    hemiGround: c(0x5a3c4a),
    hemiPower: 1.15,
    fog: c(0x6a4470),
    fogNear: 100,
    fogFar: 880,
    exposure: 1.06,
    bloom: 0.46,
    lights: 0.94,
    stars: 0.35,
    cloud: c(0x4a3466),
    cloudLit: c(0xff7a6a),
    figure: c(0xe2d2ea),
    waterDeep: c(0x0e1430),
    waterSky: c(0xc8688a),
    roadRough: 0.5,
    env: 0.6,
    wet: 0.95,
  },
  night: {
    zenith: c(0x081030),
    horizon: c(0x2e3b70),
    halo: c(0x7a8cc0),
    sun: c(0x9ab0ea),
    sunPower: 0.7,
    sunDir: dir(-0.35, 0.62, -0.5),
    lightDir: dir(-0.35, 0.62, -0.5),
    hemiSky: c(0x5064ac),
    hemiGround: c(0x3a2e34),
    hemiPower: 0.95,
    fog: c(0x1c2448),
    fogNear: 80,
    fogFar: 720,
    exposure: 1.08,
    bloom: 0.5,
    lights: 1,
    stars: 1,
    cloud: c(0x141c3c),
    cloudLit: c(0x3a4a80),
    figure: c(0xc8d2ee),
    waterDeep: c(0x060a1c),
    waterSky: c(0x2c3e72),
    roadRough: 0.46,
    env: 0.6,
    wet: 1,
  },
  day: {
    zenith: c(0x2f6fc4),
    horizon: c(0xbfdcf2),
    halo: c(0xfff4d6),
    sun: c(0xfff2dc),
    sunPower: 3.1,
    sunDir: dir(0.42, 0.78, 0.36),
    lightDir: dir(0.42, 0.78, 0.36),
    hemiSky: c(0xcfe4ff),
    hemiGround: c(0x5a6a4a),
    hemiPower: 0.85,
    fog: c(0xc3d8ea),
    fogNear: 140,
    fogFar: 760,
    exposure: 0.98,
    bloom: 0.16,
    lights: 0.06,
    stars: 0,
    cloud: c(0xdfe8f2),
    cloudLit: c(0xffffff),
    figure: c(0xffffff),
    waterDeep: c(0x1c3c4a),
    waterSky: c(0xa8c8e0),
    roadRough: 1,
    env: 0.7,
    wet: 0.16,
  },
};

export const PHASES: Phase[] = ["golden", "dusk", "night", "day"];
const PHASE_SECONDS: Record<Phase, number> = { golden: 260, dusk: 170, night: 280, day: 260 };
const HOURS: Record<Phase, [number, number]> = { golden: [17.6, 19.2], dusk: [19.2, 20.5], night: [20.5, 30.2], day: [6.2, 17.6] };
const BLEND_SECONDS = 9;

function mixLook(a: Look, b: Look, t: number, out: Look) {
  for (const key of Object.keys(a) as (keyof Look)[]) {
    const av = a[key];
    const bv = b[key];
    if (av instanceof THREE.Color) (out[key] as THREE.Color).copy(av).lerp(bv as THREE.Color, t);
    else if (av instanceof THREE.Vector3) (out[key] as THREE.Vector3).copy(av).lerp(bv as THREE.Vector3, t).normalize();
    else (out[key] as number) = lerp(av as number, bv as number, t);
  }
}

function cloneLook(l: Look): Look {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(l)) out[k] = v instanceof THREE.Color || v instanceof THREE.Vector3 ? v.clone() : v;
  return out as Look;
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w;
}`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHalo;
uniform vec3 uSunDir;
uniform vec3 uSun;
uniform vec3 uCloud;
uniform vec3 uCloudLit;
uniform float uStars;
uniform float uTime;
uniform float uDisc;
uniform float uCover;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.34));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  // Wide warm wash toward the sun, tight halo, then the disc.
  col += uHalo * (pow(sd, 3.0) * 0.32 + pow(sd, 22.0) * 0.55);
  col = mix(col, uHorizon * 1.08, pow(1.0 - up, 9.0) * 0.6);
  // Clouds: long banks pulled along the horizon, piled deeper toward the lens, lit from the sun side.
  if (d.y > 0.01) {
    vec2 uv = d.xz / (d.y + 0.13) * vec2(0.92, 1.25) + vec2(uTime * 0.004, uTime * 0.0015);
    vec2 warp = vec2(noise(uv * 1.7), noise(uv * 1.7 + 9.0)) * 0.55;
    float n = fbm(uv + warp);
    float cover = smoothstep(0.42 - uCover * 0.36, 0.7 - uCover * 0.34, n) * smoothstep(0.01, 0.1, d.y);
    // Thickness toward the sun tells the bright rim from the heavy middle.
    float thick = fbm(uv + warp - normalize(uSunDir.xz + 0.001) * 0.16);
    float rim = clamp((n - thick) * 3.2 + 0.42, 0.0, 1.0) * (1.0 - uCover * 0.7);
    vec3 cl = mix(uCloud, uCloudLit, clamp(rim * (0.45 + 0.75 * pow(sd, 1.5)) + pow(sd, 8.0) * 0.5, 0.0, 1.0));
    col = mix(col, cl, cover * (0.84 + uCover * 0.12));
    // High thin streaks above them.
    float wisp = smoothstep(0.55, 0.9, noise(d.xz / (d.y + 0.3) * vec2(1.2, 5.0) + 20.0)) * smoothstep(0.12, 0.4, d.y);
    col = mix(col, uCloudLit, wisp * 0.22 * (1.0 - uCover));
  }
  col += uSun * smoothstep(1.0 - uDisc, 1.0 - uDisc * 0.55, sd) * 3.0;
  if (uStars > 0.01) {
    vec2 sp = d.xz / (abs(d.y) + 0.35) * 90.0;
    float s = step(0.9965, hash(floor(sp)));
    col += vec3(0.85, 0.9, 1.0) * s * uStars * smoothstep(0.05, 0.4, d.y) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(floor(sp)) * 40.0));
  }
  if (d.y < 0.0) col = mix(col, uHorizon * 0.55, clamp(-d.y * 6.0, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  // Drawn straight to the screen on the lightest setting: it needs the same finish as everything else.
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  readonly look: Look = cloneLook(LOOKS.golden);
  readonly dome: THREE.Mesh;
  /** Surfaces mirror the sky. Costly: off on the lightest graphics setting. */
  reflect = true;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  phase: Phase = "golden";
  /** Auto cycle on. Off pins the current phase. */
  auto = true;
  /** How hard it is raining, 0..1: the sky closes over, the sun goes, the far end of the street fades. */
  rain = 0;
  /** Sheet lightning somewhere in the cloud, 1 fading to 0. */
  flash = 0;
  private from: Look = cloneLook(LOOKS.golden);
  private blend = 1;
  private clock = 0;
  private time = 0;
  private uniforms: Record<string, THREE.IUniform>;
  private envs: Partial<Record<Phase, THREE.Texture>> = {};

  constructor(
    private scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
  ) {
    this.uniforms = {
      uZenith: { value: this.look.zenith },
      uHorizon: { value: this.look.horizon },
      uHalo: { value: this.look.halo },
      uSunDir: { value: this.look.sunDir },
      uSun: { value: this.look.sun },
      uCloud: { value: this.look.cloud },
      uCloudLit: { value: this.look.cloudLit },
      uStars: { value: 0 },
      uTime: { value: 0 },
      uDisc: { value: 0.0016 },
      uCover: { value: 0 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false }),
    );
    this.dome.scale.setScalar(900);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    const cam = this.sun.shadow.camera;
    cam.left = -46;
    cam.right = 46;
    cam.top = 46;
    cam.bottom = -46;
    cam.near = 20;
    cam.far = 320;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
    scene.add(this.hemi);
    scene.fog = new THREE.Fog(0xd98a4a, 90, 620);

    // Reflections come from the sky itself, baked once per phase.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const probe = new THREE.Scene();
    const probeMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, uniforms: {} });
    const probeDome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), probeMat);
    probeDome.scale.setScalar(50);
    probe.add(probeDome);
    for (const phase of PHASES) {
      const l = LOOKS[phase];
      probeMat.uniforms = {
        uZenith: { value: l.zenith },
        uHorizon: { value: l.horizon },
        uHalo: { value: l.halo },
        uSunDir: { value: l.sunDir },
        uSun: { value: l.sun },
        uCloud: { value: l.cloud },
        uCloudLit: { value: l.cloudLit },
        uStars: { value: 0 },
        uTime: { value: 0 },
        uDisc: { value: 0.004 },
        uCover: { value: 0 },
      };
      probeMat.needsUpdate = true;
      this.envs[phase] = pmrem.fromScene(probe, 0.02, 1, 120).texture;
    }
    pmrem.dispose();
    probeDome.geometry.dispose();
    probeMat.dispose();
    scene.environment = this.envs.golden ?? null;
  }

  setPhase(phase: Phase, instant = false) {
    if (phase === this.phase && this.blend >= 1) return;
    mixLook(this.from, LOOKS[this.phase], smooth(this.blend), this.from);
    this.phase = phase;
    this.blend = instant ? 1 : 0;
    this.clock = 0;
    if (instant) this.from = cloneLook(LOOKS[phase]);
  }

  /** Which part of the day it is, as people live it. */
  get part(): "morning" | "day" | "sunset" | "night" {
    if (this.phase === "day") return this.clock < PHASE_SECONDS.day * 0.42 ? "morning" : "day";
    return this.phase === "night" ? "night" : "sunset";
  }

  /** The time of day as a watch shows it: each phase is a stretch of the real clock. */
  watch() {
    const [from, to] = HOURS[this.phase];
    const h = (from + (to - from) * Math.min(1, this.clock / PHASE_SECONDS[this.phase])) % 24;
    const m = Math.floor((h % 1) * 60);
    return `${Math.floor(h) % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  }

  next() {
    this.setPhase(PHASES[(PHASES.indexOf(this.phase) + 1) % PHASES.length]!);
  }

  /** Follow keeps the shadow box and the dome on the player. */
  update(dt: number, follow: THREE.Vector3, camera: THREE.Camera) {
    this.time += dt;
    if (this.auto) {
      this.clock += dt;
      if (this.clock > PHASE_SECONDS[this.phase]) this.next();
    }
    if (this.blend < 1) this.blend = clamp01(this.blend + dt / BLEND_SECONDS);
    const t = smooth(this.blend);
    mixLook(this.from, LOOKS[this.phase], t, this.look);
    const l = this.look;
    const r = this.rain;
    if (r > 0.001) {
      // `look` is worked out afresh every frame, so the weather is laid over it here.
      const grey = (l.fog.r + l.fog.g + l.fog.b) / 3;
      _wash.setRGB(grey * 0.9, grey * 0.95, grey * 1.05);
      l.fog.lerp(_wash, 0.45 * r);
      l.horizon.lerp(l.fog, 0.6 * r);
      l.zenith.lerp(l.fog, 0.35 * r);
      l.halo.multiplyScalar(1 - 0.7 * r);
      l.cloud.lerp(l.fog, 0.5 * r);
      l.cloudLit.lerp(l.fog, 0.6 * r);
      l.sunPower *= 1 - 0.6 * r;
      l.hemiPower *= 1 - 0.15 * r;
      l.fogNear *= 1 - 0.5 * r;
      l.fogFar *= 1 - 0.42 * r;
      l.stars *= 1 - r;
      l.waterSky.lerp(l.fog, 0.4 * r);
    }
    if (this.flash > 0.001) {
      const f = this.flash * this.flash;
      l.cloud.lerp(_white, 0.35 * f);
      l.cloudLit.lerp(_white, 0.6 * f);
      l.hemiPower += 0.3 * f;
    }
    this.uniforms.uCover!.value = r;
    this.uniforms.uStars!.value = l.stars;
    this.uniforms.uTime!.value = this.time;
    this.dome.position.copy(camera.position);
    this.sun.color.copy(l.sun);
    this.sun.intensity = l.sunPower;
    this.sun.target.position.set(follow.x, 0, follow.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(l.lightDir, 150);
    LEAF_UNIFORMS.uTime.value = this.time;
    LEAF_UNIFORMS.uSunDir.value.copy(l.sunDir);
    LEAF_UNIFORMS.uSunCol.value.copy(l.sun).multiplyScalar(l.sunPower * 0.42);
    this.hemi.color.copy(l.hemiSky);
    this.hemi.groundColor.copy(l.hemiGround);
    this.hemi.intensity = l.hemiPower;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(l.fog);
    fog.near = l.fogNear;
    fog.far = l.fogFar;
    if (!this.reflect) {
      // No sky reflections on the lightest setting: the sky light stands in for them.
      if (this.scene.environment) this.scene.environment = null;
      // Less coloured than the richer levels' fill, which has the sky's own reflections to balance it.
      this.hemi.color.lerp(_soft, 0.42);
      this.hemi.groundColor.lerp(_soft, 0.16);
      this.hemi.intensity = l.hemiPower + l.env * 2.6;
    } else {
      const env = t > 0.5 || !this.scene.environment ? this.envs[this.phase] : undefined;
      if (env && this.scene.environment !== env) this.scene.environment = env;
      this.scene.environmentIntensity = l.env;
    }
  }
}
