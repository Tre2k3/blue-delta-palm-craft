import { rand, text } from "../ui/mini";

/** The picture the consoles put out. */
export const SW = 640;
export const SH = 360;

/** A controller: which way the stick is (`y` up), whether the button went down this moment, and whether it is held. */
export type Stick = { x: number; y: number; hit: boolean; held: boolean };
/** One game on a console. A stick that is null is somebody the console plays itself. */
export type Big = {
  over: boolean;
  /** Which player won, once it is over. */
  won: 0 | 1;
  score: [string, string];
  update(dt: number, sticks: readonly [Stick | null, Stick | null]): void;
  draw(g: CanvasRenderingContext2D): void;
};
/** `move` and `button` are what the stick and the button do, in a word or two. */
export type Title = { id: string; name: string; about: string; how: string; move: string; button: string; color: string; make(): Big };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const LIME = "#39ff14";
const PINK = "#ff5ad1";
const calm = (): Stick => ({ x: 0, y: 0, hit: false, held: false });

// ---------------------------------------------------------------- Paddle Kings

function paddles(): Big {
  const pts = [0, 0];
  const y = [SH / 2, SH / 2];
  const aim = [0, 0];
  const ball = { x: SW / 2, y: SH / 2, vx: 0, vy: 0 };
  const trail: { x: number; y: number }[] = [];
  let wait = 1;
  let rally = 0;
  let to = Math.random() < 0.5 ? -1 : 1;
  const HALF = 34;
  const serve = () => {
    const a = rand(-0.5, 0.5);
    Object.assign(ball, { x: SW / 2, y: rand(110, 250), vx: Math.cos(a) * 270 * to, vy: Math.sin(a) * 270 });
    rally = 0;
  };
  const m: Big = {
    over: false,
    won: 0,
    score: ["0", "0"],
    update(dt, sticks) {
      if (m.over) return;
      for (const i of [0, 1] as const) {
        const s = sticks[i];
        let v: number;
        if (s) v = -s.y * 380;
        else {
          // It reads where the ball will cross, a touch wrong, and only moves once the ball is coming.
          const coming = i ? ball.vx > 0 : ball.vx < 0;
          let want = SH / 2;
          if (coming) {
            const t = Math.abs(((i ? SW - 34 : 34) - ball.x) / (ball.vx || 1));
            want = ball.y + ball.vy * t;
            const span = SH - 60;
            let q = (((want - 44) % (span * 2)) + span * 2) % (span * 2);
            if (q > span) q = span * 2 - q;
            want = 44 + q + aim[i]!;
          }
          v = clamp((want - y[i]!) * 7, -250, 250);
        }
        y[i] = clamp(y[i]! + v * dt, 44 + HALF, SH - 16 - HALF);
      }
      if (wait > 0) {
        wait -= dt;
        if (wait <= 0) serve();
        return;
      }
      trail.unshift({ x: ball.x, y: ball.y });
      trail.length = Math.min(trail.length, 9);
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.y < 44 || ball.y > SH - 16) {
        ball.vy *= -1;
        ball.y = clamp(ball.y, 44, SH - 16);
      }
      for (const i of [0, 1] as const) {
        const px = i ? SW - 34 : 34;
        const toward = i ? ball.vx > 0 : ball.vx < 0;
        if (!toward || Math.abs(ball.x - px) > 12 || Math.abs(ball.y - y[i]!) > HALF + 8) continue;
        rally++;
        const speed = Math.min(620, 285 + rally * 22);
        const a = ((ball.y - y[i]!) / HALF) * 0.95;
        ball.vx = Math.cos(a) * speed * (i ? -1 : 1);
        ball.vy = Math.sin(a) * speed;
        ball.x = px + (i ? -13 : 13);
        aim[1 - i] = rand(-1, 1) * (16 + rally * 3.5);
      }
      if (ball.x < -12 || ball.x > SW + 12) {
        const w = ball.x < 0 ? 1 : 0;
        pts[w]!++;
        to = w ? 1 : -1;
        m.score = [String(pts[0]), String(pts[1])];
        trail.length = 0;
        ball.x = SW / 2;
        ball.vx = ball.vy = 0;
        wait = 0.9;
        if (pts[w]! >= 5) {
          m.over = true;
          m.won = w;
        }
      }
    },
    draw(g) {
      g.fillStyle = "#05070d";
      g.fillRect(0, 0, SW, SH);
      g.strokeStyle = "rgba(255,255,255,0.16)";
      g.lineWidth = 2;
      g.strokeRect(8, 36, SW - 16, SH - 44);
      g.fillStyle = "rgba(255,255,255,0.3)";
      for (let q = 46; q < SH - 20; q += 24) g.fillRect(SW / 2 - 2, q, 4, 12);
      text(g, String(pts[0]), SW / 2 - 70, 92, 62, "rgba(57,255,20,0.55)");
      text(g, String(pts[1]), SW / 2 + 70, 92, 62, "rgba(255,90,209,0.55)");
      trail.forEach((p, i) => {
        g.fillStyle = `rgba(255,255,255,${0.3 - i * 0.03})`;
        g.fillRect(p.x - 5, p.y - 5, 10, 10);
      });
      g.fillStyle = "#fff";
      if (wait <= 0 || Math.floor(wait * 8) % 2) g.fillRect(ball.x - 7, ball.y - 7, 14, 14);
      [LIME, PINK].forEach((c, i) => {
        g.fillStyle = c;
        g.fillRect((i ? SW - 34 : 34) - 6, y[i]! - HALF, 12, HALF * 2);
      });
      if (rally > 5) text(g, `RALLY ${rally}`, SW / 2, 22, 16, "#ffd23a");
    },
  };
  return m;
}

