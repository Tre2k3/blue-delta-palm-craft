import { H, W, rand, text, type Mini } from "./mini";

/** Six old-school cabinets for the lounge and for Celebration Station. All our own: no two of them ever had another name. */

type Dir = { x: number; y: number };
const KEYS: Record<string, [number, number]> = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};

/** A four-way stick and one button, off keys or a finger: drag to steer, tap to press. `y` is down the screen. */
function joy(press?: () => void, turn?: (d: Dir) => void) {
  const held = new Map<string, [number, number]>();
  let from: { x: number; y: number } | null = null;
  let drag: Dir = { x: 0, y: 0 };
  let moved = false;
  const s = {
    fire: false,
    key(code: string, down: boolean) {
      if (code === "Space" || code === "Enter") {
        s.fire = down;
        if (down) press?.();
      }
      const k = KEYS[code];
      if (!k) return;
      if (down) {
        held.delete(code);
        held.set(code, k);
        turn?.({ x: k[0], y: k[1] });
      } else held.delete(code);
    },
    point(x: number, y: number, kind: "down" | "move" | "up") {
      if (kind === "down") {
        from = { x, y };
        moved = false;
        s.fire = true;
      } else if (kind === "move" && from) {
        const dx = x - from.x;
        const dy = y - from.y;
        const d = Math.hypot(dx, dy);
        if (d < 16) return;
        moved = true;
        const next = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
        if (next.x !== drag.x || next.y !== drag.y) turn?.(next);
        drag = next;
        // The stick follows the finger, so a turn back is as short as a turn away.
        if (d > 40) from = { x: x - (dx / d) * 40, y: y - (dy / d) * 40 };
      } else if (kind === "up" && from) {
        if (!moved) press?.();
        from = null;
        drag = { x: 0, y: 0 };
        s.fire = false;
      }
    },
    get x() {
      let v = drag.x;
      for (const [a] of held.values()) v += a;
      return Math.max(-1, Math.min(1, v));
    },
    get y() {
      let v = drag.y;
      for (const [, b] of held.values()) v += b;
      return Math.max(-1, Math.min(1, v));
    },
  };
  return s;
}

const hearts = (g: CanvasRenderingContext2D, n: number) => text(g, "♥".repeat(Math.max(0, n)), 14, 18, 18, "#ff5a5a", "left");
const cull = <T>(list: T[], gone: (o: T) => boolean) => {
  for (let i = list.length - 1; i >= 0; i--) if (gone(list[i]!)) list.splice(i, 1);
};
const wrap = (v: number, n: number) => ((v % n) + n) % n;
const night = (g: CanvasRenderingContext2D, seed: number, slide = 0) => {
  g.fillStyle = "#04040c";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#8a93c8";
  for (let i = 0; i < 46; i++) g.fillRect(wrap(i * 97 + seed * 31 - slide * (1 + (i % 3)), W), (i * 61 + seed * 17) % H, 1 + (i % 2), 1 + (i % 2));
};

// ---------------------------------------------------------------- Skeeter Maze

const HALF = ["##########", "#........#", "#.##.###.#", "#o........", "#.##.#.###", "#....#...#", "####.###.#", "..........", "####.#.###", "#........#", "#.##.###.#", "#o.#......", "##.#.#.###", "#....#....", "##########"];
export const MAZE = HALF.map((r) => r + [...r.slice(0, 9)].reverse().join(""));

