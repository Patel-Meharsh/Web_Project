import { cn } from "@/shared/lib/utils";
import { getProgressMetrics } from "./progress-math";

type RingGaugeProps = {
  value: number;
  max?: number;
  label: string;
  valueLabel?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

export function RingGauge({
  value,
  max = 100,
  label,
  valueLabel,
  size = 72,
  strokeWidth = 7,
  className,
}: RingGaugeProps) {
  const metrics = getProgressMetrics(value, max);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - metrics.ratio);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={metrics.max}
      aria-valuenow={metrics.value}
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-primary transition-[stroke-dashoffset] motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute text-sm font-semibold tabular-nums">
        {valueLabel ?? `${Math.round(metrics.ratio * 100)}%`}
      </span>
    </div>
  );
}
