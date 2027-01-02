import * as THREE from "three";
import { clamp, damp, wrapAngle } from "../core/util";
import type { Game } from "../game";
import type { HouseSeat } from "../world/cinema";

const _f = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const GRAIN = 26;

/** A striped tub, open at the top, heaped with popcorn that goes down as he eats. */
function tubMesh() {
  const g = new THREE.Group();
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const x = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) {
    x.fillStyle = i % 2 ? "#d2232c" : "#fff6e4";
    x.fillRect(i * 16, 0, 17, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.07, 0.17, 24, 1, true), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1 }));
  g.add(tub);
  const heap = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0155, 0), new THREE.MeshStandardMaterial({ color: 0xffeab0, roughness: 0.9, flatShading: true, emissive: 0xffe0a0, emissiveIntensity: 0.12 }), 150);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 150; i++) {
    const r = 0.088 * Math.sqrt((i + 0.5) / 150);
    const a = i * 2.4;
    m.makeRotationFromEuler(new THREE.Euler(i, i * 2, i * 3)).setPosition(Math.cos(a) * r, 0.028 * (1 - (r / 0.09) ** 2) + ((i * 7) % 5) * 0.004, Math.sin(a) * r);
    heap.setMatrixAt(i, m);
  }
  heap.frustumCulled = false;
  g.add(heap);
  return { group: g, heap };
}

function cupMesh() {
  const g = new THREE.Group();
  const std = (color: number, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: 0.08, ...o });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.17, 22), std(0x1f8a48)));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.014, 22), std(0xf4f4f4));
  lid.position.y = 0.092;
  g.add(lid);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.13, 8), std(0xffffff));
  straw.position.set(0.008, 0.15, 0);
  straw.rotation.z = -0.12;
  g.add(straw);
  return g;
}

/**
 * Sat down at the pictures: which seat, what he sees from it, and what he has in his hands. From the
 * seat he looks about with his own eyes; the wide view puts the picture edge to edge.
 */
export class Theater {
  seat: HouseSeat;
  view: "seat" | "wide" = "seat";
  /** How much is left of each, 0..1. */
  corn = 0;
  drink = 0;
  pitch = 0;
  private turn = 0;
  private lean = 0;
  private bite = 0;
  private sip = 0;
  private toss = 0;
  private tub = tubMesh();
  private cup = cupMesh();
  private hands = new THREE.Group();
  private grains: { at: THREE.Vector3; v: THREE.Vector3; left: number }[] = [];
  private flying: THREE.InstancedMesh;

