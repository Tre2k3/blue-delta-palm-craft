import { Clock, TIME_UP, type Outcome, type TableGame } from "./types";

export type ChessMove = { from: number; to: number; promo?: "q" | "r" | "b" | "n" };

export type ChessView = {
  /** 64 squares, a8 first. White is upper case, black lower, empty is "". */
  cells: string[];
  turn: number;
  check: boolean;
  moves: ChessMove[];
  last: ChessMove | null;
  /** Pieces each seat has taken. */
  taken: [string[], string[]];
};

type Undo = { m: ChessMove; piece: string; taken: string; takenAt: number; rights: number; ep: number; half: number; rookFrom: number; rookTo: number };

const START = ["r", "n", "b", "q", "k", "b", "n", "r"];
const WORTH: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const KNIGHT = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
] as const;
const DIAG = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;
const LINE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
const ALL = [...DIAG, ...LINE];

const white = (p: string) => p !== "" && p === p.toUpperCase();
const sideOf = (p: string) => (p === "" ? -1 : white(p) ? 0 : 1);

/**
 * Chess, all of it: castling, taking in passing, promotion, check, mate, stalemate, and the
 * draws by repetition, fifty moves and bare kings. Seat 0 has white, at the bottom of the board.
 */
export class Chess implements TableGame<ChessMove, ChessView> {
  private b: string[] = Array(64).fill("");
  private side = 0;
  /** Castling still allowed: 1 white king side, 2 white queen side, 4 black king side, 8 black queen side. */
  private rights = 15;
  private ep = -1;
  private half = 0;
  private last: ChessMove | null = null;
  private seen = new Map<string, number>();
  private taken: [string[], string[]] = [[], []];

  constructor(private rand: () => number = Math.random) {
    for (let c = 0; c < 8; c++) {
      this.b[c] = START[c]!;
      this.b[8 + c] = "p";
      this.b[48 + c] = "P";
      this.b[56 + c] = START[c]!.toUpperCase();
    }
    this.note();
  }

  turn() {
    return this.side;
  }

  auto() {
    return false;
  }

  private key() {
    return `${this.b.map((p) => p || ".").join("")}${this.side}${this.rights}${this.ep}`;
  }

  private note() {
    const k = this.key();
    this.seen.set(k, (this.seen.get(k) ?? 0) + 1);
  }

  /** Is the square attacked by `by`? */
  private attacked(sq: number, by: number) {
    const r = sq >> 3;
    const c = sq & 7;
    const b = this.b;
    const mine = (p: string, kind: string) => p !== "" && p.toLowerCase() === kind && sideOf(p) === by;
    // A white pawn attacks up the board, so it sits a row below the square it attacks.
    const pr = r + (by === 0 ? 1 : -1);
    if (pr >= 0 && pr < 8) {
      if (c > 0 && mine(b[pr * 8 + c - 1]!, "p")) return true;
      if (c < 7 && mine(b[pr * 8 + c + 1]!, "p")) return true;
    }
    for (const [dr, dc] of KNIGHT) {
      const r1 = r + dr;
      const c1 = c + dc;
      if (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 && mine(b[r1 * 8 + c1]!, "n")) return true;
    }
    for (const [dr, dc] of ALL) {
      const r1 = r + dr;
      const c1 = c + dc;
      if (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 && mine(b[r1 * 8 + c1]!, "k")) return true;
    }
    for (const [dirs, kind] of [
      [DIAG, "b"],
      [LINE, "r"],
    ] as const) {
      for (const [dr, dc] of dirs) {
        let r1 = r + dr;
        let c1 = c + dc;
        while (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8) {
          const p = b[r1 * 8 + c1]!;
          if (p !== "") {
            if (mine(p, kind) || mine(p, "q")) return true;
            break;
          }
          r1 += dr;
          c1 += dc;
        }
      }
    }
    return false;
  }

  private kingOf(side: number) {
    return this.b.indexOf(side === 0 ? "K" : "k");
  }

  inCheck(side = this.side) {
    return this.attacked(this.kingOf(side), 1 - side);
  }

