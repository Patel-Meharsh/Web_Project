export function normalizeOrigin(url: string): string {
  return url.replace(/\/+$/, "");
}

export function isSameOrigin(url: string, origin: string): boolean {
  return url === origin || ["/", "?", "#"].some((next) => url.startsWith(`${origin}${next}`));
}
