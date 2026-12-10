import { ProfileSetupScreen } from "@/features/auth/profile-setup-screen";
import { sessionQueryOptions } from "@/features/auth";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions(context.api));
    if (!session) throw redirect({ to: "/login" });
    const profile = await context.api.profile.get();
    if (profile.onboardingComplete) throw redirect({ to: "/money" });
  },
  component: ProfileSetupScreen,
});
