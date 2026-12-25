import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import type { MediaSearch, OutletKey } from "@shared/media-directory";

/** Opening the directory on a topic: carried in the history entry, so the words never sit in the address. */
export type MediaLink = { mediaTopic?: string };

export function useMediaScope() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<{clientId?: string; impersonatingClientId?: string}>({queryKey:["/api/user/role"], enabled:!!user});
  return { scope: [user?.id, data?.impersonatingClientId ?? data?.clientId], isLoading };
}

export function useMediaSearch(input: { query: string; outlet?: OutletKey | null; onAir?: boolean }, enabled = true) {
  // Keyed by firm: each firm's list comes from its own saved stories.
  const { scope, isLoading } = useMediaScope();
  const { query, outlet = null, onAir = false } = input;
  return useQuery<MediaSearch>({
    queryKey: ["/api/media/search", ...scope, query, outlet, onAir],
    queryFn: async () => (await apiRequest("POST", "/api/media/search", { query, outlet, onAir })).json(),
    enabled: enabled && !isLoading,
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export const mediaDate = (iso: string) =>
  // A date on its own is a calendar day; a time is shown as the day it was in Washington.
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: iso.length === 10 ? "UTC" : "America/New_York" });
