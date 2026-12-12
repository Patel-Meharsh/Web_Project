import { useApi, queryKeys } from "@/shared/api";
import { Button } from "@/shared/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { Spinner } from "@/shared/ui/spinner";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/shared/ui/command";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeftRightIcon, CheckIcon, ChevronDownIcon, SparklesIcon } from "lucide-react";
import { useEffect, useState } from "react";

const CURRENCIES = [
  ["INR", "Indian rupee (₹)"],
  ["USD", "US dollar ($)"],
  ["EUR", "Euro (€)"],
  ["GBP", "British pound (£)"],
  ["AED", "UAE dirham"],
  ["AUD", "Australian dollar"],
  ["CAD", "Canadian dollar"],
  ["SGD", "Singapore dollar"],
  ["JPY", "Japanese yen (¥)"],
  ["CNY", "Chinese yuan (¥)"],
  ["HKD", "Hong Kong dollar"],
  ["NZD", "New Zealand dollar"],
  ["CHF", "Swiss franc"],
  ["SEK", "Swedish krona"],
  ["NOK", "Norwegian krone"],
  ["DKK", "Danish krone"],
  ["ZAR", "South African rand"],
  ["BRL", "Brazilian real"],
  ["MXN", "Mexican peso"],
  ["SAR", "Saudi riyal"],
  ["QAR", "Qatari riyal"],
  ["KWD", "Kuwaiti dinar"],
  ["BHD", "Bahraini dinar"],
  ["OMR", "Omani rial"],
  ["MYR", "Malaysian ringgit"],
  ["THB", "Thai baht"],
  ["IDR", "Indonesian rupiah"],
  ["PHP", "Philippine peso"],
  ["KRW", "South Korean won"],
  ["TRY", "Turkish lira"],
  ["PLN", "Polish złoty"],
  ["CZK", "Czech koruna"],
  ["HUF", "Hungarian forint"],
  ["ILS", "Israeli new shekel"],
  ["EGP", "Egyptian pound"],
  ["PKR", "Pakistani rupee"],
] as const;

