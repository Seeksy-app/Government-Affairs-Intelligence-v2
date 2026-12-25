import type { MediaPerson } from "@shared/media-directory";
import photos from "./editorial.json";
import profiles from "./publisher-authors.json";

// Only reviewed local files. A publisher page or image search hit is never a license.
export function approvedPortrait(
  p: Pick<MediaPerson, "name" | "outletKey" | "role">,
) {
  const evidence =
    p.role?.url ??
    profiles.find((a) => a.name === p.name && a.outlet === p.outletKey)?.url;
  return evidence
    ? photos.find(
        (a) =>
          a.official === evidence &&
          a.name === p.name &&
          a.outlet === p.outletKey,
      )
    : undefined;
}
