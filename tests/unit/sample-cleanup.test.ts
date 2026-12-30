import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData, sampleData, removeSampleData } from "../../lib/model";

test("sample cleanup removes built-in records, notes and habit history while preserving personal plans", () => {
  const data = sampleData();
  data.demo = false;
  data.tasks.push({
    ...data.tasks[0],
    id: "personal",
    title: "My own task",
    parent: "r1",
  });
  data.goals[1].title = "My revised resolution";
  data.habits.push({
    id: "personal-habit",
    title: "My habit",
    days: [1],
    entries: ["2026-12-21"],
  });
  data.reflections["2026-01-05"] = "My own reflection";
  data.settings.name = "My name";
  const result = removeSampleData(data);
  assert.equal(result.tasks.length, 1);
  assert.equal(result.tasks[0].parent, "");
  assert.deepEqual(
    result.goals.map((g) => g.title),
    ["My revised resolution"],
  );
  assert.equal(result.habits.length, 1);
  assert.deepEqual(result.habits[0].entries, ["2026-12-21"]);
  assert.deepEqual(result.reflections, { "2026-01-05": "My own reflection" });
  assert.equal(result.settings.name, "My name");
  assert.equal(result.demo, false);
  assert.equal(removeSampleData(result), result);
  assert.ok(data.tasks.length > 1);
  const empty = emptyData();
  assert.equal(removeSampleData(empty), empty);
});