// ---------------------------------------------------------------- Bluff City Brawl

function brawl(): Big {
  type F = { x: number; y: number; vx: number; vy: number; hp: number; face: 1 | -1; act: "" | "jab" | "kick" | "hurt" | "down"; t: number; low: boolean; hit: boolean; wins: number; mood: number; move: number; plan: number };
  const make = (x: number, face: 1 | -1): F => ({ x, y: 0, vx: 0, vy: 0, hp: 100, face, act: "", t: 0, low: false, hit: false, wins: 0, mood: 0, move: 0, plan: 0 });
  const f = [make(200, 1), make(440, -1)] as [F, F];
  let clock = 45;
  let pause = 1.5;
  let news = "ROUND 1";
  let round = 1;
  let shake = 0;
  let time = 0;
  const sparks: { x: number; y: number; t: number; big: boolean }[] = [];
  /** The console's own fighter: closes in, swings when it can reach, guards some of what it sees coming. */
  const brain = (i: 0 | 1, dt: number): Stick => {
    const me = f[i];
    const him = f[1 - i]!;
    const s = calm();
    const gap = Math.abs(him.x - me.x);
    me.mood -= dt;
    if (me.mood <= 0) {
      me.mood = rand(0.16, 0.42);
      me.plan = Math.random();
      me.move = gap > 74 ? 1 : me.plan < 0.32 ? -1 : 0.2;
    }
    s.x = me.move * Math.sign(him.x - me.x);
    if ((him.act === "jab" || him.act === "kick") && !him.hit && gap < 96 && me.plan < 0.45) return { ...s, x: 0, y: -1 };
    if (gap < 78 && me.plan > 0.5 && me.act === "" && Math.random() < dt * 5) s.hit = true;
    if (gap < 150 && me.plan > 0.9 && Math.random() < dt * 3) s.y = 1;
    return s;
  };
  const m: Big = {
    over: false,
    won: 0,
    score: ["0", "0"],
    update(dt, sticks) {
      if (m.over) return;
      time += dt;
      shake = Math.max(0, shake - dt * 4);
      for (const q of sparks) q.t -= dt;
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i]!.t <= 0) sparks.splice(i, 1);
      const live = pause <= 0;
      if (!live) {
        pause -= dt;
        if (pause <= 0) {
          if (f.some((q) => q.wins >= 2)) {
            m.over = true;
            m.won = f[0].wins >= 2 ? 0 : 1;
            return;
          }
          if (f.some((q) => q.hp <= 0) || clock <= 0) {
            round++;
            clock = 45;
            f.forEach((q, i) => Object.assign(q, make(i ? 440 : 200, i ? -1 : 1), { wins: q.wins }));
            news = f[0].wins && f[1].wins ? "LAST ROUND" : `ROUND ${round}`;
            pause = 1.4;
          } else news = "";
        }
      } else clock = Math.max(0, clock - dt);
      for (const i of [0, 1] as const) {
        const me = f[i];
        const him = f[1 - i]!;
        const s = !live ? calm() : (sticks[i] ?? brain(i, dt));
        const air = me.y > 0 || me.vy > 0;
        if (me.act && me.act !== "down") {
          me.t -= dt;
          if (me.t <= 0) me.act = "";
        }
        me.low = !air && !me.act && s.y < -0.4;
        if (me.act !== "down" && !me.act) {
          if (!air) me.face = him.x > me.x ? 1 : -1;
          if (!air) me.vx = me.low ? 0 : s.x * 190;
          if (!air && s.y > 0.5) me.vy = 540;
          if (s.hit) {
            me.act = air || Math.abs(s.x) > 0.5 ? "kick" : "jab";
            me.t = me.act === "kick" ? 0.42 : 0.26;
            me.hit = false;
            me.low = false;
          }
        } else if (!air) me.vx *= 1 - Math.min(1, dt * 9);
        me.vy -= 1500 * dt;
        me.y += me.vy * dt;
        if (me.y <= 0) me.y = me.vy = 0;
        me.x = clamp(me.x + me.vx * dt, 36, SW - 36);
        const kick = me.act === "kick";
        if ((me.act === "jab" || kick) && !me.hit && me.t < (kick ? 0.28 : 0.17)) {
          const reach = kick ? 84 : 66;
          const dx = (him.x - me.x) * me.face;
          if (dx > -8 && dx < reach && Math.abs(him.y - me.y) < 70 && him.act !== "down") {
            me.hit = true;
            const held = him.low;
            const hurt = (kick ? 11 : 7) * (held ? 0.2 : 1);
            him.hp = Math.max(0, him.hp - hurt);
            him.vx = me.face * (held ? 90 : kick ? 330 : 170);
            sparks.push({ x: him.x - me.face * 14, y: him.y + 74, t: 0.22, big: kick && !held });
            if (!held) {
              him.act = "hurt";
              him.t = kick ? 0.34 : 0.2;
              shake = kick ? 1 : 0.4;
            }
          }
        }
      }
      // They cannot stand in one place.
      const d = f[1].x - f[0].x;
      if (Math.abs(d) < 44 && Math.abs(f[0].y - f[1].y) < 60) {
        const push = ((44 - Math.abs(d)) / 2) * (d < 0 ? -1 : 1);
        f[0].x = clamp(f[0].x - push, 36, SW - 36);
        f[1].x = clamp(f[1].x + push, 36, SW - 36);
      }
      if (live && (clock <= 0 || f.some((q) => q.hp <= 0))) {
        const w: number = f[0].hp === f[1].hp ? -1 : f[0].hp > f[1].hp ? 0 : 1;
        if (w >= 0) {
          f[w]!.wins++;
          if (f[1 - w]!.hp <= 0) f[1 - w]!.act = "down";
          news = f[w as 0 | 1].hp === 100 ? "FLAWLESS" : clock <= 0 ? "TIME" : "DOWN HE GOES";
        } else news = "DRAW";
        m.score = [String(f[0].wins), String(f[1].wins)];
        pause = 2;
      }
    },
    draw(g) {
      g.save();
      if (shake > 0) g.translate(rand(-5, 5) * shake, rand(-4, 4) * shake);
      const sky = g.createLinearGradient(0, 0, 0, 280);
      sky.addColorStop(0, "#120a34");
      sky.addColorStop(1, "#d8485a");
      g.fillStyle = sky;
      g.fillRect(-10, -10, SW + 20, SH + 20);
      g.fillStyle = "#ffd98a";
      g.beginPath();
      g.arc(470, 190, 44, 0, 7);
      g.fill();
      g.strokeStyle = "#22123a";
      g.lineWidth = 8;
      for (const x of [140, 300]) {
        g.beginPath();
        g.arc(x, 266, 80, Math.PI, 0);
        g.stroke();
      }
      g.fillStyle = "#22123a";
      g.fillRect(-10, 244, SW + 20, 8);
      g.beginPath();
      g.moveTo(500, 268);
      g.lineTo(560, 168);
      g.lineTo(620, 268);
      g.fill();
      g.fillStyle = "#3a2418";
      g.fillRect(-10, 266, SW + 20, 110);
      g.fillStyle = "#5a3a24";
      for (let i = 0; i < 9; i++) g.fillRect(-10, 268 + i * 11, SW + 20, 8);
      f.forEach((q, i) => fighter(g, q, i, time));
      for (const q of sparks) {
        g.fillStyle = q.big ? "#ffd23a" : "#fff";
        g.beginPath();
        for (let k = 0; k < 16; k++) {
          const r = (q.big ? 34 : 20) * (k % 2 ? 0.4 : 1) * (0.5 + q.t * 3);
          g.lineTo(q.x + Math.cos((k / 16) * 6.283) * r, 322 - q.y + Math.sin((k / 16) * 6.283) * r);
        }
        g.fill();
      }
      g.restore();
      for (const i of [0, 1] as const) {
        const x = i ? SW - 270 : 20;
        g.fillStyle = "#000a";
        g.fillRect(x - 3, 13, 256, 24);
        g.fillStyle = "#6a1420";
        g.fillRect(x, 16, 250, 18);
        g.fillStyle = f[i].hp < 30 ? "#ff8a3a" : i ? PINK : LIME;
        const w = f[i].hp * 2.5;
        g.fillRect(i ? x : x + 250 - w, 16, w, 18);
        text(g, i ? "BIG RIVER" : "BENJI", i ? SW - 20 : 20, 50, 15, "#fff", i ? "right" : "left");
        for (let k = 0; k < f[i].wins; k++) text(g, "★", i ? SW - 262 + k * 22 : 262 - k * 22, 50, 18, "#ffd23a");
      }
      text(g, String(Math.ceil(clock)), SW / 2, 26, 28, "#fff");
      if (news) text(g, news, SW / 2, 150, 48, "#ffd23a");
    },
  };
  return m;
}

