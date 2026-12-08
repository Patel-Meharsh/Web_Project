import type { LedgerListItem } from "@/shared/api";
import { cn } from "@/shared/lib/utils";
import { Money } from "@/shared/ui/money";
import { balanceTone } from "./balance-tone";

export function BalanceLabel({
  ledger,
  className,
}: {
  ledger: Pick<LedgerListItem, "kind" | "myBalance" | "currency">;
  className?: string;
}) {
  const { myBalance: amount, currency, kind } = ledger;
  const caption =
    kind === "category"
      ? "net"
      : amount > 0n
        ? "you're owed"
        : amount < 0n
          ? "you owe"
          : "settled up";
  return (
    <span className={cn("flex flex-col items-end leading-tight", className)}>
      {(amount !== 0n || kind === "category") && (
        <Money
          amount={amount}
          currency={currency}
          signed={kind === "category"}
          className={cn("text-sm font-medium", balanceTone(amount))}
        />
      )}
      <span className="text-xs text-muted-foreground">{caption}</span>
    </span>
  );
}
