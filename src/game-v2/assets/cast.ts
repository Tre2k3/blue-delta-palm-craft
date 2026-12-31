import { SHEET, type CardArt, type View } from "../actors/card";
import type { Shopper } from "../actors/crowd";
import { characters } from "./characters";

const V = "?v=10";
const turn = (folder: string): CardArt => ({
  front: `/game-v2/characters/${folder}/front.webp${V}`,
  back: `/game-v2/characters/${folder}/back.webp${V}`,
  left: `/game-v2/characters/${folder}/left.webp${V}`,
  right: `/game-v2/characters/${folder}/right.webp${V}`,
});

const FITS = "/game-v2/characters/benji-fits";

export const BENJI_HEIGHT = characters.benji.height;

/**
 * Walking and riding, eight drawings to a turn, made from his own standing drawings by
 * scripts/art/build.py. A walking frame is 620 px of canvas to 600 px of him and a riding one 644.
 */
const WALK_TALL = 620 / 600;
export const RIDE_TALL = 644 / 600;
/** From the bottom of a riding drawing up to the middle of the crank, as a share of standing height. */
export const RIDE_CRANK = 69 / 600;
function going(id: string): Required<Pick<CardArt, "cycle" | "ride" | "scale">> {
  const scale: Record<string, number> = {};
  const set = (kind: "walk" | "ride", tall: number) => {
    const side = (v: string) =>
      Array.from({ length: 8 }, (_, k) => {
        const src = `${FITS}/${id}/go/${kind}-${v}-${k}.webp`;
        scale[src] = tall;
        return src;
      });
    return { front: side("front"), back: side("back"), left: side("left"), right: side("right") };
  };
  return { cycle: set("walk", WALK_TALL), ride: set("ride", RIDE_TALL), scale };
}

/** Fits whose standing drawings were mended: the line round him put back, the green screen taken out. */
const MENDED = ["blue_901", "doll", "nightmare", "claw"];

/** How tall each court drawing stands next to the standing one: the stance, the drive, the jumper from in front, the jumper from behind. */
type Sizes = readonly [number, number, number, number];

/**
 * Someone on the court: the jumper from in front and from behind, the defensive stance, and the
 * drive seen from the side. The stance and the drive are each drawn facing one way and mirrored
 * for the other; `stance` is the way the stance was drawn. Benji has writing on his cap and shirt, so
 * his other side is a drawing of its own (`turned`), made by scripts/art/turned.py.
 */
function moves(f: (n: string) => string, size: Sizes, stance: "left" | "right" = "right", turned = false): Pick<CardArt, "poses" | "scale"> {
  const drive = f("drive");
  const ready = f("ready");
  const mirrored = turned ? f("ready-turned") : `flip:${ready}`;
  const driven = turned ? f("drive-turned") : `flip:${drive}`;
  return {
    poses: {
      shoot: { front: f("shot-front"), back: f("shot-back") },
      ready: stance === "right" ? { front: ready, right: ready, left: mirrored } : { front: ready, left: ready, right: mirrored },
      drive: { right: drive, left: driven },
    },
    scale: { [ready]: size[0], [mirrored]: size[0], [drive]: size[1], [driven]: size[1], [f("shot-front")]: size[2], [f("shot-back")]: size[3] },
  };
}

/** Benji in a fit: all four sides, the four court drawings, and (where it has been drawn) his fist in the air, `cheer` tall. */
function fit(id: string, size: Sizes = [0.92, 0.97, 1.2, 1.2], cheer = 0): CardArt {
  const f = (n: string) => `${FITS}/${id}/${n}.webp`;
  const m = moves(f, size, "right", true);
  const go = going(id);
  const st = (v: View) => f(MENDED.includes(id) ? `go/stand-${v}` : v);
  const art: CardArt = { front: st("front"), back: st("back"), left: st("left"), right: st("right"), ...m, ...go, scale: { ...m.scale, ...go.scale } };
  if (cheer) {
    art.poses = { ...m.poses, cheer: { front: f("cheer-front") } };
    art.scale = { ...art.scale, [f("cheer-front")]: cheer };
  }
  return art;
}

