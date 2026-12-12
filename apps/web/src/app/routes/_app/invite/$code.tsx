import { useApi } from "@/shared/api";
import { Button } from "@/shared/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2Icon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/invite/$code")({ component: InviteScreen });

function InviteScreen() {
  const { code } = Route.useParams();
  const api = useApi();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const invite = useQuery({ queryKey: ["invites", code], queryFn: () => api.invites.get(code) });

  const accept = async () => {
    if (!invite.data) return;
    setBusy(true);
    try {
      await api.invites.accept(code);
      await queryClient.invalidateQueries({ queryKey: ["ledgers"] });
      toast.success("You've joined the shared ledger");
      void navigate({ to: "/l/$ledgerId", params: { ledgerId: invite.data.ledgerId } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't accept invite");
    } finally {
      setBusy(false);
    }
  };

  if (invite.isPending) {
    return (
      <section className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Loading invitation…
      </section>
    );
  }
  if (invite.isError || !invite.data) {
    return (
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyTitle>Invite unavailable</EmptyTitle>
          <EmptyDescription>
            This link may have expired, been revoked, or been sent to another phone number.
          </EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" onClick={() => void navigate({ to: "/splitshare" })}>
          Back to Splitshare
        </Button>
      </Empty>
    );
  }
  return (
    <section className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 text-center shadow-sm">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          {invite.data.ledgerIcon ? (
            <span aria-hidden>{invite.data.ledgerIcon}</span>
          ) : (
            <UsersIcon className="size-7" />
          )}
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Cashflow invitation
        </p>
        <h1 className="mt-2 text-2xl font-bold">{invite.data.inviterName} invited you</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Join <strong className="text-foreground">{invite.data.ledgerName}</strong> to share
          expenses and keep balances together.
          {invite.data.ledgerKind === "group" && (
            <span className="mt-2 block text-xs text-muted-foreground">
              {invite.data.memberCount} members in this group
            </span>
          )}
        </p>
        {invite.data.inviteeName && (
          <p className="mt-3 text-sm">Invitation for {invite.data.inviteeName}</p>
        )}
        <Button className="mt-6 w-full" disabled={busy} onClick={() => void accept()}>
          <CheckCircle2Icon className="size-4" />{" "}
          {invite.data.ledgerKind === "group" ? "Join group" : "Accept invitation"}
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">This invite expires after 14 days.</p>
      </div>
    </section>
  );
}