export function skeeter(): Mini {
  const C = 22;
  const OX = (W - 19 * C) / 2;
  const OY = 28;
  const wall = (x: number, y: number) => MAZE[y]?.[wrap(x, 19)] === "#";
  let bits = new Set<number>();
  let big = new Set<number>();
  const fill = () => {
    bits = new Set();
    big = new Set();
    MAZE.forEach((row, y) => [...row].forEach((ch, x) => (ch === "." ? bits.add(y * 19 + x) : ch === "o" && big.add(y * 19 + x))));
  };
  fill();
  // Everybody is between one square and the next: `k` is how far along.
  type Bug = { x: number; y: number; dx: number; dy: number; k: number; color: string; wake: number };
  const me: Bug = { x: 9, y: 11, dx: 0, dy: 0, k: 0, color: "#5ab8ff", wake: 0 };
  let want: Dir = { x: 0, y: 0 };
  let bugs: Bug[] = [];
  const home = () => {
    Object.assign(me, { x: 9, y: 11, dx: 0, dy: 0, k: 0 });
    want = { x: 0, y: 0 };
    bugs = [["#ff5a5a", 9, 3], ["#ffb03a", 8, 7], ["#ff7ad8", 10, 7], ["#7dff6a", 9, 7]].map(([color, x, y], i) => ({ x: x as number, y: y as number, dx: 0, dy: 0, k: 0, color: color as string, wake: i * 2.2 }));
  };
  home();
  let scared = 0;
  let chain = 0;
  let lives = 3;
  let level = 1;
  let ready = 1.2;
  let t = 0;
  const stick = joy(undefined, (d) => (want = d));
  const walk = (b: Bug, speed: number, dt: number, pick: () => void) => {
    let left = speed * dt;
    while (left > 0) {
      if (b.k === 0) {
        pick();
        if (!b.dx && !b.dy) return;
      }
      const step = Math.min(left, 1 - b.k);
      b.k += step;
      left -= step;
      if (b.k >= 1 - 1e-9) {
        b.x = wrap(b.x + b.dx, 19);
        b.y += b.dy;
        b.k = 0;
      }
    }
  };
  const chase = (b: Bug, i: number) => {
    const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !wall(b.x + dx!, b.y + dy!));
    const on = ways.filter(([dx, dy]) => !(dx === -b.dx && dy === -b.dy) || (!b.dx && !b.dy));
    const list = on.length ? on : ways;
    // One hunts him, one cuts him off, one half guesses, one wanders.
    const tx = me.x + (i === 1 ? me.dx * 4 : 0);
    const ty = me.y + (i === 1 ? me.dy * 4 : 0);
    let best = list[Math.floor(Math.random() * list.length)]!;
    if (scared > 0 || Math.random() > [0.06, 0.12, 0.4, 0.75][i]!) {
      const sign = scared > 0 ? -1 : 1;
      let d = 1e9;
      for (const w of list) {
        const e = sign * Math.hypot(b.x + w[0]! - tx, b.y + w[1]! - ty);
        if (e < d) [d, best] = [e, w];
      }
    }
    b.dx = best[0]!;
    b.dy = best[1]!;
  };
  const px = (b: Bug) => OX + (b.x + b.dx * b.k + 0.5) * C;
  const py = (b: Bug) => OY + (b.y + b.dy * b.k + 0.5) * C;
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      t += dt;
      if (ready > 0) {
        ready -= dt;
        return;
      }
      scared = Math.max(0, scared - dt);
      if ((want.x || want.y) && want.x === -me.dx && want.y === -me.dy && me.k > 0) {
        // A turn straight back needs no corner.
        me.x = wrap(me.x + me.dx, 19);
        me.y += me.dy;
        me.dx = want.x;
        me.dy = want.y;
        me.k = 1 - me.k;
      }
      walk(me, 6.4 + level * 0.3, dt, () => {
        const id = me.y * 19 + me.x;
        if (bits.delete(id)) m.score += 1;
        if (big.delete(id)) {
          m.score += 5;
          scared = Math.max(3, 6.5 - level * 0.6);
          chain = 0;
        }
        if ((want.x || want.y) && !wall(me.x + want.x, me.y + want.y)) {
          me.dx = want.x;
          me.dy = want.y;
        } else if (wall(me.x + me.dx, me.y + me.dy)) me.dx = me.dy = 0;
      });
      if (!bits.size && !big.size) {
        m.score += 60;
        level++;
        fill();
        home();
        ready = 1.4;
        return;
      }
      bugs.forEach((b, i) => {
        if ((b.wake -= dt) > 0) return;
        walk(b, scared > 0 ? 3.4 : 4.9 + level * 0.45, dt, () => chase(b, i));
        if (Math.hypot(px(b) - px(me), py(b) - py(me)) > C * 0.72) return;
        if (scared > 0) {
          chain++;
          m.score += 10 * chain;
          Object.assign(b, { x: 9, y: 7, dx: 0, dy: 0, k: 0, wake: 2.4 });
        } else if (ready <= 0) {
          lives--;
          ready = 1.2;
          if (lives <= 0) m.over = true;
        }
      });
      if (ready > 0 && !m.over) home();
    },
    draw(g) {
      g.fillStyle = "#03060f";
      g.fillRect(0, 0, W, H);
      g.lineWidth = 3;
      g.strokeStyle = level % 2 ? "#2f6bff" : "#b04aff";
      g.beginPath();
      for (let y = 0; y < 15; y++)
        for (let x = 0; x < 19; x++) {
          if (MAZE[y]![x] !== "#") continue;
          const X = OX + (x + 0.5) * C;
          const Y = OY + (y + 0.5) * C;
          if (MAZE[y]![x + 1] === "#") {
            g.moveTo(X, Y);
            g.lineTo(X + C, Y);
          }
          if (MAZE[y + 1]?.[x] === "#") {
            g.moveTo(X, Y);
            g.lineTo(X, Y + C);
          }
        }
      g.stroke();
      g.fillStyle = "#ffe08a";
      for (const id of bits) g.fillRect(OX + ((id % 19) + 0.5) * C - 1.5, OY + (Math.floor(id / 19) + 0.5) * C - 1.5, 3, 3);
      for (const id of big) {
        g.beginPath();
        g.arc(OX + ((id % 19) + 0.5) * C, OY + (Math.floor(id / 19) + 0.5) * C, 5 + Math.sin(t * 6), 0, 7);
        g.fill();
      }
      // The catfish: whiskers, tail, and a mouth that never stops.
      const a = me.dx || me.dy ? Math.atan2(me.dy, me.dx) : 0;
      g.save();
      g.translate(px(me), py(me));
      g.rotate(a);
      const gape = 0.1 + Math.abs(Math.sin(t * 11)) * 0.6;
      g.fillStyle = me.color;
      g.beginPath();
      g.moveTo(-1, 0);
      g.arc(0, 0, 10, gape, Math.PI * 2 - gape);
      g.fill();
      g.beginPath();
      g.moveTo(-8, 0);
      g.lineTo(-15, -6);
      g.lineTo(-15, 6);
      g.fill();
      g.restore();
      for (const b of bugs) {
        const X = px(b);
        const Y = py(b);
        const afraid = scared > 0 && b.wake <= 0;
        g.fillStyle = "rgba(255,255,255,0.4)";
        const f = Math.sin(t * 40) * 3;
        g.beginPath();
        g.ellipse(X - 6, Y - 5 + f, 7, 3, 0.5, 0, 7);
        g.ellipse(X + 6, Y - 5 + f, 7, 3, -0.5, 0, 7);
        g.fill();
        g.fillStyle = afraid ? (scared < 1.5 && Math.floor(scared * 8) % 2 ? "#fff" : "#3a55d8") : b.color;
        g.beginPath();
        g.ellipse(X, Y + 1, 5, 9, 0, 0, 7);
        g.fill();
        g.fillStyle = "#fff";
        g.fillRect(X - 4, Y - 5, 3, 3);
        g.fillRect(X + 1, Y - 5, 3, 3);
      }
      hearts(g, lives);
      text(g, `POND ${level}`, W - 14, 14, 13, "#8ad0ff", "right");
      if (ready > 0) text(g, "READY", W / 2, OY + 5.5 * C, 18, "#ffd23a");
    },
    key: (c, d) => stick.key(c, d),
    point: (x, y, k) => stick.point(x, y, k),
    tickets: () => Math.min(30, Math.floor(m.score / 14)),
  };
  return m;
}

