/**
 * What a player can do on the court, 25 to 99 in six skills. Benji's are kept with the rest of
 * his bests and go up with the skill points a live game pays; everybody else's are written here.
 */
export const SKILLS = ["three", "mid", "rim", "handle", "defense", "speed"] as const;
export type Skill = (typeof SKILLS)[number];
export type Ratings = Record<Skill, number>;

export const SKILL_NAME: Record<Skill, string> = {
  three: "Three-point",
  mid: "Mid-range",
  rim: "Finishing",
  handle: "Ball handling",
  defense: "Defense",
  speed: "Speed",
};
export const SKILL_NOTE: Record<Skill, string> = {
  three: "Bigger green window from deep",
  mid: "Bigger green window inside the arc",
  rim: "Layups through contact, dunks in traffic",
  handle: "Moves break ankles, the ball is harder to strip",
  defense: "Better contests, steals and blocks",
  speed: "Quicker, and gets tired slower",
};

const START: Ratings = { three: 64, mid: 66, rim: 65, handle: 66, defense: 62, speed: 67 };
export const TOP_RATING = 99;
/** Skill points waiting to be spent. */
export const POINTS = "sk_points";

export function benjiRatings(best: Record<string, number>): Ratings {
  const out = { ...START };
  for (const s of SKILLS) out[s] = Math.min(TOP_RATING, START[s] + (best[`sk_${s}`] ?? 0));
  return out;
}

export const overall = (r: Ratings) =>
  Math.round(SKILLS.reduce((n, s) => n + r[s], 0) / SKILLS.length);

/** What the next point in a skill costs: the last few are the dear ones. */
export const costOf = (rating: number) => (rating < 75 ? 1 : rating < 85 ? 2 : rating < 93 ? 3 : 4);

/** Put points into a skill. False when it is full or there are not enough. */
export function raise(best: Record<string, number>, s: Skill) {
  const now = benjiRatings(best)[s];
  const cost = costOf(now);
  if (now >= TOP_RATING || (best[POINTS] ?? 0) < cost) return false;
  best[POINTS] = (best[POINTS] ?? 0) - cost;
  best[`sk_${s}`] = (best[`sk_${s}`] ?? 0) + 1;
  return true;
}

export type Regular = { name: string; height: number; style: string; line: string; r: Ratings };

/** The four who run the courts, easiest first, each with his own game. */
export const REGULARS: Regular[] = [
  {
    name: "Lil Tez",
    height: 1.72,
    style: "Quick, all handle",
    line: "Can't stay in front of me.",
    r: { three: 58, mid: 60, rim: 62, handle: 74, defense: 52, speed: 78 },
  },
  {
    name: "D-Mac",
    height: 1.8,
    style: "Shooter",
    line: "Leave me open. I dare you.",
    r: { three: 80, mid: 77, rim: 60, handle: 65, defense: 61, speed: 64 },
  },
  {
    name: "Rico",
    height: 1.86,
    style: "Lives at the rim",
    line: "Better move out the lane.",
    r: { three: 64, mid: 72, rim: 86, handle: 72, defense: 74, speed: 75 },
  },
  {
    name: "Ace",
    height: 1.86,
    style: "Does it all",
    line: "They call me Ace for a reason.",
    r: { three: 86, mid: 87, rim: 84, handle: 86, defense: 84, speed: 83 },
  },
];

/** The same player, better by `by` in everything: how the court keeps up once Benji has beaten it. */
export function sharper(r: Ratings, by: number): Ratings {
  const out = { ...r };
  for (const s of SKILLS) out[s] = Math.min(TOP_RATING, r[s] + by);
  return out;
}
