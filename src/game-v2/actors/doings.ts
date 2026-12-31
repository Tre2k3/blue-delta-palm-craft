import * as THREE from "three";
import { BENCHED, DINERS, EVERYONE, FANS, NEIGHBOURS, PEDS, RESIDENTS, SITTERS } from "../assets/cast";
import type { Solid } from "../core/types";
import { rng, wrapAngle } from "../core/util";
import { FIT_CITY, bikeMesh, deckMesh, rideLift } from "../play/rides";
import { skateHeight, skateLayout } from "../world/lost";
import { COURT, FUN, GARDEN, HOME, HQ, HYDE, LANDMARKS, NEW_DAISY, PARK, PLAZA, RIVER_Z, SHELL, SKATE_PLAZA, TRUCKS, inRoad, slab, type Rect } from "../world/map";
import { LUNCH, LUNCH_TALK, benchTalk } from "../play/smalltalk";
import { Card } from "./card";
import { stepClear, type Moving, type Talker } from "./crowd";
import { Speech } from "./speech";

/**
 * People in the middle of something: out on a bike, running, walking the dog, throwing a ball,
 * turning double dutch, fishing, flying a kite, skating, working a grill, sat over a cold drink
 * talking, taking pictures, or stopped to watch somebody juggle. Each scene looks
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

/** A lunch box standing open on the table, with three pieces in it that go one bite at a time. */
function lunchBox(fish: boolean) {
  const group = new THREE.Group();
  const paper = std(0xfff8ea, 0.8);
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.x = rx;
    o.castShadow = true;
    group.add(o);
    return o;
  };
  put(new THREE.BoxGeometry(0.36, 0.06, 0.26), paper, 0, 0.03, 0);
  put(new THREE.BoxGeometry(0.366, 0.018, 0.266), std(0xd13624, 0.7), 0, 0.03, 0);
  // The lid is folded right back on the far side, clear of their faces.
  put(new THREE.BoxGeometry(0.36, 0.02, 0.24), paper, 0, 0.02, -0.26, 0.06);
  const golden = std(fish ? 0xebac43 : 0xb84c14, 0.7);
  const pieces = [-1, 0, 1].map((k) => {
    const o = put(new THREE.IcosahedronGeometry(0.055, 0), golden, k * 0.105, 0.075, k ? 0.03 : -0.03);
    o.scale.z = 1.6;
    return o;
  });
  group.visible = false;
  return {
    group,
    set: (x: number, y: number, z: number, eaten: number) => {
      group.position.set(x, y, z);
      pieces.forEach((p, i) => (p.visible = i >= eaten));
    },
  };
}

export class Doings {
  private scenes: Scene[] = [];
  private all: Doer[] = [];
  /** The hats out for the street shows, and what putting something in one does. */
  readonly shows: { x: number; z: number; tip: () => void }[] = [];
  private time = 0;
  private rand = rng(901);

  /** The time of day, for what they have to say about it. */
  when: "day" | "sunset" | "night" = "day";
  /** Their words, over the ones close enough to him to be overheard. */
  readonly speech = new Speech(2);
  private ear = { x: 0, z: 0 };
  /** Asks whoever works the window at a point to hold an order out. The game wires this to the crews. */
  serve: (x: number, z: number, seconds: number) => void = () => {};
  /** The lunch rush, for the tests: who is where and what they are up to. */
  lunchers: { name: string; phase: string; meals: number; person: Doer }[] = [];

  constructor(
    private parent: THREE.Object3D,
    private solids: Solid[],
    few: boolean,
  ) {
    parent.add(this.speech.group);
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
    const R = RESIDENTS;
    const walk = blockLoop({ minX: LANDMARKS.tomLee.x - 34, maxX: LANDMARKS.tomLee.x + 34, minZ: RIVER_Z + 4.6, maxZ: RIVER_Z + 8.4 }, 1.8);
    const run = [runner, NEIGHBOURS[3]!, R.runner, runner, R.jogger];
    [inside(3, 0, 2.3), inside(2, 3, 2.3), lakeLoop(4.4), lakeLoop(4.4), walk].forEach((loop, i) => this.jogger(run[i]!, loop, i * 47 + 20, 3.1 + i * 0.15));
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
    this.residents(few);
  }

