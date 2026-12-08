import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

/** Same file the API's dev SMS sender writes to (SMS_OUTBOX_FILE, set by `pnpm stack setup`). */
const OUTBOX =
  process.env.E2E_SMS_OUTBOX ??
  fileURLToPath(new URL("../../.dev/sms-outbox.jsonl", import.meta.url));

type Sms = { to: string; code: string; sentAt: string };

async function readOutbox(): Promise<Sms[]> {
  const text = await readFile(OUTBOX, "utf8").catch(() => "");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Sms);
}

/** Waits for an OTP sent to `to` after `since` and returns the real code. */
export async function waitForOtp(to: string, since: Date): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        code = (await readOutbox())
          .filter((m) => m.to === to && new Date(m.sentAt) >= since)
          .at(-1)?.code;
        return code;
      },
      { message: `no OTP for ${to} in ${OUTBOX}; is SMS_OUTBOX_FILE set in apps/api/.env?` },
    )
    .toMatch(/^\d{6}$/);
  return code!;
}
