import { H, W, rand, text, type Mini } from "./mini";

/** The four cabinets in the picture house lobby. */

const isLeft = (c: string) => c === "KeyA" || c === "ArrowLeft";
const isRight = (c: string) => c === "KeyD" || c === "ArrowRight";
const isGo = (c: string) => c === "Space" || c === "Enter" || c === "ArrowUp" || c === "KeyW";
const hearts = (g: CanvasRenderingContext2D, n: number) => text(g, "♥".repeat(Math.max(0, n)), 14, 20, 20, "#ff5a5a", "left");

/** Left and right held down, as a direction. */
function stick() {
  let l = false;
  let r = false;
  return {
    key(code: string, down: boolean) {
      if (isLeft(code)) l = down;
      if (isRight(code)) r = down;
    },
    get x() {
      return (r ? 1 : 0) - (l ? 1 : 0);
    },
  };
}

// ---------------------------------------------------------------- Catfish Invaders

export function catfish(): Mini {
  type Fish = { c: number; r: number; hit: number };
  const move = stick();
  let px = W / 2;
  let fire = false;
  let drag = false;
  let cool = 0;
  let lives = 3;
  let hurt = 0;
  let wave = 0;
  let ox = 0;
  let oy = 0;
  let dir = 1;
  let t = 0;
  let news = 0;
  let school: Fish[] = [];
  const corks: { x: number; y: number }[] = [];
  const mud: { x: number; y: number; v: number }[] = [];
  const pops: { x: number; y: number; t: number }[] = [];
  const at = (f: Fish) => ({ x: 62 + f.c * 46 + ox, y: 58 + f.r * 34 + oy });
  const rise = () => {
    wave++;
    school = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) school.push({ c, r, hit: r === 0 ? 2 : 1 });
    ox = 0;
    oy = 0;
    dir = 1;
    news = 1.4;
  };
  rise();
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      t += dt;
      news -= dt;
      hurt -= dt;
      cool -= dt;
      px = Math.max(26, Math.min(W - 26, px + move.x * 280 * dt));
      if ((fire || drag) && cool <= 0) {
        corks.push({ x: px, y: H - 56 });
        cool = 0.3;
      }
      const quick = (22 + wave * 7) * (1 + (32 - school.length) * 0.045);
      ox += dir * quick * dt;
      const xs = school.map((f) => at(f).x);
      if (xs.length && ((dir > 0 && Math.max(...xs) > W - 26) || (dir < 0 && Math.min(...xs) < 26))) {
        dir = -dir;
        oy += 11;
      }
      if (school.length && Math.random() < dt * (0.55 + wave * 0.25)) {
        const f = school[Math.floor(Math.random() * school.length)]!;
        const p = at(f);
        mud.push({ x: p.x, y: p.y + 12, v: rand(110, 150) + wave * 10 });
      }
      for (const c of corks) {
        c.y -= 330 * dt;
        for (const f of school) {
          const p = at(f);
          if (Math.abs(p.x - c.x) > 19 || Math.abs(p.y - c.y) > 13) continue;
          c.y = -99;
          if (--f.hit <= 0) {
            m.score += (4 - f.r) * 5;
            pops.push({ ...p, t: 0.3 });
          }
          break;
        }
      }
      school = school.filter((f) => f.hit > 0);
      for (const b of mud) {
        b.y += b.v * dt;
        if (hurt <= 0 && Math.abs(b.x - px) < 24 && b.y > H - 52 && b.y < H - 26) {
          lives--;
          hurt = 1.4;
          b.y = 999;
        }
      }
      for (const p of pops) p.t -= dt;
      for (const [list, gone] of [
        [corks, (o: { y: number }) => o.y < -10],
        [mud, (o: { y: number }) => o.y > H - 14],
        [pops, (o: { y: number; t?: number }) => (o.t ?? 0) <= 0],
      ] as const)
        for (let i = list.length - 1; i >= 0; i--) if (gone(list[i]!)) list.splice(i, 1);
      if (!school.length) {
        m.score += 50;
        rise();
      }
      if (lives <= 0 || school.some((f) => at(f).y > H - 78)) m.over = true;
    },
    draw(g) {
      const river = g.createLinearGradient(0, 0, 0, H);
      river.addColorStop(0, "#0a1f33");
      river.addColorStop(1, "#4a3320");
      g.fillStyle = river;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,0.06)";
      g.lineWidth = 2;
      for (let y = 30; y < H; y += 28) {
        g.beginPath();
        for (let x = 0; x <= W; x += 24) g.lineTo(x, y + Math.sin(x * 0.03 + y + t) * 4);
        g.stroke();
      }
      for (const f of school) {
        const p = at(f);
        g.save();
        g.translate(p.x, p.y);
        g.scale(dir, 1);
        g.fillStyle = f.hit > 1 ? "#e0b33a" : ["", "#8fa7b8", "#6f8f7a", "#a87b5a"][f.r] || "#c8a040";
        const wag = Math.sin(t * 9 + f.c) * 4;
        g.beginPath();
        g.ellipse(2, 0, 14, 8, 0, 0, Math.PI * 2);
        g.moveTo(-10, 0);
        g.lineTo(-20, -7 + wag);
        g.lineTo(-20, 7 + wag);
        g.closePath();
        g.fill();
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 1.5;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(14, s * 2);
          g.quadraticCurveTo(20, s * 4, 22, s * 9);
          g.stroke();
        }
        g.fillStyle = "#fff";
        g.fillRect(7, -5, 4, 4);
        g.fillStyle = "#111";
        g.fillRect(9, -4, 2, 3);
        g.restore();
      }
      for (const c of corks) {
        g.fillStyle = "#ff5a3a";
        g.fillRect(c.x - 3, c.y - 7, 6, 7);
        g.fillStyle = "#fff";
        g.fillRect(c.x - 3, c.y, 6, 5);
      }
      g.fillStyle = "#8a5a30";
      for (const b of mud) {
        g.beginPath();
        g.arc(b.x, b.y, 6, 0, Math.PI * 2);
        g.fill();
      }
      for (const p of pops) text(g, "✸", p.x, p.y, 20 + (0.3 - p.t) * 50, "#ffd23a");
      if (hurt <= 0 || Math.floor(hurt * 12) % 2) {
        // The john boat, with the pole up front.
        g.fillStyle = "#2f8a46";
        g.beginPath();
        g.moveTo(px - 26, H - 42);
        g.lineTo(px + 26, H - 42);
        g.lineTo(px + 18, H - 26);
        g.lineTo(px - 18, H - 26);
        g.closePath();
        g.fill();
        g.fillStyle = "#e0b33a";
        g.fillRect(px - 26, H - 45, 52, 4);
        g.fillStyle = "#d8d8d8";
        g.fillRect(px - 2, H - 60, 4, 18);
      }
      hearts(g, lives);
      if (news > 0) text(g, `SCHOOL ${wave}`, W / 2, H / 2 + 30, 30, "#fff");
    },
    key(code, down) {
      move.key(code, down);
      if (isGo(code)) fire = down;
    },
    point(x, _y, kind) {
      if (kind === "down") drag = true;
      if (kind === "up") drag = false;
      else px = Math.max(26, Math.min(W - 26, x));
    },
    tickets: () => Math.min(30, Math.floor(m.score / 18)),
  };
  return m;
}

