"use client";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Pencil,
  Plus,
  Target,
  CalendarDays,
  Check,
} from "lucide-react";
import {
  localDate,
  shiftDate,
  formatDate,
  uid,
  type Data,
  type Goal,
} from "@/lib/model";
import {
  makeCareerPlan,
  planDay,
  planSchema,
  readPlan,
  revisionDates,
  stages,
  supports,
  type PlanContent,
  type PlanTopic,
} from "@/lib/career-plan";

export default function NinetyDayPlan({
  data,
  onSave,
  onTask,
  onWeekly,
}: {
  data: Data;
  onSave: (goal: Goal) => void;
  onTask: (id: string) => void;
  onWeekly: (id: string) => void;
}) {
  const plans = data.goals.filter((g) => g.kind === "plan");
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const plan = plans.find((g) => g.id === selected) ?? plans[0];
  const content = plan ? readPlan(plan) : null;
  const today = localDate();
  const day = plan ? planDay(plan.date) : 0;
  const phaseIndex = Math.min(2, Math.max(0, Math.floor((day - 1) / 30)));
  const [phase, setPhase] = useState<number | null>(null);
  const phaseShown = phase ?? phaseIndex;
  const topics = content?.phases.flatMap((p) => p.topics) ?? [];
  const checked = topics.reduce((n, t) => n + t.completed.length, 0);
  const progress = topics.length
    ? Math.round((checked / (topics.length * stages.length)) * 1000) / 10
    : 0;
  const linkedTasks = plan
    ? data.tasks.filter((t) => supports(t.parent, plan.id, data.goals))
    : [];
  const weekly = plan
    ? data.goals.filter(
        (g) => g.kind === "weekly" && supports(g.parent, plan.id, data.goals),
      )
    : [];
  const due = topics.flatMap((topic) =>
    revisionDates(topic)
      .filter((r) => !r.done && r.date <= today)
      .map((r) => ({ topic, ...r })),
  );
  function saveContent(next: PlanContent) {
    if (!plan) return;
    const parsed = planSchema.safeParse(next);
    if (!parsed.success || JSON.stringify(next).length > 20000) {
      setError(
        "This plan is too large or contains invalid values. Shorten the topics and try again.",
      );
      return;
    }
    setError("");
    onSave({ ...plan, note: JSON.stringify(parsed.data) });
  }
  function changeTopic(id: string, change: (topic: PlanTopic) => PlanTopic) {
    if (!content) return;
    saveContent({
      ...content,
      phases: content.phases.map((p) => ({
        ...p,
        topics: p.topics.map((t) => (t.id === id ? change(t) : t)),
      })),
    });
  }
  function editSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!plan || !content) return;
    const form = new FormData(event.currentTarget),
      text = (key: string) => String(form.get(key) ?? "").trim();
    const phases = content.phases.map((p, i) => ({
      title: text(`phase-${i}`),
      topics: text(`topics-${i}`)
        .split("\n")
        .filter((l) => l.trim())
        .map((line) => {
          const split = line.indexOf("|"),
            track = split < 0 ? "General" : line.slice(0, split).trim(),
            title = (split < 0 ? line : line.slice(split + 1)).trim();
          return (
            p.topics.find((t) => t.title === title && t.track === track) ?? {
              id: uid(),
              title,
              track,
              completed: [],
              learnedOn: "",
              revised: [],
            }
          );
        }),
    }));
    const next = {
      ...content,
      phases,
      allocation: content.allocation.map((a, i) => ({
        ...a,
        hours: Number(form.get(`hours-${i}`)),
      })),
      routine: content.routine.map((r, i) => ({
        ...r,
        focus: text(`routine-${i}`),
      })),
    };
    const parsed = planSchema.safeParse(next);
    if (!parsed.success || JSON.stringify(next).length > 20000) {
      setError(
        "Check your topics and hours. Each topic needs a track and title; the plan must fit within 20,000 characters.",
      );
      return;
    }
    const nextPlan = {
      ...plan,
      title: text("title"),
      why: text("objective"),
      date: text("start"),
      parent: text("resolution"),
      status: text("status") as Goal["status"],
      note: JSON.stringify(parsed.data),
    };
    if (!nextPlan.title || !/^\d{4}-\d{2}-\d{2}$/.test(nextPlan.date)) return;
    onSave(nextPlan);
    setEditing(false);
    setError("");
  }
  return (
    <section className="ninety-plan">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A QUARTER WITH DIRECTION</div>
          <h1>90-day plan</h1>
          <p>One direction. Three phases. A week you can follow.</p>
        </div>
        <button
          className="secondary"
          onClick={() => {
            const next = makeCareerPlan(today, uid());
            next.title = "My 90-day plan";
            onSave(next);
            setSelected(next.id);
            setEditing(true);
            setPhase(null);
          }}
        >
          <Plus size={16} />
          New plan
        </button>
      </div>
      {plans.length > 1 && (
        <label className="plan-picker">
          Your plans
          <select
            value={plan?.id ?? ""}
            onChange={(e) => {
              setSelected(e.target.value);
              setEditing(false);
              setPhase(null);
            }}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {!plan && (
        <div className="empty-state">
          <Target />
          <h2>Make room for your next 90 days.</h2>
          <button className="primary" onClick={() => onSave(makeCareerPlan())}>
            Add career plan
          </button>
        </div>
      )}
      {plan && !content && (
        <p className="warning" role="alert">
          This plan’s content could not be read. Restore a backup to recover its
          topics.
        </p>
      )}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {plan && content && (
        <>
          {editing ? (
            <form className="plan-editor card" onSubmit={editSave}>
              <div className="section-title">
                <h2>Edit your 90-day plan</h2>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setEditing(false);
                    setError("");
                  }}
                >
                  Cancel
                </button>
              </div>
              <label>
                Plan title
                <input
                  name="title"
                  defaultValue={plan.title}
                  required
                  maxLength={180}
                />
              </label>
              <label>
                Primary objective
                <textarea
                  name="objective"
                  defaultValue={plan.why}
                  maxLength={20000}
                />
              </label>
              <div className="plan-two-col">
                <label>
                  Plan start date
                  <input
                    type="date"
                    name="start"
                    defaultValue={plan.date}
                    required
                  />
                </label>
                <label>
                  Plan status
                  <select name="status" defaultValue={plan.status}>
                    {["Active", "Achieved", "Paused", "Partial"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Linked resolution
                <select name="resolution" defaultValue={plan.parent}>
                  <option value="">No resolution linked</option>
                  {data.goals
                    .filter((g) => g.kind === "resolution")
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                </select>
              </label>
              <h3>Phases and topics</h3>
              <p className="caption">
                One topic per line: Track | Topic. You can add, remove or rename
                topics. Unchanged topics keep their progress; renamed topics
                start fresh.
              </p>
              {content.phases.map((p, i) => (
                <fieldset key={i}>
                  <legend>
                    Days {i * 30 + 1}–{(i + 1) * 30}
                  </legend>
                  <label>
                    Phase {i + 1} title
                    <input
                      name={`phase-${i}`}
                      defaultValue={p.title}
                      required
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Phase {i + 1} topics
                    <textarea
                      name={`topics-${i}`}
                      defaultValue={p.topics
                        .map((t) => `${t.track} | ${t.title}`)
                        .join("\n")}
                      rows={8}
                    />
                  </label>
                </fieldset>
              ))}
              <h3>Weekly hours</h3>
              <div className="plan-hours-editor">
                {content.allocation.map((a, i) => (
                  <label key={a.track}>
                    {a.track}
                    <input
                      aria-label={`${a.track} hours`}
                      name={`hours-${i}`}
                      type="number"
                      min={0}
                      max={168}
                      step={0.5}
                      defaultValue={a.hours}
                      required
                    />
                  </label>
                ))}
              </div>
              <h3>Weekly routine</h3>
              {content.routine.map((r, i) => (
                <label key={r.day}>
                  {r.day}
                  <input
                    name={`routine-${i}`}
                    defaultValue={r.focus}
                    maxLength={500}
                  />
                </label>
              ))}
              <button className="primary" type="submit">
                Save plan
              </button>
            </form>
          ) : (
            <>
              <article className="plan-overview">
                <div>
                  <div className="eyebrow">
                    {day < 1
                      ? "STARTS " + formatDate(plan.date)
                      : day > 90
                        ? "90-DAY WINDOW COMPLETE"
                        : `DAY ${day} OF 90`}{" "}
                    · {plan.status}
                  </div>
                  <h2>{plan.title}</h2>
                  <p>{plan.why}</p>
                  <div className="plan-meta">
                    <span>
                      <CalendarDays size={14} />
                      {formatDate(plan.date)} –{" "}
                      {formatDate(shiftDate(plan.date, 89))}
                    </span>
                    <span>
                      <Target size={14} />
                      {data.goals.find((g) => g.id === plan.parent)?.title ??
                        "No resolution linked"}
                    </span>
                  </div>
                  <button
                    className="secondary"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil size={14} />
                    Edit plan
                  </button>
                </div>
                <div className="plan-progress">
                  <strong>{progress}%</strong>
                  <span>learning stages completed</span>
                  <progress
                    aria-label="Learning progress"
                    value={checked}
                    max={Math.max(1, topics.length * stages.length)}
                  />
                  <small>
                    {topics.filter((t) => t.completed.length === 5).length} of{" "}
                    {topics.length} topics through all five stages
                  </small>
                </div>
              </article>
              <div className="plan-two-col">
                <article className="plan-card">
                  <div className="section-title">
                    <h2>This week’s time</h2>
                    <span className="plan-pill">
                      {content.allocation.reduce((n, a) => n + a.hours, 0)}h /
                      week
                    </span>
                  </div>
                  {content.allocation.map((a) => (
                    <div className="plan-allocation" key={a.track}>
                      <span>{a.track}</span>
                      <strong>{a.hours}h</strong>
                    </div>
                  ))}
                  <p className="caption">
                    A planning budget. Actual time comes from your daily task
                    entries.
                  </p>
                </article>
                <article className="plan-card">
                  <h2>Your weekly rhythm</h2>
                  {content.routine.map((r) => (
                    <div className="plan-routine" key={r.day}>
                      <strong>{r.day.slice(0, 3)}</strong>
                      <span>{r.focus}</span>
                    </div>
                  ))}
                </article>
              </div>
              <article className="plan-card">
                <div className="section-title">
                  <div>
                    <h2>Put the plan into your week</h2>
                    <p className="caption">
                      {weekly.length} linked weekly goals ·{" "}
                      {linkedTasks.filter((t) => t.done).length}/
                      {linkedTasks.length} daily tasks complete
                    </p>
                  </div>
                  <div className="plan-actions">
                    <button
                      className="secondary"
                      onClick={() => onWeekly(plan.id)}
                    >
                      <Plus size={14} />
                      Weekly goal
                    </button>
                    <button className="primary" onClick={() => onTask(plan.id)}>
                      <Plus size={14} />
                      Daily task
                    </button>
                  </div>
                </div>
                {weekly.length > 0 && (
                  <ul className="plan-linked">
                    {weekly.map((g) => (
                      <li key={g.id}>
                        <span>{g.title}</span>
                        <small>{g.status}</small>
                      </li>
                    ))}
                  </ul>
                )}
                {linkedTasks.length > 0 && (
                  <details>
                    <summary>Linked daily tasks</summary>
                    <ul className="plan-linked">
                      {linkedTasks.map((t) => (
                        <li key={t.id}>
                          <span>
                            {t.done && <Check size={14} />} {t.title}
                          </span>
                          <small>{formatDate(t.date)}</small>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
              <article className="plan-card">
                <div className="section-title">
                  <div>
                    <h2>Revision queue</h2>
                    <p className="caption">
                      Due 1, 3, 7, 14 and 30 days after learning. Each review
                      stays here until you mark it done.
                    </p>
                  </div>
                  <span className="plan-pill">{due.length} due</span>
                </div>
                {due.length === 0 ? (
                  <p className="caption">
                    Nothing due today. Mark a topic learned to schedule its
                    reviews.
                  </p>
                ) : (
                  <ul className="plan-linked">
                    {due.map((r) => (
                      <li key={`${r.topic.id}-${r.offset}`}>
                        <div>
                          <strong>{r.topic.title}</strong>
                          <small>
                            Day {r.offset} review · {formatDate(r.date)}
                            {r.date < today ? " · overdue" : ""}
                          </small>
                        </div>
                        <button
                          className="secondary"
                          aria-label={`Review ${r.topic.title} day ${r.offset}`}
                          onClick={() =>
                            changeTopic(r.topic.id, (t) => ({
                              ...t,
                              revised: [...t.revised, r.offset],
                              completed:
                                t.revised.length === 4
                                  ? [
                                      ...new Set([
                                        ...t.completed,
                                        "Revise" as const,
                                      ]),
                                    ]
                                  : t.completed,
                            }))
                          }
                        >
                          Reviewed <Check size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
              <div
                className="plan-phase-tabs"
                role="tablist"
                aria-label="Plan phases"
              >
                {content.phases.map((p, i) => (
                  <button
                    key={i}
                    role="tab"
                    aria-selected={phaseShown === i}
                    className={phaseShown === i ? "active" : ""}
                    onClick={() => setPhase(i)}
                  >
                    <small>
                      Days {i * 30 + 1}–{(i + 1) * 30}
                    </small>
                    <strong>{p.title}</strong>
                    {phaseIndex === i && day >= 1 && day <= 90 && (
                      <span>
                        Current phase <ArrowRight size={12} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <section
                className="plan-card"
                role="tabpanel"
                aria-label={content.phases[phaseShown].title}
              >
                <div className="section-title">
                  <div>
                    <h2>{content.phases[phaseShown].title}</h2>
                    <p className="caption">
                      Learn → Recall → Implement → Apply → Revise. Check each
                      stage as you finish it.
                    </p>
                  </div>
                </div>
                {[
                  ...new Set(
                    content.phases[phaseShown].topics.map((t) => t.track),
                  ),
                ].map((track) => (
                  <div className="plan-track" key={track}>
                    <h3>{track}</h3>
                    {content.phases[phaseShown].topics
                      .filter((t) => t.track === track)
                      .map((topic) => (
                        <div className="plan-topic" key={topic.id}>
                          <div className="plan-topic-heading">
                            <strong>{topic.title}</strong>
                            {topic.learnedOn && (
                              <label className="plan-learned-date">
                                Learned on
                                <input
                                  type="date"
                                  aria-label={`${topic.title} learned on`}
                                  value={topic.learnedOn}
                                  max={today}
                                  onChange={(e) => {
                                    if (e.target.value)
                                      changeTopic(topic.id, (t) => ({
                                        ...t,
                                        learnedOn: e.target.value,
                                        revised: [],
                                        completed: t.completed.filter(
                                          (s) => s !== "Revise",
                                        ),
                                      }));
                                  }}
                                />
                              </label>
                            )}
                          </div>
                          <div className="plan-stages">
                            {stages.map((stage) => (
                              <label key={stage}>
                                <input
                                  type="checkbox"
                                  aria-label={`${topic.title}: ${stage}`}
                                  checked={topic.completed.includes(stage)}
                                  onChange={(e) =>
                                    changeTopic(topic.id, (t) => ({
                                      ...t,
                                      completed: e.target.checked
                                        ? [...new Set([...t.completed, stage])]
                                        : t.completed.filter(
                                            (s) => s !== stage,
                                          ),
                                      ...(stage === "Learn"
                                        ? {
                                            learnedOn: e.target.checked
                                              ? today
                                              : "",
                                            revised: [],
                                          }
                                        : {}),
                                    }))
                                  }
                                />
                                {stage}
                              </label>
                            ))}
                          </div>
                          {topic.learnedOn && (
                            <div className="plan-revisions">
                              {revisionDates(topic).map((r) => (
                                <label key={r.offset} title={r.date}>
                                  <input
                                    type="checkbox"
                                    aria-label={`${topic.title}: day ${r.offset} revision`}
                                    checked={r.done}
                                    onChange={(e) =>
                                      changeTopic(topic.id, (t) => ({
                                        ...t,
                                        revised: e.target.checked
                                          ? [...t.revised, r.offset]
                                          : t.revised.filter(
                                              (n) => n !== r.offset,
                                            ),
                                      }))
                                    }
                                  />
                                  <span>
                                    +{r.offset}d{" "}
                                    <small>{formatDate(r.date)}</small>
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                ))}
              </section>
            </>
          )}
        </>
      )}
    </section>
  );
}
