import { cn } from "@/shared/lib/utils";

type ProgressProps = {
  value: number;
  max?: number;
  label: string;
  tone?: "default" | "warning" | "danger";
  className?: string;
};

export function Progress({
  value,
  max = 100,
  label,
  tone = "default",
  className,
}: ProgressProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value) ? Math.min(Math.max(value, 0), safeMax) : 0;
  const percentage = (safeValue / safeMax) * 100;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={safeValue}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] motion-reduce:transition-none",
          tone === "default" && "bg-primary",
          tone === "warning" && "bg-accent-yellow",
          tone === "danger" && "bg-destructive",
        )}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}
