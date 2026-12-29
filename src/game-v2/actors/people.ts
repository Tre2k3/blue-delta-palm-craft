import * as THREE from "three";
import { EVERYONE } from "../assets/cast";
import { rng } from "../core/util";
import { COURT, KART_TRACK, PIER, RACE_MEET } from "../world/map";
import type { Solid } from "../core/types";
import { Card } from "./card";
import { Citizens, type Town } from "./citizens";
import { stepClear, type Moving, type Talker } from "./crowd";

/** Someone who stays put: where they are, what they are watching (`at`), and how long they keep jumping. */
type Stander = { card: Card; x: number; z: number; fx: number; fz: number; hop: number; seed: number; ox: number; oz: number; at: string };

const _q = { x: 0, z: 0 };

/**
 * Memphians. The ones on foot run their own lives (see Citizens); everyone else has somewhere to be: the rail at
 * the court, the line at a food truck, the fence at the kart track, a corner on Beale. A crowd
 * faces what it came to watch, turns to Benji when he walks up, and jumps when something lands.
 */
export class People {
  readonly group = new THREE.Group();
  readonly citizens: Citizens;
  private standing: Stander[] = [];
  /** How far away people are still drawn. */
  private reach: number;
  private time = 0;

  constructor(walkers: number, dense: boolean, solids: Solid[]) {
    this.reach = dense ? 150 : 115;
    const rand = rng(1968);
    this.citizens = new Citizens(walkers, solids, this.reach);
    this.group.add(this.citizens.group);

    let n = 0;
    let at = "court";
    const stand = (x: number, z: number, fx: number, fz: number) => {
      const kind = EVERYONE[(n * 3 + 1 + Math.floor(rand() * 3)) % EVERYONE.length]!;
      const card = new Card(kind.art, kind.height * (0.94 + rand() * 0.1));
      const jx = (rand() - 0.5) * 0.5;
      const jz = (rand() - 0.5) * 0.5;
      card.place(x + jx, z + jz);
      this.group.add(card.group);
      this.standing.push({ card, x: x + jx, z: z + jz, fx, fz, hop: 0, seed: rand() * 10, ox: 0, oz: 0, at });
      n++;
    };
    // The court: both sidelines, inside the fence, watching the floor.
    for (const side of [-1, 1]) for (let z = -11; z <= 11; z += dense ? 2.4 : 4.8) stand(COURT.cx + side * (COURT.halfW + 1.1), COURT.cz + z, COURT.cx, COURT.cz + z * 0.4);
    at = "pier";
    for (const pz of [-203, -211, -219]) stand(PIER.x + (pz % 2 ? 1.3 : -1.3), pz, PIER.x, pz - 12);
    // Riverside Strip, where the racers meet.
    at = "race";
    for (const [rx, rz] of [
      [2.4, 0.6],
      [-2.2, 1.2],
      [3.8, -1.4],
      [-3.6, -1],
    ] as const)
      stand(RACE_MEET.x + rx, RACE_MEET.z + rz, RACE_MEET.x, RACE_MEET.z);
    // The fence round the kart track.
    at = "karts";
    const k = KART_TRACK;
    for (const side of [-1, 1]) for (let x = -16; x <= 16; x += dense ? 3.2 : 6.4) stand(k.cx + x, k.cz + side * (k.halfZ + k.width / 2 + 2.3), k.cx + x * 0.6, k.cz);
    for (const side of [-1, 1]) for (const z of [-3, 0, 3]) stand(k.cx + side * (k.halfX + k.width / 2 + 2.4), k.cz + z, k.cx, k.cz);
  }

