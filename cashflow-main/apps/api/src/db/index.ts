import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { DB } from "./types";

export function createPool(connectionString: string) {
  return new pg.Pool({ connectionString, max: 10 });
}

export function createDb(pool: pg.Pool) {
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}

export type Db = Kysely<DB>;
