import type { Game } from "../game";
import { POIS } from "../world/map";
import { FAR } from "./steps";

type Life = Generator<void, void, void>;
type Spot = Game["spots"][number];

/**
 * What Benji will do on his own, and how he goes about it. The first rule a label matches is the one.
 * `for` is how long he stays with it; `say` is what the caption calls it.
 */
type Rule = { re: RegExp; keen: number; for: number; say: string | ((label: string) => string); kind?: "enter" | "sit" | "game" | "ride" | "lift"; inside?: boolean };
const rest = (l: string) => l.replace(/^[^:]*: /, "");
const RULES: Rule[] = [
  { re: /^Read the (marker|board|plaque): /, keen: 3, for: 9, say: (l) => `Reading about ${rest(l)}` },
  { re: /^Read about |^Lost Memphis: |^Read: |^Read the sundial/, keen: 2.4, for: 7, say: (l) => `Reading about ${l.replace(/^(Read about|Lost Memphis:|Read:|Read) /, "")}` },
  { re: /^Look at the tiger: /, keen: 3, for: 4, say: (l) => `Looking at a painted tiger: ${rest(l)}` },
  { re: /^Rub TOM/, keen: 4, for: 3, say: "Rubbing TOM's paw for luck" },
  { re: /^Stamp the (safari card|park passport): /, keen: 3, for: 6, say: (l) => `Going to see ${rest(l)}` },
  { re: /^Feed the /, keen: 3, for: 5, say: (l) => l.replace(/ · .*/, "").replace("Feed", "Feeding") },
  { re: /^Start the sea lion show|^Watch the stunt dog show|^Watch the Peabody Ducks/, keen: 5, for: 16, say: "Watching a show" },
  { re: /^Tip the |hat$/, keen: 1.6, for: 6, say: "Listening to the music" },
  { re: /^Cold drink|^House coffee|^Sweet tea|^A cold lemonade/, keen: 1.4, for: 4, say: "Getting something cold to drink" },
  { re: /^(Smoked Turkey|Pronto Pups|Funnel Cakes|Cotton Candy · |Candied Apples|Fresh-Squeezed|Burger and|Nachos and|Catfish plate|Up to the food court)/, keen: 2.4, for: 6, say: "Getting something to eat" },
  { re: /^Kick the hydrant/, keen: 0.7, for: 4, say: "Opening a hydrant" },
  { re: /^Check for change/, keen: 0.6, for: 2, say: "Checking for change" },
  { re: /^Ring the Liberty Bell|^Stand still a minute|^Make some noise|^The first Piggly|^Watch the miniature circus|^A song on the air|^Bring on the soul revue/, keen: 3, for: 7, say: (l) => l },
  { re: /(hit the switches|ask to hear it|light it up)$/, keen: 2, for: 7, say: (l) => `Looking over ${l.replace(/:.*/, "")}` },
  { re: /^Take a (courtside )?seat|^Sit |^Take a pew|^Have a seat/, keen: 0.8, for: 14, say: "Sitting down a while", kind: "sit" },
  { re: /^Look through: /, keen: 3, for: 3, say: (l) => `Looking through ${rest(l).toLowerCase()}` },
  { re: /^Take a basket/, keen: 5, for: 1, say: "Getting a basket" },
  { re: /^Ride the (Ferris|Grand|Zippin|Log)/, keen: 5, for: 100, say: (l) => l.replace(/ · .*/, "").replace("Ride", "Riding"), kind: "ride" },
  { re: /^Play ball|^Hoop /, keen: 5, for: 170, say: "Playing one-on-one", kind: "game" },
  { re: /^Cast a line/, keen: 4, for: 70, say: "Fishing the Mississippi", kind: "game" },
  { re: /^Cornhole/, keen: 4, for: 110, say: "Throwing bags with Mr. Willie", kind: "game" },
  { re: /^Jump in the cypher/, keen: 5, for: 100, say: "Dancing in the cypher", kind: "game" },
  { re: /^Bowl a game/, keen: 8, for: 150, say: "Bowling", kind: "game" },
  { re: /^Rent skates and hit the floor|^Rent skates at the Ice/, keen: 8, for: 100, say: "Skating", kind: "game" },
  { re: /^Elevator to /, keen: 6, for: 2, say: "Taking the elevator up", kind: "lift" },
  { re: /^(Go in|Go inside|Enter|Look round)\b/, keen: 2.6, for: 0, say: (l) => l.replace(/^Go in to |^Go in the |^Enter |^Look round (inside )?/, "Going in: ").replace(/^Go inside/, "Heading home"), kind: "enter" },
];
/** Doors that open on something only a player can do, or on real people and real money. */
const NOT = /movies on|contest|Watch Tinyy|Talent/;
const OUT = /^(Step outside|Back out|Head out|Back to)/;

