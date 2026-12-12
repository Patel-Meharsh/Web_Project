import { z } from "zod";
import {
  currencyCode,
  entryKind,
  ledgerKind,
  categoryType,
  minorAmount,
  MAX_ATTACHMENT_SIZE_BYTES,
  recurringSchedule,
} from "./schemas";

/*
 * Request and response shapes of apps/api as they travel over JSON. The API types its
 * response bodies with `z.input`; clients parse them, which turns minor-unit strings into bigint.
 */

const timestamp = z.iso.datetime({ offset: true });

/** Cursors encode the transaction timestamp and sequence for stable chronological paging. */
const seqCursor = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z~\d{1,19}$/);

export const ledgerListQuery = z
  .object({
    period: z
      .enum(["this-month", "last-month", "three-months", "this-year", "custom"])
      .default("this-month"),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.period === "custom" && (!value.from || !value.to || value.from > value.to))
      ctx.addIssue({ code: "custom", message: "Custom range needs valid start and end dates" });
  });

export const pageQuery = z.object({
  before: seqCursor.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const ATTACHMENT_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "application/pdf",
] as const;

export const uploadUrlInput = z.object({
  ledgerId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  mime: z.enum(ATTACHMENT_MIME_TYPES),
  size: z.number().int().positive().max(MAX_ATTACHMENT_SIZE_BYTES),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export const uploadUrlOutput = z.object({
  attachmentId: z.string(),
  path: z.string(),
  signedUrl: z.string(),
  token: z.string(),
});

export const member = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  upiId: z.string().nullable().optional(),
  isPlaceholder: z.boolean().default(false),
  invitePending: z.boolean().default(false),
  role: z.enum(["owner", "member"]).default("member"),
});

export const attachment = z.object({
  id: z.string(),
  name: z.string(),
  mime: z.string(),
  size: z.number(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  url: z.string(),
});

export const share = z.object({
  userId: z.string(),
  paid: minorAmount,
  owed: minorAmount,
});

export const entry = z.object({
  id: z.string(),
  seq: z.string(),
  ledgerId: z.string(),
  kind: entryKind,
  amount: minorAmount,
  currency: currencyCode,
  occurredAt: timestamp,
  note: z.string().nullable(),
  categoryTag: z.string().nullable(),
  createdBy: z.string(),
  createdAt: timestamp,
  deletedAt: timestamp.nullable().optional(),
  recurringRuleId: z.string().uuid().nullable().optional(),
  recurringLabel: z.string().nullable().optional(),
  version: z.number().int(),
  shares: z.array(share),
  attachments: z.array(attachment),
});

export const entriesPage = z.object({
  entries: z.array(entry),
  nextCursor: z.string().nullable(),
});

export const deletedEntriesOutput = z.object({ entries: z.array(entry) });
export type DeletedEntriesOutput = z.output<typeof deletedEntriesOutput>;

export const entryHistoryOutput = z.object({
  revisions: z.array(
    z.object({
      version: z.number().int(),
      editedBy: z.string(),
      editedByName: z.string(),
      editedAt: timestamp,
      snapshot: z.unknown(),
    }),
  ),
});

export const updateEntryOutput = z.object({ entry });

export const createEntryOutput = z.object({
  entry,
  created: z.boolean(),
  budgetAlerts: z
    .array(
      z.object({
        threshold: z.union([z.literal(80), z.literal(100)]),
        budget: minorAmount,
        spent: minorAmount,
      }),
    )
    .default([]),
});

export const lastEntryPreview = entry
  .pick({ id: true, kind: true, amount: true, currency: true, note: true, occurredAt: true })
  .extend({ createdBy: z.string(), createdByName: z.string() });

export const ledgerListItem = z.object({
  id: z.string(),
  kind: ledgerKind,
  name: z.string(),
  icon: z.string().nullable(),
  color: z.string().nullable(),
  categoryType: categoryType.nullable(),
  description: z.string().nullable().optional(),
  monthlyBudgetMinor: minorAmount.nullable().optional(),
  budgetSpentMinor: minorAmount.default(0n),
  currency: currencyCode,
  muted: z.boolean(),
  pendingInvite: z.boolean().default(false),
  lastEntryAt: timestamp.nullable(),
  unreadCount: z.number().int().nonnegative(),
  myBalance: minorAmount,
  lastEntry: lastEntryPreview.nullable(),
});

export const ledgerList = z.object({ ledgers: z.array(ledgerListItem) });

export const ledgerDetail = ledgerListItem
  .omit({ lastEntry: true, lastEntryAt: true, unreadCount: true })
  .extend({
    createdAt: timestamp,
    members: z.array(member),
    sharedGroups: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          amount: minorAmount,
        }),
      )
      .default([]),
  });

