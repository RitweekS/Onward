import Dexie, { type Table } from "dexie";
import type { CachedWorkspace } from "./sync/types";
export type Category = "Work" | "Learning" | "Personal" | "Rest";
export type Task = {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  actualStart: string;
  actualEnd: string;
  category: Category;
  done: boolean;
  completedAt?: string;
  parent: string;
  note: string;
  revise: boolean;
  revisionDate: string;
  reviewed: boolean;
  priority: boolean;
};
export type Goal = {
  id: string;
  title: string;
  why: string;
  kind: "resolution" | "weekly" | "plan";
  date: string;
  status: "Active" | "Achieved" | "Paused" | "Partial";
  parent: string;
  note: string;
};
export type Habit = {
  id: string;
  title: string;
  days: number[];
  entries: string[];
};
export type Data = {
  version: 1;
  demo?: boolean;
  demoRevision?: number;
  tasks: Task[];
  goals: Goal[];
  habits: Habit[];
  reflections: Record<string, string>;
  settings: {
    name: string;
    theme: string;
    onboarded: boolean;
    reminders: boolean;
    lastBackup: string;
    careerPlanSeeded?: boolean;
  };
};
class Store extends Dexie {
  state!: Table<CachedWorkspace, string>;
  constructor() {
    super("onward");
    this.version(1).stores({ state: "id" });
  }
}
export const db = new Store();
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const shiftDate = (date: string, n: number) => {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + n);
  return localDate(d);
};
export const weekStart = (date: string) => {
  const day = new Date(date + "T12:00:00").getDay();
  return shiftDate(date, -(day === 0 ? 6 : day - 1));
};
export const formatDate = (
  date: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) => new Date(date + "T12:00:00").toLocaleDateString("en-US", options);
export const minutes = (start: string, end: string) =>
  start && end
    ? Math.max(
        0,
        Number(end.slice(0, 2)) * 60 +
          Number(end.slice(3)) -
          Number(start.slice(0, 2)) * 60 -
          Number(start.slice(3)),
      )
    : 0;
export const duration = (n: number) =>
  `${Math.floor(n / 60)}h ${n % 60 ? `${n % 60}m` : ""}`.trim();
