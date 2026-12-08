import { Thread } from "@/features/entries";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/l/$ledgerId/")({
  component: ThreadRoute,
});

function ThreadRoute() {
  const { ledgerId } = Route.useParams();
  return <Thread key={ledgerId} ledgerId={ledgerId} />;
}
