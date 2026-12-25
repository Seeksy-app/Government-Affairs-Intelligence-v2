// Reads the Media Directory (shared/media-directory.ts) from one firm's own
// saved news stories. Searching happens here, on our copy: nothing a person
// types is sent to a news site, and nothing is written.
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "../db";
import { newsArticles } from "@shared/schema";
import {
  BROADCASTERS,
  MEDIA_SOURCES,
  OUTLETS,
  onAirStory,
  readByline,
  storyOutlet,
  storySection,
  type MediaPerson,
  type MediaRole,
  type MediaSearch,
  type MediaStory,
  type OutletKey,
} from "@shared/media-directory";
import { matchesStory, readTopic } from "@shared/strategy-map";

const DAYS = 180;
const MAX_ROWS = 12_000;
const KEEP_MS = 10 * 60_000;
const MAX_FIRMS = 4;
const STORIES_SHOWN = 3;
const PEOPLE_SHOWN = 200;

type Story = Omit<MediaStory, "outlet"> & { from: OutletKey; summary: string; section: string | null };
type Person = Pick<MediaPerson, "id" | "name" | "outletKey" | "onAir"> & { role: MediaRole | null; ranIn: Set<OutletKey>; stories: Story[] };
type Directory = { people: Person[]; stories: number; newest: string | null };

const FEED_KEYS = Object.keys(OUTLETS) as OutletKey[];
const newestFirst = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);
const sameTitle = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function read(clientId: string): Promise<Directory> {
  const rows = await db
    .select({
      title: newsArticles.title,
      summary: sql<string | null>`left(${newsArticles.summary}, 400)`,
      source: newsArticles.source,
      author: newsArticles.author,
      url: newsArticles.url,
      publishedAt: newsArticles.publishedAt,
    })
    .from(newsArticles)
    .where(
      and(
        eq(newsArticles.clientId, clientId),
        inArray(newsArticles.source, MEDIA_SOURCES),
        isNotNull(newsArticles.author),
        gte(newsArticles.publishedAt, new Date(Date.now() - DAYS * 86_400_000)),
      ),
    )
    .orderBy(desc(newsArticles.publishedAt))
    .limit(MAX_ROWS);

  const people = new Map<string, Person>();
  const person = (name: string, key: OutletKey): Person => {
    const id = `${OUTLETS[key].group ?? key}:${name.toLowerCase()}`;
    let p = people.get(id);
    if (!p) people.set(id, (p = { id, name, outletKey: key, onAir: false, role: null, ranIn: new Set(), stories: [] }));
    return p;
  };

  const links = new Set<string>();
  let newest: string | null = null;
  for (const r of rows) {
    const from = storyOutlet(r.source, r.url);
    if (!from || !r.publishedAt || r.publishedAt.getTime() > Date.now() + 86_400_000) continue;
    const { names, wire } = readByline(r.author);
    if (names.length === 0) continue;
    const story: Story = { from: from.key, title: r.title, url: r.url!, date: r.publishedAt.toISOString(), summary: r.summary ?? "", section: storySection(from.key, from.path) };
    links.add(story.url);
    if (!newest || story.date > newest) newest = story.date;
    for (const name of names) {
      const p = person(name, wire ?? from.key);
      p.ranIn.add(from.key);
      if (!wire && onAirStory(from.key, from.path)) p.onAir = true;
      if (!p.stories.some((s) => sameTitle(s.title) === sameTitle(story.title))) p.stories.push(story);
    }
  }

  for (const b of BROADCASTERS) {
    const p = person(b.name, b.outlet);
    p.onAir = true;
    p.role = b.role;
    if (!p.stories.some((s) => s.url === b.evidence.url || sameTitle(s.title) === sameTitle(b.evidence.title))) p.stories.push({ ...b.evidence, from: b.outlet, summary: "", section: null });
  }
  for (const p of Array.from(people.values())) p.stories.sort(newestFirst);
  return { people: Array.from(people.values()), stories: links.size, newest };
}

// One entry per firm, so one firm's list can never answer for another.
const cache = new Map<string, { at: number; value: Promise<Directory> }>();

function directory(clientId: string): Promise<Directory> {
  const hit = cache.get(clientId);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.value;
  const value = read(clientId);
  cache.delete(clientId);
  cache.set(clientId, { at: Date.now(), value });
  if (cache.size > MAX_FIRMS) cache.delete(cache.keys().next().value!);
  value.catch(() => cache.get(clientId)?.value === value && cache.delete(clientId));
  return value;
}