// ---------------------------------------------------------------- Duck Dash

export function duckdash(): Mini {
  const C = 30;
  const ROWS = 12;
  // Row 0 is the fountain, 1 to 4 the river, 5 a bank, 6 to 10 Union Avenue, 11 the curb he starts from.
  type Lane = { v: number; len: number; gap: number; off: number; color: string };
  let lanes: (Lane | null)[] = [];
  let level = 1;
  const lay = () => {
    lanes = Array.from({ length: ROWS }, (_, r) => {
      if (r === 0 || r === 5 || r === 11) return null;
      const river = r < 5;
      const way = r % 2 ? 1 : -1;
      const pace = (river ? 34 + (r % 3) * 12 : 46 + (r % 4) * 17) * (1 + (level - 1) * 0.16);
      return { v: way * pace, len: river ? 3 + (r % 2) : r === 8 ? 2.6 : 1.5, gap: river ? 2.4 + (r % 3) * 0.5 : 3.4 + (r % 3), off: r * 71, color: ["#d8322a", "#ffd23a", "#2a8cff", "#f4f1ea", "#b04aff"][r % 5]! };
    });
  };
  lay();
  let x = W / 2;
  let row = ROWS - 1;
  let far = ROWS - 1;
  let hop = 0;
  let lives = 4;
  let clock = 24;
  let hurt = 0;
  let homes = [false, false, false, false, false];
  const homeX = (i: number) => 48 + i * 96;
  const back = () => {
    x = W / 2;
    row = far = ROWS - 1;
    clock = 24;
  };
  const splat = () => {
    lives--;
    hurt = 0.7;
    back();
  };
  const stick = joy(undefined, (d) => {
    if (m.over || hurt > 0) return;
    hop = 0.12;
    x = Math.max(16, Math.min(W - 16, x + d.x * C));
    row = Math.max(0, Math.min(ROWS - 1, row + d.y));
    if (row < far) {
      far = row;
      m.score += 2;
    }
  });
  const things = (l: Lane) => {
    const span = (l.len + l.gap) * C;
    const n = Math.ceil(W / span) + 1;
    return Array.from({ length: n }, (_, i) => wrap(l.off + i * span, n * span) - l.len * C);
  };
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      hop -= dt;
      for (const l of lanes) if (l) l.off += l.v * dt;
      if (hurt > 0) {
        hurt -= dt;
        if (hurt <= 0 && lives <= 0) m.over = true;
        return;
      }
      clock -= dt;
      if (clock <= 0) return splat();
      const l = lanes[row];
      if (l) {
        const on = things(l).some((s) => x > s - (row < 5 ? 4 : 9) && x < s + l.len * C + (row < 5 ? 4 : 9));
        if (row > 5 && on) return splat();
        if (row < 5) {
          if (!on) return splat();
          x += l.v * dt;
          if (x < 4 || x > W - 4) return splat();
        }
      }
      if (row === 0) {
        const i = [0, 1, 2, 3, 4].findIndex((k) => Math.abs(homeX(k) - x) < 27);
        if (i < 0 || homes[i]) return splat();
        homes[i] = true;
        m.score += 25 + Math.floor(clock);
        back();
        if (homes.every(Boolean)) {
          m.score += 60;
          homes = homes.map(() => false);
          level++;
          lay();
        }
      }
    },
    draw(g) {
      const Y = (r: number) => r * C;
      g.fillStyle = "#c7a46a";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#123a6a";
      g.fillRect(0, Y(1), W, C * 4);
      g.fillStyle = "#1c1c24";
      g.fillRect(0, Y(6), W, C * 5);
      g.fillStyle = "#2a6a34";
      g.fillRect(0, Y(5), W, C);
      g.fillRect(0, 0, W, C);
      g.fillStyle = "#7a2230";
      g.fillRect(0, Y(11), W, C);
      g.fillStyle = "#e8d44a";
      for (let r = 7; r < 11; r++) for (let i = 0; i < 12; i++) g.fillRect(i * 44, Y(r) - 1, 20, 2);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = "#e6d9bc";
        g.beginPath();
        g.arc(homeX(i), 15, 15, 0, 7);
        g.fill();
        g.fillStyle = "#3aa0ff";
        g.beginPath();
        g.arc(homeX(i), 15, 11, 0, 7);
        g.fill();
        if (homes[i]) duck(g, homeX(i), 15, 0);
      }
      lanes.forEach((l, r) => {
        if (!l) return;
        for (const s of things(l)) {
          const w = l.len * C;
          if (r < 5) {
            g.fillStyle = "#6a4526";
            g.beginPath();
            g.roundRect(s, Y(r) + 4, w, C - 8, 9);
            g.fill();
            g.fillStyle = "#8a6038";
            g.fillRect(s + 8, Y(r) + 10, w - 16, 3);
          } else {
            g.fillStyle = l.color;
            g.beginPath();
            g.roundRect(s, Y(r) + 5, w, C - 10, 6);
            g.fill();
            g.fillStyle = "rgba(10,14,24,0.8)";
            g.fillRect(s + w * 0.26, Y(r) + 8, w * 0.44, C - 16);
            g.fillStyle = "#fff3b0";
            g.fillRect(l.v > 0 ? s + w - 4 : s, Y(r) + 8, 4, 4);
            g.fillRect(l.v > 0 ? s + w - 4 : s, Y(r) + C - 12, 4, 4);
          }
        }
      });
      if (hurt > 0) text(g, "QUACK!", x, Math.min(H - 20, Y(row) + 15), 20, "#fff");
      else duck(g, x, Y(row) + 15 - Math.max(0, hop) * 60, row);
      text(g, "♥".repeat(Math.max(0, lives)), 10, H - 15, 16, "#ffb0a8", "left");
      g.fillStyle = "#00000066";
      g.fillRect(W - 150, H - 20, 140, 10);
      g.fillStyle = clock < 6 ? "#ff5a5a" : "#7dff6a";
      g.fillRect(W - 150, H - 20, 140 * Math.max(0, clock / 24), 10);
    },
    key: (c, d) => stick.key(c, d),
    point(px, py, k) {
      // A tap is a hop on; a drag is a hop that way.
      if (k === "down") tapped = true;
      stick.point(px, py, k);
      if (k === "move" && (stick.x || stick.y)) tapped = false;
      if (k === "up" && tapped) {
        stick.key("KeyW", true);
        stick.key("KeyW", false);
      }
    },
    tickets: () => Math.min(30, Math.floor(m.score / 9)),
  };
  let tapped = false;
  return m;
}

