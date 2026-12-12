import {
  activityPage,
  attachment,
  createEntryInput,
  updateEntryInput,
  recurringRule,
  createLedgerInput,
  entriesPage,
  entry as entrySchema,
  ledgerBalances,
  ledgerDetail,
  ledgerListItem,
  money,
  settleUp,
  type Attachment,
  type Entry,
  type EntryHistory,
  type RecurringRule,
} from "@cashflow/shared";
import type { z } from "zod";
import { ApiError, type ApiClient } from "../client";
import type { Session } from "../session";
import { createSeed, type MockDb, type MockLedger } from "./seed";

export type MockApiOptions = {
  latencyMs?: number;
  signedIn?: boolean;
  db?: MockDb;
};

const PAGE_SIZE = 60;

/** Sends a value through JSON and the shared schema, exactly as the HTTP client receives it. */
const overWire = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> =>
  schema.parse(
    JSON.parse(JSON.stringify(value, (_key, v: unknown) => (typeof v === "bigint" ? `${v}` : v))),
  );

export function createMockApi({
  latencyMs = 200,
  signedIn = true,
  db = createSeed(),
}: MockApiOptions = {}): ApiClient {
  const uploads = new Map<string, Attachment>();
  const archived = new Map<string, MockLedger>();
  const memberRoles = new Map<string, Map<string, "owner" | "member">>();
  const entryRevisions = new Map<string, EntryHistory["revisions"]>();
  let session: Session | null = signedIn
    ? { user: { id: db.me.id, name: db.me.name, phoneNumber: db.me.phone } }
    : null;
  let profileComplete = signedIn;
  let defaultCurrency = "INR";
  const recurring = new Map<string, RecurringRule>();
  const savedContacts = new Set<string>();
  const mockInvites = new Map<
    string,
    { ledgerId: string; phone: string | null; name: string | null; expiresAt: string }
  >();
  const deletedEntries = new Map<string, { entry: Entry; deletedAt: string }>();
  const clearedEntries = new Map<string, { entries: Entry[]; deletedAt: string }>();
  let seq = Math.max(0, ...[...db.entries.values()].flat().map((e) => Number(e.seq)));

  const wait = <T>(value: T) =>
    latencyMs > 0
      ? new Promise<T>((resolve) => setTimeout(() => resolve(value), latencyMs))
      : Promise.resolve(value);

  const requireSession = () => {
    if (!session) throw new ApiError(401, "Not signed in");
  };

  const createMockInvite = async (ledgerId: string, input: { phone?: string; name?: string }) => {
    const code = crypto.randomUUID().replace(/-/g, "");
    const expiresAt = new Date(Date.now() + 14 * 86400000).toISOString();
    mockInvites.set(code, {
      ledgerId,
      phone: input.phone ?? null,
      name: input.name ?? null,
      expiresAt,
    });
    return { code, expiresAt, ledgerId, url: window.location.origin + "/invite/" + code };
  };
  const ledgerOf = (ledgerId: string) => {
    const ledger = db.ledgers.get(ledgerId);
    if (!ledger) throw new ApiError(404, `Ledger ${ledgerId} not found`);
    return ledger;
  };

  const entriesOf = (ledgerId: string) => db.entries.get(ledgerId) ?? [];
  const nameOf = (userId: string) => db.people.get(userId)?.name ?? "Someone";

  const balancesOf = (ledger: MockLedger) => {
    const totals = new Map<string, bigint[]>(ledger.memberIds.map((id) => [id, []]));
    for (const entry of entriesOf(ledger.id)) {
      for (const share of entry.shares) {
        totals.get(share.userId)?.push(share.paid, -share.owed);
      }
    }
    return new Map([...totals].map(([id, parts]) => [id, money.sum(parts)]));
  };

  const myBalance = (ledger: MockLedger) => {
    if (ledger.kind === "category") {
      return money.sum(
        entriesOf(ledger.id).map((e) =>
          e.kind === "inflow"
            ? e.amount
            : e.kind === "outflow" || e.kind === "saving"
              ? -e.amount
              : 0n,
        ),
      );
    }
    return balancesOf(ledger).get(db.me.id) ?? 0n;
  };

  const listItem = (ledger: MockLedger) => {
    const last = entriesOf(ledger.id).at(-1);
    return overWire(ledgerListItem, {
      id: ledger.id,
      kind: ledger.kind,
      name: ledger.name,
      icon: ledger.icon,
      color: ledger.color ?? null,
      categoryType: ledger.categoryType ?? null,
      description: ledger.description ?? null,
      monthlyBudgetMinor: ledger.monthlyBudgetMinor ?? null,
      currency: ledger.currency,
      muted: false,
      pendingInvite: false,
      lastEntryAt: last?.createdAt ?? null,
      unreadCount: ledger.unreadCount,
      budgetSpentMinor: money.sum(
        entriesOf(ledger.id)
          .filter((entry) => entry.kind === "expense")
          .map((entry) => entry.amount),
      ),
      myBalance: myBalance(ledger),
      lastEntry: last ? { ...last, createdByName: nameOf(last.createdBy) } : null,
    });
  };

  const detail = (ledger: MockLedger) =>
    overWire(ledgerDetail, {
      id: ledger.id,
      kind: ledger.kind,
      name: ledger.name,
      icon: ledger.icon,
      color: ledger.color ?? null,
      categoryType: ledger.categoryType ?? null,
      description: ledger.description ?? null,
      monthlyBudgetMinor: ledger.monthlyBudgetMinor ?? null,
      currency: ledger.currency,
      muted: false,
      myBalance: myBalance(ledger),
      budgetSpentMinor: money.sum(
        entriesOf(ledger.id)
          .filter((entry) => entry.kind === "expense")
          .map((entry) => entry.amount),
      ),
      createdAt: new Date(0).toISOString(),
      members: ledger.memberIds.map((id) => ({
        ...db.people.get(id)!,
        upiId: null,
        role: id === db.me.id ? "owner" : (memberRoles.get(ledger.id)?.get(id) ?? "member"),
        isPlaceholder: false,
        invitePending: false,
      })),
    });

  const lastActivity = (ledger: MockLedger) => entriesOf(ledger.id).at(-1)?.occurredAt ?? "";

  return {
    auth: {
      getSession: () => wait(session),
      async sendOtp(phoneNumber) {
        if (!/^\+\d{10,15}$/.test(phoneNumber)) throw new ApiError(400, "Invalid phone number");
        await wait(undefined);
      },
      async verifyOtp(phoneNumber, code) {
        if (!/^\d{6}$/.test(code) || code === "000000") throw new ApiError(401, "Invalid code");
        session = { user: { id: db.me.id, name: db.me.name, phoneNumber } };
        profileComplete = false;
        return wait(session);
      },
      async signInSocial() {
        throw new ApiError(501, "Social sign-in is not available in mock mode");
      },
      async signOut() {
        session = null;
        await wait(undefined);
      },
    },
    profile: {
      async get() {
        requireSession();
        return wait({
          name: session!.user.name,
          defaultCurrency,
          avatarUrl: null,
          onboardingComplete: profileComplete,
          consentAt: null,
          phoneNumber: session!.user.phoneNumber ?? null,
          upiId: null,
        });
      },
      async update(input) {
        requireSession();
        session!.user.name = input.name;
        defaultCurrency = input.defaultCurrency;
        profileComplete = true;
        return wait({
          name: input.name,
          defaultCurrency: input.defaultCurrency,
          avatarUrl: null,
          onboardingComplete: true,
          consentAt: new Date().toISOString(),
          phoneNumber: session!.user.phoneNumber ?? null,
          upiId: input.upiId ?? null,
        });
      },
    },
    ledgers: {
      async list(_period) {
        requireSession();
        const all = [...db.ledgers.values()].sort((a, b) =>
          lastActivity(b).localeCompare(lastActivity(a)),
        );
        return wait(all.map(listItem));
      },
      async get(ledgerId) {
        requireSession();
        return wait(detail(ledgerOf(ledgerId)));
      },
      async create(input) {
        requireSession();
        const data = createLedgerInput.parse(input);
        const ledger: MockLedger = {
          id: crypto.randomUUID(),
          kind: data.kind,
          name: data.name,
          icon: data.icon ?? null,
          color: data.color ?? null,
          categoryType: data.categoryType ?? (data.kind === "category" ? "outflow" : null),
          description: data.description ?? null,
          monthlyBudgetMinor: data.monthlyBudgetMinor ? BigInt(data.monthlyBudgetMinor) : null,
          currency: data.currency,
          memberIds: [db.me.id, ...data.memberIds.filter((id) => id !== db.me.id)],
          unreadCount: 0,
        };
        db.ledgers.set(ledger.id, ledger);
        db.entries.set(ledger.id, []);
        memberRoles.set(ledger.id, new Map([[db.me.id, "owner"]]));
        return wait(detail(ledger));
      },
      async updateCategory(ledgerId, input) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "category") throw new ApiError(400, "Only categories can be edited");
        Object.assign(ledger, {
          name: input.name,
          categoryType: input.categoryType,
          icon: input.icon ?? ledger.icon,
          color: input.color ?? ledger.color,
          description: input.description ?? null,
          monthlyBudgetMinor: input.monthlyBudgetMinor ? BigInt(input.monthlyBudgetMinor) : null,
        });
        return wait(detail(ledger));
      },
      async updateGroup(ledgerId, input) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "group") throw new ApiError(400, "Only groups can be edited");
        Object.assign(ledger, {
          name: input.name,
          description: input.description ?? null,
          icon: input.icon ?? ledger.icon,
          color: input.color ?? ledger.color,
          monthlyBudgetMinor: input.monthlyBudgetMinor ? BigInt(input.monthlyBudgetMinor) : null,
        });
        return wait(detail(ledger));
      },
      async setMemberRole(ledgerId, memberId, role) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "group" || !ledger.memberIds.includes(memberId))
          throw new ApiError(404, "Member not found");
        const roles = memberRoles.get(ledgerId) ?? new Map([[db.me.id, "owner" as const]]);
        roles.set(memberId, role);
        memberRoles.set(ledgerId, roles);
        await wait(undefined);
      },
      async removeGroupMember(ledgerId, memberId) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "group") throw new ApiError(400, "Only group members can be removed");
        if ((balancesOf(ledger).get(memberId) ?? 0n) !== 0n)
          throw new ApiError(409, "Settle this member's balance first");
        ledger.memberIds = ledger.memberIds.filter((id) => id !== memberId);
        memberRoles.get(ledgerId)?.delete(memberId);
        await wait(undefined);
      },
      async leaveGroup(ledgerId) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "group") throw new ApiError(400, "Only group members can leave");
        if ((balancesOf(ledger).get(db.me.id) ?? 0n) !== 0n)
          throw new ApiError(409, "Settle your group balance first");
        const roles = memberRoles.get(ledgerId) ?? new Map([[db.me.id, "owner" as const]]);
        if (roles.get(db.me.id) === "owner") {
          const successor = ledger.memberIds.find((id) => id !== db.me.id);
          if (successor) roles.set(successor, "owner");
        }
        ledger.memberIds = ledger.memberIds.filter((id) => id !== db.me.id);
        roles.delete(db.me.id);
        memberRoles.set(ledgerId, roles);
        await wait(undefined);
      },
      async deleteGroup(ledgerId) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "group") throw new ApiError(400, "Only groups can be deleted");
        db.ledgers.delete(ledgerId);
        db.entries.delete(ledgerId);
        await wait(undefined);
      },
      async clearGroup(ledgerId, confirmBalanceLoss) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "group") throw new ApiError(400, "Only groups can be cleared");
        const hasBalance = [...balancesOf(ledger).values()].some((balance) => balance !== 0n);
        if (hasBalance && !confirmBalanceLoss)
          throw new ApiError(409, "Group balances are not zero");
        db.entries.set(ledgerId, []);
        await wait(undefined);
      },
      async archiveCategory(ledgerId) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "category") throw new ApiError(400, "Only categories can be deleted");
        archived.set(ledgerId, ledger);
        db.ledgers.delete(ledgerId);
        return wait({ name: ledger.name, entryCount: entriesOf(ledgerId).length });
      },
      async restoreCategory(ledgerId) {
        requireSession();
        const ledger = archived.get(ledgerId);
        if (!ledger) throw new ApiError(404, "Category not found");
        db.ledgers.set(ledgerId, ledger);
        archived.delete(ledgerId);
        await wait(undefined);
      },
      async removeFriend(ledgerId) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind !== "friend") throw new ApiError(400, "Only friend chats can be removed");
        db.ledgers.delete(ledgerId);
        await wait(undefined);
      },
      async markRead(ledgerId) {
        requireSession();
        ledgerOf(ledgerId).unreadCount = 0;
        await wait(undefined);
      },
      async balances(ledgerId) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        const balances = balancesOf(ledger);
        const { balances: rows } = overWire(ledgerBalances, {
          balances: [...balances].map(([userId, balance]) => ({
            userId,
            name: nameOf(userId),
            balance,
          })),
        });
        const { transfers } = overWire(settleUp, {
          transfers: money.simplifyDebts(balances),
        });
        return wait({ balances: rows, transfers });
      },
    },
    entries: {
      async list(ledgerId, { before, limit = PAGE_SIZE } = {}) {
        requireSession();
        ledgerOf(ledgerId);
        const all = entriesOf(ledgerId);
        const end = before ? all.findIndex((e) => e.seq === before) : all.length;
        const start = Math.max(0, end - limit);
        return wait(
          overWire(entriesPage, {
            entries: all.slice(start, end).toReversed(),
            nextCursor: start > 0 ? all[start]!.seq : null,
          }),
        );
      },
      async create(input) {
        requireSession();
        const data = createEntryInput.parse(input);
        const ledger = ledgerOf(data.ledgerId);
        const list = entriesOf(ledger.id);
        const existing = list.find((e) => e.id === data.idempotencyKey);
        if (existing) return wait({ ...existing, budgetAlerts: [] });
        const entry: Entry = overWire(entrySchema, {
          id: data.idempotencyKey,
          seq: String(++seq),
          ledgerId: ledger.id,
          kind: data.kind,
          amount: data.amount,
          currency: data.currency,
          occurredAt: data.occurredAt,
          note: data.note ?? null,
          categoryTag: data.categoryTag ?? null,
          createdBy: db.me.id,
          createdAt: new Date().toISOString(),
          version: 1,
          shares: data.shares,
          attachments: data.attachmentIds.flatMap((id) => uploads.get(id) ?? []),
        });
        db.entries.set(ledger.id, [...list, entry]);
        return wait({ ...entry, budgetAlerts: [] });
      },
      async history(ledgerId, entryId) {
        requireSession();
        ledgerOf(ledgerId);
        return wait(entryRevisions.get(ledgerId + ":" + entryId) ?? []);
      },
      async deleted(ledgerId) {
        requireSession();
        ledgerOf(ledgerId);
        return wait(
          [...deletedEntries.entries()]
            .filter(([key]) => key.startsWith(ledgerId + ":"))
            .map(([key, value]) => ({ ...value.entry, deletedAt: value.deletedAt })),
        );
      },
      async update(ledgerId, entryId, input) {
        requireSession();
        const data = updateEntryInput.parse(input);
        const ledger = ledgerOf(ledgerId);
        const list = entriesOf(ledgerId);
        const index = list.findIndex((entry) => entry.id === entryId);
        if (index < 0) throw new ApiError(404, "Transaction not found");
        const current = list[index]!;
        const revisionKey = ledgerId + ":" + entryId;
        const revisions = entryRevisions.get(revisionKey) ?? [];
        revisions.unshift({
          version: current.version,
          editedBy: db.me.id,
          editedByName: db.me.name,
          editedAt: new Date().toISOString(),
          snapshot: {
            amount_minor: current.amount.toString(),
            note: current.note,
            occurred_at: current.occurredAt,
            shares: current.shares,
          },
        });
        entryRevisions.set(revisionKey, revisions);
        const updated = overWire(entrySchema, {
          ...current,
          amount: data.amount,
          note: data.note,
          occurredAt: data.occurredAt ?? current.occurredAt,
          categoryTag: data.categoryTag ?? current.categoryTag,
          shares: data.shares ?? current.shares,
          version: current.version + 1,
        });
        const next = [...list];
        next[index] = updated;
        db.entries.set(ledger.id, next);
        return wait(updated);
      },
      async delete(ledgerId, entryId) {
        requireSession();
        ledgerOf(ledgerId);
        const list = entriesOf(ledgerId);
        const entry = list.find((item) => item.id === entryId);
        if (!entry) throw new ApiError(404, "Transaction not found");
        const deletedAt = new Date().toISOString();
        deletedEntries.set(`${ledgerId}:${entryId}`, { entry, deletedAt });
        db.entries.set(
          ledgerId,
          list.filter((item) => item.id !== entryId),
        );
        await wait(undefined);
      },
      async restore(ledgerId, entryId) {
        requireSession();
        ledgerOf(ledgerId);
        const key = `${ledgerId}:${entryId}`;
        const deleted = deletedEntries.get(key);
        const shared = ledgerOf(ledgerId).kind !== "category";
        if (
          !deleted ||
          Date.now() - new Date(deleted.deletedAt).getTime() > (shared ? 30 * 86400000 : 5000)
        )
          throw new ApiError(410, "Restore period has expired");
        db.entries.set(
          ledgerId,
          [...entriesOf(ledgerId), deleted.entry].sort((a, b) => Number(a.seq) - Number(b.seq)),
        );
        deletedEntries.delete(key);
        await wait(undefined);
      },
      async clear(ledgerId) {
        requireSession();
        ledgerOf(ledgerId);
        const list = entriesOf(ledgerId);
        const removed = list.filter((entry) => ["inflow", "outflow", "note"].includes(entry.kind));
        const deletedAt = new Date().toISOString();
        clearedEntries.set(ledgerId, { entries: removed, deletedAt });
        db.entries.set(
          ledgerId,
          list.filter((entry) => !removed.includes(entry)),
        );
        return wait({ count: removed.length, deletedAt });
      },
      async restoreClear(ledgerId, deletedAt) {
        requireSession();
        ledgerOf(ledgerId);
        const cleared = clearedEntries.get(ledgerId);
        if (
          !cleared ||
          cleared.deletedAt !== deletedAt ||
          Date.now() - new Date(deletedAt).getTime() > 5000
        )
          throw new ApiError(410, "Undo period has expired");
        db.entries.set(
          ledgerId,
          [...entriesOf(ledgerId), ...cleared.entries].sort(
            (a, b) => Number(a.seq) - Number(b.seq),
          ),
        );
        clearedEntries.delete(ledgerId);
        return wait(cleared.entries.length);
      },
      async clearChat(ledgerId) {
        requireSession();
        ledgerOf(ledgerId);
        await wait(undefined);
      },
    },
    contacts: {
      async search(query) {
        requireSession();
        const needle = query.toLowerCase();
        const results = [...db.people.values()].filter((person) => {
          if (person.id === db.me.id) return false;
          const shared = [...db.ledgers.values()].some(
            (ledger) => ledger.memberIds.includes(db.me.id) && ledger.memberIds.includes(person.id),
          );
          return (
            shared &&
            (person.name.toLowerCase().includes(needle) || (person.phone ?? "").includes(query))
          );
        });
        return wait(
          results.map((person) => ({
            id: person.id,
            name: person.name,
            avatarUrl: person.avatarUrl,
            phone: savedContacts.has(person.id)
              ? person.phone
              : person.phone
                ? "••••" + person.phone.slice(-4)
                : null,
            isContact: savedContacts.has(person.id),
          })),
        );
      },
      async match(phones) {
        requireSession();
        const normalize = (phone: string) => {
          const digits = phone.replace(/\D/g, "");
          return digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
        };
        const requested = new Set(phones.map(normalize));
        return wait(
          [...db.people.values()]
            .filter(
              (person) =>
                person.id !== db.me.id && person.phone && requested.has(normalize(person.phone)),
            )
            .map((person) => ({
              id: person.id,
              name: person.name,
              avatarUrl: person.avatarUrl,
              phone: person.phone,
              isContact: true,
            })),
        );
      },
      async get(profileId) {
        requireSession();
        const person = db.people.get(profileId);
        if (!person) throw new ApiError(404, "Person not found");
        const sharedGroups = [...db.ledgers.values()]
          .filter(
            (ledger) =>
              ledger.kind === "group" &&
              ledger.memberIds.includes(db.me.id) &&
              ledger.memberIds.includes(profileId),
          )
          .map((ledger) => ({ id: ledger.id, name: ledger.name }));
        return wait({
          id: person.id,
          name: person.name,
          avatarUrl: person.avatarUrl,
          phone: savedContacts.has(person.id)
            ? person.phone
            : person.phone
              ? "••••" + person.phone.slice(-4)
              : null,
          isContact: savedContacts.has(person.id),
          sharedGroups,
        });
      },
      async save(profileId) {
        requireSession();
        if (!db.people.has(profileId)) throw new ApiError(404, "Person not found");
        savedContacts.add(profileId);
        await wait(undefined);
      },
    },
    invites: {
      async createFriend(input) {
        requireSession();
        const ledger: MockLedger = {
          id: crypto.randomUUID(),
          kind: "friend",
          name: input.name,
          icon: null,
          color: null,
          categoryType: null,
          description: null,
          monthlyBudgetMinor: null,
          currency: input.currency,
          memberIds: [db.me.id],
          unreadCount: 0,
        };
        db.ledgers.set(ledger.id, ledger);
        db.entries.set(ledger.id, []);
        const invite = await createMockInvite(ledger.id, { phone: input.phone, name: input.name });
        return { ...invite, ledgerId: ledger.id };
      },
      async create(ledgerId, input = {}) {
        requireSession();
        const ledger = ledgerOf(ledgerId);
        if (ledger.kind === "category")
          throw new ApiError(400, "Personal ledgers cannot be invited to");
        const code = crypto.randomUUID().replace(/-/g, "");
        const expiresAt = new Date(Date.now() + 14 * 86400000).toISOString();
        mockInvites.set(code, {
          ledgerId,
          phone: input.phone ?? null,
          name: input.name ?? null,
          expiresAt,
        });
        return wait({ code, expiresAt, ledgerId, url: window.location.origin + "/invite/" + code });
      },
      async get(code) {
        requireSession();
        const invite = mockInvites.get(code);
        if (!invite || new Date(invite.expiresAt) <= new Date())
          throw new ApiError(404, "Invite unavailable");
        const ledger = ledgerOf(invite.ledgerId);
        return wait({
          code,
          ledgerId: invite.ledgerId,
          ledgerName: ledger.name,
          ledgerKind: ledger.kind,
          ledgerIcon: ledger.icon,
          memberCount: ledger.memberIds.length,
          inviterName: db.me.name,
          inviteeName: invite.name,
          expiresAt: invite.expiresAt,
        });
      },
      async accept(code) {
        requireSession();
        const invite = mockInvites.get(code);
        if (!invite || new Date(invite.expiresAt) <= new Date())
          throw new ApiError(404, "Invite unavailable");
        const ledger = ledgerOf(invite.ledgerId);
        if (!ledger.memberIds.includes(db.me.id)) ledger.memberIds.push(db.me.id);
        mockInvites.delete(code);
        await wait(undefined);
        return { accepted: true, ledgerId: invite.ledgerId };
      },
      async revoke(ledgerId) {
        requireSession();
        for (const [code, invite] of mockInvites) {
          if (invite.ledgerId === ledgerId) mockInvites.delete(code);
        }
        await wait(undefined);
      },
    },
    recurring: {
      async list() {
        requireSession();
        return wait([...recurring.values()]);
      },
      async create(input) {
        requireSession();
        const data = input;
        const ledger = ledgerOf(data.ledgerId);
        if (ledger.kind !== "category") throw new ApiError(404, "Category not found");
        const id = crypto.randomUUID();
        const now = new Date();
        const date = now.toLocaleDateString("en-CA");
        const isImmediate = data.startDate <= date;
        const labels: Record<string, string> = {
          daily: "Repeats every day",
          weekly: "Repeats weekly",
          monthly: "Repeats monthly",
          yearly: "Repeats yearly",
        };
        const rule = overWire(recurringRule, {
          id,
          ledgerId: ledger.id,
          ledgerName: ledger.name,
          kind: data.kind,
          amount: data.amount,
          currency: data.currency,
          note: data.note ?? null,
          schedule: data.schedule,
          timezone: data.timezone,
          startDate: data.startDate,
          endDate: data.endDate ?? null,
          occurrenceLimit: data.occurrenceLimit ?? null,
          occurrencesCreated: isImmediate ? 1 : 0,
          nextRunAt:
            data.occurrenceLimit === 1 && isImmediate
              ? null
              : new Date(now.getTime() + 86400000).toISOString(),
          status: data.occurrenceLimit === 1 && isImmediate ? "completed" : "active",
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
        recurring.set(id, rule);
        if (isImmediate) {
          const entry: Entry = overWire(entrySchema, {
            id: crypto.randomUUID(),
            seq: String(++seq),
            ledgerId: ledger.id,
            kind: data.kind,
            amount: data.amount,
            currency: data.currency,
            occurredAt: now.toISOString(),
            note: data.note ?? null,
            categoryTag: null,
            createdBy: db.me.id,
            createdAt: now.toISOString(),
            recurringRuleId: id,
            recurringLabel: labels[data.schedule.frequency],
            version: 1,
            shares: [],
            attachments: [],
          });
          db.entries.set(ledger.id, [...entriesOf(ledger.id), entry]);
        }
        return wait(rule);
      },
      async update(id, input) {
        requireSession();
        const current = recurring.get(id);
        if (!current) throw new ApiError(404, "Recurring rule not found");
        const next = overWire(recurringRule, {
          ...current,
          ...input,
          amount: input.amount ?? current.amount,
          updatedAt: new Date().toISOString(),
        });
        recurring.set(id, next);
        return wait(next);
      },
      async delete(id) {
        requireSession();
        if (!recurring.delete(id)) throw new ApiError(404, "Recurring rule not found");
        await wait(undefined);
      },
    },
    attachments: {
      async upload(_ledgerId, file) {
        requireSession();
        const uploaded = overWire(attachment, {
          id: crypto.randomUUID(),
          name: file.name,
          mime: file.type,
          size: file.size,
          width: null,
          height: null,
          url: URL.createObjectURL(file),
        });
        uploads.set(uploaded.id, uploaded);
        return wait(uploaded);
      },
    },
    activity: {
      async list({ before, limit = PAGE_SIZE } = {}) {
        requireSession();
        const all = [...db.ledgers.values()]
          .flatMap((ledger) =>
            entriesOf(ledger.id).map((entry) => ({
              entry,
              ledgerName: ledger.name,
              ledgerKind: ledger.kind,
              actorName: nameOf(entry.createdBy),
            })),
          )
          .sort((a, b) => Number(b.entry.seq) - Number(a.entry.seq))
          .filter((item) => !before || Number(item.entry.seq) < Number(before));
        const items = all.slice(0, limit);
        return wait(
          overWire(activityPage, {
            items,
            nextCursor: all.length > limit ? (items.at(-1)?.entry.seq ?? null) : null,
          }),
        );
      },
    },
  };
}
