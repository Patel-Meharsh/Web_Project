import { ActivityScreen } from "@/features/activity";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/activity")({
  component: ActivityScreen,
});
