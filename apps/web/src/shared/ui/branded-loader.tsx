import { cn } from "@/shared/lib/utils";

type BrandedLoaderProps = {
  label?: string;
  className?: string;
};

export function BrandedLoader({
  label = "Loading Cashflow",
  className,
}: BrandedLoaderProps) {
  return (
    <main
      role="status"
      aria-label={label}
      className={cn("grid min-h-dvh place-items-center bg-background text-foreground", className)}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative grid size-16 place-items-center" aria-hidden>
          <span className="absolute size-full animate-ping rounded-full bg-primary/20 motion-reduce:animate-none" />
          <span className="absolute size-11 rounded-full border-2 border-primary/30" />
          <span className="relative grid size-9 place-items-center rounded-xl bg-primary text-xl font-bold text-primary-foreground">
            ₹
          </span>
        </div>
        <span className="text-sm text-muted-foreground">Cashflow</span>
        <span className="sr-only">{label}</span>
      </div>
    </main>
  );
}