// ---------------------------------------------------------------- Popcorn Panic

export function popcorn(): Mini {
  /** 0 cold, golden between LO and HI, burnt at 1. */
  const LO = 0.6;
  const HI = 0.86;
  const N = 5;
  const kettle = Array.from({ length: N }, (_, i) => ({ heat: -i * 0.22, rate: 0.36, smoke: 0 }));
  let pick = 2;
  let burnt = 0;
  let run = 0;
  let t = 0;
  let call = { s: "", t: 0, c: "#fff" };
  const bits: { x: number; y: number; vx: number; vy: number }[] = [];
  const kx = (i: number) => 60 + i * 90;
  const say = (s: string, c: string) => (call = { s, t: 0.8, c });
  const m: Mini = {
    score: 0,
    over: false,
    left: 45,
    update(dt) {
      if (m.over) return;
      t += dt;
      m.left -= dt;
      call.t -= dt;
      kettle.forEach((k, i) => {
        k.smoke -= dt;
        k.heat += k.rate * dt;
        if (k.heat > LO && Math.random() < dt * 14) bits.push({ x: kx(i), y: 190, vx: rand(-40, 40), vy: rand(-190, -110) });
        if (k.heat < 1) return;
        burnt++;
        run = 0;
        fresh(k);
        k.smoke = 1;
        say("BURNT!", "#ff5a3a");
      });
      for (const b of bits) {
        b.vy += 420 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i]!.y > 215) bits.splice(i, 1);
      if (m.left <= 0 || burnt >= 4) {
        m.left = Math.max(0, m.left);
        m.over = true;
      }
    },
    draw(g) {
      g.fillStyle = "#4a0e16";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(255,240,210,0.09)";
      for (let i = 0; i < 12; i += 2) g.fillRect(i * 40, 0, 40, H);
      kettle.forEach((k, i) => {
        const x = kx(i);
        const hot = Math.max(0, k.heat);
        if (i === pick) {
          g.fillStyle = "rgba(255,210,58,0.25)";
          g.fillRect(x - 42, 96, 84, 214);
        }
        g.fillStyle = "#c8ccd2";
        g.beginPath();
        g.moveTo(x - 34, 190);
        g.lineTo(x + 34, 190);
        g.lineTo(x + 26, 244);
        g.lineTo(x - 26, 244);
        g.closePath();
        g.fill();
        // The corn climbs out of the kettle as it cooks, and goes from white to gold to black.
        const c = hot < LO ? "#fff6dc" : hot < HI ? "#ffd34a" : "#7a4a1c";
        g.fillStyle = c;
        for (let n = 0; n < 5 + hot * 14; n++) {
          g.beginPath();
          g.arc(x + (((n * 37) % 56) - 28) * 0.95, 188 - Math.floor(n / 6) * 9 + Math.sin(t * 9 + n) * (hot > 0.3 ? 1.5 : 0), 6.5, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#12080a";
        g.fillRect(x - 32, 258, 64, 12);
        g.fillStyle = "#2fbf4a";
        g.fillRect(x - 32 + 64 * LO, 258, 64 * (HI - LO), 12);
        g.fillStyle = "#fff";
        g.fillRect(x - 34 + 64 * Math.min(1, hot), 254, 4, 20);
        if (k.smoke > 0) text(g, "☁", x, 130 - (1 - k.smoke) * 30, 40, `rgba(60,60,60,${k.smoke})`);
        if (hot >= LO && hot < HI) text(g, "SCOOP", x, 294, 15, Math.floor(t * 8) % 2 ? "#39ff14" : "#fff");
      });
      g.fillStyle = "#ffe9a8";
      for (const b of bits) {
        g.beginPath();
        g.arc(b.x, b.y, 5, 0, Math.PI * 2);
        g.fill();
      }
      text(g, `BURNT ${burnt}/4`, W - 14, 22, 15, burnt > 2 ? "#ff5a3a" : "#fff", "right");
      if (run > 1) text(g, `${run} IN A ROW`, 14, 22, 15, "#ffd23a", "left");
      if (call.t > 0) text(g, call.s, W / 2, 66, 30, call.c);
    },
    key(code, down) {
      if (!down) return;
      if (isLeft(code)) pick = Math.max(0, pick - 1);
      if (isRight(code)) pick = Math.min(N - 1, pick + 1);
      if (isGo(code)) scoop();
    },
    point(x, _y, kind) {
      if (kind !== "down") return;
      pick = Math.max(0, Math.min(N - 1, Math.round((x - 60) / 90)));
      scoop();
    },
    tickets: () => Math.min(30, Math.floor(m.score / 14)),
  };
  function fresh(k: (typeof kettle)[number]) {
    k.heat = -rand(0.05, 0.4);
    k.rate = rand(0.34, 0.46) + (45 - m.left) * 0.006;
  }
  function scoop() {
    const k = kettle[pick]!;
    if (m.over || k.heat < 0.12) return;
    if (k.heat >= LO && k.heat < HI) {
      run++;
      m.score += 10 + Math.min(10, run * 2);
      say("GOLDEN!", "#ffd23a");
    } else {
      run = 0;
      m.score += 1;
      say(k.heat < LO ? "TOO SOON" : "TOO DARK", "#fff");
    }
    fresh(k);
  }
  return m;
}

// ---------------------------------------------------------------- Reel Runner

export function reelrun(): Mini {
  const FLOOR = 286;
  let y = 0;
  let v = 0;
  let jumps = 0;
  let lives = 3;
  let hurt = 0;
  let t = 0;
  let dist = 0;
  let extra = 0;
  let gap = 1.2;
  type Thing = { x: number; kind: "can" | "soda" | "stack" | "corn"; y: number };
  const things: Thing[] = [];
  const jump = () => {
    if (m.over || jumps >= 2) return;
    jumps++;
    v = jumps === 1 ? 560 : 480;
  };
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      t += dt;
      hurt -= dt;
      const speed = Math.min(520, 215 + t * 6);
      dist += speed * dt;
      m.score = Math.floor(dist / 60) + extra;
      v -= 1500 * dt;
      y += v * dt;
      if (y <= 0) {
        y = 0;
        v = 0;
        jumps = 0;
      }
      gap -= dt;
      if (gap <= 0) {
        const r = Math.random();
        const kind = r < 0.4 ? "can" : r < 0.7 ? "soda" : "stack";
        things.push({ x: W + 30, kind, y: 0 });
        if (Math.random() < 0.65) for (let i = -1; i < 2; i++) things.push({ x: W + 30 + i * 34, kind: "corn", y: kind === "stack" ? 128 : 100 - Math.abs(i) * 14 });
        gap = rand(0.85, 1.5) * Math.max(0.62, 1 - t * 0.006);
      }
      for (const o of things) {
        o.x -= speed * dt;
        if (Math.abs(o.x - 92) > 24) continue;
        if (o.kind === "corn") {
          if (Math.abs(o.y - (y + 26)) < 34) {
            extra += 5;
            o.x = -99;
          }
        } else if (hurt <= 0 && y < (o.kind === "stack" ? 52 : 27)) {
          lives--;
          hurt = 1.2;
          if (lives <= 0) m.over = true;
        }
      }
      for (let i = things.length - 1; i >= 0; i--) if (things[i]!.x < -40) things.splice(i, 1);
    },
    draw(g) {
      g.fillStyle = "#15101c";
      g.fillRect(0, 0, W, H);
      // The film strip he runs along: frames of a night city going by.
      const fx = -(dist * 0.4) % 160;
      for (let i = 0; i < 5; i++) {
        const x = fx + i * 160;
        g.fillStyle = "#e8d9b0";
        g.fillRect(x + 6, 52, 148, 186);
        g.fillStyle = "#2b2f55";
        g.fillRect(x + 12, 58, 136, 174);
        g.fillStyle = "#1a1c38";
        for (let b = 0; b < 5; b++) g.fillRect(x + 16 + b * 27, 140 + ((b * 47) % 50), 22, 92 - ((b * 47) % 50));
        g.fillStyle = "#ffe08a";
        g.beginPath();
        g.arc(x + 112, 88, 13, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#0a0a0c";
      g.fillRect(0, 22, W, 26);
      g.fillRect(0, FLOOR, W, H - FLOOR);
      g.fillStyle = "#e8d9b0";
      for (let x = -(dist % 32); x < W; x += 32) {
        g.fillRect(x, 28, 16, 13);
        g.fillRect(x, FLOOR + 14, 16, 13);
      }
      for (const o of things) {
        const by = FLOOR;
        if (o.kind === "corn") {
          g.fillStyle = "#ffe9a8";
          for (const [a, b] of [[-5, 0], [5, 0], [0, -6], [0, 4]] as const) {
            g.beginPath();
            g.arc(o.x + a, by - o.y + b, 6, 0, Math.PI * 2);
            g.fill();
          }
        } else if (o.kind === "soda") {
          g.fillStyle = "#d8262e";
          g.fillRect(o.x - 10, by - 32, 20, 32);
          g.fillStyle = "#fff";
          g.fillRect(o.x - 13, by - 36, 26, 5);
          g.fillRect(o.x + 2, by - 48, 3, 13);
        } else
          for (let k = 0; k < (o.kind === "stack" ? 3 : 1); k++) {
            const cy = by - 14 - k * 21;
            g.fillStyle = "#9aa2ad";
            g.fillRect(o.x - 19, cy - (o.kind === "can" ? 14 : 7), 38, o.kind === "can" ? 28 : 19);
            g.fillStyle = "#4a5058";
            g.fillRect(o.x - 19, cy, 38, 3);
          }
      }
      if (hurt <= 0 || Math.floor(hurt * 12) % 2) {
        // The usher: red coat, little hat, and a torch.
        const fy = FLOOR - y;
        const leg = y > 0 ? 9 : Math.sin(t * 17) * 11;
        g.strokeStyle = "#1c1c26";
        g.lineWidth = 6;
        g.lineCap = "round";
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(92, fy - 20);
          g.lineTo(92 + s * leg, fy - 3);
          g.stroke();
        }
        g.fillStyle = "#c0202a";
        g.fillRect(82, fy - 45, 21, 27);
        g.fillStyle = "#e0b33a";
        g.fillRect(91, fy - 43, 3, 23);
        g.fillStyle = "#7a4a2c";
        g.beginPath();
        g.arc(93, fy - 53, 10, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#c0202a";
        g.fillRect(84, fy - 68, 18, 9);
        const beam = g.createLinearGradient(106, 0, 210, 0);
        beam.addColorStop(0, "rgba(255,240,180,0.5)");
        beam.addColorStop(1, "rgba(255,240,180,0)");
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(106, fy - 34);
        g.lineTo(210, fy - 60);
        g.lineTo(210, fy - 4);
        g.closePath();
        g.fill();
      }
      hearts(g, lives);
    },
    key(code, down) {
      if (down && isGo(code)) jump();
    },
    point(_x, _y, kind) {
      if (kind === "down") jump();
    },
    tickets: () => Math.min(30, Math.floor(m.score / 9)),
  };
  return m;
}

// ---------------------------------------------------------------- Marquee Breaker

export function marquee(): Mini {
  const COLS = 11;
  const WORDS = ["NOW SHOWING", "MIDNITE SHO", "SOLD OUT!!!", "DOUBLE BILL"];
  const HUES = ["#ff5a5a", "#ffb03a", "#ffe04a", "#5ae07a", "#5ab8ff"];
  const move = stick();
  type Bulb = { c: number; r: number; gold: boolean };
  type Ball = { x: number; y: number; vx: number; vy: number; held: boolean };
  let bulbs: Bulb[] = [];
  let balls: Ball[] = [];
  let px = W / 2;
  let lives = 3;
  let t = 0;
  let sign = 0;
  const speed = () => 240 + sign * 26 + Math.min(70, t * 0.9);
  const serve = () => (balls = [{ x: px, y: H - 44, vx: 0, vy: 0, held: true }]);
  const light = () => {
    bulbs = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < COLS; c++) bulbs.push({ c, r, gold: (c * 3 + r * 5 + sign) % 13 === 0 });
    serve();
  };
  light();
  const go = () => {
    for (const b of balls)
      if (b.held) {
        b.held = false;
        b.vx = rand(-0.5, 0.5) * speed();
        b.vy = -speed() * 0.85;
      }
  };
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      t += dt;
      px = Math.max(42, Math.min(W - 42, px + move.x * 380 * dt));
      // Small steps, so a quick ball never passes through a bulb.
      for (let n = 0; n < 3; n++) step(dt / 3);
      balls = balls.filter((b) => b.y < H + 12);
      if (!balls.length) {
        lives--;
        if (lives <= 0) m.over = true;
        else serve();
      }
      if (!bulbs.length) {
        m.score += 60;
        sign++;
        light();
      }
    },
    draw(g) {
      g.fillStyle = "#0c0a18";
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "#e0b33a";
      g.lineWidth = 4;
      g.strokeRect(8, 34, W - 16, H + 10);
      for (let i = 0; i < 24; i++) {
        g.fillStyle = (i + Math.floor(t * 6)) % 3 ? "#5a4418" : "#ffe9a0";
        g.beginPath();
        g.arc(14 + i * 19.6, 34, 3.5, 0, Math.PI * 2);
        g.fill();
      }
      const word = WORDS[sign % WORDS.length]!;
      for (const b of bulbs) {
        const x = 24 + b.c * 40;
        const y = 56 + b.r * 23;
        g.fillStyle = b.gold ? "#ffd23a" : HUES[b.r]!;
        g.beginPath();
        g.roundRect(x, y, 36, 19, 5);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.35)";
        g.fillRect(x + 4, y + 3, 28, 3);
        if (b.gold) text(g, "★", x + 18, y + 10, 14, "#5a3a00");
        else if (b.r === 2) text(g, word[b.c] ?? "", x + 18, y + 11, 14, "#2a1a00");
      }
      g.fillStyle = "#c0202a";
      g.beginPath();
      g.roundRect(px - 38, H - 34, 76, 12, 6);
      g.fill();
      g.fillStyle = "#e0b33a";
      g.fillRect(px - 26, H - 30, 52, 3);
      for (const b of balls) {
        g.fillStyle = "#fff8dc";
        g.beginPath();
        g.arc(b.x, b.y, 6, 0, Math.PI * 2);
        g.fill();
      }
      hearts(g, lives);
      if (balls.some((b) => b.held)) text(g, "SPACE OR TAP TO SERVE", W / 2, H / 2 + 50, 17, "#fff");
    },
    key(code, down) {
      move.key(code, down);
      if (down && isGo(code)) go();
    },
    point(x, _y, kind) {
      if (kind !== "up") px = Math.max(42, Math.min(W - 42, x));
      if (kind === "down") go();
    },
    tickets: () => Math.min(30, Math.floor(m.score / 12)),
  };
  function step(dt: number) {
    for (const b of [...balls]) {
      if (b.held) {
        b.x = px;
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < 18) b.vx = Math.abs(b.vx);
      if (b.x > W - 18) b.vx = -Math.abs(b.vx);
      if (b.y < 44) b.vy = Math.abs(b.vy);
      if (b.vy > 0 && b.y > H - 40 && b.y < H - 24 && Math.abs(b.x - px) < 45) {
        const lean = ((b.x - px) / 45) * 1.05;
        b.vx = Math.sin(lean) * speed();
        b.vy = -Math.cos(lean) * speed();
      }
      const i = bulbs.findIndex((q) => Math.abs(b.x - (42 + q.c * 40)) < 24 && Math.abs(b.y - (65.5 + q.r * 23)) < 15.5);
      if (i < 0) continue;
      const q = bulbs[i]!;
      const sx = (b.x - (42 + q.c * 40)) / 24;
      const sy = (b.y - (65.5 + q.r * 23)) / 15.5;
      if (Math.abs(sx) > Math.abs(sy)) b.vx = Math.abs(b.vx) * Math.sign(sx);
      else b.vy = Math.abs(b.vy) * (Math.sign(sy) || 1);
      bulbs.splice(i, 1);
      m.score += q.gold ? 15 : 5;
      if (q.gold && balls.length < 4) balls.push({ x: b.x, y: b.y, vx: -b.vx || speed() * 0.4, vy: Math.abs(b.vy), held: false });
    }
  }
  return m;
}
