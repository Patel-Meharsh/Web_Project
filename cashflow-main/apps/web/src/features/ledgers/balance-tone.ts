export function balanceTone(amount: bigint) {
  if (amount > 0n) return "text-inflow";
  if (amount < 0n) return "text-outflow";
  return "text-muted-foreground";
}
