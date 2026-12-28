import * as THREE from "three";
import type { Lamp } from "../world/kit";

/**
 * The long smear every lamp and sign leaves on a wet street. The mirror pass draws real
 * reflections, but only on the richer settings and only of what is on screen. These are drawn
 * for every light near the lens, in one call, on every setting: each is a strip on the ground
 * that starts under the lamp and runs toward the camera, worked out on the graphics card.
 */
export class Streaks {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor(lamps: Lamp[]) {
    const base = new THREE.PlaneGeometry(1, 1, 1, 6);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.attributes.position!);
    const at = new Float32Array(lamps.length * 3);
    const col = new Float32Array(lamps.length * 3);
    const c = new THREE.Color();
    lamps.forEach((l, i) => {
      at.set([l.x, l.y, l.z], i * 3);
      c.setHex(l.color);
      col.set([c.r, c.g, c.b], i * 3);
    });
    g.setAttribute("aLamp", new THREE.InstancedBufferAttribute(at, 3));
    g.setAttribute("aColor", new THREE.InstancedBufferAttribute(col, 3));
    g.instanceCount = lamps.length;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aLamp; attribute vec3 aColor;
        varying vec2 vUv2; varying vec3 vCol; varying vec2 vW; varying float vDist;
        void main() {
          float ground = 0.165;
          vec2 to = cameraPosition.xz - aLamp.xz;
          float d = max(length(to), 0.01);
          vec2 dir = to / d;
          vec2 side = vec2(-dir.y, dir.x);
          float h = max(aLamp.y - ground, 0.3);
          float ch = max(cameraPosition.y - ground, 0.3);
          // Where the mirrored lamp would sit, and how far the ripples drag it either way.
          float mid = d * h / (h + ch);
          float half_ = min(mid * 0.85, 1.4 + d * 0.16);
          float along = mid + position.y * 2.0 * half_;
          float wide = 0.3 + d * 0.011;
          vec2 p = aLamp.xz + dir * along + side * position.x * wide * 2.0;
          vUv2 = position.xy * 2.0;
          vCol = aColor;
          vW = p;
          vDist = d;
          gl_Position = d > 120.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p.x, ground, p.y, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv2; varying vec3 vCol; varying vec2 vW; varying float vDist;
        uniform float uPower; uniform float uTime;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          float n = noise(vW * 5.5);
          float x = vUv2.x + (n - 0.5) * 0.9;
          float a = exp(-x * x * 5.0) * smoothstep(1.0, 0.1, abs(vUv2.y));
          a *= 0.35 + 0.9 * smoothstep(0.35, 0.75, noise(vW * vec2(9.0, 9.0) + 4.0));
          a *= smoothstep(120.0, 70.0, vDist) * uPower;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vCol * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** `lights` 0 by day to 1 after dark, `wet` how wet the ground looks. */
  update(lights: number, wet: number, k: number) {
    const p = Math.max(0, lights - 0.35) * 1.5 * Math.min(1.2, wet) * k;
    this.mat.uniforms.uPower!.value = p;
    this.mesh.visible = p > 0.02;
  }
}
