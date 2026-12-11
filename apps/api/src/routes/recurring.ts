import { createRecurringRuleInput, updateRecurringRuleInput } from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps, AppEnv } from "../context";
import { badRequest, validate } from "../http";
import {
  localDateString,
  nextRecurringAt,
  recurringIdempotencyKey,
  recurringLabel,
  zonedDateTime,
  type RecurringSchedule,
} from "../recurring";

const updateInput = updateRecurringRuleInput;
const recurringRuleParam = z.object({ id: z.uuid() });

function dateOnly(value: string | Date) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function serializeRule(rule: {
  id: string;
  ledger_id: string;
  ledger_name: string;
  kind: "inflow" | "outflow" | "saving";
  amount_minor: string | bigint;
  currency: string;
  note: string | null;
  schedule: unknown;
  timezone: string;
  start_date: string | Date;
  end_date: string | Date | null;
  occurrence_limit: number | null;
  occurrences_created: number;
  next_run_at: Date | null;
  status: "active" | "paused" | "completed";
  created_at: Date;
  updated_at: Date;
}) {
  return {
    id: rule.id,
    ledgerId: rule.ledger_id,
    ledgerName: rule.ledger_name,
    kind: rule.kind,
    amount: String(rule.amount_minor),
    currency: rule.currency,
    note: rule.note,
    schedule: rule.schedule,
    timezone: rule.timezone,
    startDate: dateOnly(rule.start_date),
    endDate: rule.end_date ? dateOnly(rule.end_date) : null,
    occurrenceLimit: rule.occurrence_limit,
    occurrencesCreated: rule.occurrences_created,
    nextRunAt: rule.next_run_at?.toISOString() ?? null,
    status: rule.status,
    createdAt: rule.created_at.toISOString(),
    updatedAt: rule.updated_at.toISOString(),
  };
}

async function getRule(db: AppDeps["db"], id: string, ownerId: string) {
  return db
    .selectFrom("recurring_rules as r")
    .innerJoin("ledgers as l", "l.id", "r.ledger_id")
    .select([
      "r.id",
      "r.ledger_id",
      "l.name as ledger_name",
      "r.kind",
      "r.amount_minor",
      "r.currency",
      "r.note",
      "r.schedule",
      "r.timezone",
      "r.start_date",
      "r.end_date",
      "r.occurrence_limit",
      "r.occurrences_created",
      "r.next_run_at",
      "r.status",
      "r.created_at",
      "r.updated_at",
    ])
    .where("r.id", "=", id)
    .where("r.owner_id", "=", ownerId)
    .executeTakeFirst();
}

