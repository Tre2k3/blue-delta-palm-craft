import * as THREE from "three";
import { SITTERS } from "../assets/cast";
import { drawing } from "../actors/toned";
import { clamp, rng } from "../core/util";
import { tex } from "../gfx/tex";
import { BallGame, COURT_L, COURT_W, RIM_Y, type BallEvent } from "../play/ballgame";
import { Frame, MAT, YAW, emissiveMat, makeCtx, neon, sign, std } from "./kit";
import { ROOM } from "./map";
import { HISTORY, buildMarker } from "./markers";
import { finish, light, type Room } from "./rooms";

/**
 * Inside FedExForum on a game night: the floor, the bowl of seats round it and another over that,
 * eighteen hundred people of the eighteen thousand, the big scoreboard, and the game itself.
 */
const C = ROOM.forum;
const HW = 37;
const HD = 30;
const H = 20;
/** Where the first row starts, how deep a row is and how far each stands over the last. */
const S0 = 11.9;
const ROWS = 10;
const STEP = 0.42;
const EX0 = 18.4;
const AISLES = [-11.2, 11.2];
const NAVY = 0x14264f;
const SKY = 0x7fb0e6;

type Spot = { x: number; z: number };
export type ForumSeat = Spot & { label: string; at: Spot & { y: number }; look: number };
export type ForumRoom = Room & {
  game: BallGame;
  seats: ForumSeat[];
  stand: Spot;
  noise: Spot;
  /** Chairs along the floor with people drawn sat in them, and folks stood about in the lobby. */
  sat: (Spot & { y: number })[];
  lobby: (Spot & { fx: number; fz: number })[];
  keeper: Spot;
  onEvent: (e: BallEvent) => void;
  pulse(dt: number, time: number): void;
};

/** The floor: maple, a navy key at each end, the city's name on the baselines. */
function floorMap() {
  return tex(2048, 1160, (g, w, h) => {
    const r = rng(7);
    g.fillStyle = "#d9a766";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 9)
      for (let x = -r() * 160; x < w; ) {
        const len = 90 + r() * 170;
        const v = r();
        g.fillStyle = v > 0.5 ? `rgba(255,226,170,${(v - 0.5) * 0.34})` : `rgba(110,62,20,${(0.5 - v) * 0.3})`;
        g.fillRect(x, y, len - 1, 8);
        x += len;
      }
    // The drawing is the floor and a run-off all round it.
    const px = w / 33;
    const cx = w / 2;
    const cz = h / 2;
    const X = (m: number) => cx + m * px;
    const Z = (m: number) => cz + m * px;
    g.fillStyle = "#14264f";
    g.fillRect(0, 0, w, Z(-COURT_W));
    g.fillRect(0, Z(COURT_W), w, h);
    g.fillRect(0, 0, X(-COURT_L), h);
    g.fillRect(X(COURT_L), 0, w, h);
    g.lineWidth = 5;
    g.strokeStyle = "#ffffff";
    for (const s of [-1, 1]) {
      const bx = X(s * COURT_L);
      const fx = X(s * (COURT_L - 5.8));
      g.fillStyle = "#1c3a78";
      g.fillRect(Math.min(bx, fx), Z(-2.45), Math.abs(bx - fx), 4.9 * px);
      g.strokeRect(Math.min(bx, fx), Z(-2.45), Math.abs(bx - fx), 4.9 * px);
      g.beginPath();
      g.arc(fx, cz, 1.83 * px, 0, 7);
      g.stroke();
      // The three-point line.
      const rx = X(s * (COURT_L - 1.6));
      const a = Math.asin(6.7 / 7.24);
      g.beginPath();
      if (s > 0) g.arc(rx, cz, 7.24 * px, Math.PI - a, Math.PI + a);
      else g.arc(rx, cz, 7.24 * px, -a, a);
      g.stroke();
      for (const q of [-1, 1]) {
        g.beginPath();
        g.moveTo(bx, Z(q * 6.7));
        g.lineTo(rx - s * Math.cos(a) * 7.24 * px, Z(q * 6.7));
        g.stroke();
      }
    }
    g.strokeRect(X(-COURT_L), Z(-COURT_W), COURT_L * 2 * px, COURT_W * 2 * px);
    g.beginPath();
    g.moveTo(cx, Z(-COURT_W));
    g.lineTo(cx, Z(COURT_W));
    g.stroke();
    // Centre circle: a paw, drawn for this game.
    g.fillStyle = "#14264f";
    g.beginPath();
    g.arc(cx, cz, 2.3 * px, 0, 7);
    g.fill();
    g.stroke();
    g.fillStyle = "#7fb0e6";
    g.beginPath();
    g.ellipse(cx, cz + 0.55 * px, 1.05 * px, 0.8 * px, 0, 0, 7);
    g.fill();
    for (const [dx, dy, t] of [[-1.2, -0.35, -0.5], [-0.45, -1, -0.15], [0.45, -1, 0.15], [1.2, -0.35, 0.5]] as const) {
      g.beginPath();
      g.ellipse(cx + dx * px, cz + dy * px, 0.32 * px, 0.5 * px, t, 0, 7);
      g.fill();
    }
    const word = (t: string, x: number, y: number, turn: number, size: number, c: string) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.fillStyle = c;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `900 ${size}px "Bebas Neue", Impact, "Arial Narrow", sans-serif`;
      g.fillText(t, 0, 0);
      g.restore();
    };
    word("GRIZZLIES", X(-COURT_L - 1.08), cz, -Math.PI / 2, 96, "#7fb0e6");
    word("MEMPHIS", X(COURT_L + 1.08), cz, Math.PI / 2, 96, "#7fb0e6");
    word("FEDEXFORUM", X(-6.4), Z(COURT_W + 0.92), 0, 62, "#ffffff");
    word("BEALE STREET", X(6.4), Z(COURT_W + 0.92), 0, 62, "#ffffff");
  }, { repeat: false, aniso: 16 });
}

