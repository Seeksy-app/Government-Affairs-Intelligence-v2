import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { matters, researchDocuments } from "@shared/schema";
import { db } from "../db";
import { resolveMediaCitation } from "./media-directory";

const input = z
  .object({
    personId: z.string().min(1).max(512),
    url: z.string().url().max(4096),
  })
  .strict();

function canonical(raw: string) {
  try {
    const u = new URL(raw);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.port
    )
      return null;
    u.protocol = "https:";
    u.hash = "";
    for (const key of Array.from(u.searchParams.keys()))
      if (/^(utm_.*|fbclid|gclid|mc_cid|mc_eid)$/i.test(key))
        u.searchParams.delete(key);
    u.searchParams.sort();
    return u.href;
  } catch {
    return null;
  }
}

export async function saveMediaReference(
  clientId: string | null,
  matterId: string,
  body: unknown,
) {
  if (!clientId) return { status: 403 };
  const parsed = input.safeParse(body);
  if (!parsed.success) return { status: 400 };
  const { personId, url } = parsed.data;
  const sourceUrl = canonical(url);
  if (!sourceUrl) return { status: 400 };
  const scope = and(
    eq(matters.id, matterId),
    eq(matters.clientId, clientId),
    eq(matters.status, "active"),
  );
  const [allowed] = await db
    .select({ id: matters.id })
    .from(matters)
    .where(scope);
  if (!allowed) return { status: 404 };
  const citation = await resolveMediaCitation(clientId, personId, url);
  if (!citation) return { status: 404 };
  return db.transaction(async (tx) => {
    // Serialize reference saves for this project, including two concurrent tabs.
    const [project] = await tx
      .select({ id: matters.id })
      .from(matters)
      .where(scope)
      .for("update");
    if (!project) return { status: 404 };
    const docs = await tx
      .select({ url: researchDocuments.sourceUrl })
      .from(researchDocuments)
      .where(
        and(
          eq(researchDocuments.matterId, matterId),
          eq(researchDocuments.clientId, clientId),
        ),
      );
    if (docs.some((d) => d.url && canonical(d.url) === sourceUrl))
      return { status: 200 };
    const { title, author, outlet, date } = citation;
    await tx
      .insert(researchDocuments)
      .values({
        matterId,
        clientId,
        sourceUrl,
        type: "media_reference",
        title,
        summary: [author, outlet, date].filter(Boolean).join(" · "),
      });
    return { status: 201 };
  });
}