export function recurringRoutes({ db }: AppDeps) {
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const ownerId = c.get("user").id;
      const rows = await db
        .selectFrom("recurring_rules as r")
        .innerJoin("ledgers as l", "l.id", "r.ledger_id")
        .select([
          "r.id",
          "r.ledger_id",
          "l.name as ledger_name",
          "r.kind",
          "r.amount_minor",
          "r.currency",
          "r.note",
          "r.schedule",
          "r.timezone",
          "r.start_date",
          "r.end_date",
          "r.occurrence_limit",
          "r.occurrences_created",
          "r.next_run_at",
          "r.status",
          "r.created_at",
          "r.updated_at",
        ])
        .where("r.owner_id", "=", ownerId)
        .orderBy("r.status")
        .orderBy("r.next_run_at", "asc")
        .orderBy("r.created_at", "desc")
        .execute();
      return c.json({ rules: rows.map(serializeRule) }, 200);
    })
    .post("/", validate("json", createRecurringRuleInput), async (c) => {
      const ownerId = c.get("user").id;
      const input = c.req.valid("json");
      try {
        new Intl.DateTimeFormat("en", { timeZone: input.timezone });
      } catch {
        badRequest("Choose a valid time zone");
      }

      const created = await db.transaction().execute(async (trx) => {
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["id", "kind", "owner_id", "currency", "category_type"])
          .where("id", "=", input.ledgerId)
          .where("archived_at", "is", null)
          .executeTakeFirst();
        if (!ledger || ledger.owner_id !== ownerId || ledger.kind !== "category") {
          throw new HTTPException(404, { message: "category not found" });
        }
        if (ledger.currency !== input.currency)
          badRequest("Rule currency must match the category currency");

        const now = new Date();
        const today = localDateString(now, input.timezone);
        const startsLater = input.startDate > today;
        const firstOccurrence = startsLater ? null : now;
        const firstScheduledBoundary = zonedDateTime(today, 6, input.timezone);
        const initialNextRun = startsLater
          ? zonedDateTime(input.startDate, 6, input.timezone)
          : nextRecurringAt(
              input.schedule as RecurringSchedule,
              now < firstScheduledBoundary ? firstScheduledBoundary : now,
              input.timezone,
            );
        const limitReached = !startsLater && input.occurrenceLimit === 1;
        const pastEnd = Boolean(
          input.endDate && localDateString(initialNextRun, input.timezone) > input.endDate,
        );
        const nextRunAt = limitReached || pastEnd ? null : initialNextRun;
        const status = limitReached || pastEnd ? ("completed" as const) : ("active" as const);

        const rule = await trx
          .insertInto("recurring_rules")
          .values({
            owner_id: ownerId,
            ledger_id: ledger.id,
            kind: input.kind,
            amount_minor: input.amount.toString(),
            currency: input.currency,
            note: input.note ?? null,
            schedule: input.schedule as never,
            timezone: input.timezone,
            start_date: input.startDate,
            end_date: input.endDate ?? null,
            occurrence_limit: input.occurrenceLimit ?? null,
            occurrences_created: firstOccurrence ? 1 : 0,
            next_run_at: nextRunAt,
            status,
          })
          .returning("id")
          .executeTakeFirstOrThrow();

        if (firstOccurrence) {
          await trx
            .insertInto("entries")
            .values({
              ledger_id: ledger.id,
              kind: input.kind,
              amount_minor: input.amount.toString(),
              currency: input.currency,
              occurred_at: firstOccurrence,
              note: input.note ?? null,
              category_tag: null,
              created_by: ownerId,
              idempotency_key: recurringIdempotencyKey(rule.id, firstOccurrence),
              recurring_rule_id: rule.id,
              recurring_occurrence_at: firstOccurrence,
              recurring_label: recurringLabel(input.schedule as RecurringSchedule),
            })
            .execute();
          await trx
            .updateTable("ledgers")
            .set({ last_entry_at: firstOccurrence })
            .where("id", "=", ledger.id)
            .execute();
        }

        const row = await getRule(trx as never, rule.id, ownerId);
        if (!row) throw new HTTPException(500, { message: "Could not create recurring rule" });
        return serializeRule(row);
      });
      if (!created) throw new HTTPException(500, { message: "Could not create recurring rule" });
      return c.json({ rule: created }, 201);
    })
    .patch(
      "/:id",
      validate("param", recurringRuleParam),
      validate("json", updateInput),
      async (c) => {
        const { id } = c.req.valid("param");
        const ownerId = c.get("user").id;
        const input = c.req.valid("json");
        try {
          if (input.timezone) new Intl.DateTimeFormat("en", { timeZone: input.timezone });
        } catch {
          badRequest("Choose a valid time zone");
        }

        await db.transaction().execute(async (trx) => {
          const current = await trx
            .selectFrom("recurring_rules")
            .selectAll()
            .where("id", "=", id)
            .where("owner_id", "=", ownerId)
            .forUpdate()
            .executeTakeFirst();
          if (!current) throw new HTTPException(404, { message: "recurring rule not found" });
          const schedule = input.schedule ?? (current.schedule as unknown as RecurringSchedule);
          const timezone = input.timezone ?? current.timezone;
          const endDate = input.endDate === undefined ? current.end_date : input.endDate;
          const occurrenceLimit =
            input.occurrenceLimit === undefined ? current.occurrence_limit : input.occurrenceLimit;
          if (endDate && endDate < current.start_date)
            badRequest("End date must be on or after the start date");
          const now = new Date();
          const nextRun =
            input.schedule ||
            input.timezone ||
            (input.status === "active" && current.status === "paused")
              ? nextRecurringAt(schedule, now, timezone)
              : current.next_run_at;
          const limitReached =
            occurrenceLimit !== null && current.occurrences_created >= occurrenceLimit;
          const ended = Boolean(endDate && localDateString(now, timezone) > endDate);
          const nextPastEnd = Boolean(
            endDate && nextRun && localDateString(nextRun, timezone) > endDate,
          );
          const nextStatus =
            limitReached || ended || nextPastEnd ? "completed" : (input.status ?? current.status);
          await trx
            .updateTable("recurring_rules")
            .set({
              ...(input.amount !== undefined ? { amount_minor: input.amount.toString() } : {}),
              ...(input.note !== undefined ? { note: input.note } : {}),
              ...(input.schedule ? { schedule: input.schedule as never } : {}),
              ...(input.timezone ? { timezone } : {}),
              ...(input.endDate !== undefined ? { end_date: input.endDate } : {}),
              ...(input.occurrenceLimit !== undefined
                ? { occurrence_limit: input.occurrenceLimit }
                : {}),
              status: nextStatus,
              next_run_at:
                nextStatus === "completed"
                  ? null
                  : input.status === "paused"
                    ? current.next_run_at
                    : nextRun,
              updated_at: now,
            })
            .where("id", "=", id)
            .execute();
        });
        const row = await getRule(db, id, ownerId);
        if (!row) throw new HTTPException(404, { message: "recurring rule not found" });
        return c.json({ rule: serializeRule(row) }, 200);
      },
    )
    .delete("/:id", async (c) => {
      const deleted = await db
        .deleteFrom("recurring_rules")
        .where("id", "=", c.req.param("id"))
        .where("owner_id", "=", c.get("user").id)
        .returning("id")
        .executeTakeFirst();
      if (!deleted) throw new HTTPException(404, { message: "recurring rule not found" });
      return c.json({ deleted: true }, 200);
    });
}
