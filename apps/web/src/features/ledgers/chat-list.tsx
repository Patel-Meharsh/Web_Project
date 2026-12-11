import { useMyId } from "@/features/auth";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import { Kbd } from "@/shared/ui/kbd";
import { Skeleton } from "@/shared/ui/skeleton";
import { useParams } from "@tanstack/react-router";
import { PlusIcon, SearchIcon } from "lucide-react";
import type { CategoryPeriod, LedgerListItem } from "@/shared/api";
import { Money } from "@/shared/ui/money";
import { useEffect, useState, type ReactNode } from "react";
import { Virtuoso } from "react-virtuoso";
import { LedgerRow } from "./ledger-row";
import { LedgerSearch } from "./ledger-search";
import { NewLedgerDialog } from "./new-ledger-dialog";
import { useLedger, useLedgers } from "./queries";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "category", label: "My money" },
  { value: "friend", label: "Friends" },
  { value: "group", label: "Groups" },
] as const;
const CATEGORY_FILTERS = [
  { value: "outflow", label: "Outflow" },
  { value: "inflow", label: "Inflow" },
  { value: "savings", label: "Savings" },
] as const;

type Filter = (typeof FILTERS)[number]["value"] | (typeof CATEGORY_FILTERS)[number]["value"];
type Scope = "all" | "money" | "splitshare";

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <Skeleton className="size-10.5 rounded-full" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  );
}

