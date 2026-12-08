import { queryKeys, useApi, type ApiClient } from "@/shared/api";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

export const sessionQueryOptions = (api: ApiClient) =>
  queryOptions({
    queryKey: queryKeys.session,
    queryFn: () => api.auth.getSession(),
    staleTime: 5 * 60_000,
  });

export function useSession() {
  const api = useApi();
  return useSuspenseQuery(sessionQueryOptions(api)).data;
}

/** The signed-in user's id. Only valid under the authenticated layout. */
export function useMyId() {
  const session = useSession();
  if (!session) throw new Error("useMyId called without a session");
  return session.user.id;
}

export function useSignOut() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.auth.signOut(),
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.session, null);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== queryKeys.session[0],
      });
    },
  });
}
