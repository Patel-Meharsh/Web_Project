import { ChatList } from "@/features/ledgers";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/money")({
  component: MoneyRoute,
});

function MoneyRoute() {
  const isDesktop = useIsDesktop();
  return isDesktop ? (
    <Empty className="flex-1 bg-thread">
      <EmptyHeader>
        <EmptyTitle>Choose a category</EmptyTitle>
        <EmptyDescription>
          Select a category from My Money to open its transactions.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <ChatList scope="money" className="flex-1" />
  );
}
