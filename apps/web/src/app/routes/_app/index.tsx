import { useApi, type LedgerListItem } from "@/shared/api";
import { useSession } from "@/features/auth";
import { useIsDesktop } from "@/shared/lib/use-media-query";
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

export const Route = createFileRoute("/_app/")({
  component: Home,
});

const moneyLabel = (amount: bigint, currency: string) => money.format(amount, currency);
const monthLabel = (date: Date) => date.toLocaleDateString("en-IN", { month: "short" });

function Home() {
  const api = useApi();
  const isDesktop = useIsDesktop();
  const profile = useQuery({ queryKey: ["profile"], queryFn: () => api.profile.get() });
  const ledgersQuery = useQuery({ queryKey: ["ledgers"], queryFn: () => api.ledgers.list() });
  const currency = profile.data?.defaultCurrency ?? "INR";
  const categories = (ledgersQuery.data ?? []).filter(
    (ledger) => ledger.kind === "category" && ledger.currency === currency,
  );
  const entriesQueries = useQueries({
    queries: categories.map((ledger) => ({
      queryKey: ["dashboard", "entries", ledger.id],
      queryFn: () => api.entries.list(ledger.id, { limit: 100 }),
      staleTime: 30_000,
    })),
  });
  const loading = profile.isLoading || ledgersQuery.isLoading || entriesQueries.some((query) => query.isLoading);
  const error = profile.isError || ledgersQuery.isError || entriesQueries.some((query) => query.isError);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const monthStart = new Date(currentYear, currentMonth, 1);
  const allEntries = categories.flatMap((ledger, index) =>
    (entriesQueries[index]?.data?.entries ?? []).map((entry) => ({ ledger, entry })),
  );
  const currentEntries = allEntries.filter(({ entry }) => {
    const date = new Date(entry.occurredAt);
    return date >= monthStart && date <= now;
  });
  const totalFor = (type: "inflow" | "outflow" | "savings") =>
    currentEntries.reduce((total, { ledger, entry }) => {
      if (ledger.categoryType !== type) return total;
      if (type === "inflow" && entry.kind !== "inflow") return total;
      if (type === "outflow" && entry.kind !== "outflow") return total;
      if (type === "savings" && entry.kind !== "outflow" && entry.kind !== "inflow") return total;
      return total + entry.amount;
    }, 0n);

  const inflow = totalFor("inflow");
  const outflow = totalFor("outflow");
  const savings = totalFor("savings");
  const outflowCategories = categories
    .filter((ledger) => ledger.categoryType === "outflow")
    .map((ledger) => ({
      ...ledger,
      total: currentEntries.reduce(
        (sum, item) =>
          sum + (item.ledger.id === ledger.id && item.entry.kind === "outflow" ? item.entry.amount : 0n),
        0n,
      ),
    }))
    .filter((ledger) => ledger.total > 0n)
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
    .slice(0, 6);
  const maxCategory = outflowCategories.reduce((max, item) => item.total > max ? item.total : max, 0n) || 1n;
  const savingCategories = categories
    .filter((ledger) => ledger.categoryType === "savings")
    .map((ledger) => ({
      ...ledger,
      total: currentEntries.reduce(
        (sum, item) =>
          sum + (item.ledger.id === ledger.id && (item.entry.kind === "inflow" || item.entry.kind === "outflow") ? item.entry.amount : 0n),
        0n,
      ),
    }))
    .filter((ledger) => ledger.total > 0n)
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
    .slice(0, 4);

  const trend = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(currentYear, currentMonth - 5 + index, 1);
    const next = new Date(date.getFullYear(), date.getMonth() + 1, 1);
    const items = allEntries.filter(({ entry }) => {
      const occurred = new Date(entry.occurredAt);
      return occurred >= date && occurred < next;
    });
    const incoming = items.reduce(
      (sum, item) => sum + (item.ledger.categoryType === "inflow" && item.entry.kind === "inflow" ? item.entry.amount : 0n),
      0n,
    );
    const outgoing = items.reduce(
      (sum, item) => sum + (item.ledger.categoryType === "outflow" && item.entry.kind === "outflow" ? item.entry.amount : 0n),
      0n,
    );
    return { label: monthLabel(date), incoming, outgoing };
  });
  const maxTrend = trend.reduce((max, item) => {
    const value = item.incoming > item.outgoing ? item.incoming : item.outgoing;
    return value > max ? value : max;
  }, 0n) || 1n;
  const net = inflow - outflow - savings;

  if (loading) {
    return (
      <section className="flex-1 space-y-6 overflow-y-auto p-6 lg:p-9" aria-label="Dashboard">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl bg-muted" />)}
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
          <p className="mt-2 text-sm text-muted-foreground">Please check your connection and try again.</p>
          <Button className="mt-4" onClick={() => { void profile.refetch(); void ledgersQuery.refetch(); }}>
            Try again
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto bg-background p-5 sm:p-7 lg:p-9" aria-label="Dashboard">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary">Your financial snapshot</p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-2 text-sm text-muted-foreground">Here’s how your money is moving this month.</p>
        </div>
        <Link to="/money" className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
          <PlusIcon className="size-4" /> Add transaction
        </Link>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard title="Money in" amount={moneyLabel(inflow, currency)} note="Income this month" icon={<ArrowDownLeftIcon className="size-5" />} tone="green" />
        <SummaryCard title="Money out" amount={moneyLabel(outflow, currency)} note="Spending this month" icon={<ArrowUpRightIcon className="size-5" />} tone="red" />
        <SummaryCard title="Savings & investments" amount={moneyLabel(savings, currency)} note="Moved into savings categories" icon={<PiggyBankIcon className="size-5" />} tone="teal" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.85fr)]">
        <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Spending by category</h2>
              <p className="mt-1 text-sm text-muted-foreground">Where your money went this month</p>
            </div>
            <Link to="/money" className="text-sm font-medium text-primary hover:underline">View all</Link>
          </div>
          {outflowCategories.length ? (
            <div className="mt-7 space-y-5">
              {outflowCategories.map((item) => (
                <Link key={item.id} to="/l/$ledgerId" params={{ ledgerId: item.id }} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium group-hover:text-primary">{item.icon ? `${item.icon} ` : ""}{item.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{moneyLabel(item.total, currency)}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Number((item.total * 100n) / maxCategory)}%` }} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Empty className="mt-6 min-h-40">
              <EmptyHeader>
                <EmptyMedia variant="icon"><WalletIcon /></EmptyMedia>
                <EmptyTitle>No spending recorded yet</EmptyTitle>
                <EmptyDescription>Add expenses in your categories to see the breakdown here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>

        <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">Savings & investments</h2>
            <p className="mt-1 text-sm text-muted-foreground">Your SIP and savings contributions</p>
          </div>
          {savingCategories.length ? (
            <div className="mt-6 space-y-4">
              {savingCategories.map((item) => (
                <Link key={item.id} to="/l/$ledgerId" params={{ ledgerId: item.id }} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:bg-muted">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><TrendingUpIcon className="size-5" /></span>
                    <span className="truncate text-sm font-medium">{item.name}</span>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{moneyLabel(item.total, currency)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty className="mt-6 min-h-40">
              <EmptyHeader>
                <EmptyMedia variant="icon"><PiggyBankIcon /></EmptyMedia>
                <EmptyTitle>No savings activity yet</EmptyTitle>
                <EmptyDescription>Create a Savings category such as SIP or Investments to track contributions.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><ChartNoAxesColumnIncreasingIcon className="size-5" /></span>
          <div>
            <h2 className="text-lg font-semibold">Six-month cash flow</h2>
            <p className="mt-1 text-sm text-muted-foreground">Income compared with spending</p>
          </div>
        </div>
        <div className="mt-7 grid grid-cols-6 gap-3 sm:gap-5">
          {trend.map((item) => (
            <div key={item.label + item.incoming.toString()} className="flex min-w-0 flex-col items-center gap-3">
              <div className="flex h-36 w-full items-end justify-center gap-1.5">
                <div className="w-3.5 rounded-t-md bg-primary/90 sm:w-5" style={{ height: `${Math.max(4, Number((item.incoming * 100n) / maxTrend))}%` }} title={`Income: ${moneyLabel(item.incoming, currency)}`} />
                <div className="w-3.5 rounded-t-md bg-rose-500/85 sm:w-5" style={{ height: `${Math.max(4, Number((item.outgoing * 100n) / maxTrend))}%` }} title={`Spending: ${moneyLabel(item.outgoing, currency)}`} />
              </div>
              <span className="text-xs text-muted-foreground">{item.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-sm bg-primary" /> Income</span>
          <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-sm bg-rose-500" /> Spending</span>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/30 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-background text-primary"><WalletIcon className="size-5" /></span>
          <div><p className="text-sm font-semibold">Personal money overview</p><p className="text-xs text-muted-foreground">Net after spending and savings this month</p></div>
        </div>
        <p className={`text-lg font-bold tabular-nums ${net >= 0n ? "text-primary" : "text-destructive"}`}>{moneyLabel(net, currency)}</p>
      </div>
      <p className="text-xs text-muted-foreground">Figures use your saved category entries in {currency}. Investment values are contributions recorded in Savings categories, not live stock or mutual-fund market valuations.</p>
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
        <span className={`grid size-10 place-items-center rounded-xl ${toneClasses[tone]}`}>{icon}</span>
      </div>
      <p className="mt-5 break-words text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{amount}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}
