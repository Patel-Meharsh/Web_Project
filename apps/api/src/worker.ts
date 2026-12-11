import { createDb, createPool } from "./db";
import { loadEnv } from "./env";
import { NOTIFY_MEMBERS, RECURRING_TICK, startBoss, type NotifyMembersJob } from "./jobs";
import { materializeDueRecurring } from "./recurring";

const env = loadEnv();
const pool = createPool(env.DATABASE_URL);
const db = createDb(pool);
const boss = await startBoss(env.DATABASE_URL, { worker: true });

await boss.work<NotifyMembersJob>(NOTIFY_MEMBERS, async (jobs) => {
  for (const job of jobs) {
    // TODO: Expo push + Web Push fan-out to the other members' push_tokens.
    console.info(`[${NOTIFY_MEMBERS}] ledger=${job.data.ledgerId} entry=${job.data.entryId}`);
  }
});

await boss.work(RECURRING_TICK, async () => {
  const count = await materializeDueRecurring(db);
  if (count > 0) console.info(`[${RECURRING_TICK}] created=${count}`);
});

console.info("worker started");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void boss.stop({ graceful: true }).then(() => db.destroy()).then(() => pool.end()).then(() => process.exit(0));
  });
}
