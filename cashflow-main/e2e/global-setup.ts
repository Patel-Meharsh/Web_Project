import { BASE_URL } from "./playwright.config";

export default async function globalSetup() {
  const res = await fetch(`${BASE_URL}/api/health`).catch(() => null);
  if (!res?.ok) {
    throw new Error(`Stack not reachable at ${BASE_URL}/api/health. Start it with: pnpm stack up`);
  }
}
