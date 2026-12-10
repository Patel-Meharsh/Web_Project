import { queryKeys, useApi } from "@/shared/api";
import { Button } from "@/shared/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import { InputGroup, InputGroupInput } from "@/shared/ui/input-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { Spinner } from "@/shared/ui/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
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
    icon: "₹",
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
        className="flex min-h-full flex-col items-center justify-between px-6 py-10 pt-safe pb-safe"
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
        <div className="flex w-full max-w-sm justify-end">
          <Button variant="ghost" onClick={finishIntro}>
            Skip
          </Button>
        </div>
        <div className="flex w-full max-w-sm flex-col items-center gap-7 text-center">
          <div className="flex aspect-square w-full max-w-64 items-center justify-center rounded-3xl border bg-card text-7xl text-primary shadow-lg">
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
              introIndex === INTRO.length - 1 ? finishIntro() : setIntroIndex((index) => index + 1)
            }
          >
            {introIndex === INTRO.length - 1 ? "Get started" : "Next"}
            {introIndex !== INTRO.length - 1 && <ArrowRightIcon data-icon="inline-end" />}
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-8 px-6 pt-safe pb-safe">
      <div className="flex w-full max-w-sm flex-col gap-2 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary text-2xl text-primary-foreground">
          ₹
        </div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Cashflow</h1>
        <p className="text-sm text-muted-foreground">
          {step === "phone"
            ? "Sign in with your phone number. We'll text you a code."
            : `Enter the ${OTP_LENGTH}-digit code sent to ${countryCode} ${phoneDigits}`}
        </p>
      </div>

      {step === "phone" ? (
        <form
          className="w-full max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            if (phoneValid && accepted) sendOtp.mutate();
          }}
        >
          <FieldGroup>
            <Field data-invalid={sendOtp.isError || undefined}>
              <FieldLabel htmlFor="phone">Phone number</FieldLabel>
              <div className="flex gap-2">
                <select
                  aria-label="Country calling code"
                  value={countryName}
                  onChange={(event) => {
                    setCountryName(event.target.value);
                    setPhone("");
                  }}
                  className="h-11 w-28 shrink-0 rounded-input border border-input bg-background px-2 text-sm"
                >
                  {COUNTRIES.map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.code} · {item.name}
                    </option>
                  ))}
                </select>
                <InputGroup className="h-11 min-w-0 flex-1">
                  <InputGroupInput
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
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
          <div className="grid grid-cols-2 gap-3">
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
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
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
          <div className="flex w-full items-center justify-between">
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
    </main>
  );
}
