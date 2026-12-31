import * as THREE from "three";
import { Card } from "../actors/card";
import { BAND } from "../assets/cast";
import type { HudState } from "../core/types";
import { clamp, damp, lerp, rng } from "../core/util";
import type { Activity, Game } from "../game";
import { Batch } from "../gfx/batch";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Frame, MAT, PROPS, YAW, emissiveMat, neon, sign, std, type BuildCtx } from "../world/kit";
import { MARKERS, NOTES, NOTE_AT, PLACES, TROLLEY_STOPS, MAIN_Z } from "../world/downtown";
import { VISTAS } from "../world/ascend";
import { ROYAL_DOOR } from "../world/heart";
import { CURB, LANDMARKS, RIVER_Z, ROAD_HALF, SITES, STREETS_X, deckAt, siteFrame, sitePoint, type Deck } from "../world/map";

const Y0 = CURB;

const PHONES = [
  { x: STREETS_X[3] + ROAD_HALF + 1.5, z: 92, yaw: YAW.east },
  { x: 118, z: MAIN_Z + ROAD_HALF + 2.8, yaw: YAW.south },
  { x: 288, z: MAIN_Z + ROAD_HALF + 2.8, yaw: YAW.south },
];
const COLD = [
  { x: 28, z: -172, yaw: YAW.west },
  { x: 74.6, z: -160.4, yaw: YAW.north },
  { x: -44, z: 122.8 - 8, yaw: YAW.west },
  { x: 137.6, z: 412, yaw: YAW.west },
  { x: 262, z: MAIN_Z + ROAD_HALF + 2.9, yaw: YAW.north },
];
const SCOPES = [
  { x: 24, z: RIVER_Z + 1.6 },
  { x: 128, z: RIVER_Z + 1.6 },
  { x: -206, z: RIVER_Z + 1.6 },
];
const DRINKS = ["Peach Nehi", "Grape Faygo", "Cold Topp Cola", "Sweet tea, extra sweet", "Red pop", "Lemon lime", "Ice water, on the house"];
const CALLS: [string, string][] = [
  ["K Blanco", "How'd you know I'd call this one? New drop's coming. Keep your phone on."],
  ["Court OG", "They're running two-on-two down here and they need one. Bring your handle."],
  ["Unc J", "Nephew. They're biting off the end of the pier. Don't tell nobody."],
  ["Mama Dee", "You eaten today? I got a plate with your name on it at the trucks."],
  ["Nitro", "Main to Riverside, three laps. You know where I'm parked."],
  ["Wrong number", "Is this the Peabody? I want to book the ducks for a birthday."],
];
const FLOCKS: [number, number][] = [
  [302, 34],
  [-32, 92],
  [4, -176],
  [-262, -178],
];
/** What there is to find with a telescope: where it is, and what to say about it. */
const SIGHTS = [
  { name: "The M Bridge", x: 640, y: 34, z: -270, say: "Two arches, one big M" },
  { name: "The Pyramid", x: LANDMARKS.pyramid.x, y: 40, z: LANDMARKS.pyramid.z, say: "Thirty-two stories of steel" },
  { name: "Mud Island", x: 430, y: 4, z: -250, say: "Across the harbor" },
  { name: "Big River Crossing", x: -452, y: 14, z: -262, say: "Walk to Arkansas" },
  { name: "The riverboat", x: 0, y: 6, z: -262, say: "Working the channel" },
  { name: "The arches", x: 246, y: 32, z: -358, say: "Strung with bulbs from end to end" },
  { name: "The Arkansas side", x: 40, y: 12, z: -345, say: "Another state, right there" },
];

type Duck = { mesh: THREE.Group; feet: THREE.Object3D[] };

/**
 * Everything on the street with a use to it that is not a game in its own right. All of it is
 * found by walking up to it, and none of it is needed for anything: it is there because a city has it.
 */
export class Things {
  private spray: THREE.InstancedMesh;
  private drops: { p: THREE.Vector3; v: THREE.Vector3; t: number }[] = [];
  private hydrant = { x: 0, z: 0, left: 0 };
  private phone = { i: 0, wait: 40, ringing: 0, beat: 0 };
  private handsets: THREE.Mesh[] = [];
  private birds: THREE.InstancedMesh;
  private wings: THREE.InstancedMesh;
  private flock: { hx: number; hz: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; up: number; peck: number }[] = [];
  private ducks: Duck[] = [];
  private march = { on: false, t: 0, quack: 0 };
  private buskers: { card: Card; a: string; b: string; x: number; z: number; beat: number; hot: number; near: boolean }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  readonly sit: Sit;
  readonly scope: Scope;
  readonly studio: Studio;

