import type { Entry } from "@/shared/api";
import { describe, expect, it } from "vitest";
import { buildThreadRows } from "./thread-rows";

const entry = (id: string, at: string, createdBy = "a"): Entry => ({
  id,
  seq: id,
  ledgerId: "l",
  kind: "note",
  amount: 0n,
  currency: "INR",
  occurredAt: new Date(at).toISOString(),
  note: id,
  categoryTag: null,
  createdBy,
  createdAt: new Date(at).toISOString(),
  version: 1,
  shares: [],
  attachments: [],
});

describe("buildThreadRows", () => {
  it("adds one divider per day and starts a new run on a new author or a long gap", () => {
    const rows = buildThreadRows([
      entry("1", "2026-12-01T10:00:00"),
      entry("2", "2026-12-01T10:05:00"),
      entry("3", "2026-12-01T10:06:00", "b"),
      entry("4", "2026-12-01T13:00:00", "b"),
      entry("5", "2026-12-02T09:00:00", "b"),
    ]);
    expect(
      rows.map((r) => (r.type === "date" ? "D" : `${r.id}${r.firstOfRun ? "*" : ""}`)),
    ).toEqual(["D", "1*", "2", "3*", "4*", "D", "5*"]);
  });
});
