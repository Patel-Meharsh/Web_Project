import { createEntryInput, money } from "@cashflow/shared";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buildMultiPayerShares,
  buildShares,
  computeSplit,
  type SplitParticipant,
} from "./split-logic";

const people = (ids: string[], patch: Partial<SplitParticipant> = {}): SplitParticipant[] =>
  ids.map((userId) => ({ userId, included: true, exact: "", shares: 1, percent: 0, ...patch }));

const validEntry = (amount: bigint, shares: ReturnType<typeof buildShares>) =>
  createEntryInput.safeParse({
    ledgerId: "l1",
    kind: "expense",
    amount: amount.toString(),
    currency: "INR",
    occurredAt: new Date(0).toISOString(),
    idempotencyKey: "test-key-123",
    shares,
  }).success;

describe("computeSplit — equal", () => {
  it("₹100 three ways puts the extra paisa on the first person", () => {
    const result = computeSplit(10000n, "equal", people(["a", "b", "c"]), "INR");
    expect(result.problem).toBeNull();
    expect([...result.owed.values()]).toEqual([3334n, 3333n, 3333n]);
  });

  it("skips people who are not included", () => {
    const list = people(["a", "b", "c"]);
    list[1]!.included = false;
    const result = computeSplit(1000n, "equal", list, "INR");
    expect([...result.owed.keys()]).toEqual(["a", "c"]);
  });

  it("flags a missing amount and an empty group", () => {
    expect(computeSplit(null, "equal", people(["a"]), "INR").problem).toBe("no-amount");
    expect(computeSplit(0n, "equal", people(["a"]), "INR").problem).toBe("no-amount");
    expect(computeSplit(500n, "equal", people(["a"], { included: false }), "INR").problem).toBe(
      "no-participants",
    );
  });
});

describe("computeSplit — shares", () => {
  it("splits by weight and ignores zero-share members", () => {
    const list = people(["a", "b", "c"]);
    list[0]!.shares = 2;
    list[2]!.shares = 0;
    const result = computeSplit(900n, "shares", list, "INR");
    expect(Object.fromEntries(result.owed)).toEqual({ a: 600n, b: 300n });
  });
});

describe("computeSplit — percent", () => {
  it("requires exactly 100 percent and allocates remainder by largest remainder", () => {
    const list = people(["a", "b", "c"]);
    list[0]!.percent = 34;
    list[1]!.percent = 33;
    list[2]!.percent = 33;
    const result = computeSplit(100n, "percent", list, "INR");
    expect(result.problem).toBeNull();
    expect([...result.owed.values()]).toEqual([34n, 33n, 33n]);
    list[2]!.percent = 32;
    expect(computeSplit(100n, "percent", list, "INR").problem).toBe("percent-mismatch");
  });
});

describe("computeSplit — exact", () => {
  it("reports what is left to assign", () => {
    const list = people(["a", "b"]);
    list[0]!.exact = "40";
    list[1]!.exact = "50.50";
    const result = computeSplit(10000n, "exact", list, "INR");
    expect(result.problem).toBe("exact-mismatch");
    expect(result.remaining).toBe(950n);
  });

  it("is valid only when amounts add up exactly", () => {
    const list = people(["a", "b"]);
    list[0]!.exact = "60";
    list[1]!.exact = "40";
    const result = computeSplit(10000n, "exact", list, "INR");
    expect(result.problem).toBeNull();
    expect(result.remaining).toBe(0n);
  });

  it("rejects malformed amounts", () => {
    const list = people(["a"]);
    list[0]!.exact = "12.345";
    expect(computeSplit(1000n, "exact", list, "INR").problem).toBe("invalid-exact");
  });
});

describe("buildShares", () => {
  it("adds a payer who owes nothing", () => {
    const shares = buildShares("p", 300n, new Map([["a", 300n]]));
    expect(shares).toEqual([
      { userId: "p", paid: "300", owed: "0" },
      { userId: "a", paid: "0", owed: "300" },
    ]);
  });

  it("supports multiple payers while preserving the total paid and owed", () => {
    const shares = buildMultiPayerShares(
      new Map([
        ["a", 600n],
        ["b", 400n],
      ]),
      new Map([
        ["a", 500n],
        ["b", 300n],
        ["c", 200n],
      ]),
    );
    expect(shares).toEqual([
      { userId: "a", paid: "600", owed: "500" },
      { userId: "b", paid: "400", owed: "300" },
      { userId: "c", paid: "0", owed: "200" },
    ]);
  });

  it("always produces shares the API accepts (paid and owed both sum to the amount)", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    fc.assert(
      fc.property(
        fc.bigInt({ min: 1n, max: 10n ** 12n }),
        fc.constantFrom("equal" as const, "shares" as const),
        fc.array(
          fc.record({
            included: fc.boolean(),
            shares: fc.integer({ min: 0, max: 20 }),
            percent: fc.integer({ min: 0, max: 100 }),
          }),
          {
            minLength: ids.length,
            maxLength: ids.length,
          },
        ),
        fc.constantFrom(...ids),
        (amount, mode, flags, payer) => {
          const list = ids.map((userId, i) => ({ userId, exact: "", ...flags[i]! }));
          const result = computeSplit(amount, mode, list, "INR");
          fc.pre(result.problem === null);
          expect(money.sum([...result.owed.values()])).toBe(amount);
          expect(validEntry(amount, buildShares(payer, amount, result.owed))).toBe(true);
        },
      ),
    );
  });
});
