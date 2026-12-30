import {
  emptyData,
  type Data,
  type Task,
  type Goal,
  type Habit,
} from "../model";
import type { Change, CloudRecord, RecordKind, RecordValue } from "./types";
export const recordKey = (r: { kind: RecordKind; id: string }) =>
  `${r.kind}:${r.id}`;
export function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export type FlatRecord = {
  kind: RecordKind;
  id: string;
  value: RecordValue | null;
  deleted: boolean;
};
export function flatten(data: Data): Map<string, FlatRecord> {
  const map = new Map<string, FlatRecord>();
  const put = (kind: RecordKind, id: string, value: RecordValue) => {
    const r = { kind, id, value, deleted: false };
    map.set(recordKey(r), r);
  };
  data.tasks.forEach((t) => put("task", t.id, { ...t }));
  data.goals.forEach((g) => put("goal", g.id, { ...g }));
  data.habits.forEach(({ entries, ...h }) => {
    put("habit", h.id, h);
    entries.forEach((date) =>
      put("habit-entry", `${h.id}:${date}`, { habitId: h.id, date }),
    );
  });
  Object.entries(data.reflections).forEach(([week, text]) =>
    put("reflection", week, { text }),
  );
  put("setting", "name", { value: data.settings.name });
  put("setting", "onboarded", { value: data.settings.onboarded });
  put("setting", "reminders", { value: data.settings.reminders });
  put("setting", "demo", { value: data.demo ?? false });
  put("setting", "demoRevision", { value: data.demoRevision ?? 0 });
  if (data.settings.careerPlanSeeded)
    put("setting", "careerPlanSeeded", { value: true });
  return map;
}
export function materialize(
  records: Iterable<FlatRecord>,
  preferences?: Data,
): Data {
  const next = emptyData(),
    entries: { habitId: string; date: string }[] = [];
  if (preferences) {
    next.settings.theme = preferences.settings.theme;
    next.settings.lastBackup = preferences.settings.lastBackup;
  }
  for (const r of records) {
    if (r.deleted || !r.value) continue;
    const v = r.value;
    switch (r.kind) {
      case "task":
        next.tasks.push(v as Task);
        break;
      case "goal":
        next.goals.push(v as Goal);
        break;
      case "habit":
        next.habits.push({
          id: String(v.id),
          title: String(v.title),
          days: v.days as number[],
          entries: [],
        });
        break;
      case "habit-entry":
        entries.push(v as { habitId: string; date: string });
        break;
      case "reflection":
        next.reflections[r.id] = String(v.text);
        break;
      case "setting":
        if (r.id === "careerPlanSeeded")
          next.settings.careerPlanSeeded = Boolean(v.value);
        if (r.id === "name") next.settings.name = String(v.value);
        if (r.id === "onboarded") next.settings.onboarded = Boolean(v.value);
        if (r.id === "reminders") next.settings.reminders = Boolean(v.value);
        if (r.id === "demo") next.demo = Boolean(v.value);
        if (r.id === "demoRevision" && v.value)
          next.demoRevision = Number(v.value);
    }
  }
  for (const entry of entries) {
    const h = next.habits.find((h) => h.id === entry.habitId);
    if (h && !h.entries.includes(entry.date)) h.entries.push(entry.date);
  }
  if (preferences) {
    for (const kind of ["tasks", "goals", "habits"] as const) {
      const order = new Map(preferences[kind].map((r, i) => [r.id, i]));
      next[kind].sort(
        (a, b) =>
          (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(b.id) ?? Number.MAX_SAFE_INTEGER),
      );
    }
  }
  return next;
}
export const equalRecord = (
  a: FlatRecord | undefined,
  b: FlatRecord | undefined,
) =>
  (a?.deleted ?? true) === (b?.deleted ?? true) &&
  canonical(a?.value ?? null) === canonical(b?.value ?? null);
export function delta(previous: Data, next: Data): FlatRecord[] {
  const before = flatten(previous),
    after = flatten(next),
    out: FlatRecord[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key),
      b = after.get(key);
    if (!equalRecord(a, b))
      out.push(b ?? { kind: a!.kind, id: a!.id, value: null, deleted: true });
  }
  return out;
}
export function applyDelta(
  data: Data,
  changes: FlatRecord[],
  preferences = data,
) {
  const records = flatten(data);
  changes.forEach((r) => records.set(recordKey(r), r));
  return materialize(records.values(), preferences);
}
export function pendingChanges(data: Data, baseline: CloudRecord[]): Change[] {
  const versions = new Map(baseline.map((r) => [recordKey(r), r.version]));
  return delta(materialize(baseline), data).map((r) => ({
    ...r,
    expectedVersion: versions.get(recordKey(r)) ?? 0,
  }));
}
export function importLocalData(
  local: Data,
  cloud: Data,
  sourceId: string,
): Data {
  const next = structuredClone(cloud),
    prefix = `import:${sourceId}:`,
    id = (s: string) => prefix + s;
  const goalIds = new Set(local.goals.map((g) => g.id));
  for (const g of local.goals)
    if (!next.goals.some((x) => x.id === id(g.id)))
      next.goals.push({
        ...g,
        id: id(g.id),
        parent: goalIds.has(g.parent) ? id(g.parent) : "",
      });
  for (const t of local.tasks)
    if (!next.tasks.some((x) => x.id === id(t.id)))
      next.tasks.push({
        ...t,
        id: id(t.id),
        parent: goalIds.has(t.parent) ? id(t.parent) : "",
      });
  for (const h of local.habits)
    if (!next.habits.some((x) => x.id === id(h.id)))
      next.habits.push({ ...h, id: id(h.id) });
  for (const [week, text] of Object.entries(local.reflections))
    if (!next.reflections[week]) next.reflections[week] = text;
  next.settings.onboarded = true;
  return next;
}
