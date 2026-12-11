import { sql, type Kysely } from "kysely";
import { createHash } from "node:crypto";
import type { DB, RecurringRules } from "./db/types";

export type RecurringSchedule =
  | { frequency: "daily" }
  | { frequency: "weekly"; weekday: number }
  | { frequency: "monthly"; dayOfMonth?: number; lastDay: boolean }
  | { frequency: "yearly"; month: number; dayOfMonth: number };

type LocalDate = { year: number; month: number; day: number };

function localParts(
  date: Date,
  timezone: string,
): LocalDate & { hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return {
    year: value.year!,
    month: value.month!,
    day: value.day!,
    hour: value.hour!,
    minute: value.minute!,
    second: value.second!,
  };
}

export function localDateString(date: Date, timezone: string): string {
  const p = localParts(date, timezone);
  return `${p.year.toString().padStart(4, "0")}-${p.month.toString().padStart(2, "0")}-${p.day.toString().padStart(2, "0")}`;
}

function dateParts(value: string): LocalDate {
  const [year, month, day] = value.split("-").map(Number);
  return { year: year!, month: month!, day: day! };
}

function dateString(value: LocalDate): string {
  return `${value.year.toString().padStart(4, "0")}-${value.month.toString().padStart(2, "0")}-${value.day.toString().padStart(2, "0")}`;
}

function addDays(value: LocalDate, days: number): LocalDate {
  const date = new Date(Date.UTC(value.year, value.month - 1, value.day + days));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Converts a wall-clock time in an IANA timezone to an absolute instant. */
export function zonedDateTime(date: string, hour: number, timezone: string): Date {
  const p = dateParts(date);
  const target = Date.UTC(p.year, p.month - 1, p.day, hour, 0, 0);
  let guess = target;
  for (let i = 0; i < 4; i += 1) {
    const actual = localParts(new Date(guess), timezone);
    const represented = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    );
    guess += target - represented;
  }
  return new Date(guess);
}

function candidateForMonth(
  schedule: Extract<RecurringSchedule, { frequency: "monthly" }>,
  year: number,
  month: number,
): LocalDate {
  const last = daysInMonth(year, month);
  return {
    year,
    month,
    day: schedule.lastDay ? last : Math.min(schedule.dayOfMonth ?? last, last),
  };
}

/** Returns the next 06:00 local occurrence strictly after the supplied instant. */
export function nextRecurringAt(schedule: RecurringSchedule, after: Date, timezone: string): Date {
  const local = localParts(after, timezone);
  const today = { year: local.year, month: local.month, day: local.day };
  let candidate: LocalDate;

  if (schedule.frequency === "daily") {
    candidate = today;
    let result = zonedDateTime(dateString(candidate), 6, timezone);
    if (result <= after) {
      candidate = addDays(today, 1);
      result = zonedDateTime(dateString(candidate), 6, timezone);
    }
    return result;
  }

  if (schedule.frequency === "weekly") {
    const weekday = new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay();
    const delta = (schedule.weekday - weekday + 7) % 7;
    candidate = addDays(today, delta);
    let result = zonedDateTime(dateString(candidate), 6, timezone);
    if (result <= after) {
      candidate = addDays(candidate, 7);
      result = zonedDateTime(dateString(candidate), 6, timezone);
    }
    return result;
  }

  if (schedule.frequency === "monthly") {
    candidate = candidateForMonth(schedule, today.year, today.month);
    let result = zonedDateTime(dateString(candidate), 6, timezone);
    if (result <= after) {
      const nextMonth =
        today.month === 12
          ? { year: today.year + 1, month: 1 }
          : { year: today.year, month: today.month + 1 };
      candidate = candidateForMonth(schedule, nextMonth.year, nextMonth.month);
      result = zonedDateTime(dateString(candidate), 6, timezone);
    }
    return result;
  }

  candidate = {
    year: today.year,
    month: schedule.month,
    day: Math.min(schedule.dayOfMonth, daysInMonth(today.year, schedule.month)),
  };
  let result = zonedDateTime(dateString(candidate), 6, timezone);
  if (result <= after) {
    const year = today.year + 1;
    candidate = {
      year,
      month: schedule.month,
      day: Math.min(schedule.dayOfMonth, daysInMonth(year, schedule.month)),
    };
    result = zonedDateTime(dateString(candidate), 6, timezone);
  }
  return result;
}

