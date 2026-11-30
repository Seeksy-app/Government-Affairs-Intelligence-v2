import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertTriangle,
  Beaker,
  Cloud,
  DollarSign,
  ExternalLink,
  Film,
  Globe,
  Heart,
  Landmark,
  RefreshCw,
  Search,
  Star,
  TrendingUp,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { formatVolume } from "@/lib/kalshi-visuals";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

interface Market {
  ticker: string;
  event_ticker: string;
  title: string;
  subtitle?: string;
  yes_price: number;
  no_price: number;
  volume: number;
  volume_24h?: number;
  open_interest: number;
  status: string;
  close_time: string;
  category?: string;
  image_url?: string | null;
  /** The event's question, shared by all its outcomes. */
  event_title?: string;
  /** This market's answer within its event, e.g. a candidate. */
  outcome?: string;
  /** Set on Polymarket markets (normalized to this shape by the server). */
  source?: "polymarket";
  url?: string;
}

/** One question ("Who will be the next Speaker?") and its answers. */
interface MarketEvent {
  key: string;
  title: string;
  image: string | null;
  /** Likeliest first. */
  outcomes: Market[];
  /** True when the event is a single Yes/No question. */
  binary: boolean;
  volume: number;
  volume24h: number;
  /** Earliest close among its outcomes, as a timestamp (NaN when unknown). */
  closesAt: number;
  url: string;
  /** Rank in the source's own activity order (its most-traded first). */
  rank: number;
}

type MarketSource = "kalshi" | "polymarket";
const SOURCES: { value: MarketSource; label: string }[] = [
  { value: "kalshi", label: "Kalshi" },
  { value: "polymarket", label: "Polymarket" },
];
const SOURCE_LABEL: Record<MarketSource, string> = { kalshi: "Kalshi", polymarket: "Polymarket" };
const STORAGE_KEY_SOURCE = "predictions_source";
const STORAGE_KEY_DEFAULT_CATEGORY = "predictions_default_category";

interface MarketCategory {
  id: string;
  label: string;
  icon: LucideIcon;
  apiCategory: string;
}

const MARKET_CATEGORIES: MarketCategory[] = [
  { id: "politics", label: "Politics", icon: Landmark, apiCategory: "Politics" },
  { id: "economics", label: "Economics", icon: DollarSign, apiCategory: "Economics" },
  { id: "financials", label: "Financials", icon: TrendingUp, apiCategory: "Financials" },
  { id: "world", label: "World", icon: Globe, apiCategory: "World" },
  { id: "health", label: "Health", icon: Heart, apiCategory: "Health" },
  { id: "climate", label: "Climate & Weather", icon: Cloud, apiCategory: "Climate and Weather" },
  { id: "tech", label: "Tech & Science", icon: Beaker, apiCategory: "Tech" },
  { id: "culture", label: "Culture", icon: Film, apiCategory: "Culture" },
  { id: "sports", label: "Sports", icon: Trophy, apiCategory: "Sports" },
];

// Politics topics, matched as whole words against the question and answer.
type Topic = "all" | "congress" | "white-house" | "courts" | "elections" | "states" | "world";
const TOPICS: { value: Topic; label: string; words?: RegExp }[] = [
  { value: "all", label: "All" },
  {
    value: "congress",
    label: "Congress",
    words: /\b(congress|senate|senators?|house|speaker|representatives?|bills?|acts?|shutdown|filibuster|debt ceiling|appropriations?|impeach\w*|majority leader)\b/i,
  },
  {
    value: "white-house",
    label: "White House",
    words: /\b(trump|vance|president|presidential|white house|cabinet|secretary|executive orders?|pardons?|tariffs?|fed chair|nominat\w+|confirm\w*)\b/i,
  },
  {
    value: "courts",
    label: "Courts",
    words: /\b(supreme court|scotus|courts?|justices?|judges?|rulings?|indict\w*|lawsuits?)\b/i,
  },
  {
    value: "elections",
    label: "Elections",
    words: /\b(elections?|primary|primaries|nominee|midterms?|democrats?|democratic|republicans?|gop|seats?|202[6-9]|2030)\b/i,
  },
  {
    value: "states",
    label: "States & local",
    words: /\b(governors?|mayors?|state|legislature|ballot measures?|city|county|attorney general)\b/i,
  },
  {
    value: "world",
    label: "World",
    words: /\b(prime minister|chancellor|parliament|uk|britain|france|french|germany|canada|mexico|brazil|japan|india|china|russia|ukraine|israel|iran|gaza|nato|ceasefire|war)\b/i,
  },
];