function present(p: Person, stories: Story[], matched = false): MediaPerson {
  const counts = new Map<string, number>();
  for (const s of p.stories) if (s.section) counts.set(s.section, (counts.get(s.section) ?? 0) + 1);
  // Sister titles share reporters: name the one the first story shown ran in.
  const key = OUTLETS[p.outletKey].group ? stories[0].from : p.outletKey;
  const outlet = OUTLETS[key];
  return {
    id: p.id,
    name: p.name,
    outlet: outlet.name,
    outletKey: key,
    carriedBy: Array.from(p.ranIn).filter((k) => k !== key).map((k) => OUTLETS[k].name),
    onAir: p.onAir,
    role: p.role,
    sections: Array.from(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s),
    stories: stories.slice(0, STORIES_SHOWN).map(({ title, url, date, from }) => ({ title, url, date, outlet: OUTLETS[from].name })),
    total: stories.length,
    matched,
    contact: outlet.contact,
  };
}

/** People with a story on the topic, most recent story first. Never a ranking of the people. */
export async function reportersOn(clientId: string, topic: string[]): Promise<MediaPerson[]> {
  if (topic.length === 0) return [];
  const { people } = await directory(clientId);
  return people
    .map((p) => ({ p, stories: p.stories.filter((s) => matchesStory(topic, s.title, s.summary)) }))
    .filter((x) => x.stories.length > 0)
    .sort((a, b) => newestFirst(a.stories[0], b.stories[0]))
    .map((x) => present(x.p, x.stories, true));
}

export async function searchMedia(clientId: string, input: { query: string; outlet?: OutletKey | null; onAir?: boolean }): Promise<MediaSearch> {
  const all = await directory(clientId);
  const query = input.query.trim();
  let found: MediaPerson[];
  let topic: string | null = null;
  if (!query) {
    found = [...all.people].sort((a, b) => newestFirst(a.stories[0], b.stories[0])).map((p) => present(p, p.stories));
  } else {
    // A name or an outlet first; then anyone who reported on those words.
    const q = query.toLowerCase().replace(/\s+/g, " ");
    const nameWords = q.split(" ");
    const named = all.people.filter((p) => {
      const words = p.name.toLowerCase().split(" ");
      return q.length >= 3 && (nameWords.every((w) => words.some((n) => n === w || (w.length >= 3 && n.startsWith(w)))) || [p.outletKey, ...Array.from(p.ranIn)].some((k) => OUTLETS[k].name.toLowerCase() === q) || (p.role?.program ?? "").toLowerCase().split("; ").includes(q));
    });
    const listed = new Set(named.map((p) => p.id));
    // "Politico" asks for the outlet, not for stories that mention it.
    const outletAsked = Object.values(OUTLETS).some((o) => o.name.toLowerCase() === q);
    const words = outletAsked ? [] : readTopic(query, [], true);
    const onTopic = (await reportersOn(clientId, words)).filter((p) => !listed.has(p.id));
    topic = onTopic.length > 0 || named.length === 0 ? words.join(" ") || null : null;
    found = [...named.sort((a, b) => newestFirst(a.stories[0], b.stories[0])).map((p) => present(p, p.stories)), ...onTopic];
  }
  if (input.onAir) found = found.filter((p) => p.onAir);
  const outlets = new Map<OutletKey, number>();
  // Under an outlet: its own people, and wire reporters whose stories it ran.
  const under = (p: MediaPerson) => FEED_KEYS.filter((k) => k === p.outletKey || p.carriedBy.includes(OUTLETS[k].name));
  for (const p of found) for (const k of under(p)) outlets.set(k, (outlets.get(k) ?? 0) + 1);
  if (input.outlet) found = found.filter((p) => under(p).includes(input.outlet!));
  return {
    people: found.slice(0, PEOPLE_SHOWN),
    total: found.length,
    topic,
    outlets: Array.from(outlets).map(([key, people]) => ({ key, name: OUTLETS[key].name, people })).sort((a, b) => a.name.localeCompare(b.name)),
    newest: all.newest,
    days: DAYS,
    stories: all.stories,
  };
}

// Only accept a link that this firm's directory actually associates with the byline.
export async function resolveMediaCitation(clientId:string, personId:string, url:string) {
  const p=(await directory(clientId)).people.find(person=>person.id===personId);
  if(!p)return;
  const story=p.stories.find(s=>s.url===url);
  if(story)return {title:story.title, author:p.name, outlet:OUTLETS[story.from].name, date:story.date.slice(0,10)};
  if(p.role?.url===url)return {title:p.name+" — "+p.role.title,author:p.name,outlet:OUTLETS[p.outletKey].name,date:null};
}

// Offline coverage audit only. Same firm boundary as search, before search filters,
// pagination and topic ranking. Never expose a second unscoped search endpoint.
export async function portraitRoster(clientId: string) {
  if (!clientId.trim()) throw Error("A firm is required");
  const { people } = await directory(clientId);
  return people.flatMap(p => {
    const keys = OUTLETS[p.outletKey].group ? Array.from(p.ranIn) : [p.outletKey];
    return keys.map(outletKey => ({ name: p.name, outletKey, role: p.role }));
  });
}