export const uid = () => crypto.randomUUID();
export const emptyData = (): Data => ({
  version: 1,
  tasks: [],
  goals: [],
  habits: [],
  reflections: {},
  settings: {
    name: "",
    theme: "light",
    onboarded: false,
    reminders: true,
    lastBackup: "",
  },
});
export function sampleData(): Data {
  const data = emptyData(),
    today = localDate(),
    week = weekStart(today),
    year = today.slice(0, 4);
  data.demo = true;
  data.goals = [
    {
      id: "r1",
      title: "Build things that matter",
      why: "Turn curiosity into something useful. Make room to learn, create and share.",
      kind: "resolution",
      date: `${year}-01-01`,
      status: "Active",
      parent: "",
      note: "Every small project is a step forward.",
    },
    {
      id: "r2",
      title: "A healthier, happier me",
      why: "More energy for the people and things I love.",
      kind: "resolution",
      date: `${year}-01-01`,
      status: "Active",
      parent: "",
      note: "",
    },
    {
      id: "r3",
      title: "Stay curious. Keep learning.",
      why: "Learn something new and put it into practice.",
      kind: "resolution",
      date: `${year}-01-01`,
      status: "Active",
      parent: "",
      note: "",
    },
    {
      id: "w1",
      title: "Bring my personal project to life",
      why: "",
      kind: "weekly",
      date: week,
      status: "Active",
      parent: "r1",
      note: "",
    },
    {
      id: "w2",
      title: "Make time for movement",
      why: "",
      kind: "weekly",
      date: week,
      status: "Active",
      parent: "r2",
      note: "",
    },
  ];
  const task = (
    id: string,
    title: string,
    start: string,
    end: string,
    category: Category,
    parent: string,
    done = false,
  ): Task => ({
    id,
    title,
    date: today,
    start,
    end,
    actualStart: done ? start : "",
    actualEnd: done ? end : "",
    category,
    done,
    completedAt: done ? new Date().toISOString() : undefined,
    parent,
    note: "",
    revise: false,
    revisionDate: today,
    reviewed: false,
    priority: false,
  });
  data.tasks = [
    {
      ...task(
        "t1",
        "Design the first screen of my project",
        "09:00",
        "10:30",
        "Work",
        "w1",
      ),
      priority: true,
    },
    task(
      "t2",
      "Read a chapter & take a few notes",
      "11:00",
      "11:30",
      "Learning",
      "r3",
    ),
    task(
      "t3",
      "Get outside for a 30-minute walk",
      "17:00",
      "17:30",
      "Personal",
      "w2",
    ),
    {
      ...task(
        "t4",
        "Explore the basics of TypeScript",
        "08:00",
        "08:45",
        "Learning",
        "r3",
        true,
      ),
      note: "Learned how interfaces describe object shapes. Revisit union types with a small example.",
      revise: true,
      revisionDate: today,
    },
  ];
  data.habits = [
    {
      id: "h1",
      title: "Read a little",
      days: [0, 1, 2, 3, 4, 5, 6],
      entries: [],
    },
    { id: "h2", title: "Move my body", days: [1, 2, 3, 4, 5], entries: [] },
    {
      id: "h3",
      title: "A moment to reflect",
      days: [0, 1, 2, 3, 4, 5, 6],
      entries: [],
    },
  ];
  // A complete two-week example, generated relative to the day it is loaded.
  const previousWeek = shiftDate(week, -7);
  const nextWeek = shiftDate(week, 7);
  data.demoRevision = 2;
  data.goals.push(
    {
      id: "r4",
      title: "Be intentional with my money",
      why: "Build a little security and spend on what matters.",
      kind: "resolution",
      date: `${year}-01-01`,
      status: "Active",
      parent: "",
      note: "Started a simple monthly spending review.",
    },
    {
      id: "r5",
      title: "Create a reading corner",
      why: "Make it easier to put my phone down and pick up a book.",
      kind: "resolution",
      date: `${year}-01-01`,
      status: "Achieved",
      parent: "",
      note: "A comfortable chair, a lamp, and three books waiting for me.",
    },
    {
      id: "r6",
      title: "Learn to play the guitar",
      why: "Make room for a creative hobby.",
      kind: "resolution",
      date: `${year}-01-01`,
      status: "Paused",
      parent: "",
      note: "On hold while I focus on my first project. I can return when there is room.",
    },
    {
      id: "w3",
      title: "Finish the TypeScript fundamentals",
      why: "Use the basics confidently in my project.",
      kind: "weekly",
      date: week,
      status: "Achieved",
      parent: "r3",
      note: "Finished the lessons and built three small examples. Next: revise generics.",
    },
    {
      id: "w4",
      title: "Review my weekly spending",
      why: "Notice where my money went without judging it.",
      kind: "weekly",
      date: week,
      status: "Partial",
      parent: "r4",
      note: "Categorized purchases; still need to set next week's budget.",
    },
    {
      id: "w5",
      title: "Plan a relaxed weekend with family",
      why: "Time together matters, too.",
      kind: "weekly",
      date: week,
      status: "Active",
      parent: "",
      note: "An independent goal, with no resolution attached.",
    },
    {
      id: "w-prev-1",
      title: "Sketch the project idea",
      why: "Get the idea out of my head and onto paper.",
      kind: "weekly",
      date: previousWeek,
      status: "Achieved",
      parent: "r1",
      note: "Mapped the five main screens and chose a simple starting scope.",
    },
    {
      id: "w-prev-2",
      title: "Build a morning movement routine",
      why: "A short walk is a good place to start.",
      kind: "weekly",
      date: previousWeek,
      status: "Partial",
      parent: "r2",
      note: "Walked on four days. Shorter sessions were easier to keep.",
    },
    {
      id: "w-next-1",
      title: "Ship a working project prototype",
      why: "Get something small into my own hands.",
      kind: "weekly",
      date: nextWeek,
      status: "Active",
      parent: "r1",
      note: "",
    },
    {
      id: "w-next-2",
      title: "Practice what I learned",
      why: "Turn notes into a working example.",
      kind: "weekly",
      date: nextWeek,
      status: "Active",
      parent: "r3",
      note: "",
    },
  );
  if (year !== "2027")
    data.goals.push(
      {
        id: "r-2027-1",
        title: "Launch three useful projects",
        why: "Make 2027 a year of creating and sharing.",
        kind: "resolution",
        date: "2027-01-01",
        status: "Active",
        parent: "",
        note: "Start with Onward, then choose the next idea based on what I learn.",
      },
      {
        id: "r-2027-2",
        title: "Show up for my health",
        why: "Consistent movement, better sleep, and room to rest.",
        kind: "resolution",
        date: "2027-01-01",
        status: "Active",
        parent: "",
        note: "Begin with three manageable workouts each week.",
      },
      {
        id: "r-2027-3",
        title: "Learn deeply and revise regularly",
        why: "Remember and apply what I study.",
        kind: "resolution",
        date: "2027-01-01",
        status: "Active",
        parent: "",
        note: "Make Sunday a short revision and reflection day.",
      },
    );
  const onDate = (
    id: string,
    title: string,
    day: string,
    start: string,
    end: string,
    category: Category,
    parent: string,
    done = false,
    note = "",
    revise = false,
  ): Task => ({
    ...task(id, title, start, end, category, parent, done),
    date: day,
    completedAt: done
      ? new Date(`${day}T${end || "18:00"}:00`).toISOString()
      : undefined,
    note,
    revise,
    revisionDate: today,
  });
  const studyTopics = [
    [
      "Understand React state",
      "State stores values between renders. Use functional updates when the next value depends on the previous one.",
    ],
    [
      "Practice CSS Grid",
      "Used grid-template-columns and gap for a responsive layout. Revisit minmax and auto-fit.",
    ],
    [
      "Learn browser storage basics",
      "IndexedDB stores structured records asynchronously; localStorage is suitable for small preferences.",
    ],
    [
      "Explore TypeScript generics",
      "Generics preserve types across reusable functions. Practice a typed array helper.",
    ],
    [
      "Understand JavaScript promises",
      "Practised async/await and error handling. Try Promise.all with independent requests.",
    ],
    [
      "Read about accessible forms",
      "Every input needs a useful label. Keyboard focus should be visible and predictable.",
    ],
    [
      "Practice array transformations",
      "Used map, filter and reduce to turn raw records into a weekly summary.",
    ],
  ];
  for (let i = 0; i < 7; i++) {
    const day = shiftDate(previousWeek, i);
    data.tasks.push(
      onDate(
        `past-work-${i}`,
        [
          "Sketch the dashboard layout",
          "Choose the project color palette",
          "Build a task list prototype",
          "Test the first mobile layout",
          "Write the project checklist",
          "Tidy my workspace",
          "Review the week and choose priorities",
        ][i],
        day,
        "09:00",
        "10:00",
        "Work",
        "w-prev-1",
        true,
      ),
      onDate(
        `past-learning-${i}`,
        studyTopics[i][0],
        day,
        "11:00",
        "11:45",
        "Learning",
        "r3",
        true,
        studyTopics[i][1],
        i === 1 || i === 3,
      ),
      onDate(
        `past-rest-${i}`,
        i % 2 ? "A walk without my phone" : "Tea and a quiet reading break",
        day,
        "18:00",
        "18:30",
        i % 2 ? "Personal" : "Rest",
        i % 2 ? "w-prev-2" : "",
        true,
      ),
    );
  }
  for (let i = 0; i < 7; i++) {
    const day = shiftDate(week, i),
      isPast = day < today;
    if (day === today) continue;
    data.tasks.push(
      onDate(
        `week-work-${i}`,
        [
          "Outline the app navigation",
          "Build the goals screen",
          "Polish the mobile task form",
          "Test local data persistence",
          "Create a weekly report card",
          "Refine the calendar layout",
          "Plan the next small release",
        ][i],
        day,
        "09:00",
        "10:15",
        "Work",
        "w1",
        isPast,
      ),
      onDate(
        `week-learning-${i}`,
        [
          "Practice TypeScript interfaces",
          "Work through a generics exercise",
          "Read about offline web apps",
          "Review CSS layout techniques",
          "Build a typed utility function",
          "Revise this week's learning notes",
          "Write down three things I learned",
        ][i],
        day,
        "11:00",
        "11:40",
        "Learning",
        "w3",
        isPast,
        isPast ? studyTopics[i][1] : "",
        isPast && i === 1,
      ),
    );
  }
  data.tasks.push(
    onDate(
      "demo-today-budget",
      "Categorize this week's purchases",
      today,
      "12:00",
      "12:25",
      "Personal",
      "w4",
      true,
    ),
    onDate(
      "demo-today-rest",
      "Lunch away from the screen",
      today,
      "13:00",
      "13:45",
      "Rest",
      "",
      true,
    ),
    onDate(
      "demo-today-family",
      "Choose a place for Sunday lunch",
      today,
      "19:00",
      "19:15",
      "Personal",
      "w5",
    ),
    onDate(
      "demo-unscheduled",
      "Renew my library membership",
      today,
      "",
      "",
      "Personal",
      "",
    ),
    onDate(
      "demo-next-project",
      "Build the first working prototype",
      nextWeek,
      "09:00",
      "10:30",
      "Work",
      "w-next-1",
    ),
    onDate(
      "demo-next-revision",
      "Practice generics in a mini project",
      shiftDate(nextWeek, 2),
      "11:00",
      "11:45",
      "Learning",
      "w-next-2",
    ),
  );
  // Show a realistic difference between planned and manually recorded time.
  const recorded = data.tasks.find((t) => t.id === "demo-today-budget")!;
  recorded.actualStart = "12:05";
  recorded.actualEnd = "12:35";
  const history = Array.from({ length: 12 }, (_, i) => shiftDate(today, -i));
  data.habits = [
    {
      id: "h1",
      title: "Read a little",
      days: [0, 1, 2, 3, 4, 5, 6],
      entries: history.filter((_, i) => i !== 2 && i !== 5),
    },
    {
      id: "h2",
      title: "Move my body",
      days: [0, 1, 2, 3, 4, 5, 6],
      entries: history.filter((_, i) => i > 0 && i % 3 !== 0),
    },
    {
      id: "h3",
      title: "A moment to reflect",
      days: [0, 1, 2, 3, 4, 5, 6],
      entries: history.filter((_, i) => i % 2 === 1),
    },
  ];
  data.reflections[previousWeek] =
    "Short, focused sessions worked better than long plans. I sketched the project, learned a few useful concepts, and made time to walk. Next week I want to leave more space between activities.";
  data.reflections[week] =
    "I am making steady progress on my project. I want to revise TypeScript generics, finish my spending review, and protect some time for family. Next week: fewer priorities, more room to finish.";
  return data;
}

