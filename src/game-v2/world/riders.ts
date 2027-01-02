import * as THREE from "three";
import { later } from "../core/later";
import { lean } from "../gfx/tex";

/**
 * Everybody else on the rides: the city's own people, drawn from the waist up with their hands on
 * the bar or in the air. All of them are on one picture and a carload is one draw. Each stands up
 * in the seat's own direction, turns about it to face the lens, and shows their front, side or
 * back, so they go over the top and upside down with the car they are in.
 */
export const RIDERS = 14;
const ROWS = 5;
const WIDE = 1;
const TALL = 1.25;

export type Seat = { i: number; x: number; y: number; z: number; yaw: number; up: boolean; size?: number };

/** What each of them has on their legs and feet, for the seats that hang in the open. */
const LEGS = [0x17171a, 0x5a86b8, 0x17171a, 0x5a2a9a, 0x3a3c42, 0x17171a, 0xb02030, 0x1c1c20, 0x2a66b8, 0x6a6a6e, 0x7a4a2e, 0x1c1c20, 0xc4b8b8, 0x1c1c20];
const FEET = [0xf4f1ea, 0xf4f1ea, 0xf09ab8, 0xf4f1ea, 0xf4f1ea, 0x5ad0c0, 0xf4f1ea, 0xf4f1ea, 0x2a7a4a, 0x141416, 0x5a3a22, 0xf4f1ea, 0x2a7a4a, 0xf4f1ea];
export const personOf = (i: number) => (((i * 5) % RIDERS) + RIDERS) % RIDERS;
export const legsOf = (i: number) => ({ cloth: LEGS[personOf(i)]!, shoe: FEET[personOf(i)]! });

const shade = { value: new THREE.Color(1, 1, 1) };
/** The light of the hour on them, the same as on everybody in the street. */
export const riderTint = shade.value;

let mat: THREE.MeshBasicMaterial | null = null;

function material() {
  if (mat) return mat;
  const m = (mat = new THREE.MeshBasicMaterial({ alphaTest: 0.45, side: THREE.DoubleSide, visible: false }));
  const get = () =>
    new THREE.TextureLoader().load(`/game-v2/characters/riders/riders${lean.on ? "-small" : ""}.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      m.map = t;
      m.visible = true;
      m.needsUpdate = true;
    });
  // They can come in after the city has: nobody starts at the fair.
  later(get);
  m.onBeforeCompile = (s) => {
    s.uniforms.uShade = shade;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 who;\nattribute vec3 face;")
      .replace(
        "#include <project_vertex>",
        /* glsl */ `
        mat4 seat = modelMatrix;
        #ifdef USE_INSTANCING
          seat = modelMatrix * instanceMatrix;
        #endif
        vec3 at = (seat * vec4(position, 1.0)).xyz;
        vec3 upW = mat3(seat) * vec3(0.0, 1.0, 0.0);
        float scale = length(upW);
        upW /= max(scale, 1e-5);
        float big = scale * length(face);
        vec3 ahead = normalize(mat3(seat) * face);
        vec3 eye = cameraPosition - at - upW * 0.6 * big;
        float far = length(eye);
        vec3 look = eye / max(far, 1e-4);
        vec3 flat_ = look - upW * dot(look, upW);
        float level = length(flat_);
        flat_ = level > 1e-3 ? flat_ / level : ahead;
        vec3 right = cross(upW, flat_);
        // From straight above or below, the drawing tips back so there is still somebody to see.
        vec3 tip = normalize(mix(upW, cross(look, right), 0.8 * smoothstep(0.55, 0.95, abs(dot(look, upW)))));
        float to = dot(flat_, ahead);
        float side = dot(right, ahead);
        float row = who.w > 0.5 ? (to > 0.0 ? 3.0 : 4.0) : to > 0.55 ? 0.0 : to < -0.55 ? 2.0 : 1.0;
        float across = row == 1.0 && side > 0.0 ? 1.0 - who.x : who.x;
        // Nobody is drawn over the lens of whoever shares the seat with them.
        float here = big * step(0.3, far);
        vec3 spot = at + right * (who.x - 0.5) * ${WIDE.toFixed(2)} * here + tip * who.y * ${TALL.toFixed(2)} * here;
        #ifdef USE_MAP
          vMapUv = vec2((who.z + across) / ${RIDERS.toFixed(1)}, 1.0 - (row + 1.0 - who.y) / ${ROWS.toFixed(1)});
        #endif
        vec4 mvPosition = viewMatrix * vec4(spot, 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uShade;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= uShade;");
  };
  return m;
}

/** One mesh with everybody in these seats. */
export function seatRiders(seats: Seat[]) {
  const pos: number[] = [];
  const who: number[] = [];
  const face: number[] = [];
  const idx: number[] = [];
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  seats.forEach((s, n) => {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      pos.push(s.x, s.y, s.z);
      who.push(u, v, personOf(s.i), s.up ? 1 : 0);
      const k = s.size ?? 1;
      face.push(Math.sin(s.yaw) * k, 0, Math.cos(s.yaw) * k);
    }
    idx.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
    box.expandByPoint(p.set(s.x, s.y, s.z));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("who", new THREE.Float32BufferAttribute(who, 4));
  g.setAttribute("face", new THREE.Float32BufferAttribute(face, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(seats.length * 8), 2));
  g.setIndex(idx);
  g.boundingBox = box.expandByScalar(TALL * 1.2);
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const mesh = new THREE.Mesh(g, material());
  mesh.renderOrder = 3;
  return mesh;
}