  /**
   * Nobody gets run over: anyone a moving car comes at jumps clear of it, and steps back to
   * where they were once it has gone by. Returns true while they are out of its way.
   */
  private dodge(x: number, z: number, o: { ox: number; oz: number; hop: number }, car: Moving | null, dt: number) {
    if (car && car.speed > 2.5) {
      _q.x = x + o.ox;
      _q.z = z + o.oz;
      if (stepClear(_q, car, dt)) {
        o.ox = _q.x - x;
        o.oz = _q.z - z;
        o.hop = Math.max(o.hop, 0.5);
        return true;
      }
      if (Math.hypot(_q.x - car.x, _q.z - car.z) < 7) return true;
    }
    const back = Math.min(1, dt * 1.6);
    o.ox -= o.ox * back;
    o.oz -= o.oz * back;
    return false;
  }

  /** The ones out walking. */
  get walkers() {
    return this.citizens.all;
  }

  /** Whoever is nearest a point: someone Benji could speak to. `skip` leaves out the ones who have said goodbye. */
  nearest(x: number, z: number, r: number, skip?: (key: string) => boolean): Talker | null {
    let found: Talker | null = null;
    let bestD = r;
    this.walkers.forEach((w, i) => {
      const d = Math.hypot(w.x - x, w.z - z);
      if (w.card.visible && d < bestD && !skip?.(`w${i}`)) {
        bestD = d;
        found = { key: `w${i}`, card: w.card, x: w.x, z: w.z, doing: w.mode === "stay" && w.goal ? (w.goal.act === "eat" ? "eat" : "watch") : "walk" };
      }
    });
    this.standing.forEach((s, i) => {
      const d = Math.hypot(s.x - x, s.z - z);
      if (s.card.visible && d < bestD && !skip?.(`s${i}`)) {
        bestD = d;
        found = { key: `s${i}`, card: s.card, x: s.x, z: s.z, doing: s.at };
      }
    });
    return found;
  }

  /** A walker stops for a few seconds and turns to him. The ones standing about turn by themselves. */
  hail(key: string, seconds: number) {
    const w = key[0] === "w" ? this.walkers[Number(key.slice(1))] : undefined;
    if (w) this.citizens.hail(w, seconds);
  }

  /** Everyone standing within `r` of a point jumps for a moment. */
  cheer(x: number, z: number, r: number, seconds = 1.3) {
    this.citizens.cheer(x, z, r, seconds);
    for (const s of this.standing) if (Math.hypot(s.x - x, s.z - z) < r) s.hop = seconds * (0.7 + ((s.seed * 7) % 1) * 0.6);
  }

  /**
   * `beat` is the song playing on the truck lot (seconds in, or -1) and `bx`, `bz` where it is
   * coming from: people close enough to hear it move to it.
   */
  update(dt: number, camera: THREE.Vector3, tint: THREE.Color, player: { x: number; z: number }, beat: number, bx: number, bz: number, car: Moving | null, town: Town) {
    this.time += dt;
    this.citizens.update(dt, camera, tint, player, car, town);
    for (const s of this.standing) {
      const c = s.card;
      if (Math.abs(s.x - camera.x) + Math.abs(s.z - camera.z) > this.reach) {
        c.visible = false;
        c.group.visible = false;
        continue;
      }
      c.visible = true;
      this.dodge(s.x, s.z, s, car, dt);
      c.place(s.x + s.ox, s.z + s.oz);
      const dx = player.x - s.x;
      const dz = player.z - s.z;
      const close = dx * dx + dz * dz < 9;
      c.heading = close ? Math.atan2(dx, dz) : Math.atan2(s.fx - s.x, s.fz - s.z);
      if (s.hop > 0) {
        s.hop = Math.max(0, s.hop - dt);
        c.lift = Math.abs(Math.sin((this.time + s.seed) * 9)) * 0.24 * Math.min(1, s.hop * 2);
      } else c.lift = Math.sin(this.time * 0.6 + s.seed * 3) > 0.86 ? Math.abs(Math.sin((this.time + s.seed) * 8)) * 0.12 : 0;
      c.groove = beat >= 0 && Math.hypot(s.x - bx, s.z - bz) < 16 ? beat + s.seed * 0.05 : -1;
      c.update(dt, camera, tint);
    }
  }
}