/**
 * Benji with nobody at the controls. He picks something near him that he has not done lately,
 * walks, rides or drives to it, does it properly, and thinks of something else. He uses the same
 * legs, doors, games and money a player does.
 */
export class Roam {
  on = false;
  doing = "";
  private life: Life | null = null;
  private lately: string[] = [];
  private since = 0;
  private acted = -9;
  private shown = 0;
  private hands = 0;
  private outings = 0;
  private dt = 0;

  constructor(private g: Game) {}

  start() {
    const g = this.g;
    if (this.on) return;
    this.on = true;
    this.hands = g.input.touched;
    this.life = null;
    this.caption("Thinking about what to do");
    g.closeMarker();
    g.push();
  }

  /** Somebody has taken hold of him, or asked for him back. */
  stop(quiet = false) {
    if (!this.on) return;
    const g = this.g;
    this.on = false;
    this.life = null;
    g.steps.stop();
    g.input.letGo();
    if (!quiet) g.toast(g.input.touch ? "You have Benji." : "You have Benji. V lets him go again.", 3);
    g.push();
  }

  /** Never mind this one: on to the next. */
  skip() {
    const g = this.g;
    if (!this.on || g.busy) return;
    g.steps.stop();
    g.input.letGo();
    g.closeMarker();
    g.shopping.rest = null;
    if (g.activity) g.activity.quit();
    if (g.overlay) g.close();
    if (g.mode === "drive") g.autopilot.stop();
    this.life = null;
    this.caption("On to something else");
  }

  private caption(s: string) {
    this.doing = s;
    this.since = 0;
    this.g.push();
  }

  update(dt: number) {
    const g = this.g;
    if (!this.on) return;
    // A hand on the controls and he is theirs. Menus are not the controls.
    if (g.input.touched !== this.hands) {
      if (!g.overlay || g.overlay === "results") return this.stop();
      this.hands = g.input.touched;
    }
    this.dt = dt;
    if (g.overlay) {
      this.shown += dt;
      const { overlay } = g;
      if (overlay === "results") {
        if (this.shown > 4) g.close();
      } else if (overlay === "till") {
        if (this.shown > 1.8 && !g.shopping.pay()) g.close();
      } else if (g.time - this.acted < 0.5 + this.shown && this.shown > 2.4) g.close();
      return;
    }
    this.shown = 0;
    if (g.busy) return;
    this.since += dt;
    g.input.bot.x = g.input.bot.y = 0;
    if (g.activity?.solo) g.activity.solo(dt);
    else if (!g.activity) g.input.bot.held.clear();
    // Too long at any one thing means something has gone wrong with it.
    if (this.since > 230) return this.skip();
    if (this.life?.next().done !== false) this.life = this.one();
  }

  // ------------------------------------------------------------ how he does things

  private *wait(s: number): Life {
    for (let t = 0; t < s; t += this.dt) yield;
  }

  /** On foot, or on wheels when it is worth getting them out. */
  private *walk(to: { x: number; z: number }, near: number): Life {
    const g = this.g;
    const far = Math.hypot(to.x - g.pos.x, to.z - g.pos.z);
    if (far > 38 && !g.room && !g.deck && !g.rides.kind && Math.random() < 0.6) g.rides.on(Math.random() < 0.5 ? "bike" : "board");
    if (!g.steps.go(to, near, null, g.room || far < 14 ? 3.7 : 0)) return;
    while (g.steps.on) yield;
    if (g.rides.kind) {
      g.rides.off(true);
      yield* this.wait(0.3);
    }
  }

