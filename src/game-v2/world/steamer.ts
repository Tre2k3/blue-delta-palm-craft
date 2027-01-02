import * as THREE from "three";
import { Batch } from "../gfx/batch";
import { tex } from "../gfx/tex";
import { MAT, std, type BuildCtx } from "./kit";

/**
 * A sternwheeler off the riverfront board: a pointed hull, three open decks with turned rails
 * and lamps strung along every edge, tall twin stacks and a red wheel. Bow along +X, the
 * waterline at y 0. `len` is the hull; the wheel hangs off the stern beyond it.
 */
export type Steamer = { body: Batch; lights: Batch; wheel: Batch; wheelAt: { x: number; y: number } };

/** A deck seen from above: square at the stern, drawn in to a rounded point at the bow. */
function plan(len: number, beam: number, nose: number) {
  const s = new THREE.Shape();
  const a = len / 2;
  const b = beam / 2;
  s.moveTo(-a, -b);
  s.lineTo(a - nose, -b);
  s.quadraticCurveTo(a - nose * 0.2, -b * 0.85, a, 0);
  s.quadraticCurveTo(a - nose * 0.2, b * 0.85, a - nose, b);
  s.lineTo(-a, b);
  s.closePath();
  return s;
}

function slab(len: number, beam: number, nose: number, h: number) {
  const g = new THREE.ExtrudeGeometry(plan(len, beam, nose), { depth: h, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Points along the open edge of a deck, about `gap` apart. */
function edge(len: number, beam: number, nose: number, gap: number) {
  const pts = plan(len, beam, nose).getSpacedPoints(Math.round((len * 2 + beam * 2) / gap));
  return pts.slice(0, -1);
}

export function steamer(ctx: BuildCtx, len: number): Steamer {
  const body = new Batch();
  const lights = new Batch();
  const wheel = new Batch();
  const white = std(0xf2efe6, 0.55);
  const red = std(0x9e2219, 0.5);
  const black = std(0x17171a, 0.6);
  const brass = MAT.gold();
  const plank = std(0x8a6a48, 0.8);
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.5), toneMapped: false });
  ctx.glow.basic(bulb, 0.75, 2.6);

  // A run of cabin doors and tall windows, warm inside.
  const cabin = (bright: boolean) =>
    tex(256, 128, (g, w, h) => {
      g.fillStyle = bright ? "#000000" : "#efebe0";
      g.fillRect(0, 0, w, h);
      if (!bright) {
        g.fillStyle = "rgba(90,80,60,0.18)";
        for (let y = 6; y < h; y += 9) g.fillRect(0, y, w, 1.5);
      }
      for (let i = 0; i < 4; i++) {
        const x = i * 64 + 14;
        const door = i === 2;
        const y = door ? 24 : 30;
        const wh = door ? 98 : 62;
        if (!bright) {
          g.fillStyle = door ? "#8e2a1e" : "#ffffff";
          g.fillRect(x - 5, y - 6, 46, wh + 11);
        }
        const gr = g.createLinearGradient(0, y, 0, y + wh);
        gr.addColorStop(0, bright ? "#ffd48a" : "#e9b868");
        gr.addColorStop(1, bright ? "#a86a28" : "#7a4a20");
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x, y + (door ? 50 : wh));
        g.lineTo(x, y + 12);
        g.quadraticCurveTo(x + 18, y - 8, x + 36, y + 12);
        g.lineTo(x + 36, y + (door ? 50 : wh));
        g.fill();
        g.fillStyle = bright ? "#000000" : "#f7f4ea";
        g.fillRect(x + 16.5, y, 3, door ? 50 : wh);
        g.fillRect(x, y + 28, 36, 3);
      }
    });
  const walls = new THREE.MeshStandardMaterial({ map: cabin(false), emissiveMap: cabin(true), emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.6 });
  ctx.glow.emissive(walls, 0.35, 1.5);

  // Hull: black below, white above, a red rubbing strake.
  const H = 10;
  body.add(slab(len, H, 8, 1), black, 0, -0.55, 0);
  body.add(slab(len + 0.1, H + 0.1, 8, 0.95), white, 0, 0.45, 0);
  body.add(slab(len + 0.4, H + 0.4, 8, 0.16), red, 0, 1.3, 0);

  const decks = [
    { y: 1.46, len, beam: H + 0.2, nose: 8, x: 0, cab: len * 0.74, cabW: 6.6, cx: -len * 0.06 },
    { y: 4.5, len: len * 0.9, beam: H, nose: 6, x: -len * 0.04, cab: len * 0.62, cabW: 6, cx: -len * 0.08 },
    { y: 7.4, len: len * 0.74, beam: H - 1, nose: 5, x: -len * 0.07, cab: len * 0.34, cabW: 4.8, cx: -len * 0.06 },
  ];
  const roof = { y: 10.1, len: len * 0.44, beam: 6.8, nose: 3, x: -len * 0.06 };
  decks.forEach((d, i) => {
    const up = decks[i + 1] ?? roof;
    const tall = up.y - d.y;
    body.add(slab(d.len, d.beam, d.nose, 0.08), plank, d.x, d.y, 0);
    if (i) {
      body.add(slab(d.len + 0.24, d.beam + 0.24, d.nose, 0.26), white, d.x, d.y - 0.27, 0);
      body.add(slab(d.len + 0.3, d.beam + 0.3, d.nose, 0.07), red, d.x, d.y - 0.09, 0);
    }
    // The cabin, its windows counted out in whole bays.
    const bays = Math.max(1, Math.round(d.cab / 7));
    for (const s of [-1, 1]) body.wall(d.cab, tall - 0.2, d.cx, d.y + tall / 2, (s * d.cabW) / 2, walls, s > 0 ? 0 : Math.PI, bays, 1);
    for (const s of [-1, 1]) body.wall(d.cabW, tall - 0.2, d.cx + (s * d.cab) / 2, d.y + tall / 2, 0, walls, (s * Math.PI) / 2, 1, 1);
    // Rail, its posts, and a lamp over each post under the deck above.
    const pts = edge(d.len - 0.3, d.beam - 0.3, d.nose, 1.15);
    pts.forEach((p, k) => {
      const q = pts[(k + 1) % pts.length]!;
      const dx = q.x - p.x;
      const dz = -(q.y - p.y);
      const run = Math.hypot(dx, dz);
      const yaw = Math.atan2(-dz, dx);
      const mx = d.x + (p.x + q.x) / 2;
      const mz = -(p.y + q.y) / 2;
      body.box(run, 0.07, 0.07, mx, d.y + 1.02, mz, white, yaw);
      body.box(run, 0.04, 0.04, mx, d.y + 0.3, mz, white, yaw);
      for (let n = 0; n < 4; n++) body.box(0.035, 0.7, 0.035, d.x + p.x + (dx * n) / 4, d.y + 0.65, -p.y + (dz * n) / 4, white);
    });
    const under = edge(up.len - 0.5, up.beam - 0.5, up.nose, 2.4);
    for (const p of under) {
      body.cyl(0.055, 0.055, tall, up.x + p.x, d.y + tall / 2, -p.y, white, 6);
      // Gingerbread: a little bracket either side of the post head.
      body.box(0.7, 0.1, 0.05, up.x + p.x, up.y - 0.42, -p.y, white);
    }
    for (const p of edge(up.len + 0.3, up.beam + 0.3, up.nose, 0.8)) lights.add(new THREE.OctahedronGeometry(0.085, 0), bulb, up.x + p.x, up.y - 0.34, -p.y);
  });
  body.add(slab(roof.len + 0.3, roof.beam + 0.3, roof.nose, 0.28), white, roof.x, roof.y - 0.2, 0);
  body.add(slab(roof.len + 0.36, roof.beam + 0.36, roof.nose, 0.07), red, roof.x, roof.y + 0.06, 0);

  // Pilot house: glass all round, a curled roof, a gold ball on top.
  const px = roof.x + roof.len * 0.24;
  body.box(3.6, 0.9, 3.4, px, roof.y + 0.55, 0, white);
  body.box(3.4, 1.05, 3.2, px, roof.y + 1.5, 0, MAT.glassDark());
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) body.box(0.12, 1.1, 0.12, px + sx * 1.72, roof.y + 1.5, sz * 1.62, white);
  body.add(new THREE.ConeGeometry(3, 0.7, 4, 1), red, px, roof.y + 2.4, 0, Math.PI / 4);
  body.add(new THREE.SphereGeometry(0.2, 10, 8), brass, px, roof.y + 2.9, 0);

  // Stacks with crowned tops and a brace between them.
  const sx = px + 4.6;
  for (const s of [-1, 1]) {
    body.cyl(0.48, 0.54, 11.5, sx, decks[1]!.y + 5.6, s * 2, black, 16);
    body.cyl(0.6, 0.6, 0.22, sx, decks[1]!.y + 9.6, s * 2, brass, 16);
    body.add(new THREE.CylinderGeometry(0.92, 0.5, 0.9, 16, 1, true), black, sx, decks[1]!.y + 11.7, s * 2);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      body.add(new THREE.ConeGeometry(0.17, 0.5, 4), brass, sx + Math.cos(a) * 0.88, decks[1]!.y + 12.35, s * 2 + Math.sin(a) * 0.88);
    }
  }
  body.box(0.1, 0.1, 4, sx, decks[1]!.y + 8.8, 0, black);
  // Jackstaff at the bow, a swinging stage slung from it.
  body.cyl(0.05, 0.07, 6.5, len / 2 - 2.4, 4.7, 0, white, 6);
  body.add(new THREE.SphereGeometry(0.13, 8, 6), brass, len / 2 - 2.4, 8, 0);

  // The wheel: hubs, two rims a side, spokes and red buckets; its frame reaching back to hold it.
  const R = 3.1;
  const wide = 7.6;
  const N = 14;
  for (const z of [-wide / 2, 0, wide / 2]) {
    wheel.add(new THREE.TorusGeometry(R, 0.09, 5, 32), red, 0, 0, z);
    wheel.add(new THREE.TorusGeometry(R * 0.66, 0.07, 5, 26), red, 0, 0, z);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      wheel.add(new THREE.BoxGeometry(R, 0.1, 0.1), white, (Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, z, 0, 0, a);
    }
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    wheel.add(new THREE.BoxGeometry(0.62, 0.09, wide), red, Math.cos(a) * (R - 0.1), Math.sin(a) * (R - 0.1), 0, 0, 0, a);
  }
  wheel.add(new THREE.CylinderGeometry(0.24, 0.24, wide + 0.8, 10), black, 0, 0, 0, 0, Math.PI / 2);
  const wx = -len / 2 - R + 0.1;
  const wy = 2.1;
  for (const s of [-1, 1]) body.box(R + 1.8, 0.45, 0.3, wx + R / 2 + 0.5, wy, s * (wide / 2 + 0.4), white);
  return { body, lights, wheel, wheelAt: { x: wx, y: wy } };
}
