import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SNIFF_BYTES } from "./attachment-verify";

const { createSignedUrl } = vi.hoisted(() => ({ createSignedUrl: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    storage: { from: () => ({ createSignedUrl, createSignedUploadUrl: vi.fn() }) },
  }),
}));

const { createSupabaseStorage } = await import("./storage");

const SIGNED = "http://storage.test/object/sign/attachments/p?token=t";
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

/** A body that records whether the consumer cancelled it, like a stream of an unbounded file. */
function endlessBody(first: Uint8Array) {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(first);
    },
    cancel() {
      cancelled = true;
    },
  });
  return { body, wasCancelled: () => cancelled };
}

describe("createSupabaseStorage().inspect", () => {
  const storage = createSupabaseStorage("http://supabase.test", "service-key");
  const fetchMock = vi.fn();

  beforeEach(() => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: SIGNED }, error: null });
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("requests only the first bytes and reads the total size from Content-Range", async () => {
    fetchMock.mockResolvedValue(
      new Response(PNG, {
        status: 206,
        headers: { "content-range": "bytes 0-31/123456", "content-type": "image/png" },
      }),
    );

    const stored = await storage.inspect("ledger/a/b/c.png");

    expect(createSignedUrl).toHaveBeenCalledWith("ledger/a/b/c.png", 60);
    expect(fetchMock).toHaveBeenCalledWith(SIGNED, {
      headers: { range: `bytes=0-${SNIFF_BYTES - 1}` },
    });
    expect(stored).toEqual({ size: 123456, mime: "image/png", head: PNG });
  });

  it("uses Content-Length when the server ignores Range and answers 200", async () => {
    fetchMock.mockResolvedValue(
      new Response(PNG, {
        status: 200,
        headers: { "content-length": String(PNG.length), "content-type": "image/png" },
      }),
    );

    expect(await storage.inspect("p")).toMatchObject({ size: PNG.length, head: PNG });
  });

  it("never buffers more than the sniff window and cancels the stream", async () => {
    const { body, wasCancelled } = endlessBody(new Uint8Array(100).fill(7));
    fetchMock.mockResolvedValue(
      new Response(body, { status: 200, headers: { "content-length": "9999999" } }),
    );

    const stored = await storage.inspect("p");

    expect(stored?.head).toHaveLength(SNIFF_BYTES);
    expect(stored?.size).toBe(9999999);
    expect(wasCancelled()).toBe(true);
  });

  it("returns an empty head for a short object", async () => {
    fetchMock.mockResolvedValue(
      new Response(Uint8Array.of(0xff, 0xd8), {
        status: 206,
        headers: { "content-range": "bytes 0-1/2", "content-type": "image/jpeg" },
      }),
    );

    expect(await storage.inspect("p")).toEqual({
      size: 2,
      mime: "image/jpeg",
      head: Uint8Array.of(0xff, 0xd8),
    });
  });

  it("reports an empty object (416 Range Not Satisfiable) as size 0", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 416 }));

    expect(await storage.inspect("p")).toEqual({ size: 0, mime: "", head: new Uint8Array() });
  });

  it.each([400, 404])("returns null when storage answers %i (nothing uploaded)", async (status) => {
    fetchMock.mockResolvedValue(new Response("{}", { status }));

    expect(await storage.inspect("p")).toBeNull();
  });

  it("returns size -1 when no size header is present, so verification fails closed", async () => {
    fetchMock.mockResolvedValue(new Response(PNG, { status: 200 }));

    expect((await storage.inspect("p"))?.size).toBe(-1);
  });

  it("returns size -1 for a non-numeric Content-Range total such as '*'", async () => {
    fetchMock.mockResolvedValue(
      new Response(PNG, { status: 206, headers: { "content-range": "bytes 0-31/*" } }),
    );

    expect((await storage.inspect("p"))?.size).toBe(-1);
  });

  it("throws on unexpected storage errors instead of treating them as missing", async () => {
    fetchMock.mockResolvedValue(new Response("boom", { status: 500 }));

    await expect(storage.inspect("p")).rejects.toThrow(/500/);
  });

  it("throws when the signed URL cannot be created", async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: new Error("denied") });

    await expect(storage.inspect("p")).rejects.toThrow("denied");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
