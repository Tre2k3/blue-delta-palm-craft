import * as THREE from "three";

const MAX = 48;

/** Little clouds kicked up by feet: a landing, a hard turn, a run starting. One draw for all of them. */
export class Puffs {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private info = new Float32Array(MAX * 2);
  private vel = new Float32Array(MAX * 3);
  private age = new Float32Array(MAX).fill(9);
  private life = new Float32Array(MAX).fill(1);
  private next = 0;
  private mat: THREE.ShaderMaterial;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("info", new THREE.BufferAttribute(this.info, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(0.8, 0.76, 0.7) }, uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute vec2 info; varying float vA; uniform float uScale;
        void main() {
          vA = info.y;
          vec4 v = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = info.x * uScale * length(viewMatrix[0].xyz) / max(0.02, -v.z);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; uniform vec3 uColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.25, d) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor * (1.08 - 0.3 * gl_PointCoord.y), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  /** `dx`,`dz` is the way they are thrown; zero sends them out in a ring. */
  kick(x: number, y: number, z: number, n: number, power: number, dx = 0, dz = 0) {
    for (let i = 0; i < n; i++) {
      const k = this.next;
      this.next = (this.next + 1) % MAX;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const out = dx || dz ? 0.35 : 1;
      this.pos.set([x + Math.cos(a) * 0.12, y + 0.06, z + Math.sin(a) * 0.12], k * 3);
      this.vel.set([Math.cos(a) * power * out + dx * power, 0.35 + Math.random() * 0.5 * power, Math.sin(a) * power * out + dz * power], k * 3);
      this.age[k] = 0;
      this.life[k] = 0.34 + Math.random() * 0.22;
    }
  }

  update(dt: number, light: THREE.Color, height: number) {
    let live = false;
    for (let k = 0; k < MAX; k++) {
      const t = (this.age[k]! += dt) / this.life[k]!;
      if (t >= 1) {
        this.info[k * 2 + 1] = 0;
        this.info[k * 2] = 0;
        continue;
      }
      live = true;
      const drag = Math.exp(-5 * dt);
      for (let c = 0; c < 3; c++) {
        this.vel[k * 3 + c] = this.vel[k * 3 + c]! * drag;
        this.pos[k * 3 + c] = this.pos[k * 3 + c]! + this.vel[k * 3 + c]! * dt;
      }
      this.info[k * 2] = 0.16 + t * 0.42;
      this.info[k * 2 + 1] = 0.5 * (1 - t) * (1 - t);
    }
    this.points.visible = live;
    if (!live) return;
    (this.mat.uniforms.uColor!.value as THREE.Color).setRGB(0.62, 0.58, 0.54).multiply(light);
    this.mat.uniforms.uScale!.value = height * 1.2;
    this.points.geometry.attributes.position!.needsUpdate = true;
    this.points.geometry.attributes.info!.needsUpdate = true;
  }
}
