import { PublisherProfile } from "@/components/publisher-profile";
import {Portrait,StoryPhoto,Credits} from "./media-photos";
import { JournalistProfile } from "./journalist-profile";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useHistoryState, navigate } from "wouter/use-browser-location";
import { ExternalLink, Loader2, Radio, RotateCcw, Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, PageShell, SectionHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { friendlyError } from "@/lib/api-errors";
import { mediaDate, useMediaSearch, type MediaLink } from "@/lib/media";
import { MEDIA_CHECKED, MEDIA_LIMITS, MEDIA_QUERY_MAX, OUTLETS, type MediaPerson, type OutletKey } from "@shared/media-directory";
import { screenObjective } from "@shared/strategy-map";

const PAGE = 24;
const EVERY = "all";
const EXAMPLES = ["veterans housing", "permitting reform", "Medicare", "Federal News Network"];

function Out({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`font-semibold text-primary hover:underline ${className}`}>
      {children}
      <ExternalLink className="ml-1 inline h-3 w-3" aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function PersonCard({ p, open }: { p: MediaPerson; open: () => void }) {
  return (
    <li className="flex min-w-0 flex-col rounded-xl border bg-card p-4 shadow-sm" data-testid="media-person" data-person={p.id}>
      <div className="flex items-start justify-between gap-3">
        <Portrait p={p} />
        <h3 className="flex-1 min-w-0 break-words text-[16px] font-bold leading-snug tracking-tight"><button className="text-left underline decoration-primary/40 underline-offset-4 hover:decoration-primary" onClick={open} aria-label={`View profile for ${p.name}`}>{p.name}</button></h3>
        {p.onAir && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-foreground">
            <Radio className="h-3 w-3" aria-hidden /> On air
          </span>
        )}
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">{p.outlet}</span>
        {p.carriedBy.length > 0 && ` · also ran in ${p.carriedBy.join(", ")}`}
      </p>
      <PublisherProfile person={p} compact />
      {p.role && (
        <p className="mt-1 text-sm">
          {[p.role.title, p.role.program].filter(Boolean).join(", ")} · <Out href={p.role.url}>Official page</Out>
        </p>
      )}
      {p.sections.length > 0 && (
        <p className="mt-1 text-sm text-muted-foreground" data-testid="media-sections">
          Sections they've filed in: <span className="text-foreground">{p.sections.join(", ")}</span>
        </p>
      )}
      <ul className="mt-3 flex-1 space-y-2">
        {p.stories.map((s) => (
          <li key={s.url} className="flow-root border-l-2 border-border pl-2.5 text-sm leading-snug">
            <StoryPhoto title={s.title}/>
            <Out href={s.url}>{s.title}</Out>
            <span className="block text-xs text-muted-foreground">{mediaDate(s.date)}{s.outlet !== p.outlet && ` · ${s.outlet}`}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
        {p.total > p.stories.length && `Latest ${p.stories.length} of ${p.total} ${p.matched ? "matching " : ""}stories. `}
        <Out href={p.contact.url}>{p.contact.label}</Out>
      </p>
      <Credits p={p} titles={p.stories.map(s=>s.title)} />
    </li>
  );
}

export default function MediaDirectoryPage() {
  // The search lives in this history entry, so Back returns to it and the address stays plain.
  const entry = useHistoryState<(MediaLink & { profileId?: string }) | null>();
  const query = (entry?.mediaTopic ?? "").slice(0, MEDIA_QUERY_MAX);
  const [text, setText] = useState(query);
  const [outlet, setOutlet] = useState<OutletKey | null>(null);
  const [onAir, setOnAir] = useState(false);
  const [shown, setShown] = useState(PAGE);
  // Words we refuse never reach the history entry either.
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    setText(query);
    setRefused(null);
    setOutlet(null);
    setOnAir(false);
    setShown(PAGE);
  }, [query]);
  const blocked = refused ?? screenObjective(query);
  const { data, isPending, isError, error, refetch, isFetching } = useMediaSearch({ query, outlet, onAir }, !blocked);

  const search = (q: string) => {
    const reason = screenObjective(q);
    setRefused(reason);
    if (!reason) navigate("/media", { state: { mediaTopic: q.trim() } satisfies MediaLink, replace: q.trim() === query });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    search(text);
  };
  const filtered = !!outlet || onAir;
  const people = data?.people ?? [];

  const previous = useRef(entry?.profileId);
  useEffect(() => {
    if (!entry?.profileId && previous.current) {
      document.querySelector<HTMLButtonElement>(`[data-person="${CSS.escape(previous.current)}"] h3 button`)?.focus();
    }
    previous.current = entry?.profileId;
  }, [entry?.profileId]);

  if (entry?.profileId && !blocked) {
    const person = people.find(p => p.id === entry.profileId);
    return <PageShell>
      <button className="mb-4 text-sm font-semibold underline underline-offset-4" onClick={() => window.history.back()}>← Media Directory</button>
      {isPending ? <p role="status">Loading profile…</p> : isError ? <p role="alert">Profile unavailable. <button className="underline" onClick={() => refetch()}>Retry</button></p> : person ? <JournalistProfile key={person.id} person={person} /> : <p role="status">This profile is no longer in these results.</p>}
    </PageShell>;
  }
  return (
    <PageShell>
      <PageHeader
        variant="band"
        icon="news"
        eyebrow="People"
        title="Media Directory"
        description="Find reporters and broadcasters by what they've covered, with the dated stories behind each name."
      >
        <form onSubmit={submit} className="flex max-w-3xl gap-2 max-[520px]:flex-col" role="search">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MEDIA_QUERY_MAX}
            placeholder="A topic, reporter or outlet"
            aria-label="Search the Media Directory"
            className="h-11 flex-1"
            data-testid="input-media-search"
          />
          <Button type="submit" className="h-11" data-testid="button-media-search">
            <Search className="mr-2 h-4 w-4" aria-hidden /> Search
          </Button>
        </form>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/75">
          Try:
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => search(x)} className="min-h-6 font-semibold text-white underline-offset-2 hover:underline" data-testid={`media-example-${x.toLowerCase().replace(/ /g, "-")}`}>
              {x}
            </button>
          ))}
        </p>
      </PageHeader>

      {blocked ? (
        <p role="alert" className="rounded-xl border bg-card p-5 text-sm" data-testid="media-blocked">{blocked}</p>
      ) : (
        <>
          <SectionHeader
            title={<span data-testid="media-heading">{query ? `Results for “${query}”` : "Latest bylines"}</span>}
            count={data ? data.total : null}
            description={
              data?.topic && data.total > 0
                ? `Anyone by that name first, then people with stories matching “${data.topic}”, most recent first.`
                : "Most recent story first. The order isn't a ranking of the people."
            }
            actions={
              <>
                <Select value={outlet ?? EVERY} onValueChange={(v) => { setOutlet(v === EVERY ? null : (v as OutletKey)); setShown(PAGE); }}>
                  <SelectTrigger className="h-9 w-[210px] bg-card max-[480px]:w-[165px]" aria-label="Outlet" data-testid="select-media-outlet">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EVERY}>All outlets</SelectItem>
                    {(data?.outlets ?? []).map((o) => (
                      <SelectItem key={o.key} value={o.key}>{o.name} ({o.people})</SelectItem>
                    ))}
                    {outlet && !data?.outlets.some((o) => o.key === outlet) && <SelectItem value={outlet}>{OUTLETS[outlet].name}</SelectItem>}
                  </SelectContent>
                </Select>
                <Button type="button" variant={onAir ? "default" : "outline"} className="h-9" aria-pressed={onAir} onClick={() => { setOnAir(!onAir); setShown(PAGE); }} data-testid="button-media-on-air">
                  <Radio className="mr-1.5 h-4 w-4" aria-hidden /> On air
                </Button>
              </>
            }
          />

          <p role="status" className="sr-only">{data ? `${data.total} ${data.total === 1 ? "person" : "people"} found` : ""}</p>
          {isError && !data ? (
            <div role="alert" className="rounded-xl border bg-card p-5" data-testid="media-error">
              <p className="font-semibold">We couldn't load the directory</p>
              <p className="mt-1 text-sm text-muted-foreground">{friendlyError(error)}</p>
              <Button type="button" variant="outline" className="mt-3" onClick={() => refetch()} disabled={isFetching} data-testid="button-media-retry">
                {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <RotateCcw className="mr-2 h-4 w-4" aria-hidden />} Try again
              </Button>
            </div>
          ) : isPending ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading the directory">
              {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
            </div>
          ) : people.length === 0 ? (
            <EmptyState
              icon="news"
              preview={false}
              testId="media-empty"
              title={query ? "No one found" : "No bylines yet"}
              description={
                filtered
                  ? "No one matches with these filters. Clear them to see everyone."
                  : query
                    ? "None of the stories we collect match. That isn't proof nobody covers it. Try fewer or wider words, or an outlet's name."
                    : "Reporters appear here as your news feed collects stories."
              }
              action={
                (filtered || query) && (
                  <Button type="button" variant="outline" onClick={() => (filtered ? (setOutlet(null), setOnAir(false)) : search(""))} data-testid="button-media-clear">
                    {filtered ? "Clear filters" : "See everyone"}
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="media-results">
                {people.slice(0, shown).map((p) => <PersonCard key={p.id} p={p} open={() => navigate("/media", { state: { mediaTopic: query, profileId: p.id } })} />)}
              </ul>
              {shown < people.length && (
                <div className="mt-5 text-center">
                  <Button type="button" variant="outline" onClick={() => setShown(shown + PAGE)} data-testid="button-media-more">
                    Show more
                  </Button>
                </div>
              )}
              {data!.total > people.length && shown >= people.length && (
                <p className="mt-5 text-center text-sm text-muted-foreground">Showing {people.length} of {data!.total}. Search or pick an outlet to narrow it down.</p>
              )}
            </>
          )}

          <section className="mt-8 rounded-xl border bg-card p-4 text-sm text-muted-foreground" aria-labelledby="media-about" data-testid="media-limits">
            <h2 id="media-about" className="font-bold text-foreground">Where this comes from</h2>
            <p className="mt-1 max-w-[95ch]">{MEDIA_LIMITS}</p>
            <p className="mt-1 max-w-[95ch]">
              {data && data.stories > 0 && data.newest && `Read from ${data.stories.toLocaleString()} stories in the last ${data.days} days, newest ${mediaDate(data.newest)}. `}
              Broadcasters' roles and every contact page were checked {mediaDate(MEDIA_CHECKED)}. Your search stays in this app: nothing you type is sent to a news site.
            </p>
          </section>
        </>
      )}
    </PageShell>
  );
}
