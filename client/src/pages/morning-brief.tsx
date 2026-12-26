import { registerDate } from "@shared/publication-window";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { ScoreBadge } from "@/components/score-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ExternalLink,
  FileText,
  Users,
  AlertCircle,
  Clock,
  Info,
  RefreshCw,
  Megaphone,
  Loader2,
  ShieldQuestion,
} from "lucide-react";
import { useAskBrief } from "@/components/briefs/ask-box";
import { AtAGlance, MarketsPanel } from "@/components/today/today-rail";
import { RecentQuestions } from "@/components/today/recent-questions";
import { BannerWeather, DcOutlookPanel } from "@/components/today/banner-weather";
import { AddToStrategy } from "@/components/add-to-strategy";
import { AskPanel } from "@/components/today/ask-panel";
import { CapitolCalendar } from "@/components/today/capitol-calendar";
import { PageTitle, Panel, PanelHead, StatusStrip, TEXT_LINK, WorkspacePage } from "@/components/workspace";
import { SetupInvite, WelcomeCard } from "@/components/today/setup-cards";
import { Shortcuts } from "@/components/today/shortcuts";
import { CardReplies } from "@/components/today/card-replies";
import { useFirmSetup } from "@/hooks/use-firm-setup";
import { WeatherWatchCard } from "@/components/today/weather-watch";

// ─── Types ────────────────────────────────────────────────────────────────────

interface FocusPerson {
  name: string;
  title: string;
  office: string;
}

interface RankedItem {
  id: string;
  type: "press_release" | "news";
  title: string;
  summary: string | null;
  source: string;
  url: string;
  publishedAt: string | null;
  score: number;
  whyItMatters: string;
  whoToFocusOn: FocusPerson[];
}

interface BriefResult {
  clientId: string;
  clientName: string;
  industries: string[];
  watchlistTopics: string[];
  highRelevance: RankedItem[];
  worthWatching: RankedItem[];
  generatedAt: string;
  cachedSnapshot?: boolean;
  latest?: { news: string | null; newsSource?: string | null; press: string | null };
  scoringMetadata: {
    totalItemsConsidered: number;
    highRelevanceCount: number;
    worthWatchingCount: number;
    ignoredCount: number;
    claudeCallsMadeThisRender: number;
    windowUsedHours: number;
  };
}

interface UserRole {
  isSuperAdmin: boolean;
  clientId?: string;
  clientName?: string;
  impersonatingClientId?: string;
  impersonatingClientName?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string | null, source?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  const day = registerDate(source, d);
  if (day) return day;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function scoreColor(score: number) {
  // Relevance is information, not alarm: high scores get the brand blue.
  if (score >= 70) return "bg-primary/10 text-primary border-primary/20";
  if (score >= 40) return "bg-muted text-foreground border-border";
  return "bg-muted text-muted-foreground border-border";
}

// The brief's identity follows the clock.
function getBriefIdentity() {
  const hour = new Date().getHours();
  if (hour < 12) return { label: "morning brief", greeting: "Good morning" };
  if (hour < 17) return { label: "afternoon brief", greeting: "Good afternoon" };
  return { label: "evening brief", greeting: "Good evening" };
}

function getTodayLine() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

// ─── Side Panel ───────────────────────────────────────────────────────────────

function ItemPanel({
  item,
  open,
  onClose,
  onCreateBrief,
  onAsk,
  isAsking,
}: {
  item: RankedItem | null;
  open: boolean;
  onClose: () => void;
  onCreateBrief: (item: RankedItem) => void;
  onAsk: (item: RankedItem) => void;
  isAsking: boolean;
}) {
  if (!item) return null;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader className="pr-8">
          <div className="flex items-center gap-2 mb-2">
            <ScoreBadge
              score={item.score}
              label="Score"
              className={`px-2.5 py-0.5 text-xs font-semibold ${scoreColor(item.score)}`}
            />
            <Badge variant="outline" className="text-xs">
              {item.type === "press_release" ? "Press Release" : "News"}
            </Badge>
          </div>
          <SheetTitle className="text-base font-semibold leading-snug text-left">
            {item.title}
          </SheetTitle>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
            <span className="font-medium">{item.source}</span>
            {item.publishedAt && (
              <>
                <span>·</span>
                <Clock className="h-3 w-3" />
                <span>{formatDate(item.publishedAt, item.source)}</span>
              </>
            )}
          </div>
        </SheetHeader>

        <div className="mt-6 space-y-5">
          {/* Why it matters */}
          {item.whyItMatters && (
            <div className="rounded-lg bg-primary/5 border border-primary/15 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary mb-2">
                Why It Matters
              </p>
              <p className="text-sm leading-relaxed">{item.whyItMatters}</p>
            </div>
          )}

          {/* Summary */}
          {item.summary && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                Summary
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {item.summary}
              </p>
            </div>
          )}