export type OutfitId = "starter" | "tour_white" | "tour_black" | "tour_red" | "fresh_black" | "fresh_blue" | "jersey_224" | "sackrow_11" | "blue_901" | "doll" | "nightmare" | "claw";

const starterCourt = moves((n) => `${FITS}/starter/${n}.webp`, [0.92, 0.97, 1.17, 1.17], "left", true);

const starterGo = going("starter");

/**
 * What Benji does in the green tee besides walk and shoot: the dunk, reeling a fish in, the
 * bowling release, and his fist in the air. All drawn from behind, where the lens usually is;
 * the cheer from in front too. From in front the dunk is the top of his jumper.
 */
const starterMoves = ((): Required<Pick<CardArt, "poses" | "scale">> => {
  const f = (n: string) => `${FITS}/starter/${n}.webp`;
  return {
    poses: {
      dunk: { back: f("dunk-back"), front: f("shot-front") },
      reel: { back: f("reel-back") },
      bowl: { back: f("bowl-back") },
      cheer: { front: f("cheer-front"), back: f("cheer-back") },
      // Sat on the swing, down the slide and over a putt: drawn from his left, mirrored for his right.
      swing: { left: f("swing"), right: f("swing-turned") },
      slide: { left: f("slide"), right: f("slide-turned") },
      putt: { left: f("putt"), right: f("putt-turned") },
      // With a racket in his hand, from behind his baseline.
      tennis: { back: f("tennis-ready") },
      forehand: { back: f("tennis-fore") },
      backhand: { back: f("tennis-back") },
      serve: { back: f("tennis-serve") },
    },
    scale: {
      [f("dunk-back")]: 1.371,
      [f("reel-back")]: 0.98,
      [f("bowl-back")]: 1.064,
      [f("cheer-back")]: 1.199,
      [f("cheer-front")]: 1.143,
      [f("swing")]: 0.78,
      [f("swing-turned")]: 0.78,
      [f("slide")]: 0.735,
      [f("slide-turned")]: 0.735,
      [f("putt")]: 0.968,
      [f("putt-turned")]: 0.968,
      [f("tennis-ready")]: 0.97,
      [f("tennis-fore")]: 1.008,
      [f("tennis-back")]: 0.997,
      [f("tennis-serve")]: 1.365,
    },
  };
})();

/**
 * Benji jookin, in the green tee: the glide, up on his toes, the buck, the spin, heel-toe, and
 * how he ends it. A dance is done to whoever is watching, so each is one drawing shown from
 * every side; the glide, the spin and the heel-toe are mirrored for going the other way.
 */
const starterJook = ((): Required<Pick<CardArt, "poses" | "scale">> => {
  const f = (n: string) => `${FITS}/starter/jook-${n}.webp`;
  const sizes: Record<string, number> = { glide: 0.926, toes: 0.96, buck: 0.949, spin: 0.975, heel: 0.951, finish: 0.966 };
  const poses: Record<string, string> = {};
  const scale: Record<string, number> = {};
  for (const [n, size] of Object.entries(sizes)) {
    poses[`jook-${n}`] = f(n);
    scale[f(n)] = size;
  }
  for (const n of ["glide", "spin", "heel"]) {
    poses[`jook-${n}-r`] = f(`${n}-turned`);
    scale[f(`${n}-turned`)] = sizes[n]!;
  }
  return { poses, scale };
})();

