export {
  ApiError,
  type ApiClient,
  type LedgerBalances,
  type PageQuery,
  type CategoryPeriod,
} from "./client";
export { useApi } from "./context";
export { ApiProvider } from "./provider";
export { queryKeys } from "./keys";
export type { Session } from "./session";
export type {
  ActivityItem,
  ActivityPage,
  Attachment,
  EntriesPage,
  Entry,
  LastEntryPreview,
  LedgerDetail,
  LedgerListItem,
  Member,
  MemberBalance,
  Transfer,
} from "@cashflow/shared";

export async function createApi() {
  if (import.meta.env.VITE_API_MOCK === "1") {
    const { createMockApi } = await import("./mock");
    return createMockApi();
  }
  const { createHttpApi } = await import("./http");
  return createHttpApi();
}
