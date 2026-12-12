import type { CreateEntryInput } from "@cashflow/shared";
import { sql } from "kysely";
import { parseResponse } from "hono/client";
import { testClient } from "hono/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createPool } from "./db";
import { as, testApp } from "./test/fakes";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("entries against Postgres", () => {
  const pool = createPool(url ?? "");
  const db = createDb(pool);
  const { app, deps } = testApp(db);
  const client = testClient(app);

  const run = crypto.randomUUID().slice(0, 8);
  const [alice, bob, eve] = ["alice", "bob", "eve"].map((n) => `${n}-${run}`) as [
    string,
    string,
    string,
  ];
  let ledgerId = "";

  const key = (name: string) => `${run}-${name}`;
  const expense = (idempotencyKey: string, amount = 1000n) => ({
    ledgerId,
    kind: "expense" as const,
    amount: amount.toString(),
    currency: "INR",
    occurredAt: new Date().toISOString(),
    idempotencyKey,
    shares: [
      { userId: alice, paid: amount.toString(), owed: (amount / 2n).toString() },
      { userId: bob, paid: "0", owed: (amount - amount / 2n).toString() },
    ],
  });
  const postEntry = (body: CreateEntryInput, user = alice) =>
    client.api.ledgers[":id"].entries.$post(
      { param: { id: ledgerId }, json: body },
      { headers: as(user) },
    );

  beforeAll(async () => {
    const users = [alice, bob, eve];
    await db
      .insertInto("user")
      .values(
        users.map((id) => ({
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
      .values(users.map((id) => ({ id, name: id })))
      .execute();

    const { ledger } = await parseResponse(
      client.api.ledgers.$post(
        { json: { kind: "group", name: "Goa", currency: "INR", memberIds: [bob] } },
        { headers: as(alice) },
      ),
    );
    ledgerId = ledger.id;
  });

  afterAll(async () => {
    await db.deleteFrom("ledgers").where("owner_id", "in", [alice, bob, eve]).execute();
    await db.deleteFrom("user").where("id", "in", [alice, bob, eve]).execute();
    await db.destroy();
  });

  it("creates an expense with shares and returns the same entry on retry", async () => {
    deps.jobs.notifyMembers.mockClear();
    const body = expense(key("retry"));
    const first = await postEntry(body);
    expect(first.status).toBe(201);
    const second = await postEntry(body);
    expect(second.status).toBe(200);

    const a = await parseResponse(first);
    const b = await parseResponse(second);
    expect(b.entry.id).toBe(a.entry.id);
    expect(b.created).toBe(false);
    expect(a.entry.amount).toBe("1000");
    expect(a.entry.shares).toHaveLength(2);

    const rows = await db
      .selectFrom("entries")
      .select("id")
      .where("idempotency_key", "=", body.idempotencyKey)
      .execute();
    expect(rows).toHaveLength(1);
    expect(deps.jobs.notifyMembers).toHaveBeenCalledExactlyOnceWith({
      ledgerId,
      entryId: a.entry.id,
      actorId: alice,
    });
  });

  it("creates one entry under concurrent retries", async () => {
    deps.jobs.notifyMembers.mockClear();
    const body = expense(key("burst"), 999n);
    const responses = await Promise.all(Array.from({ length: 6 }, () => postEntry(body)));
    expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 200)).toHaveLength(5);
    const ids = new Set(
      await Promise.all(responses.map(async (r) => (await parseResponse(r)).entry.id)),
    );
    expect(ids.size).toBe(1);
    expect(deps.jobs.notifyMembers).toHaveBeenCalledTimes(1);
  });

  it("keeps sum(paid) = sum(owed) = amount for every expense", async () => {
    const broken = await sql<{ id: string }>`
      select e.id from entries e
      join entry_shares s on s.entry_id = e.id
      where e.ledger_id = ${ledgerId}
      group by e.id, e.amount_minor
      having sum(s.paid_minor) <> e.amount_minor or sum(s.owed_minor) <> e.amount_minor
    `.execute(db);
    expect(broken.rows).toEqual([]);
  });

  it("rejects unbalanced shares in the database at commit", async () => {
    const write = db.transaction().execute(async (trx) => {
      const entry = await trx
        .insertInto("entries")
        .values({
          ledger_id: ledgerId,
          kind: "expense",
          amount_minor: "100",
          currency: "INR",
          occurred_at: new Date(),
          created_by: alice,
          idempotency_key: key("unbalanced"),
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx
        .insertInto("entry_shares")
        .values({ entry_id: entry.id, profile_id: alice, paid_minor: "100", owed_minor: "90" })
        .execute();
    });
    await expect(write).rejects.toThrow(/do not add up/);
  });

  it("refuses an idempotency key that belongs to someone else's entry", async () => {
    const res = await postEntry(expense(key("retry")), bob);
    expect(res.status).toBe(409);
  });

  it("hides the ledger from non-members", async () => {
    const res = await client.api.ledgers[":id"].entries.$get(
      { param: { id: ledgerId }, query: {} },
      { headers: as(eve) },
    );
    expect(res.status).toBe(404);
    expect((await postEntry(expense(key("eve")), eve)).status).toBe(404);
  });

  it("derives balances that sum to zero and a settle-up plan", async () => {
    const { balances } = await parseResponse(
      client.api.ledgers[":id"].balances.$get({ param: { id: ledgerId } }, { headers: as(bob) }),
    );
    const byUser = Object.fromEntries(balances.map((b) => [b.userId, b.balance]));
    expect(byUser).toEqual({ [alice]: "1000", [bob]: "-1000" });

    const plan = await parseResponse(
      client.api.ledgers[":id"]["settle-up"].$get(
        { param: { id: ledgerId } },
        { headers: as(bob) },
      ),
    );
    expect(plan.transfers).toEqual([{ from: bob, to: alice, amount: "1000" }]);
  });

  it("pages entries newest first with a cursor", async () => {
    for (let i = 0; i < 3; i++) {
      await postEntry({ ...expense(key(`note-${i}`)), kind: "note", amount: "0", shares: [] });
    }
    const page = (before?: string) =>
      parseResponse(
        client.api.ledgers[":id"].entries.$get(
          { param: { id: ledgerId }, query: { limit: "2", before } },
          { headers: as(alice) },
        ),
      );

    const first = await page();
    expect(first.entries.map((e) => e.kind)).toEqual(["note", "note"]);
    expect(first.nextCursor).not.toBeNull();

    const second = await page(first.nextCursor ?? undefined);
    const third = await page(second.nextCursor ?? undefined);
    const seqs = [...first.entries, ...second.entries, ...third.entries].map((e) => BigInt(e.seq));
    expect(seqs).toHaveLength(5);
    expect([...seqs].sort((x, y) => (x > y ? -1 : 1))).toEqual(seqs);
    expect(third.nextCursor).toBeNull();
  });

  it("lists the ledger with unread count and balance, and clears unread on read", async () => {
    const list = async () => {
      const { ledgers } = await parseResponse(
        client.api.ledgers.$get({ query: {} }, { headers: as(bob) }),
      );
      return ledgers.find((l) => l.id === ledgerId);
    };

    const before = await list();
    expect(before).toMatchObject({
      name: "Goa",
      kind: "group",
      unreadCount: 5,
      myBalance: "-1000",
    });
    expect(before?.lastEntry?.kind).toBe("note");

    const read = await client.api.ledgers[":id"].read.$post(
      { param: { id: ledgerId } },
      { headers: as(bob) },
    );
    expect(read.status).toBe(200);
    expect((await list())?.unreadCount).toBe(0);
  });

  it("returns the ledger detail with members to members only", async () => {
    const res = await client.api.ledgers[":id"].$get(
      { param: { id: ledgerId } },
      { headers: as(bob) },
    );
    const { ledger } = await parseResponse(res);
    expect(ledger).toMatchObject({ id: ledgerId, kind: "group", myBalance: "-1000" });
    expect(ledger.members.map((m) => m.id).sort()).toEqual([alice, bob].sort());

    const hidden = await client.api.ledgers[":id"].$get(
      { param: { id: ledgerId } },
      { headers: as(eve) },
    );
    expect(hidden.status).toBe(404);
  });

  it("pages recent activity across the caller's ledgers", async () => {
    const page = (user: string, before?: string) =>
      parseResponse(
        client.api.activity.$get({ query: { limit: "2", before } }, { headers: as(user) }),
      );
    const first = await page(bob);
    expect(first.items).toHaveLength(2);
    expect(first.items[0]).toMatchObject({ ledgerName: "Goa", ledgerKind: "group" });
    const second = await page(bob, first.nextCursor ?? undefined);
    expect(BigInt(second.items[0]!.entry.seq)).toBeLessThan(BigInt(first.items[1]!.entry.seq));
    expect((await page(eve)).items).toEqual([]);
  });

  const JPEG_HEAD = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
  const requestUpload = async (size = 1234, user = alice) =>
    parseResponse(
      await client.api.attachments["upload-url"].$post(
        { json: { ledgerId, fileName: "receipt 1.jpg", mime: "image/jpeg", size } },
        { headers: as(user) },
      ),
    );

  it("rejects linking an attachment that was never uploaded", async () => {
    const { attachmentId } = await requestUpload();
    deps.storage.inspect.mockResolvedValueOnce(null);
    const res = await postEntry({ ...expense(key("not-uploaded")), attachmentIds: [attachmentId] });
    expect(res.status).toBe(400);
    // The failed entry rolled back, so the attachment is still free to use.
    deps.storage.inspect.mockResolvedValueOnce({ size: 1234, mime: "image/jpeg", head: JPEG_HEAD });
    const retry = await postEntry({
      ...expense(key("not-uploaded-2")),
      attachmentIds: [attachmentId],
    });
    expect(retry.status).toBe(201);
  });

  it("rejects an upload whose bytes are not the declared type or size", async () => {
    const html = Uint8Array.from([...new TextEncoder().encode("<html><script>")]);
    const spoofed = await requestUpload();
    deps.storage.inspect.mockResolvedValueOnce({ size: 1234, mime: "image/jpeg", head: html });
    expect(
      (await postEntry({ ...expense(key("spoofed")), attachmentIds: [spoofed.attachmentId] }))
        .status,
    ).toBe(400);

    const wrongSize = await requestUpload();
    deps.storage.inspect.mockResolvedValueOnce({ size: 99, mime: "image/jpeg", head: JPEG_HEAD });
    expect(
      (await postEntry({ ...expense(key("size")), attachmentIds: [wrongSize.attachmentId] }))
        .status,
    ).toBe(400);
  });

  it("hides an unlinked attachment from members other than its uploader", async () => {
    const { attachmentId } = await requestUpload();
    const get = (user: string) =>
      client.api.attachments[":id"].file.$get(
        { param: { id: attachmentId } },
        { headers: as(user) },
      );
    expect((await get(alice)).status).toBe(302);
    expect((await get(bob)).status).toBe(404);
    expect((await get(eve)).status).toBe(404);
  });

  it("will not link another member's attachment", async () => {
    const { attachmentId } = await requestUpload(1234, bob);
    deps.storage.inspect.mockResolvedValue({ size: 1234, mime: "image/jpeg", head: JPEG_HEAD });
    const res = await postEntry({ ...expense(key("steal")), attachmentIds: [attachmentId] });
    expect(res.status).toBe(400);
  });

  it("issues an upload URL and links the attachment to a new entry", async () => {
    const { attachmentId, path } = await requestUpload();
    expect(path).toBe(`ledger/${ledgerId}/${attachmentId}/receipt_1.jpg`);

    deps.storage.inspect.mockResolvedValue({ size: 1234, mime: "image/jpeg", head: JPEG_HEAD });
    const res = await postEntry({ ...expense(key("with-receipt")), attachmentIds: [attachmentId] });
    expect(res.status).toBe(201);
    expect((await parseResponse(res)).entry.attachments).toEqual([
      expect.objectContaining({
        id: attachmentId,
        name: "receipt_1.jpg",
        url: `/api/attachments/${attachmentId}/file`,
      }),
    ]);

    const file = await client.api.attachments[":id"].file.$get(
      { param: { id: attachmentId } },
      { headers: as(bob) },
    );
    expect(file.status).toBe(302);
    expect(file.headers.get("location")).toBe(`http://storage.test/${path}?token=read`);
    const denied = await client.api.attachments[":id"].file.$get(
      { param: { id: attachmentId } },
      { headers: as(eve) },
    );
    expect(denied.status).toBe(404);

    const reuse = await postEntry({ ...expense(key("reuse")), attachmentIds: [attachmentId] });
    expect(reuse.status).toBe(400);
  });

  it("reuses one friend ledger regardless of which member starts it", async () => {
    const first = await parseResponse(
      client.api.ledgers.$post(
        { json: { kind: "friend", name: "Bob", currency: "INR", memberIds: [bob] } },
        { headers: as(alice) },
      ),
    );
    const second = await parseResponse(
      client.api.ledgers.$post(
        { json: { kind: "friend", name: "Alice", currency: "INR", memberIds: [alice] } },
        { headers: as(bob) },
      ),
    );
    expect(second.ledger.id).toBe(first.ledger.id);
  });

  it("clears a friend chat only for the caller and removal preserves the other member history", async () => {
    const { ledger } = await parseResponse(
      client.api.ledgers.$post(
        { json: { kind: "friend", name: "Bob", currency: "INR", memberIds: [bob] } },
        { headers: as(alice) },
      ),
    );
    const entryBody = {
      ledgerId: ledger.id,
      kind: "expense" as const,
      amount: "200",
      currency: "INR",
      occurredAt: new Date().toISOString(),
      idempotencyKey: key("friend-lifecycle-expense"),
      shares: [
        { userId: alice, paid: "200", owed: "100" },
        { userId: bob, paid: "0", owed: "100" },
      ],
    };
    const created = await client.api.ledgers[":id"].entries.$post(
      { param: { id: ledger.id }, json: entryBody },
      { headers: as(alice) },
    );
    expect(created.status).toBe(201);

    const cleared = await client.api.ledgers[":id"]["clear-chat"].$post(
      { param: { id: ledger.id } },
      { headers: as(alice) },
    );
    expect(cleared.status).toBe(200);
    const aliceEntries = await parseResponse(
      client.api.ledgers[":id"].entries.$get(
        { param: { id: ledger.id }, query: {} },
        { headers: as(alice) },
      ),
    );
    const bobEntries = await parseResponse(
      client.api.ledgers[":id"].entries.$get(
        { param: { id: ledger.id }, query: {} },
        { headers: as(bob) },
      ),
    );
    expect(aliceEntries.entries).toHaveLength(0);
    expect(bobEntries.entries).toHaveLength(1);

    const removed = await client.api.ledgers[":id"].friend.$delete(
      { param: { id: ledger.id } },
      { headers: as(alice) },
    );
    expect(removed.status).toBe(200);
    const denied = await client.api.ledgers[":id"].entries.$get(
      { param: { id: ledger.id }, query: {} },
      { headers: as(alice) },
    );
    expect(denied.status).toBe(404);
    const preserved = await parseResponse(
      client.api.ledgers[":id"].entries.$get(
        { param: { id: ledger.id }, query: {} },
        { headers: as(bob) },
      ),
    );
    expect(preserved.entries).toHaveLength(1);

    const reconnected = await parseResponse(
      client.api.ledgers.$post(
        { json: { kind: "friend", name: "Bob", currency: "INR", memberIds: [bob] } },
        { headers: as(alice) },
      ),
    );
    expect(reconnected.ledger.id).toBe(ledger.id);
    const aliceAfterReconnect = await parseResponse(
      client.api.ledgers[":id"].entries.$get(
        { param: { id: ledger.id }, query: {} },
        { headers: as(alice) },
      ),
    );
    expect(aliceAfterReconnect.entries).toHaveLength(0);
  });

  it("refuses upload URLs for ledgers the caller is not in", async () => {
    const res = await client.api.attachments["upload-url"].$post(
      { json: { ledgerId, fileName: "x.pdf", mime: "application/pdf", size: 10 } },
      { headers: as(eve) },
    );
    expect(res.status).toBe(404);
  });
  it("edits shared expense splits, records a revision and recalculates member shares", async () => {
    const created = await parseResponse(await postEntry(expense(key("edit-shared"))));
    const response = await client.api.ledgers[":id"].entries[":entryId"].$patch(
      {
        param: { id: ledgerId, entryId: created.entry.id },
        json: {
          amount: "1200",
          note: "Train tickets",
          categoryTag: "Travel",
          shares: [
            { userId: alice, paid: "800", owed: "600" },
            { userId: bob, paid: "400", owed: "600" },
          ],
        },
      },
      { headers: as(alice) },
    );
    expect(response.status).toBe(200);
    const updated = await parseResponse(response);
    expect(updated.entry).toMatchObject({
      amount: "1200",
      note: "Train tickets",
      categoryTag: "Travel",
      version: 2,
    });
    expect(updated.entry.shares).toEqual(
      expect.arrayContaining([
        { userId: alice, paid: "800", owed: "600" },
        { userId: bob, paid: "400", owed: "600" },
      ]),
    );
    const history = await parseResponse(
      await client.api.ledgers[":id"].entries[":entryId"].history.$get(
        { param: { id: ledgerId, entryId: created.entry.id } },
        { headers: as(bob) },
      ),
    );
    expect(history.revisions).toHaveLength(1);
    expect(history.revisions[0]).toMatchObject({ version: 1, editedBy: alice });
    expect(history.revisions[0]?.editedByName).toBeTruthy();
  });

  it("soft deletes shared expenses and lets an admin restore them within 30 days", async () => {
    const created = await parseResponse(await postEntry(expense(key("delete-shared"))));
    const deleted = await client.api.ledgers[":id"].entries[":entryId"].$delete(
      { param: { id: ledgerId, entryId: created.entry.id } },
      { headers: as(alice) },
    );
    expect(deleted.status).toBe(200);
    const recent = await parseResponse(
      await client.api.ledgers[":id"]["deleted-expenses"].$get(
        { param: { id: ledgerId } },
        { headers: as(alice) },
      ),
    );
    expect(recent.entries.map((entry) => entry.id)).toContain(created.entry.id);
    const restored = await client.api.ledgers[":id"].entries[":entryId"].restore.$post(
      { param: { id: ledgerId, entryId: created.entry.id } },
      { headers: as(alice) },
    );
    expect(restored.status).toBe(200);
    const page = await parseResponse(
      await client.api.ledgers[":id"].entries.$get(
        { param: { id: ledgerId }, query: {} },
        { headers: as(bob) },
      ),
    );
    expect(page.entries.map((entry) => entry.id)).toContain(created.entry.id);
  });
});