function duck(g: CanvasRenderingContext2D, x: number, y: number, row: number) {
  g.fillStyle = "#8a6a46";
  g.beginPath();
  g.ellipse(x, y + 2, 9, 10, 0, 0, 7);
  g.fill();
  g.fillStyle = "#1f8a4a";
  g.beginPath();
  g.arc(x, y - 7, 6, 0, 7);
  g.fill();
  g.fillStyle = "#fff";
  g.fillRect(x - 5, y - 2, 10, 2);
  g.fillStyle = "#ffb03a";
  g.fillRect(x - 2, y - 15 + (row === 0 ? 1 : 0), 4, 5);
}

// ---------------------------------------------------------------- Meteor Memphis

export function meteor(): Mini {
  type Rock = { x: number; y: number; vx: number; vy: number; r: number; n: number; a: number };
  let rocks: Rock[] = [];
  const shots: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  const dust: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  const ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2 };
  let lives = 3;
  let safe = 2;
  let wave = 0;
  let cool = 0;
  const rise = () => {
    wave++;
    for (let i = 0; i < 2 + wave; i++) {
      const a = rand(0, 7);
      const v = rand(20, 40) + wave * 5;
      rocks.push({ x: wrap(ship.x + W / 2 + rand(-60, 60), W), y: rand(0, H), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 34, n: i, a });
    }
  };
  rise();
  const stick = joy();
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      safe -= dt;
      cool -= dt;
      ship.a += stick.x * 4 * dt;
      if (stick.y < 0) {
        ship.vx += Math.cos(ship.a) * 210 * dt;
        ship.vy += Math.sin(ship.a) * 210 * dt;
      }
      const drag = 1 - 0.55 * dt;
      ship.vx *= drag;
      ship.vy *= drag;
      ship.x = wrap(ship.x + ship.vx * dt, W);
      ship.y = wrap(ship.y + ship.vy * dt, H);
      if (stick.fire && cool <= 0) {
        cool = 0.2;
        shots.push({ x: ship.x + Math.cos(ship.a) * 12, y: ship.y + Math.sin(ship.a) * 12, vx: Math.cos(ship.a) * 380 + ship.vx, vy: Math.sin(ship.a) * 380 + ship.vy, t: 0.85 });
      }
      for (const s of shots) {
        s.x = wrap(s.x + s.vx * dt, W);
        s.y = wrap(s.y + s.vy * dt, H);
        s.t -= dt;
      }
      for (const d of dust) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.t -= dt;
      }
      const born: Rock[] = [];
      for (const r of rocks) {
        r.x = wrap(r.x + r.vx * dt, W);
        r.y = wrap(r.y + r.vy * dt, H);
        r.a += dt * 0.6;
        const s = shots.find((q) => q.t > 0 && Math.hypot(q.x - r.x, q.y - r.y) < r.r);
        if (s) {
          s.t = 0;
          m.score += r.r > 30 ? 3 : r.r > 15 ? 6 : 12;
          for (let i = 0; i < 7; i++) dust.push({ x: r.x, y: r.y, vx: rand(-90, 90), vy: rand(-90, 90), t: 0.5 });
          if (r.r > 12)
            for (const k of [-1, 1]) {
              const a = Math.atan2(r.vy, r.vx) + k * rand(0.5, 1.1);
              const v = Math.hypot(r.vx, r.vy) * 1.35;
              born.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: r.r > 30 ? 20 : 11, n: r.n + k + 5, a });
            }
          r.r = 0;
        } else if (safe <= 0 && Math.hypot(ship.x - r.x, ship.y - r.y) < r.r + 6) {
          lives--;
          safe = 2.2;
          for (let i = 0; i < 16; i++) dust.push({ x: ship.x, y: ship.y, vx: rand(-140, 140), vy: rand(-140, 140), t: 0.8 });
          Object.assign(ship, { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2 });
          if (lives <= 0) m.over = true;
        }
      }
      rocks = [...rocks.filter((r) => r.r > 0), ...born];
      cull(shots, (s) => s.t <= 0);
      cull(dust, (s) => s.t <= 0);
      if (!rocks.length) {
        m.score += 30;
        safe = 1.6;
        rise();
      }
    },
    draw(g) {
      night(g, 3);
      g.strokeStyle = "#dfe8ff";
      g.lineWidth = 2;
      for (const r of rocks) {
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const a = r.a + (i / 10) * Math.PI * 2;
          const q = r.r * (0.82 + 0.2 * Math.sin((i % 10) * 2.7 + r.n * 1.9));
          g.lineTo(r.x + Math.cos(a) * q, r.y + Math.sin(a) * q);
        }
        g.stroke();
      }
      g.fillStyle = "#ffd23a";
      for (const s of shots) g.fillRect(s.x - 2, s.y - 2, 4, 4);
      g.fillStyle = "#ff8a3a";
      for (const d of dust) g.fillRect(d.x - 1, d.y - 1, 3, 3);
      if (safe <= 0 || Math.floor(safe * 9) % 2) {
        g.save();
        g.translate(ship.x, ship.y);
        g.rotate(ship.a);
        g.strokeStyle = "#39ff14";
        g.beginPath();
        g.moveTo(13, 0);
        g.lineTo(-9, 8);
        g.lineTo(-5, 0);
        g.lineTo(-9, -8);
        g.closePath();
        g.stroke();
        if (stick.y < 0) {
          g.strokeStyle = "#ff8a3a";
          g.beginPath();
          g.moveTo(-7, 3);
          g.lineTo(-16 - Math.random() * 6, 0);
          g.lineTo(-7, -3);
          g.stroke();
        }
        g.restore();
      }
      hearts(g, lives);
      text(g, `WAVE ${wave}`, W - 14, 18, 14, "#8a93c8", "right");
    },
    key: (c, d) => stick.key(c, d),
    point: (x, y, k) => stick.point(x, y, k),
    tickets: () => Math.min(30, Math.floor(m.score / 9)),
  };
  return m;
}

