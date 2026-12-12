import { useMyId } from "@/features/auth";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import { Kbd } from "@/shared/ui/kbd";
import { Skeleton } from "@/shared/ui/skeleton";
import { useParams } from "@tanstack/react-router";
import { PlusIcon, SearchIcon, UserRoundPlusIcon } from "lucide-react";
import type { CategoryPeriod, LedgerListItem } from "@/shared/api";
import { Money } from "@/shared/ui/money";
import { useState, type ReactNode } from "react";
import { Virtuoso } from "react-virtuoso";
import { LedgerRow } from "./ledger-row";
import { LedgerSearch } from "./ledger-search";
import { NewLedgerDialog } from "./new-ledger-dialog";
import { useLedgers } from "./queries";
import { FindPeopleDialog } from "./find-people-dialog";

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
  const ledgers = useLedgers(
    scope === "money" ? period : "this-month",
    period === "custom" ? { from: rangeStart, to: rangeEnd } : undefined,
  );
  const { ledgerId } = useParams({ strict: false });
  const [searchOpen, setSearchOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [findPeopleOpen, setFindPeopleOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>(scope === "money" ? "outflow" : "all");
  const pendingFriendLedgers =
    scope === "splitshare" && (filter === "all" || filter === "friend")
      ? (ledgers.data ?? []).filter(
          (ledger: LedgerListItem) => ledger.kind === "friend" && ledger.pendingInvite,
        )
      : [];
  const visible =
    scope === "money"
      ? ledgers.data?.filter(
          (ledger: LedgerListItem) =>
            ledger.kind === "category" &&
            (ledger.categoryType === filter || (!ledger.categoryType && filter === "outflow")),
        )
      : scope === "splitshare"
        ? ledgers.data?.filter(
            (ledger: LedgerListItem) =>
              !ledger.pendingInvite &&
              (filter === "all" ? ledger.kind !== "category" : ledger.kind === filter),
          )
        : filter === "all"
          ? ledgers.data
          : ledgers.data?.filter((ledger: LedgerListItem) => ledger.kind === filter);
  const orderedVisible =
    scope === "money"
      ? [...(visible ?? [])].sort((a, b) => {
          const aTime = a.lastEntry ? new Date(a.lastEntry.occurredAt).getTime() : 0;
          const bTime = b.lastEntry ? new Date(b.lastEntry.occurredAt).getTime() : 0;
          if (aTime !== bTime) return bTime - aTime;
          return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        })
      : visible;
  const budgetRows =
    scope === "money" &&
    filter === "outflow" &&
    (period === "this-month" || period === "last-month")
      ? (visible ?? [])
      : [];
  const totalBudget = budgetRows.reduce((sum, item) => sum + (item.monthlyBudgetMinor ?? 0n), 0n);
  const moneySpent = budgetRows.reduce(
    (sum, item) => sum + (item.myBalance < 0n ? -item.myBalance : 0n),
    0n,
  );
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
    <section className={cn("flex min-h-0 min-w-0 w-full flex-col", className)} aria-label="Ledgers">
      <header className="flex items-center gap-3 px-4 pb-4 pt-7 sm:px-5 sm:pb-5 sm:pt-9 lg:px-6 lg:pt-7">
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-primary/90">
            {scope === "money"
              ? "PERSONAL FINANCE"
              : scope === "splitshare"
                ? "YOUR SHARED SPACE"
                : "YOUR WORKSPACE"}
          </p>
          <h1 className="font-heading text-[26px] font-bold leading-none tracking-[-0.045em]">
            {scope === "money" ? "My Money" : scope === "splitshare" ? "Splitshare" : "Cashflow"}
          </h1>
          <p className="mt-2 text-[12px] leading-5 text-muted-foreground">
            {scope === "money"
              ? "Every rupee, thoughtfully organised."
              : scope === "splitshare"
                ? "Expenses are better shared."
                : "Your conversations and transactions"}
          </p>
        </div>
        {navigation}
      </header>
      {filters.length > 0 && (
        <div
          className="flex min-w-0 gap-2 overflow-x-auto px-4 pb-3 sm:px-5 lg:px-5"
          role="toolbar"
          aria-label="Filter"
        >
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className="h-8 shrink-0 rounded-full border border-border/70 bg-surface/70 px-3.5 text-xs font-medium text-muted-foreground shadow-sm transition-all hover:border-border hover:bg-surface-raised hover:text-foreground aria-pressed:border-primary/25 aria-pressed:bg-primary/12 aria-pressed:text-primary aria-pressed:shadow-none"
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      {scope === "money" && (
        <div
          className="flex min-w-0 gap-2 overflow-x-auto px-4 pb-3 sm:px-5"
          role="toolbar"
          aria-label="Reporting period"
        >
          {[
            { value: "this-month", label: "This month" },
            { value: "last-month", label: "Last month" },
            { value: "three-months", label: "3 months" },
            { value: "this-year", label: "This year" },
            { value: "custom", label: "Custom" },
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={period === item.value}
              onClick={() => setPeriod(item.value as CategoryPeriod)}
              className="h-8 shrink-0 rounded-full border border-border/70 bg-surface/50 px-3.5 text-xs font-medium text-muted-foreground transition-all hover:bg-surface-raised aria-pressed:border-primary/25 aria-pressed:bg-primary/12 aria-pressed:text-primary"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {scope === "money" && period === "custom" && (
        <div className="flex min-w-0 items-center gap-2 px-4 pb-3 sm:px-5">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">
            From
            <input
              type="date"
              value={rangeStart}
              max={rangeEnd}
              onChange={(event) => setRangeStart(event.target.value)}
              className="h-9 min-w-0 rounded-input border bg-surface px-2 text-sm text-foreground"
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">
            To
            <input
              type="date"
              value={rangeEnd}
              min={rangeStart}
              max={today}
              onChange={(event) => setRangeEnd(event.target.value)}
              className="h-9 min-w-0 rounded-input border bg-surface px-2 text-sm text-foreground"
            />
          </label>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-2 px-4 pb-4 pt-2 sm:px-5">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-[14px] border border-border/70 bg-surface-raised/80 px-3.5 text-left text-[13px] text-muted-foreground transition-all placeholder:text-muted-foreground hover:border-primary/25 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:bg-accent"
        >
          <SearchIcon className="size-4 shrink-0 opacity-75" />
          <span className="flex-1 truncate">
            {scope === "money"
              ? "Search categories…"
              : scope === "splitshare"
                ? "Search friends and groups…"
                : "Ledgers, transactions…"}
          </span>
          <Kbd className="hidden pointer-fine:inline-flex">⌘K</Kbd>
        </button>
        {scope === "splitshare" && (
          <Button
            variant="outline"
            className="h-11 shrink-0 rounded-[14px] px-3 text-[13px] font-semibold"
            onClick={() => setFindPeopleOpen(true)}
          >
            <UserRoundPlusIcon data-icon="inline-start" /> Friend
          </Button>
        )}
        <Button
          className="h-11 shrink-0 rounded-[14px] px-4 text-[13px] font-semibold shadow-sm transition-all hover:-translate-y-px hover:shadow-md"
          aria-label={
            scope === "money"
              ? "New category"
              : scope === "splitshare"
                ? "New friend or group"
                : "New ledger"
          }
          onClick={() => setNewOpen(true)}
        >
          <PlusIcon data-icon="inline-start" />
          {scope === "splitshare" ? "New group" : "New"}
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
      ) : (visible?.length ?? 0) === 0 && pendingFriendLedgers.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              {scope === "money" ? "No " + filter + " categories yet" : "No ledgers yet"}
            </EmptyTitle>
            <EmptyDescription>
              {scope === "money"
                ? "Create a category to organise your personal income and spending."
                : scope === "splitshare"
                  ? "Add a friend or create a group to start sharing expenses."
                  : "Start a category, a friend ledger or a group."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => (scope === "splitshare" ? setFindPeopleOpen(true) : setNewOpen(true))}
            >
              <PlusIcon data-icon="inline-start" />
              {scope === "money"
                ? "+ Category"
                : scope === "splitshare"
                  ? "Find people"
                  : "New ledger"}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {pendingFriendLedgers.length > 0 && (
            <section
              className="shrink-0 border-b border-border/70 pb-2"
              aria-label="Pending invitations"
            >
              <div className="px-5 pb-2 pt-3">
                <p className="text-xs font-semibold text-muted-foreground">Pending invitations</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  These friend chats are waiting for the other person to join. You can share an
                  invitation anytime.
                </p>
              </div>
              {pendingFriendLedgers.map((ledger) => (
                <LedgerRow
                  key={ledger.id}
                  ledger={ledger}
                  myId={myId}
                  active={ledger.id === ledgerId}
                  showBudget={false}
                />
              ))}
            </section>
          )}
          <Virtuoso
            className="min-w-0 flex-1 overscroll-contain"
            data={orderedVisible}
            computeItemKey={(_, ledger) => ledger.id}
            itemContent={(_, ledger) => (
              <LedgerRow
                ledger={ledger}
                myId={myId}
                active={ledger.id === ledgerId}
                showBudget={period === "this-month" || period === "last-month"}
              />
            )}
          />
        </div>
      )}

      {scope === "money" &&
        filter === "outflow" &&
        (visible?.length ?? 0) > 0 &&
        (period === "this-month" || period === "last-month") && (
          <footer className="mx-4 mb-4 mt-3 rounded-[18px] sm:mx-5 sm:mb-5 border border-border/70 bg-surface/90 px-4 py-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="font-semibold">Total budget</span>
              <Money amount={totalBudget} currency="INR" className="font-semibold" />
            </div>
            <div className="mb-2 h-2 overflow-hidden rounded-full bg-surface-raised">
              {totalBudget > 0n && (
                <div
                  className={cn(
                    "h-full rounded-full",
                    budgetProgress >= 1
                      ? "bg-destructive"
                      : budgetProgress >= 0.8
                        ? "bg-amber-500"
                        : "bg-primary",
                  )}
                  style={{ width: Math.min(100, budgetProgress * 100) + "%" }}
                />
              )}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                Spent <Money amount={moneySpent} currency="INR" />
              </span>
              <span className={budgetBalance < 0n ? "text-destructive" : ""}>
                Balance{" "}
                {totalBudget > 0n ? (
                  <Money amount={budgetBalance} currency="INR" />
                ) : (
                  "No budget set"
                )}
              </span>
            </div>
          </footer>
        )}
      <LedgerSearch
        ledgers={(ledgers.data ?? []).filter((ledger) =>
          scope === "money"
            ? ledger.kind === "category"
            : scope === "splitshare"
              ? ledger.kind !== "category"
              : true,
        )}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onNewLedger={() => setNewOpen(true)}
        scope={scope}
      />
      <NewLedgerDialog open={newOpen} onOpenChange={setNewOpen} scope={scope} />
      {scope === "splitshare" && (
        <FindPeopleDialog open={findPeopleOpen} onOpenChange={setFindPeopleOpen} />
      )}
    </section>
  );
}
