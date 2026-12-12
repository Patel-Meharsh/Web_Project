import { ProfileSetupScreen, sessionQueryOptions } from "@/features/auth";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/onboarding")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect:
      typeof search.redirect === "string" &&
      search.redirect.startsWith("/") &&
      !search.redirect.startsWith("//")
        ? search.redirect
        : undefined,
  }),
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions(context.api));
    if (!session) throw redirect({ to: "/login", search: { redirect: search.redirect } });
    const profile = await context.api.profile.get();
    if (profile.onboardingComplete) {
      throw redirect({ to: (search.redirect ?? "/money") as never });
    }
  },
  component: OnboardingRoute,
});

function OnboardingRoute() {
  const { redirect: redirectTo } = Route.useSearch();
  return <ProfileSetupScreen redirectTo={redirectTo} />;
}
