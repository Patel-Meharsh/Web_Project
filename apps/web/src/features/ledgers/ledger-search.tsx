import type { LedgerListItem } from "@/shared/api";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/shared/ui/command";
import { useNavigate } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useEffect } from "react";
import { LedgerAvatar } from "./ledger-avatar";

export function LedgerSearch({
  ledgers,
  open,
  onOpenChange,
  onNewLedger,
  scope = "all",
}: {
  ledgers: LedgerListItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewLedger: () => void;
  scope?: "all" | "money" | "splitshare";
}) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search ledgers"
      description="Jump to a ledger or create a new one"
    >
      <CommandInput
        placeholder={
          scope === "money"
            ? "Search categories…"
            : scope === "splitshare"
              ? "Search friends and groups…"
              : "Search ledgers…"
        }
      />
      <CommandList>
        <CommandEmpty>
          {scope === "money"
            ? "No categories match your search."
            : scope === "splitshare"
              ? "No friends or groups match your search."
              : "No ledgers match your search."}
        </CommandEmpty>
        <CommandGroup heading="Ledgers">
          {ledgers.map((ledger) => (
            <CommandItem
              key={ledger.id}
              value={`${ledger.name} ${ledger.id}`}
              onSelect={() => {
                onOpenChange(false);
                void navigate({ to: "/l/$ledgerId", params: { ledgerId: ledger.id } });
              }}
            >
              <LedgerAvatar ledger={ledger} className="size-6 text-sm" />
              <span className="truncate">{ledger.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Actions">
          <CommandItem
            onSelect={() => {
              onOpenChange(false);
              onNewLedger();
            }}
          >
            <PlusIcon />
            {scope === "money"
              ? "New category"
              : scope === "splitshare"
                ? "New friend or group"
                : "New ledger"}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