export const ledgerDetailOutput = z.object({ ledger: ledgerDetail });

export const recurringRule = z.object({
  id: z.string().uuid(),
  ledgerId: z.string(),
  ledgerName: z.string(),
  kind: z.enum(["inflow", "outflow", "saving"]),
  amount: minorAmount,
  currency: currencyCode,
  note: z.string().nullable(),
  schedule: recurringSchedule,
  timezone: z.string(),
  startDate: z.iso.date(),
  endDate: z.iso.date().nullable(),
  occurrenceLimit: z.number().int().nullable(),
  occurrencesCreated: z.number().int(),
  nextRunAt: timestamp.nullable(),
  status: z.enum(["active", "paused", "completed"]),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export const recurringRulesOutput = z.object({ rules: z.array(recurringRule) });
export const recurringRuleOutput = z.object({ rule: recurringRule });
export type RecurringRule = z.output<typeof recurringRule>;

export const memberBalance = z.object({
  userId: z.string(),
  name: z.string(),
  balance: minorAmount,
});

export const ledgerBalances = z.object({ balances: z.array(memberBalance) });

export const transfer = z.object({
  from: z.string(),
  to: z.string(),
  amount: minorAmount,
});

export const settleUp = z.object({ transfers: z.array(transfer) });

export const activityItem = z.object({
  entry,
  ledgerName: z.string(),
  ledgerKind: ledgerKind,
  actorName: z.string(),
});

export const activityPage = z.object({
  items: z.array(activityItem),
  nextCursor: z.string().nullable(),
});

export const markReadOutput = z.object({ lastReadAt: timestamp });

export type Member = z.output<typeof member>;
export type Attachment = z.output<typeof attachment>;
export type Share = z.output<typeof share>;
export type Entry = z.output<typeof entry>;
export type EntryHistory = z.output<typeof entryHistoryOutput>;
export type EntriesPage = z.output<typeof entriesPage>;
export type LastEntryPreview = z.output<typeof lastEntryPreview>;
export type LedgerListItem = z.output<typeof ledgerListItem>;
export type LedgerDetail = z.output<typeof ledgerDetail>;
export type MemberBalance = z.output<typeof memberBalance>;
export type Transfer = z.output<typeof transfer>;
export type ActivityItem = z.output<typeof activityItem>;
export type ActivityPage = z.output<typeof activityPage>;
export type UploadUrlInput = z.input<typeof uploadUrlInput>;
export type UploadUrlOutput = z.output<typeof uploadUrlOutput>;

export const contactSearchOutput = z.object({
  people: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      avatarUrl: z.string().nullable(),
      phone: z.string().nullable(),
      isContact: z.boolean(),
    }),
  ),
});

export const contactPreviewOutput = z.object({
  profile: z.object({
    id: z.string(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    phone: z.string().nullable(),
    isContact: z.boolean(),
    sharedGroups: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
});

export const createInviteOutput = z.object({
  code: z.string(),
  expiresAt: timestamp,
  ledgerId: z.string(),
  url: z.string().url(),
});

export const inviteOutput = z.object({
  invite: z.object({
    code: z.string(),
    ledgerId: z.string(),
    ledgerName: z.string(),
    ledgerKind: ledgerKind,
    ledgerIcon: z.string().nullable().default(null),
    memberCount: z.number().int().nonnegative().default(0),
    inviterName: z.string(),
    inviteeName: z.string().nullable(),
    expiresAt: timestamp,
  }),
});

export type ContactSearchPerson = z.output<typeof contactSearchOutput>["people"][number];
export type ContactPreview = z.output<typeof contactPreviewOutput>["profile"];
export type InviteDetails = z.output<typeof inviteOutput>["invite"];

export const createPlaceholderInviteOutput = z.object({
  ledgerId: z.string(),
  code: z.string(),
  expiresAt: timestamp,
  url: z.string().url(),
});
export type CreatePlaceholderInvite = z.output<typeof createPlaceholderInviteOutput>;
