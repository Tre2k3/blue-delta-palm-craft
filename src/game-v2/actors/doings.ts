import * as THREE from "three";
import { EVERYONE, NEIGHBOURS, PEDS, SITTERS } from "../assets/cast";
import type { Solid } from "../core/types";
import { rng, wrapAngle } from "../core/util";
import { FIT_CITY, bikeMesh, deckMesh, rideLift } from "../play/rides";
import { skateHeight, skateLayout } from "../world/lost";
import { GARDEN, HOME, HYDE, LANDMARKS, PARK, PLAZA, RIVER_Z, SHELL, SKATE_PLAZA, slab, type Rect } from "../world/map";
import { Card } from "./card";
import { stepClear, type Moving, type Talker } from "./crowd";

/**
 * People in the middle of something: out on a bike, running, walking the dog, throwing a ball,
 * turning double dutch, fishing, flying a kite, skating, working a grill. Each scene looks
 * after its own people and things and does nothing at all when nobody is near enough to see it.
 */
type Doer = {
  card: Card;
  x: number;
  z: number;
  /** Which way they face when nobody is talking to them. */
  face: number;
  doing: string;
  speed: number;
  /** Seconds left stopped and turned to whoever spoke. */
  hail: number;
  /** Pushed aside by a car. */
  ox: number;
  oz: number;
  /** Keeps facing the way they are going, whoever speaks: someone on a bike. */
  fixed?: boolean;
};
type Scene = {
  x: number;
  z: number;
  group: THREE.Group;
  folk: Doer[];
  /** `held`: somebody in it is being spoken to. */
  step: (dt: number, t: number, held: boolean) => void;
};

const std = (color: number, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const _p = { x: 0, z: 0 };

/** A loop somebody goes round: a point `s` metres along it. */
type Loop = { length: number; at: (s: number, out: { x: number; z: number }) => void };

/** Round a block with the corners taken wide enough to steer. Clockwise on the map: the kerb is on their right. */
function blockLoop(r: Rect, corner: number): Loop {
  const w = r.maxX - r.minX - corner * 2;
  const d = r.maxZ - r.minZ - corner * 2;
  const arc = (Math.PI / 2) * corner;
  const legs: [number, (t: number, out: { x: number; z: number }) => void][] = [];
  const turn = (cx: number, cz: number, from: number) => legs.push([arc, (t, o) => ((o.x = cx + Math.cos(from + t / corner) * corner), (o.z = cz + Math.sin(from + t / corner) * corner))]);
  const [x0, x1, z0, z1] = [r.minX + corner, r.maxX - corner, r.minZ + corner, r.maxZ - corner];
  legs.push([w, (t, o) => ((o.x = x0 + t), (o.z = r.minZ))]);
  turn(x1, z0, -Math.PI / 2);
  legs.push([d, (t, o) => ((o.x = r.maxX), (o.z = z0 + t))]);
  turn(x1, z1, 0);
  legs.push([w, (t, o) => ((o.x = x1 - t), (o.z = r.maxZ))]);
  turn(x0, z1, Math.PI / 2);
  legs.push([d, (t, o) => ((o.x = r.minX), (o.z = z1 - t))]);
  turn(x0, z0, Math.PI);
  const length = legs.reduce((n, l) => n + l[0], 0);
  return {
    length,
    at: (s, out) => {
      let t = ((s % length) + length) % length;
      for (const [len, put] of legs) {
        if (t <= len) return put(t, out);
        t -= len;
      }
    },
  };
}

/** Round the lake at Shelby Farms, on the trail. */
function lakeLoop(off: number): Loop {
  const a = HYDE.rx + off;
  const b = HYDE.rz + off;
  const length = Math.PI * (a + b);
  return {
    length,
    at: (s, out) => {
      const k = (s / length) * Math.PI * 2;
      out.x = HYDE.x + Math.cos(k) * a;
      out.z = HYDE.z + Math.sin(k) * b;
    },
  };
}

const grow = (r: Rect, by: number): Rect => ({ minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by });

/** A dog: a round body, a head with floppy ears, legs that trot and a tail that goes. */
function dog(coat: number, patch: number, size: number) {
  const g = new THREE.Group();
  const m = std(coat, 0.85);
  const p = std(patch, 0.85);
  const dark = std(0x17130f, 0.5);
  const put = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, 0, rz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  put(g, new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), m, 0, 0.36, 0, Math.PI / 2);
  put(g, new THREE.SphereGeometry(0.115, 12, 10), p, 0, 0.375, -0.13);
  put(g, new THREE.CapsuleGeometry(0.065, 0.12, 5, 10), m, 0, 0.47, 0.21, 0.6);
  const head = new THREE.Group();
  head.position.set(0, 0.57, 0.28);
  put(head, new THREE.SphereGeometry(0.095, 14, 12), m, 0, 0, 0);
  put(head, new THREE.CapsuleGeometry(0.045, 0.07, 5, 10), m, 0, -0.025, 0.1, Math.PI / 2);
  put(head, new THREE.SphereGeometry(0.02, 8, 6), dark, 0, -0.01, 0.175);
  for (const s of [-1, 1]) {
    put(head, new THREE.SphereGeometry(0.014, 8, 6), dark, s * 0.042, 0.03, 0.08);
    put(head, new THREE.CapsuleGeometry(0.026, 0.07, 4, 8), p, s * 0.095, 0.0, -0.01, 0, s * 0.35);
  }
  put(g, new THREE.TorusGeometry(0.075, 0.014, 6, 14), std(0x39c41a, 0.5), 0, 0.5, 0.235, 1.0);
  const tail = new THREE.Group();
  tail.position.set(0, 0.43, -0.25);
  put(tail, new THREE.CapsuleGeometry(0.02, 0.16, 4, 8), p, 0, 0.08, -0.05, -0.55);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [-0.065, 0.14],
    [0.065, 0.14],
    [-0.065, -0.15],
    [0.065, -0.15],
  ] as const) {
    const l = new THREE.Group();
    l.position.set(x, 0.31, z);
    put(l, new THREE.CapsuleGeometry(0.028, 0.22, 4, 8), m, 0, -0.15, 0);
    legs.push(l);
  }
  g.add(head, tail, ...legs);
  g.scale.setScalar(size);
  let gait = 0;
  return {
    group: g,
    trot: (dt: number, speed: number, t: number) => {
      gait += speed * dt * 5.5;
      legs.forEach((l, i) => (l.rotation.x = Math.sin(gait + (i === 0 || i === 3 ? 0 : Math.PI)) * Math.min(0.6, speed * 0.4)));
      tail.rotation.z = Math.sin(t * 13) * 0.55;
      head.rotation.y = speed < 0.1 ? Math.sin(t * 0.9) * 0.5 : 0;
    },
  };
}

