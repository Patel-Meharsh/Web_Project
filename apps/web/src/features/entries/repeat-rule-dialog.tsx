import type { CreateRecurringRuleInput } from "@cashflow/shared";
import { money } from "@cashflow/shared";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { useCreateRecurringRule } from "./queries";
import { useEffect, useState, type FormEvent } from "react";

type Schedule = CreateRecurringRuleInput["schedule"];
type Kind = "inflow" | "outflow" | "saving";
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function RepeatRuleDialog({
  open,
  onOpenChange,
  ledgerId,
  currency,
  kind,
  amount,
  note,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ledgerId: string;
  currency: string;
  kind: Kind;
  amount: string;
  note: string;
  onCreated?: () => void;
}) {
  const now = new Date();
  const [repeatAmount, setRepeatAmount] = useState(amount);
  const [repeatKind, setRepeatKind] = useState<Kind>(kind);
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly" | "yearly">("monthly");
  const [weekday, setWeekday] = useState(String(now.getDay()));
  const [monthDay, setMonthDay] = useState(String(now.getDate()));
  const [lastDay, setLastDay] = useState(false);
  const [yearMonth, setYearMonth] = useState(String(now.getMonth() + 1));
  const [yearDay, setYearDay] = useState(String(now.getDate()));
  const [startDate, setStartDate] = useState(today());
  const [endMode, setEndMode] = useState<"never" | "date" | "count">("never");
  const [endDate, setEndDate] = useState(today());
  const [occurrenceCount, setOccurrenceCount] = useState("12");
  const create = useCreateRecurringRule();
  const parsedAmount = money.parse(repeatAmount, currency);

  // This effect intentionally resets editable form values whenever the dialog opens.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (open) {
      setRepeatAmount(amount);
      setRepeatKind(kind);
    }
  }, [open, amount, kind]);
  /* eslint-enable react-hooks/set-state-in-effect */
  const schedule: Schedule =
    frequency === "daily"
      ? { frequency: "daily" }
      : frequency === "weekly"
        ? { frequency: "weekly", weekday: Number(weekday) }
        : frequency === "monthly"
          ? { frequency: "monthly", dayOfMonth: lastDay ? undefined : Number(monthDay), lastDay }
          : { frequency: "yearly", month: Number(yearMonth), dayOfMonth: Number(yearDay) };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!parsedAmount || parsedAmount <= 0n) return;
    const input: CreateRecurringRuleInput = {
      ledgerId,
      kind: repeatKind,
      amount: parsedAmount.toString(),
      currency,
      note: note.trim() || null,
      schedule,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      startDate,
      ...(endMode === "date" ? { endDate } : {}),
      ...(endMode === "count" ? { occurrenceLimit: Number(occurrenceCount) } : {}),
    };
    create.mutate(input, {
      onSuccess: () => {
        onOpenChange(false);
        onCreated?.();
      },
    });
  };

  const field =
    "h-10 w-full rounded-input border border-border bg-surface-raised px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Repeat transaction</DialogTitle>
          <DialogDescription>
            Cashflow will add the first transaction now, then create each scheduled entry at 6:00 AM
            in your time zone.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor="repeat-amount">
              Amount
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-primary">
                ₹
              </span>
              <input
                id="repeat-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Enter amount"
                value={repeatAmount}
                onChange={(event) => setRepeatAmount(event.target.value)}
                aria-invalid={repeatAmount.trim() !== "" && (!parsedAmount || parsedAmount <= 0n)}
                className={`${field} pl-8`}
                required
              />
            </div>
            {repeatAmount.trim() !== "" && (!parsedAmount || parsedAmount <= 0n) && (
              <p className="text-xs text-destructive">Enter an amount greater than zero.</p>
            )}
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor="repeat-kind">
              Transaction type
            </label>
            <select
              id="repeat-kind"
              className={field}
              value={repeatKind}
              onChange={(event) => setRepeatKind(event.target.value as Kind)}
            >
              <option value="inflow">Income</option>
              <option value="outflow">Expense</option>
              <option value="saving">Savings</option>
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor="repeat-frequency">
              Repeat
            </label>
            <select
              id="repeat-frequency"
              className={field}
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as typeof frequency)}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          {frequency === "weekly" && (
            <div className="grid gap-1.5">
              <label className="text-sm font-medium" htmlFor="repeat-weekday">
                Day of week
              </label>
              <select
                id="repeat-weekday"
                className={field}
                value={weekday}
                onChange={(event) => setWeekday(event.target.value)}
              >
                {weekdays.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
          )}
          {frequency === "monthly" && (
            <div className="grid gap-1.5">
              <label className="text-sm font-medium" htmlFor="repeat-monthday">
                Day of month
              </label>
              <select
                id="repeat-monthday"
                className={field}
                value={lastDay ? "last" : monthDay}
                onChange={(event) => {
                  setLastDay(event.target.value === "last");
                  if (event.target.value !== "last") setMonthDay(event.target.value);
                }}
              >
                {Array.from({ length: 31 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
                <option value="last">Last day of the month</option>
              </select>
            </div>
          )}
          {frequency === "yearly" && (
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1.5 text-sm font-medium">
                Month
                <select
                  className={field}
                  value={yearMonth}
                  onChange={(event) => setYearMonth(event.target.value)}
                >
                  {months.map((month, index) => (
                    <option key={month} value={index + 1}>
                      {month}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Day
                <input
                  className={field}
                  type="number"
                  min="1"
                  max="31"
                  value={yearDay}
                  onChange={(event) => setYearDay(event.target.value)}
                />
              </label>
            </div>
          )}
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor="repeat-start">
              Start date
            </label>
            <Input
              id="repeat-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              required
            />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor="repeat-end-mode">
              Ends
            </label>
            <select
              id="repeat-end-mode"
              className={field}
              value={endMode}
              onChange={(event) => setEndMode(event.target.value as typeof endMode)}
            >
              <option value="never">Never</option>
              <option value="date">On a date</option>
              <option value="count">After a number of entries</option>
            </select>
          </div>
          {endMode === "date" && (
            <label className="grid gap-1.5 text-sm font-medium">
              End date
              <Input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                required
              />
            </label>
          )}
          {endMode === "count" && (
            <label className="grid gap-1.5 text-sm font-medium">
              Number of entries
              <Input
                type="number"
                min="1"
                max="10000"
                value={occurrenceCount}
                onChange={(event) => setOccurrenceCount(event.target.value)}
                required
              />
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                !parsedAmount ||
                parsedAmount <= 0n ||
                create.isPending ||
                (endMode === "count" &&
                  (!Number.isInteger(Number(occurrenceCount)) ||
                    Number(occurrenceCount) < 1 ||
                    Number(occurrenceCount) > 10000))
              }
            >
              {create.isPending ? "Creating…" : "Create repeat"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
