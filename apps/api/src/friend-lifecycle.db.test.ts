import type { CreateEntryInput } from "@cashflow/shared";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createDb, createPool } from "./db";
import { as, testApp } from "./test/fakes";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("friend lifecycle against Postgres", () => {
  const pool = createPool(url ?? "");
  const db = createDb(pool);
  const { app } = testApp(db);
  const run = crypto.randomUUID().slice(0, 8);
  const alice = "friend-alice-" + run;
  const bob = "friend-bob-" + run;
  const charlie = "friend-charlie-" + run;
  const dave = "friend-dave-" + run;
  let ledgerId = "";

  const request = (path: string, method: string, user: string) =>
    app.request(path, { method, headers: as(user) });

  beforeAll(async () => {
    await db
      .insertInto("user")
      .values(
        [alice, bob, charlie, dave].map((id) => ({
          id,
          name: id,
          email: id + "@test.invalid",
          emailVerified: false,
          phoneNumber: id === bob ? "+919800000002" : null,
          updatedAt: new Date(),
        })),
      )
      .execute();
    await db
      .insertInto("profiles")
      .values(
        [alice, bob, charlie, dave].map((id) => ({
          id,
          name: id === alice ? "Meharsh" : id === bob ? "Meet" : id,
        })),
      )
      .execute();

    const response = await app.request("/api/ledgers", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({
        kind: "friend",
        name: "Bob",
        currency: "INR",
        memberIds: [bob],
      }),
    });
    const result = (await response.json()) as { ledger: { id: string } };
    ledgerId = result.ledger.id;

    const entry: CreateEntryInput = {
      ledgerId,
      kind: "expense",
      amount: "1000",
      currency: "INR",
      occurredAt: new Date().toISOString(),
      idempotencyKey: run + "-friend-expense",
      shares: [
        { userId: alice, paid: "1000", owed: "500" },
        { userId: bob, paid: "0", owed: "500" },
      ],
    };
    const created = await app.request("/api/ledgers/" + ledgerId + "/entries", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify(entry),
    });
    expect(created.status).toBe(201);
  });

  afterAll(async () => {
    await db.deleteFrom("ledgers").where("owner_id", "in", [alice, bob, charlie, dave]).execute();
    const placeholders = await db
      .selectFrom("profiles")
      .select("id")
      .where("phone", "in", ["9800000099", "9800000077", "9800000066"])
      .where("is_placeholder", "=", true)
      .execute();
    await db
      .deleteFrom("user")
      .where("id", "in", [alice, bob, charlie, dave, ...placeholders.map((row) => row.id)])
      .execute();
    await db.destroy();
  });

  it("shows the other participant as the friend ledger name for each account", async () => {
    const aliceDetail = await app.request("/api/ledgers/" + ledgerId, { headers: as(alice) });
    const bobDetail = await app.request("/api/ledgers/" + ledgerId, { headers: as(bob) });
    expect(((await aliceDetail.json()) as { ledger: { name: string } }).ledger.name).toBe("Meet");
    expect(((await bobDetail.json()) as { ledger: { name: string } }).ledger.name).toBe("Meharsh");

    const aliceList = await app.request("/api/ledgers", { headers: as(alice) });
    const bobList = await app.request("/api/ledgers", { headers: as(bob) });
    const aliceLedgers = (await aliceList.json()) as {
      ledgers: Array<{ id: string; name: string }>;
    };
    const bobLedgers = (await bobList.json()) as {
      ledgers: Array<{ id: string; name: string }>;
    };
    expect(aliceLedgers.ledgers.find((item) => item.id === ledgerId)?.name).toBe("Meet");
    expect(bobLedgers.ledgers.find((item) => item.id === ledgerId)?.name).toBe("Meharsh");
  });

  it("matches a selected Indian contact using its local phone format", async () => {
    const response = await app.request("/api/contacts/match", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ phones: ["9800000002"] }),
    });
    expect(response.status).toBe(200);
    const result = (await response.json()) as {
      people: Array<{
        id: string;
        name: string;
        avatarUrl: string | null;
        phone: string | null;
        isContact: boolean;
      }>;
    };
    expect(result.people).toContainEqual({
      id: bob,
      name: bob,
      avatarUrl: null,
      phone: "+919800000002",
      isContact: true,
    });
  });

  it("keeps an unshared placeholder pending and links it when the person signs up", async () => {
    const created = await app.request("/api/invites/friend", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ name: "Meet", phone: "+919800000099", currency: "INR" }),
    });
    expect(created.status).toBe(201);
    const invite = (await created.json()) as { ledgerId: string; code: string };
    const revoked = await app.request("/api/invites/ledgers/" + invite.ledgerId, {
      method: "DELETE",
      headers: as(alice),
    });
    expect(revoked.status).toBe(200);
    expect((await app.request("/api/invites/" + invite.code, { headers: as(alice) })).status).toBe(
      404,
    );

    const freshInviteResponse = await app.request("/api/invites/ledgers/" + invite.ledgerId, {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ phone: "+919800000099", name: "Meet" }),
    });
    expect(freshInviteResponse.status).toBe(201);
    const freshInvite = (await freshInviteResponse.json()) as { code: string };
    const pendingList = await app.request("/api/ledgers", { headers: as(alice) });
    const pendingBody = (await pendingList.json()) as {
      ledgers: Array<{ id: string; pendingInvite: boolean }>;
    };
    expect(pendingBody.ledgers.find((ledger) => ledger.id === invite.ledgerId)?.pendingInvite).toBe(
      true,
    );

    await db
      .updateTable("user")
      .set({ phoneNumber: "+919800000099" })
      .where("id", "=", charlie)
      .execute();
    const onboarded = await app.request("/api/profile", {
      method: "PATCH",
      headers: as(charlie),
      body: JSON.stringify({ name: "Meet", defaultCurrency: "INR", consentAccepted: true }),
    });
    expect(onboarded.status).toBe(200);

    const member = await db
      .selectFrom("ledger_members")
      .select(["profile_id", "invite_pending", "archived_at"])
      .where("ledger_id", "=", invite.ledgerId)
      .where("profile_id", "=", charlie)
      .executeTakeFirst();
    expect(member).toMatchObject({ profile_id: charlie, invite_pending: false, archived_at: null });
    const remainingPlaceholders = await db
      .selectFrom("profiles")
      .select("id")
      .where("phone", "=", "9800000099")
      .where("is_placeholder", "=", true)
      .execute();
    expect(remainingPlaceholders).toHaveLength(0);
    expect(
      (await app.request("/api/ledgers/" + invite.ledgerId, { headers: as(charlie) })).status,
    ).toBe(200);
    const refreshedList = await app.request("/api/ledgers", { headers: as(alice) });
    const refreshedBody = (await refreshedList.json()) as {
      ledgers: Array<{ id: string; pendingInvite: boolean }>;
    };
    expect(
      refreshedBody.ledgers.find((ledger) => ledger.id === invite.ledgerId)?.pendingInvite,
    ).toBe(false);
    expect(
      (await app.request("/api/invites/" + freshInvite.code, { headers: as(charlie) })).status,
    ).toBe(200);
    await db
      .updateTable("invites")
      .set({ expires_at: new Date(Date.now() - 1000) })
      .where("code", "=", freshInvite.code)
      .execute();
    expect(
      (await app.request("/api/invites/" + freshInvite.code, { headers: as(charlie) })).status,
    ).toBe(404);
    expect(
      (
        await app.request("/api/invites/" + freshInvite.code + "/accept", {
          method: "POST",
          headers: as(charlie),
        })
      ).status,
    ).toBe(404);
  });

  it("adds a pending placeholder to a group and allows expenses to be assigned to them", async () => {
    const groupResponse = await app.request("/api/ledgers", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ kind: "group", name: "Trip", currency: "INR", memberIds: [bob] }),
    });
    expect(groupResponse.status).toBe(201);
    const group = (await groupResponse.json()) as { ledger: { id: string } };
    const duplicate = await app.request("/api/invites/ledgers/" + group.ledger.id, {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ phone: "+919800000002", name: "Bob" }),
    });
    expect(duplicate.status).toBe(409);
    const inviteResponse = await app.request("/api/invites/ledgers/" + group.ledger.id, {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ phone: "+919800000066", name: "Eve" }),
    });
    expect(inviteResponse.status).toBe(201);
    const groupInvite = (await inviteResponse.json()) as { code: string };
    const unauthorizedRevoke = await request(
      "/api/invites/ledgers/" + group.ledger.id,
      "DELETE",
      charlie,
    );
    expect(unauthorizedRevoke.status).toBe(404);
    expect(
      (await app.request("/api/invites/" + groupInvite.code, { headers: as(alice) })).status,
    ).toBe(200);
    const detailResponse = await app.request("/api/ledgers/" + group.ledger.id, {
      headers: as(alice),
    });
    const detail = (await detailResponse.json()) as {
      ledger: { members: Array<{ id: string; isPlaceholder: boolean; invitePending: boolean }> };
    };
    const placeholder = detail.ledger.members.find((member) => member.isPlaceholder);
    expect(placeholder).toMatchObject({ isPlaceholder: true, invitePending: true });
    const entry: CreateEntryInput = {
      ledgerId: group.ledger.id,
      kind: "expense",
      amount: "1000",
      currency: "INR",
      occurredAt: new Date().toISOString(),
      idempotencyKey: run + "-placeholder-group",
      shares: [
        { userId: alice, paid: "1000", owed: "333" },
        { userId: bob, paid: "0", owed: "333" },
        { userId: placeholder!.id, paid: "0", owed: "334" },
      ],
    };
    const expense = await app.request("/api/ledgers/" + group.ledger.id + "/entries", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify(entry),
    });
    expect(expense.status).toBe(201);
    const placeholderShare = await db
      .selectFrom("entry_shares")
      .select("profile_id")
      .where("profile_id", "=", placeholder!.id)
      .executeTakeFirst();
    expect(placeholderShare?.profile_id).toBe(placeholder!.id);
  });

  it("links a placeholder when the invitee accepts the shared link", async () => {
    const created = await app.request("/api/invites/friend", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ name: "Drew", phone: "+919800000077", currency: "INR" }),
    });
    expect(created.status).toBe(201);
    const invite = (await created.json()) as { ledgerId: string; code: string };
    await db
      .updateTable("user")
      .set({ phoneNumber: "+919800000077" })
      .where("id", "=", dave)
      .execute();

    const accepted = await app.request("/api/invites/" + invite.code + "/accept", {
      method: "POST",
      headers: as(dave),
    });
    expect(accepted.status).toBe(200);
    expect(
      (await app.request("/api/ledgers/" + invite.ledgerId, { headers: as(dave) })).status,
    ).toBe(200);
    expect((await app.request("/api/invites/" + invite.code, { headers: as(dave) })).status).toBe(
      404,
    );
    const member = await db
      .selectFrom("ledger_members")
      .select(["profile_id", "invite_pending", "archived_at"])
      .where("ledger_id", "=", invite.ledgerId)
      .where("profile_id", "=", dave)
      .executeTakeFirst();
    expect(member).toMatchObject({ profile_id: dave, invite_pending: false, archived_at: null });
  });

  it("reuses one friend ledger for the same pair", async () => {
    const response = await app.request("/api/ledgers", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({
        kind: "friend",
        name: "Bob again",
        currency: "INR",
        memberIds: [bob],
      }),
    });
    expect(response.status).toBe(201);
    const result = (await response.json()) as { ledger: { id: string } };
    expect(result.ledger.id).toBe(ledgerId);
  });

  it("clears the conversation only for the caller without changing balances", async () => {
    const before = await request("/api/ledgers/" + ledgerId + "/balances", "GET", alice);
    const beforeBalances = await before.json();
    const clear = await request("/api/ledgers/" + ledgerId + "/clear-chat", "POST", alice);
    expect(clear.status).toBe(200);

    const aliceEntries = await request("/api/ledgers/" + ledgerId + "/entries", "GET", alice);
    const bobEntries = await request("/api/ledgers/" + ledgerId + "/entries", "GET", bob);
    expect(((await aliceEntries.json()) as { entries: unknown[] }).entries).toHaveLength(0);
    expect(((await bobEntries.json()) as { entries: unknown[] }).entries).toHaveLength(1);

    const after = await request("/api/ledgers/" + ledgerId + "/balances", "GET", alice);
    expect(await after.json()).toEqual(beforeBalances);
  });

  it("removes only the caller membership and preserves shared history", async () => {
    const response = await request("/api/ledgers/" + ledgerId + "/friend", "DELETE", alice);
    expect(response.status).toBe(200);

    const memberships = await db
      .selectFrom("ledger_members")
      .select(["profile_id", "archived_at"])
      .where("ledger_id", "=", ledgerId)
      .execute();
    expect(memberships.find((member) => member.profile_id === alice)?.archived_at).not.toBeNull();
    expect(memberships.find((member) => member.profile_id === bob)?.archived_at).toBeNull();

    const entries = await db
      .selectFrom("entries")
      .select("id")
      .where("ledger_id", "=", ledgerId)
      .where("deleted_at", "is", null)
      .execute();
    expect(entries).toHaveLength(1);

    expect((await request("/api/ledgers/" + ledgerId, "GET", alice)).status).toBe(404);
    expect((await request("/api/ledgers/" + ledgerId, "GET", bob)).status).toBe(200);

    const bobRemoved = await request("/api/ledgers/" + ledgerId + "/friend", "DELETE", bob);
    expect(bobRemoved.status).toBe(200);
    const reopened = await app.request("/api/ledgers", {
      method: "POST",
      headers: as(alice),
      body: JSON.stringify({ kind: "friend", name: "Bob", currency: "INR", memberIds: [bob] }),
    });
    expect(reopened.status).toBe(201);
    const reopenedBody = (await reopened.json()) as { ledger: { id: string } };
    expect(reopenedBody.ledger.id).toBe(ledgerId);
    expect((await request("/api/ledgers/" + ledgerId, "GET", bob)).status).toBe(404);
    const aliceList = await app.request("/api/ledgers", { headers: as(alice) });
    const aliceLedgers = (await aliceList.json()) as {
      ledgers: Array<{ id: string; pendingInvite: boolean }>;
    };
    expect(aliceLedgers.ledgers.find((ledger) => ledger.id === ledgerId)?.pendingInvite).toBe(true);
  });
});