type SortOption = "traded" | "today" | "closing" | "close-call";
const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "traded", label: "Most traded" },
  { value: "today", label: "Most active today" },
  { value: "closing", label: "Closing soonest" },
  { value: "close-call", label: "Closest calls" },
];

const REFRESH_MS = 5 * 60 * 1000;
const PAGE_SIZE = 24;
const OUTCOMES_ON_CARD = 4;

const BAND_TAB =
  "gap-1.5 rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";
const BAND_FILTER =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-white/75 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 aria-pressed:bg-white aria-pressed:text-[#14253D] aria-pressed:shadow-sm";
const CHIP =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm";

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

function savedCategory(): string {
  const id = readStored(STORAGE_KEY_DEFAULT_CATEGORY);
  return MARKET_CATEGORIES.some((c) => c.id === id) ? (id as string) : "politics";
}

/**
 * Polymarket reports dollars; Kalshi reports contracts traded (each pays $1
 * if right), so its volume is a count, not a dollar figure.
 */
function fmtVolume(n: number, source: MarketSource): string {
  if (source === "polymarket") return formatVolume(n);
  const v = n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n.toLocaleString();
  return `${v} contracts`;
}

/** "72%", with the extremes said plainly instead of as 0% / 100%. */
function pct(n: number): string {
  if (n <= 0) return "<1%";
  if (n >= 100) return ">99%";
  return `${n}%`;
}

/** The answer's own label within its event. */
function outcomeLabel(m: Market): string {
  if (m.outcome) return m.outcome;
  if (m.subtitle) return m.subtitle;
  return m.title;
}

function eventUrl(m: Market): string {
  return m.url ?? `https://kalshi.com/markets/${encodeURIComponent(m.event_ticker)}`;
}

/** Group a source's markets into questions, keeping the source's own order. */
function groupEvents(markets: Market[]): MarketEvent[] {
  const byKey = new Map<string, MarketEvent>();
  markets.forEach((m, i) => {
    const key = m.event_ticker || m.ticker;
    let ev = byKey.get(key);
    if (!ev) {
      ev = {
        key,
        title: m.event_title || m.title,
        image: m.image_url ?? null,
        outcomes: [],
        binary: true,
        volume: 0,
        volume24h: 0,
        closesAt: NaN,
        url: eventUrl(m),
        rank: i,
      };
      byKey.set(key, ev);
    }
    ev.outcomes.push(m);
    ev.volume += m.volume || 0;
    ev.volume24h += m.volume_24h || 0;
    const t = new Date(m.close_time).getTime();
    if (Number.isFinite(t) && !(t >= ev.closesAt)) ev.closesAt = t;
    if (!ev.image && m.image_url) ev.image = m.image_url;
  });
  const events = Array.from(byKey.values());
  for (const ev of events) {
    ev.outcomes.sort((a, b) => b.yes_price - a.yes_price);
    // A question with a single market shows its odds big; its answer label
    // ("Before 2027") becomes a line under the question.
    ev.binary = ev.outcomes.length === 1;
    if (ev.outcomes.length === 1 && !ev.outcomes[0].event_title) ev.title = ev.outcomes[0].title;
  }
  return events;
}

/** How close the leading answer is to being contested (0 = dead heat). */
function closeness(ev: MarketEvent): number {
  const [a, b] = ev.outcomes;
  if (ev.binary || !b) return Math.abs((a?.yes_price ?? 50) - 50) * 2;
  return Math.abs(a.yes_price - b.yes_price);
}

function sortEvents(events: MarketEvent[], sort: SortOption, now: number): MarketEvent[] {
  const out = [...events];
  switch (sort) {
    case "today":
      return out.sort((a, b) => b.volume24h - a.volume24h || a.rank - b.rank);
    case "closing": {
      // Still-open questions by close date; ones past their close date (awaiting
      // a result) and undated ones go last.
      const key = (e: MarketEvent) => (Number.isFinite(e.closesAt) && e.closesAt >= now ? e.closesAt : Infinity);
      return out.sort((a, b) => key(a) - key(b) || a.rank - b.rank);
    }
    case "close-call":
      return out.sort((a, b) => closeness(a) - closeness(b) || a.rank - b.rank);
    default:
      return out.sort((a, b) => b.volume - a.volume || a.rank - b.rank);
  }
}

function matchesTopic(ev: MarketEvent, topic: Topic): boolean {
  const rule = TOPICS.find((t) => t.value === topic)?.words;
  if (!rule) return true;
  if (rule.test(ev.title)) return true;
  return ev.outcomes.some((m) => rule.test(m.title) || (m.outcome ? rule.test(m.outcome) : false));
}

function matchesSearch(ev: MarketEvent, q: string): boolean {
  if (!q) return true;
  if (ev.title.toLowerCase().includes(q)) return true;
  return ev.outcomes.some(
    (m) =>
      m.title.toLowerCase().includes(q) ||
      outcomeLabel(m).toLowerCase().includes(q) ||
      m.ticker.toLowerCase().includes(q),
  );
}

function closeLabel(closesAt: number, now: number): { text: string; tone: "soon" | "past" | "plain" } | null {
  if (!Number.isFinite(closesAt)) return null;
  if (closesAt < now) return { text: "Awaiting result", tone: "past" };
  const d = new Date(closesAt);
  // Calendar days in the viewer's time zone (DST-safe), not 24-hour blocks.
  const startOfDay = (t: number) => {
    const x = new Date(t);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const today = startOfDay(now);
  const days = Math.round((startOfDay(closesAt).getTime() - today.getTime()) / 86_400_000);
  if (days <= 0) return { text: "Closes today", tone: "soon" };
  if (days === 1) return { text: "Closes tomorrow", tone: "soon" };
  if (days < 7) return { text: `Closes ${d.toLocaleDateString("en-US", { weekday: "short" })}`, tone: "soon" };
  const sameYear = d.getFullYear() === today.getFullYear();
  return {
    text: `Closes ${d.toLocaleDateString("en-US", { month: "short", day: sameYear ? "numeric" : undefined, year: sameYear ? undefined : "numeric" })}`,
    tone: "plain",
  };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function PredictionsPage() {
  const [activeCategory, setActiveCategory] = useState(savedCategory);
  const [defaultCategory, setDefaultCategory] = useState(savedCategory);
  const [source, setSource] = useState<MarketSource>(() =>
    readStored(STORAGE_KEY_SOURCE) === "polymarket" ? "polymarket" : "kalshi",
  );
  const [searchText, setSearchText] = useState("");
  const [topic, setTopic] = useState<Topic>("all");
  const [sort, setSort] = useState<SortOption>("traded");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // One clock for sorting and labels, ticking each minute so "Updated 3 min
  // ago", "Closes today" and the closing order stay true.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const category = MARKET_CATEGORIES.find((c) => c.id === activeCategory) ?? MARKET_CATEGORIES[0];

  const marketsQuery = useQuery<{ markets: Market[]; stale?: boolean }>({
    queryKey: [`/api/${source}/markets`, category.apiCategory],
    queryFn: async () => {
      const params = new URLSearchParams({ status: "open", limit: "400", category: category.apiCategory, whole_events: "1" });
      const res = await apiRequest("GET", `/api/${source}/markets?${params}`);
      return res.json();
    },
    refetchInterval: REFRESH_MS,
    staleTime: REFRESH_MS - 60_000,
    refetchOnWindowFocus: true,
  });
  const { data, isLoading, isError, isFetching, refetch, dataUpdatedAt } = marketsQuery;

  const events = useMemo(() => (data ? groupEvents(data.markets ?? []) : null), [data]);

  const q = searchText.trim().toLowerCase();
  const isPolitics = category.id === "politics";
  const topicCounts = useMemo(() => {
    const counts = {} as Record<Topic, number>;
    for (const t of TOPICS) counts[t.value] = events ? events.filter((e) => matchesTopic(e, t.value)).length : 0;
    return counts;
  }, [events]);

  const visible = useMemo(() => {
    if (!events) return [];
    const filtered = events.filter((e) => matchesSearch(e, q) && (!isPolitics || matchesTopic(e, topic)));
    return sortEvents(filtered, sort, now);
  }, [events, q, isPolitics, topic, sort, now]);

  // The open dialog follows refreshed odds; it closes if the question leaves.
  const selected = selectedKey ? (events?.find((e) => e.key === selectedKey) ?? null) : null;
  useEffect(() => {
    setSelectedKey(null);
  }, [source, category.id]);
  useEffect(() => {
    // Forget a question that dropped out of the loaded results, so it can't
    // pop open again if it comes back on a later refresh.
    if (selectedKey && events && !events.some((e) => e.key === selectedKey)) setSelectedKey(null);
  }, [events, selectedKey]);

  const filtersOn = q.length > 0 || (isPolitics && topic !== "all");

  const resetView = () => {
    setShown(PAGE_SIZE);
    setSearchText("");
    setTopic("all");
  };
  const pickCategory = (id: string) => {
    setActiveCategory(id);
    resetView();
  };
  const pickSource = (s: MarketSource) => {
    setSource(s);
    writeStored(STORAGE_KEY_SOURCE, s);
    resetView();
  };
  const makeDefault = () => {
    setDefaultCategory(category.id);
    writeStored(STORAGE_KEY_DEFAULT_CATEGORY, category.id);
  };

  // ---- Header stats, only once the data they describe has loaded ----
  const stats = (
    [
      events
        ? {
            label: `${events.length} open ${events.length === 1 ? "question" : "questions"}`,
            tone: "primary",
            testId: "stat-questions",
          }
        : null,
      events
        ? (() => {
            const today = events.reduce((n, e) => n + e.volume24h, 0);
            return today > 0 ? { label: `${fmtVolume(today, source)} traded today`, testId: "stat-traded-today" } : null;
          })()
        : null,
      events
        ? (() => {
            const n = events.filter((e) => e.closesAt >= now && e.closesAt - now < 7 * 86_400_000).length;
            return n > 0 ? { label: `${n} closing this week`, testId: "stat-closing-week" } : null;
          })()
        : null,
    ] as (HeaderStat | null)[]
  ).filter((x): x is HeaderStat => x !== null);

  const updated = dataUpdatedAt ? formatDistanceToNowStrict(dataUpdatedAt, { addSuffix: true }) : null;
  const stale = (isError && !!data) || !!data?.stale;

  const body = (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={`Search ${category.label.toLowerCase()} questions or names`}
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setShown(PAGE_SIZE);
            }}
            className="pl-9 pr-9"
            aria-label="Search prediction markets"
            data-testid="input-search-markets"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={sort} onValueChange={(v) => setSort(v as SortOption)}>
            <SelectTrigger className="w-[190px]" aria-label="Sort questions" data-testid="select-sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value} data-testid={`sort-option-${o.value}`}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {defaultCategory === category.id ? (
            <span className="inline-flex items-center gap-1.5 px-2 text-sm text-muted-foreground" data-testid="text-default-category">
              <Star className="h-3.5 w-3.5 fill-[#078ACB] text-[#078ACB]" aria-hidden />
              Your starting tab
            </span>
          ) : (
            <Button variant="ghost" size="sm" onClick={makeDefault} data-testid="button-make-default">
              <Star className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Open Markets here
            </Button>
          )}
        </div>
      </div>

      {isPolitics && (
        <div className="-mx-1 overflow-x-auto px-1">
          <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="Politics topic">
            {TOPICS.map((t) => (
              <button
                key={t.value}
                type="button"
                className={CHIP}
                aria-pressed={topic === t.value}
                onClick={() => {
                  setTopic(t.value);
                  setShown(PAGE_SIZE);
                }}
                data-testid={`button-topic-${t.value}`}
              >
                {t.label}
                {events && <span className="tabular-nums opacity-70">{topicCounts[t.value]}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {stale && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {data?.stale && !isError
              ? `${SOURCE_LABEL[source]} didn't fully answer, so some questions may be missing or out of date. We'll try again in a few minutes.`
              : `${SOURCE_LABEL[source]} didn't answer just now, so these odds are from ${updated ?? "earlier"}. We'll try again in a few minutes.`}
          </span>
        </div>
      )}

      {isLoading ? (
        <EventGridSkeleton />
      ) : isError && !data ? (
        <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
          <p className="text-base font-semibold text-foreground">We couldn't load {SOURCE_LABEL[source]} odds</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            This is usually a brief hiccup on our side or at {SOURCE_LABEL[source]}. Try again in a moment.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => refetch()} data-testid="button-retry-markets">
            <RefreshCw className="mr-2 h-4 w-4" />
            Try again
          </Button>
        </div>
      ) : events && events.length === 0 ? (
        <EmptyState
          icon="markets"
          title={`No open ${category.label.toLowerCase()} markets on ${SOURCE_LABEL[source]}`}
          description="Markets open and close all the time. Check the other source, or another category."
          action={
            <Button variant="outline" onClick={() => pickSource(source === "kalshi" ? "polymarket" : "kalshi")} data-testid="button-switch-source">
              See {source === "kalshi" ? "Polymarket" : "Kalshi"}
            </Button>
          }
          testId="empty-markets"
        />
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" data-testid="no-match-markets">
          <p className="text-base font-semibold text-foreground">Nothing matches</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {q ? `No ${category.label.toLowerCase()} question mentions "${searchText.trim()}".` : "No questions on this topic right now."}
          </p>
          {filtersOn && (
            <Button variant="outline" className="mt-4" onClick={resetView} data-testid="button-clear-filters">
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <SectionHeader
            title={`${category.label} on ${SOURCE_LABEL[source]}`}
            count={visible.length}
            description={
              <>
                Odds are the market's price for each answer.
                {updated && ` Updated ${updated}.`}
                {isFetching && !isLoading && " Refreshing…"}
              </>
            }
            className="mb-0 pt-1"
          />
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visible.slice(0, shown).map((ev) => (
              <EventCard key={ev.key} ev={ev} icon={category.icon} source={source} now={now} onOpen={() => setSelectedKey(ev.key)} />
            ))}
          </div>
          {visible.length > shown && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={() => setShown((n) => n + PAGE_SIZE)} data-testid="button-show-more">
                Show more ({visible.length - shown} more)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <PageShell>
      <Tabs value={category.id} onValueChange={pickCategory}>
        <PageHeader
          variant="band"
          icon="markets"
          eyebrow="Monitor"
          title="Prediction Markets"
          description="What traders are betting on elections, Congress, the courts and the economy, from Kalshi and Polymarket."
          stats={stats}
          actions={
            <>
              <div className="flex rounded-lg bg-white/10 p-1" role="group" aria-label="Market source" data-testid="toggle-market-source">
                {SOURCES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    className={BAND_FILTER}
                    aria-pressed={source === s.value}
                    onClick={() => pickSource(s.value)}
                    data-testid={`source-${s.value}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <Button variant="outline" onClick={() => refetch()} disabled={isFetching} data-testid="button-refresh-markets">
                <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </>
          }
        >
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="Market categories">
            {MARKET_CATEGORIES.map((c) => {
              const Icon = c.icon;
              return (
                <TabsTrigger key={c.id} value={c.id} className={BAND_TAB} data-testid={`button-category-${c.id}`}>
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {c.label}
                  {defaultCategory === c.id && <Star className="h-3 w-3 fill-current opacity-60" aria-label="Your starting tab" />}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </PageHeader>

        {MARKET_CATEGORIES.map((c) => (
          <TabsContent key={c.id} value={c.id} className="mt-0">
            {c.id === category.id && body}
          </TabsContent>
        ))}
      </Tabs>

      <EventDialog ev={selected} onClose={() => setSelectedKey(null)} icon={category.icon} source={source} now={now} />
    </PageShell>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function Thumb({ src, icon: Icon, size = "md" }: { src: string | null; icon: LucideIcon; size?: "md" | "lg" }) {
  // Remember which URL failed, so a new image gets its own chance.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !!src && failedSrc === src;
  const box = size === "lg" ? "h-14 w-14" : "h-11 w-11";
  return (
    <div className={`${box} grid shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted`}>
      {src && !failed ? (
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailedSrc(src)} />
      ) : (
        <Icon className="h-5 w-5 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}

function OddsBar({ value, lead }: { value: number; lead: boolean }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full ${lead ? "bg-[#078ACB]" : "bg-foreground/25"}`}
        style={{ width: `${Math.max(value, value > 0 ? 2 : 0)}%` }}
      />
    </div>
  );
}

function CloseChip({ closesAt, now }: { closesAt: number; now: number }) {
  const c = closeLabel(closesAt, now);
  if (!c) return null;
  const tone =
    c.tone === "soon"
      ? "bg-[#A53B39]/10 text-[#A53B39] dark:text-[#E08A87]"
      : c.tone === "past"
        ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
        : "bg-muted text-muted-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{c.text}</span>;
}

/** The single market's answer label, when it adds something to the question. */
function binaryNote(ev: MarketEvent): string | null {
  const m = ev.outcomes[0];
  if (!ev.binary || !m) return null;
  const label = m.outcome || m.subtitle;
  if (!label || /^yes$/i.test(label) || ev.title.toLowerCase().includes(label.toLowerCase())) return null;
  return label;
}

function EventCard({
  ev,
  icon,
  source,
  now,
  onOpen,
}: {
  ev: MarketEvent;
  icon: LucideIcon;
  source: MarketSource;
  now: number;
  onOpen: () => void;
}) {
  const lead = ev.outcomes[0];
  const note = binaryNote(ev);
  const extra = ev.outcomes.length - OUTCOMES_ON_CARD;
  return (
    <div className="group flex flex-col rounded-xl border bg-card p-4 shadow-sm transition hover:border-[#078ACB]/40 hover:shadow-md" data-testid={`card-market-${ev.key}`}>
      <button type="button" onClick={onOpen} className="flex items-start gap-3 text-left" aria-label={`Open ${ev.title}`}>
        <Thumb src={ev.image} icon={icon} />
        <span className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-snug text-foreground line-clamp-3 group-hover:text-[#078ACB]" title={ev.title}>
            {ev.title}
          </h3>
          {note && <span className="mt-0.5 block text-sm text-muted-foreground">{note}</span>}
        </span>
      </button>

      <div className="mt-4 flex-1">
        {ev.binary && lead ? (
          <div className="flex items-end gap-4" data-testid={`odds-${ev.key}`}>
            <div>
              <p className="text-[28px] font-bold leading-none tabular-nums text-foreground">{pct(lead.yes_price)}</p>
              <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">chance of yes</p>
            </div>
            <div className="mb-1.5 flex-1">
              <OddsBar value={lead.yes_price} lead />
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {ev.outcomes.slice(0, OUTCOMES_ON_CARD).map((m, i) => (
              <li key={m.ticker} className="flex items-center gap-3 text-sm" data-testid={`odds-${m.ticker}`}>
                <span className={`w-[38%] min-w-0 truncate ${i === 0 ? "font-semibold text-foreground" : "text-foreground/80"}`} title={outcomeLabel(m)}>
                  {outcomeLabel(m)}
                </span>
                <OddsBar value={m.yes_price} lead={i === 0} />
                <span className={`w-11 shrink-0 text-right tabular-nums ${i === 0 ? "font-bold text-foreground" : "font-medium text-muted-foreground"}`}>
                  {pct(m.yes_price)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t pt-3 text-xs text-muted-foreground">
        <CloseChip closesAt={ev.closesAt} now={now} />
        <span className="tabular-nums">{fmtVolume(ev.volume, source)} traded</span>
        {ev.volume24h > 0 && <span className="tabular-nums text-[#078ACB]">+{fmtVolume(ev.volume24h, source)} today</span>}
        <button type="button" onClick={onOpen} className="ml-auto font-semibold text-foreground/80 hover:text-[#078ACB]" data-testid={`button-expand-${ev.key}`}>
          {extra > 0 ? `All ${ev.outcomes.length} answers` : "Details"}
        </button>
      </div>
    </div>
  );
}

function EventDialog({
  ev,
  onClose,
  icon,
  source,
  now,
}: {
  ev: MarketEvent | null;
  onClose: () => void;
  icon: LucideIcon;
  source: MarketSource;
  now: number;
}) {
  const lead = ev?.outcomes[0];
  const sourceName = SOURCE_LABEL[source];
  const note = ev ? binaryNote(ev) : null;
  return (
    <Dialog open={!!ev} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        {ev && lead && (
          <>
            <DialogHeader>
              <div className="flex items-start gap-3 pr-6">
                <Thumb src={ev.image} icon={icon} size="lg" />
                <div className="min-w-0">
                  <DialogTitle className="text-lg font-bold leading-snug">{ev.title}</DialogTitle>
                  <DialogDescription className="mt-1 flex flex-wrap items-center gap-2">
                    {note && <span className="text-foreground/80">{note} ·</span>}
                    <span>{sourceName}</span>
                    <CloseChip closesAt={ev.closesAt} now={now} />
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {ev.binary ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#078ACB]/30 bg-[#078ACB]/10 p-4 text-center">
                  <p className="text-sm text-muted-foreground">Yes</p>
                  <p className="text-3xl font-bold tabular-nums text-[#078ACB]">{pct(lead.yes_price)}</p>
                </div>
                <div className="rounded-xl border bg-muted/50 p-4 text-center">
                  <p className="text-sm text-muted-foreground">No</p>
                  <p className="text-3xl font-bold tabular-nums text-foreground">{pct(100 - lead.yes_price)}</p>
                </div>
              </div>
            ) : (
              <ul className="space-y-2.5" data-testid="list-all-outcomes">
                {ev.outcomes.map((m, i) => (
                  <li key={m.ticker} className="flex items-center gap-3 text-sm">
                    <span className={`w-[42%] min-w-0 ${i === 0 ? "font-semibold" : ""}`}>{outcomeLabel(m)}</span>
                    <OddsBar value={m.yes_price} lead={i === 0} />
                    <span className={`w-11 shrink-0 text-right tabular-nums ${i === 0 ? "font-bold" : "text-muted-foreground"}`}>{pct(m.yes_price)}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-3 gap-3 rounded-xl border bg-muted/30 p-3 text-center">
              <div>
                <p className="text-xs text-muted-foreground">Traded</p>
                <p className="font-semibold tabular-nums">{fmtVolume(ev.volume, source)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Today</p>
                <p className="font-semibold tabular-nums">{ev.volume24h > 0 ? fmtVolume(ev.volume24h, source) : "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Closes</p>
                <p className="font-semibold tabular-nums">
                  {Number.isFinite(ev.closesAt) ? new Date(ev.closesAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
                </p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Odds are what traders are paying, not a forecast from us. Thin markets can swing on a few trades.
            </p>

            <div className="flex justify-end">
              <Button variant="outline" asChild data-testid="button-view-source">
                <a href={ev.url} target="_blank" rel="noopener noreferrer">
                  View on {sourceName}
                  <ExternalLink className="ml-2 h-4 w-4" />
                </a>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EventGridSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading markets">
      <Skeleton className="h-5 w-56" />
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex gap-3">
              <Skeleton className="h-11 w-11 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              {[0, 1, 2].map((j) => (
                <div key={j} className="flex items-center gap-3">
                  <Skeleton className="h-3.5 w-1/3" />
                  <Skeleton className="h-2 flex-1" />
                  <Skeleton className="h-3.5 w-8" />
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2 border-t pt-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
