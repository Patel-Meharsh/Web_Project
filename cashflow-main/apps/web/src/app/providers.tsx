import { ApiProvider, type ApiClient } from "@/shared/api";
import { useApplyTheme } from "@/shared/lib/theme";
import { Toaster } from "@/shared/ui/sonner";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

export function Providers({
  api,
  queryClient,
  children,
}: {
  api: ApiClient;
  queryClient: QueryClient;
  children: ReactNode;
}) {
  useApplyTheme();
  return (
    <ApiProvider api={api}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          {children}
          <Toaster
            position="top-center"
            offset={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
          />
        </TooltipProvider>
      </QueryClientProvider>
    </ApiProvider>
  );
}
