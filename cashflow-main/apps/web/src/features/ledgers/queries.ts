import type { CreateLedgerInput } from "@cashflow/shared";
import { queryKeys, useApi, type ApiClient, type LedgerListItem } from "@/shared/api";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const ledgersQueryOptions = (api: ApiClient) =>
  queryOptions({
    queryKey: queryKeys.ledgers,
    queryFn: () => api.ledgers.list(),
  });

export function useLedgers() {
  const api = useApi();
  return useQuery(ledgersQueryOptions(api));
}

export function useLedger(ledgerId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.ledger(ledgerId),
    queryFn: () => api.ledgers.get(ledgerId),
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

export function useMarkRead() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ledgerId: string) => api.ledgers.markRead(ledgerId),
    onMutate: (ledgerId) => {
      queryClient.setQueryData<LedgerListItem[]>(queryKeys.ledgers, (ledgers) =>
        ledgers?.map((ledger) => (ledger.id === ledgerId ? { ...ledger, unreadCount: 0 } : ledger)),
      );
    },
  });
}
