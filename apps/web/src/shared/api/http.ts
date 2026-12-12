import type { AppType } from "@cashflow/api";
import {
  activityPage,
  contactSearchOutput,
  contactPreviewOutput,
  createInviteOutput,
  createPlaceholderInviteOutput,
  inviteOutput,
  createEntryOutput,
  deletedEntriesOutput,
  entryHistoryOutput,
  updateEntryOutput,
  entriesPage,
  ledgerBalances,
  ledgerDetailOutput,
  ledgerList,
  settleUp,
  updateCategoryInput,
  updateGroupInput,
  uploadUrlInput,
  uploadUrlOutput,
  profileOutput,
  recurringRuleOutput,
  recurringRulesOutput,
} from "@cashflow/shared";
import { hc } from "hono/client";
import { z } from "zod";
import { ApiError, type ApiClient, type PageQuery } from "./client";
import { session } from "./session";

type Reply = { ok: boolean; status: number; statusText: string; text(): Promise<string> };

async function failure(response: Reply) {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { error?: unknown; message?: unknown };
    const message = body.error ?? body.message;
    if (typeof message === "string") return new ApiError(response.status, message);
  } catch {
    // Not JSON: fall through to the raw text.
  }
  return new ApiError(response.status, text || response.statusText);
}

async function read<S extends z.ZodType>(
  schema: S,
  pending: Promise<Reply & { json(): Promise<unknown> }>,
): Promise<z.output<S>> {
  const response = await pending;
  if (!response.ok) throw await failure(response);
  return schema.parse(await response.json());
}