  constructor(private g: Game) {
    this.sit = new Sit(g);
    this.scope = new Scope(g);
    this.studio = new Studio(g);
    const root = g.city.exterior;
    const drop = new THREE.SphereGeometry(0.034, 6, 4);
    this.spray = new THREE.InstancedMesh(drop, new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.6 }), 420);
    this.spray.frustumCulled = false;
    this.spray.visible = false;
    root.add(this.spray);
    for (let i = 0; i < 420; i++) this.drops.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: i / 420 });

    this.build(root);
    [this.birds, this.wings] = this.pigeons();
    root.add(this.birds, this.wings);
    this.duckLine(root);
    for (const [who, x, z] of [
      ["sax", STREETS_X[3] + ROAD_HALF + 2.6, 84],
      ["guitar", 262, MAIN_Z + ROAD_HALF + 2.4],
      ["guitar", -99, MAIN_Z + ROAD_HALF + 2.6],
    ] as const) {
      const art = BAND.find((b) => b.id === who)!;
      const card = new Card({ front: art.frames[0] }, art.heights[0]);
      card.place(x, z);
      root.add(card.group);
      this.buskers.push({ card, a: art.frames[0], b: art.frames[1], x, z, beat: 0, hot: 0, near: false });
    }
    this.wire();
  }

  // ------------------------------------------------------------------ putting it all out

  private build(root: THREE.Object3D) {
    const solid = new Batch();
    const flat = new Batch();
    const ctx = { solid, flat, ground: new Batch(), glow: this.g.city.glow, solids: this.g.city.solids, lamps: [], rand: rng(9) } as BuildCtx;
    const iron = MAT.black();
    const steel = MAT.chrome();
    for (const p of PHONES) {
      const f = new Frame(ctx, p.x, p.z, p.yaw);
      f.box(0.9, 0.1, 0.8, 0, Y0 + 0.05, 0, iron);
      for (const s of [-1, 1]) {
        f.box(0.06, 2.2, 0.7, s * 0.42, Y0 + 1.15, 0, MAT.glassDark());
        for (const z of [-0.36, 0.36]) f.box(0.06, 2.3, 0.06, s * 0.42, Y0 + 1.15, z, steel);
      }
      f.box(0.84, 1.05, 0.05, 0, Y0 + 0.58, -0.36, std(0x1d3f9a, 0.4, 0.2));
      f.box(0.84, 1.1, 0.04, 0, Y0 + 1.7, -0.36, MAT.glassDark());
      f.box(0.94, 0.3, 0.82, 0, Y0 + 2.42, 0, iron);
      for (const [z, y] of [[0.42, 0], [-0.42, Math.PI]] as const) f.wall(0.8, 0.22, 0, Y0 + 2.42, z, sign("PHONE", "#ffffff", "#1d3f9a", { w: 192, h: 52 }), flat, y);
      f.box(0.4, 0.6, 0.14, 0, Y0 + 1.4, -0.27, std(0x23252a, 0.4, 0.4));
      f.box(0.2, 0.16, 0.03, 0.05, Y0 + 1.36, -0.19, steel);
      const set = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.18, 3, 8), iron);
      set.position.set(f.wx(-0.14, -0.17), Y0 + 1.45, f.wz(-0.14, -0.17));
      root.add(set);
      this.handsets.push(set);
      f.solid(-0.46, 0.46, -0.42, -0.2);
    }
    COLD.forEach((p, i) => {
      const f = new Frame(ctx, p.x, p.z, p.yaw);
      const c = [0xb3261c, 0x1d3f9a, 0x1f6a3c][i % 3]!;
      f.box(1, 1.95, 0.82, 0, Y0 + 0.98, 0, std(c, 0.35, 0.1));
      f.wall(0.58, 1.12, -0.13, Y0 + 1.22, 0.42, emissiveMat(ctx, 0xdff2ff, 0.5, 1.2), flat);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) f.add(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), std([0xb3261c, 0x2a7a3c, 0xe8901e, 0x7a2ab8, 0x1d5fb0][(r * 3 + k + i) % 5]!, 0.3, 0.3), -0.34 + k * 0.14, Y0 + 0.83 + r * 0.27, 0.44);
      f.wall(0.92, 0.2, 0, Y0 + 1.84, 0.42, neon(ctx, "COLD DRINKS", "#ffffff", { w: 256, h: 56, border: false }), flat);
      f.box(0.14, 0.3, 0.03, 0.36, Y0 + 1.35, 0.42, steel);
      f.box(0.6, 0.18, 0.04, -0.08, Y0 + 0.4, 0.42, iron);
      f.solid(-0.5, 0.5, -0.41, 0.41);
    });
    for (const p of SCOPES) {
      solid.cyl(0.16, 0.22, 0.12, p.x, Y0 + 0.06, p.z, iron, 12);
      solid.cyl(0.05, 0.07, 1.2, p.x, Y0 + 0.66, p.z, iron, 10);
      solid.add(new THREE.SphereGeometry(0.17, 14, 10), std(0x8d939b, 0.3, 0.8), p.x, Y0 + 1.36, p.z);
      for (const s of [-0.09, 0.09]) solid.add(new THREE.CylinderGeometry(0.075, 0.06, 0.44, 12), std(0x8d939b, 0.3, 0.8), p.x + s, Y0 + 1.4, p.z - 0.08, 0, Math.PI / 2);
    }
    // The red carpet at the Peabody, and the fountain at the end of it.
    const f = this.peabody(ctx);
    const red = std(0x9e1b22, 0.95);
    f.flat(1.3, 2.4, 0, Y0 + 0.055, 1.9, red, solid);
    f.flat(4.9, 1.1, -1.8, Y0 + 0.057, 2.5, red, solid);
    f.flat(4.9, 0.06, -1.8, Y0 + 0.06, 3.02, MAT.gold(), solid);
    f.flat(3.6, 0.06, -2.45, Y0 + 0.06, 1.98, MAT.gold(), solid);
    const stone = std(0xd8ccb4, 0.5);
    f.add(new THREE.CylinderGeometry(1.1, 1.18, 0.5, 24), stone, -5.4, Y0 + 0.25, 2.3);
    f.add(new THREE.CylinderGeometry(0.98, 0.98, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x3a7a94, roughness: 0.08, metalness: 0.4 }), -5.4, Y0 + 0.5, 2.3);
    f.add(new THREE.CylinderGeometry(0.16, 0.24, 0.8, 12), stone, -5.4, Y0 + 0.85, 2.3);
    f.add(new THREE.CylinderGeometry(0.42, 0.16, 0.16, 18), stone, -5.4, Y0 + 1.3, 2.3);
    f.box(0.5, 0.14, 0.7, -3.95, Y0 + 0.07, 2.4, red);
    f.box(0.3, 0.3, 0.7, -4.08, Y0 + 0.15, 2.4, red);
    f.solid(-6.5, -4.2, 1.2, 3.4);
    solid.build(root, { cast: true, receive: true, name: "things", chunk: 160 });
    flat.build(root, { cast: false, receive: false, name: "things-flat", chunk: 160 });
  }

  /** The Peabody's own door, on Union. */
  private peabody(ctx: BuildCtx) {
    const L = { maxX: STREETS_X[5] - ROAD_HALF - 3.5 };
    return new Frame(ctx, L.maxX - 1, LANDMARKS.peabody.z, YAW.east);
  }

  private pigeons() {
    const paint = (g: THREE.BufferGeometry, hex: number) => {
      const c = new THREE.Color(hex);
      const n = g.attributes.position!.count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(a, 3));
      return g;
    };
    const torso = paint(new THREE.SphereGeometry(0.085, 9, 7).scale(0.8, 0.85, 1.45), 0x7d8492);
    const tail = paint(new THREE.ConeGeometry(0.05, 0.16, 6).rotateX(-Math.PI / 2).scale(1.2, 0.35, 1).translate(0, 0.01, -0.17), 0x3a3f4a);
    const neck = paint(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.5, 1).translate(0, 0.08, 0.1), 0x3f6a62);
    const head = paint(new THREE.SphereGeometry(0.042, 8, 6).translate(0, 0.16, 0.125), 0x565d6b);
    const bill = paint(new THREE.ConeGeometry(0.013, 0.05, 5).rotateX(Math.PI / 2).translate(0, 0.155, 0.18), 0x2a2a2e);
    const count = FLOCKS.length * 14;
    const mesh = new THREE.InstancedMesh(mergeGeometries([torso, tail, neck, head, bill])!, new THREE.MeshLambertMaterial({ vertexColors: true }), count);
    mesh.frustumCulled = false;
    // Two wings with their tips up: scaled from full height to upside down, that is a wingbeat.
    const wing = new THREE.BufferGeometry();
    const tri: number[] = [];
    for (const s of [-1, 1]) tri.push(s * 0.04, 0, 0.09, s * 0.19, 0.1, 0.05, s * 0.05, 0, -0.1, s * 0.19, 0.1, 0.05, s * 0.34, 0.22, -0.08, s * 0.05, 0, -0.1);
    wing.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
    wing.computeVertexNormals();
    const wings = new THREE.InstancedMesh(wing, new THREE.MeshLambertMaterial({ color: 0x99a1b0, side: THREE.DoubleSide }), count);
    wings.frustumCulled = false;
    const r = rng(41);
    for (const [x, z] of FLOCKS)
      for (let i = 0; i < 14; i++) {
        const hx = x + (r() - 0.5) * 6;
        const hz = z + (r() - 0.5) * 6;
        this.flock.push({ hx, hz, x: hx, y: 0, z: hz, vx: 0, vy: 0, vz: 0, yaw: r() * 6, up: 0, peck: r() * 6 });
      }
    return [mesh, wings] as const;
  }

  private duckLine(root: THREE.Object3D) {
    for (let i = 0; i < 5; i++) {
      const drake = i === 0;
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
        m.position.set(x, y, z);
        m.castShadow = true;
        g.add(m);
        return m;
      };
      const b = new THREE.SphereGeometry(0.14, 12, 9);
      b.scale(0.85, 0.8, 1.45);
      add(b, drake ? 0x9a9488 : 0x8a6a48, 0, 0.2, 0);
      add(new THREE.SphereGeometry(0.12, 10, 8), drake ? 0x5a3422 : 0x7a5a3c, 0, 0.23, 0.12);
      add(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 8), drake ? 0xf2efe6 : 0x8a6a48, 0, 0.35, 0.17);
      add(new THREE.SphereGeometry(0.075, 10, 8), drake ? 0x1f6a44 : 0x7a5a3c, 0, 0.46, 0.19);
      add(new THREE.BoxGeometry(0.06, 0.025, 0.1), 0xe0a02a, 0, 0.45, 0.29);
      const feet = [-1, 1].map((s) => add(new THREE.BoxGeometry(0.06, 0.02, 0.1), 0xe08a1e, s * 0.06, 0.02, 0.02));
      g.scale.setScalar(1.25);
      g.visible = false;
      root.add(g);
      this.ducks.push({ mesh: g, feet });
    }
  }

  // ------------------------------------------------------------------ what each one does

  private wire() {
    const g = this.g;
    for (const b of PROPS.benches) {
      const x = b.x + Math.sin(b.yaw) * 0.85;
      const z = b.z + Math.cos(b.yaw) * 0.85;
      g.addSpot("street", x, z, 1.15, "Take a seat", () => this.sit.start(b.x, b.z, b.yaw));
    }
    for (const h of PROPS.hydrants)
      g.addSpot("street", h.x, h.z, 1.3, () => (this.hydrant.left > 0 && this.hydrant.x === h.x && this.hydrant.z === h.z ? "Shut it off" : "Kick the hydrant open"), () => this.kick(h));
    PHONES.forEach((p, i) => {
      const x = p.x + Math.sin(p.yaw) * 0.8;
      const z = p.z + Math.cos(p.yaw) * 0.8;
      g.addSpot("street", x, z, 1.4, () => (this.phone.ringing > 0 && this.phone.i === i ? "Answer the phone" : "Check for change"), () => this.answer(i));
    });
    for (const p of COLD) g.addSpot("street", p.x + Math.sin(p.yaw) * 1, p.z + Math.cos(p.yaw) * 1, 1.4, "Cold drink · $2", () => this.drink());
    for (const p of SCOPES) g.addSpot("street", p.x, p.z + 0.9, 1.5, "Look through the telescope", () => this.scope.start(p.x, p.z));
    for (const m of MARKERS) g.addSpot("street", m.x, m.z + 0.9, 1.7, `Read the plaque: ${m.title}`, () => this.read(m));
    for (const b of this.buskers) g.addSpot("street", b.x, b.z, 2.2, "Tip the busker · $2", () => this.tip(b));
    const door = this.peabody({} as BuildCtx);
    g.addSpot("street", door.wx(1.6, 2.9), door.wz(1.6, 2.9), 2.2, "Watch the Peabody Ducks march", () => this.startMarch(), () => !this.march.on);
    g.addSpot("street", PLACES.sun.door.x - 0.4, PLACES.sun.door.z, 2.2, "Sun Studio: cut a record · $5", () => this.studio.start("sun"));
    g.addSpot("street", PLACES.stax.door.x, PLACES.stax.door.z - 0.6, 2.4, "Stax: sit in with the band · $5", () => this.studio.start("stax"));
    g.addSpot("street", SETS.royal.at.x, SETS.royal.at.z, 2.4, "Royal Studios: cut one with the band · $5", () => this.studio.start("royal"));
    g.addSpot("street", PLACES.arcade.door.x, PLACES.arcade.door.z, 2.4, "Breakfast at the Arcade · $9", () => this.eat());
    for (const s of TROLLEY_STOPS) g.addSpot("street", s.x, MAIN_Z + ROAD_HALF + 0.9, 3.2, () => this.trolleyLabel(), () => this.hop());
  }

  private trolleyLabel() {
    const g = this.g;
    if (g.trolleys.near(g.pos.x, g.pos.z)) return "Ride the trolley · $1";
    const d = Math.min(...g.trolleys.cars.map((c) => Math.abs(c.x - g.pos.x)));
    return `Trolley's ${d < 60 ? "just up the line" : `${Math.round(d / 7 / 10) * 10 || 10} seconds or so out`}`;
  }

  private hop() {
    const g = this.g;
    const c = g.trolleys.near(g.pos.x, g.pos.z);
    if (!c) return g.sound.ui();
    if (!g.spend(1)) return;
    g.trolleys.board(c);
  }

  private kick(h: { x: number; z: number }) {
    const g = this.g;
    const on = this.hydrant.left > 0 && this.hydrant.x === h.x && this.hydrant.z === h.z;
    this.hydrant = { ...h, left: on ? 0 : 16 };
    g.sound.board();
    if (on) return;
    g.sound.splash(1);
    g.cheer(h.x, h.z, 16, 2.4);
    if (!g.save.flags.hydrant) {
      g.save.flags.hydrant = true;
      g.earn(0, 3, { quiet: true });
      g.toast("Summer on the block. +3 respect", 3);
    }
  }

  private answer(i: number) {
    const g = this.g;
    if (this.phone.ringing > 0 && this.phone.i === i) {
      const [who, line] = CALLS[Math.floor(Math.random() * CALLS.length)]!;
      this.phone.ringing = 0;
      this.phone.wait = 90 + Math.random() * 90;
      g.say(who, line);
      g.earn(25, 1);
      return;
    }
    const key = `coins${i}_${Math.floor(g.time / 240)}`;
    if (this.checked === key) return g.toast("Nothing in the slot this time.", 2);
    this.checked = key;
    const n = 1 + Math.floor(Math.random() * 3);
    g.earn(n, 0);
    g.toast(`Somebody left $${n} in the coin return.`, 2.4);
  }
  private checked = "";

  private drink() {
    const g = this.g;
    if (!g.spend(2)) return;
    g.sound.board();
    g.feed(60);
    g.toast(`${DRINKS[Math.floor(Math.random() * DRINKS.length)]}. Cold as it gets.`, 2.6);
    g.emit("drink");
  }

  private eat() {
    const g = this.g;
    if (!g.spend(9)) return;
    g.feed(240);
    g.earn(0, 1, { quiet: true });
    g.toast("Sweet potato pancakes, extra syrup. The neon's older than your granddaddy.", 4);
    g.emit("ate");
  }

  private read(m: (typeof MARKERS)[number]) {
    const g = this.g;
    g.sound.ui();
    g.readMarker({ ...m, kind: "cast" }, "#2a5a3a");
    const key = `plaque_${m.id}`;
    if (g.save.flags[key]) return;
    g.save.flags[key] = true;
    g.earn(0, 2, { quiet: true });
    const got = MARKERS.filter((q) => g.save.flags[`plaque_${q.id}`]).length;
    if (got === MARKERS.length) {
      g.earn(250, 15);
      g.moment(2);
      g.toast("Every plaque in the city read. You know your Memphis. +$250", 5);
    } else g.toast(`Memphis history  ${got} of ${MARKERS.length}  ·  +2 respect`, 3);
    g.persist();
  }

  private tip(b: Things["buskers"][number]) {
    const g = this.g;
    if (!g.spend(2)) return;
    b.hot = 8;
    g.earn(0, 1, { quiet: true });
    g.cheer(b.x, b.z, 12, 1.6);
    g.toast("\"Preciate you.\" He plays it like the rent's due.", 3);
  }

  private startMarch() {
    this.march = { on: true, t: 0, quack: 0 };
    this.g.sound.fanfare();
    this.g.say("Duckmaster", "Ladies and gentlemen, the world famous Peabody Ducks!");
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number, eye: THREE.Vector3) {
    const g = this.g;
    this.water(dt, eye);
    this.phones(dt, eye);
    this.flap(dt, eye);
    this.waddle(dt);
    this.busk(dt, eye);
    // The brass notes: found by walking on them.
    if (g.mode === "walk" && g.place === "street" && Math.abs(g.pos.x - STREETS_X[3]) < 12)
      NOTE_AT.forEach((n, i) => {
        if (g.save.flags[`note${i}`] || Math.hypot(n.x - g.pos.x, n.z - g.pos.z) > 0.8) return;
        g.save.flags[`note${i}`] = true;
        const got = NOTES.filter((_, k) => g.save.flags[`note${k}`]).length;
        g.sound.pluck(got);
        g.earn(10, 1, { quiet: true });
        if (got === NOTES.length) {
          g.earn(200, 12);
          g.moment(2);
          g.toast("Every brass note on Beale. The street plays for you now. +$200", 5);
        } else g.toast(`${NOTES[i]!.name}  ·  ${NOTES[i]!.line}  ·  ${got} of ${NOTES.length} notes`, 3.2);
        g.persist();
      });
  }

  private water(dt: number, eye: THREE.Vector3) {
    const h = this.hydrant;
    h.left = Math.max(0, h.left - dt);
    const near = Math.hypot(eye.x - h.x, eye.z - h.z) < 90;
    this.spray.visible = h.left > 0 && near;
    if (!this.spray.visible) return;
    const force = Math.min(1, h.left * 0.6);
    this.drops.forEach((d, i) => {
      d.t += dt * 1.05;
      if (d.t >= 1) {
        d.t %= 1;
        const a = Math.random() * Math.PI * 2;
        d.p.set(h.x, Y0 + 0.55, h.z);
        d.v.set(Math.cos(a) * (0.6 + Math.random() * 1.9), (4.4 + Math.random() * 2.4) * force, Math.sin(a) * (0.6 + Math.random() * 1.9));
      }
      d.v.y -= 9.8 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < Y0) d.p.y = Y0;
      this.s.set(1, 1 + Math.abs(d.v.y) * 0.75, 1).multiplyScalar(1 - d.t * 0.3);
      this.m.compose(d.p, this.q.identity(), this.s);
      this.spray.setMatrixAt(i, this.m);
    });
    this.spray.instanceMatrix.needsUpdate = true;
    this.wet += dt;
    if (this.wet > 0.5 && Math.hypot(eye.x - h.x, eye.z - h.z) < 26) {
      this.wet = 0;
      this.g.sound.splash(0.35);
    }
  }
  private wet = 0;

  private phones(dt: number, eye: THREE.Vector3) {
    const p = this.phone;
    if (p.ringing <= 0) {
      p.wait -= dt;
      if (p.wait > 0) return;
      // Whichever is nearest, if any of them is near enough to be heard.
      let best = -1;
      let bd = 60;
      PHONES.forEach((q, i) => {
        const d = Math.hypot(q.x - eye.x, q.z - eye.z);
        if (d < bd) [bd, best] = [d, i];
      });
      if (best < 0 || this.g.mode !== "walk") return void (p.wait = 6);
      p.i = best;
      p.ringing = 26;
      p.beat = 0;
      return;
    }
    p.ringing -= dt;
    p.beat -= dt;
    if (p.beat <= 0) {
      p.beat = 2.6;
      if (Math.hypot(PHONES[p.i]!.x - eye.x, PHONES[p.i]!.z - eye.z) < 46) this.g.sound.ring();
    }
    this.handsets[p.i]!.rotation.z = p.beat > 1.9 ? Math.sin(p.beat * 90) * 0.16 : 0;
    if (p.ringing <= 0) p.wait = 60 + Math.random() * 60;
  }

  /** Pigeons: heads down till somebody runs through them. */
  private flap(dt: number, eye: THREE.Vector3) {
    const g = this.g;
    const speed = g.mode === "drive" ? 9 : g.benji.speed;
    const px = g.mode === "drive" ? g.driver.x : g.pos.x;
    const pz = g.mode === "drive" ? g.driver.z : g.pos.z;
    let shown = false;
    let spooked = false;
    this.flock.forEach((b, i) => {
      const near = Math.hypot(eye.x - b.hx, eye.z - b.hz) < 70;
      if (!near) {
        this.m.makeScale(0, 0, 0);
        this.birds.setMatrixAt(i, this.m);
        this.wings.setMatrixAt(i, this.m);
        return;
      }
      shown = true;
      const dx = b.x - px;
      const dz = b.z - pz;
      const d = Math.hypot(dx, dz) || 1;
      if (b.up <= 0 && d < (speed > 5 ? 4.6 : 1.6) && g.place === "street") {
        b.up = 5 + Math.random() * 3;
        b.vx = (dx / d) * 3 + (Math.random() - 0.5) * 3;
        b.vz = (dz / d) * 3 + (Math.random() - 0.5) * 3;
        b.vy = 3 + Math.random() * 2;
        spooked = true;
      }
      let flutter = 0;
      if (b.up > 0) {
        b.up -= dt;
        // Out and round, and home again.
        const back = b.up < 3;
        const tx = back ? b.hx - b.x : 0;
        const tz = back ? b.hz - b.z : 0;
        b.vx += (back ? tx * 1.1 - b.vx * 0.9 : -b.vz * 0.7) * dt;
        b.vz += (back ? tz * 1.1 - b.vz * 0.9 : b.vx * 0.7) * dt;
        b.vy += ((back ? -b.y * 0.9 : 4.5 - b.y) - b.vy) * dt * 1.6;
        b.x += b.vx * dt;
        b.y = Math.max(0, b.y + b.vy * dt);
        b.z += b.vz * dt;
        b.yaw = Math.atan2(b.vx, b.vz);
        flutter = Math.sin(g.time * 34 + i);
        if (b.up <= 0) {
          if (Math.hypot(tx, tz) > 0.5 || b.y > 0.05) b.up = 0.1;
          else {
            b.y = 0;
            b.up = 0;
          }
        }
      } else b.peck += dt;
      const nod = b.up > 0 ? 0 : Math.max(0, Math.sin(b.peck * 2.1 + i)) * 0.55;
      this.q.setFromEuler(new THREE.Euler(nod, b.yaw, 0, "YXZ"));
      this.v.set(b.x, Y0 + 0.12 + b.y, b.z);
      this.m.compose(this.v, this.q, this.s.set(1.15, 1.15, 1.15));
      this.birds.setMatrixAt(i, this.m);
      if (b.up > 0) this.m.compose(this.v, this.q, this.s.set(1.3, flutter * 1.3 || 0.01, 1.3));
      else this.m.makeScale(0, 0, 0);
      this.wings.setMatrixAt(i, this.m);
    });
    this.birds.visible = this.wings.visible = shown;
    if (shown) this.birds.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
    if (spooked) g.sound.whoosh();
  }

  /** Out of the door, down the carpet, up the little steps and in. */
  private waddle(dt: number) {
    const k = this.march;
    if (!k.on) return;
    const g = this.g;
    k.t += dt;
    k.quack -= dt;
    const f = this.peabody({} as BuildCtx);
    const path: [number, number, number][] = [
      [0, 0.5, 0],
      [0, 1.9, 0],
      [-0.5, 2.45, 0],
      [-3.6, 2.45, 0],
      [-3.9, 2.42, 0.14],
      [-4.1, 2.4, 0.32],
      [-4.5, 2.4, 0.42],
      [-4.72, 2.5, 0.4],
    ];
    const seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i]![0], p[1] - path[i]![1]));
    const total = seg.reduce((a, b) => a + b, 0);
    let done = true;
    this.ducks.forEach((d, i) => {
      const far = Math.max(0, k.t * 0.62 - i * 0.62);
      d.mesh.visible = far > 0;
      let left = Math.min(far, total);
      let j = 0;
      while (j < seg.length - 1 && left > seg[j]!) left -= seg[j++]!;
      const a = path[j]!;
      const b = path[j + 1]!;
      const u = clamp(left / seg[j]!, 0, 1);
      const lx = lerp(a[0], b[0], u);
      const lz = lerp(a[1], b[1], u);
      const swim = far >= total;
      if (!swim) done = false;
      const ring = k.t * 0.5 + i * 1.25;
      const x = swim ? -5.4 + Math.cos(ring) * 0.68 : lx;
      const z = swim ? 2.3 + Math.sin(ring) * 0.68 : lz;
      d.mesh.position.set(f.wx(x, z), Y0 + (swim ? 0.36 : lerp(a[2], b[2], u) + 0.06), f.wz(x, z));
      const hx = swim ? -Math.sin(ring) : b[0] - a[0];
      const hz = swim ? Math.cos(ring) : b[1] - a[1];
      const want = Math.atan2(f.wx(hx, hz) - f.wx(0, 0), f.wz(hx, hz) - f.wz(0, 0));
      d.mesh.rotation.y += Math.atan2(Math.sin(want - d.mesh.rotation.y), Math.cos(want - d.mesh.rotation.y)) * damp(8, dt);
      d.mesh.rotation.z = swim ? 0 : Math.sin(k.t * 11 + i * 1.7) * 0.13;
      d.feet.forEach((q, n) => (q.position.z = 0.02 + (swim ? 0 : Math.sin(k.t * 11 + i * 1.7 + n * Math.PI) * 0.05)));
    });
    if (k.quack <= 0 && Math.hypot(g.pos.x - f.ox, g.pos.z - f.oz) < 26) {
      k.quack = 0.5 + Math.random() * 0.9;
      g.sound.quack();
    }
    if (done && !this.paid) {
      this.paid = true;
      g.cheer(f.ox, f.oz, 22, 2.4);
      const first = !g.save.flags.ducks;
      g.save.flags.ducks = true;
      g.earn(0, first ? 8 : 1, { quiet: true });
      g.toast(first ? "Five ducks, one red carpet, every day since 1933. +8 respect" : "Same time tomorrow.", 4);
      g.persist();
    }
    if (k.t > total / 0.62 + 34) {
      k.on = this.paid = false;
      for (const d of this.ducks) d.mesh.visible = false;
    }
  }
  private paid = false;

  private busk(dt: number, eye: THREE.Vector3) {
    for (const b of this.buskers) {
      const d = Math.hypot(eye.x - b.x, eye.z - b.z);
      const near = d < 60;
      b.card.visible = b.card.group.visible = near;
      if (!near) continue;
      b.hot = Math.max(0, b.hot - dt);
      const pace = b.hot > 0 ? 3.6 : 2;
      const was = Math.floor(b.beat);
      b.beat += dt * pace;
      const now = Math.floor(b.beat);
      if (now !== was) {
        b.card.setArt({ front: now % 2 ? b.b : b.a });
        if (d < 22 && this.g.place === "street" && this.g.mode === "walk") this.g.sound.pluck((now * 5 + ((now / 4) | 0) * 2) % 9);
      }
      b.card.heading = Math.atan2(eye.x - b.x, eye.z - b.z);
      b.card.lift = b.hot > 0 ? Math.abs(Math.sin(b.beat * Math.PI)) * 0.06 : 0;
      b.card.update(dt, eye, this.g.tint);
    }
  }
}

