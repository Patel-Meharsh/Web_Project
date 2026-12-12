import { z } from "zod";
import { createInviteInput, createPlaceholderFriendInput } from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppDeps, AppEnv } from "../context";
import { ledgerParam, requireMember, validate } from "../http";

const codeParam = z.object({ code: z.string().min(12).max(100) });
const phoneKey = (value: string) => value.replace(/\D/g, "");

export function inviteRoutes({ db, webOrigin }: AppDeps) {
  return new Hono<AppEnv>()
    .post("/friend", validate("json", createPlaceholderFriendInput), async (c) => {
      const input = c.req.valid("json");
      const userId = c.get("user").id;
      const result = await db.transaction().execute(async (trx) => {
        const created = await trx
          .insertInto("ledgers")
          .values({
            kind: "friend",
            name: input.name,
            currency: input.currency,
            owner_id: userId,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        await trx
          .insertInto("ledger_members")
          .values({ ledger_id: created.id, profile_id: userId, role: "owner" })
          .execute();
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
            profile_id: null,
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
          await requireMember(trx, id, userId);
          const ledger = await trx
            .selectFrom("ledgers")
            .select(["id", "kind"])
            .where("id", "=", id)
            .executeTakeFirstOrThrow();
          if (ledger.kind === "category") {
            throw new HTTPException(400, { message: "personal ledgers cannot be invited to" });
          }
          const code = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
          const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
          await trx
            .deleteFrom("invites")
            .where("ledger_id", "=", id)
            .where("created_by", "=", userId)
            .execute();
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
            await trx
              .deleteFrom("contacts")
              .where("owner_id", "=", userId)
              .where("phone", "=", phoneKey(input.phone))
              .execute();
            await trx
              .insertInto("contacts")
              .values({
                owner_id: userId,
                profile_id: null,
                phone: phoneKey(input.phone),
                display_name: input.name,
              })
              .execute();
          }
          return { code, expiresAt: expiresAt.toISOString(), ledgerId: id };
        });
        return c.json(
          {
            ...invite,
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
          inviterName: invite.inviterName,
          inviteeName: invite.inviteeName,
          expiresAt: invite.expiresAt.toISOString(),
        },
      });
    })
    .post("/:code/accept", validate("param", codeParam), async (c) => {
      const { code } = c.req.valid("param");
      const userId = c.get("user").id;
      const ledgerId = await db.transaction().execute(async (trx) => {
        const invite = await trx
          .selectFrom("invites")
          .selectAll()
          .where("code", "=", code)
          .forUpdate()
          .executeTakeFirst();
        if (!invite || invite.expires_at <= new Date()) {
          throw new HTTPException(404, { message: "invite expired or unavailable" });
        }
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
          .onConflict((oc) => oc.doNothing())
          .execute();
        if (invite.invitee_phone) {
          await trx
            .deleteFrom("contacts")
            .where("owner_id", "=", invite.created_by)
            .where("profile_id", "=", userId)
            .execute();
          await trx
            .updateTable("contacts")
            .set({ profile_id: userId })
            .where("owner_id", "=", invite.created_by)
            .where("phone", "=", invite.invitee_phone)
            .where("profile_id", "is", null)
            .execute();
        }
        await trx.deleteFrom("invites").where("id", "=", invite.id).execute();
        return invite.ledger_id;
      });
      return c.json({ accepted: true, ledgerId }, 200);
    })
    .delete("/ledgers/:id", validate("param", ledgerParam), async (c) => {
      const { id } = c.req.valid("param");
      await db
        .deleteFrom("invites")
        .where("ledger_id", "=", id)
        .where("created_by", "=", c.get("user").id)
        .execute();
      return c.json({ revoked: true }, 200);
    });
}
