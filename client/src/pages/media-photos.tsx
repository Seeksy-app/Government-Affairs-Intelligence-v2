import { approvedPortrait } from "../lib/portrait-match";
import { useState } from "react";
import type { MediaPerson } from "@shared/media-directory";
import photos from "../lib/editorial.json";

type Photo = (typeof photos)[number];
const portrait = (p: MediaPerson) => approvedPortrait(p);
const topics: [RegExp, string][] = [
  [/\bSupreme Court\b/i, "22"],
  [/\bVietnam Veterans Memorial\b/i, "23"],
  [/\b(veterans|Veteran Affairs)\b/i, "25"],
  [/\b(Pentagon|Defense Department|Department of Defense)\b/i, "30"],
  [/\b(Treasury Department|U.S. Treasury|Department of the Treasury)\b/i, "24"],
  [/\bState Department\b/i, "28"],
  [/\b(Congress|congressional|U.S. Senate|U.S. House|Capitol Hill)\b/i, "19"],
];
function illustration(title: string) {
  const id = topics.find(([r]) => r.test(title))?.[1];
  return id
    ? photos.find((a) => a.src === "/editorial/" + id + ".jpg")
    : undefined;
}
function Picture({ photo, story = false }: { photo: Photo; story?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <>
      <img
        src={photo.src}
        loading="lazy"
        alt={story ? "Topic illustration: " + photo.name : ""}
        onError={() => setFailed(true)}
        className="absolute inset-0 h-full w-full object-cover object-[50%_30%]"
      />
      {story && (
        <em className="absolute bottom-0 left-0 bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-medium not-italic tracking-normal text-white">
          Illustration
        </em>
      )}
    </>
  );
}
export function Portrait({
  p,
  large = false,
}: {
  p: MediaPerson;
  large?: boolean;
}) {
  const photo = portrait(p);
  return (
    <div
      aria-hidden
      className={
        "relative overflow-hidden " +
        (large
          ? "by-monogram"
          : "grid size-14 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-slate-900 to-teal-800 font-serif text-xl text-amber-100")
      }
    >
      {p.name
        .split(/\s+/)
        .filter((_, i, a) => !i || i === a.length - 1)
        .map((w) => w[0])
        .join("")}
      {photo && <Picture key={photo.src} photo={photo} />}
    </div>
  );
}
export function StoryPhoto({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  const photo = illustration(title);
  if (!photo && !children) return null;
  return (
    <span
      className={
        "relative overflow-hidden " +
        (children
          ? ""
          : "float-left mr-3 block h-16 w-20 rounded-md bg-gradient-to-br from-slate-900 to-teal-800")
      }
    >
      {children}
      {photo && <Picture key={photo.src} photo={photo} story />}
    </span>
  );
}
export function Credits({ p, titles }: { p: MediaPerson; titles: string[] }) {
  const items = Array.from(
    new Set(
      [portrait(p), ...titles.map(illustration)].filter((a): a is Photo => !!a),
    ),
  );
  if (!items.length) return null;
  return (
    <details className="mt-3 break-words text-xs leading-relaxed">
      <summary className="cursor-pointer font-medium">Photo credits</summary>
      {items.map((a) => (
        <div key={a.src}>
          <a
            className="underline"
            href={a.url}
            target="_blank"
            rel="noreferrer"
          >
            {a.name}
          </a>{" "}
          · {a.author} ·{" "}
          <a
            className="underline"
            href={a.terms}
            target="_blank"
            rel="noreferrer"
          >
            {a.license}
          </a>
        </div>
      ))}
      {items.some((a) => a.url.startsWith("https://www.dvidshub.net/")) && (
        <p>
          The appearance of U.S. Department of War (DoW) visual information does
          not imply or constitute DoW endorsement.
        </p>
      )}
      Resized and cropped under the same terms. Story images illustrate topics
      only.
    </details>
  );
}
