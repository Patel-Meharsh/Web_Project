import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from "kysely";
import { vi } from "vitest";
import { createApp, type AppDeps } from "../app";
import type { StoredObject } from "../attachment-verify";
import type { DB } from "../db/types";

export const TEST_USER_HEADER = "x-test-user";

export function offlineDb() {
  return new Kysely<DB>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new DummyDriver(),
      createIntrospector: (db) => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
}

export function testApp(db: Kysely<DB>) {
  const deps = {
    db,
    auth: {
      handler: async () => new Response(null, { status: 404 }),
      async getUser(headers: Headers) {
        const id = headers.get(TEST_USER_HEADER);
        return id ? { id, name: id } : null;
      },
    },
    storage: {
      createUploadUrl: vi.fn(async (path: string) => ({
        path,
        token: "token",
        signedUrl: `http://storage.test/${path}?token=token`,
      })),
      createReadUrl: vi.fn(async (path: string) => `http://storage.test/${path}?token=read`),
      // Default: nothing stored. Tests that link attachments stub this per case.
      inspect: vi.fn(async (_path: string): Promise<StoredObject | null> => null),
    },
    jobs: { notifyMembers: vi.fn(async () => {}) },
    webOrigin: "http://localhost:5173",
  } satisfies AppDeps;
  return { app: createApp(deps), deps };
}

export function as(userId: string) {
  return { [TEST_USER_HEADER]: userId, "content-type": "application/json" };
}
