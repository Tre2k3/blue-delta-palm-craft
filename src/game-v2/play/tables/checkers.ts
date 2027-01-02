import { Clock, TIME_UP, type Outcome, type TableGame } from "./types";

/** One hop: a step to the next square, or a jump over a piece. */
export type Hop = { from: number; to: number; over?: number };

export type CheckersView = {
  /** 64 squares, row 0 at the top. 0 empty, 1 and 2 seat 0's man and king, 3 and 4 seat 1's. */
  cells: number[];
  turn: number;
  /** Every hop the side to move may make. */
  hops: Hop[];
  /** The piece that has to keep jumping, or -1. */
  chain: number;
  last: Hop | null;
  count: [number, number];
};

const owner = (v: number) => (v === 0 ? -1 : v <= 2 ? 0 : 1);
const king = (v: number) => v === 2 || v === 4;

/**
 * American checkers. Seat 0 starts at the bottom and moves up the board, and moves first.
 * A jump has to be taken, a piece that can jump again has to, and a man that reaches the
 * far row is crowned and stops there.
 */
export class Checkers implements TableGame<Hop, CheckersView> {
  private cells: number[] = Array(64).fill(0);
  private side = 0;
  private chain = -1;
  private last: Hop | null = null;
  /** Hops since the last capture or crowning: eighty with neither is a draw. */
  private quiet = 0;
  /** How often each position has stood on the board since something last changed for good. */
  private seen = new Map<string, number>();
  private again = false;

