/**
 * The teaching block: five lots on one street, and the plain arithmetic that says what each
 * choice does. Nothing here is a forecast. The numbers are small, round and shown on screen, so
 * a class can argue with them, and an author can change them in one place.
 */

export const USES = ["vacant", "house", "cottages", "townhomes", "flats", "mixed", "shops", "grocery", "clinic", "park", "parking"] as const;
export type Use = (typeof USES)[number];
export const LOTS = 5;

export type UseInfo = {
  name: string;
  about: string;
  homes: number;
  jobs: number;
  floors: number;
  /** Parking spaces on the lot. */
  cars: number;
  /** How much of the lot is shaded or planted, out of 100. */
  green: number;
  /** Something to walk past or into, out of 100: doors, windows, people. */
  front: number;
  /** The everyday need it meets, if it meets one. */
  need?: Need;
  /** Usually needs the public's money to happen, in points. */
  cost: number;
};
export type Need = "food" | "shops" | "care" | "play" | "transit";
export const NEEDS: Record<Need, string> = { food: "Groceries", shops: "Small shops", care: "Health and learning", play: "A place to play", transit: "A bus stop" };

export const INFO: Record<Use, UseInfo> = {
  vacant: { name: "Empty lot", about: "Nothing here yet.", homes: 0, jobs: 0, floors: 0, cars: 0, green: 30, front: 0, cost: 0 },
  house: { name: "House", about: "One home with a porch and a yard.", homes: 1, jobs: 0, floors: 1, cars: 2, green: 55, front: 60, cost: 0 },
  cottages: { name: "Cottage court", about: "Three small homes around a shared green.", homes: 3, jobs: 0, floors: 1, cars: 3, green: 45, front: 75, cost: 1 },
  townhomes: { name: "Townhomes", about: "Four homes side by side, three floors.", homes: 4, jobs: 0, floors: 3, cars: 4, green: 25, front: 85, cost: 1 },
  flats: { name: "Apartments", about: "Twenty-four homes on five floors.", homes: 24, jobs: 1, floors: 5, cars: 16, green: 15, front: 55, cost: 2 },
  mixed: { name: "Shops with homes above", about: "Two shops at the street, twelve homes on top.", homes: 12, jobs: 8, floors: 4, cars: 6, green: 10, front: 100, need: "shops", cost: 2 },
  shops: { name: "Corner shops", about: "A short row of small businesses.", homes: 0, jobs: 9, floors: 1, cars: 6, green: 5, front: 95, need: "shops", cost: 1 },
  grocery: { name: "Grocery store", about: "Fresh food within a walk.", homes: 0, jobs: 25, floors: 1, cars: 18, green: 5, front: 60, need: "food", cost: 3 },
  clinic: { name: "Clinic and library", about: "Care and learning under one roof.", homes: 0, jobs: 14, floors: 2, cars: 8, green: 15, front: 65, need: "care", cost: 3 },
  park: { name: "Pocket park", about: "Trees, benches and a place to play.", homes: 0, jobs: 0, floors: 0, cars: 0, green: 95, front: 70, need: "play", cost: 2 },
  parking: { name: "Parking lot", about: "Thirty spaces and not much else.", homes: 0, jobs: 0, floors: 0, cars: 30, green: 0, front: 0, cost: 0 },
};

export type Street = { trees: boolean; crossing: boolean; bus: boolean };
export type Block = { lots: Use[]; street: Street };
export const STREET: Record<keyof Street, { name: string; about: string }> = {
  trees: { name: "Street trees", about: "Shade along the walk" },
  crossing: { name: "Safe crossing", about: "Marked, with a place to wait" },
  bus: { name: "Bus stop", about: "Bench, shelter and route sign" },
};

export const METERS = ["homes", "jobs", "needs", "walk", "green", "parking", "height", "cost"] as const;
export type Meter = (typeof METERS)[number];
export const METER: Record<Meter, { name: string; unit: string; max: number; how: string }> = {
  homes: { name: "Homes", unit: "", max: 60, how: "Adds up the homes on each lot." },
  jobs: { name: "Jobs", unit: "", max: 60, how: "Adds up a round number of jobs for each use." },
  needs: { name: "Daily needs met", unit: " of 5", max: 5, how: "Counts groceries, small shops, health and learning, a place to play, and a bus stop." },
  walk: { name: "Nice to walk", unit: "%", max: 100, how: "How lively the five fronts are (60 points), plus 20 for street trees and 20 for a safe crossing." },
  green: { name: "Shade and green", unit: "%", max: 100, how: "The average greenery of the five lots, plus 15 for street trees." },
  parking: { name: "Parking spaces", unit: "", max: 90, how: "Adds up the spaces on each lot. Needed: about one for each home and one for every two jobs, less a quarter with a bus stop." },
  height: { name: "Tallest building", unit: " floors", max: 5, how: "The most floors on any one lot." },
  cost: { name: "Public money needed", unit: " points", max: 18, how: "A rough count of how much usually leans on public investment, plus 1 for each street improvement." },
};
export type Readings = Record<Meter, number> & { met: Need[]; wanted: number };

