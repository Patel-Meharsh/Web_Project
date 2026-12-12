import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApi, type LedgerDetail } from "@/shared/api";
import { money } from "@cashflow/shared";
import { useUpdateGroup } from "./queries";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { Money } from "@/shared/ui/money";
import { toast } from "sonner";

export function GroupInfoDialog({
  open,
  onOpenChange,
  ledger,
  onAddMembers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ledger: LedgerDetail;
  onAddMembers: () => void;
}) {
  const api = useApi();
  const updateGroup = useUpdateGroup();
  const [name, setName] = useState(ledger.name);
  const [description, setDescription] = useState(ledger.description ?? "");
  const [budget, setBudget] = useState(ledger.monthlyBudgetMinor ? money.toNumber(ledger.monthlyBudgetMinor, ledger.currency).toString() : "");
  const [icon, setIcon] = useState(ledger.icon ?? "");
  const balances = useQuery({
    queryKey: ["ledger", ledger.id, "balances"],
    queryFn: () => api.ledgers.balances(ledger.id),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setName(ledger.name);
    setDescription(ledger.description ?? "");
    setBudget(ledger.monthlyBudgetMinor ? money.toNumber(ledger.monthlyBudgetMinor, ledger.currency).toString() : "");
    setIcon(ledger.icon ?? "");
  }, [open, ledger]);

  const save = async () => {
    if (!name.trim() || name.trim().length > 60) return;
    if (budget && (!/^\d+(\.\d{1,2})?$/.test(budget) || Number(budget) < 0)) {
      toast.error("Enter a valid group budget");
      return;
    }
    try {
      await updateGroup.mutateAsync({
        id: ledger.id,
        input: {
          name: name.trim(),
          description: description.trim() || null,
          monthlyBudgetMinor: budget ? String(Math.round(Number(budget) * 100)) : null,
          icon: icon.trim() || null,
          color: ledger.color,
        },
      });
      toast.success("Group details updated");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update group");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl border-border/80 bg-card/98 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Group info</DialogTitle>
          <DialogDescription>Manage the group details, budget and members.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-[auto_1fr] items-center gap-3">
            <span className="grid size-14 place-items-center rounded-2xl bg-surface-raised text-2xl">{icon || "👥"}</span>
            <label className="grid gap-1 text-sm font-medium">
              Group icon
              <Input value={icon} maxLength={32} onChange={(event) => setIcon(event.target.value)} placeholder="Choose an emoji or symbol" />
            </label>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Group name
            <Input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Description
            <Input value={description} maxLength={200} onChange={(event) => setDescription(event.target.value)} placeholder="What is this group for?" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Monthly group budget ({ledger.currency})
            <Input value={budget} inputMode="decimal" onChange={(event) => setBudget(event.target.value)} placeholder="Optional" />
          </label>
          <section className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Members · {ledger.members.length}</h3>
              <Button type="button" size="sm" variant="outline" onClick={onAddMembers}>Add members</Button>
            </div>
            {ledger.members.map((member) => {
              const balance = balances.data?.balances.find((row) => row.userId === member.id)?.balance ?? 0n;
              return (
                <div key={member.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
                  <PersonAvatar name={member.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="text-xs text-muted-foreground">{member.invitePending ? "Invitation pending" : member.isPlaceholder ? "Not joined yet" : "Member"}</p>
                  </div>
                  <Money amount={balance} currency={ledger.currency} signed className="text-sm font-semibold" />
                </div>
              );
            })}
          </section>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={() => void save()} disabled={updateGroup.isPending || !name.trim() || name.trim().length > 60}>
            {updateGroup.isPending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
