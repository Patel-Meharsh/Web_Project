import type {
  ActivityPage,
  Attachment,
  CreateEntryInput,
  CreateLedgerInput,
  EntriesPage,
  Entry,
  LedgerDetail,
  LedgerListItem,
  MemberBalance,
  Transfer,
  ProfileOutput,
  ProfileUpdateInput,
} from "@cashflow/shared";
import type { Session } from "./session";

export type PageQuery = { before?: string | null; limit?: number };

export type LedgerBalances = { balances: MemberBalance[]; transfers: Transfer[] };

export interface ApiClient {
  auth: {
    getSession(): Promise<Session | null>;
    sendOtp(phoneNumber: string): Promise<void>;
    verifyOtp(phoneNumber: string, code: string, updatePhoneNumber?: boolean): Promise<Session>;
    signInSocial(provider: "google" | "apple", callbackURL: string): Promise<string>;
    signOut(): Promise<void>;
  };
  profile: {
    get(): Promise<ProfileOutput["profile"]>;
    update(input: ProfileUpdateInput): Promise<ProfileOutput["profile"]>;
  };
  ledgers: {
    list(): Promise<LedgerListItem[]>;
    get(ledgerId: string): Promise<LedgerDetail>;
    create(input: CreateLedgerInput): Promise<LedgerDetail>;
    markRead(ledgerId: string): Promise<void>;
    balances(ledgerId: string): Promise<LedgerBalances>;
  };
  entries: {
    list(ledgerId: string, query?: PageQuery): Promise<EntriesPage>;
    create(input: CreateEntryInput): Promise<Entry>;
  };
  attachments: {
    upload(ledgerId: string, file: File): Promise<Attachment>;
  };
  activity: {
    list(query?: PageQuery): Promise<ActivityPage>;
  };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
