import { zValidator } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { AppDeps, AppEnv } from "./context";
import type { DB } from "./db/types";

export const validate = <T extends keyof ValidationTargets, S extends z.ZodType>(
  target: T,
  schema: S,
) =>
  zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return c.json({ error: "invalid_input", issues: result.error.issues }, 400);
    }
  });

export const ledgerParam = z.object({ id: z.uuid() });

export const requireUser = (auth: AppDeps["auth"]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const user = await auth.getUser(c.req.raw.headers);
    if (!user) throw new HTTPException(401, { message: "unauthorized" });
    c.set("user", user);
    await next();
  });

export function badRequest(message: string): never {
  throw new HTTPException(400, { message });
}

/** Locks the membership row so a concurrent removal waits for this transaction. */
export async function requireMember(trx: Kysely<DB>, ledgerId: string, userId: string) {
  const member = await trx
    .selectFrom("ledger_members")
    .innerJoin("ledgers", "ledgers.id", "ledger_members.ledger_id")
    .select(["ledger_members.role", "ledger_members.last_read_at", "ledger_members.cleared_at"])
    .where("ledger_members.archived_at", "is", null)
    .where("ledger_members.invite_pending", "=", false)
    .where("ledger_members.ledger_id", "=", ledgerId)
    .where("ledger_members.profile_id", "=", userId)
    .where("ledgers.archived_at", "is", null)
    .forKeyShare()
    .executeTakeFirst();
  if (!member) throw new HTTPException(404, { message: "ledger not found" });
  return member;
}
