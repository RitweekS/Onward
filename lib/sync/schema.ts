import { z } from "zod";
import { recordKinds, type RecordKind, type RecordValue } from "./types";
const text = z.string().max(20000),
  title = z.string().max(180),
  id = z.string().min(1).max(512);
const date = z.iso.date(),
  time = z.union([
    z.literal(""),
    z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  ]);
const payloads = {
  task: z
    .object({
      id,
      title,
      date,
      start: time,
      end: time,
      actualStart: time,
      actualEnd: time,
      category: z.enum(["Work", "Learning", "Personal", "Rest"]),
      done: z.boolean(),
      completedAt: z.iso.datetime().optional(),
      parent: z.string().max(512),
      note: text,
      revise: z.boolean(),
      revisionDate: date,
      reviewed: z.boolean(),
      priority: z.boolean(),
    })
    .strict(),
  goal: z
    .object({
      id,
      title,
      why: text,
      kind: z.enum(["resolution", "weekly", "plan"]),
      date,
      status: z.enum(["Active", "Achieved", "Paused", "Partial"]),
      parent: z.string().max(512),
      note: text,
    })
    .strict(),
  habit: z
    .object({ id, title, days: z.array(z.number().int().min(0).max(6)).max(7) })
    .strict(),
  "habit-entry": z.object({ habitId: id, date }).strict(),
  reflection: z.object({ text }).strict(),
  setting: z
    .object({
      value: z.union([text, z.boolean(), z.number().int().min(0).max(9999)]),
    })
    .strict(),
};
export function validPayload(
  kind: RecordKind,
  key: string,
  value: RecordValue | null,
  deleted: boolean,
) {
  if (deleted) return value === null;
  if (!value || !payloads[kind].safeParse(value).success) return false;
  if (["task", "goal", "habit"].includes(kind) && value.id !== key)
    return false;
  if (kind === "habit-entry" && key !== `${value.habitId}:${value.date}`)
    return false;
  if (kind === "reflection" && !date.safeParse(key).success) return false;
  if (kind === "setting") {
    if (
      ![
        "name",
        "onboarded",
        "reminders",
        "demo",
        "demoRevision",
        "careerPlanSeeded",
      ].includes(key)
    )
      return false;
    if (key === "name")
      return typeof value.value === "string" && value.value.length <= 40;
    if (key === "demoRevision") return typeof value.value === "number";
    return typeof value.value === "boolean";
  }
  if (kind === "task") {
    for (const [a, b] of [
      ["start", "end"],
      ["actualStart", "actualEnd"],
    ])
      if (
        Boolean(value[a]) !== Boolean(value[b]) ||
        (value[a] && String(value[b]) <= String(value[a]))
      )
        return false;
  }
  return true;
}
const shape = {
  kind: z.enum(recordKinds),
  id,
  value: z.record(z.string(), z.unknown()).nullable(),
  deleted: z.boolean(),
};
export const recordSchema = z
  .object({
    ...shape,
    version: z.number().int().positive(),
    updated_at: z.iso.datetime({ offset: true }),
  })
  .strict()
  .refine(
    (r) => validPayload(r.kind, r.id, r.value, r.deleted),
    "Invalid record payload",
  );
export const changeSchema = z
  .object({ ...shape, expectedVersion: z.number().int().min(0) })
  .strict()
  .refine(
    (r) => validPayload(r.kind, r.id, r.value, r.deleted),
    "Invalid change payload",
  );
export const changesSchema = z
  .object({ changes: z.array(changeSchema).min(1).max(100) })
  .strict()
  .refine(
    (body) =>
      new Set(body.changes.map((r) => `${r.kind}:${r.id}`)).size ===
      body.changes.length,
    "Duplicate record keys",
  );
export const snapshotSchema = z.object({
  userId: z.uuid(),
  records: z.array(recordSchema).max(100000),
});