async function authRequest(path: string, body?: unknown) {
  const response = await fetch(`/api/auth${path}`, {
    method: body === undefined ? "GET" : "POST",
    credentials: "include",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response);
  return response;
}

const pageParams = ({ before, limit }: PageQuery = {}) => ({
  before: before ?? undefined,
  limit: limit?.toString(),
});

export function createHttpApi(origin = window.location.origin): ApiClient {
  const { api } = hc<AppType>(origin, { init: { credentials: "include" } });

  const getSession = async () =>
    session.nullable().parse(await (await authRequest("/get-session")).json());

  return {
    auth: {
      getSession,
      async sendOtp(phoneNumber) {
        await authRequest("/phone-number/send-otp", { phoneNumber });
      },
      async verifyOtp(phoneNumber, code, updatePhoneNumber = false) {
        await authRequest("/phone-number/verify", { phoneNumber, code, updatePhoneNumber });
        const current = await getSession();
        if (!current) throw new ApiError(401, "Sign-in did not create a session");
        return current;
      },
      async signInSocial(provider, callbackURL) {
        const response = await authRequest("/sign-in/social", { provider, callbackURL });
        const result = (await response.json()) as {
          url?: string;
          message?: string;
          error?: { message?: string };
        };
        if (!result.url)
          throw new ApiError(
            response.status,
            result.error?.message ??
              result.message ??
              "This sign-in provider is not configured yet.",
          );
        return result.url;
      },
      async signOut() {
        await authRequest("/sign-out", {});
      },
    },
    profile: {
      get: async () => (await read(profileOutput, api.profile.$get())).profile,
      update: async (input) =>
        (await read(profileOutput, api.profile.$patch({ json: input }))).profile,
    },
    ledgers: {
      list: async (period, range) =>
        (
          await read(
            ledgerList,
            api.ledgers.$get({ query: { period, from: range?.from, to: range?.to } }),
          )
        ).ledgers,
      get: async (id) =>
        (await read(ledgerDetailOutput, api.ledgers[":id"].$get({ param: { id } }))).ledger,
      create: async (input) =>
        (await read(ledgerDetailOutput, api.ledgers.$post({ json: input }))).ledger,
      updateCategory: async (id, input) =>
        (
          await read(
            ledgerDetailOutput,
            api.ledgers[":id"].$patch({ param: { id }, json: updateCategoryInput.parse(input) }),
          )
        ).ledger,
      updateGroup: async (id, input) =>
        (
          await read(
            ledgerDetailOutput,
            api.ledgers[":id"].group.$patch({ param: { id }, json: updateGroupInput.parse(input) }),
          )
        ).ledger,
      async setMemberRole(id, memberId, role) {
        const response = await api.ledgers[":id"].members[":memberId"].role.$patch({
          param: { id, memberId },
          json: { role },
        });
        if (!response.ok) throw await failure(response);
      },
      async removeGroupMember(id, memberId) {
        const response = await api.ledgers[":id"].members[":memberId"].$delete({
          param: { id, memberId },
        });
        if (!response.ok) throw await failure(response);
      },
      async leaveGroup(id) {
        const response = await api.ledgers[":id"].leave.$post({ param: { id } });
        if (!response.ok) throw await failure(response);
      },
      async deleteGroup(id) {
        const response = await api.ledgers[":id"].group.$delete({ param: { id } });
        if (!response.ok) throw await failure(response);
      },
      async clearGroup(id, confirmBalanceLoss) {
        const response = await api.ledgers[":id"]["clear-group"].$post({
          param: { id },
          json: { confirmBalanceLoss },
        });
        if (!response.ok) throw await failure(response);
      },
      archiveCategory: async (id) => {
        const response = await api.ledgers[":id"].$delete({ param: { id } });
        if (!response.ok) throw await failure(response);
        return response.json() as Promise<{ name: string; entryCount: number }>;
      },
      async restoreCategory(id) {
        const response = await api.ledgers[":id"].restore.$post({ param: { id } });
        if (!response.ok) throw await failure(response);
      },
      async removeFriend(id) {
        const response = await api.ledgers[":id"].friend.$delete({ param: { id } });
        if (!response.ok) throw await failure(response);
      },
      async markRead(id) {
        const response = await api.ledgers[":id"].read.$post({ param: { id } });
        if (!response.ok) throw await failure(response);
      },
      async balances(id) {
        const [{ balances }, { transfers }] = await Promise.all([
          read(ledgerBalances, api.ledgers[":id"].balances.$get({ param: { id } })),
          read(settleUp, api.ledgers[":id"]["settle-up"].$get({ param: { id } })),
        ]);
        return { balances, transfers };
      },
    },
    entries: {
      list: (id, query) =>
        read(
          entriesPage,
          api.ledgers[":id"].entries.$get({ param: { id }, query: pageParams(query) }),
        ),
      create: async (input) => {
        const result = await read(
          createEntryOutput,
          api.ledgers[":id"].entries.$post({ param: { id: input.ledgerId }, json: input }),
        );
        return { ...result.entry, budgetAlerts: result.budgetAlerts };
      },
      history: async (ledgerId, entryId) =>
        (
          await read(
            entryHistoryOutput,
            api.ledgers[":id"].entries[":entryId"].history.$get({
              param: { id: ledgerId, entryId },
            }),
          )
        ).revisions,
      deleted: async (ledgerId) =>
        (
          await read(
            deletedEntriesOutput,
            api.ledgers[":id"]["deleted-expenses"].$get({ param: { id: ledgerId } }),
          )
        ).entries,
      update: async (ledgerId, entryId, input) => {
        const result = await read(
          updateEntryOutput,
          api.ledgers[":id"].entries[":entryId"].$patch({
            param: { id: ledgerId, entryId },
            json: input,
          }),
        );
        return result.entry;
      },
      delete: async (ledgerId, entryId) => {
        const response = await api.ledgers[":id"].entries[":entryId"].$delete({
          param: { id: ledgerId, entryId },
        });
        if (!response.ok) throw await failure(response);
      },
      restore: async (ledgerId, entryId) => {
        const response = await api.ledgers[":id"].entries[":entryId"].restore.$post({
          param: { id: ledgerId, entryId },
        });
        if (!response.ok) throw await failure(response);
      },
      clear: async (ledgerId) => {
        const response = await api.ledgers[":id"].entries.$delete({ param: { id: ledgerId } });
        if (!response.ok) throw await failure(response);
        const result = (await response.json()) as { deletedCount: number; deletedAt: string };
        return { count: result.deletedCount, deletedAt: result.deletedAt };
      },
      restoreClear: async (ledgerId, deletedAt) => {
        const response = await api.ledgers[":id"].entries["restore-clear"].$post({
          param: { id: ledgerId },
          json: { deletedAt },
        });
        if (!response.ok) throw await failure(response);
        return ((await response.json()) as { restoredCount: number }).restoredCount;
      },
      async clearChat(ledgerId) {
        const response = await api.ledgers[":id"]["clear-chat"].$post({ param: { id: ledgerId } });
        if (!response.ok) throw await failure(response);
      },
    },
    contacts: {
      search: async (q) =>
        (await read(contactSearchOutput, api.contacts.search.$get({ query: { q } }))).people,
      match: async (phones) =>
        (await read(contactSearchOutput, api.contacts.match.$post({ json: { phones } }))).people,
      get: async (profileId) =>
        (
          await read(
            contactPreviewOutput,
            api.contacts[":profileId"].$get({ param: { profileId } }),
          )
        ).profile,
      async save(profileId) {
        const response = await api.contacts[":profileId"].$post({ param: { profileId } });
        if (!response.ok) throw await failure(response);
      },
    },
    invites: {
      create: async (ledgerId, input = {}) =>
        read(
          createInviteOutput,
          api.invites.ledgers[":id"].$post({ param: { id: ledgerId }, json: input }),
        ),
      createFriend: async (input) =>
        read(createPlaceholderInviteOutput, api.invites.friend.$post({ json: input })),
      get: async (code) =>
        (await read(inviteOutput, api.invites[":code"].$get({ param: { code } }))).invite,
      accept: async (code) =>
        read(
          z.object({ accepted: z.boolean(), ledgerId: z.string() }),
          api.invites[":code"].accept.$post({ param: { code } }),
        ),
      async revoke(ledgerId) {
        const response = await api.invites.ledgers[":id"].$delete({ param: { id: ledgerId } });
        if (!response.ok) throw await failure(response);
      },
    },
    recurring: {
      list: async () => (await read(recurringRulesOutput, api.recurring.$get())).rules,
      create: async (input) =>
        (await read(recurringRuleOutput, api.recurring.$post({ json: input }))).rule,
      update: async (id, input) =>
        (
          await read(
            recurringRuleOutput,
            api.recurring[":id"].$patch({ param: { id }, json: input }),
          )
        ).rule,
      async delete(id) {
        const response = await api.recurring[":id"].$delete({ param: { id } });
        if (!response.ok) throw await failure(response);
      },
    },
    attachments: {
      async upload(ledgerId, file) {
        const input = uploadUrlInput.safeParse({
          ledgerId,
          fileName: file.name,
          mime: file.type,
          size: file.size,
        });
        if (!input.success) throw new ApiError(400, "Unsupported file");
        const ticket = await read(
          uploadUrlOutput,
          api.attachments["upload-url"].$post({ json: input.data }),
        );
        const upload = await fetch(ticket.signedUrl, {
          method: "PUT",
          headers: { "content-type": file.type },
          body: file,
        });
        if (!upload.ok) throw await failure(upload);
        return {
          id: ticket.attachmentId,
          name: file.name,
          mime: file.type,
          size: file.size,
          width: null,
          height: null,
          url: api.attachments[":id"].file.$url({ param: { id: ticket.attachmentId } }).pathname,
        };
      },
    },
    activity: {
      list: (query) => read(activityPage, api.activity.$get({ query: pageParams(query) })),
    },
  };
}
