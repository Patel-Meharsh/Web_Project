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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Spinner } from "@/shared/ui/spinner";
import {
  ArrowLeftRightIcon,
  CameraIcon,
  FileTextIcon,
  ImageIcon,
  PaperclipIcon,
  SendHorizontalIcon,
  XIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { useUploadAttachment } from "./queries";

type Direction = "outflow" | "inflow";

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
  const [direction, setDirection] = useState<Direction>("outflow");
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
      setAttachmentError("This file type is not supported. Choose a PNG, JPEG, WebP, HEIC image, or PDF.");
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
        occurredAt: new Date().toISOString(),
        note: note.trim() || undefined,
        idempotencyKey: crypto.randomUUID(),
        attachmentIds: attachments.map((a) => a.id),
      },
      attachments,
    );
    setAmount("");
    setNote("");
    setAttachments([]);
    setAttachmentError(null);
  };

  const inflow = direction === "inflow";

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-2 border-t bg-surface px-5 pt-3 pb-safe-3 shadow-sheet"
      aria-label="New entry"
    >
      <div className="flex min-h-9 items-center gap-2">
        <span className="font-bold">Add transaction</span>
        <span className={cn("text-sm", inflow ? "text-inflow" : "text-outflow")}>
          {inflow ? "Money in" : "Money out"}
        </span>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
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

      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:flex sm:items-center">
        <label
          className={cn(
            "col-start-1 row-start-1 flex h-11 w-full min-w-0 items-center gap-2 text-base sm:order-1 sm:w-36 sm:shrink-0 sm:text-lg",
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
          className={cn(
            "col-start-2 row-start-1",
            inflow ? "text-inflow" : "text-outflow",
            "sm:order-3",
          )}
          onClick={() => setDirection(inflow ? "outflow" : "inflow")}
        >
          <ArrowLeftRightIcon />
        </Button>
        <Button
          type="submit"
          className="col-start-3 row-start-1 h-10 w-18.5 shrink-0 rounded-pill text-base font-bold sm:order-4"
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
          className={cn(
            fieldClass,
            "col-span-3 col-start-1 row-start-2 w-full sm:order-2 sm:min-w-0 sm:flex-1",
          )}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
    </form>
  );
}

/** Groups and friends: a message line above the full-width Add expense button. */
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
      className="flex flex-col gap-3 bg-background px-5 pt-2 pb-safe-4"
      aria-label="New entry"
    >
      <div className="flex items-center gap-2">
        <input
          autoComplete="off"
          enterKeyHint="send"
          placeholder="Message"
          aria-label="Note"
          className={cn(fieldClass, "flex-1")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {note.trim() && (
          <Button type="submit" size="icon-lg" className="size-11 rounded-full" aria-label="Send">
            <SendHorizontalIcon />
          </Button>
        )}
      </div>
      <Button
        type="button"
        className="h-12.5 rounded-input text-xl font-bold"
        onClick={onAddExpense}
      >
        Add expense
      </Button>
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
