import * as THREE from "three";
import type { Hoop, Solid } from "../core/types";
import { cullFar } from "../gfx/batch";
import { Streaks } from "../gfx/streaks";
import { makeWater, type Water } from "../gfx/water";
import { buildBlocks, resetBlocks, type BlockAnchors } from "./blocks";
import { buildSkyline, dressBeale } from "./boards";
import { onLawn, pourLots, resetBuildings, resetLots } from "./buildings";
import { BRIDGE, buildBridgeLights, type BridgeShow } from "./bridgelights";
import { clearGround } from "./ground";
import { Glow, makeCtx, resetKit, type Lamp } from "./kit";
import { buildFarBank, buildHorizon, buildRiverboat, type Riverboat } from "./landmarks";
import { CAMPUS, FAIR, LIBERTY, OLD_EDGE, FAR_BANK_Z, PYRAMID_WALK, RIVER_Z, WORLD, ZOO } from "./map";
import { buildOpenSpots } from "./openspots";
import { buildRiverfront, type Riverfront } from "./riverfront";
import { buildHalle, type Halle } from "./moriah";
import { buildWaterpark, type Waterpark } from "./waterpark";
import { buildRiverside, type Riverside } from "./riverside";
import { buildLiberty, type Liberty } from "./liberty";
import { buildFair, type Fair } from "./fair";
import { buildZoo, type Zoo } from "./zoo";
import { buildParks, type Parks } from "./parks";
import { buildCampus, type Campus } from "./campus";
import {
  applySignals,
  buildStreets,
  signalState,
  type SignalMats,
  type SignalState,
} from "./streets";

export type City = {
  scene: THREE.Scene;
  /** Everything outdoors. Hidden while Benji is in a room. */
  exterior: THREE.Group;
  solids: Solid[];
  /** What stops a car: buildings, the river, the edge of the map. */
  carSolids: Solid[];
  glow: Glow;
  lamps: Lamp[];
  water: Water;
  boat: Riverboat;
  bridge: BridgeShow;
  hoops: Hoop[];
  nets: THREE.Mesh[];
  rims: THREE.Mesh[];
  /** Halle Stadium and its courts, out on Mt. Moriah. */
  halle: Halle;
  /** Adventure River, out by I-40. */
  waterpark: Waterpark;
  /** The new Tom Lee Park, Beale Street Landing and the Big River Crossing. */
  riverside: Riverside;
  /** The Mid-South Fair on the Fairgrounds. */
  fair: Fair;
  liberty: Liberty;
  /** The Memphis Zoo in Overton Park. */
  zoo: Zoo;
  /** The Pink Palace grounds, the Botanic Garden, the Shell and Shelby Farms. */
  parks: Parks;
  /** The University of Memphis. */
  campus: Campus;
  anchors: BlockAnchors & Omit<Riverfront, "hoops" | "nets" | "rims">;
  signals: SignalState;
  /** `eye` is where the camera is: the fair's moving parts are only drawn from nearby. */
  update(dt: number, time: number, eye?: { x: number; z: number }): void;
  /** What can be seen from here, put on show at once. */
  show(eye: { x: number; z: number }): void;
  streaks: Streaks;
  /** How far small things are drawn: 1 on the best setting, less on lighter ones. */
  reach: number;
};

type Spot = { x: number; z: number };
const fairNear = (e: Spot) => Math.hypot(e.x - (FAIR.minX + FAIR.maxX) / 2, e.z - (FAIR.minZ + FAIR.maxZ) / 2) < 420;
const libertyNear = (e: Spot) => Math.hypot(e.x - LIBERTY.cx, e.z - 870) < 270;
const zooNear = (e: Spot) => Math.hypot(e.x - (ZOO.minX + ZOO.maxX) / 2, e.z - (ZOO.minZ + ZOO.maxZ) / 2) < 260;
const campusNear = (e: Spot) => Math.hypot(e.x - CAMPUS.fountain.x, e.z - CAMPUS.fountain.z) < 220;
const parksNear = (e: Spot) => e.x > 220 && e.z > 60;

