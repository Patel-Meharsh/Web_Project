import { useMyId } from "@/features/auth";
import {
  balanceTone,
  FindPeopleDialog,
  GroupInfoDialog,
  LedgerAvatar,
  useLedger,
  useMarkRead,
} from "@/features/ledgers";
import { NewLedgerDialog, useArchiveCategory, useRestoreCategory } from "@/features/ledgers";
import { AddExpenseDrawer } from "@/features/splits";
import { ApiError, useApi, type Attachment, type Entry, type LedgerDetail } from "@/shared/api";
import { canShare, haptic, share } from "@/shared/bridge";
import { formatDateDivider } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { Money } from "@/shared/ui/money";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import { ErrorState } from "@/shared/ui/error-state";
import { Marker, MarkerContent } from "@/shared/ui/marker";
import { Skeleton } from "@/shared/ui/skeleton";
import { Spinner } from "@/shared/ui/spinner";
import { money, type CreateEntryInput } from "@cashflow/shared";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Share2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
  SearchIcon,
  UserPlusIcon,
  XIcon,
  InfoIcon,
  HistoryIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import { Composer } from "./composer";
import { EntryBubble } from "./entry-bubble";
import {
  useCreateEntry,
  useEntries,
  useEntryHistory,
  usePendingEntryIds,
  useUpdateEntry,
  useUploadAttachment,
  useDeleteEntry,
  useClearEntries,
} from "./queries";
import { buildThreadRows } from "./thread-rows";
import { toast } from "sonner";

const FIRST_INDEX = 1_000_000;