/** Sat on a bench, with the lens going slowly round him and nothing asked of anybody. */
class Sit implements Activity {
  hints: [string, string][] = [
    ["W A S D", "Get up"],
    ["Mouse / right stick", "Look around"],
  ];
  private yaw = 0;
  private t = 0;
  private at = { x: 0, z: 0, yaw: 0 };
  private cam = new THREE.Vector3();
  constructor(private g: Game) {}

  start(x: number, z: number, yaw: number) {
    const g = this.g;
    this.at = { x, z, yaw };
    this.t = 0;
    this.yaw = yaw + Math.PI + 0.7;
    g.begin(this, "whack");
    g.sound.step();
  }

  update(dt: number) {
    const g = this.g;
    this.t += dt;
    const a = this.at;
    const seated = g.benji.has("swing");
    const out = seated ? 0.12 : 0.62;
    g.pos.x = a.x + Math.sin(a.yaw) * out;
    g.pos.z = a.z + Math.cos(a.yaw) * out;
    g.vel.x = g.vel.z = 0;
    g.heading = a.yaw;
    g.benji.speed = 0;
    g.benji.pose = seated ? "swing" : null;
    g.benji.side = seated;
    g.benji.lift = seated ? 0.16 : 0;
    this.yaw -= g.input.takeLook() - dt * 0.06;
    const r = 4.6 + Math.min(2.4, this.t * 0.14);
    this.cam.set(a.x - Math.sin(this.yaw) * r, CURB + 1.75 + Math.min(1, this.t * 0.06), a.z - Math.cos(this.yaw) * r);
    if (this.t <= dt) g.camera.position.copy(this.cam);
    else g.camera.position.lerp(this.cam, damp(4, dt));
    g.camera.lookAt(a.x, CURB + 1.15, a.z);
    if (this.t > 12 && this.t - dt <= 12) {
      g.earn(0, 1, { quiet: true });
      g.toast("Nowhere to be. +1 respect", 2.6);
    }
    const m = g.input.move();
    if (this.t > 0.4 && (Math.hypot(m.x, m.y) > 0.4 || g.input.hit("interact") || g.input.hit("action"))) this.quit();
  }

