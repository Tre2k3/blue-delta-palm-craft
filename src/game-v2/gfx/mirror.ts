import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";

/**
 * Wet ground. Streets, plazas and polished floors mark their own pixels as they are drawn, and
 * one pass over the finished picture then mirrors the city in just those pixels: neon down the
 * street, lamps in the plaza, people standing on their own reflections.
 *
 * The mark travels in the picture's alpha, which nothing else uses. It is a large negative
 * number, so paint, puddle light and shadows blended over the ground cannot wash it out.
 */

/** Whether a pass that reads the wet mark is there to read it. Drawn straight to the screen, the mark would be a hole. */
export const MARK = { value: 1 };

export type GroundLook = {
  /** How much of the city it mirrors when the street is wet, 0..1 and a little over. */
  wet: number;
  /** Broad light and dark patches, so a tiled picture never reads as tiles. */
  macro: number;
  /** 0: evenly polished. 1: dry stone with standing puddles. */
  puddles: number;
};

export function groundPatch<T extends THREE.Material>(mat: T, look: GroundLook): T {
  mat.userData.ground = look;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uMark = MARK;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGround;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec3 vGround;
        uniform float uMark;
        float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float gNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
        float gBroad = gNoise(vGround.xz * 0.11) * 0.6 + gNoise(vGround.xz * 0.43 + 7.0) * 0.4;
        diffuseColor.rgb *= 1.0 + (gBroad - 0.5) * 2.0 * ${look.macro.toFixed(3)};`,
      )
      .replace(
        "#include <dithering_fragment>",
        /* glsl */ `#include <dithering_fragment>
        ${
          look.wet > 0
            ? `float gPool = smoothstep(0.42, 0.62, gNoise(vGround.xz * 0.23 + 3.0) * 0.65 + gNoise(vGround.xz * 0.9) * 0.35);
        gl_FragColor.a = mix(1.0, -4.0 * ${look.wet.toFixed(3)} * mix(1.0, 0.3 + 0.7 * gPool, ${look.puddles.toFixed(3)}), uMark);`
            : ""
        }`,
      );
  };
  mat.customProgramCacheKey = () => `ground:${look.wet}:${look.macro}:${look.puddles}`;
  return mat;
}

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 uProj;
uniform mat4 uProjInv;
uniform mat4 uView;
uniform mat4 uViewInv;
uniform float uWet;
uniform float uFar;

vec3 viewAt(vec2 uv, float d) {
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec4 c = texture2D(tColor, vUv);
  float mark = clamp(-c.a * 0.25, 0.0, 1.3) * uWet;
  gl_FragColor = vec4(c.rgb, 1.0);
  if (mark < 0.02) return;
  float d = texture2D(tDepth, vUv).x;
  vec3 p = viewAt(vUv, d);
  float dist = length(p);
  if (dist > uFar) return;
  vec3 eye = p / dist;
  vec3 world = (uViewInv * vec4(p, 1.0)).xyz;
  // The film of water is not flat: fine ripples break the picture up, more so along the line of sight.
  float r1 = noise(world.xz * 9.0) - 0.5;
  float r2 = noise(world.xz * 9.0 + 31.0) - 0.5;
  float g = grain(gl_FragCoord.xy) - 0.5;
  vec3 up = mat3(uView) * normalize(vec3(r1 * 0.05, 1.0, r2 * 0.05));
  float facing = max(dot(-eye, up), 0.0);
  float fres = 0.1 + 0.9 * pow(1.0 - facing, 3.0);
  vec3 ray = normalize(reflect(eye, up) + mat3(uView) * vec3(0.0, g * 0.035, 0.0));
  float stride = 0.16 + dist * 0.014;
  float t = stride * (0.75 + g * 0.5);
  vec3 found = vec3(0.0);
  float hit = 0.0;
  float before = t;
  for (int i = 0; i < STEPS; i++) {
    vec3 q = p + ray * t;
    if (q.z > -0.1) break;
    vec4 clip = uProj * vec4(q, 1.0);
    vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0) break;
    float sd = texture2D(tDepth, uv).x;
    float sz = viewAt(uv, sd).z;
    float gap = sz - q.z;
    if (gap > 0.0 && gap < 0.6 + (t - before) * 2.2 && sd < 0.99999) {
      // Walk back to the edge of what was hit.
      float a = before;
      float b = t;
      for (int k = 0; k < 4; k++) {
        float m = (a + b) * 0.5;
        vec3 w = p + ray * m;
        vec4 cc = uProj * vec4(w, 1.0);
        vec2 cu = cc.xy / cc.w * 0.5 + 0.5;
        if (viewAt(cu, texture2D(tDepth, cu).x).z > w.z) { b = m; uv = cu; } else a = m;
      }
      vec2 e = smoothstep(vec2(0.0), vec2(0.1), uv) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - uv);
      hit = e.x * smoothstep(0.0, 0.06, 1.0 - uv.y);
      found = min(texture2D(tColor, uv).rgb, vec3(3.2));
      // Two more looks up the picture smear a light into the long streak it makes on wet tar.
      found += min(texture2D(tColor, uv + vec2(0.0, 0.012)).rgb, vec3(3.2)) * 0.5;
      found += min(texture2D(tColor, uv - vec2(0.0, 0.012)).rgb, vec3(3.2)) * 0.5;
      found *= 0.5;
      break;
    }
    before = t;
    t *= GROW;
    t += stride;
  }
  float k = clamp(mark * fres, 0.0, 0.92) * hit * smoothstep(uFar, uFar * 0.6, dist);
  gl_FragColor.rgb = c.rgb * (1.0 - k * 0.55) + found * k;
}`;

export class MirrorPass extends Pass {
  wet = 0.6;
  private mat: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  constructor(
    private camera: THREE.PerspectiveCamera,
    steps: number,
  ) {
    super();
    this.mat = new THREE.ShaderMaterial({
      defines: { STEPS: steps, GROW: steps > 18 ? "1.12" : "1.22" },
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uProj: { value: new THREE.Matrix4() },
        uProjInv: { value: new THREE.Matrix4() },
        uView: { value: new THREE.Matrix4() },
        uViewInv: { value: new THREE.Matrix4() },
        uWet: { value: 0.6 },
        uFar: { value: 95 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    u.tColor!.value = read.texture;
    u.tDepth!.value = read.depthTexture;
    (u.uProj!.value as THREE.Matrix4).copy(this.camera.projectionMatrix);
    (u.uProjInv!.value as THREE.Matrix4).copy(this.camera.projectionMatrixInverse);
    (u.uView!.value as THREE.Matrix4).copy(this.camera.matrixWorldInverse);
    (u.uViewInv!.value as THREE.Matrix4).copy(this.camera.matrixWorld);
    u.uWet!.value = this.wet;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  dispose() {
    this.mat.dispose();
    this.quad.dispose();
  }
}
