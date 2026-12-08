import { BalancesScreen } from "@/features/settle-up";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/l/$ledgerId/balances")({
  component: BalancesRoute,
});

function BalancesRoute() {
  const { ledgerId } = Route.useParams();
  return <BalancesScreen ledgerId={ledgerId} />;
}