/** Add examples without overwriting existing records or duplicating them. */
export function addSampleData(existing: Data): Data {
  const next = structuredClone(existing),
    examples = sampleData();
  const hasPersonalData =
    !existing.demo &&
    (existing.tasks.length > 0 ||
      existing.goals.length > 0 ||
      existing.habits.length > 0);
  const ids = new Set(
    [...next.tasks, ...next.goals, ...next.habits].map((item) => item.id),
  );
  for (const task of examples.tasks)
    if (!ids.has(task.id)) {
      next.tasks.push(task);
      ids.add(task.id);
    }
  for (const goal of examples.goals)
    if (!ids.has(goal.id)) {
      next.goals.push(goal);
      ids.add(goal.id);
    }
  for (const habit of examples.habits)
    if (!ids.has(habit.id)) {
      next.habits.push(habit);
      ids.add(habit.id);
    }
  for (const [week, note] of Object.entries(examples.reflections))
    if (!Object.hasOwn(next.reflections, week)) next.reflections[week] = note;
  next.demo = !hasPersonalData;
  next.demoRevision = 2;
  next.settings.onboarded = true;
  return next;
}
/** Remove built-in examples, preserving personal records and renamed examples. */
export function removeSampleData(existing: Data): Data {
  const examples = sampleData();
  const matches = (items: { id: string; title: string }[]) =>
    new Map(items.map((item) => [item.id, item.title]));
  const tasks = matches(examples.tasks),
    goals = matches(examples.goals),
    habits = matches(examples.habits);
  const next = structuredClone(existing);
  next.tasks = next.tasks.filter((item) => tasks.get(item.id) !== item.title);
  next.goals = next.goals.filter((item) => goals.get(item.id) !== item.title);
  next.habits = next.habits.filter(
    (item) => habits.get(item.id) !== item.title,
  );
  const removedGoals = new Set(
    existing.goals
      .filter((g) => !next.goals.some((n) => n.id === g.id))
      .map((g) => g.id),
  );
  for (const item of [...next.tasks, ...next.goals])
    if (removedGoals.has(item.parent)) item.parent = "";
  const notes = new Set(Object.values(examples.reflections));
  for (const [week, note] of Object.entries(next.reflections))
    if (notes.has(note)) delete next.reflections[week];
  next.demo = false;
  // Leave workspaces without any sample content untouched.
  if (
    !existing.demo &&
    next.tasks.length === existing.tasks.length &&
    next.goals.length === existing.goals.length &&
    next.habits.length === existing.habits.length &&
    Object.keys(next.reflections).length ===
      Object.keys(existing.reflections).length
  )
    return existing;
  return next;
}