function fighter(g: CanvasRenderingContext2D, q: { x: number; y: number; vx: number; face: number; act: string; t: number; low: boolean }, i: number, time: number) {
  const skin = i ? "#a8714a" : "#6a4028";
  const shirt = i ? "#c0267a" : "#1f8a34";
  const pants = i ? "#e8e2d2" : "#1c2230";
  g.save();
  g.translate(q.x, 322 - q.y);
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.ellipse(0, q.y, 34, 7, 0, 0, 7);
  g.fill();
  g.scale(q.face, 1);
  if (q.act === "down") {
    g.translate(-46, -10);
    g.rotate(Math.PI / 2 - 0.02);
  } else if (q.act === "hurt") g.rotate(-0.2);
  const walk = Math.abs(q.vx) > 30 && q.y === 0 ? Math.sin(time * 13) * 15 : 0;
  const sit = q.low ? 22 : 0;
  const bob = Math.sin(time * 6 + i * 2) * 1.6;
  const limb = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  const hip = -50 + sit;
  const neck = -96 + sit + bob;
  const kick = q.act === "kick" && q.t < 0.32;
  limb(-3, hip, -12 - walk / 2, hip / 2 - 2, -14 - walk, -4, 13, pants);
  if (kick) limb(4, hip, 30, hip - 14, 72, hip - 22, 13, pants);
  else limb(4, hip, 15 + walk / 2, hip / 2 - 2, 13 + walk, -4, 13, pants);
  g.fillStyle = "#fff";
  g.fillRect(-22 - walk, -7, 17, 8);
  if (kick) g.fillRect(68, hip - 32, 10, 18);
  else g.fillRect(6 + walk, -7, 17, 8);
  g.fillStyle = shirt;
  g.beginPath();
  g.roundRect(-16, neck, 32, hip - neck + 8, 8);
  g.fill();
  const jab = q.act === "jab" && q.t < 0.2;
  if (q.low) limb(8, neck + 12, 24, neck + 16, 22, neck - 14, 11, skin);
  else if (jab) limb(8, neck + 12, 32, neck + 8, 58, neck + 6, 11, skin);
  else limb(8, neck + 12, 22, neck + 28, 32, neck + 8 + bob, 11, skin);
  limb(-8, neck + 12, 2, neck + 32, 18, neck + 14 - bob, 11, skin);
  g.fillStyle = skin;
  g.beginPath();
  g.arc(4, neck - 13, 14, 0, 7);
  g.fill();
  if (i) {
    g.fillStyle = "#1a1210";
    g.beginPath();
    g.arc(1, neck - 18, 15, Math.PI * 0.92, Math.PI * 1.95);
    g.fill();
  } else {
    g.fillStyle = "#14611f";
    g.beginPath();
    g.arc(4, neck - 16, 15, Math.PI, 0);
    g.fill();
    g.fillRect(4, neck - 18, 25, 5);
  }
  g.fillStyle = "#fff";
  g.fillRect(9, neck - 14, 5, 4);
  g.restore();
}