  quit() {
    const g = this.g;
    g.pos.x = this.at.x + Math.sin(this.at.yaw) * 1;
    g.pos.z = this.at.z + Math.cos(this.at.yaw) * 1;
    g.camYaw = this.yaw;
    g.end("walk");
  }

  hud() {
    /* Nothing to keep score of. */
  }
}

/** The big binoculars on the river walk. Find every sight and the city tips its hat. */
class Scope implements Activity {
  hints: [string, string][] = [
    ["W A S D / mouse", "Swing it round"],
    ["Hold Space", "Zoom in"],
    ["Q", "Step away"],
  ];
  private yaw = 0;
  private pitch = 0;
  private fov = 30;
  private at = { x: 0, z: 0 };
  private on = "";
  private held = 0;
  /** What is out there from here, the height of the eyepiece, the way it faces, and what each find is saved under. */
  private list: { name: string; x: number; y: number; z: number; say: string }[] = SIGHTS;
  private eye = CURB + 1.62;
  private face = 0;
  private high = false;
  private key = "sight_";
  private dir = new THREE.Vector3();
  private to = new THREE.Vector3();
  constructor(private g: Game) {}

  /** Without a `deck` it is one of the telescopes on the river rail. */
  start(x: number, z: number, deck: Deck | null = null) {
    this.at = { x, z };
    this.yaw = 0;
    this.high = !!deck;
    this.list = deck ? VISTAS.filter((v) => deckAt(v.x, v.z) !== deck && Math.hypot(v.x - deck.x, v.z - deck.z) > 30) : SIGHTS;
    this.eye = deck ? deck.y + 1.62 : CURB + 1.62;
    this.key = deck ? `view_${deck.id}_` : "sight_";
    // Set pointing out over the rail, away from the middle of the deck.
    this.face = deck ? Math.PI - Math.atan2(x - deck.x, z - deck.z) : 0;
    this.pitch = deck ? -0.12 : 0.05;
    this.fov = 40;
    this.g.begin(this, "whack");
    this.g.sound.ui();
  }

