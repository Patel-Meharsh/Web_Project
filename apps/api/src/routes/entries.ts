import {
  createEntryInput,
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
        const page = await db.transaction().execute(async (trx) => {
          await requireMember(trx, id, c.get("user").id);
          let query = trx
            .selectFrom("entries")
            .selectAll()
            .where("ledger_id", "=", id)
            .where("deleted_at", "is", null)
            .orderBy("seq", "desc")
            .limit(limit + 1);
          if (before) query = query.where("seq", "<", before);
          const rows = await query.execute();
          const hasMore = rows.length > limit;
          const entries = await serializeEntries(trx, rows.slice(0, limit));
          const page: z.input<typeof entriesPage> = {
            entries,
            nextCursor: hasMore ? (entries.at(-1)?.seq ?? null) : null,
          };
          return page;
        });
        return c.json(page, 200);
      },
    )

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
            return { entry: serialized!, created: false, budgetAlerts: [] } satisfies z.input<typeof createEntryOutput>;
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
            .set({ last_entry_at: sql<Date>`now()` })
            .where("id", "=", ledgerId)
            .execute();

          const budgetAlerts: { threshold: 80 | 100; budget: string; spent: string }[] = [];
          if (input.kind === "outflow") {
            const category = await trx.selectFrom("ledgers").select(["category_type", "monthly_budget_minor"])
              .where("id", "=", ledgerId).where("kind", "=", "category").executeTakeFirst();
            if (category?.category_type === "outflow" && category.monthly_budget_minor && BigInt(category.monthly_budget_minor) > 0n) {
              const now = new Date();
              const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
              const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
              const totalRow = await trx.selectFrom("entries")
                .select(sql<string>`coalesce(sum(amount_minor), 0)::text`.as("total"))
                .where("ledger_id", "=", ledgerId).where("kind", "=", "outflow").where("deleted_at", "is", null)
                .where("occurred_at", ">=", periodStart).where("occurred_at", "<", periodEnd)
                .executeTakeFirstOrThrow();
              const spent = BigInt(totalRow.total);
              const previousSpent = spent - input.amount;
              const budget = BigInt(category.monthly_budget_minor);
              for (const threshold of [80, 100] as const) {
                const target = budget * BigInt(threshold) / 100n;
                if (previousSpent < target && spent >= target) {
                  const recorded = await trx.insertInto("category_budget_alerts")
                    .values({ ledger_id: ledgerId, period_start: periodStart.toISOString().slice(0, 10), threshold })
                    .onConflict((oc) => oc.columns(["ledger_id", "period_start", "threshold"]).doNothing())
                    .returning("threshold").executeTakeFirst();
                  if (recorded) budgetAlerts.push({ threshold, budget: budget.toString(), spent: spent.toString() });
                }
              }
            }
          }

          const [serialized] = await serializeEntries(trx, [inserted]);
          return { entry: serialized!, created: true, budgetAlerts } satisfies z.input<typeof createEntryOutput>;
        });

        if (result.created) {
          await jobs
            .notifyMembers({ ledgerId, entryId: result.entry.id, actorId: userId })
            .catch((err: unknown) => console.error("enqueue notify-members failed", err));
          return c.json(result, 201);
        }
        return c.json(result, 200);
      },
    );
}
