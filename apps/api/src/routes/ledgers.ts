import {
  createLedgerInput,
  ledgerListQuery,
  updateCategoryInput,
  updateGroupInput,
  money,
  type ledgerBalances,
  type ledgerDetail,
  type ledgerList,
  type markReadOutput,
  type settleUp,
} from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { sql, type Kysely } from "kysely";
import { z } from "zod";
import type { AppDeps, AppEnv } from "../context";
import type { DB } from "../db/types";
import { badRequest, ledgerParam, requireMember, validate } from "../http";

async function memberBalances(trx: Kysely<DB>, ledgerId: string) {
  return trx
    .selectFrom("ledger_members as m")
    .innerJoin("profiles as p", "p.id", "m.profile_id")
    .leftJoin("ledger_balances as b", (join) =>
      join.onRef("b.ledger_id", "=", "m.ledger_id").onRef("b.profile_id", "=", "m.profile_id"),
    )
    .select([
      "m.profile_id as userId",
      "p.name",
      sql<string>`coalesce(b.balance_minor, 0)::text`.as("balance"),
    ])
    .where("m.ledger_id", "=", ledgerId)
    .orderBy("p.name")
    .execute();
}

const groupMemberParam = z.object({ id: z.uuid(), memberId: z.string().min(1) });
const groupMemberRoleInput = z.object({ role: z.enum(["owner", "member"]) });

const friendBalance = sql<string>`(
  select round(coalesce(
    sum(
      case
        when mine.paid_minor > mine.owed_minor and theirs.paid_minor < theirs.owed_minor then
          (mine.paid_minor - mine.owed_minor)::numeric
          * (theirs.owed_minor - theirs.paid_minor)::numeric
          / nullif(totals.total_credit_minor, 0)
        when mine.paid_minor < mine.owed_minor and theirs.paid_minor > theirs.owed_minor then
          -(
            (theirs.paid_minor - theirs.owed_minor)::numeric
            * (mine.owed_minor - mine.paid_minor)::numeric
            / nullif(totals.total_credit_minor, 0)
          )
        else 0
      end
    ),
    0
  ))::text
  from entries e
  inner join ledgers shared on shared.id = e.ledger_id and shared.kind in ('group', 'friend')
  inner join ledger_members mine_member
    on mine_member.ledger_id = shared.id and mine_member.profile_id = m.profile_id
  inner join ledger_members friend_member
    on friend_member.ledger_id = shared.id
    and friend_member.profile_id in (
      select friend.profile_id
      from ledger_members friend
      where friend.ledger_id = l.id and friend.profile_id <> m.profile_id
    )
  inner join entry_shares mine on mine.entry_id = e.id and mine.profile_id = m.profile_id
  inner join entry_shares theirs on theirs.entry_id = e.id and theirs.profile_id = friend_member.profile_id
  cross join lateral (
    select sum(greatest(sh.paid_minor - sh.owed_minor, 0))::numeric as total_credit_minor
    from entry_shares sh
    where sh.entry_id = e.id
  ) totals
  where e.deleted_at is null and e.kind in ('expense', 'settlement')
)`;

/** The caller's balance; expects the ledger aliased `l` and the caller's membership `m`. */
const myBalance = sql<string>`case
  when l.kind = 'category' then (
    select coalesce(sum(case t.kind when 'inflow' then t.amount_minor
                                    when 'outflow' then -t.amount_minor when 'saving' then -t.amount_minor else 0 end), 0)::text
    from entries t
    where t.ledger_id = l.id and t.deleted_at is null
      and t.occurred_at >= date_trunc('month', now())
      and t.occurred_at < date_trunc('month', now()) + interval '1 month'
  )
  when l.kind = 'friend' then ${friendBalance}
  else (
    select coalesce(sum(b.balance_minor), 0)::text
    from ledger_balances b
    where b.ledger_id = l.id and b.profile_id = m.profile_id
  )
end`;

