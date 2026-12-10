import type { ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/shared/ui/item";

type ListRowProps = {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  amount?: ReactNode;
  time?: string;
  unreadCount?: number;
  className?: string;
};

export function ListRow({
  icon,
  title,
  subtitle,
  amount,
  time,
  unreadCount = 0,
  className,
}: ListRowProps) {
  return (
    <Item
      role="listitem"
      className={cn("min-h-20 rounded-none border-0 border-b border-border px-0 py-3", className)}
    >
      <ItemMedia variant="icon">{icon}</ItemMedia>
      <ItemContent className="min-w-0 gap-1">
        <ItemTitle className="max-w-full text-base font-semibold">{title}</ItemTitle>
        {subtitle && <ItemDescription>{subtitle}</ItemDescription>}
      </ItemContent>
      <ItemActions className="shrink-0 gap-2">
        <span className="flex flex-col items-end gap-1">
          {amount && <span className="text-sm font-medium tabular-nums">{amount}</span>}
          {time && <time className="text-xs text-muted-foreground">{time}</time>}
          {unreadCount > 0 && (
            <span
              aria-label={`${unreadCount} unread`}
              className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </span>
        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
}
