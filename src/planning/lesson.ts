import { z } from "zod";
import { canReach, LOTS, METERS, USES } from "./block";

/** A lesson is plain data: written by hand, in the editor, or by any other tool that can write JSON. */

const short = z.string().trim().max(160);
const long = z.string().trim().max(1400);
const web = z.string().trim().max(400).refine((u) => u === "" || /^https?:\/\//i.test(u), "Links start with https://");
export const SPEAKERS = {
  church_hat_lady: "Neighbor in the church hat",
  flatcap_grandpa: "Grandfather in the flat cap",
  scrubs_nurse: "Nurse",
  glasses_backpack_student: "Student",
  mechanic_coverall_man: "Mechanic",
  pink_church_grandma: "Grandmother with the cane",
  suit_briefcase_man: "Man in the suit",
  silver_locs_reader: "Reader with the book",
  denim_photographer: "Photographer",
  headwrap_grocery_woman: "Woman with the groceries",
  sunday_suit_elder: "Elder in the Sunday suit",
  puffs_little_girl: "Little girl",
} as const;
const speaker = z.enum(Object.keys(SPEAKERS) as [keyof typeof SPEAKERS, ...(keyof typeof SPEAKERS)[]]);
export type Speaker = z.infer<typeof speaker>;

const use = z.enum(USES);
const street = z.object({ trees: z.boolean(), crossing: z.boolean(), bus: z.boolean() });
const block = z.object({ lots: z.array(use).length(LOTS), street });
const goal = z.object({ meter: z.enum(METERS), is: z.enum(["least", "most"]), value: z.number().min(0).max(200) });

const say = z.object({ type: z.literal("say"), who: speaker, text: long });
const learn = z.object({ type: z.literal("learn"), title: short, text: long, source: short.default(""), link: web.default("") });
const ask = z.object({ type: z.literal("ask"), text: long, options: z.array(z.object({ text: short, right: z.boolean(), why: long.default("") })).min(2).max(6) });
const sort = z.object({ type: z.literal("sort"), text: long, groups: z.array(short).min(2).max(4), items: z.array(z.object({ text: long, group: z.number().int().min(0).max(3), why: long.default("") })).min(1).max(8) });
const build = z.object({ type: z.literal("build"), title: short, text: long, start: block, allowed: z.array(use).min(1), goals: z.array(goal).max(5) });
const poll = z.object({ type: z.literal("poll"), text: long, options: z.array(short).min(2).max(6) });
const write = z.object({ type: z.literal("write"), text: long });
const visit = z.object({ type: z.literal("visit"), place: z.string().trim().max(30), text: long });
export const Step = z.discriminatedUnion("type", [say, learn, ask, sort, build, poll, write, visit]);
export type Step = z.infer<typeof Step>;
export type StepOf<T extends Step["type"]> = Extract<Step, { type: T }>;

export const Lesson = z.object({
  v: z.literal(1),
  id: z.string().trim().min(1).max(60),
  title: short.min(1),
  blurb: long.default(""),
  by: short.default(""),
  minutes: z.number().int().min(1).max(240),
  objectives: z.array(short).max(6).default([]),
  steps: z.array(Step).min(1).max(40),
});
export type Lesson = z.infer<typeof Lesson>;

export const KINDS: Record<Step["type"], { name: string; about: string }> = {
  say: { name: "Someone talks", about: "A resident says something in their own words" },
  learn: { name: "Explain", about: "A fact or idea, with where it comes from" },
  ask: { name: "Question", about: "Pick an answer, with feedback for each" },
  sort: { name: "Sort", about: "Put each example in the right group" },
  build: { name: "Build the block", about: "Change the street to reach goals you set" },
  poll: { name: "Opinion", about: "No right answer, just what people think" },
  write: { name: "Comment", about: "Learners answer in their own words" },
  visit: { name: "Visit a place", about: "Walk around somewhere in the 3D city" },
};
export const PLACES: Record<string, string> = {
  crosstown: "Crosstown Concourse",
  bealestage: "Beale Street",
  tomlee: "Tom Lee Park",
  churchpark: "Church Park",
  fourway: "Four Way and Royal Studios",
  shelby: "Shelby Farms",
  campus: "University of Memphis",
  trolley: "Main Street trolley",
  stax: "Stax",
  zoo: "Overton Park and the zoo",
};

export const EMPTY_STREET = { trees: false, crossing: false, bus: false };
export function blank(type: Step["type"]): Step {
  switch (type) {
    case "say":
      return { type, who: "church_hat_lady", text: "" };
    case "learn":
      return { type, title: "", text: "", source: "", link: "" };
    case "ask":
      return { type, text: "", options: [{ text: "", right: true, why: "" }, { text: "", right: false, why: "" }] };
    case "sort":
      return { type, text: "", groups: ["", ""], items: [{ text: "", group: 0, why: "" }] };
    case "build":
      return { type, title: "", text: "", start: { lots: ["house", "vacant", "vacant", "parking", "house"], street: { ...EMPTY_STREET } }, allowed: [...USES], goals: [{ meter: "homes", is: "least", value: 10 }] };
    case "poll":
      return { type, text: "", options: ["", ""] };
    case "write":
      return { type, text: "" };
    case "visit":
      return { type, place: "crosstown", text: "" };
  }
}
export const newId = () => `lesson-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const blankLesson = (): Lesson => ({ v: 1, id: newId(), title: "New lesson", blurb: "", by: "", minutes: 10, objectives: [""], steps: [blank("learn")] });

/** What an author should look at before sharing. Nothing here stops them. */
export function problems(l: Lesson): { step: number; text: string }[] {
  const out: { step: number; text: string }[] = [];
  const no = (step: number, text: string) => out.push({ step, text });
  if (!l.title.trim()) no(-1, "The lesson has no title.");
  if (!l.objectives.some((o) => o.trim())) no(-1, "Say what people will be able to do after the lesson.");
  l.steps.forEach((s, i) => {
    if (s.type !== "learn" && s.type !== "build" && !s.text.trim()) no(i, "There is no text yet.");
    if (s.type === "learn") {
      if (!s.title.trim() && !s.text.trim()) no(i, "There is no text yet.");
      else if (!s.source.trim()) no(i, "Say where this fact comes from.");
      if (s.link && !web.safeParse(s.link).success) no(i, "The link should start with https://");
    }
    if (s.type === "ask") {
      if (s.options.some((o) => !o.text.trim())) no(i, "One of the answers is empty.");
      if (!s.options.some((o) => o.right)) no(i, "Mark which answer is right.");
    }
    if (s.type === "sort") {
      if (s.groups.some((g) => !g.trim())) no(i, "One of the groups has no name.");
      if (s.items.some((t) => !t.text.trim())) no(i, "One of the examples is empty.");
    }
    if (s.type === "poll" && s.options.some((o) => !o.trim())) no(i, "One of the choices is empty.");
    if (s.type === "build") {
      if (!s.title.trim()) no(i, "Give this block a title.");
      if (s.goals.length && !canReach(s.goals, s.allowed)) no(i, "These goals cannot all be met with the buildings you allow.");
    }
  });
  return out;
}

/** Reads a lesson somebody sent. Anything that is not one says so in words, and nothing of it is used. */
export function parse(text: string): { lesson: Lesson } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "That file is not a lesson." };
  }
  const r = Lesson.safeParse(raw);
  if (r.success) return { lesson: r.data };
  const at = r.error.issues[0];
  return { error: `That lesson could not be read${at ? ` (${at.path.join(" › ") || "file"}: ${at.message})` : ""}.` };
}

/* A lesson travels inside its own link: squeezed, and after the #, so no server ever sees it. */
const through = async (bytes: Uint8Array<ArrayBuffer>, pipe: GenericTransformStream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(pipe as ReadableWritablePair<Uint8Array, BufferSource>)).arrayBuffer());
export async function pack(l: Lesson) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(l)), new CompressionStream("deflate-raw"));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export async function unpack(code: string) {
  try {
    const s = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = await through(Uint8Array.from(s, (c) => c.charCodeAt(0)), new DecompressionStream("deflate-raw"));
    return parse(new TextDecoder().decode(bytes));
  } catch {
    return { error: "That link is cut short or damaged. Ask for it again." };
  }
}
