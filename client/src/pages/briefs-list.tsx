import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, Clock, Eye, Loader2, Plus, XCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Brief, ConcernLevel } from "@shared/schema";
import { AskBox } from "@/components/briefs/ask-box";
import { CONCERN_LEVELS, stripCitations } from "@/components/briefs/concern-levels";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { useMarkSeen } from "@/lib/feeds-seen";

type Filter = "all" | ConcernLevel;
const FILTER_ORDER: ConcernLevel[] = ["act", "watch", "low"];

// A re-run keeps the old content until it finishes, so a "generating" or
// "failed" answer has no current level: it shows its status and only appears
// under All.
const isBusy = (b: Brief) => b.status === "generating" || b.status === "failed";
const levelOf = (b: Brief): ConcernLevel | null => (isBusy(b) ? null : b.content?.bottomLine?.level ?? null);

// Where an answer stands when it has no bottom line to show yet.
function StatusPill({ status }: { status: string }) {
  if (status === "generating")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
        <Loader2 className="h-3 w-3 animate-spin" /> Writing the answer…
      </span>
    );
  if (status === "failed")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
        <XCircle className="h-3 w-3" /> Didn't finish
      </span>
    );
  if (status === "ready") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
      <Clock className="h-3 w-3" /> Draft
    </span>
  );
}

function QuestionRow({ brief }: { brief: Brief }) {
  const busy = isBusy(brief);
  const level = levelOf(brief);
  const meta = level ? CONCERN_LEVELS[level] : null;
  const answer = brief.content?.bottomLine?.answer;
  const LevelIcon = meta?.icon;
  return (
    <Link
      href={`/briefs/${brief.id}`}
      className="group relative flex items-stretch overflow-hidden rounded-xl border bg-card shadow-sm transition-all hover:-translate-y-px hover:border-primary/40 hover:shadow-md"
      data-testid={`row-question-${brief.id}`}
    >
      <span aria-hidden className={`w-1.5 shrink-0 ${meta?.bar ?? "bg-border"}`} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {meta && LevelIcon ? (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.pill}`}>
                <LevelIcon className="h-3 w-3" /> {meta.label}
              </span>
            ) : (
              <StatusPill status={brief.status} />
            )}
            {brief.sensitivity === "shareable" && (
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Shareable</span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-1 font-semibold text-foreground transition-colors group-hover:text-primary">
            {brief.title}
          </p>
          {answer && !busy && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{stripCitations(answer)}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
          {brief.updatedAt && <span>{formatDistanceToNow(new Date(brief.updatedAt), { addSuffix: true })}</span>}
          {brief.status === "ready" && <ViewBadge briefId={brief.id} />}
          <ChevronRight className="hidden h-4 w-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:block" />
        </div>
      </div>
    </Link>
  );
}

export default function BriefsList() {
  useMarkSeen("questions");
  const [filter, setFilter] = useState<Filter>("all");
  const { data: briefs, isLoading } = useQuery<Brief[]>({
    queryKey: ["/api/briefs"],
    refetchInterval: (query) => {
      const data = query.state.data as Brief[] | undefined;
      return data?.some((b) => b.status === "generating") ? 5000 : false;
    },
  });

  const counts = useMemo(() => {
    const c: Record<ConcernLevel, number> = { act: 0, watch: 0, low: 0 };
    for (const b of briefs ?? []) {
      const l = levelOf(b);
      if (l) c[l]++;
    }
    return c;
  }, [briefs]);

  // Headline numbers only once loaded, and only the levels that have answers.
  const stats: HeaderStat[] | undefined =
    briefs && briefs.length > 0
      ? [
          { label: `${briefs.length.toLocaleString()} ${briefs.length === 1 ? "question" : "questions"}`, tone: "primary", testId: "stat-questions" },
          ...FILTER_ORDER.filter((l) => counts[l] > 0).map((l) => ({
            label: `${counts[l]} ${CONCERN_LEVELS[l].label.toLowerCase()}`,
            testId: `stat-${l}`,
          })),
        ]
      : undefined;

  const showFilters = FILTER_ORDER.filter((l) => counts[l] > 0).length > 1;
  // Fall back to "All" if the chosen level empties out or the chips go away.
  const activeFilter: Filter = filter !== "all" && showFilters && counts[filter] > 0 ? filter : "all";
  // ...and keep it there, so the old choice doesn't snap back when a re-run finishes.
  useEffect(() => {
    if (!isLoading && filter !== activeFilter) setFilter(activeFilter);
  }, [isLoading, filter, activeFilter]);
  const shown = activeFilter === "all" ? briefs ?? [] : (briefs ?? []).filter((b) => levelOf(b) === activeFilter);

  return (
    <PageShell className="space-y-8">
      <PageHeader
        variant="band"
        icon="worried"
        title="Should I be worried?"
        description="Paste a headline, a link or a bill number, or just ask. We find the sources and write a calm, cited answer in about a minute."
        className="mb-0"
        stats={stats}
        actions={
          <Link href="/briefs/new">
            <Button variant="outline">
              <Plus className="h-4 w-4 mr-2" />
              Brief from your own links
            </Button>
          </Link>
        }
      >
        <AskBox variant="band" showHeading={false} />
      </PageHeader>

      <section>
        <SectionHeader
          title="Your questions"
          count={briefs && briefs.length > 0 ? briefs.length : null}
          description={briefs && briefs.length > 0 ? "Newest first, each with its bottom line." : undefined}
          actions={
            showFilters ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by concern level">
                {(["all", ...FILTER_ORDER] as Filter[])
                  .filter((f) => f === "all" || counts[f] > 0)
                  .map((f) => {
                    const on = activeFilter === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setFilter(f)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          on ? "bg-primary text-primary-foreground shadow-sm" : "border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                        data-testid={`filter-${f}`}
                      >
                        {f === "all" ? "All" : `${CONCERN_LEVELS[f].label} · ${counts[f]}`}
                      </button>
                    );
                  })}
              </div>
            ) : undefined
          }
        />
        {isLoading ? (
          <div className="space-y-2.5">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-stretch overflow-hidden rounded-xl border bg-card shadow-sm">
                <span className="w-1.5 shrink-0 bg-muted" />
                <div className="flex-1 space-y-2 px-5 py-4">
                  <Skeleton className="h-4 w-24 rounded-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-5/6" />
                </div>
              </div>
            ))}
          </div>
        ) : !briefs || briefs.length === 0 ? (
          <EmptyState
            icon="worried"
            title="No questions yet"
            description="Ask about a headline, a bill or a link above. Every answer you get is kept here with its bottom line."
          />
        ) : (
          <div className="space-y-2.5">
            {shown.map((brief) => (
              <QuestionRow key={brief.id} brief={brief} />
            ))}
          </div>
        )}
      </section>
    </PageShell>
  );
}

function ViewBadge({ briefId }: { briefId: string }) {
  const { data } = useQuery<unknown[]>({
    queryKey: [`/api/briefs/${briefId}/views`],
    staleTime: 60_000,
  });
  const count = data?.length ?? 0;
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1" title={`Opened ${count} ${count === 1 ? "time" : "times"} from its share link`}>
      <Eye className="h-3.5 w-3.5" /> {count}
    </span>
  );
}