  private *settle(): Life {
    yield;
    while (this.g.busy) yield;
    yield* this.wait(0.5);
  }

  private act(s: Spot) {
    this.acted = this.g.time;
    this.g.use(s);
  }

  private rule(s: Spot): Rule | null {
    if (s.when && !s.when()) return null;
    const l = s.label();
    return NOT.test(l) ? null : (RULES.find((r) => r.re.test(l)) ?? null);
  }

  private remember(l: string) {
    this.lately.push(l);
    if (this.lately.length > 40) this.lately.shift();
  }

  /** Something within reach that he has not done lately: near things and favourite things first. */
  private choose(far: number): { s: Spot; r: Rule } | null {
    const g = this.g;
    let best: { s: Spot; r: Rule } | null = null;
    let top = 0;
    for (const s of g.spots) {
      if (s.place !== g.place || (!g.room && g.deckOf(s) !== g.deck)) continue;
      const d = Math.hypot(s.x - g.pos.x, s.z - g.pos.z);
      if (d > far) continue;
      const r = this.rule(s);
      if (!r) continue;
      const seen = this.lately.lastIndexOf(this.key(s));
      if (seen >= 0) continue;
      const score = (r.keen * (0.25 + Math.random())) / (1 + d / 30);
      if (score > top) {
        top = score;
        best = { s, r };
      }
    }
    return best;
  }

  /** One seat, one hydrant is much like another. */
  private key(s: Spot) {
    const l = s.label();
    return /^(Take a (courtside )?seat|Kick|Cold drink|Check for|Tip the|Cast a|Cornhole|Bowl a|Hoop at)/.exec(l)?.[0] ?? l.replace(/ · .*/, "");
  }

  // ------------------------------------------------------------ one thing after another

  private *one(): Life {
    const g = this.g;
    g.pocketMoney();
    if (g.mode === "drive") return yield* this.park();
    if (g.activity) {
      // Handed back mid-game: he plays it out.
      while (g.activity) yield;
      return;
    }
    if (g.deck) return yield* this.lookout();
    if (g.room) return yield* this.indoors();
    const who = Math.random() < 0.3 ? g.crowdNear(22) : null;
    if (who) return yield* this.chat(who);
    // Two or three things round here, then across town for a change of scene.
    if (this.outings >= 3) return yield* this.acrossTown();
    const next = this.choose(Math.min(FAR, 80));
    if (!next) return yield* this.acrossTown();
    this.outings++;
    yield* this.visit(next.s, next.r);
  }

  private *visit(s: Spot, r: Rule): Life {
    const g = this.g;
    const label = s.label();
    this.remember(this.key(s));
    this.caption(typeof r.say === "string" ? r.say : r.say(label));
    yield* this.walk(s, Math.min(0.6, s.r * 0.5));
    if (Math.hypot(g.pos.x - s.x, g.pos.z - s.z) > s.r || (s.when && !s.when())) return;
    yield* this.wait(0.35);
    if (label.startsWith("Look through: ")) {
      yield* this.wait(1.4);
      if (Math.random() < 0.6) g.shopping.grab(rest(label));
      return yield* this.wait(1.6);
    }
    this.act(s);
    if (r.kind === "enter" || r.kind === "lift") return yield* this.settle();
    if (r.kind === "game" || r.kind === "ride") return yield* this.play(r);
    // Give himself time to read the whole of it.
    yield* this.wait(g.reads ? Math.min(20, 4 + g.reads / 24) : r.for);
    g.closeMarker();
    g.shopping.rest = null;
  }

  /** A game or a ride, to the end of it or until he has had enough. */
  private *play(r: Rule): Life {
    const g = this.g;
    yield* this.wait(0.6);
    if (g.overlay === "court") g.playLive(1);
    yield* this.settle();
    for (let t = 0; t < r.for && g.activity; t += this.dt) yield;
    if (g.activity) g.activity.quit();
    yield* this.settle();
  }

