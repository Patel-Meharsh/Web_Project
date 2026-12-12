import { money } from "@cashflow/shared";
import { useMyId } from "@/features/auth";
import { useCreateEntry } from "@/features/entries";
import { balanceTone, useLedger } from "@/features/ledgers";
import type { Member, Transfer } from "@/shared/api";
import { canOpenUpi, haptic, openUpi } from "@/shared/bridge";
import { useIsDesktop } from "@/shared/lib/use-media-query";
import { cn } from "@/shared/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/shared/ui/item";
import { Money } from "@/shared/ui/money";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { Skeleton } from "@/shared/ui/skeleton";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BalanceChart } from "./balance-chart";
import { useBalances } from "./queries";

export function BalancesScreen({ ledgerId }: { ledgerId: string }) {
  const myId = useMyId();
  const isDesktop = useIsDesktop();
  const ledger = useLedger(ledgerId);
  const balances = useBalances(ledgerId);
  const createEntry = useCreateEntry(ledgerId);
  const [confirming, setConfirming] = useState<Transfer | null>(null);

  const members = ledger.data?.members ?? [];
  const person = (id: string): Member =>
    members.find((m) => m.id === id) ?? {
      id,
      name: "Former member",
      phone: null,
      avatarUrl: null,
      isPlaceholder: false,
      invitePending: false,
      role: "member",
    };
  const nameOf = (id: string) => (id === myId ? "You" : person(id).name);
  const currency = ledger.data?.currency ?? "INR";
  const mine = balances.data?.balances.find((b) => b.userId === myId)?.balance ?? 0n;

  const record = (transfer: Transfer) => {
    createEntry.mutate({
      input: {
        ledgerId,
        kind: "settlement",
        amount: transfer.amount.toString(),
        currency,
        occurredAt: new Date().toISOString(),
        idempotencyKey: crypto.randomUUID(),
        shares: [
          { userId: transfer.from, paid: transfer.amount.toString(), owed: "0" },
          { userId: transfer.to, paid: "0", owed: transfer.amount.toString() },
        ],
      },
      attachments: [],
      createdBy: myId,
    });
    haptic("success");
    toast.success(
      `Recorded ${money.format(transfer.amount, currency)} from ${nameOf(transfer.from)}`,
    );
  };

  const payViaUpi = (transfer: Transfer) => {
    const payee = person(transfer.to);
    const params = new URLSearchParams({
      pn: payee.name,
      am: money.format(transfer.amount, currency).replace(/[^\d.]/g, ""),
      cu: currency,
      tn: ledger.data?.name ?? "Cashflow",
    });
    if (payee.upiId) params.set("pa", payee.upiId);
    else if (payee.phone) params.set("pa", `${payee.phone.replace(/\D/g, "")}@upi`);
    void openUpi(`upi://pay?${params}`);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Balances">
      <header className="flex items-center gap-2 border-b bg-background px-2 pt-safe lg:px-4">
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Back to thread"
          nativeButton={false}
          render={<Link to="/l/$ledgerId" params={{ ledgerId }} />}
        >
          <ArrowLeftIcon />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col py-2">
          <h1 className="truncate font-medium">Balances</h1>
          <p className="truncate text-xs text-muted-foreground">{ledger.data?.name}</p>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 *:shrink-0 pb-safe-4 lg:mx-auto lg:w-full lg:max-w-2xl">
        <Card>
          <CardHeader>
            <CardDescription>
              {mine > 0n ? "You're owed" : mine < 0n ? "You owe" : "You're settled up"}
            </CardDescription>
            <CardTitle className={cn("text-3xl", balanceTone(mine))}>
              {balances.isPending ? (
                <Skeleton className="h-9 w-40" />
              ) : (
                <Money amount={mine} currency={currency} />
              )}
            </CardTitle>
          </CardHeader>
          {balances.data && balances.data.balances.length > 1 && (
            <CardContent>
              <BalanceChart
                currency={currency}
                rows={balances.data.balances.map((b) => ({
                  name: nameOf(b.userId).split(" ")[0] ?? "",
                  amount: b.balance,
                }))}
              />
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Suggested settlements</CardTitle>
            <CardDescription>The fewest payments that settle everyone.</CardDescription>
          </CardHeader>
          <CardContent>
            {balances.isPending ? (
              <Skeleton className="h-16 w-full" />
            ) : balances.data?.transfers.length === 0 ? (
              <Empty className="py-6">
                <EmptyHeader>
                  <EmptyTitle>All settled up</EmptyTitle>
                  <EmptyDescription>Nobody owes anybody in this ledger.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ItemGroup>
                {balances.data?.transfers.map((t) => {
                  const involved = t.from === myId || t.to === myId;
                  return (
                    <Item key={`${t.from}-${t.to}`} variant="outline" className="flex-wrap">
                      <ItemContent className="min-w-0">
                        <ItemTitle className="flex w-full min-w-0 items-center gap-1">
                          <span className="min-w-0 truncate">{nameOf(t.from)}</span>
                          <ArrowRightIcon
                            className="size-3 shrink-0 text-muted-foreground"
                            aria-label="pays"
                          />
                          <span className="min-w-0 truncate">{nameOf(t.to)}</span>
                        </ItemTitle>
                        <ItemDescription className="font-medium text-foreground tabular">
                          {money.format(t.amount, currency)}
                        </ItemDescription>
                      </ItemContent>
                      {involved && (
                        <ItemActions className={cn(!isDesktop && "w-full")}>
                          {t.from === myId && canOpenUpi() && (
                            <Button variant="outline" onClick={() => payViaUpi(t)}>
                              Pay via UPI
                            </Button>
                          )}
                          <Button
                            onClick={() => setConfirming(t)}
                            className={cn(!isDesktop && "flex-1")}
                          >
                            Record payment
                          </Button>
                        </ItemActions>
                      )}
                    </Item>
                  );
                })}
              </ItemGroup>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Everyone</CardTitle>
          </CardHeader>
          <CardContent>
            <ItemGroup>
              {(balances.data?.balances ?? []).map((b) => (
                <Item key={b.userId} size="sm">
                  <ItemMedia>
                    <PersonAvatar name={person(b.userId).name} />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="w-full truncate">{nameOf(b.userId)}</ItemTitle>
                  </ItemContent>
                  <ItemActions className={cn("text-sm tabular", balanceTone(b.balance))}>
                    {b.balance === 0n
                      ? "settled up"
                      : `${b.balance > 0n ? "gets back" : "owes"} ${money.format(money.abs(b.balance), currency)}`}
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Record this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming &&
                `${nameOf(confirming.from)} paid ${nameOf(confirming.to)} ${money.format(confirming.amount, currency)}. This adds a settlement to the ledger.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirming) record(confirming);
                setConfirming(null);
              }}
            >
              Record payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
