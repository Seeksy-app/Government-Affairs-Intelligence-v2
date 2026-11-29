import { Icon3D, type Icon3DName } from "@/components/icon-3d";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { BarChart3, Layers, Megaphone, MessageCircleQuestion, Newspaper, type LucideIcon } from "lucide-react";
import { openAIChat } from "@/components/global-ai-chat";
import { useAuth } from "@/hooks/use-auth";
import { useSeenParams, type FeedKey } from "@/lib/feeds-seen";

// Daily-read feeds and "Should I be worried?" live in the top bar, next to
// search, so the rail can stay short. Badges count what arrived today
// (Eastern) since you last opened the page: high-relevance news, releases
// from the firm's agencies, answers written. Opening the page clears it.
type CountKey = FeedKey;

const LINKS: Array<{ title: string; url: string; icon: LucideIcon; icon3d: Icon3DName; testId: string; count?: CountKey; countLabel?: string }> = [
  { title: "News", url: "/news", icon: Newspaper, icon3d: "news", testId: "topnav-news", count: "news", countLabel: "new important stories" },
  { title: "Press", url: "/press-releases", icon: Megaphone, icon3d: "press", testId: "topnav-press", count: "press", countLabel: "new releases from your agencies" },
  { title: "Markets", url: "/predictions", icon: BarChart3, icon3d: "markets", testId: "topnav-markets" },
  { title: "Should I be worried?", url: "/briefs", icon: MessageCircleQuestion, icon3d: "worried", testId: "topnav-worried", count: "questions", countLabel: "new answers" },
  { title: "Cards", url: "/cards", icon: Layers, icon3d: "cards", testId: "topnav-cards" },
];

export function TopBarLinks() {
  const [location] = useLocation();
  const { user } = useAuth();
  const seen = useSeenParams();
  const { data: counts } = useQuery<Record<CountKey, number>>({
    queryKey: ["/api/top-bar-counts", seen],
    queryFn: async () => {
      const res = await fetch(`/api/top-bar-counts${seen ? `?${seen}` : ""}`, { credentials: "include" });
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json();
    },
    enabled: !!user,
    refetchInterval: 5 * 60 * 1000,
    staleTime: 60 * 1000,
  });

  return (
    <nav className="hidden items-stretch gap-1 py-1.5 lg:flex" aria-label="Feeds">
      {LINKS.map((l) => {
        const active = location === l.url || location.startsWith(l.url + "/");
        // The page you're on has nothing unseen.
        const n = l.count && !active ? counts?.[l.count] ?? 0 : 0;
        return (
          <Link
            key={l.url}
            href={l.url}
            aria-current={active ? "page" : undefined}
            aria-label={n > 0 ? `${l.title} — ${n} ${l.countLabel}` : l.title}
            title={n > 0 ? `${n} ${l.countLabel} since you last looked` : undefined}
            data-testid={l.testId}
            className={`relative flex min-w-[72px] flex-col items-center justify-center gap-1 rounded-lg px-3 py-1 outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring/50 ${
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <span className="relative">
              <Icon3D name={l.icon3d} className="h-8 w-8" />
              {n > 0 && (
                <span
                  className="absolute -right-3 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#078ACB] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-card"
                  data-testid={`${l.testId}-count`}
                >
                  {n > 9 ? "9+" : n}
                </span>
              )}
            </span>
            <span className={`whitespace-nowrap text-xs leading-none ${active ? "font-semibold" : "font-medium"}`}>{l.title}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => openAIChat()}
        className="flex min-w-[72px] flex-col items-center justify-center gap-1 rounded-lg px-3 py-1 text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring/50"
        data-testid="topnav-research-assistant"
      >
        <Icon3D name="assistant" className="h-8 w-8" />
        <span className="whitespace-nowrap text-xs font-medium leading-none">Research assistant</span>
      </button>
    </nav>
  );
}