/** A thin straight line between two moving points: a leash, a fishing line, a kite string. */
function cord(r: number, color: number) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 5), std(color, 0.6));
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    mesh,
    set: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      a.set(ax, ay, az);
      b.set(bx, by, bz);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      const d = b.sub(a).length();
      mesh.scale.y = d;
      mesh.quaternion.setFromUnitVectors(up, b.divideScalar(d || 1));
    },
  };
}

export class Doings {
  private scenes: Scene[] = [];
  private all: Doer[] = [];
  private time = 0;
  private rand = rng(901);

  constructor(
    private parent: THREE.Object3D,
    private solids: Solid[],
    few: boolean,
  ) {
    const riders = [...SITTERS, ...NEIGHBOURS];
    const colors = [0xe0402a, 0x1f7ad0, 0xf2b21c, 0x8a35c8, 0x18a058, 0xe86a1a, 0x12a5b8, 0xd8d8dc, 0x2a2a30, 0xd23a8a];
    // Bikes: in the gutter lane of the busy blocks, and round the lake at Shelby Farms.
    const rounds: Loop[] = [
      ...([[3, 0], [2, 1], [4, 0], [3, 3], [1, 1], [2, 7], [6, 1], [5, 7]] as const).map(([c, r]) => blockLoop(grow(slab(c, r), 1.1), 3.2)),
      lakeLoop(5.8),
      lakeLoop(5.8),
      lakeLoop(5.8),
    ];
    rounds.forEach((loop, i) => {
      if (few && i % 2) return;
      this.cyclist(riders[(i * 5 + 1) % riders.length]!, loop, i * 61 + 14, 4.6 + (i % 4) * 0.5, colors[i % colors.length]!);
    });
    // Runners and dogs, on the sidewalks.
    const inside = (c: number, r: number, by: number) => blockLoop(grow(slab(c, r), -by), 1.2);
    const runner = PEDS[10]!;
    const run = [runner, NEIGHBOURS[3]!, SITTERS[7]!, runner];
    [inside(3, 0, 2.3), inside(2, 3, 2.3), lakeLoop(4.4), lakeLoop(4.4)].forEach((loop, i) => this.jogger(run[i]!, loop, i * 47 + 20, 3.1 + i * 0.15));
    const dogs = [
      [0x8a5a30, 0x4c2f18, 1],
      [0xe8e0d0, 0x8a5a30, 0.8],
      [0x2a2624, 0x2a2624, 1.12],
      [0xc99a5a, 0xf0e2c8, 0.72],
      [0xd8d2c8, 0x3a3532, 0.95],
    ] as const;
    [inside(4, 0, 2.5), inside(3, 1, 2.5), inside(3, 3, 1.9), inside(2, 7, 2.5), inside(8, 8, 2.5)].forEach((loop, i) => {
      if (few && i > 2) return;
      const d = dogs[i]!;
      this.dogWalker(EVERYONE[(i * 7 + 8) % EVERYONE.length]!, loop, i * 33 + 9, dog(d[0], d[1], d[2]));
    });

    const [a, b, c, d, e, f] = NEIGHBOURS as [Look, Look, Look, Look, Look, Look];
    // Playing catch: a football in the park and at Tom Lee, a frisbee at the garden and on the plaza.
    this.playCatch(PARK.minX + 13, PARK.minZ + 12, 0.1, "ball", a, SITTERS[2]!);
    this.playCatch(LANDMARKS.tomLee.x + 40, LANDMARKS.tomLee.z - 6, 0, "disc", d, SITTERS[0]!);
    this.playCatch(GARDEN.cx - 38, GARDEN.minZ + 26, 1.2, "disc", b, SITTERS[4]!);
    this.playCatch(SHELL.cx + 24, SHELL.stageZ - 34, 0.4, "ball", f, SITTERS[6]!);
    // Double dutch: by the arch on Beale, on the plaza, and on the block at Orange Mound.
    this.doubleDutch(PLAZA.maxX - 12, -154, 0, [SITTERS[1]!, b, SITTERS[3]!]);
    this.doubleDutch(HOME.x + 14, HOME.z - 14, 0.2, [e, SITTERS[5]!, d]);
    // Lines in the river.
    for (const [x, who] of [
      [-68, SITTERS[6]!],
      [-45, PEDS[13]!],
      [39, c],
      [176, SITTERS[1]!],
      [214, f],
    ] as const)
      this.fisher(x, RIVER_Z + 2.1, who);
    this.kite(LANDMARKS.tomLee.x + 62, LANDMARKS.tomLee.z - 4, 0xff3b6a, PEDS[12]!);
    this.kite(HYDE.x - 26, HYDE.z + HYDE.rz + 13, 0x2ac8ff, c);
    this.kite(GARDEN.cx + 36, GARDEN.minZ + 30, 0xffd23a, e);
    this.cookout(PARK.maxX - 9, PARK.maxZ - 12, [SITTERS[6]!, PEDS[8]!, a, d]);
    this.cookout(HYDE.x + 24, HYDE.z + HYDE.rz + 14, [PEDS[14]!, SITTERS[3]!, c, SITTERS[0]!]);
    // Regulars at the skate plaza, and two who never put the ball down.
    const P = SKATE_PLAZA;
    for (const [k, who] of [c, SITTERS[2]!, a].entries()) if (!few || k < 2) this.skater(P, 0.28 + k * 0.24, who, k * 7);
    this.dribbler(HOME.x - 13, HOME.z - 13, SITTERS[2]!);
    this.dribbler(48, -157, a);
  }