/** Benji in each fit he has art for, what wearing it does, and where it comes from. */
export const OUTFITS: Record<OutfitId, { name: string; art: CardArt; perk: string; from: string }> = {
  starter: {
    name: "Starter Green Tee",
    art: { ...turn("benji"), poses: { ...starterCourt.poses, ...starterMoves.poses, ...starterJook.poses }, cycle: starterGo.cycle, ride: starterGo.ride, scale: { ...starterCourt.scale, ...starterGo.scale, ...starterMoves.scale, ...starterJook.scale } },
    perk: "The original. No perk, all Memphis.",
    from: "Yours",
  },
  tour_white: { name: "Worldwide Tour Tee · White", art: fit("tour_white", undefined, 1.105), perk: "+10% Respect from everything.", from: "At the HQ" },
  tour_black: { name: "Worldwide Tour Tee · Black", art: fit("tour_black", undefined, 1.103), perk: "+10% SackDollars from deliveries and races.", from: "At the HQ" },
  tour_red: { name: "Worldwide Tour Tee · Red", art: fit("tour_red"), perk: "Nitro refills faster on the strip.", from: "At the HQ" },
  fresh_black: { name: "FRESH 38127 Jersey · Black", art: fit("fresh_black"), perk: "+15% SackDollars from every game at the court.", from: "At the HQ" },
  sackrow_11: { name: "Sackrow Ballers #11", art: fit("sackrow_11"), perk: "Wider green window on your jumper.", from: "Beat a player to 11 at the court" },
  blue_901: { name: "901 Day Jersey", art: fit("blue_901"), perk: "Run faster on foot.", from: "Win the street race" },
  fresh_blue: { name: "FRESH 38127 Jersey · Blue", art: fit("fresh_blue", [0.91, 0.96, 1.27, 1.28], 1.061), perk: "Coins around town are worth double.", from: "Bank 100 coins around town" },
  jersey_224: { name: "224 Jersey · White", art: fit("jersey_224", undefined, 1.053), perk: "Boost pads hit harder in the go-karts.", from: "Fun House prize" },
  doll: { name: "Fun House Overalls", art: fit("doll", [0.94, 0.98, 1.32, 1.32]), perk: "More tickets from every arcade game.", from: "Fun House prize" },
  nightmare: { name: "Sackrow After Dark Tee", art: fit("nightmare", [0.94, 0.99, 1.29, 1.29]), perk: "Longer bite window on the river.", from: "Fun House prize" },
  claw: { name: "Striped Sweater", art: fit("claw", [0.945, 1.015, 1.28, 1.285]), perk: "Bowling ball hooks harder.", from: "Fun House prize" },
};


/**
 * The two who hold the cypher down on Beale. They are only ever drawn dancing: the glide is
 * what they stand in, and `sizes` is how tall the toe stand, the buck and the spin are next to it.
 */
const jooker = (id: string, name: string, height: number, sizes: readonly [number, number, number]): { name: string; height: number; art: CardArt } => {
  const f = (n: string) => `/game-v2/characters/jookers/${id}-${n}.webp`;
  return {
    name,
    height,
    art: {
      front: f("glide"),
      poses: { "jook-glide": f("glide"), "jook-glide-r": `flip:${f("glide")}`, "jook-toes": f("toes"), "jook-buck": f("buck"), "jook-spin": f("spin"), "jook-spin-r": `flip:${f("spin")}` },
      scale: { [`flip:${f("glide")}`]: 1, [f("toes")]: sizes[0], [f("buck")]: sizes[1], [f("spin")]: sizes[2], [`flip:${f("spin")}`]: sizes[2] },
    },
  };
};
export const JOOKERS = [jooker("m", "G-Lyde", 1.76, [0.987, 0.921, 0.999]), jooker("f", "Nia", 1.66, [0.997, 0.937, 1.019])];

/** Someone drawn whole, head to shoes, from four sides. `size` is how tall a side stands next to the front. */
const whole = (folder: string, size: { back?: number; left?: number; right?: number } = {}): CardArt => {
  const f = (n: string) => `/game-v2/characters/${folder}/full-${n}.webp`;
  return { front: f("front"), back: f("back"), left: f("left"), right: f("right"), scale: { [f("back")]: size.back ?? 1, [f("left")]: size.left ?? 1, [f("right")]: size.right ?? 1 } };
};

/** Adds the drawing of someone mid-sentence, seen from in front: `size` is how tall it stands next to the standing one. */
const talks = (art: CardArt, folder: string, size = 1): CardArt => {
  const talk = `/game-v2/characters/${folder}/talk.webp`;
  return { ...art, poses: { ...art.poses, talk: { front: talk } }, scale: { ...art.scale, [talk]: size } };
};