  private *chat(who: { x: number; z: number }): Life {
    const g = this.g;
    this.caption("Going to say hello");
    if (!g.steps.go(who, 1.4, null, 3.7)) return;
    while (g.steps.on) yield;
    const name = g.speakTo(who.x, who.z);
    if (!name) return;
    this.caption(`Talking to ${name}`);
    for (let k = 0; k < 2; k++) {
      yield* this.wait(4.6);
      if (Math.random() < 0.7) g.speakTo(who.x, who.z);
    }
    yield* this.wait(3);
  }

  private *indoors(): Life {
    const g = this.g;
    const place = g.place;
    for (let n = 2 + Math.floor(Math.random() * 3); n > 0 && g.place === place; n--) {
      const who = Math.random() < 0.25 ? g.crowdNear(9) : null;
      if (who) {
        yield* this.chat(who);
        continue;
      }
      const next = this.choose(60);
      if (!next) break;
      yield* this.visit(next.s, next.r);
    }
    if (g.place !== place || g.deck) return;
    // Pay for whatever he is carrying before he goes.
    const till = g.spots.find((s) => s.place === place && (s.when?.() ?? true) && /^Pay at the register/.test(s.label()));
    if (till) {
      this.caption("Paying at the register");
      yield* this.walk(till, 0.5);
      this.act(till);
      yield* this.wait(1.2);
    }
    const out = g.spots.find((s) => s.place === place && (s.when?.() ?? true) && OUT.test(s.label()));
    if (!out) return yield* this.wait(1);
    this.caption("Heading back out");
    yield* this.walk(out, Math.min(0.6, out.r * 0.5));
    // Whatever stopped him getting to the door, he is not staying in here all night.
    this.act(out);
    yield* this.settle();
  }

  private *lookout(): Life {
    const g = this.g;
    this.caption("Looking out over the city");
    const here = g.spots.filter((s) => s.place === "street" && g.deckOf(s) === g.deck);
    const glass = here.find((s) => /viewfinder/.test(s.label()));
    if (glass) yield* this.walk(glass, 0.5);
    for (let t = 0; t < 14; t += this.dt) {
      g.input.look(this.dt * 0.16);
      yield;
    }
    const down = here.find((s) => /elevator down/.test(s.label()));
    if (!down) return;
    this.caption("Taking the elevator down");
    yield* this.walk(down, 0.6);
    this.act(down);
    yield* this.settle();
  }

  /** Somewhere he is not: by car, all the way there. */
  private *acrossTown(): Life {
    const g = this.g;
    this.outings = 0;
    const to = POIS.filter((p) => p.arrive && Math.hypot(p.x - g.pos.x, p.z - g.pos.z) > 130 && !this.lately.includes(p.name));
    const p = to[Math.floor(Math.random() * to.length)];
    if (!p) {
      this.lately.length = 0;
      return;
    }
    this.remember(p.name);
    this.caption(`Walking to the car: next stop, ${p.name}`);
    g.bringCar();
    const d = g.driver;
    const door = { x: d.x + Math.cos(d.heading) * 2.4, z: d.z - Math.sin(d.heading) * 2.4 };
    yield* this.walk(door, 0.9);
    yield* this.wait(0.3);
    g.drive();
    this.caption(`Driving to ${p.name}`);
    yield* this.wait(0.8);
    g.sendCar(p.id);
    for (let t = 0; t < 200 && g.mode === "drive" && g.autopilot.on; t += this.dt) yield;
    yield* this.park();
    // On foot from the kerb to the place itself.
    if (g.mode === "walk" && Math.hypot(p.arrive!.x - g.pos.x, p.arrive!.z - g.pos.z) < FAR) yield* this.walk(p.arrive!, 1.2);
  }

  private *park(): Life {
    const g = this.g;
    g.autopilot.stop();
    for (let t = 0; t < 5 && g.driver.speed > 1.5; t += this.dt) {
      g.input.bot.held.add("action");
      yield;
    }
    g.input.bot.held.clear();
    g.exitCar(true);
    yield* this.wait(0.6);
  }
}
