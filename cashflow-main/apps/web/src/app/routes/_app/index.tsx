import { ChatList } from "@/features/ledgers";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/shared/ui/empty";
import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquareIcon } from "lucide-react";

export const Route = createFileRoute("/_app/")({
  component: Home,
});

function Home() {
  const isDesktop = useIsDesktop();
  if (!isDesktop) return <ChatList className="flex-1" />;
  return (
    <Empty className="flex-1 bg-thread">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MessagesSquareIcon />
        </EmptyMedia>
        <EmptyTitle>Pick a ledger</EmptyTitle>
        <EmptyDescription>Choose a ledger on the left, or press ⌘K to search.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
