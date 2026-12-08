import type { ReactNode } from "react";
import type { ApiClient } from "./client";
import { ApiContext } from "./context";

export function ApiProvider({ api, children }: { api: ApiClient; children: ReactNode }) {
  return <ApiContext value={api}>{children}</ApiContext>;
}
