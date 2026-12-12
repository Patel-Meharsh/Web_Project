import { z } from "zod";
import { contactMatchInput, contactSearchQuery } from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { sql } from "kysely";
import type { AppDeps, AppEnv } from "../context";
import { validate } from "../http";

const profileParam = z.object({ profileId: z.string().min(1) });

const phoneKey = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

function maskPhone(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits.length < 4 ? "••••" : "••••••" + digits.slice(-4);
}

export function contactRoutes({ db }: AppDeps) {
  return new Hono<AppEnv>()
    .get("/search", validate("query", contactSearchQuery), async (c) => {
      const userId = c.get("user").id;
      const needle = c.req.valid("query").q.trim();
      const digits = needle.replace(/\D/g, "");
      const rows = await db
        .selectFrom("profiles as p")
        .innerJoin("user as u", "u.id", "p.id")
        .leftJoin("contacts as saved", (join) =>
          join.onRef("saved.profile_id", "=", "p.id").on("saved.owner_id", "=", userId),
        )
        .select([
          "p.id",
          "p.name",
          "p.avatar_url as avatarUrl",
          sql<string | null>`coalesce(p.phone, u."phoneNumber")`.as("phone"),
          sql<boolean>`saved.id is not null`.as("isContact"),
        ])
        .where("p.id", "!=", userId)
        .where(
          sql<boolean>`exists (
          select 1 from ledger_members mine
          join ledger_members theirs on theirs.ledger_id = mine.ledger_id
          join ledgers shared_ledger on shared_ledger.id = mine.ledger_id
          where shared_ledger.archived_at is null
            and mine.profile_id = ${userId} and theirs.profile_id = p.id
            and mine.archived_at is null and theirs.archived_at is null
            and theirs.invite_pending = false and p.is_placeholder = false
        )`,
        )
        .where(
          sql<boolean>`(
          p.name ilike ${"%" + needle + "%"}
          or coalesce(p.phone, u."phoneNumber", '') ilike ${"%" + needle + "%"}
          or (${digits.length >= 7} and regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g') like ${"%" + digits + "%"})
        )`,
        )
        .orderBy(sql`(saved.id is not null) desc`)
        .orderBy("p.name")
        .limit(30)
        .execute();

      return c.json({
        people: rows.map((person) => ({
          ...person,
          phone: person.isContact ? person.phone : maskPhone(person.phone),
        })),
      });
    })
    .post("/match", validate("json", contactMatchInput), async (c) => {
      const userId = c.get("user").id;
      const phones = [
        ...new Set(
          c.req
            .valid("json")
            .phones.map(phoneKey)
            .filter((phone) => phone.length >= 7),
        ),
      ];
      if (phones.length === 0) return c.json({ people: [] });

      const rows = await db
        .selectFrom("profiles as p")
        .innerJoin("user as u", "u.id", "p.id")
        .select([
          "p.id",
          "p.name",
          "p.avatar_url as avatarUrl",
          sql<string | null>`coalesce(p.phone, u."phoneNumber")`.as("phone"),
        ])
        .where("p.id", "!=", userId)
        .where("p.is_placeholder", "=", false)
        .where(
          sql<boolean>`case when length(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g')) = 12 and left(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 2) = '91' then right(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 10) when length(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g')) = 11 and left(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 1) = '0' then right(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 10) else regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g') end = any(${phones}::text[])`,
        )
        .orderBy(
          sql`array_position(${phones}::text[], case when length(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g')) = 12 and left(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 2) = '91' then right(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 10) when length(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g')) = 11 and left(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 1) = '0' then right(regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g'), 10) else regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g') end)`,
        )
        .execute();

      return c.json({
        people: rows.map((person) => ({ ...person, isContact: true })),
      });
    })
    .post("/:profileId", validate("param", profileParam), async (c) => {
      const ownerId = c.get("user").id;
      const { profileId } = c.req.valid("param");
      if (profileId === ownerId) throw new HTTPException(400, { message: "cannot add yourself" });
      const person = await db
        .selectFrom("profiles as p")
        .innerJoin("user as u", "u.id", "p.id")
        .select(["p.name", sql<string | null>`coalesce(p.phone, u."phoneNumber")`.as("phone")])
        .where("p.id", "=", profileId)
        .where(
          sql<boolean>`exists (
          select 1 from ledger_members mine
          join ledger_members theirs on theirs.ledger_id = mine.ledger_id
          join ledgers shared_ledger on shared_ledger.id = mine.ledger_id
          where shared_ledger.archived_at is null
            and mine.profile_id = ${ownerId} and theirs.profile_id = p.id
            and mine.archived_at is null and theirs.archived_at is null
            and theirs.invite_pending = false and p.is_placeholder = false
        )`,
        )
        .executeTakeFirst();
      if (!person) throw new HTTPException(404, { message: "person not found" });
      await db.transaction().execute(async (trx) => {
        await trx
          .deleteFrom("contacts")
          .where("owner_id", "=", ownerId)
          .where("profile_id", "=", profileId)
          .execute();
        await trx
          .insertInto("contacts")
          .values({
            owner_id: ownerId,
            profile_id: profileId,
            phone: person.phone,
            display_name: person.name,
          })
          .execute();
      });
      return c.json({ saved: true }, 200);
    })
    .get("/:profileId", validate("param", profileParam), async (c) => {
      const ownerId = c.get("user").id;
      const { profileId } = c.req.valid("param");
      const person = await db
        .selectFrom("profiles as p")
        .innerJoin("user as u", "u.id", "p.id")
        .leftJoin("contacts as saved", (join) =>
          join.onRef("saved.profile_id", "=", "p.id").on("saved.owner_id", "=", ownerId),
        )
        .select([
          "p.id",
          "p.name",
          "p.avatar_url as avatarUrl",
          sql<string | null>`coalesce(p.phone, u."phoneNumber")`.as("phone"),
          sql<boolean>`saved.id is not null`.as("isContact"),
        ])
        .where("p.id", "=", profileId)
        .where(
          sql<boolean>`exists (
          select 1 from ledger_members mine
          join ledger_members theirs on theirs.ledger_id = mine.ledger_id
          join ledgers shared_ledger on shared_ledger.id = mine.ledger_id
          where shared_ledger.archived_at is null
            and mine.profile_id = ${ownerId} and theirs.profile_id = p.id
            and mine.archived_at is null and theirs.archived_at is null
            and theirs.invite_pending = false and p.is_placeholder = false
        )`,
        )
        .executeTakeFirst();
      if (!person) throw new HTTPException(404, { message: "person not found" });
      const sharedGroups = await db
        .selectFrom("ledgers as l")
        .innerJoin("ledger_members as mine", "mine.ledger_id", "l.id")
        .innerJoin("ledger_members as theirs", "theirs.ledger_id", "l.id")
        .select(["l.id", "l.name"])
        .where("l.kind", "=", "group")
        .where("l.archived_at", "is", null)
        .where("mine.profile_id", "=", ownerId)
        .where("mine.archived_at", "is", null)
        .where("theirs.profile_id", "=", profileId)
        .where("theirs.archived_at", "is", null)
        .orderBy("l.name")
        .execute();
      return c.json({
        profile: {
          id: person.id,
          name: person.name,
          avatarUrl: person.avatarUrl,
          phone: person.isContact ? person.phone : maskPhone(person.phone),
          isContact: person.isContact,
          sharedGroups,
        },
      });
    });
}