  /** Every move the pieces can make, without asking whether it leaves the king in check. */
  private pseudo(capturesOnly = false) {
    const out: ChessMove[] = [];
    const b = this.b;
    const me = this.side;
    for (let i = 0; i < 64; i++) {
      const p = b[i]!;
      if (sideOf(p) !== me) continue;
      const r = i >> 3;
      const c = i & 7;
      const kind = p.toLowerCase();
      if (kind === "p") {
        const dir = me === 0 ? -1 : 1;
        const r1 = r + dir;
        if (r1 < 0 || r1 > 7) continue;
        const promote = r1 === 0 || r1 === 7;
        const add = (to: number) => {
          if (promote) for (const promo of ["q", "n", "r", "b"] as const) out.push({ from: i, to, promo });
          else out.push({ from: i, to });
        };
        if (!capturesOnly && b[r1 * 8 + c] === "") {
          add(r1 * 8 + c);
          const home = me === 0 ? 6 : 1;
          if (r === home && b[(r + dir * 2) * 8 + c] === "") out.push({ from: i, to: (r + dir * 2) * 8 + c });
        } else if (capturesOnly && promote && b[r1 * 8 + c] === "") add(r1 * 8 + c);
        for (const dc of [-1, 1]) {
          const c1 = c + dc;
          if (c1 < 0 || c1 > 7) continue;
          const to = r1 * 8 + c1;
          if ((b[to] !== "" && sideOf(b[to]!) !== me) || to === this.ep) add(to);
        }
        continue;
      }
      const step = kind === "n" ? KNIGHT : kind === "k" ? ALL : null;
      if (step) {
        for (const [dr, dc] of step) {
          const r1 = r + dr;
          const c1 = c + dc;
          if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
          const t = b[r1 * 8 + c1]!;
          if (t === "" ? !capturesOnly : sideOf(t) !== me) out.push({ from: i, to: r1 * 8 + c1 });
        }
      } else {
        const dirs = kind === "b" ? DIAG : kind === "r" ? LINE : ALL;
        for (const [dr, dc] of dirs) {
          let r1 = r + dr;
          let c1 = c + dc;
          while (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8) {
            const t = b[r1 * 8 + c1]!;
            if (t === "") {
              if (!capturesOnly) out.push({ from: i, to: r1 * 8 + c1 });
            } else {
              if (sideOf(t) !== me) out.push({ from: i, to: r1 * 8 + c1 });
              break;
            }
            r1 += dr;
            c1 += dc;
          }
        }
      }
      if (kind === "k" && !capturesOnly) {
        // Castling: the squares between are empty, and the king does not start on, cross or land on an attacked square.
        const row = me === 0 ? 56 : 0;
        const ks = me === 0 ? 1 : 4;
        const qs = me === 0 ? 2 : 8;
        if (i === row + 4 && !this.attacked(i, 1 - me)) {
          if (this.rights & ks && b[row + 5] === "" && b[row + 6] === "" && b[row + 7] === (me === 0 ? "R" : "r") && !this.attacked(row + 5, 1 - me) && !this.attacked(row + 6, 1 - me)) out.push({ from: i, to: row + 6 });
          if (this.rights & qs && b[row + 3] === "" && b[row + 2] === "" && b[row + 1] === "" && b[row] === (me === 0 ? "R" : "r") && !this.attacked(row + 3, 1 - me) && !this.attacked(row + 2, 1 - me)) out.push({ from: i, to: row + 2 });
        }
      }
    }
    return out;
  }

