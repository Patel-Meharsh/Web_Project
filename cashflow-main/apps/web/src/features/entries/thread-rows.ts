import type { Entry } from "@/shared/api";
import { isSameDay } from "@/shared/lib/dates";

export type ThreadRow =
  | { type: "date"; id: string; date: Date }
  | { type: "entry"; id: string; entry: Entry; firstOfRun: boolean };

const RUN_GAP_MS = 60 * 60_000;

/** Inserts a divider per calendar day and marks the first entry of each same-author run (it gets the tail). */
export function buildThreadRows(entries: readonly Entry[]): ThreadRow[] {
  const rows: ThreadRow[] = [];
  let previous: Entry | null = null;
  for (const entry of entries) {
    const at = new Date(entry.occurredAt);
    const prevAt = previous ? new Date(previous.occurredAt) : null;
    const newDay = !prevAt || !isSameDay(prevAt, at);
    if (newDay) rows.push({ type: "date", id: `date-${at.toDateString()}`, date: at });
    const continues =
      !newDay &&
      previous !== null &&
      prevAt !== null &&
      previous.kind !== "system" &&
      entry.kind !== "system" &&
      previous.createdBy === entry.createdBy &&
      at.getTime() - prevAt.getTime() <= RUN_GAP_MS;
    rows.push({ type: "entry", id: entry.id, entry, firstOfRun: !continues });
    previous = entry;
  }
  return rows;
}
