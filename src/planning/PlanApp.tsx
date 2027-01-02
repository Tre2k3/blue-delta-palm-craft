import { ArrowLeft, Download, FileUp, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, H, Say, Whose } from "./bits";
import { USES, type Block } from "./block";
import { Editor } from "./Editor";
import { blankLesson, newId, parse, unpack, type Lesson } from "./lesson";
import { Player } from "./Player";
import { csv, graded, percent, save, shelf, xapi, type Attempt } from "./results";
import { STARTERS } from "./starter";
import { Street } from "./Street";

const COVER: Block = { lots: ["house", "mixed", "park", "cottages", "townhomes"], street: { trees: true, crossing: true, bus: true } };
/** The whole block to play with, no goals and no rules. */
const FREE: Lesson = {
  v: 1,
  id: "free-build",
  title: "Free build",
  blurb: "",
  by: "",
  minutes: 10,
  objectives: [],
  steps: [{ type: "build", title: "Your street", text: "No goals and no rules. Change anything, and see what the neighbors say.", start: { lots: ["house", "vacant", "vacant", "parking", "house"], street: { trees: false, crossing: false, bus: false } }, allowed: [...USES], goals: [] }],
};

type Where = { at: "home" } | { at: "results" } | { at: "play"; lesson: Lesson; trial?: number } | { at: "edit"; id: string };

