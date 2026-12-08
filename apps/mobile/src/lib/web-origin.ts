import Constants from "expo-constants";

import { isSameOrigin, normalizeOrigin } from "@/lib/origin";

const configured: unknown = Constants.expoConfig?.extra?.webUrl;
if (typeof configured !== "string") {
  throw new Error("extra.webUrl is missing from the app config");
}

export const WEB_ORIGIN = normalizeOrigin(configured);

export function webUrl(path: string): string {
  return `${WEB_ORIGIN}${path}`;
}

export function isWebOriginUrl(url: string): boolean {
  return isSameOrigin(url, WEB_ORIGIN);
}
