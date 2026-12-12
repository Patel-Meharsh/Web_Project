import {
  createEntryInput,
  money,
  updateEntryInput,
  type updateEntryOutput,
  type deletedEntriesOutput,
  type entryHistoryOutput,
  pageQuery,
  type createEntryOutput,
  type entriesPage,
  type entry,
} from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { sql, type Kysely, type Selectable } from "kysely";
import { z } from "zod";
import { verifyStoredObject } from "../attachment-verify";
import type { AppDeps, AppEnv } from "../context";
import type { DB, Entries } from "../db/types";
import { badRequest, ledgerParam, requireMember, validate } from "../http";

const SHARED_KINDS = new Set(["expense", "settlement"]);
const entryParam = z.object({ id: z.uuid(), entryId: z.uuid() });
const restoreClearInput = z.object({ deletedAt: z.iso.datetime() });

export const attachmentUrl = (id: string) => `/api/attachments/${id}/file`;

export async function serializeEntries(
  trx: Kysely<DB>,
  entries: Selectable<Entries>[],
): Promise<z.input<typeof entry>[]> {
  const ids = entries.map((e) => e.id);
  const [shares, attachments] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          trx
            .selectFrom("entry_shares")
            .select(["entry_id", "profile_id", "paid_minor", "owed_minor"])
            .where("entry_id", "in", ids)
            .orderBy("profile_id")
            .execute(),
          trx
            .selectFrom("attachments")
            .select(["id", "entry_id", "storage_path", "mime", "size", "width", "height"])
            .where("entry_id", "in", ids)
            .orderBy("created_at")
            .execute(),
        ]);
  return entries.map((e) => ({
    id: e.id,
    seq: e.seq,
    ledgerId: e.ledger_id,
    kind: e.kind,
    amount: e.amount_minor,
    currency: e.currency,
    occurredAt: e.occurred_at.toISOString(),
    note: e.note,
    categoryTag: e.category_tag,
    createdBy: e.created_by,
    createdAt: e.created_at.toISOString(),
    deletedAt: e.deleted_at?.toISOString() ?? null,
    recurringRuleId: e.recurring_rule_id,
    recurringLabel: e.recurring_label,
    version: e.version,
    shares: shares
      .filter((s) => s.entry_id === e.id)
      .map((s) => ({ userId: s.profile_id, paid: s.paid_minor, owed: s.owed_minor })),
    attachments: attachments
      .filter((a) => a.entry_id === e.id)
      .map((a) => ({
        id: a.id,
        name: a.storage_path.slice(a.storage_path.lastIndexOf("/") + 1),
        mime: a.mime,
        size: Number(a.size),
        width: a.width,
        height: a.height,
        url: attachmentUrl(a.id),
      })),
  }));
}