// ---------------------------------------------------------------- Kudzu

export function kudzu(): Mini {
  const C = 20;
  const NX = W / C;
  const NY = 16;
  const OY = 40;
  const vine: Dir[] = [8, 7, 6, 5].map((x) => ({ x, y: 8 }));
  let dir: Dir = { x: 1, y: 0 };
  const turns: Dir[] = [];
  let sun: Dir = { x: 16, y: 8 };
  let gold: (Dir & { t: number }) | null = null;
  let fence: Dir[] = [];
  let acc = 0;
  let eaten = 0;
  let t = 0;
  const free = () => {
    for (;;) {
      const p = { x: Math.floor(rand(1, NX - 1)), y: Math.floor(rand(1, NY - 1)) };
      if (![...vine, ...fence, sun].some((q) => q.x === p.x && q.y === p.y)) return p;
    }
  };
  const stick = joy(undefined, (d) => {
    const last = turns[turns.length - 1] ?? dir;
    if ((d.x === -last.x && d.y === -last.y) || (d.x === last.x && d.y === last.y)) return;
    if (turns.length < 2) turns.push(d);
  });
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      t += dt;
      if (gold && (gold.t -= dt) <= 0) gold = null;
      acc += dt;
      const beat = Math.max(0.062, 0.15 - eaten * 0.0028);
      while (acc > beat && !m.over) {
        acc -= beat;
        dir = turns.shift() ?? dir;
        const h = { x: wrap(vine[0]!.x + dir.x, NX), y: wrap(vine[0]!.y + dir.y, NY) };
        const hit = (p: Dir) => p.x === h.x && p.y === h.y;
        if (vine.slice(0, -1).some(hit) || fence.some(hit)) {
          m.over = true;
          return;
        }
        vine.unshift(h);
        if (hit(sun)) {
          eaten++;
          m.score += 5;
          sun = free();
          if (eaten % 5 === 0) {
            gold = { ...free(), t: 6 };
            fence.push(free());
            fence = fence.slice(-9);
          }
        } else vine.pop();
        if (gold && hit(gold)) {
          m.score += 25;
          gold = null;
        }
      }
    },
    draw(g) {
      g.fillStyle = "#2a1a10";
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < NY; y++)
        for (let x = 0; x < NX; x++) {
          g.fillStyle = (x + y) % 2 ? "#4a3018" : "#523620";
          g.fillRect(x * C, OY + y * C, C, C);
        }
      const mid = (p: Dir) => [p.x * C + C / 2, OY + p.y * C + C / 2] as const;
      for (const f of fence) {
        const [X, Y] = mid(f);
        g.fillStyle = "#c9ccd2";
        g.fillRect(X - 8, Y - 8, 4, 16);
        g.fillRect(X + 4, Y - 8, 4, 16);
        g.fillRect(X - 10, Y - 3, 20, 4);
      }
      const star = (p: Dir, r: number, c: string) => {
        const [X, Y] = mid(p);
        g.fillStyle = c;
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + t;
          g.lineTo(X + Math.cos(a) * (i % 2 ? r * 0.6 : r), Y + Math.sin(a) * (i % 2 ? r * 0.6 : r));
        }
        g.fill();
      };
      star(sun, 10, "#ffd23a");
      if (gold) star(gold, 12 + Math.sin(t * 10) * 2, gold.t < 2 && Math.floor(gold.t * 8) % 2 ? "#fff" : "#ff8a3a");
      vine.forEach((p, i) => {
        const [X, Y] = mid(p);
        g.fillStyle = i ? (i % 2 ? "#3aa83a" : "#2f8f34") : "#7dff6a";
        g.beginPath();
        g.ellipse(X, Y, 10, i % 2 ? 7 : 9, i, 0, 7);
        g.fill();
      });
      const [X, Y] = mid(vine[0]!);
      g.fillStyle = "#0a1a0a";
      g.fillRect(X - 5 + dir.x * 4, Y - 3 + dir.y * 4, 3, 3);
      g.fillRect(X + 2 + dir.x * 4, Y - 3 + dir.y * 4, 3, 3);
      text(g, `${vine.length} FEET OF KUDZU`, W / 2, 20, 16, "#7dff6a");
    },
    key: (c, d) => stick.key(c, d),
    point: (x, y, k) => stick.point(x, y, k),
    tickets: () => Math.min(30, Math.floor(m.score / 7)),
  };
  return m;
}

