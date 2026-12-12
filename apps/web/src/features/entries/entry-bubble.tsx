import { money } from "@cashflow/shared";
import type { Attachment as AttachmentData, Entry, Member } from "@/shared/api";
import { formatStamp, formatTime } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/shared/ui/attachment";
import { Bubble, BubbleContent } from "@/shared/ui/bubble";
import { Marker, MarkerContent } from "@/shared/ui/marker";
import { Message, MessageContent } from "@/shared/ui/message";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ClockIcon,
  FileTextIcon,
  HandshakeIcon,
  Repeat2Icon,
  PiggyBankIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import {
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
  FileTextIcon,
  HistoryIcon,
} from "lucide-react";
import type { ReactNode } from "react";

/* Tail path from crafter-station/whatsapp-components (MIT). */
const TAIL_IN = "M1.533,3.568L8,12.193V0H2.812C1.042,0,0.474,1.156,1.533,3.568z";

function BubbleTail() {
  return (
    <svg
      viewBox="0 0 8 13"
      aria-hidden
      focusable="false"
      className="absolute top-0 -left-2 block h-3 w-2 text-bubble-in"
    >
      <path d={TAIL_IN} fill="currentColor" />
    </svg>
  );
}

function Status({ pending }: { pending: boolean }) {
  return pending ? (
    <ClockIcon className="size-3" aria-label="Sending" />
  ) : (
    <CheckIcon className="size-3" aria-label="Saved" />
  );
}

function Meta({ entry, pending, mine }: { entry: Entry; pending: boolean; mine: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-timestamp uppercase">
      <time dateTime={entry.occurredAt}>{formatTime(new Date(entry.occurredAt))}</time>
      {mine && <Status pending={pending} />}
    </span>
  );
}

function Attachments({ items }: { items: AttachmentData[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item) =>
        item.mime.startsWith("image/") ? (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="block overflow-hidden rounded-bubble bg-surface-raised"
          >
            <img
              src={item.url}
              alt={item.name}
              loading="lazy"
              className="aspect-4/3 w-full object-cover"
            />
          </a>
        ) : (
          <Attachment key={item.id} className="w-full min-w-0 bg-background/40">
            <AttachmentMedia>
              <FileTextIcon />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>{item.name}</AttachmentTitle>
              <AttachmentDescription>
                {item.mime === "application/pdf" ? "PDF" : item.mime} ·{" "}
                {Math.max(1, Math.round(item.size / 1024))} KB
              </AttachmentDescription>
            </AttachmentContent>
          </Attachment>
        ),
      )}
    </div>
  );
}

function MyPosition({ entry, myId }: { entry: Entry; myId: string }) {
  const mine = entry.shares.find((s) => s.userId === myId);
  const net = mine ? mine.paid - mine.owed : 0n;
  return (
    <span
      className={cn(
        "text-xs",
        net > 0n && "font-medium text-inflow",
        net < 0n && "font-medium text-outflow",
        net === 0n && "text-timestamp",
      )}
    >
      {!mine
        ? "You're not involved"
        : net === 0n
          ? "You're square"
          : `${net > 0n ? "You lent" : "You owe"} ${money.format(money.abs(net), entry.currency)}`}
    </span>
  );
}

