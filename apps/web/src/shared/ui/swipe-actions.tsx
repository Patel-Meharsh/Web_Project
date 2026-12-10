import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

type SwipeActionsProps = {
  children: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  label: string;
  className?: string;
};

export function SwipeActions({
  children,
  onEdit,
  onDelete,
  label,
  className,
}: SwipeActionsProps) {
  const [revealed, setRevealed] = useState(false);
  const pointerStart = useRef<number | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") pointerStart.current = event.clientX;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerStart.current === null) return;
    const delta = event.clientX - pointerStart.current;
    if (delta < -36) setRevealed(true);
    if (delta > 36) setRevealed(false);
    pointerStart.current = null;
  };

  return (
    <div
      className={cn("relative isolate overflow-hidden", className)}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        pointerStart.current = null;
      }}
    >
      <div
        className={cn(
          "relative z-10 flex min-w-0 items-center bg-background transition-transform motion-reduce:transition-none",
          revealed && "-translate-x-32",
        )}
      >
        <div className="min-w-0 flex-1">{children}</div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`${revealed ? "Hide" : "Show"} actions for ${label}`}
          aria-expanded={revealed}
          onClick={() => setRevealed((current) => !current)}
        >
          <span aria-hidden>•••</span>
        </Button>
      </div>
      <div
        role="group"
        aria-label={`Actions for ${label}`}
        aria-hidden={!revealed}
        className="absolute inset-y-0 right-0 flex w-32 items-stretch"
      >
        <Button
          type="button"
          variant="secondary"
          className="h-full flex-1 rounded-none bg-edit text-white hover:bg-edit/90"
          disabled={!revealed}
          tabIndex={revealed ? 0 : -1}
          onClick={() => {
            setRevealed(false);
            onEdit();
          }}
        >
          <PencilIcon aria-hidden />
          <span className="sr-only">Edit {label}</span>
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="h-full flex-1 rounded-none"
          disabled={!revealed}
          tabIndex={revealed ? 0 : -1}
          onClick={() => {
            setRevealed(false);
            onDelete();
          }}
        >
          <Trash2Icon aria-hidden />
          <span className="sr-only">Delete {label}</span>
        </Button>
      </div>
    </div>
  );
}