// ---------------------------------------------------------------- Moon Over Memphis

export function lander(): Mini {
  let ground: number[] = [];
  let pads: { i: number; n: number; pay: number }[] = [];
  const ship = { x: 60, y: 40, vx: 30, vy: 0, a: 0 };
  let fuel = 100;
  let lives = 3;
  let site = 0;
  let pause = 0;
  let news = "";
  const N = 48;
  const lay = () => {
    site++;
    ground = Array.from({ length: N + 1 }, (_, i) => 292 + Math.sin(i * 0.7 + site) * 22 + Math.sin(i * 1.9 + site * 3) * 14);
    pads = [
      { i: 5 + (site % 3) * 2, n: 5, pay: 1 },
      { i: 22 + (site % 4) * 2, n: 4, pay: 2 },
      { i: 38 + (site % 3), n: 3, pay: 4 },
    ];
    for (const p of pads) for (let k = 0; k <= p.n; k++) ground[p.i + k] = ground[p.i]!;
  };
  const start = () => {
    Object.assign(ship, { x: rand(50, W - 50), y: 36, vx: rand(-26, 26), vy: 0, a: 0 });
    fuel = Math.min(100, fuel + 45);
  };
  lay();
  start();
  const stick = joy();
  const m: Mini = {
    score: 0,
    over: false,
    left: -1,
    update(dt) {
      if (m.over) return;
      if (pause > 0) {
        pause -= dt;
        if (pause <= 0) {
          if (lives <= 0) m.over = true;
          else start();
        }
        return;
      }
      ship.a += (stick.x * 0.95 - ship.a) * Math.min(1, dt * 6);
      if ((stick.y < 0 || stick.fire) && fuel > 0) {
        fuel -= 14 * dt;
        ship.vx += Math.sin(ship.a) * 62 * dt;
        ship.vy -= Math.cos(ship.a) * 62 * dt;
      }
      ship.vy += 21 * dt;
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (ship.x < 10 || ship.x > W - 10) {
        ship.vx *= -0.6;
        ship.x = Math.max(10, Math.min(W - 10, ship.x));
      }
      const step = W / N;
      const at = Math.max(0, Math.min(N - 1, Math.floor(ship.x / step)));
      const y = ground[at]! + (ground[at + 1]! - ground[at]!) * (ship.x / step - at);
      if (ship.y < y - 11) return;
      const pad = pads.find((p) => ship.x > p.i * step + 5 && ship.x < (p.i + p.n) * step - 5);
      const soft = ship.vy < 34 && Math.abs(ship.vx) < 17 && Math.abs(ship.a) < 0.3;
      ship.y = y - 11;
      if (pad && soft) {
        const pay = 20 * pad.pay + Math.floor(fuel / 5);
        m.score += pay;
        news = ship.vy < 14 ? `LIKE A FEATHER  +${pay + 10}` : `DOWN SAFE  +${pay}`;
        if (ship.vy < 14) m.score += 10;
        lay();
      } else {
        lives--;
        news = pad ? "TOO FAST" : "THAT'S NOT A PAD";
      }
      pause = 1.5;
    },
    draw(g) {
      night(g, 9);
      g.fillStyle = "#e8e0c8";
      g.beginPath();
      g.arc(400, 70, 26, 0, 7);
      g.fill();
      const step = W / N;
      g.fillStyle = "#3a3f4e";
      g.beginPath();
      g.moveTo(0, H);
      ground.forEach((y, i) => g.lineTo(i * step, y));
      g.lineTo(W, H);
      g.fill();
      for (const p of pads) {
        const y = ground[p.i]!;
        g.fillStyle = "#39ff14";
        g.fillRect(p.i * step, y - 3, p.n * step, 5);
        text(g, `x${p.pay}`, (p.i + p.n / 2) * step, y + 16, 13, "#39ff14");
      }
      g.save();
      g.translate(ship.x, ship.y);
      g.rotate(ship.a);
      // A pyramid with legs: what else would Memphis send.
      g.fillStyle = "#b8c4d8";
      g.beginPath();
      g.moveTo(0, -13);
      g.lineTo(10, 4);
      g.lineTo(-10, 4);
      g.fill();
      g.strokeStyle = "#ffd23a";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-6, 4);
      g.lineTo(-10, 11);
      g.moveTo(6, 4);
      g.lineTo(10, 11);
      g.stroke();
      if (pause <= 0 && (stick.y < 0 || stick.fire) && fuel > 0) {
        g.fillStyle = "#ff8a3a";
        g.beginPath();
        g.moveTo(-4, 5);
        g.lineTo(0, 16 + Math.random() * 10);
        g.lineTo(4, 5);
        g.fill();
      }
      g.restore();
      hearts(g, lives);
      text(g, `FUEL ${Math.max(0, Math.ceil(fuel))}`, W - 14, 18, 14, fuel < 20 ? "#ff5a5a" : "#ffd23a", "right");
      text(g, `DOWN ${Math.round(ship.vy)}   ACROSS ${Math.round(Math.abs(ship.vx))}`, W / 2, 18, 13, ship.vy < 34 && Math.abs(ship.vx) < 17 ? "#7dff6a" : "#ff8a5a");
      if (pause > 0) text(g, news, W / 2, 150, 26, news.includes("+") ? "#7dff6a" : "#ff5a5a");
    },
    key: (c, d) => stick.key(c, d),
    point: (x, y, k) => stick.point(x, y, k),
    tickets: () => Math.min(30, Math.floor(m.score / 9)),
  };
  return m;
}

