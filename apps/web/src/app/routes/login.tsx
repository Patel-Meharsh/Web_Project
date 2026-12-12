import { LoginScreen, sessionQueryOptions } from "@/features/auth";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    redirect: z
      .string()
      .refine((value) => value.startsWith("/") && !value.startsWith("//"))
      .optional(),
  }),
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions(context.api));
    if (session) {
      const profile = await context.api.profile.get();
      if (profile.onboardingComplete) {
        throw redirect({ to: (search.redirect ?? "/") as never });
      }
      throw redirect({ to: "/onboarding", search: { redirect: search.redirect } });
    }
  },
  component: LoginRoute,
});

function LoginRoute() {
  const navigate = useNavigate();
  const { redirect: target } = Route.useSearch();
  return <LoginScreen onSignedIn={() => void navigate({ to: target ?? "/" })} />;
}
