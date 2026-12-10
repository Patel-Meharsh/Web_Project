import { useIsDesktop } from "@/shared/lib/use-media-query";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/shared/ui/empty";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRightIcon, ChartPieIcon, WalletIcon } from "lucide-react";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/")({
  component: Home,
});

function Home() {
  const isDesktop = useIsDesktop();
  return (
    <section
      className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5 lg:p-8"
      aria-label="Dashboard"
    >
      <header>
        <h1 className="font-heading text-2xl font-bold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your money overview and category insights are planned for the Dashboard release.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          to="/money"
          className="flex min-h-32 flex-col justify-between rounded-card border bg-card p-5 transition-colors hover:bg-muted"
        >
          <WalletIcon className="size-6 text-primary" aria-hidden />
          <span className="font-semibold">My Money</span>
          <span className="text-sm text-muted-foreground">Open your personal categories</span>
        </Link>
        <Link
          to="/splitshare"
          className="flex min-h-32 flex-col justify-between rounded-card border bg-card p-5 transition-colors hover:bg-muted"
        >
          <ArrowLeftRightIcon className="size-6 text-primary" aria-hidden />
          <span className="font-semibold">Splitshare</span>
          <span className="text-sm text-muted-foreground">Open friends and group ledgers</span>
        </Link>
      </div>
      {!isDesktop && (
        <Empty className="min-h-40">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ChartPieIcon />
            </EmptyMedia>
            <EmptyTitle>Insights are coming soon</EmptyTitle>
            <EmptyDescription>
              Track entries in My Money and shared expenses in Splitshare.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </section>
  );
}
