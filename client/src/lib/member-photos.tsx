import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Landmark } from "lucide-react";

// Official Congress.gov portraits keyed by Member name (server/services/member-photos.ts).
export function useMemberPhotos(): Record<string, string> {
  const { data } = useQuery<Record<string, string>>({
    queryKey: ["/api/member-photos"],
    staleTime: 6 * 60 * 60 * 1000,
    retry: false,
  });
  return data ?? {};
}

// A Member's portrait in a round frame, falling back to the Capitol icon when
// there's no photo or it fails to load.
export function MemberPhoto({
  url,
  name,
  className = "h-7 w-7",
  iconClassName = "h-3.5 w-3.5",
}: {
  url?: string | null;
  name?: string | null;
  className?: string;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <Landmark className={`${iconClassName} shrink-0`} aria-hidden />;
  return (
    <img
      src={url}
      alt={name ? `Official portrait of ${name}` : ""}
      title={name ?? undefined}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-full bg-muted object-cover object-top ring-1 ring-border`}
    />
  );
}
