import type { LedgerListItem } from "@/shared/api";
import { formatListTime } from "@/shared/lib/dates";
import { describeEntry } from "@/shared/lib/entry-text";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Money } from "@/shared/ui/money";
import { Link } from "@tanstack/react-router";
import { balanceTone } from "./balance-tone";
import { LedgerAvatar } from "./ledger-avatar";

function previewActor(ledger: LedgerListItem, myId: string) {
  const entry = ledger.lastEntry;
  if (!entry || ledger.kind === "category") return null;
  if (entry.createdBy === myId) return "You";
  if (ledger.kind === "friend") return null;
  return entry.createdByName.split(" ")[0] ?? null;
}

export function LedgerRow({
  ledger,
  myId,
  active,
  showBudget = true,
}: {
  ledger: LedgerListItem;
  myId: string;
  active: boolean;
  showBudget?: boolean;
}) {
  const entry = ledger.lastEntry;
  const unread = ledger.unreadCount > 0;
  return (
    <div className="group mx-3 flex items-center rounded-[15px] pr-2 transition-colors hover:bg-surface/70">
      <Link
        to="/l/$ledgerId"
        params={{ ledgerId: ledger.id }}
        data-active={active || undefined}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[15px] px-2.5 outline-none select-none focus-visible:bg-surface active:bg-surface data-active:bg-surface"
      >
        <LedgerAvatar ledger={ledger} />
        <div className="flex min-h-[82px] min-w-0 flex-1 flex-col justify-center gap-1.5 border-b border-border/60 pr-2">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-[-0.025em]">
              {ledger.name}
            </span>
            {entry && (
              <time
                dateTime={entry.occurredAt}
                className={cn(
                  "shrink-0 text-[10px] font-medium tracking-wide text-muted-foreground/75",
                  unread && "text-primary",
                )}
              >
                {formatListTime(new Date(entry.occurredAt))}
              </time>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[12px] leading-[18px] text-muted-foreground">
              {entry ? describeEntry(entry, previewActor(ledger, myId)) : "No entries yet"}
            </span>
            {ledger.kind === "category" ? (
              <span
                className={cn(
                  "shrink-0 text-[12px] font-semibold tabular-nums tracking-tight",
                  ledger.categoryType === "inflow" ? "text-success" : "text-destructive",
                )}
              >
                {ledger.categoryType === "inflow" ? "↑ " : "↓ "}
                <Money
                  amount={ledger.myBalance < 0n ? -ledger.myBalance : ledger.myBalance}
                  currency={ledger.currency}
                />
              </span>
            ) : ledger.myBalance !== 0n ? (
              <Money
                amount={ledger.myBalance}
                currency={ledger.currency}
                signed
                className={cn("shrink-0 text-sm font-medium", balanceTone(ledger.myBalance))}
              />
            ) : null}
            {unread && (
              <Badge className="min-w-5 tabular" aria-label={`${ledger.unreadCount} unread`}>
                {ledger.unreadCount > 99 ? "99+" : ledger.unreadCount}
              </Badge>
            )}
          </div>
          {showBudget &&
            ledger.kind === "group" &&
            ledger.monthlyBudgetMinor &&
            ledger.monthlyBudgetMinor > 0n && (
              <div className="mt-1 flex items-center gap-2 pr-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-raised">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      ledger.budgetSpentMinor > ledger.monthlyBudgetMinor
                        ? "bg-destructive"
                        : "bg-primary",
                    )}
                    style={{
                      width:
                        Math.min(
                          100,
                          (Number(ledger.budgetSpentMinor) / Number(ledger.monthlyBudgetMinor)) *
                            100,
                        ) + "%",
                    }}
                  />
                </div>
                <span className="text-2xs text-muted-foreground">
                  Budget <Money amount={ledger.monthlyBudgetMinor} currency={ledger.currency} />
                </span>
              </div>
            )}
          {showBudget &&
            ledger.kind === "category" &&
            ledger.categoryType === "outflow" &&
            ledger.monthlyBudgetMinor && (
              <div className="mt-1 flex items-center gap-2 pr-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-raised">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      Number(ledger.myBalance < 0n ? -ledger.myBalance : ledger.myBalance) /
                        Number(ledger.monthlyBudgetMinor) >=
                        1
                        ? "bg-destructive"
                        : Number(ledger.myBalance < 0n ? -ledger.myBalance : ledger.myBalance) /
                              Number(ledger.monthlyBudgetMinor) >=
                            0.8
                          ? "bg-amber-500"
                          : "bg-primary",
                    )}
                    style={{
                      width:
                        Math.min(
                          100,
                          (Number(ledger.myBalance < 0n ? -ledger.myBalance : ledger.myBalance) /
                            Number(ledger.monthlyBudgetMinor)) *
                            100,
                        ) + "%",
                    }}
                  />
                </div>
                <span className="text-2xs text-muted-foreground">
                  Budget ₹{(Number(ledger.monthlyBudgetMinor) / 100).toLocaleString("en-IN")}
                </span>
              </div>
            )}
        </div>
      </Link>
    </div>
  );
}
