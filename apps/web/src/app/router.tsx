import type { ApiClient } from "@/shared/api";
import { BrandedLoader } from "@/shared/ui/branded-loader";
import { ErrorState } from "@/shared/ui/error-state";
import type { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export type RouterContext = { queryClient: QueryClient; api: ApiClient };

export function createAppRouter(context: RouterContext) {
  return createRouter({
    routeTree,
    context,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    defaultPendingMs: 300,
    defaultPendingComponent: BrandedLoader,
    defaultErrorComponent: ({ reset }) => (
      <ErrorState onRetry={reset} />
    ),
    defaultNotFoundComponent: () => (
      <ErrorState
        title="Page not found"
        description="This page may have moved, or you may not have access to it."
      />
    ),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
