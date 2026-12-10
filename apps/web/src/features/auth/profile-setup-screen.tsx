import { useApi, queryKeys } from "@/shared/api";
import { Button } from "@/shared/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { Spinner } from "@/shared/ui/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

const CURRENCIES = [
  ["INR", "Indian rupee (₹)"], ["USD", "US dollar ($)"], ["GBP", "British pound (£)"],
  ["EUR", "Euro (€)"], ["AED", "UAE dirham"], ["CAD", "Canadian dollar"],
  ["AUD", "Australian dollar"], ["SGD", "Singapore dollar"],
];

export function ProfileSetupScreen() {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [accepted, setAccepted] = useState(false);
  const save = useMutation({
    mutationFn: () => api.profile.update({ name: name.trim(), defaultCurrency: currency, consentAccepted: true }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.session }),
        queryClient.invalidateQueries({ queryKey: queryKeys.ledgers }),
      ]);
      void navigate({ to: "/money" });
    },
  });

  return (
    <main className="flex min-h-full items-center justify-center px-5 py-10">
      <form className="flex w-full max-w-md flex-col gap-7" onSubmit={(event) => { event.preventDefault(); if (name.trim().length >= 2 && accepted) save.mutate(); }}>
        <header className="space-y-2 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary text-2xl text-primary-foreground">₹</div>
          <h1 className="font-heading text-2xl font-bold">Let's set up your profile</h1>
          <p className="text-sm text-muted-foreground">A couple of details before you start tracking your money.</p>
        </header>
        <FieldGroup>
          <Field data-invalid={name.trim().length > 0 && name.trim().length < 2}>
            <FieldLabel htmlFor="profile-name">Full name</FieldLabel>
            <Input id="profile-name" autoComplete="name" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" />
            <FieldDescription>Use 2–60 characters.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="profile-currency">Default currency</FieldLabel>
            <select id="profile-currency" value={currency} onChange={(event) => setCurrency(event.target.value)} className="h-11 w-full rounded-input border border-input bg-background px-3 text-sm">
              {CURRENCIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </Field>
          <label className="flex items-start gap-3 text-sm leading-5">
            <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-1 size-4 accent-primary" />
            <span>I agree to the Terms of Service and Privacy Policy.</span>
          </label>
          {save.isError && <FieldError>Couldn't save your profile. Please check your connection and try again.</FieldError>}
          <Button type="submit" size="lg" disabled={name.trim().length < 2 || !accepted || save.isPending}>
            {save.isPending && <Spinner data-icon="inline-start" />}
            Continue
          </Button>
        </FieldGroup>
      </form>
    </main>
  );
}