/** The people Benji deals with. Every one of them is drawn down to the shoes and stands in the open. */
export const CAST: Record<"kBlanco" | "courtOg" | "mamaDee" | "uncJ" | "nitro" | "strike", { name: string; art: CardArt; height: number; portrait?: string }> = {
  kBlanco: { name: "K Blanco", art: talks(turn("k-blanco"), "k-blanco"), height: characters.kBlanco.height, portrait: characters.kBlanco.portrait },
  courtOg: { name: "Court OG", art: talks(whole("court-og", { back: 1.006, left: 0.966, right: 0.97 }), "court-og"), height: characters.courtOg.height },
  mamaDee: { name: "Mama Dee", art: talks(turn("mama-dee"), "mama-dee"), height: characters.mamaDee.height },
  uncJ: { name: "Unc J", art: talks(whole("unc-j"), "unc-j", 1.04), height: characters.uncJ.height },
  nitro: { name: "Nitro", art: talks(turn("nitro"), "nitro", 1.05), height: characters.nitro.height },
  strike: { name: "Strike", art: talks(whole("strike", { back: 1.04, left: 0.98, right: 1.022 }), "strike"), height: characters.strike.height },
};

export type CastId = keyof typeof CAST;

/** How tall someone sat on a stool is next to them standing, and each one's back and side drawing next to the front one. */
const SAT = 0.7;
const SIT: Record<string, [number, number]> = {
  "male-01": [0.979, 0.995],
  "female-01": [0.95, 0.97],
  "male-02": [0.968, 0.989],
  "female-02": [0.957, 0.965],
  "male-03": [0.973, 0.952],
  "female-03": [0.949, 0.971],
  "male-04": [0.942, 0.99],
  "female-04": [0.97, 0.989],
};

/**
 * People on the street: drawn from the front and from behind, standing, in two strides, and
 * jumping with both hands up. `cheer` is how tall the jump stands next to the standing drawing.
 */
const ped = (name: string, height: number, cheer = 1.12, like = name): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/pedestrians/${name}${n}`;
  const [back, side] = SIT[like]!;
  const again = like !== name;
  const ride = Array.from({ length: 8 }, (_, k) => f(`-ride-${k}.webp`));
  return {
    art: {
      front: again ? f(".webp") : f(`.webp${V}`),
      back: f("-back.webp?v=2"),
      walk: { front: [again ? f("-walk.webp") : f(`-walk.webp${V}`), f("-walk-b.webp")], back: [f("-walk-back.webp?v=2"), f("-walk-back-b.webp")] },
      ride: { left: ride, right: ride.map((r) => `flip:${r}`) },
      poses: {
        cheer: { front: f("-cheer-front.webp"), back: f("-cheer-back.webp") },
        // Sat on a park stool, which is part of the drawing.
        sit: { front: f("-sit-front.webp"), back: f("-sit-back.webp"), left: f("-sit-side.webp"), right: `flip:${f("-sit-side.webp")}` },
      },
      scale: {
        [f("-cheer-front.webp")]: cheer,
        [f("-cheer-back.webp")]: cheer,
        [f("-sit-front.webp")]: SAT,
        [f("-sit-back.webp")]: SAT * back,
        [f("-sit-side.webp")]: SAT * side,
        [`flip:${f("-sit-side.webp")}`]: SAT * side,
        // Riding drawings are all to one scale, whoever is on the bike.
        ...Object.fromEntries(ride.flatMap((r) => [[r, (RIDE_TALL * BENJI_HEIGHT) / height], [`flip:${r}`, (RIDE_TALL * BENJI_HEIGHT) / height]])),
      },
    },
    height,
  };
};

/**
 * Street people drawn later: standing and mid-stride, from in front and from behind. The other
 * stride is the same drawing mirrored. `sizes` is how tall the back, the stride and the stride
 * from behind stand next to the standing drawing.
 */
const walker = (name: string, height: number, sizes: [number, number, number]): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/pedestrians/${name}${n}.webp`;
  return {
    art: {
      front: f(""),
      back: f("-back"),
      walk: { front: [f("-walk"), `flip:${f("-walk")}`], back: [f("-walk-back"), `flip:${f("-walk-back")}`] },
      scale: { [f("-back")]: sizes[0], [f("-walk")]: sizes[1], [`flip:${f("-walk")}`]: sizes[1], [f("-walk-back")]: sizes[2], [`flip:${f("-walk-back")}`]: sizes[2] },
    },
    height,
  };
};

