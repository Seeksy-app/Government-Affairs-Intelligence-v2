import type { MediaPerson } from "@shared/media-directory";
import { mediaDate } from "@/lib/media";
import authors from "@/lib/publisher-authors.json";

// Supplied directly for this byline. No independent role, photo or bio assertion.
const supplied = {
  name: "Ryan Mancini",
  outlet: "hill",
  url: "https://thehill.com/author/ryan-mancini/",
};
export function PublisherProfile({
  person,
  compact = false,
}: {
  person: MediaPerson;
  compact?: boolean;
}) {
  if (person.role) return null;
  const match = (entry: typeof supplied) =>
    entry.outlet === person.outletKey &&
    entry.name.toLowerCase() === person.name.toLowerCase() &&
    person.id === entry.outlet + ":" + person.name.toLowerCase();
  const verified = authors.find(match);
  const entry = verified ?? (match(supplied) ? supplied : null);
  if (!entry) return null;
  return (
    <div className="mt-2 text-sm leading-snug">
      <a
        className="font-semibold underline underline-offset-4"
        href={entry.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {verified?.photoListed ? "Profile and photo" : "Author page"} at{" "}
        {person.outlet} ↗
      </a>
      {!compact &&
        (verified ? (
          <small className="mt-1 block">
            {verified.title && verified.title + " · "}
            <a
              className="underline"
              target="_blank"
              rel="noopener noreferrer"
              href={verified.source}
            >
              Masthead
            </a>{" "}
            checked {mediaDate(verified.checked)}
          </small>
        ) : (
          <small className="mt-1 block">
            Provided link · Page not independently verified
          </small>
        ))}
    </div>
  );
}
