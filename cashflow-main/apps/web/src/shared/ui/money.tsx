import { money } from "@cashflow/shared";
import NumberFlow from "@number-flow/react";
import { cn } from "@/shared/lib/utils";

/** Animated amount. Values are minor units; the sign is shown only when `signed`. */
export function Money({
  amount,
  currency,
  signed = false,
  className,
}: {
  amount: bigint;
  currency: string;
  signed?: boolean;
  className?: string;
}) {
  return (
    <NumberFlow
      className={cn("tabular", className)}
      value={money.toNumber(amount, currency)}
      locales="en-IN"
      format={{
        style: "currency",
        currency,
        signDisplay: signed ? "exceptZero" : "never",
      }}
    />
  );
}