/** Someone who works a window: standing easy, and holding the order out, from in front and from behind. */
const crew = (id: string, height: number): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/vendors/${id}/${n}.webp`;
  return { art: { front: f("front"), back: f("back"), poses: { serve: { front: f("serve-front"), back: f("serve-back") } } }, height };
};

/** The crews of the three trucks: Veli at Veli's Wings, the two brothers at Wingz N Things, and the cook at 901 Catch Kitchen. */
export const VENDORS = {
  veli: crew("veli", 1.62),
  brotherRed: crew("brother-red", 1.56),
  brotherBlue: crew("brother-blue", 1.7),
  catch: crew("catch", 1.74),
};

/**
 * The four who come to the food trucks for lunch. Drawn facing right: walking, holding a hand out
 * at the window, taking the box, carrying it, and sat down talking, listening and eating. The
 * heights are of the whole drawing, stood up. `side`: which seat of the pair, -1 the west one.
 */
const diner = (id: string, height: number, side: -1 | 1): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/lunch/${id}-${n}.webp`;
  const both = (n: string) => ({ right: f(n), left: `flip:${f(n)}` });
  // Sat side by side and turned to each other, whichever way you look at them from the front.
  const sat = (n: string) => {
    const src = side < 0 ? `flip:${f(n)}` : f(n);
    return { front: src, left: src, right: src, back: f("away") };
  };
  const low = Object.fromEntries(["chat", "listen", "eat", "away"].flatMap((n) => [f(n), `flip:${f(n)}`].map((k) => [k, 0.82])));
  return {
    art: {
      front: f("front"),
      back: f("back"),
      right: f("walk2"),
      left: `flip:${f("walk2")}`,
      cycle: { right: [f("walk"), f("walk2"), f("walk"), f("walk2")], left: ["walk", "walk2", "walk", "walk2"].map((n) => `flip:${f(n)}`) },
      poses: {
        reach: both("reach"),
        pickup: both("pickup"),
        carry: { front: f("hold"), back: f("back"), ...both("takeout") },
        carry2: { front: f("hold"), back: f("back"), ...both("takeout2") },
        chat: sat("chat"),
        listen: sat("listen"),
        eat: sat("eat"),
      },
      scale: low,
      lazy: true,
    },
    height,
  };
};
/**
 * People shopping at the HQ: scripts/art/shoppers.py puts the bag, the folded stack and the tee on
 * its hanger in their hands. Anything with lettering on it is drawn for each side, never mirrored.
 */
const shopper = (id: string, height: number): Shopper => {
  const f = (n: string) => `/game-v2/characters/lunch/${id}-${n}.webp`;
  const s = (n: string) => `/game-v2/characters/shoppers/${id}-${n}.webp`;
  const four = (r: [string, string], l: [string, string]) => ({ right: [r[0], r[1], r[0], r[1]], left: [l[0], l[1], l[0], l[1]] });
  const look = { look: { front: s("tee"), right: s("tee"), left: s("tee-l"), back: f("back") } };
  const w = [f("walk"), f("walk2")] as [string, string];
  const flip = (p: string) => `flip:${p}`;
  const piles = [s("stack-takeout"), s("stack-takeout2")] as [string, string];
  return {
    height,
    arts: {
      plain: { front: f("front"), back: f("back"), right: w[1], left: flip(w[1]), cycle: four(w, [flip(w[0]), flip(w[1])]), poses: look },
      stack: { front: s("stack-hold"), back: f("back"), right: piles[1], left: flip(piles[1]), cycle: four(piles, [flip(piles[0]), flip(piles[1])]), poses: look },
      bag: { front: s("bag-front"), back: s("bag-back"), right: s("bag-walk2"), left: s("bag-walk2-l"), cycle: four([s("bag-walk"), s("bag-walk2")], [s("bag-walk-l"), s("bag-walk2-l")]) },
    },
  };
};
export const SHOPPERS = [shopper("reese", 1.88), shopper("jada", 1.79), shopper("duke", 1.93), shopper("kim", 1.8)] as const;

