import { z } from "zod";
import { createInviteInput, createPlaceholderFriendInput } from "@cashflow/shared";
import { Hono } from "hono";
import { sql, type Kysely } from "kysely";
import { HTTPException } from "hono/http-exception";
import type { AppDeps, AppEnv } from "../context";
import type { DB } from "../db/types";
import { ledgerParam, requireMember, validate } from "../http";

const codeParam = z.object({ code: z.string().min(12).max(100) });
const phoneKey = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};
async function inviteeProfile(trx: Kysely<DB>, rawPhone: string, name: string) {
  const phone = phoneKey(rawPhone);
  const existingUser = await trx
    .selectFrom("user")
    .select(["id", "name"])
    .where(
      sql<boolean>`case
      when length(regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g')) = 12
        and left(regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g'), 2) = '91'
        then right(regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g'), 10)
      when length(regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g')) = 11
        and left(regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g'), 1) = '0'
        then right(regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g'), 10)
      else regexp_replace(coalesce("phoneNumber", ''), '[^0-9]', '', 'g')
    end = ${phone}`,
    )
    .executeTakeFirst();

  if (existingUser) {
    const profile = await trx
      .selectFrom("profiles")
      .select("id")
      .where("id", "=", existingUser.id)
      .executeTakeFirst();
    if (!profile) {
      await trx
        .insertInto("profiles")
        .values({ id: existingUser.id, name: existingUser.name, phone, is_placeholder: false })
        .execute();
    }
    return existingUser.id;
  }

  const placeholder = await trx
    .selectFrom("profiles")
    .select("id")
    .where(
      sql<boolean>`case when length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) = 12 and left(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 2) = '91' then right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) when length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) = 11 and left(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 1) = '0' then right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) else regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') end = ${phone}`,
    )
    .where("is_placeholder", "=", true)
    .executeTakeFirst();
  if (placeholder) return placeholder.id;

  const id = `placeholder_${crypto.randomUUID()}`;
  const now = new Date();
  await trx
    .insertInto("user")
    .values({
      id,
      name,
      email: `${id}@placeholder.cashflow.invalid`,
      emailVerified: false,
      image: null,
      phoneNumber: null,
      phoneNumberVerified: false,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await trx.insertInto("profiles").values({ id, name, phone, is_placeholder: true }).execute();
  return id;
}

export async function mergePhonePlaceholders(trx: Kysely<DB>, phone: string, userId: string) {
  const placeholders = await trx
    .selectFrom("profiles")
    .select("id")
    .where(
      sql<boolean>`case when length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) = 12 and left(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 2) = '91' then right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) when length(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) = 11 and left(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 1) = '0' then right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) else regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') end = ${phone}`,
    )
    .where("is_placeholder", "=", true)
    .where("id", "!=", userId)
    .execute();

  for (const placeholder of placeholders) {
    const oldShares = await trx
      .selectFrom("entry_shares")
      .select(["entry_id", "paid_minor", "owed_minor"])
      .where("profile_id", "=", placeholder.id)
      .execute();

    for (const share of oldShares) {
      const existing = await trx
        .selectFrom("entry_shares")
        .select(["paid_minor", "owed_minor"])
        .where("entry_id", "=", share.entry_id)
        .where("profile_id", "=", userId)
        .executeTakeFirst();
      if (existing) {
        await trx
          .updateTable("entry_shares")
          .set({
            paid_minor: sql<string>`${existing.paid_minor}::bigint + ${share.paid_minor}::bigint`,
            owed_minor: sql<string>`${existing.owed_minor}::bigint + ${share.owed_minor}::bigint`,
          })
          .where("entry_id", "=", share.entry_id)
          .where("profile_id", "=", userId)
          .execute();
        await trx
          .deleteFrom("entry_shares")
          .where("entry_id", "=", share.entry_id)
          .where("profile_id", "=", placeholder.id)
          .execute();
      } else {
        await trx
          .updateTable("entry_shares")
          .set({ profile_id: userId })
          .where("entry_id", "=", share.entry_id)
          .where("profile_id", "=", placeholder.id)
          .execute();
      }
    }

    const memberships = await trx
      .selectFrom("ledger_members")
      .select("ledger_id")
      .where("profile_id", "=", placeholder.id)
      .execute();
    for (const membership of memberships) {
      const alreadyMember = await trx
        .selectFrom("ledger_members")
        .select("ledger_id")
        .where("ledger_id", "=", membership.ledger_id)
        .where("profile_id", "=", userId)
        .executeTakeFirst();
      if (alreadyMember) {
        await trx
          .updateTable("ledger_members")
          .set({ invite_pending: false })
          .where("ledger_id", "=", membership.ledger_id)
          .where("profile_id", "=", userId)
          .execute();
        await trx
          .deleteFrom("ledger_members")
          .where("ledger_id", "=", membership.ledger_id)
          .where("profile_id", "=", placeholder.id)
          .execute();
      } else {
        await trx
          .updateTable("ledger_members")
          .set({ profile_id: userId, invite_pending: false })
          .where("ledger_id", "=", membership.ledger_id)
          .where("profile_id", "=", placeholder.id)
          .execute();
      }
    }

    const contactRows = await trx
      .selectFrom("contacts")
      .select(["id", "owner_id"])
      .where("profile_id", "=", placeholder.id)
      .execute();
    for (const contact of contactRows) {
      const duplicate = await trx
        .selectFrom("contacts")
        .select("id")
        .where("owner_id", "=", contact.owner_id)
        .where("profile_id", "=", userId)
        .executeTakeFirst();
      if (duplicate) {
        await trx.deleteFrom("contacts").where("id", "=", contact.id).execute();
      } else {
        await trx
          .updateTable("contacts")
          .set({ profile_id: userId })
          .where("id", "=", contact.id)
          .execute();
      }
    }

    await trx.deleteFrom("user").where("id", "=", placeholder.id).execute();
  }
}

export function inviteRoutes({ db, webOrigin, jobs }: AppDeps) {
  return new Hono<AppEnv>()
    .post("/friend", validate("json", createPlaceholderFriendInput), async (c) => {
      const input = c.req.valid("json");
      const userId = c.get("user").id;
      const result = await db.transaction().execute(async (trx) => {
        const inviteeId = await inviteeProfile(trx, input.phone, input.name);
        const invitee = await trx
          .selectFrom("profiles")
          .select("is_placeholder")
          .where("id", "=", inviteeId)
          .executeTakeFirstOrThrow();
        if (inviteeId === userId) {
          throw new HTTPException(400, { message: "you cannot invite your own phone number" });
        }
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
          .where("other.profile_id", "=", inviteeId)
          .executeTakeFirst();
        const created =
          existing ??
          (await trx
            .insertInto("ledgers")
            .values({
              kind: "friend",
              name: input.name,
              currency: input.currency,
              owner_id: userId,
            })
            .returning("id")
            .executeTakeFirstOrThrow());
        if (existing?.mineArchivedAt) {
          await trx
            .updateTable("ledger_members")
            .set({ archived_at: null, invite_pending: false })
            .where("ledger_id", "=", created.id)
            .where("profile_id", "=", userId)
            .execute();
        }
        if (existing?.otherArchivedAt) {
          await trx
            .updateTable("ledger_members")
            .set({ archived_at: null, invite_pending: true })
            .where("ledger_id", "=", created.id)
            .where("profile_id", "=", inviteeId)
            .execute();
        }
        if (!existing) {
          await trx
            .insertInto("ledger_members")
            .values([
              { ledger_id: created.id, profile_id: userId, role: "owner" },
              {
                ledger_id: created.id,
                profile_id: inviteeId,
                role: "member",
                invite_pending: true,
              },
            ])
            .execute();
        }
        if (!existing || existing.otherArchivedAt || invitee.is_placeholder) {
          await trx
            .updateTable("ledger_members")
            .set({ invite_pending: true })
            .where("ledger_id", "=", created.id)
            .where("profile_id", "=", inviteeId)
            .where("archived_at", "is", null)
            .execute();
        }
        const code = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
        const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
        await trx
          .insertInto("invites")
          .values({
            ledger_id: created.id,
            code,
            created_by: userId,
            expires_at: expiresAt,
            invitee_phone: phoneKey(input.phone),
            invitee_name: input.name,
          })
          .execute();
        await trx
          .deleteFrom("contacts")
          .where("owner_id", "=", userId)
          .where("phone", "=", phoneKey(input.phone))
          .execute();
        await trx
          .insertInto("contacts")
          .values({
            owner_id: userId,
            profile_id: inviteeId,
            phone: phoneKey(input.phone),
            display_name: input.name,
          })
          .execute();
        return { ledgerId: created.id, code, expiresAt: expiresAt.toISOString() };
      });
      return c.json(
        {
          ...result,
          url: webOrigin.replace(/\/$/, "") + "/invite/" + result.code,
        },
        201,
      );
    })
    .post(
      "/ledgers/:id",
      validate("param", ledgerParam),
      validate("json", createInviteInput),
      async (c) => {
        const { id } = c.req.valid("param");
        const input = c.req.valid("json");
        const userId = c.get("user").id;
        const invite = await db.transaction().execute(async (trx) => {
          const membership = await requireMember(trx, id, userId);
          const ledgerInfo = await trx
            .selectFrom("ledgers")
            .select(["id", "kind"])
            .where("id", "=", id)
            .executeTakeFirstOrThrow();
          if (ledgerInfo.kind === "group" && membership.role !== "owner") {
            throw new HTTPException(403, { message: "only group admins can add members" });
          }
          if (ledgerInfo.kind === "category") {
            throw new HTTPException(400, { message: "personal ledgers cannot be invited to" });
          }
          const code = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
          const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
          await trx
            .insertInto("invites")
            .values({
              ledger_id: id,
              code,
              created_by: userId,
              expires_at: expiresAt,
              invitee_phone: input.phone ? phoneKey(input.phone) : null,
              invitee_name: input.name ?? null,
            })
            .execute();
          if (input.phone && input.name) {
            const inviteeId = await inviteeProfile(trx, input.phone, input.name);
            if (inviteeId === userId) {
              throw new HTTPException(400, { message: "you cannot invite your own phone number" });
            }
            const existingMember = await trx
              .selectFrom("ledger_members")
              .select(["archived_at", "invite_pending"])
              .where("ledger_id", "=", id)
              .where("profile_id", "=", inviteeId)
              .executeTakeFirst();
            if (existingMember && !existingMember.archived_at && !existingMember.invite_pending) {
              throw new HTTPException(409, { message: "this person is already a member" });
            }
            if (!existingMember || existingMember.archived_at || existingMember.invite_pending) {
              await trx
                .insertInto("ledger_members")
                .values({
                  ledger_id: id,
                  profile_id: inviteeId,
                  role: "member",
                  invite_pending: true,
                })
                .onConflict((oc) =>
                  oc.columns(["ledger_id", "profile_id"]).doUpdateSet({
                    archived_at: null,
                    invite_pending: true,
                  }),
                )
                .execute();
            }
            await trx
              .deleteFrom("contacts")
              .where("owner_id", "=", userId)
              .where("phone", "=", phoneKey(input.phone))
              .execute();
            await trx
              .insertInto("contacts")
              .values({
                owner_id: userId,
                profile_id: inviteeId,
                phone: phoneKey(input.phone),
                display_name: input.name,
              })
              .execute();
          }
          const ledgerCurrencyInfo = await trx
            .selectFrom("ledgers")
            .select(["kind", "currency"])
            .where("id", "=", id)
            .executeTakeFirstOrThrow();
          let systemEntryId: string | null = null;
          if (ledgerCurrencyInfo.kind === "group") {
            const actor = await trx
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
                currency: ledgerCurrencyInfo.currency,
                occurred_at: new Date(),
                note: actor.name + " invited " + (input.name ?? input.phone ?? "a member"),
                created_by: userId,
                idempotency_key: crypto.randomUUID(),
              })
              .returning("id")
              .executeTakeFirstOrThrow();
            systemEntryId = entry.id;
            await trx
              .updateTable("ledgers")
              .set({ last_entry_at: new Date() })
              .where("id", "=", id)
              .execute();
          }
          return { code, expiresAt: expiresAt.toISOString(), ledgerId: id, systemEntryId };
        });
        if (invite.systemEntryId) {
          await jobs
            .notifyMembers({
              ledgerId: invite.ledgerId,
              entryId: invite.systemEntryId,
              actorId: userId,
            })
            .catch((err: unknown) =>
              console.error("enqueue group invite notification failed", err),
            );
        }
        return c.json(
          {
            code: invite.code,
            expiresAt: invite.expiresAt,
            ledgerId: invite.ledgerId,
            url: webOrigin.replace(/\/$/, "") + "/invite/" + invite.code,
          },
          201,
        );
      },
    )
    .get("/:code", validate("param", codeParam), async (c) => {
      const { code } = c.req.valid("param");
      const invite = await db
        .selectFrom("invites as i")
        .innerJoin("ledgers as l", "l.id", "i.ledger_id")
        .innerJoin("profiles as p", "p.id", "i.created_by")
        .select([
          "i.code",
          "i.expires_at as expiresAt",
          "i.invitee_phone as inviteePhone",
          "i.invitee_name as inviteeName",
          "l.id as ledgerId",
          "l.name as ledgerName",
          "l.kind as ledgerKind",
          "l.icon as ledgerIcon",
          sql<number>`(select count(*)::int from ledger_members lm where lm.ledger_id = l.id and lm.archived_at is null)`.as(
            "memberCount",
          ),
          "p.name as inviterName",
        ])
        .where("i.code", "=", code)
        .where("l.archived_at", "is", null)
        .executeTakeFirst();
      if (!invite || invite.expiresAt <= new Date()) {
        throw new HTTPException(404, { message: "invite expired or unavailable" });
      }
      const phone = await db
        .selectFrom("user")
        .select("phoneNumber")
        .where("id", "=", c.get("user").id)
        .executeTakeFirst();
      if (invite.inviteePhone && phoneKey(phone?.phoneNumber ?? "") !== invite.inviteePhone) {
        throw new HTTPException(403, {
          message: "this invite was sent to a different phone number",
        });
      }
      return c.json({
        invite: {
          code: invite.code,
          ledgerId: invite.ledgerId,
          ledgerName: invite.ledgerName,
          ledgerKind: invite.ledgerKind,
          ledgerIcon: invite.ledgerIcon,
          memberCount: invite.memberCount,
          inviterName: invite.inviterName,
          inviteeName: invite.inviteeName,
          expiresAt: invite.expiresAt.toISOString(),
        },
      });
    })
    .post("/:code/accept", validate("param", codeParam), async (c) => {
      const { code } = c.req.valid("param");
      const userId = c.get("user").id;
      const result = await db.transaction().execute(async (trx) => {
        const invite = await trx
          .selectFrom("invites")
          .selectAll()
          .where("code", "=", code)
          .forUpdate()
          .executeTakeFirst();
        if (!invite || invite.expires_at <= new Date()) {
          throw new HTTPException(404, { message: "invite expired or unavailable" });
        }
        const activeLedger = await trx
          .selectFrom("ledgers")
          .select("archived_at")
          .where("id", "=", invite.ledger_id)
          .executeTakeFirst();
        if (!activeLedger || activeLedger.archived_at)
          throw new HTTPException(404, { message: "invite expired or unavailable" });
        const phone = await trx
          .selectFrom("user")
          .select("phoneNumber")
          .where("id", "=", userId)
          .executeTakeFirst();
        if (invite.invitee_phone && phoneKey(phone?.phoneNumber ?? "") !== invite.invitee_phone) {
          throw new HTTPException(403, { message: "sign in with the invited phone number" });
        }
        await trx
          .insertInto("ledger_members")
          .values({ ledger_id: invite.ledger_id, profile_id: userId })
          .onConflict((oc) =>
            oc.columns(["ledger_id", "profile_id"]).doUpdateSet({
              archived_at: null,
              invite_pending: false,
            }),
          )
          .execute();
        if (invite.invitee_phone) {
          await mergePhonePlaceholders(trx, invite.invitee_phone, userId);
        }
        const ledger = await trx
          .selectFrom("ledgers")
          .select(["kind", "currency"])
          .where("id", "=", invite.ledger_id)
          .executeTakeFirstOrThrow();
        let systemEntryId: string | null = null;
        if (ledger.kind === "group") {
          const profile = await trx
            .selectFrom("profiles")
            .select("name")
            .where("id", "=", userId)
            .executeTakeFirstOrThrow();
          const systemEntry = await trx
            .insertInto("entries")
            .values({
              ledger_id: invite.ledger_id,
              kind: "system",
              amount_minor: 0n,
              currency: ledger.currency,
              occurred_at: new Date(),
              note: profile.name + " joined the group",
              created_by: userId,
              idempotency_key: crypto.randomUUID(),
            })
            .returning("id")
            .executeTakeFirstOrThrow();
          systemEntryId = systemEntry.id;
          await trx
            .updateTable("ledgers")
            .set({ last_entry_at: new Date() })
            .where("id", "=", invite.ledger_id)
            .execute();
        }
        await trx.deleteFrom("invites").where("id", "=", invite.id).execute();
        return { ledgerId: invite.ledger_id, systemEntryId };
      });
      if (result.systemEntryId) {
        await jobs
          .notifyMembers({
            ledgerId: result.ledgerId,
            entryId: result.systemEntryId,
            actorId: userId,
          })
          .catch((err: unknown) => console.error("enqueue group join notification failed", err));
      }
      return c.json({ accepted: true, ledgerId: result.ledgerId }, 200);
    })
    .delete("/ledgers/:id", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("user").id;
      await db.transaction().execute(async (trx) => {
        await requireMember(trx, id, userId);
        await trx
          .deleteFrom("invites")
          .where("ledger_id", "=", id)
          .where("created_by", "=", userId)
          .execute();
      });
      return c.json({ revoked: true }, 200);
    });
}
