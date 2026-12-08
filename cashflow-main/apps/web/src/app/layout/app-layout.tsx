import { useSession } from "@/features/auth";
import { ChatList } from "@/features/ledgers";
import { isNativeShell } from "@/shared/bridge";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { buttonVariants } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { ActivityIcon, UserIcon } from "lucide-react";
import { BottomNav } from "./bottom-nav";

const TOP_LEVEL = new Set(["/", "/activity", "/account"]);

const DESKTOP_LINKS = [
  { to: "/activity", label: "Activity", icon: ActivityIcon },
  { to: "/account", label: "Account", icon: UserIcon },
] as const;

function DesktopNav() {
  return DESKTOP_LINKS.map(({ to, label, icon: Icon }) => (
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
  ));
}

export function AppLayout() {
  const session = useSession();
  const isDesktop = useIsDesktop();
  const pathname = useLocation({ select: (location) => location.pathname });

  if (!session) return <Navigate to="/login" />;

  if (isDesktop) {
    return (
      <div className="flex h-full">
        <aside className="flex w-pane shrink-0 flex-col border-r bg-background">
          <ChatList className="flex-1" navigation={<DesktopNav />} />
        </aside>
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
