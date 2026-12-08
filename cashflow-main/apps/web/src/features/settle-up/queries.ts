import { queryKeys, useApi } from "@/shared/api";
import { useQuery } from "@tanstack/react-query";

export function useBalances(ledgerId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.balances(ledgerId),
    queryFn: () => api.ledgers.balances(ledgerId),
  });
}
