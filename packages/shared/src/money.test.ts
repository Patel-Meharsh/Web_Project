import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  abs,
  format,
  parse,
  simplifyDebts,
  splitByWeights,
  splitEqual,
  sum,
  toNumber,
} from "./money";

const amount = fc.bigInt({ min: 0n, max: 10n ** 12n });

describe("splitEqual", () => {
  it("parts add up to the total and differ by at most one", () => {
    fc.assert(
      fc.property(amount, fc.integer({ min: 1, max: 50 }), (total, count) => {
        const parts = splitEqual(total, count);
        expect(sum(parts)).toBe(total);
        const max = parts.reduce((a, b) => (a > b ? a : b));
        const min = parts.reduce((a, b) => (a < b ? a : b));
        expect(max - min <= 1n).toBe(true);
      }),
    );
  });

  it("100.00 three ways", () => {
    expect(splitEqual(10000n, 3)).toEqual([3334n, 3333n, 3333n]);
  });
});

describe("splitByWeights", () => {
  it("parts add up to the total", () => {
    fc.assert(
      fc.property(
        amount,
        fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 20 }),
        (total, weights) => {
          fc.pre(weights.some((w) => w > 0));
          expect(sum(splitByWeights(total, weights))).toBe(total);
        },
      ),
    );
  });
});

describe("simplifyDebts", () => {
  it("settles every balance with at most n - 1 transfers", () => {
    fc.assert(
      fc.property(
        fc.array(fc.bigInt({ min: -(10n ** 9n), max: 10n ** 9n }), { minLength: 1, maxLength: 12 }),
        (raw) => {
          const balances = new Map<string, bigint>(raw.map((b, i) => [`u${i}`, b]));
          balances.set("last", -sum(raw));
          const transfers = simplifyDebts(balances);
          const after = new Map(balances);
          for (const t of transfers) {
            expect(t.amount > 0n).toBe(true);
            after.set(t.from, after.get(t.from)! + t.amount);
            after.set(t.to, after.get(t.to)! - t.amount);
          }
          expect([...after.values()].every((b) => b === 0n)).toBe(true);
          expect(transfers.length).toBeLessThanOrEqual(Math.max(balances.size - 1, 0));
        },
      ),
    );
  });
});

describe("parse / format", () => {
  it("round-trips rupees", () => {
    expect(parse("1,234.5", "INR")).toBe(123450n);
    expect(parse("12.345", "INR")).toBeNull();
    expect(parse("abc", "INR")).toBeNull();
    expect(format(123450n, "INR")).toBe("₹1,234.50");
  });

  it("handles zero-decimal currencies", () => {
    expect(parse("500", "JPY")).toBe(500n);
  });
});

describe("toNumber / abs", () => {
  it("converts minor units using the currency's fraction digits", () => {
    expect(toNumber(123450n, "INR")).toBe(1234.5);
    expect(toNumber(-5n, "INR")).toBe(-0.05);
    expect(toNumber(500n, "JPY")).toBe(500);
    expect(toNumber(1234n, "BHD")).toBe(1.234);
  });

  it("drops the sign", () => {
    expect(abs(-42n)).toBe(42n);
    expect(abs(42n)).toBe(42n);
  });
});
