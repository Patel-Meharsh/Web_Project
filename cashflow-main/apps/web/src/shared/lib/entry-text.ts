import { money } from "@cashflow/shared";
import type { LastEntryPreview } from "@/shared/api";

/** One-line summary of an entry, for chat-list previews and the activity feed. */
export function describeEntry(
  entry: Pick<LastEntryPreview, "kind" | "amount" | "currency" | "note">,
  actor: string | null,
) {
  const amount = money.format(entry.amount, entry.currency);
  const who = actor ? `${actor}: ` : "";
  switch (entry.kind) {
    case "inflow":
      return `${who}+${amount}${entry.note ? ` · ${entry.note}` : ""}`;
    case "outflow":
      return `${who}−${amount}${entry.note ? ` · ${entry.note}` : ""}`;
    case "expense":
      return `${who}${entry.note ?? "Expense"} · ${amount}`;
    case "settlement":
      return `${who}Settled ${amount}`;
    case "note":
    case "system":
      return `${who}${entry.note ?? ""}`;
  }
}
