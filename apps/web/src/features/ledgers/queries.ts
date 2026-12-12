import type { CreateLedgerInput, UpdateCategoryInput } from "@cashflow/shared";
import {
  queryKeys,
  useApi,
  type ApiClient,
  type CategoryPeriod,
  type LedgerListItem,
} from "@/shared/api";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateGroupInput } from "@cashflow/shared";

export const ledgersQueryOptions = (
  api: ApiClient,
  period: CategoryPeriod = "this-month",
  range?: { from?: string; to?: string },
) =>
  queryOptions({
    queryKey: [...queryKeys.ledgers, period, range?.from, range?.to],
    queryFn: () => api.ledgers.list(period, range),
  });

export function useLedgers(
  period: CategoryPeriod = "this-month",
  range?: { from?: string; to?: string },
) {
  const api = useApi();
  return useQuery(ledgersQueryOptions(api, period, range));
}

export function useLedger(ledgerId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.ledger(ledgerId),
    queryFn: () => api.ledgers.get(ledgerId),
    enabled: Boolean(ledgerId),
  });
}

export function useCreateLedger() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLedgerInput) => api.ledgers.create(input),
    onSuccess: (ledger) => {
      queryClient.setQueryData(queryKeys.ledger(ledger.id), ledger);
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
    },
  });
}

export function useUpdateCategory() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) =>
      api.ledgers.updateCategory(id, input),
    onSuccess: (ledger) => {
      queryClient.setQueryData(queryKeys.ledger(ledger.id), ledger);
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
    },
  });
}

export function useUpdateGroup() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateGroupInput }) =>
      api.ledgers.updateGroup(id, input),
    onSuccess: (ledger) => {
      queryClient.setQueryData(queryKeys.ledger(ledger.id), ledger);
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
    },
  });
}

export function useArchiveCategory() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.ledgers.archiveCategory(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
    },
  });
}

export function useRestoreCategory() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.ledgers.restoreCategory(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers }),
  });
}

export function useMarkRead() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ledgerId: string) => api.ledgers.markRead(ledgerId),
    onMutate: (ledgerId) => {
      queryClient.setQueriesData<LedgerListItem[]>({ queryKey: queryKeys.ledgers }, (ledgers) =>
        ledgers?.map((ledger) => (ledger.id === ledgerId ? { ...ledger, unreadCount: 0 } : ledger)),
      );
    },
  });
}
