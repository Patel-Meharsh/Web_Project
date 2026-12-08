import { loadEnv } from "./env";
import { NOTIFY_MEMBERS, startBoss, type NotifyMembersJob } from "./jobs";

const env = loadEnv();
const boss = await startBoss(env.DATABASE_URL, { worker: true });

await boss.work<NotifyMembersJob>(NOTIFY_MEMBERS, async (jobs) => {
  for (const job of jobs) {
    // TODO: Expo push + Web Push fan-out to the other members' push_tokens.
    console.info(`[${NOTIFY_MEMBERS}] ledger=${job.data.ledgerId} entry=${job.data.entryId}`);
  }
});

console.info("worker started");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void boss.stop({ graceful: true }).then(() => process.exit(0));
  });
}
