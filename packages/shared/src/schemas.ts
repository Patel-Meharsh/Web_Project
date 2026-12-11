import { z } from "zod";

export const MAX_ATTACHMENT_COUNT = 5;
export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const currencyCode = z.string().regex(/^[A-Z]{3}$/);

/** Minor units travel over JSON as strings to keep bigint precision. */
export const minorAmount = z
  .string()
  .regex(/^-?\d+$/)
  .transform((s) => BigInt(s));

export const ledgerKind = z.enum(["category", "friend", "group"]);
export const categoryType = z.enum(["inflow", "outflow", "savings"]);
export const entryKind = z.enum(["inflow", "outflow", "expense", "settlement", "note", "system"]);

export const createLedgerInput = z.object({
  kind: ledgerKind,
  name: z.string().trim().min(1).max(80),
  currency: currencyCode,
  icon: z.string().max(32).optional(),
  color: z.string().max(32).optional(),
  categoryType: categoryType.optional(),
  description: z.string().trim().max(200).optional(),
  monthlyBudgetMinor: z.string().regex(/^\d+$/).optional(),
  memberIds: z.array(z.string()).default([]),
});

export const shareInput = z.object({
  userId: z.string(),
  paid: minorAmount,
  owed: minorAmount,
});

export const createEntryInput = z
  .object({
    ledgerId: z.string(),
    kind: entryKind,
    amount: minorAmount,
    currency: currencyCode,
    occurredAt: z.iso.datetime(),
    note: z.string().max(2000).optional(),
    categoryTag: z.string().max(40).optional(),
    idempotencyKey: z.string().min(8).max(64),
    shares: z.array(shareInput).default([]),
    attachmentIds: z.array(z.string().uuid()).max(MAX_ATTACHMENT_COUNT).default([]),
  })
  .superRefine((entry, ctx) => {
    if (entry.kind !== "expense" && entry.kind !== "settlement") return;
    const paid = entry.shares.reduce((acc, s) => acc + s.paid, 0n);
    const owed = entry.shares.reduce((acc, s) => acc + s.owed, 0n);
    if (paid !== entry.amount || owed !== entry.amount) {
      ctx.addIssue({
        code: "custom",
        path: ["shares"],
        message: "shares must add up to the amount for both paid and owed",
      });
    }
  });

export const updateCategoryInput = z.object({
  name: z.string().trim().min(1).max(40),
  categoryType: categoryType,
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
  description: z.string().trim().max(200).nullable().optional(),
  monthlyBudgetMinor: z.string().regex(/^\d+$/).nullable().optional(),
});
export const updateEntryInput = z.object({ amount: minorAmount.refine((value) => value > 0n), note: z.string().trim().max(2000).nullable(), occurredAt: z.iso.datetime().optional() });
export type UpdateEntryInput = z.input<typeof updateEntryInput>;
export type UpdateCategoryInput = z.input<typeof updateCategoryInput>;
export type CreateLedgerInput = z.input<typeof createLedgerInput>;
export type CreateEntryInput = z.input<typeof createEntryInput>;

export const profileUpdateInput = z.object({
  name: z.string().trim().min(2).max(60),
  defaultCurrency: currencyCode,
  consentAccepted: z.literal(true),
});

export const profileOutput = z.object({
  profile: z.object({
    name: z.string(),
    defaultCurrency: currencyCode,
    avatarUrl: z.string().nullable(),
    onboardingComplete: z.boolean(),
    consentAt: z.iso.datetime({ offset: true }).nullable(),
    phoneNumber: z.string().nullable(),
  }),
});

export type ProfileUpdateInput = z.input<typeof profileUpdateInput>;
export type ProfileOutput = z.output<typeof profileOutput>;
