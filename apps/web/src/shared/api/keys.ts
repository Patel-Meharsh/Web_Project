export const queryKeys = {
  session: ["session"] as const,
  ledgers: ["ledgers"] as const,
  ledger: (ledgerId: string) => ["ledgers", ledgerId] as const,
  entries: (ledgerId: string) => ["entries", ledgerId] as const,
  balances: (ledgerId: string) => ["balances", ledgerId] as const,
  activity: ["activity"] as const,
  recurring: ["recurring-rules"] as const,
};
