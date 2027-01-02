/**
 * What the people of the city say to one another. Every talk is written with an end to it: a
 * hello, a turn or two each, and a goodbye. `{to}` is where they are headed, `{b}` the other
 * one's name, `{last}` where they have just been, `{news}` something they saw.
 */
export type Line = { by: 0 | 1; text: string };

const HI: [string, string][] = [
  ["{b}! Where you headed?", "{to}."],
  ["Hey, {b}. You good?", "Can't call it. Headed to {to}."],
  ["Look who it is. What's up, {b}?", "Just making my rounds. {to} next."],
  ["{b}, I ain't seen you all day.", "Been busy. I'm on my way to {to}."],
];
const NEWS: [string, string][] = [
  ["You hear it over by {news}? It was live.", "For real? I got to go see."],
  ["{news} was jumping just now.", "And nobody called me."],
];
const LAST: [string, string][] = [
  ["I just left {last}. Worth the walk.", "I believe you."],
  ["You been to {last} today?", "Not yet. Next time."],
];
const PLAIN: [string, string][] = [
  ["This light always takes forever.", "Every single day."],
  ["You see how they fixed up Mt. Moriah?", "That house is something else."],
  ["Mama asked about you.", "Tell her I'm coming Sunday."],
  ["My feet hurt.", "You picked them shoes."],
  ["They got new shirts at the boutique.", "I seen. I'm saving up."],
];
const WET: [string, string][] = [["You ain't got an umbrella?", "It's just water."], ["This rain came out of nowhere.", "I'm looking for a roof."]];
const JOIN: [string, string][] = [
  ["Come on with me, then.", "Say less. Let's go."],
  ["You should come.", "Alright, I'm with you."],
];
const BYE: [string, string][] = [
  ["Alright, I'll let you go.", "Be easy, {b}."],
  ["Let me get on. See you later.", "Later, {b}."],
  ["Call me tonight.", "I got you. Bye, {b}."],
  ["Alright then. Stay safe.", "You too, {b}."],
];
export const HEY_BENJI = ["What's up, Benji!", "Hey, Benji.", "That's Benji right there.", "Benji! Looking good."];
export const LIGHT = ["Come on, light.", "I'm not running for it."];

export function talk(rand: () => number, names: [string, string], to: [string, string], o: { last: string; news: string; rain: boolean; join: boolean }): Line[] {
  const pick = <T,>(l: T[]) => l[Math.floor(rand() * l.length)]!;
  const out: Line[] = [];
  const add = (pair: [string, string]) => pair.forEach((text, by) => {
    const who = by as 0 | 1;
    out.push({ by: who, text: text.replace("{b}", names[1 - who]!).replace("{to}", to[who]!).replace("{last}", o.last).replace("{news}", o.news) });
  });
  add(pick(HI));
  add(o.news ? pick(NEWS) : o.rain ? pick(WET) : o.last && rand() < 0.6 ? pick(LAST) : pick(PLAIN));
  add(o.join ? pick(JOIN) : pick(BYE));
  // Whoever is saying where they are going starts with a capital.
  for (const l of out) l.text = l.text.replace(/(^|[.?!] )([a-z])/g, (_, gap: string, c: string) => gap + c.toUpperCase());
  return out;
}

/** The regulars on the benches. Each talk opens on the time of day, then runs to its laugh and stops. */
type Bench = "river" | "court" | "beale" | "food";
type When = "day" | "sunset" | "night";
const OPEN: Record<Bench, Record<When, [string, string]>> = {
  river: { day: ["That river's moving today.", "It's always moving. You just sat down."], sunset: ["Tinyy's on tonight. You coming?", "Baby, I'm already dressed!"], night: ["Look at them lights on the bridge.", "Never gets old, does it?"] },
  court: { day: ["We got next?", "Soon as they find the ball."], sunset: ["One more before the lights come on?", "Make it quick. I'm hungry."], night: ["Last game under the lights?", "You said that three games ago."] },
  beale: { day: ["Hear that piano?", "Sound check. That's my nephew."], sunset: ["Beale's lighting up.", "Save me a seat for Tinyy."], night: ["How's your knee tonight?", "Depends on the bass line."] },
  food: { day: ["What's for lunch?", "I can smell Veli's from here."], sunset: ["Wings or a fish plate?", "You get one, I'll get the other."], night: ["After the show, we eat.", "I ordered during the encore."] },
};
const REST: Record<Bench, string[][]> = {
  river: [["Wings after the show?", "You buying this time?", "I bought the last two plates!", "And ate 'em both!"], ["You still got that jacket.", "Class of never you mind.", "It still fits!", "It fits if I don't breathe."]],
  court: [["You see my crossover?", "I saw you lose a shoe.", "Still got the layup.", "In one sock!"], ["Court OG said I got potential.", "Potential to sit down.", "He pointed right at me!", "He was pointing at the exit."]],
  beale: [["Remember our first dance?", "You stepped on my shoes.", "You kept dancing!", "Couldn't get my feet out!"], ["They playing our song.", "We don't have a song.", "Forty years and we don't have a song?", "We got a whole jukebox, baby."]],
  food: [["You want fries?", "No, I'm good.", "Then whose hand is in my bag?", "Just checking the salt!"], ["Hot or honey gold?", "Honey gold. I learned my lesson.", "You cried last time.", "Them were happy tears!"]],
};
export function benchTalk(at: Bench, when: When, turn: number) {
  return [...OPEN[at][when], ...REST[at][turn % REST[at].length]!];
}

/** Who comes to the trucks for lunch: whose window (the Catch, Veli's, the Brotherz), what they ask for and what they are told. */
export const LUNCH = [
  { name: "Reese", window: 1, ask: "Ten lemon pepper, all flats.", reply: "Got you. Extra napkins!" },
  { name: "Jada", window: 2, ask: "Wing plate and fries, please.", reply: "Hot fries, coming right up." },
  { name: "Duke", window: 2, ask: "Let me get a wing plate.", reply: "Fresh batch. Watch that sauce!" },
  { name: "Kim", window: 0, ask: "One fish plate, please.", reply: "Got your fish. Tartar on the side." },
];
/** What the two pairs say over it, taking turns. */
export const LUNCH_TALK = [
  ["Try one of mine.", "You said ONE, right?", "Where'd my fries go?", "I thought we were sharing!", "Tinyy's on later.", "Save me a spot up front."],
  ["How's that fish?", "Crispy all the way through.", "Trade you a wing.", "Make it two.", "Bowling after this?", "Loser buys next time."],
];
