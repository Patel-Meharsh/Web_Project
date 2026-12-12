import { useSession } from "@/features/auth";
import { ChatList, useLedgers } from "@/features/ledgers";
import { isNativeShell } from "@/shared/bridge";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { ArrowLeftRightIcon, ChartPieIcon, UserIcon, WalletIcon } from "lucide-react";
import { BottomNav } from "./bottom-nav";

const TOP_LEVEL = new Set(["/", "/money", "/splitshare", "/account"]);

const DESKTOP_LINKS = [
  { to: "/", label: "Dashboard", icon: ChartPieIcon },
  { to: "/money", label: "My Money", icon: WalletIcon },
  { to: "/splitshare", label: "Splitshare", icon: ArrowLeftRightIcon },
  { to: "/account", label: "Account", icon: UserIcon },
] as const;

function DesktopNav({
  activeSection,
  unreadCount,
}: {
  activeSection?: "money" | "splitshare";
  unreadCount: number;
}) {
  const pathname = useLocation({ select: (location) => location.pathname });

  return (
    <nav aria-label="Main" className="flex w-full flex-col gap-1.5 p-3">
      {DESKTOP_LINKS.map(({ to, label, icon: Icon }) => {
        const active =
          to === "/"
            ? pathname === "/"
            : to === "/money" && activeSection === "money"
              ? true
              : to === "/splitshare" && activeSection === "splitshare"
                ? true
                : pathname.startsWith(to);
        return (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === "/" }}
            aria-current={active ? "page" : undefined}
            className="group flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
          >
            <span className="relative grid place-items-center">
              <Icon className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
              {to === "/splitshare" && unreadCount > 0 && (
                <span className="absolute -right-2 -top-2 grid min-h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </span>
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppLayout() {
  const session = useSession();
  const isDesktop = useIsDesktop();
  const pathname = useLocation({ select: (location) => location.pathname });
  const ledgers = useLedgers();
  const unreadCount = (ledgers.data ?? [])
    .filter((ledger) => ledger.kind !== "category")
    .reduce((sum, ledger) => sum + ledger.unreadCount, 0);

  if (!session) return <Navigate to="/login" />;

  if (isDesktop) {
    const showChatList =
      pathname.startsWith("/money") ||
      pathname.startsWith("/splitshare") ||
      pathname.startsWith("/l/");
    const selectedLedgerId = pathname.startsWith("/l/") ? pathname.split("/")[2] : undefined;
    const selectedLedger = ledgers.data?.find((ledger) => ledger.id === selectedLedgerId);
    const scope =
      pathname.startsWith("/splitshare") ||
      selectedLedger?.kind === "friend" ||
      selectedLedger?.kind === "group"
        ? "splitshare"
        : pathname.startsWith("/money") || selectedLedger?.kind === "category"
          ? "money"
          : "all";
    const activeSection = scope === "all" ? undefined : scope;
    return (
      <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
        <aside className="z-20 flex w-52 shrink-0 flex-col border-r bg-background xl:w-56">
          <div className="px-5 pb-3 pt-6">
            <span className="text-lg font-bold tracking-tight">Cashflow</span>
            <p className="mt-1 text-xs text-muted-foreground">Your money, in focus</p>
          </div>
          <DesktopNav activeSection={activeSection} unreadCount={unreadCount} />
        </aside>
        {showChatList && (
          <aside className="flex w-[clamp(18rem,28vw,23rem)] min-w-0 shrink-0 flex-col border-r bg-background">
            <ChatList key={scope} scope={scope} className="min-h-0 flex-1" />
          </aside>
        )}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
      {TOP_LEVEL.has(pathname) && !isNativeShell() && <BottomNav />}
    </div>
  );
}
