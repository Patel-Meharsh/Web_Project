import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export interface SmsSender {
  sendOtp(phoneNumber: string, code: string): Promise<void>;
}

/**
 * Development sender: logs the code and, when `outboxFile` is set, appends it as a JSON line
 * so e2e tests can read the real code the way they would read mail from Mailpit.
 */
export function devSmsSender(outboxFile?: string, nodeEnv = "development"): SmsSender {
  return {
    async sendOtp(phoneNumber, code) {
      if (nodeEnv === "production") {
        throw new Error("Production SMS delivery is not configured. Refusing to log a live OTP.");
      }
      console.info(`[sms:dev] OTP for ${phoneNumber}: ${code}`);
      if (!outboxFile) return;
      await mkdir(dirname(outboxFile), { recursive: true });
      const line = JSON.stringify({ to: phoneNumber, code, sentAt: new Date().toISOString() });
      await appendFile(outboxFile, `${line}\n`);
    },
  };
}

// TODO: India SMS provider (DLT-registered template) implementing SmsSender for production.