export function entryRoutes({ db, jobs, storage }: AppDeps) {
  return new Hono<AppEnv>()
    .get(
      "/:id/entries",
      validate("param", ledgerParam),
      validate("query", pageQuery),
      async (c) => {
        const { id } = c.req.valid("param");
        const { before, limit } = c.req.valid("query");
        const cursor = before
          ? (() => {
              const [occurredAt, sequence] = before.split("~");
              return { occurredAt: new Date(occurredAt!), sequence: sequence! };
            })()
          : null;
        const page = await db.transaction().execute(async (trx) => {
          const membership = await requireMember(trx, id, c.get("user").id);
          let query = trx
            .selectFrom("entries")
            .selectAll()
            .where("ledger_id", "=", id)
            .where("deleted_at", "is", null)
            .orderBy("occurred_at", "desc")
            .orderBy("seq", "desc")
            .limit(limit + 1);
          if (membership.cleared_at) {
            query = query.where("created_at", ">", membership.cleared_at);
          }
          if (cursor) {
            query = query.where((eb) =>
              eb.or([
                eb("occurred_at", "<", cursor.occurredAt),
                eb.and([
                  eb("occurred_at", "=", cursor.occurredAt),
                  eb("seq", "<", cursor.sequence),
                ]),
              ]),
            );
          }
          const rows = await query.execute();
          const hasMore = rows.length > limit;
          const entries = await serializeEntries(trx, rows.slice(0, limit));
          const last = rows[Math.min(limit, rows.length) - 1];
          const page: z.input<typeof entriesPage> = {
            entries,
            nextCursor: hasMore && last ? `${last.occurred_at.toISOString()}~${last.seq}` : null,
          };
          return page;
        });
        return c.json(page, 200);
      },
    )

    .post("/:id/clear-chat", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      const clearedAt = await db.transaction().execute(async (trx) => {
        await requireMember(trx, id, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select("kind")
          .where("id", "=", id)
          .executeTakeFirst();
        if (!ledger || ledger.kind !== "friend") {
          throw new HTTPException(400, {
            message: "only friend conversations can be cleared here",
          });
        }
        const updated = await trx
          .updateTable("ledger_members")
          .set({ cleared_at: sql<Date>`now()`, last_read_at: sql<Date>`now()` })
          .where("ledger_id", "=", id)
          .where("profile_id", "=", userId)
          .returning("cleared_at")
          .executeTakeFirstOrThrow();
        if (!updated.cleared_at) {
          throw new HTTPException(500, { message: "conversation clear timestamp was not saved" });
        }
        return updated.cleared_at;
      });
      return c.json({ cleared: true, clearedAt: clearedAt.toISOString() }, 200);
    })

    .post(
      "/:id/entries",
      validate("param", ledgerParam),
      validate("json", createEntryInput),
      async (c) => {
        const { id: ledgerId } = c.req.valid("param");
        const input = c.req.valid("json");
        const userId = c.get("user").id;

        if (input.ledgerId !== ledgerId) badRequest("ledgerId does not match the URL");
        if (input.kind === "system") badRequest("system entries are written by the server");
        if (input.amount < 0n) badRequest("amount must not be negative");
        if (!input.attachmentIds.every((a) => z.uuid().safeParse(a).success)) {
          badRequest("attachmentIds must be uuids");
        }
        if (SHARED_KINDS.has(input.kind)) {
          if (input.amount === 0n) badRequest("amount must be positive");
          if (new Set(input.shares.map((s) => s.userId)).size !== input.shares.length) {
            badRequest("each member may appear once in shares");
          }
          if (input.shares.some((s) => s.paid < 0n || s.owed < 0n)) {
            badRequest("share amounts must not be negative");
          }
        } else if (input.shares.length > 0) {
          badRequest(`${input.kind} entries take no shares`);
        }

        const result = await db.transaction().execute(async (trx) => {
          await requireMember(trx, ledgerId, userId);

          const inserted = await trx
            .insertInto("entries")
            .values({
              ledger_id: ledgerId,
              kind: input.kind,
              amount_minor: input.amount.toString(),
              currency: input.currency,
              occurred_at: new Date(input.occurredAt),
              note: input.note ?? null,
              category_tag: input.categoryTag ?? null,
              created_by: userId,
              idempotency_key: input.idempotencyKey,
            })
            .onConflict((oc) => oc.column("idempotency_key").doNothing())
            .returningAll()
            .executeTakeFirst();

          if (!inserted) {
            const existing = await trx
              .selectFrom("entries")
              .selectAll()
              .where("idempotency_key", "=", input.idempotencyKey)
              .executeTakeFirstOrThrow();
            if (existing.ledger_id !== ledgerId || existing.created_by !== userId) {
              throw new HTTPException(409, { message: "idempotency key already used" });
            }
            const [serialized] = await serializeEntries(trx, [existing]);
            return { entry: serialized!, created: false, budgetAlerts: [] } satisfies z.input<
              typeof createEntryOutput
            >;
          }

          if (input.shares.length > 0) {
            const members = await trx
              .selectFrom("ledger_members")
              .select("profile_id")
              .where("ledger_id", "=", ledgerId)
              .where(
                "profile_id",
                "in",
                input.shares.map((s) => s.userId),
              )
              .execute();
            if (members.length !== input.shares.length)
              badRequest("shares must name ledger members");
            await trx
              .insertInto("entry_shares")
              .values(
                input.shares.map((s) => ({
                  entry_id: inserted.id,
                  profile_id: s.userId,
                  paid_minor: s.paid.toString(),
                  owed_minor: s.owed.toString(),
                })),
              )
              .execute();
          }

          if (input.attachmentIds.length > 0) {
            const linked = await trx
              .updateTable("attachments")
              .set({ entry_id: inserted.id })
              .where("id", "in", input.attachmentIds)
              .where("ledger_id", "=", ledgerId)
              .where("uploaded_by", "=", userId)
              .where("entry_id", "is", null)
              .executeTakeFirst();
            if (Number(linked.numUpdatedRows) !== new Set(input.attachmentIds).size) {
              badRequest("unknown or already used attachment");
            }

            // Upload went straight to storage, so the recorded mime/size are only the client's
            // claim. Verify the stored bytes before the entry may reference them; a failure
            // throws and rolls back the entry together with the link.
            const rows = await trx
              .selectFrom("attachments")
              .select(["storage_path", "mime", "size"])
              .where("entry_id", "=", inserted.id)
              .execute();
            const results = await Promise.all(
              rows.map(async (row) =>
                verifyStoredObject(await storage.inspect(row.storage_path), row),
              ),
            );
            const failed = results.find((r) => !r.ok);
            if (failed && !failed.ok) badRequest(`invalid attachment: ${failed.reason}`);
          }

          await trx
            .updateTable("ledgers")
            .set({
              last_entry_at: sql<Date>`(select max(occurred_at) from entries where ledger_id = ${ledgerId} and deleted_at is null)`,
            })
            .where("id", "=", ledgerId)
            .execute();

          const budgetAlerts: { threshold: 80 | 100; budget: string; spent: string }[] = [];
          if (input.kind === "outflow") {
            const category = await trx
              .selectFrom("ledgers")
              .select(["category_type", "monthly_budget_minor"])
              .where("id", "=", ledgerId)
              .where("kind", "=", "category")
              .executeTakeFirst();
            if (
              category?.category_type === "outflow" &&
              category.monthly_budget_minor &&
              BigInt(category.monthly_budget_minor) > 0n
            ) {
              const now = new Date();
              const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
              const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
              const totalRow = await trx
                .selectFrom("entries")
                .select(sql<string>`coalesce(sum(amount_minor), 0)::text`.as("total"))
                .where("ledger_id", "=", ledgerId)
                .where("kind", "=", "outflow")
                .where("deleted_at", "is", null)
                .where("occurred_at", ">=", periodStart)
                .where("occurred_at", "<", periodEnd)
                .executeTakeFirstOrThrow();
              const spent = BigInt(totalRow.total);
              const previousSpent = spent - input.amount;
              const budget = BigInt(category.monthly_budget_minor);
              for (const threshold of [80, 100] as const) {
                const target = (budget * BigInt(threshold)) / 100n;
                if (previousSpent < target && spent >= target) {
                  const recorded = await trx
                    .insertInto("category_budget_alerts")
                    .values({
                      ledger_id: ledgerId,
                      period_start: periodStart.toISOString().slice(0, 10),
                      threshold,
                    })
                    .onConflict((oc) =>
                      oc.columns(["ledger_id", "period_start", "threshold"]).doNothing(),
                    )
                    .returning("threshold")
                    .executeTakeFirst();
                  if (recorded)
                    budgetAlerts.push({
                      threshold,
                      budget: budget.toString(),
                      spent: spent.toString(),
                    });
                }
              }
            }
          }

          const [serialized] = await serializeEntries(trx, [inserted]);
          return { entry: serialized!, created: true, budgetAlerts } satisfies z.input<
            typeof createEntryOutput
          >;
        });

        if (result.created) {
          await jobs
            .notifyMembers({ ledgerId, entryId: result.entry.id, actorId: userId })
            .catch((err: unknown) => console.error("enqueue notify-members failed", err));
          return c.json(result, 201);
        }
        return c.json(result, 200);
      },
    )
    .delete("/:id/entries/:entryId", validate("param", entryParam), async (c) => {
      const { id: ledgerId, entryId } = c.req.valid("param");
      const userId = c.get("user").id;
      const result = await db.transaction().execute(async (trx) => {
        const membership = await requireMember(trx, ledgerId, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "owner_id", "currency"])
          .where("id", "=", ledgerId)
          .executeTakeFirst();
        const current = await trx
          .selectFrom("entries")
          .selectAll()
          .where("id", "=", entryId)
          .where("ledger_id", "=", ledgerId)
          .where("deleted_at", "is", null)
          .forUpdate()
          .executeTakeFirst();
        if (!ledger || !current) throw new HTTPException(404, { message: "entry not found" });
        const sharedExpense = current.kind === "expense" && ledger.kind !== "category";
        if (sharedExpense) {
          if (current.created_by !== userId && membership.role !== "owner") {
            throw new HTTPException(403, {
              message: "only the expense creator or a group admin can delete it",
            });
          }
        } else if (ledger.kind !== "category" || ledger.owner_id !== userId) {
          throw new HTTPException(403, {
            message: "only the category owner can delete transactions",
          });
        }
        await trx
          .updateTable("entries")
          .set({ deleted_at: new Date() })
          .where("id", "=", entryId)
          .execute();
        let systemEntryId: string | null = null;
        if (sharedExpense) {
          const actor = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const systemEntry = await trx
            .insertInto("entries")
            .values({
              ledger_id: ledgerId,
              kind: "system",
              amount_minor: 0n,
              currency: ledger.currency,
              occurred_at: new Date(),
              note: actor.name + " deleted " + (current.note ?? "an expense"),
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          systemEntryId = systemEntry.id;
        }
        await trx
          .updateTable("ledgers")
          .set({ last_entry_at: new Date() })
          .where("id", "=", ledgerId)
          .execute();
        return { entryId, systemEntryId };
      });
      if (result.systemEntryId) {
        await jobs
          .notifyMembers({ ledgerId, entryId: result.systemEntryId, actorId: userId })
          .catch((err: unknown) =>
            console.error("enqueue expense delete notification failed", err),
          );
      }
      return c.json({ deleted: true, entryId: result.entryId }, 200);
    })
    .post("/:id/entries/:entryId/restore", validate("param", entryParam), async (c) => {
      const { id: ledgerId, entryId } = c.req.valid("param");
      const userId = c.get("user").id;
      const result = await db.transaction().execute(async (trx) => {
        const membership = await requireMember(trx, ledgerId, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "owner_id", "currency"])
          .where("id", "=", ledgerId)
          .executeTakeFirstOrThrow();
        const current = await trx
          .selectFrom("entries")
          .selectAll()
          .where("id", "=", entryId)
          .where("ledger_id", "=", ledgerId)
          .where("deleted_at", "is not", null)
          .forUpdate()
          .executeTakeFirst();
        if (!current) throw new HTTPException(404, { message: "deleted entry not found" });
        const sharedExpense = current.kind === "expense" && ledger.kind !== "category";
        if (sharedExpense) {
          if (membership.role !== "owner")
            throw new HTTPException(403, {
              message: "only group admins can restore deleted expenses",
            });
          if (
            !current.deleted_at ||
            current.deleted_at < new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          ) {
            throw new HTTPException(410, { message: "the 30-day restore period has expired" });
          }
        } else {
          if (ledger.kind !== "category" || ledger.owner_id !== userId) {
            throw new HTTPException(403, {
              message: "only the category owner can restore transactions",
            });
          }
          if (!current.deleted_at || current.deleted_at < new Date(Date.now() - 5_000)) {
            throw new HTTPException(410, { message: "undo period has expired" });
          }
        }
        await trx
          .updateTable("entries")
          .set({ deleted_at: null })
          .where("id", "=", entryId)
          .execute();
        let systemEntryId: string | null = null;
        if (sharedExpense) {
          const actor = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const systemEntry = await trx
            .insertInto("entries")
            .values({
              ledger_id: ledgerId,
              kind: "system",
              amount_minor: 0n,
              currency: ledger.currency,
              occurred_at: new Date(),
              note: actor.name + " restored " + (current.note ?? "an expense"),
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          systemEntryId = systemEntry.id;
        }
        await trx
          .updateTable("ledgers")
          .set({ last_entry_at: new Date() })
          .where("id", "=", ledgerId)
          .execute();
        return { systemEntryId };
      });
      if (result.systemEntryId) {
        await jobs
          .notifyMembers({ ledgerId, entryId: result.systemEntryId, actorId: userId })
          .catch((err: unknown) =>
            console.error("enqueue expense restore notification failed", err),
          );
      }
      return c.json({ restored: true }, 200);
    })
    .delete("/:id/entries", validate("param", ledgerParam), async (c) => {
      const { id: ledgerId } = c.req.valid("param");
      const userId = c.get("user").id;
      const count = await db.transaction().execute(async (trx) => {
        await requireMember(trx, ledgerId, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "owner_id"])
          .where("id", "=", ledgerId)
          .executeTakeFirst();
        if (!ledger || ledger.kind !== "category" || ledger.owner_id !== userId) {
          throw new HTTPException(403, {
            message: "only the category owner can clear transactions",
          });
        }
        const deletedAt = new Date();
        const result = await trx
          .updateTable("entries")
          .set({ deleted_at: deletedAt })
          .where("ledger_id", "=", ledgerId)
          .where("deleted_at", "is", null)
          .where("kind", "in", ["inflow", "outflow", "note"])
          .executeTakeFirst();
        await trx
          .updateTable("ledgers")
          .set({
            last_entry_at: sql<Date>`(select max(occurred_at) from entries where ledger_id = ${ledgerId} and deleted_at is null)`,
          })
          .where("id", "=", ledgerId)
          .execute();
        return { count: Number(result.numUpdatedRows), deletedAt: deletedAt.toISOString() };
      });
      return c.json({ deletedCount: count.count, deletedAt: count.deletedAt }, 200);
    })
    .post(
      "/:id/entries/restore-clear",
      validate("param", ledgerParam),
      validate("json", restoreClearInput),
      async (c) => {
        const { id: ledgerId } = c.req.valid("param");
        const body = c.req.valid("json");
        const userId = c.get("user").id;
        const count = await db.transaction().execute(async (trx) => {
          await requireMember(trx, ledgerId, userId);
          const ledger = await trx
            .selectFrom("ledgers")
            .select(["kind", "owner_id"])
            .where("id", "=", ledgerId)
            .executeTakeFirst();
          if (!ledger || ledger.kind !== "category" || ledger.owner_id !== userId) {
            throw new HTTPException(403, {
              message: "only the category owner can restore transactions",
            });
          }
          const result = await trx
            .updateTable("entries")
            .set({ deleted_at: null })
            .where("ledger_id", "=", ledgerId)
            .where("deleted_at", "=", new Date(body.deletedAt))
            .where("deleted_at", ">=", sql<Date>`now() - interval '5 seconds'`)
            .executeTakeFirst();
          return Number(result.numUpdatedRows);
        });
        return c.json({ restoredCount: count }, 200);
      },
    )
    .get("/:id/deleted-expenses", validate("param", ledgerParam), async (c) => {
      const { id: ledgerId } = c.req.valid("param");
      const userId = c.get("user").id;
      const rows = await db.transaction().execute(async (trx) => {
        const membership = await requireMember(trx, ledgerId, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select("kind")
          .where("id", "=", ledgerId)
          .executeTakeFirstOrThrow();
        if ((ledger.kind !== "group" && ledger.kind !== "friend") || membership.role !== "owner") {
          throw new HTTPException(403, { message: "only group admins can view deleted expenses" });
        }
        return trx
          .selectFrom("entries")
          .selectAll()
          .where("ledger_id", "=", ledgerId)
          .where("kind", "=", "expense")
          .where("deleted_at", ">=", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
          .orderBy("deleted_at", "desc")
          .limit(100)
          .execute();
      });
      const entries = await serializeEntries(db, rows);
      return c.json({ entries } satisfies z.input<typeof deletedEntriesOutput>, 200);
    })
    .get("/:id/entries/:entryId/history", validate("param", entryParam), async (c) => {
      const { id: ledgerId, entryId } = c.req.valid("param");
      const userId = c.get("user").id;
      const revisions = await db.transaction().execute(async (trx) => {
        await requireMember(trx, ledgerId, userId);
        const exists = await trx
          .selectFrom("entries")
          .select("id")
          .where("id", "=", entryId)
          .where("ledger_id", "=", ledgerId)
          .executeTakeFirst();
        if (!exists) throw new HTTPException(404, { message: "entry not found" });
        return trx
          .selectFrom("entry_revisions as r")
          .innerJoin("profiles as p", "p.id", "r.edited_by")
          .select([
            "r.version",
            "r.edited_by as editedBy",
            "p.name as editedByName",
            "r.edited_at as editedAt",
            "r.snapshot",
          ])
          .where("r.entry_id", "=", entryId)
          .orderBy("r.version", "desc")
          .execute();
      });
      return c.json(
        {
          revisions: revisions.map((row) => ({
            version: row.version,
            editedBy: row.editedBy,
            editedByName: row.editedByName,
            editedAt: row.editedAt.toISOString(),
            snapshot: row.snapshot,
          })),
        } satisfies z.input<typeof entryHistoryOutput>,
        200,
      );
    })
    .patch(
      "/:id/entries/:entryId",
      validate("param", entryParam),
      validate("json", updateEntryInput),
      async (c) => {
        const { id: ledgerId, entryId } = c.req.valid("param");
        const { amount, note, occurredAt, categoryTag, shares } = c.req.valid("json");
        const userId = c.get("user").id;
        if (amount <= 0n) badRequest("amount must be greater than zero");
        const result = await db.transaction().execute(async (trx) => {
          const membership = await requireMember(trx, ledgerId, userId);
          const ledger = await trx
            .selectFrom("ledgers")
            .select(["kind", "currency"])
            .where("id", "=", ledgerId)
            .executeTakeFirstOrThrow();
          const current = await trx
            .selectFrom("entries")
            .selectAll()
            .where("id", "=", entryId)
            .where("ledger_id", "=", ledgerId)
            .where("deleted_at", "is", null)
            .forUpdate()
            .executeTakeFirst();
          if (!current) throw new HTTPException(404, { message: "entry not found" });
          const sharedExpense = current.kind === "expense" && ledger.kind !== "category";
          if (sharedExpense) {
            if (current.created_by !== userId && membership.role !== "owner") {
              throw new HTTPException(403, {
                message: "only the expense creator or a group admin can edit it",
              });
            }
          } else {
            if (current.created_by !== userId)
              throw new HTTPException(403, { message: "only the author can edit this entry" });
            if (!["inflow", "outflow", "note"].includes(current.kind))
              badRequest("this entry cannot be edited");
            if (Date.now() - current.created_at.getTime() > 24 * 60 * 60 * 1000) {
              throw new HTTPException(403, {
                message: "entries can only be edited within 24 hours",
              });
            }
          }

          const previousShares = sharedExpense
            ? await trx
                .selectFrom("entry_shares")
                .select(["profile_id", "paid_minor", "owed_minor"])
                .where("entry_id", "=", entryId)
                .orderBy("profile_id")
                .execute()
            : [];
          await trx
            .insertInto("entry_revisions")
            .values({
              entry_id: current.id,
              version: current.version,
              edited_by: userId,
              snapshot: {
                amount_minor: current.amount_minor,
                note: current.note,
                occurred_at: current.occurred_at.toISOString(),
                kind: current.kind,
                category_tag: current.category_tag,
                shares: previousShares.map((share) => ({
                  user_id: share.profile_id,
                  paid_minor: share.paid_minor,
                  owed_minor: share.owed_minor,
                })),
              } as never,
            })
            .execute();

          const updated = await trx
            .updateTable("entries")
            .set({
              amount_minor: amount.toString(),
              note,
              ...(occurredAt ? { occurred_at: new Date(occurredAt) } : {}),
              ...(categoryTag !== undefined ? { category_tag: categoryTag } : {}),
              version: current.version + 1,
            })
            .where("id", "=", entryId)
            .returningAll()
            .executeTakeFirstOrThrow();

          if (sharedExpense) {
            const allocate = (total: bigint, weights: bigint[]) => {
              const sum = weights.reduce((value, weight) => value + weight, 0n);
              if (sum === 0n)
                throw new HTTPException(400, { message: "expense shares cannot be empty" });
              const parts = weights.map((weight) => (total * weight) / sum);
              let remainder = total - parts.reduce((value, part) => value + part, 0n);
              const order = weights
                .map((weight, index) => ({ index, remainder: (total * weight) % sum }))
                .sort((a, b) =>
                  a.remainder === b.remainder
                    ? a.index - b.index
                    : a.remainder > b.remainder
                      ? -1
                      : 1,
                );
              for (const item of order) {
                if (remainder === 0n) break;
                parts[item.index] = parts[item.index]! + 1n;
                remainder -= 1n;
              }
              return parts;
            };
            let nextShares: { profile_id: string; paid_minor: bigint; owed_minor: bigint }[];
            if (shares) {
              const activeMembers = await trx
                .selectFrom("ledger_members")
                .select("profile_id")
                .where("ledger_id", "=", ledgerId)
                .where("archived_at", "is", null)
                .execute();
              const memberIds = new Set(activeMembers.map((member) => member.profile_id));
              if (
                shares.some((share) => !memberIds.has(share.userId)) ||
                new Set(shares.map((share) => share.userId)).size !== shares.length
              ) {
                throw new HTTPException(400, {
                  message: "expense shares must reference unique active group members",
                });
              }
              nextShares = shares.map((share) => ({
                profile_id: share.userId,
                paid_minor: share.paid,
                owed_minor: share.owed,
              }));
            } else {
              const paid = allocate(
                amount,
                previousShares.map((share) => BigInt(share.paid_minor)),
              );
              const owed = allocate(
                amount,
                previousShares.map((share) => BigInt(share.owed_minor)),
              );
              nextShares = previousShares.map((share, index) => ({
                profile_id: share.profile_id,
                paid_minor: paid[index]!,
                owed_minor: owed[index]!,
              }));
            }
            await trx.deleteFrom("entry_shares").where("entry_id", "=", entryId).execute();
            await trx
              .insertInto("entry_shares")
              .values(
                nextShares.map((share) => ({
                  entry_id: entryId,
                  profile_id: share.profile_id,
                  paid_minor: share.paid_minor,
                  owed_minor: share.owed_minor,
                })),
              )
              .execute();
          }

          let systemEntryId: string | null = null;
          if (sharedExpense) {
            const actor = await trx
              .selectFrom("profiles")
              .select("name")
              .where("id", "=", userId)
              .executeTakeFirstOrThrow();
            const systemEntry = await trx
              .insertInto("entries")
              .values({
                ledger_id: ledgerId,
                kind: "system",
                amount_minor: 0n,
                currency: ledger.currency,
                occurred_at: new Date(),
                note:
                  actor.name +
                  " edited " +
                  (current.note ?? "an expense") +
                  ": " +
                  money.format(BigInt(current.amount_minor), current.currency) +
                  " → " +
                  money.format(amount, current.currency),
                created_by: userId,
                idempotency_key: crypto.randomUUID(),
              })
              .returning("id")
              .executeTakeFirstOrThrow();
            systemEntryId = systemEntry.id;
            await trx
              .updateTable("ledgers")
              .set({ last_entry_at: new Date() })
              .where("id", "=", ledgerId)
              .execute();
          }
          const [serialized] = await serializeEntries(trx, [updated]);
          return { entry: serialized!, systemEntryId };
        });
        if (result.systemEntryId) {
          await jobs
            .notifyMembers({ ledgerId, entryId: result.systemEntryId, actorId: userId })
            .catch((err: unknown) =>
              console.error("enqueue expense edit notification failed", err),
            );
        }
        return c.json({ entry: result.entry } satisfies z.input<typeof updateEntryOutput>, 200);
      },
    );
}
