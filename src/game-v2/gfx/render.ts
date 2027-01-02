import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { MARK, MirrorPass } from "./mirror";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

export type Quality = "low" | "medium" | "high";

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.26 }, uPunch: { value: 0 }, uSat: { value: 1.14 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVignette; uniform float uPunch; uniform float uSat; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d) * (1.0 + uPunch * 0.4));
      c.rgb *= mix(1.0 - uVignette, 1.0, v);
      // The look of the boards: rich colour, shadows leaning blue, lights leaning gold.
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = max(mix(vec3(l), c.rgb, uSat), 0.0);
      float bright = smoothstep(0.02, 0.7, l);
      c.rgb *= mix(vec3(0.93, 0.98, 1.12), vec3(1.05, 1.0, 0.94), bright);
      gl_FragColor = c;
    }`,
};

export type Stage = {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  quality: Quality;
  setQuality(q: Quality): void;
  /** Extra factor on the drawing resolution, 0.5..1. The frame-rate governor turns this down first. */
  scale: number;
  setScale(k: number): void;
  setBloom(strength: number): void;
  setPunch(v: number): void;
  /** How wet the ground looks, 0..1.2: how strongly streets and floors mirror the city. */
  setWet(v: number): void;
  /**
   * A shape cut clean out of the picture wherever nothing stands in front of it, so what lies under
   * the game on the page shows through: the film at the picture house. While there is one, the
   * picture is drawn straight to the screen, whose own depth decides what is in front.
   */
  opening: THREE.Mesh | null;
  /** A headset's own eyes, while one is on: the picture is drawn straight to its two screens. */
  eye: THREE.PerspectiveCamera | null;
  /** Drawn over that, whole: the board and his hands, when the city itself is cut to a table. */
  glass: THREE.Scene | null;
  /**
   * Draws the scene once from somewhere else, a few pixels across and out of sight, so that
   * everything seen from there is on the graphics card before the lens arrives. Call it just
   * before render().
   */
  ready(from: THREE.PerspectiveCamera): void;
  render(): void;
  resize(): void;
  dispose(): void;
};

const LIGHT_KEY = "sack-v2-light";
/** Not enough machine for it last time: for a week it starts on the lightest level, whatever was picked. */
export function wasTooMuch() {
  try {
    return Date.now() - Number(localStorage.getItem(LIGHT_KEY) ?? 0) < 6048e5;
  } catch {
    return false;
  }
}
export function tooMuch(yes: boolean) {
  try {
    if (yes) localStorage.setItem(LIGHT_KEY, String(Date.now()));
    else localStorage.removeItem(LIGHT_KEY);
  } catch {
    /* private mode */
  }
}

/** True when the level was asked for in the address bar or picked in the pause menu. */
export function qualityIsChosen() {
  if (new URLSearchParams(window.location.search).get("q") || wasTooMuch()) return true;
  try {
    return !!localStorage.getItem("sack-v2-quality");
  } catch {
    return false;
  }
}

export function pickQuality(): Quality {
  const params = new URLSearchParams(window.location.search);
  const forced = params.get("q");
  if (forced === "low" || forced === "medium" || forced === "high") return forced;
  if (wasTooMuch()) return "low";
  try {
    const saved = localStorage.getItem("sack-v2-quality");
    if (saved === "low" || saved === "medium" || saved === "high") return saved;
  } catch {
    /* private mode */
  }
  // Start in the middle. The game steps up or down from here by itself once it sees the frame rate.
  return "medium";
}

/** A phone, by its own screen and not the window. */
export const smallTouch = () => window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 600;

/**
 * How finely each level draws: dots to the point, at the least and at the most, and how many dots
 * in all it aims for between the two. A phone has a third of a laptop's picture to fill, so it gets
 * there at twice the sharpness for the same work.
 */
const DOTS: Record<Quality, { least: number; most: number; budget: number }> = {
  high: { least: 1.5, most: 2, budget: 1.1e6 },
  medium: { least: 1.1, most: 1.75, budget: 0.85e6 },
  low: { least: 1, most: 2, budget: 1.1e6 },
};

export function makeStage(canvas: HTMLCanvasElement, scene: THREE.Scene, start: Quality): Stage {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // On a headset the picture goes straight to the glass, an inch from his eye. A phone's chip
    // smooths edges for next to nothing, and its lightest level has nothing else to do it with.
    antialias: /OculusBrowser|Quest|Pico|Wolvic/i.test(navigator.userAgent) || (smallTouch() && !wasTooMuch()),
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Characters in tubes, cars and water are cut off at the waterline or the seat.
  renderer.localClippingEnabled = true;
  // Asking after each surface as it is compiled makes the card finish them one at a time.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 1400);

  let composer: EffectComposer;
  let bloom: UnrealBloomPass | null = null;
  let grade: ShaderPass;
  let mirror: MirrorPass | null = null;
  let wet = 0.6;
  let quality: Quality = start;
  let w = 0;
  let h = 0;

  let scale = 1;
  /** Dots drawn for each point of the page: as many as the level can afford, which is more on a small screen. */
  const ratio = () => {
    const d = DOTS[quality];
    const room = Math.max(1, (canvas.clientWidth || window.innerWidth) * (canvas.clientHeight || window.innerHeight));
    const most = wasTooMuch() ? Math.min(d.most, 1.5) : d.most;
    return Math.min(window.devicePixelRatio, Math.max(d.least, Math.min(most, Math.sqrt(d.budget / room)))) * scale;
  };

  const build = () => {
    renderer.setPixelRatio(ratio());
    renderer.shadowMap.enabled = quality !== "low";
    const target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: quality === "high" ? 4 : 0,
    });
    if (quality !== "low") target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    bloom = null;
    mirror = null;
    if (quality !== "low") {
      mirror = new MirrorPass(camera, quality === "high" ? 26 : 14);
      mirror.wet = wet;
      composer.addPass(mirror);
      bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.4, 0.55, 1.0);
      composer.addPass(bloom);
    }
    grade = new ShaderPass(GRADE);
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    w = 0;
    stage.resize();
  };

  const speck = new THREE.WebGLRenderTarget(32, 18, { type: THREE.HalfFloatType });
  const view = new THREE.Vector4();

  const cut = new THREE.Scene();
  const nothing = new THREE.ShaderMaterial({
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    blending: THREE.NoBlending,
    depthWrite: false,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), nothing);
  sheet.matrixAutoUpdate = false;
  cut.add(sheet);

  const stage: Stage = {
    opening: null,
    eye: null,
    glass: null,
    renderer,
    camera,
    get quality() {
      return quality;
    },
    setQuality(q) {
      if (q === quality) return;
      quality = q;
      composer.dispose();
      build();
    },
    get scale() {
      return scale;
    },
    setScale(k) {
      const next = Math.max(0.5, Math.min(1, k));
      if (next === scale) return;
      scale = next;
      w = 0;
      stage.resize();
    },
    setBloom(strength) {
      if (bloom) bloom.strength = strength;
    },
    setWet(v) {
      wet = v;
      if (mirror) mirror.wet = v;
    },
    setPunch(v) {
      grade.uniforms.uPunch!.value = v;
    },
    ready(from) {
      if (stage.eye) return;
      const low = quality === "low";
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      MARK.value = low ? 0 : 1;
      const samples = quality === "high" ? 4 : 0;
      if (speck.samples !== samples) {
        speck.dispose();
        speck.samples = samples;
      }
      // Surfaces are compiled for where they are drawn: the same place the picture itself goes.
      renderer.setRenderTarget(low ? null : speck);
      if (low) {
        renderer.getViewport(view);
        renderer.setViewport(0, 0, 32, 18);
      }
      renderer.render(scene, from);
      if (low) renderer.setViewport(view);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
    },
    render() {
      if (stage.eye) {
        MARK.value = 0;
        // The game's own off-screen drawing must not see two eyes, so they are open only for this.
        renderer.xr.enabled = true;
        renderer.render(scene, stage.eye);
        if (stage.glass) {
          const cut = renderer.clippingPlanes;
          renderer.clippingPlanes = [];
          renderer.autoClear = false;
          renderer.render(stage.glass, stage.eye);
          renderer.autoClear = true;
          renderer.clippingPlanes = cut;
        }
        renderer.xr.enabled = false;
        return;
      }
      // The lightest level draws straight to the screen: no off-screen pass, no grading.
      const straight = quality === "low" || !!stage.opening;
      MARK.value = straight ? 0 : 1;
      if (straight) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        if (stage.opening) {
          sheet.matrix.copy(stage.opening.matrixWorld);
          sheet.matrixWorldNeedsUpdate = true;
          renderer.autoClear = false;
          renderer.render(cut, camera);
          renderer.autoClear = true;
        }
      } else composer.render();
    },
    resize() {
      if (stage.eye) return;
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      if (cw === w && ch === h) return;
      w = cw;
      h = ch;
      renderer.setPixelRatio(ratio());
      composer.setPixelRatio(ratio());
      renderer.setSize(cw, ch, false);
      composer.setSize(cw, ch);
      camera.aspect = cw / Math.max(1, ch);
      camera.updateProjectionMatrix();
    },
    dispose() {
      composer.dispose();
      speck.dispose();
      sheet.geometry.dispose();
      nothing.dispose();
      renderer.dispose();
    },
  };
  build();
  return stage;
}
