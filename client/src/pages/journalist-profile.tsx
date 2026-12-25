import { Portrait, StoryPhoto, Credits } from "./media-photos";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  Landmark,
  Layers,
  Newspaper,
  UserRound,
  Building2,
  Mic,
  FileText,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { mediaDate, useMediaScope } from "@/lib/media";
import { PublisherProfile } from "@/components/publisher-profile";
import type { MediaPerson } from "@shared/media-directory";
import type { GovernmentPressRelease } from "@shared/schema";
import "./journalist-profile.css";

// Require the same explicit subject in both headlines. Never infer an affiliation.
const subjects: [string, RegExp][] = [
  ["Housing", /\b(housing|homelessness|homeless)\b/i],
  ["Veterans", /\bveterans?\b/i],
  ["Budget", /\b(budget|appropriations)\b/i],
  ["Hearings", /\bhearings?\b/i],
  ["Health care", /\bhealth ?care\b/i],
  ["Medicare", /\bmedicare\b/i],
  ["Defense", /\bdefen[sc]e\b/i],
  ["Broadband", /\bbroadband\b/i],
  ["Immigration", /\bimmigration\b/i],
  ["Energy", /\benergy\b/i],
  ["Education", /\beducation\b/i],
  ["Agriculture", /\bagriculture\b/i],
  ["Trade", /\btrade\b/i],
  ["Cybersecurity", /\bcybersecurity\b/i],
  ["Transportation", /\btransportation\b/i],
];
type Release = Pick<
  GovernmentPressRelease,
  "url" | "title" | "publishedAt" | "departmentSlug"
>;
function official(r: Release) {
  try {
    const u = new URL(r.url);
    return (
      u.protocol === "https:" &&
      /\.(gov|mil)$/i.test(u.hostname) &&
      !!r.publishedAt &&
      Number.isFinite(Date.parse(String(r.publishedAt)))
    );
  } catch {
    return false;
  }
}
function Out({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
      <ArrowUpRight size={14} aria-hidden />
    </a>
  );
}
export function JournalistProfile({ person: p }: { person: MediaPerson }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("article")?.scrollIntoView({ block: "start" });
  }, []);
  const [selected, setSelected] = useState("");
  const topics = subjects.filter(([, re]) =>
    p.stories.some((s) => re.test(s.title)),
  );
  const active = topics.find(([t]) => t === selected);
  const stories = p.stories.filter((s) => !active || active[1].test(s.title));
  const { scope, isLoading } = useMediaScope();
  const url = "/api/government-press/releases?limit=150";
  const press = useQuery<{ releases: Release[] }>({
    queryKey: [url, ...scope],
    enabled: !isLoading && !!topics.length,
    queryFn: async () => (await apiRequest("GET", url)).json(),
    retry: false,
  });
  const records = (press.data?.releases ?? [])
    .filter(official)
    .flatMap((r) => {
      const topic = (active ? [active] : topics).find(([, re]) =>
        re.test(r.title),
      );
      return topic ? [{ r, topic }] : [];
    })
    .slice(0, 3);
  const match = records[0];
  const subject = match?.topic ?? active ?? topics[0];
  const article = subject && stories.find((s) => subject[1].test(s.title));
  return (
    <article className="byline">
      <div className="by-top">
        <header>
          <Portrait p={p} large />
          <div>
            <h1 tabIndex={-1} ref={heading}>
              {p.name}
            </h1>
            <p>{p.role?.title ?? "Published byline"}</p>
            <strong>{p.outlet}</strong>
            {p.role && <Out href={p.role.url}>Official profile</Out>}
            <PublisherProfile person={p} />
            <div className="by-actions">
              <Out href={p.contact.url}>View newsroom</Out>
              <button disabled>
                <Bookmark size={15} /> Save to research
              </button>
            </div>
            <small>Research projects don’t support link-only saves yet.</small>
          </div>
        </header>
        <section>
          <h2>Coverage at a glance</h2>
          <p>
            {p.stories.length
              ? "Subjects in the headlines below. Past reporting doesn’t confirm a current assignment."
              : "No dated stories in this selection. Check the outlet’s profile for role information."}
          </p>
          <div className="by-chips">
            {topics.map(([t]) => (
              <button
                key={t}
                aria-pressed={selected === t}
                onClick={() => setSelected(selected === t ? "" : t)}
              >
                {t}
              </button>
            ))}
          </div>
          {!topics.length && p.sections.length > 0 && (
            <p>Published sections · {p.sections.join(", ")}</p>
          )}
          {!!stories.length && (
            <footer aria-live="polite">
              Coverage dates ·{" "}
              {Array.from(new Set(stories.map((s) => mediaDate(s.date)))).join(
                "  /  ",
              )}
            </footer>
          )}
        </section>
      </div>
      <div className="by-mid">
        <section>
          <h2>Recent reporting</h2>
          {!stories.length && <p>No dated bylines available here.</p>}
          <div className="by-stories">
            {stories.map((s, i) => {
              const Icon = [Building2, Landmark, Mic][i % 3];
              return (
                <Out key={s.url} href={s.url}>
                  <StoryPhoto title={s.title}>
                    <Icon strokeWidth={1.1} size={54} />
                  </StoryPhoto>
                  <b>{s.title}</b>
                  <small>
                    {s.outlet} · {mediaDate(s.date)}
                  </small>
                </Out>
              );
            })}
          </div>
        </section>
        <section>
          <h2>Connected public records</h2>
          <p>
            Agency releases with a shared headline topic. This doesn’t establish
            that the journalist cited them.
          </p>
          {!topics.length ? (
            <p>No shared subject to check.</p>
          ) : press.isError ? (
            <p role="alert">
              Records unavailable.{" "}
              <button onClick={() => press.refetch()}>Retry</button>
            </p>
          ) : press.isPending ? (
            <p role="status">Checking releases…</p>
          ) : !records.length ? (
            <p role="status">
              No matching official release in the latest{" "}
              {press.data.releases.length} available records.
            </p>
          ) : (
            records.map(({ r, topic }) => (
              <Out key={r.url} className="by-record" href={r.url}>
                <FileText aria-hidden />
                <span>
                  <b>{r.title}</b>
                  <small>
                    {topic[0]} · {new URL(r.url).hostname} ·{" "}
                    {mediaDate(String(r.publishedAt))}
                  </small>
                </span>
              </Out>
            ))
          )}
        </section>
      </div>
      {article && subject && match && !press.isError && (
        <section className="by-graph">
          <div>
            <h2>Research context</h2>
            <p>Linked by subject only. No personal connection is implied.</p>
          </div>
          <span>
            <UserRound />
            {p.name}
          </span>
          <em>Reported on</em>
          <Out href={article.url}>
            <Newspaper />
            {article.title} · {mediaDate(article.date)}
          </Out>
          <em>Subject</em>
          <span>
            <Layers />
            {subject[0]}
          </span>
          <em>Also in</em>
          <Out href={match.r.url}>
            <FileText />
            {match.r.title}
          </Out>
        </section>
      )}
      <Credits p={p} titles={stories.map((s) => s.title)} />
    </article>
  );
}
