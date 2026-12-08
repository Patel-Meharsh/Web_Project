import { money, type CreateEntryInput } from "@cashflow/shared";

export type SplitMode = "equal" | "exact" | "shares";

export type SplitParticipant = {
  userId: string;
  included: boolean;
  exact: string;
  shares: number;
};

export type SplitProblem = "no-amount" | "no-participants" | "invalid-exact" | "exact-mismatch";

export type SplitResult = {
  owed: Map<string, bigint>;
  /** Amount not yet assigned to anyone (exact mode only; negative when over-assigned). */
  remaining: bigint;
  problem: SplitProblem | null;
};

export function computeSplit(
  amount: bigint | null,
  mode: SplitMode,
  participants: readonly SplitParticipant[],
  currency: string,
): SplitResult {
  const owed = new Map<string, bigint>();
  const total = amount ?? 0n;
  const fail = (problem: SplitProblem, remaining = 0n): SplitResult => ({
    owed,
    remaining,
    problem,
  });

  if (mode === "exact") {
    const parsed = participants.map((p) => ({
      userId: p.userId,
      value: p.exact.trim() === "" ? 0n : money.parse(p.exact, currency),
    }));
    if (parsed.some((p) => p.value === null || p.value < 0n)) return fail("invalid-exact");
    for (const p of parsed) if (p.value) owed.set(p.userId, p.value);
    const remaining = total - money.sum([...owed.values()]);
    if (amount === null || amount <= 0n) return fail("no-amount", remaining);
    if (owed.size === 0) return fail("no-participants", remaining);
    return { owed, remaining, problem: remaining === 0n ? null : "exact-mismatch" };
  }

  const weighted = participants.filter((p) =>
    mode === "equal" ? p.included : p.included && p.shares > 0,
  );
  if (amount === null || amount <= 0n) return fail("no-amount");
  if (weighted.length === 0) return fail("no-participants");

  const parts =
    mode === "equal"
      ? money.splitEqual(amount, weighted.length)
      : money.splitByWeights(
          amount,
          weighted.map((p) => p.shares),
        );
  weighted.forEach((p, i) => owed.set(p.userId, parts[i]!));
  return { owed, remaining: 0n, problem: null };
}

export function buildShares(
  payerId: string,
  amount: bigint,
  owed: ReadonlyMap<string, bigint>,
): NonNullable<CreateEntryInput["shares"]> {
  const userIds = owed.has(payerId) ? [...owed.keys()] : [payerId, ...owed.keys()];
  return userIds.map((userId) => ({
    userId,
    paid: (userId === payerId ? amount : 0n).toString(),
    owed: (owed.get(userId) ?? 0n).toString(),
  }));
}
