import { AppLayout } from "@/app/layout/app-layout";
import { sessionQueryOptions } from "@/features/auth";
import { ledgersQueryOptions } from "@/features/ledgers";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions(context.api));
    if (!session) throw redirect({ to: "/login", search: { redirect: location.href } });
    const profile = await context.api.profile.get();
    if (!profile.onboardingComplete) {
      throw redirect({ to: "/onboarding", search: { redirect: location.href } });
    }
  },
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(ledgersQueryOptions(context.api));
  },
  component: AppLayout,
});
