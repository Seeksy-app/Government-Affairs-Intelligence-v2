import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { AlertCircle, ExternalLink, RefreshCw, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format, isToday, isYesterday } from "date-fns";
import type { GovernmentPressRelease } from "@shared/schema";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { NewPill, NewSinceStrip } from "@/components/new-since";
import { useNewItems } from "@/lib/feeds-seen";

interface ReleasesResponse {
  scope: "mine" | "all";
  hasMine: boolean;
  agencies: Array<{ slug: string; name: string; collected: boolean }>;
  releases: GovernmentPressRelease[];
  /** The agency this response is filtered to, if any. */
  agency?: string | null;
  /** Stored totals per agency for the same search (not just this page). */
  counts?: Record<string, number>;
  total?: number;
  /** Releases published in the last 7 days, same scope and search. */
  lastWeek?: number;
}

const AGENCY_SHORT: Record<string, string> = {
  whitehouse: "White House",
  treasury: "Treasury",
  dod: "DoD",
};

// Agency feeds often carry HTML entities ("Medicare &amp; Medicaid",
// "&nbsp;"). Decode them as plain text (never as HTML).
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…" };
function cleanText(text: string | null | undefined) {
  if (!text) return "";
  return text
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
      if (code[0] === "#") {
        const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[code.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function agencyLabel(slug: string) {
  return AGENCY_SHORT[slug] ?? slug.toUpperCase();
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE = 50;

function dayLabel(d: Date) {
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, d.getFullYear() === new Date().getFullYear() ? "EEEE, MMMM d" : "EEEE, MMMM d, yyyy");
}

// Group releases (already newest first) under one heading per day.
function groupByDay(releases: GovernmentPressRelease[]) {
  const groups: Array<{ key: string; label: string; items: GovernmentPressRelease[] }> = [];
  for (const r of releases) {
    const d = r.publishedAt ? new Date(r.publishedAt) : null;
    const key = d && !isNaN(d.getTime()) ? format(d, "yyyy-MM-dd") : "undated";
    const label = d && !isNaN(d.getTime()) ? dayLabel(d) : "Undated";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(r);
    else groups.push({ key, label, items: [r] });
  }
  return groups;
}

// The agency as a small navy tile, so the list scans by who said it.
function AgencyTile({ slug }: { slug: string }) {
  const label = agencyLabel(slug);
  return (
    <span
      aria-hidden
      className="hidden h-10 w-12 shrink-0 place-items-center rounded-lg bg-[#14253D] px-1 text-center text-[11px] font-bold leading-tight tracking-wide text-white shadow-sm dark:bg-[#1A3358] dark:ring-1 dark:ring-white/10 sm:grid"
    >
      {label.length > 6 ? label.split(" ").map((w) => w[0]).join("") : label}
    </span>
  );
}

function ReleaseRow({ r, isNew }: { r: GovernmentPressRelease; isNew: boolean }) {
  return (
    <a
      href={r.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex gap-4 rounded-xl border bg-card p-4 shadow-sm transition-all hover:-translate-y-px hover:border-primary/30 hover:shadow-md"
      data-testid={`release-${r.id}`}
    >
      <AgencyTile slug={r.departmentSlug} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-primary sm:sr-only">
            {agencyLabel(r.departmentSlug)}
          </span>
          {isNew && <NewPill />}
        </div>
        <p className="line-clamp-2 font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
          {cleanText(r.title)}
        </p>
        {r.summary && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{cleanText(r.summary)}</p>}
      </div>
      <ExternalLink className="mt-0.5 hidden h-4 w-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary sm:block" />
    </a>
  );
}

export default function PressReleasesPage() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [agency, setAgency] = useState("all");
  const [visible, setVisible] = useState(PAGE);
  // Debounce typing into the server search.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => setVisible(PAGE), [q, agency]);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (agency !== "all") params.set("agency", agency);
  // Ask the server for more rows once "Show more" runs past what's loaded.
  const wantRows = Math.min(500, Math.ceil(visible / 100) * 100);
  if (wantRows > (q ? 150 : 75)) params.set("limit", String(wantRows));
  const qs = params.toString();
  const { data, isLoading, isFetching, isError, isPlaceholderData, refetch } = useQuery<ReleasesResponse>({
    queryKey: [qs ? `/api/government-press/releases?${qs}` : "/api/government-press/releases"],
    placeholderData: (prev) => prev,
  });
  // Keep the old list on screen while a new search or agency loads, but
  // never call it "no results" until the new answer is in.
  const pending = isPlaceholderData && isFetching;

  const releases = data?.releases ?? [];
  // What the Press badge counted (from the server, so the two always agree).
  const { items: fresh, isNew } = useNewItems("press");
  const agencies = data?.agencies ?? [];
  const notCollected = agencies.filter((a) => !a.collected);

  const counts = useMemo(() => {
    if (data?.counts) return data.counts;
    const c: Record<string, number> = {};
    for (const r of releases) c[r.departmentSlug] = (c[r.departmentSlug] ?? 0) + 1;
    return c;
  }, [data?.counts, releases]);
  const total = data?.total ?? releases.length;
  // Agencies to offer as tabs: the firm's own, then any others in the results.
  const tabSlugs = useMemo(() => {
    const own = agencies.map((a) => a.slug);
    const extra = Object.keys(counts).filter((s) => !own.includes(s)).sort();
    return [...own, ...extra];
  }, [agencies, counts]);
  // Fall back to All if the chosen agency has nothing (e.g. after a search).
  const activeAgency = agency !== "all" && (!data?.counts || (counts[agency] ?? 0) > 0) ? agency : "all";
  useEffect(() => {
    if (data?.counts && agency !== "all" && (data.counts[agency] ?? 0) === 0) setAgency("all");
  }, [data?.counts, agency]);
  // The server filters by agency; filter here too while the old page shows.
  const shown = activeAgency === "all" ? releases : releases.filter((r) => r.departmentSlug === activeAgency);
  const shownTotal = activeAgency === "all" ? total : counts[activeAgency] ?? shown.length;
  const groups = useMemo(() => groupByDay(shown.slice(0, visible)), [shown, visible]);

  const lastWeek =
    data?.lastWeek ??
    releases.filter((r) => r.publishedAt && Date.now() - new Date(r.publishedAt).getTime() < 7 * DAY_MS).length;
  const onScreen = Math.min(visible, shown.length);
  const latest = releases[0]?.publishedAt ? new Date(releases[0].publishedAt) : null;

  // Headline numbers once loaded, and only for the unsearched list.
  const stats: HeaderStat[] | undefined =
    data && !q && activeAgency === "all" && releases.length > 0
      ? ([
          { label: `${total.toLocaleString()} releases`, tone: "primary", testId: "stat-releases" },
          lastWeek > 0 ? { label: `${lastWeek} in the last 7 days`, testId: "stat-week" } : null,
          agencies.length > 0 ? { label: `${agencies.length} ${agencies.length === 1 ? "agency" : "agencies"} followed`, testId: "stat-agencies" } : null,
          latest ? { label: `Latest ${format(latest, "MMM d")}`, testId: "stat-latest" } : null,
        ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null)
      : undefined;

  const tabCls =
    "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

  return (
    <PageShell className="space-y-6">
      <PageHeader
        variant="band"
        icon="press"
        eyebrow="Monitor"
        title="Press Releases"
        description="The latest releases from the federal agencies your firm follows."
        className="mb-0"
        stats={stats}
      >
        {tabSlugs.length > 1 && (
          <Tabs value={activeAgency} onValueChange={setAgency} className="w-full">
            <div className="-mx-1 overflow-x-auto px-1">
              <TabsList className="h-auto bg-white/10 p-1" aria-label="Filter by agency">
                <TabsTrigger value="all" className={tabCls} data-testid="tab-agency-all">
                  All
                  <span className="ml-1.5 tabular-nums opacity-70">{total.toLocaleString()}</span>
                </TabsTrigger>
                {tabSlugs.map((slug) => (
                  <TabsTrigger
                    key={slug}
                    value={slug}
                    disabled={(counts[slug] ?? 0) === 0}
                    className={tabCls}
                    data-testid={`tab-agency-${slug}`}
                  >
                    {agencyLabel(slug)}
                    <span className="ml-1.5 tabular-nums opacity-70">{(counts[slug] ?? 0).toLocaleString()}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>
        )}
        {(notCollected.length > 0 || data?.scope === "all") && (
          <p className="mt-3 text-sm text-white/70">
            {notCollected.length > 0 && <>{notCollected.map((a) => agencyLabel(a.slug)).join(", ")} not collected yet. </>}
            {data?.scope === "all" && "Showing every agency. Add agencies to your firm profile to narrow this list."}
          </p>
        )}
      </PageHeader>

      {!q && (
        <NewSinceStrip
          className="mb-0"
          noun={fresh.length === 1 ? "release" : "releases"}
          items={fresh.map((r) => ({ id: r.id, title: r.title, href: r.url ?? "#", meta: r.meta ? agencyLabel(r.meta) : undefined, at: r.at }))}
        />
      )}

      <section>
        <SectionHeader
          title={activeAgency === "all" ? "All releases" : `${agencyLabel(activeAgency)} releases`}
          count={data && !pending ? shownTotal : null}
          description={
            q && !pending
              ? `Matching “${q}”`
              : shownTotal > onScreen && onScreen >= 500 && !pending
                ? `Newest ${onScreen.toLocaleString()} shown. Search or pick an agency to find older ones.`
                : undefined
          }
          actions={
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by keyword, program or place…"
                className="bg-card pl-9 pr-9 shadow-sm"
                data-testid="input-search-press"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          }
        />

        {isLoading || (pending && shown.length === 0) ? (
          <div className="space-y-2.5">
            <Skeleton className="h-4 w-40" />
            {[...Array(6)].map((_, i) => (
              <div key={i} className="flex gap-4 rounded-xl border bg-card p-4 shadow-sm">
                <Skeleton className="hidden h-10 w-12 shrink-0 rounded-lg sm:block" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : isError && !data ? (
          <div className="flex flex-col items-center justify-center rounded-xl border bg-card py-12 text-center shadow-sm" data-testid="press-load-error">
            <AlertCircle className="h-6 w-6 text-destructive" />
            <p className="mt-3 text-sm font-semibold">Couldn't load press releases just now</p>
            <p className="mt-1 text-sm text-muted-foreground">This is usually a brief hiccup on our side.</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              Try again
            </Button>
          </div>
        ) : shown.length === 0 && q ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/60 py-12 text-center">
            <Search className="h-6 w-6 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold">No releases match “{q}”</p>
            <p className="mt-1 text-sm text-muted-foreground">Try a different word, or clear the search.</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={() => setSearch("")}>
              Clear search
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon="press"
            title="No releases from your agencies yet"
            description="New releases are collected every few hours from the agencies in your firm profile."
          />
        ) : (
          <div className="space-y-6">
            {groups.map((g) => (
              <div key={g.key}>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  {g.label}
                  <span className="h-px flex-1 bg-border" aria-hidden />
                  <span className="tabular-nums normal-case tracking-normal">
                    {g.items.length} {g.items.length === 1 ? "release" : "releases"}
                  </span>
                </h3>
                <div className="space-y-2.5">
                  {g.items.map((r) => (
                    <ReleaseRow key={r.id} r={r} isNew={isNew(r.id)} />
                  ))}
                </div>
              </div>
            ))}
            {shownTotal > onScreen && onScreen < 500 && (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  className="bg-card shadow-sm"
                  onClick={() => setVisible((v) => v + PAGE)}
                  disabled={pending}
                  data-testid="button-show-more"
                >
                  {pending ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Loading…
                    </>
                  ) : (
                    <>
                      Show {Math.min(PAGE, shownTotal - onScreen)} more
                      <span className="ml-1.5 text-muted-foreground">· {(shownTotal - onScreen).toLocaleString()} left</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </PageShell>
  );
}
