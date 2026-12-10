import { cn } from "@/shared/lib/utils";
import { getProgressMetrics } from "./progress-math";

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
  const metrics = getProgressMetrics(value, max);
  const percentage = metrics.ratio * 100;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={metrics.max}
      aria-valuenow={metrics.value}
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
