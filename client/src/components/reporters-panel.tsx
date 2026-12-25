import { useState } from "react";
import { navigate } from "wouter/use-browser-location";
import { ArrowRight, ExternalLink, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { friendlyError } from "@/lib/api-errors";
import { mediaDate, useMediaSearch, type MediaLink } from "@/lib/media";
import { MEDIA_QUERY_MAX } from "@shared/media-directory";
import { formatEvidenceDate, screenObjective, type EvidenceRecord, type StrategyMap } from "@shared/strategy-map";

/** Words we would refuse are left out, so they never sit in the history entry. */
export const openMedia = (topic: string) => navigate("/media", { state: { mediaTopic: screenObjective(topic) ? "" : topic.slice(0, MEDIA_QUERY_MAX) } satisfies MediaLink });

function Bylines({ rows, across }: { rows: Pick<EvidenceRecord, "title" | "detail" | "url" | "date">[]; across?: boolean }) {
  return (
    <ul className={across ? "grid gap-3 md:grid-cols-3" : "space-y-2.5"}>
      {rows.map((r, i) => {
        const day = r.date?.length === 10 ? formatEvidenceDate(r.date) : r.date ? mediaDate(r.date) : null;
        return (
          <li key={`${r.detail}-${i}`} className="border-l-2 border-border pl-2.5 text-[13px] leading-[19px]" data-testid="reporter-row">
            <span className="block font-semibold text-foreground">{r.detail}</span>
            <a href={r.url!} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
              {r.title}
              <ExternalLink className="ml-1 inline h-3 w-3" aria-hidden />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            {day && <span className="text-muted-foreground"> · {day}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function OpenAll({ topic, label }: { topic: string; label: string }) {
  return (
    <button type="button" onClick={() => openMedia(topic)} className="mt-3 inline-flex min-h-6 items-center gap-1 text-[13px] font-semibold text-primary hover:underline" data-testid="link-media-directory">
      {label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Beside a Strategy Map: who has reported on its topic. Not part of a route, so never saved with one. */
export function MapReporters({ map }: { map: StrategyMap }) {
  const r = map.reporters;
  if (!r) return null;
  return (
    <>
      <h3 className="border-b px-[18px] py-3 text-[15px] font-bold">Who has reported on this</h3>
      <div className="px-[18px] py-[14px]">
        {r.status === "unavailable" ? (
          <p className="text-[13px] text-muted-foreground">Your saved news stories didn't answer, so we couldn't check. Map it again in a few minutes.</p>
        ) : r.status === "missing" ? (
          <p className="text-[13px] text-muted-foreground">No byline on the stories we collect matches this topic. That isn't proof nobody covers it.</p>
        ) : (
          <Bylines rows={r.records} across />
        )}
        {r.status !== "unavailable" && (
          <OpenAll topic={r.status === "found" ? (map.mediaTopic ?? map.topic) : ""} label={r.total > r.records.length ? `See all ${r.total} in the Media Directory` : "Open the Media Directory"} />
        )}
      </div>
    </>
  );
}

/** On a research project: looked up only when asked, from the project's name. */
export function ProjectReporters({ topic }: { topic: string }) {
  const [on, setOn] = useState(false);
  const query = topic.slice(0, MEDIA_QUERY_MAX);
  const blocked = !!screenObjective(topic);
  const { data, isError, error, isFetching, refetch } = useMediaSearch({ query }, on && !blocked);
  if (!on) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setOn(true)} data-testid="button-project-reporters">
        <Search className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Find reporters
      </Button>
    );
  }
  if (blocked) {
    return (
      <div role="status" data-testid="project-reporters-blocked">
        <p className="text-sm text-muted-foreground">We didn't search with this project's name, because it reads like it includes a marking, an ID number or something not public yet. Search by subject instead.</p>
        <OpenAll topic="" label="Search the Media Directory" />
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="text-sm">
        <p>{friendlyError(error)}</p>
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => refetch()} disabled={isFetching}>Try again</Button>
      </div>
    );
  }
  if (!data) return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Looking for reporters" />;
  if (data.total === 0) {
    return (
      <div role="status" data-testid="project-reporters-empty">
        <p className="text-sm text-muted-foreground">No byline on the stories we collect matches this project's name. Try the subject on its own.</p>
        <OpenAll topic="" label="Search the Media Directory" />
      </div>
    );
  }
  return (
    <div data-testid="project-reporters">
      <Bylines rows={data.people.slice(0, 5).map((p) => ({ title: p.stories[0].title, detail: `${p.name}, ${p.outlet}`, url: p.stories[0].url, date: p.stories[0].date }))} />
      <OpenAll topic={query} label={data.total > 5 ? `See all ${data.total} in the Media Directory` : "Open the Media Directory"} />
    </div>
  );
}
