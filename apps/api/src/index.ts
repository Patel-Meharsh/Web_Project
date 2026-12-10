import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { createDb, createPool } from "./db";
import { loadEnv } from "./env";
import { bossQueue, startBoss } from "./jobs";
import { devSmsSender } from "./sms";
import { createSupabaseStorage } from "./storage";

const env = loadEnv();
const pool = createPool(env.DATABASE_URL);
const db = createDb(pool);
const auth = createAuth({ env, pool, db, sms: devSmsSender(env.SMS_OUTBOX_FILE, env.NODE_ENV) });
const boss = await startBoss(env.DATABASE_URL, { worker: false });

const app = createApp({
  db,
  auth: {
    handler: (request) => auth.handler(request),
    async getUser(headers) {
      const session = await auth.api.getSession({ headers });
      return session ? { id: session.user.id, name: session.user.name } : null;
    },
  },
  storage: createSupabaseStorage(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  jobs: bossQueue(boss),
  webOrigin: env.WEB_ORIGIN,
});

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.info(`api listening on http://localhost:${info.port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    void Promise.all([boss.stop({ graceful: true }), db.destroy()]).then(() => process.exit(0));
  });
}
