import { uploadUrlInput, type uploadUrlOutput } from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps, AppEnv } from "../context";
import { requireMember, validate } from "../http";

const READ_URL_TTL_SECONDS = 300;

const safeFileName = (name: string) => name.replace(/[^\w.-]+/g, "_").slice(-100);

export function attachmentRoutes({ db, storage }: AppDeps) {
  return new Hono<AppEnv>()
    .post("/upload-url", validate("json", uploadUrlInput), async (c) => {
      const input = c.req.valid("json");
      const userId = c.get("user").id;
      const id = crypto.randomUUID();
      const path = `ledger/${input.ledgerId}/${id}/${safeFileName(input.fileName)}`;

      await db.transaction().execute(async (trx) => {
        await requireMember(trx, input.ledgerId, userId);
        await trx
          .insertInto("attachments")
          .values({
            id,
            ledger_id: input.ledgerId,
            storage_path: path,
            mime: input.mime,
            size: input.size,
            width: input.width ?? null,
            height: input.height ?? null,
            uploaded_by: userId,
          })
          .execute();
      });

      const upload = await storage.createUploadUrl(path);
      const body: z.input<typeof uploadUrlOutput> = {
        attachmentId: id,
        path: upload.path,
        signedUrl: upload.signedUrl,
        token: upload.token,
      };
      return c.json(body, 201);
    })

    .get("/:id/file", validate("param", z.object({ id: z.uuid() })), async (c) => {
      const { id } = c.req.valid("param");
      const path = await db.transaction().execute(async (trx) => {
        const attachment = await trx
          .selectFrom("attachments")
          .select(["ledger_id", "storage_path", "entry_id", "uploaded_by"])
          .where("id", "=", id)
          .executeTakeFirst();
        if (!attachment) throw new HTTPException(404, { message: "attachment not found" });
        const userId = c.get("user").id;
        await requireMember(trx, attachment.ledger_id, userId);
        // Until it is linked to an entry the file has not been verified; only its uploader sees it.
        if (attachment.entry_id === null && attachment.uploaded_by !== userId) {
          throw new HTTPException(404, { message: "attachment not found" });
        }
        return attachment.storage_path;
      });
      const url = await storage.createReadUrl(path, READ_URL_TTL_SECONDS);
      c.header("cache-control", `private, max-age=${READ_URL_TTL_SECONDS - 60}`);
      return c.redirect(url, 302);
    });
}
