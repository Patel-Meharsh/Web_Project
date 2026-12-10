import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

type CategoryIconProps = {
  label: string;
  children: ReactNode;
  className?: string;
  backgroundClassName?: string;
};

export function CategoryIcon({
  label,
  children,
  className,
  backgroundClassName,
}: CategoryIconProps) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-category-base text-foreground [&_svg]:size-5",
        backgroundClassName,
        className,
      )}
    >
      {children}
    </span>
  );
}
