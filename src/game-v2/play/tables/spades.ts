import { Clock, shuffle, type Outcome, type TableGame } from "./types";

/** A card is its rank and its suit: "AS", "TD", "7C". */
export type Card = string;

export type SpadesMove = { type: "bid"; n: number } | { type: "card"; card: Card } | { type: "collect" } | { type: "next" };

export type SpadesView = {
  phase: "bid" | "play" | "trick" | "hand" | "over";
  turn: number;
  dealer: number;
  /** Seat 0's cards, sorted, and which of them may be played now. */
  hand: { card: Card; ok: boolean }[];
  /** How many cards each seat holds. */
  held: number[];
  /** -1 until the seat has bid. 0 is nil. */
  bids: number[];
  tricks: number[];
  /** Cards on the table for this trick, in the order they were played. */
  trick: { seat: number; card: Card }[];
  /** Who took the trick lying on the table, once all four are down. */
  taker: number;
  broken: boolean;
  scores: [number, number];
  bags: [number, number];
  target: number;
  /** After a hand: what each side made of it. */
  summary: { team: number; text: string; change: number }[] | null;
  /** What a careful player would bid on seat 0's cards. */
  hint: number;
  last: string;
};

const SUITS = ["C", "D", "H", "S"] as const;
const RANKS = "23456789TJQKA";
const rank = (c: Card) => RANKS.indexOf(c[0]!);
const suit = (c: Card) => c[1]!;
const team = (seat: number) => seat % 2;

/**
 * Spades for four. Seats 0 and 2 are partners against 1 and 3; play goes 0, 1, 2, 3. Bid the
 * tricks you will take, follow suit when you can, spades are trump and cannot be led until one
 * has been played. Making the bid pays ten a trick and one for each extra (a bag: ten bags cost
 * a hundred). Missing it costs ten a trick. Nil is a bid of none: a hundred either way.
 */
export class Spades implements TableGame<SpadesMove, SpadesView> {
  private hands: Card[][] = [[], [], [], []];
  private bids = [-1, -1, -1, -1];
  private tricks = [0, 0, 0, 0];
  private trick: { seat: number; card: Card }[] = [];
  private phase: SpadesView["phase"] = "bid";
  private side = 0;
  private dealer = 3;
  private broken = false;
  private taker = -1;
  private scores: [number, number] = [0, 0];
  private bags: [number, number] = [0, 0];
  private summary: SpadesView["summary"] = null;
  private last = "";
  /** Cards gone from play this hand, for the computer's counting. */
  private gone = new Set<Card>();
  /** Suits each seat has shown it is out of. */
  private out: Set<string>[] = [0, 1, 2, 3].map(() => new Set<string>());
  readonly target: number;

  constructor(
    private rand: () => number = Math.random,
    private names: string[] = ["Benji", "West", "Partner", "East"],
    target = 200,
  ) {
    this.target = target;
    this.deal();
  }

  private deal() {
    const deck: Card[] = [];
    for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
    shuffle(deck, this.rand);
    this.hands = [0, 1, 2, 3].map((i) => deck.slice(i * 13, i * 13 + 13).sort((a, b) => SUITS.indexOf(suit(a) as "C") * 20 + rank(a) - (SUITS.indexOf(suit(b) as "C") * 20 + rank(b))));
    this.bids = [-1, -1, -1, -1];
    this.tricks = [0, 0, 0, 0];
    this.trick = [];
    this.broken = false;
    this.taker = -1;
    this.summary = null;
    this.gone.clear();
    this.out = [0, 1, 2, 3].map(() => new Set<string>());
    this.dealer = (this.dealer + 1) % 4;
    this.side = (this.dealer + 1) % 4;
    this.phase = "bid";
    this.last = `${this.names[this.dealer]} deals. ${this.names[this.side]} bids first.`;
  }

  /** Between hands, and at the end, the table waits on seat 0. */
  turn() {
    return this.phase === "hand" || this.phase === "over" ? 0 : this.side;
  }

  /** Gathering a finished trick is the table's own step. */
  auto() {
    return this.phase === "trick";
  }