/** The far crowd: everybody drawn once on a sheet, then stood in the seats by the hundred. */
function crowdMat() {
  const CW = 160;
  const CH = 224;
  const c = document.createElement("canvas");
  c.width = CW * 8;
  c.height = CH;
  const g = c.getContext("2d")!;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  SITTERS.forEach((p, i) => {
    const pose = p.art.poses?.sit;
    const url = typeof pose === "string" ? pose : (pose?.front ?? p.art.front);
    drawing(url, (d) => {
      const tmp = document.createElement("canvas");
      tmp.width = d.width;
      tmp.height = d.height;
      const t = tmp.getContext("2d")!;
      if (d instanceof ImageData) t.putImageData(d, 0, 0);
      else t.drawImage(d, 0, 0);
      const k = Math.min(CW / d.width, CH / d.height);
      g.drawImage(tmp, i * CW + (CW - d.width * k) / 2, CH - d.height * k, d.width * k, d.height * k);
      map.needsUpdate = true;
    });
  });
  const shared = { time: { value: 0 }, up: { value: 0 } };
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.uniforms.uUp = shared.up;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aWho;\nuniform float uTime;\nuniform float uUp;\nvarying float vNear;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aWho.x) / 8.0;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat keen = step(fract(aWho.y * 7.3), uUp);\ntransformed.y += keen * abs(sin(uTime * (7.0 + aWho.y * 3.0) + aWho.y * 40.0)) * 0.3;\ntransformed.x += sin(uTime * 0.7 + aWho.y * 60.0) * 0.012 * uv.y;");
    // From behind they are backs of heads and shoulders in the dark.
    s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = diffuseColor.rgb * 0.05 + vec3(0.008, 0.012, 0.03);");
  };
  return { mat, shared };
}

