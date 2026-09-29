"use client";

import {
  useInfiniteQuery,
  type QueryKey,
} from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import type { PaginatedResult } from "@/lib/types";
import { GhostButton, Spinner } from "@/components/ui/atoms";

/**
 * Shared cursor-based pagination hook. Wraps TanStack `useInfiniteQuery` with
 * the backend's opaque-cursor contract ({ items, nextCursor, total }). This is
 * cursor pagination — there are no page numbers.
 */
export function useCursorPagination<T>(options: {
  queryKey: QueryKey;
  /** Fetch one page given the opaque cursor (undefined for the first page). */
  fetchPage: (cursor: string | undefined, signal?: AbortSignal) => Promise<PaginatedResult<T>>;
  enabled?: boolean;
}) {
  const query = useInfiniteQuery({
    queryKey: options.queryKey,
    enabled: options.enabled ?? true,
    queryFn: ({ pageParam, signal }) => options.fetchPage(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return {
    items,
    total,
    isLoading: query.isLoading,
    isError: query.isError,
    hasNextPage: !!query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
}

interface CursorListProps<T> {
  items: T[];
  isLoading: boolean;
  isError: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  /** Render one item. */
  renderItem: (item: T, index: number) => ReactNode;
  /** Wrap the rendered items (e.g. in a grid). Defaults to a plain div. */
  children?: (rendered: ReactNode) => ReactNode;
  emptyLabel?: ReactNode;
  errorLabel?: ReactNode;
  /** Auto-load the next page when a sentinel scrolls into view. */
  infiniteScroll?: boolean;
}

/**
 * Renders a cursor-paginated collection with loading/empty/error states and a
 * "Load more" control (or IntersectionObserver auto-load when infiniteScroll).
 */
export function CursorList<T>({
  items,
  isLoading,
  isError,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  renderItem,
  children,
  emptyLabel = "Nothing here yet.",
  errorLabel = "Could not load results.",
  infiniteScroll = false,
}: CursorListProps<T>) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!infiniteScroll) return;
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [infiniteScroll, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="border border-border px-6 py-10 text-center text-sm text-muted-foreground">
        {errorLabel}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="border border-border px-6 py-10 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const rendered = items.map((item, i) => renderItem(item, i));

  return (
    <div>
      {children ? children(rendered) : <div>{rendered}</div>}

      {infiniteScroll ? <div ref={sentinelRef} className="h-8" /> : null}

      {isFetchingNextPage ? (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      ) : hasNextPage && !infiniteScroll ? (
        <div className="mt-6 flex justify-center">
          <GhostButton onClick={fetchNextPage}>Load more</GhostButton>
        </div>
      ) : null}
    </div>
  );
}