export function buildCity(): City {
  resetKit();
  resetBuildings();
  resetLots();
  resetBlocks();
  clearGround();
  const scene = new THREE.Scene();
  const exterior = new THREE.Group();
  exterior.name = "exterior";
  scene.add(exterior);
  const ctx = makeCtx(901);

  const signalMats: SignalMats = buildStreets(ctx);
  const blocks = buildBlocks(ctx);
  const river = buildRiverfront(ctx);
  const halle = buildHalle(ctx);
  const waterpark = buildWaterpark(ctx);
  const riverside = buildRiverside(ctx);
  const fair = buildFair(ctx);
  const liberty = buildLiberty(ctx);
  buildOpenSpots(ctx);
  buildFarBank(ctx);
  buildSkyline(ctx);
  dressBeale(ctx);
  buildHorizon(ctx);
  const zoo = buildZoo(ctx);
  const parks = buildParks(ctx);
  const campus = buildCampus(ctx);

  const small: THREE.Mesh[] = [];
  const keepSmall = (list: THREE.Mesh[]) => {
    for (const m of list) if (m.userData.reach) small.push(m);
    return list;
  };
  pourLots(ctx);
  ctx.ground.build(exterior, { cast: false, receive: true, name: "ground", chunk: 180 });
  keepSmall(ctx.solid.build(exterior, { cast: true, receive: true, name: "city", chunk: 130 }));
  for (const mesh of keepSmall(ctx.flat.build(exterior, { cast: false, receive: false, name: "flat", chunk: 170 })))
    mesh.renderOrder = 2;
  for (const m of [
    ...river.nets,
    ...river.rims,
    ...halle.meshes,
    ...riverside.court.nets,
    ...riverside.court.rims,
  ])
    exterior.add(m);
  exterior.add(waterpark.group);
  exterior.add(fair.group);
  exterior.add(liberty.group);
  exterior.add(zoo.group);
  exterior.add(parks.group);
  exterior.add(campus.group);

  const water = makeWater(-1000, 1100, FAR_BANK_Z - 4, RIVER_Z + 0.2, FAR_BANK_Z, BRIDGE);
  exterior.add(water.mesh);
  const boat = buildRiverboat(ctx);
  exterior.add(boat.group);
  const bridge = buildBridgeLights();
  exterior.add(bridge.group);

  // Walkers are also held to the map. The river edge has its own rail solids.
  const solids = ctx.solids;
  const FAR = 3000;
  solids.push({ minX: -FAR, maxX: WORLD.minX, minZ: -FAR, maxZ: FAR });
  // North, the one way past the edge is the walk to the Pyramid's doors.
  const W = PYRAMID_WALK;
  solids.push({ minX: WORLD.maxX, maxX: FAR, minZ: -FAR, maxZ: W.minZ });
  solids.push({ minX: WORLD.maxX, maxX: FAR, minZ: W.maxZ, maxZ: FAR });
  solids.push({ minX: W.maxX, maxX: FAR, minZ: W.minZ, maxZ: W.maxZ });
  solids.push({ minX: -FAR, maxX: FAR, minZ: WORLD.maxZ, maxZ: FAR });
  // Past the old edge there is only the back of Libertyland.
  solids.push({ minX: -FAR, maxX: LIBERTY.minX, minZ: OLD_EDGE, maxZ: FAR });
  solids.push({ minX: LIBERTY.maxX, maxX: FAR, minZ: OLD_EDGE, maxZ: FAR });
  solids.push({ minX: -FAR, maxX: FAR, minZ: -FAR, maxZ: WORLD.minZ });
  const carSolids = solids.filter((s) => s.maxX - s.minX > 0.9 && s.maxZ - s.minZ > 0.9);
  carSolids.push({ minX: -FAR, maxX: FAR, minZ: -FAR, maxZ: RIVER_Z + 1.2 });

  const streaks = new Streaks(ctx.lamps.filter((l) => !onLawn(l.x, l.z)));
  exterior.add(streaks.mesh);

  let culledAt = -1;
  const city: City = {
    scene,
    exterior,
    solids,
    carSolids,
    glow: ctx.glow,
    lamps: ctx.lamps,
    water,
    boat,
    bridge,
    hoops: river.hoops,
    nets: river.nets,
    rims: river.rims,
    halle,
    waterpark,
    riverside,
    fair,
    liberty,
    zoo,
    parks,
    campus,
    anchors: {
      ...blocks,
      hqDoor: river.hqDoor,
      baitCounter: river.baitCounter,
      trucks: river.trucks,
      castSpots: river.castSpots,
      score: river.score,
      ogSpot: river.ogSpot,
      ogStand: river.ogStand,
      uncStand: river.uncStand,
    },
    signals: signalState(0),
    streaks,
    reach: 1,
    show(eye) {
      cullFar(small, eye.x, eye.z, city.reach);
      culledAt = -1;
      fair.group.visible = fairNear(eye);
      liberty.group.visible = libertyNear(eye);
      zoo.group.visible = zooNear(eye);
      parks.group.visible = parksNear(eye);
      campus.group.visible = campusNear(eye);
    },
    update(dt, time, eye) {
      // Not every frame: nobody walks far in an eighth of a second.
      if (eye && time - culledAt > 0.12) {
        culledAt = time;
        cullFar(small, eye.x, eye.z, city.reach);
      }
      city.signals = signalState(time);
      applySignals(signalMats, city.signals);
      boat.update(dt);
      waterpark.update(dt, time);
      riverside.update(dt, time);
      // Five hundred moving pieces at the fair: drawn, and run, only when the camera is near it.
      const near = !eye || fairNear(eye) || fair.held.size > 0;
      fair.group.visible = near;
      if (near) fair.update(dt, time);
      const back = !eye || libertyNear(eye) || liberty.held !== null;
      liberty.group.visible = back;
      if (back) liberty.update(dt, time);
      const atZoo = !eye || zooNear(eye);
      zoo.group.visible = atZoo;
      if (atZoo) zoo.update(dt, time, eye ?? ZOO.gate);
      const p = eye ?? ZOO.gate;
      parks.group.visible = parksNear(p);
      campus.group.visible = campusNear(p);
      if (campus.group.visible) campus.update(time);
      if (parks.group.visible) parks.update(dt, time, p, ctx.glow.level);
    },
  };
  return city;
}
