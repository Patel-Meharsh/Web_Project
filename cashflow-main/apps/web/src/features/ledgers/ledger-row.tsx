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
}: {
  ledger: LedgerListItem;
  myId: string;
  active: boolean;
}) {
  const entry = ledger.lastEntry;
  const unread = ledger.unreadCount > 0;
  return (
    <Link
      to="/l/$ledgerId"
      params={{ ledgerId: ledger.id }}
      data-active={active || undefined}
      className="group flex items-center gap-4 pl-5 transition-colors outline-none select-none focus-visible:bg-surface active:bg-surface data-active:bg-surface hover:bg-surface/60"
    >
      <LedgerAvatar ledger={ledger} />
      <div className="flex min-h-20 min-w-0 flex-1 flex-col justify-center gap-0.5 border-b pr-5">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-bold">{ledger.name}</span>
          {entry && (
            <time
              dateTime={entry.occurredAt}
              className={cn("shrink-0 text-2xs text-muted-foreground", unread && "text-primary")}
            >
              {formatListTime(new Date(entry.occurredAt))}
            </time>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {entry ? describeEntry(entry, previewActor(ledger, myId)) : "No entries yet"}
          </span>
          {ledger.myBalance !== 0n && (
            <Money
              amount={ledger.myBalance}
              currency={ledger.currency}
              signed
              className={cn("shrink-0 text-sm font-medium", balanceTone(ledger.myBalance))}
            />
          )}
          {unread && (
            <Badge className="min-w-5 tabular" aria-label={`${ledger.unreadCount} unread`}>
              {ledger.unreadCount > 99 ? "99+" : ledger.unreadCount}
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
}
