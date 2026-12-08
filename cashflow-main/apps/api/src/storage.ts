import { createClient } from "@supabase/supabase-js";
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
  };
}
