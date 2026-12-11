import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createDb, createPool } from "./db";
import { as, testApp } from "./test/fakes";
import { localDateString, materializeDueRecurring } from "./recurring";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("recurring rules against Postgres", () => {
  const pool = createPool(url ?? "");
  const db = createDb(pool);
  const { app } = testApp(db);
  const run = crypto.randomUUID().slice(0, 8);
  const alice = `recurring-alice-${run}`;
  const bob = `recurring-bob-${run}`;
  let ledgerId = "";

  beforeAll(async () => {
    await db
      .insertInto("user")
      .values(
        [alice, bob].map((id) => ({
          id,
          name: id,
          email: `${id}@test.invalid`,
          emailVerified: false,
          updatedAt: new Date(),
        })),
      )
      .execute();
    await db
      .insertInto("profiles")
      .values([alice, bob].map((id) => ({ id, name: id })))
      .execute();
    const ledger = await db
      .insertInto("ledgers")
      .values({
        kind: "category",
        name: "Recurring rent",
        currency: "INR",
        owner_id: alice,
        category_type: "outflow",
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    ledgerId = ledger.id;
    await db
      .insertInto("ledger_members")
      .values({ ledger_id: ledgerId, profile_id: alice, role: "owner" })
      .execute();
  });

  afterAll(async () => {
    await db.deleteFrom("ledgers").where("owner_id", "=", alice).execute();
    await db.deleteFrom("user").where("id", "in", [alice, bob]).execute();
    await db.destroy();
  });

  it("creates, edits, pauses, resumes and deletes an owned rule without deleting past entries", async () => {
    const startDate = localDateString(new Date(), "Asia/Kolkata");
    const created = await app.request("/api/recurring", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({
        ledgerId,
        kind: "outflow",
        amount: "250000",
        currency: "INR",
        note: "Monthly rent",
        schedule: { frequency: "monthly", dayOfMonth: 1, lastDay: false },
        timezone: "Asia/Kolkata",
        startDate,
        occurrenceLimit: 3,
      }),
    });
    expect(created.status).toBe(201);
    const { rule } = (await created.json()) as { rule: { id: string; status: string } };
    const firstEntry = await db
      .selectFrom("entries")
      .select(["id", "recurring_label"])
      .where("recurring_rule_id", "=", rule.id)
      .executeTakeFirstOrThrow();
    expect(firstEntry.recurring_label).toContain("Repeats monthly");

    const forbidden = await app.request(`/api/recurring/${rule.id}`, {
      method: "PATCH",
      headers: as(bob),
      body: JSON.stringify({ status: "paused" }),
    });
    expect(forbidden.status).toBe(404);

    const paused = await app.request(`/api/recurring/${rule.id}`, {
      method: "PATCH",
      headers: as(alice),
      body: JSON.stringify({ status: "paused" }),
    });
    expect(paused.status).toBe(200);
    expect(((await paused.json()) as { rule: { status: string } }).rule.status).toBe("paused");

    const resumed = await app.request(`/api/recurring/${rule.id}`, {
      method: "PATCH",
      headers: as(alice),
      body: JSON.stringify({ status: "active", amount: "300000", note: "Updated rent" }),
    });
    expect(resumed.status).toBe(200);
    expect(
      ((await resumed.json()) as { rule: { amount: string; note: string } }).rule,
    ).toMatchObject({ amount: "300000", note: "Updated rent" });

    const deleted = await app.request(`/api/recurring/${rule.id}`, {
      method: "DELETE",
      headers: as(alice),
    });
    expect(deleted.status).toBe(200);
    expect(
      await db
        .selectFrom("entries")
        .select("id")
        .where("id", "=", firstEntry.id)
        .executeTakeFirst(),
    ).toBeTruthy();
  });

  it("catches up missed occurrences and remains idempotent across retries", async () => {
    const rule = await db
      .insertInto("recurring_rules")
      .values({
        owner_id: alice,
        ledger_id: ledgerId,
        kind: "outflow",
        amount_minor: "10000",
        currency: "INR",
        note: "Catch-up",
        schedule: { frequency: "daily" } as never,
        timezone: "Asia/Kolkata",
        start_date: "2020-01-01",
        end_date: "2020-01-03",
        occurrence_limit: null,
        occurrences_created: 0,
        next_run_at: new Date("2020-01-01T00:30:00.000Z"),
        status: "active",
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const now = new Date("2020-01-05T00:00:00.000Z");
    expect(await materializeDueRecurring(db, now)).toBe(3);
    expect(await materializeDueRecurring(db, now)).toBe(0);
    const entries = await db
      .selectFrom("entries")
      .select(["id", "recurring_occurrence_at"])
      .where("recurring_rule_id", "=", rule.id)
      .execute();
    expect(entries).toHaveLength(3);
    const state = await db
      .selectFrom("recurring_rules")
      .select(["status", "occurrences_created"])
      .where("id", "=", rule.id)
      .executeTakeFirstOrThrow();
    expect(state).toMatchObject({ status: "completed", occurrences_created: 3 });
  });
});