export function ChatList({
  className,
  navigation,
  scope = "all",
}: {
  className?: string;
  navigation?: ReactNode;
  scope?: Scope;
}) {
  const myId = useMyId();
  const [period, setPeriod] = useState<CategoryPeriod>("this-month");
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const [rangeStart, setRangeStart] = useState(monthStart);
  const [rangeEnd, setRangeEnd] = useState(today);
  const ledgers = useLedgers(scope === "money" ? period : "this-month", period === "custom" ? { from: rangeStart, to: rangeEnd } : undefined);
  const { ledgerId } = useParams({ strict: false });
  const [searchOpen, setSearchOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingLedger = useLedger(editingId ?? "");
  const [filter, setFilter] = useState<Filter>(scope === "money" ? "outflow" : "all");
  useEffect(() => setFilter(scope === "money" ? "outflow" : "all"), [scope]);
  const visible =
    scope === "money"
      ? ledgers.data?.filter((ledger: LedgerListItem) => ledger.kind === "category" && (ledger.categoryType === filter || (!ledger.categoryType && filter === "outflow")))
      : scope === "splitshare"
        ? ledgers.data?.filter((ledger: LedgerListItem) =>
            filter === "all" ? ledger.kind !== "category" : ledger.kind === filter,
          )
        : filter === "all"
          ? ledgers.data
          : ledgers.data?.filter((ledger: LedgerListItem) => ledger.kind === filter);
  const orderedVisible = scope === "money"
    ? [...(visible ?? [])].sort((a, b) => {
        const aTime = a.lastEntry ? new Date(a.lastEntry.occurredAt).getTime() : 0;
        const bTime = b.lastEntry ? new Date(b.lastEntry.occurredAt).getTime() : 0;
        if (aTime !== bTime) return bTime - aTime;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      })
    : visible;
  const budgetRows = scope === "money" && filter === "outflow" && (period === "this-month" || period === "last-month") ? (visible ?? []) : [];
  const totalBudget = budgetRows.reduce((sum, item) => sum + (item.monthlyBudgetMinor ?? 0n), 0n);
  const moneySpent = budgetRows.reduce((sum, item) => sum + (item.myBalance < 0n ? -item.myBalance : 0n), 0n);
  const budgetBalance = totalBudget - moneySpent;
  const budgetProgress = totalBudget > 0n ? Number(moneySpent) / Number(totalBudget) : 0;
  const filters =
    scope === "money"
      ? CATEGORY_FILTERS
      : scope === "splitshare"
        ? FILTERS.filter(
            (item) => item.value === "all" || item.value === "friend" || item.value === "group",
          )
        : FILTERS;

  return (
    <section className={cn("flex min-h-0 flex-col", className)} aria-label="Ledgers">
      <header className="flex items-center gap-1 px-5 pt-safe">
        <h1 className="flex-1 py-4 font-heading text-xl font-bold">
          {scope === "money" ? "My Money" : scope === "splitshare" ? "Splitshare" : "Cashflow"}
        </h1>
        {navigation}
      </header>
      {filters.length > 0 && <div className="flex gap-2 overflow-x-auto px-5 pb-4" role="toolbar" aria-label="Filter">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className="h-6.5 shrink-0 rounded-input bg-surface px-3 text-xs transition-colors aria-pressed:bg-chip-active"
          >
            {f.label}
          </button>
        ))}
      </div>}
      {scope === "money" && <div className="flex gap-2 overflow-x-auto px-5 pb-3" role="toolbar" aria-label="Reporting period">{[{value:"this-month",label:"This month"},{value:"last-month",label:"Last month"},{value:"three-months",label:"3 months"},{value:"this-year",label:"This year"},{value:"custom",label:"Custom"}].map((item) => <button key={item.value} type="button" aria-pressed={period === item.value} onClick={() => setPeriod(item.value)} className="h-7 shrink-0 rounded-input bg-surface px-3 text-xs aria-pressed:bg-chip-active">{item.label}</button>)}</div>}
      {scope === "money" && period === "custom" && <div className="flex items-center gap-2 px-5 pb-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">From<input type="date" value={rangeStart} max={rangeEnd} onChange={(event) => setRangeStart(event.target.value)} className="h-9 min-w-0 rounded-input border bg-surface px-2 text-sm text-foreground" /></label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">To<input type="date" value={rangeEnd} min={rangeStart} max={today} onChange={(event) => setRangeEnd(event.target.value)} className="h-9 min-w-0 rounded-input border bg-surface px-2 text-sm text-foreground" /></label>
      </div>}
      <div className="flex gap-2 px-5 pb-2">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex h-12.5 min-w-0 flex-1 items-center gap-2 rounded-input bg-surface-raised px-4 text-left text-base text-muted-foreground transition-colors active:bg-accent"
        >
          <SearchIcon className="size-4 shrink-0" />
          <span className="flex-1 truncate">
            {scope === "money"
              ? "Search categories…"
              : scope === "splitshare"
                ? "Search friends and groups…"
                : "Ledgers, transactions…"}
          </span>
          <Kbd className="hidden pointer-fine:inline-flex">⌘K</Kbd>
        </button>
        <Button
          className="h-12.5 shrink-0 rounded-input px-4 text-base font-bold"
          aria-label={scope === "money" ? "New category" : scope === "splitshare" ? "New friend or group" : "New ledger"}
          onClick={() => setNewOpen(true)}
        >
          <PlusIcon data-icon="inline-start" />
          {scope === "money" ? "New" : "New"}
        </Button>
      </div>

      {ledgers.isPending ? (
        <div className="flex flex-col" aria-busy>
          {Array.from({ length: 8 }, (_, i) => (
            <RowSkeleton key={i} />
          ))}
        </div>
      ) : ledgers.isError ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Couldn't load your ledgers</EmptyTitle>
            <EmptyDescription>Check your connection and try again.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void ledgers.refetch()}>
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      ) : (visible?.length ?? 0) === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{scope === "money" ? "No " + filter + " categories yet" : "No ledgers yet"}</EmptyTitle>
            <EmptyDescription>{scope === "money" ? "Create a category to organise your personal income and spending." : scope === "splitshare" ? "Add a friend or create a group to start sharing expenses." : "Start a category, a friend ledger or a group."}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setNewOpen(true)}>
              <PlusIcon data-icon="inline-start" />
              {scope === "money" ? "+ Category" : "New ledger"}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Virtuoso
          className="flex-1 overscroll-contain"
          data={orderedVisible}
          computeItemKey={(_, ledger) => ledger.id}
          itemContent={(_, ledger) => (
            <LedgerRow ledger={ledger} myId={myId} active={ledger.id === ledgerId} onEdit={scope === "money" ? () => setEditingId(ledger.id) : undefined} showBudget={period === "this-month" || period === "last-month"} />
          )}
        />
      )}

      {scope === "money" && filter === "outflow" && (visible?.length ?? 0) > 0 && (period === "this-month" || period === "last-month") && (
        <footer className="border-t bg-surface px-5 py-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">Total budget</span>
            <Money amount={totalBudget} currency="INR" className="font-semibold" />
          </div>
          <div className="mb-2 h-2 overflow-hidden rounded-full bg-surface-raised">
            {totalBudget > 0n && <div className={cn("h-full rounded-full", budgetProgress >= 1 ? "bg-destructive" : budgetProgress >= 0.8 ? "bg-amber-500" : "bg-primary")} style={{ width: Math.min(100, budgetProgress * 100) + "%" }} />}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Spent <Money amount={moneySpent} currency="INR" /></span>
            <span className={budgetBalance < 0n ? "text-destructive" : ""}>Balance {totalBudget > 0n ? <Money amount={budgetBalance} currency="INR" /> : "No budget set"}</span>
          </div>
        </footer>
      )}
      <LedgerSearch
        ledgers={orderedVisible ?? []}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onNewLedger={() => setNewOpen(true)}
        scope={scope}
      />
      <NewLedgerDialog open={newOpen} onOpenChange={setNewOpen} scope={scope} />
      {scope === "money" && editingId && editingLedger.data && <NewLedgerDialog open={true} onOpenChange={(open) => { if (!open) setEditingId(null); }} scope="money" ledger={editingLedger.data} />}
    </section>
  );
}
