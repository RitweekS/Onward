import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData, validateData } from "../../lib/model";
import {
  makeCareerPlan,
  readPlan,
  seedCareerPlan,
  revisionDates,
  supports,
  planDay,
  planSchema,
} from "../../lib/career-plan";
import { flatten, materialize } from "../../lib/sync/records";
import { validPayload } from "../../lib/sync/schema";

test("career program seeds once, preserves edits, and survives sync and backups", () => {
  const initial = emptyData();
  const seeded = seedCareerPlan(initial);
  assert.equal(initial.goals.length, 0);
  const plan = seeded.goals[0];
  assert.equal(plan.kind, "plan");
  assert.ok(plan.note.length < 20000);
  const content = readPlan(plan)!;
  assert.deepEqual(
    content.phases.map((p) => p.title),
    ["Fundamentals", "Advanced Engineering", "Interview Readiness"],
  );
  assert.equal(
    content.allocation.reduce((n, a) => n + a.hours, 0),
    20,
  );
  assert.ok(content.phases[0].topics.some((t) => t.title === "ACID"));
  assert.ok(
    content.phases[2].topics.some((t) => t.title === "Salary negotiation"),
  );
  plan.title = "My edited plan";
  assert.equal(seedCareerPlan(seeded), seeded);
  assert.ok(validateData(JSON.parse(JSON.stringify(seeded))));
  const rows = [...flatten(seeded).values()];
  for (const r of rows)
    assert.ok(validPayload(r.kind, r.id, r.value, r.deleted));
  const restored = materialize(rows);
  assert.equal(restored.settings.careerPlanSeeded, true);
  assert.equal(restored.goals[0].title, "My edited plan");
  assert.equal(seedCareerPlan(restored), restored);
  assert.ok(planSchema.safeParse(readPlan(restored.goals[0])).success);
});
test("topic revisions use calendar dates and maintain completed reviews", () => {
  const topic = readPlan(makeCareerPlan())!.phases[0].topics[0];
  topic.learnedOn = "2028-02-28";
  topic.revised = [1];
  assert.deepEqual(
    revisionDates(topic).map((r) => [r.offset, r.date, r.done]),
    [
      [1, "2028-02-29", true],
      [3, "2028-03-02", false],
      [7, "2028-03-06", false],
      [14, "2028-03-13", false],
      [30, "2028-03-29", false],
    ],
  );
  assert.equal(planDay("2027-01-01", "2027-01-30"), 30);
  assert.equal(planDay("2027-01-01", "2027-01-31"), 31);
  assert.equal(planDay("2027-01-01", "2026-12-31"), 0);
});
test("daily tasks inherit weekly plan and resolution links without looping on invalid cycles", () => {
  const plan = makeCareerPlan("2027-01-01");
  plan.parent = "resolution";
  const weekly = {
    ...plan,
    id: "weekly",
    kind: "weekly" as const,
    parent: plan.id,
  };
  const resolution = {
    ...plan,
    id: "resolution",
    kind: "resolution" as const,
    parent: "",
  };
  const goals = [plan, weekly, resolution];
  assert.ok(supports("weekly", plan.id, goals));
  assert.ok(supports("weekly", "resolution", goals));
  assert.equal(supports("", "resolution", goals), false);
  resolution.parent = "weekly";
  assert.equal(supports("weekly", "missing", goals), false);
});
