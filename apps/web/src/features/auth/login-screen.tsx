import { queryKeys, useApi } from "@/shared/api";
import { Button } from "@/shared/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import { InputGroup, InputGroupInput } from "@/shared/ui/input-group";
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  SparklesIcon,
} from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useEffect, useState } from "react";

const OTP_LENGTH = 6;
const COUNTRIES = [
  { name: "India", code: "+91", digits: 10 },
  { name: "United States", code: "+1", digits: 10 },
  { name: "United Kingdom", code: "+44", digits: 10 },
  { name: "United Arab Emirates", code: "+971", digits: 9 },
  { name: "Australia", code: "+61", digits: 9 },
  { name: "Canada", code: "+1", digits: 10 },
  { name: "Singapore", code: "+65", digits: 8 },
  { name: "New Zealand", code: "+64", digits: 9 },
  { name: "Germany", code: "+49", digits: 10 },
  { name: "France", code: "+33", digits: 9 },
  { name: "Italy", code: "+39", digits: 10 },
  { name: "Spain", code: "+34", digits: 9 },
  { name: "Netherlands", code: "+31", digits: 9 },
  { name: "Ireland", code: "+353", digits: 9 },
  { name: "Switzerland", code: "+41", digits: 9 },
  { name: "South Africa", code: "+27", digits: 9 },
  { name: "Saudi Arabia", code: "+966", digits: 9 },
  { name: "Qatar", code: "+974", digits: 8 },
  { name: "Kuwait", code: "+965", digits: 8 },
  { name: "Oman", code: "+968", digits: 8 },
  { name: "Pakistan", code: "+92", digits: 10 },
  { name: "Bangladesh", code: "+880", digits: 10 },
  { name: "Sri Lanka", code: "+94", digits: 9 },
  { name: "Malaysia", code: "+60", digits: 9 },
  { name: "Thailand", code: "+66", digits: 9 },
  { name: "Indonesia", code: "+62", digits: 10 },
  { name: "Philippines", code: "+63", digits: 10 },
  { name: "Japan", code: "+81", digits: 10 },
  { name: "South Korea", code: "+82", digits: 10 },
  { name: "China", code: "+86", digits: 11 },
  { name: "Brazil", code: "+55", digits: 11 },
  { name: "Mexico", code: "+52", digits: 10 },
  { name: "Turkey", code: "+90", digits: 10 },
];
const INTRO = [
  {
    title: "Money Matters",
    description: "Keep your income, spending and savings organised in one place.",
    icon: "↔",
    detail: "Your money, clearly organised",
  },
  {
    title: "Quick Transactions",
    description: "Add an expense or income in seconds, right from your phone.",
    icon: "＋",
    detail: "Record it while it is fresh",
  },
  {
    title: "Split the Bill, Share the Joy",
    description: "Share group expenses and keep track of who owes whom.",
    icon: "↗",
    detail: "Fair splits. Clear balances.",
  },
  {
    title: "Dashboard",
    description: "Understand where your money goes and how your month is shaping up.",
    icon: "◔",
    detail: "See the bigger picture",
  },
];

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [countryName, setCountryName] = useState("India");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [accepted, setAccepted] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(5);
  const [socialError, setSocialError] = useState("");
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [introIndex, setIntroIndex] = useState(0);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [showIntro, setShowIntro] = useState(
    () => window.localStorage.getItem("cashflow:intro-seen") !== "true",
  );
  const country = COUNTRIES.find((item) => item.name === countryName) ?? COUNTRIES[0]!;
  const countryCode = country.code;
  const phoneDigits = phone.replace(/\D/g, "");
  const phoneNumber = `${countryCode}${phoneDigits}`;
  const phoneValid = phoneDigits.length === country.digits;
  useEffect(() => {
    if (resendSeconds === 0) return;
    const timer = window.setInterval(
      () => setResendSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const finishIntro = () => {
    window.localStorage.setItem("cashflow:intro-seen", "true");
    setShowIntro(false);
  };

  const sendOtp = useMutation({
    mutationFn: () => api.auth.sendOtp(phoneNumber),
    onSuccess: () => {
      setStep("code");
      setCode("");
      setAttemptsLeft(5);
      setResendSeconds(30);
    },
  });

  const verify = useMutation({
    mutationFn: (value: string) => api.auth.verifyOtp(phoneNumber, value),
    onSuccess: (session) => {
      queryClient.setQueryData(queryKeys.session, session);
      onSignedIn();
    },
    onError: () => {
      setCode("");
      setAttemptsLeft((remaining) => Math.max(0, remaining - 1));
    },
  });

  async function signInWith(provider: "google" | "apple") {
    setSocialError("");
    try {
      const url = await api.auth.signInSocial(provider, `${window.location.origin}/onboarding`);
      window.location.assign(url);
    } catch (error) {
      setSocialError(error instanceof Error ? error.message : "Couldn't start social sign-in.");
    }
  }

  if (showIntro) {
    const slide = INTRO[introIndex]!;
    return (
      <main
        className="relative grid min-h-full grid-cols-1 items-center justify-items-center gap-8 overflow-hidden bg-background px-6 py-8 pt-safe pb-safe lg:grid-cols-[minmax(0,1fr)_minmax(24rem,34rem)] lg:gap-16 lg:px-12 lg:py-12 xl:px-20"
        onTouchStart={(event) => setTouchStart(event.changedTouches[0]?.clientX ?? null)}
        onTouchEnd={(event) => {
          const end = event.changedTouches[0]?.clientX;
          if (touchStart !== null && end !== undefined && Math.abs(end - touchStart) > 45)
            setIntroIndex((index) =>
              Math.max(0, Math.min(INTRO.length - 1, index + (end < touchStart ? 1 : -1))),
            );
          setTouchStart(null);
        }}
      >
        <aside className="hidden max-w-2xl justify-self-center lg:block">
          <div className="mb-8 inline-flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-[15px] bg-primary text-primary-foreground">
              <ArrowLeftRightIcon className="size-6" strokeWidth={2.25} />
            </span>
            <span className="font-sans text-2xl font-bold tracking-tight text-white">Cashflow</span>
          </div>
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-primary">
            A clearer way to manage money
          </p>
          <h2 className="max-w-xl text-5xl font-bold leading-[1.08] tracking-tight xl:text-6xl">
            Small money habits. A much clearer picture.
          </h2>
          <p className="mt-6 max-w-lg text-lg leading-8 text-muted-foreground">
            Get to know the tools that help you track spending, share expenses and stay on top of
            your budget.
          </p>
        </aside>
        <section className="flex min-h-[36rem] w-full max-w-xl flex-col justify-between gap-8 lg:min-h-[42rem] lg:justify-self-end">
          <div className="flex w-full max-w-sm justify-end lg:max-w-none">
            <Button variant="ghost" onClick={finishIntro}>
              Skip
            </Button>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-7 text-center">
            <div className="relative flex aspect-square w-full max-w-64 items-center justify-center overflow-hidden rounded-[2rem] border border-primary/20 bg-gradient-to-br from-primary/15 via-card to-card text-7xl text-primary shadow-2xl shadow-primary/10">
              {slide.icon}
            </div>
            <div className="space-y-3">
              <h1 className="font-heading text-2xl font-bold">{slide.title}</h1>
              <p className="text-sm text-muted-foreground">{slide.description}</p>
              <p className="text-xs font-medium text-primary">{slide.detail}</p>
            </div>
            <div
              className="flex items-center justify-center gap-2"
              aria-label={`Slide ${introIndex + 1} of 4`}
            >
              {INTRO.map((item, index) => (
                <span
                  key={item.title}
                  className={
                    index === introIndex
                      ? "h-2 w-6 rounded-full bg-primary"
                      : "size-2 rounded-full bg-muted"
                  }
                />
              ))}
            </div>
          </div>
          <div className="w-full max-w-sm">
            <Button
              className="w-full"
              size="lg"
              onClick={() =>
                introIndex === INTRO.length - 1
                  ? finishIntro()
                  : setIntroIndex((index) => index + 1)
              }
            >
              {introIndex === INTRO.length - 1 ? "Get started" : "Next"}
              {introIndex !== INTRO.length - 1 && <ArrowRightIcon data-icon="inline-end" />}
            </Button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="relative grid min-h-full grid-cols-1 items-center justify-items-center gap-8 overflow-hidden bg-background px-5 py-8 pt-safe pb-safe lg:grid-cols-[minmax(0,1fr)_minmax(26rem,34rem)] lg:gap-16 lg:px-12 lg:py-12 xl:px-20">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-36 left-1/2 size-[26rem] -translate-x-1/2 rounded-full bg-primary/10 blur-[100px]"
      />

      <aside className="hidden max-w-2xl justify-self-center lg:block">
        <div className="mb-8 inline-flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-[15px] bg-primary text-primary-foreground">
            <ArrowLeftRightIcon className="size-6" strokeWidth={2} />
          </span>
          <span className="font-sans text-2xl font-bold tracking-tight text-white">Cashflow</span>
        </div>
        <h2 className="max-w-xl text-5xl font-bold leading-[1.08] tracking-tight xl:text-6xl">
          Your money deserves a clearer picture.
        </h2>
        <p className="mt-6 max-w-lg text-lg leading-8 text-muted-foreground">
          Track spending, manage shared expenses and understand your finances—all in one calm,
          organised workspace.
        </p>
        <div className="mt-10 grid max-w-xl grid-cols-3 gap-3">
          <div className="rounded-[15px] border border-border bg-card p-4">
            <p className="text-sm font-semibold">Track</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Everyday income and expenses
            </p>
          </div>
          <div className="rounded-[15px] border border-border bg-card p-4">
            <p className="text-sm font-semibold">Share</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Group spending and balances
            </p>
          </div>
          <div className="rounded-[15px] border border-border bg-card p-4">
            <p className="text-sm font-semibold">Understand</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Budgets and monthly trends
            </p>
          </div>
        </div>
      </aside>
      <section className="relative z-10 flex w-full max-w-xl flex-col gap-6 lg:justify-self-end">
        <div className="flex w-full flex-col gap-2 px-1 py-2 text-center lg:text-left">
          <div className="mx-auto mb-1 flex items-center justify-center gap-2 text-[11px] lg:mx-0 lg:justify-start font-semibold uppercase tracking-[0.22em] text-primary">
            <SparklesIcon className="size-3.5" /> Money, made clear
          </div>
          <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground lg:mx-0">
            {step === "phone"
              ? "Sign in with your phone number. We'll text you a code."
              : `Enter the ${OTP_LENGTH}-digit code sent to ${countryCode} ${phoneDigits}`}
          </p>
        </div>

        {step === "phone" ? (
          <form
            autoComplete="off"
            className="w-full rounded-[20px] border border-border bg-card p-6 shadow-sm sm:p-7 lg:p-8"
            onSubmit={(event) => {
              event.preventDefault();
              if (phoneValid && accepted) sendOtp.mutate();
            }}
          >
            <FieldGroup>
              <Field data-invalid={sendOtp.isError || undefined}>
                <FieldLabel htmlFor="phone">Phone number</FieldLabel>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    aria-label="Choose country calling code"
                    className="h-12 w-32 shrink-0 justify-between rounded-xl border-input bg-input/50 px-3 text-sm"
                    onClick={() => setCountryPickerOpen(true)}
                  >
                    <span className="truncate">
                      {country.code} ·{" "}
                      {country.name === "United States"
                        ? "US"
                        : country.name === "United Kingdom"
                          ? "UK"
                          : country.name === "United Arab Emirates"
                            ? "UAE"
                            : country.name}
                    </span>
                    <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
                  </Button>
                  <InputGroup className="h-12 min-w-0 flex-1 rounded-xl bg-input/50">
                    <InputGroupInput
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      enterKeyHint="next"
                      placeholder={countryCode === "+91" ? "98765 43210" : "Phone number"}
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      aria-invalid={sendOtp.isError || undefined}
                      autoFocus
                    />
                  </InputGroup>
                </div>
                {sendOtp.isError ? (
                  <FieldError>
                    Couldn't send the code. Check the number or try again later.
                  </FieldError>
                ) : (
                  <FieldDescription>
                    We'll only use this number for sign-in and account recovery.
                  </FieldDescription>
                )}
              </Field>
              <label className="flex items-start gap-3 text-sm leading-5">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(event) => setAccepted(event.target.checked)}
                  className="mt-1 size-4 accent-primary"
                />
                <span>I agree to the Terms of Service and Privacy Policy.</span>
              </label>
              <Button
                type="submit"
                size="lg"
                className="h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/15 transition-transform active:scale-[0.99]"
                disabled={!phoneValid || !accepted || sendOtp.isPending}
              >
                {sendOtp.isPending && <Spinner data-icon="inline-start" />}
                Continue
              </Button>
            </FieldGroup>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or continue with
              <span className="h-px flex-1 bg-border" />
            </div>
            <div className="grid grid-cols-2 gap-3 [&>button]:h-11 [&>button]:rounded-xl">
              <Button type="button" variant="outline" onClick={() => void signInWith("google")}>
                Google
              </Button>
              <Button type="button" variant="outline" onClick={() => void signInWith("apple")}>
                Apple
              </Button>
            </div>
            {socialError && (
              <p role="alert" className="mt-3 text-center text-sm text-destructive">
                {socialError}
              </p>
            )}
          </form>
        ) : (
          <div className="w-full rounded-[20px] border border-border bg-card p-6 shadow-sm sm:p-7 lg:p-8">
            <Field data-invalid={verify.isError || undefined} className="items-center">
              <FieldLabel htmlFor="otp" className="sr-only">
                One-time code
              </FieldLabel>
              <InputOTP
                id="otp"
                maxLength={OTP_LENGTH}
                containerClassName="justify-center"
                pattern={REGEXP_ONLY_DIGITS}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={setCode}
                onComplete={(value: string) => verify.mutate(value)}
                disabled={verify.isPending || attemptsLeft === 0}
                aria-invalid={verify.isError || undefined}
                autoFocus
              >
                <InputOTPGroup>
                  {Array.from({ length: OTP_LENGTH }, (_, index) => (
                    <InputOTPSlot key={index} index={index} className="size-11 text-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
              {verify.isError && (
                <FieldError>
                  {attemptsLeft > 0
                    ? `Incorrect code or expired code. ${attemptsLeft} attempts left.`
                    : "You've used all 5 attempts. Request a new code to continue."}
                </FieldError>
              )}
            </Field>
            <div className="flex w-full items-center justify-between border-t border-border/70 pt-4">
              <Button
                variant="ghost"
                onClick={() => {
                  setStep("phone");
                  setCode("");
                  verify.reset();
                }}
              >
                <ArrowLeftIcon data-icon="inline-start" />
                Change number
              </Button>
              <Button
                variant="ghost"
                onClick={() => sendOtp.mutate()}
                disabled={sendOtp.isPending || resendSeconds > 0}
              >
                {sendOtp.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : resendSeconds > 0 ? (
                  `Resend in ${resendSeconds}s`
                ) : (
                  "Resend code"
                )}
              </Button>
            </div>
            {verify.isPending && <Spinner />}
          </div>
        )}
      </section>
      <CommandDialog
        open={countryPickerOpen}
        onOpenChange={setCountryPickerOpen}
        title="Choose your country"
        description="Search by country or calling code."
        className="max-w-md"
      >
        <Command>
          <CommandInput placeholder="Search country or code..." />
          <CommandList>
            <CommandEmpty>No country found.</CommandEmpty>
            {COUNTRIES.map((item) => (
              <CommandItem
                key={item.name}
                value={`${item.name} ${item.code}`}
                onSelect={() => {
                  setCountryName(item.name);
                  setPhone("");
                  setCountryPickerOpen(false);
                }}
                className="min-h-11 px-3"
              >
                <span className="flex-1">{item.name}</span>
                <span className="text-muted-foreground">{item.code}</span>
                {countryName === item.name && <CheckIcon className="size-4 text-primary" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </main>
  );
}
