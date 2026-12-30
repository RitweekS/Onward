import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { recordSchema } from "../../lib/sync/schema";
const owner = "11111111-1111-4111-8111-111111111111",
  other = "22222222-2222-4222-8222-222222222222";
test("Postgres migration enforces isolation, atomic version checks, idempotence, and restricted writes", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${owner}'),('${other}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`,
    );
    await pg.exec(
      await readFile(
        "supabase/migrations/20261226083219_onward_account_sync.sql",
        "utf8",
      ),
    );
    await pg.exec(
      await readFile(
        "supabase/migrations/20261230035917_ninety_day_plans.sql",
        "utf8",
      ),
    );
    await pg.exec(
      `set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false);`,
    );
    const call = async (changes: unknown[]) =>
      (
        await pg.query<{
          result: {
            ok: boolean;
            records?: { version: number; value: unknown }[];
            conflicts?: unknown[];
          };
        }>("select public.onward_apply_changes($1::jsonb) as result", [
          JSON.stringify(changes),
        ])
      ).rows[0].result;
    const change = {
      kind: "setting",
      id: "name",
      value: { value: "First user" },
      deleted: false,
      expectedVersion: 0,
    };
    const first = await call([change]);
    const { makeCareerPlan } = await import("../../lib/career-plan");
    const plan = makeCareerPlan("2027-01-01");
    const planSaved = await call([
      {
        kind: "goal",
        id: plan.id,
        value: plan,
        deleted: false,
        expectedVersion: 0,
      },
    ]);
    assert.equal(planSaved.ok, true);
    assert.equal(recordSchema.safeParse(planSaved.records?.[0]).success, true);
    const seeded = await call([
      {
        kind: "setting",
        id: "careerPlanSeeded",
        value: { value: true },
        deleted: false,
        expectedVersion: 0,
      },
    ]);
    assert.equal(seeded.ok, true);
    assert.equal(first.ok, true);
    assert.equal(
      recordSchema.safeParse(first.records?.[0]).success,
      true,
      "RPC responses must match the sync contract",
    );
    assert.equal(first.records?.[0].version, 1);
    const retry = await call([change]);
    assert.equal(
      retry.records?.[0].version,
      1,
      "A retried write must not increment the version",
    );
    const edit = await call([
      { ...change, expectedVersion: 1, value: { value: "New name" } },
    ]);
    assert.equal(edit.records?.[0].version, 2);
    const conflict = await call([
      { ...change, expectedVersion: 1, value: { value: "Stale edit" } },
      { ...change, id: "reminders", value: { value: false } },
    ]);
    assert.equal(conflict.ok, false);
    assert.equal(conflict.conflicts?.length, 1);
    assert.equal(
      (
        await pg.query(
          "select * from public.onward_records where record_id=$1",
          ["reminders"],
        )
      ).rows.length,
      0,
      "Conflicting batch must be atomic",
    );
    await assert.rejects(
      pg.query(
        `insert into public.onward_records(user_id,kind,record_id,value) values($1,'setting','name','{"value":"Intrusion"}')`,
        [other],
      ),
      /permission denied/,
    );
    await assert.rejects(
      pg.query(`update public.onward_records set user_id=$1`, [other]),
      /permission denied/,
    );
    await pg.exec(
      `select set_config('request.jwt.claim.sub','${other}',false);`,
    );
    assert.equal(
      (await pg.query("select * from public.onward_records")).rows.length,
      0,
      "Second user cannot read first user",
    );
    await call([{ ...change, value: { value: "Second user" } }]);
    assert.equal(
      (
        await pg.query<{ user_id: string }>(
          "select user_id from public.onward_records",
        )
      ).rows[0].user_id,
      other,
    );
    await assert.rejects(
      call([{ ...change, value: { value: "bad" }, user_id: owner }]),
      /Unexpected field/,
    );
    await assert.rejects(
      call([{ ...change, id: "admin", value: { value: true } }]),
      /Invalid record value/,
    );
    await assert.rejects(
      call([{ ...change, value: {} }]),
      /Invalid record value/,
    );
    await assert.rejects(
      call([{ ...change, value: { value: "Name", extra: "bad" } }]),
      /Invalid record value/,
    );
    await pg.exec("reset role; set role anon;");
    await assert.rejects(
      pg.query("select * from public.onward_records"),
      /permission denied/,
    );
    await assert.rejects(call([change]), /permission denied/);
  } finally {
    await pg.close();
  }
});