  /** The cards the seat to play may put down. */
  private allowed(seat = this.side): Card[] {
    const hand = this.hands[seat]!;
    if (this.phase !== "play") return [];
    if (this.trick.length) {
      const led = suit(this.trick[0]!.card);
      const same = hand.filter((c) => suit(c) === led);
      return same.length ? same : hand;
    }
    if (this.broken) return hand;
    const plain = hand.filter((c) => suit(c) !== "S");
    return plain.length ? plain : hand;
  }

  /** Who is winning the cards on the table. */
  private winning() {
    let best = this.trick[0]!;
    for (const p of this.trick.slice(1)) {
      const a = suit(p.card);
      const b = suit(best.card);
      if (a === b ? rank(p.card) > rank(best.card) : a === "S") best = p;
    }
    return best;
  }

  outcome(): Outcome | null {
    if (this.phase !== "over") return null;
    const [a, b] = this.scores;
    if (a === b) return { winner: -1, text: `Dead level at ${a}.` };
    const w = a > b ? 0 : 1;
    return { winner: w, text: `${w === 0 ? `${this.names[0]} and ${this.names[2]}` : `${this.names[1]} and ${this.names[3]}`} take it, ${Math.max(a, b)} to ${Math.min(a, b)}.` };
  }

  view(): SpadesView {
    const ok = this.side === 0 ? new Set(this.allowed(0)) : new Set<Card>();
    return {
      phase: this.phase,
      turn: this.turn(),
      dealer: this.dealer,
      hand: this.hands[0]!.map((card) => ({ card, ok: ok.has(card) })),
      held: this.hands.map((h) => h.length),
      bids: [...this.bids],
      tricks: [...this.tricks],
      trick: this.trick.map((t) => ({ ...t })),
      taker: this.taker,
      broken: this.broken,
      scores: [...this.scores] as [number, number],
      bags: [...this.bags] as [number, number],
      target: this.target,
      summary: this.summary,
      hint: this.hint(),
      last: this.last,
    };
  }

  private scoreHand() {
    const out: NonNullable<SpadesView["summary"]> = [];
    for (const t of [0, 1] as const) {
      const seats = [t, t + 2];
      let change = 0;
      const notes: string[] = [];
      let bid = 0;
      let made = 0;
      for (const s of seats) {
        made += this.tricks[s]!;
        if (this.bids[s] === 0) {
          const kept = this.tricks[s] === 0;
          change += kept ? 100 : -100;
          notes.push(`${this.names[s]} ${kept ? "made nil" : "broke nil"}`);
        } else bid += this.bids[s]!;
      }
      if (bid > 0) {
        if (made >= bid) {
          const over = made - bid;
          change += bid * 10 + over;
          this.bags[t] += over;
          notes.push(`bid ${bid}, took ${made}${over ? `, ${over} bag${over === 1 ? "" : "s"}` : ""}`);
          if (this.bags[t] >= 10) {
            this.bags[t] -= 10;
            change -= 100;
            notes.push("ten bags: minus 100");
          }
        } else {
          change -= bid * 10;
          notes.push(`bid ${bid}, took ${made}: set`);
        }
      }
      this.scores[t] += change;
      out.push({ team: t, text: notes.join("; "), change });
    }
    this.summary = out;
    const [a, b] = this.scores;
    const done = (a >= this.target || b >= this.target || a <= -this.target || b <= -this.target) && a !== b;
    this.phase = done ? "over" : "hand";
    this.last = done ? "That is the game." : "Hand over.";
  }

