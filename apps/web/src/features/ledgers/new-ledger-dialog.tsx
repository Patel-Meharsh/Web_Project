import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Spinner } from "@/shared/ui/spinner";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group";
import { useApi, type LedgerDetail } from "@/shared/api";
import type { ContactSearchPerson } from "@cashflow/shared";
import { useQuery } from "@tanstack/react-query";
import { categoryType, ledgerKind, money } from "@cashflow/shared";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  useArchiveCategory,
  useCreateLedger,
  useRestoreCategory,
  useUpdateCategory,
} from "./queries";
import { useEffect, useState } from "react";

const PRESETS = {
  outflow: [
    "Food & Drinks",
    "Groceries",
    "Rent",
    "Shopping",
    "Movies",
    "Travel",
    "Bills",
    "Health",
    "Education",
    "Fuel",
    "Entertainment",
    "Utilities",
  ],
  inflow: ["Salary", "Freelance", "Interest", "Business", "Gift", "Bonus"],
  savings: ["SIP", "Emergency fund", "Fixed deposit", "Mutual funds", "Investments"],
} as const;
const ICONS = [
  { emoji: "🍽️", label: "Food" },
  { emoji: "🛒", label: "Groceries" },
  { emoji: "🏠", label: "Home" },
  { emoji: "🛍️", label: "Shopping" },
  { emoji: "🎬", label: "Movies" },
  { emoji: "✈️", label: "Travel" },
  { emoji: "🧾", label: "Bills" },
  { emoji: "❤️", label: "Health" },
  { emoji: "📚", label: "Education" },
  { emoji: "⛽", label: "Fuel" },
  { emoji: "💰", label: "Money" },
  { emoji: "💼", label: "Work" },
  { emoji: "🎁", label: "Gifts" },
  { emoji: "📈", label: "Investments" },
  { emoji: "🐷", label: "Savings" },
  { emoji: "🏦", label: "Bank" },
  { emoji: "💡", label: "Utilities" },
  { emoji: "🚗", label: "Car" },
  { emoji: "🏥", label: "Medical" },
  { emoji: "🎓", label: "Study" },
];
const COLORS = [
  "#DCFCE7",
  "#FEF3C7",
  "#FFEDD5",
  "#FCE7F3",
  "#EDE9FE",
  "#DBEAFE",
  "#CCFBF1",
  "#F1F5F9",
];
const formSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the category a name")
    .max(60, "Name must be 60 characters or fewer"),
  kind: ledgerKind,
  currency: z.string().regex(/^[A-Z]{3}$/),
  categoryType,
  icon: z.string().max(32),
  color: z.string().max(32),
  description: z.string().max(200, "Description must be 200 characters or fewer"),
  budget: z
    .string()
    .refine(
      (value) => !value || (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= 0),
      "Enter a valid monthly budget",
    ),
});
type FormValues = z.infer<typeof formSchema>;

