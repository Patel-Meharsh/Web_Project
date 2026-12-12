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
export const entryKind = z.enum([
  "inflow",
  "outflow",
  "saving",
  "expense",
  "settlement",
  "note",
  "system",
]);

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

export const updateGroupInput = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).nullable(),
  monthlyBudgetMinor: z.string().regex(/^\d+$/).nullable(),
  icon: z.string().max(32).nullable(),
  color: z.string().max(32).nullable(),
});
export type UpdateGroupInput = z.input<typeof updateGroupInput>;

export const updateCategoryInput = z.object({
  name: z.string().trim().min(1).max(40),
  categoryType: categoryType,
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
  description: z.string().trim().max(200).nullable().optional(),
  monthlyBudgetMinor: z.string().regex(/^\d+$/).nullable().optional(),
});
export const recurringFrequency = z.enum(["daily", "weekly", "monthly", "yearly"]);
export const recurringSchedule = z.discriminatedUnion("frequency", [
  z.object({ frequency: z.literal("daily") }),
  z.object({ frequency: z.literal("weekly"), weekday: z.number().int().min(0).max(6) }),
  z.object({
    frequency: z.literal("monthly"),
    dayOfMonth: z.number().int().min(1).max(31).default(1),
    lastDay: z.boolean().default(false),
  }),
  z.object({
    frequency: z.literal("yearly"),
    month: z.number().int().min(1).max(12),
    dayOfMonth: z.number().int().min(1).max(31),
  }),
]);
export const createRecurringRuleInput = z
  .object({
    ledgerId: z.string().uuid(),
    kind: z.enum(["inflow", "outflow", "saving"]),
    amount: minorAmount.refine((value) => value > 0n),
    currency: currencyCode,
    note: z.string().trim().max(2000).nullable().optional(),
    schedule: recurringSchedule,
    timezone: z.string().min(1).max(80),
    startDate: z.iso.date(),
    endDate: z.iso.date().optional(),
    occurrenceLimit: z.number().int().min(1).max(10000).optional(),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "End date must be on or after the start date",
  });
export type CreateRecurringRuleInput = z.input<typeof createRecurringRuleInput>;
export const updateRecurringRuleInput = z.object({
  amount: minorAmount.refine((value) => value > 0n).optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  schedule: recurringSchedule.optional(),
  timezone: z.string().min(1).max(80).optional(),
  endDate: z.iso.date().nullable().optional(),
  occurrenceLimit: z.number().int().min(1).max(10000).nullable().optional(),
  status: z.enum(["active", "paused"]).optional(),
});
export type UpdateRecurringRuleInput = z.input<typeof updateRecurringRuleInput>;

export const updateEntryInput = z
  .object({
    amount: minorAmount.refine((value) => value > 0n),
    note: z.string().trim().max(2000).nullable(),
    occurredAt: z.iso.datetime().optional(),
    categoryTag: z.string().max(40).nullable().optional(),
    shares: z.array(shareInput).optional(),
  })
  .superRefine((input, ctx) => {
    if (!input.shares) return;
    const paid = input.shares.reduce((sum, share) => sum + share.paid, 0n);
    const owed = input.shares.reduce((sum, share) => sum + share.owed, 0n);
    if (paid !== input.amount || owed !== input.amount) {
      ctx.addIssue({
        code: "custom",
        path: ["shares"],
        message: "shares must add up to the amount for both paid and owed",
      });
    }
  });
export type UpdateEntryInput = z.input<typeof updateEntryInput>;
export type UpdateCategoryInput = z.input<typeof updateCategoryInput>;
export type CreateLedgerInput = z.input<typeof createLedgerInput>;
export type CreateEntryInput = z.input<typeof createEntryInput>;

export const profileUpdateInput = z.object({
  name: z.string().trim().min(2).max(60),
  defaultCurrency: currencyCode,
  consentAccepted: z.literal(true),
  upiId: z.string().trim().max(100).nullable().optional(),
});

export const profileOutput = z.object({
  profile: z.object({
    name: z.string(),
    defaultCurrency: currencyCode,
    avatarUrl: z.string().nullable(),
    onboardingComplete: z.boolean(),
    consentAt: z.iso.datetime({ offset: true }).nullable(),
    phoneNumber: z.string().nullable(),
    upiId: z.string().nullable().default(null),
  }),
});

export type ProfileUpdateInput = z.input<typeof profileUpdateInput>;
export type ProfileOutput = z.output<typeof profileOutput>;

export const contactSearchQuery = z.object({
  q: z.string().trim().min(2).max(100),
});

export const contactMatchInput = z.object({
  phones: z
    .array(
      z
        .string()
        .trim()
        .min(7)
        .max(24)
        .refine((phone) => phone.replace(/\D/g, "").length >= 7),
    )
    .min(1)
    .max(20),
});
export type ContactMatchInput = z.input<typeof contactMatchInput>;

export const createInviteInput = z
  .object({
    phone: z.string().trim().min(7).max(24).optional(),
    name: z.string().trim().min(1).max(60).optional(),
  })
  .refine((value) => !value.phone || !!value.name, {
    path: ["name"],
    message: "Add a name for this person",
  });

export type CreateInviteInput = z.input<typeof createInviteInput>;

export const createPlaceholderFriendInput = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(7).max(24),
  currency: currencyCode,
});
export type CreatePlaceholderFriendInput = z.input<typeof createPlaceholderFriendInput>;
