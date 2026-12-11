import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/shared/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { Spinner } from "@/shared/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group";
import type { LedgerDetail } from "@/shared/api";
import { categoryType, ledgerKind } from "@cashflow/shared";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useArchiveCategory, useCreateLedger, useRestoreCategory, useUpdateCategory } from "./queries";
import { useEffect, useState } from "react";

const PRESETS = {
  outflow: ["Food & Drinks", "Groceries", "Rent", "Shopping", "Movies", "Travel", "Bills", "Health", "Education", "Fuel", "Entertainment", "Utilities"],
  inflow: ["Salary", "Freelance", "Interest", "Business", "Gift", "Bonus"],
  savings: ["SIP", "Emergency fund", "Fixed deposit", "Mutual funds", "Investments"],
} as const;
const ICONS = ["🍽️","🛒","🏠","🛍️","🎬","✈️","🧾","❤️","📚","⛽","💰","💼","🎁","📈","🐷","🏦","💡","🚗","🏥","🎓"];
const COLORS = ["#22C55E","#F59E0B","#F97316","#EC4899","#8B5CF6","#3B82F6","#14B8A6","#64748B"];
const formSchema = z.object({
  name: z.string().trim().min(1, "Give the category a name").max(40, "Name must be 40 characters or fewer"),
  kind: ledgerKind,
  categoryType,
  icon: z.string().max(32),
  color: z.string().max(32),
  description: z.string().max(200, "Description must be 200 characters or fewer"),
  budget: z.string().refine((value) => !value || (/^\\d+(\\.\\d{1,2})?$/.test(value) && Number(value) >= 0), "Enter a valid monthly budget"),
});
type FormValues = z.infer<typeof formSchema>;