export function NewLedgerDialog({
  open,
  onOpenChange,
  scope = "all",
  ledger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope?: "all" | "money" | "splitshare";
  ledger?: LedgerDetail;
}) {
  const navigate = useNavigate();
  const api = useApi();
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<ContactSearchPerson[]>([]);
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.profile.get(),
    enabled: open,
  });
  const memberResults = useQuery({
    queryKey: ["contacts", "group-create", memberSearch.trim()],
    queryFn: () => api.contacts.search(memberSearch.trim()),
    enabled: open && scope === "splitshare" && memberSearch.trim().length >= 2,
  });
  const createLedger = useCreateLedger();
  const updateCategory = useUpdateCategory();
  const archiveCategory = useArchiveCategory();
  const restoreCategory = useRestoreCategory();
  const [presetSearch, setPresetSearch] = useState("");
  const [iconSearch, setIconSearch] = useState("");
  const [presetStep, setPresetStep] = useState(!ledger && scope === "money");
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      name: ledger?.name ?? "",
      kind: ledger?.kind ?? (scope === "splitshare" ? "group" : "category"),
      currency: ledger?.currency ?? "INR",
      categoryType: ledger?.categoryType ?? "outflow",
      icon: ledger?.icon ?? "",
      color: ledger?.color ?? COLORS[0],
      description: ledger?.description ?? "",
      budget: ledger?.monthlyBudgetMinor
        ? money.toNumber(ledger.monthlyBudgetMinor, ledger.currency).toString()
        : "",
    },
  });
  const selectedCurrency = useWatch({ control: form.control, name: "currency" });
  const selectedIcon = useWatch({ control: form.control, name: "icon" });
  useEffect(() => {
    if (open && !ledger) {
      setSelectedMembers([]);
      setMemberSearch("");
    }
  }, [open, ledger]);

  useEffect(() => {
    form.reset({
      name: ledger?.name ?? "",
      kind: ledger?.kind ?? (scope === "splitshare" ? "group" : "category"),
      currency: ledger?.currency ?? profile.data?.defaultCurrency ?? "INR",
      categoryType: ledger?.categoryType ?? "outflow",
      icon: ledger?.icon ?? "",
      color: ledger?.color ?? COLORS[0],
      description: ledger?.description ?? "",
      budget: ledger?.monthlyBudgetMinor
        ? money.toNumber(ledger.monthlyBudgetMinor, ledger.currency).toString()
        : "",
    });
  }, [ledger, open, form, scope, profile.data?.defaultCurrency]);
  const selectedType = form.watch("categoryType");
  const allowedKinds =
    scope === "money"
      ? [{ value: "category", label: "Category" }]
      : scope === "splitshare"
        ? [{ value: "group", label: "Group" }]
        : [
            { value: "category", label: "Category" },
            { value: "friend", label: "Friend" },
            { value: "group", label: "Group" },
          ];
  const presets = PRESETS[selectedType].filter((name) =>
    name.toLowerCase().includes(presetSearch.toLowerCase()),
  );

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
            monthlyBudgetMinor:
              values.categoryType === "outflow" && values.budget
                ? String(Math.round(Number(values.budget) * 100))
                : null,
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
          monthlyBudgetMinor:
            (values.kind === "group" || values.categoryType === "outflow") && values.budget
              ? String(Math.round(Number(values.budget) * 100))
              : undefined,
          currency: values.currency,
          memberIds: values.kind === "group" ? selectedMembers.map((member) => member.id) : [],
        });
        toast.success(`${created.name} created`);
        void navigate({ to: "/l/$ledgerId", params: { ledgerId: created.id } });
      }
      form.reset();
      setSelectedMembers([]);
      setMemberSearch("");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save category");
    }
  });

  const onDelete = async () => {
    if (!ledger) return;
    try {
      const result = await archiveCategory.mutateAsync(ledger.id);
      if (
        !window.confirm(
          `Delete ${result.name}? It contains ${result.entryCount} transactions. The transactions will be kept. You can undo this for 5 seconds.`,
        )
      ) {
        await restoreCategory.mutateAsync(ledger.id);
        toast.info("Deletion cancelled");
        return;
      }
      onOpenChange(false);
      toast.success(`${result.name} deleted · ${result.entryCount} transactions kept`, {
        duration: 5000,
        action: {
          label: "Undo",
          onClick: () =>
            restoreCategory.mutate(ledger.id, {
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
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        setPresetStep(next && !ledger && scope === "money");
      }}
    >
      <DialogContent className="max-h-[90vh] gap-6 overflow-y-auto rounded-2xl border-border/80 bg-card/98 p-6 shadow-2xl sm:max-w-lg sm:p-7">
        {presetStep ? (
          <>
            <DialogHeader>
              <DialogTitle>Choose a category</DialogTitle>
              <DialogDescription>Pick a common category or create your own.</DialogDescription>
            </DialogHeader>
            <ToggleGroup
              variant="outline"
              spacing={0}
              value={[selectedType]}
              onValueChange={(v: string[]) => {
                const next = categoryType.safeParse(v[0]);
                if (next.success) form.setValue("categoryType", next.data);
              }}
            >
              {(["outflow", "inflow", "savings"] as const).map((type) => (
                <ToggleGroupItem key={type} value={type} className="flex-1 capitalize">
                  {type}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Input
              value={presetSearch}
              onChange={(e) => setPresetSearch(e.target.value)}
              placeholder="Search categories…"
              autoComplete="off"
            />
            <div className="grid grid-cols-2 gap-2.5">
              {presets.map((name) => (
                <Button
                  key={name}
                  type="button"
                  variant="outline"
                  className="h-11 justify-start rounded-xl border-border/70 bg-surface/60 px-3 text-sm font-medium transition-all hover:border-primary/30 hover:bg-primary/8"
                  onClick={() => {
                    form.setValue("name", name, { shouldValidate: true, shouldDirty: true });
                    setPresetStep(false);
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
            <Button
              type="button"
              onClick={() => {
                form.setValue("name", "", { shouldValidate: true, shouldDirty: true });
                setPresetStep(false);
              }}
            >
              + Category
            </Button>
          </>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>
                {ledger
                  ? "Edit category"
                  : scope === "money"
                    ? "New category"
                    : scope === "splitshare"
                      ? "New Splitshare ledger"
                      : "New ledger"}
              </DialogTitle>
              <DialogDescription>
                {ledger
                  ? "Update this category's details. Existing transactions remain unchanged."
                  : scope === "splitshare"
                    ? "Create a group, set a shared budget and choose its members."
                    : "Create a category to organise your personal money."}
              </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
              {scope === "money" && (
                <Controller
                  control={form.control}
                  name="categoryType"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>Category type</FieldLabel>
                      <ToggleGroup
                        variant="outline"
                        spacing={0}
                        value={[field.value]}
                        onValueChange={(v: string[]) => {
                          const next = categoryType.safeParse(v[0]);
                          if (next.success) field.onChange(next.data);
                        }}
                      >
                        {(["outflow", "inflow", "savings"] as const).map((type) => (
                          <ToggleGroupItem key={type} value={type} className="flex-1 capitalize">
                            {type}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </Field>
                  )}
                />
              )}
              {allowedKinds.length > 1 && (
                <Controller
                  control={form.control}
                  name="kind"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>Type</FieldLabel>
                      <ToggleGroup
                        variant="outline"
                        spacing={0}
                        value={[field.value]}
                        onValueChange={(v: string[]) => {
                          const next = ledgerKind.safeParse(v[0]);
                          if (next.success) field.onChange(next.data);
                        }}
                      >
                        {allowedKinds.map((kind) => (
                          <ToggleGroupItem key={kind.value} value={kind.value} className="flex-1">
                            {kind.label}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </Field>
                  )}
                />
              )}
              {scope === "splitshare" && (
                <Field>
                  <FieldLabel>Members</FieldLabel>
                  <Input
                    value={memberSearch}
                    onChange={(event) => setMemberSearch(event.target.value)}
                    placeholder="Search people by name"
                    autoComplete="off"
                  />
                  {selectedMembers.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedMembers.map((member) => (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() =>
                            setSelectedMembers((current) =>
                              current.filter((item) => item.id !== member.id),
                            )
                          }
                          className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs text-primary"
                          aria-label={"Remove " + member.name}
                        >
                          <span className="flex items-center gap-2">
                            <PersonAvatar name={member.name} className="size-6" />
                            {member.name} ×
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {memberSearch.trim().length >= 2 && (
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-border/70 bg-surface p-1">
                      {memberResults.isFetching ? (
                        <p className="p-3 text-xs text-muted-foreground">Searching…</p>
                      ) : (memberResults.data ?? []).filter(
                          (person) => !selectedMembers.some((member) => member.id === person.id),
                        ).length ? (
                        (memberResults.data ?? [])
                          .filter(
                            (person) => !selectedMembers.some((member) => member.id === person.id),
                          )
                          .map((person) => (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() => setSelectedMembers((current) => [...current, person])}
                              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-raised"
                            >
                              <span className="grid size-8 place-items-center rounded-full bg-muted text-xs font-semibold">
                                {person.name.slice(0, 1).toUpperCase()}
                              </span>
                              <span className="min-w-0 flex-1 truncate">{person.name}</span>
                              <span className="text-xs text-muted-foreground">Add</span>
                            </button>
                          ))
                      ) : (
                        <p className="p-3 text-xs text-muted-foreground">
                          No matching people. You can invite members after creating the group.
                        </p>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Select at least one other member to start a group.
                  </p>
                </Field>
              )}
              <Field data-invalid={!!form.formState.errors.name}>
                <FieldLabel htmlFor="ledger-name">Name</FieldLabel>
                <Input
                  id="ledger-name"
                  autoComplete="off"
                  placeholder="e.g. Groceries, Salary, SIP…"
                  {...form.register("name")}
                />
                <FieldError errors={[form.formState.errors.name]} />
              </Field>
              <Field>
                <FieldLabel>Icon</FieldLabel>
                <Input
                  value={iconSearch}
                  onChange={(event) => setIconSearch(event.target.value)}
                  placeholder="Search icons…"
                  autoComplete="off"
                />
                <div className="grid grid-cols-8 gap-1">
                  {ICONS.filter((item) =>
                    item.label.toLowerCase().includes(iconSearch.toLowerCase()),
                  ).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      aria-label={"Choose " + item.label}
                      aria-pressed={selectedIcon === item.emoji}
                      onClick={() => form.setValue("icon", item.emoji)}
                      className="rounded-lg p-2 text-xl aria-pressed:bg-accent"
                    >
                      {item.emoji}
                    </button>
                  ))}
                </div>
              </Field>
              <Field>
                <FieldLabel>Background colour</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={`Choose ${color}`}
                      aria-pressed={form.watch("color") === color}
                      onClick={() => form.setValue("color", color)}
                      className="size-8 rounded-full border-2 aria-pressed:border-foreground"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </Field>
              {scope === "splitshare" && (
                <Field>
                  <FieldLabel htmlFor="group-currency">Group currency</FieldLabel>
                  <NativeSelect id="group-currency" {...form.register("currency")}>
                    {["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD"].map((code) => (
                      <NativeSelectOption key={code} value={code}>
                        {code}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">
                    All expenses and balances in this group use this currency.
                  </p>
                </Field>
              )}
              {((selectedType === "outflow" && scope === "money") || scope === "splitshare") && (
                <Field data-invalid={!!form.formState.errors.budget}>
                  <FieldLabel htmlFor="category-budget">
                    {scope === "splitshare"
                      ? "Monthly group budget (" + selectedCurrency + ")"
                      : "Monthly budget (₹)"}
                  </FieldLabel>
                  <Input
                    id="category-budget"
                    inputMode="decimal"
                    placeholder="e.g. 5000"
                    {...form.register("budget")}
                  />
                  <FieldError errors={[form.formState.errors.budget]} />
                </Field>
              )}
              <Field data-invalid={!!form.formState.errors.description}>
                <FieldLabel htmlFor="category-description">
                  {scope === "splitshare"
                    ? "Group description (optional)"
                    : "Description (optional)"}
                </FieldLabel>
                <Input
                  id="category-description"
                  maxLength={200}
                  placeholder={
                    scope === "splitshare"
                      ? "What is this group for?"
                      : "What is this category for?"
                  }
                  {...form.register("description")}
                />
                <FieldError errors={[form.formState.errors.description]} />
              </Field>
            </FieldGroup>
            <DialogFooter className="flex-row justify-between">
              {ledger && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void onDelete()}
                  disabled={busy}
                >
                  Delete
                </Button>
              )}
              <Button
                type="submit"
                disabled={
                  busy ||
                  !form.formState.isValid ||
                  (scope === "splitshare" && selectedMembers.length === 0)
                }
              >
                {busy && <Spinner data-icon="inline-start" />}
                {ledger
                  ? "Save changes"
                  : scope === "splitshare"
                    ? "Create group"
                    : "Create category"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
