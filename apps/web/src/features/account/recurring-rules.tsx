import { money, type RecurringRule, type UpdateRecurringRuleInput } from "@cashflow/shared";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import {
  useDeleteRecurringRule,
  useRecurringRules,
  useUpdateRecurringRule,
} from "@/features/entries";
import { PencilIcon, PauseIcon, PlayIcon, Repeat2Icon, Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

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

function scheduleLabel(rule: RecurringRule) {
  const schedule = rule.schedule;
  if (schedule.frequency === "daily") return "Every day";
  if (schedule.frequency === "weekly") return `Every ${weekdays[schedule.weekday]}`;
  if (schedule.frequency === "monthly")
    return schedule.lastDay
      ? "Last day of every month"
      : `Day ${schedule.dayOfMonth} of every month`;
  return `Every year · ${months[schedule.month - 1]} ${schedule.dayOfMonth}`;
}

function EditRuleDialog({ rule, onClose }: { rule: RecurringRule; onClose: () => void }) {
  const update = useUpdateRecurringRule();
  const [amount, setAmount] = useState(
    rule ? money.toNumber(rule.amount, rule.currency).toString() : "",
  );
  const [note, setNote] = useState(rule?.note ?? "");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly" | "yearly">(
    rule?.schedule.frequency ?? "monthly",
  );
  const [weekday, setWeekday] = useState(
    String(rule?.schedule.frequency === "weekly" ? rule.schedule.weekday : 1),
  );
  const [day, setDay] = useState(
    String(
      rule?.schedule.frequency === "monthly" || rule?.schedule.frequency === "yearly"
        ? rule.schedule.dayOfMonth
        : 1,
    ),
  );
  const [lastDay, setLastDay] = useState(
    rule?.schedule.frequency === "monthly" ? rule.schedule.lastDay : false,
  );
  const [month, setMonth] = useState(
    String(rule?.schedule.frequency === "yearly" ? rule.schedule.month : 1),
  );
  const [endDate, setEndDate] = useState(rule?.endDate ?? "");
  const [count, setCount] = useState(rule?.occurrenceLimit?.toString() ?? "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!rule) return;
    const parsed = money.parse(amount, rule.currency);
    if (!parsed || parsed <= 0n) return;
    const schedule: UpdateRecurringRuleInput["schedule"] =
      frequency === "daily"
        ? { frequency: "daily" }
        : frequency === "weekly"
          ? { frequency: "weekly", weekday: Number(weekday) }
          : frequency === "monthly"
            ? { frequency: "monthly", dayOfMonth: lastDay ? undefined : Number(day), lastDay }
            : { frequency: "yearly", month: Number(month), dayOfMonth: Number(day) };
    update.mutate(
      {
        id: rule.id,
        input: {
          amount: parsed.toString(),
          note: note.trim() || null,
          schedule,
          endDate: endDate || null,
          occurrenceLimit: count.trim() ? Number(count) : null,
        },
      },
      { onSuccess: onClose },
    );
  };

  const field =
    "h-10 w-full rounded-input border border-border bg-surface-raised px-3 text-sm text-foreground";
  return (
    <Dialog
      open={!!rule}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit recurring transaction</DialogTitle>
          <DialogDescription>
            Changes apply to future entries only. Transactions already created will not change.
          </DialogDescription>
        </DialogHeader>
        {rule && (
          <form onSubmit={submit} className="grid gap-3">
            <label className="grid gap-1.5 text-sm font-medium">
              Amount (₹)
              <Input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Note
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={2000}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Repeat
              <select
                className={field}
                value={frequency}
                onChange={(event) => setFrequency(event.target.value as typeof frequency)}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
            {frequency === "weekly" && (
              <label className="grid gap-1.5 text-sm font-medium">
                Day of week
                <select
                  className={field}
                  value={weekday}
                  onChange={(event) => setWeekday(event.target.value)}
                >
                  {weekdays.map((value, index) => (
                    <option key={value} value={index}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {frequency === "monthly" && (
              <label className="grid gap-1.5 text-sm font-medium">
                Day of month
                <select
                  className={field}
                  value={lastDay ? "last" : day}
                  onChange={(event) => {
                    setLastDay(event.target.value === "last");
                    if (event.target.value !== "last") setDay(event.target.value);
                  }}
                >
                  {Array.from({ length: 31 }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1}
                    </option>
                  ))}
                  <option value="last">Last day</option>
                </select>
              </label>
            )}
            {frequency === "yearly" && (
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1.5 text-sm font-medium">
                  Month
                  <select
                    className={field}
                    value={month}
                    onChange={(event) => setMonth(event.target.value)}
                  >
                    {months.map((value, index) => (
                      <option key={value} value={index + 1}>
                        {value}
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
                    value={day}
                    onChange={(event) => setDay(event.target.value)}
                  />
                </label>
              </div>
            )}
            <label className="grid gap-1.5 text-sm font-medium">
              End date (optional)
              <Input
                type="date"
                min={rule.startDate}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Stop after this many entries (optional)
              <Input
                type="number"
                min="1"
                max="10000"
                value={count}
                onChange={(event) => setCount(event.target.value)}
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  update.isPending ||
                  !money.parse(amount, rule.currency) ||
                  (count !== "" &&
                    (!Number.isInteger(Number(count)) ||
                      Number(count) < 1 ||
                      Number(count) > 10000))
                }
              >
                {update.isPending ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RecurringRulesPanel({ targetRuleId }: { targetRuleId?: string }) {
  const rules = useRecurringRules();
  const update = useUpdateRecurringRule();
  const remove = useDeleteRecurringRule();
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const handledTarget = useRef<string | null>(null);
  const items = rules.data ?? [];

  useEffect(() => {
    if (!targetRuleId || handledTarget.current === targetRuleId || !rules.data) return;
    const target = rules.data.find((rule) => rule.id === targetRuleId);
    if (!target) return;
    handledTarget.current = targetRuleId;
    const timer = window.setTimeout(() => setEditing(target), 0);
    return () => window.clearTimeout(timer);
  }, [targetRuleId, rules.data]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Repeat2Icon className="size-4 text-primary" />
          Recurring transactions
        </CardTitle>
        <CardDescription>Manage automatic entries for your categories.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {rules.isPending ? (
          <p className="text-sm text-muted-foreground">Loading recurring rules…</p>
        ) : rules.isError ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Could not load recurring rules.</p>
            <Button variant="outline" size="sm" onClick={() => void rules.refetch()}>
              Retry
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No recurring transactions yet. Choose “Repeat transaction” while adding a category
            transaction.
          </p>
        ) : (
          items.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-wrap items-center gap-3 border-b border-border/60 pb-3 last:border-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{rule.note || rule.ledgerName}</p>
                <p className="text-xs text-muted-foreground">
                  {rule.ledgerName} · {scheduleLabel(rule)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {money.format(rule.amount, rule.currency)} ·{" "}
                  {rule.status === "active"
                    ? rule.nextRunAt
                      ? `Next ${new Date(rule.nextRunAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`
                      : "Scheduled"
                    : rule.status === "paused"
                      ? "Paused"
                      : "Completed"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit recurring rule"
                  onClick={() => setEditing(rule)}
                >
                  <PencilIcon className="size-4" />
                </Button>
                {rule.status !== "completed" && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={
                      rule.status === "paused" ? "Resume recurring rule" : "Pause recurring rule"
                    }
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate({
                        id: rule.id,
                        input: { status: rule.status === "paused" ? "active" : "paused" },
                      })
                    }
                  >
                    {rule.status === "paused" ? (
                      <PlayIcon className="size-4" />
                    ) : (
                      <PauseIcon className="size-4" />
                    )}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete recurring rule"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Delete this recurring rule? Past transactions will stay in your category.",
                      )
                    )
                      remove.mutate(rule.id);
                  }}
                >
                  <Trash2Icon className="size-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
      {editing && (
        <EditRuleDialog key={editing.id} rule={editing} onClose={() => setEditing(null)} />
      )}
    </Card>
  );
}