  update(dt: number) {
    const g = this.g;
    const i = g.input;
    const m = i.move();
    const slow = this.fov / 40;
    this.yaw = clamp(this.yaw + (m.x * dt * 0.9 + i.takeLook() * 0.55) * slow, this.high ? -99 : -1.62, this.high ? 99 : 1.62);
    this.pitch = clamp(this.pitch + (m.y * dt * 0.5 - i.takeLookY() * 0.45) * slow, this.high ? -0.8 : -0.12, 0.5);
    this.fov += ((i.down("action") ? 9 : 30) - this.fov) * damp(4, dt);
    g.benji.visible = false;
    g.vel.x = g.vel.z = 0;
    const c = g.camera;
    const yaw = this.face + this.yaw;
    // Up on a deck the eye goes out past the rail and its plates.
    const out = this.high ? 1.7 : 0.5;
    c.position.set(this.at.x + Math.sin(this.face) * out, this.eye, this.at.z - Math.cos(this.face) * out);
    this.dir.set(Math.sin(yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(yaw) * Math.cos(this.pitch));
    c.lookAt(c.position.x + this.dir.x, c.position.y + this.dir.y, c.position.z + this.dir.z);
    c.fov = this.fov;
    c.updateProjectionMatrix();
    let best = "";
    let score = 0.13 * (this.fov / 30) + 0.035;
    for (const s of this.list) {
      const x = s.name === "The riverboat" ? g.city.boat.group.position.x : s.x;
      this.to.set(x - c.position.x, s.y - c.position.y, s.z - c.position.z).normalize();
      const a = this.to.angleTo(this.dir);
      if (a < score) [score, best] = [a, s.name];
    }
    if (best !== this.on) {
      this.on = best;
      this.held = 0;
      if (best) g.sound.ui();
      g.push();
    }
    this.held += dt;
    if (best && this.held > 0.8 && !g.save.flags[this.key + best]) {
      g.save.flags[this.key + best] = true;
      const got = this.seen();
      g.sound.cash();
      g.earn(10, 1, { quiet: true });
      if (got === this.list.length) {
        g.earn(120, 8);
        g.toast(this.high ? "You've picked out all of Memphis from up here. +$120" : "You've seen the whole river. +$120", 4);
        g.moment(1);
      } else g.toast(`${best} spotted  ·  ${got} of ${this.list.length}`, 2.6);
      g.push();
    }
  }

  private seen() {
    return this.list.filter((s) => this.g.save.flags[this.key + s.name]).length;
  }

  quit() {
    const g = this.g;
    g.benji.visible = true;
    g.pos.x = this.at.x;
    g.pos.z = this.at.z + 1;
    g.camYaw = Math.PI;
    if (this.high) {
      g.pos.x -= Math.sin(this.face) * 0.9;
      g.pos.z += Math.cos(this.face) * 0.9 - 1;
      g.camYaw = g.heading = Math.PI - this.face;
    }
    g.end("walk");
  }

  hud(h: HudState) {
    const s = this.list.find((q) => q.name === this.on);
    h.machine = { name: "Telescope", stats: [["Looking at", s ? s.name : this.high ? "Memphis" : "The river", s ? "#ffd23a" : undefined], ["Spotted", `${this.seen()} of ${this.list.length}`]], call: s ? s.say : "", meter: false, act: "Zoom" };
  }
}

const SETS = {
  sun: { name: "Sun Studio", song: "Rockabilly in E", pace: 1.02, light: 0xffd06a, at: PLACES.sun.door, yaw: -Math.PI / 2, wins: "sun_cut" },
  stax: { name: "Stax", song: "Soulsville groove", pace: 0.86, light: 0xff8a6a, at: PLACES.stax.door, yaw: Math.PI, wins: "stax_cut" },
  royal: { name: "Royal Studios", song: "Slow and easy, like Al", pace: 0.78, light: 0xff6a5a, at: sitePoint(SITES.fourway, ROYAL_DOOR.lx, ROYAL_DOOR.lz + 3.4), yaw: siteFrame(SITES.fourway).yaw, wins: "royal_cut" },
} as const;

/** A session: twelve hits on the beat. The needle swings, the light is green, come in on time. */
class Studio implements Activity {
  hints: [string, string][] = [
    ["Space", "Come in when the needle is in the green"],
    ["Q", "Walk out"],
  ];
  private set: (typeof SETS)[keyof typeof SETS] = SETS.sun;
  private t = 0;
  private pace = 1;
  private n = 0;
  private good = 0;
  private run = 0;
  private best = 0;
  private lo = 0.4;
  private hi = 0.6;
  private call = "";
  private callLeft = 0;
  private cheer = 0;
  private done = false;
  private cam = new THREE.Vector3();
  constructor(private g: Game) {}