export function validateData(value: unknown): value is Data {
  if (!value || typeof value !== "object") return false;
  const d = value as Data;
  const str = (v: unknown) => typeof v === "string" && v.length <= 20000;
  const date = (v: unknown) =>
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v));
  const time = (v: unknown) =>
    v === "" || (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v));
  if (
    d.version !== 1 ||
    !Array.isArray(d.tasks) ||
    !Array.isArray(d.goals) ||
    !Array.isArray(d.habits) ||
    !d.settings ||
    !d.reflections ||
    typeof d.reflections !== "object" ||
    Array.isArray(d.reflections)
  )
    return false;
  if (d.tasks.length > 50000 || d.goals.length > 5000 || d.habits.length > 500)
    return false;
  const ids = [...d.tasks, ...d.goals, ...d.habits].map((x) => x?.id);
  if (ids.some((x) => !str(x)) || new Set(ids).size !== ids.length)
    return false;
  return (
    d.tasks.every(
      (t) =>
        str(t.title) &&
        date(t.date) &&
        time(t.start) &&
        time(t.end) &&
        time(t.actualStart) &&
        time(t.actualEnd) &&
        ["Work", "Learning", "Personal", "Rest"].includes(t.category) &&
        typeof t.done === "boolean" &&
        str(t.parent) &&
        str(t.note) &&
        typeof t.revise === "boolean" &&
        typeof t.reviewed === "boolean" &&
        date(t.revisionDate) &&
        typeof t.priority === "boolean" &&
        (!t.completedAt || !Number.isNaN(Date.parse(t.completedAt))),
    ) &&
    d.goals.every(
      (g) =>
        str(g.title) &&
        str(g.why) &&
        str(g.note) &&
        str(g.parent) &&
        date(g.date) &&
        ["resolution", "weekly", "plan"].includes(g.kind) &&
        ["Active", "Achieved", "Paused", "Partial"].includes(g.status),
    ) &&
    d.habits.every(
      (h) =>
        str(h.title) &&
        Array.isArray(h.days) &&
        h.days.every((n) => Number.isInteger(n) && n >= 0 && n <= 6) &&
        Array.isArray(h.entries) &&
        h.entries.every(date),
    ) &&
    Object.entries(d.reflections).every(([k, v]) => date(k) && str(v)) &&
    str(d.settings.name) &&
    ["light", "dark"].includes(d.settings.theme) &&
    typeof d.settings.onboarded === "boolean" &&
    typeof d.settings.reminders === "boolean" &&
    (d.settings.careerPlanSeeded === undefined ||
      typeof d.settings.careerPlanSeeded === "boolean") &&
    str(d.settings.lastBackup)
  );
}