  play(move: SpadesMove) {
    if (!move || this.phase === "over") return false;
    if (this.phase === "hand") {
      if (move.type !== "next") return false;
      this.deal();
      return true;
    }
    if (this.phase === "trick") {
      if (move.type !== "collect") return false;
      this.tricks[this.taker]!++;
      for (const t of this.trick) this.gone.add(t.card);
      this.trick = [];
      this.side = this.taker;
      this.taker = -1;
      if (this.hands[0]!.length === 0) this.scoreHand();
      else this.phase = "play";
      return true;
    }
    const me = this.side;
    if (this.phase === "bid") {
      if (move.type !== "bid" || !Number.isInteger(move.n) || move.n < 0 || move.n > 13) return false;
      this.bids[me] = move.n;
      this.last = `${this.names[me]} bids ${move.n === 0 ? "nil" : move.n}.`;
      this.side = (me + 1) % 4;
      if (this.bids.every((b) => b >= 0)) this.phase = "play";
      return true;
    }
    if (move.type !== "card" || !this.allowed().includes(move.card)) return false;
    const hand = this.hands[me]!;
    hand.splice(hand.indexOf(move.card), 1);
    if (this.trick.length && suit(move.card) !== suit(this.trick[0]!.card)) this.out[me]!.add(suit(this.trick[0]!.card));
    // Leading trumps before they are broken says there is nothing else in the hand.
    if (!this.trick.length && !this.broken && suit(move.card) === "S") for (const s of ["C", "D", "H"]) this.out[me]!.add(s);
    this.trick.push({ seat: me, card: move.card });
    if (suit(move.card) === "S") this.broken = true;
    if (this.trick.length === 4) {
      this.taker = this.winning().seat;
      this.phase = "trick";
      this.last = `${this.names[this.taker]} takes it.`;
    } else this.side = (me + 1) % 4;
    return true;
  }

  /** How many tricks a hand looks good for. */
  private estimate(hand: Card[]) {
    let n = 0;
    const by = (s: string) => hand.filter((c) => suit(c) === s);
    const spades = by("S");
    const has = (c: Card) => hand.includes(c);
    if (has("AS")) n += 1;
    if (has("KS") && spades.length >= 2) n += 1;
    if (has("QS") && spades.length >= 3) n += 1;
    if (has("JS") && spades.length >= 4) n += 0.5;
    n += Math.max(0, spades.length - 4);
    for (const s of ["C", "D", "H"]) {
      const cards = by(s);
      if (cards.some((c) => c[0] === "A")) n += cards.length <= 5 ? 1 : 0.6;
      if (cards.some((c) => c[0] === "K") && cards.length >= 2 && cards.length <= 4) n += 0.65;
      if (cards.some((c) => c[0] === "Q") && cards.length === 3) n += 0.25;
      // A short suit is a place to trump.
      if (cards.length === 0 && spades.length >= 2) n += 1;
      else if (cards.length === 1 && spades.length >= 3) n += 0.5;
    }
    return n;
  }

  /** Is this the best card of its suit not yet played? */
  private boss(c: Card, hand: Card[]) {
    for (let r = rank(c) + 1; r < 13; r++) {
      const higher = RANKS[r]! + suit(c);
      if (!this.gone.has(higher) && !hand.includes(higher) && !this.trick.some((t) => t.card === higher)) return false;
    }
    return true;
  }