  start(which: keyof typeof SETS) {
    const g = this.g;
    if (!g.spend(5)) return;
    this.set = SETS[which];
    this.t = 0;
    this.pace = this.set.pace;
    this.n = this.good = this.run = this.best = 0;
    this.done = false;
    this.place();
    g.begin(this, "whack");
    this.say("Take one. Rolling...", 2);
    g.sound.countdown(true);
  }

  private say(text: string, seconds = 1) {
    this.call = text;
    this.callLeft = seconds;
    this.g.push();
  }

  private place() {
    const w = lerp(0.34, 0.22, this.n / 12);
    const c = 0.2 + Math.random() * 0.6;
    this.lo = clamp(c - w / 2, 0.02, 0.98 - w);
    this.hi = this.lo + w;
    this.g.live.sweetLo = this.lo;
    this.g.live.sweetHi = this.hi;
  }

  update(dt: number) {
    const g = this.g;
    const s = this.set;
    this.t += dt * this.pace;
    if (this.callLeft > 0 && (this.callLeft -= dt) <= 0) {
      this.call = "";
      g.push();
    }
    this.cheer = Math.max(0, this.cheer - dt);
    const needle = 0.5 - 0.5 * Math.cos(this.t * Math.PI);
    g.live.meter = needle;
    g.live.sweetLo = this.lo;
    g.live.sweetHi = this.hi;
    const out = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
    g.pos.x = s.at.x + out.x * 0.5;
    g.pos.z = s.at.z + out.z * 0.5;
    g.vel.x = g.vel.z = 0;
    g.heading = s.yaw;
    g.benji.speed = 0;
    g.benji.groove = g.time;
    g.benji.pose = this.cheer > 0 && g.benji.has("cheer") ? "cheer" : null;
    this.cam.set(g.pos.x + out.x * 3.9 + out.z * 1.1, CURB + 1.65, g.pos.z + out.z * 3.9 + out.x * 1.1);
    g.camera.position.lerp(this.cam, this.t < 0.05 ? 1 : damp(3, dt));
    g.camera.lookAt(g.pos.x, CURB + 1.45, g.pos.z);
    if (this.done || this.t < 0.9) return;
    if (!g.input.hit("action")) return;
    this.n++;
    if (needle >= this.lo && needle <= this.hi) {
      this.good++;
      this.run++;
      this.best = Math.max(this.best, this.run);
      this.cheer = 0.45;
      g.sound.pluck(this.n + this.run);
      g.sound.pluck(this.n + this.run + 4);
      g.input.rumble(0.3, 70);
      g.stage.setPunch(0.25);
      this.say(this.run >= 6 ? "IN THE POCKET" : this.run >= 3 ? "That's it" : "Got it", 0.7);
    } else {
      this.run = 0;
      g.sound.bad();
      this.say(needle < this.lo ? "Off the beat" : "Missed it", 0.7);
    }
    this.pace = s.pace * (1 + this.n * 0.03);
    this.place();
    if (this.n >= 12) this.finish();
  }

