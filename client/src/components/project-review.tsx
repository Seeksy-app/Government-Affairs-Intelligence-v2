import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import type { Matter, ResearchDocument } from "@shared/schema";

type Checkpoint = { ids: string[]; at: number };
function load(key: string): Checkpoint | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return Number.isFinite(value?.at) &&
      Array.isArray(value.ids) &&
      value.ids.every((id: unknown) => typeof id === "string")
      ? value
      : null;
  } catch {
    return null;
  }
}

// Keep media references, private URLs and links carrying parameters out of the draft.
function publicLink(doc: ResearchDocument) {
  if (!doc.sourceUrl || doc.type === "media_reference") return null;
  try {
    const url = new URL(doc.sourceUrl);
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".gov") ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

type Props = {
  matter: Matter;
  documents: ResearchDocument[];
  busy: boolean;
  refresh: () => void;
};
export function ProjectReview(props: Props) {
  const { user } = useAuth();
  const { data: role } = useQuery<{
    clientId?: string;
    impersonatingClientId?: string;
    isSuperAdmin?: boolean;
  }>({ queryKey: ["/api/user/role"], enabled: !!user });
  const firm =
    (role?.isSuperAdmin && role.impersonatingClientId) || role?.clientId;
  if (
    !user?.id ||
    !firm ||
    firm !== props.matter.clientId ||
    props.documents.some(
      (d) => d.clientId !== firm || d.matterId !== props.matter.id,
    )
  )
    return null;
  const storageKey = JSON.stringify([
    "project-review-v1",
    user.id,
    firm,
    props.matter.id,
  ]);
  return <Review key={storageKey} storageKey={storageKey} {...props} />;
}

function Review({
  documents,
  busy,
  refresh,
  storageKey,
}: Props & { storageKey: string }) {
  const [checkpoint, setCheckpoint] = useState(() => load(storageKey));
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const previous = new Set(checkpoint?.ids);
  const current = new Set(documents.map((doc) => doc.id));
  const added = checkpoint
    ? documents.filter((doc) => !previous.has(doc.id))
    : [];
  const removed = checkpoint?.ids.filter((id) => !current.has(id)).length ?? 0;
  const options = new Map<string, ResearchDocument>();
  for (const doc of [...added, ...documents]) {
    const url = publicLink(doc);
    if (url && !options.has(url)) options.set(url, doc);
  }
  const chosen = selected.filter((url) => options.has(url));
  const params = new URLSearchParams();
  chosen.forEach((url, i) => params.set("url" + i, url));
  function mark() {
    const next = { ids: Array.from(current), at: Date.now() };
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setCheckpoint(next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <section
      className="rounded-xl border bg-card p-5 text-sm shadow-sm"
      aria-labelledby="review-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="ga-serif text-xl font-semibold" id="review-title">
            Project review
          </h2>
          <p role="status">
            {checkpoint
              ? `${added.length} added · ${removed} removed since ${new Date(checkpoint.at).toLocaleString()}`
              : "Mark the current documents reviewed to track additions and removals in this browser."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={refresh}>
            {busy ? "Checking…" : "Check project"}
          </Button>
          <Button size="sm" disabled={busy} onClick={mark}>
            Mark current list reviewed
          </Button>
        </div>
      </div>
      {failed && (
        <p role="alert">
          This browser could not save your review. The previous checkpoint is
          unchanged.
        </p>
      )}
      <p className="mt-2 text-muted-foreground">
        Checks saved documents only. Linked pages are not monitored. Your review
        is personal to this browser.
      </p>
      {added.length > 0 && (
        <ul className="my-3 max-h-40 list-disc overflow-y-auto pl-5">
          {added.map((d) => (
            <li key={d.id} className="break-words">
              {d.title}
            </li>
          ))}
        </ul>
      )}
      <details className="mt-3 border-t pt-3">
        <summary className="cursor-pointer font-semibold">
          Prepare a brief · {options.size} eligible government links
        </summary>
        <p className="my-2 text-muted-foreground">
          Select up to five public .gov links without query strings or
          fragments. Confirm each link is public before continuing. Only
          selected URLs go to the draft. Media references stay in the project.
        </p>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {Array.from(options, ([url, d]) => (
            <label key={url} className="flex items-start gap-2 p-1">
              <input
                type="checkbox"
                className="mt-1"
                checked={chosen.includes(url)}
                disabled={!chosen.includes(url) && chosen.length >= 5}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...chosen, url]
                      : chosen.filter((u) => u !== url),
                  )
                }
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {checkpoint && !previous.has(d.id) && <b>New · </b>}
                {d.title}
                <span className="block text-xs text-muted-foreground">
                  {url}
                </span>
              </span>
            </label>
          ))}
        </div>
        {chosen.length > 0 && !busy && (
          <Link
            className="mt-3 inline-block font-semibold text-primary underline"
            href={"/briefs/new?" + params}
          >
            Review selected links in a new brief ({chosen.length})
          </Link>
        )}
      </details>
    </section>
  );
}
