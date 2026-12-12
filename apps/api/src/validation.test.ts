import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";
import { as, offlineDb, testApp } from "./test/fakes";

const { app } = testApp(offlineDb());
const ledgerId = "0b6f1f4e-8a4c-4c1e-9f3a-2d7e5b9c1a00";

const post = (path: string, body: unknown, user = "alice") =>
  app.request(path, { method: "POST", headers: as(user), body: JSON.stringify(body) });

const expense = (overrides: Record<string, unknown> = {}) => ({
  ledgerId,
  kind: "expense",
  amount: "1000",
  currency: "INR",
  occurredAt: "2026-12-08T10:00:00.000Z",
  idempotencyKey: "key-00000001",
  shares: [
    { userId: "alice", paid: "1000", owed: "500" },
    { userId: "bob", paid: "0", owed: "500" },
  ],
  ...overrides,
});

describe("routing and auth", () => {
  it("serves health without a session", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it.each([
    ["GET", "/api/ledgers"],
    ["POST", "/api/ledgers"],
    ["GET", `/api/ledgers/${ledgerId}/entries`],
    ["POST", "/api/attachments/upload-url"],
    ["GET", `/api/ledgers/${ledgerId}`],
    ["GET", "/api/activity"],
    ["POST", "/api/contacts/match"],
    ["GET", "/api/recurring"],
    ["POST", "/api/recurring"],
    ["GET", `/api/attachments/${ledgerId}/file`],
  ])("rejects %s %s without a session", async (method, path) => {
    const res = await app.request(path, { method });
    expect(res.status).toBe(401);
  });
});

describe("POST /api/ledgers validation", () => {
  it("rejects a missing name", async () => {
    const res = await post("/api/ledgers", { kind: "group", currency: "INR" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_input" });
  });

  it("rejects a lowercase currency", async () => {
    const res = await post("/api/ledgers", { kind: "group", name: "Goa", currency: "inr" });
    expect(res.status).toBe(400);
  });

  it("rejects members on a personal category", async () => {
    const res = await post("/api/ledgers", {
      kind: "category",
      name: "Food",
      currency: "INR",
      memberIds: ["bob"],
    });
    expect(res.status).toBe(400);
  });

  it("requires exactly one other member for a friend ledger", async () => {
    const res = await post("/api/ledgers", {
      kind: "friend",
      name: "Bob",
      currency: "INR",
      memberIds: ["alice"],
    });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ledgers/:id/entries validation", () => {
  const path = `/api/ledgers/${ledgerId}/entries`;

  it("rejects a non-uuid ledger id", async () => {
    const res = await post("/api/ledgers/nope/entries", expense());
    expect(res.status).toBe(400);
  });

  it("rejects shares that do not add up to the amount", async () => {
    const res = await post(
      path,
      expense({
        shares: [
          { userId: "alice", paid: "1000", owed: "400" },
          { userId: "bob", paid: "0", owed: "500" },
        ],
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_input" });
  });

  it("rejects amounts that are not integer minor-unit strings", async () => {
    expect((await post(path, expense({ amount: 10 }))).status).toBe(400);
    expect((await post(path, expense({ amount: "10.50" }))).status).toBe(400);
  });

  it("rejects a body ledgerId that differs from the URL", async () => {
    const res = await post(path, expense({ ledgerId: "6a1d3c58-1f0e-4b7a-8c2d-9e4f5a6b7c8d" }));
    expect(res.status).toBe(400);
  });

  it("rejects client-written system entries", async () => {
    const res = await post(path, expense({ kind: "system", shares: [] }));
    expect(res.status).toBe(400);
  });

  it("rejects shares on an inflow", async () => {
    const res = await post(path, expense({ kind: "inflow" }));
    expect(res.status).toBe(400);
  });

  it("rejects a member listed twice in shares", async () => {
    const res = await post(
      path,
      expense({
        shares: [
          { userId: "alice", paid: "1000", owed: "500" },
          { userId: "alice", paid: "0", owed: "500" },
        ],
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects a zero-amount expense", async () => {
    const res = await post(path, expense({ amount: "0", shares: [] }));
    expect(res.status).toBe(400);
  });

  it("rejects a short idempotency key", async () => {
    const res = await post(path, expense({ idempotencyKey: "short" }));
    expect(res.status).toBe(400);
  });

  it("rejects non-uuid attachment ids", async () => {
    const res = await post(path, expense({ attachmentIds: ["x"] }));
    expect(res.status).toBe(400);
  });

  it("rejects more than five attachments on an entry", async () => {
    const ids = Array.from({ length: 6 }, () => crypto.randomUUID());
    const res = await post(path, expense({ attachmentIds: ids }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_input" });
  });
});

describe("other inputs", () => {
  it("caps the entries page size", async () => {
    const res = await app.request(`/api/ledgers/${ledgerId}/entries?limit=500`, {
      headers: as("alice"),
    });
    expect(res.status).toBe(400);
  });

  it("rejects a malformed cursor", async () => {
    const res = await app.request(`/api/ledgers/${ledgerId}/entries?before=abc`, {
      headers: as("alice"),
    });
    expect(res.status).toBe(400);
  });

  it("rejects an attachment mime type outside the bucket allow-list", async () => {
    const res = await post("/api/attachments/upload-url", {
      ledgerId,
      fileName: "a.exe",
      mime: "application/x-msdownload",
      size: 10,
    });
    expect(res.status).toBe(400);
  });

  it("rejects contact matching without selected phone numbers", async () => {
    const res = await post("/api/contacts/match", { phones: [] });
    expect(res.status).toBe(400);
  });

  it("rejects contact match values that are not phone numbers", async () => {
    const res = await post("/api/contacts/match", { phones: ["123"] });
    expect(res.status).toBe(400);
  });

  it("rejects attachments larger than 10 MB", async () => {
    const res = await post("/api/attachments/upload-url", {
      ledgerId,
      fileName: "large.pdf",
      mime: "application/pdf",
      size: 10 * 1024 * 1024 + 1,
    });
    expect(res.status).toBe(400);
  });
});

describe("loadEnv", () => {
  const base = {
    DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    BETTER_AUTH_SECRET: "s".repeat(32),
    BETTER_AUTH_URL: "http://localhost:8787",
    WEB_ORIGIN: "http://localhost:5173",
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "service",
  };

  it("applies defaults and treats empty optional values as unset", () => {
    const env = loadEnv({ ...base, GOOGLE_CLIENT_ID: "" });
    expect(env.PORT).toBe(8787);
    expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
  });

  it("rejects a short auth secret", () => {
    expect(() => loadEnv({ ...base, BETTER_AUTH_SECRET: "short" })).toThrow(/BETTER_AUTH_SECRET/);
  });
});
