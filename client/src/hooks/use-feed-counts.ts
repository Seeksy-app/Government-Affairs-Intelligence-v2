import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useSeenParams, type FeedKey } from "@/lib/feeds-seen";

// Navigation badges: what arrived today (Eastern) since you last opened the
// page — high-relevance news, releases from the firm's agencies, answers
// written. Opening the page clears it.
export function useFeedCounts(enabled = true): Partial<Record<FeedKey, number>> {
  const { user } = useAuth();
  const seen = useSeenParams();
  const { data } = useQuery<Record<FeedKey, number>>({
    queryKey: ["/api/top-bar-counts", seen],
    queryFn: async () => {
      const res = await fetch(`/api/top-bar-counts${seen ? `?${seen}` : ""}`, { credentials: "include" });
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json();
    },
    enabled: !!user && enabled,
    refetchInterval: 5 * 60 * 1000,
    staleTime: 60 * 1000,
  });
  return data ?? {};
}