async function ledgerDetailOf(
  trx: Kysely<DB>,
  ledgerId: string,
  userId: string,
): Promise<z.input<typeof ledgerDetail>> {
  const [ledger, members] = await Promise.all([
    trx
      .selectFrom("ledgers as l")
      .innerJoin("ledger_members as m", "m.ledger_id", "l.id")
      .select([
        "l.id",
        "l.kind",
        "l.name",
        "l.icon",
        "l.color",
        "l.category_type",
        "l.description",
        "l.monthly_budget_minor",
        sql<string>`coalesce((select sum(e.amount_minor) from entries e where e.ledger_id = l.id and e.kind = 'expense' and e.deleted_at is null and e.occurred_at >= date_trunc('month', now()) and e.occurred_at < date_trunc('month', now()) + interval '1 month'), 0)::text`.as(
          "budget_spent_minor",
        ),
        "l.currency",
        "l.created_at",
        "m.muted",
        myBalance.as("my_balance"),
      ])
      .where("l.id", "=", ledgerId)
      .where("m.profile_id", "=", userId)
      .executeTakeFirstOrThrow(),
    trx
      .selectFrom("ledger_members as m")
      .innerJoin("profiles as p", "p.id", "m.profile_id")
      .innerJoin("user as u", "u.id", "m.profile_id")
      .select([
        "p.id",
        "p.name",
        "p.avatar_url",
        "p.upi_id as upiId",
        "p.is_placeholder as isPlaceholder",
        "m.invite_pending as invitePending",
        "m.role",
        sql<string | null>`case
          when m.profile_id = ${userId} or exists (
            select 1 from contacts saved
            where saved.owner_id = ${userId} and saved.profile_id = p.id
          ) then coalesce(p.phone, u."phoneNumber")
          when length(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g')) >= 4
            then '••••••' || right(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 4)
          else null
        end`.as("phone"),
      ])
      .where("m.ledger_id", "=", ledgerId)
      .where("m.archived_at", "is", null)
      .orderBy("m.joined_at")
      .execute(),
  ]);
  const counterpart = members.find((member) => member.id !== userId);
  const sharedGroups =
    ledger.kind === "friend" && counterpart
      ? await trx
          .selectFrom("ledgers as l")
          .innerJoin("ledger_members as mine", "mine.ledger_id", "l.id")
          .innerJoin("ledger_members as theirs", "theirs.ledger_id", "l.id")
          .leftJoin("entries as e", (join) =>
            join
              .onRef("e.ledger_id", "=", "l.id")
              .on("e.deleted_at", "is", null)
              .on("e.kind", "=", "expense"),
          )
          .leftJoin("entry_shares as paid", (join) =>
            join.onRef("paid.entry_id", "=", "e.id").on("paid.profile_id", "=", counterpart.id),
          )
          .select([
            "l.id",
            "l.name",
            sql<string>`coalesce(sum(paid.paid_minor), 0)::text`.as("amount"),
          ])
          .where("l.kind", "=", "group")
          .where("l.archived_at", "is", null)
          .where("mine.profile_id", "=", userId)
          .where("theirs.profile_id", "=", counterpart.id)
          .groupBy(["l.id", "l.name"])
          .having(sql<boolean>`coalesce(sum(paid.paid_minor), 0) > 0`)
          .orderBy("l.name")
          .execute()
      : [];
  return {
    id: ledger.id,
    kind: ledger.kind,
    name: ledger.kind === "friend" ? (counterpart?.name ?? ledger.name) : ledger.name,
    icon: ledger.icon,
    color: ledger.color,
    categoryType: ledger.category_type,
    description: ledger.description,
    monthlyBudgetMinor: ledger.monthly_budget_minor?.toString() ?? null,
    budgetSpentMinor: ledger.budget_spent_minor,
    currency: ledger.currency,
    muted: ledger.muted,
    myBalance: ledger.my_balance,
    sharedGroups: sharedGroups.map((group) => ({
      id: group.id,
      name: group.name,
      amount: group.amount,
    })),
    createdAt: ledger.created_at.toISOString(),
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      phone: m.phone,
      avatarUrl: m.avatar_url,
      upiId: m.upiId,
      isPlaceholder: m.isPlaceholder,
      invitePending: m.invitePending,
      role: m.role,
    })),
  };
}

function balanceForPeriod(start: Date, end: Date) {
  return sql<string>`case
    when l.kind = 'category' then (
      select coalesce(sum(case t.kind when 'inflow' then t.amount_minor when 'outflow' then -t.amount_minor when 'saving' then -t.amount_minor else 0 end), 0)::text
      from entries t
      where t.ledger_id = l.id and t.deleted_at is null and t.occurred_at >= ${start} and t.occurred_at < ${end}
    )
    when l.kind = 'friend' then ${friendBalance}
    else (
      select coalesce(sum(b.balance_minor), 0)::text
      from ledger_balances b
      where b.ledger_id = l.id and b.profile_id = m.profile_id
    )
  end`;
}

