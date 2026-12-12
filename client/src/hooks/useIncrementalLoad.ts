import { useEffect, useRef } from "react";

type IncrementalLoadOptions = {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
};

/** Loads the next small result batch shortly before the user reaches the end. */
export function useIncrementalLoad({ hasMore, isLoading, onLoadMore }: IncrementalLoadOptions) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef(onLoadMore);
  loadMoreRef.current = onLoadMore;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || isLoading) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) loadMoreRef.current();
      },
      { rootMargin: "600px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading]);

  return sentinelRef;
}