  private make(m: ChessMove): Undo {
    const b = this.b;
    const piece = b[m.from]!;
    const kind = piece.toLowerCase();
    const me = this.side;
    let takenAt = m.to;
    if (kind === "p" && m.to === this.ep) takenAt = m.to + (me === 0 ? 8 : -8);
    const u: Undo = { m, piece, taken: b[takenAt]!, takenAt, rights: this.rights, ep: this.ep, half: this.half, rookFrom: -1, rookTo: -1 };
    b[takenAt] = "";
    b[m.from] = "";
    b[m.to] = m.promo ? (me === 0 ? m.promo.toUpperCase() : m.promo) : piece;
    if (kind === "k" && Math.abs(m.to - m.from) === 2) {
      u.rookFrom = m.to > m.from ? m.to + 1 : m.to - 2;
      u.rookTo = m.to > m.from ? m.to - 1 : m.to + 1;
      b[u.rookTo] = b[u.rookFrom]!;
      b[u.rookFrom] = "";
    }
    this.ep = kind === "p" && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1;
    // A king or rook that moves, or a rook taken at home, ends that side's castling there.
    if (kind === "k") this.rights &= me === 0 ? ~3 : ~12;
    for (const sq of [m.from, m.to]) {
      if (sq === 63) this.rights &= ~1;
      else if (sq === 56) this.rights &= ~2;
      else if (sq === 7) this.rights &= ~4;
      else if (sq === 0) this.rights &= ~8;
    }
    this.half = kind === "p" || u.taken !== "" ? 0 : this.half + 1;
    this.side = 1 - me;
    return u;
  }

  private unmake(u: Undo) {
    const b = this.b;
    this.side = 1 - this.side;
    b[u.m.from] = u.piece;
    b[u.m.to] = "";
    b[u.takenAt] = u.taken;
    if (u.rookFrom >= 0) {
      b[u.rookFrom] = b[u.rookTo]!;
      b[u.rookTo] = "";
    }
    this.rights = u.rights;
    this.ep = u.ep;
    this.half = u.half;
  }

  private legal(capturesOnly = false) {
    const me = this.side;
    return this.pseudo(capturesOnly).filter((m) => {
      const u = this.make(m);
      const ok = !this.attacked(this.kingOf(me), 1 - me);
      this.unmake(u);
      return ok;
    });
  }

  /** Legal moves for the side to move. For the screen, promotions are folded to the queen. */
  moves() {
    return this.legal();
  }

  private bare() {
    const left = this.b.filter((p) => p !== "" && p.toLowerCase() !== "k").map((p) => p.toLowerCase());
    return left.length === 0 || (left.length === 1 && (left[0] === "n" || left[0] === "b"));
  }

  outcome(): Outcome | null {
    if (!this.legal().length) return this.inCheck() ? { winner: 1 - this.side, text: "Checkmate." } : { winner: -1, text: "Stalemate: a draw." };
    if (this.bare()) return { winner: -1, text: "Not enough left to mate with: a draw." };
    if (this.half >= 100) return { winner: -1, text: "Fifty moves with nothing taken and no pawn moved: a draw." };
    if ((this.seen.get(this.key()) ?? 0) >= 3) return { winner: -1, text: "The same position three times: a draw." };
    return null;
  }

  view(): ChessView {
    const over = this.outcome();
    return { cells: [...this.b], turn: this.side, check: this.inCheck(), moves: over ? [] : this.legal(), last: this.last, taken: [[...this.taken[0]], [...this.taken[1]]] };
  }

  play(move: ChessMove) {
    if (!move || this.outcome()) return false;
    const want = move.promo ?? "q";
    const m = this.legal().find((x) => x.from === move.from && x.to === move.to && (!x.promo || x.promo === want));
    if (!m) return false;
    const mover = this.side;
    const u = this.make(m);
    if (u.taken) this.taken[mover].push(u.taken);
    this.last = m;
    this.note();
    return true;
  }