export function read(b: Block): Readings {
  const on = b.lots.map((u) => INFO[u]);
  const sum = (f: (i: UseInfo) => number) => on.reduce((n, i) => n + f(i), 0);
  const met = (Object.keys(NEEDS) as Need[]).filter((n) => (n === "transit" ? b.street.bus : on.some((i) => i.need === n)));
  const homes = sum((i) => i.homes);
  const jobs = sum((i) => i.jobs);
  const count = Math.max(1, on.length);
  return {
    homes,
    jobs,
    met,
    needs: met.length,
    walk: Math.round((sum((i) => i.front) / count) * 0.6 + (b.street.trees ? 20 : 0) + (b.street.crossing ? 20 : 0)),
    green: Math.min(100, Math.round(sum((i) => i.green) / count + (b.street.trees ? 15 : 0))),
    parking: sum((i) => i.cars),
    wanted: Math.ceil((homes + jobs / 2) * (b.street.bus ? 0.75 : 1)),
    height: Math.max(0, ...on.map((i) => i.floors)),
    cost: sum((i) => i.cost) + Number(b.street.trees) + Number(b.street.crossing) + Number(b.street.bus),
  };
}

export type Goal = { meter: Meter; is: "least" | "most"; value: number };
export const reached = (g: Goal, r: Readings) => (g.is === "least" ? r[g.meter] >= g.value : r[g.meter] <= g.value);
export const goalText = (g: Goal) => `${METER[g.meter].name}: ${g.is === "least" ? "at least" : "no more than"} ${g.value}${METER[g.meter].unit}`;

/**
 * Can these goals be met at all with what is allowed? No reading cares which lot is which, so
 * it is enough to try every handful of five, which takes no time.
 */
export function canReach(goals: Goal[], allowed: readonly Use[]): Block | null {
  const pick: Use[] = [];
  let found: Block | null = null;
  const go = (from: number) => {
    if (found) return;
    if (pick.length === LOTS) {
      for (let s = 7; s >= 0 && !found; s--) {
        const b = { lots: [...pick], street: { trees: !!(s & 1), crossing: !!(s & 2), bus: !!(s & 4) } };
        const r = read(b);
        if (goals.every((g) => reached(g, r))) found = b;
      }
      return;
    }
    for (let i = from; i < allowed.length; i++) {
      pick.push(allowed[i]!);
      go(i);
      pick.pop();
    }
  };
  go(0);
  return found;
}

/** What five neighbours make of it. Each has something to gain and something to lose, and nobody is the wrong one. */
export type Mood = "glad" | "torn" | "worried";
export type Voice = { who: string; role: string; mood: Mood; says: string };
export function voices(b: Block): Voice[] {
  const r = read(b);
  const say = (who: string, role: string, good: string | false, bad: string | false, neither: string): Voice => ({
    who,
    role,
    mood: good && bad ? "torn" : good ? "glad" : bad ? "worried" : "torn",
    says: good && bad ? `${good} But ${bad[0]!.toLowerCase()}${bad.slice(1)}` : good || bad || neither,
  });
  const cars = r.wanted - r.parking;
  return [
    say("church_hat_lady", "Owns her home here", b.lots.includes("house") && r.green >= 40 && "It still feels like my street.", r.height > 3 ? `${r.height} floors will look right down into my yard.` : !b.lots.includes("house") && "The houses I grew up with are all gone.", "I want to see what this does to my block before I say yes."),
    say("scrubs_nurse", "Rents, works nights", r.homes >= 16 && "There might finally be a home here I can afford to look at.", r.homes < 8 && "There is nowhere here for somebody like me to live.", "A few more homes would help. Not many, but a few."),
    say("mechanic_coverall_man", "Runs a small business", r.jobs >= 15 && "More people working here means more customers.", cars > 8 ? "My customers will be circling for a place to park." : r.jobs < 5 && "There is no room here for a business like mine.", "I could make it work here, if people can get to me."),
    say("glasses_backpack_student", "Walks to school", r.walk >= 65 && "This is a street I would actually want to walk down.", !b.street.crossing ? "Crossing the street still scares me." : r.walk < 45 && "It is a long walk past a lot of nothing.", "It is fine. It could use more shade and more going on."),
    say("pink_church_grandma", "Does not drive", r.needs >= 3 && "I can take care of my errands without asking for a ride.", r.met.includes("food") ? !b.street.bus && "without a bus I am still stuck on this block." : "I still cannot buy groceries without a ride.", "It gets me part of the way there."),
  ];
}
