import { profileOutput, profileUpdateInput } from "@cashflow/shared";
import { Hono } from "hono";
import type { AppDeps, AppEnv } from "../context";
import { validate } from "../http";
import { mergePhonePlaceholders } from "./invites";

const normalizePhone = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

const DEFAULT_CATEGORIES = [
  { name: "Salary", type: "inflow" as const, icon: "💰", color: "green" },
  { name: "Food & Drinks", type: "outflow" as const, icon: "🍽️", color: "orange" },
  { name: "Groceries", type: "outflow" as const, icon: "🛒", color: "pink" },
  { name: "Rent", type: "outflow" as const, icon: "🏠", color: "purple" },
  { name: "Travel", type: "outflow" as const, icon: "✈️", color: "blue" },
  { name: "Bills", type: "outflow" as const, icon: "🧾", color: "teal" },
  { name: "Savings", type: "savings" as const, icon: "🐷", color: "green" },
];

export function profileRoutes({ db }: AppDeps) {
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const userId = c.get("user").id;
      const profile = await db
        .selectFrom("profiles as p")
        .innerJoin("user as u", "u.id", "p.id")
        .select([
          "p.name",
          "p.default_currency",
          "p.avatar_url",
          "p.onboarding_completed",
          "p.consent_at",
          "p.upi_id",
          "u.phoneNumber",
        ])
        .where("p.id", "=", userId)
        .executeTakeFirstOrThrow();

      return c.json(
        profileOutput.parse({
          profile: {
            name: profile.name,
            defaultCurrency: profile.default_currency,
            avatarUrl: profile.avatar_url,
            onboardingComplete: profile.onboarding_completed,
            consentAt: profile.consent_at?.toISOString() ?? null,
            phoneNumber: profile.phoneNumber,
            upiId: profile.upi_id,
          },
        }),
      );
    })
    .patch("/", validate("json", profileUpdateInput), async (c) => {
      const userId = c.get("user").id;
      const input = c.req.valid("json");
      await db.transaction().execute(async (trx) => {
        const current = await trx
          .selectFrom("profiles")
          .select("onboarding_completed")
          .where("id", "=", userId)
          .forUpdate()
          .executeTakeFirstOrThrow();

        await trx
          .updateTable("profiles")
          .set({
            name: input.name,
            default_currency: input.defaultCurrency,
            onboarding_completed: true,
            consent_at: new Date(),
            ...(input.upiId !== undefined ? { upi_id: input.upiId } : {}),
          })
          .where("id", "=", userId)
          .execute();

        await trx.updateTable("user").set({ name: input.name }).where("id", "=", userId).execute();
        const account = await trx
          .selectFrom("user")
          .select("phoneNumber")
          .where("id", "=", userId)
          .executeTakeFirst();
        const phone = account?.phoneNumber ? normalizePhone(account.phoneNumber) : "";
        if (phone.length >= 7) await mergePhonePlaceholders(trx, phone, userId);

        if (!current.onboarding_completed) {
          for (const category of DEFAULT_CATEGORIES) {
            const created = await trx
              .insertInto("ledgers")
              .values({
                kind: "category",
                name: category.name,
                currency: input.defaultCurrency,
                icon: category.icon,
                color: category.color,
                category_type: category.type,
                owner_id: userId,
              })
              .returning("id")
              .executeTakeFirstOrThrow();

            await trx
              .insertInto("ledger_members")
              .values({
                ledger_id: created.id,
                profile_id: userId,
                role: "owner",
              })
              .execute();
          }
        }
      });

      const profile = await db
        .selectFrom("profiles as p")
        .innerJoin("user as u", "u.id", "p.id")
        .select([
          "p.name",
          "p.default_currency",
          "p.avatar_url",
          "p.onboarding_completed",
          "p.consent_at",
          "p.upi_id",
          "u.phoneNumber",
        ])
        .where("p.id", "=", userId)
        .executeTakeFirstOrThrow();

      return c.json(
        profileOutput.parse({
          profile: {
            name: profile.name,
            defaultCurrency: profile.default_currency,
            avatarUrl: profile.avatar_url,
            onboardingComplete: profile.onboarding_completed,
            consentAt: profile.consent_at?.toISOString() ?? null,
            phoneNumber: profile.phoneNumber,
            upiId: profile.upi_id,
          },
        }),
      );
    });
}