  /** The nearest place to a point with nothing in the way for `r` metres round. */
  private clear(x: number, z: number, r: number) {
    const free = (px: number, pz: number) => !this.solids.some((s) => px > s.minX - r && px < s.maxX + r && pz > s.minZ - r && pz < s.maxZ + r);
    for (let d = 0; d < 26; d += 1)
      for (let k = 0; k < (d ? 16 : 1); k++) {
        const px = x + Math.cos((k / 16) * Math.PI * 2) * d;
        const pz = z + Math.sin((k / 16) * Math.PI * 2) * d;
        if (free(px, pz)) return { x: px, z: pz };
      }
    return { x, z };
  }

  private person(look: Look, doing: string, x = 0, z = 0, face = 0, height = look.height): Doer {
    const card = new Card(look.art, height);
    return { card, x, z, face, doing, speed: 0, hail: 0, ox: 0, oz: 0 };
  }

  private add(x: number, z: number, folk: Doer[], step: (s: Scene) => Scene["step"]) {
    const group = new THREE.Group();
    group.visible = false;
    const s: Scene = { x, z, group, folk, step: () => {} };
    s.step = step(s);
    for (const f of folk) group.add(f.card.group);
    this.parent.add(group);
    this.scenes.push(s);
    this.all.push(...folk);
    return s;
  }

