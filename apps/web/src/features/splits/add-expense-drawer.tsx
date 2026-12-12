import { money, type CreateEntryInput } from "@cashflow/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Attachment as AttachmentData, Entry, Member } from "@/shared/api";
import { pickDocument } from "@/shared/bridge";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
  Attachment,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/shared/ui/attachment";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/shared/ui/drawer";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/shared/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { Spinner } from "@/shared/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group";
import { FileTextIcon, ImageIcon, MinusIcon, PaperclipIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { buildMultiPayerShares, buildShares, computeSplit, type SplitMode } from "./split-logic";

const MODES: { value: SplitMode; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact" },
  { value: "shares", label: "Shares" },
  { value: "percent", label: "%" },
];

const formSchema = z.object({
  amount: z.string(),
  note: z.string().trim().min(1, "What was it for?").max(2000),
  paidBy: z.string(),
  payers: z.array(z.object({ userId: z.string(), amount: z.string() })).min(1),
  mode: z.enum(["equal", "exact", "shares", "percent"]),
  occurredAt: z.string().min(1),
  categoryTag: z.string().max(40),
  sourceCurrency: z.string().length(3),
  sourceAmount: z.string(),
  participants: z.array(
    z.object({
      userId: z.string(),
      included: z.boolean(),
      exact: z.string(),
      shares: z.number().int().min(0).max(99),
      percent: z.number().int().min(0).max(100),
    }),
  ),
});

type FormValues = z.infer<typeof formSchema>;

const fieldClass =
  "h-12.5 rounded-input border-none bg-surface-raised text-base dark:bg-surface-raised";
const sectionLabel = "text-sm font-bold";
const localDateTime = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function AddExpenseDrawer({
  open,
  onOpenChange,
  ledgerId,
  currency,
  members,
  myId,
  onUpload,
  onSubmit,
  initialEntry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ledgerId: string;
  currency: string;
  members: Member[];
  myId: string;
  onUpload: (file: File) => Promise<AttachmentData>;
  onSubmit: (input: CreateEntryInput, attachments: AttachmentData[]) => void;
  initialEntry?: Entry | null;
}) {
  const isDesktop = useIsDesktop();
  const api = useApi();
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.profile.get(),
    enabled: open,
  });
  const [attachments, setAttachments] = useState<AttachmentData[]>([]);
  const [uploading, setUploading] = useState(false);
  const [multiPayer, setMultiPayer] = useState(false);
  const [upiId, setUpiId] = useState("");
  const [foreignCurrency, setForeignCurrency] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: "",
      note: "",
      paidBy: myId,
      payers: [{ userId: myId, amount: "" }],
      mode: "equal",
      occurredAt: localDateTime(),
      categoryTag: "",
      sourceCurrency: currency,
      sourceAmount: "",
      participants: [],
    },
  });
  const { fields } = useFieldArray({ control: form.control, name: "participants" });
  const payerFields = useFieldArray({ control: form.control, name: "payers" });

  useEffect(() => {
    if (!open) return;
    setMultiPayer(false);
    setForeignCurrency(false);
    setUpiId("");
    const payers = initialEntry?.shares.filter((share) => share.paid > 0n) ?? [];
    setMultiPayer(payers.length > 1);
    setAttachments(initialEntry?.attachments ?? []);
    form.reset({
      amount: initialEntry ? money.toNumber(initialEntry.amount, currency).toString() : "",
      note: initialEntry?.note ?? "",
      paidBy: payers[0]?.userId ?? myId,
      payers: payers.length
        ? payers.map((share) => ({
            userId: share.userId,
            amount: money.toNumber(share.paid, currency).toString(),
          }))
        : [{ userId: myId, amount: "" }],
      mode: initialEntry ? "exact" : "equal",
      occurredAt: initialEntry
        ? new Date(
            new Date(initialEntry.occurredAt).getTime() -
              new Date(initialEntry.occurredAt).getTimezoneOffset() * 60_000,
          )
            .toISOString()
            .slice(0, 16)
        : localDateTime(),
      categoryTag: initialEntry?.categoryTag ?? "",
      sourceCurrency: currency,
      sourceAmount: "",
      participants: members.map((member) => {
        const share = initialEntry?.shares.find((item) => item.userId === member.id);
        return {
          userId: member.id,
          included: initialEntry ? Boolean(share && share.owed > 0n) : true,
          exact: share ? money.toNumber(share.owed, currency).toString() : "0",
          shares: 1,
          percent: 0,
        };
      }),
    });
  }, [open, members, myId, form, initialEntry, currency]);

  const [amountText, mode, participants, paidBy, payers] = useWatch({
    control: form.control,
    name: ["amount", "mode", "participants", "paidBy", "payers"],
  });
  const amount = money.parse(amountText, currency);
  const split = computeSplit(amount, mode, participants, currency);
  const amountInvalid = amountText.trim() !== "" && (amount === null || amount <= 0n);

  const submit = form.handleSubmit(async (values) => {
    if (split.problem || amount === null) return;
    if (
      foreignCurrency &&
      (values.sourceCurrency === currency ||
        !money.parse(values.sourceAmount, values.sourceCurrency as typeof currency) ||
        money.parse(values.sourceAmount, values.sourceCurrency as typeof currency)! <= 0n)
    ) {
      form.setError("root", {
        type: "manual",
        message:
          "Choose a different source currency and enter its original amount. Enter the converted amount above in " +
          currency +
          ".",
      });
      return;
    }
    let shares = buildShares(values.paidBy, amount, split.owed);
    if (multiPayer) {
      const allocations = values.payers.map((payer) => ({
        userId: payer.userId,
        amount: money.parse(payer.amount, currency),
      }));
      if (
        allocations.some((payer) => payer.amount === null || payer.amount <= 0n) ||
        new Set(allocations.map((payer) => payer.userId)).size !== allocations.length
      ) {
        form.setError("payers", {
          type: "manual",
          message: "Choose each payer once and enter a positive amount.",
        });
        return;
      }
      const paidTotal = allocations.reduce((sum, payer) => sum + (payer.amount ?? 0n), 0n);
      if (paidTotal !== amount) {
        form.setError("payers", {
          type: "manual",
          message: `${money.format(amount - paidTotal, currency)} remaining to allocate across payers.`,
        });
        return;
      }
      shares = buildMultiPayerShares(
        new Map(allocations.map((payer) => [payer.userId, payer.amount!])),
        split.owed,
      );
    }
    if (
      upiId.trim() &&
      !profile.data?.upiId &&
      (multiPayer ? values.payers.some((payer) => payer.userId === myId) : values.paidBy === myId)
    ) {
      try {
        const currentProfile = profile.data ?? (await profile.refetch()).data;
        if (!currentProfile) throw new Error("Your profile is still loading. Try again.");
        await api.profile.update({
          name: currentProfile.name,
          defaultCurrency: currentProfile.defaultCurrency,
          consentAccepted: true,
          upiId: upiId.trim(),
        });
        // Keep the just-saved UPI ID available to settle-up screens.
        await profile.refetch();
      } catch {
        form.setError("root", {
          type: "manual",
          message: "Could not save your UPI ID. You can add it later in Account.",
        });
        return;
      }
    }
    onSubmit(
      {
        ledgerId,
        kind: "expense",
        amount: amount.toString(),
        currency,
        occurredAt: new Date(values.occurredAt).toISOString(),
        note: foreignCurrency
          ? values.note +
            " (original " +
            values.sourceAmount +
            " " +
            values.sourceCurrency +
            "; converted manually to " +
            currency +
            ")"
          : values.note,
        categoryTag: values.categoryTag.trim() || undefined,
        idempotencyKey: crypto.randomUUID(),
        shares,
        attachmentIds: attachments.map((a) => a.id),
      },
      attachments,
    );
    setAttachments([]);
    setUpiId("");
    setForeignCurrency(false);
    onOpenChange(false);
  });

  const attach = async () => {
    const picked = await pickDocument();
    if (!picked) return;
    setUploading(true);
    try {
      const uploaded = await onUpload(picked.file);
      setAttachments((current) => [...current, uploaded]);
    } finally {
      setUploading(false);
    }
  };

  const memberName = (id: string) =>
    id === myId ? "You" : (members.find((m) => m.id === id)?.name ?? "Unknown");

  const summary = (() => {
    switch (split.problem) {
      case "no-amount":
        return "Enter an amount to split";
      case "no-participants":
        return "Pick at least one person";
      case "invalid-exact":
        return "Check the amounts — up to 2 decimals";
      case "exact-mismatch":
        return split.remaining > 0n
          ? `${money.format(split.remaining, currency)} left to assign`
          : `${money.format(-split.remaining, currency)} over the total`;
      case "invalid-percent":
        return "Use whole percentages from 0 to 100";
      case "percent-mismatch":
        return `Percentages must total 100% (${participants.filter((p) => p.included).reduce((sum, p) => sum + p.percent, 0)}% assigned)`;
      case null:
        return `${money.format(amount ?? 0n, currency)} between ${split.owed.size}`;
    }
  })();

  return (
    <Drawer
      open={open}
      onOpenChange={(next: boolean) => {
        if (!next) setAttachments([]);
        onOpenChange(next);
      }}
      swipeDirection={isDesktop ? "right" : "down"}
      showSwipeHandle={!isDesktop}
    >
      <DrawerContent
        className="bg-surface data-[swipe-direction=down]:rounded-t-card lg:max-h-none"
        aria-describedby={undefined}
      >
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DrawerHeader className="sr-only">
            <DrawerTitle>{initialEntry ? "Edit expense" : "Add expense"}</DrawerTitle>
            <DrawerDescription>
              {initialEntry
                ? "Update the details and split for this expense."
                : "Enter the amount, who paid, and how to split it."}
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-5 pt-5 pb-2">
            <FieldSet className="min-w-0 gap-3">
              <FieldLegend className={sectionLabel}>Expense details</FieldLegend>
              <div className="grid grid-cols-2 gap-2">
                {!multiPayer && (
                  <Field>
                    <FieldLabel htmlFor="expense-payer" className="sr-only">
                      Paid by
                    </FieldLabel>
                    <NativeSelect
                      id="expense-payer"
                      className="w-full *:data-[slot=native-select]:h-12.5 *:data-[slot=native-select]:rounded-input *:data-[slot=native-select]:border-none *:data-[slot=native-select]:bg-surface-raised *:data-[slot=native-select]:pl-4 *:data-[slot=native-select]:text-base"
                      {...form.register("paidBy")}
                    >
                      {members.map((m) => (
                        <NativeSelectOption key={m.id} value={m.id}>
                          {m.id === myId ? "Paid by you" : `Paid by ${memberName(m.id)}`}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                )}
                <Field data-invalid={amountInvalid || undefined}>
                  <FieldLabel htmlFor="expense-amount" className="sr-only">
                    Amount
                  </FieldLabel>
                  <InputGroup className={fieldClass}>
                    <InputGroupAddon>
                      <InputGroupText className="text-base text-foreground">
                        {currency === "INR" ? "₹" : currency}
                      </InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      id="expense-amount"
                      inputMode="decimal"
                      autoComplete="off"
                      enterKeyHint="next"
                      placeholder="Amount"
                      className="tabular"
                      aria-invalid={amountInvalid || undefined}
                      {...form.register("amount")}
                    />
                  </InputGroup>
                </Field>
              </div>
              {amountInvalid && <FieldError>Enter a valid amount, up to 2 decimals.</FieldError>}
              {((multiPayer && payers.some((payer) => payer.userId === myId)) ||
                (!multiPayer && paidBy === myId)) &&
                !profile.data?.upiId && (
                  <Field>
                    <FieldLabel htmlFor="expense-payer-upi">Your UPI ID (optional)</FieldLabel>
                    <InputGroup className="h-11">
                      <InputGroupInput
                        id="expense-payer-upi"
                        value={upiId}
                        onChange={(event) => setUpiId(event.target.value)}
                        placeholder="name@bank"
                        autoComplete="off"
                      />
                    </InputGroup>
                    <p className="text-xs text-muted-foreground">
                      Saved to your profile for future settle-ups.
                    </p>
                  </Field>
                )}
              {form.formState.errors.root?.message && (
                <FieldError>{form.formState.errors.root.message}</FieldError>
              )}

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (!multiPayer) {
                      setMultiPayer(true);
                      payerFields.replace([
                        { userId: form.getValues("paidBy"), amount: form.getValues("amount") },
                      ]);
                    } else {
                      setMultiPayer(false);
                      form.setValue("paidBy", payerFields.fields[0]?.userId ?? myId);
                    }
                  }}
                >
                  {multiPayer ? "Use one payer" : "Split payment between people"}
                </Button>
              </div>
              {multiPayer && (
                <div className="grid gap-2 rounded-xl border border-border/70 p-3">
                  {payerFields.fields.map((payer, index) => (
                    <div
                      key={payer.id}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(96px,0.7fr)_auto] items-center gap-2"
                    >
                      <NativeSelect
                        className="min-w-0"
                        {...form.register(`payers.${index}.userId`)}
                      >
                        {members.map((member) => (
                          <NativeSelectOption key={member.id} value={member.id}>
                            {member.name}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                      <InputGroup className="h-11 min-w-0">
                        <InputGroupAddon>
                          <InputGroupText>{currency}</InputGroupText>
                        </InputGroupAddon>
                        <InputGroupInput
                          inputMode="decimal"
                          placeholder="Paid"
                          {...form.register(`payers.${index}.amount`)}
                        />
                      </InputGroup>
                      {payerFields.fields.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove payer"
                          onClick={() => payerFields.remove(index)}
                        >
                          <XIcon className="size-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const used = payerFields.fields.map(
                        (payer) =>
                          form.getValues("payers").find((row) => row.userId === payer.userId)
                            ?.userId,
                      );
                      const next = members.find((member) => !used.includes(member.id));
                      if (next) payerFields.append({ userId: next.id, amount: "" });
                    }}
                    disabled={payerFields.fields.length >= members.length}
                  >
                    + Add payer
                  </Button>
                  {form.formState.errors.payers?.message && (
                    <FieldError>{form.formState.errors.payers.message}</FieldError>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Payer amounts must add up exactly to the expense total.
                  </p>
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setForeignCurrency((value) => !value)}
                >
                  {foreignCurrency ? "Remove foreign currency" : "Paid in another currency?"}
                </Button>
              </div>
              {foreignCurrency && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 p-3">
                  <Field>
                    <FieldLabel>Original currency</FieldLabel>
                    <NativeSelect {...form.register("sourceCurrency")}>
                      {[currency, "INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD"]
                        .filter((value, index, all) => all.indexOf(value) === index)
                        .map((value) => (
                          <NativeSelectOption key={value} value={value}>
                            {value}
                          </NativeSelectOption>
                        ))}
                    </NativeSelect>
                  </Field>
                  <Field>
                    <FieldLabel>Original amount</FieldLabel>
                    <InputGroup className="h-11">
                      <InputGroupInput
                        inputMode="decimal"
                        placeholder="Amount paid"
                        {...form.register("sourceAmount")}
                      />
                    </InputGroup>
                  </Field>
                  <p className="col-span-2 text-xs text-muted-foreground">
                    Enter the converted total in {currency} above. Cashflow does not fetch exchange
                    rates or convert automatically.
                  </p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Field>
                  <FieldLabel htmlFor="expense-date">Date and time</FieldLabel>
                  <Input
                    id="expense-date"
                    type="datetime-local"
                    className={fieldClass}
                    {...form.register("occurredAt")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="expense-category-tag">Category tag (optional)</FieldLabel>
                  <Input
                    id="expense-category-tag"
                    maxLength={40}
                    placeholder="e.g. Food"
                    className={fieldClass}
                    {...form.register("categoryTag")}
                  />
                </Field>
              </div>
              <Field data-invalid={!!form.formState.errors.note || undefined}>
                <FieldLabel htmlFor="expense-note" className="sr-only">
                  Description
                </FieldLabel>
                <InputGroup className={fieldClass}>
                  <InputGroupInput
                    id="expense-note"
                    autoComplete="off"
                    enterKeyHint="done"
                    placeholder="Description"
                    aria-invalid={!!form.formState.errors.note || undefined}
                    {...form.register("note")}
                  />
                  <InputGroupAddon align="inline-end">
                    {uploading ? (
                      <Spinner aria-label="Uploading" />
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Attach receipt"
                        onClick={() => void attach()}
                      >
                        <PaperclipIcon className="-rotate-45" />
                      </Button>
                    )}
                  </InputGroupAddon>
                </InputGroup>
                <FieldError errors={[form.formState.errors.note]} />
              </Field>
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((item) => (
                    <Attachment key={item.id} size="xs" className="max-w-48 min-w-0">
                      <AttachmentMedia>
                        {item.mime.startsWith("image/") ? <ImageIcon /> : <FileTextIcon />}
                      </AttachmentMedia>
                      <AttachmentContent>
                        <AttachmentTitle>{item.name}</AttachmentTitle>
                      </AttachmentContent>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove ${item.name}`}
                        onClick={() =>
                          setAttachments((current) => current.filter((a) => a.id !== item.id))
                        }
                      >
                        <XIcon />
                      </Button>
                    </Attachment>
                  ))}
                </div>
              )}
            </FieldSet>

            <FieldSet className="min-w-0 gap-3">
              <FieldLegend className={sectionLabel}>Split options</FieldLegend>
              <Controller
                control={form.control}
                name="mode"
                render={({ field }) => (
                  <ToggleGroup
                    spacing={0}
                    className="h-7.5 w-full rounded-pill bg-surface-raised p-0"
                    value={[field.value]}
                    onValueChange={(values: string[]) => {
                      const next = MODES.find((m) => m.value === values[0]);
                      if (next) field.onChange(next.value);
                    }}
                  >
                    {MODES.map((m) => (
                      <ToggleGroupItem
                        key={m.value}
                        value={m.value}
                        className="h-7.5 flex-1 rounded-pill! text-base data-pressed:bg-spent data-pressed:font-bold data-pressed:text-foreground"
                      >
                        {m.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                )}
              />
            </FieldSet>

            <FieldSet className="min-w-0 gap-3">
              <FieldLegend className={sectionLabel}>Split among</FieldLegend>
              {mode === "equal" ? (
                <ul className="flex flex-wrap gap-2" aria-label="People in this expense">
                  {fields.map((row, index) => {
                    const owed = split.owed.get(row.userId);
                    const name = memberName(row.userId);
                    return (
                      <li key={row.id}>
                        <Controller
                          control={form.control}
                          name={`participants.${index}.included`}
                          render={({ field }) => (
                            <button
                              type="button"
                              aria-pressed={field.value}
                              aria-label={`Include ${name}`}
                              onClick={() => field.onChange(!field.value)}
                              className="flex h-12 items-center gap-2 rounded-pill border bg-background py-1.5 pr-4 pl-1.5 text-base tabular transition duration-150 ease-out not-aria-pressed:opacity-40 active:scale-97"
                            >
                              <PersonAvatar name={name} className="size-9" />
                              {owed ? money.format(owed, currency) : name.split(" ")[0]}
                            </button>
                          )}
                        />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <ul className="flex flex-col" aria-label="People in this expense">
                  {fields.map((row, index) => {
                    const owed = split.owed.get(row.userId);
                    const name = memberName(row.userId);
                    return (
                      <li key={row.id} className="flex min-h-12 items-center gap-3 py-1">
                        <PersonAvatar name={name} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                        {mode === "exact" && (
                          <InputGroup className="w-32">
                            <InputGroupAddon>
                              <InputGroupText>{currency === "INR" ? "₹" : currency}</InputGroupText>
                            </InputGroupAddon>
                            <InputGroupInput
                              inputMode="decimal"
                              autoComplete="off"
                              placeholder="0"
                              aria-label={`Amount for ${name}`}
                              className="tabular"
                              {...form.register(`participants.${index}.exact`)}
                            />
                          </InputGroup>
                        )}
                        {mode === "percent" && (
                          <InputGroup className="w-28">
                            <InputGroupInput
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={100}
                              step={1}
                              aria-label={`Percentage for ${name}`}
                              className="tabular text-right"
                              {...form.register(`participants.${index}.percent`, {
                                valueAsNumber: true,
                              })}
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupText>%</InputGroupText>
                            </InputGroupAddon>
                          </InputGroup>
                        )}
                        {mode === "shares" && (
                          <Controller
                            control={form.control}
                            name={`participants.${index}.shares`}
                            render={({ field }) => (
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  aria-label={`Fewer shares for ${name}`}
                                  disabled={field.value <= 0}
                                  onClick={() => field.onChange(field.value - 1)}
                                >
                                  <MinusIcon />
                                </Button>
                                <span
                                  className="w-6 text-center text-sm tabular"
                                  aria-live="polite"
                                >
                                  {field.value}
                                </span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  aria-label={`More shares for ${name}`}
                                  disabled={field.value >= 99}
                                  onClick={() => field.onChange(field.value + 1)}
                                >
                                  <PlusIcon />
                                </Button>
                              </div>
                            )}
                          />
                        )}
                        {mode !== "exact" && (
                          <span
                            className={cn(
                              "w-24 shrink-0 text-right text-sm tabular",
                              owed ? "text-foreground" : "text-muted-foreground",
                            )}
                          >
                            {money.format(owed ?? 0n, currency)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </FieldSet>
          </div>

          <DrawerFooter className="pt-3 pb-safe-6">
            <p
              className={cn(
                "text-center text-sm",
                split.problem && amountText ? "text-destructive" : "text-muted-foreground",
              )}
              aria-live="polite"
            >
              {summary}
            </p>
            <Button
              type="submit"
              className="h-12.5 rounded-input text-xl font-bold"
              disabled={split.problem !== null || uploading}
            >
              {initialEntry ? "Save changes" : "Add"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