export function NewLedgerDialog({
  open, onOpenChange, scope = "all", ledger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope?: "all" | "money" | "splitshare";
  ledger?: LedgerDetail;
}) {
  const navigate = useNavigate();
  const createLedger = useCreateLedger();
  const updateCategory = useUpdateCategory();
  const archiveCategory = useArchiveCategory();
  const restoreCategory = useRestoreCategory();
  const [presetSearch, setPresetSearch] = useState("");
  const [presetStep, setPresetStep] = useState(!ledger && scope === "money");
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      name: ledger?.name ?? "",
      kind: ledger?.kind ?? (scope === "splitshare" ? "friend" : "category"),
      categoryType: ledger?.categoryType ?? "outflow",
      icon: ledger?.icon ?? "",
      color: ledger?.color ?? COLORS[0],
      description: ledger?.description ?? "",
      budget: ledger?.monthlyBudgetMinor ? (Number(ledger.monthlyBudgetMinor) / 100).toFixed(2) : "",
    },
  });
  useEffect(() => {
    form.reset({ name: ledger?.name ?? "", kind: ledger?.kind ?? (scope === "splitshare" ? "friend" : "category"), categoryType: ledger?.categoryType ?? "outflow", icon: ledger?.icon ?? "", color: ledger?.color ?? COLORS[0], description: ledger?.description ?? "", budget: ledger?.monthlyBudgetMinor ? (Number(ledger.monthlyBudgetMinor) / 100).toFixed(2) : "" });
  }, [ledger, open, form, scope]);
  useEffect(() => {
    form.reset({ name: ledger?.name ?? "", kind: ledger?.kind ?? (scope === "splitshare" ? "friend" : "category"), categoryType: ledger?.categoryType ?? "outflow", icon: ledger?.icon ?? "", color: ledger?.color ?? COLORS[0], description: ledger?.description ?? "", budget: ledger?.monthlyBudgetMinor ? (Number(ledger.monthlyBudgetMinor) / 100).toFixed(2) : "" });
  }, [ledger, open, form, scope]);
  const selectedType = form.watch("categoryType");
  const allowedKinds = scope === "money" ? [{ value: "category", label: "Category" }] : scope === "splitshare" ? [{ value: "friend", label: "Friend" }, { value: "group", label: "Group" }] : [{ value: "category", label: "Category" }, { value: "friend", label: "Friend" }, { value: "group", label: "Group" }];
  const presets = PRESETS[selectedType].filter((name) => name.toLowerCase().includes(presetSearch.toLowerCase()));

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (ledger) {
        await updateCategory.mutateAsync({
          id: ledger.id,
          input: {
            name: values.name,
            categoryType: values.categoryType,
            icon: values.icon || null,
            color: values.color || null,
            description: values.description || null,
            monthlyBudgetMinor: values.categoryType === "outflow" && values.budget ? String(Math.round(Number(values.budget) * 100)) : null,
          },
        });
        toast.success("Category updated");
      } else {
        const created = await createLedger.mutateAsync({
          kind: values.kind,
          name: values.name,
          icon: values.icon || undefined,
          color: values.color || undefined,
          categoryType: values.kind === "category" ? values.categoryType : undefined,
          description: values.description || undefined,
          monthlyBudgetMinor: values.categoryType === "outflow" && values.budget ? String(Math.round(Number(values.budget) * 100)) : undefined,
          currency: "INR",
        });
        toast.success(`${created.name} created`);
        void navigate({ to: "/l/$ledgerId", params: { ledgerId: created.id } });
      }
      form.reset();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save category");
    }
  });

  const onDelete = async () => {
    if (!ledger || !window.confirm(`Delete ${ledger.name}? Its transactions will be kept and can be restored with Undo for 5 seconds.`)) return;
    try {
      const result = await archiveCategory.mutateAsync(ledger.id);
      onOpenChange(false);
      toast.success(`${result.name} deleted · ${result.entryCount} transactions kept`, {
        duration: 5000,
        action: {
          label: "Undo",
          onClick: () => restoreCategory.mutate(ledger.id, {
            onSuccess: () => toast.success("Category restored"),
            onError: () => toast.error("Couldn't restore category"),
          }),
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete category");
    }
  };

  const busy = createLedger.isPending || updateCategory.isPending || archiveCategory.isPending;
  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); setPresetStep(next && !ledger && scope === "money"); }}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-lg sm:p-7">
        {presetStep ? (
          <>
            <DialogHeader>
              <DialogTitle>Choose a category</DialogTitle>
              <DialogDescription>Pick a common category or create your own.</DialogDescription>
            </DialogHeader>
            <ToggleGroup variant="outline" spacing={0} value={[selectedType]} onValueChange={(v: string[]) => { const next = categoryType.safeParse(v[0]); if (next.success) form.setValue("categoryType", next.data); }}>
              {(["outflow","inflow","savings"] as const).map((type) => <ToggleGroupItem key={type} value={type} className="flex-1 capitalize">{type}</ToggleGroupItem>)}
            </ToggleGroup>
            <Input value={presetSearch} onChange={(e) => setPresetSearch(e.target.value)} placeholder="Search categories…" autoComplete="off" />
            <div className="grid grid-cols-2 gap-2">
              {presets.map((name) => <Button key={name} type="button" variant="outline" className="justify-start" onClick={() => { form.setValue("name", name); setPresetStep(false); }}>{name}</Button>)}
            </div>
            <Button type="button" onClick={() => { form.setValue("name", ""); setPresetStep(false); }}>+ Category</Button>
          </>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>{ledger ? "Edit category" : scope === "money" ? "New category" : scope === "splitshare" ? "New Splitshare ledger" : "New ledger"}</DialogTitle>
              <DialogDescription>{ledger ? "Update this category's details. Existing transactions remain unchanged." : "Create a category to organise your personal money."}</DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
              {scope === "money" && (
                <Controller control={form.control} name="categoryType" render={({ field }) => (
                  <Field><FieldLabel>Category type</FieldLabel>
                    <ToggleGroup variant="outline" spacing={0} value={[field.value]} onValueChange={(v: string[]) => { const next = categoryType.safeParse(v[0]); if (next.success) field.onChange(next.data); }}>
                      {(["outflow","inflow","savings"] as const).map((type) => <ToggleGroupItem key={type} value={type} className="flex-1 capitalize">{type}</ToggleGroupItem>)}
                    </ToggleGroup>
                  </Field>
                )} />
              )}
              {allowedKinds.length > 1 && <Controller control={form.control} name="kind" render={({ field }) => (
                <Field><FieldLabel>Type</FieldLabel><ToggleGroup variant="outline" spacing={0} value={[field.value]} onValueChange={(v: string[]) => { const next = ledgerKind.safeParse(v[0]); if (next.success) field.onChange(next.data); }}>
                  {allowedKinds.map((kind) => <ToggleGroupItem key={kind.value} value={kind.value} className="flex-1">{kind.label}</ToggleGroupItem>)}
                </ToggleGroup></Field>
              )} />}
              <Field data-invalid={!!form.formState.errors.name}><FieldLabel htmlFor="ledger-name">Name</FieldLabel><Input id="ledger-name" autoComplete="off" placeholder="e.g. Groceries, Salary, SIP…" {...form.register("name")} /><FieldError errors={[form.formState.errors.name]} /></Field>
              <Field><FieldLabel>Icon</FieldLabel><div className="grid grid-cols-10 gap-1">{ICONS.map((icon) => <button key={icon} type="button" aria-label={`Choose ${icon}`} aria-pressed={form.watch("icon") === icon} onClick={() => form.setValue("icon", icon)} className="rounded-lg p-2 text-xl aria-pressed:bg-accent">{icon}</button>)}</div></Field>
              <Field><FieldLabel>Background colour</FieldLabel><div className="flex flex-wrap gap-2">{COLORS.map((color) => <button key={color} type="button" aria-label={`Choose ${color}`} aria-pressed={form.watch("color") === color} onClick={() => form.setValue("color", color)} className="size-8 rounded-full border-2 aria-pressed:border-foreground" style={{ backgroundColor: color }} />)}</div></Field>
              {selectedType === "outflow" && scope === "money" && <Field data-invalid={!!form.formState.errors.budget}><FieldLabel htmlFor="category-budget">Monthly budget (₹)</FieldLabel><Input id="category-budget" inputMode="decimal" placeholder="e.g. 5000" {...form.register("budget")} /><FieldError errors={[form.formState.errors.budget]} /></Field>}
              <Field data-invalid={!!form.formState.errors.description}><FieldLabel htmlFor="category-description">Description (optional)</FieldLabel><Input id="category-description" maxLength={200} placeholder="What is this category for?" {...form.register("description")} /><FieldError errors={[form.formState.errors.description]} /></Field>
            </FieldGroup>
            <DialogFooter className="flex-row justify-between">
              {ledger && <Button type="button" variant="destructive" onClick={() => void onDelete()} disabled={busy}>Delete</Button>}
              <Button type="submit" disabled={busy || !form.formState.isValid}>
                {busy && <Spinner data-icon="inline-start" />}{ledger ? "Save changes" : "Create category"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