  /** Someone going round a loop: where they are, which way they are headed. */
  private goRound(s: Scene, who: Doer, loop: Loop, from: number, pace: number, then: (dt: number, t: number, v: number) => void) {
    let at = from;
    return (dt: number, t: number, held: boolean) => {
      const v = held ? 0 : pace;
      at += v * dt;
      loop.at(at, _p);
      s.x = who.x = _p.x;
      s.z = who.z = _p.z;
      loop.at(at + 0.6, _p);
      who.face = Math.atan2(_p.x - who.x, _p.z - who.z);
      who.speed = v;
      then(dt, t, v);
    };
  }

  private cyclist(look: Look, loop: Loop, from: number, pace: number, color: number) {
    const who = this.person(look, "ride");
    who.fixed = true;
    who.card.side = true;
    who.card.pedal = 0;
    who.card.readyRide();
    const bike = bikeMesh(color, FIT_CITY);
    let foot = 0;
    let lean = 0;
    let last = 0;
    this.add(0, 0, [who], (s) => {
      s.group.add(bike.group);
      return this.goRound(s, who, loop, from, pace, (dt, _t, v) => {
        const r = (v * dt) / 0.33;
        for (const w of bike.spin) w.rotation.x += r;
        foot += r * 0.42;
        bike.pedalTo(foot);
        const turning = dt > 0 ? wrapAngle(who.face - last) / dt : 0;
        last = who.face;
        lean += (Math.max(-0.22, Math.min(0.22, -turning * 0.16)) - lean) * Math.min(1, dt * 6);
        bike.turn.rotation.y = -lean * 1.2;
        bike.group.rotation.set(0, who.face, lean, "YXZ");
        who.card.pedal = foot;
        who.card.lift = rideLift;
        who.speed = 0;
        after.push(() => bike.group.position.set(who.card.group.position.x, who.card.group.position.y, who.card.group.position.z));
      });
    });
  }

  private jogger(look: Look, loop: Loop, from: number, pace: number) {
    const who = this.person(look, "jog");
    this.add(0, 0, [who], (s) => this.goRound(s, who, loop, from, pace, () => {}));
  }

  private dogWalker(look: Look, loop: Loop, from: number, pup: ReturnType<typeof dog>) {
    const who = this.person(look, "dog");
    const leash = cord(0.008, 0xc0262a);
    let wander = 0;
    this.add(0, 0, [who], (s) => {
      s.group.add(pup.group, leash.mesh);
      return this.goRound(s, who, loop, from, 1.15, (dt, t, v) => {
        // Out ahead on the lead, from one side of the walk to the other.
        wander = Math.sin(t * 0.6 + from) * 0.45;
        const c = Math.cos(who.face);
        const n = Math.sin(who.face);
        const ahead = 1.15 + Math.sin(t * 0.37 + from) * 0.25;
        pup.trot(dt, v, t);
        after.push(() => {
          const g = who.card.group.position;
          const x = g.x + n * ahead + c * (0.35 + wander);
          const z = g.z + c * ahead - n * (0.35 + wander);
          pup.group.position.set(x, g.y, z);
          pup.group.rotation.y = who.face + Math.cos(t * 0.6 + from) * 0.25;
          const k = pup.group.scale.x;
          leash.set(g.x + n * 0.12 + c * 0.24, g.y + who.card.height * 0.46, g.z + c * 0.12 - n * 0.24, x + n * 0.2 * k, g.y + 0.52 * k, z + c * 0.2 * k);
        });
      });
    });
  }

