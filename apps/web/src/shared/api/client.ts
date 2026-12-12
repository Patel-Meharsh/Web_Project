import type {
  ActivityPage,
  Attachment,
  CreateEntryInput,
  UpdateEntryInput,
  CreateLedgerInput,
  UpdateCategoryInput,
  UpdateGroupInput,
  EntriesPage,
  Entry,
  EntryHistory,
  LedgerDetail,
  LedgerListItem,
  MemberBalance,
  Transfer,
  ProfileOutput,
  ProfileUpdateInput,
  CreateRecurringRuleInput,
  UpdateRecurringRuleInput,
  ContactSearchPerson,
  ContactMatchInput,
  ContactPreview,
  CreateInviteInput,
  CreatePlaceholderFriendInput,
  CreatePlaceholderInvite,
  InviteDetails,
  RecurringRule,
} from "@cashflow/shared";
import type { Session } from "./session";

export type CategoryPeriod = "this-month" | "last-month" | "three-months" | "this-year" | "custom";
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
    list(
      period?: CategoryPeriod,
      range?: { from?: string; to?: string },
    ): Promise<LedgerListItem[]>;
    get(ledgerId: string): Promise<LedgerDetail>;
    create(input: CreateLedgerInput): Promise<LedgerDetail>;
    updateCategory(ledgerId: string, input: UpdateCategoryInput): Promise<LedgerDetail>;
    updateGroup(ledgerId: string, input: UpdateGroupInput): Promise<LedgerDetail>;
    setMemberRole(ledgerId: string, memberId: string, role: "owner" | "member"): Promise<void>;
    removeGroupMember(ledgerId: string, memberId: string): Promise<void>;
    leaveGroup(ledgerId: string): Promise<void>;
    deleteGroup(ledgerId: string): Promise<void>;
    clearGroup(ledgerId: string, confirmBalanceLoss: boolean): Promise<void>;
    archiveCategory(ledgerId: string): Promise<{ name: string; entryCount: number }>;
    restoreCategory(ledgerId: string): Promise<void>;
    removeFriend(ledgerId: string): Promise<void>;
    markRead(ledgerId: string): Promise<void>;
    balances(ledgerId: string): Promise<LedgerBalances>;
  };
  entries: {
    list(ledgerId: string, query?: PageQuery): Promise<EntriesPage>;
    create(
      input: CreateEntryInput,
    ): Promise<Entry & { budgetAlerts: { threshold: 80 | 100; budget: bigint; spent: bigint }[] }>;
    update(ledgerId: string, entryId: string, input: UpdateEntryInput): Promise<Entry>;
    history(ledgerId: string, entryId: string): Promise<EntryHistory["revisions"]>;
    deleted(ledgerId: string): Promise<Entry[]>;
    delete(ledgerId: string, entryId: string): Promise<void>;
    restore(ledgerId: string, entryId: string): Promise<void>;
    clear(ledgerId: string): Promise<{ count: number; deletedAt: string }>;
    restoreClear(ledgerId: string, deletedAt: string): Promise<number>;
    clearChat(ledgerId: string): Promise<void>;
  };
  contacts: {
    search(query: string): Promise<ContactSearchPerson[]>;
    match(phones: ContactMatchInput["phones"]): Promise<ContactSearchPerson[]>;
    get(profileId: string): Promise<ContactPreview>;
    save(profileId: string): Promise<void>;
  };
  invites: {
    create(
      ledgerId: string,
      input?: CreateInviteInput,
    ): Promise<{ code: string; expiresAt: string; ledgerId: string; url: string }>;
    createFriend(input: CreatePlaceholderFriendInput): Promise<CreatePlaceholderInvite>;
    get(code: string): Promise<InviteDetails>;
    accept(code: string): Promise<{ accepted: boolean; ledgerId: string }>;
    revoke(ledgerId: string): Promise<void>;
  };
  recurring: {
    list(): Promise<RecurringRule[]>;
    create(input: CreateRecurringRuleInput): Promise<RecurringRule>;
    update(id: string, input: UpdateRecurringRuleInput): Promise<RecurringRule>;
    delete(id: string): Promise<void>;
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