  /** The people with a spot of their own, everybody's favourite corner to talk on, and the street shows. */
  private residents(few: boolean) {
    const R = RESIDENTS;
    // The four with a beat: the skater by the court, the photographer on Beale, the shopper outside the boutique.
    this.stroll(R.skater, "board", [{ x: COURT.cx - 15, z: COURT.cz + 12 }, { x: COURT.cx - 15, z: COURT.cz - 6 }], COURT);
    this.stroll(R.shopper, "shop", [{ x: HQ.doorX - 7, z: HQ.frontZ + 5 }, { x: HQ.doorX + 9, z: HQ.frontZ + 5 }], { cx: HQ.doorX, cz: HQ.frontZ });
    this.photographer(-47, 60, R.photographer);
    // Standing about talking.
    this.talkers(PLAZA.maxX - 30, -160, [R.suit, R.pixie, R.student]);
    this.talkers(-52, 82, [R.locs, R.windbreaker, R.lavender]);
    this.talkers(FUN.doorX + 9, FUN.frontZ - 4, [R.headphones, R.braids, R.jersey]);
    this.talkers(HOME.x + 26, HOME.z - 14, [R.flatcap, R.guayabera]);
    this.talkers(PARK.minX + 26, PARK.minZ + 9, [R.uncle, R.floral, R.littleGirl]);
    if (!few) {
      this.talkers(LANDMARKS.lorraine.x - 6, LANDMARKS.lorraine.z - 12, [R.churchHat, R.sundaySuit, R.pinkHat]);
      this.talkers(GARDEN.cx + 12, GARDEN.minZ + 22, [R.nurse, R.reader]);
      this.talkers(LANDMARKS.courtSquare.x - 8, LANDMARKS.courtSquare.z + 12, [R.mechanic, R.puffer, R.groceries]);
    }
    // Sat down over something cold.
    const [a, b, c, d, e, f] = NEIGHBOURS as [Look, Look, Look, Look, Look, Look];
    this.seated(PLAZA.maxX - 22, -171, 0.2, SITTERS[1]!, a);
    this.seated(-20, 78, 0, SITTERS[5]!, f);
    this.seated(LANDMARKS.tomLee.x + 51, LANDMARKS.tomLee.z + 5, 0.4, c, d);
    this.seated(GARDEN.cx - 16, GARDEN.minZ + 24, -0.3, b, SITTERS[6]!);
    if (!few) this.seated(SHELL.cx - 20, SHELL.stageZ - 30, 0.5, e, SITTERS[0]!);
    // The regulars on their benches.
    this.benched("river", PLAZA.maxX - 44, -158, Math.PI);
    this.benched("court", COURT.cx - 4, COURT.cz + COURT.halfL + 4.4, 0);
    this.benched("beale", -50.5, 158, -Math.PI / 2);
    this.benched("food", TRUCKS.x + 6, TRUCKS.z - 14, Math.PI);
    this.lunch();
    this.outside(NEW_DAISY.x - 2.2, NEW_DAISY.z + 4.6);
    // Street shows, and whoever is passing.
    this.show(LANDMARKS.tomLee.x - 16, LANDMARKS.tomLee.z + 2, 0, R.guitarPatch, [R.sundress, SITTERS[2]!, R.camo, R.bomber, d, R.cornrows, SITTERS[5]!, R.greenDress, a].slice(0, few ? 5 : 9), 0);
    this.show(PLAZA.minX + 14, -156, 0, R.flannel, [SITTERS[7]!, R.puffer, b, R.floral, SITTERS[0]!, R.student, f, R.lavender, R.uncle].slice(0, few ? 5 : 9), 34);
  }