  constructor(private g: Game) {
    this.seat = g.rooms.cinema.seat;
    this.hands.add(this.tub.group, this.cup);
    this.hands.visible = false;
    g.scene.add(this.hands);
    this.flying = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.022, 0), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }), GRAIN);
    this.flying.frustumCulled = false;
    this.flying.count = 0;
    g.scene.add(this.flying);
  }

  /** Looking out of his own eyes, so he is not in the picture himself. */
  get eyes() {
    return this.g.show.watching && this.view === "seat";
  }

  fill(what: "popcorn" | "drink") {
    if (what === "popcorn") this.corn = 1;
    else this.drink = 1;
  }

  empty() {
    this.corn = this.drink = 0;
  }

  /** Another seat. If he is watching, he moves there now. */
  choose(id: string) {
    const s = this.g.rooms.cinema.house.find((h) => h.id === id);
    if (!s || s.taken) return false;
    this.seat = s;
    this.g.sound.ui();
    if (this.g.show.watching) this.settle();
    this.g.push();
    return true;
  }

  /** Down into the seat, facing the screen. */
  settle() {
    const g = this.g;
    const s = g.show.film && g.atLot ? g.lot.seat : this.seat;
    g.pos.x = s.x;
    g.pos.z = s.z;
    g.heading = g.camYaw = Math.PI;
    this.turn = this.pitch = this.lean = 0;
    // The drive-in's screen is a long way off: start with it filling the view.
    this.view = g.atLot ? "wide" : "seat";
  }

  setView(v: "seat" | "wide") {
    this.view = v;
    this.g.sound.ui();
    this.g.push();
  }

  eat() {
    if (this.corn <= 0 || this.bite > 0) return;
    this.bite = 0.7;
    this.corn = Math.max(0, this.corn - 1 / 14);
    this.g.sound.crunch();
    if (this.corn < 0.02) this.finish("popcorn");
  }

  sipDrink() {
    if (this.drink <= 0 || this.sip > 0) return;
    this.sip = 1.1;
    this.drink = Math.max(0, this.drink - 1 / 10);
    this.g.sound.slurp();
    if (this.drink < 0.02) this.finish("drink");
  }

  private finish(what: "popcorn" | "drink") {
    if (what === "popcorn") this.corn = 0;
    else this.drink = 0;
    this.g.snackGone(what);
    this.g.toast(what === "popcorn" ? "Down to the kernels. There's more at the counter." : "Nothing but ice left.", 2.4);
  }

  /** A few pieces at the screen, or at somebody's head. */
  throwCorn() {
    if (this.corn <= 0 || this.toss > 0) return;
    this.toss = 0.4;
    this.corn = Math.max(0, this.corn - 1 / 20);
    this.g.sound.whoosh();
    const c = this.g.camera;
    c.getWorldDirection(_f);
    for (let i = 0; i < 4; i++) {
      const v = _f.clone().multiplyScalar(7.5 + i * 0.5);
      v.x += (i - 1.5) * 0.35;
      v.y += 1.9 + (i % 2) * 0.4;
      if (this.grains.length >= GRAIN) this.grains.shift();
      this.grains.push({ at: c.position.clone().addScaledVector(_f, 0.5).add(_p.set(0, -0.15, 0)), v, left: 4 });
    }
    if (this.corn < 0.02) this.finish("popcorn");
  }

  clap() {
    this.g.sound.cheer();
    this.g.audience(this.g.pos.x, this.g.pos.z);
  }

  /** While he is sat: true once he has moved to get up. */
  update(dt: number) {
    const g = this.g;
    const { input } = g;
    if (input.hit("camera")) this.setView(this.view === "seat" ? "wide" : "seat");
    if (input.hit("action")) this.eat();
    if (input.hit("reload")) this.sipDrink();
    if (input.hit("aim")) this.throwCorn();
    this.bite = Math.max(0, this.bite - dt);
    this.sip = Math.max(0, this.sip - dt);
    this.toss = Math.max(0, this.toss - dt);
    const lx = input.takeLook();
    const ly = input.takeLookY();
    if (this.view !== "seat") return;
    this.turn = clamp(this.turn - lx, -2.3, 2.3);
    this.pitch = clamp(this.pitch - ly, -0.95, 0.85);
    // He settles back into the seat.
    this.lean += (1 - this.lean) * damp(2.5, dt);
    const out = g.atLot;
    const floor = out ? g.benji.group.position.y : this.seat.y;
    const p = out ? g.lot.picture : g.rooms.cinema.picture;
    const eyeY = floor + 1.42 - this.lean * 0.18;
    const eyeZ = g.pos.z - 0.12 + this.lean * 0.12;
    // Straight ahead is the middle of the picture, from whichever seat.
    const mx = out ? g.lot.picture.x : g.rooms.cinema.screen.x;
    const far = eyeZ - p.z;
    const yaw = wrapAngle(Math.atan2(mx - g.pos.x, -far) + this.turn);
    const pitch = Math.atan2(p.y - 0.5 - eyeY, far) + this.pitch;
    g.camera.position.set(g.pos.x, eyeY, eyeZ);
    g.camera.lookAt(g.pos.x + Math.sin(yaw) * Math.cos(pitch), eyeY + Math.sin(pitch), eyeZ + Math.cos(yaw) * Math.cos(pitch));
    const fov = g.camera.aspect < 1 ? 70 : 50;
    if (Math.abs(g.camera.fov - fov) > 0.05) {
      g.camera.fov = fov;
      g.camera.updateProjectionMatrix();
    }
  }

  /** Every frame, sat or not: what is in his hands, and whatever is in the air. */
  draw(dt: number) {
    const g = this.g;
    const show = this.eyes && g.overlay !== "cinema";
    this.hands.visible = show;
    if (show) {
      const c = g.camera;
      this.tub.group.visible = this.corn > 0;
      this.cup.visible = this.drink > 0;
      const narrow = c.aspect < 1 ? 0.55 : 1;
      this.hands.position.copy(c.position);
      this.hands.quaternion.copy(c.quaternion);
      const b = Math.sin(Math.min(1, this.bite / 0.7) * Math.PI);
      const s = Math.sin(Math.min(1, this.sip / 1.1) * Math.PI);
      const sway = Math.sin(g.time * 1.3) * 0.003;
      this.tub.group.position.set(-0.36 * narrow + b * 0.14, -0.27 + b * 0.05 + sway, -0.68);
      this.tub.group.rotation.set(0.34 + b * 0.14, 0, -0.06);
      this.tub.heap.position.y = -0.06 + this.corn * 0.125;
      this.tub.heap.scale.setScalar(0.78 + this.corn * 0.22);
      this.cup.position.set(0.4 * narrow - s * 0.33 * narrow, -0.25 + s * 0.1 + sway, -0.7 + s * 0.24);
      this.cup.rotation.set(0.1 + s * 0.35, 0, -0.05);
    }
    if (!this.grains.length && !this.flying.count) return;
    const floorOf = (x: number, z: number) => g.floorAt(x, z);
    const m = new THREE.Matrix4();
    this.grains = this.grains.filter((k) => (k.left -= dt) > 0);
    this.grains.forEach((k, i) => {
      if (k.v.lengthSq() > 0) {
        k.v.y -= 9.8 * dt;
        k.at.addScaledVector(k.v, dt);
        const hit = g.bopped(k.at.x, k.at.y, k.at.z);
        const floor = floorOf(k.at.x, k.at.z) + 0.03;
        if (hit) {
          k.v.set(k.v.x * -0.2, 1, k.v.z * -0.2);
        } else if (k.at.y < floor) {
          k.at.y = floor;
          k.v.set(0, 0, 0);
          k.left = Math.min(k.left, 2.5);
        }
      }
      m.makeRotationFromQuaternion(_q.setFromAxisAngle(_p.set(0.6, 0.8, 0), k.left * 9)).setPosition(k.at);
      this.flying.setMatrixAt(i, m);
    });
    this.flying.count = this.grains.length;
    this.flying.instanceMatrix.needsUpdate = true;
  }
}
