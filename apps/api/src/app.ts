import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import type { AppDeps, AppEnv } from "./context";
import { requireUser } from "./http";
import { activityRoutes } from "./routes/activity";
import { contactRoutes } from "./routes/contacts";
import { inviteRoutes } from "./routes/invites";
import { attachmentRoutes } from "./routes/attachments";
import { entryRoutes } from "./routes/entries";
import { ledgerRoutes } from "./routes/ledgers";
import { profileRoutes } from "./routes/profile";
import { recurringRoutes } from "./routes/recurring";

export function createApp(deps: AppDeps) {
  const authed = requireUser(deps.auth);
  const app = new Hono<AppEnv>()
    .basePath("/api")
    .use(cors({ origin: deps.webOrigin, credentials: true }))
    .get("/health", (c) => c.json({ ok: true }, 200))
    .on(["GET", "POST"], "/auth/*", (c) => deps.auth.handler(c.req.raw))
    .use("/ledgers/*", authed)
    .use("/attachments/*", authed)
    .use("/activity/*", authed)
    .use("/contacts/*", authed)
    .use("/invites/*", authed)
    .use("/profile/*", authed)
    .use("/recurring", authed)
    .use("/recurring/*", authed)
    .route("/ledgers", ledgerRoutes(deps))
    .route("/ledgers", entryRoutes(deps))
    .route("/attachments", attachmentRoutes(deps))
    .route("/activity", activityRoutes(deps))
    .route("/contacts", contactRoutes(deps))
    .route("/invites", inviteRoutes(deps))
    .route("/profile", profileRoutes(deps))
    .route("/recurring", recurringRoutes(deps));

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ error: err.message }, err.status);
    }
    console.error(err);
    return c.json({ error: "internal_error" }, 500);
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;
export type { AppDeps, SessionUser } from "./context";