  private pickCard(level: number): Card {
    const me = this.side;
    const hand = this.hands[me]!;
    const ok = this.allowed();
    const low = (cards: Card[]) => cards.reduce((a, b) => (rank(b) < rank(a) ? b : a));
    const high = (cards: Card[]) => cards.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    if (ok.length === 1) return ok[0]!;
    if (level <= 0 && this.rand() < 0.25) return ok[Math.floor(this.rand() * ok.length)]!;
    const nil = this.bids[me] === 0;
    const mate = (me + 2) % 4;
    const cover = level > 0 && this.bids[mate] === 0 && this.tricks[mate] === 0;
    // Bid already made, and theirs safe too or far off: more tricks are only bags.
    const need = (t: number) => this.bids[t]! + this.bids[t + 2]! - this.tricks[t]! - this.tricks[t + 2]!;
    const left = hand.length;
    const theirs = need(1 - team(me));
    const full = level > 0 && !nil && need(team(me)) <= 0 && (theirs <= 0 || theirs < left - 2);
    if (!this.trick.length) {
      if (nil) return low(ok);
      // Cash a card nothing can beat; otherwise get off lead cheaply from the longest side suit.
      const plain = ok.filter((c) => suit(c) !== "S");
      if (full && !cover) return low(plain.length ? plain : ok);
      const top = plain.filter((c) => this.boss(c, hand));
      // The one from the shortest suit first, before anybody runs out of it.
      if (top.length) return top.reduce((a, b) => (hand.filter((c) => suit(c) === suit(b)).length < hand.filter((c) => suit(c) === suit(a)).length ? b : a));
      if (cover && plain.length) return high(plain);
      if (plain.length) {
        const longest = ["C", "D", "H"].map((s) => plain.filter((c) => suit(c) === s)).sort((a, b) => b.length - a.length)[0]!;
        return low(longest);
      }
      const bossSpades = ok.filter((c) => this.boss(c, hand));
      return bossSpades.length ? high(bossSpades) : low(ok);
    }
    const lead = suit(this.trick[0]!.card);
    const best = this.winning();
    const partnerHas = team(best.seat) === team(me);
    const lastToPlay = this.trick.length === 3;
    const follows = ok.every((c) => suit(c) === lead);
    const beats = (c: Card) => (suit(c) === suit(best.card) ? rank(c) > rank(best.card) : suit(c) === "S");
    if (nil) {
      // Duck under whatever is winning; with nothing under it, lose the biggest loser.
      const under = ok.filter((c) => !beats(c));
      return under.length ? high(under) : low(ok);
    }
    // Partner is trying to take nothing: get over the top of whatever they have put down.
    if (cover && best.seat === mate) {
      const over = ok.filter(beats);
      if (over.length) return lastToPlay ? low(over) : high(over);
    }
    if (full && !(cover && this.trick.length < 3)) {
      const under = ok.filter((c) => !beats(c));
      // Throw away the biggest card that loses, so it cannot win one later.
      if (under.length) return high(under.some((c) => suit(c) !== "S") ? under.filter((c) => suit(c) !== "S") : under);
    }
    if (follows) {
      const winners = ok.filter(beats);
      // Partner has it and it will likely hold: stay out of the way.
      if (partnerHas && (lastToPlay || this.boss(best.card, hand) || suit(best.card) === "S")) return low(ok);
      if (!winners.length) return low(ok);
      return lastToPlay ? low(winners) : high(winners);
    }
    // Out of the suit led.
    const plain = ok.filter((c) => suit(c) !== "S");
    if (partnerHas && (lastToPlay || this.boss(best.card, hand))) return plain.length ? low(plain) : low(ok);
    const trumps = ok.filter((c) => suit(c) === "S" && beats(c));
    if (trumps.length) return low(trumps);
    return plain.length ? low(plain) : low(ok);
  }

  think(level: number): SpadesMove | null {
    if (this.phase === "over") return null;
    if (this.phase === "hand") return { type: "next" };
    if (this.phase === "trick") return { type: "collect" };
    if (this.phase === "bid") {
      const me = this.side;
      const hand = this.hands[me]!;
      const est = this.estimate(hand) + (level <= 0 ? (this.rand() - 0.5) * 1.6 : 0);
      if (level >= 2) {
        // Nil when nothing in the hand looks like winning: few, small trumps and a low card in every suit.
        const spades = hand.filter((c) => suit(c) === "S");
        const safe = ["C", "D", "H"].every((s) => {
          const cards = hand.filter((c) => suit(c) === s).map(rank).sort((a, b) => a - b);
          return !cards.length || (cards[0]! <= 3 && (cards.length < 2 || cards[1]! <= 6));
        });
        if (est < 1.3 && spades.length <= 3 && spades.every((c) => rank(c) <= 8) && safe && this.bids[(me + 2) % 4] !== 0) return { type: "bid", n: 0 };
      }
      // The table cannot take more than thirteen between them: last to speak leaves room.
      const said = this.bids.reduce((n, b) => n + Math.max(0, b), 0);
      const last = this.bids.filter((b) => b >= 0).length === 3;
      const n = Math.round(est - (level > 0 && last && said + est > 12.4 ? 0.5 : 0));
      return { type: "bid", n: Math.max(1, Math.min(13, n)) };
    }
    if (level >= 2) return { type: "card", card: this.weigh() };
    return { type: "card", card: this.pickCard(level) };
  }

