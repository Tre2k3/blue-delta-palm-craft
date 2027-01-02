import { ArrowLeft, ArrowRight, Check, Eye, MapPin, Quote, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn, Face, H, nameOf, Say } from "./bits";
import { goalText, INFO, METER, METERS, NEEDS, reached, read, STREET, voices, type Block, type Need, type Street as StreetBits, type Use } from "./block";
import { PLACES, type Lesson, type StepOf } from "./lesson";
import { csv, percent, save, shelf, type Answer, type Attempt } from "./results";
import { Street } from "./Street";

const FIRST: Block = { lots: ["house", "vacant", "mixed", "park", "house"], street: { trees: true, crossing: true, bus: false } };
type Give = (a: Omit<Answer, "step" | "kind">, again?: boolean) => void;

/** Plays one lesson from start to finish, and keeps what was answered on this device. */
export function Player({ lesson, from = 0, trial, onLeave, onCopy }: { lesson: Lesson; from?: number; trial?: boolean; onLeave: () => void; onCopy?: () => void }) {
  const [at, setAt] = useState(trial ? from : -1);
  const [who, setWho] = useState("");
  const [lot, setLot] = useState<number | null>(null);
  const [built, setBuilt] = useState<Record<number, Block>>({});
  const [before, setBefore] = useState(false);
  const [tries, setTries] = useState<Attempt>(() => fresh(lesson));
  const top = useRef<HTMLDivElement>(null);
  const step = lesson.steps[at];
  const done = at >= lesson.steps.length;

  useEffect(() => setWho(shelf.who()), []);
  // Every step starts at its top, and says so to a screen reader.
  useEffect(() => {
    top.current?.scrollTo(0, 0);
    if (at >= 0) top.current?.focus({ preventScroll: true });
    setBefore(false);
    setLot(lesson.steps[at]?.type === "build" ? Math.max(0, (lesson.steps[at] as StepOf<"build">).start.lots.findIndex((u) => u === "vacant" || u === "parking")) : null);
  }, [at, lesson]);

  // The street on show: this step's, or the last one the learner made.
  const block = useMemo(() => {
    if (step?.type === "build") return before ? step.start : (built[at] ?? step.start);
    for (let i = Math.min(at, lesson.steps.length - 1); i >= 0; i--) if (built[i]) return built[i]!;
    const next = lesson.steps.find((s) => s.type === "build");
    return next?.type === "build" ? next.start : FIRST;
  }, [step, before, built, at, lesson]);

  const keep = (a: Attempt) => {
    setTries(a);
    if (!trial) shelf.keepTries([...shelf.tries().filter((t) => t.id !== a.id), a]);
  };
  const begin = () => {
    shelf.keepWho(who.trim());
    setBuilt({});
    keep({ ...fresh(lesson), who: who.trim() });
    setAt(0);
  };
  const give: Give = (a, again) => {
    const had = tries.answers.find((x) => x.step === at);
    if (had && !again) return;
    keep({ ...tries, answers: [...tries.answers.filter((x) => x.step !== at), { step: at, kind: step!.type, ...a }].sort((x, y) => x.step - y.step) });
  };
  const next = () => {
    if (step?.type === "build") {
      const b = built[at] ?? step.start;
      const r = read(b);
      const met = step.goals.filter((g) => reached(g, r)).length;
      const said = `${b.lots.map((u) => INFO[u].name).join(", ")}; street: ${(Object.keys(STREET) as (keyof StreetBits)[]).filter((k) => b.street[k]).map((k) => STREET[k].name).join(", ") || "nothing added"}; goals met ${met} of ${step.goals.length}`;
      const a: Answer = { step: at, kind: "build", score: step.goals.length ? met / step.goals.length : null, said, block: b };
      const answers = [...tries.answers.filter((x) => x.step !== at), a];
      keep({ ...tries, answers, end: at + 1 === lesson.steps.length ? Date.now() : tries.end });
    } else if (at + 1 === lesson.steps.length) keep({ ...tries, end: Date.now() });
    setAt(at + 1);
  };
  const mine = tries.answers.find((x) => x.step === at);
  const waiting = (step?.type === "ask" || step?.type === "sort" || step?.type === "poll") && !mine;
  const unmet = step?.type === "build" && step.goals.some((g) => !reached(g, read(built[at] ?? step.start)));
  const change = (b: Block) => {
    setBefore(false);
    setBuilt({ ...built, [at]: b });
  };

  return (
    <div className="flex h-dvh flex-col bg-[#f6efdf] text-[#14202a]">
      <header className="flex items-center gap-3 border-b border-[#d9ccb0] bg-[#fffaf0] px-3 py-2 sm:px-5">
        <Btn look="quiet" className="!px-2" onClick={onLeave} aria-label={trial ? "Back to the editor" : "Leave the lesson"}>
          <ArrowLeft className="h-5 w-5" />
          <span className="hidden sm:inline">{trial ? "Back to editing" : "Leave"}</span>
        </Btn>
        <h1 className="min-w-0 flex-1 truncate font-semibold">{lesson.title}</h1>
        {at >= 0 && !done && (
          <div className="flex items-center gap-3">
            <div className="hidden h-2 w-40 overflow-hidden rounded bg-[#e2d5b8] sm:block">
              <div className="h-full bg-[#14507a] transition-[width]" style={{ width: `${((at + 1) / lesson.steps.length) * 100}%` }} />
            </div>
            <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
              {at + 1} of {lesson.steps.length}
            </span>
          </div>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className={`${step?.type === "build" ? "h-[46dvh]" : "h-[30dvh]"} shrink-0 lg:h-auto lg:min-w-0 lg:flex-1`}>
          <Street block={block} lot={before ? null : lot} onLot={step?.type === "build" ? setLot : undefined} tag={before ? "How it started" : undefined} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:w-[30rem] lg:flex-none xl:w-[34rem]">
          <div ref={top} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto p-5 text-lg leading-relaxed outline-none sm:p-7" data-step={step?.type ?? (done ? "end" : "start")}>
            {at < 0 && <Cover lesson={lesson} who={who} setWho={setWho} />}
            {step?.type === "say" && (
              <figure>
                <div className="flex items-center gap-4">
                  <Face who={step.who} size={88} />
                  <figcaption className="text-base font-semibold text-[#4d5a60]">{nameOf(step.who)}</figcaption>
                </div>
                <blockquote className="mt-5 text-xl leading-relaxed">
                  <Quote aria-hidden className="mb-2 h-6 w-6 text-[#a8641c]" />
                  <Say text={step.text} />
                </blockquote>
              </figure>
            )}
            {step?.type === "learn" && (
              <>
                <H>{step.title}</H>
                <div className="mt-4">
                  <Say text={step.text} />
                </div>
                {step.source && (
                  <p className="mt-6 border-t border-[#d9ccb0] pt-3 text-base text-[#4d5a60]">
                    Source:{" "}
                    {step.link ? (
                      <a className="font-semibold text-[#14507a] underline underline-offset-4" href={step.link} target="_blank" rel="noopener noreferrer">
                        {step.source}
                      </a>
                    ) : (
                      step.source
                    )}
                  </p>
                )}
              </>
            )}
            {step?.type === "ask" && <Ask key={at} step={step} mine={mine} give={give} />}
            {step?.type === "sort" && <Sort key={at} step={step} mine={mine} give={give} />}
            {step?.type === "poll" && <Poll step={step} mine={mine} give={give} />}
            {step?.type === "write" && <Write key={at} step={step} mine={mine} give={give} />}
            {step?.type === "visit" && (
              <>
                <H>{PLACES[step.place] ?? "Out in the city"}</H>
                <div className="mt-4">
                  <Say text={step.text} />
                </div>
                <a href={`/?visit=${encodeURIComponent(step.place)}`} target="_blank" rel="noopener" onClick={() => give({ score: null, said: `Opened ${PLACES[step.place] ?? step.place}` })} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#b9a986] bg-[#fffaf0] px-4 py-2 text-base font-semibold hover:bg-[#f1e7d0]">
                  <MapPin className="h-5 w-5" /> Walk around it in 3D
                </a>
                <p className="mt-3 text-base text-[#4d5a60]">It opens the Memphis game in a new tab. The game’s city is a drawing of the real one, not a survey of it. Your lesson stays here.</p>
              </>
            )}
            {step?.type === "build" && <Build step={step} block={built[at] ?? step.start} change={change} lot={lot} before={before} setBefore={setBefore} />}
            {done && <End lesson={lesson} a={tries} trial={trial} onCopy={onCopy} />}
          </div>
          <nav className="flex items-center justify-between gap-3 border-t border-[#d9ccb0] bg-[#fffaf0] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7">
            {at < 0 ? (
              <Btn look="main" className="w-full" onClick={begin}>
                Start the lesson <ArrowRight className="h-5 w-5" />
              </Btn>
            ) : done ? (
              <>
                <Btn onClick={() => (trial ? setAt(0) : setAt(-1))}>
                  <RotateCcw className="h-5 w-5" /> Do it again
                </Btn>
                <Btn look="main" onClick={onLeave}>
                  {trial ? "Back to editing" : "Finish"}
                </Btn>
              </>
            ) : (
              <>
                <Btn disabled={at === 0} onClick={() => setAt(at - 1)}>
                  Back
                </Btn>
                <Btn look="main" data-next disabled={waiting} onClick={next}>
                  {waiting ? "Answer to go on" : unmet ? "Go on anyway" : "Next"} <ArrowRight className="h-5 w-5" />
                </Btn>
              </>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}

const fresh = (l: Lesson): Attempt => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, lesson: l.id, title: l.title, who: "", start: Date.now(), end: null, answers: [] });

function Cover({ lesson, who, setWho }: { lesson: Lesson; who: string; setWho: (s: string) => void }) {
  return (
    <>
      <H big>{lesson.title}</H>
      <div className="mt-4">
        <Say text={lesson.blurb} />
      </div>
      <p className="mt-3 text-base text-[#4d5a60]">
        About {lesson.minutes} minutes{lesson.by ? `. ${lesson.by}` : ""}
      </p>
      {lesson.objectives.some((o) => o.trim()) && (
        <>
          <h3 className="mt-6 font-semibold">After this you can</h3>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {lesson.objectives.filter((o) => o.trim()).map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </>
      )}
      <label className="mt-7 block text-base font-semibold">
        Your name or initials <span className="font-normal text-[#4d5a60]">(optional)</span>
        <input value={who} maxLength={60} onChange={(e) => setWho(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-[#b9a986] bg-white px-3 text-lg font-normal" />
      </label>
      <p className="mt-2 text-base text-[#4d5a60]">Your answers stay on this device. Nothing is sent anywhere.</p>
    </>
  );
}

const Note = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <div className={`mt-2 flex gap-2 rounded-lg p-3 text-base ${ok ? "bg-[#dcebd8] text-[#1c4a2a]" : "bg-[#f6dcd0] text-[#7a2a1c]"}`}>
    {ok ? <Check className="mt-0.5 h-5 w-5 shrink-0" aria-label="Right" /> : <X className="mt-0.5 h-5 w-5 shrink-0" aria-label="Not quite" />}
    <span>{children}</span>
  </div>
);
const choice = (on: boolean) => `block w-full min-h-12 rounded-lg border px-4 py-3 text-left text-lg leading-snug ${on ? "border-[#14507a] bg-[#dce9f1] font-semibold" : "border-[#b9a986] bg-[#fffaf0] hover:bg-[#f1e7d0]"}`;

/** The first pick is what counts. After that the others can be opened too, because the wrong ones teach as well. */
function Ask({ step, mine, give }: { step: StepOf<"ask">; mine?: Answer; give: Give }) {
  const [open, setOpen] = useState<number[]>(() => (mine ? [step.options.findIndex((o) => o.text === mine.said)] : []));
  const pick = (i: number) => {
    const o = step.options[i]!;
    give({ score: o.right ? 1 : 0, said: o.text });
    setOpen([...new Set([...open, i])]);
  };
  return (
    <div>
      <h2 className="text-2xl font-semibold leading-snug">{step.text}</h2>
      <div className="mt-5 space-y-3">
        {step.options.map((o, i) => (
          <div key={i}>
            <button data-option={i} className={choice(open.includes(i))} onClick={() => pick(i)}>
              {o.text}
            </button>
            {open.includes(i) && <Note ok={o.right}>{o.why || (o.right ? "Right." : "Not quite.")}</Note>}
          </div>
        ))}
      </div>
      {open.length > 0 && open.length < step.options.length && <p className="mt-4 text-base text-[#4d5a60]">Tap the other answers to see why they do or don’t fit. Your first pick is the one that counts.</p>}
    </div>
  );
}

function Sort({ step, mine, give }: { step: StepOf<"sort">; mine?: Answer; give: Give }) {
  const [put, setPut] = useState<Record<number, number>>(() => {
    if (!mine) return {};
    const said = mine.said.split(" | ");
    return Object.fromEntries(step.items.map((_, i) => [i, step.groups.indexOf(said[i] ?? "")]));
  });
  const all = step.items.every((_, i) => put[i] !== undefined);
  return (
    <div>
      <h2 className="text-2xl font-semibold leading-snug">{step.text}</h2>
      <ol className="mt-5 space-y-6">
        {step.items.map((t, i) => (
          <li key={i}>
            <p>{t.text}</p>
            <div role="radiogroup" aria-label={t.text} className="mt-2 flex flex-wrap gap-2">
              {step.groups.map((g, k) => (
                <button key={k} role="radio" aria-checked={put[i] === k} data-sort={`${i}-${k}`} disabled={!!mine} onClick={() => setPut({ ...put, [i]: k })} className={`min-h-11 rounded-lg border px-4 py-2 text-base ${put[i] === k ? "border-[#14507a] bg-[#14507a] font-semibold text-white" : "border-[#b9a986] bg-[#fffaf0] hover:bg-[#f1e7d0]"}`}>
                  {g}
                </button>
              ))}
            </div>
            {mine && (
              <Note ok={put[i] === t.group}>
                {put[i] !== t.group && <strong>{step.groups[t.group]}. </strong>}
                {t.why || (put[i] === t.group ? "Right." : "")}
              </Note>
            )}
          </li>
        ))}
      </ol>
      {!mine && (
        <Btn className="mt-6" disabled={!all} data-check onClick={() => give({ score: step.items.filter((t, i) => put[i] === t.group).length / step.items.length, said: step.items.map((_, i) => step.groups[put[i]!]).join(" | ") })}>
          Check my answers
        </Btn>
      )}
    </div>
  );
}

const Poll = ({ step, mine, give }: { step: StepOf<"poll">; mine?: Answer; give: Give }) => (
  <div>
    <h2 className="text-2xl font-semibold leading-snug">{step.text}</h2>
    <p className="mt-2 text-base text-[#4d5a60]">There is no right answer. This one is not scored.</p>
    <div role="radiogroup" className="mt-5 space-y-3">
      {step.options.map((o, i) => (
        <button key={i} role="radio" aria-checked={mine?.said === o} data-option={i} className={choice(mine?.said === o)} onClick={() => give({ score: null, said: o }, true)}>
          {o}
        </button>
      ))}
    </div>
  </div>
);

const Write = ({ step, mine, give }: { step: StepOf<"write">; mine?: Answer; give: Give }) => (
  <label className="block">
    <span className="text-2xl font-semibold leading-snug">{step.text}</span>
    <textarea defaultValue={mine?.said ?? ""} maxLength={2000} rows={6} onChange={(e) => give({ score: null, said: e.target.value }, true)} className="mt-5 block w-full rounded-lg border border-[#b9a986] bg-white p-3 text-lg" />
    <span className="mt-2 block text-base text-[#4d5a60]">You can skip this one.</span>
  </label>
);

const MOOD = { glad: ["Likes it", "#2c8a4a"], torn: ["In two minds", "#a8641c"], worried: ["Worried", "#b8402c"] } as const;
function Build({ step, block, change, lot, before, setBefore }: { step: StepOf<"build">; block: Block; change: (b: Block) => void; lot: number | null; before: boolean; setBefore: (b: boolean) => void }) {
  const now = read(block);
  const was = read(step.start);
  const left = step.goals.filter((g) => !reached(g, now)).length;
  return (
    <div>
      <H>{step.title}</H>
      <div className="mt-3">
        <Say text={step.text} />
      </div>
      {step.goals.length > 0 && (
        <ul className="mt-5 space-y-2" aria-label="Goals">
          {step.goals.map((g, i) => {
            const ok = reached(g, now);
            return (
              <li key={i} data-goal={ok ? "met" : "open"} className="flex items-center gap-3 text-base">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${ok ? "bg-[#2c8a4a] text-white" : "border-2 border-[#b9a986]"}`}>{ok && <Check className="h-4 w-4" />}</span>
                <span className="flex-1 font-semibold">{goalText(g)}</span>
                <span className="tabular-nums text-[#4d5a60]">now {now[g.meter]}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p aria-live="polite" className={step.goals.length ? "mt-3 text-base font-semibold" : "sr-only"}>
        {left ? `${left} ${left === 1 ? "goal" : "goals"} to go.` : step.goals.length ? "Every goal is met. Keep changing things if you like." : ""}
      </p>

      <h3 className="mt-7 font-semibold">{lot === null ? "Pick a lot on the street to change it" : `What goes on lot ${lot + 1}?`}</h3>
      {lot !== null && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(Object.keys(INFO) as Use[]).map((u) => {
            const i = INFO[u];
            const ok = step.allowed.includes(u);
            const facts = [i.homes && `${i.homes} ${i.homes === 1 ? "home" : "homes"}`, i.jobs && `${i.jobs} ${i.jobs === 1 ? "job" : "jobs"}`, i.floors > 1 && `${i.floors} floors`].filter(Boolean).join(", ") || i.about;
            return (
              <button key={u} data-use={u} disabled={!ok} aria-pressed={block.lots[lot] === u} onClick={() => change({ ...block, lots: block.lots.map((x, k) => (k === lot ? u : x)) })} className={`min-h-14 rounded-lg border px-3 py-2 text-left leading-tight ${block.lots[lot] === u ? "border-[#14507a] bg-[#dce9f1]" : ok ? "border-[#b9a986] bg-[#fffaf0] hover:bg-[#f1e7d0]" : "border-dashed border-[#c9bda0] bg-transparent text-[#6b6a5e]"}`}>
                <span className="block text-base font-semibold">{i.name}</span>
                <span className="block text-sm">{ok ? facts : "Not allowed under these rules"}</span>
              </button>
            );
          })}
        </div>
      )}
      <h3 className="mt-6 font-semibold">On the street itself</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(STREET) as (keyof StreetBits)[]).map((k) => (
          <label key={k} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-base ${block.street[k] ? "border-[#14507a] bg-[#dce9f1] font-semibold" : "border-[#b9a986] bg-[#fffaf0]"}`}>
            <input type="checkbox" data-street={k} checked={block.street[k]} onChange={(e) => change({ ...block, street: { ...block.street, [k]: e.target.checked } })} className="h-5 w-5 accent-[#14507a]" />
            {STREET[k].name}
          </label>
        ))}
      </div>

      <h3 className="mt-8 font-semibold">What the neighbors say</h3>
      <ul className="mt-3 space-y-4">
        {voices(block).map((v) => (
          <li key={v.who} className="flex gap-3" data-mood={v.mood}>
            <Face who={v.who} size={52} ring={MOOD[v.mood][1]} />
            <div className="text-base leading-snug">
              <span className="font-semibold">{v.role}.</span>{" "}
              <span className="font-semibold" style={{ color: MOOD[v.mood][1] }}>
                {MOOD[v.mood][0]}
              </span>
              <span className="mt-0.5 block">“{v.says}”</span>
            </div>
          </li>
        ))}
      </ul>

      <h3 className="mt-8 font-semibold">Before and after</h3>
      <table className="mt-2 w-full text-base">
        <thead className="text-left text-sm text-[#4d5a60]">
          <tr>
            <th className="font-semibold">Measure</th>
            <th className="w-16 text-right font-semibold">Start</th>
            <th className="w-16 text-right font-semibold">Now</th>
          </tr>
        </thead>
        <tbody>
          {METERS.map((m) => (
            <tr key={m} className="border-t border-[#d9ccb0] align-top">
              <td className="py-2 pr-2">
                {METER[m].name}
                {m === "needs" && now.met.length > 0 && <span className="block text-sm text-[#4d5a60]">{now.met.map((n: Need) => NEEDS[n]).join(", ")}</span>}
                {m === "parking" && <span className="block text-sm text-[#4d5a60]">About {now.wanted} needed</span>}
              </td>
              <td className="py-2 text-right tabular-nums text-[#4d5a60]">{was[m]}</td>
              <td className="py-2 text-right font-semibold tabular-nums" data-meter={m}>
                {now[m]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn aria-pressed={before} onClick={() => setBefore(!before)}>
          <Eye className="h-5 w-5" /> {before ? "Show mine" : "See how it started"}
        </Btn>
        <Btn onClick={() => change(step.start)}>
          <RotateCcw className="h-5 w-5" /> Start over
        </Btn>
      </div>
      <details className="mt-6 text-base">
        <summary className="cursor-pointer font-semibold text-[#14507a]">How the numbers work</summary>
        <p className="mt-2">These are simple teaching numbers. They do not predict what a real project would do.</p>
        <dl className="mt-2 space-y-2">
          {METERS.map((m) => (
            <div key={m}>
              <dt className="font-semibold">{METER[m].name}</dt>
              <dd>{METER[m].how}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

function End({ lesson, a, trial, onCopy }: { lesson: Lesson; a: Attempt; trial?: boolean; onCopy?: () => void }) {
  const p = percent(a);
  return (
    <div>
      <H big>Done</H>
      <p className="mt-3">
        You finished {lesson.title}
        {p === null ? "." : `, with ${p}% on the parts that are scored.`}
      </p>
      {lesson.objectives.some((o) => o.trim()) && (
        <>
          <h3 className="mt-6 font-semibold">Can you do these now?</h3>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {lesson.objectives.filter((o) => o.trim()).map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </>
      )}
      <h3 className="mt-7 font-semibold">What you answered</h3>
      <ul className="mt-2 divide-y divide-[#d9ccb0] text-base">
        {a.answers.filter((x) => x.said.trim()).map((x) => {
          const s = lesson.steps[x.step]!;
          return (
            <li key={x.step} className="py-3">
              <span className="block text-[#4d5a60]">{s.type === "build" ? s.title : s.type === "visit" ? "Visit" : "text" in s ? s.text : ""}</span>
              <span className="font-semibold">{x.said}</span>
              {x.score !== null && <span className="text-[#4d5a60]"> ({Math.round(x.score * 100)}%)</span>}
            </li>
          );
        })}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        {!trial && <Btn onClick={() => save("block-lab-my-answers.csv", "text/csv", csv([a]))}>Save my answers</Btn>}
        {onCopy && !trial && <Btn onClick={onCopy}>Make my own version</Btn>}
      </div>
    </div>
  );
}
