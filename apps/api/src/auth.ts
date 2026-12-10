import { betterAuth } from "better-auth";
import type { SocialProviders } from "better-auth/social-providers";
import { phoneNumber } from "better-auth/plugins";
import type { Kysely } from "kysely";
import type { Pool } from "pg";
import type { DB } from "./db/types";
import type { Env } from "./env";
import type { SmsSender } from "./sms";

type AuthEnv = Pick<
  Env,
  | "BETTER_AUTH_SECRET"
  | "BETTER_AUTH_URL"
  | "WEB_ORIGIN"
  | "GOOGLE_CLIENT_ID"
  | "GOOGLE_CLIENT_SECRET"
  | "APPLE_CLIENT_ID"
  | "APPLE_CLIENT_SECRET"
  | "APPLE_APP_BUNDLE_IDENTIFIER"
>;

function socialProviders(env: AuthEnv): SocialProviders {
  const providers: SocialProviders = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }
  if (env.APPLE_CLIENT_ID && env.APPLE_CLIENT_SECRET) {
    providers.apple = {
      clientId: env.APPLE_CLIENT_ID,
      clientSecret: env.APPLE_CLIENT_SECRET,
      appBundleIdentifier: env.APPLE_APP_BUNDLE_IDENTIFIER,
    };
  }
  return providers;
}

export function createAuth(opts: { env: AuthEnv; pool: Pool; db: Kysely<DB>; sms: SmsSender }) {
  const { env, pool, db, sms } = opts;
  const social = socialProviders(env);
  return betterAuth({
    database: pool,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    trustedOrigins: social.apple ? [env.WEB_ORIGIN, "https://appleid.apple.com"] : [env.WEB_ORIGIN],
    socialProviders: social,
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/phone-number/send-otp": { window: 3600, max: 5 },
        "/phone-number/verify": { window: 900, max: 5 },
      },
    },
    plugins: [
      phoneNumber({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        sendOTP: ({ phoneNumber, code }) => sms.sendOtp(phoneNumber, code),
        signUpOnVerification: {
          getTempEmail: (phone) => `${phone.replace(/\D/g, "")}@phone.cashflow.invalid`,
        },
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await db
              .insertInto("profiles")
              .values({ id: user.id, name: user.name, avatar_url: user.image ?? null })
              .onConflict((oc) => oc.column("id").doNothing())
              .execute();
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
