import * as React from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/shared/ui/input-group";

type AmountInputProps = Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "value" | "onChange" | "type"
> & {
  value: string;
  onValueChange: (value: string) => void;
  currencySymbol?: string;
};

export function AmountInput({
  value,
  onValueChange,
  currencySymbol = "₹",
  className,
  "aria-label": ariaLabel = "Amount",
  ...props
}: AmountInputProps) {
  return (
    <InputGroup className="h-12 rounded-input">
      <InputGroupAddon>
        <InputGroupText className="text-lg font-semibold text-primary">
          {currencySymbol}
        </InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onValueChange(event.currentTarget.value)}
        className={className}
      />
    </InputGroup>
  );
}
