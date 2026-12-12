import {
  createEntryInput,
  type CreateEntryInput,
  type UpdateEntryInput,
  type CreateRecurringRuleInput,
  type UpdateRecurringRuleInput,
} from "@cashflow/shared";
import {
  queryKeys,
  useApi,
  type Attachment,
  type EntriesPage,
  type Entry,
  type LedgerDetail,
} from "@/shared/api";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useMutationState,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { toast } from "sonner";

export function useEntries(ledgerId: string) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: queryKeys.entries(ledgerId),
    queryFn: ({ pageParam }) => api.entries.list(ledgerId, { before: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    select: (data) => data.pages.toReversed().flatMap((page) => page.entries.toReversed()),
  });
}

export function useEntryHistory(ledgerId: string, entryId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: ["ledger", ledgerId, "entry", entryId, "history"],
    queryFn: () => api.entries.history(ledgerId, entryId!),
    enabled: Boolean(entryId),
  });
}

type CreateVariables = { input: CreateEntryInput; attachments: Attachment[]; createdBy: string };

const createKey = (ledgerId: string) => ["create-entry", ledgerId] as const;

function replaceEntry(
  data: InfiniteData<EntriesPage> | undefined,
  id: string,
  next: Entry | null,
): InfiniteData<EntriesPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      entries: page.entries.flatMap((e) => (e.id === id ? (next ? [next] : []) : [e])),
    })),
  };
}

export function useCreateEntry(ledgerId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.entries(ledgerId);

  const mutation = useMutation({
    mutationKey: createKey(ledgerId),
    mutationFn: ({ input }: CreateVariables) => api.entries.create(input),
    onMutate: async ({ input, attachments, createdBy }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const data = createEntryInput.parse(input);
      const optimistic: Entry = {
        id: data.idempotencyKey,
        seq: "",
        ledgerId: data.ledgerId,
        kind: data.kind,
        amount: data.amount,
        currency: data.currency,
        occurredAt: data.occurredAt,
        note: data.note ?? null,
        categoryTag: data.categoryTag ?? null,
        createdBy,
        createdAt: new Date().toISOString(),
        recurringRuleId: null,
        recurringLabel: null,
        version: 1,
        shares: data.shares,
        attachments,
      };
      queryClient.setQueryData<InfiniteData<EntriesPage>>(key, (current) => {
        if (!current) return current;
        const [newest, ...rest] = current.pages;
        if (!newest) return current;
        return {
          ...current,
          pages: [{ ...newest, entries: [optimistic, ...newest.entries] }, ...rest],
        };
      });
    },
    onSuccess: (entry, { input }) => {
      for (const alert of entry.budgetAlerts) {
        toast.warning(alert.threshold + "% of category budget reached", {
          description:
            "Spent ₹" +
            (Number(alert.spent) / 100).toLocaleString("en-IN") +
            " of ₹" +
            (Number(alert.budget) / 100).toLocaleString("en-IN"),
        });
      }
      queryClient.setQueryData<InfiniteData<EntriesPage>>(key, (current) =>
        replaceEntry(current, input.idempotencyKey, entry),
      );
    },
    onError: (_error, variables) => {
      queryClient.setQueryData<InfiniteData<EntriesPage>>(key, (current) =>
        replaceEntry(current, variables.input.idempotencyKey, null),
      );
      toast.error("Couldn't add that entry", {
        action: { label: "Retry", onClick: () => mutation.mutate(variables) },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledger(ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.balances(ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.activity });
    },
  });
  return mutation;
}

export function usePendingEntryIds(ledgerId: string) {
  return new Set(
    useMutationState({
      filters: { mutationKey: createKey(ledgerId), status: "pending" },
      select: (m) => (m.state.variables as CreateVariables | undefined)?.input.idempotencyKey,
    }),
  );
}

export function useUploadAttachment(ledgerId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (file: File) => api.attachments.upload(ledgerId, file),
    onError: () => toast.error("Upload failed"),
  });
}

export function useUpdateEntry(ledgerId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.entries(ledgerId);
  return useMutation({
    mutationFn: ({ entryId, input }: { entryId: string; input: UpdateEntryInput }) =>
      api.entries.update(ledgerId, entryId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData<InfiniteData<EntriesPage>>(key, (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                entries: page.entries.map((entry) => (entry.id === updated.id ? updated : entry)),
              })),
            }
          : current,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledger(ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.balances(ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.activity });
      toast.success("Transaction updated");
    },
    onError: () => toast.error("Could not update transaction"),
  });
}

export function useDeleteEntry(ledgerId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.entries(ledgerId);
  return useMutation({
    mutationFn: (entryId: string) => api.entries.delete(ledgerId, entryId),
    onMutate: async (entryId) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<InfiniteData<EntriesPage>>(key);
      queryClient.setQueryData<InfiniteData<EntriesPage>>(key, (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                entries: page.entries.filter((entry) => entry.id !== entryId),
              })),
            }
          : current,
      );
      return { previous };
    },
    onError: (_error, _entryId, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error("Could not delete transaction");
    },
    onSuccess: (_result, entryId) => {
      const ledger = queryClient.getQueryData<LedgerDetail>(queryKeys.ledger(ledgerId));
      if (ledger?.kind === "group" || ledger?.kind === "friend") {
        toast.success(
          "Expense deleted. A ledger admin can restore it for 30 days from Recently deleted or Group info.",
        );
        return;
      }
      toast.success("Transaction deleted", {
        duration: 5000,
        action: {
          label: "Undo",
          onClick: () => {
            void api.entries
              .restore(ledgerId, entryId)
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: key });
                void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
                toast.success("Transaction restored");
              })
              .catch(() => toast.error("Undo period has expired"));
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledger(ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.activity });
    },
  });
}

export function useClearEntries(ledgerId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.entries(ledgerId);
  return useMutation({
    mutationFn: () => api.entries.clear(ledgerId),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<InfiniteData<EntriesPage>>(key);
      queryClient.setQueryData<InfiniteData<EntriesPage>>(key, (current) =>
        current
          ? { ...current, pages: current.pages.map((page) => ({ ...page, entries: [] })) }
          : current,
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error("Could not clear transactions");
    },
    onSuccess: (result) => {
      toast.success(`${result.count} transaction${result.count === 1 ? "" : "s"} cleared`, {
        duration: 5000,
        action: {
          label: "Undo",
          onClick: () => {
            void api.entries
              .restoreClear(ledgerId, result.deletedAt)
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: key });
                void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
                toast.success("Transactions restored");
              })
              .catch(() => toast.error("Undo period has expired"));
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledger(ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.activity });
    },
  });
}

export function useRecurringRules() {
  const api = useApi();
  return useQuery({ queryKey: queryKeys.recurring, queryFn: () => api.recurring.list() });
}

export function useCreateRecurringRule() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRecurringRuleInput) => api.recurring.create(input),
    onSuccess: (rule) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurring });
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries(rule.ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledger(rule.ledgerId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.ledgers });
      toast.success("Recurring transaction created");
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Could not create recurring transaction",
      ),
  });
}

export function useUpdateRecurringRule() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRecurringRuleInput }) =>
      api.recurring.update(id, input),
    onSuccess: (rule) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurring });
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries(rule.ledgerId) });
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Could not update recurring transaction",
      ),
  });
}

export function useDeleteRecurringRule() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.recurring.delete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurring });
      toast.success("Recurring rule deleted. Past transactions are unchanged.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not delete recurring rule"),
  });
}
