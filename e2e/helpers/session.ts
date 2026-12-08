import { expect, type Page } from "@playwright/test";
import { waitForOtp } from "./sms";

/** A fresh 10-digit Indian mobile number per call, so reruns never collide or hit rate limits. */
export function freshPhone() {
  const digits = `${Date.now()}${Math.floor(Math.random() * 10)}`.slice(-9);
  return { national: `9${digits}`, e164: `+919${digits}` };
}

/** The real phone-OTP sign-in through the UI. Use only in auth.spec.ts; other specs load the saved session. */
export async function signInWithOtp(page: Page, phone = freshPhone()) {
  await page.goto("/login");
  await page.getByLabel("Phone number").fill(phone.national);
  const sentAfter = new Date();
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("One-time code").fill(await waitForOtp(phone.e164, sentAfter));
  await expect(page.getByRole("region", { name: "Ledgers" })).toBeVisible();
  return phone;
}

export const runId = () => Date.now().toString(36).slice(-6);
