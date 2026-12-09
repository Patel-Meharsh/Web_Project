import { createClient } from "@supabase/supabase-js";
import { SNIFF_BYTES } from "./attachment-verify";
import type { AppDeps } from "./context";

export const ATTACHMENTS_BUCKET = "attachments";

export function createSupabaseStorage(url: string, serviceRoleKey: string): AppDeps["storage"] {
  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    async createUploadUrl(path) {
      const { data, error } = await supabase.storage
        .from(ATTACHMENTS_BUCKET)
        .createSignedUploadUrl(path);
      if (error) throw error;
      return data;
    },
    async createReadUrl(path, expiresInSeconds) {
      const { data, error } = await supabase.storage
        .from(ATTACHMENTS_BUCKET)
        .createSignedUrl(path, expiresInSeconds);
      if (error) throw error;
      return data.signedUrl;
    },
    async inspect(path) {
      const { data, error } = await supabase.storage
        .from(ATTACHMENTS_BUCKET)
        .createSignedUrl(path, 60);
      if (error) throw error;

      const res = await fetch(data.signedUrl, { headers: { range: `bytes=0-${SNIFF_BYTES - 1}` } });
      if (res.status === 400 || res.status === 404) {
        await res.body?.cancel();
        return null;
      }
      if (res.status === 416) {
        // Range not satisfiable: the object exists but is empty.
        await res.body?.cancel();
        return { size: 0, mime: res.headers.get("content-type") ?? "", head: new Uint8Array() };
      }
      if (!res.ok) throw new Error(`storage inspect failed: ${res.status}`);

      const total = res.status === 206 ? res.headers.get("content-range")?.split("/")[1] : null;
      const rawSize = total ?? res.headers.get("content-length");
      const size = rawSize !== null && /^\d+$/.test(rawSize) ? Number(rawSize) : Number.NaN;
      const head = new Uint8Array(await readHead(res, SNIFF_BYTES));
      return {
        size: Number.isFinite(size) ? size : -1,
        mime: res.headers.get("content-type") ?? "",
        head,
      };
    },
  };
}

/** Reads at most `limit` bytes, so a server that ignores Range cannot make us buffer the file. */
async function readHead(res: Response, limit: number): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const out = new Uint8Array(limit);
  let n = 0;
  while (n < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = value.subarray(0, limit - n);
    out.set(chunk, n);
    n += chunk.length;
  }
  await reader.cancel();
  return out.subarray(0, n);
}
