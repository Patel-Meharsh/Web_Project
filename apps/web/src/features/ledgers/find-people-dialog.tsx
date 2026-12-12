import { useApi } from "@/shared/api";
import { canPickContacts, canShare, pickContacts, share } from "@/shared/bridge";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import type { ContactSearchPerson } from "@cashflow/shared";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckIcon,
  MessageCircleIcon,
  SearchIcon,
  UserRoundIcon,
  UserRoundPlusIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export function FindPeopleDialog({
  open,
  onOpenChange,
  groupId,
  groupName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId?: string;
  groupName?: string;
}) {
  const api = useApi();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nativeMatches, setNativeMatches] = useState<ContactSearchPerson[]>([]);
  const [busy, setBusy] = useState(false);
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.profile.get(),
    enabled: open,
  });
  const people = useQuery({
    queryKey: ["contacts", "search", search.trim()],
    queryFn: () => api.contacts.search(search.trim()),
    enabled: open && search.trim().length >= 2,
  });
  const preview = useQuery({
    queryKey: ["contacts", "profile", selectedId],
    queryFn: () => api.contacts.get(selectedId!),
    enabled: open && !!selectedId,
  });

  const startFriendChat = async (person: ContactSearchPerson) => {
    setBusy(true);
    try {
      if (groupId) {
        let phone = person.phone ?? "";
        if (phone.replace(/\D/g, "").length < 7) {
          await api.contacts.save(person.id);
          const contact = await api.contacts.get(person.id);
          phone = contact.phone ?? "";
        }
        if (phone.replace(/\D/g, "").length < 7) {
          throw new Error("A verified phone number is needed to invite this person");
        }
        const invite = await api.invites.create(groupId, { phone, name: person.name });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["ledger", groupId] }),
          queryClient.invalidateQueries({ queryKey: ["ledgers"] }),
          queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        ]);
        onOpenChange(false);
        const message = `Join "${groupName ?? "this group"}" on Cashflow`;
        if (canShare()) {
          try {
            await share({ text: message, url: invite.url });
            toast.success(`${person.name} added and invite shared`);
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              toast.info(
                "The member is saved as pending. You can share an invite later from the group chat.",
              );
              return;
            }
            await navigator.clipboard.writeText(`${message}\n${invite.url}`);
            toast.success("Invite link copied");
          }
        } else {
          await navigator.clipboard.writeText(`${message}\n${invite.url}`);
          toast.success(`${person.name} added as a pending member · invite link copied`);
        }
        return;
      }
      const ledger = await api.ledgers.create({
        kind: "friend",
        name: person.name,
        currency: profile.data?.defaultCurrency ?? "INR",
        memberIds: [person.id],
      });
      if (nativeMatches.some((match) => match.id === person.id)) {
        await api.contacts.save(person.id).catch(() => undefined);
      }
      await queryClient.invalidateQueries({ queryKey: ["ledgers"] });
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      onOpenChange(false);
      toast.success("Friend chat created");
      void navigate({ to: "/l/$ledgerId", params: { ledgerId: ledger.id } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not complete this action");
    } finally {
      setBusy(false);
    }
  };
  const saveContact = async (person: ContactSearchPerson) => {
    try {
      await api.contacts.save(person.id);
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success("Added to your contacts");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save contact");
    }
  };

  const inviteByPhone = async () => {
    const phone = search.trim();
    if (phone.replace(/\D/g, "").length < 7 || !inviteName.trim()) return;
    setBusy(true);
    try {
      if (groupId) {
        const invite = await api.invites.create(groupId, { phone, name: inviteName.trim() });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["ledger", groupId] }),
          queryClient.invalidateQueries({ queryKey: ["ledgers"] }),
        ]);
        const message = `Join "${groupName ?? "this group"}" on Cashflow`;
        if (canShare()) {
          try {
            await share({ text: message, url: invite.url });
            toast.success(`${inviteName.trim()} added and invite shared`);
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              toast.info(
                "Added as a pending member. You can share the invitation later from the group chat.",
              );
              onOpenChange(false);
              return;
            } else {
              await navigator.clipboard.writeText(`${message}\n${invite.url}`);
              toast.success("Invite link copied");
            }
          }
        } else {
          await navigator.clipboard.writeText(`${message}\n${invite.url}`);
          toast.success(`${inviteName.trim()} added as a pending member · invite link copied`);
        }
        onOpenChange(false);
        return;
      }
      const invite = await api.invites.createFriend({
        phone,
        name: inviteName.trim(),
        currency: profile.data?.defaultCurrency ?? "INR",
      });
      const ledgerId = invite.ledgerId;
      const message = `Join me on Cashflow — I've started a shared ledger called ${inviteName.trim()}. Open this invite: ${invite.url}`;
      if (canShare()) {
        try {
          await share({ text: message, url: invite.url });
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") {
            await queryClient.invalidateQueries({ queryKey: ["ledgers"] });
            onOpenChange(false);
            toast.info(
              "Saved under Pending invitations. You can share the link later from this chat.",
            );
            void navigate({ to: "/l/$ledgerId", params: { ledgerId } });
            return;
          }
          await navigator.clipboard.writeText(message);
          toast.success("Invite link copied");
        }
      } else {
        await navigator.clipboard.writeText(message);
        toast.success("Invite link copied");
      }
      await queryClient.invalidateQueries({ queryKey: ["ledgers"] });
      onOpenChange(false);
      void navigate({ to: "/l/$ledgerId", params: { ledgerId } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create invite");
    } finally {
      setBusy(false);
    }
  };
  const digits = search.replace(/\D/g, "");
  const displayedPeople = [
    ...nativeMatches,
    ...(people.data ?? []).filter(
      (person) => !nativeMatches.some((match) => match.id === person.id),
    ),
  ];
  const showInvite =
    digits.length >= 7 && nativeMatches.length === 0 && displayedPeople.length === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setSelectedId(null);
          setNativeMatches([]);
          setInviteName("");
          setSearch("");
        }
      }}
    >
      <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl border-border/80 bg-card/98 p-5 shadow-2xl sm:max-w-xl sm:p-6">
        <DialogHeader>
          <DialogTitle>
            {groupId ? `Add people to ${groupName ?? "group"}` : "Find people"}
          </DialogTitle>
          <DialogDescription>
            Search by name or phone among people you already share a ledger with. On mobile, choose
            contacts explicitly; only selected phone numbers are sent for matching.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelectedId(null);
              setNativeMatches([]);
              setInviteName("");
            }}
            placeholder="Name or phone number"
            className="h-11 rounded-xl pl-9"
            autoComplete="off"
          />
        </div>
        {canPickContacts() && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={async () => {
              try {
                const contacts = await pickContacts();
                const selected = contacts[0];
                const phoneNumbers = (selected?.phoneNumbers ?? []).filter(
                  (phone) => phone.replace(/\D/g, "").length >= 7,
                );
                if (!selected || phoneNumbers.length === 0) {
                  toast.info("No selected contact has a usable phone number");
                  return;
                }
                const matches = await api.contacts.match(phoneNumbers);
                setNativeMatches(matches);
                setInviteName(selected.name);
                setSelectedId(null);
                setSearch(phoneNumbers[0]!);
                if (matches.length === 0) {
                  toast.info("This contact is not on Cashflow yet. You can invite them.");
                }
              } catch {
                toast.error("Couldn't access contacts. You can search by name or phone instead.");
              }
            }}
          >
            <UserRoundPlusIcon className="size-4" /> Choose from contacts
          </Button>
        )}
        {people.isFetching && (
          <p className="py-5 text-center text-sm text-muted-foreground">Searching…</p>
        )}
        {people.isError && (
          <p className="py-4 text-sm text-destructive">Couldn't search people. Try again.</p>
        )}
        {search.trim().length >= 2 &&
          !people.isFetching &&
          (people.data?.length ?? 0) === 0 &&
          nativeMatches.length === 0 &&
          !showInvite && (
            <p className="py-5 text-center text-sm text-muted-foreground">
              No people found in your shared ledgers.
            </p>
          )}
        {displayedPeople.map((person) => (
          <div
            key={person.id}
            className="flex items-center gap-3 rounded-xl border border-border/70 p-3"
          >
            <button
              type="button"
              onClick={() => {
                if (!nativeMatches.some((match) => match.id === person.id)) {
                  setSelectedId(person.id);
                }
              }}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              {person.avatarUrl ? (
                <img src={person.avatarUrl} alt="" className="size-10 rounded-full object-cover" />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">
                  {person.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{person.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {person.phone ?? "Phone number hidden"}
                </span>
                {nativeMatches.some((match) => match.id === person.id) && (
                  <span className="mt-0.5 block text-xs font-medium text-primary">On Cashflow</span>
                )}
              </span>
            </button>
            {!nativeMatches.some((match) => match.id === person.id) && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void saveContact(person)}
              >
                {person.isContact ? <CheckIcon className="size-4" /> : "Save"}
              </Button>
            )}
            <Button size="sm" disabled={busy} onClick={() => void startFriendChat(person)}>
              {groupId ? (
                <UserRoundPlusIcon className="size-4" />
              ) : (
                <MessageCircleIcon className="size-4" />
              )}
              {groupId ? "Add" : "Chat"}
            </Button>
          </div>
        ))}
        {selectedId && preview.data && (
          <section className="rounded-xl border border-border bg-surface/70 p-4">
            <div className="flex items-center gap-3">
              {preview.data.avatarUrl ? (
                <img
                  src={preview.data.avatarUrl}
                  alt=""
                  className="size-12 rounded-full object-cover"
                />
              ) : (
                <span className="grid size-12 place-items-center rounded-full bg-muted">
                  <UserRoundIcon className="size-5" />
                </span>
              )}
              <div className="min-w-0">
                <p className="font-semibold">{preview.data.name}</p>
                <p className="text-sm text-muted-foreground">
                  {preview.data.phone ?? "Phone number unavailable"}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Shared groups
            </p>
            {preview.data.sharedGroups.length ? (
              <ul className="mt-2 space-y-1 text-sm">
                {preview.data.sharedGroups.map((group) => (
                  <li key={group.id}>{group.name}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">No shared groups yet.</p>
            )}
          </section>
        )}
        {showInvite && (
          <section className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
            <div>
              <p className="font-semibold">
                {groupId ? "Add a group member" : "Invite to Cashflow"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {groupId
                  ? `Add this person to ${groupName ?? "the group"} now. They can be assigned expenses while their invitation is pending. The link expires in 14 days.`
                  : "Create a friend invitation for this number. If they already use Cashflow, they can join after accepting; otherwise, their placeholder will link when they sign up. The link expires in 14 days."}
              </p>
            </div>
            <Input
              value={inviteName}
              onChange={(event) => setInviteName(event.target.value)}
              placeholder="Their name"
              maxLength={60}
            />
            <Button
              className="w-full"
              disabled={busy || !inviteName.trim()}
              onClick={() => void inviteByPhone()}
            >
              <UserRoundPlusIcon className="size-4" />{" "}
              {groupId ? "Add and invite" : "Create invite link"}
            </Button>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
