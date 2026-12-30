import "fake-indexeddb/auto";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import {
  db,
  emptyData,
  sampleData,
  validateData,
  type Data,
} from "../../lib/model";
import { CloudWorkspace } from "../../lib/sync/workspace";
import {
  flatten,
  materialize,
  pendingChanges,
  recordKey,
  importLocalData,
  canonical,
} from "../../lib/sync/records";
import { changesSchema } from "../../lib/sync/schema";
import type {
  Account,
  CloudRecord,
  Change,
  SyncStatus,
} from "../../lib/sync/types";
const account: Account = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "one@example.com",
  name: "One",
};
class FakeCloud {
  constructor(readonly userId = account.id) {}
  records = new Map<string, CloudRecord>();
  fail = false;
  beforeWrite: (() => void) | null = null;
  request: typeof fetch = async (_input, init) => {
    if (this.fail) throw Error("Network unavailable");
    if (init?.method === "POST") {
      const { changes } = changesSchema.parse(JSON.parse(String(init.body)));
      this.beforeWrite?.();
      this.beforeWrite = null;
      const conflicts = changes.filter((c) => {
        const r = this.records.get(recordKey(c));
        return (
          (r?.version ?? 0) !== c.expectedVersion &&
          !(
            r &&
            r.deleted === c.deleted &&
            canonical(r.value) === canonical(c.value)
          )
        );
      });
      if (conflicts.length)
        return Response.json(
          {
            userId: this.userId,
            conflicts: conflicts.map((c) => this.records.get(recordKey(c))),
            ok: false,
          },
          { status: 409 },
        );
      const committed = changes.map((c) => this.commit(c));
      return Response.json({
        userId: this.userId,
        records: committed,
        ok: true,
      });
    }
    return Response.json({
      userId: this.userId,
      records: [...this.records.values()],
    });
  };
  commit(c: Pick<Change, "kind" | "id" | "value" | "deleted">) {
    const old = this.records.get(recordKey(c));
    if (
      old &&
      old.deleted === c.deleted &&
      canonical(old.value) === canonical(c.value)
    )
      return old;
    const row = {
      kind: c.kind,
      id: c.id,
      value: c.value,
      deleted: c.deleted,
      version: (old?.version ?? 0) + 1,
      updated_at: new Date().toISOString(),
    };
    this.records.set(recordKey(c), row);
    return row;
  }
}
function client(remote: FakeCloud, who = account) {
  let data = emptyData(),
    status: SyncStatus = "loading",
    conflicts: CloudRecord[] = [];
  const errors: string[] = [];
  const controller = new CloudWorkspace(
    who,
    {
      data: (d) => {
        data = d;
      },
      status: (s) => {
        status = s;
      },
      conflicts: (c) => {
        conflicts = c;
      },
      error: (e) => errors.push(e),
    },
    remote.request,
  );
  return {
    controller,
    get data() {
      return data;
    },
    get status() {
      return status;
    },
    get conflicts() {
      return conflicts;
    },
    errors,
  };
}
after(async () => {
  await db.delete();
});
test("data round trip splits habit entries and keeps default settings clean", () => {
  const original = sampleData();
  const records = [...flatten(original).values()].map((r) => ({
    ...r,
    version: 1,
    updated_at: new Date().toISOString(),
  }));
  const restored = materialize(records, original);
  assert.equal(validateData(restored), true);
  assert.equal(canonical(restored), canonical(original));
  assert.deepEqual(pendingChanges(emptyData(), []), []);
});
test("sync persists, imports once, and isolates account caches", async () => {
  await db.state.clear();
  const remote = new FakeCloud(),
    c = client(remote);
  try {
    await c.controller.start();
    const next = emptyData();
    next.settings.name = "My profile";
    next.tasks = [sampleData().tasks[0]];
    await c.controller.save(next);
    assert.equal(c.controller.hasPending, true);
    await c.controller.sync();
    assert.equal(c.status, "synced");
    assert.equal(c.controller.hasPending, false);
    assert.equal(c.data.tasks.length, 1);
    const source = "device-one",
      local = emptyData();
    local.tasks = [{ ...sampleData().tasks[1], parent: "" }];
    await c.controller.importLocal(local, source);
    await c.controller.importLocal(local, source);
    assert.equal(c.data.tasks.length, 2);
    await c.controller.sync();
    assert.equal(c.controller.importedLocal, true);
    const second = client(
      new FakeCloud("22222222-2222-4222-8222-222222222222"),
      {
        ...account,
        id: "22222222-2222-4222-8222-222222222222",
      },
    );
    try {
      await second.controller.start();
      assert.equal(second.data.tasks.length, 0);
      assert.equal(second.status, "synced");
      assert.equal(
        (await db.state.get(c.controller.key))?.data.tasks.length,
        2,
      );
    } finally {
      second.controller.stop();
    }
  } finally {
    c.controller.stop();
  }
});
test("offline changes survive restart and deletion tombstones sync", async () => {
  await db.state.clear();
  const remote = new FakeCloud(),
    first = client(remote);
  await first.controller.start();
  let next = sampleData();
  next.demo = false;
  await first.controller.save(next);
  await first.controller.sync();
  remote.fail = true;
  next = structuredClone(first.data);
  next.tasks[0].title = "Changed offline";
  next.tasks.splice(1, 1);
  await first.controller.save(next);
  await first.controller.sync();
  assert.equal(first.status, "error");
  first.controller.stop();
  const reopened = client(remote);
  try {
    await reopened.controller.start();
    assert.equal(reopened.data.tasks[0].title, "Changed offline");
    remote.fail = false;
    await reopened.controller.sync();
    assert.equal(reopened.controller.hasPending, false);
    assert.equal(
      [...remote.records.values()].some(
        (r) => r.kind === "task" && r.id === "t2" && r.deleted,
      ),
      true,
    );
  } finally {
    reopened.controller.stop();
  }
});
test("unrelated remote additions survive queued local edits", async () => {
  await db.state.clear();
  const remote = new FakeCloud(),
    c = client(remote);
  try {
    await c.controller.start();
    const initial = emptyData();
    initial.tasks = [sampleData().tasks[0]];
    await c.controller.save(initial);
    await c.controller.sync();
    remote.commit({
      kind: "task",
      id: "remote-task",
      value: { ...sampleData().tasks[1], id: "remote-task" },
      deleted: false,
    });
    const changed = structuredClone(c.data);
    changed.tasks[0].title = "My edit";
    await Promise.all([c.controller.sync(), c.controller.save(changed)]);
    await c.controller.sync();
    assert.equal(c.data.tasks.length, 2);
    assert.equal(c.data.tasks.find((t) => t.id === "t1")?.title, "My edit");
    assert.equal(c.controller.hasPending, false);
  } finally {
    c.controller.stop();
  }
});
test("same-record conflicts require a choice and can use cloud or local edits", async () => {
  await db.state.clear();
  const remote = new FakeCloud(),
    c = client(remote);
  try {
    await c.controller.start();
    const original = emptyData();
    original.tasks = [sampleData().tasks[0]];
    await c.controller.save(original);
    await c.controller.sync();
    let changed = structuredClone(c.data);
    changed.tasks[0].title = "This device";
    await c.controller.save(changed);
    remote.commit({
      kind: "task",
      id: "t1",
      value: { ...original.tasks[0], title: "Other device" },
      deleted: false,
    });
    await c.controller.sync();
    assert.equal(c.status, "conflict");
    assert.equal(c.conflicts.length, 1);
    assert.equal(c.data.tasks[0].title, "This device");
    await c.controller.resolve("cloud");
    await c.controller.sync();
    assert.equal(c.data.tasks[0].title, "Other device");
    changed = structuredClone(c.data);
    changed.tasks[0].title = "Keep me";
    await c.controller.save(changed);
    remote.commit({
      kind: "task",
      id: "t1",
      value: { ...original.tasks[0], title: "Another edit" },
      deleted: false,
    });
    await c.controller.sync();
    await c.controller.resolve("local");
    await c.controller.sync();
    assert.equal(c.data.tasks[0].title, "Keep me");
    assert.equal(c.controller.hasPending, false);
  } finally {
    c.controller.stop();
  }
});
test("a conflict between GET and POST is surfaced without dropping local changes", async () => {
  await db.state.clear();
  const remote = new FakeCloud(),
    c = client(remote);
  try {
    await c.controller.start();
    let d = emptyData();
    d.tasks = [sampleData().tasks[0]];
    await c.controller.save(d);
    await c.controller.sync();
    d = structuredClone(c.data);
    d.tasks[0].title = "Local race";
    await c.controller.save(d);
    remote.beforeWrite = () => {
      remote.commit({
        kind: "task",
        id: "t1",
        value: { ...sampleData().tasks[0], title: "Remote race" },
        deleted: false,
      });
    };
    await c.controller.sync();
    assert.equal(c.status, "conflict");
    assert.equal(c.conflicts.length, 1);
    assert.equal(c.data.tasks[0].title, "Local race");
  } finally {
    c.controller.stop();
  }
});
test("import remaps links and does not overwrite account records", () => {
  const local = sampleData(),
    cloud = emptyData();
  cloud.tasks = [{ ...local.tasks[0], title: "Keep account version" }];
  const next = importLocalData(local, cloud, "source");
  assert.equal(next.tasks[0].title, "Keep account version");
  assert.equal(
    next.tasks.find((t) => t.id === "import:source:t1")?.parent,
    "import:source:w1",
  );
  assert.equal(
    importLocalData(local, next, "source").tasks.length,
    next.tasks.length,
  );
});