// ---------------------------------------------------------------- River Hawk

export function hawk(): Mini {
  type Foe = { x: number; y: number; y0: number; kind: 0 | 1 | 2; hp: number; t: number };
  const foes: Foe[] = [];
  const mine: { x: number; y: number }[] = [];
  const theirs: { x: number; y: number; vx: number; vy: number }[] = [];
  const pops: { x: number; y: number; t: number }[] = [];
  const gifts: { x: number; y: number }[] = [];
  let x = 70;
  let y = H / 2;
  let t = 0;
  let next = 1;
  let cool = 0;
  let lives = 3;
  let safe = 1.5;
  let power = 1;
  let drop = 0;
  const stick = joy();
  const m: Mini = {
    score: 0,
    over: false,
    left: 75,
    update(dt) {
      if (m.over) return;
      t += dt;
      m.left -= dt;
      safe -= dt;
      cool -= dt;
      next -= dt;
      if (m.left <= 0) {
        m.left = 0;
        m.score += lives * 20;
        m.over = true;
        return;
      }
      x = Math.max(24, Math.min(W * 0.7, x + stick.x * 210 * dt));
      y = Math.max(24, Math.min(H - 62, y + stick.y * 210 * dt));
      if (cool <= 0) {
        cool = 0.17;
        for (let i = 0; i < power; i++) mine.push({ x: x + 22, y: y + (i - (power - 1) / 2) * 12 });
      }
      if (next <= 0) {
        const kind = (Math.random() < 0.16 + t * 0.002 ? 2 : Math.random() < 0.45 ? 1 : 0) as 0 | 1 | 2;
        const y0 = rand(50, H - 100);
        for (let i = 0; i < (kind === 0 ? 4 : 1); i++) foes.push({ x: W + 30 + i * 34, y: y0, y0, kind, hp: [1, 2, 6][kind]!, t: i * 0.3 });
        next = Math.max(0.55, 1.5 - t * 0.012);
      }
      for (const b of mine) b.x += 430 * dt;
      for (const b of theirs) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (const p of pops) p.t -= dt;
      for (const f of gifts) {
        f.x -= 60 * dt;
        if (Math.hypot(f.x - x, f.y - y) < 24) {
          f.x = -99;
          power = Math.min(3, power + 1);
          m.score += 5;
        }
      }
      const ouch = () => {
        if (safe > 0) return;
        lives--;
        safe = 1.8;
        power = Math.max(1, power - 1);
        pops.push({ x, y, t: 0.5 });
        if (lives <= 0) m.over = true;
      };
      for (const f of foes) {
        f.t += dt;
        f.x -= [130, 95, 50][f.kind]! * dt;
        f.y = f.y0 + Math.sin(f.t * [4, 2, 1][f.kind]!) * [34, 60, 24][f.kind]!;
        const r = [13, 15, 25][f.kind]!;
        for (const b of mine)
          if (Math.abs(b.x - f.x) < r + 4 && Math.abs(b.y - f.y) < r) {
            b.x = W + 99;
            if (--f.hp > 0) continue;
            m.score += [3, 6, 18][f.kind]!;
            pops.push({ x: f.x, y: f.y, t: 0.35 });
            if (++drop % 9 === 0) gifts.push({ x: f.x, y: f.y });
            f.x = -999;
            break;
          }
        if (f.kind && f.x > x && f.x < W && Math.random() < dt * (f.kind === 2 ? 1.3 : 0.5)) {
          const d = Math.hypot(x - f.x, y - f.y) || 1;
          theirs.push({ x: f.x, y: f.y, vx: ((x - f.x) / d) * 170, vy: ((y - f.y) / d) * 170 });
        }
        if (Math.hypot(f.x - x, f.y - y) < r + 10) ouch();
      }
      for (const b of theirs)
        if (Math.hypot(b.x - x, b.y - y) < 12) {
          b.x = -99;
          ouch();
        }
      cull(mine, (b) => b.x > W + 20);
      cull(theirs, (b) => b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20);
      cull(foes, (f) => f.x < -40);
      cull(pops, (p) => p.t <= 0);
      cull(gifts, (p) => p.x < -20);
    },
    draw(g) {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#1a1046");
      sky.addColorStop(0.7, "#e0563a");
      sky.addColorStop(1, "#ffb03a");
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      // The bluff, the M of the bridge going by, and the river under it.
      g.strokeStyle = "rgba(20,10,40,0.75)";
      g.lineWidth = 5;
      const bx = wrap(-t * 26, 760) - 200;
      for (const k of [0, 90]) {
        g.beginPath();
        g.arc(bx + 45 + k, H - 40, 45, Math.PI, 0);
        g.stroke();
      }
      g.fillStyle = "rgba(20,10,40,0.6)";
      for (let i = 0; i < 16; i++) {
        const X = wrap(i * 53 - t * 40, W + 60) - 50;
        const h = 24 + ((i * 37) % 60);
        g.fillRect(X, H - 40 - h, 34, h);
      }
      g.fillStyle = "#3a2030";
      g.fillRect(0, H - 40, W, 40);
      g.fillStyle = "rgba(255,190,110,0.4)";
      for (let i = 0; i < 12; i++) g.fillRect(wrap(i * 61 - t * 90, W + 40) - 30, H - 34 + ((i * 7) % 28), 26, 2);
      for (const f of foes) {
        g.fillStyle = ["#7a1e4a", "#2a2050", "#40161a"][f.kind]!;
        const r = [13, 15, 25][f.kind]!;
        g.beginPath();
        g.ellipse(f.x, f.y, r, r * 0.6, 0, 0, 7);
        g.fill();
        g.fillStyle = "#ff5a5a";
        g.fillRect(f.x - r * 0.6, f.y - 3, 5, 5);
        g.fillStyle = "rgba(255,255,255,0.5)";
        g.fillRect(f.x - 2, f.y - r * 0.6 - (Math.floor(f.t * 20) % 2 ? 9 : 4), r, 3);
      }
      g.fillStyle = "#fff6a0";
      for (const b of mine) g.fillRect(b.x - 7, b.y - 2, 14, 4);
      g.fillStyle = "#ff3a6a";
      for (const b of theirs) g.fillRect(b.x - 4, b.y - 4, 8, 8);
      for (const p of gifts) text(g, "♪", p.x, p.y, 26, "#39ff14");
      for (const p of pops) {
        g.fillStyle = `rgba(255,220,120,${p.t * 2})`;
        g.beginPath();
        g.arc(p.x, p.y, 30 - p.t * 40, 0, 7);
        g.fill();
      }
      if (safe <= 0 || Math.floor(safe * 9) % 2) {
        g.fillStyle = "#e8e2d2";
        g.beginPath();
        g.moveTo(x + 22, y);
        g.lineTo(x - 14, y - 7);
        g.lineTo(x - 18, y + 6);
        g.fill();
        g.fillStyle = "#14a03a";
        g.beginPath();
        g.moveTo(x + 4, y);
        g.lineTo(x - 14, y + 16);
        g.lineTo(x - 8, y);
        g.lineTo(x - 18, y - 16);
        g.fill();
      }
      hearts(g, lives);
    },
    key: (c, d) => stick.key(c, d),
    point: (px, py, k) => stick.point(px, py, k),
    tickets: () => Math.min(30, Math.floor(m.score / 11)),
  };
  return m;
}
