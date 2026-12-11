import { AccountScreen } from "@/features/account";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/_app/account")({
  validateSearch: z.object({ ruleId: z.string().uuid().optional() }),
  component: AccountRoute,
});

function AccountRoute() {
  const { ruleId } = Route.useSearch();
  return <AccountScreen targetRuleId={ruleId} />;
}
