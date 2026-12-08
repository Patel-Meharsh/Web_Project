import { LoginScreen, sessionQueryOptions } from "@/features/auth";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({ redirect: z.string().startsWith("/").optional() }),
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions(context.api));
    if (session) throw redirect({ to: "/" });
  },
  component: LoginRoute,
});

function LoginRoute() {
  const navigate = useNavigate();
  const { redirect: target } = Route.useSearch();
  return <LoginScreen onSignedIn={() => void navigate({ to: target ?? "/" })} />;
}