export function recurringLabel(schedule: RecurringSchedule): string {
  if (schedule.frequency === "daily") return "Repeats every day";
  if (schedule.frequency === "weekly") {
    const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
      schedule.weekday
    ]!;
    return `Repeats every ${weekday}`;
  }
  if (schedule.frequency === "monthly") {
    if (schedule.lastDay) return "Repeats on the last day of each month";
    const day = schedule.dayOfMonth ?? 1;
    const suffix =
      day % 10 === 1 && day !== 11
        ? "st"
        : day % 10 === 2 && day !== 12
          ? "nd"
          : day % 10 === 3 && day !== 13
            ? "rd"
            : "th";
    return `Repeats monthly on the ${day}${suffix}`;
  }
  const date = new Date(Date.UTC(2024, schedule.month - 1, schedule.dayOfMonth));
  return `Repeats yearly on ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(date)}`;
}

export function recurringIdempotencyKey(ruleId: string, occurrence: Date): string {
  const digest = createHash("sha256")
    .update(`${ruleId}:${occurrence.toISOString()}`)
    .digest("hex")
    .slice(0, 48);
  return `recurring:${digest}`;
}

export async function materializeDueRecurring(db: Kysely<DB>, now = new Date()): Promise<number> {
  const dueRules = await db
    .selectFrom("recurring_rules")
    .select("id")
    .where("status", "=", "active")
    .where("next_run_at", "<=", now)
    .orderBy("next_run_at")
    .limit(250)
    .execute();
  let createdCount = 0;

  for (const item of dueRules) {
    createdCount += await db.transaction().execute(async (trx) => {
      const rule = await trx
        .selectFrom("recurring_rules")
        .selectAll()
        .where("id", "=", item.id)
        .forUpdate()
        .executeTakeFirst();
      if (!rule || rule.status !== "active" || !rule.next_run_at || rule.next_run_at > now)
        return 0;

      const schedule = rule.schedule as unknown as RecurringSchedule;
      let nextRun = rule.next_run_at;
      let occurrences = rule.occurrences_created;
      let created = 0;
      let iterations = 0;
      while (nextRun <= now && iterations < 5000) {
        iterations += 1;
        const occurrenceDate = localDateString(nextRun, rule.timezone);
        if (rule.end_date && occurrenceDate > rule.end_date) break;
        if (rule.occurrence_limit !== null && occurrences >= rule.occurrence_limit) break;

        const inserted = await trx
          .insertInto("entries")
          .values({
            ledger_id: rule.ledger_id,
            kind: rule.kind,
            amount_minor: rule.amount_minor,
            currency: rule.currency,
            occurred_at: nextRun,
            note: rule.note,
            category_tag: null,
            created_by: rule.owner_id,
            idempotency_key: recurringIdempotencyKey(rule.id, nextRun),
            recurring_rule_id: rule.id,
            recurring_occurrence_at: nextRun,
            recurring_label: recurringLabel(schedule),
          })
          .onConflict((oc) => oc.column("idempotency_key").doNothing())
          .returning("id")
          .executeTakeFirst();

        if (inserted) {
          created += 1;
          await trx
            .updateTable("ledgers")
            .set({
              last_entry_at: sql<Date>`greatest(coalesce(last_entry_at, ${nextRun}), ${nextRun})`,
            })
            .where("id", "=", rule.ledger_id)
            .execute();
        }
        occurrences += 1;
        nextRun = nextRecurringAt(schedule, nextRun, rule.timezone);
      }

      const reachedLimit = rule.occurrence_limit !== null && occurrences >= rule.occurrence_limit;
      const pastEnd = Boolean(
        rule.end_date && localDateString(nextRun, rule.timezone) > rule.end_date,
      );
      const exhaustedBatch = iterations >= 5000 && nextRun <= now;
      await trx
        .updateTable("recurring_rules")
        .set({
          occurrences_created: occurrences,
          next_run_at: reachedLimit || pastEnd ? null : nextRun,
          status: reachedLimit || pastEnd ? "completed" : "active",
          updated_at: now,
        })
        .where("id", "=", rule.id)
        .execute();

      if (exhaustedBatch)
        console.error(`Recurring rule ${rule.id} still has overdue occurrences after batch limit`);
      return created;
    });
  }

  return createdCount;
}

export type RecurringRuleRow = RecurringRules;