export function buildForumRoom(): ForumRoom {
  const group = new THREE.Group();
  const ctx = makeCtx(2004);
  const lights: THREE.PointLight[] = [];
  const f = new Frame(ctx, C.x, C.z, YAW.south);
  const dark = std(0x141a2a, 0.9);
  const seatMat = std(0x1c3264, 0.7);
  const step = std(0x2a3040, 0.95);

  // ---- The box, and the floor in the middle of it.
  const shellMat = std(0x0c1120, 0.95);
  ctx.ground.flat(HW * 2, HD * 2, C.x, 0, C.z, std(0x1a2136, 0.85));
  for (const [w, x, z, yaw] of [[HW * 2, 0, -HD, YAW.south], [HW * 2, 0, HD, YAW.north], [HD * 2, -HW, 0, YAW.east], [HD * 2, HW, 0, YAW.west]] as const) ctx.solid.wall(w, H, C.x + x, H / 2, C.z + z, shellMat, yaw);
  ctx.solid.add(new THREE.PlaneGeometry(HW * 2, HD * 2).rotateX(Math.PI / 2), std(0x070a12, 1), C.x, H, C.z);
  const wood = new THREE.Mesh(new THREE.PlaneGeometry(33, 33 * (1160 / 2048)).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorMap(), roughness: 0.28, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  wood.position.set(C.x, 0.012, C.z);
  wood.receiveShadow = true;
  group.add(wood);

  // ---- The seats. South has a tunnel through the middle of it, and two aisles to climb.
  const people: { x: number; y: number; z: number; yaw: number }[] = [];
  const r = rng(18119);
  const clearOf: Spot[] = [];
  const seats: ForumSeat[] = [];
  const seat = (label: string, x: number, z: number, sx: number, sz: number, y: number, look = Math.PI) => {
    seats.push({ label, x: C.x + x, z: C.z + z, at: { x: C.x + sx, z: C.z + sz, y }, look });
    clearOf.push({ x: sx, z: sz });
  };
  seat("Take a courtside seat", 3, 9.75, 3, 10.6, 1.28);
  seat("Take a seat · Row D", 11.2, S0 + 3.5, 9.7, S0 + 3.5, 3.5 * STEP + 1.35, Math.PI + 0.32);
  seat("Take a seat · Row I", 11.2, S0 + 8.5, 9.7, S0 + 8.5, 8.5 * STEP + 1.4, Math.PI + 0.26);
  seat("Take a seat · Row F", -11.2, S0 + 5.5, -9.7, S0 + 5.5, 5.5 * STEP + 1.35, Math.PI - 0.3);
  const put = (x: number, z: number, y: number, yaw: number, full: number) => {
    if (r() > full) return;
    // Nobody in a seat of his, or tall in front of one.
    if (clearOf.some((q) => (Math.abs(q.x - x) < 0.5 && Math.abs(q.z - z) < 0.6) || (Math.abs(q.x - x) < 1.9 && q.z - z > 0 && q.z - z < 3.2))) return;
    people.push({ x: C.x + x, y, z: C.z + z, yaw });
  };
  const bank = (yaw: number, front: number, rows: number, y0: number, rise: number, blocks: [number, number][], full: number) => {
    const b = new Frame(ctx, C.x + Math.sin(yaw + Math.PI) * front, C.z + Math.cos(yaw + Math.PI) * front, yaw);
    for (let i = 0; i < rows; i++) {
      const top = y0 + (i + 1) * rise;
      for (const [x0, x1] of blocks) {
        const w = x1 - x0;
        const mid = (x0 + x1) / 2;
        b.box(w, y0 > 0 ? 0.5 : top, 1, mid, y0 > 0 ? top - 0.25 : top / 2, -i - 0.5, step);
        // Seat backs and pans, one run to a row, cut at every chair.
        const n = Math.floor(w / 0.62);
        for (let k = 0; k < n; k++) {
          const x = x0 + (w - n * 0.62) / 2 + (k + 0.5) * 0.62;
          b.box(0.52, 0.5, 0.07, x, top + 0.62, -i - 0.86, seatMat);
          b.box(0.5, 0.07, 0.42, x, top + 0.4, -i - 0.62, seatMat);
          put(b.wx(x, -i - 0.62) - C.x, b.wz(x, -i - 0.62) - C.z, top, yaw, full);
        }
      }
    }
    return b;
  };
  const [a0, a1] = AISLES as [number, number];
  const gap = 0.95;
  bank(YAW.north, S0, ROWS, 0, STEP, [[-22, -a1 - gap], [-a1 + gap, -2.4], [2.4, a1 - gap], [a1 + gap, 22]], 0.82);
  bank(YAW.south, S0, ROWS, 0, STEP, [[-22, a0 - gap], [a0 + gap, a1 - gap], [a1 + gap, 22]], 0.9);
  for (const yaw of [YAW.east, YAW.west]) bank(yaw, EX0, ROWS, 0, STEP, [[-9.4, -0.8], [0.8, 9.4]], 0.86);
  // The upper deck, all the way round.
  bank(YAW.south, 23.4, 6, 8, 0.72, [[-30, -11], [-10, 10], [11, 30]], 0.78);
  bank(YAW.north, 23.4, 6, 8, 0.72, [[-30, -11], [-10, 10], [11, 30]], 0.78);
  for (const yaw of [YAW.east, YAW.west]) bank(yaw, 30.4, 6, 8, 0.72, [[-21, -7], [-6, 6], [7, 21]], 0.78);

  // Aisle steps, each lit at its edge.
  const edge = emissiveMat(ctx, 0xffe0a0, 0.7, 0.9);
  for (const x of AISLES)
    for (const s of [-1, 1])
      for (let i = 0; i < ROWS; i++) {
        const top = (i + 1) * STEP;
        f.box(1.9, top, 1, x, top / 2, s * (S0 + i + 0.5), step);
        f.box(1.5, 0.03, 0.05, x, top + 0.005, s * (S0 + i + 0.05), edge, ctx.flat);
      }
  // The front of the bowl, padded, and glass over it.
  for (const s of [-1, 1]) for (const [x0, x1] of s < 0 ? [[-22, a0 - gap], [a0 + gap, a1 - gap], [a1 + gap, 22]] : [[-22, a0 - gap], [a0 + gap, -2.4], [2.4, a1 - gap], [a1 + gap, 22]]) f.box(x1! - x0!, 0.86, 0.1, (x0! + x1!) / 2, 0.43, s * (S0 - 0.06), std(NAVY, 0.6));

  // ---- Boxes between the two decks, then the ribbon board all the way round.
  const warm = emissiveMat(ctx, 0xffd8a0, 0.5, 0.62);
  const rail = std(0x2a3246, 0.5, 0.4);
  const ribbon = tex(2048, 64, (g, w, h) => {
    g.fillStyle = "#0c1c44";
    g.fillRect(0, 0, w, h);
    g.font = '900 50px "Bebas Neue", Impact, "Arial Narrow", sans-serif';
    g.textBaseline = "middle";
    const t = "GRIT AND GRIND   ★   MEMPHIS   ★   LET'S GO GRIZZLIES   ★   901   ★   ";
    const n = Math.max(1, Math.round(w / g.measureText(t).width));
    g.save();
    g.scale(w / (g.measureText(t).width * n), 1);
    for (let i = 0; i < n; i++) {
      g.fillStyle = "#bfe0ff";
      g.fillText(t, i * g.measureText(t).width, h / 2 + 3);
    }
    g.restore();
  });
  const ribbonMat = new THREE.MeshBasicMaterial({ map: ribbon, toneMapped: false, color: 0xe0e8ff });
  for (const [yaw, front, len] of [[YAW.south, 23.2, 60.8], [YAW.north, 23.2, 60.8], [YAW.east, 30.2, 46.4], [YAW.west, 30.2, 46.4]] as const) {
    const b = new Frame(ctx, C.x + Math.sin(yaw + Math.PI) * front, C.z + Math.cos(yaw + Math.PI) * front, yaw);
    b.box(len, 1.3, 0.4, 0, 7.5, -0.1, rail);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.95), ribbonMat);
    const uv = band.geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 30.4));
    band.position.set(b.wx(0, 0.12), 7.5, b.wz(0, 0.12));
    band.rotation.y = yaw;
    group.add(band);
    if (yaw === YAW.north) continue;
    // Suites: lit rooms with a rail across them.
    const n = Math.floor(len / 5);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 5;
      b.wall(4.6, 1.8, x, 5.75, -1.4, warm, ctx.flat);
      b.box(0.3, 2.2, 1.6, x + 2.5, 5.7, -0.8, dark);
      b.box(4.7, 0.5, 0.08, x, 5, -0.1, rail);
    }
  }

  // ---- The baskets.
  const orange = std(0xff5a1e, 0.35, 0.4);
  const glassMat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1, map: tex(256, 160, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(200,222,244,0.22)";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 9;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.lineWidth = 6;
    g.strokeRect(w / 2 - 42, h - 74, 84, 62);
  }, { repeat: false }) });
  const netMap = tex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, h);
    g.moveTo(w, 0);
    g.lineTo(0, h);
    g.stroke();
  });
  netMap.repeat.set(9, 3);
  const netMat = new THREE.MeshBasicMaterial({ map: netMap, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xf4f1ea });
  const nets = [-1, 1].map((s) => {
    const b = new Frame(ctx, C.x + s * COURT_L, C.z, s > 0 ? YAW.west : YAW.east);
    b.box(1.5, 0.7, 2.2, 0, 0.35, -2.9, std(NAVY, 0.6));
    b.box(0.34, 3.4, 0.34, 0, 1.9, -2.6, MAT.black());
    b.add(new THREE.BoxGeometry(0.26, 0.26, 4), MAT.black(), 0, 3.5, -0.8, ctx.solid, 0, 0.12);
    b.wall(1.83, 1.07, 0, 3.42, 1.22, glassMat, ctx.flat);
    b.box(1.9, 0.1, 0.09, 0, 2.86, 1.2, std(NAVY, 0.6));
    b.box(0.12, 0.09, 0.3, 0, RIM_Y, 1.33, orange);
    b.add(new THREE.TorusGeometry(0.23, 0.018, 8, 28).rotateX(Math.PI / 2), orange, 0, RIM_Y, 1.6);
    b.solid(-0.9, 0.9, -4, -1.6);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.14, 0.46, 16, 4, true).translate(0, -0.23, 0), netMat);
    net.position.set(b.wx(0, 1.6), RIM_Y, b.wz(0, 1.6));
    group.add(net);
    return net;
  });

  // ---- Down on the floor: the scorers' table, the benches, the courtside chairs.
  f.box(9, 0.8, 0.7, 0, 0.42, -9.3, std(NAVY, 0.6));
  f.wall(8.8, 0.66, 0, 0.43, -8.93, ribbonMat, ctx.flat, 0, 0.29, 1);
  for (let i = 0; i < 5; i++) f.box(0.5, 0.34, 0.06, -3.6 + i * 1.8, 1, -9.3, dark);
  const chair = std(0x24262e, 0.5);
  const sat: (Spot & { y: number })[] = [];
  const chairs = (x: number, z: number, dir: 1 | -1, who: boolean) => {
    f.box(0.5, 0.07, 0.46, x, 0.46, z, chair);
    f.box(0.5, 0.5, 0.06, x, 0.78, z - dir * 0.22, chair);
    for (const sx of [-0.2, 0.2]) f.box(0.04, 0.44, 0.4, x + sx, 0.22, z, MAT.chrome());
    if (who) sat.push({ x: C.x + x, z: C.z + z + dir * 0.06, y: 0 });
  };
  for (let x = -9.2; x <= 9.3; x += 0.78) if (Math.abs(x) > 2.5) chairs(x, 10.6, -1, !clearOf.some((q) => Math.abs(q.x - x) < 0.95 && q.z < 11) && r() < 0.8);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) chairs(s * (5.6 + i * 0.78), -10, 1, i < 8);

  // ---- The scoreboard over the middle of it, and the trusses with their lamps.
  const bc = document.createElement("canvas");
  bc.width = 768;
  bc.height = 512;
  const bg = bc.getContext("2d")!;
  const board = new THREE.CanvasTexture(bc);
  board.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshBasicMaterial({ map: board, toneMapped: false });
  const Y = 11.8;
  f.box(7.6, 5.2, 7.6, 0, Y, 0, std(0x0a0e18, 0.6, 0.3));
  f.box(8.2, 0.5, 8.2, 0, Y + 2.8, 0, rail);
  f.box(8.2, 0.3, 8.2, 0, Y - 2.7, 0, emissiveMat(ctx, SKY, 1.1, 1.3));
  f.box(0.3, H - Y - 2.6, 0.3, 0, (H + Y + 2.6) / 2, 0, rail);
  for (const yaw of [0, 1, 2, 3]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.8), face);
    m.rotation.y = (yaw * Math.PI) / 2;
    m.position.set(C.x + Math.sin(m.rotation.y) * 3.84, Y, C.z + Math.cos(m.rotation.y) * 3.84);
    group.add(m);
  }
  const bulb = emissiveMat(ctx, 0xf4f8ff, 2, 2.4);
  for (const z of [-9, 9]) {
    f.box(52, 0.3, 0.3, 0, 17.2, z, rail);
    f.box(52, 0.3, 0.3, 0, 18.2, z, rail);
    for (let x = -25; x <= 25; x += 2.5) {
      f.box(0.12, 1, 0.12, x, 17.7, z, rail);
      f.add(new THREE.CylinderGeometry(0.3, 0.42, 0.5, 14), rail, x, 16.8, z);
      f.add(new THREE.CircleGeometry(0.36, 16).rotateX(Math.PI / 2), bulb, x, 16.54, z, ctx.flat);
    }
  }
  // Banners from the roof: what this city hangs up.
  ([["BEALE STREET", "HOME OF THE BLUES"], ["SOULSVILLE", "U. S. A."], ["GRIT", "& GRIND"], ["901", "MEMPHIS"], ["SINCE 2001", "IN MEMPHIS"], ["THE BLUFF", "CITY"]] as const).forEach(([t, sub], i) => {
    const x = -22.5 + i * 9;
    f.wall(3, 4.4, x, 15.4, -21, sign(t, "#ffffff", i % 2 ? "#1c3a78" : "#14264f", { sub, w: 300, h: 440 }), ctx.flat);
  });

  // ---- In through the lobby, under the upper deck, and out through the tunnel.
  const wall = std(0x223258, 0.8);
  const T = 2.4;
  f.box(0.3, 7, 1.6, -7.2, 3.5, 23.1, wall);
  f.box(0.3, 7, 1.6, 7.2, 3.5, 23.1, wall);
  for (const s of [-1, 1]) {
    f.box(0.24, 7, 6.2, s * 7.2, 3.5, 26.9, wall);
    f.box(7.2 - T, 7, 0.3, s * ((7.2 + T) / 2), 3.5, 22.3, wall);
    // It climbs with the seats, so it is never in front of anybody.
    for (let i = 0; i < ROWS; i++) {
      const h = Math.min(4.4, (i + 1) * STEP + 1.15);
      f.box(0.16, h, 1, s * (T - 0.08), h / 2, S0 + i + 0.5, wall);
    }
    f.box(0.16, 4.4, 0.6, s * (T - 0.08), 2.2, S0 + ROWS + 0.2, wall);
    f.box(0.05, 0.1, 6.6, s * (T - 0.18), 2.3, S0 + 6.7, emissiveMat(ctx, SKY, 1.2, 1.6), ctx.flat);
  }
  f.box(T * 2, 0.3, 1.6, 0, 4.4, 22.5, wall);
  f.box(14.6, 0.2, 7.6, 0, 6.9, 26, std(0x10182c, 0.9));
  f.wall(4.2, 0.9, 0, 5.4, 22.48, neon(ctx, "FEDEXFORUM", "#8fc4ff", { w: 640, h: 128, border: false }), ctx.flat);
  f.box(4.4, 2.8, 0.12, 0, 1.4, HD - 0.12, std(0x0a0e18, 0.5));
  for (const s of [-1, 1]) f.wall(1.9, 2.5, s * 1.02, 1.3, HD - 0.19, emissiveMat(ctx, 0xbcd8ff, 0.7, 0.8), ctx.flat, Math.PI);
  // Along the lobby walls and the tunnel: who we are, where we are.
  for (const [x, z, yaw, t, sub, bg] of [
    [-7.06, 25.4, Math.PI / 2, "GRIT", "& GRIND", "#1c3a78"],
    [-7.06, 28.2, Math.PI / 2, "901", "ALL DAY", "#14264f"],
    [-4.8, 22.48, 0, "MEMPHIS", "SINCE 2001", "#1c3a78"],
    [4.8, 22.48, 0, "BLUFF CITY", "ON THE RIVER", "#1c3a78"],
    [-T + 0.18, 15, Math.PI / 2, "DEFEND", "THE BLUFF", "#1c3a78"],
    [T - 0.18, 15, -Math.PI / 2, "BEALE", "STREET", "#1c3a78"],
    [-T + 0.18, 19, Math.PI / 2, "THIS WAY", "TO THE FLOOR", "#14264f"],
    [T - 0.18, 19, -Math.PI / 2, "GO", "GRIZZLIES", "#14264f"],
  ] as const) f.wall(Math.abs(x) < T ? 2.8 : 2.2, Math.abs(x) < T ? 1.5 : 2.6, x, Math.abs(x) < T ? 1.3 : 2.5, z, sign(t, "#ffffff", bg, Math.abs(x) < T ? { sub, w: 448, h: 240 } : { sub, w: 352, h: 416 }), ctx.flat, yaw);
  // The food stand.
  const stand = new Frame(ctx, C.x + 7.05, C.z + 26.4, YAW.west);
  stand.box(4.6, 1.05, 0.7, 0, 0.52, 1.3, std(NAVY, 0.6));
  stand.box(4.8, 0.07, 0.86, 0, 1.08, 1.3, MAT.white());
  stand.box(4.8, 0.5, 0.2, 0, 3.4, 1.3, rail);
  stand.wall(4.4, 0.66, 0, 3.4, 1.42, neon(ctx, "NACHOS · HOT DOGS · SODA", "#ffd23a", { w: 896, h: 134, border: false }), ctx.flat);
  stand.wall(4.4, 1.6, 0, 2.2, 0.16, warm, ctx.flat);
  for (let i = 0; i < 5; i++) {
    stand.add(new THREE.CylinderGeometry(0.09, 0.07, 0.24, 14), std([0xd2232c, 0xffffff][i % 2]!, 0.6), -1.6 + i * 0.3, 1.24, 1.25);
    stand.box(0.26, 0.06, 0.2, 0.5 + i * 0.36, 1.15, 1.25, std(0xe8b04a, 0.8));
  }
  stand.solid(-2.4, 2.4, 0, 1.7);
  for (const m of HISTORY) if (m.set === "forum") buildMarker(ctx, m, 0);

  // ---- What stops him.
  const block = (x0: number, x1: number, z0: number, z1: number) => ctx.solids.push({ minX: C.x + x0, maxX: C.x + x1, minZ: C.z + z0, maxZ: C.z + z1 });
  block(-COURT_L - 0.9, COURT_L + 0.9, -8.2, 8.6);
  block(-9.6, -2.6, 10.3, 10.9);
  block(3.5, 9.6, 10.3, 10.9);
  block(-13, 13, -HD, -8.9);
  block(-HW, HW, -HD, -S0);
  block(-HW, -EX0, -HD, HD);
  block(EX0, HW, -HD, HD);
  block(-22, a0 - gap, S0 - 0.1, HD);
  block(a0 + gap, -T, S0 - 0.1, 22.4);
  block(T, a1 - gap, S0 - 0.1, 22.4);
  block(a1 + gap, 22, S0 - 0.1, HD);
  for (const x of AISLES) block(x - 1, x + 1, S0 + ROWS, HD);
  block(-HW, -7, 22, HD);
  block(7, HW, 22, HD);
  block(-HW, HW, HD - 0.3, HD + 1);

  // ---- Everybody in the seats.
  const { mat, shared } = crowdMat();
  const quad = new THREE.PlaneGeometry(0.95, 1.33).translate(0, 0.66, 0);
  const who = new Float32Array(people.length * 2);
  const crowd = new THREE.InstancedMesh(quad, mat, people.length);
  const o = new THREE.Object3D();
  const tone = new THREE.Color();
  people.forEach((p, i) => {
    o.position.set(p.x + (r() - 0.5) * 0.1, p.y - 0.02, p.z);
    o.rotation.y = p.yaw + (r() - 0.5) * 0.2;
    o.scale.setScalar(0.94 + r() * 0.14);
    o.updateMatrix();
    crowd.setMatrixAt(i, o.matrix);
    // Light falls off the further up they are.
    const far = p.y > 7 ? 0.26 : 0.52 - p.y * 0.04;
    crowd.setColorAt(i, tone.setRGB(far * (0.9 + r() * 0.2), far * (0.9 + r() * 0.2), far * (1 + r() * 0.24)));
    who[i * 2] = Math.floor(r() * 8);
    who[i * 2 + 1] = r();
  });
  quad.setAttribute("aWho", new THREE.InstancedBufferAttribute(who, 2));
  crowd.frustumCulled = false;
  group.add(crowd);

  const game = new BallGame();
  game.group.position.set(C.x, 0.02, C.z);
  group.add(game.group);

  light(group, lights, C.x, 11, C.z, 0xf4f6ff, 62, 44);
  light(group, lights, C.x - 9, 9, C.z + 3, 0xfff4e4, 24, 26);
  light(group, lights, C.x + 9, 9, C.z + 3, 0xfff4e4, 24, 26);
  light(group, lights, C.x, 4.6, C.z + 26, 0xffe6c0, 84, 14);
  finish(ctx, group);

  let shown = "";
  const paint = () => {
    const q = game.over > 0 && game.quarter === 4 ? "FINAL" : ["1ST", "2ND", "3RD", "4TH"][game.quarter - 1]!;
    const c = Math.max(0, Math.ceil(game.clock));
    const key = `${game.score.join()}|${q}|${c}|${Math.ceil(game.shotClock)}|${game.noise > 0.72}`;
    if (key === shown) return;
    shown = key;
    const g = bg;
    const w = bc.width;
    g.fillStyle = "#070d1e";
    g.fillRect(0, 0, w, 512);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const put = (t: string, x: number, y: number, px: number, color: string) => {
      g.fillStyle = color;
      g.font = `900 ${px}px "Bebas Neue", Impact, "Arial Narrow", sans-serif`;
      g.fillText(t, x, y);
    };
    g.fillStyle = "#14264f";
    g.fillRect(0, 0, w / 2, 96);
    g.fillStyle = "#7a1c24";
    g.fillRect(w / 2, 0, w / 2, 96);
    put("GRIZZLIES", w / 4, 52, 72, "#ffffff");
    put("VISITORS", (w * 3) / 4, 52, 72, "#ffffff");
    put(String(game.score[0]), w / 4, 216, 210, "#9cd0ff");
    put(String(game.score[1]), (w * 3) / 4, 216, 210, "#ffd0a0");
    put(q, w / 2, 170, 60, "#ffd23a");
    put(`${Math.floor(c / 60)}:${String(c % 60).padStart(2, "0")}`, w / 2, 240, 84, "#ff5a4a");
    g.fillStyle = "#14264f";
    g.fillRect(0, 350, w, 162);
    put(game.noise > 0.72 ? "MAKE SOME NOISE!" : "MEMPHIS", w / 2, 434, 118, game.noise > 0.72 ? "#ffd23a" : "#ffffff");
    put(String(Math.max(0, Math.ceil(game.shotClock))), w / 2, 312, 50, "#ff9a4a");
    board.needsUpdate = true;
  };
  paint();

  const S1 = S0 + ROWS;
  const room: ForumRoom = {
    id: "forum",
    group,
    bounds: { minX: C.x - HW, maxX: C.x + HW, minZ: C.z - HD, maxZ: C.z + HD },
    solids: ctx.solids,
    floorY: 0,
    rise: (x, z) => {
      const dx = x - C.x;
      const dz = z - C.z;
      if (dz < S0 || dz > S1 || !AISLES.some((a) => Math.abs(a - dx) < 1.2)) return 0;
      return clamp((dz - S0) * STEP + STEP * 0.6, 0, ROWS * STEP);
    },
    spawn: { x: C.x, z: C.z + 27, heading: Math.PI },
    exit: { x: C.x, z: C.z + HD - 1 },
    lights,
    ambient: { sky: 0xdfe8ff, ground: 0x4a4a5a, power: 1 },
    boom: 5,
    game,
    seats,
    stand: { x: C.x + 4.6, z: C.z + 26.4 },
    keeper: { x: C.x + 6.5, z: C.z + 26.4 },
    noise: { x: C.x, z: C.z + 9.5 },
    sat,
    lobby: [
      { x: C.x - 4.6, z: C.z + 25.2, fx: C.x - 2, fz: C.z + 25.6 },
      { x: C.x - 2.8, z: C.z + 25.8, fx: C.x - 5, fz: C.z + 25 },
      { x: C.x + 4.4, z: C.z + 27.9, fx: C.x + 6, fz: C.z + 27 },
      { x: C.x - 12, z: C.z + 9.6, fx: C.x, fz: C.z },
      { x: C.x + 13.6, z: C.z + 9.7, fx: C.x, fz: C.z },
    ],
    onEvent: () => {},
    pulse(dt, time) {
      game.onEvent = (e) => room.onEvent(e);
      game.update(dt);
      shared.time.value = time;
      shared.up.value += (clamp((game.noise - 0.45) * 1.6, 0, 0.85) - shared.up.value) * Math.min(1, dt * 3);
      ribbon.offset.x = (time * 0.03) % 1;
      nets.forEach((n, i) => {
        const k = game.nets[i as 0 | 1];
        n.scale.set(1 + Math.sin(k * 14) * k * 0.3, 1 + Math.sin(k * 18) * k * 0.4, 1 + Math.cos(k * 14) * k * 0.2);
      });
      paint();
    },
  };
  return room;
}
