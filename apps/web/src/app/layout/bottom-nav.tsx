import { QuickTransactionDialog } from "./quick-transaction-dialog";
import { useLedgers } from "@/features/ledgers";
import { QuickTransactionDialog } from "./quick-transaction-dialog";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowLeftRightIcon, ChartPieIcon, PlusIcon, UserIcon, WalletIcon } from "lucide-react";
import { useState } from "react";

const TABS = [
  { to: "/", label: "Dashboard", icon: ChartPieIcon },
  { to: "/money", label: "My Money", icon: WalletIcon },
  { to: "/splitshare", label: "Splitshare", icon: ArrowLeftRightIcon },
  { to: "/account", label: "Account", icon: UserIcon },
] as const;

function Tab({
  tab: { to, label, icon: Icon },
  unreadCount = 0,
}: {
  tab: (typeof TABS)[number];
  unreadCount?: number;
}) {
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <Link
      to={to}
      aria-label={unreadCount > 0 ? `${label}, ${unreadCount} unread` : label}
      aria-current={pathname === to ? "page" : undefined}
      className="flex h-16 flex-1 items-center justify-center text-foreground transition duration-150 ease-out select-none active:scale-95 aria-[current=page]:text-primary"
    >
      <span className="relative grid place-items-center">
        <Icon className="size-7" strokeWidth={1.5} aria-hidden />
        {unreadCount > 0 && (
          <span className="absolute -top-2 -right-3 grid min-h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </span>
    </Link>
  );
}

export function BottomNav() {
  const [newOpen, setNewOpen] = useState(false);
  const ledgers = useLedgers();
  const unreadCount = (ledgers.data ?? [])
    .filter((ledger) => ledger.kind !== "category")
    .reduce((sum, ledger) => sum + ledger.unreadCount, 0);
  return (
    <nav
      aria-label="Main"
      className="relative border-t border-foreground/10 bg-linear-to-b from-surface/90 to-background/95 pb-safe backdrop-blur-md"
    >
      <div className="flex items-center">
        <Tab tab={TABS[0]} />
        <Tab tab={TABS[1]} />
        <div className="flex w-20 shrink-0 justify-center">
          <button
            type="button"
            aria-label="New"
            onClick={() => setNewOpen(true)}
            className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform duration-150 ease-out active:scale-95"
          >
            <PlusIcon className="size-8" strokeWidth={1.75} />
          </button>
        </div>
        <Tab tab={TABS[2]} unreadCount={unreadCount} />
        <Tab tab={TABS[3]} />
      </div>
      <QuickTransactionDialog open={newOpen} onOpenChange={setNewOpen} />
    </nav>
  );
}
