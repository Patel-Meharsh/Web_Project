import { useMyId } from "@/features/auth";
import { NewLedgerDialog } from "@/features/ledgers/new-ledger-dialog";
import { useLedgers } from "@/features/ledgers/queries";
import { useCreateEntry } from "@/features/entries/queries";
import { RepeatRuleDialog } from "@/features/entries/repeat-rule-dialog";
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
import { money } from "@cashflow/shared";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Repeat2Icon } from "lucide-react";
import { toast } from "sonner";

type QuickType = "inflow" | "outflow" | "savings";

export function QuickTransactionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const myId = useMyId();
  const navigate = useNavigate();
  const ledgers = useLedgers("this-month");
  const [type, setType] = useState<QuickType>("outflow");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [newCategoryOpen, setNewCategoryOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const categories = useMemo(
    () =>
      (ledgers.data ?? [])
        .filter((item) => item.kind === "category" && item.categoryType === type)
        .sort((a, b) => {
          const aTime = a.lastEntryAt ? new Date(a.lastEntryAt).getTime() : 0;
          const bTime = b.lastEntryAt ? new Date(b.lastEntryAt).getTime() : 0;
          return bTime - aTime || a.name.localeCompare(b.name);
        }),
    [ledgers.data, type],
  );
  const visible = categories.filter((item) =>
    item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const selected = categories.find((item) => item.id === categoryId) ?? categories[0];
  const createEntry = useCreateEntry(selected?.id ?? "");
  const parsed = selected && amount.trim() ? money.parse(amount, selected.currency) : null;
  const canSubmit = Boolean(selected && parsed !== null && parsed > 0n && !createEntry.isPending);

  const submit = () => {
    if (!selected || !parsed || parsed <= 0n) return;
    createEntry.mutate(
      {
        input: {
          ledgerId: selected.id,
          kind: type === "inflow" ? "inflow" : type === "savings" ? "saving" : "outflow",
          amount: parsed.toString(),
          currency: selected.currency,
          occurredAt: new Date().toISOString(),
          note: note.trim() || undefined,
          idempotencyKey: crypto.randomUUID(),
        },
        attachments: [],
        createdBy: myId,
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          setAmount("");
          setNote("");
          toast.success("Transaction added", {
            action: {
              label: "View",
              onClick: () =>
                void navigate({ to: "/l/$ledgerId", params: { ledgerId: selected.id } }),
            },
          });
        },
      },
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Quick transaction</DialogTitle>
            <DialogDescription>Add money without opening a category first.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-raised p-1">
              {(
                [
                  { value: "inflow", label: "Inflow" },
                  { value: "outflow", label: "Outflow" },
                  { value: "savings", label: "Savings" },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={type === item.value}
                  onClick={() => {
                    setType(item.value);
                    setCategoryId("");
                  }}
                  className="h-9 rounded-lg text-sm font-medium transition-colors aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-sm"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search categories…"
              aria-label="Search categories"
            />
            <div className="max-h-40 overflow-y-auto rounded-xl border border-border/70 p-1">
              {visible.length ? (
                visible.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategoryId(item.id)}
                    className="flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm transition-colors hover:bg-surface-raised aria-pressed:bg-primary/10"
                    aria-pressed={(selected?.id ?? "") === item.id}
                  >
                    <span className="truncate">{item.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.lastEntryAt ? "Recent" : ""}
                    </span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                  No matching categories.
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setNewCategoryOpen(true)}
            >
              + New category
            </Button>
            {selected && (
              <p className="text-xs text-muted-foreground">
                Adding to <span className="font-semibold text-foreground">{selected.name}</span>
              </p>
            )}
            <label className="grid gap-1.5 text-sm font-medium">
              Amount (₹)
              <Input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                aria-label="Amount"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              What for?
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Add a note (optional)"
              />
            </label>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={!parsed || parsed <= 0n}
              onClick={() => setRepeatOpen(true)}
            >
              <Repeat2Icon className="mr-2 size-4" />
              Repeat transaction…
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button disabled={!canSubmit} onClick={submit}>
              {createEntry.isPending ? "Adding…" : "ADD"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <NewLedgerDialog
        open={newCategoryOpen}
        onOpenChange={(value) => {
          setNewCategoryOpen(value);
          if (!value) void ledgers.refetch();
        }}
        scope="money"
      />
      {selected && (
        <RepeatRuleDialog
          open={repeatOpen}
          onOpenChange={setRepeatOpen}
          ledgerId={selected.id}
          currency={selected.currency}
          kind={type === "inflow" ? "inflow" : type === "savings" ? "saving" : "outflow"}
          amount={amount}
          note={note}
          onCreated={() => {
            onOpenChange(false);
            setAmount("");
            setNote("");
          }}
        />
      )}
    </>
  );
}