export function ledgerRoutes({ db, jobs }: AppDeps) {
  return new Hono<AppEnv>()
    .get("/", validate("query", ledgerListQuery), async (c) => {
      const userId = c.get("user").id;
      const { period, from, to } = c.req.valid("query");
      const now = new Date();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
      const range =
        period === "custom"
          ? {
              start: new Date(from! + "T00:00:00.000Z"),
              end: new Date(new Date(to! + "T00:00:00.000Z").getTime() + 86_400_000),
            }
          : period === "last-month"
            ? {
                start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)),
                end: monthStart,
              }
            : period === "three-months"
              ? {
                  start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)),
                  end: nextMonth,
                }
              : period === "this-year"
                ? {
                    start: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)),
                    end: new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1)),
                  }
                : { start: monthStart, end: nextMonth };
      const rows = await db
        .selectFrom("ledger_members as m")
        .innerJoin("ledgers as l", "l.id", "m.ledger_id")
        .leftJoinLateral(
          (eb) =>
            eb
              .selectFrom("entries as e")
              .innerJoin("profiles as author", "author.id", "e.created_by")
              .select([
                "e.id",
                "e.kind",
                "e.amount_minor",
                "e.currency",
                "e.note",
                "e.occurred_at",
                "e.created_by",
                "author.name as created_by_name",
              ])
              .whereRef("e.ledger_id", "=", "l.id")
              .where("e.deleted_at", "is", null)
              .where((eb) =>
                eb.or([
                  eb("m.cleared_at", "is", null),
                  eb("e.created_at", ">", eb.ref("m.cleared_at")),
                ]),
              )
              .orderBy("e.occurred_at", "desc")
              .orderBy("e.seq", "desc")
              .limit(1)
              .as("last"),
          (join) => join.onTrue(),
        )
        .select([
          "l.id",
          "l.kind",
          sql<string>`case
            when l.kind = 'friend' then coalesce((
              select friend_profile.name
              from ledger_members friend_member
              inner join profiles friend_profile on friend_profile.id = friend_member.profile_id
              where friend_member.ledger_id = l.id
                and friend_member.profile_id <> m.profile_id
                and friend_member.archived_at is null
              order by friend_member.joined_at
              limit 1
            ), l.name)
            else l.name
          end`.as("name"),
          "l.icon",
          "l.color",
          "l.category_type",
          "l.description",
          sql<
            string | null
          >`case when exists (select 1 from category_budget_history h where h.ledger_id = l.id) then (select h.monthly_budget_minor::text from category_budget_history h where h.ledger_id = l.id and h.effective_from <= ${range.start.toISOString().slice(0, 10)}::date order by h.effective_from desc limit 1) else l.monthly_budget_minor::text end`.as(
            "monthly_budget_minor",
          ),
          sql<string>`coalesce((select sum(e.amount_minor) from entries e where e.ledger_id = l.id and e.kind = 'expense' and e.deleted_at is null and e.occurred_at >= date_trunc('month', now()) and e.occurred_at < date_trunc('month', now()) + interval '1 month'), 0)::text`.as(
            "budget_spent_minor",
          ),
          "l.currency",
          "last.occurred_at as last_entry_at",
          "m.muted",
          sql<boolean>`l.kind = 'friend' and exists (
            select 1
            from ledger_members pending_member
            inner join profiles pending_profile on pending_profile.id = pending_member.profile_id
            where pending_member.ledger_id = l.id
              and pending_member.archived_at is null
              and pending_member.profile_id <> m.profile_id
              and (pending_member.invite_pending = true or pending_profile.is_placeholder = true)
          )`.as("pending_invite"),
          "last.id as last_id",
          "last.kind as last_kind",
          "last.amount_minor as last_amount",
          "last.currency as last_currency",
          "last.note as last_note",
          "last.occurred_at as last_occurred_at",
          "last.created_by as last_created_by",
          "last.created_by_name as last_created_by_name",
          sql<string>`(
            select count(*) from entries u
            where u.ledger_id = l.id and u.deleted_at is null
              and u.created_at > m.last_read_at and u.created_by <> m.profile_id
              and (m.cleared_at is null or u.created_at > m.cleared_at)
          )`.as("unread_count"),
          balanceForPeriod(range.start, range.end).as("my_balance"),
        ])
        .where("m.profile_id", "=", userId)
        .where("m.archived_at", "is", null)
        .where("m.invite_pending", "=", false)
        .where("l.archived_at", "is", null)
        .orderBy(sql`last.occurred_at desc nulls last`)
        .orderBy("l.created_at", "desc")
        .execute();

      const body: z.input<typeof ledgerList> = {
        ledgers: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          name: r.name,
          icon: r.icon,
          color: r.color,
          categoryType: r.category_type,
          description: r.description,
          monthlyBudgetMinor: r.monthly_budget_minor?.toString() ?? null,
          budgetSpentMinor: r.budget_spent_minor,
          currency: r.currency,
          muted: r.muted,
          pendingInvite: r.pending_invite,
          lastEntryAt: r.last_entry_at?.toISOString() ?? null,
          unreadCount: Number(r.unread_count),
          myBalance: r.my_balance,
          lastEntry:
            r.last_id &&
            r.last_kind &&
            r.last_amount &&
            r.last_currency &&
            r.last_occurred_at &&
            r.last_created_by &&
            r.last_created_by_name
              ? {
                  id: r.last_id,
                  kind: r.last_kind,
                  amount: r.last_amount,
                  currency: r.last_currency,
                  note: r.last_note,
                  occurredAt: r.last_occurred_at.toISOString(),
                  createdBy: r.last_created_by,
                  createdByName: r.last_created_by_name,
                }
              : null,
        })),
      };
      return c.json(body, 200);
    })

    .post("/", validate("json", createLedgerInput), async (c) => {
      const userId = c.get("user").id;
      const input = c.req.valid("json");
      const others = [...new Set(input.memberIds)].filter((id) => id !== userId);
      if (input.kind === "category" && others.length > 0) {
        badRequest("category ledgers are personal and take no members");
      }
      if (input.kind === "friend" && others.length !== 1) {
        badRequest("friend ledgers need exactly one other member");
      }
      if (input.kind === "group" && others.length < 1) {
        badRequest("groups need at least one other member");
      }

      const result = await db.transaction().execute(async (trx) => {
        if (others.length > 0) {
          const found = await trx
            .selectFrom("profiles")
            .select("id")
            .where("id", "in", others)
            .execute();
          if (found.length !== others.length) badRequest("unknown member");
        }
        if (input.kind === "friend") {
          const existing = await trx
            .selectFrom("ledgers as l")
            .innerJoin("ledger_members as mine", "mine.ledger_id", "l.id")
            .innerJoin("ledger_members as other", "other.ledger_id", "l.id")
            .select([
              "l.id",
              "mine.archived_at as mineArchivedAt",
              "other.archived_at as otherArchivedAt",
            ])
            .where("l.kind", "=", "friend")
            .where("l.archived_at", "is", null)
            .where("mine.profile_id", "=", userId)
            .where("other.profile_id", "=", others[0]!)
            .executeTakeFirst();
          if (existing) {
            if (existing.mineArchivedAt) {
              await trx
                .updateTable("ledger_members")
                .set({
                  archived_at: null,
                  invite_pending: false,
                })
                .where("ledger_id", "=", existing.id)
                .where("profile_id", "=", userId)
                .execute();
            }
            if (existing.otherArchivedAt) {
              await trx
                .updateTable("ledger_members")
                .set({ archived_at: null, invite_pending: true })
                .where("ledger_id", "=", existing.id)
                .where("profile_id", "=", others[0]!)
                .execute();
            }
            return {
              ledger: await ledgerDetailOf(trx, existing.id, userId),
              systemEntryId: null as string | null,
            };
          }
        }
        if (input.kind === "category") {
          const duplicate = await trx
            .selectFrom("ledgers")
            .select("id")
            .where("owner_id", "=", userId)
            .where("kind", "=", "category")
            .where("category_type", "=", input.categoryType ?? "outflow")
            .where(sql`lower(name)`, "=", input.name.toLowerCase())
            .where("archived_at", "is", null)
            .executeTakeFirst();
          if (duplicate) badRequest("You already have a category called " + input.name);
        }
        const created = await trx
          .insertInto("ledgers")
          .values({
            kind: input.kind,
            name: input.name,
            currency: input.currency,
            icon: input.icon ?? null,
            color: input.color ?? null,
            category_type: input.kind === "category" ? (input.categoryType ?? "outflow") : null,
            description:
              input.kind === "category" || input.kind === "group"
                ? (input.description ?? null)
                : null,
            monthly_budget_minor:
              (input.kind === "group" ||
                (input.kind === "category" && input.categoryType === "outflow")) &&
              input.monthlyBudgetMinor
                ? BigInt(input.monthlyBudgetMinor)
                : null,
            owner_id: userId,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        if (
          input.kind === "category" &&
          input.categoryType === "outflow" &&
          input.monthlyBudgetMinor
        ) {
          const today = new Date();
          const effectiveFrom = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
            .toISOString()
            .slice(0, 10);
          await trx
            .insertInto("category_budget_history")
            .values({
              ledger_id: created.id,
              effective_from: effectiveFrom,
              monthly_budget_minor: BigInt(input.monthlyBudgetMinor),
            })
            .execute();
        }
        await trx
          .insertInto("ledger_members")
          .values([
            { ledger_id: created.id, profile_id: userId, role: "owner" },
            ...others.map((id) => ({ ledger_id: created.id, profile_id: id })),
          ])
          .execute();
        let systemEntryId: string | null = null;
        if (input.kind === "group") {
          const actor = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const systemEntry = await trx
            .insertInto("entries")
            .values({
              ledger_id: created.id,
              kind: "system",
              amount_minor: 0n,
              currency: input.currency,
              occurred_at: new Date(),
              note: `${actor.name} created the group`,
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          systemEntryId = systemEntry.id;
          await trx
            .updateTable("ledgers")
            .set({ last_entry_at: new Date() })
            .where("id", "=", created.id)
            .execute();
        }
        return { ledger: await ledgerDetailOf(trx, created.id, userId), systemEntryId };
      });

      if (result.systemEntryId) {
        await jobs
          .notifyMembers({
            ledgerId: result.ledger.id,
            entryId: result.systemEntryId,
            actorId: userId,
          })
          .catch((err: unknown) => console.error("enqueue group-created notification failed", err));
      }
      return c.json({ ledger: result.ledger }, 201);
    })

    .patch(
      "/:id",
      validate("param", ledgerParam),
      validate("json", updateCategoryInput),
      async (c) => {
        const { id } = c.req.valid("param");
        const input = c.req.valid("json");
        const userId = c.get("user").id;
        const result = await db.transaction().execute(async (trx) => {
          const current = await trx
            .selectFrom("ledgers")
            .selectAll()
            .where("id", "=", id)
            .where("owner_id", "=", userId)
            .where("kind", "=", "category")
            .where("archived_at", "is", null)
            .forUpdate()
            .executeTakeFirst();
          if (!current) throw new HTTPException(404, { message: "category not found" });
          const duplicate = await trx
            .selectFrom("ledgers")
            .select("id")
            .where("owner_id", "=", userId)
            .where("kind", "=", "category")
            .where("category_type", "=", input.categoryType)
            .where(sql`lower(name)`, "=", input.name.toLowerCase())
            .where("archived_at", "is", null)
            .where("id", "!=", id)
            .executeTakeFirst();
          if (duplicate) badRequest("You already have a category called " + input.name);
          await trx
            .updateTable("ledgers")
            .set({
              name: input.name,
              category_type: input.categoryType,
              icon: input.icon ?? current.icon,
              color: input.color ?? current.color,
              description: input.description ?? null,
              monthly_budget_minor:
                input.categoryType === "outflow" && input.monthlyBudgetMinor
                  ? BigInt(input.monthlyBudgetMinor)
                  : null,
            })
            .where("id", "=", id)
            .execute();
          if (input.categoryType === "outflow") {
            const today = new Date();
            const effectiveFrom = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
              .toISOString()
              .slice(0, 10);
            await trx
              .insertInto("category_budget_history")
              .values({
                ledger_id: id,
                effective_from: effectiveFrom,
                monthly_budget_minor: input.monthlyBudgetMinor
                  ? BigInt(input.monthlyBudgetMinor)
                  : 0n,
              })
              .onConflict((oc) =>
                oc.columns(["ledger_id", "effective_from"]).doUpdateSet({
                  monthly_budget_minor: input.monthlyBudgetMinor
                    ? BigInt(input.monthlyBudgetMinor)
                    : 0n,
                }),
              )
              .execute();
          }
          return ledgerDetailOf(trx, id, userId);
        });
        return c.json({ ledger: result }, 200);
      },
    )
    .delete("/:id", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      const result = await db.transaction().execute(async (trx) => {
        const category = await trx
          .selectFrom("ledgers")
          .select(["id", "name"])
          .where("id", "=", id)
          .where("owner_id", "=", userId)
          .where("kind", "=", "category")
          .where("archived_at", "is", null)
          .forUpdate()
          .executeTakeFirst();
        if (!category) throw new HTTPException(404, { message: "category not found" });
        const count = await trx
          .selectFrom("entries")
          .select(sql<number>`count(*)::int`.as("count"))
          .where("ledger_id", "=", id)
          .where("deleted_at", "is", null)
          .executeTakeFirstOrThrow();
        await trx
          .updateTable("ledgers")
          .set({ archived_at: new Date() })
          .where("id", "=", id)
          .execute();
        return { name: category.name, entryCount: count.count };
      });
      return c.json(result, 200);
    })
    .post("/:id/restore", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      const restored = await db
        .updateTable("ledgers")
        .set({ archived_at: null })
        .where("id", "=", id)
        .where("owner_id", "=", userId)
        .where("kind", "=", "category")
        .where("archived_at", "is not", null)
        .returning("id")
        .executeTakeFirst();
      if (!restored) throw new HTTPException(404, { message: "category not found" });
      return c.json({ restored: true }, 200);
    })
    .delete("/:id/friend", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      await db.transaction().execute(async (trx) => {
        await requireMember(trx, id, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select("kind")
          .where("id", "=", id)
          .forUpdate()
          .executeTakeFirst();
        if (!ledger || ledger.kind !== "friend") {
          throw new HTTPException(400, {
            message: "only a friend conversation can be removed",
          });
        }
        await trx
          .updateTable("ledger_members")
          .set({ archived_at: new Date() })
          .where("ledger_id", "=", id)
          .where("profile_id", "=", userId)
          .execute();
      });
      return c.json({ removed: true }, 200);
    })
    .patch(
      "/:id/members/:memberId/role",
      validate("param", groupMemberParam),
      validate("json", groupMemberRoleInput),
      async (c) => {
        const { id, memberId } = c.req.valid("param");
        const { role } = c.req.valid("json");
        const userId = c.get("user").id;
        const systemEntryId = await db.transaction().execute(async (trx) => {
          const actor = await requireMember(trx, id, userId);
          const ledger = await trx
            .selectFrom("ledgers")
            .select(["kind", "currency"])
            .where("id", "=", id)
            .executeTakeFirstOrThrow();
          if (ledger.kind !== "group")
            throw new HTTPException(400, { message: "member roles are only available for groups" });
          if (actor.role !== "owner")
            throw new HTTPException(403, { message: "only group admins can change roles" });
          const target = await trx
            .selectFrom("ledger_members")
            .select(["role"])
            .where("ledger_id", "=", id)
            .where("profile_id", "=", memberId)
            .where("archived_at", "is", null)
            .where("invite_pending", "=", false)
            .forUpdate()
            .executeTakeFirst();
          if (!target) throw new HTTPException(404, { message: "member not found" });
          if (target.role === "owner" && role === "member") {
            const admins = await trx
              .selectFrom("ledger_members")
              .select("profile_id")
              .where("ledger_id", "=", id)
              .where("role", "=", "owner")
              .where("archived_at", "is", null)
              .execute();
            if (admins.length <= 1)
              throw new HTTPException(409, { message: "the group must keep at least one admin" });
          }
          await trx
            .updateTable("ledger_members")
            .set({ role })
            .where("ledger_id", "=", id)
            .where("profile_id", "=", memberId)
            .execute();
          const actorProfile = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const targetProfile = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", memberId)
            .executeTakeFirstOrThrow();
          const systemEntry = await trx
            .insertInto("entries")
            .values({
              ledger_id: id,
              kind: "system",
              amount_minor: 0n,
              currency: ledger.currency,
              occurred_at: new Date(),
              note:
                actorProfile.name +
                (role === "owner" ? " made " : " removed admin role from ") +
                targetProfile.name,
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          await trx
            .updateTable("ledgers")
            .set({ last_entry_at: new Date() })
            .where("id", "=", id)
            .execute();
          return systemEntry.id;
        });
        await jobs
          .notifyMembers({ ledgerId: id, entryId: systemEntryId, actorId: userId })
          .catch((err: unknown) => console.error("enqueue role notification failed", err));
        return c.json({ updated: true }, 200);
      },
    )
    .delete("/:id/members/:memberId", validate("param", groupMemberParam), async (c) => {
      const { id, memberId } = c.req.valid("param");
      const userId = c.get("user").id;
      const systemEntryId = await db.transaction().execute(async (trx) => {
        const actor = await requireMember(trx, id, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "currency"])
          .where("id", "=", id)
          .executeTakeFirstOrThrow();
        if (ledger.kind !== "group")
          throw new HTTPException(400, { message: "members can only be removed from groups" });
        if (actor.role !== "owner")
          throw new HTTPException(403, { message: "only group admins can remove members" });
        const target = await trx
          .selectFrom("ledger_members")
          .select(["role"])
          .where("ledger_id", "=", id)
          .where("profile_id", "=", memberId)
          .where("archived_at", "is", null)
          .forUpdate()
          .executeTakeFirst();
        if (!target) throw new HTTPException(404, { message: "member not found" });
        const balance = await trx
          .selectFrom("ledger_balances")
          .select("balance_minor")
          .where("ledger_id", "=", id)
          .where("profile_id", "=", memberId)
          .executeTakeFirst();
        if (BigInt(balance?.balance_minor ?? "0") !== 0n)
          throw new HTTPException(409, {
            message: "settle this member's balance before removing them",
          });
        if (target.role === "owner") {
          const admins = await trx
            .selectFrom("ledger_members")
            .select("profile_id")
            .where("ledger_id", "=", id)
            .where("role", "=", "owner")
            .where("archived_at", "is", null)
            .execute();
          if (admins.length <= 1)
            throw new HTTPException(409, {
              message: "promote another admin before removing the last admin",
            });
        }
        await trx
          .updateTable("ledger_members")
          .set({ archived_at: new Date() })
          .where("ledger_id", "=", id)
          .where("profile_id", "=", memberId)
          .execute();
        const [actorProfile, targetProfile] = await Promise.all([
          trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow(),
          trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", memberId)
            .executeTakeFirstOrThrow(),
        ]);
        const entry = await trx
          .insertInto("entries")
          .values({
            ledger_id: id,
            kind: "system",
            amount_minor: 0n,
            currency: ledger.currency,
            occurred_at: new Date(),
            note: actorProfile.name + " removed " + targetProfile.name + " from the group",
            created_by: userId,
            idempotency_key: crypto.randomUUID(),
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        await trx
          .updateTable("ledgers")
          .set({ last_entry_at: new Date() })
          .where("id", "=", id)
          .execute();
        return entry.id;
      });
      await jobs
        .notifyMembers({ ledgerId: id, entryId: systemEntryId, actorId: userId })
        .catch((err: unknown) => console.error("enqueue member removal notification failed", err));
      return c.json({ removed: true }, 200);
    })
    .post("/:id/leave", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      const systemEntryId = await db.transaction().execute(async (trx) => {
        const actor = await requireMember(trx, id, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "owner_id", "currency"])
          .where("id", "=", id)
          .forUpdate()
          .executeTakeFirstOrThrow();
        if (ledger.kind !== "group")
          throw new HTTPException(400, { message: "only group members can leave a group" });
        const balance = await trx
          .selectFrom("ledger_balances")
          .select("balance_minor")
          .where("ledger_id", "=", id)
          .where("profile_id", "=", userId)
          .executeTakeFirst();
        if (BigInt(balance?.balance_minor ?? "0") !== 0n)
          throw new HTTPException(409, { message: "settle your group balance before leaving" });
        if (actor.role === "owner") {
          const admins = await trx
            .selectFrom("ledger_members")
            .select("profile_id")
            .where("ledger_id", "=", id)
            .where("role", "=", "owner")
            .where("archived_at", "is", null)
            .execute();
          if (admins.length <= 1) {
            const successor = await trx
              .selectFrom("ledger_members")
              .select("profile_id")
              .where("ledger_id", "=", id)
              .where("profile_id", "!=", userId)
              .where("archived_at", "is", null)
              .where("invite_pending", "=", false)
              .orderBy("joined_at", "asc")
              .executeTakeFirst();
            if (!successor)
              throw new HTTPException(409, {
                message: "you cannot leave as the last group member",
              });
            await trx
              .updateTable("ledger_members")
              .set({ role: "owner" })
              .where("ledger_id", "=", id)
              .where("profile_id", "=", successor.profile_id)
              .execute();
            if (ledger.owner_id === userId)
              await trx
                .updateTable("ledgers")
                .set({ owner_id: successor.profile_id })
                .where("id", "=", id)
                .execute();
          }
        }
        await trx
          .updateTable("ledger_members")
          .set({ archived_at: new Date() })
          .where("ledger_id", "=", id)
          .where("profile_id", "=", userId)
          .execute();
        const profile = await trx
          .selectFrom("profiles")
          .select("name")
          .where("id", "=", userId)
          .executeTakeFirstOrThrow();
        const entry = await trx
          .insertInto("entries")
          .values({
            ledger_id: id,
            kind: "system",
            amount_minor: 0n,
            currency: ledger.currency,
            occurred_at: new Date(),
            note: profile.name + " left the group",
            created_by: userId,
            idempotency_key: crypto.randomUUID(),
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        await trx
          .updateTable("ledgers")
          .set({ last_entry_at: new Date() })
          .where("id", "=", id)
          .execute();
        return entry.id;
      });
      await jobs
        .notifyMembers({ ledgerId: id, entryId: systemEntryId, actorId: userId })
        .catch((err: unknown) => console.error("enqueue member leave notification failed", err));
      return c.json({ left: true }, 200);
    })
    .delete("/:id/group", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      const systemEntryId = await db.transaction().execute(async (trx) => {
        const actor = await requireMember(trx, id, userId);
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "currency"])
          .where("id", "=", id)
          .forUpdate()
          .executeTakeFirstOrThrow();
        if (ledger.kind !== "group")
          throw new HTTPException(400, { message: "only groups can be deleted here" });
        if (actor.role !== "owner")
          throw new HTTPException(403, { message: "only group admins can delete a group" });
        const profile = await trx
          .selectFrom("profiles")
          .select("name")
          .where("id", "=", userId)
          .executeTakeFirstOrThrow();
        const entry = await trx
          .insertInto("entries")
          .values({
            ledger_id: id,
            kind: "system",
            amount_minor: 0n,
            currency: ledger.currency,
            occurred_at: new Date(),
            note: profile.name + " deleted the group",
            created_by: userId,
            idempotency_key: crypto.randomUUID(),
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        await trx.deleteFrom("invites").where("ledger_id", "=", id).execute();
        await trx
          .updateTable("ledgers")
          .set({ archived_at: new Date() })
          .where("id", "=", id)
          .execute();
        return entry.id;
      });
      await jobs
        .notifyMembers({ ledgerId: id, entryId: systemEntryId, actorId: userId })
        .catch((err: unknown) => console.error("enqueue group deletion notification failed", err));
      return c.json({ deleted: true }, 200);
    })
    .post(
      "/:id/clear-group",
      validate("param", ledgerParam),
      validate("json", z.object({ confirmBalanceLoss: z.boolean().default(false) })),
      async (c) => {
        const { id } = c.req.valid("param");
        const { confirmBalanceLoss } = c.req.valid("json");
        const userId = c.get("user").id;
        const systemEntryId = await db.transaction().execute(async (trx) => {
          const actor = await requireMember(trx, id, userId);
          const ledger = await trx
            .selectFrom("ledgers")
            .select(["kind", "currency"])
            .where("id", "=", id)
            .forUpdate()
            .executeTakeFirstOrThrow();
          if (ledger.kind !== "group")
            throw new HTTPException(400, { message: "only groups can be cleared here" });
          if (actor.role !== "owner")
            throw new HTTPException(403, { message: "only group admins can clear group data" });
          const balances = await trx
            .selectFrom("ledger_balances")
            .select("balance_minor")
            .where("ledger_id", "=", id)
            .execute();
          const nonZero = balances.some((row) => BigInt(row.balance_minor ?? "0") !== 0n);
          if (nonZero && !confirmBalanceLoss)
            throw new HTTPException(409, {
              message:
                "group balances are not zero; explicit balance-loss confirmation is required",
            });
          await trx
            .updateTable("entries")
            .set({ deleted_at: new Date() })
            .where("ledger_id", "=", id)
            .where("deleted_at", "is", null)
            .execute();
          const profile = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const entry = await trx
            .insertInto("entries")
            .values({
              ledger_id: id,
              kind: "system",
              amount_minor: 0n,
              currency: ledger.currency,
              occurred_at: new Date(),
              note: profile.name + " cleared group data",
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          await trx
            .updateTable("ledgers")
            .set({ last_entry_at: new Date() })
            .where("id", "=", id)
            .execute();
          return entry.id;
        });
        await jobs
          .notifyMembers({ ledgerId: id, entryId: systemEntryId, actorId: userId })
          .catch((err: unknown) => console.error("enqueue group clear notification failed", err));
        return c.json({ cleared: true }, 200);
      },
    )

    .patch(
      "/:id/group",
      validate("param", ledgerParam),
      validate("json", updateGroupInput),
      async (c) => {
        const { id } = c.req.valid("param");
        const input = c.req.valid("json");
        const userId = c.get("user").id;
        const result = await db.transaction().execute(async (trx) => {
          const membership = await requireMember(trx, id, userId);
          const group = await trx
            .selectFrom("ledgers")
            .select(["kind", "currency"])
            .where("id", "=", id)
            .forUpdate()
            .executeTakeFirst();
          if (!group || group.kind !== "group")
            throw new HTTPException(404, { message: "group not found" });
          if (membership.role !== "owner")
            throw new HTTPException(403, { message: "only group admins can edit group details" });
          await trx
            .updateTable("ledgers")
            .set({
              name: input.name,
              description: input.description,
              monthly_budget_minor: input.monthlyBudgetMinor
                ? BigInt(input.monthlyBudgetMinor)
                : null,
              icon: input.icon,
              color: input.color,
            })
            .where("id", "=", id)
            .execute();
          const actor = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const systemEntry = await trx
            .insertInto("entries")
            .values({
              ledger_id: id,
              kind: "system",
              amount_minor: 0n,
              currency: group.currency,
              occurred_at: new Date(),
              note: actor.name + " updated group details",
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          await trx
            .updateTable("ledgers")
            .set({ last_entry_at: new Date() })
            .where("id", "=", id)
            .execute();
          return { ledger: await ledgerDetailOf(trx, id, userId), systemEntryId: systemEntry.id };
        });
        await jobs
          .notifyMembers({ ledgerId: id, entryId: result.systemEntryId, actorId: userId })
          .catch((err: unknown) => console.error("enqueue group update notification failed", err));
        return c.json({ ledger: result.ledger }, 200);
      },
    )

    .get("/:id", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      const ledger = await db.transaction().execute(async (trx) => {
        await requireMember(trx, id, userId);
        return ledgerDetailOf(trx, id, userId);
      });
      return c.json({ ledger }, 200);
    })

    .get("/:id/balances", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const balances = await db.transaction().execute(async (trx) => {
        await requireMember(trx, id, c.get("user").id);
        return memberBalances(trx, id);
      });
      return c.json({ balances } satisfies z.input<typeof ledgerBalances>, 200);
    })

    .get("/:id/settle-up", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const balances = await db.transaction().execute(async (trx) => {
        await requireMember(trx, id, c.get("user").id);
        return memberBalances(trx, id);
      });
      const transfers = money.simplifyDebts(
        new Map(balances.map((b) => [b.userId, BigInt(b.balance)])),
      );
      const body: z.input<typeof settleUp> = {
        transfers: transfers.map((t) => ({ from: t.from, to: t.to, amount: t.amount.toString() })),
      };
      return c.json(body, 200);
    })

    .post("/:id/read", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const updated = await db
        .updateTable("ledger_members")
        .set({ last_read_at: sql<Date>`now()` })
        .where("ledger_id", "=", id)
        .where("profile_id", "=", c.get("user").id)
        .where("archived_at", "is", null)
        .where("invite_pending", "=", false)
        .returning("last_read_at")
        .executeTakeFirst();
      if (!updated) throw new HTTPException(404, { message: "ledger not found" });
      const body: z.input<typeof markReadOutput> = {
        lastReadAt: updated.last_read_at.toISOString(),
      };
      return c.json(body, 200);
    });
}
