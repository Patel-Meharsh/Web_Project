import { useMyId } from "@/features/auth";
import { queryKeys, useApi } from "@/shared/api";
import { formatListTime } from "@/shared/lib/dates";
import { describeEntry } from "@/shared/lib/entry-text";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/shared/ui/empty";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/shared/ui/item";
import { Button } from "@/shared/ui/button";
import { PersonAvatar } from "@/shared/ui/person-avatar";
import { Skeleton } from "@/shared/ui/skeleton";
import { Spinner } from "@/shared/ui/spinner";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

export function ActivityScreen() {
  const api = useApi();
  const myId = useMyId();
  const activity = useInfiniteQuery({
    queryKey: queryKeys.activity,
    queryFn: ({ pageParam }) => api.activity.list({ before: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    select: (data) => data.pages.flatMap((page) => page.items),
  });

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Activity">
      <header className="border-b bg-background px-4 pt-safe">
        <h1 className="py-3 font-heading text-xl font-semibold tracking-tight">Activity</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 lg:mx-auto lg:w-full lg:max-w-2xl">
        {activity.isPending ? (
          <div className="flex flex-col gap-3 p-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : !activity.data?.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nothing yet</EmptyTitle>
              <EmptyDescription>New entries across your ledgers show up here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemGroup className="gap-0">
            {activity.data.map(({ entry, ledgerName, actorName }) => (
              <Item
                key={entry.id}
                size="sm"
                render={<Link to="/l/$ledgerId" params={{ ledgerId: entry.ledgerId }} />}
              >
                <ItemMedia>
                  <PersonAvatar name={actorName} />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="w-full">
                    <span className="truncate">{ledgerName}</span>
                    <time className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">
                      {formatListTime(new Date(entry.occurredAt))}
                    </time>
                  </ItemTitle>
                  <ItemDescription className="truncate">
                    {describeEntry(
                      entry,
                      entry.createdBy === myId ? "You" : (actorName.split(" ")[0] ?? null),
                    )}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
            {activity.hasNextPage && (
              <Button
                variant="ghost"
                className="mt-2 self-center"
                disabled={activity.isFetchingNextPage}
                onClick={() => void activity.fetchNextPage()}
              >
                {activity.isFetchingNextPage && <Spinner data-icon="inline-start" />}
                Load more
              </Button>
            )}
          </ItemGroup>
        )}
      </div>
    </section>
  );
}
