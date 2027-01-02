import { Clock, TIME_UP, type Outcome, type TableGame } from "./types";

// ---------------------------------------------------------------- tic-tac-toe

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export type TicView = { cells: number[]; turn: number; line: number[] | null };

/** Three in a row. Seat 0 is X and goes first. Cells hold 0 for empty, 1 for X, 2 for O. */
export class TicTacToe implements TableGame<number, TicView> {
  private cells: number[] = Array(9).fill(0);
  private side = 0;

  constructor(private rand: () => number = Math.random) {}

  turn() {
    return this.side;
  }

  auto() {
    return false;
  }

  private line(cells = this.cells) {
    for (const l of LINES) if (cells[l[0]] && cells[l[0]] === cells[l[1]] && cells[l[0]] === cells[l[2]]) return l;
    return null;
  }

  outcome(): Outcome | null {
    const l = this.line();
    if (l) return { winner: this.cells[l[0]]! - 1, text: "Three in a row." };
    if (this.cells.every((c) => c)) return { winner: -1, text: "Cat's game: nobody takes it." };
    return null;
  }

  view(): TicView {
    const l = this.line();
    return { cells: [...this.cells], turn: this.side, line: l ? [...l] : null };
  }

  play(cell: number) {
    if (this.outcome() || !Number.isInteger(cell) || cell < 0 || cell > 8 || this.cells[cell]) return false;
    this.cells[cell] = this.side + 1;
    this.side = 1 - this.side;
    return true;
  }

  /** The best the side to move can do from here: 1 win, 0 draw, -1 loss. */
  private best(cells: number[], side: number): number {
    const l = this.line(cells);
    if (l) return cells[l[0]] === side + 1 ? 1 : -1;
    if (cells.every((c) => c)) return 0;
    let top = -2;
    for (let i = 0; i < 9; i++) {
      if (cells[i]) continue;
      cells[i] = side + 1;
      top = Math.max(top, -this.best(cells, 1 - side));
      cells[i] = 0;
      if (top === 1) break;
    }
    return top;
  }

  think(level: number) {
    const open = this.cells.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
    if (!open.length) return null;
    // An easy player looks away now and then; a sharp one never does.
    const slip = level <= 0 ? 0.35 : level === 1 ? 0.1 : 0;
    const cells = [...this.cells];
    if (this.rand() < slip) return open[Math.floor(this.rand() * open.length)]!;
    let top = -Infinity;
    let picks: number[] = [];
    for (const i of open) {
      cells[i] = this.side + 1;
      let v = -this.best(cells, 1 - this.side) * 100;
      // Every square may draw with good play, so take the one with the most wrong answers to it.
      if (v === 0) for (const j of open) {
        if (cells[j]) continue;
        cells[j] = 2 - this.side;
        if (this.best(cells, this.side) === 1) v++;
        cells[j] = 0;
      }
      cells[i] = 0;
      if (v > top) {
        top = v;
        picks = [i];
      } else if (v === top) picks.push(i);
    }
    return picks[Math.floor(this.rand() * picks.length)]!;
  }
}

// ---------------------------------------------------------------- four in a row

const COLS = 7;
const ROWS = 6;

export type FourView = { cols: number[][]; turn: number; line: [number, number][] | null; last: [number, number] | null };

/** Four in a row on a 7 by 6 rack. Seat 0 is red and drops first. A column lists its discs from the bottom up. */
export class FourInARow implements TableGame<number, FourView> {
  private cols: number[][] = Array.from({ length: COLS }, () => []);
  private side = 0;
  private last: [number, number] | null = null;

  constructor(private rand: () => number = Math.random) {}

  turn() {
    return this.side;
  }

  auto() {
    return false;
  }

  private at(c: number, r: number) {
    return this.cols[c]?.[r] ?? 0;
  }

  private line(): [number, number][] | null {
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const v = this.at(c, r);
        if (!v) continue;
        for (const [dc, dr] of [
          [1, 0],
          [0, 1],
          [1, 1],
          [1, -1],
        ] as const) {
          const run: [number, number][] = [[c, r]];
          for (let k = 1; k < 4; k++) {
            if (this.at(c + dc * k, r + dr * k) !== v) break;
            run.push([c + dc * k, r + dr * k]);
          }
          if (run.length === 4) return run;
        }
      }
    }
    return null;
  }

  outcome(): Outcome | null {
    const l = this.line();
    if (l) return { winner: this.at(l[0]![0], l[0]![1]) - 1, text: "Four in a row." };
    if (this.cols.every((c) => c.length >= ROWS)) return { winner: -1, text: "The rack is full: a draw." };
    return null;
  }

  view(): FourView {
    return { cols: this.cols.map((c) => [...c]), turn: this.side, line: this.line(), last: this.last };
  }

  play(col: number) {
    if (this.outcome() || !Number.isInteger(col) || col < 0 || col >= COLS || this.cols[col]!.length >= ROWS) return false;
    this.cols[col]!.push(this.side + 1);
    this.last = [col, this.cols[col]!.length - 1];
    this.side = 1 - this.side;
    return true;
  }

  think(level: number) {
    const open = ORDER.filter((c) => this.cols[c]!.length < ROWS);
    if (!open.length) return null;
    const rack = new Rack(this.cols, this.side);
    // Easy sees a four that is there to be made or stopped, most of the time, and little else.
    if (level <= 0) {
      if (this.rand() < 0.18) return open[Math.floor(this.rand() * open.length)]!;
      return rack.pick(2, new Clock(1000), this.rand);
    }
    return rack.pick(level === 1 ? 5 : 30, new Clock(), this.rand);
  }
}

