import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMyId } from "@/features/auth";
import { useApi, type LedgerDetail } from "@/shared/api";
import { money } from "@cashflow/shared";
import { useUpdateGroup } from "./queries";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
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
  const myId = useMyId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const updateGroup = useUpdateGroup();
  const isAdmin = ledger.members.find((member) => member.id === myId)?.role === "owner";
  const [name, setName] = useState(ledger.name);
  const [description, setDescription] = useState(ledger.description ?? "");
  const [budget, setBudget] = useState(
    ledger.monthlyBudgetMinor
      ? money.toNumber(ledger.monthlyBudgetMinor, ledger.currency).toString()
      : "",
  );
  const [icon, setIcon] = useState(ledger.icon ?? "");
  const deleted = useQuery({
    queryKey: ["ledger", ledger.id, "deleted-expenses"],
    queryFn: () => api.entries.deleted(ledger.id),
    enabled: open && isAdmin,
  });
  const balances = useQuery({
    queryKey: ["ledger", ledger.id, "balances"],
    queryFn: () => api.ledgers.balances(ledger.id),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setName(ledger.name);
    setDescription(ledger.description ?? "");
    setBudget(
      ledger.monthlyBudgetMinor
        ? money.toNumber(ledger.monthlyBudgetMinor, ledger.currency).toString()
        : "",
    );
    setIcon(ledger.icon ?? "");
  }, [open, ledger]);

  const refresh = async () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ledgers", ledger.id] }),
      queryClient.invalidateQueries({ queryKey: ["ledgers"] }),
      queryClient.invalidateQueries({ queryKey: ["balances", ledger.id] }),
      queryClient.invalidateQueries({ queryKey: ["entries", ledger.id] }),
      queryClient.invalidateQueries({ queryKey: ["ledger", ledger.id, "balances"] }),
      queryClient.invalidateQueries({ queryKey: ["ledger", ledger.id, "deleted-expenses"] }),
    ]);

  const save = async () => {
    if (!isAdmin || !name.trim() || name.trim().length > 60) return;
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
      await refresh();
      toast.success("Group details updated");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update group");
    }
  };

  const leave = async () => {
    if (!window.confirm("Leave " + ledger.name + "? Settle your balance first.")) return;
    try {
      await api.ledgers.leaveGroup(ledger.id);
      await refresh();
      onOpenChange(false);
      void navigate({ to: "/splitshare" });
      toast.success("You left the group");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not leave group";
      toast.error(
        message,
        message.toLowerCase().includes("settle")
          ? {
              action: {
                label: "Settle up",
                onClick: () =>
                  void navigate({ to: "/l/$ledgerId/balances", params: { ledgerId: ledger.id } }),
              },
            }
          : undefined,
      );
    }
  };

  const deleteGroup = async () => {
    if (!window.confirm("Delete " + ledger.name + " for everyone? This cannot be undone.")) return;
    try {
      await api.ledgers.deleteGroup(ledger.id);
      await refresh();
      onOpenChange(false);
      void navigate({ to: "/splitshare" });
      toast.success("Group deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete group");
    }
  };

  const clearGroup = async () => {
    if (
      !window.confirm("Clear all expenses and messages in " + ledger.name + "? Members will stay.")
    )
      return;
    try {
      await api.ledgers.clearGroup(ledger.id, false);
      await refresh();
      toast.success("Group data cleared");
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes("balance")) {
        if (
          !window.confirm(
            "This will erase unsettled balances. I understand balances will be lost. Continue?",
          )
        )
          return;
        try {
          await api.ledgers.clearGroup(ledger.id, true);
          await refresh();
          toast.success("Group data cleared");
        } catch (retryError) {
          toast.error(
            retryError instanceof Error ? retryError.message : "Could not clear group data",
          );
        }
      } else {
        toast.error(error instanceof Error ? error.message : "Could not clear group data");
      }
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
            <span className="grid size-14 place-items-center rounded-2xl bg-surface-raised text-2xl">
              {icon || "👥"}
            </span>
            <label className="grid gap-1 text-sm font-medium">
              Group icon
              <Input
                value={icon}
                maxLength={32}
                disabled={!isAdmin}
                onChange={(event) => setIcon(event.target.value)}
                placeholder="Choose an emoji or symbol"
              />
              <div className="flex flex-wrap gap-2">
                {["👥", "✈️", "🏠", "🎉", "🍽️", "🚗", "🏕️", "🎓"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={!isAdmin}
                    aria-label={"Use group icon " + preset}
                    aria-pressed={icon === preset}
                    onClick={() => setIcon(preset)}
                    className="grid size-9 place-items-center rounded-lg border border-border/70 text-lg transition-colors hover:bg-surface-raised aria-pressed:border-primary aria-pressed:bg-primary/10"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </label>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Group name
            <Input
              value={name}
              maxLength={60}
              disabled={!isAdmin}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Description
            <Input
              value={description}
              maxLength={200}
              disabled={!isAdmin}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What is this group for?"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Monthly group budget ({ledger.currency})
            <Input
              value={budget}
              inputMode="decimal"
              disabled={!isAdmin}
              onChange={(event) => setBudget(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <section className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Members · {ledger.members.length}</h3>
              {isAdmin && (
                <Button type="button" size="sm" variant="outline" onClick={onAddMembers}>
                  Add members
                </Button>
              )}
            </div>
            {ledger.members.map((member) => {
              const balance =
                balances.data?.balances.find((row) => row.userId === member.id)?.balance ?? 0n;
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 p-3"
                >
                  <PersonAvatar name={member.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {member.invitePending
                        ? "Invitation pending"
                        : member.isPlaceholder
                          ? "Not joined yet"
                          : member.role === "owner"
                            ? "Admin"
                            : "Member"}
                    </p>
                  </div>
                  <Money
                    amount={balance}
                    currency={ledger.currency}
                    signed
                    className="text-sm font-semibold"
                  />
                  {isAdmin && member.id !== myId && !member.invitePending && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await api.ledgers.setMemberRole(
                              ledger.id,
                              member.id,
                              member.role === "owner" ? "member" : "owner",
                            );
                            await refresh();
                            toast.success("Member role updated");
                          } catch (error) {
                            toast.error(
                              error instanceof Error ? error.message : "Could not update role",
                            );
                          }
                        }}
                      >
                        {member.role === "owner" ? "Remove admin" : "Make admin"}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={async () => {
                          if (
                            !window.confirm(
                              "Remove " +
                                member.name +
                                " from this group? Their balance must be settled first.",
                            )
                          )
                            return;
                          try {
                            await api.ledgers.removeGroupMember(ledger.id, member.id);
                            await refresh();
                            toast.success("Member removed");
                          } catch (error) {
                            const message =
                              error instanceof Error ? error.message : "Could not remove member";
                            toast.error(
                              message,
                              message.toLowerCase().includes("settle")
                                ? {
                                    action: {
                                      label: "View balances",
                                      onClick: () =>
                                        void navigate({
                                          to: "/l/$ledgerId/balances",
                                          params: { ledgerId: ledger.id },
                                        }),
                                    },
                                  }
                                : undefined,
                            );
                          }
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          {isAdmin && (
            <section className="grid gap-2 border-t border-border/70 pt-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Recently deleted expenses</h3>
                <span className="text-xs text-muted-foreground">Restorable for 30 days</span>
              </div>
              {deleted.isPending ? (
                <p className="text-xs text-muted-foreground">Loading deleted expenses…</p>
              ) : deleted.data?.length ? (
                deleted.data.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 rounded-xl border border-border/70 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {entry.note || "Shared expense"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {entry.deletedAt
                          ? new Date(entry.deletedAt).toLocaleDateString("en-IN")
                          : ""}
                      </p>
                    </div>
                    <Money amount={entry.amount} currency={entry.currency} />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await api.entries.restore(ledger.id, entry.id);
                          await refresh();
                          toast.success("Expense restored");
                        } catch (error) {
                          toast.error(
                            error instanceof Error ? error.message : "Could not restore expense",
                          );
                        }
                      }}
                    >
                      Restore
                    </Button>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No recently deleted expenses.</p>
              )}
            </section>
          )}
          <div className="flex flex-wrap gap-2 border-t border-border/70 pt-4">
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              onClick={() => void leave()}
            >
              Leave group
            </Button>
            {isAdmin && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive"
                  onClick={() => void deleteGroup()}
                >
                  Delete group
                </Button>
                <Button type="button" variant="outline" onClick={() => void clearGroup()}>
                  Clear data
                </Button>
              </>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {isAdmin && (
            <Button
              onClick={() => void save()}
              disabled={updateGroup.isPending || !name.trim() || name.trim().length > 60}
            >
              {updateGroup.isPending ? "Saving…" : "Save changes"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