test("another account snapshot is rejected before it can enter the local cache", async () => {
  await db.state.clear();
  const remote = new FakeCloud("22222222-2222-4222-8222-222222222222"),
    c = client(remote);
  try {
    remote.commit({
      kind: "task",
      id: "private-task",
      value: { ...sampleData().tasks[0], id: "private-task" },
      deleted: false,
    });
    await c.controller.start();
    assert.equal(c.status, "reauth");
    assert.equal(c.data.tasks.length, 0);
    assert.equal(await db.state.get(c.controller.key), undefined);
  } finally {
    c.controller.stop();
  }
});
test("two tabs preserve edits to different records in their shared local cache", async () => {
  await db.state.clear();
  const remote = new FakeCloud(),
    a = client(remote),
    b = client(remote);
  try {
    await a.controller.start();
    const initial = emptyData();
    initial.tasks = [sampleData().tasks[0]];
    await a.controller.save(initial);
    await a.controller.sync();
    await b.controller.start();
    const first = structuredClone(a.data),
      second = structuredClone(b.data);
    first.tasks[0].title = "Edited in first tab";
    second.tasks.push({ ...sampleData().tasks[1], id: "second-tab-task" });
    await Promise.all([a.controller.save(first), b.controller.save(second)]);
    await a.controller.sync();
    await b.controller.sync();
    assert.equal(b.data.tasks.length, 2);
    assert.equal(
      b.data.tasks.find((t) => t.id === "t1")?.title,
      "Edited in first tab",
    );
  } finally {
    a.controller.stop();
    b.controller.stop();
  }
});

test("default sync transport preserves the browser fetch receiver for reads and writes", async () => {
  const originalFetch = globalThis.fetch;
  const who = { ...account, id: "55555555-5555-4555-8555-555555555555" };
  const remote = new FakeCloud(who.id);
  const methods: string[] = [];
  const errors: string[] = [];
  globalThis.fetch = async function (this: unknown, input, init) {
    assert.equal(
      this,
      globalThis,
      "native browser fetch requires the Window receiver",
    );
    methods.push(init?.method ?? "GET");
    return remote.request(input, init);
  };
  const controller = new CloudWorkspace(who, {
    data: () => {},
    status: () => {},
    conflicts: () => {},
    error: (message) => errors.push(message),
  });
  try {
    await controller.start();
    const data = emptyData();
    data.tasks = sampleData().tasks;
    await controller.save(data);
    await controller.sync();
    assert.deepEqual(errors, []);
    assert.ok(methods.includes("GET"));
    assert.ok(methods.includes("POST"));
    assert.ok(remote.records.size > 0);
  } finally {
    controller.stop();
    globalThis.fetch = originalFetch;
  }
});