/** Neighbours on their way round with a bag over the wrist already. */
const bagged = (name: string, height: number): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/shoppers/${name}${n}.webp`;
  return { art: { front: f(""), back: f("-back"), walk: { front: [f("-walk"), f("-walk-b")], back: [f("-walk-back"), f("-walk-back-b")] } }, height };
};
export const BAGGED = [bagged("female-02", 1.68), bagged("male-10", 1.8), bagged("female-12", 1.65), bagged("male-02", 1.7)] as const;

export const DINERS = [diner("reese", 1.88, -1), diner("jada", 1.79, 1), diner("duke", 1.93, -1), diner("kim", 1.8, 1)] as const;

/** Two of Tinyy's fans, who turn up outside her show. `sides`: the drawings from the side match the ones from in front. */
const fan = (id: string, height: number, sides = true): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/fans/${id}-${n}.webp`;
  return { art: { front: f("front"), back: f("back"), ...(sides ? { left: f("left"), right: f("right") } : {}), walk: { front: [f("walk"), `flip:${f("walk")}`] } }, height };
};
export const FANS = { lavender: fan("lavender", 1.7, false), yellow: fan("yellow", 1.68) };

/**
 * Regulars who are always on the same bench, drawn sat down: listening, talking with a hand out,
 * and laughing, from in front and from behind. The first of each two sits on the left as you face them.
 */
