import { ChatList } from "@/features/ledgers";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/splitshare")({
  component: SplitshareRoute,
});

function SplitshareRoute() {
  const isDesktop = useIsDesktop();
  return isDesktop ? (
    <Empty className="flex-1 bg-thread">
      <EmptyHeader>
        <EmptyTitle>Choose a conversation</EmptyTitle>
        <EmptyDescription>Select a friend or group from Splitshare to open it.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <ChatList scope="splitshare" className="flex-1" />
  );
}