  private finish() {
    const g = this.g;
    this.done = true;
    const key = this.set.wins;
    const was = g.save.best[key] ?? 0;
    const record = this.good > was;
    if (record) g.save.best[key] = this.good;
    const gold = this.good >= 10;
    const got = g.earn(this.good * 7 + (gold ? 60 : 0), Math.floor(this.good / 2) + (gold ? 5 : 0));
    g.emit("record", this.good);
    g.showResults(
      {
        win: gold,
        title: gold ? "GOLD RECORD" : this.good >= 7 ? "THAT'S A KEEPER" : "WE'LL FIX IT IN THE MIX",
        sub: gold ? "They're pressing it tonight." : "Go again, and come in with the drummer.",
        rows: [
          ["Session", this.set.name],
          ["Song", this.set.song],
          ["On the beat", `${this.good} of 12`],
          ["Longest run", String(this.best)],
        ],
        pay: got.dollars,
        respect: got.respect,
        tickets: 0,
        record,
        again: "Another take · $5",
      },
      () => this.start((Object.keys(SETS) as (keyof typeof SETS)[]).find((k) => SETS[k] === this.set)!),
      () => this.quit(),
    );
  }

  quit() {
    const g = this.g;
    g.benji.groove = -1;
    g.pos.x = this.set.at.x + Math.sin(this.set.yaw) * 1.4;
    g.pos.z = this.set.at.z + Math.cos(this.set.yaw) * 1.4;
    g.end("walk");
  }

  hud(h: HudState) {
    h.machine = { name: this.set.name, stats: [["Take", `${Math.min(12, this.n + 1)} of 12`], ["On the beat", String(this.good), "#39ff14"], ["Run", String(this.run)]], call: this.call, meter: true, act: "Play" };
  }
}
