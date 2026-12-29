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
