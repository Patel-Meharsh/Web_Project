import { expect, test } from "@playwright/test";
import { SESSION_FILE } from "../playwright.config";
import { query } from "../helpers/db";
import { signInWithOtp } from "../helpers/session";

test("phone OTP sign-in creates a verified user and a session", async ({ page }) => {
  const phone = await signInWithOtp(page);

  const session = await page.request.get("/api/auth/get-session");
  expect(session.ok()).toBe(true);
  const body = (await session.json()) as { user: { id: string; phoneNumber: string } };
  expect(body.user.phoneNumber).toBe(phone.e164);

  const [user] = await query<{ phoneNumberVerified: boolean }>(
    `select "phoneNumberVerified" from public."user" where id = $1`,
    [body.user.id],
  );
  expect(user?.phoneNumberVerified).toBe(true);

  await page.context().storageState({ path: SESSION_FILE });
});


test("new user completes profile setup and receives default categories once", async ({ page }) => {
  await signInWithOtp(page);
  await page.goto("/");

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Full name").fill("Cashflow Test User");
  await page.getByRole("combobox", { name: "Search default currency" }).fill("USD");
  await page.getByText("I agree to the Terms of Service and Privacy Policy.").click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/money$/);
  const sessionResponse = await page.request.get("/api/auth/get-session");
  expect(sessionResponse.ok()).toBe(true);
  const session = (await sessionResponse.json()) as { user: { id: string } };

  const [profile] = await query<{ default_currency: string; onboarding_completed: boolean }>(
    "select default_currency, onboarding_completed from public.profiles where id = $1",
    [session.user.id],
  );
  expect(profile?.default_currency).toBe("USD");
  expect(profile?.onboarding_completed).toBe(true);

  const [categories] = await query<{ count: string }>(
    "select count(*)::text as count from public.ledgers where owner_id = $1 and kind = 'category'",
    [session.user.id],
  );
  expect(categories?.count).toBe("7");

  await page.reload();
  await expect(page).toHaveURL(/\/money$/);
  const [categoriesAfterReload] = await query<{ count: string }>(
    "select count(*)::text as count from public.ledgers where owner_id = $1 and kind = 'category'",
    [session.user.id],
  );
  expect(categoriesAfterReload?.count).toBe("7");
});
