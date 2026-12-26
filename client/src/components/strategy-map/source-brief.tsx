import { routeEvidence, type StrategyMap } from "@shared/strategy-map";
import { Link } from "wouter";

export function SourceBrief({ map }: { map: StrategyMap }) {
  if (map.intent === "casework" || map.intent === "introduction") return null;
  // Only public government records can enter the existing URL-based draft flow.
  const seen = new Set<string>();
  const groups = map.routes.map((route) =>
    routeEvidence(route).flatMap((record) => {
      if (!record.url) return [];
      try {
        const url = new URL(record.url);
        if (url.protocol !== "https:" || !url.hostname.endsWith(".gov") ||
            url.username || url.password || url.port) return [];
        return [{ ...record, url: url.href, route }];
      } catch {
        return [];
      }
    }),
  );
  const sources = Array.from(
    { length: Math.max(0, ...groups.map((g) => g.length)) },
    (_, i) => groups.map((g) => g[i]),
  )
    .flat()
    .filter((r) => {
      if (!r || seen.has(r.url)) return false;
      seen.add(r.url);
      return true;
    })
    .slice(0, 5);
  if (!sources.length)
    return (
      <p className="mb-4 rounded-lg border p-3 text-sm">
        No linked government records for a draft. Check the routes below for
        other sources or narrow your question.
      </p>
    );
  const label = (r: (typeof sources)[number]) =>
    [
      r.source,
      r.date ? r.dateLabel + " " + r.date.slice(0, 10) : "Date unknown",
    ].join(" · ");
  const note = [
    map.objective,
    map.workspace.name,
    "Checked " + map.checkedAt,
    "Keyword matches for review",
    ...map.limits,
    ...sources.map((r) =>
      [
        "",
        r.title,
        label(r),
        r.url,
        r.route.uncertainty,
        r.route.nextAction,
      ].join("\n"),
    ),
  ].join("\n");
  const params = new URLSearchParams();
  sources.forEach((r, i) => params.set("url" + i, r.url));
  return (
    <section className="mb-5 rounded-lg border bg-card p-4 text-sm">
      <h3 className="ga-serif text-xl font-semibold">
        Briefing sources · {map.workspace.name}
      </h3>
      <ul className="my-3 space-y-2">
        {sources.map((r) => (
          <li key={r.url}>
            <a
              className="font-semibold underline underline-offset-2 [overflow-wrap:anywhere]"
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {r.title}
            </a>{" "}
            <span className="text-muted-foreground">{label(r)}</span>
          </li>
        ))}
      </ul>
      <p>Next step — {sources[0].route.nextAction}</p>
      <div className="mt-3 flex flex-wrap gap-4 font-semibold text-primary underline">
        <a
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(note)}
          download="research-notes.txt"
        >
          Download source notes
        </a>
        <Link href={"/briefs/new?" + params}>Review links in a new brief</Link>
        <Link href="/matters">Research projects</Link>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Only the public links carry into the brief. Review the workspace and
        audience before saving. A saved brief can become a topic card.
      </p>
    </section>
  );
}