          {/* Suggested contacts */}
          {item.whoToFocusOn.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Suggested Contacts
                </p>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center">
                        <Badge
                          variant="outline"
                          className="text-[10px] py-0 px-1.5 ml-1 cursor-default"
                        >
                          beta
                        </Badge>
                        <Info className="h-3 w-3 text-muted-foreground ml-1" />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs text-xs">
                      These matches are keyword-based and may not reflect precise
                      jurisdiction. Manual verification recommended.
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <div className="space-y-2">
                {item.whoToFocusOn.map((p, i) => (
                  <div
                    key={i}
                    className="rounded-md border bg-muted/30 px-3 py-2"
                  >
                    <p className="text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.title}
                      {p.office && ` · ${p.office}`}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-2 pt-2 border-t">
            {item.url && (
              <Button variant="outline" size="sm" asChild>
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Read original
                </a>
              </Button>
            )}
            <Button size="sm" onClick={() => onAsk(item)} disabled={isAsking}>
              {isAsking ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <ShieldQuestion className="h-4 w-4 mr-2" />
              )}
              Should I be worried?
            </Button>
            {item.url && (
              <Button variant="ghost" size="sm" onClick={() => onCreateBrief(item)}>
                <FileText className="h-4 w-4 mr-2" />
                Brief from this article only
              </Button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Item Card ────────────────────────────────────────────────────────────────

const typeLabel = (item: RankedItem) => (item.type === "press_release" ? "Press Release" : "News");

function ItemMeta({ item }: { item: RankedItem }) {
  return (
    <p className="text-[12px] text-muted-foreground">
      <span className="font-semibold">{item.source}</span>
      {item.publishedAt && ` · ${formatDate(item.publishedAt, item.source)}`} · {typeLabel(item)}
    </p>
  );
}

// One ranked item: "feature" is the brief's lead, "row" is everything else.
function ItemCard({
  item,
  variant,
  onClick,
  onAsk,
  isAsking,
}: {
  item: RankedItem;
  variant: "feature" | "row";
  onClick: () => void;
  onAsk?: () => void;
  isAsking?: boolean;
}) {
  const score = (
    <ScoreBadge score={item.score} className={`min-w-[2.25rem] px-1.5 py-0.5 text-[13px] font-bold ${scoreColor(item.score)}`} />
  );

  if (variant === "feature") {
    return (
      <article className="border-l-4 border-l-[#b47829] p-5 max-[760px]:p-4" data-testid="brief-lead">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="rounded bg-[#f5ebdc] px-2 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.4px] text-[#8d5b21] dark:bg-amber-400/15 dark:text-amber-200">
            Top priority
          </span>
          <ItemMeta item={item} />
          <span className="ml-auto">{score}</span>
        </div>
        <h3 className="mb-2 mt-2.5 break-words text-[23px] font-bold leading-[1.3] tracking-[-0.3px] max-[760px]:text-[20px]">{item.title}</h3>
        {item.summary && <p className="line-clamp-3 max-w-[800px] text-[14px] leading-[1.55] text-muted-foreground">{item.summary}</p>}
        {item.whyItMatters && (
          <div className="my-3.5 rounded-md bg-[#f5f8fb] px-3.5 py-3 dark:bg-muted/60">
            <p className="text-[11px] font-bold uppercase tracking-[0.4px] text-primary">Why it matters</p>
            <p className="mt-0.5 text-[14px]">{item.whyItMatters}</p>
          </div>
        )}
        <div className="mt-3.5 flex flex-wrap items-start gap-2.5">
          <Button size="sm" className="text-[13px]" onClick={onClick} data-testid="button-lead-read">
            Read analysis
          </Button>
          {item.url && (
            <Button size="sm" variant="outline" className="text-[13px]" asChild>
              <a href={item.url} target="_blank" rel="noopener noreferrer" data-testid="link-lead-source">
                <ExternalLink />
                View source
              </a>
            </Button>
          )}
          <Button size="sm" variant="outline" className="text-[13px]" onClick={onAsk} disabled={isAsking} data-testid="button-lead-ask">
            {isAsking ? <Loader2 className="animate-spin" /> : <ShieldQuestion />}
            Should I be worried?
          </Button>
          <AddToStrategy
            key={item.id}
            question={item.title}
            answer={strategyNotes(item)}
            staffers={[]}
            prominent={false}
            onView={() => {}}
            contentLabel="This story, with its source link"
            contentSource={`${typeLabel(item)} from ${item.source}`}
          />
        </div>
      </article>
    );
  }

  const Icon = item.type === "press_release" ? Megaphone : FileText;
  return (
    <li className="group relative flex items-start gap-3 px-[18px] py-[13px] transition-colors hover:bg-muted/50 max-[760px]:px-3.5">
      <span className="mt-0.5 grid h-[31px] w-[31px] shrink-0 place-items-center rounded-md bg-[#edf4fa] text-[#36779e] dark:bg-muted dark:text-primary max-[760px]:hidden">
        <Icon className="h-[17px] w-[17px]" strokeWidth={1.65} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        {/* The button covers the row; the score above it keeps its own tooltip. */}
        <button
          type="button"
          onClick={onClick}
          className="block w-full break-words text-left text-[14px] font-semibold leading-snug after:absolute after:inset-0 group-hover:text-primary"
          data-testid={`brief-item-${item.id}`}
        >
          {item.title}
        </button>
        <ItemMeta item={item} />
        {item.whyItMatters && <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{item.whyItMatters}</p>}
      </div>
      <span className="relative z-10 shrink-0">{score}</span>
    </li>
  );
}

/** What "Add to your strategy" keeps: the analysis and its source. */
function strategyNotes(item: RankedItem) {
  return [
    item.whyItMatters && `**Why it matters:** ${item.whyItMatters}`,
    item.summary,
    `Source: ${item.url ? `[${item.source}](${item.url})` : item.source}${item.publishedAt ? `, ${formatDate(item.publishedAt, item.source)}` : ""}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

// ─── Summary row ──────────────────────────────────────────────────────────────

// Where each summary card goes: the heading of its section further down.
const PRIORITIES_ID = "brief-what-matters-most";
const WATCHING_ID = "brief-worth-watching";
const REVIEWED_ID = "brief-items-reviewed";

/** Scrolls a section to just below the header and moves focus to its heading. */
function goToSection(headingId: string) {
  const heading = document.getElementById(headingId);
  const scroller = heading?.closest("main");
  if (!heading || !scroller) return;
  heading.focus({ preventScroll: true });
  // The two panels are sections; the reviewed summary is a footer inside one.
  const section = (headingId === REVIEWED_ID ? heading.parentElement : heading.closest("section")) ?? heading;
  // Not scrollIntoView: that also moves the page itself and hides the header.
  scroller.scrollTo({
    top: scroller.scrollTop + section.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

const twoDigits = (n: number) => (n > 0 && n < 10 ? `0${n}` : n.toLocaleString());

function BriefSummary({ brief }: { brief: BriefResult }) {
  const top = brief.highRelevance.length;
  const stats = [
    { n: top, label: top === 1 ? "Top priority" : "Top priorities", note: top > 0 ? "Requires attention" : "None flagged", gold: top > 0, to: PRIORITIES_ID, section: "What matters most" },
    { n: brief.worthWatching.length, label: "Worth watching", note: "Relevant developments", to: WATCHING_ID, section: "Worth watching" },
    { n: brief.scoringMetadata.totalItemsConsidered, label: "Items reviewed", note: "News and agency releases", to: REVIEWED_ID, section: "Items reviewed" },
  ];
  return (
    <ul className="mb-5 grid grid-cols-3 overflow-hidden rounded-lg border bg-card max-[760px]:grid-cols-1" data-testid="brief-summary">
      {stats.map((s, i) => (
        <li key={s.to} className={i > 0 ? "border-l max-[760px]:border-l-0 max-[760px]:border-t" : ""}>
          {/* The focus ring sits inside the card: the row clips anything outside it. */}
          <button
            type="button"
            onClick={() => goToSection(s.to)}
            className="flex h-full w-full items-center gap-[15px] px-[23px] py-4 text-left transition-colors hover:bg-muted/50 focus-visible:!outline-primary focus-visible:![outline-offset:-3px] max-[1100px]:px-4 max-[760px]:px-[15px] max-[760px]:py-[11px]"
            data-testid={`summary-${s.to}`}
          >
            <span className={`min-w-[2ch] text-[32px] font-bold leading-none tracking-[-1px] tabular-nums ${s.gold ? "text-[#a06827] dark:text-amber-300" : ""}`}>
              {twoDigits(s.n)}
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-bold">{s.label}</span>
              <span className="block text-[12px] text-muted-foreground">{s.note}</span>
              <span className="sr-only">Go to {s.section}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The brief keeps counts, not a list, for everything it reviewed. */
function ReviewedSummary({ meta }: { meta: BriefResult["scoringMetadata"] }) {
  return (
    <div className="border-t bg-muted/40 px-[18px] py-3 text-[12px] text-muted-foreground" data-testid="brief-reviewed">
      <h3 id={REVIEWED_ID} tabIndex={-1} className="w-fit font-bold text-foreground">
        Items reviewed
      </h3>
      <p className="mt-0.5">
        {meta.totalItemsConsidered === 0
          ? `No items were reviewed from the last ${meta.windowUsedHours} hours.`
          : [
              `${meta.totalItemsConsidered.toLocaleString()} from the last ${meta.windowUsedHours} hours`,
              `${meta.highRelevanceCount} top ${meta.highRelevanceCount === 1 ? "priority" : "priorities"}`,
              `${meta.worthWatchingCount} worth watching`,
              `${meta.ignoredCount} other ${meta.ignoredCount === 1 ? "item" : "items"} not shown`,
            ].join(" · ")}
      </p>
    </div>
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function BriefSkeleton() {
  return (
    <Panel>
      <PanelHead size="lg" title="What matters most" />
      <div className="space-y-6 p-5" aria-busy="true" aria-label="Loading your brief">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** Worth watching starts short; "View all" shows the rest in place. */
const WATCHING_SHOWN = 5;

// ─── Main page ────────────────────────────────────────────────────────────────

export default function MorningBriefPage() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [selectedItem, setSelectedItem] = useState<RankedItem | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAllWatching, setShowAllWatching] = useState(false);
  const { toast } = useToast();
  const search = useSearch();
  const [welcome, setWelcome] = useState(() => new URLSearchParams(search).get("welcome") === "1");

  // Onboarding answers decide what's on this page.
  const { data: setup, isError: setupFailed } = useFirmSetup();
  const prefs = setup?.profile?.onboarding ?? {};
  const weatherPref = prefs.weather ?? "often";
  const showMarkets = prefs.markets === "yes";

  const { data: userRole } = useQuery<UserRole>({
    queryKey: ["/api/user/role"],
    enabled: !!user,
  });

  const effectiveClientId =
    userRole?.isSuperAdmin && userRole?.impersonatingClientId
      ? userRole.impersonatingClientId
      : userRole?.clientId;

  const {
    data: brief,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery<BriefResult>({
    queryKey: ["/api/morning-brief", effectiveClientId],
    queryFn: async () => {
      const res = await fetch(`/api/morning-brief/${effectiveClientId}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message ?? `${res.status}`);
      }
      return res.json();
    },
    enabled: !!effectiveClientId && (setupFailed || (!!setup && !setup.needsOnboarding)),
    staleTime: 10 * 60 * 1000, // match server-side cache TTL
    retry: 1, // fail fast — surface the error instead of minutes of skeleton
  });

  function openItem(item: RankedItem) {
    setSelectedItem(item);
    setPanelOpen(true);
  }

  // Auto-open item from ?openItem= query param (deep-link from dashboard)
  useEffect(() => {
    if (!brief) return;
    const params = new URLSearchParams(window.location.search);
    const openItemId = params.get("openItem");
    if (!openItemId) return;

    const allItems = [...brief.highRelevance, ...brief.worthWatching];
    const item = allItems.find((i) => i.id === openItemId);
    if (item) {
      setSelectedItem(item);
      setPanelOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [brief]);

  function contextFor(item: RankedItem): string | null {
    if (!brief) return null;
    const lines: string[] = [];
    lines.push(`Client: ${brief.clientName}`);
    if (brief.industries?.length) lines.push(`Industries: ${brief.industries.join(", ")}`);
    if (brief.watchlistTopics?.length) lines.push(`Watchlist topics: ${brief.watchlistTopics.join(", ")}`);
    if (item.whyItMatters) lines.push(`\nWhy this item matters: ${item.whyItMatters}`);
    return lines.join("\n").slice(0, 2000);
  }

  function handleCreateBrief(item: RankedItem) {
    const params = new URLSearchParams();
    if (item.url) params.set("url0", item.url);
    params.set("title", item.title.slice(0, 120));
    const context = contextFor(item);
    if (context) params.set("clientContext", context);
    navigate(`/briefs/new?${params.toString()}`);
  }

  // The headline (plus its link) goes through automatic source discovery.
  const ask = useAskBrief();
  function handleAsk(item: RankedItem) {
    const question = [item.title, item.url].filter(Boolean).join("\n").slice(0, 1000);
    ask.mutate({ question, clientContext: contextFor(item) });
  }

  // Ask for a fresh ranking (the page normally shows the last one instantly).
  async function handleRefresh() {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/morning-brief/${effectiveClientId}?fresh=1`, { credentials: "include" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message ?? `${res.status}`);
      queryClient.setQueryData(["/api/morning-brief", effectiveClientId], await res.json());
    } catch (err) {
      // Keep the current brief on screen; just say the refresh didn't work.
      toast({ title: "Couldn't refresh the brief", description: (err as Error).message, variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  }

  const generated = brief?.generatedAt ? new Date(brief.generatedAt) : null;
  const generatedAt = generated?.toLocaleString("en-US", {
    // A brief from an earlier day says which day.
    ...(generated.toDateString() === new Date().toDateString() ? {} : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });

  const { label: briefLabel, greeting } = getBriefIdentity();
  const windowHours = brief?.scoringMetadata.windowUsedHours;
  const practice = brief?.clientName ?? userRole?.impersonatingClientName ?? userRole?.clientName ?? setup?.firmName;
  const [lead, ...otherPriorities] = brief?.highRelevance ?? [];
  const watching = brief?.worthWatching ?? [];
  const watchingShown = showAllWatching ? watching : watching.slice(0, WATCHING_SHOWN);

  if (setup?.needsOnboarding) return (
    <WorkspacePage>
      <section className="rounded-xl bg-[#14253d] p-6 text-white sm:p-10">
        <p className="text-sm font-semibold text-amber-200">{setup.firmName || "Your office"} · Today</p>
        <h1 className="ga-serif mt-4 text-4xl">What do you need to brief today?</h1>
        <p className="my-5 max-w-xl leading-relaxed">Ask a public research question, compare sources on the Strategy Map and take the links into a draft. Work for your own office or choose an available client.</p>
        <Button variant="secondary" onClick={() => navigate("/strategy")}>Open Strategy Map</Button>
      </section>
      <section className="rounded-xl border bg-card p-6">
        <h2 className="ga-serif text-2xl">Personalize your daily briefing</h2>
        <p className="my-3 text-muted-foreground">Choose what Today should monitor. You can set this up after exploring the map.</p>
        <Button variant="outline" onClick={() => navigate("/onboarding")}>Set up Today</Button>
      </section>
    </WorkspacePage>
  );

  return (
    <WorkspacePage>
      <StatusStrip status={<BannerWeather />}>
        {getTodayLine()}
        {practice && (
          <>
            {" · "}
            <b className="font-bold">{practice}</b>
          </>
        )}
      </StatusStrip>

      <PageTitle
        testId="text-dashboard-title"
        eyebrow="Your daily intelligence briefing"
        title={`${greeting}${user?.firstName ? `, ${user.firstName}` : ""}.`}
        description={
          <>
            <span data-testid="text-brief-title">Your {briefLabel}</span> for{" "}
            <span className="font-semibold text-foreground">{practice ?? "your firm"}</span>, ranked from
            {windowHours ? ` the last ${windowHours} hours of` : ""} news and agency press releases.
          </>
        }
        action={<div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate("/strategy")}>Open Strategy Map</Button>
          {brief && (
            <Button variant="outline" className="text-[13px]" disabled={refreshing} onClick={handleRefresh} data-testid="button-refresh-brief">
              <RefreshCw className={refreshing ? "animate-spin" : ""} />
              {refreshing ? "Refreshing…" : `Refresh · ${generatedAt}`}
            </Button>
          )}</div>
        }
      />

      {brief && <>
        <BriefSummary brief={brief} />
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" data-testid="source-dates">
          <b>{brief.cachedSnapshot || error ? "Earlier snapshot" : "Brief generated"} · {generatedAt}</b>
          {(["news", "press"] as const).map(key => {
            const date = brief.latest?.[key];
            return <span key={key}>{key === "news" ? "News" : "Agency releases"} · {date ? "Latest stored publication " + (registerDate(key === "news" ? brief.latest?.newsSource : null, new Date(date)) ?? new Date(date).toLocaleDateString()) : "No dated records in this window"}</span>;
          })}
        </div>
      </>}

      <div className="grid grid-cols-[minmax(0,1fr)_310px] items-start gap-5 max-[1100px]:grid-cols-[minmax(0,1fr)_265px] max-[760px]:grid-cols-1">
        <div className="min-w-0 space-y-[17px]" data-testid="section-morning-brief">
          {/* Shown once, right after onboarding. */}
          {welcome && setup && (
            <WelcomeCard
              clients={setup.clients}
              onDismiss={() => {
                setWelcome(false);
                window.history.replaceState(null, "", window.location.pathname);
              }}
            />
          )}

          {isLoading && <BriefSkeleton />}

          {/* No client context */}
          {!isLoading && userRole && !effectiveClientId && (
            <div className="rounded-lg border border-dashed bg-card p-8 text-center">
              <AlertCircle className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <p className="mb-1 text-[14px] font-semibold">No client context</p>
              <p className="text-[13px] text-muted-foreground">Impersonate a client from the Admin panel to view their morning brief.</p>
            </div>
          )}

          {/* Error (a brief that loaded earlier stays below) */}
          {!isLoading && error && (
            <div className="flex gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4" role="alert">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-destructive">Couldn't load the brief</p>
                <p className="mt-0.5 break-words text-[13px] text-muted-foreground">{(error as Error).message}</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()} disabled={isFetching} data-testid="button-retry-brief">
                  {isFetching ? "Trying…" : "Try again"}
                </Button>
              </div>
            </div>
          )}

          {brief && (
            <>
              <Panel testId="panel-top-priorities">
                <PanelHead
                  size="lg"
                  headingId={PRIORITIES_ID}
                  title="What matters most"
                  action={
                    <span className="text-[11px] font-bold uppercase tracking-[1px] text-muted-foreground">Last {windowHours} hours</span>
                  }
                />
                {lead ? (
                  <ItemCard item={lead} variant="feature" onClick={() => openItem(lead)} onAsk={() => handleAsk(lead)} isAsking={ask.isPending} />
                ) : (
                  <p className="p-5 text-[14px] text-muted-foreground">
                    {brief.scoringMetadata.totalItemsConsidered === 0
                      ? "No records available to assess. Check source coverage before drawing conclusions."
                      : "No high-priority items among the records reviewed."}
                  </p>
                )}
                {otherPriorities.length > 0 && (
                  <ul className="divide-y border-t" aria-label="More top priorities">
                    {otherPriorities.map((item) => (
                      <ItemCard key={item.id} item={item} variant="row" onClick={() => openItem(item)} />
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel testId="panel-worth-watching">
                <PanelHead
                  size="lg"
                  headingId={WATCHING_ID}
                  title="Worth watching"
                  action={
                    watching.length > WATCHING_SHOWN && (
                      <button
                        type="button"
                        className={TEXT_LINK}
                        aria-expanded={showAllWatching}
                        onClick={() => setShowAllWatching(!showAllWatching)}
                        data-testid="button-watching-all"
                      >
                        {showAllWatching ? "Show fewer" : `View all ${watching.length}`}
                      </button>
                    )
                  }
                />
                {watching.length > 0 ? (
                  <ul className="divide-y">
                    {watchingShown.map((item) => (
                      <ItemCard key={item.id} item={item} variant="row" onClick={() => openItem(item)} />
                    ))}
                  </ul>
                ) : (
                  <p className="p-5 text-[14px] text-muted-foreground">Nothing else to watch right now.</p>
                )}
                <ReviewedSummary meta={brief.scoringMetadata} />
              </Panel>
            </>
          )}

          <RecentQuestions />
          {setup && !setup.onboarded && !welcome && <SetupInvite />}
        </div>

        <aside className="min-w-0 space-y-[17px]" aria-label="At a glance">
          <CardReplies />
          <AskPanel />
          {weatherPref === "often" && <WeatherWatchCard />}
          <CapitolCalendar />
          <AtAGlance />
          <Shortcuts />
          {weatherPref === "sometimes" && <WeatherWatchCard />}
          {/* The forecast always shows; the weather answer only moves the alerts card. */}
          <DcOutlookPanel />
        </aside>
      </div>
      {/* Across the bottom: in either column it leaves the other one short. */}
      {showMarkets && (
        <div className="mt-[17px]">
          <MarketsPanel />
        </div>
      )}

      {/* Side Panel */}
      <ItemPanel
        item={selectedItem}
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onCreateBrief={handleCreateBrief}
        onAsk={handleAsk}
        isAsking={ask.isPending}
      />
    </WorkspacePage>
  );
}