// ---------------------------------------------------------------- Riverside 3000

function racer(): Big {
  const SEG = 200;
  const LAPS = 2;
  // The road, a bend at a time: how long, how hard, how much of a hill.
  const road: { c: number; y: number }[] = [];
  let h = 0;
  for (const [n, c, up] of [[60, 0, 0], [50, 2.4, 14], [40, -1.2, -10], [50, -3.4, 0], [36, 0, 22], [56, 3, -20], [40, 1.2, 4], [50, -2.4, -10], [38, 0, 0]] as const)
    for (let i = 0; i < n; i++) {
      const e = Math.sin((i / n) * Math.PI);
      h += (up / n) * 22 * e;
      road.push({ c: c * e, y: h });
    }
  // Bring the end back to the height it began at, so a lap joins up.
  const end = h;
  road.forEach((r, i) => (r.y -= (end * i) / road.length));
  const LEN = road.length * SEG;
  type Car = { z: number; x: number; v: number; color: string; who: number; top: number; spin: number; done: number };
  const cars: Car[] = [LIME, PINK, "#ffd23a", "#2a8cff", "#ff7a2a", "#b48cff"].map((color, i) => ({ z: 300 + (5 - i) * 260, x: i % 2 ? 0.42 : -0.42, v: 0, color, who: i, top: 5900 - Math.abs(i - 2) * 90, spin: 0, done: 0 }));
  let count = 3;
  let t = 0;
  let split = false;
  const segAt = (z: number) => road[Math.floor((((z % LEN) + LEN) % LEN) / SEG)]!;
  const place = (c: Car) => 1 + cars.filter((o) => o !== c && (o.done && c.done ? o.done < c.done : o.z > c.z)).length;
  const ends = ["", "1ST", "2ND", "3RD", "4TH", "5TH", "6TH"];
  const m: Big = {
    over: false,
    won: 0,
    score: ["", ""],
    update(dt, sticks) {
      if (m.over) return;
      split = !!sticks[1];
      if (count > 0) {
        count -= dt;
        return;
      }
      t += dt;
      for (const c of cars) {
        const seg = segAt(c.z);
        const s = c.who < 2 ? sticks[c.who as 0 | 1] : null;
        const share = c.v / 6200;
        if (s && !c.done) {
          const gas = s.y < -0.3 ? -1 : s.held || s.y > 0.2 ? 1 : 0;
          c.v += (gas > 0 ? 3300 * (1 - share * 0.55) : gas < 0 ? -7000 : -1500) * dt;
          c.x += s.x * dt * 2.3 * Math.min(1, share * 2);
          c.x -= seg.c * share * share * dt * 0.62;
          if (Math.abs(c.x) > 1 && c.v > 2300) c.v -= 6500 * dt;
          c.v = clamp(c.v, 0, 6250);
        } else {
          const near = cars.find((o) => o !== c && o.z > c.z && o.z - c.z < 700 && Math.abs(o.x - c.x) < 0.4);
          const line = near ? (near.x > 0 ? near.x - 0.65 : near.x + 0.65) : clamp(seg.c * 0.16, -0.5, 0.5) + Math.sin(t * 0.5 + c.who * 2) * 0.22;
          c.x += clamp(line - c.x, -0.9 * dt, 0.9 * dt);
          // Behind a player they press on; out in front they let him come.
          const lead = c.z - cars[0]!.z;
          const top = c.top * (1 - Math.abs(seg.c) * 0.022) * (lead > 5000 ? 0.93 : lead < -5000 ? 1.05 : 1);
          c.v += clamp(top - c.v, -4000 * dt, 2900 * dt);
        }
        c.x = clamp(c.x, -1.9, 1.9);
        c.z += c.v * dt;
        for (const o of cars)
          if (o !== c && Math.abs(o.z - c.z) < 170 && Math.abs(o.x - c.x) < 0.36 && c.v > o.v && o.z >= c.z) {
            c.v = o.v * 0.82;
            c.x += c.x > o.x ? 0.06 : -0.06;
          }
        if (!c.done && c.z >= LEN * LAPS) c.done = t;
      }
      m.score = [ends[place(cars[0]!)]!, ends[place(cars[1]!)]!];
      if (cars[0]!.done && (cars[1]!.done || !split || t > cars[0]!.done + 14)) {
        m.over = true;
        m.won = split ? (place(cars[0]!) < place(cars[1]!) ? 0 : 1) : place(cars[0]!) === 1 ? 0 : 1;
      } else if (split && cars[1]!.done && t > cars[1]!.done + 14) {
        m.over = true;
        m.won = 1;
      }
    },
    draw(g) {
      if (split) {
        view(g, cars[0]!, 0, SH / 2 - 1);
        view(g, cars[1]!, SH / 2 + 1, SH / 2 - 1);
      } else view(g, cars[0]!, 0, SH);
      if (count > 0) text(g, count > 2.7 ? "" : String(Math.ceil(count)), SW / 2, SH / 2 - 20, 90, "#ffd23a");
      else if (t < 0.9) text(g, "GO!", SW / 2, SH / 2 - 20, 90, LIME);
    },
  };
  function view(g: CanvasRenderingContext2D, me: Car, top: number, high: number) {
    g.save();
    g.beginPath();
    g.rect(0, top, SW, high);
    g.clip();
    const sky = g.createLinearGradient(0, top, 0, top + high * 0.6);
    sky.addColorStop(0, "#0a0a3a");
    sky.addColorStop(0.7, "#c0408a");
    sky.addColorStop(1, "#ffb05a");
    g.fillStyle = sky;
    g.fillRect(0, top, SW, high);
    const horizon = top + high * 0.47;
    const drift = me.z * 0.004 * 0.2;
    g.fillStyle = "#ffe08a";
    g.beginPath();
    g.arc(SW * 0.62, horizon - high * 0.07, high * 0.13, 0, 7);
    g.fill();
    g.fillStyle = "#2a1450";
    for (let i = 0; i < 18; i++) {
      const X = ((((i * 47 - drift) % 760) + 760) % 760) - 60;
      const b = high * (0.05 + ((i * 29) % 13) / 90);
      if (i % 6 === 3) {
        g.beginPath();
        g.moveTo(X - 26, horizon);
        g.lineTo(X + 8, horizon - high * 0.2);
        g.lineTo(X + 42, horizon);
        g.fill();
      } else g.fillRect(X, horizon - b, 36, b + 2);
    }
    const base = Math.floor(me.z / SEG);
    const part = (me.z % SEG) / SEG;
    const camY = segAt(me.z).y + 950;
    const D = 0.84;
    const N = 90;
    let x = 0;
    let dx = -segAt(me.z).c * part;
    let clipY = top + high;
    type P = { sx: number; sy: number; w: number; clip: number };
    const pts: P[] = [];
    for (let n = 0; n <= N; n++) {
      const seg = road[(base + n) % road.length]!;
      const z = Math.max(60, (n - part) * SEG + 520);
      const k = D / z;
      pts.push({ sx: SW / 2 + k * (x - me.x * 1700) * (SW / 2), sy: horizon + (k * (camY - seg.y) * high) / 2, w: k * 1700 * (SW / 2), clip: clipY });
      x += dx;
      dx += seg.c;
      if (!n) continue;
      const a = pts[n - 1]!;
      const b = pts[n]!;
      b.clip = clipY;
      if (b.sy >= clipY || b.sy >= a.sy) continue;
      const odd = Math.floor((base + n) / 3) % 2;
      const quad = (c: string, x0: number, w0: number, x1: number, w1: number) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x0 - w0, a.sy);
        g.lineTo(x0 + w0, a.sy);
        g.lineTo(x1 + w1, b.sy);
        g.lineTo(x1 - w1, b.sy);
        g.fill();
      };
      g.fillStyle = odd ? "#1c5a34" : "#237040";
      g.fillRect(0, b.sy, SW, a.sy - b.sy + 1);
      quad(odd ? "#f4f1ea" : "#d8322a", a.sx, a.w * 1.13, b.sx, b.w * 1.13);
      const start = (base + n) % road.length < 3;
      quad(start ? ((base + n) % 2 ? "#fff" : "#111") : odd ? "#3a3a46" : "#40404e", a.sx, a.w, b.sx, b.w);
      if (odd) for (const s of [-1, 1]) quad("#f0e6b0", a.sx + s * a.w * 0.33, a.w * 0.014, b.sx + s * b.w * 0.33, b.w * 0.014);
      clipY = b.sy;
    }
    // Lamps and rivals, far to near.
    for (let n = N; n > 1; n--) {
      const p = pts[n]!;
      const id = (base + n) % road.length;
      if (id % 8 === 0)
        for (const s of [-1, 1]) {
          const X = p.sx + s * p.w * 1.45;
          const b = p.w * 0.95;
          if (p.sy > p.clip + 3) continue;
          g.fillStyle = "#141420";
          g.fillRect(X - p.w * 0.015, p.sy - b, p.w * 0.03, b);
          g.fillStyle = id % 16 ? LIME : PINK;
          g.fillRect(X - (s > 0 ? p.w * 0.16 : 0), p.sy - b, p.w * 0.16, p.w * 0.04);
        }
      for (const c of cars) {
        if (c === me) continue;
        const gap = c.z - me.z;
        if (Math.floor((gap + part * SEG) / SEG) !== n || p.sy > p.clip + 6) continue;
        ride(g, p.sx + c.x * p.w, p.sy, p.w * 0.36, c.color, 0);
      }
    }
    ride(g, SW / 2 + Math.sin(t * 40) * (Math.abs(me.x) > 1 && me.v > 500 ? 2 : 0), top + high * 0.97, high * 0.44, me.color, clamp(segAt(me.z).c / 4, -1, 1));
    text(g, `${ends[place(me)]}`, 18, top + 24, 30, "#ffd23a", "left");
    text(g, `LAP ${clamp(Math.floor(me.z / LEN) + 1, 1, LAPS)}/${LAPS}`, SW - 16, top + 18, 18, "#fff", "right");
    text(g, `${Math.round(me.v / 36)} MPH`, SW - 16, top + 40, 18, me.color, "right");
    if (me.done) text(g, "FINISH", SW / 2, top + high * 0.3, 50, "#ffd23a");
    g.restore();
  }
  return m;
}

