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