  /** The nearest place to a point with nothing in the way for `r` metres round. */
  private clear(x: number, z: number, r: number) {
    const free = (px: number, pz: number) => !inRoad(px, pz, Math.min(r, 1.7)) && !this.solids.some((s) => px > s.minX - r && px < s.maxX + r && pz > s.minZ - r && pz < s.maxZ + r);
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

  /** Back and forth between two places, stopping at each end to look at `see`. */
  private stroll(look: Look, doing: string, ends: { x: number; z: number }[], see: { cx: number; cz: number }) {
    const stops = ends.map((e) => this.clear(e.x, e.z, 0.6));
    const who = this.person(look, doing, stops[0]!.x, stops[0]!.z);
    let to = 1;
    let wait = 3;
    this.add(who.x, who.z, [who], (s) => (dt, _t, held) => {
      const goal = stops[to]!;
      const dx = goal.x - who.x;
      const dz = goal.z - who.z;
      const d = Math.hypot(dx, dz);
      who.speed = 0;
      if (held) return;
      if (wait > 0) {
        wait -= dt;
        who.face = turnTo(who.face, Math.atan2(see.cx - who.x, see.cz - who.z), dt);
      } else if (d < 0.1) {
        to = (to + 1) % stops.length;
        wait = 5 + this.rand() * 6;
      } else {
        const v = Math.min(1.15, d / Math.max(dt, 1e-3));
        who.x += (dx / d) * v * dt;
        who.z += (dz / d) * v * dt;
        who.face = turnTo(who.face, Math.atan2(dx, dz), dt);
        who.speed = v;
      }
      s.x = who.x;
      s.z = who.z;
    });
  }

  /** Turns on the spot for the next picture; when Benji walks up, that is the picture. */
  private photographer(x: number, z: number, look: Look) {
    const p = this.clear(x, z, 0.9);
    const who = this.person(look, "photo", p.x, p.z);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glint(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    let next = 2;
    let want = 0;
    let pop = 0;
    this.add(p.x, p.z, [who], (s) => {
      s.group.add(flash);
      return (dt) => {
        next -= dt;
        pop = Math.max(0, pop - dt * 5);
        if (next < 0) {
          pop = 1;
          next = 3.5 + this.rand() * 4;
          want = this.rand() * Math.PI * 2;
        }
        // Frames it for a moment, then the flash.
        who.face = turnTo(who.face, want, dt);
        after.push(() => {
          const g = who.card.group.position;
          const h = who.card.heading;
          flash.visible = pop > 0;
          flash.position.set(g.x + Math.sin(h) * 0.34, g.y + who.card.height * 0.66, g.z + Math.cos(h) * 0.34);
          flash.scale.setScalar(0.4 + pop * 2.2);
          flash.material.opacity = pop;
        });
      };
    });
  }

  /** Two or three stood together, taking it in turns to talk. */
  private talkers(x: number, z: number, looks: Look[]) {
    const p = this.clear(x, z, 1.7);
    const r = looks.length > 2 ? 0.95 : 0.7;
    const turn = this.rand() * Math.PI * 2;
    const folk = looks.map((l, i) => {
      const a = turn + (i / looks.length) * Math.PI * 2;
      return this.person(l, "chat", p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, a + Math.PI);
    });
    this.add(p.x, p.z, folk, (s) => this.conversation(s, folk, 0));
  }

  /** Tinyy's two biggest fans, dancing on the sidewalk to what comes through the doors. */
  private outside(x: number, z: number) {
    const p = this.clear(x, z, 0.9);
    const folk = [this.person(FANS.lavender, "fan", p.x, p.z - 0.6, -Math.PI / 2 + 0.5), this.person(FANS.yellow, "fan", p.x, p.z + 0.6, -Math.PI / 2 - 0.5)];
    this.add(p.x, p.z, folk, () => (_dt, t) => {
      folk.forEach((f, i) => {
        f.card.groove = f.hail > 0 ? -1 : t + i * 0.32;
        f.card.lift = f.hail > 0 ? 0 : Math.max(0, Math.sin((t + i * 0.32) * Math.PI * 1.58)) ** 3 * 0.09;
        // Round to the doors and back, on the phrase.
        const to = -Math.PI / 2 + (Math.floor((t + i * 2.5) / 5) % 3 === 0 ? Math.PI : i ? -0.5 : 0.5);
        f.face = turnTo(f.face, to, _dt);
      });
    });
  }

  /**
   * The lunch rush. Four people walk up from the river, wait at a truck, order, take the box to a
   * table, eat and talk across six turns, and walk back down to the water before they get hungry
   * again. One at a time at a window, and Benji always goes first.
   */
  private lunch() {
    type Phase = "off" | "come" | "wait" | "step" | "order" | "take" | "carry" | "sit" | "eat" | "go";
    const T = TRUCKS;
    const lines: number[][] = [[], [], []];
    const meal = [0, 0];
    const guests = LUNCH.map((g, i) => {
      const side = i % 2 ? 1 : -1;
      const at = T.x + [-11.8, 0.2, 14.2][g.window]!;
      const table = T.x + (i < 2 ? -4 : 6);
      const home = { x: T.x - 9 + i * 5.4, z: T.z - 21.5 };
      const who = this.person(DINERS[i]!, "lunch", home.x, home.z, Math.PI);
      const hand = at + (i === 1 ? -1 : 1) * 1;
      const queue = { x: at + (i === 1 ? -1 : 1) * 2.1, z: T.z - 4.9 };
      const gap = T.x + (i < 2 ? -9 : 11);
      const seat = { x: table + side * 0.54, z: T.z - 8.93 };
      const aisle = { x: table + side * 0.7, z: T.z - 7.7 };
      return { ...g, i, side, at, table, home, who, hand, queue, gap, seat, aisle, phase: "off" as Phase, t: i * 2.2 + 1, path: [] as { x: number; z: number }[], step: 0, meals: 0, pace: [1.6, 1.35, 1.5, 1.25][i]! };
    });
    type Guest = (typeof guests)[number];
    this.lunchers = guests.map((g) => ({
      name: g.name,
      get phase() {
        return g.phase;
      },
      get meals() {
        return g.meals;
      },
      person: g.who,
    }));
    const to = (g: Guest, phase: Phase, ...path: { x: number; z: number }[]) => {
      g.phase = phase;
      g.t = 0;
      g.path = path;
    };
    const boxes = guests.map((g) => lunchBox(g.at < T.x - 5));
    const near = (g: Guest) => Math.hypot(g.at - this.ear.x, T.z - 3 - this.ear.z) < 2.5;
    const say = (text: string, x: number, z: number, high = 0) => {
      if (Math.hypot(x - this.ear.x, z - this.ear.z) > 12) return;
      after.push(() => this.speech.show(text, x, guests[0]!.who.card.group.position.y + high, z));
    };
    this.add(T.x, T.z - 9, guests.map((g) => g.who), (s) => {
      for (const b of boxes) s.group.add(b.group);
      return (dt) => {
        for (const g of guests) {
          const f = g.who;
          const line = lines[g.window]!;
          const busy = f.hail > 0;
          f.speed = 0;
          f.fixed = g.phase === "sit" || g.phase === "eat";
          if (busy && !f.fixed) continue;
          g.t += dt;
          const next = g.path[0];
          if (next) {
            const dx = next.x - f.x;
            const dz = next.z - f.z;
            const d = Math.hypot(dx, dz);
            f.speed = g.pace * (g.phase === "carry" ? 0.85 : 1);
            const go = Math.min(d, f.speed * dt);
            if (d > 1e-4) {
              f.x += (dx / d) * go;
              f.z += (dz / d) * go;
              f.face = turnTo(f.face, Math.atan2(dx, dz), dt * 1.6);
            }
            g.step += go;
            if (d <= go + 0.01) g.path.shift();
            // Round Benji, not through him.
            const px = f.x + f.ox - this.ear.x;
            const pz = f.z + f.oz - this.ear.z;
            const off = Math.hypot(px, pz);
            if (off < 0.8 && off > 0.01) {
              f.ox += (px / off) * (0.8 - off);
              f.oz += (pz / off) * (0.8 - off);
            }
          }
          const there = !g.path.length;
          // He wants this window: step back and let him in.
          if (near(g) && (g.phase === "step" || g.phase === "order")) to(g, "wait", g.queue);
          switch (g.phase) {
            case "off":
              f.face = turnTo(f.face, Math.PI, dt);
              if (g.t > 7 + g.i * 1.5) to(g, "come", { x: g.gap, z: T.z - 12.6 }, { x: g.gap, z: T.z - 6.6 }, g.queue);
              break;
            case "come":
              if (there) {
                line.push(g.i);
                to(g, "wait");
              }
              break;
            case "wait":
              if (!there) break;
              f.face = turnTo(f.face, Math.atan2(g.at - f.x, T.z - f.z), dt);
              if (line[0] === g.i && !near(g) && g.t > 1.2) to(g, "step", { x: g.hand, z: T.z - 2.75 });
              else if (line[0] !== g.i && g.t < 2) say("You in line?", f.x, f.z, 1.95);
              break;
            case "step":
              if (there) to(g, "order");
              break;
            case "order":
              f.face = turnTo(f.face, Math.atan2(g.at - f.x, 1.3), dt);
              say(g.ask, f.x, f.z, 1.95);
              if (g.t > 2.6) {
                to(g, "take");
                this.serve(g.at, T.z - 3, 3);
              }
              break;
            case "take":
              if (g.t < 1.9) say(g.reply, g.at, T.z - 2, 2.85);
              else say("Thank you!", f.x, f.z, 1.95);
              if (g.t > 3.1) {
                line.shift();
                to(g, "carry", { x: g.hand, z: T.z - 5.4 }, g.aisle, g.seat);
              }
              break;
            case "carry":
              if (there) to(g, "sit");
              break;
            case "sit":
              if (guests[g.i ^ 1]!.phase === "sit" || guests[g.i ^ 1]!.phase === "eat") to(g, "eat");
              break;
            case "go":
              if (there) to(g, "off");
              break;
          }
        }
        for (const p of [0, 1]) {
          const pair = [guests[p * 2]!, guests[p * 2 + 1]!];
          const talk = LUNCH_TALK[p]!;
          const both = pair.every((g) => g.phase === "eat");
          if (both) meal[p]! += dt;
          const turn = Math.floor(meal[p]! / 3.3);
          const beat = meal[p]! % 3.3;
          pair.forEach((g, k) => {
            const f = g.who;
            const sat = g.phase === "sit" || g.phase === "eat";
            const talking = both && turn % 2 === k && beat < 2.8;
            const bite = both && turn % 2 !== k && beat > 0.6 && beat < 2;
            if (sat) f.face = Math.PI;
            f.card.pose = f.hail > 0 && !sat ? null : sat ? (talking ? "chat" : bite ? "eat" : "listen") : g.phase === "carry" ? (Math.floor(g.step * 1.9) % 2 ? "carry2" : "carry") : g.phase === "order" ? "reach" : g.phase === "take" ? (g.t > 1.9 ? "pickup" : "reach") : null;
            if (talking && f.hail <= 0) say(talk[turn % talk.length]!, f.x, f.z, 1.7);
            const eaten = Math.min(3, Math.floor((turn + (k ? 1 : 0)) / 2) + (turn % 2 !== k && beat > 1.4 ? 1 : 0));
            const box = boxes[g.i]!;
            box.group.visible = sat;
            if (sat) after.push(() => box.set(g.seat.x, f.card.group.position.y + 0.735, T.z - 9.27, eaten));
          });
          if (both && turn >= talk.length) {
            meal[p] = 0;
            for (const g of pair) {
              g.meals++;
              to(g, "go", g.aisle, { x: g.gap, z: T.z - 7 }, { x: g.gap, z: T.z - 12.6 }, g.home);
            }
          }
        }
      };
    });
  }

  /** Two regulars sat on a bench, a talk with a laugh at the end of it, then a while just watching. `turn`: the way they look. */
  private benched(at: keyof typeof BENCHED, x: number, z: number, turn: number) {
    const p = this.clear(x, z, 1.25);
    const c = Math.cos(turn);
    const n = Math.sin(turn);
    // Along the bench, and out from the back of it.
    const spot = (along: number, out: number) => ({ x: p.x + c * along + n * out, z: p.z - n * along + c * out });
    const folk = BENCHED[at].map((l, i) => {
      const q = spot(i ? 0.47 : -0.47, 0.285);
      const f = this.person(l, "sat", q.x, q.z, turn);
      f.fixed = true;
      return f;
    });
    const seat = new THREE.Group();
    const wood = std(0x8a5a34, 0.75);
    const iron = std(0x17171a, 0.5, 0.45);
    const put = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(px, py, pz);
      o.castShadow = o.receiveShadow = true;
      seat.add(o);
    };
    // The seat is as high as the drawings sit, right up behind the legs, so they rest on it.
    for (let i = 0; i < 4; i++) put(2.3, 0.045, 0.11, 0, 0.355, -0.18 + i * 0.12, wood);
    for (let i = 0; i < 3; i++) put(2.3, 0.1, 0.04, 0, 0.53 + i * 0.14, -0.28 - i * 0.02, wood);
    for (const s of [-1.05, 1.05]) {
      put(0.06, 0.35, 0.06, s, 0.175, 0.18, iron);
      put(0.06, 0.88, 0.06, s, 0.44, -0.31, iron);
      put(0.06, 0.05, 0.54, s, 0.57, -0.05, iron);
    }
    seat.rotation.y = turn;
    const w = Math.abs(c) * 1.15 + Math.abs(n) * 0.36;
    const d = Math.abs(n) * 1.15 + Math.abs(c) * 0.36;
    const back = spot(0, -0.1);
    this.solids.push({ minX: back.x - w, maxX: back.x + w, minZ: back.z - d, maxZ: back.z + d });
    let turns = Math.floor(this.rand() * 2);
    let lines = benchTalk(at, this.when, turns);
    let line = -1;
    let left = 2 + this.rand() * 6;
    this.add(p.x, p.z, folk, (s) => {
      s.group.add(seat);
      return (dt, _t, held) => {
        after.push(() => seat.position.set(p.x, folk[0]!.card.group.position.y, p.z));
        if (!held) left -= dt;
        if (left < 0) {
          line++;
          if (line < lines.length) left = 1.6 + lines[line]!.length * 0.045;
          else if (line === lines.length) left = 3;
          else {
            // Said all they had to say. A good quiet while, then something else.
            line = -1;
            left = 24 + this.rand() * 18;
            lines = benchTalk(at, this.when, ++turns);
          }
        }
        const text = held ? undefined : lines[line];
        folk.forEach((f, i) => {
          const mine = !!text && line % 2 === i;
          f.card.pose = f.hail > 0 ? "talk" : line === lines.length ? "laugh" : mine ? "talk" : null;
          f.card.lift = f.card.pose === "laugh" ? Math.abs(Math.sin(left * 9)) * 0.02 : 0;
        });
        if (text && Math.hypot(p.x - this.ear.x, p.z - this.ear.z) < 14)
          after.push(() => {
            const g = folk[line % 2]!.card.group.position;
            this.speech.show(text, g.x, g.y + 1.5, g.z);
          });
      };
    });
  }

  /** A little round table, two cold drinks and two people on stools. */
  private seated(x: number, z: number, turn: number, one: Look, two: Look) {
    const p = this.clear(x, z, 1.9);
    const c = Math.cos(turn);
    const n = Math.sin(turn);
    const gap = 0.92;
    const folk = [this.person(one, "sat", p.x - c * gap, p.z + n * gap, Math.atan2(c, -n)), this.person(two, "sat", p.x + c * gap, p.z - n * gap, Math.atan2(-c, n))];
    for (const f of folk) {
      f.fixed = true;
      f.card.pose = "sit";
    }
    const table = new THREE.Group();
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(px, py, pz);
      o.castShadow = o.receiveShadow = true;
      table.add(o);
    };
    const iron = std(0x1d2a22, 0.45, 0.5);
    put(new THREE.CylinderGeometry(0.44, 0.44, 0.035, 32), std(0x2f6b3c, 0.4, 0.2), 0, 0.72, 0);
    put(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 12), iron, 0, 0.36, 0);
    put(new THREE.CylinderGeometry(0.2, 0.26, 0.03, 24), iron, 0, 0.02, 0);
    for (const [sx, tint] of [[-0.22, 0xc9772a], [0.22, 0xe8c23a]] as const) {
      const glass = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.15, transparent: true, opacity: 0.86 });
      put(new THREE.CylinderGeometry(0.045, 0.036, 0.15, 16), glass, sx, 0.815, sx * 0.3);
      put(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6), std(0xff3b3b), sx + 0.015, 0.93, sx * 0.3);
    }
    table.rotation.y = turn;
    this.solids.push({ minX: p.x - 0.4, maxX: p.x + 0.4, minZ: p.z - 0.4, maxZ: p.z + 0.4 });
    this.add(p.x, p.z, folk, (s) => {
      s.group.add(table);
      const talk = this.conversation(s, folk, -0.34);
      return (dt, t, held) => {
        talk(dt, t, held);
        after.push(() => table.position.set(p.x, folk[0]!.card.group.position.y, p.z));
      };
    });
  }

  /**
   * Who has the floor, with a bubble over them, and the rest nodding along. It comes to an end:
   * after a few turns each they say goodbye, the ones on their feet wander off for a bit and the
   * ones sat down enjoy the quiet, and later on somebody starts a new one.
   */
  private conversation(s: Scene, folk: Doer[], drop: number): Scene["step"] {
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbles()[0], transparent: true, depthWrite: false }));
    bubble.scale.set(0.52, 0.42, 1);
    bubble.renderOrder = 5;
    s.group.add(bubble);
    let speaker = 0;
    let left = 2 + this.rand() * 2;
    let said = 0;
    const seat = folk.map((f) => ({ x: f.x, z: f.z, face: f.face }));
    const apart = folk.map((f) => {
      if (f.fixed) return null;
      // Straight back from the middle of the group, as far as there is room.
      let d = 0;
      while (d < 4.2 && !inRoad(f.x - Math.sin(f.face) * (d + 0.6), f.z - Math.cos(f.face) * (d + 0.6), 0.5) && !this.solids.some((q) => f.x - Math.sin(f.face) * (d + 0.6) > q.minX - 0.4 && f.x - Math.sin(f.face) * (d + 0.6) < q.maxX + 0.4 && f.z - Math.cos(f.face) * (d + 0.6) > q.minZ - 0.4 && f.z - Math.cos(f.face) * (d + 0.6) < q.maxZ + 0.4)) d += 0.3;
      return { x: f.x - Math.sin(f.face) * d, z: f.z - Math.cos(f.face) * d, face: f.face + Math.PI };
    });
    /** Turns left before goodbye, and seconds left of keeping to themselves. */
    let turns = 5 + Math.floor(this.rand() * 5);
    let quiet = 0;
    return (dt, t, held) => {
      if (!held) quiet = Math.max(0, quiet - dt);
      const away = quiet > 5;
      let back = true;
      folk.forEach((f, i) => {
        const to = away ? apart[i] : seat[i]!;
        if (f.fixed || !to) return;
        const dx = to.x - f.x;
        const dz = to.z - f.z;
        const d = Math.hypot(dx, dz);
        f.speed = 0;
        if (d > 0.06) {
          back = false;
          if (f.hail > 0) return;
          const v = Math.min(1.15, d / Math.max(dt, 1e-3));
          f.x += (dx / d) * v * dt;
          f.z += (dz / d) * v * dt;
          f.speed = v;
          f.face = turnTo(f.face, Math.atan2(dx, dz), dt);
        } else f.face = turnTo(f.face, to.face, dt);
      });
      if (quiet > 0 || !back) {
        for (const f of folk) f.card.lift = 0;
        bubble.visible = false;
        return;
      }
      if (!held) {
        left -= dt;
        said += dt;
      }
      if (left < 0 && --turns <= 0) {
        turns = 5 + Math.floor(this.rand() * 5);
        quiet = 18 + this.rand() * 16;
        left = 1.5;
        said = 0;
        return;
      }
      if (left < 0) {
        speaker = (speaker + 1 + Math.floor(this.rand() * (folk.length - 1))) % folk.length;
        left = 2.2 + this.rand() * 2.6;
        said = 0;
      }
      folk.forEach((f, i) => {
        // The one talking moves with it; now and then somebody laughs.
        f.card.lift = i === speaker ? Math.abs(Math.sin(t * 5.2)) * 0.018 : Math.max(0, Math.sin(t * 1.7 + i * 2) - 0.86) * 0.12;
      });
      // Quiet for a beat between one and the next, and while Benji has their ear.
      const on = !held && said > 0.35;
      bubble.visible = on;
      if (!on) return;
      bubble.material.map = bubbles()[Math.floor(said * 3) % 3]!;
      after.push(() => {
        const c = folk[speaker]!.card;
        const g = c.group.position;
        bubble.position.set(g.x, g.y + c.height + 0.3 + drop, g.z);
      });
    };
  }

  /**
   * A street show: a juggler on a chalk ring who does a minute and takes a rest. People drift
   * over when the act starts, stand round it, throw their hands up at the big finish and go
   * back to what they were doing.
   */
  private show(x: number, z: number, face: number, act: Look, crowd: Look[], from: number) {
    const p = this.clear(x, z, 5.2);
    const who = this.person(act, "juggle", p.x, p.z, face);
    const free = (px: number, pz: number) => !inRoad(px, pz, 0.8) && !this.solids.some((s) => px > s.minX - 0.5 && px < s.maxX + 0.5 && pz > s.minZ - 0.5 && pz < s.maxZ + 0.5);
    const folk = crowd.map((l, i) => {
      // Two rows round the front of the ring, the second standing in the gaps of the first.
      const back = i % 2;
      // An open aisle down the middle, so whoever walks up can see and get to the hat.
      const lane = i - (crowd.length - 1) / 2;
      const a = face + (lane / crowd.length) * 3.3 + (lane < 0 ? -0.34 : 0.34);
      const r = back ? 4.6 : 3.5;
      const spot = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
      // Straight out from the ring, as far as there is open ground to come across.
      let far = r;
      while (far < 11 + (i % 3) * 1.6 && free(p.x + Math.sin(a) * (far + 0.4), p.z + Math.cos(a) * (far + 0.4))) far += 0.4;
      const home = { x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far };
      return { ...this.person(l, "crowd", home.x, home.z, a + Math.PI), spot, home, out: this.rand() * Math.PI * 2 };
    });
    const hues = [0x39ff14, 0xff3fa8, 0x2ac8ff, 0xffd23a, 0xff7a1f];
    const balls = hues.map((c) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 14), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.45, roughness: 0.4 }));
      b.castShadow = true;
      return b;
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.15, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf4f0e2, transparent: true, opacity: 0.7, depthWrite: false }));
    const hat = new THREE.Group();
    const felt = std(0x2a2430, 0.9);
    hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.13, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2430, roughness: 0.9, side: THREE.DoubleSide })), new THREE.Mesh(new THREE.RingGeometry(0.15, 0.25, 24).rotateX(-Math.PI / 2), felt), new THREE.Mesh(new THREE.CircleGeometry(0.13, 20).rotateX(-Math.PI / 2), std(0x4fae5a, 0.8)));
    hat.children[1]!.position.y = 0.065;
    hat.children[2]!.position.y = 0.02;
    this.shows.push({ x: p.x + Math.sin(face) * 1.7, z: p.z + Math.cos(face) * 1.7, tip: () => (thanks = 2.6) });
    let thanks = 0;
    const ON = 58;
    const ROUND = 86;
    this.add(p.x, p.z, [who, ...folk], (s) => {
      s.group.add(ring, hat, ...balls);
      return (dt, t) => {
        const k = (t + from) % ROUND;
        const on = k < ON;
        const big = on && k > ON - 9;
        const roar = k > ON - 1 && k < ON + 2.6;
        thanks = Math.max(0, thanks - dt);
        const talking = who.hail > 0;
        folk.forEach((f, i) => {
          const come = k > 0.6 + i * 1.3 && k < ON + 3 + i * 0.9;
          const goal = come ? f.spot : f.home;
          const dx = goal.x - f.x;
          const dz = goal.z - f.z;
          const d = Math.hypot(dx, dz);
          f.speed = 0;
          f.card.pose = null;
          f.card.lift = 0;
          if (f.hail > 0) return;
          if (d > 0.08) {
            const v = Math.min(come ? 1.7 : 1.2, d / Math.max(dt, 1e-3));
            f.x += (dx / d) * v * dt;
            f.z += (dz / d) * v * dt;
            f.face = turnTo(f.face, Math.atan2(dx, dz), dt);
            f.speed = v;
          } else if (come) {
            f.face = turnTo(f.face, Math.atan2(p.x - f.x, p.z - f.z), dt);
            const up = roar || thanks > 0 || (big && Math.sin(t * 1.3 + i * 1.9) > 0.55);
            if (up) {
              f.card.lift = Math.abs(Math.sin(t * 8 + i)) * 0.18;
              f.card.pose = f.card.has("cheer") ? "cheer" : null;
            }
          } else f.face = turnTo(f.face, f.out, dt);
        });
        const n = big ? 5 : 3;
        const high = big ? 1.75 : 1.05;
        const rate = big ? 1.5 : 1.25;
        who.card.lift = talking ? 0 : on ? Math.abs(Math.sin(t * rate * Math.PI)) * 0.03 : roar ? 0.12 * Math.abs(Math.sin(t * 7)) : 0;
        after.push(() => {
          const g = who.card.group.position;
          const h = who.card.heading;
          ring.position.set(p.x, g.y + 0.015, p.z);
          hat.position.set(p.x + Math.sin(face) * 1.7, g.y + 0.07, p.z + Math.cos(face) * 1.7);
          balls.forEach((b, i) => {
            b.visible = on && !talking && i < n;
            if (!b.visible) return;
            // A cascade: up from one hand, across, down into the other.
            const u = (t * rate + (i / n) * 2) % 2;
            const v = u % 1;
            const side = (u < 1 ? -1 : 1) * (0.3 - 0.6 * v);
            b.position.set(g.x + Math.sin(h) * 0.38 + Math.cos(h) * side, g.y + who.card.height * 0.6 + 4 * high * v * (1 - v), g.z + Math.cos(h) * 0.38 - Math.sin(h) * side);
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
  nearest(x: number, z: number, r: number, skip?: (key: string) => boolean): Talker | null {
    let found: Talker | null = null;
    let best = r;
    this.all.forEach((f, i) => {
      if (!f.card.visible) return;
      const d = Math.hypot(f.x + f.ox - x, f.z + f.oz - z);
      if (d < best && !skip?.(`do-${i}`)) {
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
    this.ear.x = player.x;
    this.ear.z = player.z;
    this.speech.begin();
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
    this.speech.end();
  }

  /** Where everybody is, for the tests: what they are doing and whether they are stood inside something. */
  audit() {
    return this.all.map((f) => ({
      doing: f.doing,
      x: Math.round(f.x * 10) / 10,
      z: Math.round(f.z * 10) / 10,
      road: !["ride", "jog", "dog"].includes(f.doing) && inRoad(f.x, f.z, 0),
      // The lunch crowd's seats are part of their tables.
      stuck: !(f.doing === "lunch" && f.z > TRUCKS.z - 9.7 && f.z < TRUCKS.z - 7.7) && this.solids.some((s) => f.x > s.minX && f.x < s.maxX && f.z > s.minZ && f.z < s.maxZ),
    }));
  }
}

type Look = (typeof EVERYONE)[number];

/** A step of a turn toward a heading. */
const turnTo = (from: number, to: number, dt: number) => wrapAngle(from + wrapAngle(to - from) * Math.min(1, dt * 6));

let dots: THREE.Texture[] | null = null;
/** A speech bubble with one, two and three dots in it. */
function bubbles() {
  return (dots ??= [1, 2, 3].map((n) => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 104;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#15131a";
    g.lineWidth = 7;
    g.lineJoin = "round";
    g.beginPath();
    g.roundRect(8, 8, 112, 66, 28);
    g.stroke();
    g.fill();
    g.beginPath();
    g.moveTo(48, 72);
    g.lineTo(58, 97);
    g.lineTo(76, 72);
    g.stroke();
    g.fill();
    g.fillRect(45, 62, 36, 11);
    for (let i = 0; i < n; i++) {
      g.fillStyle = "#15131a";
      g.beginPath();
      g.arc(38 + i * 26, 41, 8, 0, Math.PI * 2);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }));
}

/** A camera flash: white in the middle, gone at the edge. */
function glint() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.18, "rgba(255,255,255,.9)");
  r.addColorStop(0.45, "rgba(205,228,255,.25)");
  r.addColorStop(1, "rgba(180,210,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Things that sit against a person once the person has been stood on the ground this frame. */
const after: (() => void)[] = [];