function ride(g: CanvasRenderingContext2D, x: number, y: number, w: number, color: string, lean: number) {
  if (w < 3) return;
  const h = w * 0.44;
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -lean * 0.12, 1, 0, 0);
  g.fillStyle = "rgba(0,0,0,0.4)";
  g.fillRect(-w * 0.55, -h * 0.1, w * 1.1, h * 0.16);
  g.fillStyle = "#101014";
  g.fillRect(-w * 0.48, -h * 0.34, w * 0.2, h * 0.36);
  g.fillRect(w * 0.28, -h * 0.34, w * 0.2, h * 0.36);
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(-w / 2, -h * 0.76, w, h * 0.54, w * 0.06);
  g.fill();
  g.beginPath();
  g.moveTo(-w * 0.36, -h * 0.74);
  g.lineTo(-w * 0.26, -h * 1.12);
  g.lineTo(w * 0.26, -h * 1.12);
  g.lineTo(w * 0.36, -h * 0.74);
  g.fill();
  g.fillStyle = "#0a1020";
  g.beginPath();
  g.moveTo(-w * 0.29, -h * 0.78);
  g.lineTo(-w * 0.22, -h * 1.05);
  g.lineTo(w * 0.22, -h * 1.05);
  g.lineTo(w * 0.29, -h * 0.78);
  g.fill();
  g.fillStyle = "#ff3a3a";
  g.fillRect(-w * 0.45, -h * 0.64, w * 0.2, h * 0.13);
  g.fillRect(w * 0.25, -h * 0.64, w * 0.2, h * 0.13);
  g.fillStyle = "#f4f1ea";
  g.fillRect(-w * 0.12, -h * 0.5, w * 0.24, h * 0.13);
  g.restore();
}

