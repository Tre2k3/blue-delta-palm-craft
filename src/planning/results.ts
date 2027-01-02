import type { Block } from "./block";
import type { Lesson, Step } from "./lesson";

/** What a learner did, step by step. It stays on their device until they choose to save it to a file. */
export type Answer = { step: number; kind: Step["type"]; /** Share right, 0..1. Null where there is no right answer. */ score: number | null; said: string; block?: Block };
export type Attempt = { id: string; lesson: string; title: string; who: string; start: number; end: number | null; answers: Answer[] };

export const graded = (a: Attempt) => a.answers.filter((x) => x.score !== null);
export const percent = (a: Attempt) => {
  const g = graded(a);
  return g.length ? Math.round((g.reduce((n, x) => n + x.score!, 0) / g.length) * 100) : null;
};

/** A cell a spreadsheet will show and never run. */
export const cell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
};
export function csv(list: Attempt[]) {
  const rows = [["Learner", "Lesson", "Started", "Finished", "Minutes", "Lesson score %", "Step", "Kind", "Step score %", "Answer"]];
  for (const a of list) {
    const head = [a.who || "Not given", a.title, new Date(a.start).toISOString(), a.end ? new Date(a.end).toISOString() : "", a.end ? String(Math.round((a.end - a.start) / 6000) / 10) : "", String(percent(a) ?? "")];
    for (const x of a.answers) rows.push([...head, String(x.step + 1), x.kind, x.score === null ? "" : String(Math.round(x.score * 100)), x.said]);
    if (!a.answers.length) rows.push([...head, "", "", "", ""]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/** The same as xAPI statements, the format learning systems read. The learner is a name on this device and nothing else. */
export function xapi(list: Attempt[], lessons: Lesson[], home: string) {
  const verb = (id: string, name: string) => ({ id: `http://adlnet.gov/expapi/verbs/${id}`, display: { "en-US": name } });
  return list.flatMap((a) => {
    const actor = { objectType: "Agent", name: a.who || "Learner", account: { homePage: home, name: a.id } };
    const l = lessons.find((x) => x.id === a.lesson);
    const thing = (id: string, name: string, type: string) => ({ id: `${home}/plan/${encodeURIComponent(id)}`, definition: { name: { "en-US": name }, type: `http://adlnet.gov/expapi/activities/${type}` } });
    const out: unknown[] = a.answers.map((x) => {
      const s = l?.steps[x.step];
      const name = (s && ("title" in s ? s.title : s.text)) || `Step ${x.step + 1}`;
      return {
        actor,
        verb: x.score === null ? verb("responded", "responded") : verb("answered", "answered"),
        object: thing(`${a.lesson}/${x.step + 1}`, name.slice(0, 200), "interaction"),
        result: { response: x.said, ...(x.score === null ? {} : { score: { scaled: x.score }, success: x.score === 1 }) },
        timestamp: new Date(a.end ?? a.start).toISOString(),
      };
    });
    if (a.end) {
      const p = percent(a);
      out.push({
        actor,
        verb: verb("completed", "completed"),
        object: thing(a.lesson, a.title, "lesson"),
        result: { completion: true, duration: `PT${Math.round((a.end - a.start) / 1000)}S`, ...(p === null ? {} : { score: { scaled: p / 100 } }) },
        timestamp: new Date(a.end).toISOString(),
      });
    }
    return out;
  });
}

/* The shelf on this device. */
const read = <T,>(key: string, empty: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? empty;
  } catch {
    return empty;
  }
};
const keep = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export const shelf = {
  mine: () => read<Lesson[]>("plan-lessons", []),
  keepMine: (l: Lesson[]) => keep("plan-lessons", l),
  tries: () => read<Attempt[]>("plan-results", []),
  keepTries: (a: Attempt[]) => keep("plan-results", a.slice(-200)),
  who: () => read<string>("plan-who", ""),
  keepWho: (s: string) => keep("plan-who", s),
};
export function save(name: string, type: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
