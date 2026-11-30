import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { CheckCircle2, Layers, Link2, Loader2, MessageCircleQuestion, RefreshCw, Search, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEVELS } from "@/components/cards/card-view";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { friendlyError } from "@/lib/api-errors";
import { useToast } from "@/hooks/use-toast";
import type { Brief, CardReply, FirmClient, TopicCard } from "@shared/schema";

type CardRow = TopicCard & { replies: CardReply[] };
type View = "all" | "shared" | "drafts";

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

const isLive = (c: TopicCard) => c.status === "shared" && !c.revokedAt;
const when = (d: Date | string | null | undefined) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : "");

// Every card the firm has made, with sharing state and client replies, plus
// the shortest path to the next one: a recent answer, one click away.
export default function CardsPage() {
  const [view, setView] = useState<View>("all");
  const [searchText, setSearchText] = useState("");

  const cardsQuery = useQuery<CardRow[]>({ queryKey: ["/api/cards"] });
  const { data: cards, isLoading, isError, refetch } = cardsQuery;
  const briefsQuery = useQuery<Brief[]>({ queryKey: ["/api/briefs"] });
  const briefs = briefsQuery.data;
  const { data: firmClients } = useQuery<FirmClient[]>({ queryKey: ["/api/firm-clients"] });

  const clientName = useMemo(() => {
    const m = new Map<string, string>();
    for (const fc of firmClients ?? []) m.set(fc.id, fc.name);
    return (id: string | null) => (id ? (m.get(id) ?? null) : null);
  }, [firmClients]);

  const counts = useMemo(() => {
    const list = cards ?? [];
    const shared = list.filter(isLive).length;
    return { all: list.length, shared, drafts: list.length - shared };
  }, [cards]);
  const unseen = useMemo(() => (cards ?? []).reduce((n, c) => n + c.replies.filter((r) => !r.seenAt).length, 0), [cards]);

  const q = searchText.trim().toLowerCase();
  const visible = useMemo(() => {
    const list = (cards ?? []).filter((c) => (view === "all" ? true : view === "shared" ? isLive(c) : !isLive(c)));
    if (!q) return list;
    return list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.content.know.toLowerCase().includes(q) ||
        (clientName(c.firmClientId)?.toLowerCase().includes(q) ?? false),
    );
  }, [cards, view, q, clientName]);

  // Ready answers that don't have a card yet, newest first.
  const carded = useMemo(() => new Set((cards ?? []).map((c) => c.briefId).filter(Boolean)), [cards]);
  const candidates = useMemo(
    () => (briefs ?? []).filter((b) => b.status === "ready" && b.content && !carded.has(b.id)).slice(0, 5),
    [briefs, carded],
  );

  const stats = (
    [
      cards ? { label: `${counts.all} ${counts.all === 1 ? "card" : "cards"}`, tone: "primary", testId: "stat-cards" } : null,
      cards && counts.all > 0 ? { label: `${counts.shared} shared with clients`, testId: "stat-shared" } : null,
      cards && unseen > 0 ? { label: `${unseen} new ${unseen === 1 ? "reply" : "replies"}`, testId: "stat-unseen" } : null,
    ] as (HeaderStat | null)[]
  ).filter((x): x is HeaderStat => x !== null);

  const hasCards = !!cards && cards.length > 0;

  const main = isLoading ? (
    <CardGridSkeleton />
  ) : isError ? (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
      <p className="text-base font-semibold text-foreground">We couldn't load your cards</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">This is usually a brief hiccup on our side. Try again in a moment.</p>
      <Button variant="outline" className="mt-4" onClick={() => refetch()} data-testid="button-retry-cards">
        <RefreshCw className="mr-2 h-4 w-4" />
        Try again
      </Button>
    </div>
  ) : !hasCards ? (
    <EmptyState
      icon="cards"
      title="No cards yet"
      description="A card is a one-screen summary of an answer: the concern level, what to know, three talking points. Text it to a client or pull it up walking into a meeting."
      action={
        <Button asChild>
          <Link href="/briefs">Ask Should I be worried?</Link>
        </Button>
      }
      testId="empty-cards"
    />
  ) : (
    <div className="space-y-4">
      {cards.length > 6 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search cards by topic or client"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="bg-card pl-9 pr-9"
            aria-label="Search cards"
            data-testid="input-search-cards"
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
      )}
      {visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" data-testid="no-match-cards">
          <p className="text-base font-semibold text-foreground">
            {q ? "Nothing matches" : view === "shared" ? "Nothing shared yet" : "No drafts"}
          </p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {q
              ? `No card mentions "${searchText.trim()}".`
              : view === "shared"
                ? "Open a card and click Share to get a private link for your client."
                : "Every card you've made is shared."}
          </p>
          {(q || view !== "all") && (
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setSearchText("");
                setView("all");
              }}
            >
              See all cards
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" data-testid="cards-grid">
          {visible.map((c) => (
            <CardTile key={c.id} card={c} clientName={clientName(c.firmClientId)} />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <PageShell>
      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <PageHeader
          variant="band"
          icon="cards"
          eyebrow="Share"
          title="Topic Cards"
          description="One-screen summaries to text a client or pull up in a meeting, made from any Should I be worried? answer."
          stats={stats}
          actions={
            <Button asChild variant="outline">
              <Link href="/briefs">
                <Layers className="mr-2 h-4 w-4" />
                Ask a new question
              </Link>
            </Button>
          }
        >
          {hasCards && (
            <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="Card views">
              <TabsTrigger value="all" className={BAND_TAB} data-testid="tab-cards-all">
                All <span className="ml-1.5 tabular-nums opacity-70">{counts.all}</span>
              </TabsTrigger>
              <TabsTrigger value="shared" className={BAND_TAB} data-testid="tab-cards-shared">
                Shared <span className="ml-1.5 tabular-nums opacity-70">{counts.shared}</span>
              </TabsTrigger>
              <TabsTrigger value="drafts" className={BAND_TAB} data-testid="tab-cards-drafts">
                Drafts <span className="ml-1.5 tabular-nums opacity-70">{counts.drafts}</span>
              </TabsTrigger>
            </TabsList>
          )}
        </PageHeader>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            {hasCards ? (
              (["all", "shared", "drafts"] as View[]).map((v) => (
                <TabsContent key={v} value={v} className="mt-0">
                  {view === v && main}
                </TabsContent>
              ))
            ) : (
              main
            )}
          </div>

          <aside className="space-y-4">
            {/* Needs both lists: without the cards we can't tell which answers already have one. */}
            <FromAnswers
              candidates={candidates}
              loading={briefsQuery.isLoading || isLoading}
              failed={briefsQuery.isError || isError}
              anyAnswers={(briefs ?? []).some((b) => b.status === "ready")}
              onRetry={() => {
                if (briefsQuery.isError) briefsQuery.refetch();
                if (isError) refetch();
              }}
            />
            {hasCards && <LatestReplies cards={cards} />}
            <HowItWorks />
          </aside>
        </div>
      </Tabs>
    </PageShell>
  );
}

// ---------------------------------------------------------------------------

function CardTile({ card: c, clientName }: { card: CardRow; clientName: string | null }) {
  const level = LEVELS[c.content.level] ?? LEVELS.watch;
  const live = isLive(c);
  const unseen = c.replies.filter((r) => !r.seenAt).length;
  const firstPoint = c.content.talkingPoints[0];
  return (
    <Link
      href={`/cards/${c.id}`}
      className="group relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition hover:border-[#078ACB]/40 hover:shadow-md"
      data-testid={`card-row-${c.id}`}
    >
      <span aria-hidden className={`h-1.5 ${level.bar}`} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${level.pill}`}>
            <level.icon className="h-3.5 w-3.5" aria-hidden />
            {level.label}
          </span>
          <ShareState card={c} />
        </div>
        <p className="mt-3 text-[16px] font-bold leading-snug tracking-tight text-foreground group-hover:text-[#078ACB]">{c.title}</p>
        {clientName && <p className="mt-0.5 text-xs font-medium text-muted-foreground">For {clientName}</p>}
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-foreground/80">{c.content.know}</p>
        {firstPoint && (
          <p className="mt-3 flex gap-2.5 rounded-lg bg-muted/50 p-2.5 text-sm leading-snug">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14253D] text-[11px] font-bold text-white dark:bg-white/15">
              1
            </span>
            <span className="line-clamp-2 text-foreground/85">{firstPoint}</span>
          </p>
        )}
        <div className="min-h-4 flex-1" aria-hidden />
        <div className="flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
          <span>{live && c.sharedAt ? `Shared ${format(new Date(c.sharedAt), "MMM d")}` : `Updated ${when(c.updatedAt)}`}</span>
          {unseen > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#078ACB] px-2 py-0.5 font-semibold text-white">
              <MessageCircleQuestion className="h-3 w-3" aria-hidden /> {unseen} new
            </span>
          ) : c.replies.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <MessageCircleQuestion className="h-3 w-3" aria-hidden /> {c.replies.length} {c.replies.length === 1 ? "reply" : "replies"}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

function ShareState({ card }: { card: TopicCard }) {
  if (isLive(card)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#078ACB]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#078ACB]" aria-hidden />
        Live link
      </span>
    );
  }
  return <span className="text-xs font-semibold text-muted-foreground">{card.revokedAt ? "Link stopped" : "Draft"}</span>;
}

function FromAnswers({
  candidates,
  loading,
  failed,
  anyAnswers,
  onRetry,
}: {
  candidates: Brief[];
  loading: boolean;
  failed: boolean;
  anyAnswers: boolean;
  onRetry: () => void;
}) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [making, setMaking] = useState<string | null>(null);
  const make = useMutation({
    mutationFn: async (briefId: string) => (await apiRequest("POST", "/api/cards", { briefId })).json() as Promise<{ id: string }>,
    onMutate: (briefId) => setMaking(briefId),
    onSuccess: (card) => {
      queryClient.invalidateQueries({ queryKey: ["/api/cards"] });
      navigate(`/cards/${card.id}`);
    },
    onError: (err: Error) => toast({ title: "Couldn't make the card", description: friendlyError(err), variant: "destructive" }),
    onSettled: () => setMaking(null),
  });

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm" data-testid="panel-from-answers">
      <SectionHeader
        title="Make one from a recent answer"
        description="Takes about ten seconds. You can edit everything before sharing."
        className="mb-2"
      />
      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : failed ? (
        <div className="text-sm text-muted-foreground" role="alert">
          <p>We couldn't load your recent answers.</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={onRetry} data-testid="button-retry-answers">
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Try again
          </Button>
        </div>
      ) : candidates.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {anyAnswers ? "Every answer already has a card." : "Cards are made from answers, and you don't have one yet."}{" "}
          <Link href="/briefs" className="font-semibold text-[#078ACB] hover:underline">
            Ask {anyAnswers ? "a new" : "your first"} question
          </Link>{" "}
          to make {anyAnswers ? "another" : "one"}.
        </p>
      ) : (
        <ul className="divide-y">
          {candidates.map((b) => {
            const lvl = b.content?.bottomLine?.level;
            const meta = lvl ? LEVELS[lvl] : null;
            const busy = making === b.id;
            return (
              <li key={b.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{b.title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {meta && (
                      <>
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.bar}`} aria-hidden />
                        {meta.label} ·
                      </>
                    )}{" "}
                    {when(b.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  disabled={make.isPending}
                  onClick={() => make.mutate(b.id)}
                  data-testid={`button-make-card-${b.id}`}
                >
                  {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Layers className="mr-1.5 h-3.5 w-3.5" />}
                  {busy ? "Making…" : "Make card"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function LatestReplies({ cards }: { cards: CardRow[] }) {
  const replies = useMemo(
    () =>
      cards
        .flatMap((c) => c.replies.map((r) => ({ ...r, card: c })))
        .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
        .slice(0, 5),
    [cards],
  );
  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm" data-testid="panel-latest-replies">
      <SectionHeader title="Client replies" className="mb-2" />
      {replies.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          When a client taps Got it or asks a question on a shared card, it shows up here and in your email.
        </p>
      ) : (
        <ul className="divide-y">
          {replies.map((r) => (
            <li key={r.id}>
              <Link href={`/cards/${r.card.id}`} className="block py-2.5 hover:opacity-80">
                <p className="flex items-center gap-1.5 text-sm">
                  {r.kind === "ack" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#078ACB]" aria-hidden />
                  ) : (
                    <MessageCircleQuestion className="h-3.5 w-3.5 shrink-0 text-[#A53B39]" aria-hidden />
                  )}
                  <span className="font-semibold">{r.name || "Your client"}</span>
                  <span className="text-muted-foreground">{r.kind === "ack" ? "got it" : "asked a question"}</span>
                  {!r.seenAt && <span className="ml-auto rounded-full bg-[#078ACB] px-1.5 py-px text-[10px] font-bold uppercase text-white">New</span>}
                </p>
                {r.message && <p className="mt-1 line-clamp-2 text-sm text-foreground/80">"{r.message}"</p>}
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {r.card.title} · {when(r.createdAt)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HowItWorks() {
  const steps: Array<{ title: string; text: string }> = [
    { title: "Make", text: "Turn any answer into a card: concern level, what to know, three talking points, pros and cons." },
    { title: "Edit", text: "Change anything. The phone preview shows exactly what your client will see." },
    { title: "Share", text: "Send a private link by text or email, or use Meeting mode on your own phone." },
    { title: "Hear back", text: "Clients tap Got it or ask a question. Stop sharing any time and the link dies." },
  ];
  return (
    <section className="rounded-xl border bg-muted/30 p-4" data-testid="panel-how-cards-work">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground">
        <Link2 className="h-4 w-4 text-[#078ACB]" aria-hidden />
        How cards work
      </h2>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#14253D] text-xs font-bold text-white dark:bg-white/15">
              {i + 1}
            </span>
            <p className="text-sm leading-snug">
              <span className="font-semibold">{s.title}.</span> <span className="text-muted-foreground">{s.text}</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function CardGridSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-busy="true" aria-label="Loading cards">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <Skeleton className="h-1.5 w-full rounded-none" />
          <div className="space-y-3 p-5">
            <div className="flex justify-between">
              <Skeleton className="h-5 w-28 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