// ---------------------------------------------------------------- Neon Riders

function riders(): Big {
  const C = 10;
  const NX = SW / C;
  const NY = 32;
  const OY = 40;
  type R = { x: number; y: number; dx: number; dy: number; nx: number; ny: number; wins: number; boost: number; alive: boolean };
  let grid = new Uint8Array(NX * NY);
  const rs: [R, R] = [0, 1].map((i) => ({ x: i ? 50 : 13, y: 16, dx: i ? -1 : 1, dy: 0, nx: 0, ny: 0, wins: 0, boost: 1, alive: true })) as [R, R];
  let acc = 0;
  let pause = 1.2;
  let news = "READY";
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= NX || y >= NY ? 1 : grid[y * NX + x]!);
  const lay = () => {
    grid = new Uint8Array(NX * NY);
    rs.forEach((r, i) => Object.assign(r, { x: i ? 50 : 13, y: 6 + Math.floor(Math.random() * 20), dx: i ? -1 : 1, dy: 0, nx: 0, ny: 0, boost: 1, alive: true }));
  };
  /** How much room there is that way: a short flood, so it does not steer itself into a pocket. */
  const room = (x: number, y: number) => {
    if (at(x, y)) return -1;
    const seen = new Set([y * NX + x]);
    const q = [[x, y]];
    while (q.length && seen.size < 260) {
      const [a, b] = q.shift()!;
      for (const [c, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = a! + c!;
        const Y = b! + d!;
        if (at(X, Y) || seen.has(Y * NX + X)) continue;
        seen.add(Y * NX + X);
        q.push([X, Y]);
      }
    }
    return seen.size;
  };
  const brain = (r: R, him: R) => {
    const ways = [[r.dx, r.dy], [r.dy, r.dx], [-r.dy, -r.dx]] as [number, number][];
    let best = ways[0]!;
    let top = -1e9;
    for (const [i, w] of ways.entries()) {
      const free = room(r.x + w[0], r.y + w[1]);
      const cut = Math.hypot(r.x + w[0] * 5 - (him.x + him.dx * 8), r.y + w[1] * 5 - (him.y + him.dy * 8));
      const v = free * 4 - cut + (i ? 0 : 9) + Math.random() * 7;
      if (v > top) [top, best] = [v, w];
    }
    [r.dx, r.dy] = best;
  };
  const m: Big = {
    over: false,
    won: 0,
    score: ["0", "0"],
    update(dt, sticks) {
      if (m.over) return;
      rs.forEach((r, i) => {
        const s = sticks[i as 0 | 1];
        if (!s) return;
        const flat = Math.abs(s.x) > Math.abs(s.y);
        const nx = flat && Math.abs(s.x) > 0.4 ? Math.sign(s.x) : 0;
        const ny = !flat && Math.abs(s.y) > 0.4 ? -Math.sign(s.y) : 0;
        if ((nx || ny) && !(nx === -r.dx && ny === -r.dy)) [r.nx, r.ny] = [nx, ny];
      });
      if (pause > 0) {
        pause -= dt;
        if (pause <= 0) {
          if (rs.some((r) => r.wins >= 3)) {
            m.over = true;
            m.won = rs[0].wins >= 3 ? 0 : 1;
          } else if (rs.some((r) => !r.alive)) {
            lay();
            news = "READY";
            pause = 0.8;
          } else news = "";
        }
        return;
      }
      acc += dt;
      const beat = 0.052;
      while (acc > beat && pause <= 0) {
        acc -= beat;
        rs.forEach((r, i) => {
          if (!sticks[i as 0 | 1]) brain(r, rs[1 - i]!);
          else if ((r.nx || r.ny) && !(r.nx === -r.dx && r.ny === -r.dy)) [r.dx, r.dy] = [r.nx, r.ny];
          grid[r.y * NX + r.x] = i + 1;
        });
        const next = rs.map((r) => [r.x + r.dx, r.y + r.dy] as const);
        const same = next[0]![0] === next[1]![0] && next[0]![1] === next[1]![1];
        rs.forEach((r, i) => {
          const [x, y] = next[i]!;
          if (same || at(x, y)) r.alive = false;
          else [r.x, r.y] = [x, y];
        });
        if (rs.every((r) => r.alive)) continue;
        const w = rs[0].alive ? 0 : rs[1].alive ? 1 : -1;
        if (w >= 0) rs[w as 0 | 1].wins++;
        news = w < 0 ? "BOTH OUT" : w ? "PINK TAKES IT" : "GREEN TAKES IT";
        m.score = [String(rs[0].wins), String(rs[1].wins)];
        pause = 1.4;
      }
    },
    draw(g) {
      g.fillStyle = "#04060e";
      g.fillRect(0, 0, SW, SH);
      g.strokeStyle = "rgba(80,140,255,0.16)";
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x <= NX; x += 4) {
        g.moveTo(x * C, OY);
        g.lineTo(x * C, SH);
      }
      for (let y = 0; y <= NY; y += 4) {
        g.moveTo(0, OY + y * C);
        g.lineTo(SW, OY + y * C);
      }
      g.stroke();
      g.strokeStyle = "#5ab8ff";
      g.lineWidth = 3;
      g.strokeRect(1.5, OY + 1, SW - 3, SH - OY - 2.5);
      for (const [k, c, core] of [[1, LIME, "#d8ffd0"], [2, PINK, "#ffe0f6"]] as const) {
        g.fillStyle = c;
        for (let i = 0; i < grid.length; i++) if (grid[i] === k) g.fillRect((i % NX) * C, OY + Math.floor(i / NX) * C, C, C);
        g.fillStyle = core;
        for (let i = 0; i < grid.length; i++) if (grid[i] === k) g.fillRect((i % NX) * C + 3, OY + Math.floor(i / NX) * C + 3, C - 6, C - 6);
      }
      rs.forEach((r, i) => {
        g.fillStyle = r.alive ? "#fff" : "#ff8a3a";
        const e = r.alive ? 3 : 16 * Math.max(0.2, pause);
        g.fillRect(r.x * C - e, OY + r.y * C - e, C + e * 2, C + e * 2);
        g.fillStyle = i ? PINK : LIME;
        g.fillRect(r.x * C + 2, OY + r.y * C + 2, C - 4, C - 4);
      });
      text(g, `${"●".repeat(rs[0].wins)}${"○".repeat(3 - rs[0].wins)}`, 16, 20, 24, LIME, "left");
      text(g, `${"●".repeat(rs[1].wins)}${"○".repeat(3 - rs[1].wins)}`, SW - 16, 20, 24, PINK, "right");
      if (news) text(g, news, SW / 2, OY + 140, 44, "#ffd23a");
    },
  };
  return m;
}

/** What is loaded on every console in the lounge. */
export const TITLES: Title[] = [
  { id: "racer", name: "Riverside 3000", about: "Hover racing over the river", move: "Steer and gas", button: "Gas", how: "W or Space for the gas, S to brake, A and D to steer. Two laps.", color: "#ffb05a", make: racer },
  { id: "brawl", name: "Bluff City Brawl", about: "Two fighters, best of three", move: "Move, jump, block", button: "Swing", how: "A and D to move, W to jump, S to block. Space to swing; swing on the move to kick.", color: "#ff5a5a", make: brawl },
  { id: "riders", name: "Neon Riders", about: "Light walls. Do not touch one", move: "Turn", button: "Ready", how: "W A S D to turn. Leave a wall behind you and don't hit one. First to three.", color: "#5ab8ff", make: riders },
  { id: "paddles", name: "Paddle Kings", about: "The oldest one there is", move: "Move the paddle", button: "Start", how: "W and S to move. The edge of the paddle sends it off sharp. First to five.", color: "#39ff14", make: paddles },
];
