import { type ATTACHMENT_MIME_TYPES, MAX_ATTACHMENT_SIZE_BYTES } from "@cashflow/shared";

/** What the storage layer reports about an object that was actually uploaded. */
export interface StoredObject {
  /** Total size in bytes as stored. */
  size: number;
  /** Content-Type the object was stored with. */
  mime: string;
  /** First bytes of the object, enough to read a file signature. */
  head: Uint8Array;
}

/** Bytes of the object the server reads to sniff its type. */
export const SNIFF_BYTES = 32;

type Mime = (typeof ATTACHMENT_MIME_TYPES)[number];

const startsWith = (head: Uint8Array, sig: number[], offset = 0) =>
  head.length >= offset + sig.length && sig.every((b, i) => head[offset + i] === b);

const ascii = (head: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...head.slice(start, end));

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);

/** Detects the type from file signatures only; never trusts a client-supplied label. */
export function sniffMime(head: Uint8Array): Mime | null {
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP") return "image/webp";
  if (ascii(head, 4, 8) === "ftyp" && HEIC_BRANDS.has(ascii(head, 8, 12))) return "image/heic";
  if (ascii(head, 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

/**
 * Checks an uploaded object against what the API recorded when it issued the upload URL.
 * The recorded values came from the client; this is the first time the server sees the bytes.
 */
export function verifyStoredObject(
  stored: StoredObject | null,
  expected: { mime: string; size: number | string },
): VerifyResult {
  if (!stored) return { ok: false, reason: "file was not uploaded" };

  const expectedSize = Number(expected.size);
  if (stored.size <= 0) return { ok: false, reason: "file is empty" };
  if (stored.size > MAX_ATTACHMENT_SIZE_BYTES) return { ok: false, reason: "file is too large" };
  if (stored.size !== expectedSize) return { ok: false, reason: "file size does not match" };

  const sniffed = sniffMime(stored.head);
  if (!sniffed) return { ok: false, reason: "file type is not supported" };
  if (sniffed !== expected.mime) return { ok: false, reason: "file content does not match type" };
  if (stored.mime.split(";")[0]!.trim().toLowerCase() !== sniffed) {
    return { ok: false, reason: "file content does not match type" };
  }
  return { ok: true };
}
