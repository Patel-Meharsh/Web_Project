import { pageQuery, type activityPage } from "@cashflow/shared";
import { Hono } from "hono";
import type { z } from "zod";
import type { AppDeps, AppEnv } from "../context";
import { validate } from "../http";
import { serializeEntries } from "./entries";

export function activityRoutes({ db }: AppDeps) {
  return new Hono<AppEnv>().get("/", validate("query", pageQuery), async (c) => {
    const { before, limit } = c.req.valid("query");
    const userId = c.get("user").id;
    let query = db
      .selectFrom("entries as e")
      .innerJoin("ledger_members as m", (join) =>
        join.onRef("m.ledger_id", "=", "e.ledger_id").on("m.profile_id", "=", userId),
      )
      .innerJoin("ledgers as l", "l.id", "e.ledger_id")
      .innerJoin("profiles as p", "p.id", "e.created_by")
      .selectAll("e")
      .select(["l.name as ledger_name", "l.kind as ledger_kind", "p.name as actor_name"])
      .where("e.deleted_at", "is", null)
      .where("l.archived_at", "is", null)
      .orderBy("e.seq", "desc")
      .limit(limit + 1);
    if (before) query = query.where("e.seq", "<", before);
    const rows = await query.execute();
    const page = rows.slice(0, limit);
    const entries = await serializeEntries(db, page);
    const body: z.input<typeof activityPage> = {
      items: entries.map((entry, i) => ({
        entry,
        ledgerName: page[i]!.ledger_name,
        ledgerKind: page[i]!.ledger_kind,
        actorName: page[i]!.actor_name,
      })),
      nextCursor: rows.length > limit ? (entries.at(-1)?.seq ?? null) : null,
    };
    return c.json(body, 200);
  });
}
