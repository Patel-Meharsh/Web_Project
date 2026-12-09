import { describe, expect, it } from "vitest";
import { sniffMime, verifyStoredObject, type StoredObject } from "./attachment-verify";

const bytes = (...b: number[]) => Uint8Array.from(b);
const text = (s: string, pad = 0) =>
  Uint8Array.from([...s].map((ch) => ch.charCodeAt(0)).concat(Array(pad).fill(0)));

const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10);
const PDF = text("%PDF-1.7\n");
const WEBP = Uint8Array.from([...text("RIFF"), 1, 2, 3, 4, ...text("WEBPVP8 ")]);
const HEIC = Uint8Array.from([0, 0, 0, 24, ...text("ftypheic"), 0, 0, 0, 0]);

const stored = (head: Uint8Array, mime: string, size = 1234): StoredObject => ({
  head,
  mime,
  size,
});

describe("sniffMime", () => {
  it.each([
    ["image/png", PNG],
    ["image/jpeg", JPEG],
    ["application/pdf", PDF],
    ["image/webp", WEBP],
    ["image/heic", HEIC],
  ])("recognises %s", (mime, head) => {
    expect(sniffMime(head)).toBe(mime);
  });

  it.each([
    ["an HTML document", text("<html><script>alert(1)</script>")],
    ["a Windows executable", text("MZ\x90\x00")],
    ["an empty body", new Uint8Array()],
    ["a truncated PNG signature", bytes(0x89, 0x50, 0x4e)],
  ])("rejects %s", (_name, head) => {
    expect(sniffMime(head)).toBeNull();
  });
});

describe("verifyStoredObject", () => {
  const expected = { mime: "image/png", size: 1234 };

  it("accepts a matching upload (size may arrive as a bigint string)", () => {
    expect(verifyStoredObject(stored(PNG, "image/png"), expected)).toEqual({ ok: true });
    expect(verifyStoredObject(stored(PNG, "image/png"), { ...expected, size: "1234" })).toEqual({
      ok: true,
    });
  });

  it("tolerates content-type parameters and casing", () => {
    expect(verifyStoredObject(stored(PNG, "IMAGE/PNG; charset=binary"), expected).ok).toBe(true);
  });

  it("rejects an upload that never happened", () => {
    expect(verifyStoredObject(null, expected)).toEqual({
      ok: false,
      reason: "file was not uploaded",
    });
  });

  it("rejects an empty or oversized object", () => {
    expect(verifyStoredObject(stored(PNG, "image/png", 0), expected).ok).toBe(false);
    const big = stored(PNG, "image/png", 10 * 1024 * 1024 + 1);
    expect(verifyStoredObject(big, { ...expected, size: big.size })).toMatchObject({
      reason: "file is too large",
    });
  });

  it("rejects a size that differs from what was declared", () => {
    expect(verifyStoredObject(stored(PNG, "image/png", 99), expected)).toMatchObject({
      ok: false,
      reason: "file size does not match",
    });
  });

  it("rejects content that is not an allowed type even with a spoofed content-type", () => {
    const html = stored(text("<html>"), "image/png");
    expect(verifyStoredObject(html, expected)).toMatchObject({
      ok: false,
      reason: "file type is not supported",
    });
  });

  it("rejects content whose real type differs from the declared one", () => {
    expect(verifyStoredObject(stored(PDF, "application/pdf"), expected)).toMatchObject({
      ok: false,
      reason: "file content does not match type",
    });
  });

  it("rejects an object whose stored content-type disagrees with its bytes", () => {
    expect(verifyStoredObject(stored(PNG, "text/html"), expected)).toMatchObject({
      ok: false,
      reason: "file content does not match type",
    });
  });
});
