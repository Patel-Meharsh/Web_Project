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
  onEdit,
}: {
  ledger: LedgerListItem;
  myId: string;
  active: boolean;
  onEdit?: () => void;
}) {
  const entry = ledger.lastEntry;
  const unread = ledger.unreadCount > 0;
  return (
    <div className="group flex items-center pr-3 transition-colors hover:bg-surface/60">
    <Link
      to="/l/$ledgerId"
      params={{ ledgerId: ledger.id }}
      data-active={active || undefined}
      className="flex min-w-0 flex-1 items-center gap-4 pl-5 outline-none select-none focus-visible:bg-surface active:bg-surface data-active:bg-surface"
    >
      <LedgerAvatar ledger={ledger} />
      <div className="flex min-h-20 min-w-0 flex-1 flex-col justify-center gap-0.5 border-b pr-2">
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
    {onEdit && <button type="button" aria-label={"Edit " + ledger.name} onClick={(event) => { event.preventDefault(); event.stopPropagation(); onEdit(); }} className="rounded-md px-2 py-2 text-sm text-muted-foreground opacity-0 transition-opacity hover:bg-surface-raised hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100">✎</button>}
    </div>
  );
}