/** Personal-category entry: right-aligned green bubble, "Lunch ₹1,350", stamp below. */
function TransactionBubble({
  entry,
  pending,
  onEdit,
  onDelete,
  onManageRepeat,
}: {
  entry: Entry;
  pending: boolean;
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
  onManageRepeat?: (ruleId: string) => void;
}) {
  const inflow = entry.kind === "inflow";
  const saving = entry.kind === "saving";
  const Icon = inflow ? ArrowDownLeftIcon : saving ? PiggyBankIcon : ArrowUpRightIcon;
  const hasAmount = entry.kind === "inflow" || entry.kind === "outflow" || saving;
  return (
    <Message align="end">
      <MessageContent>
        {(onEdit || onDelete || (entry.recurringRuleId && onManageRepeat)) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Transaction options"
                  className="mb-1 size-8 shrink-0 rounded-full transition-colors hover:bg-surface-raised focus-visible:bg-surface-raised focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <MoreHorizontalIcon className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="w-max min-w-[184px] rounded-xl border border-border bg-popover p-1.5 shadow-lg"
            >
              {onEdit && (
                <DropdownMenuItem onClick={() => onEdit(entry)}>
                  <PencilIcon className="size-4 shrink-0" />
                  Edit transaction
                </DropdownMenuItem>
              )}
              {entry.recurringRuleId && onManageRepeat && (
                <DropdownMenuItem onClick={() => onManageRepeat(entry.recurringRuleId!)}>
                  <Repeat2Icon className="size-4 shrink-0" />
                  Manage repeat
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem onClick={() => onDelete(entry)} className="text-destructive">
                  <Trash2Icon className="size-4 shrink-0" />
                  Delete transaction
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Bubble
          variant="outgoing"
          align="end"
          className="w-66 max-w-4/5 lg:w-80"
          data-entry-kind={entry.kind}
        >
          <BubbleContent className="flex w-full flex-col gap-2 p-1.5">
            <Attachments items={entry.attachments} />
            <div className="flex flex-col gap-0.5 px-1.5 pb-1">
              <p className="text-body wrap-break-word whitespace-pre-wrap">
                {entry.note}
                {hasAmount && (
                  <span className="tabular whitespace-nowrap">
                    {entry.note ? " " : ""}
                    <Icon
                      className={cn(
                        "mb-0.5 inline size-4",
                        inflow ? "text-inflow" : saving ? "text-primary" : "text-outflow",
                      )}
                      aria-label={inflow ? "Money in" : saving ? "Money saved" : "Money out"}
                    />
                    {money.format(entry.amount, entry.currency)}
                  </span>
                )}
              </p>
              {entry.recurringLabel && (
                <span className="inline-flex items-center gap-1 text-xs text-primary">
                  <Repeat2Icon className="size-3.5" />
                  {entry.recurringLabel}
                </span>
              )}
              <span className="flex items-center gap-1 text-label text-timestamp uppercase">
                {entry.version > 1 && <span>Edited ·</span>}
                <time dateTime={entry.occurredAt}>{formatStamp(new Date(entry.occurredAt))}</time>
                <Status pending={pending} />
              </span>
            </div>
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function ChatBody({
  entry,
  myId,
  nameOf,
}: {
  entry: Entry;
  myId: string;
  nameOf: (id: string) => string;
}): ReactNode {
  const amount = (
    <span className="font-medium tabular">{money.format(entry.amount, entry.currency)}</span>
  );
  switch (entry.kind) {
    case "expense": {
      const owingShares = entry.shares.filter((s) => s.owed > 0n);
      const owing = owingShares.length;
      const equal =
        owingShares.length > 0 && owingShares.every((share) => share.owed === owingShares[0]!.owed);
      const payers = entry.shares.filter((share) => share.paid > 0n);
      return (
        <>
          <p>paid {amount}</p>
          {payers.length > 1 && (
            <p className="text-xs text-muted-foreground">
              Paid by {payers.map((share) => nameOf(share.userId)).join(", ")}
            </p>
          )}
          {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
          <span className="text-xs text-timestamp">
            {equal ? "Split equally between" : "Custom split between"} {owing}
          </span>
          <MyPosition entry={entry} myId={myId} />
        </>
      );
    }
    case "settlement": {
      const to = entry.shares.find((s) => s.owed > 0n);
      return (
        <p>
          <HandshakeIcon className="mr-1 mb-0.5 inline size-4" aria-hidden />
          paid {to ? nameOf(to.userId) : "someone"} {amount}
        </p>
      );
    }
    case "inflow":
    case "outflow":
    case "saving":
      return (
        <>
          <p>
            {entry.kind === "inflow" ? "received" : entry.kind === "saving" ? "saved" : "spent"}{" "}
            {amount}
          </p>
          {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
        </>
      );
    case "note":
    case "system":
      return <p className="whitespace-pre-wrap">{entry.note}</p>;
  }
}

/** Group and friend entry: left-aligned grey bubble with avatar, payer name and "paid ₹…". */
function ChatBubble({
  entry,
  myId,
  members,
  firstOfRun,
  pending,
  onEdit,
  onDelete,
  onDetails,
  onHistory,
}: {
  entry: Entry;
  myId: string;
  members: Member[];
  firstOfRun: boolean;
  pending: boolean;
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
  onDetails?: (entry: Entry) => void;
  onHistory?: (entry: Entry) => void;
}) {
  const nameOf = (id: string) =>
    id === myId ? "You" : (members.find((m) => m.id === id)?.name ?? "Someone");
  const actorId =
    entry.kind === "expense" || entry.kind === "settlement"
      ? (entry.shares.find((s) => s.paid > 0n)?.userId ?? entry.createdBy)
      : entry.createdBy;
  const actor = members.find((m) => m.id === actorId);
  return (
    <Message align="start" className="flex-row items-start gap-3">
      {firstOfRun ? (
        <PersonAvatar
          name={nameOf(actorId)}
          src={actor?.avatarUrl}
          className="mt-0.5 size-7.5 shrink-0"
        />
      ) : (
        <span aria-hidden className="w-7.5 shrink-0" />
      )}
      <MessageContent className="min-w-0">
        {entry.kind === "expense" && (onEdit || onDelete || onDetails || onHistory) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Expense options"
                  className="mb-1 size-8 rounded-full"
                >
                  <MoreHorizontalIcon className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="start"
              sideOffset={4}
              className="min-w-[180px] rounded-xl border border-border bg-popover p-1.5 shadow-lg"
            >
              {onDetails && (
                <DropdownMenuItem onClick={() => onDetails(entry)}>
                  <FileTextIcon className="size-4" /> Expense details
                </DropdownMenuItem>
              )}
              {onHistory && (
                <DropdownMenuItem onClick={() => onHistory(entry)}>
                  <HistoryIcon className="size-4" /> Edit history
                </DropdownMenuItem>
              )}
              {onEdit && (
                <DropdownMenuItem onClick={() => onEdit(entry)}>
                  <PencilIcon className="size-4" /> Edit expense
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem onClick={() => onDelete(entry)} className="text-destructive">
                  <Trash2Icon className="size-4" /> Delete expense
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Bubble
          variant="incoming"
          align="start"
          className={cn("max-w-72 lg:max-w-bubble", onDetails && "cursor-pointer")}
          data-entry-kind={entry.kind}
          role={onDetails ? "button" : undefined}
          tabIndex={onDetails ? 0 : undefined}
          onClick={onDetails ? () => onDetails(entry) : undefined}
          onKeyDown={
            onDetails
              ? (event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onDetails(entry);
                  }
                }
              : undefined
          }
        >
          {firstOfRun && <BubbleTail />}
          <BubbleContent
            className={cn(
              "flex min-w-40 flex-col gap-0.5 p-2.5 text-base leading-snug",
              firstOfRun && "rounded-tl-none",
            )}
          >
            <Attachments items={entry.attachments} />
            <span className="truncate font-bold text-bubble-payer">{nameOf(actorId)}</span>
            <ChatBody entry={entry} myId={myId} nameOf={nameOf} />
            <span className="self-end">
              <Meta entry={entry} pending={pending} mine={entry.createdBy === myId} />
            </span>
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

export function EntryBubble({
  entry,
  myId,
  members,
  layout,
  firstOfRun,
  pending,
  onEdit,
  onDelete,
  onManageRepeat,
  onDetails,
  onHistory,
}: {
  entry: Entry;
  myId: string;
  members: Member[];
  layout: "transactions" | "chat";
  firstOfRun: boolean;
  pending: boolean;
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
  onManageRepeat?: (ruleId: string) => void;
  onDetails?: (entry: Entry) => void;
  onHistory?: (entry: Entry) => void;
}) {
  if (entry.kind === "system") {
    return (
      <Marker className="justify-center px-4 py-1">
        <MarkerContent className="rounded-lg bg-surface px-3 py-1 text-xs">
          {entry.note}
        </MarkerContent>
      </Marker>
    );
  }

  const transactions = layout === "transactions";
  return (
    <motion.div
      initial={pending ? { opacity: 0, y: 12, scale: 0.97 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
      style={{ transformOrigin: transactions ? "bottom right" : "bottom left" }}
      className={cn("px-5", transactions || firstOfRun ? "pt-3" : "pt-1")}
    >
      {transactions ? (
        <TransactionBubble
          entry={entry}
          pending={pending}
          onEdit={onEdit}
          onDelete={onDelete}
          onManageRepeat={onManageRepeat}
        />
      ) : (
        <ChatBubble
          entry={entry}
          myId={myId}
          members={members}
          firstOfRun={firstOfRun}
          pending={pending}
          onEdit={onEdit}
          onDelete={onDelete}
          onDetails={onDetails}
          onHistory={onHistory}
        />
      )}
    </motion.div>
  );
}