  /** Deals the cards it cannot see every way that fits what has been shown, plays each hand out, and takes the card that comes off best. */
  private weigh(): Card {
    const ok = this.allowed();
    if (ok.length === 1) return ok[0]!;
    // Cards next to each other in a suit are the same card: only one of each run is worth trying.
    const hand = this.hands[this.side]!;
    const tries = ok.filter((c) => {
      for (let r = rank(c) + 1; r < 13; r++) {
        const up = RANKS[r]! + suit(c);
        if (hand.includes(up)) return false;
        if (!this.gone.has(up)) return true;
      }
      return true;
    });
    if (tries.length === 1) return tries[0]!;
    const clock = new Clock(220);
    const sums = tries.map(() => 0);
    const us = team(this.side) as 0 | 1;
    let n = 0;
    for (; n < 300 && !clock.over; n++) {
      const deal = this.imagine();
      tries.forEach((card, k) => {
        const s = this.copy(deal);
        s.play({ type: "card", card });
        for (let turn = 0; turn < 80 && (s.phase === "play" || s.phase === "trick"); turn++) s.play(s.phase === "trick" ? { type: "collect" } : { type: "card", card: s.pickCard(1) });
        // Ten bags cost a hundred, so each is worth about ten off whatever it paid today.
        const bags = (t: 0 | 1) => (s.bags[t] - this.bags[t] + 10) % 10;
        const v = (t: 0 | 1) => s.scores[t] - this.scores[t] - bags(t) * 9;
        sums[k]! += v(us) - v((1 - us) as 0 | 1) + (s.phase === "over" ? (s.scores[us] > s.scores[1 - us as 0 | 1] ? 80 : -80) : 0);
      });
    }
    return tries[sums.indexOf(Math.max(...sums))]!;
  }

  /** The hands as they might be, going by what is in front of this seat and nothing else. */
  private imagine(): Card[][] {
    const me = this.side;
    const others = [1, 2, 3].map((k) => (me + k) % 4);
    const unseen = others.flatMap((s) => this.hands[s]!);
    for (let go = 0; go < 12; go++) {
      const room = this.hands.map((h) => h.length);
      const deal: Card[][] = [[], [], [], []];
      deal[me] = [...this.hands[me]!];
      shuffle(unseen, this.rand);
      // The cards fewest seats could hold are placed first.
      const cards = [...unseen].sort((a, b) => others.filter((s) => !this.out[s]!.has(suit(a))).length - others.filter((s) => !this.out[s]!.has(suit(b))).length);
      let fits = true;
      for (const c of cards) {
        const open = others.filter((s) => deal[s]!.length < room[s]! && (go === 11 || !this.out[s]!.has(suit(c))));
        if (!open.length) {
          fits = false;
          break;
        }
        // A seat with more room is likelier to hold it; one that bid nil is not likely to hold the big ones.
        const w = open.map((s) => (room[s]! - deal[s]!.length) * (this.bids[s] === 0 && (rank(c) >= 11 || (suit(c) === "S" && rank(c) >= 9)) ? 0.15 : 1));
        let at = this.rand() * w.reduce((a, b) => a + b, 0);
        let k = 0;
        while (k < open.length - 1 && (at -= w[k]!) > 0) k++;
        deal[open[k]!]!.push(c);
      }
      if (fits) return deal;
    }
    return this.hands.map((h) => [...h]);
  }

  private copy(deal: Card[][]): Spades {
    const s = Object.create(Spades.prototype) as Spades;
    Object.assign(s, this, {
      hands: deal.map((h) => [...h]),
      bids: [...this.bids],
      tricks: [...this.tricks],
      trick: [...this.trick],
      scores: [...this.scores],
      bags: [...this.bags],
      gone: new Set(this.gone),
      out: this.out.map((o) => new Set(o)),
    });
    return s;
  }

  /** What a careful player would bid on seat 0's cards: shown as a hint. */
  hint() {
    return Math.max(1, Math.min(13, Math.round(this.estimate(this.hands[0]!))));
  }
}