/** The middle first: it is in the most fours. */
const ORDER = [3, 2, 4, 1, 5, 0, 6];

/** Every run of four cells, by cell number (seven to a row, from the bottom), and which runs each cell is in. */
const RUNS: number[][] = [];
const RUNS_AT: number[][] = Array.from({ length: COLS * ROWS }, () => []);
for (let c = 0; c < COLS; c++)
  for (let r = 0; r < ROWS; r++)
    for (const [dc, dr] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ] as const) {
      const ec = c + dc * 3;
      const er = r + dr * 3;
      if (ec >= COLS || er >= ROWS || er < 0) continue;
      const run = [0, 1, 2, 3].map((k) => (r + dr * k) * COLS + c + dc * k);
      for (const i of run) RUNS_AT[i]!.push(RUNS.length);
      RUNS.push(run);
    }

/** The rack as a computer player turns it over in its head: a running count of every four, so a drop costs next to nothing to try. */
class Rack {
  private high = new Int8Array(COLS);
  private at = new Int8Array(COLS * ROWS);
  /** Discs of each colour in each run. */
  private mine = [new Int8Array(RUNS.length), new Int8Array(RUNS.length)] as const;
  private down = 0;
  private side: number;
  private seen = new Map<string, { d: number; v: number; f: number; c: number }>();
  private clock!: Clock;

  constructor(cols: number[][], side: number) {
    this.side = side;
    cols.forEach((col, c) => col.forEach((v) => this.drop(c, v - 1)));
  }

  /** Puts a disc in; true if it makes a four. */
  private drop(c: number, who: number) {
    const i = this.high[c]! * COLS + c;
    this.high[c]!++;
    this.at[i] = who + 1;
    this.down++;
    let four = false;
    const n = this.mine[who as 0 | 1];
    for (const r of RUNS_AT[i]!) if (++n[r]! === 4) four = true;
    return four;
  }

  private lift(c: number, who: number) {
    this.high[c]!--;
    const i = this.high[c]! * COLS + c;
    this.at[i] = 0;
    this.down--;
    for (const r of RUNS_AT[i]!) this.mine[who as 0 | 1][r]!--;
  }

  /** Threes and twos still open. A three whose gap is on a row that suits the side holding it decides endgames. */
  private score() {
    const a = this.mine[0];
    const b = this.mine[1];
    let t = 0;
    for (let r = 0; r < RUNS.length; r++) {
      const x = a[r]!;
      const y = b[r]!;
      if ((x && y) || (!x && !y)) continue;
      const n = x || y;
      let w = n === 3 ? 30 : n === 2 ? 6 : 1;
      if (n === 3) {
        const gap = RUNS[r]!.find((i) => !this.at[i])!;
        const row = Math.floor(gap / COLS);
        // Red moves first and so gets the first, third and fifth rows when the rack fills up; yellow the others.
        if (row % 2 === (x ? 0 : 1)) w += 26;
      }
      t += x ? w : -w;
    }
    return this.side === 0 ? t : -t;
  }

  private search(depth: number, alpha: number, beta: number): number {
    this.clock.tick();
    if (this.down === COLS * ROWS) return 0;
    if (depth <= 0) return this.score();
    const key = String.fromCharCode(...this.at.subarray(0, 42)) + this.side;
    const was = this.seen.get(key);
    if (was && was.d >= depth) {
      if (was.f === 0) return was.v;
      if (was.f === 1 && was.v >= beta) return was.v;
      if (was.f === 2 && was.v <= alpha) return was.v;
    }
    const a0 = alpha;
    let top = -Infinity;
    let best = -1;
    const me = this.side;
    for (const c of was ? [was.c, ...ORDER.filter((q) => q !== was.c)] : ORDER) {
      if (c < 0 || this.high[c]! >= ROWS) continue;
      const four = this.drop(c, me);
      this.side = 1 - me;
      let v: number;
      try {
        v = four ? 100000 - this.down : -this.search(depth - 1, -beta, -alpha);
      } finally {
        this.side = me;
        this.lift(c, me);
      }
      if (v > top) {
        top = v;
        best = c;
      }
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    this.seen.set(key, { d: depth, v: top, f: top >= beta ? 1 : top <= a0 ? 2 : 0, c: best });
    return top;
  }

  /** Looks one drop further each time round until the time is gone or the end is in sight. */
  pick(most: number, clock: Clock, rand: () => number) {
    this.clock = clock;
    const me = this.side;
    let order = ORDER.filter((c) => this.high[c]! < ROWS);
    let choice = order[0]!;
    for (let depth = 1; depth <= Math.min(most, COLS * ROWS - this.down); depth++) {
      const got: { c: number; v: number }[] = [];
      try {
        for (const c of order) {
          const four = this.drop(c, me);
          this.side = 1 - me;
          try {
            got.push({ c, v: four ? 100000 - this.down : -this.search(depth - 1, -Infinity, Infinity) });
          } finally {
            this.side = me;
            this.lift(c, me);
          }
        }
      } catch (e) {
        if (e !== TIME_UP) throw e;
        break;
      }
      got.sort((p, q) => q.v - p.v);
      order = got.map((g) => g.c);
      const even = got.filter((g) => g.v === got[0]!.v);
      choice = even[Math.floor(rand() * even.length)]!.c;
      if (Math.abs(got[0]!.v) > 90000) break;
    }
    return choice;
  }
}
