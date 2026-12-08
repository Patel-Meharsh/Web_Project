import { queryKeys, useApi } from "@/shared/api";
import { Button } from "@/shared/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/shared/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/shared/ui/input-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { Spinner } from "@/shared/ui/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon } from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useState } from "react";

const OTP_LENGTH = 6;

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const phoneNumber = `+91${phone.replace(/\D/g, "")}`;

  const sendOtp = useMutation({
    mutationFn: () => api.auth.sendOtp(phoneNumber),
    onSuccess: () => setStep("code"),
  });

  const verify = useMutation({
    mutationFn: (value: string) => api.auth.verifyOtp(phoneNumber, value),
    onSuccess: (session) => {
      queryClient.setQueryData(queryKeys.session, session);
      onSignedIn();
    },
    onError: () => setCode(""),
  });

  const phoneValid = /^\d{10}$/.test(phone.replace(/\D/g, ""));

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
            : `Enter the ${OTP_LENGTH}-digit code sent to +91 ${phone}`}
        </p>
      </div>

      {step === "phone" ? (
        <form
          className="w-full max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            if (phoneValid) sendOtp.mutate();
          }}
        >
          <FieldGroup>
            <Field data-invalid={sendOtp.isError || undefined}>
              <FieldLabel htmlFor="phone">Phone number</FieldLabel>
              <InputGroup className="h-11">
                <InputGroupAddon>
                  <InputGroupText>+91</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  enterKeyHint="next"
                  placeholder="98765 43210"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  aria-invalid={sendOtp.isError || undefined}
                  autoFocus
                />
              </InputGroup>
              {sendOtp.isError ? (
                <FieldError>Couldn't send the code. Check the number and try again.</FieldError>
              ) : (
                <FieldDescription>Standard SMS rates may apply.</FieldDescription>
              )}
            </Field>
            <Button type="submit" size="lg" disabled={!phoneValid || sendOtp.isPending}>
              {sendOtp.isPending && <Spinner data-icon="inline-start" />}
              Send code
            </Button>
          </FieldGroup>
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
              disabled={verify.isPending}
              aria-invalid={verify.isError || undefined}
              autoFocus
            >
              <InputOTPGroup>
                {Array.from({ length: OTP_LENGTH }, (_, index) => (
                  <InputOTPSlot key={index} index={index} className="size-11 text-lg" />
                ))}
              </InputOTPGroup>
            </InputOTP>
            {verify.isError && <FieldError>That code didn't work. Try again.</FieldError>}
          </Field>
          <div className="flex w-full items-center justify-between">
            <Button variant="ghost" onClick={() => setStep("phone")}>
              <ArrowLeftIcon data-icon="inline-start" />
              Change number
            </Button>
            <Button variant="ghost" onClick={() => sendOtp.mutate()} disabled={sendOtp.isPending}>
              Resend code
            </Button>
          </div>
          {verify.isPending && <Spinner />}
        </div>
      )}
    </main>
  );
}
