import { useSession } from "@/features/auth";
import { ChatList } from "@/features/ledgers";
import { isNativeShell } from "@/shared/bridge";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { buttonVariants } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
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

function DesktopNav() {
  return (
    <nav aria-label="Main" className="flex flex-col items-center gap-2 p-2">
      {DESKTOP_LINKS.map(({ to, label, icon: Icon }) => (
        <Tooltip key={to}>
          <TooltipTrigger
            render={
              <Link
                to={to}
                aria-label={label}
                className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
              />
            }
          >
            <Icon />
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const session = useSession();
  const isDesktop = useIsDesktop();
  const pathname = useLocation({ select: (location) => location.pathname });

  if (!session) return <Navigate to="/login" />;

  if (isDesktop) {
    const showChatList =
      pathname.startsWith("/money") ||
      pathname.startsWith("/splitshare") ||
      pathname.startsWith("/l/");
    const scope = pathname.startsWith("/splitshare")
      ? "splitshare"
      : pathname.startsWith("/money")
        ? "money"
        : "all";
    return (
      <div className="flex h-full">
        <aside className="flex w-16 shrink-0 flex-col items-center border-r bg-background">
          <DesktopNav />
        </aside>
        {showChatList && (
          <aside className="flex w-pane shrink-0 flex-col border-r bg-background">
            <ChatList key={scope} scope={scope} className="flex-1" />
          </aside>
        )}
        <main className="flex min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      {TOP_LEVEL.has(pathname) && !isNativeShell() && <BottomNav />}
    </div>
  );
}
