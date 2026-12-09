import type { Kysely } from "kysely";
import type { StoredObject } from "./attachment-verify";
import type { DB } from "./db/types";

export type SessionUser = { id: string; name: string };

export interface AppDeps {
  db: Kysely<DB>;
  auth: {
    handler(request: Request): Promise<Response>;
    getUser(headers: Headers): Promise<SessionUser | null>;
  };
  storage: {
    createUploadUrl(path: string): Promise<{ signedUrl: string; token: string; path: string }>;
    createReadUrl(path: string, expiresInSeconds: number): Promise<string>;
    /** Reads what is actually stored at `path`; null when nothing was uploaded there. */
    inspect(path: string): Promise<StoredObject | null>;
  };
  jobs: {
    notifyMembers(job: { ledgerId: string; entryId: string; actorId: string }): Promise<void>;
  };
  webOrigin: string;
}

export type AppEnv = { Variables: { user: SessionUser } };