export function ProfileSetupScreen({ redirectTo }: { redirectTo?: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery({ queryKey: ["profile"], queryFn: () => api.profile.get() });
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const [currencyOverride, setCurrencyOverride] = useState<string | null>(null);
  const name = nameOverride ?? profile.data?.name ?? "";
  const currency = currencyOverride ?? profile.data?.defaultCurrency ?? "INR";
  const [accepted, setAccepted] = useState(false);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [phoneVerifiedManually, setPhoneVerifiedManually] = useState(false);
  const phoneVerified = Boolean(profile.data?.phoneNumber) || phoneVerifiedManually;
  const [resendSeconds, setResendSeconds] = useState(0);
  const [phoneError, setPhoneError] = useState("");
  useEffect(() => {
    if (resendSeconds === 0) return;
    const timer = window.setInterval(
      () => setResendSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const sendPhoneOtp = useMutation({
    mutationFn: () => api.auth.sendOtp(`+91${phone.replace(/\D/g, "")}`),
    onSuccess: () => {
      setOtpSent(true);
      setPhoneError("");
      setResendSeconds(30);
    },
    onError: () => setPhoneError("Couldn't send a code to this number. Try again."),
  });
  const verifyPhoneOtp = useMutation({
    mutationFn: () => api.auth.verifyOtp(`+91${phone.replace(/\D/g, "")}`, otp, true),
    onSuccess: (session) => {
      queryClient.setQueryData(queryKeys.session, session);
      setPhoneVerifiedManually(true);
      setPhoneError("");
    },
    onError: () => {
      setOtp("");
      setPhoneError("That code is incorrect or expired. Try again.");
    },
  });

  const save = useMutation({
    mutationFn: () =>
      api.profile.update({ name: name.trim(), defaultCurrency: currency, consentAccepted: true }),
    onSuccess: async (updatedProfile) => {
      queryClient.setQueryData(["profile"], updatedProfile);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.session }),
        queryClient.invalidateQueries({ queryKey: queryKeys.ledgers }),
      ]);
      void navigate({ to: (redirectTo ?? "/money") as never });
    },
  });

  if (profile.isPending)
    return (
      <main className="flex min-h-full items-center justify-center">
        <Spinner />
      </main>
    );
  if (profile.isError)
    return (
      <main className="flex min-h-full items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <p>Couldn't load your profile.</p>
          <Button variant="outline" onClick={() => void profile.refetch()}>
            Try again
          </Button>
        </div>
      </main>
    );

  const needsPhone = !profile.data.phoneNumber && !phoneVerified;
  const validPhone = /^\d{10}$/.test(phone.replace(/\D/g, ""));

  return (
    <main className="relative grid min-h-full grid-cols-1 items-center justify-items-center gap-8 overflow-hidden bg-background px-5 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(34rem,42rem)] lg:gap-16 lg:px-12 lg:py-12 xl:px-20">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-[28rem] -translate-x-1/2 rounded-full bg-primary/10 blur-[110px]"
      />

      <aside className="hidden max-w-2xl justify-self-center lg:block">
        <div className="mb-8 inline-flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-[15px] bg-primary text-primary-foreground">
            <ArrowLeftRightIcon className="size-6" strokeWidth={2.25} />
          </span>
          <span className="font-sans text-2xl font-bold tracking-tight text-white">Cashflow</span>
        </div>
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-primary">
          Make it yours
        </p>
        <h1 className="max-w-xl text-5xl font-bold leading-[1.08] tracking-tight xl:text-6xl">
          A better view of your money starts here.
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-8 text-muted-foreground">
          Set up the details that make Cashflow useful from day one. You can update your preferences
          later.
        </p>
        <ol className="mt-10 max-w-lg space-y-5">
          <li className="flex items-start gap-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
              1
            </span>
            <span>
              <strong className="block text-base">Your profile</strong>
              <span className="text-sm text-muted-foreground">
                Choose the name you want to use.
              </span>
            </span>
          </li>
          <li className="flex items-start gap-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
              2
            </span>
            <span>
              <strong className="block text-base">Your currency</strong>
              <span className="text-sm text-muted-foreground">
                Set the currency used for your money records.
              </span>
            </span>
          </li>
          <li className="flex items-start gap-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
              3
            </span>
            <span>
              <strong className="block text-base">You're ready</strong>
              <span className="text-sm text-muted-foreground">
                Continue to your Cashflow workspace.
              </span>
            </span>
          </li>
        </ol>
      </aside>
      <form
        autoComplete="off"
        className="relative z-10 flex w-full max-w-2xl flex-col gap-6 rounded-[20px] border border-border bg-card p-6 shadow-sm sm:p-7 lg:grid lg:grid-cols-2 lg:gap-7 lg:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (!needsPhone && name.trim().length >= 2 && accepted) save.mutate();
        }}
      >
        <header className="space-y-3 text-center lg:col-span-2 lg:text-left">
          <div className="flex items-center justify-center gap-2 text-[11px] lg:justify-start font-semibold uppercase tracking-[0.2em] text-primary">
            <SparklesIcon className="size-3.5" /> One last step
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            Let's set up your profile
          </h1>
          <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground lg:mx-0">
            A couple of details before you start tracking your money.
          </p>
        </header>
        {needsPhone && (
          <FieldGroup className="lg:col-span-2">
            <Field>
              <FieldLabel htmlFor="social-phone">Verify your mobile number</FieldLabel>
              <div className="flex gap-2">
                <span className="flex h-11 items-center rounded-input border bg-muted px-3 text-sm">
                  +91
                </span>
                <Input
                  id="social-phone"
                  className="min-w-0 flex-1"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="98765 43210"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </div>
            </Field>
            {!otpSent ? (
              <Button
                type="button"
                disabled={!validPhone || sendPhoneOtp.isPending}
                onClick={() => sendPhoneOtp.mutate()}
              >
                {sendPhoneOtp.isPending && <Spinner data-icon="inline-start" />}Send verification
                code
              </Button>
            ) : (
              <Field>
                <FieldLabel htmlFor="profile-otp">Six-digit verification code</FieldLabel>
                <InputOTP
                  id="profile-otp"
                  maxLength={6}
                  pattern={REGEXP_ONLY_DIGITS}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={setOtp}
                  disabled={verifyPhoneOtp.isPending}
                >
                  <InputOTPGroup>
                    {Array.from({ length: 6 }, (_, index) => (
                      <InputOTPSlot key={index} index={index} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    disabled={otp.length !== 6 || verifyPhoneOtp.isPending}
                    onClick={() => verifyPhoneOtp.mutate()}
                  >
                    {verifyPhoneOtp.isPending && <Spinner data-icon="inline-start" />}Verify number
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={sendPhoneOtp.isPending || resendSeconds > 0}
                    onClick={() => sendPhoneOtp.mutate()}
                  >
                    {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend code"}
                  </Button>
                </div>
              </Field>
            )}
            {phoneError && <FieldError>{phoneError}</FieldError>}
          </FieldGroup>
        )}
        {phoneVerified && (
          <p className="rounded-input border border-primary/30 bg-primary/5 p-3 text-sm text-primary lg:col-span-2">
            Mobile number verified.
          </p>
        )}
        <FieldGroup className="lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-start">
          <Field data-invalid={name.trim().length > 0 && name.trim().length < 2}>
            <FieldLabel htmlFor="profile-name">Full name</FieldLabel>
            <Input
              id="profile-name"
              autoComplete="new-password"
              name="cashflow-profile-name"
              maxLength={60}
              value={name}
              onChange={(event) => setNameOverride(event.target.value)}
              placeholder="Your name"
            />
            <FieldDescription>Use 2–60 characters.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="profile-currency">Default currency</FieldLabel>
            <Button
              id="profile-currency"
              type="button"
              variant="outline"
              className="h-[50px] w-full justify-between rounded-[15px] border-input bg-input px-3 font-normal"
              onClick={() => setCurrencyPickerOpen(true)}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-[10px] font-bold text-primary">
                  {currency}
                </span>
                <span className="truncate text-left">
                  {CURRENCIES.find(([currencyCode]) => currencyCode === currency)?.[1] ?? currency}
                </span>
              </span>
              <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
            </Button>
          </Field>
          <label className="flex items-start gap-3 text-sm leading-5 lg:col-span-2">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-1 size-4 accent-primary"
            />
            <span>I agree to the Terms of Service and Privacy Policy.</span>
          </label>
          {save.isError && (
            <FieldError>
              Couldn't save your profile. Please check your connection and try again.
            </FieldError>
          )}
          <Button
            type="submit"
            size="lg"
            className="h-12 w-full rounded-[15px] text-base font-semibold lg:col-span-2"
            disabled={needsPhone || name.trim().length < 2 || !accepted || save.isPending}
          >
            {save.isPending && <Spinner data-icon="inline-start" />}Continue
          </Button>
        </FieldGroup>
      </form>
      <CommandDialog
        open={currencyPickerOpen}
        onOpenChange={setCurrencyPickerOpen}
        title="Choose your currency"
        description="Search by currency name or code."
        className="max-w-lg"
      >
        <Command>
          <CommandInput placeholder="Search currency or code..." />
          <CommandList>
            <CommandEmpty>No currency found.</CommandEmpty>
            {CURRENCIES.map(([currencyCode, label]) => (
              <CommandItem
                key={currencyCode}
                value={`${currencyCode} ${label}`}
                onSelect={() => {
                  setCurrencyOverride(currencyCode);
                  setCurrencyPickerOpen(false);
                }}
                className="min-h-12 px-3"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-[10px] font-bold text-primary">
                  {currencyCode}
                </span>
                <span className="flex-1">{label}</span>
                {currency === currencyCode && <CheckIcon className="size-4 text-primary" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </main>
  );
}