  constructor(private rand: () => number = Math.random) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 0) continue;
        if (r < 3) this.cells[r * 8 + c] = 3;
        else if (r > 4) this.cells[r * 8 + c] = 1;
      }
    }
  }

  turn() {
    return this.side;
  }

  auto() {
    return false;
  }

  private hopsFrom(i: number, jumpsOnly: boolean, out: Hop[]) {
    const v = this.cells[i]!;
    const who = owner(v);
    const r = Math.floor(i / 8);
    const c = i % 8;
    const rows = king(v) ? [-1, 1] : who === 0 ? [-1] : [1];
    for (const dr of rows) {
      for (const dc of [-1, 1]) {
        const r1 = r + dr;
        const c1 = c + dc;
        if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
        const mid = r1 * 8 + c1;
        const at = this.cells[mid]!;
        if (at === 0) {
          if (!jumpsOnly) out.push({ from: i, to: mid });
          continue;
        }
        if (owner(at) === who) continue;
        const r2 = r + dr * 2;
        const c2 = c + dc * 2;
        if (r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7 || this.cells[r2 * 8 + c2] !== 0) continue;
        out.push({ from: i, to: r2 * 8 + c2, over: mid });
      }
    }
  }

  /** What the side to move may do: jumps if there are any, otherwise steps. */
  hops(): Hop[] {
    const out: Hop[] = [];
    if (this.chain >= 0) {
      this.hopsFrom(this.chain, true, out);
      return out;
    }
    for (let i = 0; i < 64; i++) if (owner(this.cells[i]!) === this.side) this.hopsFrom(i, false, out);
    const jumps = out.filter((h) => h.over !== undefined);
    return jumps.length ? jumps : out;
  }

  private count(): [number, number] {
    let a = 0;
    let b = 0;
    for (const v of this.cells) {
      if (owner(v) === 0) a++;
      else if (owner(v) === 1) b++;
    }
    return [a, b];
  }

  outcome(): Outcome | null {
    if (this.again) return { winner: -1, text: "The same board three times over: a draw." };
    if (this.quiet >= 80) return { winner: -1, text: "Forty moves each with nothing taken: a draw." };
    if (!this.hops().length) return { winner: 1 - this.side, text: this.count()[this.side] ? "No move left on the board." : "Every piece taken." };
    return null;
  }

  view(): CheckersView {
    return { cells: [...this.cells], turn: this.side, hops: this.outcome() ? [] : this.hops(), chain: this.chain, last: this.last, count: this.count() };
  }

  /** Makes the hop and says what has to be put back to undo it. */
  private apply(h: Hop) {
    const undo = { h, piece: this.cells[h.from]!, taken: h.over === undefined ? 0 : this.cells[h.over]!, side: this.side, chain: this.chain, quiet: this.quiet, last: this.last };
    let v = undo.piece;
    this.cells[h.from] = 0;
    if (h.over !== undefined) this.cells[h.over] = 0;
    const row = Math.floor(h.to / 8);
    const crowned = !king(v) && ((this.side === 0 && row === 0) || (this.side === 1 && row === 7));
    if (crowned) v += 1;
    this.cells[h.to] = v;
    this.last = h;
    this.quiet = h.over !== undefined || crowned ? 0 : this.quiet + 1;
    this.chain = -1;
    if (h.over !== undefined && !crowned) {
      const more: Hop[] = [];
      this.hopsFrom(h.to, true, more);
      if (more.length) this.chain = h.to;
    }
    if (this.chain < 0) this.side = 1 - this.side;
    return undo;
  }

  private undo(u: ReturnType<Checkers["apply"]>) {
    this.cells[u.h.to] = 0;
    this.cells[u.h.from] = u.piece;
    if (u.h.over !== undefined) this.cells[u.h.over] = u.taken;
    this.side = u.side;
    this.chain = u.chain;
    this.quiet = u.quiet;
    this.last = u.last;
  }

  play(move: Hop) {
    if (this.outcome() || !move) return false;
    const h = this.hops().find((x) => x.from === move.from && x.to === move.to);
    if (!h) return false;
    this.apply(h);
    if (!this.quiet) this.seen.clear();
    const at = `${this.cells.join("")}:${this.side}:${this.chain}`;
    const times = (this.seen.get(at) ?? 0) + 1;
    this.seen.set(at, times);
    this.again = times >= 3;
    return true;
  }

  /** Material, how far the men have come, who holds the middle and the crown squares, and who can chase whom. */
  private score() {
    let total = 0;
    let mine = 0;
    let theirs = 0;
    let near = 0;
    const kings: number[] = [];
    for (let i = 0; i < 64; i++) {
      const v = this.cells[i]!;
      if (!v) continue;
      const who = owner(v);
      const row = i >> 3;
      const col = i & 7;
      const up = who === 0 ? 7 - row : row;
      let worth: number;
      if (king(v)) {
        worth = 160 - (Math.abs(row - 3.5) + Math.abs(col - 3.5)) * 2;
        if (who === this.side) kings.push(i);
      } else {
        worth = 100 + up * 3;
        // Two on the back row keep the other side from being crowned.
        if (up === 0) worth += col === 1 || col === 2 || col === 5 || col === 6 ? 14 : 6;
        if (col >= 2 && col <= 5 && row >= 3 && row <= 4) worth += 6;
        // Nothing left in front to stop it.
        if (up >= 4) {
          let free = true;
          for (let r = row + (who === 0 ? -1 : 1); r >= 0 && r < 8 && free; r += who === 0 ? -1 : 1)
            for (let c = Math.max(0, col - Math.abs(r - row)); c <= Math.min(7, col + Math.abs(r - row)); c++) if (this.cells[r * 8 + c] && owner(this.cells[r * 8 + c]!) !== who) free = false;
          if (free) worth += up * 6;
        }
      }
      if (who === this.side) mine += worth;
      else {
        theirs += worth;
        for (const k of kings) near += Math.max(Math.abs((k >> 3) - row), Math.abs((k & 7) - col));
      }
      total += who === this.side ? worth : -worth;
    }
    // Ahead: swap pieces off and close in. Behind: do neither.
    const lead = mine - theirs;
    total += (lead * 60) / (mine + theirs + 1);
    if (lead > 60) total -= near * 0.6;
    return total;
  }

  private clock!: Clock;
  private known = new Map<string, { d: number; v: number; f: number; m: number }>();

  private search(depth: number, alpha: number, beta: number): number {
    this.clock.tick();
    const hops = this.hops();
    if (!hops.length) return -100000 - depth;
    if (this.quiet >= 80) return 0;
    // Never judged in the middle of a swap: jumps on the board are played out first.
    if (depth <= 0 && this.chain < 0 && hops[0]!.over === undefined) return this.score();
    const key = String.fromCharCode(...this.cells) + (this.side + 2 * (this.chain + 1));
    const was = this.known.get(key);
    if (was && was.d >= depth && this.quiet < 40) {
      if (was.f === 0) return was.v;
      if (was.f === 1 && was.v >= beta) return was.v;
      if (was.f === 2 && was.v <= alpha) return was.v;
    }
    if (was) hops.sort((p, q) => Number(q.from * 64 + q.to === was.m) - Number(p.from * 64 + p.to === was.m));
    const a0 = alpha;
    let top = -Infinity;
    let best = -1;
    for (const h of hops) {
      const mover = this.side;
      const u = this.apply(h);
      let v: number;
      try {
        // A piece that goes on jumping keeps the move, so the score is not turned round.
        v = this.side === mover ? this.search(depth, alpha, beta) : -this.search(depth - 1, -beta, -alpha);
      } finally {
        this.undo(u);
      }
      if (v > top) {
        top = v;
        best = h.from * 64 + h.to;
      }
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    this.known.set(key, { d: depth, v: top, f: top >= beta ? 1 : top <= a0 ? 2 : 0, m: best });
    return top;
  }

  think(level: number) {
    let hops = this.hops();
    if (!hops.length) return null;
    if (hops.length === 1) return hops[0]!;
    if (level <= 0 && this.rand() < 0.2) return hops[Math.floor(this.rand() * hops.length)]!;
    const most = level <= 0 ? 2 : level === 1 ? 5 : 24;
    this.clock = new Clock(level <= 0 ? 1000 : undefined);
    this.known.clear();
    let choice = hops[0]!;
    for (let depth = 1; depth <= most; depth++) {
      const got: { h: Hop; v: number }[] = [];
      try {
        for (const h of hops) {
          const mover = this.side;
          const u = this.apply(h);
          try {
            got.push({ h, v: this.side === mover ? this.search(depth, -Infinity, Infinity) : -this.search(depth - 1, -Infinity, Infinity) });
          } finally {
            this.undo(u);
          }
        }
      } catch (e) {
        if (e !== TIME_UP) throw e;
        break;
      }
      got.sort((p, q) => q.v - p.v);
      hops = got.map((g) => g.h);
      const even = got.filter((g) => g.v > got[0]!.v - 0.5);
      choice = even[Math.floor(this.rand() * even.length)]!.h;
      if (Math.abs(got[0]!.v) > 90000) break;
    }
    return choice;
  }
}
