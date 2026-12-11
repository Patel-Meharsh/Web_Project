import { useApi } from "@/shared/api";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/shared/ui/empty";
import { Button } from "@/shared/ui/button";
import { Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ChartNoAxesColumnIncreasingIcon,
  PiggyBankIcon,
  PlusIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react";
import { money } from "@cashflow/shared";
import { useState } from "react";

export const Route = createFileRoute("/_app/")({
  component: Home,
});

const moneyLabel = (amount: bigint, currency: string) => money.format(amount, currency);
type Period = "month" | "sixMonths" | "year";
const PERIODS: { value: Period; label: string }[] = [
  { value: "month", label: "This month" },
  { value: "sixMonths", label: "6 months" },
  { value: "year", label: "1 year" },
];
const monthLabel = (date: Date) => date.toLocaleDateString("en-IN", { month: "short" });

function Home() {
  const api = useApi();
  const [period, setPeriod] = useState<Period>("month");
  const profile = useQuery({ queryKey: ["profile"], queryFn: () => api.profile.get() });
  const ledgersQuery = useQuery({ queryKey: ["ledgers"], queryFn: () => api.ledgers.list() });
  const currency = profile.data?.defaultCurrency ?? "INR";
  const categories = (ledgersQuery.data ?? []).filter(
    (ledger) => ledger.kind === "category" && ledger.currency === currency,
  );
  const entriesQueries = useQueries({
    queries: categories.map((ledger) => ({
      queryKey: ["dashboard", "entries", ledger.id],
      queryFn: async () => {
        const entries = [];
        let before: string | undefined;
        do {
          const page = await api.entries.list(ledger.id, { limit: 100, before });
          entries.push(...page.entries);
          before = page.nextCursor ?? undefined;
        } while (before);
        return { entries, nextCursor: null };
      },
      staleTime: 30_000,
    })),
  });
  const loading =
    profile.isLoading || ledgersQuery.isLoading || entriesQueries.some((query) => query.isLoading);
  const error =
    profile.isError || ledgersQuery.isError || entriesQueries.some((query) => query.isError);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const periodStart =
    period === "month"
      ? new Date(currentYear, currentMonth, 1)
      : period === "sixMonths"
        ? new Date(currentYear, currentMonth - 5, 1)
        : new Date(currentYear, currentMonth - 11, 1);
  const allEntries = categories.flatMap((ledger, index) =>
    (entriesQueries[index]?.data?.entries ?? []).map((entry) => ({ ledger, entry })),
  );
  const periodEntries = allEntries.filter(({ entry }) => {
    const date = new Date(entry.occurredAt);
    return date >= periodStart && date <= now;
  });
  const totalFor = (type: "inflow" | "outflow" | "savings") =>
    periodEntries.reduce((total, { ledger, entry }) => {
      // Transaction direction is authoritative for income and spending. Older categories
      // may not have categoryType set, but their inflow/outflow entries must still count.
      if (type === "inflow") return entry.kind === "inflow" ? total + entry.amount : total;
      if (type === "outflow") return entry.kind === "outflow" ? total + entry.amount : total;
      if (ledger.categoryType !== "savings") return total;
      return entry.kind === "inflow" || entry.kind === "outflow" ? total + entry.amount : total;
    }, 0n);
  const inflow = totalFor("inflow");
  const outflow = totalFor("outflow");
  const savings = totalFor("savings");
  const periodLabel =
    period === "month"
      ? "this month"
      : period === "sixMonths"
        ? "the last 6 months"
        : "the last 12 months";
  const outflowCategories = categories
    .map((ledger) => ({
      ...ledger,
      total: periodEntries.reduce(
        (sum, item) =>
          sum +
          (item.ledger.id === ledger.id && item.entry.kind === "outflow" ? item.entry.amount : 0n),
        0n,
      ),
    }))
    .filter((ledger) => ledger.total > 0n)
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
    .slice(0, 6);
  const maxCategory =
    outflowCategories.reduce((max, item) => (item.total > max ? item.total : max), 0n) || 1n;
  const savingCategories = categories
    .filter((ledger) => ledger.categoryType === "savings")
    .map((ledger) => ({
      ...ledger,
      total: periodEntries.reduce(
        (sum, item) =>
          sum +
          (item.ledger.id === ledger.id &&
          (item.entry.kind === "inflow" || item.entry.kind === "outflow")
            ? item.entry.amount
            : 0n),
        0n,
      ),
    }))
    .filter((ledger) => ledger.total > 0n)
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
    .slice(0, 4);
  const bucketCount = period === "month" ? 5 : period === "sixMonths" ? 6 : 12;
  const trend = Array.from({ length: bucketCount }, (_, index) => {
    const date =
      period === "month"
        ? new Date(currentYear, currentMonth, 1 + index * 7)
        : new Date(currentYear, currentMonth - (bucketCount - 1) + index, 1);
    const next =
      period === "month"
        ? new Date(
            currentYear,
            currentMonth,
            Math.min(1 + (index + 1) * 7, new Date(currentYear, currentMonth + 1, 0).getDate()) + 1,
          )
        : new Date(date.getFullYear(), date.getMonth() + 1, 1);
    const items = allEntries.filter(({ entry }) => {
      const occurred = new Date(entry.occurredAt);
      return occurred >= date && occurred < next && occurred <= now;
    });
    const incoming = items.reduce(
      (sum, item) => sum + (item.entry.kind === "inflow" ? item.entry.amount : 0n),
      0n,
    );
    const outgoing = items.reduce(
      (sum, item) => sum + (item.entry.kind === "outflow" ? item.entry.amount : 0n),
      0n,
    );
    return {
      label: period === "month" ? "Week " + (index + 1) : monthLabel(date),
      incoming,
      outgoing,
    };
  });
  const maxTrend =
    trend.reduce((max, item) => {
      const value = item.incoming > item.outgoing ? item.incoming : item.outgoing;
      return value > max ? value : max;
    }, 0n) || 1n;
  const net = inflow - outflow - savings;
  if (loading) {
    return (
      <section className="flex-1 space-y-6 overflow-y-auto p-6 lg:p-9" aria-label="Dashboard">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="h-80 animate-pulse rounded-2xl bg-muted" />
          <div className="h-80 animate-pulse rounded-2xl bg-muted" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-sm text-center">
          <h1 className="text-lg font-semibold">Your dashboard couldn't load</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Please check your connection and try again.
          </p>
          <Button
            className="mt-4"
            onClick={() => {
              void profile.refetch();
              void ledgersQuery.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto bg-background p-4 sm:gap-7 sm:p-7 lg:p-9"
      aria-label="Dashboard"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary">Your financial snapshot</p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Track your income, spending and savings over time.
          </p>
        </div>
        <Link
          to="/money"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <PlusIcon className="size-4" /> Add transaction
        </Link>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">Showing {periodLabel}</p>
        <div
          className="inline-flex rounded-xl border border-border bg-muted/50 p-1"
          aria-label="Dashboard time period"
        >
          {PERIODS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={
                "rounded-lg px-3 py-2 text-sm font-medium transition-colors " +
                (period === option.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <SummaryCard
          title="Money in"
          amount={moneyLabel(inflow, currency)}
          note={"Income " + periodLabel}
          icon={<ArrowDownLeftIcon className="size-5" />}
          tone="green"
        />
        <SummaryCard
          title="Money out"
          amount={moneyLabel(outflow, currency)}
          note={"Spending " + periodLabel}
          icon={<ArrowUpRightIcon className="size-5" />}
          tone="red"
        />
        <SummaryCard
          title="Savings & investments"
          amount={moneyLabel(savings, currency)}
          note={"Saved " + periodLabel}
          icon={<PiggyBankIcon className="size-5" />}
          tone="teal"
        />
      </div>

      <div className="grid min-w-0 gap-5 2xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.85fr)]">
        <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Spending by category</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Where your money went {periodLabel}
              </p>
            </div>
            <Link to="/money" className="text-sm font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          {outflowCategories.length ? (
            <div className="mt-7 space-y-5">
              {outflowCategories.map((item) => (
                <Link
                  key={item.id}
                  to="/l/$ledgerId"
                  params={{ ledgerId: item.id }}
                  className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium group-hover:text-primary">
                      {item.icon ? `${item.icon} ` : ""}
                      {item.name}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {moneyLabel(item.total, currency)}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width]"
                      style={{ width: `${Number((item.total * 100n) / maxCategory)}%` }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Empty className="mt-6 min-h-40">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <WalletIcon />
                </EmptyMedia>
                <EmptyTitle>No spending recorded yet</EmptyTitle>
                <EmptyDescription>
                  Add expenses in your categories to see the breakdown here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>

        <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">Savings & investments</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Your SIP and savings contributions {periodLabel}
            </p>
          </div>
          {savingCategories.length ? (
            <div className="mt-6 space-y-4">
              {savingCategories.map((item) => (
                <Link
                  key={item.id}
                  to="/l/$ledgerId"
                  params={{ ledgerId: item.id }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:bg-muted"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <TrendingUpIcon className="size-5" />
                    </span>
                    <span className="truncate text-sm font-medium">{item.name}</span>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {moneyLabel(item.total, currency)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty className="mt-6 min-h-40">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PiggyBankIcon />
                </EmptyMedia>
                <EmptyTitle>No savings activity yet</EmptyTitle>
                <EmptyDescription>
                  Create a Savings category such as SIP or Investments to track contributions.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <ChartNoAxesColumnIncreasingIcon className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold">Cash flow overview</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {period === "month"
                ? "Week-by-week income compared with spending"
                : period === "sixMonths"
                  ? "Monthly income compared with spending over 6 months"
                  : "Monthly income compared with spending over 1 year"}
            </p>
          </div>
        </div>
        <div
          className={
            "mt-7 grid min-w-0 gap-3 sm:gap-5 " +
            (period === "year"
              ? "grid-cols-4 sm:grid-cols-6 xl:grid-cols-12"
              : period === "sixMonths"
                ? "grid-cols-3 sm:grid-cols-6"
                : "grid-cols-5")
          }
        >
          {trend.map((item) => (
            <div
              key={item.label + item.incoming.toString()}
              className="flex min-w-0 flex-col items-center gap-3"
            >
              <div className="flex h-36 w-full items-end justify-center gap-1.5">
                <div
                  className="w-3.5 rounded-t-md bg-primary/90 sm:w-5"
                  style={{ height: `${Math.max(4, Number((item.incoming * 100n) / maxTrend))}%` }}
                  title={`Income: ${moneyLabel(item.incoming, currency)}`}
                />
                <div
                  className="w-3.5 rounded-t-md bg-rose-500/85 sm:w-5"
                  style={{ height: `${Math.max(4, Number((item.outgoing * 100n) / maxTrend))}%` }}
                  title={`Spending: ${moneyLabel(item.outgoing, currency)}`}
                />
              </div>
              <span className="text-xs text-muted-foreground">{item.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span className="size-2.5 rounded-sm bg-primary" /> Income
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="size-2.5 rounded-sm bg-rose-500" /> Spending
          </span>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/30 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-background text-primary">
            <WalletIcon className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">Personal money overview</p>
            <p className="text-xs text-muted-foreground">
              Net after spending and savings {periodLabel}
            </p>
          </div>
        </div>
        <p
          className={`text-lg font-bold tabular-nums ${net >= 0n ? "text-primary" : "text-destructive"}`}
        >
          {moneyLabel(net, currency)}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        Figures use your saved category entries in {currency}. Investment values are contributions
        recorded in Savings categories, not live stock or mutual-fund market valuations.
      </p>
    </section>
  );
}

function SummaryCard({
  title,
  amount,
  note,
  icon,
  tone,
}: {
  title: string;
  amount: string;
  note: string;
  icon: React.ReactNode;
  tone: "green" | "red" | "teal";
}) {
  const toneClasses = {
    green: "bg-emerald-500/10 text-emerald-500",
    red: "bg-rose-500/10 text-rose-500",
    teal: "bg-teal-500/10 text-teal-500",
  };
  return (
    <article className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        <span className={`grid size-10 place-items-center rounded-xl ${toneClasses[tone]}`}>
          {icon}
        </span>
      </div>
      <p className="mt-5 break-words text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
        {amount}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}