  /** Material and where it stands: pawns past everyone, bishops in pairs, rooks on open files, a king behind its own. */
  private score() {
    const b = this.b;
    let total = 0;
    let heavy = 0;
    // The rank of each side's furthest-back pawn on each file, counted from its own end.
    const back = [Array<number>(10).fill(9), Array<number>(10).fill(9)] as const;
    const count = [Array<number>(10).fill(0), Array<number>(10).fill(0)] as const;
    const bishops = [0, 0];
    for (let i = 0; i < 64; i++) {
      const p = b[i]!;
      if (p === "") continue;
      const who = sideOf(p) as 0 | 1;
      const kind = p.toLowerCase();
      if (kind === "p") {
        const up = who === 0 ? 7 - (i >> 3) : i >> 3;
        const f = (i & 7) + 1;
        back[who][f] = Math.min(back[who][f]!, up);
        count[who][f]!++;
      } else if (kind === "b") bishops[who]!++;
      if (kind !== "p" && kind !== "k") heavy += WORTH[kind]!;
    }
    // 1 with everything on the board, 0 when only kings and pawns are left.
    const full = Math.min(1, heavy / 6200);
    for (let i = 0; i < 64; i++) {
      const p = b[i]!;
      if (p === "") continue;
      const who = sideOf(p) as 0 | 1;
      const kind = p.toLowerCase();
      const r = i >> 3;
      const c = i & 7;
      const f = c + 1;
      const up = who === 0 ? 7 - r : r;
      const mid = 3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5));
      let v = WORTH[kind]!;
      if (kind === "p") {
        v += (up - 1) * (4 + 6 * (1 - full)) + (c === 3 || c === 4 ? (up >= 3 ? 16 : 0) : 0);
        if (count[who][f]! > 1) v -= 9;
        if (!count[who][f - 1] && !count[who][f + 1]) v -= 11;
        // Past: no pawn of the other side ahead of it here or on either side.
        if ([f - 1, f, f + 1].every((q) => !count[1 - who]![q] || 7 - back[1 - who]![q]! <= up)) v += [0, 4, 8, 18, 38, 70, 120, 0][up]! * (1.25 - full * 0.5);
      } else if (kind === "n") v += mid * 9 - (up === 0 ? 12 : 0);
      else if (kind === "b") v += mid * 5 - (up === 0 ? 10 : 0) + (bishops[who]! > 1 ? 16 : 0);
      else if (kind === "r") v += (up === 6 ? 18 : 0) + (!count[who][f] ? (!count[1 - who]![f] ? 20 : 10) : 0);
      else if (kind === "q") v += mid * 2;
      else {
        v += (mid * 12 - 8) * (1 - full) - (mid * 14 + up * 12) * full;
        // Pawns in front of a king that has tucked itself away.
        if (up === 0 && (c <= 2 || c >= 6)) {
          v += 14 * full;
          for (const q of [f - 1, f, f + 1]) if (q >= 1 && q <= 8) v += (back[who][q]! <= 2 ? 9 : -8) * full;
        }
      }
      total += who === this.side ? v : -v;
    }
    return total + 8;
  }

  private clock!: Clock;
  private known = new Map<string, { d: number; v: number; f: number; m: number }>();
  /** Quiet moves that have refuted something before, by square from and to. */
  private good = new Int32Array(4096);

  /** The move that was best here last time first, then takes, the biggest prize with the smallest piece, then what has worked elsewhere. */
  private order(moves: ChessMove[], first = -1) {
    const b = this.b;
    const rank = (m: ChessMove) => {
      const id = m.from * 64 + m.to;
      if (id === first && (!m.promo || m.promo === "q")) return 1e9;
      const prize = b[m.to] !== "" ? 1e6 + WORTH[b[m.to]!.toLowerCase()]! * 10 - WORTH[b[m.from]!.toLowerCase()]! : 0;
      return prize + (m.promo === "q" ? 2e6 : 0) || Math.min(9e5, this.good[id]!);
    };
    return moves
      .map((m) => ({ m, r: rank(m) }))
      .sort((x, y) => y.r - x.r)
      .map((x) => x.m);
  }

  /** Plays the takes out before judging, so a piece left hanging is seen. */
  private quiet(alpha: number, beta: number, depth: number): number {
    this.clock.tick();
    const stand = this.score();
    if (depth === 0 || stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const me = this.side;
    for (const m of this.order(this.pseudo(true))) {
      // Not worth looking at if even winning the piece for nothing would leave us short.
      if (stand + (WORTH[this.b[m.to]!.toLowerCase()] ?? 100) + 180 + (m.promo ? 800 : 0) < alpha) continue;
      const u = this.make(m);
      let v = -Infinity;
      try {
        if (!this.attacked(this.kingOf(me), 1 - me)) v = -this.quiet(-beta, -alpha, depth - 1);
      } finally {
        this.unmake(u);
      }
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  private search(depth: number, alpha: number, beta: number, ply: number, skip = false): number {
    this.clock.tick();
    if (this.half >= 100 || (this.half > 3 && (this.seen.get(this.key()) ?? 0) >= 2)) return 0;
    const check = this.inCheck();
    // A check is seen through before anything is judged.
    if (check && ply < 24) depth++;
    if (depth <= 0) return this.quiet(alpha, beta, 6);
    const key = this.key();
    const was = this.known.get(key);
    if (was && was.d >= depth) {
      if (was.f === 0) return was.v;
      if (was.f === 1 && was.v >= beta) return was.v;
      if (was.f === 2 && was.v <= alpha) return was.v;
    }
    const me = this.side;
    // If doing nothing at all would still be too good for them, this line is not one they will allow.
    if (depth >= 3 && !check && !skip && this.b.some((p) => p !== "" && sideOf(p) === me && !"pk".includes(p.toLowerCase()))) {
      const ep = this.ep;
      this.side = 1 - me;
      this.ep = -1;
      let v: number;
      try {
        v = -this.search(depth - 3, -beta, -beta + 1, ply + 1, true);
      } finally {
        this.side = me;
        this.ep = ep;
      }
      if (v >= beta && v < 90000) return v;
    }
    const a0 = alpha;
    let top = -Infinity;
    let best = -1;
    let n = 0;
    for (const m of this.order(this.pseudo(false), was?.m)) {
      const plain = this.b[m.to] === "" && !m.promo;
      const u = this.make(m);
      let v: number;
      try {
        if (this.attacked(this.kingOf(me), 1 - me)) continue;
        n++;
        // Moves far down the list get a shorter look first, and a full one only if they surprise.
        if (n > 4 && depth >= 3 && plain && !check) {
          v = -this.search(depth - 2, -alpha - 1, -alpha, ply + 1);
          if (v > alpha) v = -this.search(depth - 1, -beta, -alpha, ply + 1);
        } else v = -this.search(depth - 1, -beta, -alpha, ply + 1);
      } finally {
        this.unmake(u);
      }
      if (v > top) {
        top = v;
        best = m.from * 64 + m.to;
      }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (plain) this.good[m.from * 64 + m.to]! += depth * depth;
        break;
      }
    }
    if (!n) return check ? -100000 + ply : 0;
    this.known.set(key, { d: depth, v: top, f: top >= beta ? 1 : top <= a0 ? 2 : 0, m: best });
    return top;
  }

  think(level: number) {
    let moves = this.order(this.legal().filter((m) => !m.promo || m.promo === "q"));
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0]!;
    // Easy lets one go by now and then, but does not walk past a mate or a free queen every other move.
    if (level <= 0 && this.rand() < 0.16) return moves[Math.floor(this.rand() * moves.length)]!;
    const most = level <= 0 ? 1 : level === 1 ? 3 : 12;
    this.clock = new Clock(level <= 0 ? 1000 : undefined);
    this.known.clear();
    this.good.fill(0);
    let choice = moves[0]!;
    // Any of the near-equals in the opening, so no two games start the same.
    const loose = this.seen.size < 8 ? 12 : 4;
    for (let depth = 1; depth <= most; depth++) {
      const got: { m: ChessMove; v: number }[] = [];
      let top = -Infinity;
      try {
        for (const m of moves) {
          const u = this.make(m);
          try {
            // Walking back into a position already seen twice is a draw, whatever the board says.
            let v = (this.seen.get(this.key()) ?? 0) >= 2 ? 0 : -this.search(depth - 1, -Infinity, -(top - loose - 1), 1);
            if (v <= top - loose - 1) v = -Infinity;
            got.push({ m, v });
            top = Math.max(top, v);
          } finally {
            this.unmake(u);
          }
        }
      } catch (e) {
        if (e !== TIME_UP) throw e;
        // The best from last time is looked at first, so if something has already beaten it, that stands.
        if (got.length > 1 && top > got[0]!.v + loose) choice = got.find((g) => g.v === top)!.m;
        break;
      }
      got.sort((p, q) => q.v - p.v);
      moves = got.map((g) => g.m);
      const even = top > 90000 ? got.slice(0, 1) : got.filter((g) => g.v >= top - loose);
      choice = even[Math.floor(this.rand() * even.length)]!.m;
      if (Math.abs(top) > 90000) break;
    }
    return choice;
  }
}
