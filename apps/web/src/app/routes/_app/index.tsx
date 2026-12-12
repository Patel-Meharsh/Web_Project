import { useApi } from "@/shared/api";
import { useMyId } from "@/features/auth";
import { Button } from "@/shared/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/shared/ui/empty";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CalendarDaysIcon,
  ChartNoAxesColumnIncreasingIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  PiggyBankIcon,
  PlusIcon,
  WalletIcon,
} from "lucide-react";
import { money } from "@cashflow/shared";
import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export const Route = createFileRoute("/_app/")({ component: Home });

type BreakdownType = "outflow" | "inflow" | "savings";
type Period = "month" | "threeMonths" | "sixMonths" | "year" | "custom";
const formatMoney = (amount: bigint, currency: string) => money.format(amount, currency);
const dateInput = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};
const dateLabel = (date: Date) =>
  date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0] || "there";
const COLORS = [
  "var(--cf-color-accent-gold)",
  "var(--cf-color-accent-blue)",
  "var(--cf-color-accent-purple)",
  "var(--cf-color-accent-pink)",
  "var(--cf-color-accent-teal)",
  "var(--cf-color-accent-orange)",
  "var(--cf-color-accent-green)",
  "var(--cf-color-accent-red)",
  "var(--cf-color-muted)",
];
const PERIODS: { value: Period; label: string }[] = [
  { value: "month", label: "This month" },
  { value: "threeMonths", label: "3 months" },
  { value: "sixMonths", label: "6 months" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom" },
];

function Home() {
  const api = useApi();
  const myId = useMyId();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>("month");
  const [customFrom, setCustomFrom] = useState(() =>
    dateInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [customTo, setCustomTo] = useState(() => dateInput(new Date()));
  const [breakdownType, setBreakdownType] = useState<BreakdownType>("outflow");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reportFormat, setReportFormat] = useState<"pdf" | "csv">("pdf");

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => api.profile.get() });
  const ledgersQuery = useQuery({ queryKey: ["ledgers"], queryFn: () => api.ledgers.list() });
  const currency = profile.data?.defaultCurrency ?? "INR";
  const dashboardLedgers = (ledgersQuery.data ?? []).filter(
    (ledger) => ledger.currency === currency,
  );
  const categories = dashboardLedgers.filter((ledger) => ledger.kind === "category");
  const entriesQueries = useQueries({
    queries: dashboardLedgers.map((ledger) => ({
      queryKey: ["dashboard", "entries", ledger.id],
      queryFn: async () => {
        const entries = [];
        let before: string | undefined;
        do {
          const page = await api.entries.list(ledger.id, { limit: 100, before });
          entries.push(...page.entries);
          before = page.nextCursor ?? undefined;
        } while (before);
        return entries;
      },
      staleTime: 30_000,
    })),
  });
  const loading =
    profile.isLoading || ledgersQuery.isLoading || entriesQueries.some((query) => query.isLoading);
  const error =
    profile.isError || ledgersQuery.isError || entriesQueries.some((query) => query.isError);

  const now = useMemo(() => new Date(), []);
  const range = useMemo(() => {
    if (period === "custom") {
      return { from: new Date(customFrom + "T00:00:00"), to: new Date(customTo + "T23:59:59.999") };
    }
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    if (period === "threeMonths") start.setMonth(start.getMonth() - 2);
    if (period === "sixMonths") start.setMonth(start.getMonth() - 5);
    if (period === "year") start.setMonth(0);
    return { from: start, to: now };
  }, [period, customFrom, customTo, now]);
  const allEntries = dashboardLedgers.flatMap((ledger, index) =>
    (entriesQueries[index]?.data ?? []).map((entry) => ({ ledger, entry })),
  );
  const periodEntries = allEntries.filter(({ entry }) => {
    const occurred = new Date(entry.occurredAt);
    return occurred >= range.from && occurred <= range.to;
  });

  const totals = periodEntries.reduce(
    (sum, { ledger, entry }) => {
      if (
        entry.kind === "inflow" &&
        ledger.kind === "category" &&
        ledger.categoryType !== "savings"
      ) {
        sum.inflow += entry.amount;
      }
      if (
        entry.kind === "outflow" &&
        ledger.kind === "category" &&
        ledger.categoryType !== "savings"
      ) {
        sum.outflow += entry.amount;
      }
      if (entry.kind === "expense" && ledger.kind !== "category") {
        sum.outflow += entry.shares.find((share) => share.userId === myId)?.owed ?? 0n;
      }
      if (
        ledger.kind === "category" &&
        (ledger.categoryType === "savings" || entry.kind === "saving")
      ) {
        sum.savings += entry.amount;
      }
      return sum;
    },
    { inflow: 0n, outflow: 0n, savings: 0n },
  );
  const net = totals.inflow - totals.outflow - totals.savings;
  const periodLabel =
    period === "month"
      ? "This month"
      : period === "threeMonths"
        ? "Last 3 months"
        : period === "sixMonths"
          ? "Last 6 months"
          : period === "year"
            ? "This year"
            : "Custom range";

  const categoryTotals = (type: BreakdownType) => {
    const rows: { id: string; name: string; icon: string | null; total: bigint }[] = categories
      .map((ledger) => {
        const total = periodEntries.reduce((sum, row) => {
          if (row.ledger.id !== ledger.id) return sum;
          const kindMatches =
            type === "inflow"
              ? row.entry.kind === "inflow" && ledger.categoryType !== "savings"
              : type === "outflow"
                ? row.entry.kind === "outflow" && ledger.categoryType !== "savings"
                : ledger.categoryType === "savings" || row.entry.kind === "saving";
          return kindMatches ? sum + row.entry.amount : sum;
        }, 0n);
        return { id: ledger.id, name: ledger.name, icon: ledger.icon, total };
      })
      .filter((row) => row.total > 0n)
      .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0));
    if (type === "outflow") {
      const sharedTotal = periodEntries.reduce((sum, row) => {
        if (row.ledger.kind === "category" || row.entry.kind !== "expense") return sum;
        return sum + (row.entry.shares.find((share) => share.userId === myId)?.owed ?? 0n);
      }, 0n);
      if (sharedTotal > 0n) {
        rows.push({ id: "splitshare", name: "Splitshare", icon: null, total: sharedTotal });
      }
      rows.sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0));
    }
    if (rows.length <= 8) return rows;
    const visible = rows.slice(0, 8);
    const other = rows.slice(8).reduce((sum, row) => sum + row.total, 0n);
    return [...visible, { id: "other", name: "Other", icon: null, total: other }];
  };
  const breakdown = categoryTotals(breakdownType);
  const breakdownTotal = breakdown.reduce((sum, row) => sum + row.total, 0n);
  const overviewData = [
    {
      name: "Inflow",
      value: Number(totals.inflow),
      amount: totals.inflow,
      type: "inflow" as const,
      color: "var(--cf-color-inflow)",
    },
    {
      name: "Outflow",
      value: Number(totals.outflow),
      amount: totals.outflow,
      type: "outflow" as const,
      color: "var(--cf-color-outflow)",
    },
    {
      name: "Savings",
      value: Number(totals.savings),
      amount: totals.savings,
      type: "savings" as const,
      color: "var(--cf-color-savings)",
    },
  ].filter((item) => item.amount > 0n);
  const overviewTotal = overviewData.reduce((sum, item) => sum + item.amount, 0n);
  const trend = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const next = new Date(date.getFullYear(), date.getMonth() + 1, 1);
    const rows = allEntries.filter(({ entry }) => {
      const occurred = new Date(entry.occurredAt);
      return occurred >= date && occurred < next;
    });
    return {
      label: date.toLocaleDateString("en-IN", { month: "short" }),
      inflow: rows.reduce(
        (sum, row) =>
          sum +
          (row.entry.kind === "inflow" && row.ledger.categoryType !== "savings"
            ? row.entry.amount
            : 0n),
        0n,
      ),
      outflow: rows.reduce(
        (sum, row) =>
          sum +
          (row.entry.kind === "outflow" &&
          row.ledger.kind === "category" &&
          row.ledger.categoryType !== "savings"
            ? row.entry.amount
            : row.entry.kind === "expense" && row.ledger.kind !== "category"
              ? (row.entry.shares.find((share) => share.userId === myId)?.owed ?? 0n)
              : 0n),
        0n,
      ),
    };
  });
  const maxTrend = trend.reduce((max, row) => {
    const value = row.inflow > row.outflow ? row.inflow : row.outflow;
    return value > max ? value : max;
  }, 1n);
  const hasPeriodData = periodEntries.some(({ ledger, entry }) => {
    if (ledger.kind === "category") return ["inflow", "outflow", "saving"].includes(entry.kind);
    return (
      entry.kind === "expense" &&
      (entry.shares.find((share) => share.userId === myId)?.owed ?? 0n) > 0n
    );
  });

  const openReport = () => {
    setReportFrom(dateInput(range.from));
    setReportTo(dateInput(range.to));
    setReportOpen(true);
  };

  type DashboardReportRow = {
    ledger: (typeof allEntries)[number]["ledger"];
    entry: (typeof allEntries)[number]["entry"];
    amountMinor: bigint;
    reportCategory: string;
    reportType: (typeof allEntries)[number]["entry"]["kind"];
    reportCategoryType: (typeof allEntries)[number]["ledger"]["categoryType"];
  };
  const reportRows: DashboardReportRow[] = allEntries
    .flatMap(({ ledger, entry }): DashboardReportRow[] => {
      const date = new Date(entry.occurredAt);
      if (date < new Date(reportFrom + "T00:00:00") || date > new Date(reportTo + "T23:59:59.999"))
        return [];
      if (ledger.kind === "category" && ["inflow", "outflow", "saving"].includes(entry.kind)) {
        return [
          {
            ledger,
            entry,
            amountMinor: entry.amount,
            reportCategory: ledger.name,
            reportType: entry.kind,
            reportCategoryType: ledger.categoryType,
          },
        ];
      }
      if (ledger.kind !== "category" && entry.kind === "expense") {
        const share = entry.shares.find((item) => item.userId === myId)?.owed ?? 0n;
        if (share > 0n) {
          return [
            {
              ledger,
              entry,
              amountMinor: share,
              reportCategory: `Splitshare · ${ledger.name}`,
              reportType: "outflow",
              reportCategoryType: "outflow",
            },
          ];
        }
      }
      return [];
    })
    .sort((a, b) => a.entry.occurredAt.localeCompare(b.entry.occurredAt));

  const downloadReport = () => {
    if (!reportFrom || !reportTo || reportFrom > reportTo) return;
    const rows = reportRows.map(
      ({ entry, amountMinor, reportCategory, reportType, reportCategoryType }) => ({
        date: new Date(entry.occurredAt).toLocaleString("en-IN"),
        category: reportCategory,
        note: entry.note ?? "",
        type: reportType,
        amount: formatMoney(amountMinor, entry.currency),
        amountMinor,
        categoryType: reportCategoryType,
      }),
    );
    const inflow = rows
      .filter((row) => row.type === "inflow" && row.categoryType !== "savings")
      .reduce<bigint>((sum, row) => sum + row.amountMinor, 0n);
    const outflow = rows
      .filter((row) => row.type === "outflow" && row.categoryType !== "savings")
      .reduce((sum, row) => sum + row.amountMinor, 0n);
    const savings = rows
      .filter((row) => row.categoryType === "savings" || row.type === "saving")
      .reduce((sum, row) => sum + row.amountMinor, 0n);
    const netAmount = inflow - outflow - savings;
    if (reportFormat === "csv") {
      const quote = (value: string) => {
        const safeValue = /^[=+@\\-]/.test(value) ? "'" + value : value;
        return '"' + safeValue.replaceAll('"', '""') + '"';
      };
      const cleanNote = (value: string) =>
        value
          .replace(/<br\s*\/?\s*>/gi, " ")
          .replace(/<\/?(?:div|p|span)>/gi, " ")
          .replace(/\s+/g, " ")
          .trim();
      const csvRows = [
        ["sep=,"],
        ["Cashflow report"],
        ["Account", profile.data?.name ?? "Account"],
        ["Date range", reportFrom + " to " + reportTo],
        [],
        ["Summary"],
        ["Metric", "Amount"],
        ["Inflow", formatMoney(inflow, currency)],
        ["Outflow", formatMoney(outflow, currency)],
        ["Savings", formatMoney(savings, currency)],
        ["Net balance", formatMoney(netAmount, currency)],
        ["Transactions", String(rows.length)],
        [],
        ["Transactions"],
        ["Date", "Category", "Type", "Note", "Amount"],
        ...rows.map((row) => [row.date, row.category, row.type, cleanNote(row.note), row.amount]),
      ];
      const csv = ["sep=,", ...csvRows.slice(1).map((row) => row.map(quote).join(","))].join(
        "\r\n",
      );
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `cashflow-report-${reportFrom}-to-${reportTo}.csv`;
      anchor.style.display = "none";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      const escapeHtml = (value: string) => {
        const replacements: Record<string, string> = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        };
        return value.replace(/[&<>"']/g, (char) => replacements[char] ?? char);
      };
      const sectionTable = (title: string, selected: typeof rows) => {
        const sectionRows = selected
          .map(
            (row) =>
              `<tr><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.category)}</td><td>${escapeHtml(row.note)}</td><td class="amount">${escapeHtml(row.amount)}</td></tr>`,
          )
          .join("");
        const subtotal = selected.reduce((sum, row) => sum + row.amountMinor, 0n);
        return `<h2>${title}</h2><table><thead><tr><th>Date</th><th>Category</th><th>Note</th><th class="amount">Amount</th></tr></thead><tbody>${sectionRows || '<tr><td colspan="4">No entries</td></tr>'}</tbody><tfoot><tr><th colspan="3">Subtotal</th><th class="amount">${escapeHtml(formatMoney(subtotal, currency))}</th></tr></tfoot></table>`;
      };
      const inflowRows = rows.filter(
        (row) => row.type === "inflow" && row.categoryType !== "savings",
      );
      const outflowRows = rows.filter(
        (row) => row.type === "outflow" && row.categoryType !== "savings",
      );
      const savingsRows = rows.filter(
        (row) => row.categoryType === "savings" || row.type === "saving",
      );
      const printWindow = window.open("", "_blank", "width=900,height=700");
      if (!printWindow) return;
      printWindow.document.write(`<!doctype html><html><head><title>Cashflow report</title><style>
        body{font:14px Arial,sans-serif;color:#171717;padding:36px}h1{font-size:24px;margin:0 0 6px}
        .muted{color:#666;margin:0 0 24px}.totals{display:flex;gap:24px;margin:22px 0}
        .total{padding:12px 16px;border:1px solid #ddd;border-radius:10px;flex:1}.total b{display:block;font-size:17px;margin-top:6px}
        table{width:100%;border-collapse:collapse;margin-top:18px}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #ddd}
        th{background:#f3f3f3}.amount{text-align:right;white-space:nowrap}
        @media print{body{padding:0}.total{break-inside:avoid}}
      </style></head><body><h1>Cashflow report</h1><p class="muted">${escapeHtml(profile.data?.name ?? "Account")} · ${escapeHtml(reportFrom)} to ${escapeHtml(reportTo)}</p>
      <div class="totals"><div class="total">Inflow<b>${escapeHtml(formatMoney(inflow, currency))}</b></div><div class="total">Outflow<b>${escapeHtml(formatMoney(outflow, currency))}</b></div><div class="total">Savings<b>${escapeHtml(formatMoney(savings, currency))}</b></div><div class="total">Net<b>${escapeHtml(formatMoney(netAmount, currency))}</b></div></div>
       ${sectionTable("Inflow", inflowRows)} ${sectionTable("Outflow", outflowRows)} ${sectionTable("Savings", savingsRows)}
      <script>window.addEventListener('load',()=>window.print())</script></body></html>`);
      printWindow.document.close();
    }
    setReportOpen(false);
  };

  if (loading)
    return (
      <section
        className="flex-1 space-y-6 overflow-y-auto p-6 lg:p-9"
        aria-label="Dashboard"
        aria-busy="true"
      >
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-muted animate-pulse" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="h-80 rounded-2xl bg-muted animate-pulse" />
          <div className="h-80 rounded-2xl bg-muted animate-pulse" />
        </div>
      </section>
    );
  if (error)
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
              for (const query of entriesQueries) void query.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      </section>
    );

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto bg-background p-4 sm:gap-7 sm:p-7 lg:p-9"
      aria-label="Dashboard"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary">Your financial snapshot</p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight">
            Welcome {firstName(profile.data?.name)}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A clear view of your money, all in one place.
          </p>
        </div>
        <Button onClick={openReport} variant="outline" className="gap-2">
          <DownloadIcon className="size-4" /> Download report
        </Button>
      </header>

      <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" aria-label="Dashboard period">
            {PERIODS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={period === option.value}
                onClick={() => setPeriod(option.value)}
                className={`min-h-10 rounded-xl px-3 text-sm font-medium transition-colors ${period === option.value ? "bg-chip-active text-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <CalendarDaysIcon className="size-4 text-muted-foreground" aria-hidden />
            <label className="sr-only" htmlFor="dashboard-from">
              Start date
            </label>
            <input
              id="dashboard-from"
              type="date"
              value={dateInput(range.from)}
              onChange={(event) => {
                setCustomFrom(event.target.value);
                setPeriod("custom");
              }}
              className="h-10 min-w-0 rounded-lg border border-border bg-muted px-2 text-foreground"
            />
            <span className="text-muted-foreground">to</span>
            <label className="sr-only" htmlFor="dashboard-to">
              End date
            </label>
            <input
              id="dashboard-to"
              type="date"
              value={dateInput(range.to)}
              onChange={(event) => {
                setCustomTo(event.target.value);
                setPeriod("custom");
              }}
              className="h-10 min-w-0 rounded-lg border border-border bg-muted px-2 text-foreground"
            />
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Showing {dateLabel(range.from)} – {dateLabel(range.to)} · {periodLabel}
        </p>
      </div>

      {!hasPeriodData ? (
        <div className="rounded-2xl border border-border/80 bg-card p-8">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <WalletIcon />
              </EmptyMedia>
              <EmptyTitle>No money activity in this period</EmptyTitle>
              <EmptyDescription>
                Add your first transaction to see your income, spending and savings insights here.
              </EmptyDescription>
            </EmptyHeader>
            <Link
              to="/money"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              <PlusIcon className="size-4" /> Add your first transaction
            </Link>
          </Empty>
        </div>
      ) : (
        <>
          <div className="grid min-w-0 gap-4 sm:grid-cols-3">
            <SummaryCard
              title="Inflow"
              amount={formatMoney(totals.inflow, currency)}
              note="Money received"
              icon={<ArrowDownLeftIcon className="size-5" />}
              tone="green"
            />
            <SummaryCard
              title="Outflow"
              amount={formatMoney(totals.outflow, currency)}
              note="Money spent"
              icon={<ArrowUpRightIcon className="size-5" />}
              tone="red"
            />
            <SummaryCard
              title="Savings"
              amount={formatMoney(totals.savings, currency)}
              note="Money set aside"
              icon={<PiggyBankIcon className="size-5" />}
              tone="teal"
            />
          </div>

          <div className="grid min-w-0 gap-5 2xl:grid-cols-2">
            <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
              <div>
                <h2 className="text-lg font-semibold">Overview</h2>
                <p className="mt-1 text-sm text-muted-foreground">Your money across this period</p>
              </div>
              <div className="mt-5 grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,0.8fr)]">
                <div className="relative mx-auto h-56 w-full max-w-xs">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={overviewData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="64%"
                        outerRadius="88%"
                        paddingAngle={3}
                        stroke="none"
                        onClick={(_, index) => {
                          const selected = overviewData[index];
                          if (selected) setBreakdownType(selected.type);
                        }}
                      >
                        {overviewData.map((item) => (
                          <Cell
                            key={item.name}
                            fill={item.color}
                            className="cursor-pointer outline-none"
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) =>
                          formatMoney(BigInt(Math.round(Number(value))), currency)
                        }
                        contentStyle={{
                          background: "var(--cf-color-surface-raised)",
                          border: "1px solid var(--cf-color-border)",
                          borderRadius: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xs text-muted-foreground">Total movement</span>
                    <strong className="mt-1 text-xl tabular-nums">
                      {formatMoney(overviewTotal, currency)}
                    </strong>
                  </div>
                </div>
                <div className="space-y-3">
                  {(["inflow", "outflow", "savings"] as const).map((type) => {
                    const item = overviewData.find((row) => row.type === type);
                    const amount =
                      type === "inflow"
                        ? totals.inflow
                        : type === "outflow"
                          ? totals.outflow
                          : totals.savings;
                    const percent =
                      overviewTotal > 0n ? Number((amount * 10000n) / overviewTotal) / 100 : 0;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setBreakdownType(type)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl p-2 text-left transition-colors hover:bg-muted ${breakdownType === type ? "bg-muted" : ""}`}
                      >
                        <span className="flex min-w-0 items-center gap-2 text-sm">
                          <span
                            className="size-3 shrink-0 rounded-full"
                            style={{ background: item?.color ?? "var(--cf-color-muted)" }}
                          />
                          {type === "inflow"
                            ? "Inflow"
                            : type === "outflow"
                              ? "Outflow"
                              : "Savings"}
                        </span>
                        <span className="shrink-0 text-right">
                          <strong className="block text-sm tabular-nums">
                            {Math.round(percent * 10) / 10}%
                          </strong>
                          <small className="text-muted-foreground">
                            {formatMoney(amount, currency)}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="mt-4 rounded-xl bg-muted/60 p-4">
                <p className="text-sm text-muted-foreground">Net balance</p>
                <p
                  className={`mt-1 text-2xl font-bold tabular-nums ${net >= 0n ? "text-inflow" : "text-outflow"}`}
                >
                  {formatMoney(net, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Inflow − Outflow − Savings</p>
              </div>
            </section>

            <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Category breakdown</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    See where money is coming from or going
                  </p>
                </div>
                <div
                  className="inline-flex rounded-xl bg-muted p-1"
                  role="group"
                  aria-label="Breakdown type"
                >
                  {(["outflow", "inflow", "savings"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={breakdownType === type}
                      onClick={() => setBreakdownType(type)}
                      className={`min-h-9 rounded-lg px-2.5 text-xs font-medium capitalize ${breakdownType === type ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
              {breakdown.length ? (
                <div className="mt-4 grid items-center gap-4 sm:grid-cols-[minmax(8rem,0.8fr)_minmax(0,1fr)]">
                  <div className="relative mx-auto h-48 w-full max-w-[13rem]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={breakdown.map((item) => ({ ...item, value: Number(item.total) }))}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="55%"
                          outerRadius="88%"
                          paddingAngle={2}
                          stroke="none"
                          onClick={(_, index) => {
                            const selected = breakdown[index];
                            if (selected?.id === "splitshare") {
                              void navigate({ to: "/splitshare" });
                            } else if (selected && selected.id !== "other") {
                              void navigate({
                                to: "/l/$ledgerId",
                                params: { ledgerId: selected.id },
                              });
                            }
                          }}
                        >
                          {breakdown.map((item, index) => (
                            <Cell key={item.id} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) =>
                            formatMoney(BigInt(Math.round(Number(value))), currency)
                          }
                          contentStyle={{
                            background: "var(--cf-color-surface-raised)",
                            border: "1px solid var(--cf-color-border)",
                            borderRadius: 12,
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xs text-muted-foreground">Total</span>
                      <strong className="text-base tabular-nums">
                        {formatMoney(breakdownTotal, currency)}
                      </strong>
                    </div>
                  </div>
                  <div className="max-h-52 space-y-1 overflow-y-auto">
                    {breakdown.map((item, index) => {
                      const percent =
                        breakdownTotal > 0n
                          ? Number((item.total * 10000n) / breakdownTotal) / 100
                          : 0;
                      const content = (
                        <>
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ background: COLORS[index % COLORS.length] }}
                            />
                            <span className="truncate">
                              {item.icon ? item.icon + " " : ""}
                              {item.name}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <strong className="block tabular-nums">
                              {formatMoney(item.total, currency)}
                            </strong>
                            <small className="text-muted-foreground">
                              {Math.round(percent * 10) / 10}%
                            </small>
                          </span>
                        </>
                      );
                      return item.id === "other" ? (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm"
                        >
                          {content}
                        </div>
                      ) : (
                        <Link
                          key={item.id}
                          to="/l/$ledgerId"
                          params={{ ledgerId: item.id }}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm hover:bg-muted"
                        >
                          {content}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <Empty className="mt-5 min-h-48">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ChartNoAxesColumnIncreasingIcon />
                    </EmptyMedia>
                    <EmptyTitle>No {breakdownType} categories yet</EmptyTitle>
                    <EmptyDescription>
                      Transactions in your categories will appear here.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <ChartNoAxesColumnIncreasingIcon className="size-5" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold">Monthly cash flow</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Income compared with spending · last 6 months
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-2">
                  <i className="size-2.5 rounded-sm bg-inflow" />
                  Inflow
                </span>
                <span className="inline-flex items-center gap-2">
                  <i className="size-2.5 rounded-sm bg-outflow" />
                  Outflow
                </span>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-6 gap-2 sm:gap-5">
              {trend.map((item) => (
                <div key={item.label} className="flex min-w-0 flex-col items-center gap-3">
                  <div className="flex h-36 w-full items-end justify-center gap-1 rounded-lg bg-muted/30 px-1">
                    <div
                      className="w-3 rounded-t-md bg-inflow sm:w-5"
                      style={{
                        height: `${item.inflow > 0n ? Math.max(3, Number((item.inflow * 100n) / maxTrend)) : 0}%`,
                      }}
                      title={`Inflow ${formatMoney(item.inflow, currency)}`}
                    />
                    <div
                      className="w-3 rounded-t-md bg-outflow sm:w-5"
                      style={{
                        height: `${item.outflow > 0n ? Math.max(3, Number((item.outflow * 100n) / maxTrend)) : 0}%`,
                      }}
                      title={`Outflow ${formatMoney(item.outflow, currency)}`}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">{item.label}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/30 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-background text-primary">
            <WalletIcon className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">Personal money overview</p>
            <p className="text-xs text-muted-foreground">
              Includes personal category entries and your allocated share of friend and group
              expenses in {currency}.
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={openReport} className="gap-2">
          <DownloadIcon className="size-4" /> Export report
        </Button>
      </footer>

      {reportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReportOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="report-title" className="text-xl font-semibold">
                  Download report
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose a date range and file format.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Close report dialog"
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
              >
                ×
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm">
                From
                <input
                  type="date"
                  value={reportFrom}
                  max={reportTo || undefined}
                  onChange={(event) => setReportFrom(event.target.value)}
                  className="h-11 w-full rounded-xl border border-border bg-muted px-3"
                />
              </label>
              <label className="space-y-1 text-sm">
                To
                <input
                  type="date"
                  value={reportTo}
                  min={reportFrom || undefined}
                  onChange={(event) => setReportTo(event.target.value)}
                  className="h-11 w-full rounded-xl border border-border bg-muted px-3"
                />
              </label>
            </div>
            <div className="mt-5 space-y-2">
              <p className="text-sm font-medium">File format</p>
              <p className="text-xs text-muted-foreground">
                {reportFormat === "pdf"
                  ? "Your browser's print window will open. Choose Save as PDF to save the report to your computer."
                  : "The CSV downloads as a spreadsheet file with separate columns and rows."}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={reportFormat === "pdf"}
                  onClick={() => setReportFormat("pdf")}
                  className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left ${reportFormat === "pdf" ? "border-primary bg-primary/10" : "border-border"}`}
                >
                  <FileTextIcon className="size-5" />
                  <span>
                    <strong className="block text-sm">PDF</strong>
                    <small className="text-muted-foreground">Printable report</small>
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={reportFormat === "csv"}
                  onClick={() => setReportFormat("csv")}
                  className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left ${reportFormat === "csv" ? "border-primary bg-primary/10" : "border-border"}`}
                >
                  <FileSpreadsheetIcon className="size-5" />
                  <span>
                    <strong className="block text-sm">CSV</strong>
                    <small className="text-muted-foreground">Spreadsheet data</small>
                  </span>
                </button>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={downloadReport}
                disabled={!reportFrom || !reportTo || reportFrom > reportTo}
                className="gap-2"
              >
                <DownloadIcon className="size-4" /> Download
              </Button>
            </div>
          </section>
        </div>
      )}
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
    green: "bg-inflow/10 text-inflow",
    red: "bg-outflow/10 text-outflow",
    teal: "bg-savings/10 text-savings",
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