const sitter = (id: string): { art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/bench/${id}-${n}.webp`;
  const pose = (n: string) => ({ front: f(`${n}-front`), back: f(`${n}-back`) });
  return { art: { front: f("listen-front"), back: f("listen-back"), poses: { talk: pose("talk"), laugh: pose("laugh") } }, height: 1.42 };
};
export const BENCHED = {
  river: [sitter("male-letterman"), sitter("female-braids")],
  court: [sitter("male-tank"), sitter("male-cap")],
  beale: [sitter("female-floral"), sitter("male-hat")],
  food: [sitter("female-puff"), sitter("female-beanie")],
} as const;

export const PEDS = [
  ped("male-01", 1.78),
  ped("female-01", 1.72),
  ped("male-02", 1.7),
  ped("female-02", 1.68, 1.15),
  ped("male-03", 1.8),
  ped("female-03", 1.66, 1.06),
  ped("male-04", 1.76, 1.08),
  ped("female-04", 1.64),
  // The second eight: a church elder, a delivery man, a runner, a bluesman, a boy with a ball, a nurse, a big man and a teenager.
  walker("female-05", 1.6, [0.981, 1.0, 0.992]),
  walker("male-05", 1.86, [0.994, 0.989, 1.0]),
  walker("female-06", 1.7, [0.995, 0.992, 0.998]),
  walker("male-06", 1.74, [0.992, 1.0, 1.005]),
  walker("male-07", 1.36, [1.0, 1.016, 1.019]),
  walker("female-07", 1.66, [1.006, 1.003, 1.008]),
  walker("male-08", 1.8, [0.995, 1.003, 1.0]),
  walker("male-09", 1.64, [0.997, 1.006, 1.008]),
];

/** Six more neighbours, with the full set of drawings: scripts/art/neighbours.py. */
export const NEIGHBOURS = [
  ped("male-10", 1.8, 1.12, "male-01"),
  ped("female-11", 1.67, 1.06, "female-03"),
  ped("male-11", 1.72, 1.12, "male-02"),
  ped("female-12", 1.65, 1.12, "female-04"),
  ped("female-10", 1.69, 1.15, "female-02"),
  ped("male-12", 1.77, 1.12, "male-01"),
];

/**
 * The residents: drawn standing from all four sides, with a walk from each cut from those
 * drawings, all on one sheet a person. scripts/art/residents.py makes the sheets and says how
 * they are laid out. `sided` is someone carrying a thing on one side, with a walk drawn each way.
 */
const resident = (name: string, who: "male" | "female", height: number, sided = false): { art: CardArt; height: number } => {
  const url = `/game-v2/characters/residents/${name}.webp`;
  const rows = sided ? 4 : 3;
  const at = (k: number, flip = false) => `cell:${k % 8},${Math.floor(k / 8)},${rows}${flip ? "-" : ""}:${url}`;
  const run = (from: number, n: number, flip = false) => Array.from({ length: n }, (_, i) => at(from + i, flip));
  const cycle = { front: run(4, 4), back: run(8, 4), left: run(12, 8), right: sided ? run(20, 8) : run(12, 8, true) };
  const all = [...run(0, 4), ...Object.values(cycle).flat()];
  return {
    art: {
      front: at(0),
      back: at(1),
      left: at(2),
      right: at(3),
      cycle,
      scale: Object.fromEntries(all.map((c) => [c, SHEET.tall])),
      portrait: `/game-v2/characters/residents/${who}-${name}.webp`,
      lazy: true,
    },
    height,
  };
};

export const RESIDENTS = {
  runner: resident("bald_beard_runner", "male", 1.82),
  braids: resident("braids_teen_girl", "female", 1.62),
  camo: resident("camo_hoodie_man", "male", 1.72),
  churchHat: resident("church_hat_lady", "female", 1.62),
  cornrows: resident("cornrows_tank_man", "male", 1.8),
  photographer: resident("denim_photographer", "male", 1.76),
  flannel: resident("dreads_flannel_man", "male", 1.8),
  flatcap: resident("flatcap_grandpa", "male", 1.74),
  floral: resident("floral_grandma", "female", 1.58),
  student: resident("glasses_backpack_student", "male", 1.7),
  greenDress: resident("green_wrap_dress_woman", "female", 1.7),
  guayabera: resident("guayabera_elder", "male", 1.76),
  guitarPatch: resident("guitar_patch_man", "male", 1.74),
  headphones: resident("headphones_teen", "male", 1.68),
  groceries: resident("headwrap_grocery_woman", "female", 1.72),
  jersey: resident("jersey_teen_boy", "male", 1.62),
  lavender: resident("lavender_tracksuit_woman", "female", 1.68),
  locs: resident("locs_leather_woman", "female", 1.68),
  mechanic: resident("mechanic_coverall_man", "male", 1.82),
  shopper: resident("olive_shopper", "female", 1.68, true),
  sundress: resident("orange_sundress_woman", "female", 1.68),
  pinkHat: resident("pink_church_grandma", "female", 1.54),
  pixie: resident("pixie_blonde_woman", "female", 1.7),
  puffer: resident("puffer_vest_man", "male", 1.76),
  littleGirl: resident("puffs_little_girl", "female", 1.22),
  uncle: resident("red_shirt_uncle", "male", 1.84),
  windbreaker: resident("red_windbreaker_man", "male", 1.76),
  jogger: resident("river_jogger", "female", 1.68),
  nurse: resident("scrubs_nurse", "female", 1.66),
  reader: resident("silver_locs_reader", "female", 1.64),
  suit: resident("suit_briefcase_man", "male", 1.82),
  sundaySuit: resident("sunday_suit_elder", "male", 1.76),
  skater: resident("sunset_skater", "male", 1.72, true),
  bomber: resident("turquoise_bomber_woman", "female", 1.66),
};

/** The ones with a spot of their own, and the little one, who does not go about by herself. */
const SETTLED: (typeof RESIDENTS)[keyof typeof RESIDENTS][] = [RESIDENTS.photographer, RESIDENTS.shopper, RESIDENTS.skater, RESIDENTS.jogger, RESIDENTS.littleGirl];
const ABOUT = Object.values(RESIDENTS).filter((r) => !SETTLED.includes(r));

/** Everyone who can turn up on a street corner, old faces and new by turns. */
export const EVERYONE = ABOUT.flatMap((r, i) => {
  const old = [...PEDS, ...NEIGHBOURS][i];
  return old ? [old, r] : [r];
});

/** The first eight are the ones with a seated drawing: whoever holds a park table is one of them. */
export const SITTERS = PEDS.slice(0, 8);

/**
 * The same eight in a laser tag vest with a blaster in both hands: aiming at the lens, from
 * behind, running side on, and tagged out with the vest dark. Three wear green with Benji, five
 * wear pink. Sizes are the aiming, back and side drawings next to the tagged-out one.
 */
const tagger = (name: string, team: 0 | 1, sizes: [number, number, number]): { name: string; team: 0 | 1; art: CardArt; height: number } => {
  const f = (n: string) => `/game-v2/characters/pedestrians/${name}-tag-${n}.webp`;
  const height = PEDS.find((p) => p.art.front.includes(`/${name}.`))!.height;
  return {
    name,
    team,
    art: {
      front: f("front"),
      back: f("back"),
      left: f("side"),
      right: `flip:${f("side")}`,
      poses: { out: { front: f("out") } },
      scale: { [f("front")]: sizes[0], [f("back")]: sizes[1], [f("side")]: sizes[2], [`flip:${f("side")}`]: sizes[2], [f("out")]: 0.99 },
    },
    height,
  };
};
export const TAGGERS = [
  tagger("male-01", 0, [0.984, 0.982, 0.959]),
  tagger("male-02", 0, [0.985, 0.97, 0.957]),
  tagger("female-02", 0, [0.982, 0.982, 0.954]),
  tagger("male-03", 1, [0.981, 0.985, 0.965]),
  tagger("female-01", 1, [0.984, 0.974, 0.918]),
  tagger("female-03", 1, [0.967, 0.962, 0.956]),
  tagger("male-04", 1, [0.998, 0.988, 0.943]),
  tagger("female-04", 1, [0.97, 0.97, 0.926]),
];

/** Coach Renee on the tennis court: the purple tracksuit, with a racket, seen from across the net. */
export const COACH = ((): { art: CardArt; height: number } => {
  const base = PEDS[7]!;
  const f = (n: string) => `/game-v2/characters/pedestrians/female-04-tennis-${n}.webp`;
  return {
    art: {
      ...base.art,
      poses: { ...base.art.poses, tennis: { front: f("ready") }, forehand: { front: f("fore") }, backhand: { front: f("back") }, serve: { front: f("serve") } },
      scale: { ...base.art.scale, [f("ready")]: 0.94, [f("fore")]: 0.945, [f("back")]: 0.943, [f("serve")]: 1.226 },
    },
    height: base.height,
  };
})();

/** The house band: each player in two drawings that alternate with the beat, and how tall each stands in metres. */
export const BAND = (
  [
    ["guitar", 1.71, 1.63],
    ["singer", 1.86, 1.73],
    ["drums", 1.67, 1.49],
    ["bass", 1.95, 1.95],
    ["sax", 1.75, 1.61],
    ["keys", 1.5, 1.49],
  ] as const
).map(([id, a, b]) => ({ id, frames: [`/game-v2/characters/band/${id}-a.webp`, `/game-v2/characters/band/${id}-b.webp`] as [string, string], heights: [a, b] as [number, number] }));

/** The four who run the 901 Court, easiest first: a street person, plus the court drawings only they have. */
const baller = (index: number, name: string, size: Sizes, run = 0.96, dunk = 1.02): CardArt => {
  const f = (n: string) => `/game-v2/characters/pedestrians/${name}-${n}.webp`;
  const base = PEDS[index]!.art;
  const m = moves(f, size);
  const side = m.poses!.drive as Partial<Record<View, string>>;
  return {
    ...base,
    poses: {
      ...base.poses,
      ...m.poses,
      // The drive was only drawn from the side; running at the lens and away from it are their own drawings.
      drive: { ...side, front: f("run-front"), back: f("run-back") },
      dunk: { back: f("dunk-back"), front: f("shot-front") },
    },
    scale: { ...base.scale, ...m.scale, [f("run-front")]: run, [f("run-back")]: run, [f("dunk-back")]: dunk },
  };
};

// The stance and the drive were drawn with bigger heads than the standing drawings. Sized to make
// the heads agree they came out with shrunken bodies: a short, wide man where a player should be.
// They are sized by the body now: a crouch a little under standing height, a sprint nearly all of it.
export const BALLERS: CardArt[] = [
  baller(2, "male-02", [0.89, 0.94, 1.11, 1.12]),
  baller(0, "male-01", [0.87, 0.92, 1.145, 1.15], 0.96, 1.12),
  baller(4, "male-03", [0.89, 0.94, 1.165, 1.18], 0.96, 1.12),
  baller(6, "male-04", [0.9, 0.94, 1.29, 1.29]),
];
