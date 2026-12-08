import type { LedgerListItem } from "@/shared/api";
import { cn } from "@/shared/lib/utils";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { UsersIcon } from "lucide-react";

/* Category icon circles in the Figma use pastel fills (style guide §2). */
const PASTELS = ["bg-accent-yellow", "bg-accent-green", "bg-accent-orange", "bg-accent-teal"];

export function LedgerAvatar({
  ledger,
  className,
}: {
  ledger: Pick<LedgerListItem, "id" | "kind" | "name" | "icon">;
  className?: string;
}) {
  if (ledger.icon) {
    return (
      <span
        aria-hidden
        className={cn(
          "flex size-10.5 shrink-0 items-center justify-center rounded-full text-xl",
          PASTELS[[...ledger.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % PASTELS.length],
          className,
        )}
      >
        {ledger.icon}
      </span>
    );
  }
  if (ledger.kind === "group") {
    return (
      <span
        aria-hidden
        className={cn(
          "flex size-10.5 shrink-0 items-center justify-center rounded-full bg-surface-raised text-muted-foreground",
          className,
        )}
      >
        <UsersIcon />
      </span>
    );
  }
  return <PersonAvatar name={ledger.name} className={cn("size-10.5", className)} />;
}