  private playCatch(x: number, z: number, turn: number, kind: "ball" | "disc", one: Look, two: Look) {
    const gap = kind === "disc" ? 6 : 5;
    const p = this.clear(x, z, 4);
    const ends = [-1, 1].map((s) => this.clear(p.x + Math.cos(turn) * gap * s, p.z + Math.sin(turn) * gap * s, 0.7));
    const [a, b] = ends as [typeof p, typeof p];
    const folk = [this.person(one, "catch", a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z)), this.person(two, "catch", b.x, b.z, Math.atan2(a.x - b.x, a.z - b.z))] as const;
    const thing = new THREE.Mesh(kind === "disc" ? new THREE.CylinderGeometry(0.15, 0.17, 0.035, 22) : new THREE.SphereGeometry(0.1, 14, 12), std(kind === "disc" ? 0x39ff14 : 0x8a4a22, 0.5));
    if (kind === "ball") {
      thing.scale.set(0.85, 0.85, 1.5);
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.09), std(0xffffff));
      lace.position.y = 0.098;
      thing.add(lace);
    }
    thing.castShadow = true;
    let holder = 0;
    let fly = -1;
    let hold = 1;
    let caught = 0;
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const time = kind === "disc" ? 1.35 : 0.95;
    this.add((a.x + b.x) / 2, (a.z + b.z) / 2, [...folk], (s) => {
      s.group.add(thing);
      return (dt, t, held) => {
        if (fly >= 0) {
          fly += dt / time;
          if (fly >= 1) {
            fly = -1;
            holder = 1 - holder;
            hold = 0.7 + this.rand() * 1.2;
            caught = 0.4;
          }
        } else if (!held) {
          hold -= dt;
          if (hold <= 0) fly = 0;
        }
        caught = Math.max(0, caught - dt);
        // Up on their toes with both hands for the catch.
        folk.forEach((f, i) => {
          const taking = (i === holder && caught > 0) || (i !== holder && fly > 0.72);
          f.card.pose = taking && f.card.has("cheer") ? "cheer" : null;
          f.card.lift = taking ? 0.1 : 0;
        });
        after.push(() => {
          const h = folk[holder]!.card;
          const o = folk[1 - holder]!.card;
          const from = h.group.position;
          const to = o.group.position;
          const face = folk[holder]!.face;
          const reach = caught > 0 ? h.height * 1.04 : h.height * 0.58;
          if (fly < 0) thing.position.set(from.x + Math.sin(face) * 0.3, from.y + reach, from.z + Math.cos(face) * 0.3);
          else thing.position.set(from.x + (to.x - from.x) * fly, from.y + (to.y - from.y) * fly + h.height * (0.72 + 0.32 * fly) + Math.sin(fly * Math.PI) * (kind === "disc" ? 0.8 : span * 0.16), from.z + (to.z - from.z) * fly);
          thing.rotation.set(kind === "disc" ? 0.18 : 0, kind === "disc" ? t * 16 : face, kind === "disc" || fly < 0 ? 0 : t * 14, "YXZ");
        });
      };
    });
  }

  private doubleDutch(x: number, z: number, turn: number, who: [Look, Look, Look]) {
    const p = this.clear(x, z, 3);
    const c = Math.cos(turn);
    const n = Math.sin(turn);
    const gap = 2.1;
    const left = this.person(who[0], "rope", p.x - c * gap, p.z - n * gap, Math.atan2(c, n));
    const right = this.person(who[1], "rope", p.x + c * gap, p.z + n * gap, Math.atan2(-c, -n));
    const jumper = this.person(who[2], "rope", p.x, p.z, turn + Math.PI, 1.5);
    const hand = 1.04;
    const sag = 1.0;
    // One bend of rope, turned about the line between the hands.
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => new THREE.Vector3((i / 6 - 1) * (gap - 0.3), -Math.sin((i / 12) * Math.PI) * sag, 0)));
    const geo = new THREE.TubeGeometry(curve, 28, 0.017, 6);
    const ropes = [0xffffff, 0xff4fa8].map((col) => new THREE.Mesh(geo, std(col, 0.5)));
    const holder = new THREE.Group();
    holder.rotation.y = -turn;
    holder.add(...ropes);
    let round = 0;
    this.add(p.x, p.z, [left, right, jumper], (s) => {
      s.group.add(holder);
      return (dt, _t, held) => {
        if (!held) round += dt * 1.45 * Math.PI * 2;
        ropes[0]!.rotation.x = round;
        ropes[1]!.rotation.x = -round + Math.PI;
        // A rope passes under twice a turn, and the jumper is up for each.
        jumper.card.lift = held ? 0 : Math.pow(Math.abs(Math.cos(round)), 0.7) * 0.2;
        jumper.card.pose = null;
        left.card.lift = right.card.lift = held ? 0 : Math.abs(Math.sin(round)) * 0.025;
        after.push(() => holder.position.set(p.x, jumper.card.group.position.y + hand, p.z));
      };
    });
  }

  private fisher(x: number, z: number, look: Look) {
    const p = this.clear(x, z, 0.5);
    const who = this.person(look, "fish", p.x, p.z, Math.PI);
    const rod = cord(0.014, 0x2b2320);
    const line = cord(0.004, 0xf2f2f2);
    const float = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), std(0xff3b2a, 0.4));
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 16), std(0xf0efe8, 0.6));
    const seed = this.rand() * 20;
    this.add(p.x, p.z, [who], (s) => {
      s.group.add(rod.mesh, line.mesh, float, bucket);
      return (_dt, t) => {
        // Every so often something takes it: the float goes under and the rod comes up.
        const bite = Math.max(0, Math.sin((t + seed) * 0.42) - 0.9) * 10;
        const drift = Math.sin((t + seed) * 0.5) * 0.5;
        after.push(() => {
          const g = who.card.group.position;
          const tipY = g.y + 2.35 + bite * 0.5;
          const tipZ = g.z - 2.5 + bite * 0.7;
          rod.set(g.x + 0.2, g.y + who.card.height * 0.5, g.z - 0.18, g.x + 0.35, tipY, tipZ);
          float.position.set(g.x + 0.5 + drift, -0.62 - bite * 0.12 + Math.sin(t * 2 + seed) * 0.03, g.z - 7.5);
          line.set(g.x + 0.35, tipY, tipZ, float.position.x, float.position.y, float.position.z);
          bucket.position.set(g.x - 0.7, g.y + 0.15, g.z + 0.15);
        });
      };
    });
  }

  private kite(x: number, z: number, color: number, look: Look) {
    const p = this.clear(x, z, 1.5);
    const who = this.person(look, "kite", p.x, p.z, Math.PI * 0.75);
    const kite = new THREE.Group();
    const panel = (pts: [number, number][], col: number) => {
      const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
      kite.add(new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.6 })));
    };
    panel([[0, 0.9], [-0.7, 0.2], [0, 0.2]], color);
    panel([[0, 0.9], [0.7, 0.2], [0, 0.2]], 0xffffff);
    panel([[-0.7, 0.2], [0, -1.1], [0, 0.2]], 0xffffff);
    panel([[0.7, 0.2], [0, -1.1], [0, 0.2]], color);
    const bows = Array.from({ length: 5 }, (_, i) => {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), new THREE.MeshStandardMaterial({ color: i % 2 ? color : 0xffffff, side: THREE.DoubleSide }));
      kite.add(b);
      return b;
    });
    const string = cord(0.006, 0xf4f4f4);
    const seed = this.rand() * 9;
    this.add(p.x, p.z, [who], (s) => {
      s.group.add(kite, string.mesh);
      return (_dt, t) => {
        const w = t * 0.55 + seed;
        const kx = 9 + Math.sin(w) * 3.2;
        const kz = -9 + Math.cos(w * 0.7) * 2.5;
        after.push(() => {
          const g = who.card.group.position;
          kite.position.set(g.x + kx, g.y + 13.5 + Math.sin(w * 1.7) * 1.4, g.z + kz);
          kite.rotation.set(-0.45, Math.PI * 0.75, Math.cos(w) * 0.35 + Math.sin(t * 3) * 0.06, "YXZ");
          bows.forEach((b, i) => b.position.set(Math.sin(t * 4 - i * 0.8) * 0.09 * (i + 1), -1.4 - i * 0.42, 0));
          string.set(g.x + 0.2, g.y + who.card.height * 0.55, g.z - 0.15, kite.position.x, kite.position.y, kite.position.z);
        });
      };
    });
  }

  private cookout(x: number, z: number, who: [Look, Look, Look, Look]) {
    const p = this.clear(x, z, 3.4);
    const cook = this.person(who[0], "cook", p.x, p.z + 0.85, Math.PI);
    const folk = [cook, this.person(who[1], "plate", p.x + 2.1, p.z + 1.4, Math.atan2(-0.4, -1)), this.person(who[2], "plate", p.x + 3.1, p.z - 1.5, Math.atan2(-1, 0.4)), this.person(who[3], "plate", p.x - 1.7, p.z - 0.6, Math.PI / 2)];
    const smoke = Array.from({ length: 7 }, () => new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8dade, transparent: true, opacity: 0, depthWrite: false })));
    const g = new THREE.Group();
    const iron = std(0x17171a, 0.5, 0.5);
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, rx = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(px, py, pz);
      o.rotation.set(rx, 0, rz);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    };
    // The drum: a barrel cut in half, lid up, with ribs on the grate.
    put(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 20, 1, false, 0, Math.PI).rotateX(-Math.PI / 2), iron, 0, 0.86, 0, Math.PI / 2, Math.PI / 2);
    put(new THREE.BoxGeometry(1.08, 0.02, 0.68), std(0x55555c, 0.5, 0.7), 0, 0.88, 0);
    put(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 20, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }), 0, 1.05, -0.42, -0.5, Math.PI / 2);
    for (const lx of [-0.45, 0.45]) for (const lz of [-0.22, 0.22]) put(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 8), iron, lx, 0.4, lz);
    const meat = std(0x7a3014, 0.6);
    for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(0.13, 0.05, 0.34), meat, -0.4 + i * 0.16, 0.915, 0);
    // A table with a checked cloth, plates and a cooler.
    const cloth = document.createElement("canvas");
    cloth.width = cloth.height = 64;
    const c2 = cloth.getContext("2d")!;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        c2.fillStyle = (i + j) % 2 ? "#ffffff" : "#d8262a";
        c2.fillRect(i * 8, j * 8, 8, 8);
      }
    const tex = new THREE.CanvasTexture(cloth);
    tex.colorSpace = THREE.SRGBColorSpace;
    put(new THREE.BoxGeometry(1.7, 0.06, 0.8), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), 1.7, 0.76, -0.5);
    for (const lx of [-0.75, 0.75]) for (const lz of [-0.3, 0.3]) put(new THREE.CylinderGeometry(0.02, 0.02, 0.74, 6), std(0xb8bcc2, 0.4, 0.6), 1.7 + lx, 0.37, -0.5 + lz);
    for (const [px, pz] of [[1.2, -0.4], [1.75, -0.6], [2.25, -0.38]] as const) {
      put(new THREE.CylinderGeometry(0.13, 0.1, 0.02, 18), std(0xffffff, 0.4), px, 0.8, pz);
      put(new THREE.BoxGeometry(0.12, 0.04, 0.08), meat, px, 0.83, pz);
    }
    put(new THREE.BoxGeometry(0.62, 0.36, 0.38), std(0x1f5ad0, 0.5), 1.1, 0.18, 0.5);
    put(new THREE.BoxGeometry(0.64, 0.07, 0.4), std(0xf4f4f4, 0.5), 1.1, 0.39, 0.5);
    this.solids.push({ minX: p.x - 0.6, maxX: p.x + 0.6, minZ: p.z - 0.4, maxZ: p.z + 0.4 }, { minX: p.x + 0.8, maxX: p.x + 2.6, minZ: p.z - 0.95, maxZ: p.z - 0.05 });
    this.add(p.x, p.z, folk, (s) => {
      s.group.add(g, ...smoke);
      return (_dt, t) => {
        cook.card.lift = Math.sin(t * 1.3) > 0.93 ? 0.05 : 0;
        folk.slice(1).forEach((f, i) => (f.card.groove = t + i * 0.3));
        after.push(() => {
          const y = cook.card.group.position.y;
          g.position.set(p.x, y, p.z);
          smoke.forEach((o, i) => {
            const k = (t * 0.32 + i / smoke.length) % 1;
            o.position.set(p.x + 0.1 + k * k * 1.1 + Math.sin(t + i * 2) * 0.08, y + 1.05 + k * 2.7, p.z - 0.1 - k * 0.5);
            o.scale.setScalar(0.45 + k * 1.7);
            (o.material as THREE.MeshBasicMaterial).opacity = 0.26 * Math.sin(Math.min(1, k * 1.1) * Math.PI);
          });
        });
      };
    });
  }

  private skater(P: Rect, lane: number, look: Look, seed: number) {
    const who = this.person(look, "skate");
    who.fixed = true;
    const deck = deckMesh();
    const { ramps } = skateLayout(P);
    const z = P.minZ + (P.maxZ - P.minZ) * lane;
    const a = P.minX + 1.6;
    const b = P.maxX - 1.6;
    let x = a + ((b - a) * ((seed * 3) % 10)) / 10;
    let dir = 1;
    let y = 0;
    let vy = 0;
    let next = 2 + seed * 0.3;
    let slow = 1;
    this.add((a + b) / 2, z, [who], (s) => {
      s.group.add(deck);
      return (dt, _t, held) => {
        // Off the push at the ends, quickest in the middle.
        const edge = Math.min(x - a, b - x);
        slow = held ? 0 : Math.min(1, 0.22 + edge / 5);
        x += dir * 5.2 * slow * dt;
        if (x > b) dir = -1;
        if (x < a) dir = 1;
        next -= dt;
        if (next < 0 && y === 0 && slow > 0.8) {
          vy = 4.3;
          next = 3 + this.rand() * 4;
        }
        vy -= 13 * dt;
        y = Math.max(0, y + vy * dt);
        if (y === 0) vy = 0;
        who.x = x;
        who.z = z;
        who.face = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        const up = skateHeight(ramps, x, z);
        const ahead = skateHeight(ramps, x + dir * 0.3, z);
        who.card.lift = up + y + 0.11;
        after.push(() => {
          const g = who.card.group.position;
          deck.position.set(g.x, g.y + up + y, g.z);
          deck.rotation.set(y > 0 ? (vy > 0 ? -0.35 : 0.1) : -Math.atan2(ahead - up, 0.3), who.face, 0, "YXZ");
        });
      };
    });
  }

  private dribbler(x: number, z: number, look: Look) {
    const p = this.clear(x, z, 0.8);
    const who = this.person(look, "dribble", p.x, p.z, 0.4);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), std(0xd8671e, 0.75));
    ball.castShadow = true;
    this.add(p.x, p.z, [who], (s) => {
      s.group.add(ball);
      return (_dt, t) => {
        who.face = 0.4 + Math.sin(t * 0.3) * 0.5;
        const k = (t * 1.9) % 1;
        const h = 4 * k * (1 - k);
        // From one hand to the other every few bounces.
        const over = Math.sin(t * 0.8) * 0.42;
        after.push(() => {
          const g = who.card.group.position;
          const c = Math.cos(who.face);
          const n = Math.sin(who.face);
          ball.position.set(g.x + n * 0.4 + c * over, g.y + 0.12 + h * 0.52, g.z + c * 0.4 - n * over);
          ball.rotation.x = t * 5;
        });
      };
    });
  }

  /** Whoever is nearest a point: someone Benji could speak to. */
  nearest(x: number, z: number, r: number): Talker | null {
    let found: Talker | null = null;
    let best = r;
    this.all.forEach((f, i) => {
      if (!f.card.visible) return;
      const d = Math.hypot(f.x + f.ox - x, f.z + f.oz - z);
      if (d < best) {
        best = d;
        found = { key: `do-${i}`, card: f.card, x: f.x + f.ox, z: f.z + f.oz, doing: f.doing };
      }
    });
    return found;
  }

  hail(key: string, seconds: number) {
    const f = this.all[Number(key.slice(3))];
    if (f) f.hail = seconds;
  }

  update(dt: number, camera: THREE.Vector3, tint: THREE.Color, player: { x: number; z: number }, reach: number, car: Moving | null = null) {
    this.time += dt;
    for (const s of this.scenes) {
      // Off stage they are left where they are, bar the ones going somewhere, who keep going.
      const near = Math.abs(s.x - camera.x) + Math.abs(s.z - camera.z) < reach;
      let held = false;
      for (const f of s.folk) {
        const d = Math.hypot(f.x + f.ox - player.x, f.z + f.oz - player.z);
        f.hail = f.hail > 0 && d < 5 ? f.hail - dt : 0;
        // Nobody rides or runs through him: they pull up when he is in the way.
        const infront = d < 2.1 && (player.x - f.x) * Math.sin(f.face) + (player.z - f.z) * Math.cos(f.face) > 0;
        if (f.hail > 0 || (infront && (f.speed > 0 || f.doing === "ride" || f.doing === "skate"))) held = true;
      }
      after.length = 0;
      s.step(dt, this.time, held);
      s.group.visible = near;
      for (const f of s.folk) {
        f.card.visible = near;
        if (!near) continue;
        if (car && car.speed > 2.5) {
          _p.x = f.x + f.ox;
          _p.z = f.z + f.oz;
          stepClear(_p, car, dt);
          f.ox = _p.x - f.x;
          f.oz = _p.z - f.z;
        }
        f.ox -= f.ox * Math.min(1, dt * 1.4);
        f.oz -= f.oz * Math.min(1, dt * 1.4);
        f.card.place(f.x + f.ox, f.z + f.oz);
        f.card.heading = f.hail > 0 && !f.fixed ? Math.atan2(player.x - f.x, player.z - f.z) : f.face;
        f.card.speed = f.speed;
        f.card.update(dt, camera, tint);
      }
      if (near) for (const put of after) put();
    }
  }

  /** Where everybody is, for the tests: what they are doing and whether they are stood inside something. */
  audit() {
    return this.all.map((f) => ({
      doing: f.doing,
      x: Math.round(f.x * 10) / 10,
      z: Math.round(f.z * 10) / 10,
      stuck: this.solids.some((s) => f.x > s.minX && f.x < s.maxX && f.z > s.minZ && f.z < s.maxZ),
    }));
  }
}

type Look = (typeof EVERYONE)[number];

/** Things that sit against a person once the person has been stood on the ground this frame. */
const after: (() => void)[] = [];
