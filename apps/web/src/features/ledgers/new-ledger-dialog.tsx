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
import { Spinner } from "@/shared/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group";
import { ledgerKind } from "@cashflow/shared";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useCreateLedger } from "./queries";

const formSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(80),
  kind: ledgerKind,
  icon: z.string().max(8),
});

type FormValues = z.infer<typeof formSchema>;

const KINDS = [
  { value: "category", label: "Category" },
  { value: "friend", label: "Friend" },
  { value: "group", label: "Group" },
] as const;

export function NewLedgerDialog({
  open,
  onOpenChange,
  scope = "all",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope?: "all" | "money" | "splitshare";
}) {
  const navigate = useNavigate();
  const createLedger = useCreateLedger();
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", kind: scope === "splitshare" ? "friend" : "category", icon: "" },
  });

  const allowedKinds = scope === "money" ? KINDS.filter((kind) => kind.value === "category") : scope === "splitshare" ? KINDS.filter((kind) => kind.value !== "category") : KINDS;

  const onSubmit = form.handleSubmit(async (values) => {
    const ledger = await createLedger.mutateAsync({
      kind: values.kind,
      name: values.name,
      icon: values.icon || undefined,
      currency: "INR",
    });
    toast.success(`${ledger.name} created`);
    form.reset();
    onOpenChange(false);
    void navigate({ to: "/l/$ledgerId", params: { ledgerId: ledger.id } });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-6 p-6 sm:max-w-md sm:p-7">
        <form onSubmit={onSubmit} className="flex flex-col gap-7">
          <DialogHeader>
            <DialogTitle className="text-lg">{scope === "money" ? "New category" : scope === "splitshare" ? "New Splitshare ledger" : "New ledger"}</DialogTitle>
            <DialogDescription>
              {scope === "money" ? "Create a category to organise your personal money." : scope === "splitshare" ? "Start a friend ledger or create a group to split expenses." : "A category for your own money, a friend, or a group to split with."}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-5">
            {allowedKinds.length > 1 && <Controller
              control={form.control}
              name="kind"
              render={({ field }) => (
                <Field>
                  <FieldLabel>Type</FieldLabel>
                  <ToggleGroup
                    variant="outline"
                    spacing={0}
                    value={[field.value]}
                    onValueChange={(values: string[]) => {
                      const next = ledgerKind.safeParse(values[0]);
                      if (next.success) field.onChange(next.data);
                    }}
                  >
                    {allowedKinds.map((kind) => (
                      <ToggleGroupItem key={kind.value} value={kind.value} className="flex-1 text-sm">
                        {kind.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
              )}
            />}
            <Field data-invalid={!!form.formState.errors.name || undefined}>
              <FieldLabel className="text-sm" htmlFor="ledger-name">Name</FieldLabel>
              <Input
                id="ledger-name"
                autoComplete="off"
                placeholder={scope === "money" ? "e.g. Food, Salary, Travel…" : scope === "splitshare" ? "Friend or group name…" : "Goa Trip, Rent, Priya…"}
                aria-invalid={!!form.formState.errors.name || undefined}
                {...form.register("name")}
              />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
            <Field>
              <FieldLabel className="text-sm" htmlFor="ledger-icon">Emoji (optional)</FieldLabel>
              <Input
                id="ledger-icon"
                autoComplete="off"
                placeholder="🌴"
                {...form.register("icon")}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={createLedger.isPending}>
              {createLedger.isPending && <Spinner data-icon="inline-start" />}
              {scope === "money" ? "Create category" : "Create ledger"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
