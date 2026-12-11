import type { LedgerListItem } from "@/shared/api";
import { cn } from "@/shared/lib/utils";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { UsersIcon } from "lucide-react";

/* Keep category icon circles visually consistent; emoji provides the category identity. */

export function LedgerAvatar({
  ledger,
  className,
}: {
  ledger: Pick<LedgerListItem, "id" | "kind" | "name" | "icon" | "color">;
  className?: string;
}) {
  if (ledger.icon) {
    return (
      <span
        aria-hidden
        className={cn(
          "flex size-10.5 shrink-0 items-center justify-center rounded-full text-xl",
          "border border-border/70",
          className,
        )}
        style={{ backgroundColor: ledger.color ?? undefined }}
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