const toDateTimeLocal = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function BalanceStrip({ ledger }: { ledger: LedgerDetail }) {
  const amount = ledger.myBalance;
  const category = ledger.kind === "category";
  const absoluteAmount = amount < 0n ? -amount : amount;
  const label = category
    ? ledger.categoryType === "inflow"
      ? "Total received"
      : ledger.categoryType === "savings"
        ? "Total saved"
        : "Spent"
    : amount > 0n
      ? "You're owed"
      : amount < 0n
        ? "You owe"
        : "Settled up";
  const budgetRatio =
    ledger.monthlyBudgetMinor && ledger.monthlyBudgetMinor > 0n
      ? Number(absoluteAmount) / Number(ledger.monthlyBudgetMinor)
      : 0;
  const categoryTone =
    ledger.categoryType === "outflow" && ledger.monthlyBudgetMinor
      ? budgetRatio >= 1
        ? "text-destructive"
        : budgetRatio >= 0.8
          ? "text-amber-500"
          : "text-foreground"
      : "text-foreground";
  const content = (
    <>
      <span className="flex flex-col gap-0.5">
        <span className="text-2xs">{label}</span>
        <Money
          amount={category ? absoluteAmount : amount}
          currency={ledger.currency}
          signed={!category}
          className={cn("text-xl font-bold", category ? categoryTone : balanceTone(amount))}
        />
        {category && ledger.categoryType === "outflow" && ledger.monthlyBudgetMinor && (
          <span className="text-2xs text-muted-foreground">
            Budget ₹{(Number(ledger.monthlyBudgetMinor) / 100).toLocaleString("en-IN")}
            {budgetRatio >= 1 ? " · Over budget" : budgetRatio >= 0.8 ? " · 80% reached" : ""}
          </span>
        )}
      </span>
      {!category && <ChevronRightIcon className="size-5" aria-hidden />}
    </>
  );
  if (category && ledger.categoryType === "outflow") {
    const budget = ledger.monthlyBudgetMinor ?? 0n;
    const remaining = budget - absoluteAmount;
    return (
      <div className="grid grid-cols-3 divide-x divide-border/70 border-t bg-surface px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-col gap-1 pr-3">
          <span className="text-2xs text-muted-foreground">Budget</span>
          {budget > 0n ? (
            <Money
              amount={budget}
              currency={ledger.currency}
              className="truncate text-base font-semibold"
            />
          ) : (
            <span className="text-sm text-muted-foreground">Not set</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1 px-3">
          <span className="text-2xs text-muted-foreground">Spent</span>
          <Money
            amount={absoluteAmount}
            currency={ledger.currency}
            className="truncate text-base font-semibold text-amber-500"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1 pl-3">
          <span className="text-2xs text-muted-foreground">Balance</span>
          {budget > 0n ? (
            <Money
              amount={remaining}
              currency={ledger.currency}
              className={cn(
                "truncate text-base font-semibold",
                remaining < 0n ? "text-destructive" : "text-foreground",
              )}
            />
          ) : (
            <span className="text-sm text-muted-foreground">—</span>
          )}
        </div>
      </div>
    );
  }
  if (ledger.kind === "group") {
    return (
      <Link
        to="/l/$ledgerId/balances"
        params={{ ledgerId: ledger.id }}
        aria-label="Group summary and balances"
        className="grid grid-cols-3 divide-x divide-border/70 border-t bg-surface px-4 py-3 transition-colors active:bg-surface-raised sm:px-5"
      >
        <div className="flex min-w-0 flex-col gap-1 pr-3">
          <span className="text-2xs text-muted-foreground">Budget</span>
          {ledger.monthlyBudgetMinor ? (
            <Money
              amount={ledger.monthlyBudgetMinor}
              currency={ledger.currency}
              className="truncate text-sm font-semibold"
            />
          ) : (
            <span className="text-sm text-muted-foreground">Not set</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1 px-3">
          <span className="text-2xs text-muted-foreground">Spent</span>
          <Money
            amount={ledger.budgetSpentMinor}
            currency={ledger.currency}
            className="truncate text-sm font-semibold text-amber-500"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1 pl-3">
          <span className="text-2xs text-muted-foreground">Your balance</span>
          <Money
            amount={ledger.myBalance}
            currency={ledger.currency}
            signed
            className={cn("truncate text-sm font-semibold", balanceTone(ledger.myBalance))}
          />
        </div>
      </Link>
    );
  }
  const className = "flex items-center justify-between border-t bg-surface px-5 py-3";
  return category ? (
    <div className={className}>{content}</div>
  ) : (
    <Link
      to="/l/$ledgerId/balances"
      params={{ ledgerId: ledger.id }}
      aria-label="Balances and settle up"
      className={cn(className, "transition-colors active:bg-surface-raised")}
    >
      {content}
    </Link>
  );
}

function ThreadHeader({
  ledger,
  myId,
  onEditCategory,
  onDeleteCategory,
  onClearTransactions,
  onClearConversation,
  onRemoveFriend,
  onSearch,
}: {
  ledger: LedgerDetail;
  myId: string;
  onEditCategory: () => void;
  onDeleteCategory: () => void;
  onClearTransactions: () => void;
  onClearConversation: () => void;
  onRemoveFriend: () => void;
  onSearch: () => void;
}) {
  const isDesktop = useIsDesktop();
  const api = useApi();
  const navigate = useNavigate();
  const isGroupAdmin = ledger.members.find((member) => member.id === myId)?.role === "owner";
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const queryClient = useQueryClient();
  const deletedShared = useQuery({
    queryKey: ["ledger", ledger.id, "deleted-expenses"],
    queryFn: () => api.entries.deleted(ledger.id),
    enabled: deletedOpen && ledger.kind === "friend" && isGroupAdmin,
  });
  const invitee = ledger.members.find((member) => member.id !== myId);
  // A friend conversation is always named from the signed-in member's perspective.
  // Derive it from the membership list instead of trusting the ledger's stored name.
  const displayName = ledger.kind === "friend" ? (invitee?.name ?? ledger.name) : ledger.name;
  const inviteInput =
    ledger.kind === "friend" &&
    invitee &&
    (invitee.isPlaceholder || invitee.invitePending) &&
    invitee.phone
      ? { phone: invitee.phone, name: invitee.name }
      : {};
  const deliverInvite = async (url: string) => {
    const message = `Join "${ledger.name}" on Cashflow`;
    if (canShare()) {
      try {
        await share({ text: message, url });
        toast.success("Invite shared");
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          toast.info(
            "The member is saved as pending. You can share an invite later from this chat.",
          );
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(`${message}\n${url}`);
      toast.success("Invite link copied");
    } catch {
      toast.error(
        "The member is saved as pending, but the invite link could not be copied. Try sharing again.",
      );
    }
  };
  const createAndShareInvite = async (input: { phone?: string; name?: string } = {}) => {
    try {
      const invite = await api.invites.create(ledger.id, input);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ledger", ledger.id] }),
        queryClient.invalidateQueries({ queryKey: ["ledgers"] }),
      ]);
      await deliverInvite(invite.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create or share an invite");
    }
  };
  const subtitle =
    ledger.kind === "category"
      ? "Personal category"
      : ledger.kind === "friend"
        ? "Friend"
        : ledger.members
            .filter((member) => member.id !== myId)
            .map((member) => member.name.split(" ")[0])
            .join(", ");
  return (
    <header className="min-w-0 bg-surface pt-safe">
      <div className="flex items-center gap-2 px-2 py-2 lg:px-4">
        {!isDesktop && (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Back to ledgers"
            nativeButton={false}
            render={<Link to={ledger.kind === "category" ? "/money" : "/splitshare"} />}
          >
            <ChevronLeftIcon className="size-6" />
          </Button>
        )}
        <LedgerAvatar ledger={ledger} className="size-11 text-xl" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-xl font-bold" title={displayName}>
            {displayName}
          </h1>
          {ledger.kind !== "category" && (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Search messages"
            onClick={onSearch}
            className="shrink-0 rounded-full transition-colors hover:bg-primary/15 hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary active:bg-primary/20"
          >
            <SearchIcon className="size-5" />
          </Button>
        }
        {ledger.kind === "category" && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Category options"
                  className="shrink-0 rounded-full transition-colors hover:!bg-primary/20 hover:!text-primary focus-visible:!bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary/60 aria-expanded:!bg-primary/20 aria-expanded:!text-primary active:!bg-primary/30"
                >
                  <MoreHorizontalIcon className="size-5" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-max min-w-[196px] rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
            >
              <DropdownMenuItem
                onClick={onEditCategory}
                className="flex min-h-10 w-full flex-nowrap items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm leading-none text-white transition-colors hover:bg-white/15 focus:bg-white/15 data-[highlighted]:bg-white/15"
              >
                <PencilIcon className="size-4 shrink-0" />
                <span className="whitespace-nowrap">Edit category</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onClearTransactions}
                className="flex min-h-10 w-full flex-nowrap items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm leading-none text-white transition-colors hover:bg-white/15 focus:bg-white/15 data-[highlighted]:bg-white/15"
              >
                <Trash2Icon className="size-4 shrink-0" />
                <span className="whitespace-nowrap">Clear transactions</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onDeleteCategory}
                className="flex min-h-10 w-full flex-nowrap items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm leading-none text-destructive transition-colors hover:bg-destructive/15 focus:bg-destructive/15 data-[highlighted]:bg-destructive/15"
              >
                <Trash2Icon className="size-4 shrink-0" />
                <span className="whitespace-nowrap">Delete category</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {ledger.kind === "group" && (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Group info"
            onClick={() => setGroupInfoOpen(true)}
            className="shrink-0 rounded-full transition-colors hover:bg-primary/15 hover:text-primary"
          >
            <InfoIcon className="size-5" />
          </Button>
        )}
        {(ledger.kind === "group" || ledger.kind === "friend") && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Conversation options"
                  className="shrink-0 rounded-full transition-colors hover:bg-primary/15 hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary aria-expanded:bg-primary/15 aria-expanded:text-primary"
                >
                  <MoreHorizontalIcon className="size-5" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-max min-w-[208px] rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-menu"
            >
              {ledger.kind === "group" && (
                <DropdownMenuItem
                  onClick={() =>
                    void navigate({ to: "/l/$ledgerId/balances", params: { ledgerId: ledger.id } })
                  }
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
                >
                  <span className="size-4" /> Summary
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={onSearch}
                className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
              >
                <SearchIcon className="size-4 shrink-0" /> Search
              </DropdownMenuItem>
              {ledger.kind === "friend" && isGroupAdmin && (
                <DropdownMenuItem
                  onClick={() => setDeletedOpen(true)}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
                >
                  <HistoryIcon className="size-4 shrink-0" /> Recently deleted
                </DropdownMenuItem>
              )}
              {ledger.kind === "group" && (
                <DropdownMenuItem
                  onClick={() => setGroupInfoOpen(true)}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
                >
                  <InfoIcon className="size-4 shrink-0" /> Group info
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => void createAndShareInvite(inviteInput)}
                className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
              >
                <Share2Icon className="size-4 shrink-0" />
                Share invite
              </DropdownMenuItem>
              {ledger.kind === "group" && isGroupAdmin && (
                <DropdownMenuItem
                  onClick={() => setAddMemberOpen(true)}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
                >
                  <UserPlusIcon className="size-4 shrink-0" />
                  Add member
                </DropdownMenuItem>
              )}
              {ledger.kind === "friend" && (
                <>
                  <div className="my-1 h-px bg-border/80" />
                  <DropdownMenuItem
                    onClick={onClearConversation}
                    className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
                  >
                    <Trash2Icon className="size-4 shrink-0" />
                    Clear conversation
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-destructive focus:text-destructive"
                    onClick={onRemoveFriend}
                  >
                    <Trash2Icon className="size-4 shrink-0" />
                    Remove friend
                  </DropdownMenuItem>
                </>
              )}
              <div className="my-1 h-px bg-border/80" />
              <DropdownMenuItem
                onClick={() => {
                  void api.invites
                    .revoke(ledger.id)
                    .then(() => toast.success("Your invite links were revoked"))
                    .catch(() => toast.error("Could not revoke invite links"));
                }}
                className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm"
              >
                <XIcon className="size-4 shrink-0" />
                Revoke invite links
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <BalanceStrip ledger={ledger} />
      {ledger.kind === "friend" && ledger.sharedGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 bg-surface px-4 py-2 sm:px-5">
          <span className="text-xs font-medium text-muted-foreground">
            Group expenses with this friend
          </span>
          {ledger.sharedGroups.map((group) => (
            <span
              key={group.id}
              className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs"
            >
              <span>{group.name}</span>
              <Money amount={group.amount} currency={ledger.currency} className="font-semibold" />
            </span>
          ))}
        </div>
      )}
      <FindPeopleDialog
        open={addMemberOpen}
        onOpenChange={setAddMemberOpen}
        groupId={ledger.id}
        groupName={ledger.name}
      />
      {ledger.kind === "friend" && (
        <Dialog open={deletedOpen} onOpenChange={setDeletedOpen}>
          <DialogContent className="max-h-[80vh] overflow-y-auto rounded-2xl sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Recently deleted expenses</DialogTitle>
              <DialogDescription>Shared expenses can be restored for 30 days.</DialogDescription>
            </DialogHeader>
            {deletedShared.isPending ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : deletedShared.data?.length ? (
              deletedShared.data.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center gap-3 rounded-xl border border-border/70 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{entry.note || "Shared expense"}</p>
                    <p className="text-xs text-muted-foreground">
                      {entry.deletedAt ? new Date(entry.deletedAt).toLocaleDateString("en-IN") : ""}
                    </p>
                  </div>
                  <Money amount={entry.amount} currency={entry.currency} />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await api.entries.restore(ledger.id, entry.id);
                        await Promise.all([
                          queryClient.invalidateQueries({ queryKey: ["entries", ledger.id] }),
                          queryClient.invalidateQueries({ queryKey: ["ledgers"] }),
                          deletedShared.refetch(),
                        ]);
                        toast.success("Expense restored");
                      } catch (error) {
                        toast.error(
                          error instanceof Error ? error.message : "Could not restore expense",
                        );
                      }
                    }}
                  >
                    Restore
                  </Button>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No recently deleted expenses.</p>
            )}
          </DialogContent>
        </Dialog>
      )}
      {ledger.kind === "group" && (
        <GroupInfoDialog
          key={groupInfoOpen ? ledger.id + "-open" : ledger.id + "-closed"}
          open={groupInfoOpen}
          onOpenChange={setGroupInfoOpen}
          ledger={ledger}
          onAddMembers={() => {
            setGroupInfoOpen(false);
            setAddMemberOpen(true);
          }}
        />
      )}
    </header>
  );
}

function ThreadSkeleton() {
  return (
    <div className="flex flex-1 flex-col justify-end gap-3 bg-thread p-4" aria-busy>
      {[48, 64, 40, 56, 52].map((w, i) => (
        <Skeleton
          key={i}
          className={i % 2 ? "h-14 self-end rounded-bubble" : "h-14 rounded-bubble"}
          style={{ width: `${w}%` }}
        />
      ))}
    </div>
  );
}

export function Thread({ ledgerId }: { ledgerId: string }) {
  const myId = useMyId();
  const api = useApi();
  const queryClient = useQueryClient();
  const ledger = useLedger(ledgerId);
  const entries = useEntries(ledgerId);
  const createEntry = useCreateEntry(ledgerId);
  const updateEntry = useUpdateEntry(ledgerId);
  const deleteEntry = useDeleteEntry(ledgerId);
  const clearEntries = useClearEntries(ledgerId);
  const archiveCategory = useArchiveCategory();
  const restoreCategory = useRestoreCategory();
  const navigate = useNavigate();
  const pending = usePendingEntryIds(ledgerId);
  const upload = useUploadAttachment(ledgerId);
  const markRead = useMarkRead();
  const virtuoso = useRef<VirtuosoHandle>(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [categoryEditOpen, setCategoryEditOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [editingExpense, setEditingExpense] = useState<Entry | null>(null);
  const [detailEntry, setDetailEntry] = useState<Entry | null>(null);
  const [historyEntry, setHistoryEntry] = useState<Entry | null>(null);
  const history = useEntryHistory(ledgerId, historyEntry?.id ?? null);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editOccurredAt, setEditOccurredAt] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const { mutate: markReadMutate } = markRead;
  useEffect(() => {
    markReadMutate(ledgerId);
  }, [ledgerId, markReadMutate]);

  const rows = useMemo(() => {
    const all = entries.data ?? [];
    if (!searchQuery.trim()) return buildThreadRows(all);
    const query = searchQuery.trim().toLocaleLowerCase();
    const filtered = all.filter((entry) => {
      const noteMatch = (entry.note ?? "").toLocaleLowerCase().includes(query);
      const amountMatch =
        entry.amount > 0n &&
        (money
          .toNumber(entry.amount, ledger.data?.currency ?? "INR")
          .toLocaleString("en-IN")
          .includes(query) ||
          money
            .toNumber(entry.amount, ledger.data?.currency ?? "INR")
            .toString()
            .includes(query));
      return noteMatch || amountMatch;
    });
    return buildThreadRows(filtered);
  }, [entries.data, searchQuery, ledger.data?.currency]);

  const send = (input: CreateEntryInput, attachments: Attachment[]) => {
    haptic("light");
    createEntry.mutate({ input, attachments, createdBy: myId });
    requestAnimationFrame(() =>
      virtuoso.current?.scrollToIndex({ index: "LAST", behavior: "smooth" }),
    );
  };

  if (ledger.isError) {
    const notFound = ledger.error instanceof ApiError && ledger.error.status === 404;
    return (
      <ErrorState
        title={notFound ? "Ledger not found" : "Couldn't load this ledger"}
        description={
          notFound
            ? "It may have been deleted, or you're not a member."
            : "Check your connection and try again."
        }
        onRetry={notFound ? undefined : () => void ledger.refetch()}
      />
    );
  }

  if (!ledger.data) return <ThreadSkeleton />;

  const layout = ledger.data.kind === "category" ? "transactions" : "chat";

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={ledger.data.name}>
      <ThreadHeader
        ledger={ledger.data}
        myId={myId}
        onSearch={async () => {
          if (!searchOpen) {
            let page = entries;
            while (page.hasNextPage && !page.isFetchingNextPage) {
              page = await page.fetchNextPage();
              if (page.isFetchNextPageError) break;
            }
          }
          setSearchOpen((open) => !open);
          setSearchQuery("");
        }}
        onClearConversation={async () => {
          if (
            !window.confirm(
              "Clear your conversation? This only hides messages for you. Shared expenses and balances remain unchanged.",
            )
          )
            return;
          try {
            await api.entries.clearChat(ledgerId);
            await Promise.all([entries.refetch(), ledger.refetch()]);
            await queryClient.invalidateQueries({ queryKey: ["ledgers"] });
            toast.success("Conversation cleared for you");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not clear conversation");
          }
        }}
        onRemoveFriend={async () => {
          if (
            !window.confirm(
              "Remove this friend? Your shared history and balances are preserved for the other member. You can start a new friend chat later.",
            )
          )
            return;
          try {
            await api.ledgers.removeFriend(ledgerId);
            await queryClient.invalidateQueries({ queryKey: ["ledgers"] });
            toast.success("Friend removed. Shared history was preserved.");
            void navigate({ to: "/splitshare" });
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not remove friend");
          }
        }}
        onClearTransactions={async () => {
          let page = entries;
          while (page.hasNextPage && !page.isFetchingNextPage) {
            page = await page.fetchNextPage();
            if (page.isFetchNextPageError) {
              toast.error("Could not load all transactions");
              return;
            }
          }
          const count = page.data?.length ?? 0;
          if (!count) {
            toast.info("There are no transactions to clear");
            return;
          }
          if (
            !window.confirm(
              `Clear all ${count} transactions in ${ledger.data?.name}? You can undo for 5 seconds.`,
            )
          )
            return;
          clearEntries.mutate();
        }}
        onEditCategory={() => setCategoryEditOpen(true)}
        onDeleteCategory={async () => {
          if (
            !window.confirm(
              "Delete this category? Transactions will be kept. You can undo for 5 seconds.",
            )
          )
            return;
          try {
            const result = await archiveCategory.mutateAsync(ledgerId);
            toast.success(result.name + " deleted · " + result.entryCount + " transactions kept", {
              duration: 5000,
              action: {
                label: "Undo",
                onClick: () => {
                  void restoreCategory.mutateAsync(ledgerId);
                },
              },
            });
            void navigate({ to: "/" });
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not delete category");
          }
        }}
      />
      {searchOpen && (
        <div className="flex items-center gap-2 border-b border-border/70 bg-surface px-4 py-2">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search notes or amounts…"
            aria-label="Search transactions"
            className="h-9 min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0"
          />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close search"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
          >
            <XIcon className="size-4" />
          </Button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col bg-thread">
        {entries.isPending ? (
          <ThreadSkeleton />
        ) : entries.isError ? (
          <ErrorState
            title="Couldn't load messages"
            description="Your ledger is safe. Check your connection and try again."
            onRetry={() => void entries.refetch()}
          />
        ) : rows.length === 0 ? (
          <Empty className="flex-1">
            <EmptyHeader>
              <EmptyTitle>{searchQuery.trim() ? "No results" : "No entries yet"}</EmptyTitle>
              <EmptyDescription>
                {ledger.data.kind === "category"
                  ? searchQuery.trim()
                    ? "Try another note or amount."
                    : "Add money in or out below."
                  : "Add an expense to start splitting."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Virtuoso
            ref={virtuoso}
            className="flex-1 overscroll-contain"
            data={rows}
            firstItemIndex={FIRST_INDEX - rows.length}
            initialTopMostItemIndex={{ index: "LAST", align: "end" }}
            alignToBottom
            followOutput={(atBottom) => (atBottom ? "smooth" : false)}
            atBottomStateChange={(atBottom) => setShowJumpToLatest(!atBottom)}
            increaseViewportBy={{ top: 600, bottom: 200 }}
            startReached={() => {
              if (entries.hasNextPage && !entries.isFetchingNextPage) void entries.fetchNextPage();
            }}
            computeItemKey={(_, row) => row.id}
            components={{
              Header: () =>
                entries.isFetchingNextPage ? (
                  <div className="flex justify-center py-3">
                    <Spinner />
                  </div>
                ) : (
                  <div className="h-3" />
                ),
              Footer: () => <div className="h-3" />,
            }}
            itemContent={(_, row) =>
              row.type === "date" ? (
                <Marker className="justify-center px-4 pt-4 pb-1">
                  <MarkerContent className="rounded-lg bg-background/90 px-3 py-1 text-xs font-medium shadow-xs">
                    {formatDateDivider(row.date)}
                  </MarkerContent>
                </Marker>
              ) : (
                <EntryBubble
                  entry={row.entry}
                  myId={myId}
                  members={ledger.data.members}
                  layout={layout}
                  firstOfRun={row.firstOfRun}
                  pending={pending.has(row.entry.id)}
                  onEdit={
                    (row.entry.kind === "expense" &&
                      (row.entry.createdBy === myId ||
                        ledger.data.members.some(
                          (member) => member.id === myId && member.role === "owner",
                        ))) ||
                    (layout === "transactions" && row.entry.createdBy === myId)
                      ? (entry) => {
                          if (entry.kind === "expense" && ledger.data.kind !== "category") {
                            setEditingExpense(entry);
                            setExpenseOpen(true);
                          } else {
                            setEditingEntry(entry);
                            setEditAmount(
                              money.toNumber(entry.amount, ledger.data.currency).toString(),
                            );
                            setEditNote(entry.note ?? "");
                            setEditOccurredAt(toDateTimeLocal(entry.occurredAt));
                          }
                        }
                      : undefined
                  }
                  onDelete={
                    (row.entry.kind === "expense" &&
                      (row.entry.createdBy === myId ||
                        ledger.data.members.some(
                          (member) => member.id === myId && member.role === "owner",
                        ))) ||
                    (layout === "transactions" && ledger.data.kind === "category")
                      ? (entry) => {
                          const message =
                            entry.kind === "expense"
                              ? "Delete this expense? Group admins can restore it for 30 days from its history."
                              : "Delete this transaction? You can undo for 5 seconds.";
                          if (window.confirm(message)) deleteEntry.mutate(entry.id);
                        }
                      : undefined
                  }
                  onDetails={row.entry.kind === "expense" ? setDetailEntry : undefined}
                  onHistory={row.entry.kind === "expense" ? setHistoryEntry : undefined}
                  onManageRepeat={(ruleId) => void navigate({ to: "/account", search: { ruleId } })}
                />
              )
            }
          />
        )}
        {showJumpToLatest && rows.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="icon-lg"
            aria-label="Jump to latest entry"
            className="absolute right-4 bottom-4 z-10 rounded-full shadow-menu"
            onClick={() =>
              virtuoso.current?.scrollToIndex({ index: "LAST", align: "end", behavior: "smooth" })
            }
          >
            <ArrowDownIcon aria-hidden />
          </Button>
        )}
      </div>

      <Composer
        ledger={ledger.data}
        onSend={send}
        onAddExpense={() => {
          setEditingExpense(null);
          setExpenseOpen(true);
        }}
      />
      {ledger.data.kind === "category" && (
        <NewLedgerDialog
          open={categoryEditOpen}
          onOpenChange={setCategoryEditOpen}
          scope="money"
          ledger={ledger.data}
        />
      )}
      <Dialog
        open={!!editingEntry}
        onOpenChange={(open) => {
          if (!open) setEditingEntry(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit transaction</DialogTitle>
            <DialogDescription>
              Update the amount, note or date. The previous version is retained in edit history.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="grid gap-1.5 text-sm font-medium">
              Amount (₹)
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={editAmount}
                onChange={(event) => setEditAmount(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Note
              <Input
                value={editNote}
                maxLength={2000}
                onChange={(event) => setEditNote(event.target.value)}
                placeholder="Add a note"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Date and time
              <Input
                type="datetime-local"
                value={editOccurredAt}
                onChange={(event) => setEditOccurredAt(event.target.value)}
              />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingEntry(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                !editingEntry ||
                !Number.isFinite(Number(editAmount)) ||
                Number(editAmount) <= 0 ||
                updateEntry.isPending
              }
              onClick={() => {
                if (!editingEntry) return;
                updateEntry.mutate(
                  {
                    entryId: editingEntry.id,
                    input: {
                      amount: String(Math.round(Number(editAmount) * 100)),
                      note: editNote.trim() || null,
                      occurredAt: new Date(editOccurredAt).toISOString(),
                    },
                  },
                  { onSuccess: () => setEditingEntry(null) },
                );
              }}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!detailEntry}
        onOpenChange={(open) => {
          if (!open) setDetailEntry(null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Expense details</DialogTitle>
            <DialogDescription>Full split, payment and edit information.</DialogDescription>
          </DialogHeader>
          {detailEntry && (
            <div className="grid gap-4">
              <div className="rounded-xl bg-surface-raised p-4">
                <p className="text-sm text-muted-foreground">
                  {detailEntry.note || "Shared expense"}
                </p>
                <p className="mt-1 text-2xl font-bold tabular">
                  <Money amount={detailEntry.amount} currency={detailEntry.currency} />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(detailEntry.occurredAt).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Created by</p>
                  <p className="font-medium">
                    {ledger.data.members.find((member) => member.id === detailEntry.createdBy)
                      ?.name ?? "Former member"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Created on</p>
                  <p className="font-medium">
                    {new Date(detailEntry.createdAt).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Category</p>
                  <p className="font-medium">{detailEntry.categoryTag || "Uncategorised"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Version</p>
                  <p className="font-medium">{detailEntry.version}</p>
                </div>
              </div>
              <section className="grid gap-2">
                <h3 className="text-sm font-semibold">Paid by</h3>
                {detailEntry.shares
                  .filter((share) => share.paid > 0n)
                  .map((share) => (
                    <div key={share.userId} className="flex items-center justify-between text-sm">
                      <span>
                        {ledger.data.members.find((member) => member.id === share.userId)?.name ??
                          "Former member"}
                      </span>
                      <Money amount={share.paid} currency={detailEntry.currency} />
                    </div>
                  ))}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-semibold">Member shares</h3>
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-border pb-2 text-xs font-semibold text-muted-foreground">
                  <span>Member</span>
                  <span>Paid</span>
                  <span>Owes</span>
                </div>
                {detailEntry.shares.map((share) => (
                  <div
                    key={share.userId}
                    className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-sm"
                  >
                    <span className="truncate">
                      {ledger.data.members.find((member) => member.id === share.userId)?.name ??
                        "Former member"}
                    </span>
                    <Money amount={share.paid} currency={detailEntry.currency} />
                    <Money amount={share.owed} currency={detailEntry.currency} />
                  </div>
                ))}
              </section>
              {detailEntry.attachments.length > 0 && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-semibold">Attachments</h3>
                  {detailEntry.attachments.map((attachment) => (
                    <p
                      key={attachment.id}
                      className="rounded-lg bg-surface-raised px-3 py-2 text-sm"
                    >
                      {attachment.name}
                    </p>
                  ))}
                </section>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setHistoryEntry(detailEntry);
                  setDetailEntry(null);
                }}
              >
                View edit history
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!historyEntry}
        onOpenChange={(open) => {
          if (!open) setHistoryEntry(null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Expense edit history</DialogTitle>
            <DialogDescription>
              {historyEntry?.note || "Shared expense"} · version history
            </DialogDescription>
          </DialogHeader>
          {historyEntry && (
            <div className="grid gap-3">
              <div className="rounded-xl border border-border/70 p-3">
                <p className="text-xs text-muted-foreground">
                  Current · Version {historyEntry.version}
                </p>
                <p className="mt-1 font-semibold">
                  <Money amount={historyEntry.amount} currency={historyEntry.currency} />
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(historyEntry.occurredAt).toLocaleString("en-IN")}
                </p>
              </div>
              {history.isPending ? (
                <p className="text-sm text-muted-foreground">Loading history…</p>
              ) : history.isError ? (
                <p className="text-sm text-destructive">Could not load edit history.</p>
              ) : history.data?.length ? (
                history.data.map((revision) => {
                  const snapshot =
                    revision.snapshot && typeof revision.snapshot === "object"
                      ? (revision.snapshot as Record<string, unknown>)
                      : {};
                  const oldAmount =
                    snapshot.amount_minor === undefined
                      ? null
                      : BigInt(String(snapshot.amount_minor));
                  return (
                    <div key={revision.version} className="rounded-xl border border-border/70 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold">Version {revision.version}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(revision.editedAt).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Edited by {revision.editedByName}
                      </p>
                      {oldAmount !== null && (
                        <p className="mt-2 text-sm">
                          Previous amount:{" "}
                          <Money amount={oldAmount} currency={historyEntry.currency} />
                        </p>
                      )}
                      {typeof snapshot.note === "string" && (
                        <p className="text-sm text-muted-foreground">{snapshot.note}</p>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-muted-foreground">
                  No edits have been made to this expense.
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {ledger.data.kind !== "category" && (
        <AddExpenseDrawer
          key={expenseOpen ? (editingExpense?.id ?? "new") : "closed"}
          open={expenseOpen}
          onOpenChange={(open) => {
            setExpenseOpen(open);
            if (!open) setEditingExpense(null);
          }}
          ledgerId={ledgerId}
          currency={ledger.data.currency}
          members={ledger.data.members}
          myId={myId}
          initialEntry={editingExpense}
          onUpload={upload.mutateAsync}
          onSubmit={(input, attachments) => {
            if (editingExpense) {
              updateEntry.mutate({
                entryId: editingExpense.id,
                input: {
                  amount: input.amount,
                  note: input.note ?? null,
                  occurredAt: input.occurredAt,
                  categoryTag: input.categoryTag ?? null,
                  shares: input.shares,
                },
              });
              setEditingExpense(null);
            } else {
              send(input, attachments);
            }
          }}
        />
      )}
    </section>
  );
}
