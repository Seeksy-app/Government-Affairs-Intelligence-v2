import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Mail, MessageSquare, RefreshCw, Search, X } from "lucide-react";
import type { KbCategory, KbArticle } from "@shared/schema";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Icon3D, type Icon3DName } from "@/components/icon-3d";
import { EmptyState } from "@/components/empty-state";
import { openAIChat } from "@/components/global-ai-chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Help Center (/kb; Nov 2026 redesign). Articles are kb_articles with scope
// "client" (published only); edit them at /admin/kb. Link to one with
// /kb?a=<slug>. The article lives in the URL so Back and shared links work.

const SUPPORT_EMAIL = "support@governmentaffairs.io";

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

// The starter articles were all inserted in one transaction, so they share a
// created_at and can't be ordered by it. This is their reading order (the
// order of server/services/help-docs.ts); articles added later at /admin/kb
// aren't listed and fall after these, oldest first.
const READING_ORDER = [
  "welcome",
  "setting-up-your-practice",
  "adding-your-clients",
  "reading-your-morning-brief",
  "weather-watch",
  "shortcuts",
  "asking-should-i-be-worried",
  "sharing-an-answer",
  "research-assistant",
  "topic-cards",
  "finding-congressional-staff",
  "tracking-bills",
  "press-releases-and-news",
  "settings-and-profile",
  "privacy-and-your-data",
  "security",
];
const readingRank = (slug: string) => {
  const i = READING_ORDER.indexOf(slug);
  return i === -1 ? READING_ORDER.length : i;
};

// The three articles a new firm should read first, in order.
const START_HERE = ["welcome", "setting-up-your-practice", "asking-should-i-be-worried"];

