import { money } from "@cashflow/shared";
import { describe, expect, it } from "vitest";
import { ApiError } from "../client";
import { createMockApi } from "./index";

const api = (signedIn = true) => createMockApi({ latencyMs: 0, signedIn });

const expense = (
  ledgerId: string,
  key: string,
  shares: { userId: string; paid: string; owed: string }[],
) => ({
  ledgerId,
  kind: "expense" as const,
  amount: "90000",
  currency: "INR",
  occurredAt: new Date().toISOString(),
  note: "Dinner",
  idempotencyKey: key,
  shares,
});

describe("mock api — auth", () => {
  it("rejects data calls without a session, then signs in with any 6-digit code", async () => {
    const client = api(false);
    expect(await client.auth.getSession()).toBeNull();
    await expect(client.ledgers.list()).rejects.toBeInstanceOf(ApiError);
    await client.auth.sendOtp("+919876543210");
    await expect(client.auth.verifyOtp("+919876543210", "000000")).rejects.toThrow();
    const session = await client.auth.verifyOtp("+919876543210", "123456");
    expect(session.user.id).toBe("u_me");
    expect((await client.ledgers.list()).length).toBeGreaterThan(5);
  });

  it("completes first-run profile setup after phone sign-in", async () => {
    const client = api(false);
    await client.auth.sendOtp("+919876543210");
    await client.auth.verifyOtp("+919876543210", "123456");
    expect((await client.profile.get()).onboardingComplete).toBe(false);
    const profile = await client.profile.update({
      name: "Test User",
      defaultCurrency: "INR",
      consentAccepted: true,
    });
    expect(profile.onboardingComplete).toBe(true);
    expect(profile.name).toBe("Test User");
  });

  it("validates phone numbers before sending a code", async () => {
    await expect(api().auth.sendOtp("12345")).rejects.toThrow("Invalid phone number");
  });
});

describe("mock api — seed", () => {
  it("lists ledgers most-recent first with previews, unread counts and balances", async () => {
    const ledgers = await api().ledgers.list();
    const times = ledgers.map((l) => l.lastEntry?.occurredAt ?? "");
    expect(times).toEqual([...times].sort().reverse());
    expect(ledgers.some((l) => l.name.length > 60)).toBe(true);
    expect(ledgers.some((l) => l.unreadCount > 99)).toBe(true);
    expect(ledgers.some((l) => l.lastEntry === null)).toBe(true);
  });

  it("keeps every seeded expense balanced and every ledger's balances summing to zero", async () => {
    const client = api();
    for (const ledger of await client.ledgers.list()) {
      const { balances } = await client.ledgers.balances(ledger.id);
      expect(money.sum(balances.map((b) => b.balance))).toBe(0n);
    }
    const { entries } = await client.entries.list("l_goa", { limit: 1000 });
    for (const entry of entries.filter((e) => e.kind === "expense" || e.kind === "settlement")) {
      expect(money.sum(entry.shares.map((s) => s.paid))).toBe(entry.amount);
      expect(money.sum(entry.shares.map((s) => s.owed))).toBe(entry.amount);
    }
  });
});

describe("mock api — entries", () => {
  it("pages backwards through a long thread with a cursor", async () => {
    const client = api();
    const first = await client.entries.list("l_goa", { limit: 100 });
    expect(first.entries).toHaveLength(100);
    expect(first.nextCursor).not.toBeNull();
    const second = await client.entries.list("l_goa", { before: first.nextCursor, limit: 100 });
    expect(second.entries[0]!.occurredAt <= first.entries.at(-1)!.occurredAt).toBe(true);
    expect(new Set([...first.entries, ...second.entries].map((e) => e.id)).size).toBe(200);
  });

  it("creates an expense, updates balances and dedupes retries by idempotency key", async () => {
    const client = api();
    const before = await client.ledgers.balances("l_flat");
    const shares = [
      { userId: "u_me", paid: "90000", owed: "30000" },
      { userId: "u_priya", paid: "0", owed: "30000" },
      { userId: "u_meera", paid: "0", owed: "30000" },
    ];
    const created = await client.entries.create(expense("l_flat", "retry-key-0001", shares));
    const again = await client.entries.create(expense("l_flat", "retry-key-0001", shares));
    expect(again.id).toBe(created.id);

    const after = await client.ledgers.balances("l_flat");
    const mine = (b: typeof after) => b.balances.find((x) => x.userId === "u_me")!.balance;
    expect(mine(after) - mine(before)).toBe(60000n);

    const ledger = (await client.ledgers.list()).find((l) => l.id === "l_flat");
    expect(ledger?.lastEntry?.id).toBe(created.id);
    const { entries } = await client.entries.list("l_flat");
    expect(entries.filter((e) => e.id === created.id)).toHaveLength(1);
  });

  it("rejects an expense whose shares do not add up", async () => {
    const bad = [
      { userId: "u_me", paid: "90000", owed: "30000" },
      { userId: "u_priya", paid: "0", owed: "30000" },
    ];
    await expect(api().entries.create(expense("l_flat", "bad-key-0001", bad))).rejects.toThrow();
  });

  it("settle-up suggestions clear every balance", async () => {
    const { balances, transfers } = await api().ledgers.balances("l_goa");
    const net = new Map(balances.map((b) => [b.userId, b.balance]));
    for (const t of transfers) {
      net.set(t.from, net.get(t.from)! + t.amount);
      net.set(t.to, net.get(t.to)! - t.amount);
    }
    expect([...net.values()].every((v) => v === 0n)).toBe(true);
  });

  it("marks a ledger read", async () => {
    const client = api();
    await client.ledgers.markRead("l_goa");
    const ledgers = await client.ledgers.list();
    expect(ledgers.find((l) => l.id === "l_goa")?.unreadCount).toBe(0);
  });
});

describe("mock api — activity", () => {
  it("pages entries across ledgers newest first", async () => {
    const client = api();
    const first = await client.activity.list({ limit: 20 });
    expect(first.items).toHaveLength(20);
    const second = await client.activity.list({ before: first.nextCursor, limit: 20 });
    const seqs = [...first.items, ...second.items].map((i) => Number(i.entry.seq));
    expect(seqs).toEqual([...seqs].sort((a, b) => b - a));
    expect(new Set(seqs).size).toBe(40);
  });
});
