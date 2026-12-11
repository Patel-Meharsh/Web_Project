import { PgBoss } from "pg-boss";
import type { AppDeps } from "./context";

export const NOTIFY_MEMBERS = "notify-members";
export const RECURRING_TICK = "generate-recurring-entries";

export type NotifyMembersJob = Parameters<AppDeps["jobs"]["notifyMembers"]>[0];

export async function startBoss(connectionString: string, opts: { worker: boolean }) {
  const boss = new PgBoss({
    connectionString,
    max: opts.worker ? 5 : 2,
    supervise: opts.worker,
    schedule: opts.worker,
  });
  boss.on("error", (err) => console.error("[pg-boss]", err));
  await boss.start();
  await boss.createQueue(NOTIFY_MEMBERS);
  if (opts.worker) {
    await boss.createQueue(RECURRING_TICK);
    await boss.schedule(RECURRING_TICK, "* * * * *", {});
  }
  return boss;
}

export function bossQueue(boss: PgBoss): AppDeps["jobs"] {
  return {
    async notifyMembers(job) {
      await boss.send(NOTIFY_MEMBERS, job, { singletonKey: job.entryId });
    },
  };
}
