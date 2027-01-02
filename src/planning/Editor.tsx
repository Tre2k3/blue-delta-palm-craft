import { ArrowDown, ArrowLeft, ArrowUp, Copy, Download, Link2, Play, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Btn, H } from "./bits";
import { INFO, METER, METERS, STREET, USES, type Block, type Goal, type Meter, type Street, type Use } from "./block";
import { blank, KINDS, Lesson as Shape, pack, PLACES, problems, SPEAKERS, type Lesson, type Step } from "./lesson";
import { save } from "./results";

const box = "mt-1 block min-h-11 w-full rounded-lg border border-[#b9a986] bg-white px-3 py-2 text-base font-normal text-[#14202a]";
const Field = ({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) => (
  <label className="block text-base font-semibold">
    {name} {hint && <span className="font-normal text-[#4d5a60]">{hint}</span>}
    {children}
  </label>
);
const Text = ({ v, set, max = 160, label, place }: { v: string; set: (s: string) => void; max?: number; label?: string; place?: string }) => <input aria-label={label} placeholder={place} value={v} maxLength={max} onChange={(e) => set(e.target.value)} className={box} />;
const Area = ({ v, set, rows = 4 }: { v: string; set: (s: string) => void; rows?: number }) => <textarea value={v} maxLength={1400} rows={rows} onChange={(e) => set(e.target.value)} className={box} />;
const Small = ({ label, ...p }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) => <button type="button" aria-label={label} title={label} {...p} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[#23404f] hover:bg-[#efe5cf] disabled:opacity-30" />;
const Add = ({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) => (
  <Btn look="quiet" className="!px-0" onClick={onClick} disabled={disabled}>
    <Plus className="h-5 w-5" /> {children}
  </Btn>
);
const heading = (s: Step) => ("title" in s && s.title) || ("text" in s && s.text) || "Nothing written yet";

/** Writing a lesson without any code. Every change is kept on this device as it is made. */
export function Editor({ lesson, change, onLeave, onTry, onDelete, open, setOpen }: { lesson: Lesson; change: (l: Lesson) => void; onLeave: () => void; onTry: (from: number) => void; onDelete: () => void; open: number; setOpen: (i: number) => void }) {
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sure, setSure] = useState(false);
  const faults = useMemo(() => problems(lesson), [lesson]);
  const form = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    const [f, p] = [form.current, page.current];
    if (!first.current && f && p) p.scrollTo({ top: p.scrollTop + f.getBoundingClientRect().top - p.getBoundingClientRect().top - 16, behavior: "smooth" });
    first.current = false;
  }, [open]);

  const put = (i: number, s: Step) => change({ ...lesson, steps: lesson.steps.map((x, k) => (k === i ? s : x)) });
  const move = (i: number, by: number) => {
    const steps = [...lesson.steps];
    const [s] = steps.splice(i, 1);
    steps.splice(i + by, 0, s!);
    change({ ...lesson, steps });
    setOpen(i + by);
  };
  const add = (s: Step) => {
    const at = open < 0 ? lesson.steps.length : open + 1;
    change({ ...lesson, steps: [...lesson.steps.slice(0, at), s, ...lesson.steps.slice(at)] });
    setOpen(at);
    setAdding(false);
  };
  const step = lesson.steps[open];
  const here = faults.filter((f) => f.step === (step ? open : -1));

  return (
    <div className="flex h-dvh flex-col bg-[#f6efdf] text-[#14202a]">
      <header className="flex flex-wrap items-center gap-2 border-b border-[#d9ccb0] bg-[#fffaf0] px-3 py-2 sm:px-5">
        <Btn look="quiet" className="!px-2" onClick={onLeave}>
          <ArrowLeft className="h-5 w-5" /> Lessons
        </Btn>
        <span className="min-w-0 flex-1 truncate text-sm text-[#4d5a60]"><span className="hidden sm:inline">Saved on this device as you type</span></span>
        <Btn
          aria-expanded={sharing}
          onClick={() => {
            setSharing(!sharing);
            page.current?.scrollTo(0, 0);
          }}
        >
          <Link2 className="h-5 w-5" /> Share
        </Btn>
        <Btn look="main" data-try onClick={() => onTry(Math.max(0, open))}>
          <Play className="h-5 w-5" /> Try it
        </Btn>
      </header>
      <div ref={page} className="min-h-0 flex-1 overflow-y-auto">
        {sharing && <Share lesson={lesson} faults={faults.length} />}
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 p-4 sm:p-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <nav aria-label="Steps">
            <button onClick={() => setOpen(-1)} aria-current={open < 0} className={`block min-h-12 w-full rounded-lg px-3 py-2 text-left ${open < 0 ? "bg-[#14507a] text-white" : "hover:bg-[#efe5cf]"}`}>
              <span className="block text-sm opacity-80">About this lesson</span>
              <span className="block truncate font-semibold">{lesson.title || "No title yet"}</span>
            </button>
            <ol className="mt-2 space-y-1">
              {lesson.steps.map((s, i) => {
                const bad = faults.some((f) => f.step === i);
                return (
                  <li key={i}>
                    <button data-step-row={i} onClick={() => setOpen(i)} aria-current={open === i} className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${open === i ? "bg-[#14507a] text-white" : "hover:bg-[#efe5cf]"}`}>
                      <span className="w-6 shrink-0 text-right tabular-nums opacity-80">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm opacity-80">{KINDS[s.type].name}</span>
                        <span className="block truncate font-semibold">{heading(s)}</span>
                      </span>
                      {bad && <TriangleAlert aria-label="Needs a look" className={`h-5 w-5 shrink-0 ${open === i ? "text-[#ffcf7a]" : "text-[#a8641c]"}`} />}
                    </button>
                  </li>
                );
              })}
            </ol>
            <Btn className="mt-3 w-full" data-add disabled={lesson.steps.length >= 40} onClick={() => setAdding(!adding)} aria-expanded={adding}>
              <Plus className="h-5 w-5" /> Add a step
            </Btn>
            {adding && (
              <ul className="mt-2 overflow-hidden rounded-lg border border-[#b9a986] bg-[#fffaf0]">
                {(Object.keys(KINDS) as Step["type"][]).map((k) => (
                  <li key={k} className="border-t border-[#e5d9be] first:border-t-0">
                    <button data-kind={k} className="block w-full px-4 py-3 text-left hover:bg-[#f1e7d0]" onClick={() => add(blank(k))}>
                      <span className="block font-semibold">{KINDS[k].name}</span>
                      <span className="block text-sm text-[#4d5a60]">{KINDS[k].about}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>

          <div ref={form} className="min-w-0 scroll-mt-4">
            {here.length > 0 && (
              <ul className="sticky top-2 z-10 mb-5 space-y-1 rounded-lg bg-[#fbe6c3] p-4 text-base text-[#6b3d0c]" data-faults>
                {here.map((f) => (
                  <li key={f.text} className="flex gap-2">
                    <TriangleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0" /> {f.text}
                  </li>
                ))}
              </ul>
            )}
            {!step ? (
              <div className="space-y-5">
                <H>About this lesson</H>
                <Field name="Title">
                  <Text v={lesson.title} set={(title) => change({ ...lesson, title })} />
                </Field>
                <Field name="What it is about">
                  <Area v={lesson.blurb} set={(blurb) => change({ ...lesson, blurb })} rows={3} />
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field name="Written by">
                    <Text v={lesson.by} set={(by) => change({ ...lesson, by })} />
                  </Field>
                  <Field name="Minutes it takes">
                    <input type="number" min={1} max={240} value={lesson.minutes} onChange={(e) => change({ ...lesson, minutes: Math.min(240, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} className={box} />
                  </Field>
                </div>
                <fieldset>
                  <legend className="font-semibold">After this lesson, people can…</legend>
                  {lesson.objectives.map((o, i) => (
                    <div key={i} className="mt-1 flex items-center gap-1">
                      <Text label={`Objective ${i + 1}`} v={o} set={(t) => change({ ...lesson, objectives: lesson.objectives.map((x, k) => (k === i ? t : x)) })} />
                      <Small label="Remove this objective" onClick={() => change({ ...lesson, objectives: lesson.objectives.filter((_, k) => k !== i) })}>
                        <Trash2 className="h-5 w-5" />
                      </Small>
                    </div>
                  ))}
                  <Add disabled={lesson.objectives.length >= 6} onClick={() => change({ ...lesson, objectives: [...lesson.objectives, ""] })}>
                    Add an objective
                  </Add>
                </fieldset>
                <div className="border-t border-[#d9ccb0] pt-5">
                  {sure ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span>Delete this lesson from this device for good?</span>
                      <Btn className="!border-[#b8402c] !text-[#8a2f22]" onClick={onDelete}>
                        Delete lesson
                      </Btn>
                      <Btn onClick={() => setSure(false)}>Keep it</Btn>
                    </div>
                  ) : (
                    <Btn look="quiet" className="!px-0 !text-[#8a2f22]" onClick={() => setSure(true)}>
                      <Trash2 className="h-5 w-5" /> Delete this lesson
                    </Btn>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center gap-1">
                  <div className="mr-auto">
                    <H>{KINDS[step.type].name}</H>
                  </div>
                  <Small label="Move up" disabled={open === 0} onClick={() => move(open, -1)}>
                    <ArrowUp className="h-5 w-5" />
                  </Small>
                  <Small label="Move down" disabled={open === lesson.steps.length - 1} onClick={() => move(open, 1)}>
                    <ArrowDown className="h-5 w-5" />
                  </Small>
                  <Small label="Make a copy of this step" disabled={lesson.steps.length >= 40} onClick={() => add(structuredClone(step))}>
                    <Copy className="h-5 w-5" />
                  </Small>
                  <Small
                    label="Delete this step"
                    disabled={lesson.steps.length === 1}
                    onClick={() => {
                      change({ ...lesson, steps: lesson.steps.filter((_, k) => k !== open) });
                      setOpen(Math.max(0, open - 1));
                    }}
                  >
                    <Trash2 className="h-5 w-5" />
                  </Small>
                </div>
                <div className="mt-5 space-y-5">
                  <StepForm key={open} step={step} put={(s) => put(open, s)} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepForm({ step, put }: { step: Step; put: (s: Step) => void }) {
  switch (step.type) {
    case "say":
      return (
        <>
          <Field name="Who is talking">
            <select value={step.who} onChange={(e) => put({ ...step, who: e.target.value as typeof step.who })} className={box}>
              {Object.entries(SPEAKERS).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field name="What they say">
            <Area v={step.text} set={(text) => put({ ...step, text })} />
          </Field>
        </>
      );
    case "learn":
      return (
        <>
          <Field name="Title">
            <Text v={step.title} set={(title) => put({ ...step, title })} />
          </Field>
          <Field name="What to explain" hint="Leave an empty line to start a new paragraph.">
            <Area v={step.text} set={(text) => put({ ...step, text })} rows={7} />
          </Field>
          <Field name="Where this comes from">
            <Text v={step.source} set={(source) => put({ ...step, source })} place="City of Memphis, council update of May 26, 2026" />
          </Field>
          <Field name="Link to the source" hint="(optional)">
            <Text v={step.link} max={400} set={(link) => put({ ...step, link })} place="https://" />
          </Field>
        </>
      );
    case "ask":
      return (
        <>
          <Field name="Question">
            <Area v={step.text} set={(text) => put({ ...step, text })} rows={2} />
          </Field>
          {step.options.map((o, i) => (
            <fieldset key={i} className="border-t border-[#d9ccb0] pt-4">
              <div className="flex items-end gap-1">
                <div className="min-w-0 flex-1">
                  <Field name={`Answer ${i + 1}`}>
                    <Text v={o.text} set={(text) => put({ ...step, options: step.options.map((x, k) => (k === i ? { ...x, text } : x)) })} />
                  </Field>
                </div>
                <Small label={`Remove answer ${i + 1}`} disabled={step.options.length <= 2} onClick={() => put({ ...step, options: step.options.filter((_, k) => k !== i) })}>
                  <Trash2 className="h-5 w-5" />
                </Small>
              </div>
              <label className="mt-2 flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={o.right} onChange={(e) => put({ ...step, options: step.options.map((x, k) => (k === i ? { ...x, right: e.target.checked } : x)) })} className="h-5 w-5 accent-[#14507a]" /> This one is right
              </label>
              <Field name="What to tell them if they pick it">
                <Text v={o.why} max={1400} set={(why) => put({ ...step, options: step.options.map((x, k) => (k === i ? { ...x, why } : x)) })} />
              </Field>
            </fieldset>
          ))}
          <Add disabled={step.options.length >= 6} onClick={() => put({ ...step, options: [...step.options, { text: "", right: false, why: "" }] })}>
            Add an answer
          </Add>
        </>
      );
    case "sort":
      return (
        <>
          <Field name="Instructions">
            <Area v={step.text} set={(text) => put({ ...step, text })} rows={2} />
          </Field>
          <fieldset>
            <legend className="font-semibold">Groups</legend>
            {step.groups.map((g, i) => (
              <div key={i} className="mt-1 flex items-center gap-1">
                <Text label={`Group ${i + 1}`} v={g} set={(t) => put({ ...step, groups: step.groups.map((x, k) => (k === i ? t : x)) })} />
                <Small label={`Remove group ${i + 1}`} disabled={step.groups.length <= 2} onClick={() => put({ ...step, groups: step.groups.filter((_, k) => k !== i), items: step.items.map((t) => ({ ...t, group: t.group > i ? t.group - 1 : t.group === i ? 0 : t.group })) })}>
                  <Trash2 className="h-5 w-5" />
                </Small>
              </div>
            ))}
            <Add disabled={step.groups.length >= 4} onClick={() => put({ ...step, groups: [...step.groups, ""] })}>
              Add a group
            </Add>
          </fieldset>
          {step.items.map((t, i) => {
            const set = (x: Partial<typeof t>) => put({ ...step, items: step.items.map((y, k) => (k === i ? { ...y, ...x } : y)) });
            return (
              <fieldset key={i} className="space-y-3 border-t border-[#d9ccb0] pt-4">
                <div className="flex items-end gap-1">
                  <div className="min-w-0 flex-1">
                    <Field name={`Example ${i + 1}`}>
                      <Text v={t.text} max={1400} set={(text) => set({ text })} />
                    </Field>
                  </div>
                  <Small label={`Remove example ${i + 1}`} disabled={step.items.length <= 1} onClick={() => put({ ...step, items: step.items.filter((_, k) => k !== i) })}>
                    <Trash2 className="h-5 w-5" />
                  </Small>
                </div>
                <Field name="Belongs in">
                  <select value={t.group} onChange={(e) => set({ group: Number(e.target.value) })} className={box}>
                    {step.groups.map((g, k) => (
                      <option key={k} value={k}>
                        {g || `Group ${k + 1}`}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field name="Why">
                  <Text v={t.why} max={1400} set={(why) => set({ why })} />
                </Field>
              </fieldset>
            );
          })}
          <Add disabled={step.items.length >= 8} onClick={() => put({ ...step, items: [...step.items, { text: "", group: 0, why: "" }] })}>
            Add an example
          </Add>
        </>
      );
    case "poll":
      return (
        <>
          <Field name="Question">
            <Area v={step.text} set={(text) => put({ ...step, text })} rows={2} />
          </Field>
          <fieldset>
            <legend className="font-semibold">Choices</legend>
            {step.options.map((o, i) => (
              <div key={i} className="mt-1 flex items-center gap-1">
                <Text label={`Choice ${i + 1}`} v={o} set={(t) => put({ ...step, options: step.options.map((x, k) => (k === i ? t : x)) })} />
                <Small label={`Remove choice ${i + 1}`} disabled={step.options.length <= 2} onClick={() => put({ ...step, options: step.options.filter((_, k) => k !== i) })}>
                  <Trash2 className="h-5 w-5" />
                </Small>
              </div>
            ))}
            <Add disabled={step.options.length >= 6} onClick={() => put({ ...step, options: [...step.options, ""] })}>
              Add a choice
            </Add>
          </fieldset>
        </>
      );
    case "write":
      return (
        <Field name="What to ask them">
          <Area v={step.text} set={(text) => put({ ...step, text })} />
        </Field>
      );
    case "visit":
      return (
        <>
          <Field name="Place in the 3D city">
            <select value={step.place} onChange={(e) => put({ ...step, place: e.target.value })} className={box}>
              {Object.entries(PLACES).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field name="What to look for there">
            <Area v={step.text} set={(text) => put({ ...step, text })} />
          </Field>
        </>
      );
    case "build": {
      const start = (b: Block) => put({ ...step, start: b });
      const goal = (i: number, g: Partial<Goal>) => put({ ...step, goals: step.goals.map((x, k) => (k === i ? { ...x, ...g } : x)) });
      return (
        <>
          <Field name="Title">
            <Text v={step.title} set={(title) => put({ ...step, title })} />
          </Field>
          <Field name="What to tell them">
            <Area v={step.text} set={(text) => put({ ...step, text })} rows={3} />
          </Field>
          <fieldset className="border-t border-[#d9ccb0] pt-4">
            <legend className="sr-only">How the street starts</legend>
            <h3 className="font-semibold">How the street starts</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {step.start.lots.map((u, i) => (
                <label key={i} className="text-base">
                  Lot {i + 1}
                  <select value={u} onChange={(e) => start({ ...step.start, lots: step.start.lots.map((x, k) => (k === i ? (e.target.value as Use) : x)) })} className={box}>
                    {USES.map((x) => (
                      <option key={x} value={x}>
                        {INFO[x].name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-6">
              {(Object.keys(STREET) as (keyof Street)[]).map((k) => (
                <label key={k} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" checked={step.start.street[k]} onChange={(e) => start({ ...step.start, street: { ...step.start.street, [k]: e.target.checked } })} className="h-5 w-5 accent-[#14507a]" /> {STREET[k].name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="border-t border-[#d9ccb0] pt-4">
            <legend className="sr-only">The rules</legend>
            <h3 className="font-semibold">The rules: what may be built</h3>
            <p className="text-base text-[#4d5a60]">Untick a building to show how zoning rules it out.</p>
            <div className="mt-1 grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
              {USES.map((u) => (
                <label key={u} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" data-allow={u} checked={step.allowed.includes(u)} disabled={step.allowed.length === 1 && step.allowed[0] === u} onChange={(e) => put({ ...step, allowed: USES.filter((x) => (x === u ? e.target.checked : step.allowed.includes(x))) })} className="h-5 w-5 accent-[#14507a]" /> {INFO[u].name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="border-t border-[#d9ccb0] pt-4">
            <legend className="sr-only">Goals</legend>
            <h3 className="font-semibold">Goals</h3>
            {step.goals.map((g, i) => (
              <div key={i} className="mt-2 flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <select aria-label={`Goal ${i + 1}: what to measure`} value={g.meter} onChange={(e) => goal(i, { meter: e.target.value as Meter })} className={`${box} sm:flex-1`}>
                  {METERS.map((m) => (
                    <option key={m} value={m}>
                      {METER[m].name}
                    </option>
                  ))}
                </select>
                <select aria-label={`Goal ${i + 1}: at least or no more than`} value={g.is} onChange={(e) => goal(i, { is: e.target.value as Goal["is"] })} className={`${box} !w-auto`}>
                  <option value="least">at least</option>
                  <option value="most">no more than</option>
                </select>
                <input aria-label={`Goal ${i + 1}: number`} data-goal-value={i} type="number" min={0} max={200} value={g.value} onChange={(e) => goal(i, { value: Math.min(200, Math.max(0, Math.round(Number(e.target.value)) || 0)) })} className={`${box} !w-24`} />
                <Small label={`Remove goal ${i + 1}`} onClick={() => put({ ...step, goals: step.goals.filter((_, k) => k !== i) })}>
                  <Trash2 className="h-5 w-5" />
                </Small>
              </div>
            ))}
            <Add disabled={step.goals.length >= 5} onClick={() => put({ ...step, goals: [...step.goals, { meter: "walk", is: "least", value: 50 }] })}>
              Add a goal
            </Add>
          </fieldset>
        </>
      );
    }
  }
}

function Share({ lesson, faults }: { lesson: Lesson; faults: number }) {
  const [link, setLink] = useState("");
  const [told, setTold] = useState("");
  const good = Shape.safeParse(lesson);
  useEffect(() => {
    let off = false;
    const t = setTimeout(() => void pack(lesson).then((code) => !off && setLink(`${location.origin}/plan#s=${code}`)).catch(() => setLink("")), 250);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [lesson]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setTold("Link copied. Paste it into an email or a class page.");
    } catch {
      setTold("This browser would not copy it. Select the link and copy it yourself.");
    }
  };
  return (
    <section className="border-b border-[#d9ccb0] bg-[#e9f0f2] p-4 sm:p-6" data-share>
      <div className="mx-auto max-w-3xl space-y-3 text-base">
        <h2 className="text-lg font-semibold">Send this lesson to people</h2>
        {!good.success ? (
          <p>Something in the lesson can’t be sent yet: {good.error.issues[0]?.message}.</p>
        ) : (
          <>
            {faults > 0 && <p className="text-[#6b3d0c]">There {faults === 1 ? "is 1 thing" : `are ${faults} things`} marked to look at. You can still share it.</p>}
            <p>The whole lesson is inside the link. Anyone who opens it can take the lesson. Their answers stay with them.</p>
            <input readOnly aria-label="Link to this lesson" value={link} onFocus={(e) => e.target.select()} className={box} />
            <div className="flex flex-wrap gap-2">
              <Btn look="main" disabled={!link} onClick={() => void copy()}>
                <Copy className="h-5 w-5" /> Copy link
              </Btn>
              <Btn onClick={() => save(`${lesson.title.replace(/[^\w]+/g, "-").toLowerCase() || "lesson"}.json`, "application/json", JSON.stringify(lesson, null, 2))}>
                <Download className="h-5 w-5" /> Save as a file
              </Btn>
            </div>
            {link.length > 8000 && <p className="text-[#6b3d0c]">This link is very long, and some email programs cut long links. Send the file instead to be safe.</p>}
            <p aria-live="polite">{told}</p>
          </>
        )}
      </div>
    </section>
  );
}