export function PlanApp() {
  const [where, setWhere] = useState<Where>({ at: "home" });
  const [mine, setMine] = useState<Lesson[]>([]);
  const [open, setOpen] = useState(-1);
  const [told, setTold] = useState("");

  useEffect(() => {
    setMine(shelf.mine());
    const look = () => {
      const code = /^#s=(.+)$/.exec(location.hash)?.[1];
      if (!code) return;
      void unpack(code).then((r) => ("lesson" in r ? setWhere({ at: "play", lesson: r.lesson }) : setTold(r.error)));
    };
    look();
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);

  const keep = useCallback((next: Lesson[]) => {
    setMine(next);
    if (!shelf.keepMine(next)) setTold("This device is out of room, so the last change was not saved. Save the lesson as a file.");
  }, []);
  const home = () => {
    if (location.hash) history.replaceState(null, "", location.pathname);
    setWhere({ at: "home" });
  };
  const edit = (l: Lesson) => {
    if (location.hash) history.replaceState(null, "", location.pathname);
    keep([...mine.filter((x) => x.id !== l.id), l]);
    setOpen(-1);
    setWhere({ at: "edit", id: l.id });
  };
  const copy = (l: Lesson) => edit({ ...structuredClone(l), id: newId(), title: `${l.title} (my version)`.slice(0, 160) });
  const bring = async (f: File) => {
    if (f.size > 500_000) return setTold("That file is too big to be a lesson.");
    const r = parse(await f.text());
    if ("error" in r) setTold(r.error);
    else edit({ ...r.lesson, id: newId() });
  };

  if (where.at === "play") {
    const { lesson, trial } = where;
    if (trial !== undefined) return <Player lesson={lesson} trial from={trial} onLeave={() => setWhere({ at: "edit", id: lesson.id })} />;
    return <Player key={lesson.id} lesson={lesson} onLeave={home} onCopy={lesson.id === FREE.id ? undefined : () => copy(lesson)} />;
  }
  if (where.at === "edit") {
    const l = mine.find((x) => x.id === where.id);
    if (l)
      return (
        <Editor
          lesson={l}
          open={Math.min(open, l.steps.length - 1)}
          setOpen={setOpen}
          change={(n) => keep(mine.map((x) => (x.id === n.id ? n : x)))}
          onLeave={home}
          onTry={(trial) => setWhere({ at: "play", lesson: l, trial })}
          onDelete={() => {
            keep(mine.filter((x) => x.id !== l.id));
            home();
          }}
        />
      );
  }
  if (where.at === "results") return <Results lessons={[...STARTERS, ...mine]} onLeave={home} />;
  return <Home mine={mine} told={told} play={(lesson) => setWhere({ at: "play", lesson })} edit={edit} copy={copy} bring={bring} results={() => setWhere({ at: "results" })} />;
}

function Home({ mine, told, play, edit, copy, bring, results }: { mine: Lesson[]; told: string; play: (l: Lesson) => void; edit: (l: Lesson) => void; copy: (l: Lesson) => void; bring: (f: File) => Promise<void>; results: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="h-dvh overflow-y-auto bg-[#f6efdf] text-[#14202a]" data-plan-home>
      <div className="h-[44dvh] min-h-64 lg:h-[52dvh]">
        <Street block={COVER} lot={null} />
      </div>
      <main className="mx-auto max-w-5xl px-5 py-8 text-lg leading-relaxed sm:px-8">
        <h1 className="text-balance font-display text-6xl leading-[0.9] tracking-wide sm:text-8xl">Block Lab</h1>
        <p className="mt-3 max-w-2xl text-xl">Learn how a city gets planned by planning one street yourself. Then write your own lessons, without code.</p>
        {told && (
          <p role="alert" className="mt-5 rounded-lg bg-[#fbe6c3] p-4 text-base text-[#6b3d0c]">
            {told}
          </p>
        )}
        <h2 className="mt-10 font-display text-4xl tracking-wide">Lessons</h2>
        <ul className="mt-2 divide-y divide-[#d9ccb0] border-y border-[#d9ccb0]">
          {STARTERS.map((l) => (
            <Row key={l.id} l={l}>
              <Btn look="main" data-play={l.id} onClick={() => play(l)}>
                <Play className="h-5 w-5" /> Start
              </Btn>
              <Btn onClick={() => copy(l)}>
                <Pencil className="h-5 w-5" /> Make my own version
              </Btn>
            </Row>
          ))}
          <Row l={{ ...FREE, blurb: "Just the street and the neighbors. No goals, no score." }}>
            <Btn onClick={() => play(FREE)}>
              <Play className="h-5 w-5" /> Open
            </Btn>
          </Row>
        </ul>
        <h2 className="mt-12 font-display text-4xl tracking-wide">Your lessons</h2>
        {mine.length > 0 ? (
          <ul className="mt-2 divide-y divide-[#d9ccb0] border-y border-[#d9ccb0]">
            {mine.map((l) => (
              <Row key={l.id} l={l}>
                <Btn look="main" onClick={() => edit(l)}>
                  <Pencil className="h-5 w-5" /> Edit
                </Btn>
                <Btn onClick={() => play(l)}>
                  <Play className="h-5 w-5" /> Start
                </Btn>
              </Row>
            ))}
          </ul>
        ) : (
          <p className="mt-2">None yet. Start from a blank page, or make your own version of a lesson above.</p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Btn data-new onClick={() => edit(blankLesson())}>
            <Plus className="h-5 w-5" /> Write a new lesson
          </Btn>
          <Btn onClick={() => file.current?.click()}>
            <FileUp className="h-5 w-5" /> Open a lesson file
          </Btn>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void bring(f);
            }}
          />
          <Btn onClick={results}>See results</Btn>
        </div>
        <footer className="mt-14 border-t border-[#d9ccb0] pt-5">
          <Whose />
        </footer>
      </main>
    </div>
  );
}

const Row = ({ l, children }: { l: Lesson; children: React.ReactNode }) => (
  <li className="flex flex-col gap-4 py-5 md:flex-row md:items-center">
    <div className="min-w-0 flex-1">
      <h3 className="text-xl font-semibold">{l.title}</h3>
      {l.blurb && (
        <div className="max-w-2xl text-base">
          <Say text={l.blurb} />
        </div>
      )}
      <p className="text-base text-[#4d5a60]">
        About {l.minutes} minutes, {l.steps.length} {l.steps.length === 1 ? "step" : "steps"}
      </p>
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </li>
);

/** Who did what on this device, where people got stuck, and files a learning system or a spreadsheet can read. */
function Results({ lessons, onLeave }: { lessons: Lesson[]; onLeave: () => void }) {
  const [list, setList] = useState<Attempt[]>([]);
  const [sure, setSure] = useState(false);
  useEffect(() => setList(shelf.tries()), []);
  const rows = [...list].reverse();
  const stuck = lessons.flatMap((l) =>
    l.steps.flatMap((s, i) => {
      const got = list.filter((a) => a.lesson === l.id).flatMap((a) => graded(a).filter((x) => x.step === i));
      if (!got.length) return [];
      return [{ key: `${l.id}-${i}`, lesson: l.title, text: "title" in s ? s.title : s.text, people: got.length, share: Math.round((got.reduce((n, x) => n + x.score!, 0) / got.length) * 100) }];
    }),
  ).sort((a, b) => a.share - b.share);
  return (
    <div className="h-dvh overflow-y-auto bg-[#f6efdf] text-[#14202a]">
      <main className="mx-auto max-w-5xl px-5 py-5 text-lg sm:px-8">
        <Btn look="quiet" className="!px-0" onClick={onLeave}>
          <ArrowLeft className="h-5 w-5" /> Lessons
        </Btn>
        <div className="mt-3">
          <H big>Results</H>
        </div>
        <p className="mt-3 max-w-2xl">These are the lessons taken on this device. To collect answers from other people, ask them to press “Save my answers” at the end and send you the file.</p>
        {rows.length === 0 ? (
          <p className="mt-8 font-semibold">Nobody has taken a lesson on this device yet.</p>
        ) : (
          <>
            <div className="mt-5 flex flex-wrap gap-2">
              <Btn look="main" onClick={() => save("block-lab-results.csv", "text/csv", csv(list))}>
                <Download className="h-5 w-5" /> Spreadsheet (CSV)
              </Btn>
              <Btn onClick={() => save("block-lab-results-xapi.json", "application/json", JSON.stringify(xapi(list, lessons, location.origin), null, 2))}>
                <Download className="h-5 w-5" /> For a learning system (xAPI)
              </Btn>
            </div>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-base">
                <thead className="text-left text-sm text-[#4d5a60]">
                  <tr>
                    <th className="py-2 font-semibold">Learner</th>
                    <th className="py-2 font-semibold">Lesson</th>
                    <th className="py-2 font-semibold">Started</th>
                    <th className="py-2 text-right font-semibold">Minutes</th>
                    <th className="py-2 text-right font-semibold">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => {
                    const p = percent(a);
                    return (
                      <tr key={a.id} className="border-t border-[#d9ccb0]">
                        <td className="py-2 pr-3">{a.who || "Not given"}</td>
                        <td className="py-2 pr-3">{a.title}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{new Date(a.start).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</td>
                        <td className="py-2 text-right tabular-nums">{a.end ? Math.max(1, Math.round((a.end - a.start) / 60000)) : "Not finished"}</td>
                        <td className="py-2 text-right tabular-nums">{p === null ? "None" : `${p}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {stuck.length > 0 && (
              <>
                <h2 className="mt-10 font-display text-4xl tracking-wide">Where people got stuck</h2>
                <p className="text-base text-[#4d5a60]">Lowest scores first. These are the parts to explain better.</p>
                <ul className="mt-3 space-y-4">
                  {stuck.map((q) => (
                    <li key={q.key}>
                      <div className="flex items-baseline gap-4 text-base">
                        <span className="min-w-0 flex-1">{q.text}</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums">
                          {q.share}% right, {q.people} {q.people === 1 ? "person" : "people"}
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 rounded bg-[#e2d5b8]">
                        <div className="h-full rounded bg-[#14507a]" style={{ width: `${q.share}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="mt-10 border-t border-[#d9ccb0] pt-5">
              {sure ? (
                <div className="flex flex-wrap items-center gap-3 text-base">
                  <span>Erase all {list.length} results from this device for good?</span>
                  <Btn
                    className="!border-[#b8402c] !text-[#8a2f22]"
                    onClick={() => {
                      shelf.keepTries([]);
                      setList([]);
                      setSure(false);
                    }}
                  >
                    Erase results
                  </Btn>
                  <Btn onClick={() => setSure(false)}>Keep them</Btn>
                </div>
              ) : (
                <Btn look="quiet" className="!px-0 !text-[#8a2f22]" onClick={() => setSure(true)}>
                  <Trash2 className="h-5 w-5" /> Erase these results
                </Btn>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
