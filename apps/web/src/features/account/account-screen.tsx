import { useSession, useSignOut } from "@/features/auth";
import {
  canUseAppLock,
  getAppLockEnabled,
  isNativeShell,
  setAppLockEnabled,
} from "@/shared/bridge";
import { Button } from "@/shared/ui/button";
import { useApi } from "@/shared/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/shared/ui/item";
import { useThemeStore } from "@/shared/lib/theme";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { Switch } from "@/shared/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOutIcon } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { RecurringRulesPanel } from "./recurring-rules";

const THEMES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

const appLockKey = ["app-lock"] as const;

function AppLockItem() {
  const queryClient = useQueryClient();
  const enabled = useQuery({ queryKey: appLockKey, queryFn: getAppLockEnabled });
  const update = useMutation({
    mutationFn: setAppLockEnabled,
    onSuccess: (now, requested) => {
      queryClient.setQueryData(appLockKey, now);
      if (now !== requested) toast("Couldn't verify it's you");
    },
    onError: () => toast.error("Couldn't change app lock"),
  });

  return (
    <Item size="sm" className="px-0" render={<label />}>
      <ItemContent>
        <ItemTitle>App lock</ItemTitle>
        <ItemDescription>Ask for Face ID or fingerprint when the app opens.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Switch
          checked={enabled.data ?? false}
          disabled={enabled.isPending || update.isPending}
          onCheckedChange={(checked) => update.mutate(checked)}
        />
      </ItemActions>
    </Item>
  );
}

export function AccountScreen({ targetRuleId }: { targetRuleId?: string }) {
  const api = useApi();
  const profile = useQuery({ queryKey: ["profile"], queryFn: () => api.profile.get() });
  const navigate = useNavigate();
  const session = useSession();
  const signOut = useSignOut();
  const { preference, setPreference } = useThemeStore();
  const name = session?.user.name ?? "";

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Account">
      <header className="border-b bg-background px-4 pt-safe">
        <h1 className="py-3 font-heading text-xl font-semibold tracking-tight">Account</h1>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 *:shrink-0 lg:mx-auto lg:w-full lg:max-w-2xl">
        <Card>
          <CardHeader className="flex items-center gap-4">
            <PersonAvatar name={name} src={session?.user.image} className="size-14" />
            <div className="flex min-w-0 flex-col gap-1">
              <CardTitle className="truncate">{name}</CardTitle>
              <CardDescription>{session?.user.phoneNumber ?? "Phone not verified"}</CardDescription>
            </div>
          </CardHeader>
        </Card>

        <RecurringRulesPanel targetRuleId={targetRuleId} />

        <Card>
          <CardHeader>
            <CardTitle>Preferences</CardTitle>
          </CardHeader>
          <CardContent>
            <ItemGroup>
              <Item size="sm" className="flex-wrap px-0">
                <ItemContent>
                  <ItemTitle>Appearance</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ToggleGroup
                    variant="outline"
                    size="sm"
                    spacing={0}
                    value={[preference]}
                    onValueChange={(values: string[]) => {
                      const next = THEMES.find((t) => t.value === values[0]);
                      if (next) setPreference(next.value);
                    }}
                  >
                    {THEMES.map((t) => (
                      <ToggleGroupItem key={t.value} value={t.value}>
                        {t.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </ItemActions>
              </Item>
              <Item size="sm" className="px-0">
                <ItemContent>
                  <ItemTitle>Default currency</ItemTitle>
                  <ItemDescription>
                    {profile.data?.defaultCurrency ?? "Loading currency…"}
                  </ItemDescription>
                </ItemContent>
              </Item>
              {isNativeShell() && canUseAppLock() && <AppLockItem />}
            </ItemGroup>
          </CardContent>
        </Card>

        <Button
          variant="destructive"
          size="lg"
          disabled={signOut.isPending}
          onClick={() => {
            if (
              window.confirm(
                "Sign out of Cashflow? You will need to verify your phone number again to sign in.",
              )
            ) {
              signOut.mutate(undefined, { onSuccess: () => void navigate({ to: "/login" }) });
            }
          }}
        >
          <LogOutIcon data-icon="inline-start" />
          Sign out
        </Button>
      </div>
    </section>
  );
}
