import { describe, expect, it } from "vitest";

import { isSameOrigin, normalizeOrigin } from "./origin";

const origin = "https://app.cashflow.example";

describe("isSameOrigin", () => {
  it.each([origin, `${origin}/`, `${origin}/ledger/1`, `${origin}?tab=1`, `${origin}#top`])(
    "accepts %s",
    (url) => expect(isSameOrigin(url, origin)).toBe(true),
  );

  it.each([
    "https://app.cashflow.example.evil.com/",
    "https://app.cashflow.example:8443/",
    "http://app.cashflow.example/",
    "https://evil.com/?next=https://app.cashflow.example/",
    "upi://pay?pa=a@b",
  ])("rejects %s", (url) => expect(isSameOrigin(url, origin)).toBe(false));
});

describe("normalizeOrigin", () => {
  it("drops trailing slashes", () => {
    expect(normalizeOrigin("http://192.168.1.20:5173/")).toBe("http://192.168.1.20:5173");
  });
});