function topicIcon(name: string | undefined): Icon3DName {
  const n = (name ?? "").toLowerCase();
  if (n.includes("worried")) return "worried";
  if (n.includes("today") || n.includes("morning")) return "today";
  if (n.includes("people") || n.includes("bill") || n.includes("hearing")) return "people";
  if (n.includes("account") || n.includes("setting") || n.includes("privacy")) return "security";
  return "help";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function minutesToRead(md: string | null) {
  const words = (md ?? "").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function matches(a: KbArticle, terms: string[]) {
  const hay = `${a.title} ${a.summary ?? ""} ${a.content ?? ""}`.toLowerCase();
  return terms.every((t) => hay.includes(t));
}

export default function KnowledgeBase() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const slug = new URLSearchParams(search).get("a");
  const [topic, setTopic] = useState<string>("all");
  const [query, setQuery] = useState("");

  const categoriesQuery = useQuery<KbCategory[]>({ queryKey: ["/api/kb/categories"] });
  const articlesQuery = useQuery<KbArticle[]>({ queryKey: ["/api/kb/articles"] });
  const categories = categoriesQuery.data ?? [];
  const articles = articlesQuery.data ?? [];
  const isLoading = categoriesQuery.isLoading || articlesQuery.isLoading;
  const isError = categoriesQuery.isError || articlesQuery.isError;

  // Reading order: category order, then the starter reading order, then
  // oldest first, then title (so ties never shuffle between loads).
  const catOrder = useMemo(() => new Map(categories.map((c, i) => [c.id, c.sortOrder ?? i])), [categories]);
  const ordered = useMemo(
    () =>
      [...articles].sort(
        (a, b) =>
          (catOrder.get(a.categoryId ?? "") ?? 99) - (catOrder.get(b.categoryId ?? "") ?? 99) ||
          readingRank(a.slug) - readingRank(b.slug) ||
          new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime() ||
          a.title.localeCompare(b.title),
      ),
    [articles, catOrder],
  );
  const byCategory = useMemo(() => {
    const m = new Map<string, KbArticle[]>();
    for (const a of ordered) {
      const k = a.categoryId ?? "";
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return m;
  }, [ordered]);
  const categoryOf = (id: string | null) => categories.find((c) => c.id === id);

  const openArticle = (s: string) => navigate(`/kb?a=${encodeURIComponent(s)}`);
  const retry = () => {
    categoriesQuery.refetch();
    articlesQuery.refetch();
  };

  // Opening an article starts at the top of the page.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  if (slug) {
    const article = ordered.find((a) => a.slug === slug);
    if (isLoading) return <ArticleSkeleton />;
    if (isError) return <PageShell><LoadError onRetry={retry} /></PageShell>;
    if (!article) {
      return (
        <PageShell>
          <BackLink />
          <EmptyState
            icon="help"
            title="We couldn't find that article"
            description="It may have been renamed or taken down. Everything else is in the Help Center."
            preview={false}
            action={
              <Button onClick={() => navigate("/kb")} data-testid="button-help-home">
                Browse all articles
              </Button>
            }
          />
        </PageShell>
      );
    }
    const cat = categoryOf(article.categoryId);
    const siblings = byCategory.get(article.categoryId ?? "") ?? [];
    const i = ordered.indexOf(article);
    const prev = i > 0 ? ordered[i - 1] : null;
    const next = i < ordered.length - 1 ? ordered[i + 1] : null;
    const updated = article.updatedAt ?? article.createdAt;
    return (
      <PageShell>
        <BackLink />
        <PageHeader
          variant="band"
          icon={topicIcon(cat?.name)}
          eyebrow={cat?.name ?? "Help"}
          title={<span className="break-words">{article.title}</span>}
          description={article.summary || undefined}
          stats={(
            [
              { label: `${minutesToRead(article.content)} min read`, tone: "primary" },
              updated ? { label: `Updated ${format(new Date(updated), "MMM d, yyyy")}` } : null,
            ] as (HeaderStat | null)[]
          ).filter((x): x is HeaderStat => x !== null)}
        />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <article
              className="prose prose-sm max-w-none break-words rounded-xl border bg-card p-5 shadow-sm dark:prose-invert sm:p-8 sm:prose-base prose-headings:font-semibold prose-headings:tracking-tight prose-a:text-primary prose-strong:text-foreground"
              data-testid="article-body"
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{article.content || ""}</ReactMarkdown>
            </article>
            {(prev || next) && (
              <nav className="grid gap-3 sm:grid-cols-2" aria-label="More articles">
                {prev ? (
                  <PagerLink article={prev} dir="prev" onOpen={openArticle} />
                ) : (
                  <span className="hidden sm:block" />
                )}
                {next && <PagerLink article={next} dir="next" onOpen={openArticle} />}
              </nav>
            )}
          </div>
          <aside className="space-y-4">
            {siblings.length > 1 && (
              <div className="rounded-xl border bg-card p-4 shadow-sm">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">In this topic</p>
                <ul className="space-y-0.5">
                  {siblings.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => openArticle(s.slug)}
                        aria-current={s.id === article.id ? "page" : undefined}
                        className={
                          s.id === article.id
                            ? "w-full rounded-md bg-primary/10 px-2.5 py-1.5 text-left text-sm font-semibold text-primary"
                            : "w-full rounded-md px-2.5 py-1.5 text-left text-sm text-foreground/80 hover:bg-muted hover:text-foreground"
                        }
                      >
                        {s.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <StillStuck />
          </aside>
        </div>
      </PageShell>
    );
  }

  // ── Browse ──
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const results = searching ? ordered.filter((a) => matches(a, terms)) : [];
  const visibleCats = topic === "all" ? categories : categories.filter((c) => c.id === topic);
  const uncategorized = byCategory.get("") ?? [];
  const lastUpdated = articles.reduce<Date | null>((max, a) => {
    const d = a.updatedAt ? new Date(a.updatedAt) : null;
    return d && (!max || d > max) ? d : max;
  }, null);
  const startHere = START_HERE.map((s) => ordered.find((a) => a.slug === s)).filter((a): a is KbArticle => !!a);

  const stats = isLoading
    ? []
    : ([
        { label: plural(articles.length, "article"), tone: "primary" },
        categories.length ? { label: plural(categories.length, "topic") } : null,
        lastUpdated ? { label: `Updated ${format(lastUpdated, "MMM d")}` } : null,
      ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null);

  return (
    <PageShell>
      <PageHeader
        variant="band"
        icon="help"
        eyebrow="Help"
        title="Help Center"
        description="How GovernmentAffairs.io works, from setting up your practice to sharing an answer with a client."
        stats={stats}
      >
        <div className="space-y-3">
          <div className="relative max-w-2xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#14253D]/60" />
            <Input
              placeholder="Search help, e.g. share link, weather, invite"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 border-0 bg-white pl-10 pr-10 text-[15px] text-[#14253D] shadow-sm placeholder:text-[#14253D]/50 focus-visible:ring-2 focus-visible:ring-[#078ACB]"
              aria-label="Search help articles"
              data-testid="input-kb-search"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#14253D]/60 hover:bg-[#14253D]/5 hover:text-[#14253D]"
                aria-label="Clear search"
                data-testid="button-clear-search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {!searching && categories.length > 0 && (
            <Tabs value={topic} onValueChange={setTopic}>
              <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1">
                <TabsTrigger value="all" className={BAND_TAB} data-testid="tab-topic-all">
                  All topics
                </TabsTrigger>
                {categories.map((c) => (
                  <TabsTrigger key={c.id} value={c.id} className={BAND_TAB} data-testid={`tab-topic-${c.id}`}>
                    {c.name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </div>
      </PageHeader>

      {isLoading ? (
        <BrowseSkeleton />
      ) : isError ? (
        <LoadError onRetry={retry} />
      ) : articles.length === 0 ? (
        <EmptyState
          icon="help"
          title="Help articles are on their way"
          description="Guides to every part of the app will appear here. Until then, the Research assistant or our support team can answer questions."
          action={
            <>
              <Button onClick={() => openAIChat()}>
                <MessageSquare className="mr-1.5 h-4 w-4" />
                Ask the Research assistant
              </Button>
              <Button variant="outline" asChild>
                <a href={`mailto:${SUPPORT_EMAIL}`}>Email support</a>
              </Button>
            </>
          }
        />
      ) : searching ? (
        <section>
          <SectionHeader
            title={results.length ? "Results" : "No matching articles"}
            count={results.length || null}
            description={
              results.length
                ? `Articles that mention "${query.trim()}".`
                : `Nothing mentions "${query.trim()}". Try a shorter word, or ask the Research assistant.`
            }
          />
          {results.length ? (
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {results.map((a) => (
                <ArticleCard key={a.id} article={a} topic={categoryOf(a.categoryId)?.name} onOpen={openArticle} />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" data-testid="no-match">
              <Button variant="outline" onClick={() => setQuery("")}>
                Clear search
              </Button>
              <Button variant="outline" onClick={() => openAIChat(query.trim())}>
                <MessageSquare className="mr-1.5 h-4 w-4" />
                Ask the Research assistant
              </Button>
            </div>
          )}
        </section>
      ) : (
        <div className="space-y-10">
          {topic === "all" && startHere.length > 0 && (
            <section>
              <SectionHeader title="Start here" description="New to GovernmentAffairs.io? These three cover most of it." />
              <div className="grid gap-3 md:grid-cols-3">
                {startHere.map((a, n) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openArticle(a.slug)}
                    className="group relative flex flex-col overflow-hidden rounded-xl border bg-card p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                    data-testid={`start-${a.slug}`}
                  >
                    <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#14253D] to-[#078ACB]" />
                    <span className="flex items-center justify-between">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#14253D] text-xs font-bold text-white dark:bg-primary">
                        {n + 1}
                      </span>
                      <span className="text-xs text-muted-foreground">{minutesToRead(a.content)} min read</span>
                    </span>
                    <span className="mt-3 font-semibold leading-snug">{a.title}</span>
                    {a.summary && <span className="mt-1 text-sm text-muted-foreground">{a.summary}</span>}
                    <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-primary">
                      Read
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {visibleCats.map((c) => {
            const list = byCategory.get(c.id) ?? [];
            if (list.length === 0) return null;
            return (
              <section key={c.id} data-testid={`topic-${c.id}`}>
                <div className="mb-3 flex items-center gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border bg-card shadow-sm">
                    <Icon3D name={topicIcon(c.name)} className="h-9 w-9" />
                  </span>
                  <SectionHeader title={c.name} count={list.length} description={c.description ?? undefined} className="mb-0 flex-1" />
                </div>
                <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                  {list.map((a) => (
                    <ArticleCard key={a.id} article={a} onOpen={openArticle} />
                  ))}
                </div>
              </section>
            );
          })}

          {topic === "all" && uncategorized.length > 0 && (
            <section>
              <SectionHeader title="More" count={uncategorized.length} />
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {uncategorized.map((a) => (
                  <ArticleCard key={a.id} article={a} onOpen={openArticle} />
                ))}
              </div>
            </section>
          )}

          {topic !== "all" && (byCategory.get(topic) ?? []).length === 0 && (
            <EmptyState
              icon={topicIcon(categoryOf(topic)?.name)}
              title="Nothing in this topic yet"
              description="Articles for it are still being written."
              preview={false}
              action={
                <Button variant="outline" onClick={() => setTopic("all")}>
                  See all topics
                </Button>
              }
            />
          )}

          <StillStuck wide />
        </div>
      )}
    </PageShell>
  );
}

function ArticleCard({ article, topic, onOpen }: { article: KbArticle; topic?: string; onOpen: (slug: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(article.slug)}
      className="group flex items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:p-5"
      data-testid={`card-article-${article.id}`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <BookOpen className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        {topic && (
          <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {topic}
          </span>
        )}
        <span className="block break-words font-semibold leading-snug">{article.title}</span>
        {article.summary && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{article.summary}</span>}
        <span className="mt-2 block text-xs text-muted-foreground">{minutesToRead(article.content)} min read</span>
      </span>
      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </button>
  );
}

function PagerLink({ article, dir, onOpen }: { article: KbArticle; dir: "prev" | "next"; onOpen: (slug: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(article.slug)}
      className={`group rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md ${dir === "next" ? "text-right" : "text-left"}`}
      data-testid={`pager-${dir}`}
    >
      <span className={`flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground ${dir === "next" ? "justify-end" : ""}`}>
        {dir === "prev" && <ArrowLeft className="h-3.5 w-3.5" />}
        {dir === "prev" ? "Previous" : "Next"}
        {dir === "next" && <ArrowRight className="h-3.5 w-3.5" />}
      </span>
      <span className="mt-1 block font-semibold leading-snug group-hover:text-primary">{article.title}</span>
    </button>
  );
}

function StillStuck({ wide }: { wide?: boolean }) {
  return (
    <div
      className={`ga-band dark relative overflow-clip rounded-xl p-5 ${wide ? "sm:px-7" : ""}`}
      data-testid="still-stuck"
    >
      <div aria-hidden className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-[#078ACB]/25 blur-3xl" />
      <div className={`relative ${wide ? "flex flex-wrap items-center justify-between gap-4" : "space-y-3"}`}>
        <div>
          <p className="font-semibold text-white">Still have a question?</p>
          <p className="mt-0.5 text-sm text-white/75">
            The Research assistant can answer on the spot, or email us at{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-white underline-offset-2 hover:underline">
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="bg-white text-[#14253D] hover:bg-white/90" onClick={() => openAIChat()}>
            <MessageSquare className="mr-1.5 h-4 w-4" />
            Research assistant
          </Button>
          <Button size="sm" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" asChild>
            <a href={`mailto:${SUPPORT_EMAIL}`}>
              <Mail className="mr-1.5 h-4 w-4" />
              Email support
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/kb"
      className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      data-testid="button-back-to-articles"
    >
      <ArrowLeft className="h-4 w-4" />
      Help Center
    </Link>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-12 text-center shadow-sm" data-testid="kb-error">
      <Icon3D name="help" className="h-16 w-16 opacity-80" />
      <h3 className="mt-4 text-lg font-bold tracking-tight">Couldn't load the Help Center</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        Try again in a moment. If it keeps happening, email {SUPPORT_EMAIL}.
      </p>
      <Button variant="outline" className="mt-5" onClick={onRetry}>
        <RefreshCw className="mr-1.5 h-4 w-4" />
        Try again
      </Button>
    </div>
  );
}

function BrowseSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true">
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 rounded-xl" />
        ))}
      </div>
      {[0, 1].map((s) => (
        <div key={s} className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-64" />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ArticleSkeleton() {
  return (
    <PageShell>
      <Skeleton className="mb-4 h-4 w-28" />
      <Skeleton className="mb-6 h-36 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    </PageShell>
  );
}
