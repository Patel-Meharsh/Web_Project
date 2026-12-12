import {
  ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_COUNT,
  MAX_ATTACHMENT_SIZE_BYTES,
  money,
  type CreateEntryInput,
} from "@cashflow/shared";
import type { Attachment as AttachmentData, LedgerDetail } from "@/shared/api";
import { isNativeShell, pickDocument, pickImage, type PickedFile } from "@/shared/bridge";
import { cn } from "@/shared/lib/utils";
import {
  Attachment,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/shared/ui/attachment";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Spinner } from "@/shared/ui/spinner";
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  CameraIcon,
  FileTextIcon,
  ImageIcon,
  PaperclipIcon,
  PlusIcon,
  SendHorizontalIcon,
  XIcon,
  Repeat2Icon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { useUploadAttachment } from "./queries";
import { RepeatRuleDialog } from "./repeat-rule-dialog";

type Direction = "outflow" | "inflow" | "saving";

const localDateTime = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const fieldClass =
  "h-11 min-w-0 rounded-input bg-surface-raised px-4 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/60";

function AttachMenu({
  onPick,
  disabled,
}: {
  onPick: (pick: () => Promise<PickedFile | null>) => void;
  disabled: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Attach"
            className="rounded-full transition-colors hover:bg-primary/15 hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary active:bg-primary/20"
            disabled={disabled}
          >
            <PaperclipIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end" side="top">
        <DropdownMenuGroup>
          {isNativeShell() && (
            <DropdownMenuItem onClick={() => onPick(() => pickImage("camera"))}>
              <CameraIcon />
              Camera
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => onPick(() => pickImage("library"))}>
            <ImageIcon />
            Photo
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onPick(pickDocument)}>
            <FileTextIcon />
            Document
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Personal categories: "Add transaction" with a ₹ amount, note, direction swap and ADD. */
function TransactionComposer({
  ledger,
  onSend,
}: {
  ledger: LedgerDetail;
  onSend: (input: CreateEntryInput, attachments: AttachmentData[]) => void;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [direction, setDirection] = useState<Direction>(
    ledger.categoryType === "inflow"
      ? "inflow"
      : ledger.categoryType === "savings"
        ? "saving"
        : "outflow",
  );
  const [occurredAt, setOccurredAt] = useState(() => localDateTime(new Date()));
  const [dateTimeOpen, setDateTimeOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentData[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const upload = useUploadAttachment(ledger.id);
  const parsedAmount = amount.trim() ? money.parse(amount, ledger.currency) : null;
  const amountInvalid = amount.trim() !== "" && (parsedAmount === null || parsedAmount <= 0n);
  const canSend =
    !amountInvalid &&
    !upload.isPending &&
    (parsedAmount !== null || note.trim() !== "" || attachments.length > 0);

  const attach = async (pick: () => Promise<PickedFile | null>) => {
    if (upload.isPending || attachments.length >= MAX_ATTACHMENT_COUNT) return;

    const picked = await pick();
    if (!picked) return;

    if (picked.file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      setAttachmentError("Each attachment must be 10 MB or smaller.");
      return;
    }

    const mimeType = picked.file.type || picked.mimeType;
    if (!ATTACHMENT_MIME_TYPES.includes(mimeType as (typeof ATTACHMENT_MIME_TYPES)[number])) {
      setAttachmentError(
        "This file type is not supported. Choose a PNG, JPEG, WebP, HEIC image, or PDF.",
      );
      return;
    }

    try {
      const uploaded = await upload.mutateAsync(picked.file);
      setAttachments((current) => [...current, uploaded]);
      setAttachmentError(null);
    } catch {
      setAttachmentError("The attachment could not be uploaded. Please try again.");
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    onSend(
      {
        ledgerId: ledger.id,
        kind: parsedAmount === null ? "note" : direction,
        amount: (parsedAmount ?? 0n).toString(),
        currency: ledger.currency,
        occurredAt: new Date(occurredAt).toISOString(),
        note: note.trim() || undefined,
        idempotencyKey: crypto.randomUUID(),
        attachmentIds: attachments.map((a) => a.id),
      },
      attachments,
    );
    setAmount("");
    setNote("");
    setOccurredAt(localDateTime(new Date()));
    setAttachments([]);
    setAttachmentError(null);
  };

  const inflow = direction === "inflow";
  const saving = direction === "saving";

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-2 border-t bg-surface px-5 pt-3 pb-safe-3 shadow-sheet"
      aria-label="New entry"
    >
      <div className="flex min-h-9 items-center gap-2">
        <span className="font-bold">Add transaction</span>
        <span className={cn("text-sm", inflow ? "text-inflow" : "text-outflow")}>
          {inflow ? "Money in" : saving ? "Money saved" : "Money out"}
        </span>
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
          {attachments.map((item) => (
            <Attachment key={item.id} size="xs" className="max-w-36 min-w-0">
              <AttachmentMedia>
                {item.mime.startsWith("image/") ? <ImageIcon /> : <FileTextIcon />}
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{item.name}</AttachmentTitle>
              </AttachmentContent>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove ${item.name}`}
                onClick={() => setAttachments((current) => current.filter((a) => a.id !== item.id))}
              >
                <XIcon />
              </Button>
            </Attachment>
          ))}
          {upload.isPending && <Spinner aria-label="Uploading" />}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label="More transaction options"
                className="rounded-full transition-colors hover:bg-primary/15 hover:text-primary focus-visible:bg-primary/15 focus-visible:text-primary active:bg-primary/20"
              >
                <CalendarClockIcon />
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            side="top"
            sideOffset={8}
            className="min-w-[190px] rounded-xl border border-border bg-popover p-1.5 shadow-menu"
          >
            <DropdownMenuItem
              onClick={() => setDateTimeOpen(true)}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap"
            >
              <CalendarClockIcon className="size-4 shrink-0" />
              <span className="flex-1 text-left">Change date &amp; time</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setRepeatOpen(true)}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap"
            >
              <Repeat2Icon className="size-4 shrink-0" />
              <span className="flex-1 text-left">Repeat transaction…</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <AttachMenu
          onPick={(pick) => void attach(pick)}
          disabled={upload.isPending || attachments.length >= MAX_ATTACHMENT_COUNT}
        />
      </div>

      {attachmentError && (
        <p role="alert" className="text-sm text-destructive">
          {attachmentError}
        </p>
      )}
      {attachments.length >= MAX_ATTACHMENT_COUNT && (
        <p role="status" className="text-sm text-muted-foreground">
          You can attach up to {MAX_ATTACHMENT_COUNT} files per entry.
        </p>
      )}

      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
        <label
          className={cn(
            "flex h-11 min-w-0 flex-1 items-center gap-2 rounded-input bg-surface-raised px-4 text-base outline-none transition-colors focus-within:ring-2 focus-within:ring-ring/60 sm:order-1 sm:w-44 sm:flex-none",
            amountInvalid && "text-destructive",
          )}
        >
          <span className="font-semibold text-primary">₹</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="Enter amount"
            aria-label="Amount"
            aria-invalid={amountInvalid || undefined}
            className="w-full min-w-0 bg-transparent tabular outline-none placeholder:text-muted-foreground"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label={inflow ? "Switch to money out" : "Switch to money in"}
          className={cn(inflow ? "text-inflow" : "text-outflow", "sm:order-3")}
          onClick={() => setDirection(inflow ? "outflow" : "inflow")}
        >
          <ArrowLeftRightIcon />
        </Button>
        <Button
          type="submit"
          className="h-10 w-18 shrink-0 rounded-pill text-base font-bold sm:order-4"
          disabled={!canSend}
          aria-label="Send"
        >
          ADD
        </Button>
        <input
          autoComplete="off"
          enterKeyHint="send"
          placeholder="What for?"
          aria-label="Note"
          className={cn(fieldClass, "w-full sm:order-2 sm:min-w-0 sm:flex-1")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <Dialog open={dateTimeOpen} onOpenChange={setDateTimeOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Change transaction date &amp; time</DialogTitle>
            <DialogDescription>
              By default, transactions use the current date and time.
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-1.5 text-sm font-medium">
            Date and time
            <input
              type="datetime-local"
              aria-label="Transaction date and time"
              value={occurredAt}
              onChange={(event) => setOccurredAt(event.target.value)}
              className="h-11 w-full rounded-input border border-border bg-background px-3 text-sm"
            />
          </label>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOccurredAt(localDateTime(new Date()));
                setDateTimeOpen(false);
              }}
            >
              Use now
            </Button>
            <Button type="button" onClick={() => setDateTimeOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <RepeatRuleDialog
        open={repeatOpen}
        onOpenChange={setRepeatOpen}
        ledgerId={ledger.id}
        currency={ledger.currency}
        kind={direction}
        amount={amount}
        note={note}
        onCreated={() => {
          setAmount("");
          setNote("");
          setAttachments([]);
          setOccurredAt(localDateTime(new Date()));
        }}
      />
    </form>
  );
}

/** Groups and friends: a compact Add expense action beside the message field. */
function ChatComposer({
  ledger,
  onSend,
  onAddExpense,
}: {
  ledger: LedgerDetail;
  onSend: (input: CreateEntryInput, attachments: AttachmentData[]) => void;
  onAddExpense: () => void;
}) {
  const [note, setNote] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!note.trim()) return;
    onSend(
      {
        ledgerId: ledger.id,
        kind: "note",
        amount: "0",
        currency: ledger.currency,
        occurredAt: new Date().toISOString(),
        note: note.trim(),
        idempotencyKey: crypto.randomUUID(),
      },
      [],
    );
    setNote("");
  };

  return (
    <form
      onSubmit={submit}
      className="bg-background px-4 pt-2 pb-safe-4 sm:px-5"
      aria-label="New entry"
    >
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-11 shrink-0 gap-2 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-primary hover:text-primary-foreground"
          onClick={onAddExpense}
        >
          <PlusIcon className="size-4" />
          <span>Add expense</span>
        </Button>
        <input
          autoComplete="off"
          enterKeyHint="send"
          placeholder="Message"
          aria-label="Note"
          className={cn(fieldClass, "h-11 flex-1 rounded-xl")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {note.trim() && (
          <Button
            type="submit"
            size="icon-lg"
            className="size-11 shrink-0 rounded-full"
            aria-label="Send"
          >
            <SendHorizontalIcon />
          </Button>
        )}
      </div>
    </form>
  );
}

export function Composer({
  ledger,
  onSend,
  onAddExpense,
}: {
  ledger: LedgerDetail;
  onSend: (input: CreateEntryInput, attachments: AttachmentData[]) => void;
  onAddExpense: () => void;
}) {
  return ledger.kind === "category" ? (
    <TransactionComposer ledger={ledger} onSend={onSend} />
  ) : (
    <ChatComposer ledger={ledger} onSend={onSend} onAddExpense={onAddExpense} />
  );
}
