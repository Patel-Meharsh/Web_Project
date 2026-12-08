import type { FileRef } from "@cashflow/bridge";
import { File } from "expo-file-system";

export async function toFileRef(uri: string, name: string, mimeType: string): Promise<FileRef> {
  const file = new File(uri);
  const base64 = await file.base64();
  return { name, mimeType, size: file.size, dataUrl: `data:${mimeType};base64,${base64}` };
}
