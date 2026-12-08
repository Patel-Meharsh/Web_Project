/**
 * All amounts are integer minor units (paise, cents) stored as bigint.
 * Nothing outside this module does arithmetic on amounts.
 */

export type Minor = bigint;

export function sum(amounts: readonly Minor[]): Minor {
  return amounts.reduce((acc, a) => acc + a, 0n);
}

/**
 * Split `total` into `count` parts that differ by at most one minor unit.
 * The first `total % count` parts receive the extra unit, so the parts always add up to `total`.
 */
export function splitEqual(total: Minor, count: number): Minor[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError("count must be a positive integer");
  }
  const n = BigInt(count);
  const base = total / n;
  const remainder = total % n;
  return Array.from({ length: count }, (_, i) => (BigInt(i) < remainder ? base + 1n : base));
}

/**
 * Split `total` by integer weights (shares or basis points), largest-remainder method.
 * Parts always add up to `total`.
 */
export function splitByWeights(total: Minor, weights: readonly number[]): Minor[] {
  if (weights.length === 0 || weights.some((w) => !Number.isInteger(w) || w < 0)) {
    throw new RangeError("weights must be non-negative integers");
  }
  const big = weights.map(BigInt);
  const weightSum = sum(big);
  if (weightSum === 0n) {
    throw new RangeError("weights must not all be zero");
  }
  const parts = big.map((w) => (total * w) / weightSum);
  let leftover = total - sum(parts);
  const order = big
    .map((w, i) => ({ i, rem: (total * w) % weightSum }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  for (const { i } of order) {
    if (leftover === 0n) break;
    parts[i] = parts[i]! + 1n;
    leftover -= 1n;
  }
  return parts;
}

export type Transfer = { from: string; to: string; amount: Minor };

/**
 * Suggest settle-up transfers from net balances (positive = is owed, negative = owes).
 * Greedy: repeatedly match the largest debtor with the largest creditor.
 * Produces at most n - 1 transfers.
 */
export function simplifyDebts(balances: ReadonlyMap<string, Minor>): Transfer[] {
  if (sum([...balances.values()]) !== 0n) {
    throw new RangeError("balances must sum to zero");
  }
  const creditors = [...balances].filter(([, b]) => b > 0n).map(([id, b]) => ({ id, b }));
  const debtors = [...balances].filter(([, b]) => b < 0n).map(([id, b]) => ({ id, b: -b }));
  const transfers: Transfer[] = [];
  const byAmount = (a: { id: string; b: Minor }, b: { id: string; b: Minor }) =>
    a.b === b.b ? a.id.localeCompare(b.id) : a.b > b.b ? -1 : 1;

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const c = creditors[0]!;
    const d = debtors[0]!;
    const amount = c.b < d.b ? c.b : d.b;
    transfers.push({ from: d.id, to: c.id, amount });
    c.b -= amount;
    d.b -= amount;
    if (c.b === 0n) creditors.shift();
    if (d.b === 0n) debtors.shift();
  }
  return transfers;
}

const fractionDigits = (currency: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;

/**
 * Major-unit number for display only (NumberFlow, charts). Loses precision beyond 2^53 minor
 * units, so never feed the result back into money maths.
 */
export function toNumber(amount: Minor, currency: string): number {
  return Number(amount) / 10 ** fractionDigits(currency);
}

export function format(amount: Minor, currency: string, locale = "en-IN"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    toNumber(amount, currency),
  );
}

export function abs(amount: Minor): Minor {
  return amount < 0n ? -amount : amount;
}

/** Parse a user-typed decimal string ("1,234.5") into minor units. Returns null if invalid. */
export function parse(input: string, currency: string): Minor | null {
  const digits = fractionDigits(currency);
  const cleaned = input.replace(/[,\s]/g, "");
  const match = /^(-)?(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return null;
  const [, sign, whole, frac = ""] = match;
  if (frac.length > digits) return null;
  const minor = BigInt(whole! + frac.padEnd(digits, "0"));
  return sign ? -minor : minor;
}
